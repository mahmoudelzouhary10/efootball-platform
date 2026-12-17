// Direction D screenshots + overflow/overlap checks. Usage: node d/shoot.cjs [page...]
const { chromium } = require('/home/claude/efp-p01/apps/web/node_modules/@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'shots');
const types = { '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0].split('#')[0]));
  fs.readFile(p, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); });
}).listen(8792);
const all = fs.readdirSync(__dirname).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5));
const pages = process.argv.length > 2 ? process.argv.slice(2) : all;
const M = ['checkin','opp-wait','host','room','playing','report','sent','confirmed','conflict','noshow','disconnect','wrongopp','badsettings','accident','upload','offline','deadline','referee','decided','appeal','cancelled','reschedule'];
const extra = {
  match: [[360, 780, ''], [430, 932, ''], ...M.map(h => [390, 844, h]), [1440, 900, 'conflict'], [1440, 900, 'room']],
  report: [[360, 780, ''], [430, 932, ''], ...['review','sending','failed','offline','done'].map(h => [390, 844, h]), [1440, 900, 'review']],
  home: ['clan','spectator','organizer','community'].flatMap(h => [[1440, 900, h], [390, 844, h]]),
  dispute: [[360, 780, '']], 'dispute-referee': [[360, 780, '']], 'match-clan': [[360, 780, '']],
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const missing = new Set();
  for (const page of pages) {
    for (const [w, h, hash] of [[1440, 900, ''], [390, 844, ''], ...(extra[page] || [])]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1, isMobile: w < 500, hasTouch: w < 500 });
      const pg = await ctx.newPage();
      pg.on('response', r => { if (r.status() === 404) missing.add(r.url()); });
      await pg.goto(`http://localhost:8792/d2/${page}.html?shoot${hash ? '#' + hash : ''}`);
      await pg.evaluate(() => document.fonts.ready);
      const r = await pg.evaluate(() => {
        const over = document.documentElement.scrollWidth - innerWidth;
        // fixed bars: nav and actionbar must not overlap each other; nothing wider than viewport
        const vis = el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().height > 0; };
        const nav = [...document.querySelectorAll('.bottomnav')].find(vis), bar = [...document.querySelectorAll('.actionbar')].find(vis);
        let clash = '';
        if (nav && bar) { const a = nav.getBoundingClientRect(), b = bar.getBoundingClientRect(); if (a.top < b.bottom && b.top < a.bottom) clash = 'nav/actionbar overlap'; }
        const wide = [...document.querySelectorAll('body *')].filter(e => vis(e) && e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('[style*="overflow-x"],.t,.bracket,.seg,.tabs')).slice(0, 3).map(e => e.className || e.tagName);
        return { over, clash, wide };
      });
      const name = `${page}${hash ? '-' + hash : ''}-${w}.jpg`;
      await pg.screenshot({ path: path.join(out, name), fullPage: true, type: 'jpeg', quality: 80 });
      if (w < 500) await pg.screenshot({ path: path.join(out, name.replace('.jpg', '-screen.jpg')), type: 'jpeg', quality: 80 });
      if (r.over > 0 || r.clash || r.wide.length) console.log('ISSUE', name, JSON.stringify(r));
      await ctx.close();
    }
  }
  if (missing.size) console.log('404', [...missing].slice(0, 10));
  console.log('done', pages.length);
  await browser.close(); server.close();
})();
