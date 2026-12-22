import React, { useState } from 'react';

const MOOD_LABELS = {
  grumpy: 'Gruñón',
  mocking: 'Burlón',
  defeated: 'Resignado...',
};

/**
 * Displays the Grinch PNGTuber stage.
 * Automatically tries /images/grinch-*.png first; if missing, falls back to the
 * built-in expressive SVG illustrations in /images/grinch-*.svg.
 */
export function GrinchStage({ mood, mouthOpen, isSpeaking, isRecording, isThinking }) {
  const [pngFailed, setPngFailed] = useState({
    closed: false,
    open: false,
    defeated: false,
  });

  // Determine which expression frame to display
  let frame = 'closed';
  if (mood === 'defeated' && !mouthOpen) {
    frame = 'defeated';
  } else if (mouthOpen) {
    frame = 'open';
  } else if (mood === 'defeated') {
    frame = 'defeated';
  }

  const ext = pngFailed[frame] ? 'svg' : 'png';
  const src = `/images/grinch-${frame}.${ext}`;

  const handleImgError = () => {
    if (!pngFailed[frame]) {
      setPngFailed((prev) => ({ ...prev, [frame]: true }));
    }
  };

  return (
    <div className="grinch-stage">
      <div className="grinch-glow" aria-hidden="true" />

      <div
        className={[
          'grinch-frame',
          mouthOpen ? 'is-talking-bounce' : '',
          isSpeaking ? 'is-speaking' : '',
          isRecording ? 'is-listening' : '',
          mood === 'defeated' ? 'is-defeated' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <img
          key={src}
          src={src}
          alt="El Grinch"
          className="grinch-portrait"
          draggable={false}
          onError={handleImgError}
        />

        <div className={`mood-pill mood-${mood}`}>
          {isRecording
            ? '👂 Escuchándote...'
            : isThinking
            ? '🤨 Maquinando...'
            : MOOD_LABELS[mood] || 'Gruñón'}
        </div>
      </div>
    </div>
  );
}
