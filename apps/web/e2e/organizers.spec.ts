import { expect, test } from '@playwright/test';
import {
  apiActor,
  e2eSql,
  ensureOwner,
  expectNoHorizontalScroll,
  freshCode,
  resetRateLimits,
  signInWithCode,
  uniqueName,
} from './helpers';

/** P02-05: a player becomes a Community organizer, applies, and the owner approves with exceptions. */
test.beforeEach(resetRateLimits);

test('organizer: accept the policy, apply with evidence, the owner approves with a documented exception', async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const name = uniqueName('org');
  const actor = await apiActor(name, { displayName: 'منظم Org', countryCode: 'EG' });
  const enroll = await actor.api.post('/api/v1/auth/mfa/enroll');
  const { secret } = (await enroll.json()) as { secret: string };
  expect(
    (
      await actor.api.post('/api/v1/auth/mfa/enroll/confirm', {
        data: { code: await freshCode(secret) },
      })
    ).status(),
  ).toBe(200);
  // Setup only: the Game ID review itself has its own journey (verification.spec.ts).
  await e2eSql(
    `UPDATE game_identities SET status = 'verified', verified_at = now()
       WHERE user_id = (SELECT id FROM users WHERE username = $1) AND superseded_at IS NULL`,
    [name],
  );

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInWithCode(page, name, secret);
  await page.getByRole('link', { name: 'Organizer page' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Organize competitions' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Organizer Integrity Policy' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: 'I accept the policy' }).click();
  await expect(page.getByText('Community organizer', { exact: true })).toBeVisible();
  // The account is new: account age isn't met, and the owner may make an exception.
  await expect(page.getByText('Account at least 30 days old')).toBeVisible();
  await expect(page.getByText('The owner may make an exception').first()).toBeVisible();

  await page.getByLabel('Competition name').first().fill('Cairo Night Cup');
  await page.getByLabel('Link (https)').first().fill('https://example.com/cups/cairo-night');
  await page.getByLabel('Your role').first().fill('Organizer and referee');
  await page.getByLabel('Competition name').nth(1).fill('Delta Spring League');
  await page.getByLabel('Link (https)').nth(1).fill('https://example.com/leagues/delta-spring');
  await page.getByLabel('Your role').nth(1).fill('Head organizer');
  await page
    .getByLabel('Tell us about your experience')
    .fill(
      'Two seasons of community cups for about 64 players each, with published rules and referees.',
    );
  await page.getByRole('button', { name: 'Send the application' }).click();
  await expect(page.getByText('Your application was sent.')).toBeVisible();
  await expect(page.getByText(/Under review/)).toBeVisible();
  await expectNoHorizontalScroll(page);

  // The owner reviews it.
  const ownerCtx = await browser.newContext();
  const ownerPage = await ownerCtx.newPage();
  const owner = await ensureOwner();
  await signInWithCode(ownerPage, owner.username, owner.secret);
  await ownerPage.goto('/admin');
  await ownerPage.getByRole('link', { name: 'Organizers', exact: true }).click();
  await expect(ownerPage.getByRole('heading', { level: 1, name: 'Organizers' })).toBeVisible();
  await expectNoHorizontalScroll(ownerPage);
  const card = ownerPage.locator('section').filter({ hasText: `@${name}` });
  await expect(card.getByRole('link', { name: 'Cairo Night Cup' })).toBeVisible();
  await card.getByRole('button', { name: 'Approve' }).click();
  const dialog = ownerPage.getByRole('dialog');
  await dialog
    .getByLabel('Reason')
    .fill('Both competitions checked; rules and brackets are public');
  await dialog.getByLabel('Waive account age').check();
  await dialog
    .getByLabel('Why the exception is justified')
    .fill('Known organizer from another platform, references checked');
  await dialog.getByRole('button', { name: 'Approve' }).click();
  const stepUp = ownerPage.getByRole('dialog', { name: "Confirm it's you" });
  if (await stepUp.isVisible().catch(() => false)) {
    await stepUp.getByLabel('Code', { exact: true }).fill(await freshCode(owner.secret));
    await stepUp.getByRole('button', { name: 'Confirm' }).click();
  }
  await expect(card.getByText('Approved')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Verified Organizer').first()).toBeVisible();
  const rows = await e2eSql(
    `SELECT a.exceptions FROM organizer_applications a JOIN users u ON u.id = a.user_id WHERE u.username = $1`,
    [name],
  );
  expect(rows[0]?.exceptions).toMatchObject({ accountAge: true, experience: false });
  await ctx.close();
  await ownerCtx.close();
});
