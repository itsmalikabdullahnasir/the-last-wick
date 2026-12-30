/** Brush, ink and wash primitives. Every picture in the game is drawn with these. */
export type Ctx = CanvasRenderingContext2D;
export type P = [number, number];
export type Rnd = () => number;

export function seeded(seed: number): Rnd {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const INK = '#17151d';

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  // Painted on the CPU: the art survives a graphics reset and does not compete with the game for video memory.
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}
export function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
export function mix(a: string, b: string, t: number): string {
  const x = hexRgb(a);
  const y = hexRgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** A closed, wobbly outline around an ellipse. */
export function blob(cx: number, cy: number, rx: number, ry: number, rnd: Rnd, rough = 0.12, n = 18): P[] {
  const a = rnd() * 6.28;
  const b = rnd() * 6.28;
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const k = 1 + Math.sin(t * 2 + a) * rough * 0.7 + Math.sin(t * 3 + b) * rough * 0.6 + (rnd() - 0.5) * rough;
    return [cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k] as P;
  });
}
export function trace(ctx: Ctx, pts: P[], closed = true): void {
  const n = pts.length;
  ctx.beginPath();
  if (closed) {
    const m = (i: number): P => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
    ctx.moveTo(...m(0));
    for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(...pts[i % n], ...m(i));
    ctx.closePath();
  } else {
    ctx.moveTo(...pts[0]);
    for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    ctx.lineTo(...pts[n - 1]);
  }
}

/** Watercolour: uneven layers, darker pooled rim, and a few blooms. */
export function wash(ctx: Ctx, pts: P[], color: string, rnd: Rnd, o: { a?: number; rim?: number; shade?: string; light?: string; blooms?: number } = {}): void {
  const a = o.a ?? 0.92;
  trace(ctx, pts);
  ctx.fillStyle = rgba(color, a);
  ctx.fill();
  ctx.save();
  trace(ctx, pts);
  ctx.clip();
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  const m = Math.max(w, h);
  const g = ctx.createLinearGradient(x0, y0, x0 + w * 0.35, y0 + h);
  g.addColorStop(0, rgba(o.light ?? mix(color, '#fff6df', 0.45), 0.75));
  g.addColorStop(0.55, rgba(color, 0));
  g.addColorStop(1, rgba(o.shade ?? mix(color, '#1d2440', 0.5), 0.72));
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, w, h);
  for (let i = 0; i < (o.blooms ?? 4); i++) {
    const bx = x0 + rnd() * w;
    const by = y0 + rnd() * h;
    const r = m * (0.12 + rnd() * 0.24);
    const c = rnd() < 0.5 ? mix(color, '#fff8e6', 0.55) : mix(color, '#222a4a', 0.32);
    const rg = ctx.createRadialGradient(bx, by, r * 0.2, bx, by, r);
    rg.addColorStop(0, rgba(c, 0.05));
    rg.addColorStop(0.82, rgba(c, 0.26));
    rg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(bx - r, by - r, r * 2, r * 2);
  }
  trace(ctx, pts);
  ctx.strokeStyle = rgba(o.shade ?? mix(color, '#141a33', 0.55), 0.5);
  ctx.lineWidth = Math.max(1.5, m * (o.rim ?? 0.05));
  ctx.stroke();
  ctx.restore();
}

/** A pressure-sensitive brush line: swells in the middle, dries at the ends. */
export function ink(ctx: Ctx, pts: P[], w: number, rnd: Rnd, o: { color?: string; a?: number; closed?: boolean; taper?: boolean } = {}): void {
  const src = o.closed ? [...pts, pts[0], pts[1]] : pts;
  const seg: P[] = [];
  for (let i = 0; i < src.length - 1; i++) {
    const p0 = src[Math.max(0, i - 1)];
    const p1 = src[i];
    const p2 = src[i + 1];
    const p3 = src[Math.min(src.length - 1, i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 5));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
      seg.push([f(0), f(1)]);
    }
  }
  seg.push(src[src.length - 1]);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(o.color ?? INK, o.a ?? 0.92);
  const ph = rnd() * 6;
  for (let i = 1; i < seg.length; i++) {
    const t = i / seg.length;
    const press = o.closed || o.taper === false ? 1 : Math.sin(Math.min(1, t * 1.05) * Math.PI) * 0.8 + 0.25;
    ctx.lineWidth = Math.max(0.4, w * press * (0.72 + 0.42 * Math.sin(t * 17 + ph) * Math.sin(t * 7 + ph) + rnd() * 0.16));
    ctx.beginPath();
    ctx.moveTo(...seg[i - 1]);
    ctx.lineTo(...seg[i]);
    ctx.stroke();
  }
  ctx.restore();
}

/** Wash and outline together: the usual way to paint a shape. */
export function shape(ctx: Ctx, pts: P[], color: string, rnd: Rnd, o: { line?: number; a?: number; shade?: string; light?: string; blooms?: number; rim?: number } = {}): void {
  wash(ctx, pts, color, rnd, o);
  if (o.line !== 0) ink(ctx, pts, o.line ?? 2.4, rnd, { closed: true });
}
export function poly(pts: P[], rnd: Rnd, jitter = 1.5): P[] {
  // Doubling corners keeps straight-sided things (books, stones) from melting into blobs.
  return pts.flatMap(([x, y]) => {
    const p: P = [x + (rnd() - 0.5) * jitter, y + (rnd() - 0.5) * jitter];
    return [p, p, p];
  });
}
export function dots(ctx: Ctx, x: number, y: number, r: number, n: number, color: string, rnd: Rnd, size = 2.2): void {
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.28;
    const d = Math.sqrt(rnd()) * r;
    ctx.fillStyle = rgba(color, 0.35 + rnd() * 0.5);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, size * (0.4 + rnd()), 0, 6.28);
    ctx.fill();
  }
}
