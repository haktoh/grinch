import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  GRINCH_REACTIONS,
  INITIAL_GREETING,
  loadSettings,
  saveSettings,
} from './config/grinchConfig';
import { askGrinch, synthesizeWithGemini } from './services/geminiService';
import { playMicTick, playUnlockFanfare } from './services/audioEffects';
import { useLipSync } from './hooks/useLipSync';
import { useRecorder } from './hooks/useRecorder';
import { SnowCanvas } from './components/SnowCanvas';
import { GrinchStage } from './components/GrinchStage';
import { GrinchCartoon } from './components/GrinchCartoon';
import { GiftLocks } from './components/GiftLocks';
import { ConfigModal } from './components/ConfigModal';
import { EmergencyPanel } from './components/EmergencyPanel';

export default function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [started, setStarted] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);

  const [mood, setMood] = useState('mocking');
  const [subtitle, setSubtitle] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  const [unlockedCount, setUnlockedCount] = useState(0);
  const [justUnlocked, setJustUnlocked] = useState(0);
  const [attemptsOnCurrent, setAttemptsOnCurrent] = useState(0);
  const [history, setHistory] = useState([]);

  const tapTimesRef = useRef([]);
  const bannerTimerRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const isBusyRef = useRef(false);

  // Keep fresh refs for async VAD callback
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const historyRef = useRef(history);
  historyRef.current = history;
  const unlockedCountRef = useRef(unlockedCount);
  unlockedCountRef.current = unlockedCount;
  const attemptsRef = useRef(attemptsOnCurrent);
  attemptsRef.current = attemptsOnCurrent;

  const {
    audioCtxRef,
    ensureAudioContext,
    isSpeaking,
    level,
    lastTtsError,
    speak,
    playCachedAudio,
    stopSpeaking,
  } = useLipSync();

  const recorderRef = useRef(null);
  const preloadedIntroRef = useRef({ key: '', audio: null });
  const reactionCacheRef = useRef([]);
  const reactionIndexRef = useRef(0);
  const reactionLoadingRef = useRef(false);

  // Pre-load INITIAL_GREETING while on the welcome screen so tapping "Empezar" is instant (0s)
  // if the user pauses on the title screen; if tapped immediately, we stream instead of blocking!
  useEffect(() => {
    if (started || (settings.ttsProvider || 'gemini') !== 'gemini') return;
    const cacheKey = `${settings.geminiTtsModel || 'gemini-3.8-flash-tts'}|${settings.geminiTtsVoice || 'Algenib'}|${settings.geminiApiKey || 'proxy'}`;
    if (preloadedIntroRef.current.key === cacheKey) return;

    preloadedIntroRef.current = { key: cacheKey, audio: null };
    synthesizeWithGemini({
      apiKey: settings.geminiApiKey,
      text: INITIAL_GREETING,
      voiceName: settings.geminiTtsVoice || 'Algenib',
      ttsModel: settings.geminiTtsModel || 'gemini-3.8-flash-tts',
    })
      .then((audio) => {
        if (preloadedIntroRef.current.key === cacheKey && audio) {
          preloadedIntroRef.current.audio = audio;
        }
      })
      .catch(() => {});
  }, [started, settings.ttsProvider, settings.geminiTtsModel, settings.geminiTtsVoice, settings.geminiApiKey]);

  // Lazily warm up short 1s Grinch reaction grunts in the background (reused across turns)
  const warmUpReactions = useCallback(() => {
    const s = settingsRef.current;
    if ((s.ttsProvider || 'gemini') !== 'gemini' || reactionLoadingRef.current) return;
    if (reactionCacheRef.current.length >= GRINCH_REACTIONS.length) return;
    reactionLoadingRef.current = true;

    const nextIdx = reactionCacheRef.current.length;
    const phrase = GRINCH_REACTIONS[nextIdx];
    synthesizeWithGemini({
      apiKey: s.geminiApiKey,
      text: phrase,
      voiceName: s.geminiTtsVoice || 'Algenib',
      ttsModel: s.geminiTtsModel || 'gemini-3.8-flash-tts',
    })
      .then((audio) => {
        if (audio) reactionCacheRef.current.push(audio);
      })
      .catch(() => {})
      .finally(() => {
        reactionLoadingRef.current = false;
      });
  }, []);

  const showUnlockBanner = useCallback(
    (giftNum) => {
      setJustUnlocked(giftNum);
      playUnlockFanfare(audioCtxRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = setTimeout(() => {
        setJustUnlocked(0);
      }, 6500);
    },
    [audioCtxRef]
  );

  const scheduleResumeMic = useCallback(() => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    // Short tail delay so speaker reverb does not re-trigger VAD
    resumeTimerRef.current = setTimeout(() => {
      if (!isBusyRef.current && unlockedCountRef.current < 4) {
        recorderRef.current?.resumeListening();
      }
    }, 300);
  }, []);

  const handleUtterance = useCallback(
    async (result) => {
      if (isBusyRef.current || unlockedCountRef.current >= 4 || !result) return;
      isBusyRef.current = true;
      recorderRef.current?.pauseListening();
      playMicTick(audioCtxRef.current, false);
      setErrorMsg('');
      setIsThinking(true);

      const nextGiftNumber = unlockedCountRef.current + 1;
      const currentHistory = historyRef.current;
      const currentSettings = settingsRef.current;
      let unlockedNow = false;

      try {
        // Fire Gemini chat immediately AND play a cached 1s Grinch reaction grunt in parallel
        // so there is zero awkward silence while the real reply generates
        const askPromise = askGrinch({
          apiKey: currentSettings.geminiApiKey,
          model: currentSettings.chatModel,
          audioBlob: result.blob,
          audioMimeType: result.mimeType,
          history: currentHistory,
          nextGiftNumber,
          attemptsOnCurrentGift: attemptsRef.current,
        });

        let reactionPromise = Promise.resolve();
        if (reactionCacheRef.current.length > 0) {
          const cachedReaction =
            reactionCacheRef.current[reactionIndexRef.current % reactionCacheRef.current.length];
          reactionIndexRef.current += 1;
          reactionPromise = playCachedAudio(cachedReaction).catch(() => {});
        }

        const [response] = await Promise.all([askPromise, reactionPromise]);

        setMood(response.mood);
        setSubtitle(response.reply);

        const newHistory = [
          ...currentHistory,
          { role: 'user', text: `[Audio hablado por Sari intentando desbloquear el Paquete #${nextGiftNumber}]` },
          { role: 'model', text: response.reply },
        ];
        setHistory(newHistory);

        if (response.unlock_gift === nextGiftNumber) {
          unlockedNow = true;
          setUnlockedCount(nextGiftNumber);
          setAttemptsOnCurrent(0);
          showUnlockBanner(nextGiftNumber);
          // Auto-mute mic so Sari can open the physical gift without the Grinch interrupting
          recorderRef.current?.disableMic();
        } else {
          setAttemptsOnCurrent((n) => n + 1);
        }

        // Stream the real Grinch reply immediately
        await speak(response.reply, currentSettings);
        // Quietly cache one more reaction grunt for variety on future turns
        warmUpReactions();
      } catch (err) {
        console.error(err);
        setErrorMsg('Vaya, el Grinch se ha atragantado con un trozo de carbón. Inténtalo de nuevo.');
      } finally {
        setIsThinking(false);
        isBusyRef.current = false;
        if (!unlockedNow) {
          scheduleResumeMic();
        }
      }
    },
    [audioCtxRef, showUnlockBanner, speak, playCachedAudio, warmUpReactions, scheduleResumeMic]
  );

  const {
    micEnabled,
    isRecording,
    micLevel,
    enableMic,
    disableMic,
    pauseListening,
    resumeListening,
    forceSendNow,
  } = useRecorder({ onUtterance: handleUtterance });

  recorderRef.current = {
    enableMic,
    disableMic,
    pauseListening,
    resumeListening,
    forceSendNow,
  };

  const needsApiKey = !settings.geminiApiKey;

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      stopSpeaking();
      disableMic();
    };
  }, [stopSpeaking, disableMic]);

  const handleSaveSettings = (next) => {
    setSettings(next);
    saveSettings(next);
    // Clear cached reaction grunts if voice/model changed
    reactionCacheRef.current = [];
    preloadedIntroRef.current = { key: '', audio: null };
    setShowConfig(false);
    setErrorMsg('');
  };

  const speakSafely = useCallback(
    async (text, activeSettings) => {
      pauseListening();
      try {
        await speak(text, activeSettings);
      } finally {
        scheduleResumeMic();
      }
    },
    [pauseListening, speak, scheduleResumeMic]
  );

  const handleWakeUp = async () => {
    await ensureAudioContext();
    setStarted(true);
    setMood('mocking');
    setSubtitle(INITIAL_GREETING);
    setHistory([{ role: 'model', text: INITIAL_GREETING }]);

    // Pre-cache first 1s reaction grunt in the background so Turn #1 has instant feedback
    warmUpReactions();

    // Use preloaded intro audio ONLY if already finished (0ms!); otherwise stream immediately!
    if ((settings.ttsProvider || 'gemini') === 'gemini' && preloadedIntroRef.current.audio) {
      pauseListening();
      try {
        await playCachedAudio(preloadedIntroRef.current.audio);
        return;
      } finally {
        scheduleResumeMic();
      }
    }

    await speakSafely(INITIAL_GREETING, settings);
  };

  const handleSecretTap = () => {
    const now = Date.now();
    tapTimesRef.current = tapTimesRef.current.filter((t) => now - t < 900);
    tapTimesRef.current.push(now);
    if (tapTimesRef.current.length >= 3) {
      tapTimesRef.current = [];
      setShowEmergency(true);
    }
  };

  const handleForceUnlock = useCallback(async () => {
    if (unlockedCount >= 4) return;
    const next = unlockedCount + 1;
    setUnlockedCount(next);
    setAttemptsOnCurrent(0);
    setMood('defeated');
    disableMic();
    showUnlockBanner(next);

    const line =
      next < 4
        ? `Bah, qué pesada... vale, me rindo. Abre el paquete número ${next} de una vez y cuando termines vuelve a activar el micro para pelear por el siguiente.`
        : '¡Argh, insoportable! Toma el paquete número cuatro. Me has ganado la partida... ¡Felices Reyes, Sari! No te acostumbres.';

    setSubtitle(line);
    setHistory((prev) => [...prev, { role: 'model', text: line }]);
    await speakSafely(line, settings);
  }, [unlockedCount, disableMic, showUnlockBanner, speakSafely, settings]);

  const handleReset = () => {
    stopSpeaking();
    disableMic();
    isBusyRef.current = false;
    setIsThinking(false);
    setUnlockedCount(0);
    setJustUnlocked(0);
    setAttemptsOnCurrent(0);
    setErrorMsg('');
    setHistory([{ role: 'model', text: INITIAL_GREETING }]);
    setSubtitle(INITIAL_GREETING);
    if (started) {
      speakSafely(INITIAL_GREETING, settings);
    }
  };

  const handleReplayLast = () => {
    if (subtitle && !isBusyRef.current) {
      speakSafely(subtitle, settings);
    }
  };

  // Main hands-free mic button:
  // - If mic OFF -> enable hands-free listening
  // - If currently recording speech -> send immediately without waiting for silence
  // - If mic ON & idle listening -> mute/turn off mic
  const handleMainMicClick = async () => {
    if (isThinking || isSpeaking || unlockedCount >= 4) return;
    setErrorMsg('');
    await ensureAudioContext();

    if (!micEnabled) {
      stopSpeaking();
      try {
        const ok = await enableMic();
        if (ok) {
          playMicTick(audioCtxRef.current, true);
        }
      } catch (err) {
        setErrorMsg(err.message || 'No se pudo acceder al micrófono.');
      }
      return;
    }

    if (isRecording) {
      forceSendNow();
      return;
    }

    disableMic();
    playMicTick(audioCtxRef.current, false);
  };

  const handleMuteMic = () => {
    disableMic();
    playMicTick(audioCtxRef.current, false);
  };

  const allUnlocked = unlockedCount >= 4;
  const isWaitingForReply = isThinking && !isSpeaking;

  const getMainButtonLabel = () => {
    if (isSpeaking) return 'El Grinch está hablando...';
    if (isWaitingForReply) return 'El Grinch trama algo...';
    if (!micEnabled) return 'Activar micro';
    if (isRecording) return 'Te escucho... (pulsa para enviar ya)';
    return 'Micro activo · Habla libremente';
  };

  return (
    <div className="app-shell">
      <SnowCanvas />

      {/* Secret triple-tap zone (top-left corner) */}
      <button
        type="button"
        className="secret-hotspot"
        onClick={handleSecretTap}
        aria-label="Zona secreta"
      />

      {!started ? (
        <main className="welcome-screen">
          <div className="welcome-portrait">
            <GrinchCartoon mood="mocking" />
          </div>
          <h1 className="welcome-title">El Grinch</h1>
          <p className="welcome-subtitle">
            Sari, tus cuatro regalos de Reyes están secuestrados.
            ¿Serás capaz de convencerle para abrirlos?
          </p>

          <button type="button" className="wake-btn" onClick={handleWakeUp}>
            Empezar
          </button>
        </main>
      ) : (
        <main className="game-layout">
          <section className="stage-column">
            <GrinchStage
              mood={mood}
              level={level}
              isSpeaking={isSpeaking}
              isRecording={isRecording}
              isThinking={isWaitingForReply}
            />

            <div className="subtitle-box" aria-live="polite">
              <p>{subtitle || '...'}</p>
            </div>
          </section>

          <section className="controls-column">
            <GiftLocks unlockedCount={unlockedCount} justUnlocked={justUnlocked} />

            {errorMsg && <div className="error-toast">{errorMsg}</div>}
            {lastTtsError && <div className="tts-note">{lastTtsError}</div>}

            <div className="talk-area">
              {allUnlocked ? (
                <div className="done-card">
                  <h2>¡Felices Reyes, Sari!</h2>
                  <p>Los 4 paquetes son tuyos. Disfrútalos (y no hagas saltar los plomos).</p>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className={[
                      'talk-btn',
                      micEnabled && !isRecording && !isThinking && !isSpeaking ? 'is-listening' : '',
                      isRecording ? 'is-recording' : '',
                      isThinking || isSpeaking ? 'is-thinking' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    disabled={isThinking || isSpeaking}
                    onClick={handleMainMicClick}
                  >
                    <span
                      className={[
                        'rec-dot',
                        isRecording ? 'is-live' : micEnabled && !isThinking && !isSpeaking ? 'is-armed' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={
                        micEnabled && !isThinking && !isSpeaking
                          ? { transform: `scale(${1 + micLevel * 0.55})` }
                          : undefined
                      }
                      aria-hidden="true"
                    />
                    <span className="talk-text">{getMainButtonLabel()}</span>
                  </button>

                  <div className="secondary-actions">
                    {micEnabled && (
                      <button type="button" className="replay-btn" onClick={handleMuteMic}>
                        Silenciar micro
                      </button>
                    )}
                    <button
                      type="button"
                      className="replay-btn"
                      disabled={isThinking || isSpeaking}
                      onClick={handleReplayLast}
                    >
                      Repetir voz
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        </main>
      )}

      {showConfig && (
        <ConfigModal
          settings={settings}
          required={needsApiKey && !started}
          onSave={handleSaveSettings}
          onClose={() => setShowConfig(false)}
        />
      )}

      {showEmergency && (
        <EmergencyPanel
          unlockedCount={unlockedCount}
          onForceUnlock={handleForceUnlock}
          onReplayLast={handleReplayLast}
          onOpenConfig={() => setShowConfig(true)}
          onReset={handleReset}
          onClose={() => setShowEmergency(false)}
        />
      )}
    </div>
  );
}
