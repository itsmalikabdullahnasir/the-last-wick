import { expect, test } from '@playwright/test';
import { autopilot, clean, party, readCards, setOut, view, watch } from './kit';

test('a friend can be Tallow, and drags keepers until the run is finished', async ({ browser }) => {
  test.setTimeout(1_800_000);
  const pt = await party(browser, 3, 'Wax Cellar');
  const [a, , c] = pt.pages;
  await c.getByRole('button', { name: 'Be Tallow' }).click();
  await expect(a.getByRole('list', { name: 'Keepers here' })).toContainText('is Tallow tonight');
  await expect(a.getByRole('button', { name: 'Be Tallow' })).toBeHidden();
  await setOut(pt);
  await expect(c.getByRole('heading', { name: 'You are Tallow' })).toBeVisible();
  expect((await view(a)).players).toHaveLength(2);
  await Promise.all(pt.pages.map(autopilot));
  await expect(a.getByRole('heading', { name: /beacon burns|light went out/ })).toBeVisible({ timeout: 1_500_000 });
  await expect(a.getByText('just for fun')).toBeVisible();
  await expect(c.getByText(/Dragged \d+ away|Caught nobody/)).toBeVisible();
  clean(pt.errors);
});

test('two keepers alone cannot start with one of them as Tallow', async ({ browser }) => {
  const pt = await party(browser, 2, 'Ink Forest');
  const [a, b] = pt.pages;
  await b.getByRole('button', { name: 'Be Tallow' }).click();
  for (const p of pt.pages) await p.getByRole('button', { name: 'ready' }).click();
  await expect(a.locator('.choose').getByRole('status')).toContainText('at least two keepers');
  await a.waitForTimeout(5000);
  await expect(a.locator('.game')).toHaveCount(0);
  clean(pt.errors);
});

test('a gift is chosen together at the fire', async ({ browser }) => {
  // Practice runs the same rules in the page, so the fire can be lit at once.
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
  const errors = watch(page);
  await page.goto('/practice?seed=97');
  await page.getByRole('button', { name: 'Hushed Carnival' }).click();
  await page.getByRole('button', { name: 'Set out' }).click();
  await page.waitForSelector('.game[data-ready=true]');
  await readCards([page]);
  await page.evaluate(() => { window.__lk!.source.view.plan = null; window.__lk!.source.view.vote = { opts: [0, 4, 7], t: 15, picks: {} }; });
  const t0 = (await view(page)).fuel;
  await expect(page.getByRole('dialog', { name: 'Choose a gift' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Long beam/ })).toBeVisible();
  await page.keyboard.press('Digit2');
  await expect(page.getByRole('dialog', { name: 'Choose a gift' })).toBeHidden();
  const boons = await page.evaluate(() => window.__lk!.source.view.boons);
  expect(boons).toHaveLength(1);
  expect([0, 4, 7]).toContain(boons[0]);
  // The night holds its breath meanwhile: only the moments around the vote may burn fuel.
  expect(t0 - (await view(page)).fuel).toBeLessThan(3);
  clean(errors);
});

test('friends see who is followed, a shout warns them, and turning round sends him off', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/practice?seed=97');
  await page.getByRole('button', { name: 'Set out' }).click();
  await page.waitForSelector('.game[data-ready=true]');
  await readCards([page]);
  await page.evaluate(() => { window.__lk!.source.view.plan = null; });
  const follow = (victim: number) => page.evaluate((v) => {
    const g = window.__lk!.source.view;
    const p = g.players[v];
    g.shadows = [{ id: 900, kind: 'tallow', plan: 'follow', x: p.x - Math.cos(p.aim) * 200, y: p.y - Math.sin(p.aim) * 200, hp: 1, mode: 'follow', tm: 0, a: 0, cool: 13, skin: v }];
    for (const q of g.players) q.shield = 9;
  }, victim);
  await follow(1);
  await expect(page.getByRole('heading', { name: 'Behind Echo' })).toBeVisible();
  await page.keyboard.press('KeyB');
  // Echo hears the shout and looks back at him.
  await expect.poll(() => page.evaluate(() => window.__lk!.source.view.shadows.some((s) => s.kind === 'tallow'))).toBe(false);
  await follow(0);
  await page.waitForTimeout(600);
  await expect(page.getByRole('heading', { name: /Behind/ })).toBeHidden();
  await expect(page.getByRole('alert').filter({ hasText: 'Behind you!' })).toBeVisible({ timeout: 30_000 });
  clean(errors);
});

test('Tallow can be played with a thumb, against echoes', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await c.newPage();
  const errors = watch(p);
  await p.goto('/practice?seed=97');
  await p.getByRole('button', { name: 'Be Tallow' }).tap();
  await p.getByRole('button', { name: 'Set out' }).tap();
  await p.waitForSelector('.game[data-ready=true]');
  await expect(p.getByRole('button', { name: 'Grab' })).toBeVisible();
  const at = () => p.evaluate(() => window.__lk!.source.view.hunter!.x);
  const x0 = await at();
  const cdp = await c.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 90, y: 700 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 35, y: 700 }] });
  await expect.poll(at).toBeLessThan(x0 - 60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  clean(errors);
});

test('everybody has a job, a secret and a map to choose from', async ({ browser }) => {
  const pt = await party(browser, 2, 'Ink Forest');
  for (const p of pt.pages) await p.getByRole('button', { name: 'ready' }).click();
  const [a, b] = pt.pages;
  await Promise.all(pt.pages.map((p) => p.waitForSelector('.game[data-ready=true]', { timeout: 60_000 })));
  const card = (p: typeof a) => p.getByRole('dialog', { name: /You are the/ });
  await expect(card(a)).toContainText('Your secret');
  await expect(card(b)).toContainText('Your job');
  expect(await card(a).getByRole('heading').textContent()).not.toBe(await card(b).getByRole('heading').textContent());
  await a.keyboard.press('Enter');
  await b.getByRole('button', { name: 'To the fire' }).click();
  const map = a.getByRole('dialog', { name: 'Choose where to go' });
  await expect(map).toBeVisible();
  await expect(map.locator('.place')).toHaveCount(3);
  await a.keyboard.press('Digit2');
  await expect(map).toContainText('Waiting for the others');
  await b.locator('.place').nth(1).click();
  await expect(map).toBeHidden();
  // Both were sent to the same place, and the map can be looked at again on the way.
  const sites = await a.evaluate(() => window.__lk!.source.view.players.map((p) => p.site));
  expect(sites[0]).toBeGreaterThanOrEqual(0);
  expect(sites[1]).toBe(sites[0]);
  await a.keyboard.press('KeyM');
  await expect(map).toBeVisible();
  await a.keyboard.press('KeyM');
  await expect(map).toBeHidden();
  clean(pt.errors);
});

test('hats: locked ones say how to earn them', async ({ page }) => {
  await page.goto('/ledger');
  await expect(page.getByRole('heading', { name: 'Your hats' })).toBeVisible();
  await expect(page.getByText('Finish a run, won or lost')).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Create room' }).click();
  const hat = page.getByLabel('Hat');
  await expect(hat).toHaveValue('none');
  await expect(hat.locator('option[value=crown]')).toBeDisabled();
});
