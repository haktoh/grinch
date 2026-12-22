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
import { GiftLocks } from './components/GiftLocks';
import { ConfigModal } from './components/ConfigModal';
import { EmergencyPanel } from './components/EmergencyPanel';

export default function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [started, setStarted] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);

  const [mood, setMood] = useState('grumpy');
  const [subtitle, setSubtitle] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  const [unlockedCount, setUnlockedCount] = useState(0);
  const [justUnlocked, setJustUnlocked] = useState(0);
  const [attemptsOnCurrent, setAttemptsOnCurrent] = useState(0);
  const [history, setHistory] = useState([]);

  const tapTimesRef = useRef([]);
  const pointerActiveRef = useRef(false);
  const bannerTimerRef = useRef(null);

  const { audioCtxRef, ensureAudioContext, isSpeaking, mouthOpen, speak, stopSpeaking } =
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
        ? `Bah, qué pesada... vale, me rindo. Abre el paquete número ${next} de una vez y luego vuelve a pulsar el botón para pelear por el siguiente.`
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
    setMood('mocking');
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

  const handlePointerDown = async (e) => {
    e.preventDefault();
    if (isThinking || unlockedCount >= 4 || pointerActiveRef.current) return;
    pointerActiveRef.current = true;
    setErrorMsg('');

    await ensureAudioContext();
    stopSpeaking();

    try {
      const ok = await startRecording();
      if (ok) {
        playMicTick(audioCtxRef.current, true);
      }
    } catch (err) {
      pointerActiveRef.current = false;
      setErrorMsg(err.message || 'No se pudo acceder al micrófono.');
    }
  };

  const handlePointerUp = async (e) => {
    e.preventDefault();
    if (!pointerActiveRef.current) return;
    pointerActiveRef.current = false;

    const result = await stopRecording();
    playMicTick(audioCtxRef.current, false);

    if (!result) {
      setErrorMsg('Mantén pulsado un poquito más para que te oiga bien.');
      return;
    }

    const nextGiftNumber = unlockedCount + 1;
    setIsThinking(true);
    setErrorMsg('');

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
      setErrorMsg(
        'Vaya, el Grinch se ha atragantado con un trozo de carbón. Inténtalo de nuevo.'
      );
    }
  };

  const handlePointerCancel = () => {
    if (!pointerActiveRef.current) return;
    pointerActiveRef.current = false;
    cancelRecording();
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

      {/* Top warm string lights accent */}
      <div className="fairy-lights" aria-hidden="true">
        {Array.from({ length: 12 }).map((_, i) => (
          <span key={i} className="fairy-bulb" style={{ '--i': i }} />
        ))}
      </div>

      {!started ? (
        <main className="welcome-screen">
          <div className="welcome-badge">Especial Día de Reyes</div>
          <h1 className="welcome-title">El Juicio del Grinch</h1>
          <p className="welcome-subtitle">
            Sari, los Reyes Magos han dejado tus 4 regalos bajo la vigilancia más gruñona posible.
            ¿Serás capaz de convencerle?
          </p>

          <button type="button" className="wake-btn" onClick={handleWakeUp}>
            <span>Despertar al Grinch</span>
          </button>

          {needsApiKey && (
            <button type="button" className="link-btn" onClick={() => setShowConfig(true)}>
              Configurar API Key primero
            </button>
          )}
        </main>
      ) : (
        <main className="game-layout">
          <section className="stage-column">
            <header className="top-bar">
              <span className="brand-title">El Juicio del Grinch</span>
              <span className="turn-chip">
                {allUnlocked ? '¡Prueba superada!' : `Juicio: Paquete #${unlockedCount + 1}`}
              </span>
            </header>

            <GrinchStage
              mood={mood}
              mouthOpen={mouthOpen}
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

            <div className="talk-area">
              {allUnlocked ? (
                <div className="done-card">
                  <h2>¡Felices Reyes, Sari!</h2>
                  <p>Has desbloqueado los 4 paquetes. Disfrútalos (y no hagas saltar los plomos).</p>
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
                  onPointerDown={handlePointerDown}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerCancel}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <span className="talk-ring" aria-hidden="true" />
                  <span className="talk-icon" aria-hidden="true">
                    {isThinking ? '⏳' : isRecording ? '🎙️' : '🎤'}
                  </span>
                  <span className="talk-text">
                    {isThinking
                      ? 'Pensando...'
                      : isRecording
                      ? 'Suelta para enviar'
                      : 'Mantén pulsado para hablar'}
                  </span>
                </button>
              )}

              <p className="talk-hint">
                {allUnlocked
                  ? 'Triple toque arriba a la izquierda para reiniciar.'
                  : isSpeaking
                  ? 'Escucha al Grinch o mantén pulsado para interrumpirle.'
                  : 'Mantén pulsado mientras hablas y suelta al terminar.'}
              </p>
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
