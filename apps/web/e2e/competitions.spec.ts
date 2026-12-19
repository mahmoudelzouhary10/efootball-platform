import { expect, test } from '@playwright/test';
import {
  closeAndDraw,
  closesNow,
  competitionBody,
  drawOf,
  finalize,
  opensNow,
  openCompetition,
  organizer,
  shot,
} from './competition-helpers';
import {
  apiActor,
  browserUser,
  createProfileInBrowser,
  e2eSql,
  expectNoHorizontalScroll,
  resetRateLimits,
  signInWithCode,
  uniqueName,
  uniqueTag,
} from './helpers';

/**
 * P03-08: the competition web experience on the real API. Results are written only through the
 * internal finalization interface (a test fixture process); the web app has no result route.
 * Long journeys run on the desktop project; the layout checks set their own widths.
 */
const NOT_FOUND = 'Page not found';

test.beforeEach(async () => {
  await resetRateLimits();
});

const desktopOnly = () =>
  test.skip(test.info().project.name !== 'desktop', 'journeys run once, on the desktop project');

async function players(prefix: string, count: number, arabic = false) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    await resetRateLimits();
    const name = uniqueName(prefix);
    out.push(
      await apiActor(name, {
        displayName:
          arabic && i === 0 ? 'محمد عبد الرحمن الطويل' : `Player ${i + 1} ${name}`.slice(0, 24),
        countryCode: 'EG',
      }),
    );
  }
  return out;
}

