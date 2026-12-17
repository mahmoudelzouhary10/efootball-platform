import { expect, request, test, type Page, type Request } from '@playwright/test';
import {
  apiActor,
  browserUser,
  e2eSql,
  ensureOwner,
  freshCode,
  linkFromMail,
  PASSWORD,
  resetRateLimits,
  signInWithCode,
  uniqueName,
} from './helpers';
import { E2E } from './env';

/**
 * Viewer time zone (P02-06): full UTC instants shown in the browser's zone. The first visit has
 * no zone cookie, so the page refreshes softly once; that refresh must keep typed input, never
 * resubmit anything and never loop.
 */
test.beforeEach(resetRateLimits);

const isRefresh = (r: Request) =>
  r.method() === 'GET' && r.headers()['rsc'] === '1' && !r.headers()['next-router-prefetch'];

function countRefreshes(page: Page) {
  const seen: string[] = [];
  page.on('request', (r) => isRefresh(r) && seen.push(r.url()));
  return seen;
}

const fmt = (iso: string, timeZone: string) =>
  `${new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', timeZone }).format(new Date(iso))}`;

test('first visit without a zone cookie: one soft refresh, then the viewer zone', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ timezoneId: 'Africa/Cairo', baseURL: E2E.webUrl });
  expect((await ctx.cookies()).some((c) => c.name === 'efp_tz')).toBe(false);
  const page = await ctx.newPage();
  const refreshes = countRefreshes(page);
  await page.goto('/');
  await expect
    .poll(async () => (await ctx.cookies()).find((c) => c.name === 'efp_tz')?.value)
    .toBe('Africa%2FCairo');
  await page.waitForTimeout(1500);
  expect(refreshes.length).toBe(1);
  // Next page load: the server already knows the zone, so no refresh at all.
  refreshes.length = 0;
  await page.reload();
  await page.waitForTimeout(1500);
  expect(refreshes.length).toBe(0);
  await ctx.close();
});

test('a browser that refuses the cookie refreshes at most once (no loop)', async ({ browser }) => {
  const ctx = await browser.newContext({ timezoneId: 'Europe/Istanbul', baseURL: E2E.webUrl });
  await ctx.addInitScript(() => {
    Object.defineProperty(Document.prototype, 'cookie', {
      configurable: true,
      get: () => '',
      set: () => {},
    });
  });
  const page = await ctx.newPage();
  const refreshes = countRefreshes(page);
  await page.goto('/');
  await page.waitForTimeout(3000);
  expect(refreshes.length).toBeLessThanOrEqual(1);
  await expect(page.locator('h1')).toBeVisible();
  await ctx.close();
});

