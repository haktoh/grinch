import { buildSystemPrompt } from '../config/grinchConfig';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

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

function parseGrinchJson(rawText, nextGiftNumber) {
  let cleaned = String(rawText || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  }
  const parsed = JSON.parse(cleaned);
  const reply = String(parsed.reply || '').trim() || 'Mmm... no te he oído bien. Repítemelo más alto.';
  const allowedMoods = ['grumpy', 'mocking', 'defeated'];
  const mood = allowedMoods.includes(parsed.mood) ? parsed.mood : 'grumpy';
  let unlockGift = Number(parsed.unlock_gift || 0);
  // Enforce strict unlock order
  if (unlockGift !== nextGiftNumber) {
    unlockGift = 0;
  }
  return { reply, mood, unlock_gift: unlockGift };
}

/**
 * Sends Sari's recorded voice audio + conversation history to Gemini 2.5 Flash
 * and returns a strict JSON response { reply, mood, unlock_gift }.
 */
export async function askGrinch({
  apiKey,
  model = 'gemini-2.5-flash',
  audioBlob,
  audioMimeType,
  history,
  nextGiftNumber,
  attemptsOnCurrentGift,
}) {
  if (!apiKey) {
    throw new Error('Falta la API Key de Gemini. Configúrala antes de empezar.');
  }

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
        text: `[Turno ${attemptsOnCurrentGift + 1} intentando desbloquear el Paquete #${nextGiftNumber}]. Escucha el audio de Sari y responde como el Grinch en el JSON estricto indicado. Si no entiendes el audio o está en silencio, búrlate un poco y pídele que vuelva a hablar más claro manteniendo unlock_gift: 0.`,
      },
      {
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64,
        },
      },
    ],
  });

  const body = {
    systemInstruction: {
      parts: [{ text: buildSystemPrompt(nextGiftNumber) }],
    },
    contents,
    generationConfig: {
      temperature: 0.95,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          reply: { type: 'STRING' },
          mood: { type: 'STRING', enum: ['grumpy', 'mocking', 'defeated'] },
          unlock_gift: { type: 'INTEGER' },
        },
        required: ['reply', 'mood', 'unlock_gift'],
      },
    },
  };

  const res = await fetch(`${GEMINI_BASE_URL}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini chat error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini no devolvió texto en la respuesta.');
  }

  return parseGrinchJson(rawText, nextGiftNumber);
}

/**
 * Generates expressive Grinch speech using Gemini TTS (returns WAV ArrayBuffer).
 */
export async function synthesizeWithGemini({ apiKey, text, voiceName = 'Algenib' }) {
  if (!apiKey) throw new Error('Sin API Key para Gemini TTS');

  const prompt = `Lee el siguiente diálogo en español de España actuando como el Grinch: voz grave, algo rasposa, teatral, sarcástica, picón y muy expresiva (sin añadir ni cambiar palabras):\n\n"${text}"`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      },
    },
  };

  const res = await fetch(
    `${GEMINI_BASE_URL}/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini TTS error (${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) throw new Error('Gemini TTS no devolvió audio.');

  const mime = part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
  const pcmBytes = base64ToUint8Array(part.inlineData.data);

  if (mime.toLowerCase().includes('wav') || mime.toLowerCase().includes('mp3') || mime.toLowerCase().includes('mpeg')) {
    return pcmBytes.buffer;
  }

  const rateMatch = mime.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  return pcm16ToWavArrayBuffer(pcmBytes, sampleRate, 1);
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
