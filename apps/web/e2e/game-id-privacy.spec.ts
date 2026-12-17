import { expect, test, type APIRequestContext } from '@playwright/test';
import { normalizeGameId } from '@efp/contracts';
import {
  apiActor,
  browserUser,
  createProfileInBrowser,
  e2eSql,
  grantRole,
  pngFile,
  resetRateLimits,
  uniqueName,
  uniqueTag,
} from './helpers';
import { E2E } from './env';

/**
 * Game ID privacy (owner policy, 17 Dec 2026): public pages and responses show the verification
 * status only. Hiding it in the browser is not enough, so this reads what the server sends: the
 * JSON API, the HTML document, and the React Server Components payload of a client navigation.
 *
 * An absence check proves nothing on an empty or error response, so every response must first be
 * a success, of the expected content type, and carry a marker of the page it should be.
 */
test.beforeEach(resetRateLimits);

type Kind = 'html' | 'rsc' | 'json';
const CONTENT_TYPE: Record<Kind, RegExp> = {
  html: /^text\/html\b/,
  rsc: /^text\/x-component\b/,
  json: /^application\/json\b/,
};

async function fetchChecked(
  req: APIRequestContext,
  path: string,
  kind: Kind,
  markers: string[],
  who: string,
): Promise<string> {
  // Next.js answers an RSC request only with its cache-busting `_rsc` parameter; for a request
  // with no router-state headers that parameter is empty (a bare RSC request is redirected to it).
  // Redirects are not followed, so a redirect or a sign-in bounce fails the status check.
  const url = kind === 'rsc' ? `${path}${path.includes('?') ? '&' : '?'}_rsc` : path;
  const res = await req.get(url, {
    headers: kind === 'rsc' ? { RSC: '1' } : {},
    maxRedirects: 0,
  });
  const where = `${who}: ${kind} ${path}`;
  expect(res.status(), where).toBe(200);
  expect(res.headers()['content-type'] ?? '', where).toMatch(CONTENT_TYPE[kind]);
  const body = await res.text();
  for (const m of markers) expect(body, `${where} lacks the page marker "${m}"`).toContain(m);
  return body;
}

test('public profile, clan page and roster never send the Game ID; owner access stays private', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  const owner = uniqueName('gpo');
  const displayName = `Privacy ${owner.slice(-6)}`;
  // A separator and mixed case, so the typed, upper, lower and normalized forms all differ.
  const gameId = `Prv-${owner.slice(-8)}-Id`.slice(0, 24);
  const forms = [
    ...new Set([
      gameId,
      gameId.toUpperCase(),
      gameId.toLowerCase(),
      normalizeGameId(gameId),
      normalizeGameId(gameId).toLowerCase(),
    ]),
  ];
  expect(forms.length).toBeGreaterThanOrEqual(4);

  await browserUser(page, owner);
  await createProfileInBrowser(page, displayName, gameId);
  // Setup only: the review itself has its own journey (verification.spec.ts). The two writes are
  // the ones a reviewer's decision makes: the identity row, and its mirror on the profile.
  await e2eSql(
    `UPDATE game_identities SET status = 'verified', verified_at = now()
       WHERE user_id = (SELECT id FROM users WHERE username = $1) AND superseded_at IS NULL`,
    [owner],
  );
  await e2eSql(
    `UPDATE player_profiles SET game_id_verified_at = now()
       WHERE user_id = (SELECT id FROM users WHERE username = $1)`,
    [owner],
  );

  // A real clan with the verified player in its roster (as its leader).
  const tag = uniqueTag();
  const clanName = `Privacy Clan ${tag}`;
  const origin = { Origin: E2E.webUrl };
  const logo = await page.request.post('/api/v1/media/images?kind=clan_logo', {
    headers: origin,
    multipart: { file: await pngFile() },
  });
  expect(logo.status(), await logo.text()).toBe(201);
  const app = await page.request.post('/api/v1/clan-applications', {
    headers: origin,
    data: {
      name: clanName,
      tag,
      logoMediaId: (await logo.json()).id,
      description: 'Game ID privacy check.',
      contactUrl: 'https://discord.gg/e2e',
    },
  });
  expect(app.status(), await app.text()).toBe(201);
  const admin = await apiActor(uniqueName('gpa'));
  await grantRole(admin, 'admin');
  const approve = await admin.api.post(
    `/api/v1/admin/clan-applications/${(await app.json()).id}/approve`,
  );
  expect(approve.status(), await approve.text()).toBe(200);

  const other = await apiActor(uniqueName('gpv'), { displayName: 'Viewer', countryCode: 'EG' });
  const anon = await browser.newContext({ baseURL: E2E.webUrl });

  const viewers = [
    ['signed out', anon.request],
    ['unrelated player', other.api],
    ['owner', page.request],
  ] as const;
  for (const [who, req] of viewers) {
    // The JSON the pages are built from: status only, and the player is in the roster.
    const profile = await fetchChecked(req, `/api/v1/players/${owner}`, 'json', [owner], who);
    const p = JSON.parse(profile);
    expect(p, who).not.toHaveProperty('gameId');
    expect(p.gameIdVerified, who).toBe(true);
    expect(p.clan?.tag, who).toBe(tag);

    const clan = await fetchChecked(req, `/api/v1/clans/${tag}`, 'json', [tag, owner], who);
    const member = (JSON.parse(clan).members as Record<string, unknown>[]).find(
      (m) => m.username === owner,
    );
    expect(member, `${who}: roster has the player`).toBeTruthy();
    expect(member!.gameIdVerified, who).toBe(true);
    expect(member, who).not.toHaveProperty('gameId');

    const bodies = [
      profile,
      clan,
      await fetchChecked(req, `/players/${owner}`, 'html', [displayName, 'ID verified'], who),
      await fetchChecked(req, `/players/${owner}`, 'rsc', [displayName, 'ID verified'], who),
      await fetchChecked(req, `/clans/${tag}`, 'html', [clanName, displayName], who),
      await fetchChecked(req, `/clans/${tag}`, 'rsc', [clanName, displayName], who),
      await fetchChecked(req, '/clans', 'html', [clanName], who),
      await fetchChecked(req, '/clans', 'rsc', [clanName], who),
    ];
    for (const body of bodies)
      for (const f of forms) expect(body, `${who}: "${f}" leaked`).not.toContain(f);
  }

  // What a visitor sees: the status and the privacy line, no owner link.
  const visitor = await anon.newPage();
  await visitor.goto(`/players/${owner}`);
  await expect(visitor.getByText('ID verified', { exact: true })).toBeVisible();
  await expect(visitor.getByText('The ID itself is private.', { exact: false })).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'See or change your Game ID' })).toHaveCount(0);

  // The owner: the same public page plus a link to the private view, which has the full ID.
  await page.goto(`/players/${owner}`);
  await expect(page.locator('main')).not.toContainText(gameId);
  await page.getByRole('link', { name: 'See or change your Game ID' }).click();
  await expect(page).toHaveURL(/\/me\/profile$/);
  await expect(page.getByLabel('Game ID (User ID)')).toHaveValue(gameId);
  await page.goto('/dashboard');
  await expect(page.locator('main')).toContainText(gameId);
  const mine = await page.request.get('/api/v1/me/player-profile');
  expect(mine.status()).toBe(200);
  expect((await mine.json()).gameId).toBe(gameId);

  await anon.close();
  await other.api.dispose();
  await admin.api.dispose();
});
