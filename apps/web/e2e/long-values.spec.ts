import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import {
  apiActor,
  browserUser,
  grantRole,
  pngFile,
  resetRateLimits,
  uniqueName,
  uniqueTag,
} from './helpers';

/**
 * Longest values the contracts accept, unbroken (no spaces to wrap at), on the narrow phones:
 * 24-character Game ID, 24-character display name (Latin, and mixed Arabic/Latin), 20-character
 * username, 32-character mixed clan name. Every value must stay whole and readable: its painted
 * text inside the viewport, its card and any clipping parent, not on top of neighbouring content,
 * not truncated with an ellipsis, and selectable. Values are never shortened.
 */
test.beforeEach(resetRateLimits);
test.skip(({ isMobile }) => !isMobile, 'phone widths only');

const WIDTHS = [
  [360, 780],
  [390, 844],
  [430, 932],
] as const;

const rand = (n: number) =>
  Array.from(
    { length: n },
    () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)],
  ).join('');

interface Bounds {
  value: string;
  found: boolean;
  problems: string[];
}

/** Measures where the browser actually paints `value` and lists every way it escapes. */
async function bounds(page: Page, value: string, vw: number): Promise<Bounds> {
  return page.evaluate(
    ([value, vw]) => {
      const problems: string[] = [];
      const walker = document.createTreeWalker(
        document.querySelector('main')!,
        NodeFilter.SHOW_TEXT,
      );
      let node: Text | null = null;
      while (walker.nextNode()) {
        const t = walker.currentNode as Text;
        if (t.data.includes(value)) {
          node = t;
          break;
        }
      }
      if (!node) return { value: value as string, found: false, problems: ['not on the page'] };
      const range = document.createRange();
      const start = node.data.indexOf(value);
      range.setStart(node, start);
      range.setEnd(node, start + value.length);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      const u = {
        left: Math.min(...rects.map((r) => r.left)),
        right: Math.max(...rects.map((r) => r.right)),
        top: Math.min(...rects.map((r) => r.top)),
        bottom: Math.max(...rects.map((r) => r.bottom)),
      };
      if (u.left < -0.5 || u.right > vw + 0.5)
        problems.push(`outside the ${vw}px screen (${Math.round(u.left)}–${Math.round(u.right)})`);
      const el = node.parentElement!;
      const cs = getComputedStyle(el);
      if (cs.userSelect === 'none') problems.push('not selectable');
      if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1)
        problems.push('truncated with an ellipsis');
      // Every clipping ancestor, and the card the value sits in, must contain the painted text.
      for (let a: HTMLElement | null = el; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        const clips = [s.overflowX, s.overflowY, s.overflow].some((o) => o !== 'visible');
        const card = /radius-card|hero-board/.test(a.className);
        if (!clips && !card) continue;
        const r = a.getBoundingClientRect();
        if (
          u.left < r.left - 0.5 ||
          u.right > r.right + 0.5 ||
          u.top < r.top - 0.5 ||
          u.bottom > r.bottom + 0.5
        )
          problems.push(
            `escapes ${card ? 'its card' : 'a clipping parent'} <${a.tagName.toLowerCase()} class="${a.className.slice(0, 40)}">`,
          );
        if (card) break;
      }
      // Adjacent content: siblings of the value's block must not be painted over it.
      let block: HTMLElement = el;
      while (block.parentElement && getComputedStyle(block).display.startsWith('inline'))
        block = block.parentElement;
      for (const sib of block.parentElement ? [...block.parentElement.children] : []) {
        if (sib === block) continue;
        const r = sib.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const overlap =
          Math.min(u.right, r.right) - Math.max(u.left, r.left) > 1 &&
          Math.min(u.bottom, r.bottom) - Math.max(u.top, r.top) > 1;
        if (overlap)
          problems.push(
            `overlaps <${sib.tagName.toLowerCase()}> "${(sib.textContent || '').trim().slice(0, 30)}"`,
          );
      }
      return { value, found: true, problems };
    },
    [value, vw] as const,
  );
}

