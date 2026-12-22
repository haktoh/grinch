import React from 'react';
import { GrinchCartoon } from './GrinchCartoon';

/**
 * Animated classic cartoon Grinch stage.
 * Smooth audio-reactive lip-sync + periodic legendary 1966 evil grin + blinking + brow acting.
 */
export function GrinchStage({ mood = 'grumpy', level = 0, isSpeaking, isRecording, isThinking }) {
  const glowOpacity = isSpeaking ? 0.34 + level * 0.36 : isRecording ? 0.42 : 0.22;

  return (
    <div className="grinch-stage">
      <div
        className="grinch-frame"
        style={{
          boxShadow: isRecording
            ? '0 0 0 3px rgba(148, 228, 32, 0.8), 0 24px 60px rgba(0, 0, 0, 0.78)'
            : `0 0 65px rgba(132, 72, 206, ${glowOpacity.toFixed(3)}), 0 24px 60px rgba(0, 0, 0, 0.78)`,
        }}
      >
        <GrinchCartoon
          mood={mood}
          level={level}
          isSpeaking={isSpeaking}
          isRecording={isRecording}
          isThinking={isThinking}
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
