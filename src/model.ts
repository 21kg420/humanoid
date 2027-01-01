import type { Att, ApiMsg } from './api';
import { L, getLang } from './i18n';
export type Msg = { id: string; role: 'user' | 'assistant'; text: string; at: string; streaming?: boolean; error?: string; related?: { convId: string; title: string; n: number }[]; created?: { convId: string; title: string }[]; changed?: string[]; viaAsk?: boolean; cost?: MsgCost; pendingDelete?: { convId: string; title: string; withBranches: boolean; n: number }[]; attachments?: Att[]; suggest?: { title: string; dismissed?: boolean } };
// Bir cevabın maliyeti: token sayıları ve dolar (fiyatı bilinmeyen modelde null). aux: dallar arası arama gibi yardımcı istekler.
export type MsgCost = { usd?: number | null; in?: number; out?: number; cr?: number; cw?: number; model?: string; aux?: number };
// Dolar / milyon token: girdi, çıktı, önbellekten okuma, önbelleğe yazma (ana süreçtekiyle aynı)
export const PRICES: Record<string, [number, number, number, number]> = {
  'claude-sonnet-5-6': [2, 10, 0.10, 2.5],
  'claude-opus-5-6': [4, 20, 0.20, 5],
  'claude-haiku-5-5': [0.10, 0.50, 0.01, 0.125],
};
export const money = (v: number) => (v === 0 ? '$0' : v < 0.001 ? '<$0.001' : v < 0.1 ? '$' + v.toFixed(3) : '$' + v.toFixed(2));
export type Conv = {
  id: string; projectId: string; title: string; color: string; x: number; y: number; createdAt: string; updatedAt: string; messages: Msg[];
  size?: number; // elle verilen baloncuk çapı (yoksa otomatik)
  brief?: string; briefAt?: number; autoTitle?: boolean; // yapay zekânın yazdığı kısa özet, o sıradaki mesaj sayısı, ad otomatik mi
  parentId?: string | null;    // hangi konuşmadan dallandı
  branchMsgId?: string | null; // üst konuşmanın hangi mesajından dallandı
  excluded?: string[];         // kullanıcının bu dala dahil etmediği üst konuşmalar
  mergedFrom?: string[];       // birleştirmeyle oluştuysa kaynak konuşmalar
};
export type Related = { convId: string; title: string; n: number };
export type Win = { convId: string; x: number; y: number; w: number; h: number; z: number; minimized: boolean; pin?: 'screen' | 'canvas'; fx?: number; fy?: number; fw?: number; fh?: number };
export type Project = { id: string; name: string };
export type Data = {
  version: 1; projects: Project[]; activeProjectId: string; convs: Conv[]; windows: Win[];
  viewports: Record<string, { x: number; y: number; zoom: number }>;
  mapCollapsed?: Record<string, string[]>; mapOpen?: boolean; mapWidth?: number; mapBox?: { x: number; y: number; w: number; h: number }; awareness?: boolean; suggestions?: boolean; autoUpdate?: boolean; mapOffsets?: Record<string, Record<string, { dx: number; dy: number }>>; theme?: 'light' | 'dark' | 'system'; sampleAdded?: boolean; tutorialDone?: boolean; seenVersion?: string; awarenessAll?: boolean; bubbleScale?: number; mapOrder?: Record<string, Record<string, number>>; mapHideMerges?: boolean;
};

export const COLORS = ['#2B66A3', '#A94E2A', '#27705A', '#80600F', '#6A4C93', '#17211F'];
export const defaultTitle = () => L('Yeni konuşma', 'New conversation');
export const isDefaultTitle = (t: string) => t === 'Yeni konuşma' || t === 'New conversation';
// Siyah renk karanlık temada kaybolmasın diye çizgi ve kenarlarda yazı rengine döner
export const paint = (c: string) => (c.toUpperCase() === '#17211F' ? 'var(--ink)' : c);
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const now = () => new Date().toISOString();

export function freshData(): Data {
  const p = { id: uid(), name: L('İlk proje', 'First project') };
  return { version: 1, projects: [p], activeProjectId: p.id, convs: [], windows: [], viewports: {}, mapOpen: true };
}

// Kökten başlayıp bu konuşmanın ebeveynine kadar üst konuşmalar
export function ancestors(convs: Conv[], c: Conv): Conv[] {
  const out: Conv[] = []; const seen = new Set<string>([c.id]);
  let cur = c;
  while (cur.parentId) {
    const p = convs.find((x) => x.id === cur.parentId);
    if (!p || seen.has(p.id)) break;
    seen.add(p.id); out.unshift(p); cur = p;
  }
  return out;
}
// Bağlamı oluşturan bütün konuşmalar: üst konuşmalar ve birleştirme kaynakları (onların üstleri dahil), sıralı ve tekrarsız
export function contextChain(convs: Conv[], c: Conv): Conv[] {
  const out: Conv[] = []; const seen = new Set<string>([c.id]);
  const parentsOf = (x: Conv) => [...(x.mergedFrom || []), ...(x.parentId ? [x.parentId] : [])].map((id) => convs.find((k) => k.id === id)).filter(Boolean) as Conv[];
  const visit = (x: Conv, depth: number) => {
    if (depth > 50) return;
    for (const p of parentsOf(x)) { if (seen.has(p.id)) continue; seen.add(p.id); visit(p, depth + 1); out.push(p); }
  };
  visit(c, 0);
  return out;
}
export function descendants(convs: Conv[], id: string): Conv[] {
  const out: Conv[] = []; const stack = [id];
  while (stack.length) { const k = stack.pop()!; for (const c of convs) if (c.parentId === k && !out.includes(c)) { out.push(c); stack.push(c.id); } }
  return out;
}

// Claude'a gidecek mesajlar: hatalı boş cevapları at, art arda aynı rolü birleştir.
export function toApiMessages(msgs: Msg[]) {
  const out: ApiMsg[] = [];
  for (const m of msgs) {
    if (m.role === 'assistant' && (m.streaming || !m.text.trim())) continue;
    const atts = m.role === 'user' ? m.attachments || [] : [];
    if (!m.text.trim() && !atts.length) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) { last.content += (last.content && m.text ? '\n\n' : '') + m.text; if (atts.length) last.attachments = [...(last.attachments || []), ...atts]; }
    else out.push({ role: m.role, content: m.text, ...(atts.length ? { attachments: atts } : {}) });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}
const done = (m: Msg) => !m.streaming && (!!m.text.trim() || !!m.attachments?.length);

