import {
  buildSystemPrompt,
  CHAT_MODEL_FALLBACKS,
  FORBIDDEN_SPOILER_PATTERNS,
  TTS_MODEL_FALLBACKS,
} from '../config/grinchConfig';

// Session-level caches so we never repeat failed model/payload probes on subsequent turns
let cachedChatModel = null;
let cachedTtsModel = null;
let cachedTtsMode = null; // 'full' | 'noMeta' | 'minimal'

const lastDiagnostics = {
  chatModel: '-',
  chatMs: 0,
  chatAttempts: 0,
  chatLog: '',
  ttsModel: '-',
  ttsFirstMs: 0,
  ttsMs: 0,
  ttsAttempts: 0,
  ttsLog: '',
};

export function getLastDiagnostics() {
  return { ...lastDiagnostics };
}

function buildModelQueue(preferredModel, defaults, cachedModel) {
  const seen = new Set();
  const list = [];
  for (const m of [cachedModel, preferredModel, ...defaults]) {
    if (m && !seen.has(m)) {
      seen.add(m);
      list.push(m);
    }
  }
  return list;
}

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

const CHAT_TIMEOUT_MS = 18000;
const TTS_TIMEOUT_MS = 15000;
const TTS_STREAM_FIRST_CHUNK_TIMEOUT_MS = 10000;

async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(`Timeout (${Math.round(timeoutMs / 1000)}s)`);
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Calls Gemini either directly (when a manual browser apiKey is provided)
 * or via the secure Vercel serverless proxy (/api/gemini) where GEMINI_API_KEY
 * stays 100% private on the server.
 */
