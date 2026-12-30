'use client';
import { useEffect } from 'react';
import type { Sound as Player } from '@/game/audio';

/** The music of the pages outside the game. It waits for a first tap, and only then is anything downloaded. */
export function Tune() {
  useEffect(() => {
    let player: Player | null = null;
    let gone = false;
    const begin = async () => {
      stop();
      const { Sound } = await import('@/game/audio');
      if (gone) return;
      player = new Sound();
      player.start('menu', 'menu');
    };
    const wake = () => void begin().catch(() => {});
    const stop = () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
    const hide = () => player?.suspend(document.hidden);
    if (navigator.userActivation?.hasBeenActive) wake();
    else {
      window.addEventListener('pointerdown', wake);
      window.addEventListener('keydown', wake);
    }
    document.addEventListener('visibilitychange', hide);
    return () => {
      gone = true;
      stop();
      document.removeEventListener('visibilitychange', hide);
      player?.stop();
    };
  }, []);
  return null;
}
