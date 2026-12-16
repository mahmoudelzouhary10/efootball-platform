import { expect, test } from '@playwright/test';
import {
  apiActor,
  ensureOwner,
  expectNoHorizontalScroll,
  freshCode,
  linkFromMail,
  PASSWORD,
  resetRateLimits,
  signInWithCode,
  uniqueName,
} from './helpers';

/** P02-01: a player who lost the authenticator and the codes, through the real screens. */
test.beforeEach(resetRateLimits);

test('lost authenticator: request from the code step, confirm by email, owner approves, player cancels', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const player = await apiActor(uniqueName('lost'));
  const enroll = await player.api.post('/api/v1/auth/mfa/enroll');
  const { secret } = (await enroll.json()) as { secret: string };
  const confirmMfa = await player.api.post('/api/v1/auth/mfa/enroll/confirm', {
    data: { code: await freshCode(secret) },
  });
  expect(confirmMfa.status()).toBe(200);

  // The player: password, then "lost your phone".
  const playerCtx = await browser.newContext();
  const page = await playerCtx.newPage();
  await page.goto('/login');
  await page.getByLabel('Email or username').fill(player.username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  await page.getByRole('button', { name: 'Lost your phone and your recovery codes?' }).click();
  await expect(page.getByRole('heading', { name: 'Ask for a two-step reset' })).toBeVisible();
  await expect(page.getByText(/Nobody will ever ask you for a code/)).toBeVisible();
  await expectNoHorizontalScroll(page);
  const send = page.getByRole('button', { name: 'Send the request' });
  await expect(send).toBeDisabled();
  await page
    .getByLabel('What happened?')
    .fill('My phone fell in the sea and the codes were saved on it.');
  await send.click();
  await expect(page.getByText(/Check your email and open the confirmation link/)).toBeVisible();

  // The email link needs a button press (link scanners can't use it).
  await page.goto(await linkFromMail(`${player.username}@example.com`, '/mfa-reset/confirm'));
  await page.getByRole('button', { name: 'Yes, I asked for this' }).click();
  await expect(page.getByText(/A member of the platform team will review/)).toBeVisible();

  // The owner reviews it.
  const ownerCtx = await browser.newContext();
  const ownerPage = await ownerCtx.newPage();
  const owner = await ensureOwner();
  await signInWithCode(ownerPage, owner.username, owner.secret);
  await ownerPage.goto('/admin');
  await ownerPage.getByRole('link', { name: 'Two-step resets' }).click();
  await expect(
    ownerPage.getByRole('heading', { level: 1, name: 'Two-step reset requests' }),
  ).toBeVisible();
  await expectNoHorizontalScroll(ownerPage);
  const item = ownerPage.getByRole('listitem').filter({ hasText: player.username });
  await expect(item.getByText('Waiting for review')).toBeVisible();
  await expect(item.getByText('My phone fell in the sea')).toBeVisible();
  await item.getByRole('button', { name: 'Approve' }).click();
  const dialog = ownerPage.getByRole('dialog', {
    name: `Approve the reset for ${player.username}`,
  });
  await dialog.getByLabel('Reason').fill('Confirmed on a video call with the player');
  await dialog.getByRole('button', { name: 'Approve' }).click();
  const stepUp = ownerPage.getByRole('dialog', { name: "Confirm it's you" });
  if (await stepUp.isVisible().catch(() => false)) {
    await stepUp.getByLabel('Code', { exact: true }).fill(await freshCode(owner.secret));
    await stepUp.getByRole('button', { name: 'Confirm' }).click();
  }
  await expect(item.getByText('Approved, waiting')).toBeVisible();
  await expect(item.getByText(/Happens on .* UTC/)).toBeVisible();

  // The real owner of the account didn't ask after all: the cancel link stops it.
  await page.goto(await linkFromMail(`${player.username}@example.com`, '/mfa-reset/cancel'));
  await page.getByRole('button', { name: 'Cancel the reset' }).click();
  await expect(
    page.getByText('The reset is cancelled. Nothing changed on your account.'),
  ).toBeVisible();
  await ownerPage.reload();
  await expect(item.getByText('Cancelled')).toBeVisible();

  await playerCtx.close();
  await ownerCtx.close();
});
