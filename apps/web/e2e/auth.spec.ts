import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { E2E } from './env';
import { linkFromMail } from './helpers';

// ioredis is an API dependency; resolve it from there.
const apiRequire = createRequire(path.resolve(__dirname, '../../api/package.json'));
const Redis = apiRequire('ioredis') as new (url: string) => {
  flushdb(): Promise<unknown>;
  quit(): Promise<unknown>;
};

/**
 * Every browser request reaches the API from the same address, so the real per-IP limits
 * (e.g. 10 sign-ups an hour) would trip across tests. Reset counters between tests; the
 * limits themselves are covered by the API integration tests.
 */
test.beforeEach(async () => {
  const redis = new Redis(E2E.redisUrl);
  await redis.flushdb();
  await redis.quit();
});

function uniqueUser(prefix: string) {
  const id = `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  return { username: id, email: `${id}@example.com`, password: 'quiet river under stars' };
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function register(page: Page, user: ReturnType<typeof uniqueUser>) {
  await page.goto('/register');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Username').fill(user.username);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function logout(page: Page) {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test('the interface is English, left to right, and fits a phone screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'The Arab clan arena for eFootball Mobile',
  );
  // No language switch any more.
  await expect(page.getByRole('link', { name: 'العربية' })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});

test('old localized URLs redirect permanently and keep the query string', async ({
  page,
  request,
}) => {
  for (const [from, to] of [
    ['/ar', '/'],
    ['/en', '/'],
    ['/ar/login', '/login'],
    ['/en/clans', '/clans'],
    ['/en/verify-email?token=abc123', '/verify-email?token=abc123'],
  ]) {
    const res = await request.get(from!, { maxRedirects: 0 });
    expect(res.status(), from).toBe(308);
    expect(res.headers()['location'], from).toBe(to);
  }
  await page.goto('/ar/clans');
  await expect(page).toHaveURL(/\/clans$/);
});

test('register, verify email, log out, log back in with the username', async ({ page }) => {
  const user = uniqueUser('reg');
  await register(page, user);

  // The name is isolated (FSI…PDI) inside the English greeting.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `Welcome, \u2068${user.username}\u2069`,
  );
  await expect(page.getByText(/Confirm your email/).first()).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.goto(await linkFromMail(user.email, '/verify-email'));
  await expect(page.getByText('Your email is confirmed.')).toBeVisible();
  await page.getByRole('link', { name: 'Continue' }).click();
  await expect(page.getByText('Verified', { exact: true })).toBeVisible();

  await logout(page);

  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Email or username').fill(user.username.toUpperCase());
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('shows field errors from the server next to the right input', async ({ page }) => {
  const user = uniqueUser('dup');
  await register(page, user);
  await logout(page);

  await page.goto('/register');
  await page.getByLabel('Email').fill(`other_${user.email}`);
  await page.getByLabel('Username').fill(user.username);
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('This password is too common.')).toBeVisible();

  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('This username is taken.')).toBeVisible();
});

test('wrong password shows a generic error', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email or username').fill('nobody_at_all');
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Incorrect login details.')).toBeVisible();
});

test('forgot password → reset link → new password works, old one does not', async ({ page }) => {
  const user = uniqueUser('rst');
  await register(page, user);
  await logout(page);

  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(user.email);
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByText(/If this email is registered/)).toBeVisible();

  await page.goto(await linkFromMail(user.email, '/reset-password'));
  const newPassword = 'bright lantern over hills';
  await page.getByLabel('New password').fill(newPassword);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText(/Password changed/)).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email or username').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Incorrect login details.')).toBeVisible();

  await page.getByLabel('Password').fill(newPassword);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('session cookie is not readable from JavaScript', async ({ page, context }) => {
  await register(page, uniqueUser('ck'));
  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name === 'efp_session');
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe('Lax');
  expect(await page.evaluate(() => document.cookie)).not.toContain('efp_session');
});
