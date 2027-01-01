import { useCallback, useEffect, useRef, useState } from 'react';

function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAppleSafari =
    /iPad|iPhone|iPod/.test(ua) || (/safari/i.test(ua) && !/chrome|crios|android/i.test(ua));

  const candidates = isAppleSafari
    ? ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/aac'];

  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

// Local adaptive VAD tuning (zero network / zero tokens during silence)
const VAD_TICK_MS = 40;
const INITIAL_NOISE_FLOOR = 0.012;
const MIN_START_THRESHOLD = 0.022;
const MIN_CONTINUE_THRESHOLD = 0.014;
const START_NOISE_MULTIPLIER = 2.4;
const CONTINUE_NOISE_MULTIPLIER = 1.55;
const SILENCE_TO_SEND_MS = 1450; // Tolerates natural pauses mid-sentence
const MIN_CAPTURE_MS = 260;
const MIN_VOICED_MS = 70; // Forgiving: avoids dropping short words or soft consonants
const MIN_BLOB_BYTES = 200;
const MAX_UTTERANCE_MS = 30000;

let lastRecorderDiag = {
  lastSent: null,
  lastDiscard: null,
  noiseFloor: INITIAL_NOISE_FLOOR,
};

export function getLastRecorderDiagnostics() {
  return { ...lastRecorderDiag };
}

/**
 * Hands-free local adaptive VAD recorder with manual "send now" override.
 * - Adapts automatically to room noise floor so quiet rooms stay sensitive and noisy rooms don't false-trigger.
 * - Tolerates natural pauses (~1.45s) so speakers are not cut off mid-sentence.
 * - Uses forgiving discard rules so real speech is never silently dropped.
 * - Fully releases the hardware mic stream while the Grinch speaks so iOS/Android/Bluetooth stay at full Media volume.
 */
