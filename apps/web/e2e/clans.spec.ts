import { expect, test } from '@playwright/test';
import {
  apiActor,
  browserUser,
  createProfileInBrowser,
  expectNoHorizontalScroll,
  grantRole,
  pngFile,
  resetRateLimits,
  uniqueName,
  uniqueTag,
} from './helpers';

test.beforeEach(resetRateLimits);

test('player profile: create with avatar, public page shows the game ID as not verified', async ({
  page,
}) => {
  const username = uniqueName('prof');
  await browserUser(page, username);

  await page.goto('/me/profile');
  await page.locator('input[type=file]').setInputFiles(await pngFile());
  await expect(page.getByRole('button', { name: 'Change image' })).toBeVisible();
  await page.getByLabel('Display name').fill('محمود الزهيري');
  await page.getByLabel('Game ID (User ID)').fill(`GID-${username}`.slice(0, 24));
  await page.getByLabel('Country').selectOption('EG');
  await page.getByLabel('Short bio').fill('وسط ميدان صانع ألعاب.');
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('محمود الزهيري').first()).toBeVisible();

  await page.getByRole('link', { name: 'My public page' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('محمود الزهيري');
  await expect(page.getByText('ID not verified')).toBeVisible();
  await expect(page.getByText(/Konami offers no official way/)).toBeVisible();
  await expect(page.locator('main img').first()).toHaveAttribute('src', /\/api\/v1\/media\//);
  await expectNoHorizontalScroll(page);
});

test('found a clan: apply → admin approves in the review queue → founder leads the clan', async ({
  page,
  browser,
}) => {
  const founder = uniqueName('fnd');
  const tag = uniqueTag();
  await browserUser(page, founder);
  await createProfileInBrowser(page, 'Founder Player', `GID-${founder}`.slice(0, 24));

  // Apply through the form.
  await page.goto('/clans/apply');
  await page.locator('input[type=file]').setInputFiles(await pngFile({ r: 20, g: 90, b: 200 }));
  await expect(page.getByRole('button', { name: 'Change image' })).toBeVisible();
  await page.getByLabel('Clan name').fill(`نسور ${tag}`);
  await page.getByLabel('Tag').fill(tag.toLowerCase());
  await expect(page.getByLabel('Tag')).toHaveValue(tag);
  await page.getByLabel('Description').fill('كلان تنافسي يبحث عن لاعبين ملتزمين بالبطولات.');
  await page.getByLabel('Contact link').fill('https://discord.gg/e2e');
  await page.getByRole('button', { name: 'Submit application' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Your application is being reviewed.')).toBeVisible();

  // The clan doesn't exist publicly yet.
  expect((await page.request.get(`/api/v1/clans/${tag}`)).status()).toBe(404);

  // Admin reviews in a separate browser session.
  const admin = await apiActor(uniqueName('adm'));
  await grantRole(admin, 'admin');
  const adminCtx = await browser.newContext();
  await adminCtx.addCookies((await admin.api.storageState()).cookies);
  const adminPage = await adminCtx.newPage();
  await adminPage.goto('/admin');
  await adminPage.getByRole('link', { name: 'Open review queue' }).click();
  await adminPage.getByRole('link', { name: new RegExp(`نسور ${tag}`) }).click();
  await expect(adminPage.getByText('Name available')).toBeVisible();
  await expect(adminPage.getByText('https://discord.gg/e2e')).toBeVisible();
  await adminPage.getByRole('button', { name: 'Approve and create clan' }).first().click();
  await adminPage
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve and create clan' })
    .click();
  await expect(adminPage.getByText('Approved').first()).toBeVisible();
  await adminCtx.close();

  // Founder now leads the clan.
  await page.goto('/dashboard');
  await expect(page.getByText('Leader').first()).toBeVisible();
  await page.getByRole('link', { name: 'Manage clan' }).click();
  await expect(page).toHaveURL(new RegExp(`/clans/${tag}/manage$`));
});

test('regular players cannot see the admin area', async ({ page }) => {
  await browserUser(page, uniqueName('noadm'));
  const res = await page.goto('/admin');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
});

test('membership: join request approved, invitation accepted, promote, transfer leadership, kick, leave', async ({
  page,
  browser,
}) => {
  // Leader is the browser user; the clan is created through the API with an admin.
  const leaderName = uniqueName('ldr');
  const tag = uniqueTag();
  await browserUser(page, leaderName);
  await createProfileInBrowser(page, 'Clan Leader', `GID-${leaderName}`.slice(0, 24));
  const logo = await page.request.post('/api/v1/media/images?kind=clan_logo', {
    headers: { Origin: new URL(page.url()).origin },
    multipart: { file: await pngFile() },
  });
  const app = await page.request.post('/api/v1/clan-applications', {
    headers: { Origin: new URL(page.url()).origin },
    data: {
      name: `Falcons ${tag}`,
      tag,
      logoMediaId: (await logo.json()).id,
      description: 'Competitive clan for e2e.',
      contactUrl: 'https://discord.gg/e2e',
    },
  });
  const admin = await apiActor(uniqueName('adm'));
  await grantRole(admin, 'admin');
  expect(
    (
      await admin.api.post(`/api/v1/admin/clan-applications/${(await app.json()).id}/approve`)
    ).status(),
  ).toBe(200);

  // Player A asks to join; the leader approves from the requests tab.
  const a = await apiActor(uniqueName('pla'), { displayName: 'Player Alpha', countryCode: 'SA' });
  expect(
    (
      await a.api.post(`/api/v1/clans/${tag}/join-requests`, {
        data: { message: 'Midfielder, online nightly.' },
      })
    ).status(),
  ).toBe(204);
  await page.goto(`/clans/${tag}/manage?tab=requests`);
  await expect(page.getByText('Midfielder, online nightly.')).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('No join requests right now.')).toBeVisible();

  // Player B is invited by username and accepts from their dashboard (second browser session).
  const b = await apiActor(uniqueName('plb'), { displayName: 'Player Bravo', countryCode: 'MA' });
  await page.goto(`/clans/${tag}/manage`);
  await page.getByLabel('Username').fill(b.username);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText(`Invitation sent to \u2068${b.username}\u2069.`)).toBeVisible();

  const bCtx = await browser.newContext();
  await bCtx.addCookies((await b.api.storageState()).cookies);
  const bPage = await bCtx.newPage();
  await bPage.goto('/dashboard');
  await bPage.getByRole('button', { name: 'Accept' }).click();
  await expect(bPage.getByText('Member', { exact: true }).first()).toBeVisible();

  // Roster now has three; promote Alpha, then hand leadership to Alpha.
  await page.reload();
  await expect(page.getByText('3 of 50 members')).toBeVisible();
  await page.getByRole('button', { name: 'Member actions: Player Alpha' }).click();
  await page.getByRole('menuitem', { name: 'Make co-leader' }).click();
  await expect(page.getByText('Co-leader', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Member actions: Player Alpha' }).click();
  await page.getByRole('menuitem', { name: 'Transfer leadership' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Transfer leadership' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto(`/clans/${tag}`);
  const alphaRow = page.getByRole('link', { name: /Player Alpha/ });
  await expect(alphaRow.getByText('Leader', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Clan Leader/ }).getByText('Co-leader', { exact: true }),
  ).toBeVisible();

  // The former leader (now co-leader) can still remove a member…
  await page.goto(`/clans/${tag}/manage`);
  await page.getByRole('button', { name: 'Member actions: Player Bravo' }).click();
  await page.getByRole('menuitem', { name: 'Remove from clan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove from clan' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('2 of 50 members')).toBeVisible();

  // …but can't act on the new leader, and can leave.
  await expect(page.getByRole('button', { name: 'Member actions: Player Alpha' })).toHaveCount(0);
  await page.goto(`/clans/${tag}`);
  await page.getByRole('button', { name: 'Leave clan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave clan' }).click();
  await expect(page.getByRole('button', { name: 'Ask to join' })).toBeVisible();

  await bCtx.close();
});

test('admin rejection with a reason is shown to the applicant', async ({ page }) => {
  const applicant = uniqueName('rej');
  await browserUser(page, applicant);
  await createProfileInBrowser(page, 'Rejected Applicant', `GID-${applicant}`.slice(0, 24));
  const origin = new URL(page.url()).origin;
  const logo = await page.request.post('/api/v1/media/images?kind=clan_logo', {
    headers: { Origin: origin },
    multipart: { file: await pngFile() },
  });
  const tag = uniqueTag();
  const app = await page.request.post('/api/v1/clan-applications', {
    headers: { Origin: origin },
    data: {
      name: `Bad ${tag}`,
      tag,
      logoMediaId: (await logo.json()).id,
      description: 'Description for e2e.',
      contactUrl: 'https://x.com/e2e',
    },
  });
  const admin = await apiActor(uniqueName('adm'));
  await grantRole(admin, 'moderator');
  const res = await admin.api.post(
    `/api/v1/admin/clan-applications/${(await app.json()).id}/reject`,
    {
      data: { reason: 'الشعار غير واضح، ارفع نسخة بدقة أعلى.' },
    },
  );
  expect(res.status()).toBe(200);

  await page.goto('/dashboard');
  await expect(page.getByText('The application was rejected.')).toBeVisible();
  // The admin wrote the reason in Arabic: it shows, isolated, inside the English sentence.
  await expect(
    page.getByText(/^Reason: \u2068الشعار غير واضح، ارفع نسخة بدقة أعلى\.\u2069$/),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Apply again' })).toBeVisible();
});

test('clan discovery search, empty results, and English LTR clan page', async ({ page }) => {
  await page.goto('/clans?q=zz-no-such-clan');
  await expect(page.getByText('No results')).toBeVisible();
  await expectNoHorizontalScroll(page);

  // The old English prefix redirects permanently to the same page.
  await page.goto('/en/clans');
  await expect(page).toHaveURL(/\/clans$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1, name: 'Clans' })).toBeVisible();
});
