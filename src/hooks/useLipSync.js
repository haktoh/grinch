import { useCallback, useRef, useState } from 'react';
import {
  streamGeminiTts,
  synthesizeWithElevenLabs,
  synthesizeWithGemini,
} from '../services/geminiService';

/**
 * Converts little-endian 16-bit signed PCM bytes into a Web Audio AudioBuffer.
 */
function pcm16BytesToAudioBuffer(ctx, pcmBytes, sampleRate = 24000) {
  const sampleCount = Math.floor(pcmBytes.byteLength / 2);
  const audioBuffer = ctx.createBuffer(1, Math.max(1, sampleCount), sampleRate);
  const channelData = audioBuffer.getChannelData(0);
  const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, sampleCount * 2);

  for (let i = 0; i < sampleCount; i++) {
    channelData[i] = view.getInt16(i * 2, true) / 32768;
  }
  return audioBuffer;
}

/**
 * Safari-safe audio playback with smooth amplitude tracking (0..1),
 * true gapless WebAudio PCM streaming for Gemini 3.8 TTS,
 * and instant cached buffer playback for preloaded intro / Grinch reactions.
 */
export function useLipSync() {
  const audioCtxRef = useRef(null);
  const activeSourcesRef = useRef([]);
  const audioElRef = useRef(null);
  const rafRef = useRef(null);
  const fallbackIntervalRef = useRef(null);
  const currentUrlRef = useRef(null);
  const speakSessionRef = useRef(0);
  const streamAbortRef = useRef(null);
  const resolvePendingRef = useRef(null);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [level, setLevel] = useState(0); // Smooth 0..1 amplitude
  const [lastTtsError, setLastTtsError] = useState('');

  const ensureAudioContext = useCallback(async () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtxRef.current && AudioCtx) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      try {
        await Promise.race([
          audioCtxRef.current.resume(),
          new Promise((resolve) => setTimeout(resolve, 1500)),
        ]);
      } catch {
        // Will retry on next user gesture
      }
    }
    return audioCtxRef.current;
  }, []);

  const stopActivePlaybackNodes = useCallback(() => {
    if (streamAbortRef.current) {
      try {
        streamAbortRef.current.abort();
      } catch {
        // Ignore
      }
      streamAbortRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (fallbackIntervalRef.current) {
      clearInterval(fallbackIntervalRef.current);
      fallbackIntervalRef.current = null;
    }
    if (activeSourcesRef.current.length > 0) {
      for (const src of activeSourcesRef.current) {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch {
          // Ignore
        }
      }
      activeSourcesRef.current = [];
    }
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.src = '';
      } catch {
        // Ignore
      }
      audioElRef.current = null;
    }
    if (currentUrlRef.current) {
      try {
        URL.revokeObjectURL(currentUrlRef.current);
      } catch {
        // Ignore
      }
      currentUrlRef.current = null;
    }
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    if (resolvePendingRef.current) {
      const done = resolvePendingRef.current;
      resolvePendingRef.current = null;
      done();
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    speakSessionRef.current += 1;
    stopActivePlaybackNodes();
    setLevel(0);
    setIsSpeaking(false);
  }, [stopActivePlaybackNodes]);

  const startAnalyserLoop = useCallback((analyser) => {
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    let smoothLevel = 0;

    const tick = () => {
      analyser.getByteTimeDomainData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const norm = (dataArray[i] - 128) / 128;
        sum += norm * norm;
      }
      const rms = Math.sqrt(sum / dataArray.length);
      const target = Math.min(1, rms * 3.6);
      const alpha = target > smoothLevel ? 0.44 : 0.22;
      smoothLevel += (target - smoothLevel) * alpha;
      setLevel(smoothLevel);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text) => {
      return new Promise((resolve) => {
        if (!('speechSynthesis' in window)) {
          resolve();
          return;
        }
        stopActivePlaybackNodes();

        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'es-ES';
        utter.pitch = 0.72;
        utter.rate = 0.96;

        const voices = window.speechSynthesis.getVoices();
        const esVoice =
          voices.find((v) => v.lang === 'es-ES' && /jorge|pablo|diego|carlos|enrique|male/i.test(v.name)) ||
          voices.find((v) => v.lang === 'es-ES') ||
          voices.find((v) => v.lang.startsWith('es'));
        if (esVoice) utter.voice = esVoice;

        utter.onstart = () => {
          setIsSpeaking(true);
          let phase = 0;
          fallbackIntervalRef.current = setInterval(() => {
            phase += 0.45;
            setLevel(0.25 + Math.abs(Math.sin(phase)) * 0.4);
          }, 90);
        };

        const finish = () => {
          if (fallbackIntervalRef.current) {
            clearInterval(fallbackIntervalRef.current);
            fallbackIntervalRef.current = null;
          }
          setLevel(0);
          setIsSpeaking(false);
          resolve();
        };

        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);
      });
    },
    [stopActivePlaybackNodes]
  );

  const playAudioBuffer = useCallback(
    async (arrayBuffer, mimeType = 'audio/wav', { keepSpeakingOnEnd = false } = {}) => {
      const ctx = await ensureAudioContext();
      stopActivePlaybackNodes();

      // Primary path: Web Audio API decode + smooth AnalyserNode RMS
      if (ctx) {
        try {
          const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
          const source = ctx.createBufferSource();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.55;

          source.buffer = decoded;
          source.connect(analyser);
          analyser.connect(ctx.destination);
          activeSourcesRef.current = [source];
          setIsSpeaking(true);

          return await new Promise((resolve) => {
            const finish = () => {
              if (resolvePendingRef.current === finish) {
                resolvePendingRef.current = null;
              }
              if (rafRef.current) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
              }
              activeSourcesRef.current = [];
              setLevel(0);
              if (!keepSpeakingOnEnd) {
                setIsSpeaking(false);
              }
              resolve();
            };
            resolvePendingRef.current = finish;
            source.onended = finish;
            startAnalyserLoop(analyser);
            source.start(0);
          });
        } catch (decodeErr) {
          console.warn('decodeAudioData falló, probando <audio>:', decodeErr);
        }
      }

      // Secondary path: standard HTML <audio> element (very reliable on Safari/iPad)
      const blob = new Blob([arrayBuffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      currentUrlRef.current = url;
      const audio = new Audio(url);
      audio.playsInline = true;
      audioElRef.current = audio;

      return new Promise((resolve, reject) => {
        audio.onplay = () => {
          setIsSpeaking(true);
          let phase = 0;
          fallbackIntervalRef.current = setInterval(() => {
            phase += 0.4;
            setLevel(0.28 + Math.abs(Math.sin(phase)) * 0.42);
          }, 85);
        };
        const cleanup = () => {
          if (fallbackIntervalRef.current) {
            clearInterval(fallbackIntervalRef.current);
            fallbackIntervalRef.current = null;
          }
          setLevel(0);
          if (!keepSpeakingOnEnd) {
            setIsSpeaking(false);
          }
          if (currentUrlRef.current) {
            URL.revokeObjectURL(currentUrlRef.current);
            currentUrlRef.current = null;
          }
          audioElRef.current = null;
        };
        audio.onended = () => {
          cleanup();
          resolve();
        };
        audio.onerror = (e) => {
          cleanup();
          reject(e);
        };
        audio.play().catch((err) => {
          cleanup();
          reject(err);
        });
      });
    },
    [ensureAudioContext, stopActivePlaybackNodes, startAnalyserLoop]
  );

  /**
   * Plays a pre-fetched / cached WAV/MP3 buffer immediately (0 ms network wait)
   * with full lip-sync tracking. Used for preloaded intro and instant Grinch grunts.
   */
  const playCachedAudio = useCallback(
    async ({ buffer, mimeType = 'audio/wav' }) => {
      const mySession = speakSessionRef.current + 1;
      speakSessionRef.current = mySession;
      await playAudioBuffer(buffer, mimeType);
      if (speakSessionRef.current === mySession) {
        setLevel(0);
        setIsSpeaking(false);
      }
    },
    [playAudioBuffer]
  );

  /**
   * Streams PCM16 chunks from Gemini TTS and schedules them gaplessly on Web Audio API.
   * Starts speaking as soon as the first ~200ms chunk arrives (~1-1.5s TTFA).
   */
  const speakWithGeminiStream = useCallback(
    async ({ text, settings, mySession }) => {
      const ctx = await ensureAudioContext();
      if (!ctx) {
        throw new Error('AudioContext no disponible para streaming');
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      analyser.connect(ctx.destination);

      const abortController = new AbortController();
      streamAbortRef.current = abortController;

      let nextStartTime = 0;
      let startedPlayback = false;
      let streamFinished = false;
      let pendingCount = 0;
      let resolvePlaybackDone;
      const playbackDonePromise = new Promise((resolve) => {
        resolvePlaybackDone = () => {
          if (resolvePendingRef.current === resolvePlaybackDone) {
            resolvePendingRef.current = null;
          }
          resolve();
        };
      });
      resolvePendingRef.current = resolvePlaybackDone;

      const maybeFinish = () => {
        if (streamFinished && pendingCount <= 0) {
          resolvePlaybackDone();
        }
      };

      const schedulePcmChunk = ({ pcmBytes, sampleRate }) => {
        if (speakSessionRef.current !== mySession) return;
        const audioBuffer = pcm16BytesToAudioBuffer(ctx, pcmBytes, sampleRate);
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(analyser);

        const now = ctx.currentTime;
        if (!startedPlayback) {
          startedPlayback = true;
          // 110ms initial jitter cushion so rapid burst chunks play butter-smooth
          nextStartTime = now + 0.11;
          setIsSpeaking(true);
          startAnalyserLoop(analyser);
        } else if (nextStartTime < now + 0.02) {
          nextStartTime = now + 0.02;
        }

        const startAt = nextStartTime;
        nextStartTime = startAt + audioBuffer.duration;
        pendingCount += 1;
        activeSourcesRef.current.push(source);

        source.onended = () => {
          pendingCount -= 1;
          activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
          maybeFinish();
        };

        source.start(startAt);
      };

      try {
        await streamGeminiTts({
          apiKey: settings.geminiApiKey,
          text,
          voiceName: settings.geminiTtsVoice || 'Algenib',
          ttsModel: settings.geminiTtsModel || 'gemini-3.8-flash-tts',
          onPcmChunk: schedulePcmChunk,
          signal: abortController.signal,
        });
      } finally {
        streamFinished = true;
        if (streamAbortRef.current === abortController) {
          streamAbortRef.current = null;
        }
      }

      if (!startedPlayback) {
        throw new Error('Stream terminó sin audio');
      }

      maybeFinish();
      await playbackDonePromise;

      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      try {
        analyser.disconnect();
      } catch {
        // Ignore
      }
    },
    [ensureAudioContext, startAnalyserLoop]
  );

  const speak = useCallback(
    async (text, settings) => {
      const mySession = speakSessionRef.current + 1;
      speakSessionRef.current = mySession;
      stopActivePlaybackNodes();

      const provider = settings.ttsProvider || 'gemini';
      setLastTtsError('');

      try {
        if (provider === 'browser') {
          await speakWithBrowserFallback(text);
          return;
        }

        if (provider === 'elevenlabs' && settings.elevenLabsApiKey && settings.elevenLabsVoiceId) {
          const audioBuffer = await synthesizeWithElevenLabs({
            apiKey: settings.elevenLabsApiKey,
            voiceId: settings.elevenLabsVoiceId,
            text,
          });
          if (speakSessionRef.current !== mySession) return;
          await playAudioBuffer(audioBuffer, 'audio/mpeg');
          return;
        }

        // Primary Gemini path: real-time SSE PCM streaming
        try {
          await speakWithGeminiStream({ text, settings, mySession });
          return;
        } catch (streamErr) {
          if (speakSessionRef.current !== mySession) return;
          console.warn('Streaming TTS falló, usando descarga estándar:', streamErr);
        }

        // Fallback Gemini path: standard non-streaming generateContent
        const { buffer, mimeType } = await synthesizeWithGemini({
          apiKey: settings.geminiApiKey,
          text,
          voiceName: settings.geminiTtsVoice || 'Algenib',
          ttsModel: settings.geminiTtsModel || 'gemini-3.8-flash-tts',
        });
        if (speakSessionRef.current !== mySession) return;
        await playAudioBuffer(buffer, mimeType);
        return;
      } catch (err) {
        if (speakSessionRef.current !== mySession) return;
        const msg = err?.message || 'Error desconocido en TTS';
        console.warn('TTS falló, usando voz del navegador como fallback:', err);
        setLastTtsError(`Usando voz local (${msg})`);
        await speakWithBrowserFallback(text);
      } finally {
        if (speakSessionRef.current === mySession) {
          setLevel(0);
          setIsSpeaking(false);
        }
      }
    },
    [playAudioBuffer, speakWithBrowserFallback, speakWithGeminiStream, stopActivePlaybackNodes]
  );

  return {
    audioCtxRef,
    ensureAudioContext,
    isSpeaking,
    level,
    lastTtsError,
    speak,
    playCachedAudio,
    stopSpeaking,
  };
}
