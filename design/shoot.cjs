// Screenshots at real viewport sizes, full page. Usage: node shoot.cjs a b c
const { chromium } = require('/home/claude/efp-p01/apps/web/node_modules/@playwright/test');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = __dirname;
const out = path.join(root, 'shots');
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const server = http
  .createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(req.url.split('?')[0].split('#')[0]));
    fs.readFile(p, (e, b) => {
      if (e) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
      res.end(b);
    });
  })
  .listen(8790);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const dirs = process.argv.slice(2);
  const shots = [];
  for (const d of dirs) {
    shots.push(
      [d, 'home', 1440, 900, ''],
      [d, 'home', 390, 844, ''],
      [d, 'match', 1440, 900, ''],
      [d, 'match', 390, 844, ''],
      [d, 'match', 390, 844, 'chat'],
      [d, 'match', 360, 780, ''],
      [d, 'match', 430, 932, ''],
      [d, 'home', 360, 780, ''],
    );
    if (d === 'c') shots.push([d, 'match', 390, 844, 'report']);
    if (fs.existsSync(path.join(root, 'out', d, 'components.html')))
      shots.push([d, 'components', 1440, 900, '']);
  }
  for (const [d, page, w, h, hash] of shots) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: w < 500 ? 2 : 1,
      isMobile: w < 500,
      hasTouch: w < 500,
    });
    const pg = await ctx.newPage();
    await pg.goto(`http://localhost:8790/out/${d}/${page}.html${hash ? '#' + hash : ''}`);
    await pg.evaluate(() => document.fonts.ready);
    const over = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const name = `${d}-${page}${hash ? '-' + hash : ''}-${w}.jpg`;
    await pg.screenshot({ path: path.join(out, name), fullPage: true, type: 'jpeg', quality: 82 });
    // the first screen only, as a phone shows it
    if (w < 500)
      await pg.screenshot({
        path: path.join(out, name.replace('.jpg', '-screen.jpg')),
        type: 'jpeg',
        quality: 82,
      });
    console.log(name, 'overflow', over);
    await ctx.close();
  }
  await browser.close();
  server.close();
})();
