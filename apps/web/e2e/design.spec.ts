import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import {
  browserUser,
  createProfileInBrowser,
  ensureOwner,
  expectNoHorizontalScroll,
  resetRateLimits,
  signInWithCode,
  uniqueName,
} from './helpers';
import { E2E } from './env';

/**
 * P02-06 design rollout: every existing screen in Direction D v2, at 390 (mobile project) and
 * 1440 (desktop project). Screenshots go to .e2e-screens/ for review; the assertions are real:
 * exactly one meaningful h1, no horizontal scrolling, and visible keyboard focus.
 */
test.beforeEach(resetRateLimits);

async function check(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const h1 = page.locator('h1');
  await expect(h1, `${name}: one h1`).toHaveCount(1);
  expect((await h1.innerText()).trim().length, `${name}: meaningful h1`).toBeGreaterThanOrEqual(3);
  await expectNoHorizontalScroll(page);
  const dir = path.resolve(__dirname, '../.e2e-screens', test.info().project.name);
  mkdirSync(dir, { recursive: true });
  await page.setViewportSize({
    width: test.info().project.name === 'desktop' ? 1440 : 390,
    height: test.info().project.name === 'desktop' ? 900 : 844,
  });
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
}

test('public screens use the D v2 design', async ({ page }) => {
  for (const [route, name] of [
    ['/', 'home'],
    ['/clans', 'clans'],
    ['/login', 'login'],
    ['/register', 'register'],
    ['/forgot-password', 'forgot-password'],
    ['/install', 'install'],
  ] as const) {
    await page.goto(route);
    await check(page, name);
  }
  // Keyboard focus is visible (3px signal outline) on the first control.
  await page.goto('/login');
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineWidth);
  expect(parseFloat(outline)).toBeGreaterThanOrEqual(2);
});

test('signed-in player screens use the D v2 design', async ({ page, request }) => {
  test.setTimeout(90_000);
  const username = uniqueName('dsgn');
  await browserUser(page, username);
  await check(page, 'dashboard-new');
  await createProfileInBrowser(page, 'فرسان النيل Rami الطويل جداً', `GID-${username}`.slice(0, 24));
  for (const [route, name] of [
    ['/dashboard', 'dashboard'],
    ['/account', 'account'],
    ['/me/profile', 'me-profile'],
    ['/me/game-id', 'me-game-id'],
    ['/me/organizer', 'me-organizer'],
    [`/players/${username}`, 'player'],
    ['/clans/apply', 'clan-apply'],
  ] as const) {
    await page.goto(route);
    await check(page, name);
  }
  const clans = await request.get(`${E2E.webUrl}/api/v1/clans?limit=1`);
  const first = ((await clans.json()) as { items: { tag: string }[] }).items[0];
  if (first) {
    await page.goto(`/clans/${first.tag}`);
    await check(page, 'clan');
  }
});

test('staff screens use the D v2 design', async ({ page }) => {
  test.setTimeout(90_000);
  const owner = await ensureOwner();
  await signInWithCode(page, owner.username, owner.secret);
  for (const [route, name] of [
    ['/admin', 'admin'],
    ['/admin/clan-applications', 'admin-clan-applications'],
    ['/admin/game-id', 'admin-game-id'],
    ['/admin/organizers', 'admin-organizers'],
    ['/admin/mfa-resets', 'admin-mfa-resets'],
    ['/admin/staff', 'admin-staff'],
  ] as const) {
    await page.goto(route);
    await check(page, name);
  }
});

for (const [timezoneId, label] of [
  ['Africa/Cairo', 'Cairo time'],
  ['Europe/Istanbul', 'Istanbul time'],
] as const) {
  test(`times are shown in the viewer's zone: ${timezoneId}`, async ({ browser }) => {
    const context = await browser.newContext({ timezoneId, baseURL: E2E.webUrl });
    const page = await context.newPage();
    await browserUser(page, uniqueName('tz'));
    await page.goto('/account');
    // The session list shows "last active" with a time of day, labelled with the zone.
    await expect(page.getByText(label).first()).toBeVisible();
    await expect(page.locator('main').getByText(/\d\d:\d\d UTC/)).toHaveCount(0);
    const cookie = (await context.cookies()).find((c) => c.name === 'efp_tz');
    expect(cookie?.value).toBe(encodeURIComponent(timezoneId));
    await context.close();
  });
}
