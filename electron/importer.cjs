// Humanoid: claude.ai dışa aktarma dosyasından konuşmaları içe aktarma
// Dosya: claude.ai'nin verdiği .zip (içinde conversations.json) ya da doğrudan conversations.json
const fs = require('node:fs');
const path = require('node:path');

const ROOT = '00000000-0000-4000-8000-000000000000';
const MAX_ATT = 100000;

function msgText(m) {
  let t = '';
  if (Array.isArray(m.content) && m.content.length) {
    t = m.content.filter((c) => c && c.type === 'text' && typeof c.text === 'string').map((c) => c.text).join('\n\n');
  }
  if (!t.trim() && typeof m.text === 'string') t = m.text;
  const atts = [...(m.attachments || []), ...(m.files || [])];
  const names = [];
  for (const a of atts) {
    const name = a.file_name || a.name || 'file';
    if (names.includes(name)) continue;
    names.push(name);
    if (typeof a.extracted_content === 'string' && a.extracted_content.trim()) {
      t += `\n\n[Attached file: ${name}]\n${a.extracted_content.slice(0, MAX_ATT)}${a.extracted_content.length > MAX_ATT ? '\n…' : ''}\n[End of file: ${name}]`;
    } else t += `\n\n[Attached file: ${name} (not included in the export)]`;
  }
  return t.trim();
}
// claude.ai'de mesaj düzenlenince dallar oluşur; en son kullanılan yolu (son mesajdan geriye) alırız
function mainPath(msgs) {
  if (!msgs.some((m) => m.parent_message_uuid)) return msgs;
  const by = new Map(msgs.map((m) => [m.uuid, m]));
  const last = msgs.slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).pop();
  const out = []; let cur = last; const seen = new Set();
  while (cur && !seen.has(cur.uuid)) { seen.add(cur.uuid); out.push(cur); cur = cur.parent_message_uuid && cur.parent_message_uuid !== ROOT ? by.get(cur.parent_message_uuid) : null; }
  return out.reverse();
}
// ChatGPT dışa aktarması: her konuşmada "mapping" ağacı; current_node'dan geriye giderek son kullanılan yol alınır
function fromChatGPT(c) {
  const map = c.mapping || {};
  let id = c.current_node && map[c.current_node] ? c.current_node : Object.keys(map).find((k) => !(map[k].children || []).length);
  const path = []; const seen = new Set();
  while (id && map[id] && !seen.has(id)) { seen.add(id); path.push(map[id]); id = map[id].parent; }
  path.reverse();
  const t = (x) => (x ? new Date(x * 1000).toISOString() : null);
  const msgs = [];
  for (const n of path) {
    const m = n.message; if (!m || !m.author) continue;
    const role = m.author.role;
    if (role !== 'user' && role !== 'assistant') continue;
    if (m.metadata && (m.metadata.is_visually_hidden_from_conversation || m.metadata.is_user_system_message)) continue;
    const ct = m.content || {};
    let text = '';
    if (Array.isArray(ct.parts)) text = ct.parts.map((p) => (typeof p === 'string' ? p : p && typeof p.text === 'string' ? p.text : p && p.content_type === 'image_asset_pointer' ? '[image]' : '')).filter(Boolean).join('\n\n');
    else if (typeof ct.text === 'string') text = ct.text;
    if (ct.content_type === 'code' || ct.content_type === 'execution_output' || ct.content_type === 'thoughts' || ct.content_type === 'reasoning_recap') continue;
    text = text.trim(); if (!text) continue;
    const at = t(m.create_time) || t(c.create_time) || new Date().toISOString();
    const prev = msgs[msgs.length - 1];
    if (prev && prev.role === role) prev.text += '\n\n' + text; else msgs.push({ role, text, at });
  }
  return { id: c.conversation_id || c.id || String(Math.random()), title: (c.title || '').trim() || (msgs[0] ? msgs[0].text.slice(0, 40) : 'ChatGPT'), created: t(c.create_time) || (msgs[0] && msgs[0].at), updated: t(c.update_time) || (msgs[msgs.length - 1] && msgs[msgs.length - 1].at), messages: msgs, source: 'chatgpt' };
}
function normalize(list) {
  if (Array.isArray(list) && list.some((c) => c && c.mapping)) {
    return list.filter((c) => c && c.mapping).map(fromChatGPT).filter((c) => c.messages.length).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  }
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    const raw = Array.isArray(c.chat_messages) ? c.chat_messages : Array.isArray(c.messages) ? c.messages : [];
    const msgs = mainPath(raw).map((m) => ({
      role: m.sender === 'human' || m.role === 'user' ? 'user' : 'assistant',
      text: msgText(m),
      at: m.created_at || c.created_at || new Date().toISOString(),
    })).filter((m) => m.text);
    if (!msgs.length) continue;
    out.push({ id: c.uuid || String(out.length), title: (c.name || '').trim() || msgs[0].text.slice(0, 40), created: c.created_at || msgs[0].at, updated: c.updated_at || msgs[msgs.length - 1].at, messages: msgs });
  }
  out.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return out;
}
async function readExport(file) {
  const buf = fs.readFileSync(file);
  let json;
  if (buf[0] === 0x50 && buf[1] === 0x4b) { // zip
    const zip = await require('jszip').loadAsync(buf);
    const entry = Object.values(zip.files).find((f) => !f.dir && path.basename(f.name) === 'conversations.json');
    if (!entry) throw new Error('no conversations.json');
    json = JSON.parse(await entry.async('string'));
  } else json = JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, ''));
  return normalize(Array.isArray(json) ? json : json.conversations || []);
}
module.exports = { readExport, normalize };
