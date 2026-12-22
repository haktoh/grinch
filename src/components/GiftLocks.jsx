import React from 'react';

export function GiftLocks({ unlockedCount, justUnlocked }) {
  const gifts = [1, 2, 3, 4];

  return (
    <div className="locks-section">
      {justUnlocked > 0 && (
        <div className="unlock-banner" role="status" aria-live="polite">
          <span>
            {justUnlocked === 4
              ? '¡Ya puedes abrir el Paquete #4! ¡Felices Reyes!'
              : `¡Ya puedes abrir el Paquete #${justUnlocked}!`}
          </span>
        </div>
      )}

      <div className="locks-row" aria-label="Paquetes">
        {gifts.map((num) => {
          const unlocked = num <= unlockedCount;
          const isCurrent = num === unlockedCount + 1;

          return (
            <div
              key={num}
              className={[
                'lock-card',
                unlocked ? 'is-unlocked' : '',
                isCurrent ? 'is-current' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span className="lock-number">{num}</span>
              <span className="lock-status">{unlocked ? 'Abierto' : 'Cerrado'}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
