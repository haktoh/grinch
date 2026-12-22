import React from 'react';

/**
 * Displays the iconic classic Grinch portrait with a subtle, menacing
 * audio-reactive breathing pulse and minimal equalizer when speaking.
 * No goofy flapping mouth and no generic mood badges.
 */
export function GrinchStage({ level = 0, isSpeaking, isRecording, isThinking }) {
  const scale = isSpeaking ? 1 + level * 0.045 : isRecording ? 1.015 : 1;
  const glowOpacity = isSpeaking ? 0.28 + level * 0.45 : isRecording ? 0.35 : 0.14;

  return (
    <div className="grinch-stage">
      <div
        className="grinch-frame"
        style={{
          transform: `scale(${scale.toFixed(4)})`,
          boxShadow: isRecording
            ? `0 0 0 3px rgba(154, 214, 72, 0.7), 0 24px 60px rgba(0, 0, 0, 0.75)`
            : `0 0 55px rgba(208, 34, 42, ${glowOpacity.toFixed(3)}), 0 24px 60px rgba(0, 0, 0, 0.75)`,
        }}
      >
        <img
          src="/images/grinch-classic.jpg"
          alt="El Grinch"
          className="grinch-portrait"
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
          const h = isSpeaking ? Math.max(5, Math.round(level * 26 * factor + 4)) : 4;
          return <span key={i} className="voice-bar" style={{ height: `${h}px` }} />;
        })}
      </div>
    </div>
  );
}
