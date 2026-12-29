import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearProgress,
  INITIAL_GREETING,
  loadProgress,
  loadSettings,
  saveProgress,
  saveSettings,
} from './config/grinchConfig';
import { askGrinch, synthesizeWithGemini } from './services/geminiService';
import { playMicTick, playUnlockFanfare } from './services/audioEffects';
import { useLipSync } from './hooks/useLipSync';
import { useRecorder } from './hooks/useRecorder';
import { SnowCanvas } from './components/SnowCanvas';
import { ConfettiBurst } from './components/ConfettiBurst';
import { GrinchStage } from './components/GrinchStage';
import { GrinchCartoon } from './components/GrinchCartoon';
import { GiftLocks } from './components/GiftLocks';
import { ConfigModal } from './components/ConfigModal';
import { EmergencyPanel } from './components/EmergencyPanel';

export default function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [savedProgress] = useState(() => loadProgress());
  const [started, setStarted] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);

  const [mood, setMood] = useState(() => savedProgress?.mood || 'mocking');
  const [subtitle, setSubtitle] = useState(() => savedProgress?.subtitle || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  const [unlockedCount, setUnlockedCount] = useState(() => savedProgress?.unlockedCount || 0);
  const [justUnlocked, setJustUnlocked] = useState(0);
  const [confettiKey, setConfettiKey] = useState(0);
  const [unlockedHintGift, setUnlockedHintGift] = useState(0);
  const [attemptsOnCurrent, setAttemptsOnCurrent] = useState(
    () => savedProgress?.attemptsOnCurrent || 0
  );
  const [history, setHistory] = useState(() => savedProgress?.history || []);

  const tapTimesRef = useRef([]);
  const bannerTimerRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const isBusyRef = useRef(false);
  const turnGenRef = useRef(0);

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

  // Pre-load INITIAL_GREETING while on the welcome screen so tapping "Empezar" is instant (0s)
  // if the user pauses on the title screen; if tapped immediately, we stream instead of blocking!
  useEffect(() => {
    if (started || unlockedCount > 0 || history.length > 1 || (settings.ttsProvider || 'gemini') !== 'gemini') return;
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

  const showUnlockBanner = useCallback(
    (giftNum) => {
      setJustUnlocked(giftNum);
      setConfettiKey((k) => k + 1);
      setUnlockedHintGift(giftNum < 4 ? giftNum : 0);
      playUnlockFanfare(audioCtxRef.current);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(giftNum === 4 ? [90, 60, 90, 60, 160] : [80, 50, 120]);
        } catch {
          // Ignore vibration restrictions
        }
      }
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
      const myGen = turnGenRef.current;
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
        const response = await askGrinch({
          apiKey: currentSettings.geminiApiKey,
          model: currentSettings.chatModel,
          audioBlob: result.blob,
          audioMimeType: result.mimeType,
          history: currentHistory,
          nextGiftNumber,
          attemptsOnCurrentGift: attemptsRef.current,
        });

        // If admin forced unlock or reset while waiting, discard stale reply
        if (turnGenRef.current !== myGen) return;

        setMood(response.mood);
        setSubtitle(response.reply);

        const sariLine = response.user_transcript
          ? `Sari (Paquete #${nextGiftNumber}): "${response.user_transcript}"`
          : `[Audio hablado por Sari intentando desbloquear el Paquete #${nextGiftNumber}]`;

        const newHistory = [
          ...currentHistory,
          { role: 'user', text: sariLine },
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
      } catch (err) {
        if (turnGenRef.current !== myGen) return;
        console.error(err);
        setErrorMsg('Vaya, el Grinch se ha atragantado con un trozo de carbón. Inténtalo de nuevo.');
      } finally {
        if (turnGenRef.current === myGen) {
          setIsThinking(false);
          isBusyRef.current = false;
          if (!unlockedNow) {
            scheduleResumeMic();
          }
        }
      }
    },
    [audioCtxRef, showUnlockBanner, speak, scheduleResumeMic]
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

  // Persist progress so accidental iPad/Android refresh or lock never loses unlocked gifts
  useEffect(() => {
    if (!started) return;
    saveProgress({
      unlockedCount,
      attemptsOnCurrent,
      history: history.slice(-24),
      mood,
      subtitle,
    });
  }, [started, unlockedCount, attemptsOnCurrent, history, mood, subtitle]);

  // Keep iPad / Android screen awake while playing
  useEffect(() => {
    if (!started || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let wakeLock = null;
    let active = true;

    const requestLock = async () => {
      try {
        if (active && document.visibilityState === 'visible') {
          wakeLock = await navigator.wakeLock.request('screen');
        }
      } catch {
        // Ignore if battery saver or unsupported browser denies wake lock
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestLock();
      }
    };

    requestLock();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
    };
  }, [started]);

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

  const hasSavedProgress = unlockedCount > 0 || history.length > 1;

  const handleWakeUp = async () => {
    await ensureAudioContext();
    setStarted(true);

    // If resuming after a refresh/reload, restore state cleanly without replaying intro
    if (hasSavedProgress) {
      if (!subtitle) {
        setSubtitle(
          unlockedCount >= 4
            ? '¡Felices Reyes, Sari! Los 4 paquetes ya son tuyos.'
            : `Seguimos donde lo dejamos, Sari. Activa el micro para pelear por el paquete número ${unlockedCount + 1}.`
        );
      }
      return;
    }

    setMood('mocking');
    setSubtitle(INITIAL_GREETING);
    setHistory([{ role: 'model', text: INITIAL_GREETING }]);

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
    turnGenRef.current += 1;
    stopSpeaking();
    disableMic();
    isBusyRef.current = false;
    setIsThinking(false);
    setErrorMsg('');

    const next = unlockedCount + 1;
    setUnlockedCount(next);
    setAttemptsOnCurrent(0);
    setMood('defeated');
    showUnlockBanner(next);

    const line =
      next < 4
        ? `Bah, qué pesada... vale, me rindo. Abre el paquete número ${next} de una vez y cuando termines vuelve a activar el micro para pelear por el siguiente.`
        : '¡Argh, insoportable! Toma el paquete número cuatro. Me has ganado la partida... ¡Felices Reyes, Sari! No te acostumbres.';

    setSubtitle(line);
    setHistory((prev) => [...prev, { role: 'model', text: line }]);
    await speakSafely(line, settings);
  }, [unlockedCount, stopSpeaking, disableMic, showUnlockBanner, speakSafely, settings]);

  const handleReset = () => {
    turnGenRef.current += 1;
    stopSpeaking();
    disableMic();
    clearProgress();
    isBusyRef.current = false;
    setIsThinking(false);
    setMood('mocking');
    setUnlockedCount(0);
    setJustUnlocked(0);
    setUnlockedHintGift(0);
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
      setUnlockedHintGift(0);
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
      <ConfettiBurst triggerKey={confettiKey} isGrandFinale={unlockedCount >= 4} />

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
            {hasSavedProgress ? `Continuar (${unlockedCount}/4)` : 'Empezar'}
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
            {unlockedHintGift > 0 && !micEnabled && !allUnlocked && (
              <div className="mic-hint" role="status">
                Abre el Paquete #{unlockedHintGift} y pulsa «Activar micro» cuando estés lista para el siguiente.
              </div>
            )}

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
          required={false}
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