export function useRecorder({ onUtterance }) {
  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;

  const streamRef = useRef(null);
  const vadCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const vadTimerRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const mimeTypeRef = useRef('audio/mp4');

  const isEnabledRef = useRef(false);
  const isPausedRef = useRef(false);
  const openingRef = useRef(false);
  const isCapturingRef = useRef(false);
  const captureStartRef = useRef(0);
  const lastVoiceTimeRef = useRef(0);
  const voicedMsRef = useRef(0);
  const peakRmsRef = useRef(0);
  const noiseFloorRef = useRef(INITIAL_NOISE_FLOOR);
  const lastTickTimeRef = useRef(0);
  const discardNextStopRef = useRef(false);
  const manualSendRef = useRef(false);

  const [micEnabled, setMicEnabled] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const stopActiveCapture = useCallback((discard = false, isManual = false) => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      isCapturingRef.current = false;
      setIsRecording(false);
      return;
    }
    discardNextStopRef.current = discard;
    manualSendRef.current = isManual;
    isCapturingRef.current = false;
    setIsRecording(false);
    try {
      if (typeof recorder.requestData === 'function' && recorder.state === 'recording') {
        recorder.requestData();
      }
    } catch {
      // Ignore browsers that throw on requestData right before stop
    }
    try {
      recorder.stop();
    } catch {
      mediaRecorderRef.current = null;
    }
  }, []);

  const beginCapture = useCallback((initialRms = 0) => {
    const stream = streamRef.current;
    if (!stream || isCapturingRef.current || isPausedRef.current || !isEnabledRef.current) {
      return;
    }

    const mimeType = pickSupportedMimeType();
    const options = mimeType ? { mimeType } : undefined;
    const recorder = new MediaRecorder(stream, options);
    mimeTypeRef.current = recorder.mimeType || mimeType || 'audio/mp4';
    chunksRef.current = [];
    discardNextStopRef.current = false;
    manualSendRef.current = false;
    const now = Date.now();
    captureStartRef.current = now;
    lastVoiceTimeRef.current = now;
    voicedMsRef.current = VAD_TICK_MS; // Count the trigger frame itself
    peakRmsRef.current = initialRms;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const mime = mimeTypeRef.current || 'audio/mp4';
      const blob = new Blob(chunksRef.current, { type: mime });
      chunksRef.current = [];
      mediaRecorderRef.current = null;
      isCapturingRef.current = false;
      setIsRecording(false);

      const durationMs = Date.now() - captureStartRef.current;
      const voicedMs = Math.round(voicedMsRef.current);
      const peakRms = Number(peakRmsRef.current.toFixed(3));
      const wasManual = manualSendRef.current;
      manualSendRef.current = false;

      let discardReason = '';
      if (discardNextStopRef.current) {
        discardReason = 'paused/muted';
      } else if (blob.size < (wasManual ? 1 : MIN_BLOB_BYTES)) {
        discardReason = `blob-small(${blob.size}B)`;
      } else if (!wasManual && durationMs < MIN_CAPTURE_MS) {
        discardReason = `too-short(${durationMs}ms)`;
      } else if (!wasManual && voicedMs < MIN_VOICED_MS) {
        discardReason = `low-voiced(${voicedMs}ms)`;
      }

      if (discardReason) {
        if (!discardNextStopRef.current) {
          console.warn('[Grinch Mic] Audio descartado:', discardReason, {
            durationMs,
            voicedMs,
            blobSize: blob.size,
            peakRms,
            noiseFloor: Number(noiseFloorRef.current.toFixed(3)),
          });
          lastRecorderDiag = {
            ...lastRecorderDiag,
            lastDiscard: `${discardReason} · ${durationMs}ms · peak ${peakRms}`,
            noiseFloor: Number(noiseFloorRef.current.toFixed(3)),
          };
        }
        return;
      }

      lastRecorderDiag = {
        ...lastRecorderDiag,
        lastSent: `${(durationMs / 1000).toFixed(1)}s · voz ${(voicedMs / 1000).toFixed(1)}s · ${Math.round(blob.size / 1024)}KB`,
        noiseFloor: Number(noiseFloorRef.current.toFixed(3)),
      };

      if (onUtteranceRef.current) {
        onUtteranceRef.current({ blob, mimeType: mime });
      }
    };

    mediaRecorderRef.current = recorder;
    isCapturingRef.current = true;
    setIsRecording(true);
    // Slightly larger timeslice (250ms) is more reliable on Safari MP4 and Android WebM
    recorder.start(250);
  }, []);

  const runVadLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser || !isEnabledRef.current) return;

    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    lastTickTimeRef.current = performance.now();

    vadTimerRef.current = setInterval(() => {
      if (!isEnabledRef.current || !analyserRef.current) {
        if (vadTimerRef.current) {
          clearInterval(vadTimerRef.current);
          vadTimerRef.current = null;
        }
        return;
      }

      const now = performance.now();
      const dt = Math.min(250, Math.max(0, now - lastTickTimeRef.current));
      lastTickTimeRef.current = now;

      if (isPausedRef.current) {
        setMicLevel(0);
        return;
      }

      analyserRef.current.getByteTimeDomainData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const norm = (dataArray[i] - 128) / 128;
        sum += norm * norm;
      }
      const rms = Math.sqrt(sum / dataArray.length);
      setMicLevel(Math.min(1, rms * 5));

      const startThreshold = Math.max(
        MIN_START_THRESHOLD,
        noiseFloorRef.current * START_NOISE_MULTIPLIER
      );
      const continueThreshold = Math.max(
        MIN_CONTINUE_THRESHOLD,
        noiseFloorRef.current * CONTINUE_NOISE_MULTIPLIER
      );

      const wallNow = Date.now();

      if (!isCapturingRef.current) {
        if (rms >= startThreshold) {
          beginCapture(rms);
        } else {
          // Adapt slowly to ambient noise when idle (clamped so loud spikes don't raise it)
          const clamped = Math.min(0.032, Math.max(0.005, rms));
          noiseFloorRef.current = noiseFloorRef.current * 0.96 + clamped * 0.04;
          lastRecorderDiag.noiseFloor = Number(noiseFloorRef.current.toFixed(3));
        }
      } else {
        if (rms > peakRmsRef.current) {
          peakRmsRef.current = rms;
        }
        if (rms >= continueThreshold) {
          lastVoiceTimeRef.current = wallNow;
          voicedMsRef.current += dt;
        }
        const silenceDuration = wallNow - lastVoiceTimeRef.current;
        const totalDuration = wallNow - captureStartRef.current;

        if (silenceDuration >= SILENCE_TO_SEND_MS || totalDuration >= MAX_UTTERANCE_MS) {
          stopActiveCapture(false, false);
        }
      }
    }, VAD_TICK_MS);
  }, [beginCapture, stopActiveCapture]);

  /**
   * Fully releases the hardware microphone stream so iOS/Android/Bluetooth exits
   * low-volume "voice call / HFP" mode and plays the Grinch's voice at full Media quality.
   */
  const releaseHardwareMic = useCallback(() => {
    setMicLevel(0);
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }

    stopActiveCapture(true, false);

    if (vadCtxRef.current) {
      try {
        vadCtxRef.current.close();
      } catch {
        // Ignore
      }
      vadCtxRef.current = null;
    }
    analyserRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, [stopActiveCapture]);

  const openHardwareMic = useCallback(async () => {
    if (streamRef.current || openingRef.current) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Tu navegador no permite usar el micrófono. Abre la app por HTTPS.');
    }

    openingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // If disabled or paused while awaiting getUserMedia, release immediately
      if (!isEnabledRef.current || isPausedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }

      streamRef.current = stream;
      noiseFloorRef.current = INITIAL_NOISE_FLOOR;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const vadCtx = new AudioCtx();
      if (vadCtx.state === 'suspended') {
        await vadCtx.resume().catch(() => {});
      }
      const source = vadCtx.createMediaStreamSource(stream);
      const analyser = vadCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);

      vadCtxRef.current = vadCtx;
      analyserRef.current = analyser;

      runVadLoop();
      return true;
    } finally {
      openingRef.current = false;
    }
  }, [runVadLoop]);

  const disableMic = useCallback(() => {
    isEnabledRef.current = false;
    isPausedRef.current = false;
    setMicEnabled(false);
    releaseHardwareMic();
  }, [releaseHardwareMic]);

  const enableMic = useCallback(async () => {
    if (isEnabledRef.current && streamRef.current) return true;
    isEnabledRef.current = true;
    isPausedRef.current = false;
    setMicEnabled(true);

    try {
      await openHardwareMic();
      return true;
    } catch (err) {
      isEnabledRef.current = false;
      setMicEnabled(false);
      releaseHardwareMic();
      throw err;
    }
  }, [openHardwareMic, releaseHardwareMic]);

  const pauseListening = useCallback(() => {
    isPausedRef.current = true;
    releaseHardwareMic();
  }, [releaseHardwareMic]);

  const resumeListening = useCallback(() => {
    isPausedRef.current = false;
    if (isEnabledRef.current && !streamRef.current) {
      openHardwareMic().catch((err) => {
        console.warn('No se pudo reabrir el micro automáticamente:', err);
      });
    }
  }, [openHardwareMic]);

  const forceSendNow = useCallback(() => {
    if (isCapturingRef.current) {
      stopActiveCapture(false, true);
    }
  }, [stopActiveCapture]);

  useEffect(() => {
    return () => {
      disableMic();
    };
  }, [disableMic]);

  return {
    micEnabled,
    isRecording,
    micLevel,
    enableMic,
    disableMic,
    pauseListening,
    resumeListening,
    forceSendNow,
  };
}
