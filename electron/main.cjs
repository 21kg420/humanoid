// Humanoid: ana süreç (pencere, dosyalar, Claude bağlantısı)
const { app, BrowserWindow, ipcMain, safeStorage, dialog, shell, Menu, nativeImage } = require('electron');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const voice = require('./voice.cjs');
const importer = require('./importer.cjs');
const { PROVIDERS, ids: PROVIDER_IDS, baseOf, toChatMessages, streamChat, complete, listModels } = require('./providers.cjs');
const fs = require('node:fs');

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const PRICES = { // dolar / milyon token: girdi, çıktı, önbellekten okuma, önbelleğe yazma
  'claude-sonnet-5-6': [2, 10, 0.10, 2.5],
  'claude-opus-5-6': [4, 20, 0.20, 5],
  'claude-haiku-5-5': [0.10, 0.50, 0.01, 0.125],
};

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJSONAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}
// Arayüz dili: 'en' (varsayılan) ya da 'tr'. T('türkçe', 'english') o anki dile göre seçer.
let LANG = 'en';
const T = (tr, en) => (LANG === 'tr' ? tr : en);
function loadSettings() {
  const s = readJSON(SETTINGS_FILE(), {});
  LANG = s.lang === 'tr' ? 'tr' : 'en';
  const providers = s.providers || {};
  // Eski sürümlerden kalan tek Claude ayarını yeni yapıya taşı
  if (!providers.anthropic) providers.anthropic = { model: s.model || PROVIDERS.anthropic.model, keyEnc: s.apiKeyEnc || null };
  for (const id of PROVIDER_IDS) providers[id] = { model: '', helperModel: '', baseUrl: '', keyEnc: null, ...(providers[id] || {}) };
  if (!providers.anthropic.model) providers.anthropic.model = PROVIDERS.anthropic.model;
  return {
    lang: LANG,
    provider: PROVIDERS[s.provider] ? s.provider : 'anthropic',
    providers,
    dataDir: s.dataDir || path.join(app.getPath('documents'), 'Humanoid'),
    usage: s.usage || {},
    usageDays: s.usageDays || {},
    credit: s.credit && Number.isFinite(+s.credit.amount) ? { amount: +s.credit.amount, since: String(s.credit.since || new Date().toISOString()), base: +s.credit.base || 0 } : null,
    adminKeyEnc: s.adminKeyEnc || null,
    voiceEngine: ['auto', 'local', 'openai', 'gemini'].includes(s.voiceEngine) ? s.voiceEngine : 'auto',
    voiceLang: s.voiceLang || '',
    voiceSize: s.voiceSize === 'base' ? 'base' : 'small',
  };
}
function saveSettings(s) { writeJSONAtomic(SETTINGS_FILE(), s); }
function getApiKey(s, id = s.provider) {
  const c = s.providers[id];
  if (!c || !c.keyEnc) return null;
  try { return safeStorage.decryptString(Buffer.from(c.keyEnc, 'base64')); } catch { return null; }
}
// Şu an seçili sağlayıcı: anahtarı, modeli ve kullanılabilir olup olmadığı
function active(s) {
  const id = s.provider, conf = s.providers[id], P = PROVIDERS[id];
  const key = getApiKey(s, id);
  const model = conf.model || P.model;
  const usable = !!model && (P.needsKey ? !!key : (id !== 'custom' || !!conf.baseUrl));
  return { id, conf, key, model, helper: conf.helperModel || P.helper || model, usable, name: P.name };
}
const dataFile = (s) => path.join(s.dataDir, 'humanoid-veri.json');
const monthKey = () => new Date().toISOString().slice(0, 7);

function adminKey(s) { if (!s.adminKeyEnc) return null; try { return safeStorage.decryptString(Buffer.from(s.adminKeyEnc, 'base64')); } catch { return null; } }
// Kredi yüklendiğinden beri bu bilgisayarda hesaplanan harcama
function spentSince(s) {
  if (!s.credit) return 0;
  const since = s.credit.since.slice(0, 10);
  let t = 0; for (const [d, v] of Object.entries(s.usageDays)) if (d >= since) t += v.dollars || 0;
  return Math.max(0, t - (s.credit.base || 0));
}
function publicSettings(s) {
  const m = s.usage[monthKey()] || { dollars: 0, messages: 0, tokens: 0 };
  const a = active(s);
  const providers = {};
  for (const id of PROVIDER_IDS) { const c = s.providers[id]; providers[id] = { model: c.model, helperModel: c.helperModel, baseUrl: c.baseUrl || PROVIDERS[id].base || '', hasKey: !!getApiKey(s, id) }; }
  return { provider: a.id, providerName: a.name, providers, model: a.model, lang: s.lang, dataDir: s.dataDir, hasKey: a.usable, monthDollars: m.dollars, monthMessages: m.messages, monthTokens: m.tokens || 0, todayDollars: (s.usageDays[dayKey()] || { dollars: 0 }).dollars, spentSinceCredit: spentSince(s), credit: s.credit, hasAdmin: !!adminKey(s), voice: { engine: s.voiceEngine, lang: s.voiceLang || s.lang, size: s.voiceSize, resolved: voiceEngineFor(s) } };
}

