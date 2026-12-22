import { useCallback, useRef, useState } from 'react';
import { synthesizeWithElevenLabs, synthesizeWithGemini } from '../services/geminiService';

/**
 * Safari-safe audio playback with smooth amplitude tracking (0..1)
 * instead of exaggerated mouth flapping.
 */
export function useLipSync() {
  const audioCtxRef = useRef(null);
  const sourceRef = useRef(null);
  const audioElRef = useRef(null);
  const rafRef = useRef(null);
  const fallbackIntervalRef = useRef(null);
  const currentUrlRef = useRef(null);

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
        await audioCtxRef.current.resume();
      } catch {
        // Will retry on next user gesture
      }
    }
    return audioCtxRef.current;
  }, []);

  const stopSpeaking = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (fallbackIntervalRef.current) {
      clearInterval(fallbackIntervalRef.current);
      fallbackIntervalRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceRef.current = null;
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
    setLevel(0);
    setIsSpeaking(false);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text) => {
      return new Promise((resolve) => {
        if (!('speechSynthesis' in window)) {
          resolve();
          return;
        }
        stopSpeaking();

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
    [stopSpeaking]
  );

  const playAudioBuffer = useCallback(
    async (arrayBuffer, mimeType = 'audio/wav') => {
      const ctx = await ensureAudioContext();
      stopSpeaking();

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
          sourceRef.current = source;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          let smoothLevel = 0;
          setIsSpeaking(true);

          const tick = () => {
            analyser.getByteTimeDomainData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const norm = (dataArray[i] - 128) / 128;
              sum += norm * norm;
            }
            const rms = Math.sqrt(sum / dataArray.length);
            const target = Math.min(1, rms * 3.6);
            // Smooth asymmetric envelope: snappy open on syllables, natural close between words
            const alpha = target > smoothLevel ? 0.44 : 0.22;
            smoothLevel += (target - smoothLevel) * alpha;
            setLevel(smoothLevel);
            rafRef.current = requestAnimationFrame(tick);
          };

          return await new Promise((resolve) => {
            source.onended = () => {
              if (rafRef.current) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
              }
              sourceRef.current = null;
              setLevel(0);
              setIsSpeaking(false);
              resolve();
            };
            rafRef.current = requestAnimationFrame(tick);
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
          setIsSpeaking(false);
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
    [ensureAudioContext, stopSpeaking]
  );

  const speak = useCallback(
    async (text, settings) => {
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
          await playAudioBuffer(audioBuffer, 'audio/mpeg');
          return;
        }

        if (settings.geminiApiKey) {
          const { buffer, mimeType } = await synthesizeWithGemini({
            apiKey: settings.geminiApiKey,
            text,
            voiceName: settings.geminiTtsVoice || 'Algenib',
          });
          await playAudioBuffer(buffer, mimeType);
          return;
        }

        throw new Error('Sin clave TTS configurada');
      } catch (err) {
        const msg = err?.message || 'Error desconocido en TTS';
        console.warn('TTS falló, usando voz del navegador como fallback:', err);
        setLastTtsError(`Usando voz local (${msg})`);
        await speakWithBrowserFallback(text);
      }
    },
    [playAudioBuffer, speakWithBrowserFallback]
  );

  return {
    audioCtxRef,
    ensureAudioContext,
    isSpeaking,
    level,
    lastTtsError,
    speak,
    stopSpeaking,
  };
}
