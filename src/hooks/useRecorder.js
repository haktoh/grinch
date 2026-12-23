import { useCallback, useEffect, useRef, useState } from 'react';

function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/aac',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

// Local VAD tuning (zero network / zero tokens during silence)
const SPEECH_START_THRESHOLD = 0.028;
const SPEECH_CONTINUE_THRESHOLD = 0.022;
const SILENCE_TO_SEND_MS = 950;
const MIN_SPEECH_MS = 350;
const MAX_UTTERANCE_MS = 25000;

/**
 * Hands-free local VAD recorder with manual "send now" override.
 * Keeps the mic stream open while enabled, monitors RMS volume locally,
 * auto-records when voice starts, and auto-sends after ~1.25s of silence.
 * Pauses automatically while the Grinch is thinking or speaking to avoid echo.
 */
export function useRecorder({ onUtterance }) {
  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;

  const streamRef = useRef(null);
  const vadCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);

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
  const lastFrameTimeRef = useRef(0);
  const discardNextStopRef = useRef(false);

  const [micEnabled, setMicEnabled] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const stopActiveCapture = useCallback((discard = false) => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      isCapturingRef.current = false;
      setIsRecording(false);
      return;
    }
    discardNextStopRef.current = discard;
    isCapturingRef.current = false;
    setIsRecording(false);
    try {
      recorder.stop();
    } catch {
      mediaRecorderRef.current = null;
    }
  }, []);

  const beginCapture = useCallback(() => {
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
    captureStartRef.current = Date.now();
    lastVoiceTimeRef.current = Date.now();
    voicedMsRef.current = 0;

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
      const shouldDiscard =
        discardNextStopRef.current ||
        durationMs < MIN_SPEECH_MS ||
        voicedMsRef.current < 180 ||
        blob.size < 450;

      if (!shouldDiscard && onUtteranceRef.current) {
        onUtteranceRef.current({ blob, mimeType: mime });
      }
    };

    mediaRecorderRef.current = recorder;
    isCapturingRef.current = true;
    setIsRecording(true);
    recorder.start(100);
  }, []);

  const runVadLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser || !isEnabledRef.current) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    lastFrameTimeRef.current = performance.now();

    const tick = (now) => {
      if (!isEnabledRef.current || !analyserRef.current) return;
      const dt = Math.min(100, Math.max(0, now - lastFrameTimeRef.current));
      lastFrameTimeRef.current = now;

      if (isPausedRef.current) {
        setMicLevel(0);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      analyser.getByteTimeDomainData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const norm = (dataArray[i] - 128) / 128;
        sum += norm * norm;
      }
      const rms = Math.sqrt(sum / dataArray.length);
      setMicLevel(Math.min(1, rms * 5));

      const wallNow = Date.now();

      if (!isCapturingRef.current) {
        if (rms >= SPEECH_START_THRESHOLD) {
          beginCapture();
        }
      } else {
        if (rms >= SPEECH_CONTINUE_THRESHOLD) {
          lastVoiceTimeRef.current = wallNow;
          voicedMsRef.current += dt;
        }
        const silenceDuration = wallNow - lastVoiceTimeRef.current;
        const totalDuration = wallNow - captureStartRef.current;

        if (silenceDuration >= SILENCE_TO_SEND_MS || totalDuration >= MAX_UTTERANCE_MS) {
          stopActiveCapture(false);
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [beginCapture, stopActiveCapture]);

  /**
   * Fully releases the hardware microphone stream so iOS/Android/Bluetooth exits
   * low-volume "voice call / HFP" mode and plays the Grinch's voice at full Media quality.
   */
  const releaseHardwareMic = useCallback(() => {
    setMicLevel(0);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    stopActiveCapture(true);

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
      // Ensure voicedMs passes threshold if user manually taps "Enviar ya"
      voicedMsRef.current = Math.max(voicedMsRef.current, 250);
      stopActiveCapture(false);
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
