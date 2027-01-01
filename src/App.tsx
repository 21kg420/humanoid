import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, ViewportPortal, useReactFlow, useNodesState, NodeProps, Node, Handle, Position, BaseEdge, EdgeProps, Edge, useInternalNode } from '@xyflow/react';
import ChatWindow from './ChatWindow';
import MindMap from './MindMap';
import Settings from './Settings';
import { Ask, Confirm } from './Modal';
import { ImportConv } from './api';
import { api, Att, Settings as S } from './api';
import { bubbleDims, PRICES, money, arrangeCanvas, arrangeMapOrder, Segment, cleanSegments, naiveSegments, Msg, labelFor, treeDistance, toColor, freeSpot, extractBranches, BranchSpec, buildContext, COLORS, paint, exportConversation, exportProject, summaryOf, naiveSuggest, contextChain, Conv, Data, defaultTitle, isDefaultTitle, descendants, freshData, groupRelated, now, relatedCandidates, RelPart, sampleProject, toApiMessages, uid, Win } from './model';
import MergeDialog from './MergeDialog';
import ThoughtPool, { Warp } from './ThoughtPool';
import { useUpdates, UpdateBar } from './Update';
import { L, pct, setLang, getLang } from './i18n';
import ImportDialog from './ImportDialog';
import { BellButton, FULL_TOUR, Prep, Tour, WhatsNew, unseen } from './Guide';
import SplitDialog from './SplitDialog';
import MergePicker from './MergePicker';
import { SpendPanel, WalletChip, useReport } from './Spend';

type BubbleData = { title: string; color: string; count: number; open: boolean; sel: boolean; multi: boolean; merged: boolean; summary: string; size: number; font: number; onResize: (px: number) => void };
const hid = { opacity: 0, pointerEvents: 'none' as const, left: '50%', top: '50%', width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0 };
function Bubble({ data }: NodeProps<Node<BubbleData>>) {
  const [live, setLive] = useState<number | null>(null);
  const size = live ?? data.size;
  const font = live ? data.font * (live / data.size) : data.font;
  // Seçili baloncuğun sağ alt kenarındaki tutamaçla boyutlandırma (çift tık: otomatik boyuta dön)
  const grip = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const el = (e.currentTarget as HTMLElement).parentElement!; const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, zoom = r.width / data.size;
    let last = data.size;
    const mv = (ev: PointerEvent) => { last = Math.round(Math.max(70, Math.min(360, (2 * Math.hypot(ev.clientX - cx, ev.clientY - cy)) / zoom))); setLive(last); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); setLive(null); if (last !== data.size) data.onResize(last); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  return (
    <div className={'bubble' + (data.sel ? ' sel' : '') + (data.open ? ' open' : '') + (data.multi ? ' multi' : '') + (data.merged ? ' merged' : '')} style={{ width: size, height: size, background: data.color, ['--c' as any]: data.color, ['--bf' as any]: font }} title={data.title}>
      <span className="btitle">{data.title}</span>
      {data.summary && <div className="sum" aria-hidden="true"><b>{data.title}</b><br />{data.summary}<div className="muted small">{data.count} {L('mesaj', 'messages')}</div></div>}
      {data.count > 0 && <em aria-label={data.count + L(' mesaj', ' messages')} title={L(`Bu konuşmada ${data.count} mesaj var`, `${data.count} messages in this conversation`)}>{data.count}</em>}
      {data.sel && <span className="bgrip nodrag nopan" role="slider" aria-label={L('Baloncuk boyutu', 'Bubble size')} aria-valuenow={Math.round(size)} title={L('Sürükle: boyutu değiştir · Çift tık: otomatik boyut', 'Drag to resize · Double-click for automatic size')}
        style={{ left: size / 2 + size * 0.3536 - 8, top: size / 2 + size * 0.3536 - 8 }} onPointerDown={grip} onDoubleClick={(e) => { e.stopPropagation(); data.onResize(0); }} />}
      <Handle type="target" position={Position.Top} isConnectable={false} style={hid} />
      <Handle type="source" position={Position.Bottom} isConnectable={false} style={hid} />
    </div>
  );
}
const nodeTypes = { bubble: Bubble };
// Baloncukların merkezlerini birleştiren düz çizgi
function CenterEdge({ id, source, target, data }: EdgeProps<Edge<{ color: string; dashed?: boolean }>>) {
  const a = useInternalNode(source), b = useInternalNode(target);
  if (!a || !b || !a.measured.width || !b.measured.width) return null;
  const ra = a.measured.width / 2, rb = b.measured.width! / 2;
  const ax = a.internals.positionAbsolute.x + ra, ay = a.internals.positionAbsolute.y + (a.measured.height || 0) / 2;
  const bx = b.internals.positionAbsolute.x + rb, by = b.internals.positionAbsolute.y + (b.measured.height || 0) / 2;
  const d = Math.hypot(bx - ax, by - ay) || 1;
  if (d < ra + rb) return null;
  const ux = (bx - ax) / d, uy = (by - ay) / d;
  return <BaseEdge id={id} path={`M ${ax + ux * (ra + 4)} ${ay + uy * (ra + 4)} L ${bx - ux * (rb + 4)} ${by - uy * (rb + 4)}`} style={{ stroke: paint(data?.color || '#C3CDCA'), strokeWidth: 2.5, strokeDasharray: data?.dashed ? '7 6' : undefined }} />;
}
const edgeTypes = { center: CenterEdge };

