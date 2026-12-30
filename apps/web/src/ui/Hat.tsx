'use client';
import { useEffect, useRef } from 'react';
import { drawHat } from '@/art/keepers';

/** One hat, painted with the same brush as in the game. */
export function HatMark({ id, have = true }: { id: string; have?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 60, 48);
    c.translate(30, 40);
    c.scale(0.86, 0.86);
    drawHat(c, id);
  }, [id]);
  return <canvas ref={ref} width={120} height={96} className="hatmark" data-have={have} aria-hidden="true" />;
}