async function expectWhole(page: Page, values: string[], label: string) {
  const vw = page.viewportSize()!.width;
  for (const v of values) {
    const b = await bounds(page, v, vw);
    expect(b.problems, `${label}: "${v}"`).toEqual([]);
  }
  // On a phone the layout viewport grows with wide content, so compare with the device width.
  const layout = await page.evaluate(() => ({
    inner: innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  if (Math.max(layout.inner, layout.scroll) > vw) {
    const wide = await page.evaluate(
      (vw) =>
        [...document.querySelectorAll('body *')]
          .filter(
            (e) =>
              e.getBoundingClientRect().right > vw + 0.5 &&
              !e.closest('nav.fixed, .fixed') &&
              ![...e.children].some((c) => c.getBoundingClientRect().right > vw + 0.5),
          )
          .slice(0, 6)
          .map(
            (e) =>
              `<${e.tagName.toLowerCase()} class="${(e.getAttribute('class') || '').slice(0, 50)}"> ${(e.textContent || '').trim().slice(0, 30)}`,
          ),
      vw,
    );
    expect(wide, `${label}: page wider than the ${vw}px screen`).toEqual([]);
  }
}

async function shot(page: Page, name: string) {
  const dir = path.resolve(__dirname, '../.e2e-screens/long-values');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
}

test('longest Game ID, display name and username stay whole on 360, 390 and 430', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const username = ('w'.repeat(14) + rand(6).toLowerCase()).slice(0, 20); // 20, the maximum
  const displayName = 'W'.repeat(18) + rand(6); // 24, the maximum, no spaces
  const gameId = 'W'.repeat(18) + rand(6); // 24, the maximum, no spaces
  expect([username.length, displayName.length, gameId.length]).toEqual([20, 24, 24]);

  await browserUser(page, username);
  await page.goto('/me/profile');
  await page.getByLabel('Display name').fill(displayName);
  await page.getByLabel('Game ID (User ID)').fill(gameId);
  await page.getByLabel('Country').selectOption('EG');
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  for (const [w, h] of WIDTHS) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/players/${username}`);
    await expectWhole(page, [displayName, username], `player@${w}`);
    // Public profiles show the verification status only (Game ID privacy, 17 Dec 2026).
    expect(await page.content()).not.toContain(gameId);
    await shot(page, `player-${w}`);

    // The owner's own view keeps the full ID: whole, and copyable as the exact stored value.
    await page.goto('/dashboard');
    await expectWhole(page, [displayName, gameId], `dashboard@${w}`);
    const selected = await page.evaluate((id) => {
      const el = [...document.querySelectorAll('main *')].find(
        (e) => e.childElementCount === 0 && e.textContent === id,
      )!;
      const r = document.createRange();
      r.selectNodeContents(el);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(r);
      return getSelection()!.toString();
    }, gameId);
    expect(selected).toBe(gameId);
    await shot(page, `dashboard-${w}`);

    await page.goto('/me/profile');
    await expect(page.getByLabel('Game ID (User ID)')).toHaveValue(gameId); // never shortened
    await expect(page.getByLabel('Display name')).toHaveValue(displayName);
    for (const label of ['Display name', 'Game ID (User ID)']) {
      const box = await page.getByLabel(label).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(w);
    }
    await expectWhole(page, [], `profile form@${w}`);
    await shot(page, `profile-form-${w}`);
  }
});

test('mixed Arabic/Latin names stay whole in the clan header, roster and player page', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const leader = uniqueName('lvl');
  const displayName = 'فرسانالنيلRoyalKnights' + rand(2); // 24, unbroken, mixed direction
  const tag = uniqueTag();
  const clanName = 'فرسانالنيلالملكيKnightsRoyal' + rand(4); // 32, unbroken, mixed direction
  expect([displayName.length, clanName.length]).toEqual([24, 32]);

  await browserUser(page, leader);
  await page.goto('/me/profile');
  await page.getByLabel('Display name').fill(displayName);
  await page.getByLabel('Game ID (User ID)').fill(`GID${rand(21)}`);
  await page.getByLabel('Country').selectOption('EG');
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const origin = { Origin: new URL(page.url()).origin };
  const logo = await page.request.post('/api/v1/media/images?kind=clan_logo', {
    headers: origin,
    multipart: { file: await pngFile() },
  });
  const app = await page.request.post('/api/v1/clan-applications', {
    headers: origin,
    data: {
      name: clanName,
      tag,
      logoMediaId: (await logo.json()).id,
      description: 'Long-name layout check.',
      contactUrl: 'https://discord.gg/e2e',
    },
  });
  expect(app.status(), await app.text()).toBe(201);
  const admin = await apiActor(uniqueName('adm'));
  await grantRole(admin, 'admin');
  expect(
    (
      await admin.api.post(`/api/v1/admin/clan-applications/${(await app.json()).id}/approve`)
    ).status(),
  ).toBe(200);

  for (const [w, h] of WIDTHS) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/clans/${tag}`);
    await expect(page.locator('h1')).toHaveText(clanName);
    await expectWhole(page, [clanName, displayName], `clan@${w}`);
    await shot(page, `clan-${w}`);
    await page.goto(`/players/${leader}`);
    await expectWhole(page, [displayName, clanName], `player-mixed@${w}`);
    await shot(page, `player-mixed-${w}`);
  }
});