function Workspace() {
  const [data, setData] = useState<Data | null>(null);
  const [settings, setSettings] = useState<S | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showSpend, setShowSpend] = useState(false);
  const report = useReport(settings);
  const [splitting, setSplitting] = useState<string | null>(null);
  const [tour, setTour] = useState<string[] | null>(null);
  const [showNews, setShowNews] = useState(false);
  const [appVer, setAppVer] = useState('');
  const guided = useRef(false);
  useEffect(() => { api.appVersion().then(setAppVer); }, []);
  // İlk açılışta tur, güncellemeden sonra Yenilikler
  useEffect(() => {
    if (!data || !appVer || guided.current) return;
    guided.current = true;
    if (!data.tutorialDone) setTimeout(() => setTour(FULL_TOUR), 700);
    else if (data.seenVersion !== appVer && unseen(data.seenVersion).length) setTimeout(() => setShowNews(true), 700);
  }, [data, appVer]);
  const markSeen = (extra: Partial<Data> = {}) => update((d) => ({ ...d, seenVersion: appVer || d.seenVersion, ...extra }));
  const onPrep = (p: Prep) => {
    if (p === 'openMap') update((d) => ({ ...d, mapOpen: true }));
    if (p === 'openConv' && dataRef.current) {
      const d = dataRef.current;
      const open = d.windows.find((w) => !w.minimized && d.convs.some((c) => c.id === w.convId && c.projectId === d.activeProjectId));
      if (!open) { const c = d.convs.find((k) => k.projectId === d.activeProjectId && k.messages.length) || d.convs.find((k) => k.projectId === d.activeProjectId); if (c) openWin(c.id); }
    }
  };
  const [dialog, setDialog] = useState<null | { kind: 'newProject' | 'renameProject' | 'deleteProject' | 'deleteConv' | 'branch' | 'reparent'; id?: string; msgId?: string | null; text?: string }>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [multi, setMulti] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const [pickMerge, setPickMerge] = useState<string | null>(null);
  const [warp, setWarp] = useState<Warp>(null);
  const [undoArrange, setUndoArrange] = useState<Record<string, { x: number; y: number }> | null>(null);
  const [arranging, setArranging] = useState(false);
  // Konumları topluca değiştirir (geçiş animasyonlu)
  const moveAll = (pos: Record<string, { x: number; y: number }>) => {
    setArranging(true);
    update((d) => ({ ...d, convs: d.convs.map((c) => (pos[c.id] ? { ...c, x: pos[c.id].x, y: pos[c.id].y } : c)) }));
    setTimeout(() => { rf.fitView({ padding: 0.2, maxZoom: 1.1, duration: 400 }); }, 80);
    setTimeout(() => { rf.fitView({ padding: 0.2, maxZoom: 1.1, duration: 300 }); }, 700);
    setTimeout(() => setArranging(false), 800);
  };
  const arrangeBubbles = () => {
    const d = dataRef.current; if (!d) return;
    const list = d.convs.filter((c) => c.projectId === d.activeProjectId); if (!list.length) return;
    const prev = Object.fromEntries(list.map((c) => [c.id, { x: c.x, y: c.y }]));
    moveAll(arrangeCanvas(list, d.bubbleScale || 1));
    setUndoArrange(prev);
    setTimeout(() => setUndoArrange((u) => (u === prev ? null : u)), 10000);
  };
  const updates = useUpdates(!!data && data.autoUpdate !== false);
  const [hideUpdate, setHideUpdate] = useState(false);
  const switchProject = (id: string) => {
    if (!data || id === data.activeProjectId) return;
    const from = data.activeProjectId;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setWarp({ from, to: id, t0: performance.now() });
    update((d) => ({ ...d, activeProjectId: id }));
  };
  const dataRef = useRef<Data | null>(null); dataRef.current = data;
  const cancelled = useRef(new Set<string>());
  // ---- tema ----
  const [sysDark, setSysDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { const mq = window.matchMedia('(prefers-color-scheme: dark)'); const f = () => setSysDark(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  const themePref = data?.theme || 'system';
  const dark = themePref === 'dark' || (themePref === 'system' && sysDark);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  const [zoom, setZoom] = useState(1);
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<Node<BubbleData>>([]);
  const rf = useReactFlow();
  const stage = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // ---- yükleme ve kayıt ----
  useEffect(() => {
    Promise.all([api.loadData(), api.getSettings()]).then(([d, s]) => {
      setLang(s.lang === 'tr' ? 'tr' : 'en');
      const fixed: Data = d && d.version === 1 ? d : freshData();
      if (fixed.mapOpen === undefined) fixed.mapOpen = true;
      if (!fixed.sampleAdded) { const sp = sampleProject(); fixed.projects.push(sp.project); fixed.convs.push(...sp.convs); fixed.activeProjectId = sp.project.id; fixed.sampleAdded = true; }
      fixed.convs.forEach((c) => c.messages.forEach((m) => { if (m.streaming) { m.streaming = false; if (!m.text) m.error = L('Uygulama kapandığı için cevap yarım kaldı.', 'The reply was cut off because the app closed.'); } }));
      setData(fixed); setSettings(s); loaded.current = true;
    });
  }, []);
  useEffect(() => {
    if (!data || !loaded.current) return;
    const t = setTimeout(() => api.saveData(data), 400);
    return () => clearTimeout(t);
  }, [data]);
  const update = useCallback((fn: (d: Data) => Data) => setData((d) => (d ? fn(d) : d)), []);
  const patchConv = useCallback((id: string, fn: (c: Conv) => Conv) => update((d) => ({ ...d, convs: d.convs.map((c) => (c.id === id ? fn(c) : c)) })), [update]);

  // ---- Claude'dan gelen akış ----
  useEffect(() => {
    const setMsg = (id: string, fn: (m: any) => any) => update((d) => ({ ...d, convs: d.convs.map((c) => (c.messages.some((m) => m.id === id) ? { ...c, updatedAt: now(), messages: c.messages.map((m) => (m.id === id ? fn(m) : m)) } : c)) }));
    const a = api.on('chat:delta', (p) => setMsg(p.id, (m) => ({ ...m, text: m.text + p.text })));
    const b = api.on('chat:done', (p) => { setMsg(p.id, (m) => ({ ...m, streaming: false, ...(p.usage ? { cost: { ...p.usage, aux: m.cost?.aux } } : {}) })); if (!p.demo) api.getSettings().then(setSettings); const made = applyBranches(p.id); if (!p.demo && !p.stopped) setTimeout(() => autoBrief(p.id), 300); if (!p.stopped && !made) setTimeout(() => suggestFor(p.id, !!p.demo), 50); });
    const c = api.on('chat:error', (p) => setMsg(p.id, (m) => ({ ...m, streaming: false, error: p.message })));
    return () => { a(); b(); c(); };
  }, [update]);

  // Otomatik dal önerisi: cevap bittikten sonra son kullanıcı mesajı yeni bir konu açıyor mu?
  const suggestFor = async (aid: string, demo: boolean) => {
    const d = dataRef.current; if (!d || d.suggestions === false) return;
    const c = d.convs.find((x) => x.messages.some((m) => m.id === aid)); if (!c) return;
    const i = c.messages.findIndex((m) => m.id === aid);
    const am = c.messages[i]; if (am && (am.created?.length || am.changed?.length)) return; // yapay zekâ zaten dal açtı ya da düzenledi
    const u = [...c.messages.slice(0, i)].reverse().find((m) => m.role === 'user');
    if (!u || c.messages.filter((m) => m.role === 'user').length < 2) return;
    const siblings = d.convs.filter((x) => x.parentId === c.id).map((x) => x.title);
    let title: string | null = null;
    if (demo) title = naiveSuggest({ ...c, messages: c.messages.slice(0, i) }, u.text);
    else title = await api.suggest({ title: c.title, siblings, recent: c.messages.slice(Math.max(0, i - 4), i + 1).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text.slice(0, 700)}`).join('\n') });
    if (!title || siblings.some((t) => t.toLocaleLowerCase('tr') === title!.toLocaleLowerCase('tr'))) return;
    setData((dd) => dd && ({ ...dd, convs: dd.convs.map((x) => (x.id === c.id ? { ...x, messages: x.messages.map((m) => (m.id === aid ? { ...m, suggest: { title: title! } } : m)) } : x)) }));
  };
  const pid = data?.activeProjectId;
  const project = data?.projects.find((p) => p.id === pid);
  const convs = useMemo(() => (data ? data.convs.filter((c) => c.projectId === pid) : []), [data, pid]);
  const wins = useMemo(() => (data ? data.windows.filter((w) => convs.some((c) => c.id === w.convId)) : []), [data, convs]);

  const scale = data?.bubbleScale || 1;
  // Baloncuk boyutunu değiştir: merkez yerinde kalır. 0 = otomatik boyuta dön.
  const resizeBubble = (id: string, px: number) => update((d) => ({ ...d, convs: d.convs.map((c) => {
    if (c.id !== id) return c;
    const sc = d.bubbleScale || 1;
    const old = bubbleDims(c, sc).size;
    const next = px ? { ...c, size: Math.round(px / sc) } : { ...c, size: undefined };
    const nw = bubbleDims(next, sc).size;
    return { ...next, x: Math.round(c.x + (old - nw) / 2), y: Math.round(c.y + (old - nw) / 2) };
  }) }));
  // ---- kanvas düğümleri (konum ve ölçüyü koru) ----
  useEffect(() => {
    setRfNodes((old) => convs.map((c) => {
      const prev = old.find((n) => n.id === c.id);
      const d: BubbleData = { title: c.title, color: c.color, count: c.messages.length, open: wins.some((w) => w.convId === c.id && !w.minimized), sel: c.id === selectedId, multi: multi.includes(c.id), merged: !!c.mergedFrom?.length, summary: summaryOf(c), ...bubbleDims(c, scale), onResize: (px: number) => resizeBubble(c.id, px) };
      return prev ? { ...prev, data: d, position: prev.dragging ? prev.position : { x: c.x, y: c.y } } : { id: c.id, type: 'bubble', position: { x: c.x, y: c.y }, data: d };
    }));
  }, [convs, wins, selectedId, multi, setRfNodes, scale]);
  const edges = useMemo<Edge<{ color: string; dashed?: boolean }>[]>(() => {
    const out: Edge<{ color: string; dashed?: boolean }>[] = [];
    for (const c of convs) {
      if (c.parentId && convs.some((p) => p.id === c.parentId)) out.push({ id: 'e' + c.id, source: c.parentId, target: c.id, type: 'center', data: { color: c.color } });
      for (const m of c.mergedFrom || []) { const src = convs.find((p) => p.id === m); if (src) out.push({ id: 'm' + c.id + m, source: m, target: c.id, type: 'center', data: { color: src.color, dashed: true } }); }
    }
    return out;
  }, [convs]);
  useEffect(() => setMulti([]), [pid]);
  const toggleMulti = (id: string) => setMulti((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  useEffect(() => { if (!pid || !data) return; const v = data.viewports[pid]; if (v) rf.setViewport(v); else rf.setViewport({ x: 0, y: 0, zoom: 1 }); setZoom(v?.zoom || 1); }, [pid, loaded.current]); // eslint-disable-line


  // ---- işlemler ----
  const openWin = (convId: string) => { setSelectedId(convId); openWinRaw(convId); };
  const openWinRaw = (convId: string) => update((d) => {
    const z = Math.max(0, ...d.windows.map((w) => w.z)) + 1;
    const ex = d.windows.find((w) => w.convId === convId);
    if (ex) return { ...d, windows: d.windows.map((w) => (w.convId === convId ? { ...w, minimized: false, z } : w)) };
    const r = stage.current!.getBoundingClientRect();
    const n = d.windows.filter((w) => !w.minimized).length;
    const w = Math.min(460, r.width - 40), h = Math.min(620, r.height - 40);
    let x = r.width - (n + 1) * (w + 16) - 8, y = 16;
    if (x < 20) { const k = n % 6; x = Math.max(20, r.width - w - 24 - k * 40); y = Math.min(r.height - h - 16, 16 + k * 36); }
    return { ...d, windows: [...d.windows, { convId, x, y, w, h, z, minimized: false }] };
  });
  const togglePin = (convId: string) => {
    const w = data?.windows.find((x) => x.convId === convId); const r = stage.current?.getBoundingClientRect(); if (!w || !r) return;
    const z = rf.getZoom();
    if (w.pin === 'canvas') {
      const p = rf.flowToScreenPosition({ x: w.fx || 0, y: w.fy || 0 });
      const nw = Math.min(r.width - 40, Math.max(340, (w.fw || w.w) * z)), nh = Math.min(r.height - 40, Math.max(300, (w.fh || w.h) * z));
      const x = Math.min(Math.max(20, p.x - r.left), r.width - nw - 20), y = Math.min(Math.max(16, p.y - r.top), r.height - nh - 16);
      patchWin(convId, { pin: 'screen', x, y, w: nw, h: nh });
    } else {
      const p = rf.screenToFlowPosition({ x: r.left + w.x, y: r.top + w.y });
      patchWin(convId, { pin: 'canvas', fx: Math.round(p.x), fy: Math.round(p.y), fw: Math.round(w.w / z), fh: Math.round(w.h / z) });
    }
  };
  const patchWin = (convId: string, p: Partial<Win>) => update((d) => ({ ...d, windows: d.windows.map((w) => (w.convId === convId ? { ...w, ...p } : w)) }));
  const focusWin = (convId: string) => { setSelectedId(convId); focusWinRaw(convId); };
  const focusWinRaw = (convId: string) => update((d) => {
    const top = Math.max(0, ...d.windows.map((w) => w.z));
    const cur = d.windows.find((w) => w.convId === convId);
    if (!cur || cur.z === top) return d;
    return { ...d, windows: d.windows.map((w) => (w.convId === convId ? { ...w, z: top + 1 } : w)) };
  });
  const closeWin = (convId: string) => update((d) => ({ ...d, windows: d.windows.filter((w) => w.convId !== convId) }));

  const newConv = (pos?: { x: number; y: number }) => {
    if (!data || !pid) return;
    const r = stage.current!.getBoundingClientRect();
    const p = pos || rf.screenToFlowPosition({ x: r.left + r.width * 0.4 + (Math.random() * 80 - 40), y: r.top + r.height * 0.45 + (Math.random() * 80 - 40) });
    const used = convs.map((c) => c.color);
    const color = COLORS.find((c) => !used.includes(c)) || COLORS[convs.length % COLORS.length];
    const c: Conv = { id: uid(), projectId: pid, title: defaultTitle(), color, x: Math.round(p.x - 60), y: Math.round(p.y - 60), createdAt: now(), updatedAt: now(), messages: [] };
    update((d) => ({ ...d, convs: [...d.convs, c] }));
    setTimeout(() => openWin(c.id), 0);
  };

  const ask = async (conv: Conv, msgs: Conv['messages'], allConvs?: Conv[]) => {
    const aid = uid();
    const history = toApiMessages(msgs);
    const lastUserMsg = [...msgs].reverse().find((m) => m.role === 'user');
    const lastUser = lastUserMsg?.text || (lastUserMsg?.attachments?.map((a) => a.name).join(', ') ?? '');
    const pool = allConvs || dataRef.current!.convs;
    patchConv(conv.id, (c) => ({ ...c, updatedAt: now(), messages: [...msgs, { id: aid, role: 'assistant', text: '', at: now(), streaming: true }] }));
    // Başka dallardan ilgili parçalar
    let related: RelPart[] = [];
    if (dataRef.current?.awareness !== false && lastUser) {
      const cands = relatedCandidates(pool, conv, lastUser, Object.fromEntries((dataRef.current?.projects || []).map((p) => [p.id, p.name])), dataRef.current?.awarenessAll !== false);
      if (cands.length) {
        const pr = settings?.hasKey ? await api.pick({ title: conv.title, query: lastUser, items: cands.map((c) => ({ i: c.i, title: c.title, snippet: c.snippet })) }) : null;
        const picked = pr ? pr.ids : null;
        if (pr?.cost) patchConv(conv.id, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === aid ? { ...m, cost: { ...(m.cost || {}), aux: pr.cost! } as any } : m)) }));
        const chosen = picked ? cands.filter((c) => picked.includes(c.i)) : cands.filter((c) => c.score >= 3).slice(0, 4);
        related = chosen.map((c) => ({ convId: c.convId, title: c.title, text: c.text }));
      }
    }
    if (cancelled.current.has(aid)) return; // ilgili parçalar aranırken durduruldu
    const ctx = buildContext(project?.name || '', conv, pool, lastUser, related);
    if (related.length) patchConv(conv.id, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === aid ? { ...m, related: groupRelated(related) } : m)) }));
    api.send({ id: aid, system: ctx.system, relSystem: ctx.relSystem || undefined, messages: history, demoText: ctx.demo, contextFiles: ctx.contextFiles });
  };
  const send = (conv: Conv, text: string, atts: Att[] = []) => {
    const msgs = [...conv.messages, { id: uid(), role: 'user' as const, text, at: now(), ...(atts.length ? { attachments: atts } : {}) }];
    if (!text && atts.length && isDefaultTitle(conv.title)) { const t = atts[0].name.slice(0, 40); patchConv(conv.id, (c) => ({ ...c, title: t })); conv = { ...conv, title: t }; }
    else if (isDefaultTitle(conv.title)) { const t = text.replace(/\s+/g, ' ').slice(0, 40).trim(); patchConv(conv.id, (c) => ({ ...c, title: t.length < text.trim().length ? t + '…' : t, autoTitle: true })); conv = { ...conv, title: t, autoTitle: true }; }
    ask(conv, msgs);
  };
  const retry = (conv: Conv) => { const msgs = conv.messages.filter((m, i) => !(i === conv.messages.length - 1 && m.role === 'assistant')); ask(conv, msgs); };
  // Yapay zekânın istediği silmeyi kullanıcı onaylarsa uygular
  const confirmDelete = (msgId: string, yes: boolean) => update((d) => {
    const host = d.convs.find((c) => c.messages.some((m) => m.id === msgId)); if (!host) return d;
    const msg = host.messages.find((m) => m.id === msgId)!; const list = msg.pendingDelete || [];
    let convs2 = d.convs; const gone = new Set<string>(); const done: string[] = [];
    if (yes) for (const p of list) {
      const t = convs2.find((k) => k.id === p.convId); if (!t) continue;
      const ids = [t.id, ...(p.withBranches ? descendants(convs2, t.id).map((k) => k.id) : [])];
      ids.forEach((x) => gone.add(x));
      convs2 = convs2.filter((k) => !ids.includes(k.id)).map((k) => (k.parentId === t.id ? { ...k, parentId: t.parentId || null, branchMsgId: null } : k)).map((k) => (k.mergedFrom?.some((x) => ids.includes(x)) ? { ...k, mergedFrom: k.mergedFrom.filter((x) => !ids.includes(x)) } : k));
      done.push(L(`“${p.title}” silindi${p.n ? ` (${p.n} alt dalıyla)` : ''}`, `“${p.title}” deleted${p.n ? ` (with ${p.n} branches)` : ''}`));
    }
    convs2 = convs2.map((c) => (c.id === host.id ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, pendingDelete: undefined, changed: [...(m.changed || []), ...(yes ? done : [L('Silme iptal edildi', 'Deletion cancelled')])] } : m)) } : c));
    return { ...d, convs: convs2, windows: d.windows.filter((w) => !gone.has(w.convId)) };
  });
  // ---- Kısa ad ve özet ----
  const transcript = (c: Conv) => c.messages.filter((m) => !m.streaming && m.text).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n\n');
  const makeBrief = async (convId: string, rename: boolean) => {
    const c = dataRef.current?.convs.find((k) => k.id === convId); if (!c || !c.messages.length) return;
    let r = settings?.hasKey ? await api.brief({ title: c.title, text: transcript(c) }) : null;
    if (!r) { const u = c.messages.find((m) => m.role === 'user'); r = { title: (u?.text || c.title).replace(/[*#`>_\[\]]/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ').replace(/[,.;:!?…]+$/, ''), summary: summaryOf(c) }; }
    patchConv(convId, (k) => ({ ...k, brief: r!.summary || k.brief, briefAt: k.messages.length, ...(rename && r!.title ? { title: r!.title, autoTitle: false } : {}) }));
  };
  // Cevaptan sonra: ad ilk mesajdan geldiyse kısaltılır; uzun konuşmalarda özet ara ara yenilenir
  const autoBrief = (msgId: string) => {
    const c = dataRef.current?.convs.find((k) => k.messages.some((m) => m.id === msgId)); if (!c) return;
    if (c.autoTitle && c.messages.length >= 2) makeBrief(c.id, true);
    else if (c.messages.length >= 6 && c.messages.length - (c.briefAt || 0) >= 8) makeBrief(c.id, false);
  };
  const [briefing, setBriefing] = useState<{ done: number; total: number } | null>(null);
  const briefAll = async () => {
    const d = dataRef.current; if (!d) return;
    const list = d.convs.filter((c) => c.projectId === d.activeProjectId && c.messages.length && (c.title.length > 28 || c.autoTitle || !c.brief));
    setBriefing({ done: 0, total: list.length });
    for (let i = 0; i < list.length; i++) { await makeBrief(list[i].id, list[i].title.length > 28 || !!list[i].autoTitle); setBriefing({ done: i + 1, total: list.length }); }
    setTimeout(() => setBriefing(null), 2500);
  };
  // ---- Uzun konuşmayı konulara göre dallara ayırma ----
  const planSplit = async (conv: Conv) => {
    const msgs = conv.messages.filter((m) => !m.streaming && (m.text.trim() || m.attachments?.length));
    let segs: Segment[] = [];
    if (settings?.hasKey) { const r = await api.split({ title: conv.title, items: msgs.map((m, k) => ({ i: k + 1, role: m.role, text: m.text })) }); if (r) segs = cleanSegments(r, msgs.length); }
    if (!segs.length) segs = naiveSegments(msgs);
    return { msgs, segs };
  };
  const applySplit = (convId: string, msgs: Msg[], segs: Segment[]) => {
    update((d) => {
      const parent = d.convs.find((k) => k.id === convId); if (!parent) return d;
      let all = d.convs.slice();
      const used = all.filter((k) => !k.parentId && k.projectId === parent.projectId).map((k) => k.color);
      segs.forEach((s, n) => {
        const part = msgs.slice(s.from - 1, s.to).map((m) => ({ ...m, id: uid(), streaming: false, suggest: undefined, created: undefined, changed: undefined }));
        if (!part.length) return;
        const color = !parent.parentId ? (COLORS.find((x) => !used.includes(x) && x !== parent.color && !all.some((k) => k.parentId === parent.id && k.color === x)) || COLORS[n % COLORS.length]) : parent.color;
        const spot = freeSpot(parent, all.filter((k) => k.projectId === parent.projectId), n);
        // Dal, uzun asıl konuşmanın tamamını bağlam olarak taşımasın diye üst konuşma kapalı başlar
        all.push({ id: uid(), projectId: parent.projectId, title: s.title.trim(), color, ...spot, createdAt: part[0].at || now(), updatedAt: now(), messages: part, parentId: parent.id, branchMsgId: msgs[s.to - 1]?.id || null, excluded: [parent.id] });
      });
      return { ...d, convs: all, mapCollapsed: { ...(d.mapCollapsed || {}), [parent.projectId]: (d.mapCollapsed?.[parent.projectId] || []).filter((x) => x !== parent.id) } };
    });
  };
  // claude.ai'den gelen konuşmaları baloncuk olarak ekler
  const doImport = async (list: ImportConv[], toNew: boolean, autoSplit = false) => {
    const d = dataRef.current;
    if (!list.length || !d) return;
    let projectId = d.activeProjectId; let newProject: { id: string; name: string } | null = null;
    if (toNew) { newProject = { id: uid(), name: L('İçe aktarılanlar', 'Imported') }; projectId = newProject.id; }
    const existing = d.convs.filter((c) => c.projectId === projectId);
    const baseY = existing.length ? Math.max(...existing.map((c) => c.y)) + 320 : 120;
    const baseX = existing.length ? Math.min(...existing.map((c) => c.x)) : 120;
    // Bölünecek konuşmaların dalları sığsın diye aralar daha geniş
    const gap = autoSplit ? 700 : 260;
    const cols = Math.max(1, Math.ceil(Math.sqrt(list.length)));
    const made: Conv[] = list.map((ic, i) => ({ id: uid(), projectId, title: ic.title.slice(0, 60), color: COLORS[i % COLORS.length], x: baseX + (i % cols) * gap, y: baseY + Math.floor(i / cols) * gap,
      createdAt: ic.created, updatedAt: ic.updated, messages: ic.messages.map((m) => ({ id: uid(), role: m.role, text: m.text, at: m.at })), parentId: null, branchMsgId: null, excluded: [] }));
    update((x) => ({ ...x, projects: newProject ? [...x.projects, newProject] : x.projects, activeProjectId: projectId, convs: [...x.convs, ...made] }));
    setTimeout(() => rf.fitView({ padding: 0.3, maxZoom: 1.1, duration: 500 }), 120);
    // İçe aktarılanlara özet; uzun adlar kısaltılır
    (async () => { await new Promise((r) => setTimeout(r, 200)); for (const c of made) await makeBrief(c.id, c.title.length > 28); })();
    if (!autoSplit) return;
    for (const c of made) {
      if (c.messages.length < 8) continue;
      const { msgs, segs } = await planSplit(c);
      if (segs.length >= 2) applySplit(c.id, msgs, segs);
    }
    setTimeout(() => rf.fitView({ padding: 0.25, maxZoom: 1.1, duration: 500 }), 150);
  };
  // Mesaj düzenleme: kullanıcı mesajıysa sonrası silinip cevap yeniden istenir; yapay zekâ mesajıysa sadece metin değişir
  const editMsg = (conv: Conv, msgId: string, text: string) => {
    const i = conv.messages.findIndex((m) => m.id === msgId); if (i < 0) return;
    const m = conv.messages[i];
    if (m.role === 'assistant') { patchConv(conv.id, (c) => ({ ...c, messages: c.messages.map((x) => (x.id === msgId ? { ...x, text } : x)) })); return; }
    if (conv.messages.some((x) => x.streaming)) return;
    const removed = new Set(conv.messages.slice(i + 1).map((x) => x.id));
    // Silinen mesajlardan açılmış dallar düzenlenen mesaja bağlanır
    update((d) => ({ ...d, convs: d.convs.map((k) => (k.parentId === conv.id && k.branchMsgId && removed.has(k.branchMsgId) ? { ...k, branchMsgId: msgId } : k)) }));
    ask(conv, [...conv.messages.slice(0, i), { ...m, text, at: now() }]);
  };
  const stop = (conv: Conv) => {
    const ids = conv.messages.filter((m) => m.streaming).map((m) => m.id);
    ids.forEach((id) => { cancelled.current.add(id); api.stop(id); });
    patchConv(conv.id, (c) => ({ ...c, messages: c.messages.map((m) => (ids.includes(m.id) && !m.text ? { ...m, streaming: false, error: L('Durduruldu.', 'Stopped.') } : m)) }));
  };
  const merge = (name: string, firstMsg: string) => {
    if (!data || !pid) return;
    const srcs = multi.map((id) => data.convs.find((c) => c.id === id)).filter(Boolean) as Conv[];
    if (srcs.length < 2) return;
    const x = Math.round(srcs.reduce((a, c) => a + c.x, 0) / srcs.length), y = Math.round(Math.max(...srcs.map((c) => c.y)) + 200);
    const c: Conv = { id: uid(), projectId: pid, title: name, color: '#6A4C93', x, y, createdAt: now(), updatedAt: now(), messages: [], parentId: null, branchMsgId: null, excluded: [], mergedFrom: srcs.map((s) => s.id) };
    update((d) => ({ ...d, convs: [...d.convs, c] }));
    setMulti([]);
    setTimeout(() => { openWin(c.id); if (firstMsg.trim()) { const msgs = [{ id: uid(), role: 'user' as const, text: firstMsg.trim(), at: now() }]; ask(c, msgs, [...dataRef.current!.convs.filter((k) => k.id !== c.id), c]); } }, 0);
  };

  const branch = (parentId: string, msgId: string | null, title: string) => {
    if (!data || !pid) return;
    const parent = data.convs.find((c) => c.id === parentId)!;
    const sibs = data.convs.filter((c) => c.parentId === parentId).length;
    const isRoot = !parent.parentId;
    const used = convs.filter((c) => !c.parentId).map((c) => c.color);
    const color = isRoot ? (COLORS.find((c) => !used.includes(c) && c !== parent.color) || COLORS[sibs % COLORS.length]) : parent.color;
    const spot = freeSpot(parent, convs, sibs);
    const c: Conv = { id: uid(), projectId: pid, title, color, x: spot.x, y: spot.y, createdAt: now(), updatedAt: now(), messages: [], parentId, branchMsgId: msgId, excluded: [] };
    update((d) => ({ ...d, convs: [...d.convs, c], mapCollapsed: { ...(d.mapCollapsed || {}), [pid]: (d.mapCollapsed?.[pid] || []).filter((x) => x !== parentId) } }));
    setTimeout(() => openWin(c.id), 0);
  };
  // Yapay zekânın cevabındaki eylem bloğunu okur: dal açma, renk değiştirme, yeniden adlandırma
  const applyBranches = (msgId: string) => {
    let made = false;
    const asks: { convId: string; text: string }[] = [];
    update((d) => {
      const conv = d.convs.find((c) => c.messages.some((m) => m.id === msgId));
      const msg = conv?.messages.find((m) => m.id === msgId);
      if (!conv || !msg || msg.role !== 'assistant') return d;
      const { text, specs } = extractBranches(msg.text);
      if (text === msg.text) return d;
      const created: { convId: string; title: string }[] = [];
      const changed: string[] = [];
      let pendingDel: { convId: string; title: string; withBranches: boolean; n: number }[] | undefined;
      asks.length = 0;
      let convsNow: Conv[] = d.convs.slice();
      const newIds = new Set<string>();
      const low = (t: string) => t.toLocaleLowerCase('tr').trim();
      const inProject = () => convsNow.filter((k) => k.projectId === conv.projectId);
      // Hedef bulma: "Üst > Ad" biçimi desteklenir; aynı adlı birden çok konuşma varsa bu konuşmaya ağaçta en yakın olan seçilir
      const find = (t?: string) => {
        if (!t || ['this', 'current', 'bu', 'bu konuşma'].includes(low(t))) return convsNow.find((k) => k.id === conv.id);
        const ps = inProject();
        const closest = (list: Conv[]) => list.sort((a, b) => (newIds.has(b.id) ? 1 : 0) - (newIds.has(a.id) ? 1 : 0) || treeDistance(convsNow, conv.id, a.id) - treeDistance(convsNow, conv.id, b.id))[0];
        const parts = t.split(/\s*(?:>|\/|›|→)\s*/).filter(Boolean);
        if (parts.length > 1) {
          const name = low(parts[parts.length - 1]), parentName = low(parts[parts.length - 2]);
          const hit = ps.filter((k) => low(k.title) === name && k.parentId && low(ps.find((p) => p.id === k.parentId)?.title || '') === parentName);
          if (hit.length) return closest(hit);
        }
        const exact = ps.filter((k) => low(k.title) === low(t) && k.id !== conv.id);
        if (exact.length) return closest(exact);
        const part = ps.filter((k) => low(k.title).includes(low(t)) && k.id !== conv.id);
        return part.length ? closest(part) : undefined;
      };
      const patch = (id: string, fn: (c: Conv) => Conv) => { convsNow = convsNow.map((k) => (k.id === id ? fn(k) : k)); };
      // 1) Dallar: önce üst dalı hazır olanlar (iç içe için birkaç tur)
      let rest = specs.filter((sp) => sp.type === 'branch');
      for (let round = 0; round < 4 && rest.length; round++) {
        const next: BranchSpec[] = [];
        for (const sp of rest) {
          const par = sp.parent && low(sp.parent) !== low(conv.title) ? find(sp.parent) : convsNow.find((k) => k.id === conv.id);
          if (!par && round < 3) { next.push(sp); continue; }
          const parent = par || convsNow.find((k) => k.id === conv.id)!;
          const sibs = convsNow.filter((k) => k.parentId === parent.id).length;
          const used = inProject().filter((k) => !k.parentId).map((k) => k.color);
          const color = toColor(sp.color) || (!parent.parentId ? (COLORS.find((x) => !used.includes(x) && x !== parent.color) || COLORS[sibs % COLORS.length]) : parent.color);
          const spot = freeSpot(parent, inProject(), sibs);
          const noteMsg = sp.note && sp.note.trim() ? [{ id: uid(), role: 'assistant' as const, text: sp.note.trim(), at: now() }] : [];
          const c: Conv = { id: uid(), projectId: conv.projectId, title: sp.title!, color, ...spot, createdAt: now(), updatedAt: now(), messages: noteMsg, parentId: parent.id, branchMsgId: parent.id === conv.id ? msgId : null, excluded: [] };
          convsNow.push(c); newIds.add(c.id); created.push({ convId: c.id, title: c.title });
        }
        rest = next;
      }
      // 2) Renk ve ad değişiklikleri
      for (const sp of specs) {
        if (sp.type === 'color') {
          const t = find(sp.target); const col = toColor(sp.color);
          if (!t || !col) continue;
          const ids = [t.id, ...(sp.withBranches ? descendants(convsNow, t.id).map((k) => k.id) : [])];
          ids.forEach((id) => patch(id, (k) => ({ ...k, color: col })));
          changed.push(L(`${t.title}: renk değişti`, `${t.title}: color changed`));
        } else if (sp.type === 'delete') {
          const t = find(sp.target); if (!t || t.id === conv.id || contextChain(convsNow, conv).some((k) => k.id === t.id)) continue;
          (pendingDel ||= []).push({ convId: t.id, title: labelFor(convsNow, t), withBranches: !!sp.withBranches, n: sp.withBranches ? descendants(convsNow, t.id).length : 0 });
        } else if (sp.type === 'merge') {
          const t = find(sp.target); if (!t) continue;
          const srcs = (sp.sources || []).map((x) => find(x)).filter((k): k is Conv => !!k && k.id !== t.id);
          if (!srcs.length) continue;
          patch(t.id, (k) => ({ ...k, mergedFrom: [...new Set([...(k.mergedFrom || []), ...srcs.map((x) => x.id)])] }));
          changed.push(L(`${srcs.map((x) => `“${labelFor(convsNow, x)}”`).join(', ')} → “${labelFor(convsNow, t)}” ile birleştirildi`, `${srcs.map((x) => `“${labelFor(convsNow, x)}”`).join(', ')} merged into “${labelFor(convsNow, t)}”`));
        } else if (sp.type === 'move') {
          const t = find(sp.target); if (!t) continue;
          const toRoot = ['none', 'root', 'yok', 'kök', 'top'].includes(low(sp.parent || ''));
          const np = toRoot ? null : find(sp.parent);
          if (!toRoot && (!np || np.id === t.id || descendants(convsNow, t.id).some((k) => k.id === np.id))) continue;
          if ((np ? np.id : null) === (t.parentId || null)) continue;
          patch(t.id, (k) => ({ ...k, parentId: np ? np.id : null, branchMsgId: null }));
          changed.push(np ? L(`“${t.title}” → “${labelFor(convsNow, np)}” altına taşındı`, `“${t.title}” moved under “${labelFor(convsNow, np)}”`) : L(`“${t.title}” ana konuşma yapıldı`, `“${t.title}” is now top-level`));
        } else if (sp.type === 'note') {
          const t = find(sp.target); if (!t || t.id === conv.id) continue;
          patch(t.id, (k) => ({ ...k, updatedAt: now(), messages: [...k.messages, { id: uid(), role: 'assistant' as const, text: sp.text!.trim(), at: now() }] }));
          changed.push(L(`“${labelFor(convsNow, t)}” dalına yazıldı`, `written into “${labelFor(convsNow, t)}”`));
        } else if (sp.type === 'ask') {
          // Başka daldan gelen bir soruya verilen cevap yeni sorular açamaz (dallar arası döngü olmasın)
          const prevUser = [...conv.messages.slice(0, conv.messages.findIndex((x) => x.id === msgId))].reverse().find((x) => x.role === 'user');
          if (prevUser?.viaAsk) continue;
          const t = find(sp.target); if (!t || t.id === conv.id || asks.length >= 4 || t.messages.some((x) => x.streaming)) continue;
          asks.push({ convId: t.id, text: sp.text!.trim() });
          changed.push(L(`“${labelFor(convsNow, t)}” dalına soruldu`, `asked in “${labelFor(convsNow, t)}”`));
        } else if (sp.type === 'rename') {
          const t = find(sp.target); if (!t || !sp.title) continue;
          changed.push(L(`“${t.title}” → “${sp.title}”`, `“${t.title}” → “${sp.title}”`));
          patch(t.id, (k) => ({ ...k, title: sp.title! }));
        }
      }
      made = created.length > 0;
      const pidOf = conv.projectId;
      convsNow = convsNow.map((c) => (c.id === conv.id ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, text: text || m.text, created, changed, ...(pendingDel ? { pendingDelete: pendingDel } : {}) } : m)) } : c));
      return { ...d, convs: convsNow,
        mapCollapsed: { ...(d.mapCollapsed || {}), [pidOf]: (d.mapCollapsed?.[pidOf] || []).filter((x) => x !== conv.id && !newIds.has(x)) } };
    });
    // Başka dala gönderilen mesajlar: o dal kendi bağlamıyla cevaplar
    // update() sonraki çizimde çalışır; bu yüzden listeye kısa bir beklemeden sonra bakılır
    setTimeout(() => {
      for (const a of asks) {
        const t = dataRef.current?.convs.find((k) => k.id === a.convId); if (!t) continue;
        ask(t, [...t.messages, { id: uid(), role: 'user' as const, text: a.text, at: now(), viaAsk: true }]);
      }
    }, 60);
    return made || asks.length > 0;
  };
  const pickFromMap = (id: string, additive = false) => {
    if (additive || multi.length) { toggleMulti(id); return; }
    const c = data?.convs.find((x) => x.id === id); if (!c) return;
    const n = rf.getNode(id); const w = n?.measured?.width || 120;
    rf.setCenter(c.x + w / 2, c.y + w / 2, { zoom: Math.max(rf.getZoom(), 0.9), duration: 450 });
    openWin(id);
  };

  const renderWin = (w: Win) => {
    const c = convs.find((x) => x.id === w.convId)!;
    if (!data || !c) return null;
    // Bir sonraki mesajın bağlam büyüklüğü (tahmin): dahil üst konuşmalar + bu konuşma + sistem metni
    const inc = contextChain(data.convs, c).filter((a) => !(c.excluded || []).includes(a.id));
    const ctxTokens = Math.round((inc.reduce((t, a) => t + a.messages.reduce((s2, m) => s2 + m.text.length, 0), 0) + c.messages.reduce((t, m) => t + m.text.length, 0)) / 3.5) + 900;
    const priceModel = settings?.hasKey && settings.provider === 'anthropic' && PRICES[settings.model] ? settings.model : undefined;
    return <ChatWindow key={w.convId} conv={c} win={w} demo={!settings?.hasKey} ctxTokens={ctxTokens} priceModel={priceModel}

            onPatch={(p) => patchWin(w.convId, p)} onFocus={() => focusWin(w.convId)} onClose={() => closeWin(w.convId)}
            onSend={(t, atts) => send(c, t, atts)} onStop={() => stop(c)} onRetry={() => retry(c)} onEdit={(id, t) => editMsg(c, id, t)}
            onRename={(t) => patchConv(c.id, (x) => ({ ...x, title: t }))} onColor={(col) => patchConv(c.id, (x) => ({ ...x, color: col }))}
            onDelete={() => setDialog({ kind: 'deleteConv', id: c.id })}
            chain={contextChain(data.convs, c)} childCount={descendants(data.convs, c.id).length}
            onStartMerge={() => setPickMerge(c.id)} onBrief={() => makeBrief(c.id, true)} onConfirmDelete={confirmDelete} onSplit={() => setSplitting(c.id)}
            mergedFrom={(c.mergedFrom || []).map((id) => data.convs.find((k) => k.id === id)?.title).filter(Boolean) as string[]}
            branchFrom={(() => { const p = c.parentId && data.convs.find((x) => x.id === c.parentId); if (!p) return null; const m = p.messages.find((x) => x.id === c.branchMsgId); return { title: p.title, text: m?.text || '' }; })()}
            onToggleExclude={(aid) => patchConv(c.id, (x) => { const ex = x.excluded || []; return { ...x, excluded: ex.includes(aid) ? ex.filter((k) => k !== aid) : [...ex, aid] }; })}
            onBranch={(msgId, text) => setDialog({ kind: 'branch', id: c.id, msgId, text })} onOpenConv={pickFromMap} 
            pinned={w.pin === 'canvas'} zoom={zoom} onTogglePin={() => togglePin(w.convId)}
            onExport={() => api.exportSave(c.title, exportConversation(project!.name, c, data!.convs))}
            onAcceptSuggest={(msgId, title) => { patchConv(c.id, (x) => ({ ...x, messages: x.messages.map((m) => (m.suggest ? { ...m, suggest: { ...m.suggest, dismissed: true } } : m)) })); branch(c.id, msgId, title); }}
            onDismissSuggest={(msgId) => patchConv(c.id, (x) => ({ ...x, messages: x.messages.map((m) => (m.id === msgId && m.suggest ? { ...m, suggest: { ...m.suggest, dismissed: true } } : m)) }))} />;
  };
  setLang(settings?.lang === 'tr' ? 'tr' : 'en');
  if (!data || !project) return <div className="loading">{L('Humanoid açılıyor…', 'Opening Humanoid…')}</div>;
  const visibleWins = wins.filter((w) => !w.minimized);
  const minimized = wins.filter((w) => w.minimized);
  const dlgConv = dialog?.kind === 'deleteConv' ? data.convs.find((c) => c.id === dialog.id) : undefined;
  const dlgKids = dlgConv ? descendants(data.convs, dlgConv.id) : [];
  const collapsed = data.mapCollapsed?.[pid!] || [];

  return (
    <div className="app" key={getLang()}>
      {!hideUpdate && <UpdateBar u={updates} onLater={() => setHideUpdate(true)} />}
      <div className="topbar">
        <div className="brand">Humanoid</div>
        <label className="sr" htmlFor="proj">{L('Proje', 'Project')}</label>
        <select id="proj" className="proj" value={pid} onChange={(e) => { if (e.target.value === '__new') setDialog({ kind: 'newProject' }); else if (e.target.value === '__import') setImporting(true); else if (e.target.value === '__brief') briefAll(); else switchProject(e.target.value); }}>
          {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          <option value="__new">{L('＋ Yeni proje…', '＋ New project…')}</option>
          <option value="__import">{L('⤓ Claude / ChatGPT’den içe aktar…', '⤓ Import from Claude / ChatGPT…')}</option>
          <option value="__brief">{L('✎ Uzun adları kısalt ve özet çıkar', '✎ Shorten long names and add summaries')}</option>
        </select>
        <button onClick={() => setDialog({ kind: 'renameProject' })}>{L('Yeniden adlandır', 'Rename')}</button>
        {data.projects.length > 1 && <button onClick={() => setDialog({ kind: 'deleteProject' })}>{L('Projeyi sil', 'Delete project')}</button>}
        <div style={{ flex: 1 }} />
        <button className="theme-btn" aria-label={dark ? L('Aydınlık moda geç', 'Switch to light mode') : L('Karanlık moda geç', 'Switch to dark mode')} title={dark ? L('Aydınlık moda geç', 'Switch to light mode') : L('Karanlık moda geç', 'Switch to dark mode')} onClick={() => update((d) => ({ ...d, theme: dark ? 'light' : 'dark' }))}>
          {dark ? <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
            : <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>}
        </button>
        {settings && !settings.hasKey && <span className="badge" title={L('API anahtarı girilmedi; cevaplar sahte ve ücretsiz', 'No API key yet; replies are fake and free')}>{L('Deneme modu', 'Demo mode')}</span>}
        {settings?.hasKey && settings.provider === 'anthropic' && <WalletChip s={settings} rep={report.rep} onClick={() => setShowSpend(true)} />}
        <BellButton badge={unseen(data.seenVersion).length > 0} onClick={() => setShowNews(true)} />
        <button className="settings-btn" onClick={() => setShowSettings(true)}>{L('Ayarlar', 'Settings')}</button>
      </div>

      <div className="body">
      <div className={'stage' + (arranging ? ' arranging' : '') + (warp ? ' warping' : '') + (zoom < 0.55 ? ' z-far' : zoom > 1.35 ? ' z-near' : '')} style={{ ['--iz' as any]: String(Math.min(3, 1 / zoom)) }} ref={stage} onDoubleClick={(e) => { if ((e.target as HTMLElement).classList.contains('react-flow__pane')) newConv(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })); }}>
        <ThoughtPool projects={data.projects} convs={data.convs} activeId={pid!} warp={warp} onWarpDone={() => setWarp(null)} />
        <ReactFlow nodes={rfNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange} nodesConnectable={false} elementsSelectable={false} forceColorMode={dark ? 'dark' : 'light'}
          onNodeClick={(e, n) => { if (e.ctrlKey || e.shiftKey || e.metaKey || multi.length) { toggleMulti(n.id); } else openWin(n.id); }}
          onNodeDragStop={(_e, n) => patchConv(n.id, (c) => ({ ...c, x: Math.round(n.position.x), y: Math.round(n.position.y) }))}
          onMove={(_e, v) => setZoom(v.zoom)}
          onMoveEnd={(_e, v) => update((d) => ({ ...d, viewports: { ...d.viewports, [d.activeProjectId]: v } }))}
          onPaneClick={() => setMulti([])}
          zoomOnDoubleClick={false} minZoom={0.15} maxZoom={2.5} proOptions={{ hideAttribution: true }} deleteKeyCode={null}>
          <ViewportPortal>{visibleWins.filter((w) => w.pin === 'canvas').map((w) => renderWin(w))}</ViewportPortal>
        </ReactFlow>

        {!convs.length && (
          <div className="empty"><h1>{project.name}</h1><p>{L('Boş bir yere çift tıkla ya da aşağıdaki düğmeye bas.', 'Double-click an empty spot or press the button below.')}<br />{L('Her baloncuk ayrı bir konuşma.', 'Each bubble is a separate conversation.')}</p></div>
        )}

        {multi.length > 0 && (
          <div className="multibar" role="status">
            {multi.length === 1 ? <span>{L('Birleştirmek için bir konuşma daha seç', 'Select one more conversation to merge')} <span className="muted">{L('(tıkla)', '(click)')}</span></span>
              : <span><b>{multi.length} {L('konuşma', 'conversations')}</b> {L('seçildi:', 'selected:')} {multi.map((id) => data.convs.find((c) => c.id === id)?.title).join(' + ')}</span>}
            <button className="primary" disabled={multi.length < 2} onClick={() => setMerging(true)}>{L('Birleştir', 'Merge')}</button>
            <button onClick={() => setMulti([])}>{L('Vazgeç', 'Cancel')}</button>
          </div>
        )}
        {visibleWins.filter((w) => w.pin !== 'canvas').map((w) => renderWin(w))}


      {data.mapOpen ? (
          <MindMap projectName={project.name} convs={convs} selectedId={selectedId} collapsed={collapsed} multi={multi}
            onToggle={(id) => update((d) => { const cur = d.mapCollapsed?.[pid!] || []; return { ...d, mapCollapsed: { ...(d.mapCollapsed || {}), [pid!]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } }; })}
            onSetCollapsed={(ids) => update((d) => ({ ...d, mapCollapsed: { ...(d.mapCollapsed || {}), [pid!]: ids } }))}
            onPick={pickFromMap} onHide={() => update((d) => ({ ...d, mapOpen: false }))}
            box={data.mapBox || { x: 16, y: 16, w: Math.min(data.mapWidth || 520, 620), h: Math.max(320, (stage.current?.clientHeight || 760) - 110) }} onBox={(b) => update((d) => ({ ...d, mapBox: b }))}
            offsets={data.mapOffsets?.[pid!] || {}}
            onMoveNode={(id, dx, dy) => update((d) => ({ ...d, mapOffsets: { ...(d.mapOffsets || {}), [pid!]: { ...(d.mapOffsets?.[pid!] || {}), [id]: { dx, dy } } } }))}
            onResetLayout={() => update((d) => ({ ...d, mapOffsets: { ...(d.mapOffsets || {}), [pid!]: {} } }))}
            onReparent={(id, np) => setDialog({ kind: 'reparent', id, msgId: np })}
            order={data.mapOrder?.[pid!]} onArrange={() => update((d) => ({ ...d, mapOffsets: { ...(d.mapOffsets || {}), [pid!]: {} }, mapOrder: { ...(d.mapOrder || {}), [pid!]: arrangeMapOrder(d.convs.filter((c) => c.projectId === pid)) } }))}
            hideMerges={!!data.mapHideMerges} onToggleMerges={() => update((d) => ({ ...d, mapHideMerges: !d.mapHideMerges }))} />
        ) : (
          <div className="map-open"><button className="rail-btn" aria-label={L("Zihin haritasını aç", "Open mind map")} title={L("Zihin haritasını aç", "Open mind map")} onClick={() => update((d) => ({ ...d, mapOpen: true }))}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="2" y="8" width="6" height="6" rx="2" /><rect x="14" y="2" width="6" height="5" rx="2" /><rect x="14" y="15" width="6" height="5" rx="2" /><path d="M8 11 H11 V4.5 H14 M11 11 V17.5 H14" /></svg>
          </button></div>
        )}
        <button className="primary fab" onClick={() => newConv()}>{L('Yeni konuşma', 'New conversation')}</button>
        {minimized.length > 0 && (
          <div className="tray">{minimized.map((w) => { const c = convs.find((x) => x.id === w.convId)!; return <button key={w.convId} onClick={() => openWin(w.convId)}><span className="dot" style={{ background: paint(c.color) }} />{c.title}</button>; })}</div>
        )}
        {briefing && <div className="undo-bar" role="status" style={{ bottom: 124 }}><span className="spin" aria-hidden="true" /><span>{briefing.done < briefing.total ? L(`Adlar ve özetler hazırlanıyor… ${briefing.done}/${briefing.total}`, `Preparing names and summaries… ${briefing.done}/${briefing.total}`) : L(`${briefing.total} konuşma güncellendi.`, `${briefing.total} conversations updated.`)}</span></div>}
        {undoArrange && <div className="undo-bar" role="status"><span>{L('Baloncuklar düzenlendi.', 'Bubbles arranged.')}</span><button className="link" onClick={() => { const prev = undoArrange; setUndoArrange(null); moveAll(prev); }}>{L('Geri al', 'Undo')}</button></div>}
        <button className="arrange-btn" onClick={arrangeBubbles} title={L('Baloncukları dal yapısına göre otomatik yerleştir', 'Place the bubbles automatically by their branch structure')}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><circle cx="4.5" cy="5" r="2" /><circle cx="19.5" cy="5" r="2" /><circle cx="4.5" cy="19" r="2" /><circle cx="19.5" cy="19" r="2" /><path d="M9.8 10 6 6.4M14.2 10 18 6.4M9.8 14 6 17.6M14.2 14 18 17.6" /></svg>
          {L('Otomatik düzenle', 'Auto arrange')}
        </button>
        <div className="zoom">
          <button aria-label={L("Uzaklaş", "Zoom out")} onClick={() => rf.zoomOut()}>−</button>
          <button className="pct" aria-label={L("Hepsini göster", "Show all")} title={L("Hepsini göster", "Show all")} onClick={() => rf.fitView({ padding: 0.3, maxZoom: 1.2 })}>{pct(Math.round(zoom * 100))}</button>
          <button aria-label={L("Yakınlaş", "Zoom in")} onClick={() => rf.zoomIn()}>+</button>
        </div>
      </div>
      </div>

      {showNews && <WhatsNew seen={data.seenVersion} current={appVer} onClose={() => { setShowNews(false); markSeen(); }} onShow={(ids) => { setShowNews(false); markSeen(); setTour(ids); }} onTour={() => { setShowNews(false); markSeen(); setTour(FULL_TOUR); }} />}
      {tour && <Tour ids={tour} onPrep={onPrep} onClose={() => { setTour(null); markSeen({ tutorialDone: true }); }} />}
      {splitting && (() => { const sc = data.convs.find((k) => k.id === splitting); return sc ? <SplitDialog title={sc.title} plan={() => planSplit(sc)} onClose={() => setSplitting(null)} onApply={(m, s) => applySplit(sc.id, m, s)} /> : null; })()}
      {showSpend && settings && <SpendPanel s={settings} rep={report.rep} convs={data.convs} projects={data.projects} onChange={setSettings} onReload={report.reload} onOpenConv={(id) => { const c = data.convs.find((k) => k.id === id); if (c && c.projectId !== pid) switchProject(c.projectId); setTimeout(() => openWin(id), c && c.projectId !== pid ? 600 : 0); }} onClose={() => setShowSpend(false)} />}
      {importing && <ImportDialog projectName={project.name} onClose={() => setImporting(false)} onImport={(l, n, sp) => doImport(l, n, sp)} />}
      {showSettings && <Settings onImport={() => { setShowSettings(false); setImporting(true); }} onClose={() => setShowSettings(false)} onChange={setSettings} bubbleScale={data.bubbleScale || 1} onBubbleScale={(v) => update((d) => ({ ...d, bubbleScale: v }))} onResetSizes={() => update((d) => ({ ...d, convs: d.convs.map((c) => (c.projectId === d.activeProjectId && c.size ? { ...c, size: undefined } : c)) }))} awarenessAll={data.awarenessAll !== false} onAwarenessAll={(v) => update((d) => ({ ...d, awarenessAll: v }))} awareness={data.awareness !== false} onAwareness={(v) => update((d) => ({ ...d, awareness: v }))}
        theme={themePref} onTheme={(t) => update((d) => ({ ...d, theme: t }))}
        suggestions={data.suggestions !== false} onSuggestions={(v) => update((d) => ({ ...d, suggestions: v }))}
        onExportProject={() => api.exportSave(project.name, exportProject(project.name, convs))} projectName={project.name}
        updates={updates} autoUpdate={data.autoUpdate !== false} onAutoUpdate={(v) => update((d) => ({ ...d, autoUpdate: v }))} />}
      {pickMerge && (() => { const b = data.convs.find((k) => k.id === pickMerge); return b ? <MergePicker base={b} convs={convs} onClose={() => setPickMerge(null)} onPick={(ids) => { setPickMerge(null); setMulti([b.id, ...ids]); setMerging(true); }} /> : null; })()}
      {merging && <MergeDialog titles={multi.map((id) => data.convs.find((c) => c.id === id)?.title || '')} onClose={() => { setMerging(false); setMulti([]); }} onOk={(n, f) => { merge(n, f); setMerging(false); }} />}
      {dialog?.kind === 'newProject' && <Ask title={L('Yeni proje', 'New project')} label={L('Projenin adı', 'Project name')} initial="" okText={L('Oluştur', 'Create')} onClose={() => setDialog(null)}
        onOk={(name) => { const p = { id: uid(), name }; const from = data.activeProjectId; update((d) => ({ ...d, projects: [...d.projects, p], activeProjectId: p.id })); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setWarp({ from, to: p.id, t0: performance.now() }); }} />}
      {dialog?.kind === 'renameProject' && <Ask title={L('Projeyi yeniden adlandır', 'Rename project')} label={L('Yeni ad', 'New name')} initial={project.name} okText={L('Kaydet', 'Save')} onClose={() => setDialog(null)}
        onOk={(name) => update((d) => ({ ...d, projects: d.projects.map((p) => (p.id === pid ? { ...p, name } : p)) }))} />}
      {dialog?.kind === 'deleteProject' && <Confirm title={L('Projeyi sil', 'Delete project')} okText={L('Sil', 'Delete')} onClose={() => setDialog(null)}
        text={L(`“${project.name}” ve içindeki ${convs.length} konuşma silinecek. Bu geri alınamaz; istersen önce Ayarlar’dan yedek al.`, `“${project.name}” and its ${convs.length} conversations will be deleted. This can’t be undone; you can make a backup in Settings first.`)}
        onOk={() => update((d) => { const ids = d.convs.filter((c) => c.projectId === pid).map((c) => c.id); const rest = d.projects.filter((p) => p.id !== pid); return { ...d, projects: rest, activeProjectId: rest[0].id, convs: d.convs.filter((c) => c.projectId !== pid), windows: d.windows.filter((w) => !ids.includes(w.convId)) }; })} />}
      {dlgConv && <Confirm title={L('Konuşmayı sil', 'Delete conversation')} okText={L('Sil', 'Delete')} onClose={() => setDialog(null)}
        text={dlgKids.length ? L(`“${dlgConv.title}” ve altındaki ${dlgKids.length} dal (${dlgKids.map((k) => k.title).slice(0, 4).join(', ')}${dlgKids.length > 4 ? '…' : ''}) silinecek. Bu geri alınamaz.`, `“${dlgConv.title}” and its ${dlgKids.length} branches (${dlgKids.map((k) => k.title).slice(0, 4).join(', ')}${dlgKids.length > 4 ? '…' : ''}) will be deleted. This can’t be undone.`) : L(`“${dlgConv.title}” ve içindeki ${dlgConv.messages.length} mesaj silinecek. Bu geri alınamaz.`, `“${dlgConv.title}” and its ${dlgConv.messages.length} messages will be deleted. This can’t be undone.`)}
        onOk={() => { const gone = new Set([dlgConv.id, ...dlgKids.map((k) => k.id)]); update((d) => ({ ...d, convs: d.convs.filter((c) => !gone.has(c.id)), windows: d.windows.filter((w) => !gone.has(w.convId)) })); }} />}
      {dialog?.kind === 'reparent' && (() => {
        const c = data.convs.find((x) => x.id === dialog.id), np = data.convs.find((x) => x.id === dialog.msgId);
        if (!c || !np) return null;
        const bad = np.id === c.parentId ? 1 : descendants(data.convs, c.id).some((k) => k.id === np.id) ? 2 : 0;
        return bad ? <Confirm title={L('Dal taşınamıyor', 'Can’t move branch')} okText={L('Tamam', 'OK')} onClose={() => setDialog(null)} onOk={() => {}} text={bad === 1 ? L(`“${c.title}” zaten “${np.title}” konuşmasının altında.`, `“${c.title}” is already under “${np.title}”.`) : L(`“${c.title}”, kendi alt dallarından biri olan “${np.title}” altına taşınamaz.`, `“${c.title}” can’t be moved under “${np.title}”, which is one of its own branches.`)} />
          : <Confirm title={L('Dalı taşı', 'Move branch')} okText={L('Taşı', 'Move')} onClose={() => setDialog(null)}
            text={L(`“${c.title}” ${descendants(data.convs, c.id).length ? 've altındaki dallar ' : ''}“${np.title}” altına taşınacak. Bundan sonra bağlamını “${np.title}” ve onun üst konuşmalarından alacak; eski üst konuşmalarını artık görmeyecek.`, `“${c.title}”${descendants(data.convs, c.id).length ? ' and its branches' : ''} will move under “${np.title}”. From now on it takes its context from “${np.title}” and its parents, and no longer sees its old parents.`)}
            onOk={() => update((d) => ({ ...d, convs: d.convs.map((x) => (x.id === c.id ? { ...x, parentId: np.id, branchMsgId: null, excluded: [] } : x)), mapOffsets: { ...(d.mapOffsets || {}), [pid!]: Object.fromEntries(Object.entries(d.mapOffsets?.[pid!] || {}).filter(([k]) => k !== c.id)) }, mapCollapsed: { ...(d.mapCollapsed || {}), [pid!]: (d.mapCollapsed?.[pid!] || []).filter((k) => k !== np.id) } }))} />;
      })()}
      {dialog?.kind === 'branch' && <Ask title={L('Yeni dal', 'New branch')} label={L('Dalın adı', 'Branch name')} okText={L('Dalı aç', 'Create branch')} onClose={() => setDialog(null)}
        initial={(() => { const c = data.convs.find((x) => x.id === dialog.id); const m = c?.messages.find((x) => x.id === dialog.msgId); return m && m.role === 'user' ? m.text.replace(/[*#`>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 36) : L('Yeni dal', 'New branch'); })()}
        note={L(`Yeni dal, “${data.convs.find((c) => c.id === dialog.id)?.title}” ve üstündeki konuşmaların bütün mesajlarını görecek.`, `The new branch will see every message of “${data.convs.find((c) => c.id === dialog.id)?.title}” and the conversations above it.`)}
        onOk={(name) => branch(dialog.id!, dialog.msgId || null, name)} />}
    </div>
  );
}
export default function App() { return <ReactFlowProvider><Workspace /></ReactFlowProvider>; }