// ---------- Markdown kopyaları ----------
function safeName(t) {
  return (t || 'Adsiz').replace(/[\\/:*?"<>|#&'%]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Adsiz';
}
function writeMarkdown(s, data) {
  try {
    const root = path.join(s.dataDir, 'Konusmalar');
    fs.rmSync(root, { recursive: true, force: true });
    for (const p of data.projects || []) {
      const dir = path.join(root, safeName(p.name));
      fs.mkdirSync(dir, { recursive: true });
      for (const n of (data.convs || []).filter((x) => x.projectId === p.id)) {
        const lines = [`# ${n.title}`, '', `${T('Proje', 'Project')}: ${p.name}`, `${T('Oluşturuldu', 'Created')}: ${n.createdAt}`, ''];
        for (const m of n.messages || []) {
          lines.push(m.role === 'user' ? T('## Sen', '## You') : T('## Yapay zekâ', '## AI'), '');
          if (m.attachments && m.attachments.length) lines.push(...m.attachments.map((a) => `[${T('Ek', 'Attachment')}: ${a.name}](../../${a.rel.replace(/\\/g, '/')})`), '');
          lines.push(m.text, '');
        }
        fs.writeFileSync(path.join(dir, `${safeName(n.title)} (${n.id.slice(0, 6)}).md`), lines.join('\n'), 'utf8');
      }
    }
  } catch (e) { console.error('Markdown yazılamadı', e); }
}

// ---------- Pencere ----------
let win;
function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    title: 'Humanoid', backgroundColor: '#E7ECEA', show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  // Mikrofon izni: sadece ses; kamera istenirse reddedilir
  win.webContents.session.setPermissionRequestHandler((_wc, permission, cb, details) => {
    if (permission === 'media') return cb(!(details.mediaTypes || []).includes('video'));
    cb(true);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (process.env.HUMANOID_DEV) win.loadURL(process.env.HUMANOID_DEV);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

// ---------- IPC ----------
ipcMain.handle('data:load', () => {
  const s = loadSettings();
  return readJSON(dataFile(s), null);
});
let lastMd = 0, mdTimer = null;
ipcMain.handle('data:save', (_e, data) => {
  const s = loadSettings();
  writeJSONAtomic(dataFile(s), data);
  clearTimeout(mdTimer);
  mdTimer = setTimeout(() => writeMarkdown(s, data), Date.now() - lastMd > 5000 ? 0 : 3000);
  lastMd = Date.now();
  return true;
});
ipcMain.handle('settings:get', () => publicSettings(loadSettings()));
ipcMain.handle('settings:set', (_e, patch) => {
  const s = loadSettings();
  if (patch.lang === 'en' || patch.lang === 'tr') { s.lang = patch.lang; LANG = patch.lang; }
  if (patch.credit === null) s.credit = null;
  else if (patch.credit && Number.isFinite(+patch.credit.amount) && +patch.credit.amount >= 0) {
    const since = patch.credit.since || new Date().toISOString();
    // Aynı gün daha önce harcanan kısım yeni yüklenen krediden düşülmesin
    const base = patch.credit.since && s.credit && s.credit.since === patch.credit.since ? s.credit.base || 0 : (s.usageDays[since.slice(0, 10)] || { dollars: 0 }).dollars;
    s.credit = { amount: Math.round(+patch.credit.amount * 100) / 100, since, base };
  }
  if (typeof patch.adminKey === 'string') {
    const k = patch.adminKey.trim();
    if (!k) s.adminKeyEnc = null;
    else if (!/^sk-ant-admin/.test(k)) throw new Error(T('Bu bir Admin anahtarı değil. Admin anahtarları sk-ant-admin ile başlar.', 'This is not an Admin key. Admin keys start with sk-ant-admin.'));
    else if (safeStorage.isEncryptionAvailable()) s.adminKeyEnc = safeStorage.encryptString(k).toString('base64');
    else throw new Error(T('Bu bilgisayarda şifreli saklama kullanılamıyor.', 'Encrypted storage is not available on this computer.'));
  }
  if (patch.provider && PROVIDERS[patch.provider]) s.provider = patch.provider;
  if (['auto', 'local', 'openai', 'gemini'].includes(patch.voiceEngine)) s.voiceEngine = patch.voiceEngine;
  if (typeof patch.voiceLang === 'string' && /^[a-z]{2}$/.test(patch.voiceLang)) s.voiceLang = patch.voiceLang;
  if (patch.voiceSize === 'base' || patch.voiceSize === 'small') s.voiceSize = patch.voiceSize;
  const c = s.providers[s.provider];
  if (typeof patch.model === 'string') c.model = patch.model.trim();
  if (typeof patch.helperModel === 'string') c.helperModel = patch.helperModel.trim();
  if (typeof patch.baseUrl === 'string') {
    const u = patch.baseUrl.trim();
    if (u && !/^https?:\/\/[^\s]+$/i.test(u)) throw new Error(T('Adres http:// ya da https:// ile başlamalı.', 'The address must start with http:// or https://.'));
    c.baseUrl = u;
  }
  if (typeof patch.apiKey === 'string') {
    const k = patch.apiKey.trim();
    if (!k) c.keyEnc = null;
    else if (safeStorage.isEncryptionAvailable()) c.keyEnc = safeStorage.encryptString(k).toString('base64');
    else throw new Error(T('Bu bilgisayarda şifreli saklama kullanılamıyor.', 'Encrypted storage is not available on this computer.'));
  }
  saveSettings(s);
  return publicSettings(s);
});
// ---------- Sesli mesaj ----------
function voiceEngineFor(s) {
  if (s.voiceEngine !== 'auto') return s.voiceEngine;
  if (getApiKey(s, 'openai')) return 'openai';
  if (getApiKey(s, 'gemini')) return 'gemini';
  return 'local';
}
ipcMain.handle('voice:transcribe', async (e, samples) => {
  const s = loadSettings();
  const engine = voiceEngineFor(s);
  const lang = s.voiceLang || s.lang;
  const arr = samples instanceof Float32Array ? samples : new Float32Array(samples || []);
  if (arr.length < 16000 * 0.3) return { error: T('Kayıt çok kısa. Düğmeye basıp konuş, bitince tekrar bas.', 'The recording is too short. Press the button, speak, then press it again.') };
  const seconds = arr.length / 16000;
  try {
    if (engine === 'openai') {
      const key = getApiKey(s, 'openai');
      if (!key) return { error: T('OpenAI anahtarı yok. Ayarlar’dan ekle ya da bilgisayarda çevirmeyi seç.', 'No OpenAI key. Add one in Settings or choose on-computer transcription.') };
      const r = await voice.viaOpenAI({ base: baseOf('openai', s.providers.openai), key, samples: arr, lang });
      return r;
    }
    if (engine === 'gemini') {
      const key = getApiKey(s, 'gemini');
      if (!key) return { error: T('Gemini anahtarı yok. Ayarlar’dan ekle ya da bilgisayarda çevirmeyi seç.', 'No Gemini key. Add one in Settings or choose on-computer transcription.') };
      let model = s.providers.gemini.helperModel || s.providers.gemini.model;
      if (!model) { try { const list = await listModels({ id: 'gemini', conf: s.providers.gemini, key }); model = list.find((m) => /flash/i.test(m) && !/lite/i.test(m)) || list.find((m) => /flash/i.test(m)) || list[0]; } catch {} }
      if (!model) return { error: T('Gemini için bir model bulunamadı. Ayarlar’dan Gemini’yi seçip bir model seç.', 'No Gemini model found. Choose Gemini in Settings and pick a model.') };
      const r = await voice.viaGemini({ key, model, samples: arr, lang });
      if (r.usage) addUsage(model, { input_tokens: r.usage.promptTokenCount || 0, output_tokens: r.usage.candidatesTokenCount || 0 }, false);
      return r;
    }
    const r = await voice.viaLocal({ cacheDir: path.join(app.getPath('userData'), 'models'), size: s.voiceSize, samples: arr, lang,
      onProgress: (pct, total) => { if (!e.sender.isDestroyed()) e.sender.send('voice:progress', { pct, mb: Math.round(total / 1048576) }); } });
    return r;
  } catch (err) {
    console.error('ses çevirme başarısız', err && err.message);
    const st = err && err.status;
    if (st === 401 || st === 403) return { error: T('Ses çevirici anahtarı kabul etmedi. Ayarlar’dan kontrol et.', 'The transcription service didn’t accept the key. Check it in Settings.') };
    if (st === 429) return { error: T('Çok fazla istek gitti. Biraz bekleyip tekrar dene.', 'Too many requests. Wait a moment and try again.') };
    if (engine === 'local') return { error: T('Bilgisayardaki ses modeli çalışmadı. İlk kullanımda model indirilir; internet bağlantını kontrol edip tekrar dene.', 'The on-computer speech model didn’t work. It is downloaded on first use; check your internet connection and try again.') + (err && err.message ? ` (${String(err.message).slice(0, 120)})` : '') };
    return { error: T('Ses yazıya çevrilemedi: ', 'Couldn’t transcribe the voice message: ') + String((err && err.message) || '').slice(0, 200) };
  }
});
// ---------- Kesin harcama (Admin API) ----------
ipcMain.handle('billing:report', async () => {
  const s = loadSettings(); const key = adminKey(s);
  if (!key) return null;
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const since = s.credit ? new Date(s.credit.since) : monthStart;
  const from = new Date(Math.min(since.getTime(), monthStart.getTime())); from.setUTCHours(0, 0, 0, 0);
  const days = {};
  try {
    let page = null;
    for (let n = 0; n < 20; n++) {
      const q = new URLSearchParams({ starting_at: from.toISOString(), bucket_width: '1d', limit: '31' });
      if (page) q.set('page', page);
      const res = await fetch(`https://api.anthropic.com/v1/organizations/cost_report?${q}`, { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) { const st = res.status; return { error: st === 401 || st === 403 ? T('Admin anahtarı kabul edilmedi.', 'The Admin key was not accepted.') : T(`Harcama raporu alınamadı (${st}).`, `Couldn’t get the cost report (${st}).`) }; }
      const j = await res.json();
      for (const b of j.data || []) days[String(b.starting_at).slice(0, 10)] = (b.results || []).reduce((t, r) => t + (parseFloat(r.amount) || 0), 0) / 100;
      if (!j.has_more || !j.next_page) break;
      page = j.next_page;
    }
  } catch { return { error: T('Harcama raporu alınamadı. İnternet bağlantını kontrol et.', 'Couldn’t get the cost report. Check your internet connection.') }; }
  const sum = (d0) => Object.entries(days).filter(([d]) => d >= d0).reduce((t, [, v]) => t + v, 0);
  return { exact: true, month: sum(monthStart.toISOString().slice(0, 10)), today: days[dayKey()] || 0, sinceCredit: s.credit ? Math.max(0, sum(s.credit.since.slice(0, 10)) - (s.credit.base || 0)) : null, days };
});
// ---------- Kısa ad ve özet ----------
ipcMain.handle('ai:brief', async (_e, req) => {
  const s = loadSettings();
  if (!active(s).usable) return null;
  const text = String(req.text || '');
  const sample = text.length > 9000 ? text.slice(0, 6500) + '\n…\n' + text.slice(-2500) : text;
  try {
    const out = await askSmall(s, 'You write a short name and a brief summary for a conversation in a thought-tree app. Answer with only JSON, no other text: {"title": a short, specific name of 2 to 4 words in the language of the conversation (no quotes, no trailing period), "summary": 2 or 3 short sentences in the language of the conversation saying what was discussed and what was decided or is still open}.',
      `Current name: ${req.title}\n\nConversation:\n${sample}`, 400);
    const m = out.replace(/<think>[\s\S]*?<\/think>/g, '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    const j = JSON.parse(m[0]);
    return { title: typeof j.title === 'string' ? j.title.trim().replace(/^["«“]|["»”.]$/g, '').slice(0, 40) : '', summary: typeof j.summary === 'string' ? j.summary.trim().slice(0, 600) : '' };
  } catch (err) { console.error('özet başarısız', err && err.message); return null; }
});
// ---------- Uzun konuşmayı konulara bölme ----------
ipcMain.handle('ai:split', async (_e, req) => {
  const s = loadSettings();
  const items = (req.items || []).slice(0, 400);
  if (!active(s).usable || items.length < 4) return null;
  // Çok uzun konuşmalarda her mesajdan daha kısa parça gönderilir
  let per = 500; while (per > 120 && items.reduce((t, m) => t + Math.min(m.text.length, per), 0) > 90000) per -= 60;
  const list = items.map((m) => `[${m.i}] ${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text.replace(/\s+/g, ' ').slice(0, per)}`).join('\n');
  try {
    const out = await askSmall(s, 'You split a long conversation into topic sections for a thought-tree app, where each section becomes its own branch. The messages are numbered. Answer with only a JSON array, no other text: [{"title": short section title of at most 5 words in the language of the conversation, "from": number of the first message, "to": number of the last message}]. Sections must be in order, contiguous, must not overlap and together must cover every message. Start each section at a User message. Start a new section only when the topic clearly changes. Use between 2 and 12 sections; if the whole conversation is one topic, return a single section.',
      `Conversation title: ${req.title}\n\nMessages:\n${list}`, 1500);
    const m = out.replace(/<think>[\s\S]*?<\/think>/g, '').match(/\[[\s\S]*\]/);
    if (!m) return null;
    const arr = JSON.parse(m[0]);
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x.title === 'string' && Number.isFinite(+x.from) && Number.isFinite(+x.to)).map((x) => ({ title: String(x.title).trim().slice(0, 60), from: Math.round(+x.from), to: Math.round(+x.to) })) : null;
  } catch (err) { console.error('bölme başarısız', err && err.message); return null; }
});
// ---------- claude.ai'den içe aktarma ----------
let importCache = null;
ipcMain.handle('import:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: T('Claude dışa aktarma dosyasını seç', 'Choose your Claude export file'), properties: ['openFile'],
    filters: [{ name: T('Claude dışa aktarması', 'Claude export'), extensions: ['zip', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    importCache = await importer.readExport(r.filePaths[0]);
    return { file: path.basename(r.filePaths[0]), items: importCache.map((c) => ({ id: c.id, title: c.title, updated: c.updated, count: c.messages.length, preview: c.messages[0].text.replace(/\s+/g, ' ').slice(0, 140) })) };
  } catch (err) {
    return { error: T('Bu dosya okunamadı. claude.ai’den aldığın .zip dosyasını ya da içindeki conversations.json dosyasını seç.', 'This file couldn’t be read. Choose the .zip you got from claude.ai, or the conversations.json inside it.') };
  }
});
ipcMain.handle('import:get', (_e, ids) => (importCache || []).filter((c) => (ids || []).includes(c.id)));
// Seçili sağlayıcının modellerini getirir
ipcMain.handle('models:list', async () => {
  const s = loadSettings(); const a = active(s);
  if (PROVIDERS[a.id].needsKey && !a.key) return { error: T('Önce API anahtarını kaydet.', 'Save the API key first.') };
  if (!baseOf(a.id, a.conf) && a.id !== 'anthropic') return { error: T('Önce sunucu adresini yaz.', 'Enter the server address first.') };
  try { return { models: await listModels({ id: a.id, conf: a.conf, key: a.key }) }; }
  catch (err) { return { error: errorText(err, a) }; }
});
ipcMain.handle('folder:choose', async () => {
  const s = loadSettings();
  const r = await dialog.showOpenDialog(win, { title: T('Konuşmaların kaydedileceği klasör', 'Folder to save conversations in'), defaultPath: s.dataDir, properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return publicSettings(s);
  const target = r.filePaths[0];
  const current = readJSON(dataFile(s), null);
  const next = { ...s, dataDir: target };
  if (current && !fs.existsSync(dataFile(next))) {
    writeJSONAtomic(dataFile(next), current); writeMarkdown(next, current);
    const src = path.join(s.dataDir, 'Dosyalar');
    if (fs.existsSync(src)) fs.cpSync(src, path.join(target, 'Dosyalar'), { recursive: true, force: false });
  }
  saveSettings(next);
  return publicSettings(next);
});
ipcMain.handle('folder:open', () => { const s = loadSettings(); fs.mkdirSync(s.dataDir, { recursive: true }); return shell.openPath(s.dataDir); });
ipcMain.handle('backup:make', () => {
  const s = loadSettings();
  const src = dataFile(s);
  if (!fs.existsSync(src)) return null;
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dst = path.join(s.dataDir, 'Yedekler', `humanoid-yedek-${stamp}.json`);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  return dst;
});

// ---------- Dosyalar ----------
const TEXT_EXT = new Set(['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'tex', 'bib', 'py', 'js', 'ts', 'tsx', 'jsx', 'm', 'c', 'h', 'cpp', 'hpp', 'java', 'cs', 'html', 'css', 'sql', 'r', 'ipynb', 'log', 'ini', 'toml', 'srt']);
const IMG_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const MAX_FILE = 25 * 1024 * 1024;
const fid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
function kindOf(name) {
  const ext = (path.extname(name).slice(1) || '').toLowerCase();
  if (ext === 'pdf') return { kind: 'pdf', mime: 'application/pdf' };
  if (IMG_EXT[ext]) return { kind: 'image', mime: IMG_EXT[ext] };
  if (ext === 'docx') return { kind: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  if (ext === 'pptx') return { kind: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
  if (ext === 'xlsx' || ext === 'xls') return { kind: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  if (TEXT_EXT.has(ext)) return { kind: 'text', mime: 'text/plain' };
  return null;
}
function thumbOf(img) {
  const sz = img.getSize(); if (!sz.width) return null;
  const k = Math.min(1, 360 / Math.max(sz.width, sz.height));
  return img.resize({ width: Math.max(1, Math.round(sz.width * k)), height: Math.max(1, Math.round(sz.height * k)), quality: 'good' }).toDataURL();
}
// Dosyayı veri klasörüne kopyalar; büyük görselleri Claude'un kullandığı boyuta küçültür.
function importBuffer(buf, name) {
  const k = kindOf(name);
  if (!k) return { error: T(`“${name}” desteklenmiyor. PDF, görsel (png, jpg, gif, webp), Word, PowerPoint, Excel ya da metin dosyası ekleyebilirsin.`, `“${name}” isn’t supported. You can attach PDF, images (png, jpg, gif, webp), Word, PowerPoint, Excel or text files.`) };
  if (buf.length > MAX_FILE) return { error: T(`“${name}” çok büyük (${(buf.length / 1048576).toFixed(1)} MB). En fazla 25 MB.`, `“${name}” is too large (${(buf.length / 1048576).toFixed(1)} MB). The limit is 25 MB.`) };
  const s = loadSettings();
  const id = fid();
  let data = buf, mime = k.mime, thumb = null, outName = name;
  if (k.kind === 'image') {
    const img = nativeImage.createFromBuffer(buf);
    const sz = img.getSize();
    if (!sz.width) return { error: T(`“${name}” açılamadı.`, `“${name}” couldn’t be opened.`) };
    thumb = thumbOf(img);
    if (k.mime !== 'image/gif' && (Math.max(sz.width, sz.height) > 1568 || buf.length > 3.5 * 1048576)) {
      const f = Math.min(1, 1568 / Math.max(sz.width, sz.height));
      data = img.resize({ width: Math.round(sz.width * f), height: Math.round(sz.height * f), quality: 'best' }).toJPEG(88);
      mime = 'image/jpeg'; outName = name.replace(/\.[^.]+$/, '') + '.jpg';
    }
  }
  const rel = path.join('Dosyalar', `${id}-${safeName(path.basename(outName, path.extname(outName)))}${path.extname(outName).toLowerCase()}`);
  fs.mkdirSync(path.join(s.dataDir, 'Dosyalar'), { recursive: true });
  fs.writeFileSync(path.join(s.dataDir, rel), data);
  return { id, name, kind: k.kind, mime, size: data.length, rel, thumb };
}
ipcMain.handle('files:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: T('Dosya ekle', 'Attach files'), properties: ['openFile', 'multiSelections'],
    filters: [{ name: T('Desteklenen dosyalar', 'Supported files'), extensions: ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'docx', 'pptx', 'xlsx', 'xls', ...TEXT_EXT] }, { name: T('Tüm dosyalar', 'All files'), extensions: ['*'] }] });
  if (r.canceled) return [];
  return r.filePaths.map((fp) => { try { return importBuffer(fs.readFileSync(fp), path.basename(fp)); } catch (e) { return { error: T(`“${path.basename(fp)}” okunamadı.`, `“${path.basename(fp)}” couldn’t be read.`) }; } });
});
ipcMain.handle('files:import', (_e, paths) => (paths || []).map((fp) => { try { return importBuffer(fs.readFileSync(fp), path.basename(fp)); } catch { return { error: T(`“${path.basename(fp)}” okunamadı.`, `“${path.basename(fp)}” couldn’t be read.`) }; } }));
ipcMain.handle('files:importData', (_e, { name, bytes }) => importBuffer(Buffer.from(bytes), name));
ipcMain.handle('files:open', (_e, rel) => { const s = loadSettings(); const fp = path.join(s.dataDir, rel); if (!fp.startsWith(s.dataDir) || !fs.existsSync(fp)) return 'yok'; return shell.openPath(fp); });

async function blocksFor(att, s) {
  const fp = path.join(s.dataDir, att.rel || '');
  if (!att.rel || !fp.startsWith(s.dataDir) || !fs.existsSync(fp)) return [{ type: 'text', text: `[File not found: ${att.name}]` }];
  const buf = fs.readFileSync(fp);
  if (att.kind === 'image') return [{ type: 'image', source: { type: 'base64', media_type: att.mime, data: buf.toString('base64') } }];
  if (att.kind === 'pdf') return [{ type: 'document', title: att.name, source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } }];
  let text = '';
  if (att.kind === 'docx') { try { text = (await require('mammoth').extractRawText({ buffer: buf })).value; } catch { text = '[The Word file could not be read]'; } }
  else if (att.kind === 'pptx') {
    try {
      const zip = await require('jszip').loadAsync(buf);
      const num = (n) => Number((n.match(/(\d+)\.xml$/) || [0, 0])[1]);
      const grab = (xml) => [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')).join(' ');
      const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b));
      const parts = [];
      for (const sn of slides) {
        const i = num(sn); let t = grab(await zip.file(sn).async('string'));
        const note = zip.file(`ppt/notesSlides/notesSlide${i}.xml`);
        if (note) { const nt = grab(await note.async('string')).trim(); if (nt) t += `\n(Speaker notes: ${nt})`; }
        parts.push(`--- Slayt ${i} ---\n${t.trim()}`);
      }
      text = parts.join('\n\n') || '[No text found in the presentation]';
    } catch { text = '[The PowerPoint file could not be read]'; }
  } else if (att.kind === 'xlsx') {
    try {
      const XLSX = require('xlsx'); const wb = XLSX.read(buf, { type: 'buffer' });
      text = wb.SheetNames.map((n) => `--- Sayfa: ${n} ---\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`).join('\n\n');
    } catch { text = '[The Excel file could not be read]'; }
  }
  else text = buf.toString('utf8');
  if (text.length > 300000) text = text.slice(0, 300000) + '\n[… the rest of the file was cut off]';
  return [{ type: 'text', text: `<dosya ad="${att.name.replace(/"/g, "'")}">\n${text}\n</dosya>` }];
}
async function toApi(req, s) {
  const out = [];
  for (const m of req.messages) {
    if (!m.attachments || !m.attachments.length) { out.push({ role: m.role, content: m.content }); continue; }
    const blocks = [];
    for (const a of m.attachments) blocks.push(...(await blocksFor(a, s)));
    blocks.push({ type: 'text', text: m.content || 'Please look at the attached file.' });
    out.push({ role: m.role, content: blocks });
  }
  if (req.contextFiles && req.contextFiles.length && out.length) {
    const pre = [{ type: 'text', text: 'Files shared in the parent conversations (for context):' }];
    for (const cf of req.contextFiles) { pre.push({ type: 'text', text: `From the conversation «${cf.from}»: ${cf.att.name}` }); pre.push(...(await blocksFor(cf.att, s))); }
    const first = out[0];
    first.content = [...pre, ...(typeof first.content === 'string' ? [{ type: 'text', text: first.content }] : first.content)];
  }
  return out;
}

// ---------- Güncelleme (GitHub Releases) ----------
const REPO = '21kg420/humanoid';
const newer = (a, b) => { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); } return false; };
let pendingUpdate = null;
ipcMain.handle('update:check', async () => {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { 'User-Agent': 'Humanoid', Accept: 'application/vnd.github+json' } });
    if (res.status === 404) return { current: app.getVersion(), latest: null };
    if (!res.ok) return { current: app.getVersion(), error: `GitHub cevap vermedi (${res.status}).` };
    const rel = await res.json();
    const version = String(rel.tag_name || '').replace(/^v/, '');
    const asset = (rel.assets || []).find((a) => /^Humanoid-(Setup|Kurulum)-.*\.exe$/.test(a.name));
    if (!version || !asset) return { current: app.getVersion(), latest: null };
    pendingUpdate = { version, url: asset.browser_download_url, size: asset.size, digest: asset.digest || null, name: asset.name };
    return { current: app.getVersion(), latest: version, available: newer(version, app.getVersion()), notes: String(rel.body || '').slice(0, 2000) };
  } catch { return { current: app.getVersion(), error: T('Güncellemeler kontrol edilemedi. İnternet bağlantını kontrol et.', 'Couldn’t check for updates. Check your internet connection.') }; }
});
ipcMain.handle('update:install', async (e) => {
  const u = pendingUpdate;
  if (!u || !/^https:\/\/github\.com\/21kg420\/humanoid\/releases\/download\//.test(u.url)) return { error: T('Önce güncellemeleri kontrol et.', 'Check for updates first.') };
  try {
    const res = await fetch(u.url, { headers: { 'User-Agent': 'Humanoid' }, redirect: 'follow' });
    if (!res.ok || !res.body) return { error: T(`İndirme başarısız (${res.status}).`, `Download failed (${res.status}).`) };
    const file = path.join(os.tmpdir(), u.name);
    const out = fs.createWriteStream(file); const hash = crypto.createHash('sha256');
    let got = 0, lastSent = 0;
    for await (const chunk of res.body) {
      out.write(chunk); hash.update(chunk); got += chunk.length;
      if (Date.now() - lastSent > 150) { lastSent = Date.now(); if (!e.sender.isDestroyed()) e.sender.send('update:progress', { got, total: u.size }); }
    }
    await new Promise((ok) => out.end(ok));
    if (u.size && got !== u.size) return { error: T('İndirilen dosya eksik. Tekrar dene.', 'The download is incomplete. Try again.') };
    if (u.digest && u.digest.startsWith('sha256:') && u.digest.slice(7) !== hash.digest('hex')) return { error: T('İndirilen dosya doğrulanamadı; güvenlik için kurulmadı.', 'The download couldn’t be verified, so it wasn’t installed for safety.') };
    // Kurulum sessizce çalışır, uygulamayı kapatıp yeni sürümü kurar ve yeniden açar
    spawn(file, ['/S'], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.quit(), 300);
    return { ok: true };
  } catch (err) { return { error: T('İndirme sırasında bir sorun oldu. Tekrar dene.', 'Something went wrong during the download. Try again.') }; }
});
ipcMain.handle('app:version', () => app.getVersion());

// ---------- Dışa aktarma ----------
ipcMain.handle('export:save', async (_e, { name, content }) => {
  const r = await dialog.showSaveDialog(win, { title: T('Dışa aktar', 'Export'), defaultPath: path.join(app.getPath('documents'), safeName(name) + '.md'), filters: [{ name: 'Markdown', extensions: ['md'] }, { name: T('Metin', 'Text'), extensions: ['txt'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, content, 'utf8');
  shell.showItemInFolder(r.filePath);
  return r.filePath;
});

// ---------- Claude ----------
const running = new Map();
const costOf = (model, u) => { const p = PRICES[model]; return p ? ((u.input_tokens || 0) * p[0] + (u.output_tokens || 0) * p[1] + (u.cache_read_input_tokens || 0) * p[2] + (u.cache_creation_input_tokens || 0) * p[3]) / 1e6 : null; };
const dayKey = () => new Date().toISOString().slice(0, 10);
// Harcamayı aya ve güne ekler; bu isteğin dolar tutarını döndürür (fiyatı bilinmeyen modelde null)
function addUsage(model, u, countMessage) {
  const c = costOf(model, u);
  const dollars = c || 0;
  const tokens = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  const s2 = loadSettings();
  const mk = monthKey(), dk = dayKey();
  const cur = s2.usage[mk] || { dollars: 0, messages: 0, tokens: 0 };
  s2.usage[mk] = { dollars: cur.dollars + dollars, messages: cur.messages + (countMessage ? 1 : 0), tokens: (cur.tokens || 0) + tokens };
  const dd = s2.usageDays[dk] || { dollars: 0, messages: 0 };
  s2.usageDays[dk] = { dollars: dd.dollars + dollars, messages: dd.messages + (countMessage ? 1 : 0) };
  // Sadece son 60 gün tutulur
  const keys = Object.keys(s2.usageDays).sort(); while (keys.length > 60) delete s2.usageDays[keys.shift()];
  saveSettings(s2);
  lastCost = c;
  return c;
}
let lastCost = null;
// Kısa yardımcı istekler (dal önerisi, ilgili parça seçimi): seçili sağlayıcının küçük modeliyle
async function askSmall(s, system, user, maxTokens) {
  const a = active(s);
  if (a.id === 'anthropic') {
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const client = new Anthropic({ apiKey: a.key, timeout: 20000, maxRetries: 1 });
    const msg = await client.messages.create({ model: a.helper, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] });
    addUsage(a.helper, msg.usage || {}, false);
    return (msg.content || []).map((b) => (b.type === 'text' ? b.text : '')).join(' ');
  }
  const r = await complete({ id: a.id, conf: a.conf, key: a.key, model: a.helper, system, user, maxTokens });
  addUsage(a.helper, r.usage, false);
  return r.text;
}
// Hata mesajları (sağlayıcı adıyla)
function errorText(err, a) {
  const status = err && err.status;
  const who = a.name;
  const raw = String((err && err.message) || '');
  if (status === 401 || status === 403) return T(`${who} API anahtarını kabul etmedi. Ayarlar’dan kontrol et.`, `${who} didn’t accept the API key. Check it in Settings.`);
  if (status === 402 || /credit balance|insufficient_quota|billing/i.test(raw)) return T(`${who} hesabında kredi ya da kota kalmamış.`, `Your ${who} account is out of credit or quota.`);
  if (status === 404) return T(`“${a.model}” modeli bulunamadı. Ayarlar’dan başka bir model seç.`, `The model “${a.model}” wasn’t found. Pick another model in Settings.`) + (raw ? ' (' + raw.slice(0, 160) + ')' : '');
  if (status === 429) return T('Çok hızlı ya da çok fazla istek gitti. Biraz bekleyip tekrar dene.', 'Too many requests too quickly. Wait a moment and try again.');
  if (status === 529 || status === 503 || status === 502) return T(`${who} şu an yoğun. Biraz sonra tekrar dene.`, `${who} is busy right now. Try again shortly.`);
  if (status === 413) return T('Gönderilen dosyalar çok büyük. Bazı dosyaları kaldırıp ya da bağlam listesinden üst konuşmaları kapatıp tekrar dene.', 'The files sent are too large. Remove some files or turn off parent conversations in the context list and try again.');
  if (status === 400) return T('İstek reddedildi: ', 'Request rejected: ') + raw.slice(0, 240);
  if (a.id === 'ollama' && /fetch failed|ECONNREFUSED/i.test(raw + String(err && err.cause && err.cause.code))) return T('Ollama’ya ulaşılamadı. Ollama uygulamasının açık olduğundan emin ol.', 'Couldn’t reach Ollama. Make sure the Ollama app is running.');
  return T(`${who}’a ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.`, `Couldn’t reach ${who}. Check your internet connection and try again.`);
}
// Konuşma yeni bir alt konuya kaydıysa dal adı önerir (Haiku). Anahtar yoksa null.
ipcMain.handle('ai:suggest', async (_e, req) => {
  const s = loadSettings();
  if (!active(s).usable) return null;
  try {
    const out = await askSmall(s, 'In a thought-tree app, you decide whether the last message of a conversation opens a new subtopic that is separate from the main topic and worth developing on its own. Only if a truly new and separate topic was opened, write a branch title of at most 4 words in the language of the conversation, and nothing else. If it continues the same topic, is a small detail, or you are unsure, write only "none".',
      `Conversation title: ${req.title}\nExisting branches: ${(req.siblings || []).join(', ') || 'none'}\n\nLast messages:\n${req.recent}`, 30);
    const t = out.replace(/<think>[\s\S]*?<\/think>/g, '').trim().replace(/^["«“]|["»”.]$/g, '');
    if (!t || /^(yok|none)\b/i.test(t) || t.length > 60) return null;
    return t;
  } catch { return null; }
});
// Başka dallardaki parçalardan yeni mesajla ilgili olanları Haiku seçer. Anahtar yoksa null döner.
ipcMain.handle('ai:pick', async (_e, req) => {
  const s = loadSettings();
  if (!active(s).usable || !req.items || !req.items.length) return null;
  try {
    const list = req.items.map((it) => `[${it.i}] (${it.title}) ${it.snippet}`).join('\n');
    const text = (await askSmall(s, 'You pick excerpts from the other branches of a user\'s thought tree that are directly related to a new message. Only pick truly related ones: those about the same person, concept, question or idea. If unsure, don\'t pick. Answer only with the excerpt numbers separated by commas, at most 5. If none are related, write only "none".',
      `Current branch: ${req.title}\nNew message: ${req.query}\n\nExcerpts:\n${list}`, 60)).replace(/<think>[\s\S]*?<\/think>/g, '');
    const ids = [...new Set((text.match(/\d+/g) || []).map(Number))].filter((n) => req.items.some((it) => it.i === n)).slice(0, 5);
    return { ids, cost: lastCost };
  } catch (err) {
    console.error('ilgili parça seçimi başarısız', err && err.message);
    return null;
  }
});
const DEMO_EN = [
  'You are in demo mode: this reply doesn’t come from an AI and costs nothing. ',
  'For real replies, just enter your API key in **Settings** at the top right.\n\n',
  'Meanwhile you can try everything:\n\n- Drag the bubbles\n- Zoom in and out with the mouse wheel\n- Open several windows side by side\n',
];
const DEMO = [
  'Deneme modundasın, bu cevap bir yapay zekâdan gelmiyor ve hiçbir ücret ödenmiyor. ',
  'Gerçek cevaplar için sağ üstteki **Ayarlar**’dan API anahtarını girmen yeterli.\n\n',
  'Bu sırada her şeyi deneyebilirsin:\n\n- Baloncukları sürükle\n- Fare tekerleğiyle yakınlaş ve uzaklaş\n- Birkaç pencereyi yan yana aç\n',
];
ipcMain.on('chat:send', async (e, req) => {
  const send = (ch, payload) => { if (!e.sender.isDestroyed()) e.sender.send(ch, { id: req.id, ...payload }); };
  const s = loadSettings();
  const a = active(s);
  if (!a.usable) {
    let stopped = false;
    running.set(req.id, { abort: () => { stopped = true; } });
    const text = typeof req.demoText === 'string' && req.demoText ? req.demoText : T(DEMO.join(''), DEMO_EN.join(''));
    for (const w of text.split(/(?<=[ \n])/)) {
      if (stopped) break;
      await new Promise((r) => setTimeout(r, 18));
      send('chat:delta', { text: w });
    }
    running.delete(req.id);
    return send('chat:done', { demo: true });
  }
  try {
    if (a.id === 'anthropic') {
      const Anthropic = (await import('@anthropic-ai/sdk')).default;
      const client = new Anthropic({ apiKey: a.key });
      const stream = client.messages.stream({
        model: a.model, max_tokens: 8000, messages: await toApi(req, s),
        system: req.relSystem ? [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }, { type: 'text', text: req.relSystem }] : req.system,
        cache_control: { type: 'ephemeral' },
      });
      running.set(req.id, stream);
      stream.on('text', (t) => send('chat:delta', { text: t }));
      const final = await stream.finalMessage();
      const u = final.usage || {};
      const cost = addUsage(a.model, u, true);
      send('chat:done', { stop: final.stop_reason, usage: { in: u.input_tokens || 0, out: u.output_tokens || 0, cr: u.cache_read_input_tokens || 0, cw: u.cache_creation_input_tokens || 0, model: a.model, usd: cost } });
    } else {
      const ctrl = new AbortController();
      running.set(req.id, { abort: () => ctrl.abort() });
      const messages = await toChatMessages(a.id, req.system, req.relSystem, await toApi(req, s));
      // Bazı modeller düşünme kısmını <think> etiketleriyle yollar; onu göstermeyiz
      let inThink = false, pending = '';
      const onText = (t) => {
        pending += t;
        let out = '';
        for (;;) {
          if (inThink) { const i = pending.indexOf('</think>'); if (i < 0) { pending = pending.slice(-8); break; } pending = pending.slice(i + 8); inThink = false; }
          else { const i = pending.indexOf('<think>'); if (i < 0) { const lt = pending.lastIndexOf('<'); const keep = lt >= 0 && '<think>'.startsWith(pending.slice(lt)) ? pending.slice(lt) : ''; out += pending.slice(0, pending.length - keep.length); pending = keep; break; } out += pending.slice(0, i); pending = pending.slice(i + 7); inThink = true; }
        }
        if (out) send('chat:delta', { text: out });
      };
      const r = await streamChat({ id: a.id, conf: a.conf, key: a.key, model: a.model, messages, onText, signal: ctrl.signal });
      if (pending && !inThink) send('chat:delta', { text: pending });
      const cost = addUsage(a.model, r.usage, true);
      send('chat:done', { usage: { in: r.usage.input_tokens || 0, out: r.usage.output_tokens || 0, cr: 0, cw: 0, model: a.model, usd: cost } });
    }
  } catch (err) {
    if (err && (err.name === 'APIUserAbortError' || err.name === 'AbortError')) return send('chat:done', { stopped: true });
    send('chat:error', { message: errorText(err, a) });
  } finally { running.delete(req.id); }
});
ipcMain.on('chat:stop', (_e, id) => { const r = running.get(id); if (r) r.abort(); });

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
