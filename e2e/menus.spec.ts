import { expect, test, type Page } from '@playwright/test';
import { clean, view, watch } from './kit';

test('the landing page works at once, by keyboard too', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The Last Wick' })).toBeVisible();
  await page.getByLabel('Have a code?').fill('ab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('five letters');
  clean(errors);
  await page.getByLabel('Have a code?').fill('zzzzz');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('No room is called ZZZZZ');
  await page.getByRole('button', { name: 'Create room' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/r\/[A-Z]{5}/);
  await expect(page.getByRole('button', { name: 'ready' })).toBeVisible();
});

test('a friend can join by typing the code', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await a.getByRole('button', { name: 'Create room' }).click();
  await a.waitForURL(/\/r\/[A-Z]{5}/);
  const b = await (await browser.newContext()).newPage();
  await b.goto('/');
  await b.getByLabel('Have a code?').fill(a.url().slice(-5).toLowerCase());
  await b.getByRole('button', { name: 'Join room' }).click();
  await expect(a.getByRole('list', { name: 'Keepers here' }).getByRole('listitem')).toHaveCount(2);
  // Roles are unique: the second keeper cannot take the first one's.
  await expect(b.getByRole('radio', { name: /Ember/ })).toBeDisabled();
});

test('settings are kept, and keys can be changed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Throw lantern/ }).click();
  await page.keyboard.press('KeyT');
  await page.getByLabel('Motion').selectOption('reduced');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: /Throw lantern .*: T/ })).toBeVisible();
  await expect(page.getByLabel('Motion')).toHaveValue('reduced');
});

test('the ledger opens', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/ledger');
  await expect(page.getByRole('heading', { name: 'The ledger' })).toBeVisible();
  for (const r of ['Glass Mountain', 'Hushed Carnival', 'Wax Cellar']) await page.getByRole('button', { name: r }).click();
  await expect(page.getByText(process.env.CI ? /ledger cannot be opened|Nobody has relit/ : /Nobody has relit|with \d+ memor/).first()).toBeVisible();
  clean(errors);
});

/** Steers with real key presses until close to a point. */
async function walk(p: Page, to: () => Promise<{ x: number; y: number }>, near = 26, until?: () => Promise<boolean>): Promise<void> {
  const held = new Set<string>();
  const set = async (k: string, on: boolean) => {
    if (on === held.has(k)) return;
    if (on) held.add(k);
    else held.delete(k);
    await (on ? p.keyboard.down(k) : p.keyboard.up(k));
  };
  for (let i = 0; i < 260; i++) {
    const v = await view(p);
    const me = v.players[v.you];
    const t = await to();
    const dx = t.x - me.x;
    const dy = t.y - me.y;
    if (Math.hypot(dx, dy) < near || (await until?.())) break;
    await set('KeyD', dx > 9);
    await set('KeyA', dx < -9);
    await set('KeyS', dy > 9);
    await set('KeyW', dy < -9);
    await p.waitForTimeout(45);
  }
  for (const k of [...held]) await set(k, false);
}

test('a phone player walks with a thumb and takes the lantern', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await c.newPage();
  const errors = watch(p);
  await p.goto('/tutorial');
  await p.waitForSelector('.game[data-ready=true]');
  await expect(p.locator('.lesson p')).toContainText('left thumb');
  const cdp = await c.newCDPSession(p);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const x0 = (await view(p)).players[0].x;
  await touch('touchStart', 90, 700);
  await touch('touchMove', 145, 700);
  await expect.poll(async () => (await view(p)).players[0].x).toBeGreaterThan(x0 + 60);
  // Steer back like a thumb does: less push when close.
  for (let i = 0; i < 80; i++) {
    const v = await view(p);
    const dx = v.lx - v.players[0].x;
    if (Math.abs(dx) < 34) break;
    await touch('touchMove', 90 + Math.sign(dx) * Math.min(52, 14 + Math.abs(dx) / 3), 700);
    await p.waitForTimeout(60);
  }
  await touch('touchEnd');
  await p.getByRole('button', { name: 'Take the lantern' }).tap();
  await expect.poll(async () => (await view(p)).holder).toBe(0);
  await expect(p.getByRole('button', { name: /Focus the beam/ })).toBeVisible();
  await p.getByRole('button', { name: 'Signals' }).tap();
  await p.getByRole('button', { name: 'Danger' }).tap();
  await expect(p.getByRole('dialog', { name: 'Signals' })).toBeHidden();
  clean(errors);
});

test('a gamepad works', async ({ page }) => {
  await page.goto('/tutorial');
  await page.waitForSelector('.game[data-ready=true]');
  const x0 = (await view(page)).players[0].x;
  const pad = (axes: number[], pressed: number[]) => page.evaluate(([a, b]) => {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: b.includes(i), touched: false, value: b.includes(i) ? 1 : 0 }));
    navigator.getGamepads = () => [{ connected: true, axes: a, buttons } as unknown as Gamepad];
  }, [axes, pressed]);
  await pad([-0.9, 0, 0, 0], []);
  await expect.poll(async () => (await view(page)).players[0].x).toBeLessThan(x0 - 30);
  await pad([0, 0, 0, 0], [0]);
  await expect.poll(async () => (await view(page)).holder).toBe(0);
});