async function callGeminiGenerateContent(model, payload, apiKey, timeoutMs = CHAT_TIMEOUT_MS) {
  if (apiKey) {
    return fetchWithTimeout(
      `${GEMINI_BASE_URL}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      timeoutMs
    );
  }

  return fetchWithTimeout(
    '/api/gemini',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, payload }),
    },
    timeoutMs
  );
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps raw 16-bit signed PCM (returned by Gemini TTS) into a valid WAV ArrayBuffer
 * so Safari iOS/iPadOS AudioContext.decodeAudioData() can play it reliably.
 */
function pcm16ToWavArrayBuffer(pcmBytes, sampleRate = 24000, numChannels = 1) {
  const buffer = new ArrayBuffer(44 + pcmBytes.byteLength);
  const view = new DataView(buffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true); // Byte rate
  view.setUint16(32, numChannels * 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, pcmBytes.byteLength, true);

  const target = new Uint8Array(buffer, 44);
  target.set(pcmBytes);
  return buffer;
}

/**
 * Hard code-level anti-spoiler check so forbidden gift words can NEVER be spoken or shown.
 */
function containsForbiddenSpoiler(text) {
  const normalized = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return FORBIDDEN_SPOILER_PATTERNS.some((pattern) => pattern.test(normalized));
}

const ANTI_SPOILER_FALLBACKS = [
  'Buen intento, Sari, pero de lo que hay dentro no pienso soltar ni una palabra. Cúrrate mejor tus argumentos.',
  '¿Crees que nací ayer? No voy a darte ni una sola pista de ese paquete. Sigue intentándolo.',
  'Eso es secreto de estado grinchiano, Sari. Cambia de estrategia si quieres acercarte al lazo.',
];

let antiSpoilerIdx = 0;

function parseGrinchJson(rawText, nextGiftNumber) {
  let cleaned = String(rawText || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  }
  const parsed = JSON.parse(cleaned);
  const userTranscript = String(parsed.user_transcript || '').trim();
  let reply = String(parsed.reply || '').trim() || 'Mmm... no te he oído bien. Repítemelo más alto.';
  const allowedMoods = ['grumpy', 'mocking', 'defeated'];
  let mood = allowedMoods.includes(parsed.mood) ? parsed.mood : 'grumpy';
  let unlockGift = Number(parsed.unlock_gift || 0);

  // Enforce strict unlock order
  if (unlockGift !== nextGiftNumber) {
    unlockGift = 0;
  }

  // Hard anti-spoiler shield
  if (containsForbiddenSpoiler(reply)) {
    console.warn('Filtro antispoiler activado; bloqueando respuesta:', reply);
    reply = ANTI_SPOILER_FALLBACKS[antiSpoilerIdx % ANTI_SPOILER_FALLBACKS.length];
    antiSpoilerIdx += 1;
    mood = 'mocking';
    unlockGift = 0;
  }

  return { user_transcript: userTranscript, reply, mood, unlock_gift: unlockGift };
}

/**
 * Builds model-appropriate thinkingConfig balancing intelligence/spelling and latency:
 * - Gemini Helium / 4.x / 3.8: thinkingLevel: 'low' (avoids typos and robotic repetition from 'minimal')
 * - Legacy Gemini 2.5: thinkingBudget: 256
 */
function getThinkingConfig(candidateModel) {
  const m = String(candidateModel || '').toLowerCase();
  if (m.includes('2.5')) {
    return { thinkingBudget: 256 };
  }
  return { thinkingLevel: 'low' };
}

/**
 * Sends Sari's recorded voice audio + conversation history to Gemini
 * and returns a strict JSON response { reply, mood, unlock_gift }.
 */
export async function askGrinch({
  apiKey,
  model = 'gemini-helium',
  audioBlob,
  audioMimeType,
  history,
  nextGiftNumber,
  attemptsOnCurrentGift,
}) {
  const t0 = performance.now();
  const audioBase64 = await blobToBase64(audioBlob);
  const cleanMime = (audioMimeType || 'audio/mp4').split(';')[0];

  const contents = [];

  for (const turn of history.slice(-14)) {
    contents.push({
      role: turn.role,
      parts: [{ text: turn.text }],
    });
  }

  contents.push({
    role: 'user',
    parts: [
      {
        text: `[Turno ${attemptsOnCurrentGift + 1} del Paquete #${nextGiftNumber}]. Escucha atentamente el audio de Sari. Transcribe brevemente lo que ha dicho en "user_transcript" y respóndele de forma natural e ingeniosa reaccionando directamente a SUS palabras, sin repetir frases ni argumentos que ya usaste arriba. Si no entiendes el audio o está en silencio, pídele con humor que vuelva a hablar manteniendo unlock_gift: 0.`,
      },
      {
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64,
        },
      },
    ],
  });

  const baseGenerationConfig = {
    temperature: 0.85,
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        user_transcript: { type: 'STRING' },
        reply: { type: 'STRING' },
        mood: { type: 'STRING', enum: ['grumpy', 'mocking', 'defeated'] },
        unlock_gift: { type: 'INTEGER' },
      },
      required: ['user_transcript', 'reply', 'mood', 'unlock_gift'],
    },
  };

  const systemInstruction = {
    parts: [{ text: buildSystemPrompt(nextGiftNumber) }],
  };

  const candidates = buildModelQueue(model, CHAT_MODEL_FALLBACKS, cachedChatModel);
  let lastError = null;
  let attempts = 0;
  const chatErrors = [];

  for (const candidateModel of candidates) {
    attempts += 1;
    const body = {
      systemInstruction,
      contents,
      generationConfig: {
        ...baseGenerationConfig,
        thinkingConfig: getThinkingConfig(candidateModel),
      },
    };

    try {
      let res = await callGeminiGenerateContent(candidateModel, body, apiKey);

      // If a model rejects thinkingConfig (400), retry cleanly without it
      if (!res.ok && res.status === 400) {
        attempts += 1;
        res = await callGeminiGenerateContent(
          candidateModel,
          {
            systemInstruction,
            contents,
            generationConfig: baseGenerationConfig,
          },
          apiKey
        );
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.warn(`Modelo de chat ${candidateModel} falló (${res.status}), probando respaldo...`, errText.slice(0, 140));
        chatErrors.push(`${candidateModel}:${res.status}`);
        lastError = new Error(`Gemini chat error (${candidateModel} / ${res.status}): ${errText.slice(0, 140)}`);
        continue;
      }

      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === 'string' && !p.thought) || parts.find((p) => typeof p.text === 'string');
      const rawText = textPart?.text;
      if (!rawText) {
        chatErrors.push(`${candidateModel}:empty`);
        lastError = new Error(`Gemini (${candidateModel}) no devolvió texto.`);
        continue;
      }

      cachedChatModel = candidateModel;
      lastDiagnostics.chatModel = candidateModel;
      lastDiagnostics.chatMs = Math.round(performance.now() - t0);
      lastDiagnostics.chatAttempts = attempts;
      lastDiagnostics.chatLog = chatErrors.join(', ');
      console.info(`[Grinch Chat] ${candidateModel} en ${lastDiagnostics.chatMs}ms (${attempts} intentos)`);

      return parseGrinchJson(rawText, nextGiftNumber);
    } catch (err) {
      console.warn(`Error con modelo de chat ${candidateModel}, probando respaldo...`, err);
      chatErrors.push(`${candidateModel}:${err?.name === 'TimeoutError' ? 'timeout' : 'err'}`);
      lastDiagnostics.chatLog = chatErrors.join(', ');
      lastError = err;
    }
  }

  lastDiagnostics.chatAttempts = attempts;
  lastDiagnostics.chatLog = chatErrors.join(', ');
  throw lastError || new Error('Todos los modelos de chat fallaron.');
}

