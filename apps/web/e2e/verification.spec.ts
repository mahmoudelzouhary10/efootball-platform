import { expect, test } from '@playwright/test';
import {
  apiActor,
  e2eSql,
  ensureOwner,
  expectNoHorizontalScroll,
  freshCode,
  PASSWORD,
  resetRateLimits,
  signInWithCode,
  uniqueName,
} from './helpers';

/** P02-04: a player verifies their Game ID on a live call; the owner reviews it. */
test.beforeEach(resetRateLimits);

test('Game ID: the player starts a live-call verification, the owner verifies it, the profile shows it', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const name = uniqueName('gid');
  await apiActor(name, { displayName: 'لاعب Gid', countryCode: 'EG' });

  const playerCtx = await browser.newContext();
  const page = await playerCtx.newPage();
  await page.goto('/login');
  await page.getByLabel('Email or username').fill(name);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole('link', { name: 'Verify your Game ID' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Verify your Game ID' })).toBeVisible();
  await expect(page.getByText(/never ask for your KONAMI password/)).toBeVisible();
  await expect(page.getByText('Not verified').first()).toBeVisible();
  // The in-game check is off until the in-game facts are confirmed (O-18).
  const inGame = page.getByRole('listitem').filter({ hasText: 'In-game check by a reviewer' });
  await expect(inGame.getByText('Not available yet')).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page
    .getByRole('listitem')
    .filter({ hasText: 'Live video call' })
    .getByRole('button', { name: 'Start' })
    .click();
  await expect(page.getByText('Verification pending').first()).toBeVisible();
  const code = (await page.getByText(/^EFP-[A-Z0-9]{5}$/).textContent())!;
  await expectNoHorizontalScroll(page);

  // The owner reviews it (the owner has no clan, so no conflict of interest).
  const ownerCtx = await browser.newContext();
  const ownerPage = await ownerCtx.newPage();
  const owner = await ensureOwner();
  await signInWithCode(ownerPage, owner.username, owner.secret);
  await ownerPage.goto('/admin');
  await ownerPage.getByRole('link', { name: 'Game ID verification' }).click();
  await expect(
    ownerPage.getByRole('heading', { level: 1, name: 'Game ID verification' }),
  ).toBeVisible();
  await expectNoHorizontalScroll(ownerPage);
  const item = ownerPage.getByRole('listitem').filter({ hasText: `@${name}` });
  await expect(item.getByText(code)).toBeVisible();
  await item.getByRole('button', { name: 'Verify' }).click();
  const dialog = ownerPage.getByRole('dialog');
  await dialog.getByLabel('Reason').fill('Watched the team name change to the code on a call');
  await dialog.getByRole('button', { name: 'Verify' }).click();
  const stepUp = ownerPage.getByRole('dialog', { name: "Confirm it's you" });
  if (await stepUp.isVisible().catch(() => false)) {
    await stepUp.getByLabel('Code', { exact: true }).fill(await freshCode(owner.secret));
    await stepUp.getByRole('button', { name: 'Confirm' }).click();
  }
  await expect(ownerPage.getByRole('listitem').filter({ hasText: `@${name}` })).toHaveCount(0);

  // The player sees it, and so does the public profile.
  await page.reload();
  await expect(page.getByText('Verified', { exact: true }).first()).toBeVisible();
  await page.goto(`/players/${name}`);
  await expect(page.getByText('ID verified')).toBeVisible();
  const rows = await e2eSql(
    'SELECT status FROM game_identities WHERE user_id = (SELECT id FROM users WHERE username = $1) AND superseded_at IS NULL',
    [name],
  );
  expect(rows[0]?.status).toBe('verified');
  await playerCtx.close();
  await ownerCtx.close();
});