// Tam detay bağlam: dahil edilen her üst konuşmanın bütün mesajları, olduğu gibi.
// Ağaçta iki konuşma arasındaki uzaklık (ortak üst konuşmaya çıkıp inme adımı). Ayrı ağaçlardaysa büyük bir sayı.
export function treeDistance(convs: Conv[], a: string, b: string) {
  const up = (id: string) => { const out: string[] = []; let c = convs.find((k) => k.id === id); const seen = new Set<string>(); while (c && !seen.has(c.id)) { seen.add(c.id); out.push(c.id); c = c.parentId ? convs.find((k) => k.id === c!.parentId) : undefined; } return out; };
  const A = up(a), B = up(b);
  for (let i = 0; i < A.length; i++) { const j = B.indexOf(A[i]); if (j >= 0) return i + j; }
  return 1000 + A.length + B.length;
}
// Aynı adlı başka konuşma varsa ayırt etmek için üst konuşmanın adını ekler: "Uyum (Ağaçkakan altında)"
export function labelFor(convs: Conv[], c: Conv) {
  const same = convs.filter((k) => k.projectId === c.projectId && k.title.toLocaleLowerCase('tr') === c.title.toLocaleLowerCase('tr'));
  if (same.length < 2) return c.title;
  const p = c.parentId ? convs.find((k) => k.id === c.parentId) : undefined;
  return p ? `${p.title} > ${c.title}` : c.title;
}

// Yeni dal baloncuğu için boş bir yer bulur: üst baloncuğun çevresinde, diğerlerine çarpmadan
export function freeSpot(parent: { x: number; y: number }, others: { x: number; y: number }[], start = 0) {
  for (const r of [230, 320, 420, 540]) {
    for (let k = 0; k < 12; k++) {
      const ang = ((-60 + (start + k) * 30) % 360) * Math.PI / 180;
      const x = Math.round(parent.x + Math.cos(ang) * r), y = Math.round(parent.y + Math.sin(ang) * r);
      if (others.every((o) => Math.hypot(o.x - x, o.y - y) > 175)) return { x, y };
    }
  }
  const ang = (-60 + start * 50) * Math.PI / 180;
  return { x: Math.round(parent.x + Math.cos(ang) * 600), y: Math.round(parent.y + Math.sin(ang) * 600) };
}

