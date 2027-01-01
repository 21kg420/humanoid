import { useEffect, useMemo, useRef } from 'react';
import { Conv, Project } from './model';

// Arka plandaki "düşünce havuzu": derinlikli nokta katmanları ve diğer projelerin silik silüetleri.
// Performans için her silüetin şekli bir kez Path2D olarak hazırlanır, nokta katmanları desenle çizilir.
export type Warp = { from: string; to: string; t0: number } | null;
type Node2 = { x: number; y: number; r: number; color: string };
type Shape = { nodes: Node2[]; dots: Path2D; lines: Path2D; orb: Orb; pid?: string };
type Orb = { cx: number; cy: number; cz: number; rx: number; ry: number; rz: number; sp: number; ph: number; rot: number };

const DECOR = 240;       // süs silüeti sayısı
const DURATION = 1400;   // geçiş süresi (ms)
const LAYERS = [1.9, 3.2, 5, 8];

function seeded(seed: number) { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function pathsOf(nodes: Node2[], parents: number[]) {
  const dots = new Path2D(), lines = new Path2D();
  nodes.forEach((n, i) => { dots.moveTo(n.x + n.r, n.y); dots.arc(n.x, n.y, n.r, 0, Math.PI * 2); const p = parents[i]; if (p >= 0) { lines.moveTo(nodes[p].x, nodes[p].y); lines.lineTo(n.x, n.y); } });
  return { dots, lines };
}
function randomTree(rnd: () => number): { nodes: Node2[]; parents: number[] } {
  const n = 3 + Math.floor(rnd() * 10), k1 = Math.max(2, Math.min(5, Math.round(n / 2.4)));
  const nodes: (Node2 & { a: number })[] = [{ x: 0, y: 0, r: 44, color: '', a: 0 }], parents = [-1];
  for (let j = 0; j < k1; j++) { const a = -Math.PI / 2 + (j / k1) * Math.PI * 2 + rnd() * 0.5; nodes.push({ x: Math.cos(a) * (115 + rnd() * 30), y: Math.sin(a) * (95 + rnd() * 25), r: 30 + rnd() * 6, color: '', a }); parents.push(0); }
  while (nodes.length < n) { const pi = 1 + Math.floor(rnd() * (nodes.length - 1)); const pa = nodes[pi]; const a = pa.a + (rnd() - 0.5) * 1.4; nodes.push({ x: pa.x + Math.cos(a) * (75 + rnd() * 25), y: pa.y + Math.sin(a) * (65 + rnd() * 20), r: 20 + rnd() * 6, color: '', a }); parents.push(pi); }
  return { nodes, parents };
}
// Gerçek bir projenin baloncuk dizilişini silüete çevirir (ortalanmış, ölçeklenmiş)
function projectTree(convs: Conv[]): { nodes: Node2[]; parents: number[] } {
  if (!convs.length) return { nodes: [{ x: 0, y: 0, r: 40, color: '#888' }], parents: [-1] };
  const pts = convs.map((c) => ({ x: c.x + 60, y: c.y + 60 }));
  const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length, my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const ext = Math.max(1, ...pts.map((p) => Math.hypot(p.x - mx, p.y - my)));
  const k = Math.min(1, 260 / ext);
  const nodes = convs.map((c, i) => ({ x: (pts[i].x - mx) * k, y: (pts[i].y - my) * k, r: Math.max(16, 44 * Math.sqrt(k)), color: c.color }));
  const parents = convs.map((c) => { const src = c.parentId || c.mergedFrom?.[0]; return src ? convs.findIndex((x) => x.id === src) : -1; });
  return { nodes, parents };
}

function rgb(ctx: CanvasRenderingContext2D, c: string): number[] {
  ctx.fillStyle = '#000'; ctx.fillStyle = c; const s = String(ctx.fillStyle);
  if (s[0] === '#') return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  return (s.match(/[\d.]+/g) || ['128', '128', '128']).map(Number).slice(0, 3);
}
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export default function ThoughtPool({ projects, convs, activeId, warp, onWarpDone }: { projects: Project[]; convs: Conv[]; activeId: string; warp: Warp; onWarpDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const warpRef = useRef<Warp>(warp); warpRef.current = warp;
  const doneRef = useRef(onWarpDone); doneRef.current = onWarpDone;
  const activeRef = useRef(activeId); activeRef.current = activeId;

  // Silüetler: projeler + süsler. Orbitler sabit tohumla üretildiği için her açılışta aynı yerde.
  const key = projects.map((p) => p.id + ':' + convs.filter((c) => c.projectId === p.id).length).join('|');
  const shapes = useMemo(() => {
    const rnd = seeded(20270101);
    // Uzaktakiler daha geniş bir alana yayılır ki ekranın ortasında yığılmasınlar
    const orb = (): Orb => { const cz = 3.4 + Math.pow(rnd(), 0.7) * 11, spread = cz / 3.2; return { cx: (rnd() - 0.5) * 3.8 * spread, cy: (rnd() - 0.5) * 2.3 * spread, cz, rx: (0.25 + rnd() * 0.6) * spread, ry: (0.1 + rnd() * 0.3) * spread, rz: Math.min(cz - 2.6, 0.6 + rnd() * 1.4), sp: (0.04 + rnd() * 0.08) * (rnd() < 0.5 ? -1 : 1), ph: rnd() * 7, rot: (rnd() - 0.5) * 0.9 }; };
    const out: Shape[] = [];
    for (let i = 0; i < DECOR; i++) { const t = randomTree(rnd); out.push({ nodes: t.nodes, ...pathsOf(t.nodes, t.parents), orb: orb() }); }
    projects.forEach((p, i) => { const t = projectTree(convs.filter((c) => c.projectId === p.id)); const o = seeded(9000 + i * 131); const or: Orb = { cx: (o() - 0.5) * 2.6, cy: (o() - 0.5) * 1.5, cz: 3 + o() * 2.5, rx: 0.2 + o() * 0.4, ry: 0.1 + o() * 0.2, rz: 0.5 + o() * 0.8, sp: (0.04 + o() * 0.06) * (o() < 0.5 ? -1 : 1), ph: o() * 7, rot: (o() - 0.5) * 0.6 }; out.push({ nodes: t.nodes, ...pathsOf(t.nodes, t.parents), orb: or, pid: p.id }); });
    return out;
  }, [key]); // eslint-disable-line
  const shapesRef = useRef(shapes); shapesRef.current = shapes;

  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let W = 0, H = 0, dpr = 1, raf = 0, time = 0, last = performance.now(), themeT = -1e9;
    let BG = [231, 236, 234], INK = [23, 33, 31], dark = false, mx = 0, my = 0, smx = 0, smy = 0;
    const tiles = new Map<string, CanvasPattern>();
    const mix = (a: number) => `rgb(${BG.map((b, i) => Math.round(b + (INK[i] - b) * a)).join(',')})`;
    const readTheme = () => {
      const cs = getComputedStyle(document.documentElement);
      BG = rgb(ctx, cs.getPropertyValue('--g').trim() || '#E7ECEA'); INK = rgb(ctx, cs.getPropertyValue('--ink').trim() || '#17211F');
      dark = BG[0] * 0.299 + BG[1] * 0.587 + BG[2] * 0.114 < 128; tiles.clear();
    };
    const size = () => {
      const r = cv.getBoundingClientRect(); const w = Math.round(r.width), h = Math.round(r.height);
      if (!w || !h) return false;
      const d = Math.min(1.5, window.devicePixelRatio || 1); // arka plan için fazlası gerekmez
      if (w !== W || h !== H || d !== dpr) { W = w; H = h; dpr = d; cv.width = w * d; cv.height = h * d; tiles.clear(); }
      return true;
    };
    // Bir nokta katmanı için tek hücrelik desen: binlerce nokta yerine tek bir dolgu
    const tile = (z: number) => {
      const k = z + ':' + dpr; const have = tiles.get(k); if (have) return have;
      const g = 30, c = document.createElement('canvas'); c.width = c.height = Math.round(g * 1.6 / z * 4 * dpr) || 4;
      const t = c.getContext('2d')!; const cell = c.width; const f = 1.6 / z; const r = Math.max(0.6, 1.5 * f) * dpr * 4 * (cell / (g * f * 4 * dpr));
      t.fillStyle = mix(Math.max(0.05, 0.34 - z * 0.035)); t.fillRect(cell / 2 - r / 2, cell / 2 - r / 2, Math.max(1, r), Math.max(1, r));
      const pat = ctx.createPattern(c, 'repeat')!; tiles.set(k, pat); return pat;
    };
    const onMove = (e: PointerEvent) => { lastMove = performance.now(); const r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; };
    window.addEventListener('pointermove', onMove);
    const par = (z: number) => 1 - 1.2 / z;
    const pos3 = (o: Orb) => { const t = time * o.sp + o.ph; return { x: o.cx + Math.cos(t) * o.rx, y: o.cy + Math.sin(t * 0.8) * o.ry, z: o.cz + Math.sin(t) * o.rz, rot: o.rot + Math.sin(t * 0.5) * 0.15 }; };
    const proj = (p: { x: number; y: number; z: number; rot: number }) => { const f = 1.6 / p.z; return { x: W / 2 + p.x * W * 0.36 * f - smx * 90 * par(p.z), y: H / 2 + p.y * H * 0.42 * f - smy * 60 * par(p.z), k: f, z: p.z, rot: p.rot }; };
    const shade = (z: number) => Math.max(0.014, Math.min(0.06, 0.08 - z * 0.0055)) * (dark ? 1.15 : 1);
    const stars = [...Array(70)].map(() => ({ a: Math.random() * Math.PI * 2, d: 30 + Math.random() * 70, s: 0.6 + Math.random() * 1.2 }));
    const base = (x: number, y: number, k: number, rot = 0) => { const c = Math.cos(rot) * k * dpr, s = Math.sin(rot) * k * dpr; ctx.setTransform(c, s, -s, c, x * dpr, y * dpr); };
    const drawSil = (sh: Shape, x: number, y: number, k: number, rot: number, a: number) => {
      if (a <= 0.004 || k <= 0.012) return;
      // ekran dışında kalanı çizme (silüet yaklaşık 320 birim yarıçaplı)
      const rad = 320 * k; if (x + rad < 0 || y + rad < 0 || x - rad > W || y - rad > H) return;
      base(x, y, k, rot); const col = mix(a); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3; ctx.stroke(sh.lines); ctx.fill(sh.dots);
    };
    const drawColored = (sh: Shape, x: number, y: number, k: number, alpha: number) => {
      if (alpha <= 0) return; base(x, y, k); ctx.globalAlpha = alpha; ctx.lineWidth = 2.5;
      ctx.strokeStyle = mix(0.35); ctx.stroke(sh.lines);
      for (const n of sh.nodes) { ctx.fillStyle = n.color.toUpperCase() === '#17211F' && dark ? mix(0.85) : n.color || mix(0.2); ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    };
    let lastDraw = 0, focused = document.hasFocus(), lastMove = 0;
    const onFocus = () => { focused = true; }, onBlur = () => { focused = false; };
    window.addEventListener('focus', onFocus); window.addEventListener('blur', onBlur);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Pil dostu: geçişte 60, fare hareket ederken 60, boştayken 24, pencere arka plandayken 4 kare/sn
      const busy = !!warpRef.current || now - lastMove < 600;
      const minGap = busy ? 0 : focused ? 1000 / 24 : 1000 / 4;
      if (now - lastDraw < minGap - 1) return;
      lastDraw = now;
      if (!size()) return;
      if (now - themeT > 700) { readTheme(); themeT = now; }
      const dt = Math.min(50, now - last); last = now;
      if (!reduce.matches) time += dt / 1000;
      smx += (mx - smx) * 0.05; smy += (my - smy) * 0.05;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      const w = warpRef.current; const T = w ? Math.min(1, (now - w.t0) / DURATION) : 0;
      const B = w ? Math.max(0, Math.min(1, (T - 0.1) / 0.72)) : 0, zoom = ease(B), push = 1 + zoom * 2.2;
      const fk = Math.min(1, W / 700, H / 560);
      const all = shapesRef.current;
      const tgt = w ? all.find((s) => s.pid === w.to) : undefined;
      const from = w ? all.find((s) => s.pid === w.from) : undefined;
      const tq = tgt ? proj(pos3(tgt.orb)) : null;
      const cx = tq ? tq.x + (W / 2 - tq.x) * zoom : W / 2, cy = tq ? tq.y + (H / 2 - tq.y) * zoom : H / 2;
      // derinliğe göre sırala: uzak olan önce çizilir, yakın olan onun üstünü örter
      const scene: { z: number; s?: Shape; layer?: number }[] = [];
      for (const s of all) { if (s.pid === activeRef.current || s === tgt || s === from) continue; scene.push({ z: pos3(s.orb).z, s }); }
      for (const z of LAYERS) scene.push({ z, layer: z });
      scene.sort((a, b) => b.z - a.z);
      for (const o of scene) {
        if (o.layer !== undefined) {
          const z = o.layer, f = 1.6 / z, g = 30 * f * push; if (g < 3) continue;
          const pat = tile(z); const cell = Math.round(30 * 1.6 / z * 4 * dpr) || 4;
          const ox = W / 2 - smx * 90 * par(z) + (reduce.matches ? 0 : time * 6 / z), oy = H / 2 - smy * 60 * par(z);
          const sc = (g * dpr) / cell;
          pat.setTransform(new DOMMatrix([sc, 0, 0, sc, ((ox - W / 2) * push + W / 2) * dpr, ((oy - H / 2) * push + H / 2) * dpr]));
          ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - zoom * 0.85; ctx.fillStyle = pat; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalAlpha = 1;
          continue;
        }
        const q = proj(pos3(o.s!.orb));
        drawSil(o.s!, W / 2 + (q.x - W / 2) * push, H / 2 + (q.y - H / 2) * push, q.k * 0.55 * fk * push, q.rot, shade(q.z) * (1 - zoom));
      }
      if (!w) return;
      const A = Math.min(1, T / 0.3), C = Math.max(0, (T - 0.72) / 0.28), back = ease(A);
      if (from) drawColored(from, W / 2 + (W / 2 - cx) * 1.2 * zoom, H / 2 + (H / 2 - cy) * 1.2 * zoom, 0.9 * fk * (1 - back * 0.6) * (1 + zoom * 1.6), (1 - back) * (1 - zoom) * 0.9);
      const sp = Math.sin(Math.PI * Math.min(1, B)); const strength = dark ? 0.42 : 0.2, lenK = dark ? 1 : 0.6;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.strokeStyle = mix(dark ? 0.7 : 0.55); ctx.lineCap = 'round';
      for (const s of stars) { const d = s.d * (1 + zoom * 7 * s.s) + B * B * 300 * s.s; const len = sp * (40 + 170 * s.s * B) * lenK; const dd = Math.max(0, d - len); ctx.globalAlpha = strength * sp * (1 - C); ctx.lineWidth = 0.8 + s.s * 0.5; ctx.beginPath(); ctx.moveTo(cx + Math.cos(s.a) * dd, cy + Math.sin(s.a) * dd); ctx.lineTo(cx + Math.cos(s.a) * d, cy + Math.sin(s.a) * d); ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (tgt && tq) { const k0 = tq.k * 0.55 * fk, k = k0 + (0.9 * fk - k0) * zoom; if (C <= 0) drawSil(tgt, cx, cy, k, tq.rot * (1 - zoom), shade(tq.z) + (0.16 - shade(tq.z)) * zoom); else drawColored(tgt, cx, cy, k, 1 - C * 0.4); }
      if (T >= 1) doneRef.current();
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); window.removeEventListener('focus', onFocus); window.removeEventListener('blur', onBlur); };
  }, []);

  // Hareket azaltma açıksa geçiş beklemeden biter
  useEffect(() => { if (warp && matchMedia('(prefers-reduced-motion: reduce)').matches) onWarpDone(); }, [warp]); // eslint-disable-line
  return <canvas ref={canvas} className="pool" aria-hidden="true" />;
}