/**
 * Checks whether raw bytes already start with a RIFF/WAV, ID3/MP3, or OGG header
 * so we never double-wrap an already encoded audio file in a WAV header.
 */
function hasAudioContainerHeader(bytes) {
  if (!bytes || bytes.length < 4) return false;
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return true;
  return false;
}

const GRINCH_VOICE_STYLE =
  'Strong European Castilian Spanish (Spain, Madrid) accent with clear c/z distinción pronunciation (/θ/), NOT Latin American and NOT neutral. Deep, raspy, gravelly, theatrical, grumpy, sarcastic and mischievous villain voice like the classic Grinch, slightly growling with smug amusement and dramatic pauses.';

function buildTtsPayload(ttsModel, prompt, voiceName, mode) {
  const isLegacy25 = ttsModel.includes('2.5');

  if (mode === 'minimal') {
    return {
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: isLegacy25
                ? `Lee esto en español de España (acento de Madrid, con distinción de c/z), con voz grave, rasposa y teatral como el Grinch:\n\n"${prompt}"`
                : prompt,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    };
  }

  if (mode === 'noMeta' || isLegacy25) {
    return {
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: isLegacy25
                ? `Lee esto en español de España (acento de Madrid, con distinción de c/z), con voz grave, rasposa y teatral como el Grinch:\n\n"${prompt}"`
                : prompt,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          languageCode: 'es-ES',
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    };
  }

  // 'full' mode (Gemini 3.8 TTS with speechMetadata + es-ES)
  return {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: prompt,
            speechMetadata: {
              style: GRINCH_VOICE_STYLE,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        languageCode: 'es-ES',
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  };
}

async function callGeminiStreamGenerateContent(model, payload, apiKey, signal) {
  if (apiKey) {
    return fetchWithTimeout(
      `${GEMINI_BASE_URL}/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      TTS_STREAM_FIRST_CHUNK_TIMEOUT_MS,
      signal
    );
  }

  return fetchWithTimeout(
    '/api/gemini-stream',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, payload }),
    },
    TTS_STREAM_FIRST_CHUNK_TIMEOUT_MS,
    signal
  );
}

/**
 * Extracts raw 16-bit PCM bytes + sampleRate from either raw L16 PCM or a WAV-wrapped chunk.
 * Returns null if the bytes are MP3/OGG (non-PCM).
 */
function extractPcmFromChunk(bytes, mime) {
  if (!bytes || bytes.byteLength < 4) return null;
  const lowerMime = String(mime || '').toLowerCase();
  if (lowerMime.includes('mp3') || lowerMime.includes('mpeg') || lowerMime.includes('ogg')) {
    return null;
  }

  // RIFF/WAV header -> read sample rate and strip 44-byte header
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes.byteLength > 44) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, 44);
    const sampleRate = view.getUint32(24, true) || 24000;
    return { pcmBytes: bytes.subarray(44), sampleRate };
  }

  const rateMatch = lowerMime.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  return { pcmBytes: bytes, sampleRate };
}

/**
 * Real-time SSE streaming Gemini TTS: yields PCM16 audio chunks via onPcmChunk
 * as soon as Google synthesizes the first ~200ms of speech (~1-1.5s TTFA).
 */
export async function streamGeminiTts({
  apiKey,
  text,
  voiceName = 'Algenib',
  ttsModel: preferredTtsModel = null,
  onPcmChunk,
  signal,
}) {
  const prompt = String(text || '').trim();
  if (!prompt) throw new Error('Texto vacío para TTS');

  const t0 = performance.now();
  const effectiveCache = preferredTtsModel && preferredTtsModel !== cachedTtsModel ? null : cachedTtsModel;
  const candidates = buildModelQueue(preferredTtsModel, TTS_MODEL_FALLBACKS, effectiveCache);
  let lastError = null;
  let attempts = 0;
  const ttsErrors = [];

  for (const ttsModel of candidates) {
    const isLegacy25 = ttsModel.includes('2.5');
    const modesToTry =
      effectiveCache === ttsModel && cachedTtsMode
        ? [cachedTtsMode]
        : isLegacy25
        ? ['noMeta', 'minimal']
        : ['full', 'noMeta', 'minimal'];

    for (const mode of modesToTry) {
      attempts += 1;
      const body = buildTtsPayload(ttsModel, prompt, voiceName, mode);

      try {
        const res = await callGeminiStreamGenerateContent(ttsModel, body, apiKey, signal);
        if (!res.ok || !res.body) {
          const errText = await res.text().catch(() => '');
          const shortReason = errText.replace(/\s+/g, ' ').slice(0, 80);
          ttsErrors.push(`${ttsModel}[${mode}]:${res.status} ${shortReason}`);
          lastError = new Error(`TTS stream ${ttsModel} (${res.status})`);
          if (res.status === 400) continue;
          break;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';
        let gotAnyAudio = false;
        let firstChunkMs = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });

          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() || '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;

            let parsed;
            try {
              parsed = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            const parts = parsed?.candidates?.[0]?.content?.parts || [];
            for (const part of parts) {
              if (!part?.inlineData?.data) continue;
              const mime = part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
              const bytes = base64ToUint8Array(part.inlineData.data);
              const pcm = extractPcmFromChunk(bytes, mime);
              if (!pcm || pcm.pcmBytes.byteLength < 2) continue;

              if (!gotAnyAudio) {
                gotAnyAudio = true;
                firstChunkMs = Math.round(performance.now() - t0);
                cachedTtsModel = ttsModel;
                cachedTtsMode = mode;
                lastDiagnostics.ttsModel = `${ttsModel} (${mode}, stream)`;
                lastDiagnostics.ttsFirstMs = firstChunkMs;
                lastDiagnostics.ttsAttempts = attempts;
                lastDiagnostics.ttsLog = ttsErrors.join(' | ');
              }

              onPcmChunk(pcm);
            }
          }
        }

        if (gotAnyAudio) {
          lastDiagnostics.ttsMs = Math.round(performance.now() - t0);
          console.info(
            `[Grinch TTS Stream] ${ttsModel} (${mode}) primer audio en ${firstChunkMs}ms, total ${lastDiagnostics.ttsMs}ms`
          );
          return;
        }

        ttsErrors.push(`${ttsModel}[${mode}]:empty-stream`);
        lastError = new Error(`TTS stream ${ttsModel} sin audio`);
        break;
      } catch (err) {
        if (err?.name === 'AbortError') return;
        ttsErrors.push(`${ttsModel}[${mode}]:err`);
        lastError = err;
        break;
      }
    }
  }

  throw lastError || new Error('Todos los modelos de Gemini TTS stream fallaron.');
}

/**
 * Generates expressive Grinch speech using Gemini TTS (returns WAV/audio ArrayBuffer),
 * caching the working model & payload mode so turns 2+ never waste 400/404 round-trips.
 */
export async function synthesizeWithGemini({ apiKey, text, voiceName = 'Algenib', ttsModel: preferredTtsModel = null }) {
  const prompt = String(text || '').trim();
  if (!prompt) throw new Error('Texto vacío para TTS');

  const t0 = performance.now();
  // If user explicitly switched model in Config, honor it first instead of stale cache
  const effectiveCache = preferredTtsModel && preferredTtsModel !== cachedTtsModel ? null : cachedTtsModel;
  const candidates = buildModelQueue(preferredTtsModel, TTS_MODEL_FALLBACKS, effectiveCache);
  let lastError = null;
  let attempts = 0;
  const ttsErrors = [];

  for (const ttsModel of candidates) {
    const isLegacy25 = ttsModel.includes('2.5');
    const modesToTry =
      cachedTtsModel === ttsModel && cachedTtsMode
        ? [cachedTtsMode]
        : isLegacy25
        ? ['noMeta', 'minimal']
        : ['full', 'noMeta', 'minimal'];

    for (const mode of modesToTry) {
      attempts += 1;
      const body = buildTtsPayload(ttsModel, prompt, voiceName, mode);

      try {
        const res = await callGeminiGenerateContent(ttsModel, body, apiKey, TTS_TIMEOUT_MS);

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          console.warn(`TTS ${ttsModel} (${mode}) falló (${res.status}):`, errText.slice(0, 140));
          const shortReason = errText.replace(/\s+/g, ' ').slice(0, 80);
          ttsErrors.push(`${ttsModel}[${mode}]:${res.status} ${shortReason}`);
          lastError = new Error(`TTS ${ttsModel} (${res.status})`);
          // Only retry other payload modes on 400; for 404/429/500 skip straight to next model
          if (res.status === 400) continue;
          break;
        }

        const data = await res.json();
        const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (!part) {
          ttsErrors.push(`${ttsModel}[${mode}]:no-audio`);
          lastError = new Error(`TTS ${ttsModel} sin audio`);
          break;
        }

        cachedTtsModel = ttsModel;
        cachedTtsMode = mode;
        lastDiagnostics.ttsModel = `${ttsModel} (${mode})`;
        lastDiagnostics.ttsMs = Math.round(performance.now() - t0);
        lastDiagnostics.ttsAttempts = attempts;
        lastDiagnostics.ttsLog = ttsErrors.join(' | ');
        console.info(`[Grinch TTS] ${ttsModel} (${mode}) en ${lastDiagnostics.ttsMs}ms (${attempts} intentos)`);

        const mime = part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
        const bytes = base64ToUint8Array(part.inlineData.data);

        if (
          hasAudioContainerHeader(bytes) ||
          mime.toLowerCase().includes('wav') ||
          mime.toLowerCase().includes('mp3') ||
          mime.toLowerCase().includes('mpeg')
        ) {
          return { buffer: bytes.buffer, mimeType: mime.includes('mp3') || mime.includes('mpeg') ? 'audio/mpeg' : 'audio/wav' };
        }

        const rateMatch = mime.match(/rate=(\d+)/i);
        const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
        return { buffer: pcm16ToWavArrayBuffer(bytes, sampleRate, 1), mimeType: 'audio/wav' };
      } catch (err) {
        console.warn(`Error con modelo TTS ${ttsModel}:`, err);
        lastError = err;
        break;
      }
    }
  }

  throw lastError || new Error('Todos los modelos de Gemini TTS fallaron.');
}

/**
 * Optional ElevenLabs TTS (if the user adds their free API Key + Voice ID).
 */
export async function synthesizeWithElevenLabs({ apiKey, voiceId, text }) {
  if (!apiKey || !voiceId) throw new Error('Faltan datos de ElevenLabs');

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'xi-api-key': apiKey,
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.42,
        similarity_boost: 0.78,
        style: 0.55,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`ElevenLabs TTS error (${res.status})`);
  }

  return res.arrayBuffer();
}
