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
  // Birleşik konuşmalar ağacın içine değil, kaynaklarının ÖNÜNE (sağına) yerleşir: kaynaklarının ortasında,
  // onlardan bir sütun ileride. Böylece birleştirme çizgileri kısa kalır ve birbirinin üstünden geçmez.
  const byId = new Map(convs.map((c) => [c.id, c]));
  const srcOf = (c: Conv) => (c.mergedFrom || []).filter((id) => byId.has(id) && id !== c.id);
  const floating = new Set(convs.filter((c) => srcOf(c).length).map((c) => c.id));
  const ord = (a: Conv, b: Conv) => (order[a.id] ?? 1e9) - (order[b.id] ?? 1e9) || a.createdAt.localeCompare(b.createdAt);
  const kidsOf = (id: string) => convs.filter((k) => k.parentId === id && !floating.has(k.id)).sort(ord);
  const make = (c: Conv, seen = new Set<string>()): T => { seen.add(c.id); return { id: c.id, title: c.title, color: c.color, merged: floating.has(c.id), kids: kidsOf(c.id).filter((k) => !seen.has(k.id)).map((k) => make(k, seen)) }; };
  const roots = convs.filter((c) => (!c.parentId || !ids.has(c.parentId)) && !floating.has(c.id)).sort(ord).map((c) => make(c));
  const body = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view); viewRef.current = view;
  const moved = useRef(false);
  const [anim, setAnim] = useState(false);
  const fitted = useRef(false);
  const col = new Set(collapsed);
  type L = T & { d: number; x: number; y: number; w: number; open: boolean; ks?: L[] };
  const vis: L[] = []; const maxw: number[] = []; let leaf = 0;
  const lay = (n: T, d: number): L => {
    const l: L = { ...n, d, x: 0, y: 0, w: tw(n.title, d === 0), open: n.kids.length > 0 && !col.has(n.id) };
    maxw[d] = Math.max(maxw[d] || 0, l.w); vis.push(l);
    if (l.open) { const ks = n.kids.map((k) => lay(k, d + 1)); l.y = (ks[0].y + ks[ks.length - 1].y) / 2; l.ks = ks; }
    else { l.y = 30 + leaf * ROW; leaf++; }
    return l;
  };
  const rootLs = roots.map((t) => lay({ ...t, root: true }, 0));
  const cx = [20]; for (let d = 0; d < maxw.length; d++) cx[d + 1] = cx[d] + maxw[d] + 8 + CH + GAP;
  vis.forEach((n) => (n.x = cx[n.d]));
  // Elle taşınan kutucuklar: kendi kayması + üstlerinin kayması (alt dallar birlikte gelir)
  const offOf = (id: string) => { const o = offsets[id] || { dx: 0, dy: 0 }; return dragging && dragging.id === id ? { dx: o.dx + dragging.dx, dy: o.dy + dragging.dy } : o; };
  const shift = (n: L, ox: number, oy: number) => { const o = offOf(n.id); const tx = ox + o.dx, ty = oy + o.dy; n.x += tx; n.y += ty; n.ks?.forEach((k) => shift(k, tx, ty)); };
  rootLs.forEach((n) => shift(n, 0, 0));
  const right = (n: L) => n.x + n.w + (n.kids.length ? 8 + CH : 0);
  // Birleşik konuşmaları sırayla yerleştir (önce kaynakları yerleşmiş olanlar)
  const visMap = new Map(vis.map((v) => [v.id, v]));
  const fl: L[] = [];
  const predsOf = (c: Conv) => [...srcOf(c), ...(c.parentId && byId.has(c.parentId) ? [c.parentId] : [])];
  let pending = convs.filter((c) => floating.has(c.id)).sort(ord);
  for (let round = 0; round < 12 && pending.length; round++) {
    const next: Conv[] = [];
    for (const c of pending) {
      const preds = predsOf(c);
      if (preds.some((p) => floating.has(p) && !visMap.has(p) && pending.includes(byId.get(p)!) && round < 11)) { next.push(c); continue; }
      const P = preds.map((p) => visMap.get(p)).filter((x): x is L => !!x);
      if (!P.length) continue; // kaynakların hepsi kapalı dalların içinde: gizli kalır
      // Alt ağacı kendi içinde yerleştir
      const sub: L[] = []; const sw: number[] = []; let sl = 0;
      const lay2 = (n: T, d: number): L => {
        const l: L = { ...n, d: 1, x: 0, y: 0, w: tw(n.title, false), open: n.kids.length > 0 && !col.has(n.id) };
        (l as any).sd = d; sw[d] = Math.max(sw[d] || 0, l.w); sub.push(l);
        if (l.open) { const ks = n.kids.map((k) => lay2(k, d + 1)); l.y = (ks[0].y + ks[ks.length - 1].y) / 2; l.ks = ks; } else { l.y = sl * ROW; sl++; }
        return l;
      };
      const head = lay2(make(c), 0);
      const x0 = Math.max(...P.map(right)) + GAP + 40;
      const sx = [x0]; for (let d = 0; d < sw.length; d++) sx[d + 1] = sx[d] + sw[d] + 8 + CH + GAP;
      sub.forEach((n) => (n.x = sx[(n as any).sd]));
      const want = P.reduce((t, p) => t + p.y, 0) / P.length;
      let dy = want - head.y;
      // Diğer kutucuklarla çakışıyorsa aşağı/yukarı kaydır
      const top0 = Math.min(...sub.map((n) => n.y)) - NH / 2 - 6, bot0 = Math.max(...sub.map((n) => n.y)) + NH / 2 + 6;
      const left0 = Math.min(...sub.map((n) => n.x)), right0 = Math.max(...sub.map((n) => n.x + n.w + 40));
      const hits = (off: number) => vis.some((v) => v.x < right0 && v.x + v.w + 40 > left0 && v.y + NH / 2 > top0 + off && v.y - NH / 2 < bot0 + off);
      if (hits(dy)) { for (let k = 1; k < 80; k++) { if (!hits(dy + k * ROW / 2)) { dy += k * ROW / 2; break; } if (!hits(dy - k * ROW / 2)) { dy -= k * ROW / 2; break; } } }
      sub.forEach((n) => (n.y += dy));
      shift(head, 0, 0);
      sub.forEach((n) => { vis.push(n); visMap.set(n.id, n); });
      (head as any).preds = P.map((p) => ({ p, merge: srcOf(c).includes(p.id) }));
      fl.push(head);
    }
    pending = next;
  }
  let mw = 0, minX = Infinity, minY = Infinity, maxY = -Infinity; const edges: { d: string; c: string; dashed?: boolean }[] = [];
  const curve = (sx: number, sy: number, ex: number, ey: number) => { const mx = (sx + ex) / 2; return `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`; };
  vis.forEach((n) => {
    mw = Math.max(mw, n.x + n.w + (n.kids.length ? 8 + CH : 0) + 24);
    minX = Math.min(minX, n.x - 20); minY = Math.min(minY, n.y - NH / 2 - 12); maxY = Math.max(maxY, n.y + NH / 2 + 12);
    if (n.open) n.ks!.forEach((k) => edges.push({ d: curve(n.x + n.w + 8 + CH, n.y, k.x, k.y), c: k.color }));
  });
  // Birleşik konuşmaya kaynaklarından (kesik) ve üst konuşmasından (düz) gelen çizgiler
  fl.forEach((m) => ((m as any).preds as { p: L; merge: boolean }[]).forEach(({ p, merge }) => {
    if (merge && hideMerges) return;
    edges.push({ d: curve(right(p) + (p.kids.length ? 0 : 4), p.y, m.x, m.y), c: p.color, dashed: merge });
  }));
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
