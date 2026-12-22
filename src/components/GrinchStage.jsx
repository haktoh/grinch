import React, { useEffect, useState } from 'react';

/**
 * Authentic 1966 Chuck Jones Grinch PNGTuber stage.
 * Renders both matching HD blue-background frames stacked together and
 * cross-fades smoothly between them (no harsh cuts or cropping).
 */
export function GrinchStage({ mood = 'grumpy', level = 0, isSpeaking, isRecording, isThinking }) {
  const [showGrin, setShowGrin] = useState(false);

  // Smoothly cross-fade into the legendary evil grin on mocking turns or periodically while idle
  useEffect(() => {
    if (mood === 'defeated' || isRecording) {
      setShowGrin(false);
      return;
    }

    let t1;
    let t2;
    let loop;

    if (mood === 'mocking' && isSpeaking) {
      setShowGrin(true);
    } else if (mood === 'mocking' && !isSpeaking) {
      t1 = setTimeout(() => setShowGrin(true), 200);
      t2 = setTimeout(() => setShowGrin(false), 3800);
    } else if (!isSpeaking) {
      loop = setInterval(() => {
        setShowGrin(true);
        t2 = setTimeout(() => setShowGrin(false), 2800);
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

  // Smooth, natural PNGTuber voice motion synced to audio amplitude
  const amp = isSpeaking ? Math.min(1, level * 1.15) : 0;
  const translateY = isSpeaking ? -(amp * 9) : 0;
  const scaleX = isSpeaking ? 1 - amp * 0.015 : 1;
  const scaleY = isSpeaking ? 1 + amp * 0.028 : 1;
  const tilt = isSpeaking ? (showGrin ? -1.1 : 0.9) * amp : showGrin ? -0.6 : 0;

  const motionStyle = {
    transform: `translateY(${translateY.toFixed(1)}px) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`,
  };

  return (
    <div className="grinch-stage">
      <div
        className={['grinch-frame', isRecording ? 'is-listening' : ''].filter(Boolean).join(' ')}
        style={{
          boxShadow: isRecording
            ? '0 0 0 3px rgba(150, 232, 24, 0.85), 0 24px 60px rgba(0, 0, 0, 0.72)'
            : isSpeaking
            ? `0 0 ${Math.round(32 + amp * 32)}px rgba(15, 118, 255, ${(0.32 + amp * 0.34).toFixed(2)}), 0 24px 60px rgba(0, 0, 0, 0.72)`
            : '0 22px 58px rgba(0, 0, 0, 0.68)',
        }}
      >
        {/* Stacked frames for smooth CSS cross-fade (no abrupt jump!) */}
        <img
          src="/images/grinch-idle.jpg"
          alt="El Grinch"
          className="grinch-portrait grinch-layer"
          draggable={false}
          style={{ ...motionStyle, opacity: showGrin ? 0 : 1 }}
        />
        <img
          src="/images/grinch-grin.jpg"
          alt=""
          aria-hidden="true"
          className="grinch-portrait grinch-layer"
          draggable={false}
          style={{ ...motionStyle, opacity: showGrin ? 1 : 0 }}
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
