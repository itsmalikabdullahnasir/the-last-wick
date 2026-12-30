function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashText(t: string): number {
  let h = 7;
  for (const c of t) h = Math.imul(h, 31) + c.charCodeAt(0);
  return h;
}
const f = (n: number) => n.toFixed(1);

/** One loaded brush pulled left to right: full at the start, dry bristles at the end. Drawn in a 300 x 80 box. */
export function brushStroke(seed: number): string {
  const r = rng(seed);
  let d = `M ${f(6 + r() * 6)} ${f(30 + r() * 10)}`;
  const top = 8;
  for (let i = 1; i <= 9; i++) {
    const x = 6 + (i / 9) * 268;
    d += ` Q ${f(x - 18)} ${f(5 + r() * 7)} ${f(x)} ${f(6 + r() * 6)}`;
  }
  // Bristles.
  const n = 6;
  for (let i = 0; i < n; i++) {
    const y = 12 + (i / (n - 1)) * 54;
    d += ` L ${f(284 + r() * 15)} ${f(y - 2)} L ${f(262 + r() * 14)} ${f(y + 4)}`;
  }
  for (let i = 8; i >= 0; i--) {
    const x = 6 + (i / 9) * 262;
    d += ` Q ${f(x + 18)} ${f(70 + r() * 7)} ${f(x)} ${f(68 + r() * 7)}`;
  }
  void top;
  return d + ` Q ${f(-2 + r() * 4)} ${f(54)} ${f(6)} ${f(34)} Z`;
}
/** A torn sheet of paper, 400 x 300. */
export function tornSheet(seed: number): string {
  const r = rng(seed);
  const p: string[] = [];
  const j = () => r() * 5;
  for (let x = 4; x <= 396; x += 14) p.push(`${f(x)} ${f(2 + j())}`);
  for (let y = 6; y <= 294; y += 14) p.push(`${f(393 + j())} ${f(y)}`);
  for (let x = 396; x >= 4; x -= 14) p.push(`${f(x)} ${f(293 + j())}`);
  for (let y = 294; y >= 6; y -= 14) p.push(`${f(2 + j())} ${f(y)}`);
  return `M ${p.join(' L ')} Z`;
}
/** A quick underline, 200 x 12. */
export function underline(seed: number): string {
  const r = rng(seed);
  return `M 2 ${f(6 + r() * 2)} C 40 ${f(2 + r() * 4)}, 90 ${f(8 + r() * 3)}, 130 ${f(5 + r() * 3)} S 185 ${f(3 + r() * 4)}, 198 ${f(6 + r() * 2)} C 150 ${f(9 + r() * 2)}, 60 ${f(11)}, 2 ${f(9)} Z`;
}
