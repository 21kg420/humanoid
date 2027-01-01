import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Conv, paint } from './model';
import { L, pct } from './i18n';
export type Box = { x: number; y: number; w: number; h: number };
type T = { id: string; title: string; color: string; kids: T[]; root?: boolean; merged?: boolean };
type Props = { projectName?: string; convs: Conv[]; selectedId: string | null; collapsed: string[];
  onToggle: (id: string) => void; onSetCollapsed: (ids: string[]) => void; onPick: (id: string, additive?: boolean) => void; onHide: () => void; box: Box; onBox: (b: Box) => void; multi: string[];
  offsets: Record<string, { dx: number; dy: number }>; onMoveNode: (id: string, dx: number, dy: number) => void; onResetLayout: () => void; onReparent: (id: string, newParent: string) => void; order?: Record<string, number>; onArrange: () => void; hideMerges?: boolean; onToggleMerges: () => void };
const ROW = 46, NH = 36, CH = 26, GAP = 22;
const short = (s: string) => (s.length > 30 ? s.slice(0, 29) + '…' : s);
let ctx2d: CanvasRenderingContext2D | null = null;
const FONT = '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
const tw = (s: string, root: boolean) => {
  ctx2d ||= document.createElement('canvas').getContext('2d');
  if (!ctx2d) return short(s).length * 8 + 32;
  ctx2d.font = `600 ${root ? 15.5 : 14}px ${FONT}`;
  return Math.ceil(ctx2d.measureText(short(s)).width) + 32;
};

