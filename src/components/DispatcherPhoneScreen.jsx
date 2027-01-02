import React from 'react';
import {
  DELIVERY_AGENT_NAME,
  DELIVERY_PHONE_DISPLAY,
  VOICEMAIL_OUTSIDE_SERRA_TEXT,
} from '../config/grinchConfig';

function GiftLockAvatar({ isRinging = false }) {
  return (
    <div className={`dispatcher-avatar-wrap${isRinging ? ' is-ringing' : ''}`} aria-hidden="true">
      {isRinging && (
        <>
          <span className="call-ripple call-ripple-1" />
          <span className="call-ripple call-ripple-2" />
          <span className="call-ripple call-ripple-3" />
        </>
      )}
      <div className="dispatcher-avatar">
        <svg viewBox="0 0 120 120" className="dispatcher-avatar-svg">
          <defs>
            <linearGradient id="giftRed" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d9323a" />
              <stop offset="100%" stopColor="#8c151c" />
            </linearGradient>
            <linearGradient id="goldRibbon" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffe599" />
              <stop offset="50%" stopColor="#e6b84c" />
              <stop offset="100%" stopColor="#b88424" />
            </linearGradient>
          </defs>
          {/* Twinkle stars */}
          <circle cx="22" cy="26" r="2.2" fill="#ffe599" opacity="0.85" />
          <circle cx="98" cy="24" r="1.8" fill="#ffe599" opacity="0.7" />
          <circle cx="96" cy="92" r="2.2" fill="#ffe599" opacity="0.65" />

          {/* Wrapped Christmas gift box */}
          <rect x="26" y="48" width="68" height="50" rx="10" fill="url(#giftRed)" stroke="#f6c76b" strokeWidth="2" />
          <rect x="22" y="38" width="76" height="16" rx="6" fill="#e03a42" stroke="#f6c76b" strokeWidth="2" />

          {/* Golden ribbon */}
          <rect x="54" y="38" width="12" height="60" fill="url(#goldRibbon)" />
          <rect x="26" y="66" width="68" height="10" fill="url(#goldRibbon)" opacity="0.92" />

          {/* Ribbon bow */}
          <path
            d="M60 39 C48 24, 34 28, 40 38 C44 43, 54 40, 60 39 Z"
            fill="url(#goldRibbon)"
            stroke="#fff1c4"
            strokeWidth="1.2"
          />
          <path
            d="M60 39 C72 24, 86 28, 80 38 C76 43, 66 40, 60 39 Z"
            fill="url(#goldRibbon)"
            stroke="#fff1c4"
            strokeWidth="1.2"
          />

          {/* Golden padlock badge in corner */}
          <g transform="translate(72, 68)">
            <circle cx="16" cy="16" r="17" fill="#1b0e2d" stroke="#e6b84c" strokeWidth="2" />
            <path
              d="M11 15 V11.5 A5 5 0 0 1 21 11.5 V15"
              fill="none"
              stroke="#ffe599"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <rect x="8.5" y="14.5" width="15" height="11.5" rx="3" fill="url(#goldRibbon)" />
            <circle cx="16" cy="20" r="1.7" fill="#2c1608" />
          </g>
        </svg>
      </div>
    </div>
  );
}

function PhoneIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z" />
    </svg>
  );
}

function HangUpIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.996.996 0 0 1 0-1.41C3.28 8.78 7.42 7 12 7s8.72 1.78 11.71 4.67c.39.39.39 1.02 0 1.41l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.1-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9Z" />
    </svg>
  );
}

function VoicemailIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="6.5" cy="12" r="4" />
      <circle cx="17.5" cy="12" r="4" />
      <line x1="6.5" y1="16" x2="17.5" y2="16" strokeLinecap="round" />
    </svg>
  );
}

