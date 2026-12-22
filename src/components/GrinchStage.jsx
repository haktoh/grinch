import React, { useEffect, useState } from 'react';

/**
 * Pure classic Grinch artwork — ZERO fake pasted SVG mouth.
 * Alternates between:
 *  - /images/grinch-classic.jpg (iconic red Dr. Seuss smirk)
 *  - /images/grinch-grin.jpg    (legendary 1966 Chuck Jones evil grin)
 * with smooth, menacing audio-reactive bounce & glow when speaking.
 */
export function GrinchStage({ mood = 'grumpy', level = 0, isSpeaking, isRecording, isThinking }) {
  const [showEvilGrin, setShowEvilGrin] = useState(false);

  // Flash the legendary evil grin occasionally when mocking or speaking
  useEffect(() => {
    if (mood === 'mocking' && isSpeaking) {
      setShowEvilGrin(true);
      const t = setTimeout(() => setShowEvilGrin(false), 2600);
      return () => clearTimeout(t);
    }
    if (mood === 'mocking' && !isSpeaking && !isRecording) {
      const interval = setInterval(() => {
        setShowEvilGrin(true);
        setTimeout(() => setShowEvilGrin(false), 2000);
      }, 6500);
      return () => clearInterval(interval);
    }
    setShowEvilGrin(false);
  }, [mood, isSpeaking, isRecording]);

  const activeSrc = showEvilGrin ? '/images/grinch-grin.jpg' : '/images/grinch-classic.jpg';
  const amp = isSpeaking ? Math.min(1, level * 1.15) : 0;
  const scale = isSpeaking ? 1 + amp * 0.04 : isRecording ? 1.014 : 1;
  const rotate = isSpeaking ? Math.sin(Date.now() / 120) * amp * 0.7 : 0;
  const glowColor = showEvilGrin ? 'rgba(138, 72, 204, ' : 'rgba(208, 34, 42, ';
  const glowOpacity = isSpeaking ? 0.3 + amp * 0.42 : isRecording ? 0.32 : 0.16;

  return (
    <div className="grinch-stage">
      <div
        className="grinch-frame"
        style={{
          transform: `scale(${scale.toFixed(4)}) rotate(${rotate.toFixed(2)}deg)`,
          background: showEvilGrin ? '#4a2f70' : '#d0222a',
          boxShadow: isRecording
            ? '0 0 0 3px rgba(154, 214, 72, 0.75), 0 24px 60px rgba(0, 0, 0, 0.78)'
            : `0 0 60px ${glowColor}${glowOpacity.toFixed(3)}), 0 24px 60px rgba(0, 0, 0, 0.78)`,
        }}
      >
        <img
          key={activeSrc}
          src={activeSrc}
          alt="El Grinch"
          className="grinch-portrait grinch-swap"
          draggable={false}
        />
      </div>

      <div
        className={['voice-bars', isSpeaking ? 'is-active' : '', isThinking ? 'is-thinking' : '']
          .filter(Boolean)
          .join(' ')}
        aria-hidden="true"
      >
        {Array.from({ length: 7 }).map((_, i) => {
          const factor = [0.45, 0.78, 0.95, 1, 0.9, 0.72, 0.48][i];
          const h = isSpeaking ? Math.max(5, Math.round(level * 24 * factor + 4)) : 4;
          return <span key={i} className="voice-bar" style={{ height: `${h}px` }} />;
        })}
      </div>
    </div>
  );
}
