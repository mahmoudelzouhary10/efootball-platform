import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { browserUser, createProfileInBrowser, resetRateLimits, uniqueName } from './helpers';

/**
 * The fixed bottom nav must never cover a control. Reproduces the full-page screenshot where the
 * nav crossed the dashboard's empty-state "Found a clan" button, in normal viewports: scroll to
 * the button, focus it, check nothing is painted over it, tap it.
 */
test.beforeEach(resetRateLimits);
test.skip(({ isMobile }) => !isMobile, 'phone widths only');

for (const [w, h] of [
  [360, 780],
  [390, 844],
  [430, 932],
] as const) {
  test(`empty-state clan buttons sit above the nav at ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const u = uniqueName('nav');
    await browserUser(page, u);
    await createProfileInBrowser(page, 'Nav Check', `GID-${u}`.slice(0, 24));
    await page.goto('/dashboard');
    for (const name of ['Find a clan', 'Found a clan']) {
      const button = page.getByRole('link', { name, exact: true });
      // Scrolled to the very bottom: the furthest a user can bring it up.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await button.scrollIntoViewIfNeeded();
      await button.focus();
      const r = await page.evaluate((label) => {
        const el = [...document.querySelectorAll('main a')].find(
          (a) => a.textContent?.trim() === label,
        )!;
        const b = el.getBoundingClientRect();
        const nav = document.querySelector('nav.fixed')!.getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        const cy = b.top + b.height / 2;
        const cx = b.left + b.width / 2;
        // Inside the rounded shape (10px radius): middle of each edge, 3px in.
        const points: [number, number][] = [
          [b.left + 3, cy],
          [b.right - 3, cy],
          [cx, b.top + 3],
          [cx, b.bottom - 3],
        ];
        const corners = points.every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
        return {
          bottom: b.bottom,
          top: b.top,
          navTop: nav.top,
          hitsButton: el.contains(hit),
          hit: hit ? `${hit.tagName} ${hit.className}`.slice(0, 80) : null,
          corners,
          focused: document.activeElement === el,
        };
      }, name);
      expect(r.focused, `${name} focused`).toBe(true);
      expect(r.bottom, `${name} bottom above the nav`).toBeLessThanOrEqual(r.navTop);
      expect(r.hitsButton && r.corners, `${name} not covered: ${JSON.stringify(r)}`).toBe(true);
    }
    const dir = path.resolve(__dirname, '../.e2e-screens/mobile-nav');
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, `dashboard-empty-${w}.png`) }); // viewport, not full page
    await page.getByRole('link', { name: 'Found a clan', exact: true }).tap();
    await expect(page).toHaveURL(/\/clans\/apply$/);
  });
}
