import { expect, test } from '@playwright/test';
import { autopilot, clean, party, setOut, view } from './kit';

test('two keepers finish the Ink Forest, and one reloads halfway', async ({ browser }) => {
  test.setTimeout(1_800_000);
  const pt = await party(browser, 2, 'Ink Forest');
  await setOut(pt);
  const [a, b] = pt.pages;
  await Promise.all(pt.pages.map(autopilot));
  await expect.poll(async () => (await view(a)).solved, { timeout: 600_000 }).toBeGreaterThan(0);
  const seat = (await view(b)).you;
  await b.reload();
  await expect.poll(async () => (await view(a)).players[seat].connected, { timeout: 15_000 }).toBe(true);
  await autopilot(b);
  expect((await view(b)).you).toBe(seat);
  await expect(a.getByRole('heading', { name: /beacon burns|light went out/ })).toBeVisible({ timeout: 1_500_000 });
  await expect(a.getByText('Written in the ledger.')).toBeVisible();
  await expect(a.getByText('New hat: Acorn cap')).toBeVisible();
  await expect(b.getByRole('heading', { name: /beacon burns|light went out/ })).toBeVisible();
  // Back to the same fire, ready for another run.
  await a.getByRole('button', { name: 'Back to the fire' }).click();
  await expect(a.getByRole('button', { name: 'ready' })).toBeVisible();
  // The other keeper is not pulled away from their results, and can follow when they like.
  await expect(b.getByRole('heading', { name: /beacon burns|light went out/ })).toBeVisible();
  await b.getByRole('button', { name: 'Back to the fire' }).click();
  await expect(b.getByRole('button', { name: 'ready' })).toBeVisible();
  clean(pt.errors);
});

test('four keepers, one on a phone, finish the Hushed Carnival', async ({ browser }) => {
  test.setTimeout(1_800_000);
  const pt = await party(browser, 4, 'Hushed Carnival', { phone: 2 });
  await setOut(pt);
  await Promise.all(pt.pages.map(autopilot));
  await expect(pt.pages[0].getByRole('heading', { name: /beacon burns|light went out/ })).toBeVisible({ timeout: 1_500_000 });
  for (const p of pt.pages) await expect(p.getByRole('definition').first()).toBeVisible();
  clean(pt.errors);
});

test('the lantern drops when its holder vanishes, and their place is kept', async ({ browser }) => {
  const pt = await party(browser, 2, 'Drowned Library');
  await setOut(pt);
  const [a, b] = pt.pages;
  await a.keyboard.press('KeyE');
  await expect.poll(async () => (await view(b)).holder).toBe((await view(a)).you);
  // A dead network: the line drops and new connections fail for four seconds.
  await a.evaluate(() => {
    const Real = window.WebSocket;
    const Dead = function () { return new Real('ws://127.0.0.1:9'); } as unknown as typeof WebSocket;
    window.WebSocket = Object.assign(Dead, { OPEN: 1, CONNECTING: 0, CLOSING: 2, CLOSED: 3 });
    window.setTimeout(() => (window.WebSocket = Real), 4000);
    window.__lk!.source.cut!();
  });
  await expect.poll(async () => (await view(b)).mode).toBe('ground');
  await expect(a.locator('.notice')).toContainText('Finding your way back');
  await expect(a.locator('.notice')).toBeHidden({ timeout: 30_000 });
  await expect.poll(async () => (await view(b)).players.every((p) => p.connected)).toBe(true);
});

test('a network that blocks the game server still gets in, and the relay renews without a pause', async ({ browser, baseURL }) => {
  // Only Vercel can hold the relay's socket, so this runs against a deployed site.
  test.skip(baseURL!.includes('127.0.0.1'), 'needs a deployed site');
  const pages = [];
  for (let i = 0; i < 2; i++) {
    const p = await (await browser.newContext({ viewport: { width: 800, height: 560 } })).newPage();
    await p.addInitScript(() => {
      const Real = window.WebSocket;
      const urls: string[] = ((window as unknown as { __urls: string[] }).__urls = []);
      window.WebSocket = Object.assign(function (u: string) {
        urls.push(u);
        return new Real(u.includes('workers.dev') ? 'wss://127.0.0.1:9' : u);
      } as unknown as typeof WebSocket, { OPEN: 1, CONNECTING: 0, CLOSING: 2, CLOSED: 3 });
      // Bring the four-and-a-half-minute renewal forward.
      const wait = window.setTimeout.bind(window);
      window.setTimeout = ((f: TimerHandler, ms?: number, ...a: unknown[]) => wait(f, ms === 270_000 ? 9000 : ms, ...a)) as typeof window.setTimeout;
    });
    pages.push(p);
  }
  const [a, b] = pages;
  await a.goto('/');
  await a.getByRole('button', { name: 'Create room' }).click();
  await a.waitForURL(/\/r\/[A-Z]{5}/);
  await b.goto(a.url());
  await expect(a.getByRole('list', { name: 'Keepers here' }).getByRole('listitem')).toHaveCount(2);
  for (const p of pages) await p.getByRole('button', { name: 'ready' }).click();
  for (const p of pages) await p.waitForSelector('.game[data-ready=true]', { timeout: 60_000 });
  const relays = () => a.evaluate(() => (window as unknown as { __urls: string[] }).__urls.filter((u) => u.includes('/api/relay/')).length);
  let paused = false;
  let last = (await view(a)).t;
  for (let i = 0; i < 22; i++) {
    await a.waitForTimeout(1000);
    const t = (await view(a)).t;
    if (t - last < 0.3 || (await a.locator('.notice').isVisible())) paused = true;
    last = t;
  }
  expect(await relays()).toBeGreaterThanOrEqual(3);
  expect(paused).toBe(false);
  expect((await view(b)).players.every((p) => p.connected)).toBe(true);
});

test('a run can be lost, and says why', async ({ browser }) => {
  const pt = await party(browser, 2, 'Drowned Library');
  await pt.pages[0].getByRole('button', { name: 'Nightmare' }).click();
  await setOut(pt);
  // Both choose a place, then walk off into the dark without the lantern, every time the fire calls them back.
  for (const p of pt.pages) {
    await p.locator('.place').first().click();
    await p.keyboard.down('KeyD');
  }
  await expect(pt.pages[0].getByRole('heading', { name: 'The light went out' })).toBeVisible({ timeout: 420_000 });
  await expect(pt.pages[0].getByText(/Every keeper faded|The lantern went out/)).toBeVisible();
  clean(pt.errors);
});

for (const region of ['Glass Mountain', 'Hushed Carnival']) test(`movement stays smooth at 150 ms of lag in the ${region}`, async ({ browser }) => {
  const pt = await party(browser, 2, region, { query: '?lag=150' });
  await setOut(pt);
  const a = pt.pages[0];
  await Promise.all(pt.pages.map(autopilot));
  await a.waitForTimeout(25_000);
  const c = await a.evaluate(() => [...window.__lk!.play.corrections].sort((x, y) => x - y));
  const at = (q: number) => c[Math.floor(c.length * q)];
  console.log(`corrections: n=${c.length} p50=${at(0.5).toFixed(2)} p95=${at(0.95).toFixed(2)} p99=${at(0.99).toFixed(2)} px`);
  expect(at(0.5)).toBeLessThan(1);
  expect(at(0.95)).toBeLessThan(12);
});
