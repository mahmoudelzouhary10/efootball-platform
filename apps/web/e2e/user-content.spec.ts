import { expect, type Locator, test } from '@playwright/test';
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

/**
 * O-101: English interface, left to right; user content in any language keeps working and never
 * breaks the layout. (A match scoreboard does not exist yet; the clan roster and clan cards are
 * the tables that exist today. The scoreboard gets the same checks when it is built in P05.)
 */
test.beforeEach(resetRateLimits);

async function box(l: Locator) {
  const b = await l.boundingBox();
  expect(b, 'element has a box').not.toBeNull();
  return b!;
}

const direction = (l: Locator) => l.evaluate((el) => getComputedStyle(el).direction);

test('Arabic and mixed-direction names stay isolated inside an English, left-to-right layout', async ({
  page,
}) => {
  const leaderName = uniqueName('arl');
  const tag = uniqueTag();
  const clanName = `نسور القاهرة ${tag}`;
  await browserUser(page, leaderName);
  await createProfileInBrowser(page, 'محمد Salah ⚽ 11', `GID-${leaderName}`.slice(0, 24));

  // Greeting: an English sentence with an Arabic-and-Latin name in it, in reading order.
  const greeting = page.getByRole('heading', { level: 1 });
  await expect(greeting).toHaveText('Welcome, ⁨محمد Salah ⚽ 11⁩');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  // A clan with an Arabic name, created and approved through the API.
  const origin = new URL(page.url()).origin;
  const logo = await page.request.post('/api/v1/media/images?kind=clan_logo', {
    headers: { Origin: origin },
    multipart: { file: await pngFile() },
  });
  const app = await page.request.post('/api/v1/clan-applications', {
    headers: { Origin: origin },
    data: {
      name: clanName,
      tag,
      logoMediaId: (await logo.json()).id,
      description: 'كلان تنافسي — competitive clan, all welcome.',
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

  // Discovery: an Arabic search finds the clan.
  await page.goto(`/clans?q=${encodeURIComponent('القاهرة')}`);
  const card = page.getByRole('link', { name: new RegExp(tag) });
  await expect(card).toBeVisible();
  const title = card.getByRole('heading', { name: clanName });
  await expect(title).toBeVisible();

  // The card stays left to right: crest first (left), then the name. The name itself runs
  // right to left inside its own isolated box.
  const crest = card.getByRole('img', { name: clanName }).first();
  expect((await box(crest)).x).toBeLessThan((await box(title)).x);
  expect(await direction(card)).toBe('ltr');
  expect(await direction(title.locator('bdi'))).toBe('rtl');
  await expectNoHorizontalScroll(page);

  // Clan page roster: the member row keeps avatar → name order with an Arabic name.
  await page.goto(`/clans/${tag}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(clanName);
  const description = page.getByText('كلان تنافسي — competitive clan, all welcome.');
  await expect(description).toHaveAttribute('dir', 'auto');
  const member = page.getByRole('link', { name: /محمد Salah/ });
  await expect(member).toBeVisible();
  const memberName = member.locator('bdi').first();
  // The avatar (an image, or initials when there is none) is the row's first column.
  const avatar = member.locator(':scope > div').first();
  expect((await box(avatar)).x).toBeLessThan((await box(memberName)).x);
  expect(await direction(member)).toBe('ltr');
  await expectNoHorizontalScroll(page);
});

test('a name with only Latin letters is not turned right to left', async ({ page }) => {
  const name = uniqueName('lat');
  await browserUser(page, name);
  await createProfileInBrowser(page, 'Kareem 10', `GID-${name}`.slice(0, 24));
  await page.goto(`/players/${name}`);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Kareem 10');
  expect(await direction(heading.locator('bdi'))).toBe('ltr');
});
