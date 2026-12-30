'use client';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { BESTIARY, HOW_IT_GOES, MEMORIES, PROLOGUE, REGIONS, TRUTH } from '@lantern/shared';
import { seeded } from '@/art/brush';
import { drawFrog } from '@/art/props';
import { drawHands, drawKeeper, drawLantern, drawPuddle, drawShadow, drawTallow } from '@/art/keepers';
import { PALETTES } from '@/art/palettes';
import { drawGuard } from '@/art/places';
import { landingVista } from '@/art/vistas';
import { foundMemories, noMemories, onMemories } from '@/lib/journal';
import { InkBackdrop } from './InkBackdrop';
import { InkLink, InkTitle, Sheet } from './Ink';

/** A small portrait, painted with the same brushes as the game. */
function Portrait({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d', { willReadFrequently: true })!;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 130, 130);
    c.translate(65, 116);
    if (id === 'guard') {
      c.translate(-4, 0);
      c.scale(0.62, 0.62);
      drawGuard(c, seeded(5), 0.2, 3);
    } else if (id === 'thief') {
      c.scale(0.5, 0.5);
      drawTallow(c, 0.3, true);
      c.translate(74, -120);
      c.scale(1.5, 1.5);
      drawLantern(c, '#ffd77a');
    } else if (id === 'tallow') {
      c.scale(0.58, 0.58);
      drawTallow(c, 0.1, true);
    } else if (id === 'follow') {
      c.save();
      c.translate(24, -6);
      c.scale(0.5, 0.5);
      drawTallow(c, 0.4, true);
      c.restore();
      c.translate(-24, 4);
      c.scale(0.72, 0.72);
      drawKeeper(c, 'ember', 'side', 0.2);
    } else if (id === 'chase') {
      c.transform(0.62, 0, -0.26, 0.56, -16, 0);
      drawTallow(c, 0.6, true);
    } else if (id === 'frog') {
      c.translate(0, -26);
      c.scale(1.9, 1.9);
      drawFrog(c, seeded(8), false);
    } else if (id === 'mimic') {
      c.scale(1.05, 1.05);
      drawKeeper(c, 'moth', 'front', 0);
      // Drained of colour, which is how you tell.
      const d = c.getImageData(0, 0, 260, 260);
      for (let i = 0; i < d.data.length; i += 4) {
        const l = d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = l * 0.8;
      }
      c.putImageData(d, 0, 0);
    } else if (id === 'hands') {
      c.translate(0, -14);
      c.scale(1.35, 1.35);
      drawPuddle(c);
      drawHands(c, 0.2);
    } else {
      c.translate(0, -44);
      c.scale(1.25, 1.25);
      drawShadow(c, id as 'stalker' | 'snuffer', 0.2);
    }
  }, [id]);
  return <canvas ref={ref} width={260} height={260} aria-hidden="true" />;
}

export function Journal() {
  const found = useSyncExternalStore(onMemories, foundMemories, noMemories);
  const total = REGIONS.length * MEMORIES.forest.length;
  return (
    <>
      <InkBackdrop paint={landingVista} sceneKey="journal" options={{ lift: 0.1 }} reach={170} />
      <main className="screen journal">
        <header><InkTitle>The journal</InkTitle><InkLink href="/">Back</InkLink></header>
        <Sheet seed={31} className="page">
          <h2>How the colours went</h2>
          {PROLOGUE.map((p) => <p key={p}>{p}</p>)}
        </Sheet>
        <Sheet seed={22} className="page">
          <h2>How a night goes</h2>
          <p>A night takes about 15 minutes. It is best with your voices on.</p>
          <ol className="steps">{HOW_IT_GOES.map((h) => <li key={h.name}><b>{h.name}.</b> {h.text}</li>)}</ol>
        </Sheet>
        <Sheet seed={8} className="page">
          <h2>What walks in the dark</h2>
          <ul className="beasts">
            {BESTIARY.map((b) => <li key={b.id}><Portrait id={b.id} /><div><h3>{b.name}</h3><p>{b.text}</p><p><b>What to do:</b> {b.beat}</p></div></li>)}
          </ul>
        </Sheet>
        <Sheet seed={14} className="page">
          <h2>Memories, {found.length} of {total}</h2>
          <p>One lies hidden in every stretch of the road. A Moth can sense them. They stay in this browser.</p>
          {REGIONS.map((r) => (
            <section key={r}>
              <h3>{PALETTES[r].name}</h3>
              <ol>{MEMORIES[r].map((m, i) => <li key={m} data-found={found.includes(`${r}:${i}`)}>{found.includes(`${r}:${i}`) ? m : 'Not found yet'}</li>)}</ol>
            </section>
          ))}
          {found.length >= total && <p className="truth">{TRUTH}</p>}
        </Sheet>
      </main>
    </>
  );
}
