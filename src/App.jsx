import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  INITIAL_GREETING,
  loadSettings,
  saveSettings,
} from './config/grinchConfig';
import { askGrinch } from './services/geminiService';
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

  const { audioCtxRef, ensureAudioContext, isSpeaking, level, lastTtsError, speak, stopSpeaking } =
    useLipSync();
  const { isRecording, startRecording, stopRecording, cancelRecording } = useRecorder();

  const needsApiKey = !settings.geminiApiKey;

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      stopSpeaking();
      cancelRecording();
    };
  }, [stopSpeaking, cancelRecording]);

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

  const handleSaveSettings = (next) => {
    setSettings(next);
    saveSettings(next);
    setShowConfig(false);
    setErrorMsg('');
  };

  const handleWakeUp = async () => {
    await ensureAudioContext();
    if (!settings.geminiApiKey) {
      setShowConfig(true);
      return;
    }
    setStarted(true);
    setMood('mocking');
    setSubtitle(INITIAL_GREETING);
    setHistory([{ role: 'model', text: INITIAL_GREETING }]);
    await speak(INITIAL_GREETING, settings);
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
    showUnlockBanner(next);

    const line =
      next < 4
        ? `Bah, qué pesada... vale, me rindo. Abre el paquete número ${next} de una vez y luego vuelve a hablarme para pelear por el siguiente.`
        : '¡Argh, insoportable! Toma el paquete número cuatro. Me has ganado la partida... ¡Felices Reyes, Sari! No te acostumbres.';

    setSubtitle(line);
    setHistory((prev) => [...prev, { role: 'model', text: line }]);
    await speak(line, settings);
  }, [unlockedCount, showUnlockBanner, speak, settings]);

  const handleReset = () => {
    stopSpeaking();
    cancelRecording();
    setUnlockedCount(0);
    setJustUnlocked(0);
    setAttemptsOnCurrent(0);
    setErrorMsg('');
    setHistory([{ role: 'model', text: INITIAL_GREETING }]);
    setSubtitle(INITIAL_GREETING);
    if (started) {
      speak(INITIAL_GREETING, settings);
    }
  };

  const handleReplayLast = () => {
    if (subtitle) {
      speak(subtitle, settings);
    }
  };

  // Tap once to start talking, tap again to stop and send
  const handleToggleTalk = async () => {
    if (isThinking || unlockedCount >= 4) return;
    setErrorMsg('');
    await ensureAudioContext();

    if (!isRecording) {
      stopSpeaking();
      try {
        const ok = await startRecording();
        if (ok) {
          playMicTick(audioCtxRef.current, true);
        }
      } catch (err) {
        setErrorMsg(err.message || 'No se pudo acceder al micrófono.');
      }
      return;
    }

    const result = await stopRecording();
    playMicTick(audioCtxRef.current, false);

    if (!result) {
      setErrorMsg('Ha sido demasiado corto. Pulsa, habla y vuelve a pulsar para enviar.');
      return;
    }

    const nextGiftNumber = unlockedCount + 1;
    setIsThinking(true);

    try {
      const response = await askGrinch({
        apiKey: settings.geminiApiKey,
        model: settings.chatModel,
        audioBlob: result.blob,
        audioMimeType: result.mimeType,
        history,
        nextGiftNumber,
        attemptsOnCurrentGift: attemptsOnCurrent,
      });

      setMood(response.mood);
      setSubtitle(response.reply);

      const newHistory = [
        ...history,
        { role: 'user', text: `[Audio hablado por Sari intentando desbloquear el Paquete #${nextGiftNumber}]` },
        { role: 'model', text: response.reply },
      ];
      setHistory(newHistory);

      if (response.unlock_gift === nextGiftNumber) {
        setUnlockedCount(nextGiftNumber);
        setAttemptsOnCurrent(0);
        showUnlockBanner(nextGiftNumber);
      } else {
        setAttemptsOnCurrent((n) => n + 1);
      }

      setIsThinking(false);
      await speak(response.reply, settings);
    } catch (err) {
      console.error(err);
      setIsThinking(false);
      setErrorMsg('Vaya, el Grinch se ha atragantado con un trozo de carbón. Inténtalo de nuevo.');
    }
  };

  const allUnlocked = unlockedCount >= 4;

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

          {needsApiKey && (
            <button type="button" className="link-btn" onClick={() => setShowConfig(true)}>
              Configurar API Key
            </button>
          )}
        </main>
      ) : (
        <main className="game-layout">
          <section className="stage-column">
            <GrinchStage
              mood={mood}
              level={level}
              isSpeaking={isSpeaking}
              isRecording={isRecording}
              isThinking={isThinking}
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
                <button
                  type="button"
                  className={[
                    'talk-btn',
                    isRecording ? 'is-recording' : '',
                    isThinking ? 'is-thinking' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  disabled={isThinking}
                  onClick={handleToggleTalk}
                >
                  <span className={isRecording ? 'rec-dot is-live' : 'rec-dot'} aria-hidden="true" />
                  <span className="talk-text">
                    {isThinking
                      ? 'Escuchando...'
                      : isRecording
                      ? 'Pulsa para enviar'
                      : 'Pulsa para hablar'}
                  </span>
                </button>
              )}

              {!allUnlocked && (
                <button type="button" className="replay-btn" onClick={handleReplayLast}>
                  Repetir voz
                </button>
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
