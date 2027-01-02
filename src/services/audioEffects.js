// Synthesized Web Audio sound effects & basic voicemail voice (no external audio files needed)

export function playUnlockFanfare(audioCtx) {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6

    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);

      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.22, now + i * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.55);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.6);
    });

    // Subtle sparkle chime
    const shimmer = audioCtx.createOscillator();
    const shimmerGain = audioCtx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(1567.98, now + 0.35);
    shimmer.frequency.exponentialRampToValueAtTime(2093.0, now + 0.7);
    shimmerGain.gain.setValueAtTime(0.001, now + 0.35);
    shimmerGain.gain.exponentialRampToValueAtTime(0.1, now + 0.42);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(audioCtx.destination);
    shimmer.start(now + 0.35);
    shimmer.stop(now + 0.95);
  } catch {
    // Ignore audio errors
  }
}

export function playMicTick(audioCtx, start = true) {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(start ? 440 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(start ? 620 : 250, now + 0.07);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Ignore
  }
}

/**
 * Plays realistic European/Spanish ringback tone (425 Hz) in repeating bursts.
 * Returns a stop() handle so ringing can be cut off immediately on pickup or hang-up.
 */
export function startPhoneRingback(audioCtx) {
  if (!audioCtx) return () => {};
  let stopped = false;
  let timer = null;
  let activeNodes = [];

  const stopActiveBurst = () => {
    for (const node of activeNodes) {
      try {
        node.stop();
      } catch {
        // Ignore
      }
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    activeNodes = [];
  };

  const playBurst = () => {
    if (stopped) return;
    try {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime;
      const duration = 0.95;

      // 425 Hz Spanish ringback + very soft 450 Hz warmth for classic telephone timber
      const oscMain = audioCtx.createOscillator();
      const oscWarm = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(425, now);
      oscWarm.type = 'sine';
      oscWarm.frequency.setValueAtTime(450, now);

      const warmGain = audioCtx.createGain();
      warmGain.gain.setValueAtTime(0.18, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
      gain.gain.setValueAtTime(0.14, now + duration - 0.04);
      gain.gain.linearRampToValueAtTime(0.0001, now + duration);

      oscMain.connect(gain);
      oscWarm.connect(warmGain);
      warmGain.connect(gain);
      gain.connect(audioCtx.destination);

      oscMain.start(now);
      oscWarm.start(now);
      oscMain.stop(now + duration + 0.02);
      oscWarm.stop(now + duration + 0.02);

      activeNodes = [oscMain, oscWarm, warmGain, gain];
    } catch {
      // Ignore audio errors
    }

    timer = setTimeout(playBurst, 1550);
  };

  playBurst();

  return () => {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    stopActiveBurst();
  };
}

/**
 * Short line-pickup click when the Grinch answers the phone.
 */
export function playPhonePickupClick(audioCtx) {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  } catch {
    // Ignore
  }
}

/**
 * Dramatic telephone hang-up click followed by 3 Spanish/European disconnect tones (425 Hz).
 */
export function playPhoneHangUpTone(audioCtx) {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;

    // 1) Crisp mechanical hang-up click
    const clickOsc = audioCtx.createOscillator();
    const clickGain = audioCtx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(380, now);
    clickOsc.frequency.exponentialRampToValueAtTime(115, now + 0.045);
    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.exponentialRampToValueAtTime(0.18, now + 0.008);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    clickOsc.connect(clickGain);
    clickGain.connect(audioCtx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.065);

    // 2) Three classic 425 Hz disconnect beeps ("tuu... tuu... tuu...")
    const beepStarts = [0.22, 0.72, 1.22];
    const beepDuration = 0.27;
    beepStarts.forEach((offset, idx) => {
      const start = now + offset;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const peak = idx === 2 ? 0.1 : 0.13;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(425, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.018);
      gain.gain.setValueAtTime(peak, start + beepDuration - 0.025);
      gain.gain.linearRampToValueAtTime(0.0001, start + beepDuration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + beepDuration + 0.02);
    });
  } catch {
    // Ignore
  }
}

/**
 * Classic telephone switchboard / answering-machine 3-note prompt before voicemail speech.
 */
export function playVoicemailTone(audioCtx) {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const freqs = [950, 1400, 1800];
    freqs.forEach((freq, i) => {
      const start = now + i * 0.14;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.setValueAtTime(0.11, start + 0.1);
      gain.gain.linearRampToValueAtTime(0.001, start + 0.125);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.14);
    });
  } catch {
    // Ignore
  }
}

/**
 * Speaks a basic Castilian Spanish voicemail announcement via Web Speech API
 * (no AI model, instant, zero spoilers). Returns a cancel() function.
 */
export function speakVoicemailAnnouncement(text, { onStart, onEnd } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd) onEnd();
    return () => {};
  }

  let finished = false;
  let safetyTimer = null;

  const done = () => {
    if (finished) return;
    finished = true;
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    if (onEnd) onEnd();
  };

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'es-ES';
    utter.rate = 0.96;
    utter.pitch = 1.04;

    const voices = window.speechSynthesis.getVoices() || [];
    const operatorVoice =
      voices.find(
        (v) =>
          v.lang?.toLowerCase() === 'es-es' &&
          /m[oó]nica|luc[ií]a|helena|laura|elena|carmen|google espa[nñ]ol/i.test(v.name)
      ) ||
      voices.find((v) => v.lang?.toLowerCase() === 'es-es') ||
      voices.find((v) => v.lang?.toLowerCase().startsWith('es'));

    if (operatorVoice) {
      utter.voice = operatorVoice;
    }

    utter.onstart = () => {
      if (!finished && onStart) onStart();
    };
    utter.onend = done;
    utter.onerror = done;

    // Fallback safety timer in case a mobile browser skips onend
    safetyTimer = setTimeout(done, 11000);
    window.speechSynthesis.speak(utter);
  } catch {
    done();
  }

  return () => {
    finished = true;
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  };
}
