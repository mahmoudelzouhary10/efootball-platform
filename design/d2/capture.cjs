// Direction D v2 prototype: screenshots and assertions. Portable: no machine-specific paths.
//
//   node d2/capture.cjs              all pages, all widths, all checks
//   node d2/capture.cjs --no-shots   checks only
//
// Playwright is found from PLAYWRIGHT_DIR, this folder, the working directory or any parent
// node_modules. The browser is CHROME_CHANNEL (e.g. "chrome") or Playwright's bundled Chromium.
// Results: d2/shots/*.jpg and d2/capture-report.json. Exit code 1 if any assertion fails.
const http = require('http');
const fs = require('fs');
const path = require('path');

function loadPlaywright() {
  const bases = [process.env.PLAYWRIGHT_DIR, __dirname, process.cwd()].filter(Boolean);
  for (const name of ['@playwright/test', 'playwright']) {
    try { return require(require.resolve(name, { paths: bases })); } catch {}
  }
  console.error('Playwright not found. Run `npm i -D @playwright/test` in design/, or set PLAYWRIGHT_DIR.');
  process.exit(2);
}
const { chromium } = loadPlaywright();

const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'shots');
const SHOTS = !process.argv.includes('--no-shots');
const WIDTHS = [[360, 780], [390, 844], [430, 932], [1024, 768], [1440, 900]];
const STATES = ['scheduled', 'reschedule', 'cancelled', 'checkin', 'opp-wait', 'host', 'room', 'playing', 'report', 'sent', 'offline', 'upload',
  'noshow', 'disconnect', 'wrongopp', 'badsettings', 'accident', 'deadline', 'confirmed', 'conflict', 'referee', 'decided', 'appeal'];
