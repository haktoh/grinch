// Synthesized Web Audio sound effects (no external audio files needed)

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
