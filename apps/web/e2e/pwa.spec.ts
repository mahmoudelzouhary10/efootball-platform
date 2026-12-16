import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ensureOwner, resetRateLimits, signInWithCode } from './helpers';

/** P02-03: installable PWA; the service worker never stores anything private. */
test.beforeEach(resetRateLimits);

async function swReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first load isn't controlled yet; a reload is.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

/** Every URL in every cache, with the content type of what is stored. */
async function cacheContents(page: Page): Promise<{ cache: string; url: string; type: string }[]> {
  return page.evaluate(async () => {
    const out: { cache: string; url: string; type: string }[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        out.push({ cache: name, url: req.url, type: res?.headers.get('content-type') ?? '' });
      }
    }
    return out;
  });
}

test('manifest and icons make the app installable', async ({ page, request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m).toMatchObject({
    display: 'standalone',
    start_url: '/dashboard?source=pwa',
    scope: '/',
    lang: 'en',
  });
  const purposes = (m.icons as { src: string; sizes: string; purpose: string }[]).map(
    (i) => `${i.sizes}:${i.purpose}`,
  );
  expect(purposes).toEqual(
    expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']),
  );
  for (const icon of m.icons as { src: string }[]) {
    const r = await request.get(icon.src);
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toContain('image/png');
  }
  expect((await request.get('/icons/apple-touch-icon.png')).status()).toBe(200);
  expect((await request.get('/sw.js')).headers()['cache-control']).toContain('no-cache');

  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/manifest.webmanifest',
  );
  await swReady(page);
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as {
    installabilityErrors: { errorId: string }[];
  };
  // Playwright's contexts are incognito, which Chrome reports as its own reason; nothing else.
  expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);
});

test('offline: navigations show the offline page; the site works again online', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await swReady(page);
  await context.setOffline(true);
  await page.goto('/clans').catch(() => undefined);
  await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: "You're offline" })).toHaveCount(0);
});

test('Cache Storage holds no page, no API response and no account data after a staff session', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const context: BrowserContext = await browser.newContext();
  const page = await context.newPage();
  const owner = await ensureOwner();
  await signInWithCode(page, owner.username, owner.secret);
  await swReady(page);
  for (const p of [
    '/dashboard',
    '/account',
    '/admin',
    '/admin/staff',
    '/admin/game-id',
    '/me/game-id',
    '/me/organizer',
    '/clans',
  ]) {
    await page.goto(p);
  }
  await page.evaluate(() => fetch('/api/v1/auth/me').then((r) => r.text()));
  await page.evaluate(() => fetch('/api/v1/admin/system-health').then((r) => r.text()));

  const entries = await cacheContents(page);
  expect(entries.length).toBeGreaterThan(0);
  for (const e of entries) {
    const u = new URL(e.url);
    const allowed =
      u.pathname.startsWith('/_next/static/') ||
      u.pathname.startsWith('/fonts/') ||
      u.pathname.startsWith('/icons/') ||
      u.pathname === '/offline.html';
    expect(allowed, `unexpected cache entry ${u.pathname}`).toBe(true);
    expect(u.pathname.startsWith('/api/')).toBe(false);
    if (u.pathname !== '/offline.html') expect(e.type).not.toContain('text/html');
  }
  // The offline page has no account data in it.
  const offline = await page.evaluate(
    async () => (await (await caches.match('/offline.html'))?.text()) ?? '',
  );
  expect(offline).not.toContain(owner.username);
  // Authenticated API responses forbid storage at the source too.
  const headers = await page.evaluate(async () =>
    (await fetch('/api/v1/auth/me')).headers.get('cache-control'),
  );
  expect(headers).toBe('no-store');
  await context.close();
});

test('a new version waits, the page offers Reload, and the reload switches to it', async ({
  page,
}) => {
  await page.goto('/');
  await swReady(page);
  // A changed script URL is an update for the browser, like a changed sw.js after a deploy.
  await page.evaluate(() =>
    navigator.serviceWorker.register('/sw.js?release=next', { scope: '/' }),
  );
  const prompt = page.getByRole('status').filter({ hasText: 'A new version is available.' });
  await expect(prompt).toBeVisible({ timeout: 15_000 });
  // It waits: the page is still controlled by the old version until the user chooses.
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).not.toContain(
    'release=next',
  );
  await prompt.getByRole('button', { name: 'Reload' }).click();
  await expect
    // The reload is a navigation; a read during it is retried.
    .poll(
      () =>
        page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? '').catch(() => ''),
      {
        timeout: 15_000,
      },
    )
    .toContain('release=next');
  // (No check that the prompt is gone afterwards: the app registers /sw.js again on load,
  // which differs from this test's ?release=next URL and so counts as one more update. In a
  // real deploy the URL never changes and only a changed file triggers the prompt.)
});