test('organizer creates a knockout in the wizard; a player sees blockers, registers, and follows the draw', async ({
  browser,
}) => {
  desktopOnly();
  test.setTimeout(300_000);
  const orgName = uniqueName('orgw');
  const org = await organizer(orgName);
  const slug = uniqueName('ko').toLowerCase();

  // ── Organizer: the wizard ─────────────────────────────────────────────────
  const orgCtx = await browser.newContext();
  const o = await orgCtx.newPage();
  await signInWithCode(o, orgName, org.secret);
  await o.goto('/me/competitions');
  await o.getByRole('link', { name: 'New competition' }).first().click();
  await o.getByLabel('Name').fill('Nile Knockout Cup');
  await o.getByLabel('Web address').fill(slug);
  await o.getByRole('button', { name: 'Continue' }).click();
  await o.getByLabel('Places').fill('16');
  await o.getByRole('button', { name: 'Continue' }).click();
  await o.getByRole('button', { name: 'Continue' }).click();
  await o.getByLabel('Description').fill('Knockout for the Nile community. بطولة خروج المغلوب.');
  await o.getByRole('button', { name: 'Continue' }).click();
  await expect(o.getByText("The plan fits the platform's rules.")).toBeVisible();
  await expect(o.getByText('Rounds')).toBeVisible();
  await shot(o, 'wizard-review-desktop');
  await o.getByRole('button', { name: 'Create draft' }).click();
  await expect(o).toHaveURL(new RegExp(`/competitions/${slug}/manage$`));
  await o.getByRole('button', { name: 'Publish' }).click();
  await o.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(o.getByText('Open registration').first()).toBeVisible();
  await opensNow(slug);
  await o.reload();
  await o.getByRole('button', { name: 'Open registration' }).click();
  await expect(o.getByText(/Registration open: 0 of 16/)).toBeVisible();
  await shot(o, 'manage-open-desktop');

  // ── A player with no profile: the blocker, then registration ────────────────
  const pCtx = await browser.newContext();
  const p = await pCtx.newPage();
  const playerName = uniqueName('pl');
  await browserUser(p, playerName);
  await p.goto(`/competitions/${slug}`);
  await expect(p.getByRole('heading', { level: 1, name: 'Nile Knockout Cup' })).toBeVisible();
  await expect(p.getByText('Create your player profile first')).toBeVisible();
  await expect(p.getByText("You can't register yet")).toBeVisible();
  await shot(p, 'competition-blocked-desktop');
  await createProfileInBrowser(
    p,
    'نور الدين Player',
    `E2E-${playerName.toUpperCase()}`.slice(0, 24),
  );
  await p.goto(`/competitions/${slug}`);
  await expect(p.getByText('You can register', { exact: true })).toBeVisible();
  await p.getByRole('button', { name: 'Register' }).click();
  await expect(p.getByText('You: confirmed')).toBeVisible();
  await expect(p.getByText('The draw comes next.', { exact: false })).toBeVisible();

  // Twelve more entries through the API: 13 in all, so the bracket of 16 has 3 byes.
  for (const pl of await players('kp', 12, true)) {
    expect((await pl.api.post(`/api/v1/competitions/${slug}/entries`)).status()).toBe(201);
  }

  // ── Organizer closes, seeds and draws in the dashboard ────────────────────
  await closesNow(slug);
  await o.reload();
  await o.getByRole('button', { name: 'Close registration' }).click();
  await o.getByRole('button', { name: 'Start seeding' }).click();
  await o.getByRole('button', { name: 'Publish seeds' }).click();
  await expect(o.getByRole('button', { name: 'Run the draw' })).toBeVisible();
  await o.getByRole('button', { name: 'Run the draw' }).click();
  await expect(o.getByText('The draw is published')).toBeVisible();

  // ── Bracket: byes, waiting slots, the player's own path ──────────────────
  await p.goto(`/competitions/${slug}/bracket`);
  await expect(
    p.getByText('Bye: goes through without a match').filter({ visible: true }),
  ).toHaveCount(3);
  await expect(p.getByText(/^Following/)).toBeVisible();
  await expectNoHorizontalScroll(p);
  await shot(p, 'bracket-desktop');

  // Two first-round results through the internal interface; winners move on, nothing else.
  const draw = await drawOf(p.request, slug);
  const myEntry = (
    (await (await p.request.get(`/api/v1/competitions/${slug}/participation`)).json()) as {
      entry: { id: string };
    }
  ).entry.id;
  // Results elsewhere in the bracket: the player's own match stays open.
  const r1 = draw.stages[0]!.fixtures.filter(
    (f) => f.round === 1 && f.status === 'scheduled' && f.home !== myEntry && f.away !== myEntry,
  );
  await finalize(p.request, slug, [
    { fixtureId: r1[0]!.id, home: 2, away: 1 },
    { fixtureId: r1[1]!.id, home: 1, away: 1, outcome: 'away' },
  ]);
  await p.reload();
  await expect(
    p.locator('.score').filter({ visible: true }).filter({ hasText: /^2$/ }).first(),
  ).toBeVisible();
  await p.goto(`/competitions/${slug}/fixtures`);
  await expect(p.getByText('Confirmed').first()).toBeVisible();
  await expect(p.getByText('Waiting for opponents').first()).toBeVisible();
  await expect(p.getByText('Bye').first()).toBeVisible();
  await p.goto(`/competitions/${slug}`);
  await expect(p.getByText(/^Next: /)).toBeVisible();
  await shot(p, 'competition-player-desktop');
  await p.goto(`/competitions/${slug}/rules`);
  await expect(p.getByText('Draw publication')).toBeVisible();
  await expect(p.getByText(/^[0-9a-f]{64}$/)).toBeVisible();

  // Mobile widths of the same pages.
  for (const width of [360, 390, 430]) {
    await p.setViewportSize({ width, height: 844 });
    for (const path of ['', '/bracket', '/fixtures', '/entrants', '/rules']) {
      await p.goto(`/competitions/${slug}${path}`);
      await expectNoHorizontalScroll(p);
    }
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`/competitions/${slug}/bracket`);
  await expect(p.getByRole('tab', { name: 'Round of 16' })).toBeVisible();
  await shot(p, 'bracket-390');
  await p.goto(`/competitions/${slug}`);
  await shot(p, 'competition-player-390');
  await o.setViewportSize({ width: 390, height: 844 });
  await o.goto(`/competitions/${slug}/manage`);
  await expectNoHorizontalScroll(o);
  await shot(o, 'manage-390');
  await orgCtx.close();
  await pCtx.close();
});

