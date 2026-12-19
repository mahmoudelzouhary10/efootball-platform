import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ORGANIZER_POLICY_VERSION } from '@efp/contracts';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { E2E } from './env';
import { apiActor, e2eSql, freshCode, type ApiActor } from './helpers';

const apiDir = path.resolve(__dirname, '../../api');

export interface Organizer extends ApiActor {
  secret: string;
}

/** A verified organizer with two-step verification on (setup through the API, tier by SQL). */
export async function organizer(username: string): Promise<Organizer> {
  const actor = await apiActor(username, { displayName: `Org ${username}`, countryCode: 'EG' });
  const enroll = await actor.api.post('/api/v1/auth/mfa/enroll');
  const { secret } = (await enroll.json()) as { secret: string };
  const confirm = await actor.api.post('/api/v1/auth/mfa/enroll/confirm', {
    data: { code: await freshCode(secret) },
  });
  expect(confirm.status(), await confirm.text()).toBe(200);
  const policy = await actor.api.post('/api/v1/me/organizer/policy', {
    data: { version: ORGANIZER_POLICY_VERSION },
  });
  expect(policy.status(), await policy.text()).toBe(204);
  await e2eSql(
    `UPDATE organizer_profiles SET tier = 'verified', verified_at = now()
       WHERE user_id = (SELECT id FROM users WHERE username = $1)`,
    [username],
  );
  return { ...actor, secret };
}

export async function verifyGameId(username: string): Promise<void> {
  await e2eSql(
    `UPDATE game_identities SET status = 'verified', verified_at = now()
       WHERE user_id = (SELECT id FROM users WHERE username = $1) AND superseded_at IS NULL`,
    [username],
  );
  await e2eSql(
    `UPDATE player_profiles SET game_id_verified_at = now()
       WHERE user_id = (SELECT id FROM users WHERE username = $1)`,
    [username],
  );
}

const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
export const HOUR = 3_600_000;

export function competitionBody(
  slug: string,
  over: Record<string, unknown> = {},
  rules: Record<string, unknown> = {},
) {
  return {
    name: `Cup ${slug}`,
    slug,
    entryType: 'individual',
    visibility: 'public',
    timezone: 'Africa/Cairo',
    registrationOpensAt: iso(HOUR),
    registrationClosesAt: iso(2 * HOUR),
    ...over,
    rules: {
      format: { type: 'single_elimination' },
      capacity: 16,
      gamesPerEncounter: 1,
      seedingMethod: 'random_draw',
      deadlines: { resultSubmissionHours: 24, noShowMinutes: 15, postponement: 'not_allowed' },
      evidencePolicy: 'screenshot',
      ...rules,
    },
  };
}

async function ok(res: Awaited<ReturnType<APIRequestContext['post']>>, status = 200) {
  expect(res.status(), await res.text()).toBe(status);
  return res.json().catch(() => null);
}

export const version = async (org: ApiActor, slug: string): Promise<number> =>
  ((await (await org.api.get(`/api/v1/competitions/${slug}/manage`)).json()) as { version: number })
    .version;

/** Moves the registration window to now (setup: real time can't be waited for in a test). */
export async function opensNow(slug: string) {
  await e2eSql(
    `UPDATE competitions SET registration_opens_at = now() - interval '1 minute' WHERE slug = $1`,
    [slug],
  );
}
export async function closesNow(slug: string) {
  await e2eSql(
    `UPDATE competitions SET registration_closes_at = now() - interval '30 seconds' WHERE slug = $1`,
    [slug],
  );
}

/** Created, published and open for registration, through the API. */
export async function openCompetition(org: ApiActor, body: ReturnType<typeof competitionBody>) {
  await ok(await org.api.post('/api/v1/competitions', { data: body }), 201);
  await ok(
    await org.api.post(`/api/v1/competitions/${body.slug}/publish`, { data: { version: 1 } }),
  );
  await opensNow(body.slug);
  await ok(
    await org.api.post(`/api/v1/competitions/${body.slug}/open-registration`, {
      data: { version: await version(org, body.slug) },
    }),
  );
}

/** Close, seed (random), publish seeds and draw, through the API. */
export async function closeAndDraw(org: ApiActor, slug: string) {
  await closesNow(slug);
  const post = async (p: string, data: object = {}) =>
    ok(
      await org.api.post(`/api/v1/competitions/${slug}${p}`, {
        data: { version: await version(org, slug), ...data },
      }),
    );
  await post('/close-registration');
  await post('/start-seeding');
  await post('/seeds/publish');
  await post('/draw', {
    requestKey: crypto.randomUUID(),
    schedule: { startsAt: iso(HOUR), roundHours: 48 },
  });
}

export interface DrawView {
  stages: {
    id: string;
    type: string;
    fixtures: {
      id: string;
      round: number;
      groupNo: number;
      position: number;
      status: string;
      home: string | null;
      away: string | null;
    }[];
  }[];
}

export async function drawOf(api: APIRequestContext, slug: string): Promise<DrawView> {
  return (await (await api.get(`/api/v1/competitions/${slug}/draw`)).json()) as DrawView;
}

/**
 * Test fixture: finalizes results through the internal interface (no HTTP route writes results),
 * then waits until the running API's workers have applied them.
 */
export async function finalize(
  api: APIRequestContext,
  slug: string,
  results: {
    fixtureId: string;
    home: number;
    away: number;
    outcome?: 'home' | 'away' | 'draw';
    homeGoals?: number;
    awayGoals?: number;
  }[],
) {
  execFileSync(process.execPath, [path.resolve(__dirname, 'finalize-results.cjs')], {
    cwd: apiDir,
    input: JSON.stringify(results),
    env: { ...process.env, ...E2E.apiEnv, JOBS_WORKERS: 'false' },
  });
  await expect
    .poll(
      async () => {
        const rows = await e2eSql(
          `SELECT count(*)::int AS n FROM advancement_ledger WHERE fixture_id = ANY($1::uuid[])`,
          [results.map((r) => r.fixtureId)],
        );
        return rows[0]!.n;
      },
      { timeout: 20_000 },
    )
    .toBe(results.length);
}

/** Saves a viewport screenshot for the delivery report. */
export async function shot(page: Page, name: string) {
  await page.screenshot({
    path: path.resolve(__dirname, '../.e2e-screens/competitions', `${name}.png`),
    fullPage: false,
  });
}
