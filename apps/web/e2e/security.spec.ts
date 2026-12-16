import { expect, test } from '@playwright/test';
import {
  apiActor,
  browserUser,
  e2eSql,
  ensureOwner,
  expectNoHorizontalScroll,
  freshCode,
  grantRole,
  PASSWORD,
  resetRateLimits,
  signInWithCode,
  uniqueName,
} from './helpers';

/** Phase 01 security journeys through the real screens, on desktop and mobile. */
test.beforeEach(resetRateLimits);

async function logout(page: import('@playwright/test').Page) {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test('a player turns on two-step verification, then signs in with a code and with a recovery code', async ({
  page,
}) => {
  // Several sign-ins with codes: each may wait for a new 30-second step.
  test.setTimeout(120_000);
  const username = uniqueName('mfa');
  await browserUser(page, username);

  await page.goto('/account');
  await expect(page.getByText('Off', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Set up two-step verification' }).click();
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  const secret = (await page.getByText(/^[A-Z2-7]{4}( [A-Z2-7]{4})+$/).textContent())!.replace(
    / /g,
    '',
  );
  await page.getByLabel('Code', { exact: true }).fill(await freshCode(secret));
  await page.getByRole('button', { name: 'Turn on' }).click();

  await expect(page.getByRole('heading', { name: 'Save your recovery codes' })).toBeVisible();
  const codes = await page
    .getByRole('list', { name: 'Save your recovery codes' })
    .locator('li')
    .allTextContents();
  expect(codes).toHaveLength(10);
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: 'I saved my codes' }).click();
  await expect(page.getByText('On', { exact: true })).toBeVisible();
  await expect(page.getByText('10 recovery codes left')).toBeVisible();

  // Sign in again: password, then the code.
  await logout(page);
  await signInWithCode(page, username, secret);

  // And with a recovery code instead of the app.
  await logout(page);
  await page.getByLabel('Email or username').fill(username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Use a recovery code instead' }).click();
  await page.getByLabel('Recovery code').fill(codes[0]!);
  await page.getByRole('button', { name: 'Verify and log in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // A wrong code shows a clear error and keeps the user on the code step.
  await logout(page);
  await page.getByLabel('Email or username').fill(username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByLabel('Code', { exact: true }).fill('000000');
  await page.getByRole('button', { name: 'Verify and log in' }).click();
  await expect(page.getByText(/That code isn't valid/)).toBeVisible();
});

test('a player sees signed-in devices and logs one out', async ({ page, browser }) => {
  const username = uniqueName('dev');
  await browserUser(page, username);
  const other = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/133.0',
  });
  const otherPage = await other.newPage();
  await otherPage.goto('/login');
  await otherPage.getByLabel('Email or username').fill(username);
  await otherPage.getByLabel('Password').fill(PASSWORD);
  await otherPage.getByRole('button', { name: 'Log in' }).click();
  await expect(otherPage).toHaveURL(/\/dashboard$/);

  await page.goto('/account');
  await expect(page.getByText('This device', { exact: true })).toBeVisible();
  await expect(page.getByText('Firefox on Windows')).toBeVisible();
  await page.getByRole('button', { name: 'Log out this device' }).click();
  await expect(page.getByText('Firefox on Windows')).toHaveCount(0);

  await otherPage.goto('/account');
  await expect(otherPage).toHaveURL(/\/login$/);
  await other.close();
});

test('staff without two-step verification are told to set it up', async ({ browser }) => {
  const reviewer = await apiActor(uniqueName('nomfa'));
  // Granted on the server, without turning MFA on.
  const { execFileSync } = await import('node:child_process');
  const path = await import('node:path');
  execFileSync(
    process.execPath,
    ['dist/cli/grant-role.js', reviewer.username, 'moderator', 'End-to-end staff without MFA'],
    {
      cwd: path.resolve(__dirname, '../../api'),
      env: { ...process.env, ...(await import('./env')).E2E.apiEnv, MAIL_TRANSPORT: 'log' },
    },
  );
  const ctx = await browser.newContext();
  await ctx.addCookies((await reviewer.api.storageState()).cookies);
  const page = await ctx.newPage();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Turn on two-step verification' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to account security' }).click();
  await expect(page).toHaveURL(/\/account/);
  await ctx.close();
});

test('the owner manages staff: reviewer now, admin in 24 hours, cancel with a reason, step-up', async ({
  page,
}) => {
  // Codes work once per 30-second step; this test may wait for the next one.
  test.setTimeout(90_000);
  const owner = await ensureOwner();
  await signInWithCode(page, owner.username, owner.secret);

  await page.goto('/admin');
  await page.getByRole('link', { name: 'Staff and roles' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Staff and roles' })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Add a platform reviewer: immediate.
  const helper = await apiActor(uniqueName('hlp'));
  await page.getByLabel('Username').fill(helper.username);
  await page.getByLabel('Reason', { exact: true }).fill('Reviews clan applications on weekends');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Role granted.')).toBeVisible();
  await expect(page.getByText(helper.username, { exact: true })).toBeVisible();

  // Appoint an admin: it waits 24 hours.
  const candidate = await apiActor(uniqueName('cnd'));
  await page.getByLabel('Username').fill(candidate.username);
  await page.getByLabel('Role').selectOption('admin');
  await page.getByLabel('Reason', { exact: true }).fill('Will run the official league operations');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/Appointment created\. It becomes active/)).toBeVisible();
  const row = page.getByRole('listitem').filter({ hasText: candidate.username });
  await expect(row.getByText(/Becomes active/)).toBeVisible();

  // Make the step-up stale, so cancelling asks for a fresh code.
  await e2eSql(
    "UPDATE sessions SET step_up_at = now() - interval '10 minutes' WHERE user_id = (SELECT id FROM users WHERE username = $1)",
    [owner.username],
  );
  await row.getByRole('button', { name: 'Cancel appointment' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel this appointment?' });
  await expect(dialog.getByLabel('Reason')).toBeFocused();
  await dialog.getByLabel('Reason').fill('Changed the league plan this season');
  await dialog.getByRole('button', { name: 'Cancel appointment' }).click();
  const stepUp = page.getByRole('dialog', { name: "Confirm it's you" });
  await expect(stepUp).toBeVisible();
  await expect(stepUp.getByLabel('Code', { exact: true })).toBeFocused();
  await stepUp.getByLabel('Code', { exact: true }).fill(await freshCode(owner.secret));
  await stepUp.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: candidate.username })).toHaveCount(0);

  // Emergency token: shown once.
  await page.getByRole('button', { name: 'Create a new token' }).click();
  await expect(page.getByText(/shown only now/)).toBeVisible();
  await expect(page.getByText(/^[A-Za-z0-9_-]{43}$/)).toBeVisible();
});

test('an admin cannot appoint admins (the option is not offered)', async ({ browser }) => {
  await ensureOwner();
  const admin = await apiActor(uniqueName('adm'));
  await grantRole(admin, 'admin');
  const ctx = await browser.newContext();
  await ctx.addCookies((await admin.api.storageState()).cookies);
  const page = await ctx.newPage();
  await page.goto('/admin/staff');
  await expect(page.getByText('Only the owner can appoint admins.')).toBeVisible();
  await expect(page.getByLabel('Role').locator('option')).toHaveText(['Platform reviewer']);
  await expect(page.getByRole('button', { name: 'Create a new token' })).toHaveCount(0);
  await ctx.close();
});

test('the running API schedules the audit anchor and the appointment sweep; the owner sees system health', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const schedules = await e2eSql('SELECT name, cron, timezone FROM pgboss.schedule ORDER BY name');
  expect(schedules).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'audit.anchor', cron: '15 * * * *', timezone: 'UTC' }),
      expect.objectContaining({ name: 'governance.role-change.sweep', cron: '7 * * * *' }),
    ]),
  );
  const owner = await ensureOwner();
  await signInWithCode(page, owner.username, owner.secret);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'System health' })).toBeVisible();
  await expect(page.getByText('Audit log anchor')).toBeVisible();
});