test('the one refresh keeps typed input and submits nothing by itself', async ({ browser }) => {
  const ctx = await browser.newContext({ timezoneId: 'Europe/Istanbul', baseURL: E2E.webUrl });
  const page = await ctx.newPage();
  // Hold the refresh for a while so the typing happens while it is in flight.
  await page.route('**/*', async (route) => {
    if (isRefresh(route.request())) await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  const refreshes = countRefreshes(page);
  const posts: string[] = [];
  page.on(
    'request',
    (r) => r.method() === 'POST' && r.url().includes('/api/') && posts.push(r.url()),
  );
  const username = uniqueName('tzin');
  await page.goto('/register');
  await page.getByLabel('Email').fill(`${username}@example.com`);
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(PASSWORD);
  await expect.poll(() => refreshes.length).toBe(1);
  await page.waitForLoadState('networkidle');
  await expect(page.getByLabel('Email')).toHaveValue(`${username}@example.com`);
  await expect(page.getByLabel('Username')).toHaveValue(username);
  await expect(page.getByLabel('Password')).toHaveValue(PASSWORD);
  expect(posts).toEqual([]);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect.poll(() => posts.filter((u) => u.endsWith('/auth/register')).length).toBe(1);
  await page.waitForTimeout(1000);
  expect(posts.filter((u) => u.endsWith('/auth/register'))).toHaveLength(1);
  await ctx.close();
});

test('a date across midnight follows the viewer, not UTC', async ({ browser }) => {
  const ctx = await browser.newContext({ timezoneId: 'Europe/Istanbul', baseURL: E2E.webUrl });
  const page = await ctx.newPage();
  const username = uniqueName('tzmid');
  await browserUser(page, username);
  // A second session, signed in elsewhere and never used again, so the server never touches it.
  // (The browser's own session is refreshed to "now" on every request once 5 minutes have passed,
  // so a fixed instant written to it only held while that instant was still in the future.)
  const other = await request.newContext({
    baseURL: E2E.webUrl,
    extraHTTPHeaders: { Origin: E2E.webUrl },
  });
  const login = await other.post('/api/v1/auth/login', {
    data: { identifier: username, password: PASSWORD },
  });
  expect(login.status(), await login.text()).toBe(200);
  await other.dispose();
  // That session was last seen at 22:30 UTC on 17 Dec: 01:30 on 18 Dec in Istanbul.
  const updated = await e2eSql(
    `update sessions set last_seen_at = '2026-12-17T22:30:00Z'
       where id = (select id from sessions where user_id = (select id from users where username = $1)
                   order by created_at desc limit 1)
     returning id`,
    [username],
  );
  expect(updated).toHaveLength(1);
  await page.goto('/account');
  await expect(page.getByText('18 Dec 2026, 01:30 Istanbul time')).toBeVisible();
  await expect(page.getByText(/17 Dec 2026, 22:30/)).toHaveCount(0);
  // The same instant for a UTC viewer.
  const utc = await browser.newContext({
    timezoneId: 'UTC',
    baseURL: E2E.webUrl,
    storageState: await ctx.storageState(),
  });
  const utcPage = await utc.newPage();
  await utcPage.context().addCookies([{ name: 'efp_tz', value: 'UTC', url: E2E.webUrl }]);
  await utcPage.goto('/account');
  await expect(utcPage.getByText('17 Dec 2026, 22:30 UTC')).toBeVisible();
  await utc.close();
  await ctx.close();
});

test('a recovery deadline is shown in the reviewer zone (Istanbul)', async ({ browser }) => {
  test.setTimeout(120_000);
  const player = await apiActor(uniqueName('tzrec'));
  const { secret } = (await (await player.api.post('/api/v1/auth/mfa/enroll')).json()) as {
    secret: string;
  };
  expect(
    (
      await player.api.post('/api/v1/auth/mfa/enroll/confirm', {
        data: { code: await freshCode(secret) },
      })
    ).status(),
  ).toBe(200);
  const playerCtx = await browser.newContext({ baseURL: E2E.webUrl });
  const page = await playerCtx.newPage();
  await page.goto('/login');
  await page.getByLabel('Email or username').fill(player.username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Lost your phone and your recovery codes?' }).click();
  await page.getByLabel('What happened?').fill('Phone lost on the way home, codes were on it.');
  await page.getByRole('button', { name: 'Send the request' }).click();
  await expect(page.getByText(/Check your email/)).toBeVisible();
  await page.goto(await linkFromMail(`${player.username}@example.com`, '/mfa-reset/confirm'));
  await page.getByRole('button', { name: 'Yes, I asked for this' }).click();
  await expect(page.getByText(/A member of the platform team will review/)).toBeVisible();

  const ownerCtx = await browser.newContext({ timezoneId: 'Europe/Istanbul', baseURL: E2E.webUrl });
  const ownerPage = await ownerCtx.newPage();
  const owner = await ensureOwner();
  await signInWithCode(ownerPage, owner.username, owner.secret);
  await ownerPage.goto('/admin/mfa-resets');
  const item = ownerPage.getByRole('listitem').filter({ hasText: player.username });
  await item.getByRole('button', { name: 'Approve' }).click();
  const dialog = ownerPage.getByRole('dialog', {
    name: `Approve the reset for ${player.username}`,
  });
  await dialog.getByLabel('Reason').fill('Confirmed on a video call with the player');
  await dialog.getByRole('button', { name: 'Approve' }).click();
  const stepUp = ownerPage.getByRole('dialog', { name: "Confirm it's you" });
  if (await stepUp.isVisible().catch(() => false)) {
    await stepUp.getByLabel('Code', { exact: true }).fill(await freshCode(owner.secret));
    await stepUp.getByRole('button', { name: 'Confirm' }).click();
  }
  await expect(item.getByText('Approved, waiting')).toBeVisible();
  const [row] = await e2eSql(
    `select executes_at from mfa_reset_requests where user_id = (select id from users where username = $1) order by created_at desc limit 1`,
    [player.username],
  );
  const iso = new Date(row!.executes_at as string).toISOString();
  await expect(
    item.getByText(`Happens on ${fmt(iso, 'Europe/Istanbul')} Istanbul time`),
  ).toBeVisible();
  await expect(item.getByText(/Happens on .* UTC/)).toHaveCount(0);
  await ownerCtx.close();
  await playerCtx.close();
});
