'use client';
import { useEffect, useRef, useState } from 'react';
import { InkStage, type StageLight, type StageOptions } from '@/ink/InkStage';
import type { Vista } from '@/art/vistas';
import { prefersReducedMotion } from '@/lib/settings';

interface Props {
  /** Paints the picture. Called again whenever `sceneKey` or the size changes. */
  paint: (w: number, h: number, dpr: number) => Vista;
  sceneKey: string;
  /** Fixed lights in the picture, from its named marks. */
  lights?: (marks: Vista['marks'], t: number) => StageLight[];
  bloom?: number;
  options?: StageOptions;
  /** Radius of the pointer's light, in CSS pixels. */
  reach?: number;
}

/** The painting behind every menu. The pointer is a small lantern that wets the page with colour. */
export function InkBackdrop({ paint, sceneKey, lights, bloom = 0, options, reach = 170 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [life, setLife] = useState(0);
  const live = useRef({ paint, lights, bloom, reach });
  useEffect(() => {
    live.current = { paint, lights, bloom, reach };
  });
  const repaint = useRef<() => void>(() => {});

  useEffect(() => {
    const cv = ref.current!;
    const stage = new InkStage(cv, options);
    if (!stage.ok) {
      cv.dataset.fallback = 'true';
      return;
    }
    const again = () => setLife((n) => n + 1);
    cv.addEventListener('webglcontextrestored', again);
    let marks: Vista['marks'] = {};
    let w = 0;
    let h = 0;
    const p = { x: 0, y: 0, tx: 0, ty: 0, seen: -1e9 };
    const build = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.6 : 1.5);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const v = live.current.paint(w, h, dpr);
      marks = v.marks;
      stage.setScene(v.cv, w, h);
      if (p.seen < 0) {
        const m = marks.lantern ?? marks.beacon ?? [w / 2, h / 2];
        [p.x, p.y] = m;
        [p.tx, p.ty] = m;
      }
    };
    build();
    repaint.current = build;
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      // Phone address bars change the height slightly; repainting for that would flicker.
      if (window.innerWidth === w && Math.abs(window.innerHeight - h) < 120) return;
      timer = window.setTimeout(build, 180);
    };
    const onMove = (e: PointerEvent) => {
      p.tx = e.clientX;
      p.ty = e.clientY;
      p.seen = performance.now();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    let raf = 0;
    let bloomNow = live.current.bloom;
    const calm = prefersReducedMotion();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      const L = live.current;
      const idle = now - p.seen > 4000;
      if (idle && marks.lantern && !calm) {
        // With nobody touching it, the light wanders on its own.
        const t = now / 1000;
        p.tx = marks.lantern[0] + Math.sin(t * 0.33) * w * 0.2;
        p.ty = marks.lantern[1] + Math.sin(t * 0.47) * h * 0.13;
      }
      const ease = idle ? 0.02 : 0.16;
      p.x += (p.tx - p.x) * ease;
      p.y += (p.ty - p.y) * ease;
      const flick = calm ? 1 : 1 + Math.sin(now / 90) * 0.012 + Math.sin(now / 237) * 0.02;
      const fixed = L.lights?.(marks, now / 1000) ?? [];
      stage.lights = [{ x: p.x, y: p.y, r: L.reach * flick, s: 1 }, ...fixed];
      stage.lamp = { x: p.x, y: p.y, r: L.reach * 1.2, s: 0.8 };
      bloomNow += (L.bloom - bloomNow) * 0.03;
      stage.bloom = bloomNow;
      const root = document.documentElement.style;
      root.setProperty('--lx', `${p.x.toFixed(1)}px`);
      root.setProperty('--ly', `${p.y.toFixed(1)}px`);
      stage.frame(now);
    };
    raf = requestAnimationFrame(loop);
    cv.dataset.ready = 'true';
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      cv.removeEventListener('webglcontextrestored', again);
      stage.destroy();
    };
    // The stage lives as long as the screen does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [life]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else repaint.current();
  }, [sceneKey]);

  return <canvas ref={ref} className="ink-backdrop" aria-hidden="true" />;
}
