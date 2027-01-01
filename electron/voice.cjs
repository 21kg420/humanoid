// Humanoid: sesli mesajı yazıya çevirme
// Sıra (Otomatik): OpenAI anahtarı varsa OpenAI, yoksa Gemini anahtarı varsa Gemini,
// yoksa bilgisayarda çalışan Whisper (ilk kullanımda model indirilir).
const path = require('node:path');

// 16 kHz tek kanallı Float32 sesi 16 bit WAV dosyasına çevirir
function toWav(samples, rate = 16000) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) { const v = Math.max(-1, Math.min(1, samples[i])); buf.writeInt16LE(Math.round(v < 0 ? v * 32768 : v * 32767), 44 + i * 2); }
  return buf;
}
const LANG_NAMES = { tr: 'turkish', en: 'english', nl: 'dutch', de: 'german', fr: 'french', es: 'spanish', it: 'italian' };

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function fail(res) { let t = ''; try { t = await res.text(); } catch {} try { const j = JSON.parse(t); t = (j.error && (j.error.message || j.error)) || t; } catch {} return new HttpError(res.status, String(t).slice(0, 300)); }

// ---------- OpenAI ----------
let openaiModel = null;
async function pickOpenAIModel(base, key) {
  if (openaiModel) return openaiModel;
  try {
    const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
    const ids = r.ok ? ((await r.json()).data || []).map((m) => m.id) : [];
    const t = ids.filter((m) => /transcribe/i.test(m) && !/diariz|realtime/i.test(m)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
    openaiModel = t.find((m) => /mini/i.test(m)) || t[0] || (ids.includes('whisper-1') ? 'whisper-1' : 'whisper-1');
  } catch { openaiModel = 'whisper-1'; }
  return openaiModel;
}
async function viaOpenAI({ base, key, samples, lang }) {
  const model = await pickOpenAIModel(base, key);
  const form = new FormData();
  form.append('file', new Blob([toWav(samples)], { type: 'audio/wav' }), 'voice.wav');
  form.append('model', model);
  if (lang) form.append('language', lang);
  const res = await fetch(`${base}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw await fail(res);
  const j = await res.json();
  return { text: String(j.text || '').trim(), engine: 'OpenAI', seconds: samples.length / 16000 };
}

// ---------- Gemini ----------
async function viaGemini({ key, model, samples, lang }) {
  const name = LANG_NAMES[lang] || 'the spoken language';
  const body = {
    contents: [{ role: 'user', parts: [
      { text: `Transcribe this voice message word for word in ${name}. Output only the transcript, with normal punctuation, and nothing else. If there is no speech, output nothing.` },
      { inline_data: { mime_type: 'audio/wav', data: toWav(samples).toString('base64') } },
    ] }],
  };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000),
  });
  if (!res.ok) throw await fail(res);
  const j = await res.json();
  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
  return { text: parts.filter((p) => !p.thought).map((p) => p.text || '').join('').trim(), engine: 'Gemini', usage: j.usageMetadata };
}

// ---------- Bilgisayarda Whisper ----------
const LOCAL_MODELS = { base: 'onnx-community/whisper-base', small: 'onnx-community/whisper-small' };
const loaded = new Map();
async function localPipeline(cacheDir, size, onProgress) {
  const id = LOCAL_MODELS[size] || LOCAL_MODELS.small;
  if (loaded.has(id)) return loaded.get(id);
  const p = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.cacheDir = cacheDir;
    if (process.env.HUMANOID_LOCAL_MODELS) { env.localModelPath = process.env.HUMANOID_LOCAL_MODELS; env.allowRemoteModels = false; }
    const files = new Map();
    return pipeline('automatic-speech-recognition', id, {
      dtype: 'int8', device: 'cpu',
      progress_callback: (e) => {
        if (e.status !== 'progress' || !e.total) return;
        files.set(e.file, [e.loaded, e.total]);
        let a = 0, b = 0; for (const [l, t] of files.values()) { a += l; b += t; }
        onProgress && onProgress(Math.round((a / b) * 100), b);
      },
    });
  })();
  loaded.set(id, p);
  try { return await p; } catch (e) { loaded.delete(id); throw e; }
}
async function viaLocal({ cacheDir, size, samples, lang, onProgress }) {
  const asr = await localPipeline(cacheDir, size, onProgress);
  const opts = { chunk_length_s: 30, stride_length_s: 5, task: 'transcribe' };
  if (LANG_NAMES[lang]) opts.language = LANG_NAMES[lang];
  const r = await asr(samples, opts);
  return { text: String((r && r.text) || '').trim(), engine: 'Whisper' };
}

module.exports = { toWav, viaOpenAI, viaGemini, viaLocal, HttpError, LOCAL_MODELS };