test('full competition: the waiting list, promotion on withdrawal, manual approval', async ({
  browser,
}) => {
  desktopOnly();
  test.setTimeout(200_000);
  const org = await organizer(uniqueName('orgf'));
  const slug = uniqueName('full').toLowerCase();
  await openCompetition(
    org,
    competitionBody(
      slug,
      {},
      { capacity: 2, registration: { approval: 'automatic', waitingList: true } },
    ),
  );
  const [a, b] = await players('fa', 2);
  for (const x of [a!, b!])
    expect((await x.api.post(`/api/v1/competitions/${slug}/entries`)).status()).toBe(201);

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const me = uniqueName('wl');
  await browserUser(page, me);
  await createProfileInBrowser(page, 'Waiting Player', `E2E-${me.toUpperCase()}`.slice(0, 24));
  await page.goto(`/competitions/${slug}`);
  await expect(page.getByText('Every place is taken: you can join the waiting list')).toBeVisible();
  await page.getByRole('button', { name: 'Join the waiting list' }).click();
  await expect(page.getByText('You: waiting list, place 1')).toBeVisible();
  await page.goto(`/competitions/${slug}/entrants`);
  await expect(page.getByRole('heading', { name: 'Waiting list' })).toBeVisible();
  await shot(page, 'entrants-waitlist-desktop');

  // A confirmed player withdraws: the first on the waiting list moves up.
  expect(
    (await a!.api.post(`/api/v1/competitions/${slug}/entries/me/withdraw`, { data: {} })).status(),
  ).toBe(200);
  await page.goto(`/competitions/${slug}`);
  await expect(page.getByText('You: confirmed')).toBeVisible();

  // Withdrawing in the browser.
  await page.getByRole('button', { name: 'Withdraw' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw' }).click();
  await expect(page.getByText('You can register', { exact: true })).toBeVisible();

  // Manual approval: the entry waits, the organizer approves in the dashboard.
  const slug2 = uniqueName('appr').toLowerCase();
  await openCompetition(
    org,
    competitionBody(slug2, {}, { registration: { approval: 'manual', waitingList: true } }),
  );
  await page.goto(`/competitions/${slug2}`);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('You: waiting for approval')).toBeVisible();
  const oCtx = await browser.newContext();
  const o = await oCtx.newPage();
  await signInWithCode(o, org.username, org.secret);
  await o.goto(`/competitions/${slug2}/manage`);
  await expect(o.getByText('1 registration waits for your decision')).toBeVisible();
  await shot(o, 'manage-approvals-desktop');
  await o.getByRole('button', { name: 'Approve' }).click();
  await expect(o.getByRole('tab', { name: /Confirmed 1/ })).toBeVisible();
  await page.reload();
  await expect(page.getByText('You: confirmed')).toBeVisible();
  await ctx.close();
  await oCtx.close();
});

/** Clan names and tags are unique, so callers build both from a fresh tag (safe on a retry). */
async function makeClan(tag: string, name: string, leader: string, members: string[]) {
  const [c] = await e2eSql(
    `INSERT INTO clans (name, tag, description, contact_url) VALUES ($1, $2, 'A clan', 'https://example.com/c') RETURNING id`,
    [name, tag],
  );
  for (const [i, u] of [leader, ...members].entries()) {
    await e2eSql(
      `INSERT INTO clan_memberships (clan_id, player_id, role)
         SELECT $1, p.id, $3 FROM player_profiles p JOIN users u ON u.id = p.user_id WHERE u.username = $2`,
      [c!.id, u, i === 0 ? 'leader' : 'member'],
    );
  }
}

test('clan competition: the leader registers a roster, names a captain, and the roster locks', async ({
  browser,
}) => {
  desktopOnly();
  test.setTimeout(240_000);
  const org = await organizer(uniqueName('orgc'));
  const slug = uniqueName('clan').toLowerCase();
  await openCompetition(
    org,
    competitionBody(
      slug,
      { entryType: 'clan', name: 'Arab Clan League' },
      {
        format: { type: 'round_robin', legs: 1 },
        capacity: 4,
        gamesPerEncounter: 2,
        roster: { min: 2, max: 4, lock: 'registration_close', lateAdditions: 1 },
      },
    ),
  );
  // The browser user leads a clan with an Arabic name and a long member name.
  const leader = uniqueName('lead');
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await browserUser(page, leader);
  await createProfileInBrowser(page, 'Clan Leader', `E2E-${leader.toUpperCase()}`.slice(0, 24));
  const mates = await players('cm', 3, true);
  const tag = uniqueTag();
  await makeClan(
    tag,
    `فرسان النيل الذهبية ${tag}`,
    leader,
    mates.map((m) => m.username),
  );
  // Two more clans through the API.
  const others = [];
  for (let k = 0; k < 2; k += 1) {
    const [l, m1, m2] = await players(`oc${k}`, 3);
    const t2 = uniqueTag();
    await makeClan(t2, `Rival Clan ${t2}`, l!.username, [m1!.username, m2!.username]);
    others.push({ l: l!, tag: t2, roster: [m1!.username, m2!.username] });
  }

  await page.goto(`/competitions/${slug}`);
  await expect(page.getByText('You can register', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Register your clan' }).click();
  await expect(page.getByRole('heading', { name: 'Choose the roster' })).toBeVisible();
  await page.getByLabel(/Player 2/).check();
  await page.getByLabel(/محمد عبد الرحمن/).check();
  await expect(page.getByText('2 selected (needs 2 to 4)')).toBeVisible();
  await shot(page, 'clan-register-desktop');
  await page.getByRole('button', { name: 'Register the clan' }).click();
  await expect(page.getByText('Roster: 2 of 4')).toBeVisible();
  await page
    .getByRole('button', { name: /^Make .* captain$/ })
    .first()
    .click();
  await expect(page.getByText('Captain', { exact: true })).toBeVisible();
  await page.getByLabel('Add a clan member').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('Roster: 3 of 4')).toBeVisible();
  await shot(page, 'clan-roster-desktop');
  for (const x of others) {
    const r = await x.l.api.post(`/api/v1/competitions/${slug}/clan-entries`, {
      data: { clanTag: x.tag, roster: x.roster },
    });
    expect(r.status(), await r.text()).toBe(201);
  }

  // Close: rosters lock; the page says so and offers no roster edits.
  await closeAndDraw(org, slug);
  await page.goto(`/competitions/${slug}/clan`);
  await expect(page.getByText('The roster is locked.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Remove .* from the roster$/ })).toHaveCount(0);
  await page.goto(`/competitions/${slug}/entrants`);
  await page.getByText(/^Roster: 3 players$/).click();
  await expect(page.getByText('Locked').first()).toBeVisible();
  await shot(page, 'entrants-clan-desktop');

  // Standings: provisional until every encounter is final; clans ranked by games.
  const draw = await drawOf(page.request, slug);
  const fx = draw.stages[0]!.fixtures;
  await finalize(page.request, slug, [
    { fixtureId: fx[0]!.id, home: 2, away: 0, homeGoals: 3, awayGoals: 9 },
  ]);
  await page.goto(`/competitions/${slug}/bracket`);
  await expect(page.getByText('Provisional').first()).toBeVisible();
  await expect(
    page.getByText('Clans are ranked by individual games won, never by football goals.'),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, 'standings-clan-desktop');
  for (const width of [360, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/bracket', '/entrants', '/clan', '']) {
      await page.goto(`/competitions/${slug}${path}`);
      await expectNoHorizontalScroll(page);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/competitions/${slug}/clan`);
  await shot(page, 'clan-roster-390');
  await page.goto(`/competitions/${slug}/bracket`);
  await shot(page, 'standings-clan-390');
  await ctx.close();
});

test('league: a title tie opens a sporting playoff, then the table is final with the playoff placing', async ({
  page,
}) => {
  desktopOnly();
  test.setTimeout(200_000);
  const org = await organizer(uniqueName('orgl'));
  const slug = uniqueName('lg').toLowerCase();
  await openCompetition(
    org,
    competitionBody(
      slug,
      { name: 'Weekend League' },
      { format: { type: 'round_robin', legs: 1 }, capacity: 8 },
    ),
  );
  for (const pl of await players('lp', 4)) {
    expect((await pl.api.post(`/api/v1/competitions/${slug}/entries`)).status()).toBe(201);
  }
  await closeAndDraw(org, slug);
  const fx = (await drawOf(page.request, slug)).stages[0]!.fixtures;
  // Every match drawn 1–1: four-way tie for the title.
  await finalize(
    page.request,
    slug,
    fx.map((f) => ({ fixtureId: f.id, home: 1, away: 1 })),
  );
  await page.goto(`/competitions/${slug}/bracket`);
  await expect(page.getByText('Playoff to play')).toBeVisible();
  await expect(page.getByText(/Playoff for 1st place, 4 entries/)).toBeVisible();
  await expect(page.getByText('Being played', { exact: true })).toBeVisible();
  await shot(page, 'standings-playoff-open-desktop');

  // Play the playoff (lowest entry id wins each game) until it settles.
  for (let round = 0; round < 6; round += 1) {
    const d = await drawOf(page.request, slug);
    const open = d.stages
      .filter((s) => s.type === 'playoff')
      .flatMap((s) => s.fixtures.filter((f) => f.status === 'scheduled'));
    if (!open.length) break;
    await finalize(
      page.request,
      slug,
      open.map((f) => ({
        fixtureId: f.id,
        home: 1,
        away: 0,
        outcome: f.home! < f.away! ? 'home' : 'away',
      })),
    );
  }
  await page.reload();
  await expect(page.getByText('Final', { exact: true })).toBeVisible();
  await expect(page.getByText('Settled', { exact: true })).toBeVisible();
  await shot(page, 'standings-final-desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expectNoHorizontalScroll(page);
  await shot(page, 'standings-final-390');
});

test('organizer tools: staff, a rule exception after the freeze, check-in; groups then knockout', async ({
  browser,
}) => {
  desktopOnly();
  test.setTimeout(240_000);
  const org = await organizer(uniqueName('orgt'));
  const slug = uniqueName('ci').toLowerCase();
  const now = Date.now();
  await openCompetition(
    org,
    competitionBody(
      slug,
      {
        name: 'Gulf Groups Cup',
        entryCheckInOpensAt: new Date(now + 3 * 3_600_000).toISOString(),
        entryCheckInClosesAt: new Date(now + 4 * 3_600_000).toISOString(),
      },
      {
        entryCheckIn: true,
        format: {
          type: 'groups_knockout',
          groupCount: 2,
          groupLegs: 1,
          qualifiersPerGroup: 2,
          groupDraw: 'snake',
        },
        capacity: 8,
      },
    ),
  );
  const ref = await players('ref', 1);
  const entrants = await players('gp', 8);
  for (const pl of entrants) {
    expect((await pl.api.post(`/api/v1/competitions/${slug}/entries`)).status()).toBe(201);
  }
  const oCtx = await browser.newContext();
  const o = await oCtx.newPage();
  await signInWithCode(o, org.username, org.secret);
  await o.goto(`/competitions/${slug}/manage`);
  // Staff: appoint a referee.
  await o.getByRole('button', { name: 'Appoint' }).click();
  const dialog = o.getByRole('dialog');
  await dialog.getByLabel('Username').fill(ref[0]!.username);
  await dialog.getByLabel('Reason').fill('Experienced referee for the group stage');
  await dialog.getByRole('button', { name: 'Appoint' }).click();
  await expect(o.getByText(`@${ref[0]!.username}`)).toBeVisible();
  // A critical change after registration opened goes to a rule exception.
  await o.getByRole('button', { name: 'Change' }).click();
  await o.getByLabel('Kind of change').selectOption('exception');
  await o.getByLabel('Places').fill('12');
  await o.getByLabel('What changes').fill('Twelve places instead of eight');
  await o.locator('#exc-reason').fill('More clubs asked to take part this season');
  await o.getByLabel('Rounds affected').fill('None played yet');
  await o.getByLabel('Who is affected').fill('All registered players');
  await o.getByRole('button', { name: 'Request rule exception' }).click();
  await expect(o.getByText('Waiting for a decision')).toBeVisible();
  await shot(o, 'manage-exception-desktop');
  // Withdraw it again (the organizer can).
  await o.getByRole('button', { name: 'Withdraw request' }).click();
  await o.getByRole('dialog').getByLabel('Why').fill('Decided to keep eight places');
  await o.getByRole('dialog').getByRole('button', { name: 'Withdraw request' }).click();
  await expect(o.getByText('Waiting for a decision')).toHaveCount(0);

  // Close, open check-in, a player checks in in the browser.
  await closesNow(slug);
  await o.reload();
  await o.getByRole('button', { name: 'Close registration' }).click();
  await e2eSql(
    `UPDATE competitions SET entry_check_in_opens_at = now() - interval '10 seconds' WHERE slug = $1`,
    [slug],
  );
  await o.reload();
  await o.getByRole('button', { name: 'Open check-in' }).click();
  await expect(o.getByText('Check-in is open')).toBeVisible();
  const pCtx = await browser.newContext();
  const p = await pCtx.newPage();
  const me = uniqueName('chk');
  await browserUser(p, me);
  await createProfileInBrowser(p, 'Late Comer', `E2E-${me.toUpperCase()}`.slice(0, 24));
  await p.goto(`/competitions/${slug}`);
  await expect(p.getByText("You can't register yet")).toBeVisible();
  await expect(p.getByText('Registration is closed')).toBeVisible();
  // Every entrant checks in (through the API), then the close and the draw in the dashboard.
  for (const pl of entrants) {
    expect((await pl.api.post(`/api/v1/competitions/${slug}/entries/me/check-in`)).status()).toBe(
      200,
    );
  }
  await e2eSql(
    `UPDATE competitions SET entry_check_in_closes_at = now() - interval '5 seconds' WHERE slug = $1`,
    [slug],
  );
  await o.reload();
  await o.getByRole('button', { name: 'Close check-in' }).click();
  await o.getByRole('button', { name: 'Publish seeds' }).click();
  await o.getByRole('button', { name: 'Run the draw' }).click();
  await expect(o.getByText('The draw is published')).toBeVisible();
  await p.goto(`/competitions/${slug}/bracket`);
  await expect(p.getByRole('heading', { name: 'Groups', exact: true }).first()).toBeVisible();
  await expect(p.getByText('Group A 1st').filter({ visible: true }).first()).toBeVisible();
  await expect(p.getByText('No confirmed results yet.').first()).toBeVisible();
  await shot(p, 'groups-knockout-desktop');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await expectNoHorizontalScroll(p);
  await shot(p, 'groups-knockout-390');
  await oCtx.close();
  await pCtx.close();
});

test('discovery, empty states and failures', async ({ page }) => {
  await page.goto('/competitions');
  await expect(page.getByRole('heading', { level: 1, name: 'Competitions' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, `discovery-${test.info().project.name}`);
  await page.goto('/competitions?show=clan');
  await expect(page.getByRole('heading', { level: 1, name: 'Competitions' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.goto('/competitions/does-not-exist');
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  expect((await page.request.get('/competitions/does-not-exist')).status()).toBe(404);
  await page.goto('/competitions/new');
  await expect(page).toHaveURL(/\/login/);
});

/** The draw of a fresh draft is not public, and no web route writes results. */
test('no result-writing route exists for the browser', async ({ request }) => {
  for (const path of [
    '/api/v1/competitions/x/results',
    '/api/v1/fixtures/x/result',
    '/api/v1/admin/results',
  ]) {
    const res = await request.post(path, { data: {} });
    expect([401, 403, 404]).toContain(res.status());
  }
});
