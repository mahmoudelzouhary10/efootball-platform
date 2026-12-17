import { expect, test } from '@playwright/test';
import {
  apiActor,
  browserUser,
  createProfileInBrowser,
  resetRateLimits,
  uniqueName,
} from './helpers';
import { E2E } from './env';

/**
 * Game ID privacy (owner policy, 17 Dec 2026): a public profile shows the verification status
 * only. Hiding it in the browser is not enough, so this reads what the server sends: the HTML
 * document and the React Server Components payload a client navigation fetches.
 */
test.beforeEach(resetRateLimits);

test('the public profile never sends the Game ID, to anyone; the owner still sees it privately', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const owner = uniqueName('gpo');
  const gameId = `PRV-${uniqueName('x').replace(/_/g, '').toUpperCase()}`.slice(0, 24);
  const forms = [gameId, gameId.toLowerCase(), gameId.replace(/[^A-Z0-9]/gi, '')];

  await browserUser(page, owner);
  await createProfileInBrowser(page, owner, gameId);

  const other = await apiActor(uniqueName('gpv'), { displayName: 'Viewer', countryCode: 'EG' });
  const anon = await browser.newContext({ baseURL: E2E.webUrl });

  const viewers = [
    ['signed out', anon.request],
    ['another player', other.api],
    ['the owner', page.request],
  ] as const;
  for (const [who, req] of viewers) {
    for (const path of [`/players/${owner}`, `/clans`]) {
      const html = await (await req.get(path)).text();
      const rsc = await (await req.get(path, { headers: { RSC: '1' } })).text();
      expect(html.length, `${who} ${path} html`).toBeGreaterThan(500);
      for (const f of forms) {
        expect(html, `${who}: ${path} HTML has the ID`).not.toContain(f);
        expect(rsc, `${who}: ${path} RSC payload has the ID`).not.toContain(f);
      }
    }
  }

  // What the visitor sees: the status, the privacy line, no owner link.
  const visitor = await anon.newPage();
  await visitor.goto(`/players/${owner}`);
  await expect(visitor.getByText('ID not verified', { exact: true })).toBeVisible();
  await expect(visitor.getByText('The ID itself is private.', { exact: false })).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'See or change your Game ID' })).toHaveCount(0);

  // The owner: the same public page, plus a link to the private view, which shows the ID.
  await page.goto(`/players/${owner}`);
  await expect(page.locator('main')).not.toContainText(gameId);
  await page.getByRole('link', { name: 'See or change your Game ID' }).click();
  await expect(page).toHaveURL(/\/me\/profile$/);
  await expect(page.getByLabel('Game ID (User ID)')).toHaveValue(gameId);
  await page.goto('/dashboard');
  await expect(page.locator('main')).toContainText(gameId);

  await anon.close();
  await other.api.dispose();
});
