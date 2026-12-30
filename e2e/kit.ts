import { build } from 'esbuild';
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import type { GameView } from '../packages/shared/src/index';

interface Brain { think(v: GameView): { mx: number; my: number; aim: number; btn: number } }
declare global {
  interface Window {
    __lk?: { source: { view: GameView; you: number; cut?: () => void; vote(i: number): void; site(i: number): void }; play: { corrections: number[]; frames: number[]; b: { controls: { read: unknown } } } };
    LK?: { Bot: new (slot: number) => Brain; HunterBot: new () => Brain; undone(v: GameView): { i: number }[] };
  }
}

let bundle: Promise<string> | null = null;
/** The bot brain, bundled for the page. It lives in the tests only, never in the shipped game. */
const brain = () =>
  (bundle ??= build({ entryPoints: ['packages/shared/src/index.ts'], bundle: true, format: 'iife', globalName: 'LK', write: false, target: 'es2022' }).then((r) => r.outputFiles[0].text));

export function watch(p: Page, who = ''): string[] {
  const errors: string[] = [];
  p.on('console', (m) => m.type() === 'error' && errors.push(`${who} ${m.text()} ${m.location().url}`));
  p.on('pageerror', (e) => errors.push(`${who} ${e.message}`));
  return errors;
}
/** Lets the bot hold the controls of this page: it sees only what the page sees. */
export async function autopilot(p: Page): Promise<void> {
  await p.waitForSelector('.game[data-ready=true]', { timeout: 60_000 });
  await p.addScriptTag({ content: `${await brain()};window.LK=LK;` });
  await p.evaluate(() => {
    const { source, play } = window.__lk!;
    const bot = source.view.hunter?.id === source.you ? new window.LK!.HunterBot() : new window.LK!.Bot(source.you);
    // At a campfire it asks for the second gift, like a person pressing 2.
    window.setInterval(() => source.view.vote && source.view.vote.picks[source.you] === undefined && source.vote(1), 900);
    // And when the map comes out, everybody goes to the first place that is left.
    window.setInterval(() => {
      const v = source.view;
      const to = v.plan && v.plan.picks[source.you] === undefined && v.hunter?.id !== source.you && window.LK!.undone(v)[0];
      if (to) source.site(to.i);
    }, 700);
    play.b.controls.read = () => ({ ...bot.think(source.view), free: false });
  });
}
export const view = (p: Page) =>
  p.evaluate(() => {
    const s = window.__lk!.source;
    const v = s.view;
    return { t: v.t, you: s.you, phase: v.phase, holder: v.lantern.holder, mode: v.lantern.mode, fuel: v.lantern.fuel, solved: v.obstacles.filter((o) => o.solved).length, players: v.players.map((q) => ({ id: q.id, x: q.x, y: q.y, connected: q.connected, wisp: q.wisp, flasks: q.flasks })), lx: v.lantern.x, ly: v.lantern.y };
  });

export interface Party { pages: Page[]; contexts: BrowserContext[]; url: string; errors: string[] }
export async function party(browser: Browser, n: number, region: string, o: { phone?: number; query?: string } = {}): Promise<Party> {
  const contexts: BrowserContext[] = [];
  const pages: Page[] = [];
  const errors: string[] = [];
  let url = '/';
  for (let i = 0; i < n; i++) {
    const c = await browser.newContext(i === o.phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 900, height: 600 } });
    const p = await c.newPage();
    const mine = watch(p, `p${i}`);
    Object.defineProperty(mine, 'push', { value: (e: string) => errors.push(e) });
    contexts.push(c);
    pages.push(p);
    if (i === 0) {
      await p.goto('/');
      await p.getByRole('button', { name: 'Create room' }).click();
      await p.waitForURL(/\/r\/[A-Z]{5}/);
      url = p.url() + (o.query ?? '');
      if (o.query) await p.goto(url);
      await p.getByRole('button', { name: region }).click();
    } else await p.goto(url);
    await expect(p.getByRole('button', { name: 'ready' })).toBeVisible({ timeout: 30_000 });
  }
  return { pages, contexts, url, errors };
}
/** Everybody reads who they are tonight, and puts the card away. Tallow gets no card. */
export async function readCards(pages: Page[]): Promise<void> {
  await Promise.all(pages.map(async (p) => {
    if (await p.evaluate(() => window.__lk!.source.view.hunter?.id === window.__lk!.source.you)) return;
    const b = p.getByRole('button', { name: 'To the fire' });
    await b.click();
    await expect(b).toBeHidden();
  }));
}
export async function setOut(pt: Party): Promise<void> {
  for (const p of pt.pages) await p.getByRole('button', { name: 'ready' }).click();
  await Promise.all(pt.pages.map((p) => p.waitForSelector('.game[data-ready=true]', { timeout: 60_000 })));
  await readCards(pt.pages);
}
/** Missing favicons and the like are errors too: a clean console is part of being finished. */
export const clean = (errors: string[]) => {
  // Browsers always log a refused socket. On networks that block the direct line this is expected, and the relay takes over.
  const real = errors.filter((e) => !/WebSocket connection to 'wss:\/\/[^']*workers\.dev/.test(e));
  expect(real, real.join('\n')).toEqual([]);
};