// ---------- Yapay zekânın dal açması ----------
// Model, cevabının sonuna bu biçimde bir blok yazınca uygulama dalları kendisi oluşturur.
export const BRANCH_FENCE = 'humanoid-actions';
function branchToolText(children: string[], others: string[] = []) {
  return `\n\nYou CAN act on the user's canvas. You can create branches (new conversation bubbles), write into existing branches, merge conversations, move branches under other conversations, delete conversations (after the user confirms), change the color of conversations, and rename them. Do it whenever the user asks for it or clearly wants it. Never say you can't do these things and never tell the user to do them by hand. To act, write your normal short reply first, then at the very end add exactly one fenced code block with the language tag ${BRANCH_FENCE} containing a JSON array of actions:
- Create a branch: {"type": "branch", "title": short title (max 5 words), "parent": optional title of another branch in the same array to nest under it (omit to place it directly under this conversation), "note": optional Markdown text that becomes the branch's first message from you (starting notes, the plan, or material the user gave for it), "color": optional color}
- Change a color: {"type": "color", "target": "this" for this conversation, or the exact title of another conversation or of a branch in the same array, "color": a color name (blue, red, green, yellow, purple, black, pink, teal, orange, gray) or a hex code like "#7A3FB0"; add "withBranches": true to also recolor everything under it}
- Rename: {"type": "rename", "target": "this" or a conversation title, "title": new title}
- Write your own message into another conversation or branch: {"type": "note", "target": its exact title (or the title of a branch in the same array), "text": Markdown}. Use this to put an analysis or notes where they belong, e.g. the sound analysis into the sound branch, instead of only answering here.
- Merge conversations into one: {"type": "merge", "target": title of the conversation that should know the others (an existing one, or a branch you create in the same array), "sources": [titles of the conversations to merge into it]}. The target then sees the full text of every source, and the canvas and mind map show dashed merge links. The sources themselves stay where they are.
- Move a conversation under another one: {"type": "move", "target": title of the conversation to move, "parent": title of its new parent (an existing one or a branch created in the same array), or "none" to make it a top-level conversation}. Its own branches move with it.
- Delete a conversation: {"type": "delete", "target": its exact title, "withBranches": true to also delete everything under it (otherwise its branches move up to its parent)}. The user is asked to confirm before anything is deleted, so say in your reply what you asked to delete. Never delete this conversation itself.
- Send a message in another conversation and let it answer there with its own context: {"type": "ask", "target": its exact title, "text": the message to send as the user}. Use this when the user asks you to write a message to a branch and have it replied to there. At most 4 per reply.
When you write into other branches, keep your reply here short and say where you put things.
The app hides the block and carries the actions out; each new branch automatically sees this whole conversation, so don't repeat it in notes. Don't act unless the user wants it.` +
    (children.length ? ` Branches that already exist under this conversation: ${children.join(', ')}. Don't create duplicates of these.` : '') +
    (others.length ? ` Other conversations in this project: ${others.slice(0, 80).join(', ')}. When several conversations share a title they are shown as "Parent > Title"; use that exact form as the target. A plain title means the one closest to this conversation, preferring its own branches.` : '') +
    `\nExample:\n\`\`\`${BRANCH_FENCE}\n[{"type": "branch", "title": "Imagery", "note": "Starting map: ..."}, {"type": "branch", "title": "Water images", "parent": "Imagery"}, {"type": "color", "target": "this", "color": "purple"}]\n\`\`\``;
}
export type BranchSpec = { sources?: string[]; type: 'branch' | 'color' | 'rename' | 'note' | 'ask' | 'merge' | 'move' | 'delete'; text?: string; title?: string; parent?: string; note?: string; color?: string; target?: string; withBranches?: boolean };
const FENCE_RE = /```(?:humanoid-actions|humanoid-branches)\s*([\s\S]*?)(```|$)/;
const NAMED: Record<string, string> = {
  blue: '#2B66A3', mavi: '#2B66A3', red: '#A94E2A', kırmızı: '#B3261E', kirmizi: '#B3261E', orange: '#C26A1B', turuncu: '#C26A1B',
  green: '#27705A', yeşil: '#27705A', yesil: '#27705A', yellow: '#80600F', gold: '#80600F', sarı: '#80600F', sari: '#80600F',
  purple: '#6A4C93', mor: '#6A4C93', violet: '#6A4C93', black: '#17211F', siyah: '#17211F', pink: '#B0457A', pembe: '#B0457A',
  teal: '#1F7A80', turkuaz: '#1F7A80', gray: '#5E6766', grey: '#5E6766', gri: '#5E6766', brown: '#7A5236', kahverengi: '#7A5236', navy: '#24406B', lacivert: '#24406B',
};
export function toColor(c?: string): string | null {
  if (!c) return null;
  const t = c.trim().toLocaleLowerCase('tr');
  if (/^#[0-9a-f]{6}$/i.test(t)) return t.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(t)) return ('#' + t.slice(1).split('').map((x) => x + x).join('')).toUpperCase();
  return NAMED[t] || null;
}
// Cevaptaki eylem bloğunu ayıklar: { text: blok çıkarılmış cevap, specs }
export function extractBranches(text: string): { text: string; specs: BranchSpec[] } {
  const m = text.match(FENCE_RE);
  if (!m) return { text, specs: [] };
  let specs: BranchSpec[] = [];
  try {
    const raw = JSON.parse(m[1].trim());
    const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.actions) ? raw.actions : Array.isArray(raw?.branches) ? raw.branches : [raw];
    const str = (v: any) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
    specs = arr.filter((b: any) => b && typeof b === 'object').slice(0, 20).map((b: any) => {
      const type = ['color', 'rename', 'note', 'ask', 'merge', 'move', 'delete'].includes(b.type) ? b.type : 'branch';
      const sources = Array.isArray(b.sources) ? b.sources.filter((x: any) => typeof x === 'string' && x.trim()).map((x: string) => x.trim()).slice(0, 20) : typeof b.source === 'string' ? [b.source.trim()] : undefined;
      return { sources, type, title: str(b.title)?.slice(0, 60), parent: str(b.parent), note: typeof b.note === 'string' ? b.note : undefined, text: typeof b.text === 'string' ? b.text : typeof b.message === 'string' ? b.message : undefined, color: str(b.color), target: str(b.target), withBranches: !!b.withBranches };
    }).filter((b: BranchSpec) => (b.type === 'branch' || b.type === 'rename' ? !!b.title : b.type === 'color' ? !!b.color : b.type === 'merge' ? !!(b.target && b.sources?.length) : b.type === 'move' ? !!(b.target && b.parent) : b.type === 'delete' ? !!b.target : !!(b.target && b.text && b.text.trim())));
  } catch { specs = []; }
  return { text: text.replace(m[0], '').replace(/\s+$/, ''), specs };
}
// Akış sırasında gösterirken yarım kalmış bloğu da gizler
export const hideBranchBlock = (t: string) => t.replace(FENCE_RE, '').replace(/```[a-z-]*$/, '').replace(/\s+$/, '');

export type RelPart = { convId: string; title: string; text: string };
export function buildContext(projectName: string, conv: Conv, convs: Conv[], pendingUserText: string, related: RelPart[] = []) {
  const chain = contextChain(convs, conv);
  const excluded = new Set(conv.excluded || []);
  const included = chain.filter((a) => !excluded.has(a.id));
  let system = `You are the assistant inside a thinking app called Humanoid. The user organizes conversations as bubbles on an infinite canvas and splits ideas into branches. Project name: "${projectName}". This conversation's title: "${conv.title}". Always reply in the language the user writes in.` + branchToolText(convs.filter((k) => k.parentId === conv.id).map((k) => k.title), convs.filter((k) => k.projectId === conv.projectId && k.id !== conv.id).map((k) => labelFor(convs, k)));
  if (chain.length) {
    system += conv.mergedFrom?.length ? `\n\nThis conversation was started by merging these conversations: ${conv.mergedFrom.map((id) => convs.find((k) => k.id === id)?.title).filter(Boolean).join(' + ')}. Bring together what was built up in all of them.` : '';
    system += `\n\nThis conversation is a branch of a thought tree. Path: ${[...chain.map((a) => a.title), conv.title].join(' → ')}. The full text of the parent conversations is below; the user doesn't need to repeat it. Use this information but stay focused on this branch's own topic.`;
    for (let i = 0; i < chain.length; i++) {
      const a = chain[i];
      if (excluded.has(a.id)) continue;
      const child = chain.find((k) => k.parentId === a.id) || (conv.parentId === a.id ? conv : null);
      system += `\n\n<parent_conversation title="${a.title.replace(/"/g, "'")}">`;
      for (const m of a.messages.filter(done)) {
        system += `\n${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`;
        if (m.attachments?.length) system += ` [attached: ${m.attachments.map((x) => x.name).join(', ')}]`;
        if (child && m.id === child.branchMsgId) system += `\n[the branch «${child.title}» was opened after this message]`;
      }
      system += `\n</parent_conversation>`;
    }
    const ex = chain.filter((a) => excluded.has(a.id));
    if (ex.length) system += `\n\nThe user chose not to include these parent conversations in this branch: ${ex.map((a) => a.title).join(', ')}.`;
  }
  let relSystem = '';
  if (related.length) {
    relSystem = `The excerpts below come from OTHER branches of the same project and were found to be related to the user's new message. Use them if they help and mention naturally which branch they come from (for example "as we discussed in the Hel branch…"). If the user already asked the same thing in another branch, say so and recall the answer given there. Ignore them if they are unrelated.\n<related_branches>`;
    for (const p of related) relSystem += `\n<excerpt branch="${p.title.replace(/"/g, "'")}">\n${p.text}\n</excerpt>`;
    relSystem += `\n</related_branches>`;
  }
  const own = conv.messages.filter(done).length;
  const contextFiles: { from: string; att: Att }[] = [];
  for (const a of included) for (const msg of a.messages) for (const att of msg.role === 'user' ? msg.attachments || [] : []) contextFiles.push({ from: a.title, att });
  const ownFiles = conv.messages.flatMap((x) => (x.role === 'user' ? x.attachments || [] : []));
  const mb = (n: number) => (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + ' MB';
  const fileTokens = [...ownFiles, ...contextFiles.map((c) => c.att)].reduce((t, f) => t + (f.kind === 'image' ? 1600 : f.kind === 'pdf' ? Math.round(f.size / 1024 * 0.9) + 1500 : Math.round(f.size / 3.5)), 0);
  const chars = system.length + relSystem.length + conv.messages.reduce((s, m) => s + m.text.length, 0) + pendingUserText.length;
  const tokens = Math.round(chars / 3.5) + fileTokens;
  const q = pendingUserText.replace(/\s+/g, ' ').slice(0, 120);
  const tr = getLang() === 'tr';
  let demo = tr
    ? `**Deneme modu:** bu cevap yapay zekâdan gelmiyor, ücret yok.\n\nSorduğun: «${q}${pendingUserText.length > 120 ? '…' : ''}»\n\nGerçek modda yapay zekâ şunları görecekti:\n\n- Bu konuşmanın kendi geçmişi: ${own} mesaj`
    : `**Demo mode:** this reply doesn’t come from an AI and costs nothing.\n\nYou asked: «${q}${pendingUserText.length > 120 ? '…' : ''}»\n\nIn real mode the AI would have seen:\n\n- This conversation’s own history: ${own} messages`;
  for (const a of included) demo += tr ? `\n- ${a.title}: ${a.messages.filter(done).length} mesaj (tam)` : `\n- ${a.title}: ${a.messages.filter(done).length} messages (full)`;
  for (const a of chain.filter((x) => excluded.has(x.id))) demo += tr ? `\n- ${a.title}: dahil değil` : `\n- ${a.title}: not included`;
  if (!chain.length) demo += tr ? `\n- Bu bir kök konuşma, üst konuşması yok` : `\n- This is a root conversation with no parents`;
  if (ownFiles.length) demo += (tr ? `\n- Bu konuşmadaki dosyalar: ` : `\n- Files in this conversation: `) + ownFiles.map((f) => `${f.name} (${mb(f.size)})`).join(', ');
  if (contextFiles.length) demo += (tr ? `\n- Üst konuşmalardan gelen dosyalar: ` : `\n- Files from parent conversations: `) + contextFiles.map((c) => `${c.att.name} («${c.from}»)`).join(', ');
  if (related.length) {
    const g: Record<string, number> = {}; related.forEach((p) => (g[p.title] = (g[p.title] || 0) + 1));
    demo += (tr ? `\n\nBaşka dallardan ilgili bulunan parçalar:\n` : `\n\nRelated excerpts found in other branches:\n`) + Object.entries(g).map(([t, n]) => (tr ? `\n- ${t}: ${n} parça` : `\n- ${t}: ${n} excerpt${n > 1 ? 's' : ''}`)).join('');
    demo += tr ? `\n\n*Deneme modunda ilgili parçalar sadece kelime eşleşmesiyle bulunuyor; gerçek modda bu işi yapay zekâ yapar ve anlamca ilgili olanları da yakalar.*` : `\n\n*In demo mode related excerpts are found by word matching only; in real mode the AI does this and also catches parts that are related in meaning.*`;
  }
  demo += tr ? `\n\nBağlamın büyüklüğü yaklaşık ${tokens.toLocaleString('tr-TR')} token.` : `\n\nThe context is about ${tokens.toLocaleString('en-US')} tokens.`;
  if (fileTokens) demo += tr ? `\n\n*Dosyaların token tahmini kaba bir hesap; PDF’lerde sayfa başına yaklaşık 1.500–3.000 token tutar.*` : `\n\n*The token estimate for files is rough; PDFs take about 1,500–3,000 tokens per page.*`;
  return { system, relSystem, demo, included, chain, contextFiles };
}

// ---------- Başka dallardan ilgili parçalar ----------
const STOP = new Set('does did what when where will about some more most very much really please tell give make the and for with that this what how why but are was were you your from have has can could would should about into then than also just like which there their them they our its not yes dont bir bu şu ve ile için gibi daha çok mi mı mu mü ne nasıl neden ama veya ya da de da ki olan olarak kadar sonra önce bana beni sen ben biz siz onu ona bunu buna şimdi hangi bence acaba yani ise değil var yok'.split(' '));
const words = (t: string) => t.toLocaleLowerCase(getLang() === 'tr' ? 'tr' : 'en').replace(/[’'`"“”«»]/g, ' ').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w));
const stem = (w: string) => w.slice(0, 5);
export type Cand = { i: number; convId: string; title: string; text: string; snippet: string; score: number; at: string };
// Uzun metinde sorguyla eşleşen ilk yerin çevresinden bir parça alır (yoksa baştan)
function windowAround(text: string, q: Set<string>, len: number) {
  if (text.length <= len) return text;
  const low = text.toLocaleLowerCase(getLang() === 'tr' ? 'tr' : 'en');
  let pos = -1;
  for (const w of q) { const p = low.indexOf(w); if (p >= 0 && (pos < 0 || p < pos)) pos = p; }
  if (pos < 0) return text.slice(0, len) + '…';
  const start = Math.max(0, pos - Math.floor(len / 3));
  return (start > 0 ? '…' : '') + text.slice(start, start + len) + (start + len < text.length ? '…' : '');
}
// Başka konuşmalardan aday parçalar. allProjects: diğer projelerdeki konuşmalara da bakılır (adlarına proje adı eklenir).
export function relatedCandidates(convs: Conv[], conv: Conv, query: string, projectNames: Record<string, string> = {}, allProjects = true): Cand[] {
  const skip = new Set([conv.id, ...contextChain(convs, conv).map((c) => c.id)]);
  const q = new Set(words(query).map(stem));
  const out: Cand[] = [];
  for (const c of convs) {
    if (skip.has(c.id)) continue;
    const same = c.projectId === conv.projectId;
    if (!same && !allProjects) continue;
    const title = same ? c.title : `${c.title} (${projectNames[c.projectId] || '…'})`;
    const titleHit = words(c.title).some((w) => q.has(stem(w)));
    const ms = c.messages.filter(done);
    for (let i = 0; i < ms.length; i++) {
      if (ms[i].role !== 'user') continue;
      const a = ms[i + 1] && ms[i + 1].role === 'assistant' ? ms[i + 1] : null;
      const text = `User: ${ms[i].text}${a ? `\nAssistant: ${a.text}` : ''}`;
      const ws = new Set(words(text).map(stem));
      let score = (titleHit ? 3 : 0) + (same ? 0.5 : 0); q.forEach((w) => { if (ws.has(w)) score += 1; });
      out.push({ i: 0, convId: c.id, title, text: windowAround(text, q, 2400), snippet: windowAround(text, q, 420).replace(/\s+/g, ' '), score, at: a?.at || ms[i].at });
    }
  }
  out.sort((x, y) => y.score - x.score || y.at.localeCompare(x.at));
  return out.slice(0, 60).map((c, i) => ({ ...c, i: i + 1 }));
}
export function groupRelated(parts: { convId: string; title: string }[]): Related[] {
  const m = new Map<string, Related>();
  for (const p of parts) { const r = m.get(p.convId) || { convId: p.convId, title: p.title, n: 0 }; r.n++; m.set(p.convId, r); }
  return [...m.values()];
}

// ---------- Örnek proje ----------
type S = [string, string | null, string, number, number, [string, string][]];
export function sampleProject(): { project: Project; convs: Conv[] } {
  const project = { id: uid(), name: L('Örnek: Şiir Kitabı', 'Example: Poetry Book') };
  const B = '#2B66A3', R = '#A94E2A', N = '#27705A', O = '#80600F', K = '#17211F';
  const specTr: S[] = [
    ['Şiir Kitabı', null, K, 520, 330, [
      ['u', 'Bir şiir kitabı yazmak istiyorum. Bir karakterin kişilik evrelerini anlatan, hikâye gibi okunan bir kitap olsun.'],
      ['a', 'Güzel bir çerçeve. Her evreyi bir bölüm gibi düşünebilirsin. Beslenebileceğin dört damar öneririm: **mitoloji**, **ölüm metaforları**, **insan doğası** ve **şiir teknikleri**. Hangisinden başlamak istersin?'],
      ['u', 'Ölüm ve dönüşüm temaları ağır bassın istiyorum.'],
      ['a', 'O zaman ölüm metaforları ana omurga olur; mitoloji de ona imge sağlar. Her evrenin sonunda karakterin bir yanı “ölür”, bir sonraki evrede başka biri olarak döner.'],
    ]],
    ['Yunan Mitolojisi', 'Şiir Kitabı', B, 280, 150, [
      ['u', 'Yunan mitolojisinden hangi figürler bu kitaba uyar?'],
      ['a', 'Ölüm ve dönüşüm için üç güçlü isim: **Hades** (yeraltının sessiz ev sahibi), **Sisifos** (sonsuz tekrar) ve **Persephone** (iki dünya arasında gidip gelen).'],
    ]],
    ['Hades', 'Yunan Mitolojisi', B, 90, 60, [
      ['u', 'Hades’i kötü biri değil de yorgun bir ev sahibi gibi düşünsem?'],
      ['a', 'Mitlerde Hades can almaz, gelenleri ağırlar. Karakterin ölümden korktuğu bölümde onu tehdit değil, herkes gittikten sonra ışığı açık bırakan biri olarak yazabilirsin.'],
    ]],
    ['Sisifos', 'Yunan Mitolojisi', B, 110, 260, [
      ['u', 'Sisifos’u karakterin hangi evresine koyabilirim?'],
      ['a', 'Rutinin içinde boğulduğu evreye. Taşı her sabah yeniden itmek, ama bir gün itmenin kendisinden anlam çıkarmak: Camus’nün “mutlu Sisifos” okuması burada işine yarar.'],
    ]],
    ['Ölüm Metaforları', 'Şiir Kitabı', R, 790, 150, [
      ['u', 'Farklı kültürlerden ölüm metaforları istiyorum.'],
      ['a', 'İki zıt kutup öneririm: **İskandinav mitolojisi**, ölümün nasıl öldüğüne göre gidilen yerler; **Sufizm** ise yaşarken benliğin ölmesi, yani fenâ.'],
    ]],
    ['İskandinav Mitolojisi', 'Ölüm Metaforları', R, 1010, 50, [
      ['u', 'Ölüm tek bir yer mi bu mitolojide?'],
      ['a', 'Hayır. Savaşta ölenlerin bir kısmı Valhalla’ya gider. Hastalıktan ya da yaşlılıktan ölenler Hel’in yanına iner. Hel hem yerin hem de hükümdarının adıdır; yarısı canlı, yarısı ölü görünür.'],
    ]],
    ['Hel', 'İskandinav Mitolojisi', R, 1210, 130, [
      ['u', 'Hel’in yarı canlı yarı ölü görünüşünü bir imgeye çevir.'],
      ['a', 'Yüzünün bir yarısında hâlâ kan dolaşıyor, öbür yarısı ayna gibi soğuk: karakter aynaya baktığında hangi yarısıyla baktığını seçemiyor.'],
    ]],
    ['Sufizm', 'Ölüm Metaforları', R, 1030, 300, [
      ['u', 'Fenâ ile ölüm aynı şey mi?'],
      ['a', 'Değil. Ölüm bedenin sonudur; fenâ ise kişi yaşarken benliğin çözülmesidir. Kitabındaki karakter için bu, ölmeden bir şeyini geride bırakmak anlamına gelebilir.'],
    ]],
    ['İnsan Doğası', 'Şiir Kitabı', N, 300, 520, [
      ['u', 'Karakterin kusurlarını hangi başlıklar altında düşünebilirim?'],
      ['a', 'İki başlık iyi çalışır: **kibir**, yani kendini merkeze koymak, ve **yalnızlık**, yani o merkezde tek başına kalmak. Biri öbürünü doğurur.'],
    ]],
    ['Şiir Teknikleri', 'Şiir Kitabı', O, 760, 520, [
      ['u', 'Bölümler arasında biçim de değişsin istiyorum.'],
      ['a', 'Erken evreler için **aruz** gibi katı ölçüler, karakter çözüldükçe serbest ve lirik dizeler. Biçim, içeriğin dönüşümünü okurun kulağına da taşır.'],
    ]],
  ];
  const specEn: S[] = [
    ['Poetry Book', null, K, 520, 330, [
      ['u', 'I want to write a poetry book. It should read like a story, following the phases of one character’s personality.'],
      ['a', 'That’s a strong frame. You can treat each phase as a chapter. I’d suggest four veins to draw from: **mythology**, **death metaphors**, **human nature** and **poetic technique**. Which one would you like to start with?'],
      ['u', 'I want death and transformation to be the heaviest themes.'],
      ['a', 'Then death metaphors become the backbone, and mythology feeds it images. At the end of each phase a part of the character “dies” and returns as someone else in the next.'],
    ]],
    ['Greek Mythology', 'Poetry Book', B, 280, 150, [
      ['u', 'Which figures from Greek mythology fit this book?'],
      ['a', 'Three strong names for death and transformation: **Hades** (the quiet host of the underworld), **Sisyphus** (endless repetition) and **Persephone** (moving back and forth between two worlds).'],
    ]],
    ['Hades', 'Greek Mythology', B, 90, 60, [
      ['u', 'What if I write Hades not as a villain but as a tired host?'],
      ['a', 'In the myths Hades doesn’t take lives; he receives those who arrive. In the chapter where the character fears death, you can write him not as a threat but as someone who leaves the light on after everyone has gone.'],
    ]],
    ['Sisyphus', 'Greek Mythology', B, 110, 260, [
      ['u', 'Which phase of the character could Sisyphus belong to?'],
      ['a', 'The phase where the character is drowning in routine. Pushing the stone again every morning, until one day the pushing itself becomes the meaning: Camus’s “happy Sisyphus” reading is useful here.'],
    ]],
    ['Death Metaphors', 'Poetry Book', R, 790, 150, [
      ['u', 'I want death metaphors from different cultures.'],
      ['a', 'I’d suggest two opposite poles: **Norse mythology**, where where you go depends on how you died, and **Sufism**, where the self dies while you are still alive, which is called fanā.'],
    ]],
    ['Norse Mythology', 'Death Metaphors', R, 1010, 50, [
      ['u', 'Is death a single place in this mythology?'],
      ['a', 'No. Some of those who die in battle go to Valhalla. Those who die of illness or old age go down to Hel. Hel is the name of both the place and its ruler; she looks half alive and half dead.'],
    ]],
    ['Hel', 'Norse Mythology', R, 1210, 130, [
      ['u', 'Turn Hel’s half-alive, half-dead look into an image.'],
      ['a', 'Blood still moves through one half of her face; the other half is cold as a mirror: when the character looks in the mirror, they can’t choose which half they are looking with.'],
    ]],
    ['Sufism', 'Death Metaphors', R, 1030, 300, [
      ['u', 'Is fanā the same thing as death?'],
      ['a', 'No. Death is the end of the body; fanā is the self dissolving while the person is still alive. For your character, it could mean leaving a part of themselves behind without dying.'],
    ]],
    ['Human Nature', 'Poetry Book', N, 300, 520, [
      ['u', 'Under which headings could I think about the character’s flaws?'],
      ['a', 'Two headings work well: **pride**, putting yourself at the center, and **loneliness**, being left alone at that center. One gives birth to the other.'],
    ]],
    ['Poetic Technique', 'Poetry Book', O, 760, 520, [
      ['u', 'I want the form to change between chapters too.'],
      ['a', 'Strict meters for the early phases, free and lyrical lines as the character comes apart. The form carries the content’s transformation to the reader’s ear as well.'],
    ]],
  ];
  const spec = getLang() === 'tr' ? specTr : specEn;
  const ids: Record<string, string> = {}; const lastMsg: Record<string, string> = {};
  const convs: Conv[] = spec.map(([title, parent, color, x, y, msgs]) => {
    const id = uid(); ids[title] = id;
    const messages: Msg[] = msgs.map(([r, t]) => ({ id: uid(), role: r === 'u' ? 'user' : 'assistant', text: t, at: now() }));
    lastMsg[title] = messages[messages.length - 1].id;
    return { id, projectId: project.id, title, color, x, y, createdAt: now(), updatedAt: now(), messages, parentId: null, branchMsgId: null };
  });
  spec.forEach(([title, parent], i) => { if (parent) { convs[i].parentId = ids[parent]; convs[i].branchMsgId = lastMsg[parent]; } });
  return { project, convs };
}

// ---------- Dışa aktarma ----------
const stamp = (iso: string) => { try { return new Date(iso).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB'); } catch { return iso; } };
function msgsMd(c: Conv, level = '###') {
  const out: string[] = [];
  for (const x of c.messages) {
    if (x.streaming || (!x.text.trim() && !x.attachments?.length)) continue;
    const who = x.role === 'user' ? L('Sen', 'You') : L('Yapay zekâ', 'AI');
    out.push(level ? `${level} ${who}  ·  ${stamp(x.at)}` : `**${who}**  ·  ${stamp(x.at)}`, '');
    if (x.attachments?.length) out.push(...x.attachments.map((a) => `> ${L('Ek', 'Attachment')}: ${a.name}`), '');
    out.push(x.text, '');
  }
  return out.join('\n');
}
export function exportConversation(projectName: string, conv: Conv, convs: Conv[]) {
  const chain = contextChain(convs, conv);
  const lines = [`# ${conv.title}`, '', `${L('Proje', 'Project')}: ${projectName}  `, `${L('Yol', 'Path')}: ${[...chain.map((a) => a.title), conv.title].join(' → ')}  `, `${L('Dışa aktarıldı', 'Exported')}: ${stamp(now())}`, ''];
  if (chain.length) {
    lines.push(L('## Bağlam: üst konuşmalar', '## Context: parent conversations'), '', L('_Bu dalın yapay zekâya gönderilen üst konuşmaları, olduğu gibi._', '_The parent conversations sent to the AI for this branch, as they are._'), '');
    for (const a of chain) lines.push(`### ${a.title}${(conv.excluded || []).includes(a.id) ? L(' (bu dala dahil edilmiyor)', ' (not included in this branch)') : ''}`, '', msgsMd(a, '####'));
  }
  lines.push(`## ${conv.title}`, '', msgsMd(conv));
  return lines.join('\n');
}
export function exportProject(projectName: string, convs: Conv[]) {
  const ids = new Set(convs.map((c) => c.id));
  const kids = (id: string | null) => convs.filter((c) => (id ? c.parentId === id : !c.parentId || !ids.has(c.parentId))).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const lines = [`# ${projectName}`, '', `${L('Dışa aktarıldı', 'Exported')}: ${stamp(now())}  `, `${convs.length} ${L('konuşma', 'conversations')}`, '', L('## İçindekiler', '## Contents'), ''];
  const toc = (c: Conv, d: number) => { lines.push(`${'  '.repeat(d)}- ${c.title}${c.mergedFrom?.length ? L(' (birleşik)', ' (merged)') : ''}`); kids(c.id).forEach((k) => toc(k, d + 1)); };
  kids(null).forEach((c) => toc(c, 0)); lines.push('');
  const body = (c: Conv, d: number) => { lines.push(`${'#'.repeat(Math.min(6, d + 2))} ${c.title}`, ''); lines.push(msgsMd(c, '')); kids(c.id).forEach((k) => body(k, d + 1)); };
  kids(null).forEach((c) => body(c, 0));
  return lines.join('\n');
}
// Baloncuk özeti: son Claude cevabının ilk cümlesi (Markdown temizlenmiş)
export function summaryOf(c: Conv) {
  const a = [...c.messages].reverse().find((x) => x.role === 'assistant' && !x.streaming && x.text.trim());
  if (!a) return c.messages.length ? '' : L('Henüz mesaj yok', 'No messages yet');
  const t = a.text.replace(/[*#_`>]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > 150 ? t.slice(0, 148).replace(/\s+\S*$/, '') + '…' : t;
}
// Deneme modu için basit dal önerisi: son mesaj konuşmanın kelimeleriyle pek örtüşmüyorsa
export function naiveSuggest(c: Conv, userText: string): string | null {
  const ws = (t: string) => t.toLocaleLowerCase(getLang() === 'tr' ? 'tr' : 'en').replace(/[’'`"“”«»]/g, ' ').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !STOP.has(w));
  const users = c.messages.filter((x) => x.role === 'user');
  if (users.length < 2 || userText.length < 20) return null;
  const before = new Set([...ws(c.title), ...users.slice(0, -1).flatMap((x) => ws(x.text))].map((w) => w.slice(0, 5)));
  const cur = ws(userText); const fresh = cur.filter((w) => !before.has(w.slice(0, 5)));
  if (cur.length < 3 || fresh.length / cur.length < 0.75) return null;
  return fresh.slice(0, 3).map((w) => w[0].toLocaleUpperCase('tr') + w.slice(1)).join(' ');
}

// ---------- Uzun konuşmayı dallara bölme ----------
export type Segment = { title: string; from: number; to: number; on?: boolean };
// Yapay zekâdan gelen bölümleri düzeltir: sıralı, boşluksuz, taşmayan aralıklar (1'den n'ye)
export function cleanSegments(raw: Segment[], n: number): Segment[] {
  const s = raw.map((x) => ({ ...x, from: Math.max(1, Math.min(n, x.from)), to: Math.max(1, Math.min(n, x.to)) })).filter((x) => x.to >= x.from).sort((a, b) => a.from - b.from);
  const out: Segment[] = [];
  for (const x of s) { const prev = out[out.length - 1]; const from = prev ? prev.to + 1 : 1; if (x.to < from) continue; out.push({ title: x.title, from, to: x.to }); }
  if (out.length) out[out.length - 1].to = n; else return [];
  return out;
}
// Anahtar yoksa ya da yapay zekâ cevap vermezse: her 6 mesajda bir, kullanıcının ilk sözlerinden başlık
export function naiveSegments(msgs: Msg[]): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < msgs.length; i += 6) {
    let j = Math.min(msgs.length, i + 6);
    if (msgs.length - j < 3) j = msgs.length;
    const u = msgs.slice(i, j).find((m) => m.role === 'user');
    const t = (u?.text || msgs[i].text).replace(/[*#`>_\[\]]/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ');
    out.push({ title: t || `${i + 1}–${j}`, from: i + 1, to: j });
    i = j - 6;
  }
  return out;
}

// ---------- Otomatik düzen ----------
// Baloncuk boyutu: yazı kelime bölünmeden sığacak en küçük daire (en fazla 4 satır). Ölçek: Ayarlar’daki genel boyut.
let measureCtx: CanvasRenderingContext2D | null = null;
const FONT_B = '600 14px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
const tw = (s: string) => { if (typeof document === 'undefined') return s.length * 7.6; measureCtx ||= document.createElement('canvas').getContext('2d'); if (!measureCtx) return s.length * 7.6; measureCtx.font = FONT_B; return measureCtx.measureText(s).width; };
const autoCache = new Map<string, number>();
export function autoBubble(title: string): number {
  const t = title.trim() || ' ';
  if (autoCache.has(t)) return autoCache.get(t)!;
  const words = t.split(/\s+/); const space = tw(' ');
  const wsz = words.map(tw);
  let best = 260;
  outer: for (let D = 96; D <= 260; D += 4) {
    const inner = D - 24;
    for (let n = 1; n <= 4; n++) {
      const H = n * 17.5 + 4; if (H >= inner) break;
      const W = Math.sqrt(inner * inner - H * H) * 0.97;
      if (wsz.some((w) => w > W)) continue;
      let lines = 1, cur = 0;
      for (const w of wsz) { if (cur && cur + space + w > W) { lines++; cur = w; } else cur = cur ? cur + space + w : w; }
      if (lines <= n) { best = D; break outer; }
    }
  }
  autoCache.set(t, best); return best;
}
// Gerçek boyut ve yazı ölçeği: elle verilen boyut otomatikten küçükse yazı da küçülür
export function bubbleDims(c: { title: string; size?: number }, scale = 1) {
  const auto = autoBubble(c.title) * scale;
  const size = Math.round(c.size ? c.size * scale : auto);
  return { size, font: Math.max(0.55, Math.min(1.3, size / auto)) * scale };
}
export const bubbleSize = (title: string, c?: { size?: number }, scale = 1) => bubbleDims({ title, size: c?.size }, scale).size;
// Düzen için her konuşmanın "üstü": gerçek üst konuşma, yoksa birleşik konuşmanın ilk kaynağı
function layoutParents(convs: Conv[]) {
  const ids = new Set(convs.map((c) => c.id));
  const par = new Map<string, string | null>();
  for (const c of convs) par.set(c.id, c.parentId && ids.has(c.parentId) ? c.parentId : (c.mergedFrom || []).find((m) => ids.has(m) && m !== c.id) || null);
  // Döngüleri kır (birleşmeler birbirini gösteriyorsa)
  for (const c of convs) { const seen = new Set<string>([c.id]); let p = par.get(c.id); while (p) { if (seen.has(p)) { par.set(c.id, null); break; } seen.add(p); p = par.get(p) || null; } }
  return par;
}
// Kanvas düzeni: katmanlı ve dairesel. Bir konuşmanın katmanı = üstlerinin (üst konuşma + birleştirme kaynakları) en büyük katmanı + 1.
// Böylece birleşik konuşma, kaynaklarının bir halka dışına, onların açılarının ortasına gelir; çizgiler merkezden geçmez.
export let arrangeScale = 1;
export function arrangeCanvas(convs: Conv[], scale = 1): Record<string, { x: number; y: number }> {
  arrangeScale = scale;
  // Halkalarda baloncuk başına ayrılan yer: en büyük baloncuk + boşluk
  const slot = Math.max(190, ...convs.map((c) => bubbleSize(c.title, c, scale) + 50));
  const byId = new Map(convs.map((c) => [c.id, c]));
  const preds = new Map<string, string[]>();
  for (const c of convs) preds.set(c.id, [...new Set([...(c.parentId && byId.has(c.parentId) ? [c.parentId] : []), ...(c.mergedFrom || []).filter((m) => byId.has(m) && m !== c.id)])]);
  // Katmanlar (döngü korumalı en uzun yol)
  const rank = new Map<string, number>(); const onStack = new Set<string>();
  const rk = (id: string): number => {
    if (rank.has(id)) return rank.get(id)!;
    if (onStack.has(id)) return 0;
    onStack.add(id);
    const ps = preds.get(id)!.filter((p) => !onStack.has(p));
    const r = ps.length ? Math.max(...ps.map(rk)) + 1 : 0;
    onStack.delete(id); rank.set(id, r); return r;
  };
  convs.forEach((c) => rk(c.id));
  const succ = new Map<string, string[]>(convs.map((c) => [c.id, []]));
  preds.forEach((ps, id) => ps.forEach((p) => { if ((rank.get(p) ?? 0) < (rank.get(id) ?? 0)) succ.get(p)!.push(id); }));
  // Birbirine bağlı grupları ayrı ayrı yerleştir
  const comp = new Map<string, number>(); let nc = 0;
  for (const c of convs) {
    if (comp.has(c.id)) continue;
    const st = [c.id]; comp.set(c.id, nc);
    while (st.length) { const x = st.pop()!; for (const y of [...preds.get(x)!, ...succ.get(x)!]) if (!comp.has(y)) { comp.set(y, nc); st.push(y); } }
    nc++;
  }
  const out: Record<string, { x: number; y: number }> = {};
  const groups: { pos: Map<string, { x: number; y: number }>; minX: number; maxX: number; minY: number; maxY: number; at: string }[] = [];
  for (let g = 0; g < nc; g++) {
    const members = convs.filter((c) => comp.get(c.id) === g);
    const roots = members.filter((c) => rank.get(c.id) === 0);
    const shiftR = roots.length > 1 ? 1 : 0; // birden çok kök varsa merkez boş kalır, kökler ilk halkaya
    const layers: string[][] = [];
    members.forEach((c) => { const r = rank.get(c.id)! + shiftR; (layers[r] ||= []).push(c.id); });
    for (let r = 0; r < layers.length; r++) layers[r] ||= [];
    layers.forEach((l) => l.sort((a, b) => byId.get(a)!.createdAt.localeCompare(byId.get(b)!.createdAt)));
    // Kesişmeleri azaltmak için sıralama: birkaç tur aşağı ve yukarı ortalama (barycenter)
    const idx = () => new Map(layers.flatMap((l) => l.map((id, i) => [id, i / Math.max(1, l.length)] as [string, number])));
    for (let it = 0; it < 8; it++) {
      const down = it % 2 === 0;
      const order = down ? layers.map((_, i) => i) : layers.map((_, i) => layers.length - 1 - i);
      for (const r of order) {
        const pos = idx();
        layers[r].sort((a, b) => {
          const na = (down ? preds.get(a)! : succ.get(a)!).filter((x) => pos.has(x)), nb = (down ? preds.get(b)! : succ.get(b)!).filter((x) => pos.has(x));
          const va = na.length ? na.reduce((t, x) => t + pos.get(x)!, 0) / na.length : pos.get(a)!, vb = nb.length ? nb.reduce((t, x) => t + pos.get(x)!, 0) / nb.length : pos.get(b)!;
          return va - vb;
        });
      }
    }
    // Halkalara yerleştir
    const R: number[] = [0];
    for (let r = 1; r < layers.length; r++) R[r] = Math.max(R[r - 1] + slot + 70, (layers[r].length * slot) / (2 * Math.PI), r === 1 ? slot + 110 : 0);
    const ang = new Map<string, number>(); const pos = new Map<string, { x: number; y: number }>();
    layers.forEach((l, r) => {
      if (r === 0 && !shiftR) { l.forEach((id) => { ang.set(id, 0); pos.set(id, { x: 0, y: 0 }); }); return; }
      if (r === 0) return;
      const n = l.length;
      // İlk halka eşit aralıklı; dış halkalarda her konuşma üstlerinin açılarının ortasına istenir, sonra aralar açılır
      const wanted = l.map((id, i) => {
        const ps = preds.get(id)!.filter((p) => ang.has(p) && (rank.get(p)! + shiftR) > 0);
        if (r === 1 || !ps.length) return { id, a: -Math.PI / 2 + (2 * Math.PI * i) / n };
        const sx = ps.reduce((t, p) => t + Math.cos(ang.get(p)!), 0), sy = ps.reduce((t, p) => t + Math.sin(ang.get(p)!), 0);
        return { id, a: Math.atan2(sy, sx) };
      }).sort((x, y) => x.a - y.a);
      const minGap = Math.min((2 * Math.PI) / Math.max(1, n), slot / R[r]);
      for (let pass = 0; pass < 3; pass++) for (let i = 1; i < wanted.length; i++) if (wanted[i].a - wanted[i - 1].a < minGap) wanted[i].a = wanted[i - 1].a + minGap;
      wanted.forEach((w) => { ang.set(w.id, w.a); pos.set(w.id, { x: Math.cos(w.a) * R[r], y: Math.sin(w.a) * R[r] }); });
    });
    let minX = 0, maxX = 0, minY = 0, maxY = 0;
    pos.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
    groups.push({ pos, minX: minX - 110, maxX: maxX + 110, minY: minY - 110, maxY: maxY + 110, at: members.map((m) => m.createdAt).sort()[0] });
  }
  groups.sort((a, b) => a.at.localeCompare(b.at));
  let x = 0, y = 0, rowH = 0; const maxRow = 3600;
  for (const t of groups) {
    const w = t.maxX - t.minX, h = t.maxY - t.minY;
    if (x > 0 && x + w > maxRow) { x = 0; y += rowH + 160; rowH = 0; }
    const ox = x - t.minX, oy = y - t.minY;
    t.pos.forEach((p, id) => { const s = bubbleSize(byId.get(id)!.title, byId.get(id)!, arrangeScale); out[id] = { x: Math.round(ox + p.x - s / 2), y: Math.round(oy + p.y - s / 2) }; });
    x += w + 160; rowH = Math.max(rowH, h);
  }
  return out;
}
// Zihin haritası: kardeşleri, birleştirmeleri birbirine yakın olacak şekilde sıralar (kesişen çizgiler azalır)
export function arrangeMapOrder(convs: Conv[]): Record<string, number> {
  const par = layoutParents(convs);
  const kids = new Map<string, Conv[]>();
  for (const c of convs) { const p = par.get(c.id) || '__root'; if (!kids.has(p)) kids.set(p, []); kids.get(p)!.push(c); }
  const order: Record<string, number> = {};
  kids.forEach((list) => {
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const idx = new Map(list.map((c, i) => [c.id, i]));
    // Bir kardeş, birleştirme bağlantısı olduğu kardeşlerin ortalama sırasına çekilir (birkaç tur)
    const links = new Map<string, string[]>();
    for (const c of convs) for (const m of c.mergedFrom || []) { if (!links.has(c.id)) links.set(c.id, []); if (!links.has(m)) links.set(m, []); links.get(c.id)!.push(m); links.get(m)!.push(c.id); }
    // Kardeş olmayan bağlantılar için: bağlı konuşmanın bu kardeş grubundaki atası
    const anc = (id: string) => { let cur: string | null | undefined = id; const seen = new Set<string>(); while (cur && !idx.has(cur) && !seen.has(cur)) { seen.add(cur); cur = par.get(cur); } return cur && idx.has(cur) ? cur : null; };
    let pos = list.map((c, i) => ({ id: c.id, v: i }));
    for (let round = 0; round < 6; round++) {
      const cur = new Map(pos.map((p) => [p.id, p.v]));
      pos = pos.map((p) => {
        const ns = (links.get(p.id) || []).map(anc).filter((x): x is string => !!x && x !== p.id).map((x) => cur.get(x)!);
        // Alt dalların bağlantıları da sayılır
        const sub = convs.filter((k) => anc(k.id) === p.id && k.id !== p.id).flatMap((k) => (links.get(k.id) || []).map(anc)).filter((x): x is string => !!x && x !== p.id).map((x) => cur.get(x)!);
        const all = [...ns, ...sub];
        return { id: p.id, v: all.length ? (p.v + all.reduce((s, v) => s + v, 0)) / (all.length + 1) : p.v };
      }).sort((a, b) => a.v - b.v).map((p, i) => ({ id: p.id, v: i }));
    }
    pos.forEach((p) => (order[p.id] = p.v));
  });
  return order;
}