export default function MindMap({ convs, selectedId, collapsed, onToggle, onSetCollapsed, onPick, onHide, box, onBox, multi, offsets, onMoveNode, onResetLayout, onReparent, order = {}, onArrange, hideMerges, onToggleMerges }: Props) {
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [dragging, setDragging] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const ids = new Set(convs.map((c) => c.id));
  // Birleşik konuşma, kaynaklarından en derindekinin altına yerleşir; diğer kaynaklardan kesik çizgi gelir.
  const byId = new Map(convs.map((c) => [c.id, c]));
  const depthMemo = new Map<string, number>();
  const depth = (c: Conv, guard = 0): number => {
    if (depthMemo.has(c.id)) return depthMemo.get(c.id)!;
    if (guard > 60) return 0;
    const p = c.parentId && byId.get(c.parentId);
    const pr = !p && primaryOf(c, guard);
    const d = p ? depth(p, guard + 1) + 1 : pr ? depth(byId.get(pr)!, guard + 1) + 1 : 0;
    depthMemo.set(c.id, d); return d;
  };
  function primaryOf(c: Conv, guard = 0): string | null {
    const srcs = (c.mergedFrom || []).filter((id) => byId.has(id) && id !== c.id);
    if (!srcs.length) return null;
    return srcs.reduce((best, id) => (depth(byId.get(id)!, guard + 1) > depth(byId.get(best)!, guard + 1) ? id : best), srcs[0]);
  }
  const holder = new Map<string, string>(); // birleşik konuşma -> altına konduğu kaynak
  convs.forEach((c) => { if (!c.parentId || !ids.has(c.parentId)) { const p = primaryOf(c); if (p) holder.set(c.id, p); } });
  const ord = (a: Conv, b: Conv) => (order[a.id] ?? 1e9) - (order[b.id] ?? 1e9) || a.createdAt.localeCompare(b.createdAt);
  const kidsOf = (id: string) => convs.filter((k) => (k.parentId === id && ids.has(id)) || holder.get(k.id) === id).sort(ord);
  const placed = new Set<string>();
  const make = (c: Conv): T => { placed.add(c.id); return { id: c.id, title: c.title, color: c.color, merged: !!c.mergedFrom?.length, kids: kidsOf(c.id).filter((k) => !placed.has(k.id)).map(make) }; };
  const roots = convs.filter((c) => (!c.parentId || !ids.has(c.parentId)) && !holder.has(c.id)).sort(ord).map(make);
  const body = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view); viewRef.current = view;
  const moved = useRef(false);
  const [anim, setAnim] = useState(false);
  const fitted = useRef(false);
  const col = new Set(collapsed);
  type L = T & { d: number; x: number; y: number; w: number; open: boolean };
  const vis: L[] = []; const maxw: number[] = []; let leaf = 0;
  const lay = (n: T, d: number): L => {
    const l: L = { ...n, d, x: 0, y: 0, w: tw(n.title, d === 0), open: n.kids.length > 0 && !col.has(n.id) };
    maxw[d] = Math.max(maxw[d] || 0, l.w); vis.push(l);
    if (l.open) { const ks = n.kids.map((k) => lay(k, d + 1)); l.y = (ks[0].y + ks[ks.length - 1].y) / 2; (l as any).ks = ks; }
    else { l.y = 30 + leaf * ROW; leaf++; }
    return l;
  };
  const rootLs = roots.map((t) => lay({ ...t, root: true }, 0));
  const cx = [20]; for (let d = 0; d < maxw.length; d++) cx[d + 1] = cx[d] + maxw[d] + 8 + CH + GAP;
  vis.forEach((n) => (n.x = cx[n.d]));
  // Elle taşınan kutucuklar: kendi kayması + üstlerinin kayması (alt dallar birlikte gelir)
  const offOf = (id: string) => { const o = offsets[id] || { dx: 0, dy: 0 }; return dragging && dragging.id === id ? { dx: o.dx + dragging.dx, dy: o.dy + dragging.dy } : o; };
  const shift = (n: L, ox: number, oy: number) => { const o = offOf(n.id); const tx = ox + o.dx, ty = oy + o.dy; n.x += tx; n.y += ty; ((n as any).ks as L[] | undefined)?.forEach((k) => shift(k, tx, ty)); };
  rootLs.forEach((n) => shift(n, 0, 0));
  let mw = 0, minX = Infinity, minY = Infinity, maxY = -Infinity; const edges: { d: string; c: string; dashed?: boolean }[] = [];
  vis.forEach((n) => {
    mw = Math.max(mw, n.x + n.w + (n.kids.length ? 8 + CH : 0) + 24);
    minX = Math.min(minX, n.x - 20); minY = Math.min(minY, n.y - NH / 2 - 12); maxY = Math.max(maxY, n.y + NH / 2 + 12);
    if (n.open) ((n as any).ks as L[]).forEach((k) => { const sx = n.x + n.w + 8 + CH, mx = (sx + k.x) / 2; edges.push({ d: `M ${sx} ${n.y} C ${mx} ${n.y}, ${mx} ${k.y}, ${k.x} ${k.y}`, c: k.merged ? n.color : k.color, dashed: k.merged }); });
  });
  // Birleşik konuşmaya diğer kaynaklarından gelen kesik çizgiler
  if (!hideMerges) vis.forEach((m) => {
    const c = byId.get(m.id); if (!c?.mergedFrom?.length) return;
    for (const sid of c.mergedFrom) {
      if (sid === holder.get(m.id)) continue;
      const s = vis.find((v) => v.id === sid); if (!s) continue;
      const sx = s.x + s.w + (s.kids.length ? 8 + CH : 4), ex = m.x, mx = (sx + ex) / 2;
      edges.push({ d: `M ${sx} ${s.y} C ${mx + 40} ${s.y}, ${mx - 40} ${m.y}, ${ex} ${m.y}`, c: s.color, dashed: true });
    }
  });
  if (!vis.length) { minX = 0; minY = 0; maxY = 0; }
  const mh = Math.max(30 + leaf * ROW, maxY);
  const bx = Math.min(0, minX), by = Math.min(0, minY), bw = mw - bx, bh = mh - by; // fit için gerçek sınırlar
  const hasOffsets = convs.some((c) => offsets[c.id] && (offsets[c.id].dx || offsets[c.id].dy));
  const clampK = (k: number) => Math.min(2.2, Math.max(0.25, k));
  const fit = (smooth = true, minK = 0.25) => {
    const el = body.current; if (!el) return;
    const W = el.clientWidth, H = el.clientHeight;
    const k = clampK(Math.max(minK, Math.min(1, (W - 24) / bw, (H - 24) / bh)));
    setAnim(smooth); setView({ k, x: (bw * k > W ? 12 : (W - bw * k) / 2) - bx * k, y: (bh * k > H ? 12 : (H - bh * k) / 2) - by * k });
  };
  const zoomBy = (f: number, cx?: number, cy?: number) => {
    const el = body.current; if (!el) return;
    const v = viewRef.current, k = clampK(v.k * f);
    const px = cx ?? el.clientWidth / 2, py = cy ?? el.clientHeight / 2;
    setView({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k });
  };
  // İlk açılışta ve proje değişince hepsini sığdır
  useLayoutEffect(() => { fitted.current = false; }, [convs.length === 0 ? 'e' : convs[0].projectId]);
  useLayoutEffect(() => { if (!fitted.current && body.current && convs.length) { fitted.current = true; fit(false, 0.85); } });
  // Tekerlek: imlecin olduğu yere doğru yakınlaş/uzaklaş
  useEffect(() => {
    const el = body.current; if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault(); setAnim(false);
      const r = el.getBoundingClientRect();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomBy(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  // Seçilen konu görünmüyorsa ona kaydır
  useEffect(() => {
    const el = body.current; const n = vis.find((v) => v.id === selectedId);
    if (!el || !n) return;
    const v = viewRef.current, W = el.clientWidth, H = el.clientHeight;
    const sx = v.x + n.x * v.k, sy = v.y + (n.y - NH / 2) * v.k, sw = n.w * v.k, sh = NH * v.k;
    if (sx >= 8 && sy >= 8 && sx + sw <= W - 8 && sy + sh <= H - 8) return;
    setAnim(true); setView({ k: v.k, x: W / 2 - (n.x + n.w / 2) * v.k, y: H / 2 - n.y * v.k });
  }, [selectedId]); // eslint-disable-line
  // Sürükleyerek gezin
  // Kutucuğu sürükle: bırakınca kayma kaydedilir
  const startNodeDrag = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.metaKey) return;
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, k = viewRef.current.k; moved.current = false; let started = false;
    // Bırakılan yerde başka bir kutucuk var mı? (sürüklenen kutucuğun altındakine bakılır)
    const under = (ev: PointerEvent) => { const el = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => (x as HTMLElement).dataset?.mmid && (x as HTMLElement).dataset.mmid !== id) as HTMLElement | undefined; return el?.dataset.mmid || null; };
    const mv = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / k, dy = (ev.clientY - sy) / k;
      if (!started && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      started = true; moved.current = true; setAnim(false); setDragging({ id, dx, dy }); setDropOn(under(ev));
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      const target = started ? under(ev) : null;
      if (target) onReparent(id, target);
      else if (started) { const o = offsets[id] || { dx: 0, dy: 0 }; onMoveNode(id, Math.round(o.dx + (ev.clientX - sx) / k), Math.round(o.dy + (ev.clientY - sy) / k)); }
      setDragging(null); setDropOn(null); setTimeout(() => (moved.current = false), 0);
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY, v0 = viewRef.current; moved.current = false;
    const el = body.current!; let captured = false;
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved.current && Math.hypot(dx, dy) < 4) return;
      if (!captured) { captured = true; moved.current = true; setAnim(false); el.classList.add('panning'); }
      setView({ k: v0.k, x: v0.x + dx, y: v0.y + dy });
    };
    const up = () => { el.classList.remove('panning'); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); setTimeout(() => (moved.current = false), 0); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  // Kutuyu başlıktan taşıma ve kenar/köşelerden boyutlandırma
  const boxDrag = (e: React.PointerEvent, mode: string) => {
    if (e.button !== 0) return;
    if (mode === 'move' && (e.target as HTMLElement).closest('button')) return;
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, st = { ...box };
    const stage = (e.currentTarget as HTMLElement).closest('.stage')!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (mode === 'move') { onBox({ ...st, x: Math.min(Math.max(st.x + dx, -st.w + 120), stage.width - 120), y: Math.min(Math.max(st.y + dy, 0), stage.height - 48) }); return; }
      let { x, y, w, h } = st;
      if (mode.includes('e')) w = Math.max(280, st.w + dx);
      if (mode.includes('s')) h = Math.max(240, st.h + dy);
      if (mode.includes('w')) { w = Math.max(280, st.w - dx); x = st.x + (st.w - w); }
      if (mode.includes('n')) { h = Math.max(240, st.h - dy); y = st.y + (st.h - h); if (y < 0) { h += y; y = 0; } }
      onBox({ x, y, w, h });
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const all: string[] = []; const walk = (n: T) => { if (n.kids.length) all.push(n.id); n.kids.forEach(walk); }; roots.forEach(walk);
  return (
    <aside className="mindmap floating" aria-label={L("Zihin haritası", "Mind map")} style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((m) => <div key={m} className={'rz rz-' + m} aria-hidden="true" onPointerDown={(e) => boxDrag(e, m)} />)}
      <div className="mm-head" onPointerDown={(e) => boxDrag(e, 'move')} title={L('Taşımak için başlıktan sürükle', 'Drag the header to move')}>
        <h2>{L('Zihin haritası', 'Mind map')}</h2>
        <button onClick={() => onSetCollapsed([])}>{L('Tümünü aç', 'Expand all')}</button>
        <button onClick={() => onSetCollapsed(all)}>{L('Tümünü kapat', 'Collapse all')}</button>
        <button onClick={() => { onArrange(); setTimeout(() => fit(), 60); }} title={L('Kutucukları düzenle: elle taşınanları yerine koyar, birleştirilen konuşmaları yan yana getirir, çizgi kesişmelerini azaltır', 'Tidy the boxes: puts moved ones back, brings merged conversations next to each other and reduces crossing lines')}>{L('Otomatik düzenle', 'Auto arrange')}</button>
        <button className={'icon' + (hideMerges ? '' : ' on')} aria-pressed={!hideMerges} onClick={onToggleMerges} title={hideMerges ? L('Birleştirme çizgilerini göster', 'Show merge lines') : L('Birleştirme çizgilerini gizle', 'Hide merge lines')} aria-label={L('Birleştirme çizgileri', 'Merge lines')}>⋈</button>
        <button className="icon" aria-label={L("Haritayı gizle", "Hide map")} title={L("Haritayı gizle", "Hide map")} onClick={onHide}>‹</button>
      </div>
      <div className="mm-body" ref={body} onPointerDown={onPointerDown} onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); } }}
        onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) zoomBy(1.4, e.clientX - body.current!.getBoundingClientRect().left, e.clientY - body.current!.getBoundingClientRect().top); }}>
        {!convs.length ? <p className="muted mm-empty">{L('Henüz konuşma yok. Kanvasta bir konuşma başlatınca burada görünecek.', 'No conversations yet. Start one on the canvas and it will show up here.')}</p> : (
          <div className={'mm-canvas' + (anim ? ' anim' : '')} style={{ width: mw, height: mh, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
            <svg width={mw} height={mh} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} aria-hidden="true">
              {edges.map((e, i) => <path key={i} d={e.d} style={{ stroke: paint(e.c) }} strokeWidth={2} fill="none" strokeDasharray={e.dashed ? '6 5' : undefined} />)}
            </svg>
            {vis.map((n) => (
              <div key={n.id}>
                <button data-mmid={n.id} onPointerDown={(e) => startNodeDrag(e, n.id)} className={'mm-node' + (dragging?.id === n.id ? ' dragging' : '') + (dropOn === n.id ? ' droptarget' : '') + (n.root ? ' root' : '') + (n.id === selectedId ? ' sel' : '') + (n.d === 1 ? ' d1' : '') + (multi.includes(n.id) ? ' multi' : '') + (n.merged ? ' merged' : '')} title={n.title}
                  style={{ left: n.x, top: n.y - NH / 2, width: n.w, height: NH, borderColor: paint(n.color), ['--c' as any]: paint(n.color) }}
                  onClick={(e) => onPick(n.id, e.ctrlKey || e.shiftKey || e.metaKey)}>{n.merged ? '⋈ ' : ''}{short(n.title)}</button>
                {n.kids.length > 0 && (
                  <button className="mm-chev" aria-label={(n.open ? L('Kapat: ', 'Collapse: ') : L('Aç: ', 'Expand: ')) + n.title} aria-expanded={n.open}
                    style={{ left: n.x + n.w + 8, top: n.y - CH / 2, borderColor: paint(n.color) }} onClick={() => onToggle(n.id)}>
                    {n.open ? '‹' : '›'}{!n.open && <span className="mm-count">{n.kids.length}</span>}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {convs.length > 0 && (
        <div className="mm-zoom">
          <button aria-label={L("Uzaklaş", "Zoom out")} onClick={() => { setAnim(true); zoomBy(1 / 1.25); }}>−</button>
          <button className="pct" title={L("Hepsini sığdır", "Fit all")} aria-label={L("Hepsini sığdır", "Fit all")} onClick={() => fit()}>{pct(Math.round(view.k * 100))}</button>
          <button aria-label={L("Yakınlaş", "Zoom in")} onClick={() => { setAnim(true); zoomBy(1.25); }}>+</button>
        </div>
      )}
    </aside>
  );
}
