import React, { useEffect, useState } from 'react';

/**
 * Authentic 1966 Chuck Jones Grinch PNGTuber stage using the user's two
 * crisp matching blue-background frames:
 *  - /images/grinch-idle.jpg (skeptical / grumpy / listening)
 *  - /images/grinch-grin.jpg (legendary 1966 evil grin)
 *
 * ZERO fake SVG mouth. Real, snappy, audio-reactive PNGTuber hop + squash/stretch
 * + subtle mischievous tilt synced directly to the Grinch's voice amplitude.
 */
export function GrinchStage({ mood = 'grumpy', level = 0, isSpeaking, isRecording, isThinking }) {
  const [showGrin, setShowGrin] = useState(false);

  // Show the legendary evil grin when mocking, during peak punchlines, or periodically while idle
  useEffect(() => {
    if (mood === 'defeated' || isRecording) {
      setShowGrin(false);
      return;
    }

    let t1;
    let t2;
    let loop;

    if (mood === 'mocking' && isSpeaking) {
      // Flash the iconic grin while delivering a sarcastic line
      setShowGrin(true);
    } else if (mood === 'mocking' && !isSpeaking) {
      // Hold the smug grin for a moment after speaking, then settle back
      t1 = setTimeout(() => setShowGrin(true), 250);
      t2 = setTimeout(() => setShowGrin(false), 3800);
    } else if (!isSpeaking) {
      loop = setInterval(() => {
        setShowGrin(true);
        t2 = setTimeout(() => setShowGrin(false), 2600);
      }, 7200);
    } else {
      setShowGrin(false);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearInterval(loop);
    };
  }, [mood, isSpeaking, isRecording]);

  const activeSrc = showGrin ? '/images/grinch-grin.jpg' : '/images/grinch-idle.jpg';

  // Classic crisp PNGTuber voice bounce (hop + subtle squash & stretch)
  const amp = isSpeaking ? Math.min(1, level * 1.25) : 0;
  const translateY = isSpeaking ? -(amp * 11) : 0;
  const scaleX = isSpeaking ? 1 - amp * 0.022 : 1;
  const scaleY = isSpeaking ? 1 + amp * 0.036 : 1;
  const tilt = isSpeaking ? (showGrin ? -1.4 : 1.1) * amp : showGrin ? -0.8 : 0;

  return (
    <div className="grinch-stage">
      <div
        className={[
          'grinch-frame',
          isSpeaking ? 'is-speaking' : '',
          isRecording ? 'is-listening' : '',
          showGrin ? 'is-grinning' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{
          boxShadow: isRecording
            ? '0 0 0 3px rgba(150, 232, 24, 0.85), 0 24px 60px rgba(0, 0, 0, 0.72)'
            : isSpeaking
            ? `0 0 ${Math.round(35 + amp * 35)}px rgba(15, 118, 255, ${(0.35 + amp * 0.35).toFixed(2)}), 0 24px 60px rgba(0, 0, 0, 0.72)`
            : '0 22px 58px rgba(0, 0, 0, 0.68)',
        }}
      >
        <img
          key={activeSrc}
          src={activeSrc}
          alt="El Grinch"
          className="grinch-portrait grinch-swap"
          draggable={false}
          style={{
            transform: `translateY(${translateY.toFixed(1)}px) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`,
          }}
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
          const h = isSpeaking ? Math.max(5, Math.round(level * 26 * factor + 4)) : 4;
          return <span key={i} className="voice-bar" style={{ height: `${h}px` }} />;
        })}
      </div>
    </div>
  );
}
