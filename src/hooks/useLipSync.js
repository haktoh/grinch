import { useCallback, useRef, useState } from 'react';
import { synthesizeWithElevenLabs, synthesizeWithGemini } from '../services/geminiService';

/**
 * Splits a multi-sentence reply into balanced speech chunks so chunk #1
 * starts playing in ~1.5-2.5s while chunks #2+ synthesize in parallel.
 */
function splitIntoSpeechChunks(text) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= 105) return [clean];

  const rawSentences = clean
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawSentences.length <= 1) return [clean];

  const chunks = [];
  for (const sentence of rawSentences) {
    if (chunks.length === 0) {
      chunks.push(sentence);
    } else if (chunks[chunks.length - 1].length < 40) {
      // Merge tiny exclamations like "¡Aja!" into the first sentence for natural acting
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${sentence}`;
    } else if (chunks.length >= 3) {
      // Cap at 3 chunks so we keep prosody smooth and API calls tight
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${sentence}`;
    } else {
      chunks.push(sentence);
    }
  }

  return chunks;
}

/**
 * Safari-safe audio playback with smooth amplitude tracking (0..1)
 * and parallel sentence pipelining for low time-to-first-audio.
 */
export function useLipSync() {
  const audioCtxRef = useRef(null);
  const sourceRef = useRef(null);
  const audioElRef = useRef(null);
  const rafRef = useRef(null);
  const fallbackIntervalRef = useRef(null);
  const currentUrlRef = useRef(null);
  const speakSessionRef = useRef(0);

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

  const stopActivePlaybackNodes = useCallback(() => {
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
  }, []);

  const stopSpeaking = useCallback(() => {
    speakSessionRef.current += 1;
    stopActivePlaybackNodes();
    setLevel(0);
    setIsSpeaking(false);
  }, [stopActivePlaybackNodes]);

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
              if (!keepSpeakingOnEnd) {
                setIsSpeaking(false);
              }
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
    [ensureAudioContext, stopActivePlaybackNodes]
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

        // Parallel sentence pipelining for Gemini TTS:
        // Fire all sentence chunks simultaneously, start playing chunk 0 the instant it arrives!
        const chunks = splitIntoSpeechChunks(text);
        const voiceName = settings.geminiTtsVoice || 'Algenib';
        const ttsModel = settings.geminiTtsModel || 'gemini-3.8-flash-tts';
        const chunkPromises = chunks.map((chunkText) =>
          synthesizeWithGemini({
            apiKey: settings.geminiApiKey,
            text: chunkText,
            voiceName,
            ttsModel,
          })
        );

        for (let i = 0; i < chunkPromises.length; i++) {
          if (speakSessionRef.current !== mySession) return;
          const { buffer, mimeType } = await chunkPromises[i];
          if (speakSessionRef.current !== mySession) return;
          await playAudioBuffer(buffer, mimeType, {
            keepSpeakingOnEnd: i < chunkPromises.length - 1,
          });
        }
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
    [playAudioBuffer, speakWithBrowserFallback, stopActivePlaybackNodes]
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
