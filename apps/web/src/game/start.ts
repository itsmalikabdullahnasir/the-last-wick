import * as Phaser from 'phaser';
import { getSettings } from '@/lib/settings';
import { HudScene } from './HudScene';
import { PlayScene, type Bridge } from './PlayScene';

export interface Running { play: PlayScene; destroy(): void }

/** Picks a drawing size: sharp on strong devices, lighter on small ones, and lower still if frames run slow. */
function resolution(): number {
  const dpr = window.devicePixelRatio || 1;
  const q = getSettings().quality;
  if (q === 'low') return Math.min(1, dpr * 0.6);
  if (q === 'high') return Math.min(2, dpr);
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  return Math.min(dpr, small ? 1.35 : 1.25);
}

export function startGame(parent: HTMLElement, bridge: Bridge, onLost: () => void): Running {
  let res = resolution();
  const size = () => [Math.round(window.innerWidth * res), Math.round(window.innerHeight * res)] as const;
  const [w, h] = size();
  const game = new Phaser.Game({
    type: Phaser.WEBGL, parent, width: w, height: h, backgroundColor: '#14141b', banner: false, audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false }, scale: { mode: Phaser.Scale.NONE },
    render: { antialias: true, powerPreference: 'high-performance', roundPixels: false }, fps: { min: 20, smoothStep: true }, disableContextMenu: true,
  });
  const play = new PlayScene();
  game.scene.add('play', play, true, bridge);
  game.scene.add('hud', new HudScene(), true);
  const fit = () => {
    const [a, b] = size();
    game.scale.resize(a, b);
    game.canvas.style.width = '100%';
    game.canvas.style.height = '100%';
  };
  game.events.once('ready', () => {
    fit();
    // Phones may take the graphics away from a page in the background. The whole scene is then painted again.
    game.canvas.addEventListener('webglcontextlost', () => onLost(), { once: true });
  });
  let timer = 0;
  const onResize = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(fit, 120);
  };
  window.addEventListener('resize', onResize);
  // If a device cannot keep up, trade sharpness for smoothness. Checked every four seconds.
  const watch = window.setInterval(() => {
    if (getSettings().quality !== 'auto' || document.hidden) return;
    const f = play.frames.slice(-150);
    if (f.length < 100) return;
    const mean = f.reduce((x, y) => x + y, 0) / f.length;
    if (mean > 24 && res > 0.55) {
      res = Math.max(0.55, res * 0.8);
      play.frames.length = 0;
      fit();
    }
  }, 4000);
  return {
    play,
    destroy() {
      window.clearInterval(watch);
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      game.destroy(true);
    },
  };
}