export function DispatcherPhoneScreen({
  callPhase, // 'idle' | 'ringing' | 'voicemail'
  locationState,
  micPermission,
  geoOverride,
  hasSavedProgress,
  unlockedCount,
  isVoicemailSpeaking,
  locationNotice,
  onCall,
  onHangUp,
  onReplayVoicemail,
  onRetryLocation,
  onResumeSaved,
}) {
  const getGpsChip = () => {
    if (geoOverride !== 'real') return { label: 'GPS · Activo', tone: 'ok' };
    if (locationState.status === 'granted') return { label: 'GPS · Activo', tone: 'ok' };
    if (locationState.status === 'checking') return { label: 'GPS · Buscando...', tone: 'warn' };
    return { label: 'GPS · Requerido', tone: 'error' };
  };

  const getMicChip = () => {
    if (micPermission === 'granted') return { label: 'Micro · Listo', tone: 'ok' };
    if (micPermission === 'checking') return { label: 'Micro · Solicitando...', tone: 'warn' };
    if (micPermission === 'denied') return { label: 'Micro · Bloqueado', tone: 'error' };
    return { label: 'Micro · Pendiente', tone: 'warn' };
  };

  const gpsChip = getGpsChip();
  const micChip = getMicChip();

  return (
    <main className="dispatcher-screen">
      {/* Festive company header — zero Grinch spoilers */}
      <header className="dispatcher-brand">
        <span className="dispatcher-crown" aria-hidden="true">
          👑
        </span>
        <div className="dispatcher-brand-text">
          <span className="dispatcher-company">Melchor, Gaspar y Baltasar S.L.</span>
          <span className="dispatcher-tagline">Envío Especial de Reyes · Destino Serra</span>
        </div>
      </header>

      <section className="phone-card" aria-live="polite">
        {callPhase === 'idle' && (
          <>
            <div className="delivery-status-pill">
              <span className="status-pulse-dot" aria-hidden="true" />
              Entrega bloqueada · 4 paquetes retenidos
            </div>

            <GiftLockAvatar />

            <div className="contact-identity">
              <h1 className="contact-name">{DELIVERY_AGENT_NAME}</h1>
              <p className="contact-role">Contacto directo asignado para Sari</p>
              <div className="phone-number-display">{DELIVERY_PHONE_DISPLAY}</div>
            </div>

            <div className="perm-chips" aria-label="Estado de permisos">
              <span className={`perm-chip is-${gpsChip.tone}`}>{gpsChip.label}</span>
              <span className={`perm-chip is-${micChip.tone}`}>{micChip.label}</span>
            </div>

            {locationNotice && (
              <div className="location-notice" role="alert">
                <p>{locationNotice}</p>
                <button type="button" className="retry-loc-btn" onClick={onRetryLocation}>
                  Reintentar ubicación
                </button>
              </div>
            )}

            <div className="call-cta-group">
              <button type="button" className="call-action-btn" onClick={onCall}>
                <span className="call-btn-icon-circle" aria-hidden="true">
                  <PhoneIcon className="phone-svg" />
                </span>
                <span className="call-btn-label">Llamar al repartidor</span>
              </button>

              {hasSavedProgress && (
                <button type="button" className="resume-call-link" onClick={onResumeSaved}>
                  Reconectar llamada en curso ({unlockedCount}/4 desbloqueados)
                </button>
              )}
            </div>
          </>
        )}

        {callPhase === 'ringing' && (
          <div className="ringing-view">
            <span className="ringing-badge">Llamando...</span>

            <GiftLockAvatar isRinging />

            <div className="contact-identity">
              <h1 className="contact-name">{DELIVERY_AGENT_NAME}</h1>
              <div className="phone-number-display is-ringing">{DELIVERY_PHONE_DISPLAY}</div>
              <p className="ringing-subtext">Conectando con la línea directa de Serra...</p>
            </div>

            <button
              type="button"
              className="hangup-circle-btn"
              onClick={onHangUp}
              aria-label="Colgar llamada"
            >
              <HangUpIcon className="hangup-svg" />
              <span>Colgar</span>
            </button>
          </div>
        )}

        {callPhase === 'voicemail' && (
          <div className="voicemail-view">
            <div className="voicemail-header-pill">
              <VoicemailIcon className="voicemail-svg" />
              <span>Contestador automático · Centralita de Reyes</span>
            </div>

            <div
              className={`voicemail-wave${isVoicemailSpeaking ? ' is-speaking' : ''}`}
              aria-hidden="true"
            >
              {Array.from({ length: 11 }).map((_, idx) => (
                <span
                  key={idx}
                  className="voicemail-bar"
                  style={{ animationDelay: `${(idx % 5) * 0.13}s` }}
                />
              ))}
            </div>

            <div className="voicemail-message-card">
              <p className="voicemail-quote">«{VOICEMAIL_OUTSIDE_SERRA_TEXT}»</p>
            </div>

            <p className="voicemail-footnote">
              Cuando estés en Serra podrás volver a llamar desde este mismo enlace.
            </p>

            <div className="voicemail-actions">
              <button type="button" className="voicemail-hangup-btn" onClick={onHangUp}>
                <HangUpIcon className="voicemail-btn-svg" />
                <span>Colgar y volver</span>
              </button>

              <button
                type="button"
                className="voicemail-replay-btn"
                onClick={onReplayVoicemail}
                disabled={isVoicemailSpeaking}
              >
                {isVoicemailSpeaking ? 'Reproduciendo mensaje...' : 'Escuchar de nuevo'}
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
