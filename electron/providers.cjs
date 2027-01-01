// Humanoid: yapay zekâ sağlayıcıları (Claude, OpenAI, Gemini, Ollama, OpenAI uyumlu diğerleri)
// Claude kendi SDK'sıyla, diğerleri OpenAI uyumlu /chat/completions uç noktasıyla konuşur.

const PROVIDERS = {
  anthropic: { name: 'Claude', needsKey: true, model: 'claude-sonnet-5-6', helper: 'claude-haiku-5-5', keyUrl: 'https://platform.claude.com' },
  openai: { name: 'ChatGPT (OpenAI)', needsKey: true, base: 'https://api.openai.com/v1', model: '', helper: '', keyUrl: 'https://platform.openai.com/api-keys' },
  gemini: { name: 'Gemini (Google)', needsKey: true, base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: '', helper: '', keyUrl: 'https://aistudio.google.com/apikey' },
  ollama: { name: 'Ollama', needsKey: false, base: 'http://localhost:11434/v1', model: '', helper: '', keyUrl: 'https://ollama.com/download' },
  custom: { name: 'OpenAI-compatible', needsKey: false, base: '', model: '', helper: '', keyUrl: '' },
};
const ids = Object.keys(PROVIDERS);

// Sağlayıcının taban adresi (Ollama ve "diğer" için kullanıcı değiştirebilir)
function baseOf(id, conf) {
  const b = (conf && conf.baseUrl) || PROVIDERS[id].base || '';
  return b.replace(/\/+$/, '');
}

// ---------- Anthropic biçimindeki blokları OpenAI biçimine çevir ----------
async function pdfText(b64) {
  try {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(Buffer.from(b64, 'base64')));
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(text) ? text : [text];
    const out = pages.map((t, i) => `[Page ${i + 1}]\n${t}`).join('\n\n').trim();
    return out ? out.slice(0, 300000) : '[The PDF contains no selectable text]';
  } catch { return '[The PDF could not be read]'; }
}
async function toParts(id, blocks) {
  const parts = [];
  for (const b of blocks) {
    if (b.type === 'text') parts.push({ type: 'text', text: b.text });
    else if (b.type === 'image') parts.push({ type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } });
    else if (b.type === 'document') {
      if (id === 'openai') parts.push({ type: 'file', file: { filename: b.title || 'file.pdf', file_data: `data:application/pdf;base64,${b.source.data}` } });
      else parts.push({ type: 'text', text: `[PDF: ${b.title || 'file'} (text only)]\n${await pdfText(b.source.data)}` });
    }
  }
  return parts;
}
// Anthropic isteğini (system + messages) OpenAI uyumlu mesaj listesine çevirir
async function toChatMessages(id, system, relSystem, messages) {
  const out = [{ role: 'system', content: system }];
  if (relSystem) out.push({ role: 'system', content: relSystem });
  for (const m of messages) {
    if (typeof m.content === 'string') out.push({ role: m.role, content: m.content });
    else {
      const parts = await toParts(id, m.content);
      // Yazı dışında bir şey yoksa düz metin gönder (bazı sunucular dizi kabul etmez)
      out.push({ role: m.role, content: parts.every((p) => p.type === 'text') ? parts.map((p) => p.text).join('\n\n') : parts });
    }
  }
  return out;
}

// ---------- HTTP yardımcıları ----------
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
function headers(key) {
  const h = { 'Content-Type': 'application/json' };
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}
async function readError(res) {
  let t = ''; try { t = await res.text(); } catch {}
  try { const j = JSON.parse(t); const e = Array.isArray(j) ? j[0] && j[0].error : j.error; t = (e && (e.message || e)) || t; } catch {}
  return new HttpError(res.status, String(t).slice(0, 400));
}

// Akışlı sohbet: her yazı parçasında onText çağrılır. {usage} döner.
async function streamChat({ id, conf, key, model, messages, onText, signal }) {
  const body = { model, messages, stream: true };
  if (id === 'openai' || id === 'gemini') body.stream_options = { include_usage: true };
  const res = await fetch(`${baseOf(id, conf)}/chat/completions`, { method: 'POST', headers: headers(key), body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) throw await readError(res);
  const dec = new TextDecoder(); let buf = ''; let usage = null;
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      let j; try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw new HttpError(400, String(j.error.message || j.error));
      const t = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
      if (t) onText(t);
      if (j.usage) usage = j.usage;
    }
  }
  return { usage: usage ? { input_tokens: usage.prompt_tokens || 0, output_tokens: usage.completion_tokens || 0 } : {} };
}
// Kısa, akışsız istek (dal önerisi ve ilgili parça seçimi için)
async function complete({ id, conf, key, model, system, user, maxTokens }) {
  const body = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
  const res = await fetch(`${baseOf(id, conf)}/chat/completions`, { method: 'POST', headers: headers(key), body: JSON.stringify(body), signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw await readError(res);
  const j = await res.json();
  const text = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
  const u = j.usage || {};
  return { text: typeof text === 'string' ? text : '', usage: { input_tokens: u.prompt_tokens || 0, output_tokens: u.completion_tokens || 0 } };
}
// Kullanılabilir modeller (sohbete uygun olanlar)
const SKIP = /(embed|tts|whisper|dall-e|image|audio|realtime|moderation|transcri|search|babbage|davinci|computer-use|live|robotics|lyria|veo|imagen|omni|aqa|learnlm|sora|codex)/i;
async function listModels({ id, conf, key }) {
  if (id === 'anthropic') {
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const client = new Anthropic({ apiKey: key, timeout: 15000 });
    const out = []; for await (const m of client.models.list({ limit: 100 })) out.push(m.id);
    return out;
  }
  const res = await fetch(`${baseOf(id, conf)}/models`, { headers: headers(key), signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw await readError(res);
  const j = await res.json();
  const list = (j.data || j.models || []).map((m) => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean);
  const keep = id === 'ollama' || id === 'custom' ? list : list.filter((m) => !SKIP.test(m));
  return [...new Set(keep)].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
}

module.exports = { PROVIDERS, ids, baseOf, toChatMessages, streamChat, complete, listModels, HttpError };
