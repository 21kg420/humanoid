// Humanoid: ana süreç (pencere, dosyalar, Claude bağlantısı)
const { app, BrowserWindow, ipcMain, safeStorage, dialog, shell, Menu, nativeImage } = require('electron');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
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
  return {
    lang: LANG,
    model: s.model || 'claude-sonnet-5-6',
    dataDir: s.dataDir || path.join(app.getPath('documents'), 'Humanoid'),
    apiKeyEnc: s.apiKeyEnc || null,
    usage: s.usage || {},
  };
}
function saveSettings(s) { writeJSONAtomic(SETTINGS_FILE(), s); }
function getApiKey(s) {
  if (!s.apiKeyEnc) return null;
  try { return safeStorage.decryptString(Buffer.from(s.apiKeyEnc, 'base64')); } catch { return null; }
}
const dataFile = (s) => path.join(s.dataDir, 'humanoid-veri.json');
const monthKey = () => new Date().toISOString().slice(0, 7);

function publicSettings(s) {
  const m = s.usage[monthKey()] || { dollars: 0, messages: 0 };
  return { model: s.model, lang: s.lang, dataDir: s.dataDir, hasKey: !!getApiKey(s), monthDollars: m.dollars, monthMessages: m.messages };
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
          lines.push(m.role === 'user' ? T('## Sen', '## You') : '## Claude', '');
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
  if (patch.model && PRICES[patch.model]) s.model = patch.model;
  if (patch.lang === 'en' || patch.lang === 'tr') { s.lang = patch.lang; LANG = patch.lang; }
  if (typeof patch.apiKey === 'string') {
    const k = patch.apiKey.trim();
    if (!k) s.apiKeyEnc = null;
    else if (safeStorage.isEncryptionAvailable()) s.apiKeyEnc = safeStorage.encryptString(k).toString('base64');
    else throw new Error(T('Bu bilgisayarda şifreli saklama kullanılamıyor.', 'Encrypted storage is not available on this computer.'));
  }
  saveSettings(s);
  return publicSettings(s);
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
function addUsage(model, u, countMessage) {
  const p = PRICES[model] || PRICES['claude-sonnet-5-6'];
  const dollars = ((u.input_tokens || 0) * p[0] + (u.output_tokens || 0) * p[1] +
    (u.cache_read_input_tokens || 0) * p[2] + (u.cache_creation_input_tokens || 0) * p[3]) / 1e6;
  const s2 = loadSettings();
  const mk = monthKey();
  const cur = s2.usage[mk] || { dollars: 0, messages: 0 };
  s2.usage[mk] = { dollars: cur.dollars + dollars, messages: cur.messages + (countMessage ? 1 : 0) };
  saveSettings(s2);
}
// Konuşma yeni bir alt konuya kaydıysa dal adı önerir (Haiku). Anahtar yoksa null.
ipcMain.handle('ai:suggest', async (_e, req) => {
  const s = loadSettings(); const key = getApiKey(s);
  if (!key) return null;
  try {
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const client = new Anthropic({ apiKey: key, timeout: 20000, maxRetries: 1 });
    const msg = await client.messages.create({
      model: 'claude-haiku-5-5', max_tokens: 30,
      system: 'In a thought-tree app, you decide whether the last message of a conversation opens a new subtopic that is separate from the main topic and worth developing on its own. Only if a truly new and separate topic was opened, write a branch title of at most 4 words in the language of the conversation, and nothing else. If it continues the same topic, is a small detail, or you are unsure, write only "none".',
      messages: [{ role: 'user', content: `Conversation title: ${req.title}\nExisting branches: ${(req.siblings || []).join(', ') || 'none'}\n\nLast messages:\n${req.recent}` }],
    });
    addUsage('claude-haiku-5-5', msg.usage || {}, false);
    const t = (msg.content || []).map((b) => (b.type === 'text' ? b.text : '')).join(' ').trim().replace(/^["«“]|["»”.]$/g, '');
    if (!t || /^(yok|none)\b/i.test(t) || t.length > 60) return null;
    return t;
  } catch { return null; }
});
// Başka dallardaki parçalardan yeni mesajla ilgili olanları Haiku seçer. Anahtar yoksa null döner.
ipcMain.handle('ai:pick', async (_e, req) => {
  const s = loadSettings();
  const key = getApiKey(s);
  if (!key || !req.items || !req.items.length) return null;
  try {
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const client = new Anthropic({ apiKey: key, timeout: 20000, maxRetries: 1 });
    const list = req.items.map((it) => `[${it.i}] (${it.title}) ${it.snippet}`).join('\n');
    const msg = await client.messages.create({
      model: 'claude-haiku-5-5', max_tokens: 60,
      system: 'You pick excerpts from the other branches of a user\'s thought tree that are directly related to a new message. Only pick truly related ones: those about the same person, concept, question or idea. If unsure, don\'t pick. Answer only with the excerpt numbers separated by commas, at most 5. If none are related, write only "none".',
      messages: [{ role: 'user', content: `Current branch: ${req.title}\nNew message: ${req.query}\n\nExcerpts:\n${list}` }],
    });
    addUsage('claude-haiku-5-5', msg.usage || {}, false);
    const text = (msg.content || []).map((b) => (b.type === 'text' ? b.text : '')).join(' ');
    const ids = [...new Set((text.match(/\d+/g) || []).map(Number))].filter((n) => req.items.some((it) => it.i === n)).slice(0, 5);
    return ids;
  } catch (err) {
    console.error('ilgili parça seçimi başarısız', err && err.message);
    return null;
  }
});
const DEMO_EN = [
  'You are in demo mode: this reply doesn’t come from Claude and costs nothing. ',
  'For real replies, just enter your API key in **Settings** at the top right.\n\n',
  'Meanwhile you can try everything:\n\n- Drag the bubbles\n- Zoom in and out with the mouse wheel\n- Open several windows side by side\n',
];
const DEMO = [
  'Deneme modundasın, bu cevap Claude’dan gelmiyor ve hiçbir ücret ödenmiyor. ',
  'Gerçek cevaplar için sağ üstteki **Ayarlar**’dan API anahtarını girmen yeterli.\n\n',
  'Bu sırada her şeyi deneyebilirsin:\n\n- Baloncukları sürükle\n- Fare tekerleğiyle yakınlaş ve uzaklaş\n- Birkaç pencereyi yan yana aç\n',
];
ipcMain.on('chat:send', async (e, req) => {
  const send = (ch, payload) => { if (!e.sender.isDestroyed()) e.sender.send(ch, { id: req.id, ...payload }); };
  const s = loadSettings();
  const key = getApiKey(s);
  if (!key) {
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
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const client = new Anthropic({ apiKey: key });
    const stream = client.messages.stream({
      model: s.model, max_tokens: 8000, messages: await toApi(req, s),
      system: req.relSystem ? [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }, { type: 'text', text: req.relSystem }] : req.system,
      cache_control: { type: 'ephemeral' },
    });
    running.set(req.id, stream);
    stream.on('text', (t) => send('chat:delta', { text: t }));
    const final = await stream.finalMessage();
    addUsage(s.model, final.usage || {}, true);
    send('chat:done', { stop: final.stop_reason });
  } catch (err) {
    const status = err && err.status;
    let msg = T('Claude’a ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.', 'Couldn’t reach Claude. Check your internet connection and try again.');
    if (err && err.name === 'APIUserAbortError') return send('chat:done', { stopped: true });
    if (status === 401) msg = T('API anahtarı geçersiz. Ayarlar’dan kontrol et.', 'The API key is invalid. Check it in Settings.');
    else if (status === 402 || /credit balance/i.test(String(err && err.message))) msg = T('API kredin bitmiş. Console’dan kredi yükleyince devam eder.', 'Your API credit has run out. Add credit in the Console to continue.');
    else if (status === 429) msg = T('Çok hızlı ya da çok fazla istek gitti. Biraz bekleyip tekrar dene.', 'Too many requests too quickly. Wait a moment and try again.');
    else if (status === 529 || status === 503) msg = T('Claude şu an yoğun. Biraz sonra tekrar dene.', 'Claude is busy right now. Try again shortly.');
    else if (status === 413) msg = T('Gönderilen dosyalar çok büyük. Bazı dosyaları kaldırıp ya da bağlam listesinden üst konuşmaları kapatıp tekrar dene.', 'The files sent are too large. Remove some files or turn off parent conversations in the context list and try again.');
    else if (status === 400) msg = T('İstek reddedildi: ', 'Request rejected: ') + String(err.message || '').slice(0, 240);
    send('chat:error', { message: msg });
  } finally { running.delete(req.id); }
});
ipcMain.on('chat:stop', (_e, id) => { const r = running.get(id); if (r) r.abort(); });

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
