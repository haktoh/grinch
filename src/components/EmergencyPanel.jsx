import React from 'react';
import { getLastDiagnostics } from '../services/geminiService';
import { getLastRecorderDiagnostics } from '../hooks/useRecorder';
import { SERRA_GEOFENCE } from '../config/grinchConfig';

export function EmergencyPanel({
  started,
  unlockedCount,
  locationState,
  geoOverride,
  onChangeGeoOverride,
  onRefreshLocation,
  onForceUnlock,
  onOpenConfig,
  onReplayLast,
  onBackToPhone,
  onReset,
  onClose,
}) {
  const diag = getLastDiagnostics();
  const micDiag = getLastRecorderDiagnostics();

  const renderLocationSummary = () => {
    if (locationState?.status === 'granted' && typeof locationState.distanceKm === 'number') {
      const dist = locationState.distanceKm.toFixed(1);
      const acc = locationState.accuracyMeters ? ` (±${locationState.accuracyMeters}m)` : '';
      return locationState.inSerra
        ? `En Serra (${dist} km del centro${acc})`
        : `Fuera de Serra (${dist} km · radio ${SERRA_GEOFENCE.radiusKm} km${acc})`;
    }
    if (locationState?.status === 'checking') return 'Comprobando GPS...';
    if (locationState?.status === 'denied') return 'Permiso de ubicación denegado';
    return 'Sin señal GPS';
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="emergency-title">
      <div className="modal-card emergency-card">
        <div className="modal-header">
          <h2 id="emergency-title">Panel secreto de Héctor</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <p className="emergency-desc">
          Desbloqueados: <strong>{unlockedCount} / 4</strong>. Úsalo para probar desde fuera de Serra o si falla el GPS/micro.
        </p>

        <p className="emergency-desc" style={{ fontSize: '0.78rem', opacity: 0.88, wordBreak: 'break-word' }}>
          GPS: <strong>{renderLocationSummary()}</strong>
          {geoOverride === 'serra'
            ? ' · SIMULANDO SERRA'
            : geoOverride === 'moncada'
            ? ' · SIMULANDO MONCADA (FUERA)'
            : ''}
          <br />
          Chat: <strong>{diag.chatModel}</strong> ({(diag.chatMs / 1000).toFixed(1)}s, {diag.chatAttempts}x)
          {diag.chatLog ? (
            <>
              <br />
              Fallos chat: {diag.chatLog}
            </>
          ) : null}
          <br />
          Voz: <strong>{diag.ttsModel}</strong> (
          {diag.ttsFirstMs ? `1º audio ${(diag.ttsFirstMs / 1000).toFixed(1)}s · ` : ''}
          total {(diag.ttsMs / 1000).toFixed(1)}s, {diag.ttsAttempts}x)
          {diag.ttsLog ? (
            <>
              <br />
              Fallos voz: {diag.ttsLog}
            </>
          ) : null}
          <br />
          Micro: ruido base <strong>{micDiag.noiseFloor}</strong>
          {micDiag.lastSent ? <> · último envío: {micDiag.lastSent}</> : null}
          {micDiag.lastDiscard ? (
            <>
              <br />
              Último descarte: {micDiag.lastDiscard}
            </>
          ) : null}
        </p>

        <div className="emergency-actions">
          <button
            type="button"
            className={geoOverride === 'moncada' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => onChangeGeoOverride(geoOverride === 'moncada' ? 'real' : 'moncada')}
          >
            {geoOverride === 'moncada'
              ? 'Simular fuera de Serra (Moncada): ACTIVO'
              : 'Simular fuera de Serra (Moncada)'}
          </button>

          <button
            type="button"
            className={geoOverride === 'serra' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => onChangeGeoOverride(geoOverride === 'serra' ? 'real' : 'serra')}
          >
            {geoOverride === 'serra'
              ? 'Simular dentro de Serra: ACTIVO'
              : 'Simular dentro de Serra (bypass GPS)'}
          </button>

          {!started && (
            <button type="button" className="btn-secondary" onClick={onRefreshLocation}>
              Volver a medir GPS ahora
            </button>
          )}

          {started && (
            <>
              <button
                type="button"
                className="btn-primary"
                disabled={unlockedCount >= 4}
                onClick={() => {
                  onForceUnlock();
                  onClose();
                }}
              >
                Forzar desbloqueo #{Math.min(4, unlockedCount + 1)}
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onReplayLast();
                  onClose();
                }}
              >
                Repetir última frase del Grinch
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onBackToPhone();
                  onClose();
                }}
              >
                Volver a la pantalla del teléfono
              </button>
            </>
          )}

          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              onClose();
              onOpenConfig();
            }}
          >
            Configuración (API Key / Voz)
          </button>

          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              onReset();
              onClose();
            }}
          >
            Reiniciar todo desde cero
          </button>
        </div>
      </div>
    </div>
  );
}
