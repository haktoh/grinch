import React, { useState } from 'react';
import { GEMINI_TTS_MODELS, GEMINI_TTS_VOICES } from '../config/grinchConfig';

export function ConfigModal({ settings, onSave, onClose, required = false }) {
  const [draft, setDraft] = useState({ ...settings });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...draft,
      geminiApiKey: draft.geminiApiKey.trim(),
      elevenLabsApiKey: draft.elevenLabsApiKey.trim(),
      elevenLabsVoiceId: draft.elevenLabsVoiceId.trim(),
      lipSyncThreshold: Number(draft.lipSyncThreshold) || 0.045,
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="config-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="config-title">Configuración del Grinch</h2>
          {!required && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="config-form">
          <label className="field">
            <span>API Key de Gemini (opcional si está en Vercel)</span>
            <input
              type="password"
              value={draft.geminiApiKey}
              onChange={(e) => setDraft({ ...draft, geminiApiKey: e.target.value })}
              placeholder="Vacío = usar clave secreta del servidor"
              autoComplete="off"
            />
            <small>Déjalo vacío para usar la variable secreta GEMINI_API_KEY de Vercel.</small>
          </label>

          <label className="field">
            <span>Proveedor de voz (TTS)</span>
            <select
              value={draft.ttsProvider}
              onChange={(e) => setDraft({ ...draft, ttsProvider: e.target.value })}
            >
              <option value="gemini">Gemini TTS (Gratis — recomendada)</option>
              <option value="elevenlabs">ElevenLabs (Opcional)</option>
              <option value="browser">Voz del iPad (Fallback local)</option>
            </select>
          </label>

          {draft.ttsProvider === 'gemini' && (
            <>
              <label className="field">
                <span>Modelo de voz Gemini</span>
                <select
                  value={draft.geminiTtsModel || 'gemini-3.8-flash-tts'}
                  onChange={(e) => setDraft({ ...draft, geminiTtsModel: e.target.value })}
                >
                  {GEMINI_TTS_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Voz de Gemini</span>
                <select
                  value={draft.geminiTtsVoice}
                  onChange={(e) => setDraft({ ...draft, geminiTtsVoice: e.target.value })}
                >
                  {GEMINI_TTS_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {draft.ttsProvider === 'elevenlabs' && (
            <>
              <label className="field">
                <span>ElevenLabs API Key</span>
                <input
                  type="password"
                  value={draft.elevenLabsApiKey}
                  onChange={(e) => setDraft({ ...draft, elevenLabsApiKey: e.target.value })}
                  placeholder="sk_..."
                />
              </label>
              <label className="field">
                <span>ElevenLabs Voice ID</span>
                <input
                  type="text"
                  value={draft.elevenLabsVoiceId}
                  onChange={(e) => setDraft({ ...draft, elevenLabsVoiceId: e.target.value })}
                  placeholder="ID de la voz"
                />
              </label>
            </>
          )}

          <label className="field">
            <span>Sensibilidad lip-sync ({Number(draft.lipSyncThreshold).toFixed(3)})</span>
            <input
              type="range"
              min="0.015"
              max="0.12"
              step="0.005"
              value={draft.lipSyncThreshold}
              onChange={(e) => setDraft({ ...draft, lipSyncThreshold: Number(e.target.value) })}
            />
          </label>

          <div className="modal-actions">
            {!required && (
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancelar
              </button>
            )}
            <button type="submit" className="btn-primary">
              Guardar y continuar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