test('the lesson never gets stuck: a bad throw is fetched, and running ahead is followed', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/tutorial');
  await page.waitForSelector('.game[data-ready=true]');
  const lesson = page.locator('.lesson p');
  for (let i = 0; i < 6 && (await view(page)).holder !== 0; i++) {
    await walk(page, async () => { const v = await view(page); return { x: v.lx, y: v.ly }; }, 40);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
  }
  await page.keyboard.down('ShiftLeft');
  await expect(lesson).toContainText('dots turn gold', { timeout: 8000 });
  await page.keyboard.up('ShiftLeft');
  // Set it down instead of throwing it: Echo must come for it.
  await page.keyboard.press('KeyX');
  await expect(lesson).toContainText('Echo will fetch it');
  await expect(lesson).toContainText('Fuel lies in the dark', { timeout: process.env.CI ? 120_000 : 15_000 });
  // Someone gets the lantern across early. The lesson catches up, and Echo comes along to the beacon.
  await page.evaluate(() => {
    const g = window.__lk!.source.view;
    g.obstacles[0].solved = true;
    for (const p of g.players) Object.assign(p, { x: g.level.beacon.x - 160, y: g.level.beacon.y + 20 });
    Object.assign(g.lantern, { mode: 'held', holder: 1 });
  });
  await expect(lesson).toContainText('beacon');
  await walk(page, async () => { const b = await page.evaluate(() => window.__lk!.source.view.level.beacon); return { x: b.x - 96, y: b.y + 30 }; }, 24);
  await page.keyboard.down('KeyE');
  await expect(page.getByRole('heading', { name: 'You are a keeper' })).toBeVisible({ timeout: process.env.CI ? 120_000 : 30_000 });
  clean(errors);
});

test('the journal tells the story and names the monsters', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('lk.memories.v1', '["forest:0"]'));
  await page.goto('/');
  await page.getByRole('link', { name: 'The story and its monsters' }).click();
  await expect(page.getByRole('heading', { name: 'Tallow, the Unlit' })).toBeVisible();
  await expect(page.getByText('A child\'s drawing')).toBeVisible();
  await expect(page.getByText('Not found yet')).toHaveCount(34);
  await expect(page.getByRole('heading', { name: 'The frog' })).toBeVisible();
  clean(errors);
});

test('the first lesson can be finished with the keyboard in under 90 seconds', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/tutorial');
  await page.waitForSelector('.game[data-ready=true]');
  const lesson = page.locator('.lesson p');
  const T = 48;
  await walk(page, async () => ({ x: 10 * T, y: 14 * T }), 20);
  await expect(lesson).toContainText('Go to the lantern');
  for (let i = 0; i < 6 && (await view(page)).holder !== 0; i++) {
    await walk(page, async () => { const v = await view(page); return { x: v.lx, y: v.ly }; }, 44);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
  }
  await expect(lesson).toContainText('focus the beam');
  await page.keyboard.down('ShiftLeft');
  await expect(lesson).toContainText('dots turn gold', { timeout: 6000 });
  await page.keyboard.up('ShiftLeft');
  for (let i = 0; i < 6 && (await view(page)).holder === 0; i++) {
    const v = await view(page);
    await walk(page, async () => ({ x: v.players[1].x + 60, y: v.players[1].y }), 40);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(500);
  }
  await expect(lesson).toContainText('Fuel lies in the dark');
  await walk(page, async () => ({ x: 12.5 * T, y: 10.4 * T }), 22);
  await walk(page, async () => ({ x: 12.5 * T, y: 7.5 * T }), 14);
  await expect(lesson).toContainText('Hurry back');
  await walk(page, async () => ({ x: 12.5 * T, y: 11 * T }), 24);
  for (let i = 0; i < 6 && (await view(page)).players[0].flasks > 0; i++) {
    await walk(page, async () => { const v = await view(page); return { x: v.lx, y: v.ly }; }, 56);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
  }
  await expect(lesson).toContainText('stones are too narrow');
  await walk(page, async () => ({ x: 15 * T, y: 12.5 * T }), 26);
  await walk(page, async () => ({ x: 23 * T, y: 12.5 * T }), 24);
  await expect(lesson).toContainText('beacon', { timeout: 40_000 });
  await walk(page, async () => ({ x: 31.4 * T, y: 13.1 * T }), 24);
  await page.keyboard.down('KeyE');
  await expect(page.getByRole('heading', { name: 'You are a keeper' })).toBeVisible({ timeout: 40_000 });
  const secs = Number(/in (\d+) seconds/.exec(await page.locator('.tag').innerText())![1]);
  console.log(`tutorial finished in ${secs}s`);
  expect(secs).toBeLessThan(90);
  clean(errors);
});