const EXPECT_TALLY = { confirmed: '1–0', decided: '1–0', appeal: '1–0' }; // every other state: 0–0
const types = { '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };

const results = { pass: 0, fail: 0, failures: [], pages: 0, shots: 0 };
const ok = (cond, what) => { if (cond) results.pass++; else { results.fail++; results.failures.push(what); console.log('FAIL', what); } };

const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0].split('#')[0]));
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); });
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/d2/`;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  const pages = fs.readdirSync(__dirname).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).sort();
  results.pages = pages.length;
  const ctxFor = (w, h) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1, isMobile: w < 500, hasTouch: w < 500 });

  const layout = async (pg, name) => pg.evaluate(() => {
    const vis = el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().height > 0; };
    const nav = [...document.querySelectorAll('.bottomnav')].find(vis), bar = [...document.querySelectorAll('.actionbar')].find(vis);
    let clash = false;
    if (nav && bar) { const a = nav.getBoundingClientRect(), b = bar.getBoundingClientRect(); clash = a.top < b.bottom && b.top < a.bottom; }
    const h1 = [...document.querySelectorAll('h1')].map(e => e.textContent.trim());
    const amber = [...document.querySelectorAll('body *')].filter(e => {
      if (!vis(e) || e.closest('.proto') || e.hasAttribute('data-swatch')) return false;
      const s = getComputedStyle(e); return (s.backgroundColor === 'rgb(255, 176, 0)' || s.color === 'rgb(255, 176, 0)') && !/On air/.test((e.closest('.chip') || e).textContent);
    }).map(e => (e.className || e.tagName) + ':' + e.textContent.trim().slice(0, 24));
    return { over: document.documentElement.scrollWidth - innerWidth, clash, h1, amber };
  });

  // 1. Every page at every width
  for (const page of pages) for (const [w, h] of WIDTHS) {
    const ctx = await ctxFor(w, h); const pg = await ctx.newPage();
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(base + page + '.html?shoot'); await pg.evaluate(() => document.fonts.ready);
    const r = await layout(pg);
    const tag = `${page}@${w}`;
    ok(r.over <= 0, `${tag}: no horizontal overflow (got ${r.over}px)`);
    ok(!r.clash, `${tag}: bottom nav and action bar never overlap`);
    ok(r.h1.length === 1 && r.h1[0].length >= 4 && !/^(page|title|untitled)$/i.test(r.h1[0]), `${tag}: exactly one meaningful h1 (got ${JSON.stringify(r.h1)})`);
    ok(r.amber.length === 0, `${tag}: amber only on "On air" (got ${r.amber.slice(0, 3)})`);
    ok(errs.length === 0, `${tag}: no script errors (${errs[0] || ''})`);
    if (SHOTS) { await pg.screenshot({ path: path.join(out, `${page}-${w}.jpg`), fullPage: true, type: 'jpeg', quality: 70 }); results.shots++;
      if (w < 500) { await pg.screenshot({ path: path.join(out, `${page}-${w}-screen.jpg`), type: 'jpeg', quality: 75 }); results.shots++; } }
    await ctx.close();
  }

  // 2. All 23 match states at mobile width: one scenario drives every view
  for (const s of STATES) {
    const ctx = await ctxFor(390, 844); const pg = await ctx.newPage();
    await pg.goto(base + 'match.html?shoot#' + s); await pg.evaluate(() => document.fonts.ready);
    const r = await pg.evaluate(() => {
      const rows = [...document.querySelectorAll('#rows .game')].map(li => ({ status: li.dataset.status, score: li.querySelector('.gs').textContent.trim() }));
      let a = 0, b = 0;
      for (const x of rows) if (x.status === 'conf' || x.status === 'dec') { const [p, q] = x.score.split('–').map(Number); if (p > q) a++; else if (q > p) b++; }
      const text = document.getElementById('state').textContent;
      const said = [...text.matchAll(/series (?:is|stays) (\d)–(\d)/g)].map(m => m[1] + '–' + m[2]);
      const chat = document.getElementById('chatlog').textContent;
      return { tally: document.getElementById('tally').textContent, derived: a + '–' + b, said, rows, text, chat, wonText: /You won/.test(document.body.textContent),
        g2: rows[1].status, finalCells: document.querySelectorAll('#rows .conf, #rows .dec').length, bar: document.querySelectorAll('.actionbar .btn').length };
    });
    const expect = EXPECT_TALLY[s] || '0–0';
    ok(r.tally === expect, `match#${s}: header tally ${r.tally} = expected ${expect}`);
    ok(r.tally === r.derived, `match#${s}: header tally ${r.tally} = tally derived from game rows ${r.derived}`);
    ok(r.said.every(x => x === r.tally), `match#${s}: state text series ${r.said} agrees with header ${r.tally}`);
    ok(!r.wonText, `match#${s}: no "You won" wording anywhere`);
    ok((r.g2 === 'next') === (expect === '1–0'), `match#${s}: game 2 is next exactly when game 1 counts (g2=${r.g2})`);
    ok(r.finalCells === (expect === '1–0' ? 1 : 0), `match#${s}: final-score styling only on a counted game (${r.finalCells})`);
    ok(r.bar >= 1 && r.bar <= 2, `match#${s}: one action bar with 1–2 actions`);
    if (s === 'confirmed') ok(/Game 1 confirmed/.test(r.chat) && (r.chat.match(/confirmed/g) || []).length === 1, 'match#confirmed: one confirmation event in chat');
    if (s === 'conflict') ok((r.chat.match(/case A-121 opened/g) || []).length === 1 && /0–0/.test(r.text), 'match#conflict: one private case, series 0–0');
    if (['sent', 'upload', 'offline'].includes(s)) ok(/Saved on this phone/.test(r.text) && /Received by the server/.test(r.text) && /Screenshot uploaded/.test(r.text), `match#${s}: draft, server receipt and upload shown separately`);
    if (SHOTS) { await pg.screenshot({ path: path.join(out, `match-${s}-390-screen.jpg`), type: 'jpeg', quality: 75 }); results.shots++; }
    await ctx.close();
  }

  // 3. Time zones: one instant, the viewer's zone, full UTC kept
  for (const [tz, kick, resched] of [['Africa/Cairo', 'Thu 17 Dec 23:00', 'Fri 18 Dec 21:00'], ['Europe/Istanbul', 'Fri 18 Dec 00:00', 'Fri 18 Dec 22:00']]) {
    const ctx = await ctxFor(390, 844); const pg = await ctx.newPage();
    await pg.goto(base + `match.html?shoot&tz=${tz}#reschedule`);
    const r = await pg.evaluate(() => ({
      kick: document.querySelector('#state time[datetime="2026-12-17T21:00:00Z"][data-f=date]')?.textContent,
      res: document.querySelector('#state time[datetime="2026-12-18T19:00:00Z"][data-f=date]')?.textContent,
      title: document.querySelector('#state time[datetime="2026-12-17T21:00:00Z"]')?.title,
      label: document.querySelector('#state time[datetime="2026-12-17T21:00:00Z"]')?.getAttribute('aria-label') }));
    ok(r.kick === kick, `time ${tz}: 2026-12-17 21:00 UTC reads "${kick}" (got "${r.kick}")`);
    ok(r.res === resched, `time ${tz}: reschedule 2026-12-18 19:00 UTC reads "${resched}" as its own instant (got "${r.res}")`);
    ok(/21:00 UTC/.test(r.title || ''), `time ${tz}: UTC kept in the title (${r.title})`);
    ok(/time$/.test(r.label || '') && /December/.test(r.label || ''), `time ${tz}: accessible label in the viewer's zone (${r.label})`);
    await ctx.close();
  }

  // 4. Report sheet: Escape closes, focus returns, Tab stays inside
  {
    const ctx = await ctxFor(390, 844); const pg = await ctx.newPage();
    await pg.goto(base + 'report.html?shoot#review');
    ok(await pg.evaluate(() => document.activeElement && document.activeElement.id === 'rt'), 'report: focus moves to the sheet title on open');
    for (let i = 0; i < 12; i++) await pg.keyboard.press('Tab');
    ok(await pg.evaluate(() => document.getElementById('sheet').contains(document.activeElement)), 'report: Tab stays inside the sheet');
    await pg.keyboard.press('Escape');
    ok(await pg.evaluate(() => document.getElementById('scrim').hidden && document.activeElement.id === 'open-report'), 'report: Escape closes and focus returns to "Report result"');
    ok(!(await pg.evaluate(() => /You won/.test(document.body.innerHTML))), 'report: review step never says "You won"');
    await ctx.close();
  }

  // 5. Broadcast overlay respects the 3-minute delay (no spoilers)
  {
    const ctx = await ctxFor(1440, 900); const pg = await ctx.newPage();
    await pg.goto(base + 'live.html?shoot');
    const r = await pg.evaluate(() => ({ before: __overlayAt('2026-12-17T21:46:59Z'), after: __overlayAt('2026-12-17T21:47:00Z'), latest: __latestAt('2026-12-17T21:45:00Z'),
      shown: document.querySelector('[data-overlay]').textContent, latestHidden: document.getElementById('latest').hidden }));
    ok(r.before === '2–1', `overlay: game 4 confirmed 21:44:00 is not shown at 21:46:59 (got ${r.before})`);
    ok(r.after === '3–1', `overlay: shown from 21:47:00, exactly the 3-minute delay (got ${r.after})`);
    ok(r.latest === '3–1' && r.shown === '2 – 1' && r.latestHidden, 'overlay: page shows the delayed score; latest only on request');
    await pg.goto(base + 'control-room.html?shoot');
    ok(await pg.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Final result')?.disabled === true), 'control room: Final result disabled while game 4 of 5 is in progress');
    ok(await pg.evaluate(() => /game 4 of 5/.test(document.getElementById('whyfin')?.textContent || '')), 'control room: says why Final result is disabled');
    await pg.goto(base + 'control-room.html?shoot#final-ready');
    ok(await pg.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Final result')?.disabled === false), 'control room: Final result enabled once the fixture is final');
    await pg.goto(base + 'control-room.html?shoot#requested');
    ok(await pg.evaluate(() => /never publishes/.test(document.body.textContent) && !/QF2[^<]*On air/.test(document.body.innerHTML)), 'control room: a request publishes nothing');
    await ctx.close();
  }

  // 6. Keyboard open (emulated: viewport shrinks, interactive-widget=resizes-content), long mixed-direction names
  {
    const ctx = await ctxFor(390, 844); const pg = await ctx.newPage();
    await pg.goto(base + 'match.html?shoot#playing');
    await pg.focus('#match-chat textarea'); await pg.setViewportSize({ width: 390, height: 480 }); await pg.waitForTimeout(150);
    const r = await pg.evaluate(() => { const c = document.querySelector('#match-chat .composer').getBoundingClientRect(); const bar = document.querySelector('.actionbar');
      return { bottom: c.bottom, top: c.top, h: innerHeight, barShown: getComputedStyle(bar).display !== 'none' }; });
    ok(r.top >= 0 && r.bottom <= r.h + 1, `keyboard (emulated): composer visible above the keyboard (${Math.round(r.top)}–${Math.round(r.bottom)} of ${r.h})`);
    ok(!r.barShown, 'keyboard (emulated): action bar steps aside while typing');
    await pg.setViewportSize({ width: 360, height: 780 });
    await pg.goto(base + 'match-clan.html?shoot');
    const n = await pg.evaluate(() => { document.querySelectorAll('.board .nm2').forEach(e => e.textContent = 'فرسان النيل الملكي للرياضات Royal Esports Club 2027'); return { over: document.documentElement.scrollWidth - innerWidth, lines: Math.round(document.querySelector('.board .nm2').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.board .nm2')).lineHeight)) }; });
    ok(n.over <= 0 && n.lines <= 2, `long mixed-direction clan name at 360: no overflow, ≤2 lines (${JSON.stringify(n)})`);
    await ctx.close();
  }

  await browser.close(); server.close();
  fs.writeFileSync(path.join(__dirname, 'capture-report.json'), JSON.stringify(results, null, 1));
  console.log(`pages ${results.pages} · widths ${WIDTHS.length} · shots ${results.shots} · assertions passed ${results.pass} · failed ${results.fail}`);
  process.exit(results.fail ? 1 : 0);
})();
