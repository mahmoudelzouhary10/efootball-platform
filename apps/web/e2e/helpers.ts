import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, request, type APIRequestContext, type Page } from '@playwright/test';
import { E2E } from './env';

// API-side dependencies (sharp, ioredis) are resolved from the API package.
const apiDir = path.resolve(__dirname, '../../api');
const apiRequire = createRequire(path.join(apiDir, 'package.json'));
const sharp = apiRequire('sharp') as (opts: object) => { png(): { toBuffer(): Promise<Buffer> } };
const otplib = apiRequire('otplib') as {
  generateSync(o: { secret: string; epoch?: number }): string;
};
const Redis = apiRequire('ioredis') as new (url: string) => {
  flushdb(): Promise<unknown>;
  quit(): Promise<unknown>;
};

export const PASSWORD = 'quiet river under stars';

export async function resetRateLimits(): Promise<void> {
  const redis = new Redis(E2E.redisUrl);
  await redis.flushdb();
  await redis.quit();
}

/**
 * Newest emailed link (verify-email / reset-password) for an address, as a path. Emails are
 * sent by the API's background worker a moment after the request, so this waits for it.
 */
export async function linkFromMail(
  to: string,
  linkPath: string,
  timeoutMs = 15_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const lines = existsSync(E2E.mailFile)
      ? readFileSync(E2E.mailFile, 'utf8').trim().split('\n').filter(Boolean)
      : [];
    for (const line of lines.reverse()) {
      const msg = JSON.parse(line) as { to: string; text: string };
      if (msg.to.toLowerCase() !== to.toLowerCase()) continue;
      const match = new RegExp(`https?://[^\\s]+${linkPath}\\?token=[A-Za-z0-9_-]+`).exec(msg.text);
      if (match) return match[0].replace(E2E.webUrl, '');
    }
    if (Date.now() > deadline) throw new Error(`No ${linkPath} link emailed to ${to}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

let seq = 0;
export function uniqueName(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36).slice(-5)}${seq}`.slice(0, 20);
}

export function uniqueTag(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export async function pngFile(
  color = { r: 200, g: 150, b: 40 },
): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const buffer = await sharp({
    create: { width: 300, height: 300, channels: 3, background: color },
  })
    .png()
    .toBuffer();
  return { name: 'image.png', mimeType: 'image/png', buffer };
}

/**
 * Makes an API actor staff, as an operator would: the server CLI grants the role (with a
 * reason), then the person turns on two-step verification through the API, which also
 * verifies their session. Staff tools refuse sessions without it.
 */
export async function grantRole(actor: ApiActor, role: 'admin' | 'moderator'): Promise<void> {
  execFileSync(
    process.execPath,
    ['dist/cli/grant-role.js', actor.username, role, 'End-to-end test staff account'],
    { cwd: apiDir, env: { ...process.env, ...E2E.apiEnv, MAIL_TRANSPORT: 'log' } },
  );
  const enroll = await actor.api.post('/api/v1/auth/mfa/enroll');
  expect(enroll.status(), await enroll.text()).toBe(200);
  const { secret } = (await enroll.json()) as { secret: string };
  const confirm = await actor.api.post('/api/v1/auth/mfa/enroll/confirm', {
    data: { code: otplib.generateSync({ secret, epoch: Math.floor(Date.now() / 1000) }) },
  });
  expect(confirm.status(), await confirm.text()).toBe(200);
}

/**
 * A second actor driven through the HTTP API (same origin as the browser), used to set up
 * the other side of a workflow while the browser plays the user under test.
 */
export interface ApiActor {
  username: string;
  api: APIRequestContext;
}

export async function apiActor(
  username: string,
  profile?: { displayName: string; countryCode: string },
): Promise<ApiActor> {
  const api = await request.newContext({
    baseURL: E2E.webUrl,
    extraHTTPHeaders: { Origin: E2E.webUrl },
  });
  const email = `${username}@example.com`;
  const reg = await api.post('/api/v1/auth/register', {
    data: { email, username, password: PASSWORD },
  });
  expect(reg.status(), await reg.text()).toBe(201);
  const token = (await linkFromMail(email, '/verify-email')).split('token=')[1];
  expect((await api.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(204);
  if (profile) {
    const res = await api.post('/api/v1/me/player-profile', {
      data: { gameId: `E2E-${username.toUpperCase().replace(/_/g, '')}`.slice(0, 24), ...profile },
    });
    expect(res.status(), await res.text()).toBe(201);
  }
  return { username, api };
}

/** Registers and verifies the browser user, landing on the dashboard. */
export async function browserUser(page: Page, username: string): Promise<void> {
  const email = `${username}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(await linkFromMail(email, '/verify-email'));
  await expect(page.getByText('Your email is confirmed.')).toBeVisible();
}

/** Creates the browser user's player profile through the real form. */
export async function createProfileInBrowser(
  page: Page,
  displayName: string,
  gameId: string,
): Promise<void> {
  await page.goto('/me/profile');
  await page.getByLabel('Display name').fill(displayName);
  await page.getByLabel('Game ID (User ID)').fill(gameId);
  await page.getByLabel('Country').selectOption('EG');
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

// ── two-step verification helpers ───────────────────────────────────────────

const { Client: PgClient } = apiRequire('pg') as {
  Client: new (o: { connectionString: string }) => {
    connect(): Promise<void>;
    query(q: string, v?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
    end(): Promise<void>;
  };
};

/** Runs SQL against the e2e database (for setting up states, never for assertions on secrets). */
export async function e2eSql(query: string, values: unknown[] = []) {
  const client = new PgClient({ connectionString: E2E.databaseUrl });
  await client.connect();
  try {
    return (await client.query(query, values)).rows;
  } finally {
    await client.end();
  }
}

/**
 * Last time step used per secret, kept in a file: Playwright loads a spec file again for each
 * project, so an in-memory map would forget that the owner's code was just used.
 */
const STEPS_FILE = path.resolve(__dirname, '../.e2e-totp-steps.json');
function lastSteps(): Record<string, number> {
  return existsSync(STEPS_FILE)
    ? (JSON.parse(readFileSync(STEPS_FILE, 'utf8')) as Record<string, number>)
    : {};
}

/**
 * A code for the secret that has not been used yet. A code works once per 30-second step
 * (replay protection), so this waits for the next step when needed.
 */
export async function freshCode(secret: string): Promise<string> {
  for (;;) {
    const step = Math.floor(Date.now() / 30_000);
    const steps = lastSteps();
    if (step > (steps[secret] ?? -1)) {
      writeFileSync(STEPS_FILE, JSON.stringify({ ...steps, [secret]: step }));
      return otplib.generateSync({ secret, epoch: Math.floor(Date.now() / 1000) });
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

export interface Owner {
  username: string;
  secret: string;
  recoveryToken: string;
}

const OWNER_FILE = path.resolve(__dirname, '../.e2e-owner.json');

/**
 * The single platform owner for this test run (there can be only one per database). Created
 * once through the server CLI, with two-step verification turned on through the API.
 */
export async function ensureOwner(): Promise<Owner> {
  if (existsSync(OWNER_FILE)) return JSON.parse(readFileSync(OWNER_FILE, 'utf8')) as Owner;
  const actor = await apiActor(uniqueName('own'));
  const out = execFileSync(process.execPath, ['dist/cli/owner-bootstrap.js', actor.username], {
    cwd: apiDir,
    env: { ...process.env, ...E2E.apiEnv, MAIL_TRANSPORT: 'log' },
  }).toString();
  const recoveryToken = /^\s+([A-Za-z0-9_-]{40,})\s*$/m.exec(out)![1]!;
  const enroll = await actor.api.post('/api/v1/auth/mfa/enroll');
  const { secret } = (await enroll.json()) as { secret: string };
  const confirm = await actor.api.post('/api/v1/auth/mfa/enroll/confirm', {
    data: { code: await freshCode(secret) },
  });
  expect(confirm.status(), await confirm.text()).toBe(200);
  const owner = { username: actor.username, secret, recoveryToken };
  writeFileSync(OWNER_FILE, JSON.stringify(owner));
  return owner;
}

/** Signs in through the real form, including the code step. */
export async function signInWithCode(page: Page, username: string, secret: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email or username').fill(username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  await page.getByLabel('Code', { exact: true }).fill(await freshCode(secret));
  await page.getByRole('button', { name: 'Verify and log in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
