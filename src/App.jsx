import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearProgress,
  INITIAL_GREETING,
  loadProgress,
  loadSettings,
  saveProgress,
  saveSettings,
  VOICEMAIL_OUTSIDE_SERRA_TEXT,
} from './config/grinchConfig';
import { askGrinch, synthesizeWithGemini } from './services/geminiService';
import {
  playMicTick,
  playPhoneHangUpTone,
  playPhonePickupClick,
  playUnlockFanfare,
  playVoicemailTone,
  speakVoicemailAnnouncement,
  startPhoneRingback,
} from './services/audioEffects';
import { requestSerraLocation } from './services/locationService';
import { useLipSync } from './hooks/useLipSync';
import { useRecorder } from './hooks/useRecorder';
import { SnowCanvas } from './components/SnowCanvas';
import { ConfettiBurst } from './components/ConfettiBurst';
import { DispatcherPhoneScreen } from './components/DispatcherPhoneScreen';
import { GrinchStage } from './components/GrinchStage';
import { GiftLocks } from './components/GiftLocks';
import { ConfigModal } from './components/ConfigModal';
import { EmergencyPanel } from './components/EmergencyPanel';

const RING_DURATION_MS = 2650;

function formatCallDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [savedProgress] = useState(() => loadProgress());
  const [started, setStarted] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);

  // Dispatcher phone & geofencing state
  const [callPhase, setCallPhase] = useState('idle'); // 'idle' | 'ringing' | 'voicemail'
  const [geoOverride, setGeoOverride] = useState('real'); // 'real' | 'serra' | 'moncada'
  const [locationNotice, setLocationNotice] = useState('');
  const [isVoicemailSpeaking, setIsVoicemailSpeaking] = useState(false);
  const [micPermission, setMicPermission] = useState('idle'); // 'idle' | 'checking' | 'granted' | 'denied'
  const [locationState, setLocationState] = useState({
    status: 'checking', // 'checking' | 'granted' | 'denied' | 'error'
    inSerra: false,
    distanceKm: null,
    accuracyMeters: null,
    lat: null,
    lng: null,
    checkedAt: 0,
    errorCode: null,
    errorMessage: '',
  });

  // Main Grinch game state
  const [mood, setMood] = useState(() => savedProgress?.mood || 'mocking');
  const [subtitle, setSubtitle] = useState(() => savedProgress?.subtitle || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  const [unlockedCount, setUnlockedCount] = useState(() => savedProgress?.unlockedCount || 0);
  const [callEnded, setCallEnded] = useState(
    () => Boolean(savedProgress?.callEnded || (savedProgress?.unlockedCount || 0) >= 4)
  );
  const [callDurationSec, setCallDurationSec] = useState(
    () => savedProgress?.callDurationSec || 0
  );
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
  const callSessionRef = useRef(0);
  const stopRingbackRef = useRef(null);
  const cancelVoicemailRef = useRef(null);
  const initPermsRanRef = useRef(false);

  // Keep fresh refs for async callbacks
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const historyRef = useRef(history);
  historyRef.current = history;
  const unlockedCountRef = useRef(unlockedCount);
  unlockedCountRef.current = unlockedCount;
  const attemptsRef = useRef(attemptsOnCurrent);
  attemptsRef.current = attemptsOnCurrent;
  const locationStateRef = useRef(locationState);
  locationStateRef.current = locationState;
  const geoOverrideRef = useRef(geoOverride);
  geoOverrideRef.current = geoOverride;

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

  const stopCallAudio = useCallback(() => {
    if (stopRingbackRef.current) {
      stopRingbackRef.current();
      stopRingbackRef.current = null;
    }
    if (cancelVoicemailRef.current) {
      cancelVoicemailRef.current();
      cancelVoicemailRef.current = null;
    }
    setIsVoicemailSpeaking(false);
  }, []);

  /**
   * Requests microphone permission and immediately releases hardware tracks
   * so speakers stay at full Media volume until Sari actually speaks.
   */
  const requestMicPermission = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicPermission('denied');
      return false;
    }
    setMicPermission('checking');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicPermission('granted');
      return true;
    } catch {
      setMicPermission('denied');
      return false;
    }
  }, []);

  const refreshLocation = useCallback(async ({ forceFresh = false } = {}) => {
    setLocationState((prev) => ({ ...prev, status: 'checking' }));
    const next = await requestSerraLocation({ forceFresh });
    setLocationState(next);
    if (next.status === 'granted') {
      setLocationNotice('');
    }
    return next;
  }, []);

  // Request location + microphone permissions immediately on page entry (sequentially
  // so mobile Safari/Android don't drop the second native dialog)
  useEffect(() => {
    if (initPermsRanRef.current) return;
    initPermsRanRef.current = true;

    let cancelled = false;
    (async () => {
      await refreshLocation({ forceFresh: false });
      if (cancelled) return;
      await requestMicPermission();
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshLocation, requestMicPermission]);

  const preloadInitialGreeting = useCallback((activeSettings) => {
    if ((activeSettings.ttsProvider || 'gemini') !== 'gemini') return;
    const cacheKey = `${activeSettings.geminiTtsModel || 'gemini-3.8-flash-tts'}|${activeSettings.geminiTtsVoice || 'Algenib'}|${activeSettings.geminiApiKey || 'proxy'}`;
    if (preloadedIntroRef.current.key === cacheKey) return;

    preloadedIntroRef.current = { key: cacheKey, audio: null };
    synthesizeWithGemini({
      apiKey: activeSettings.geminiApiKey,
      text: INITIAL_GREETING,
      voiceName: activeSettings.geminiTtsVoice || 'Algenib',
      ttsModel: activeSettings.geminiTtsModel || 'gemini-3.8-flash-tts',
    })
      .then((audio) => {
        if (preloadedIntroRef.current.key === cacheKey && audio) {
          preloadedIntroRef.current.audio = audio;
        }
      })
      .catch(() => {});
  }, []);

  // Only preload Grinch greeting while on the phone screen if confirmed in Serra (or simulating Serra)
  // so opening from Moncada makes zero AI calls and never risks leaking anything.
  useEffect(() => {
    if (started || unlockedCount > 0 || history.length > 1) return;
    const isSimulatedSerra = geoOverride === 'serra';
    const isSimulatedMoncada = geoOverride === 'moncada';
    if (isSimulatedMoncada || (!isSimulatedSerra && !locationState.inSerra)) return;
    preloadInitialGreeting(settings);
  }, [
    started,
    unlockedCount,
    history.length,
    locationState.inSerra,
    geoOverride,
    settings,
    preloadInitialGreeting,
  ]);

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

  const triggerFinaleHangUp = useCallback(
    async (expectedGen) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      if (turnGenRef.current !== expectedGen) return;
      playPhoneHangUpTone(audioCtxRef.current);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([70, 90, 140]);
        } catch {
          // Ignore vibration restrictions
        }
      }
      setCallEnded(true);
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

        // Finale: right after the Grinch finishes his gift #4 farewell, he slams the phone down!
        if (unlockedNow && nextGiftNumber === 4 && turnGenRef.current === myGen) {
          await triggerFinaleHangUp(myGen);
        }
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
    [audioCtxRef, showUnlockBanner, speak, scheduleResumeMic, triggerFinaleHangUp]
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

  // Live call duration timer while connected to the Grinch
  useEffect(() => {
    if (!started || callEnded) return;
    const timer = setInterval(() => {
      setCallDurationSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [started, callEnded]);

  // Persist progress so accidental iPad/Android refresh or lock never loses unlocked gifts
  useEffect(() => {
    if (!started) return;
    saveProgress({
      unlockedCount,
      attemptsOnCurrent,
      history: history.slice(-24),
      mood,
      subtitle,
      callEnded,
      callDurationSec,
    });
  }, [started, unlockedCount, attemptsOnCurrent, history, mood, subtitle, callEnded, callDurationSec]);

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
      stopCallAudio();
      stopSpeaking();
      disableMic();
    };
  }, [stopCallAudio, stopSpeaking, disableMic]);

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

  const autoActivateMicAfterGreeting = useCallback(
    async (expectedGen) => {
      await new Promise((resolve) => setTimeout(resolve, 320));
      if (turnGenRef.current !== expectedGen || unlockedCountRef.current >= 4) return;
      try {
        const ok = await recorderRef.current?.enableMic();
        if (ok) {
          setMicPermission('granted');
          playMicTick(audioCtxRef.current, true);
        }
      } catch {
        setErrorMsg('Pulsa «Activar micro» para hablar con el Grinch.');
      }
    },
    [audioCtxRef]
  );

  const launchGrinchGame = useCallback(
    async ({ resumeIfSaved = false } = {}) => {
      const myGen = turnGenRef.current;
      setCallPhase('idle');
      setStarted(true);
      setErrorMsg('');

      if (resumeIfSaved && (unlockedCountRef.current > 0 || historyRef.current.length > 1)) {
        if (!subtitle) {
          setSubtitle(
            unlockedCountRef.current >= 4
              ? '¡Felices Reyes, Sari! Los 4 paquetes ya son tuyos.'
              : `Seguimos donde lo dejamos, Sari. Activa el micro para pelear por el paquete número ${unlockedCountRef.current + 1}.`
          );
        }
        return;
      }

      setMood('mocking');
      setCallEnded(false);
      setCallDurationSec(0);
      setSubtitle(INITIAL_GREETING);
      setHistory([{ role: 'model', text: INITIAL_GREETING }]);

      const activeSettings = settingsRef.current;
      if ((activeSettings.ttsProvider || 'gemini') === 'gemini' && preloadedIntroRef.current.audio) {
        pauseListening();
        try {
          await playCachedAudio(preloadedIntroRef.current.audio);
        } catch {
          await speak(INITIAL_GREETING, activeSettings);
        }
      } else {
        pauseListening();
        await speak(INITIAL_GREETING, activeSettings);
      }

      // Auto-enable microphone right after the Grinch finishes picking up & greeting
      await autoActivateMicAfterGreeting(myGen);
    },
    [subtitle, pauseListening, playCachedAudio, speak, autoActivateMicAfterGreeting]
  );

  const playVoicemail = useCallback(() => {
    if (cancelVoicemailRef.current) {
      cancelVoicemailRef.current();
      cancelVoicemailRef.current = null;
    }
    setIsVoicemailSpeaking(true);
    cancelVoicemailRef.current = speakVoicemailAnnouncement(VOICEMAIL_OUTSIDE_SERRA_TEXT, {
      onStart: () => setIsVoicemailSpeaking(true),
      onEnd: () => {
        setIsVoicemailSpeaking(false);
        cancelVoicemailRef.current = null;
      },
    });
  }, []);

  const handleHangUp = useCallback(() => {
    callSessionRef.current += 1;
    stopCallAudio();
    setCallPhase('idle');
  }, [stopCallAudio]);

  const handleCallDispatcher = useCallback(async () => {
    const myCallId = callSessionRef.current + 1;
    callSessionRef.current = myCallId;
    stopCallAudio();
    setLocationNotice('');

    // Prime Web Speech API synchronously inside the user tap gesture BEFORE any await
    // so iOS Safari allows voicemail playback cleanly after the ringing tones finish.
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
        const primer = new SpeechSynthesisUtterance('');
        primer.volume = 0;
        window.speechSynthesis.speak(primer);
      } catch {
        // Ignore
      }
    }

    // Unlock Web Audio inside the tap gesture
    const ctx = await ensureAudioContext();
    if (callSessionRef.current !== myCallId) return;

    const override = geoOverrideRef.current; // 'real' | 'serra' | 'moncada'

    // Ensure we have location permission before ringing (when using real GPS)
    const currentLoc = locationStateRef.current;
    const isFreshGranted =
      currentLoc.status === 'granted' && Date.now() - currentLoc.checkedAt < 25000;

    let precheckedLoc = currentLoc;
    if (override === 'real' && currentLoc.status !== 'granted') {
      precheckedLoc = await refreshLocation({ forceFresh: true });
      if (callSessionRef.current !== myCallId) return;
      if (precheckedLoc.status !== 'granted') {
        setLocationNotice(
          precheckedLoc.errorMessage ||
            'Activa el permiso de ubicación para comprobar si estás en Serra y conectar la llamada.'
        );
        return;
      }
    }

    setCallPhase('ringing');
    stopRingbackRef.current = startPhoneRingback(ctx);

    // If simulating Serra, preload Grinch voice while ringing so pickup is instant
    if (override === 'serra') {
      preloadInitialGreeting(settingsRef.current);
    }

    // Re-check location on every call if stale (>25s), so moving from Moncada to Serra
    // works seamlessly without needing to refresh the browser.
    const locationPromise =
      override === 'serra'
        ? Promise.resolve({ ...precheckedLoc, status: 'granted', inSerra: true })
        : override === 'moncada'
        ? Promise.resolve({ ...precheckedLoc, status: 'granted', inSerra: false })
        : isFreshGranted || precheckedLoc.checkedAt > currentLoc.checkedAt
        ? Promise.resolve(precheckedLoc)
        : refreshLocation({ forceFresh: true });

    // As soon as location resolves to Serra during the ring, start preloading Grinch TTS
    locationPromise.then((loc) => {
      if (
        callSessionRef.current === myCallId &&
        geoOverrideRef.current !== 'moncada' &&
        (loc.inSerra || geoOverrideRef.current === 'serra')
      ) {
        preloadInitialGreeting(settingsRef.current);
      }
    });

    // Wait for both realistic ring duration (~2.65s) and location resolution
    const [resolvedLoc] = await Promise.all([
      locationPromise,
      new Promise((resolve) => setTimeout(resolve, RING_DURATION_MS)),
    ]);

    // User hung up while ringing
    if (callSessionRef.current !== myCallId) return;

    if (stopRingbackRef.current) {
      stopRingbackRef.current();
      stopRingbackRef.current = null;
    }

    const activeOverride = geoOverrideRef.current;
    const allowedInSerra =
      activeOverride === 'serra'
        ? true
        : activeOverride === 'moncada'
        ? false
        : resolvedLoc.inSerra;

    if (activeOverride === 'real' && !allowedInSerra && resolvedLoc.status !== 'granted') {
      setCallPhase('idle');
      setLocationNotice(
        resolvedLoc.errorMessage ||
          'Activa el permiso de ubicación para comprobar si estás en Serra y conectar la llamada.'
      );
      return;
    }

    if (!allowedInSerra) {
      // Outside Serra (e.g. Moncada): play classic switchboard tone + basic voicemail voice
      playVoicemailTone(audioCtxRef.current);
      setCallPhase('voicemail');
      setTimeout(() => {
        if (callSessionRef.current === myCallId) {
          playVoicemail();
        }
      }, 430);
      return;
    }

    // Inside Serra (or Héctor bypass): pick up phone and launch the real Grinch app!
    playPhonePickupClick(audioCtxRef.current);
    await launchGrinchGame({ resumeIfSaved: false });
  }, [
    stopCallAudio,
    ensureAudioContext,
    preloadInitialGreeting,
    refreshLocation,
    audioCtxRef,
    playVoicemail,
    launchGrinchGame,
  ]);

  const handleResumeSaved = useCallback(async () => {
    stopCallAudio();
    await ensureAudioContext();
    await launchGrinchGame({ resumeIfSaved: true });
  }, [stopCallAudio, ensureAudioContext, launchGrinchGame]);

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
    const myGen = turnGenRef.current + 1;
    turnGenRef.current = myGen;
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
        : '¡Argh, insoportable! Toma el paquete número cuatro. Me has ganado la partida... ¡Felices Reyes, Sari! Y ahora te cuelgo, que ya me vuelvo a mi cueva.';

    setSubtitle(line);
    setHistory((prev) => [...prev, { role: 'model', text: line }]);
    await speakSafely(line, settings);

    if (next === 4 && turnGenRef.current === myGen) {
      await triggerFinaleHangUp(myGen);
    }
  }, [unlockedCount, stopSpeaking, disableMic, showUnlockBanner, speakSafely, settings, triggerFinaleHangUp]);

  const handleBackToPhone = () => {
    turnGenRef.current += 1;
    callSessionRef.current += 1;
    stopCallAudio();
    stopSpeaking();
    disableMic();
    isBusyRef.current = false;
    setIsThinking(false);
    setCallPhase('idle');
    setStarted(false);
  };

  const handleReset = () => {
    turnGenRef.current += 1;
    callSessionRef.current += 1;
    stopCallAudio();
    stopSpeaking();
    disableMic();
    clearProgress();
    isBusyRef.current = false;
    setIsThinking(false);
    setMood('mocking');
    setUnlockedCount(0);
    setCallEnded(false);
    setCallDurationSec(0);
    setJustUnlocked(0);
    setUnlockedHintGift(0);
    setAttemptsOnCurrent(0);
    setErrorMsg('');
    setLocationNotice('');
    setHistory([]);
    setSubtitle('');
    setCallPhase('idle');
    setStarted(false);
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
          setMicPermission('granted');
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

      {/* Secret triple-tap zone (top-left corner) — works on both phone and Grinch screens */}
      <button
        type="button"
        className="secret-hotspot"
        onClick={handleSecretTap}
        aria-label="Zona secreta"
      />

      {!started ? (
        <DispatcherPhoneScreen
          callPhase={callPhase}
          locationState={locationState}
          micPermission={micPermission}
          geoOverride={geoOverride}
          hasSavedProgress={hasSavedProgress}
          unlockedCount={unlockedCount}
          isVoicemailSpeaking={isVoicemailSpeaking}
          locationNotice={locationNotice}
          onCall={handleCallDispatcher}
          onHangUp={handleHangUp}
          onReplayVoicemail={playVoicemail}
          onRetryLocation={() => refreshLocation({ forceFresh: true })}
          onResumeSaved={handleResumeSaved}
        />
      ) : (
        <main className="game-layout">
          <section className="stage-column">
            <GrinchStage
              mood={mood}
              level={level}
              isSpeaking={isSpeaking}
              isRecording={isRecording}
              isThinking={isWaitingForReply}
              callDurationLabel={formatCallDuration(callDurationSec)}
              callEnded={callEnded}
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
                  {subtitle && (
                    <button
                      type="button"
                      className="replay-btn done-replay-btn"
                      disabled={isSpeaking}
                      onClick={handleReplayLast}
                    >
                      {isSpeaking ? 'Reproduciendo despedida...' : 'Escuchar despedida'}
                    </button>
                  )}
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
          started={started}
          unlockedCount={unlockedCount}
          locationState={locationState}
          geoOverride={geoOverride}
          onChangeGeoOverride={setGeoOverride}
          onRefreshLocation={() => refreshLocation({ forceFresh: true })}
          onForceUnlock={handleForceUnlock}
          onReplayLast={handleReplayLast}
          onBackToPhone={handleBackToPhone}
          onOpenConfig={() => setShowConfig(true)}
          onReset={handleReset}
          onClose={() => setShowEmergency(false)}
        />
      )}
    </div>
  );
}
