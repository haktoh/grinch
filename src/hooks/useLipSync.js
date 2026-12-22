import { useCallback, useRef, useState } from 'react';
import { synthesizeWithElevenLabs, synthesizeWithGemini } from '../services/geminiService';

/**
 * Manages a single Safari-safe AudioContext + AnalyserNode for lip-sync
 * and falls back gracefully to window.speechSynthesis with simulated mouth movement.
 */
export function useLipSync() {
  const audioCtxRef = useRef(null);
  const sourceRef = useRef(null);
  const rafRef = useRef(null);
  const fallbackIntervalRef = useRef(null);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(false);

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
        // Already stopped
      }
      sourceRef.current = null;
    }
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setMouthOpen(false);
    setIsSpeaking(false);
  }, []);

  const speakWithBrowserFallback = useCallback((text) => {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        resolve();
        return;
      }
      stopSpeaking();
      setIsSpeaking(true);

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-ES';
      utter.pitch = 0.68; // Grumpier, deeper voice
      utter.rate = 0.96;

      const voices = window.speechSynthesis.getVoices();
      const esVoice =
        voices.find((v) => v.lang === 'es-ES' && /jorge|pablo|diego|carlos|enrique|male/i.test(v.name)) ||
        voices.find((v) => v.lang === 'es-ES') ||
        voices.find((v) => v.lang.startsWith('es'));
      if (esVoice) utter.voice = esVoice;

      // Simulated mouth movement while browser speaks
      fallbackIntervalRef.current = setInterval(() => {
        setMouthOpen((prev) => !prev);
      }, 145);

      const finish = () => {
        if (fallbackIntervalRef.current) {
          clearInterval(fallbackIntervalRef.current);
          fallbackIntervalRef.current = null;
        }
        setMouthOpen(false);
        setIsSpeaking(false);
        resolve();
      };

      utter.onend = finish;
      utter.onerror = finish;
      window.speechSynthesis.speak(utter);
    });
  }, [stopSpeaking]);

  const playArrayBuffer = useCallback(
    async (arrayBuffer, threshold = 0.045) => {
      const ctx = await ensureAudioContext();
      if (!ctx) throw new Error('AudioContext no disponible');

      stopSpeaking();

      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const source = ctx.createBufferSource();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.25;

      source.buffer = decoded;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      sourceRef.current = source;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      setIsSpeaking(true);

      const tick = () => {
        analyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const norm = (dataArray[i] - 128) / 128;
          sum += norm * norm;
        }
        const rms = Math.sqrt(sum / dataArray.length);
        setMouthOpen(rms > threshold);
        rafRef.current = requestAnimationFrame(tick);
      };

      return new Promise((resolve) => {
        source.onended = () => {
          if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          sourceRef.current = null;
          setMouthOpen(false);
          setIsSpeaking(false);
          resolve();
        };
        rafRef.current = requestAnimationFrame(tick);
        source.start(0);
      });
    },
    [ensureAudioContext, stopSpeaking]
  );

  const speak = useCallback(
    async (text, settings) => {
      const provider = settings.ttsProvider || 'gemini';
      const threshold = Number(settings.lipSyncThreshold) || 0.045;

      try {
        if (provider === 'browser') {
          await speakWithBrowserFallback(text);
          return;
        }

        let audioBuffer = null;
        if (provider === 'elevenlabs' && settings.elevenLabsApiKey && settings.elevenLabsVoiceId) {
          audioBuffer = await synthesizeWithElevenLabs({
            apiKey: settings.elevenLabsApiKey,
            voiceId: settings.elevenLabsVoiceId,
            text,
          });
        } else if (settings.geminiApiKey) {
          audioBuffer = await synthesizeWithGemini({
            apiKey: settings.geminiApiKey,
            text,
            voiceName: settings.geminiTtsVoice || 'Algenib',
          });
        } else {
          throw new Error('Sin clave TTS');
        }

        await playArrayBuffer(audioBuffer, threshold);
      } catch (err) {
        console.warn('TTS fallo, usando voz del navegador como fallback:', err);
        await speakWithBrowserFallback(text);
      }
    },
    [playArrayBuffer, speakWithBrowserFallback]
  );

  return {
    audioCtxRef,
    ensureAudioContext,
    isSpeaking,
    mouthOpen,
    speak,
    stopSpeaking,
  };
}
