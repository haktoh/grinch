import React from 'react';
import { GrinchCartoon } from './GrinchCartoon';

function HangUpPhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="call-ended-svg" fill="currentColor" aria-hidden="true">
      <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.996.996 0 0 1 0-1.41C3.28 8.78 7.42 7 12 7s8.72 1.78 11.71 4.67c.39.39.39 1.02 0 1.41l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.1-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9Z" />
    </svg>
  );
}

/**
 * Animated classic cartoon Grinch stage with live call status pill
 * and dramatic "call ended" hang-up overlay after gift #4.
 */
export function GrinchStage({
  mood = 'grumpy',
  level = 0,
  isSpeaking,
  isRecording,
  isThinking,
  callDurationLabel = '00:00',
  callEnded = false,
}) {
  const glowOpacity = callEnded
    ? 0.14
    : isSpeaking
    ? 0.34 + level * 0.36
    : isRecording
    ? 0.42
    : 0.22;

  return (
    <div className="grinch-stage">
      <div className={`call-status-pill ${callEnded ? 'is-ended' : 'is-live'}`}>
        <span className={callEnded ? 'call-ended-dot' : 'call-live-dot'} aria-hidden="true" />
        <span>
          {callEnded
            ? `Llamada finalizada · ${callDurationLabel}`
            : `En llamada · ${callDurationLabel}`}
        </span>
      </div>

      <div
        className={`grinch-frame${callEnded ? ' is-call-ended' : ''}`}
        style={{
          boxShadow: callEnded
            ? '0 0 0 2px rgba(255, 110, 110, 0.35), 0 24px 60px rgba(0, 0, 0, 0.8)'
            : isRecording
            ? '0 0 0 3px rgba(148, 228, 32, 0.8), 0 24px 60px rgba(0, 0, 0, 0.78)'
            : `0 0 65px rgba(132, 72, 206, ${glowOpacity.toFixed(3)}), 0 24px 60px rgba(0, 0, 0, 0.78)`,
        }}
      >
        <GrinchCartoon
          mood={mood}
          level={callEnded ? 0 : level}
          isSpeaking={callEnded ? false : isSpeaking}
          isRecording={callEnded ? false : isRecording}
          isThinking={callEnded ? false : isThinking}
        />

        {callEnded && (
          <div className="call-ended-overlay" role="status">
            <div className="call-ended-icon">
              <HangUpPhoneIcon />
            </div>
            <h2 className="call-ended-title">El Grinch ha colgado</h2>
            <p className="call-ended-sub">
              Se ha vuelto refunfuñando a su cueva... ¡pero los 4 paquetes son tuyos!
            </p>
            <span className="call-ended-duration">Duración · {callDurationLabel}</span>
          </div>
        )}
      </div>

      {!callEnded && (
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
      )}
    </div>
  );
}
