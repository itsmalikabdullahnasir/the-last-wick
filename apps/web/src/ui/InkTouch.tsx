'use client';
import { useEffect } from 'react';

/**
 * Lets the pointer's light wet any element marked data-ink. Each one learns where the light is in its own
 * coordinates, and CSS masks its colour layer to match.
 */
export function InkTouch() {
  useEffect(() => {
    let raf = 0;
    let x = -9999;
    let y = -9999;
    const apply = () => {
      raf = 0;
      for (const el of document.querySelectorAll<HTMLElement>('[data-ink]')) {
        const b = el.getBoundingClientRect();
        const dx = Math.max(b.left - x, 0, x - b.right);
        const dy = Math.max(b.top - y, 0, y - b.bottom);
        el.style.setProperty('--px', `${(x - b.left).toFixed(0)}px`);
        el.style.setProperty('--py', `${(y - b.top).toFixed(0)}px`);
        el.style.setProperty('--near', `${Math.max(0, 150 - Math.hypot(dx, dy) * 0.9).toFixed(0)}px`);
      }
    };
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', move);
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
