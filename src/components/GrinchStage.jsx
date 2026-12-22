import React from 'react';

/**
 * Displays the iconic classic Dr. Seuss Grinch portrait with a subtle,
 * ink-matched SVG cartoon mouth overlaid directly on the real smile curve
 * (measured on the 1078x1079 image: center line y≈940, left x=400 y≈920).
 *
 * When silent -> completely invisible (pure classic Grinch smirk).
 * When speaking -> smoothly opens along the real curve driven by audio amplitude.
 */
export function GrinchStage({ level = 0, isSpeaking, isRecording, isThinking }) {
  // Smooth mouth opening (0..1), gated gently so silence stays closed
  const openAmount = isSpeaking && level > 0.05 ? Math.min(1, (level - 0.04) * 1.45) : 0;
  const jawDrop = openAmount * 64; // px in 1078x1079 viewBox
  const scale = isSpeaking ? 1 + openAmount * 0.028 : isRecording ? 1.012 : 1;
  const glowOpacity = isSpeaking ? 0.24 + openAmount * 0.36 : isRecording ? 0.32 : 0.14;

  // Dynamic upper/lower lip curve aligned to the classic ink smile
  const topLipY = 934 - jawDrop * 0.14;
  const bottomLipY = 944 + jawDrop;
  const showTeeth = openAmount > 0.22;
  const showTongue = openAmount > 0.34;

  return (
    <div className="grinch-stage">
      <div
        className="grinch-frame"
        style={{
          transform: `scale(${scale.toFixed(4)})`,
          boxShadow: isRecording
            ? '0 0 0 3px rgba(154, 214, 72, 0.72), 0 24px 60px rgba(0, 0, 0, 0.75)'
            : `0 0 55px rgba(208, 34, 42, ${glowOpacity.toFixed(3)}), 0 24px 60px rgba(0, 0, 0, 0.75)`,
        }}
      >
        <img
          src="/images/grinch-classic.jpg"
          alt="El Grinch"
          className="grinch-portrait"
          draggable={false}
        />

        {/* Ink-matched animated cartoon mouth synced to real voice amplitude */}
        <svg
          className="grinch-mouth-overlay"
          viewBox="0 0 1078 1079"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          {openAmount > 0.02 && (
            <g>
              {/* Soft cover patch inside the chin only when mouth opens */}
              <path
                d={`M 392 918 Q 539 ${topLipY - 8} 686 918 Q 539 ${bottomLipY + 12} 392 918 Z`}
                fill="#1f1707"
                stroke="#181204"
                strokeWidth="7"
                strokeLinejoin="round"
              />

              {/* Subtle upper cartoon teeth */}
              {showTeeth && (
                <path
                  d={`M 424 ${922 + (topLipY - 934) * 0.4}
                      Q 539 ${topLipY + 2} 654 ${922 + (topLipY - 934) * 0.4}
                      L 642 ${topLipY + 16 + openAmount * 8}
                      Q 539 ${topLipY + 22 + openAmount * 8} 436 ${topLipY + 16 + openAmount * 8} Z`}
                  fill="#efe8c9"
                />
              )}

              {/* Subtle warm tongue */}
              {showTongue && (
                <ellipse
                  cx="539"
                  cy={bottomLipY - 12}
                  rx={42 + openAmount * 22}
                  ry={10 + openAmount * 10}
                  fill="#a6242a"
                />
              )}
            </g>
          )}
        </svg>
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
