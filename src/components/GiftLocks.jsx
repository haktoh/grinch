import React from 'react';

export function GiftLocks({ unlockedCount, justUnlocked }) {
  const gifts = [1, 2, 3, 4];

  return (
    <div className="locks-section">
      {justUnlocked > 0 && (
        <div className="unlock-banner" role="status" aria-live="polite">
          <span className="unlock-sparkle">✨</span>
          <span>
            {justUnlocked === 4
              ? '¡Ya puedes abrir el Paquete #4! ¡Felices Reyes!'
              : `¡Ya puedes abrir el Paquete #${justUnlocked}!`}
          </span>
          <span className="unlock-sparkle">🎁</span>
          <div className="confetti-burst" aria-hidden="true">
            {Array.from({ length: 18 }).map((_, i) => (
              <span
                key={i}
                className="confetti-piece"
                style={{
                  '--angle': `${i * 20}deg`,
                  '--delay': `${(i % 5) * 0.04}s`,
                  '--color': ['#f6c453', '#e63946', '#52b788', '#ffd166', '#ffffff'][i % 5],
                }}
              />
            ))}
          </div>
        </div>
      )}

      <div className="locks-row" aria-label="Progreso de regalos">
        {gifts.map((num) => {
          const unlocked = num <= unlockedCount;
          const isCurrent = num === unlockedCount + 1;
          const isFresh = num === justUnlocked;

          return (
            <div
              key={num}
              className={[
                'lock-card',
                unlocked ? 'is-unlocked' : 'is-locked',
                isCurrent ? 'is-current' : '',
                isFresh ? 'is-fresh' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="lock-icon" aria-hidden="true">
                {unlocked ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M7 11V7a5 5 0 0 1 9.5-2.1" strokeLinecap="round" />
                    <rect x="4" y="11" width="16" height="10" rx="2.5" fill="currentColor" fillOpacity="0.18" />
                    <circle cx="12" cy="16" r="1.4" fill="currentColor" stroke="none" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" strokeLinecap="round" />
                    <rect x="4" y="11" width="16" height="10" rx="2.5" fill="currentColor" fillOpacity="0.12" />
                    <circle cx="12" cy="16" r="1.4" fill="currentColor" stroke="none" />
                  </svg>
                )}
              </div>
              <span className="lock-label">Paquete #{num}</span>
              <span className="lock-status">{unlocked ? 'Abierto' : isCurrent ? 'En juicio' : 'Cerrado'}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
