#!/usr/bin/env node
// Serves the site on a free local port and drives it in headless Chromium.
//   driver.mjs smoke                       full check, exits 1 on any failure
//   driver.mjs [--mobile|--width N] [--reduced] < commands   (see SKILL.md)
// BASE_URL=https://... drives a deployed copy instead. SHOTS=dir changes the output folder.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
// require, not import: a global Playwright is found through NODE_PATH, which ESM import ignores.
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SHOTS = path.resolve(process.env.SHOTS || '/tmp/nag-shots');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const args = process.argv.slice(2);
const has = f => args.includes(f);
fs.mkdirSync(SHOTS, { recursive: true });

const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
let base = process.env.BASE_URL?.replace(/\/?$/, '/');
if (!base) {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
}
const proxy = process.env.HTTPS_PROXY;
const browser = await chromium.launch({ proxy: proxy ? { server: proxy, bypass: '127.0.0.1' } : undefined });

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 }, ...opts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.problems = [];
  page.on('pageerror', e => page.problems.push('js: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) page.problems.push(r.status() + ' ' + r.url()); });
  page.on('requestfailed', r => page.problems.push('failed ' + r.url() + ' ' + r.failure()?.errorText));
  // The enquiry form opens WhatsApp with window.open; record it instead of leaving the page.
  await page.addInitScript(() => { window.__opened = []; window.open = u => { window.__opened.push(u); return null; }; });
  await page.goto(base, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const mobile = { ...devices['iPhone 14'], defaultBrowserType: undefined };

// Stage 1-4 of the scroll scene: scrolls the way terrain.js measures it, then lets the drawing catch up.
async function stage(page, n) {
  await page.evaluate(k => {
    const s = document.getElementById('home'), h = document.getElementById('header').offsetHeight;
    const run = s.offsetHeight - s.querySelector('.land-stage').offsetHeight;
    scrollTo({ top: s.offsetTop - h + run * (k - 1) / 3.25 + 2, behavior: 'instant' });
  }, n);
  await page.waitForTimeout(1800);
  return page.textContent('.step.on :is(h1, h2)'); // stage 1 is the page's h1
}
async function goto(page, id) {
  await page.evaluate(i => document.getElementById(i).scrollIntoView({ behavior: 'instant' }), id);
  await page.waitForTimeout(id === 'printing' ? 5200 : 2200); // the play-once drawings
}
async function shot(page, name, sel) {
  const file = path.join(SHOTS, name + '.png');
  await (sel ? page.locator(sel) : page).screenshot({ path: file });
  return file;
}

async function smoke() {
  let failed = 0;
  const check = (name, ok, detail = '') => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== '' ? '  ' + detail : '')); };
  const quiet = (name, p) => check(name + ': no errors', !p.problems.length, p.problems.join(' | '));
  const results = await Promise.allSettled([
    (async () => {
      const p = await open();
      const heads = [];
      for (let n = 1; n <= 4; n++) heads.push(await stage(p, n));
      check('desktop: 4 scroll stages', new Set(heads).size === 4, heads.join(' > '));
      await shot(p, 'desktop-stage4');
      await goto(p, 'services');
      await p.hover('#svc > li:nth-child(5) > button');
      check('desktop: hover opens service 5', await p.locator('#svc > li:nth-child(5).on').count() === 1);
      await shot(p, 'desktop-services', '#services');
      await p.evaluate(() => document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; }));
      await p.waitForLoadState('networkidle');
      check('desktop: images load', await p.evaluate(() => [...document.images].every(i => i.naturalWidth)));
      check('desktop: Anek Latin font loaded', await p.evaluate(() => [...document.fonts].some(f => /Anek Latin/.test(f.family) && f.status === 'loaded')));
      quiet('desktop', p);
    })(),
    (async () => {
      const p = await open(mobile);
      await p.tap('.menu');
      check('phone: menu opens', await p.getAttribute('.menu', 'aria-expanded') === 'true');
      await p.tap('#nav a[href="#services"]');
      check('phone: menu closes on pick', await p.getAttribute('.menu', 'aria-expanded') === 'false');
      await p.waitForTimeout(1500);
      const b = p.locator('#svc > li:nth-child(9) > button');
      await b.tap(); const opened = await b.getAttribute('aria-expanded');
      await b.tap(); const closed = await b.getAttribute('aria-expanded');
      check('phone: service opens and closes', opened === 'true' && closed === 'false');
      await p.tap('#contactForm .btn');
      check('form: empty is refused', /Enter your name/.test(await p.textContent('#nameErr')) && /phone number/.test(await p.textContent('#phoneErr')) && await p.evaluate(() => document.activeElement.name === 'name'));
      await p.fill('[name=name]', 'Test & Co');
      await p.fill('[name=phone]', '99');
      await p.tap('#contactForm .btn');
      const url = (await p.evaluate(() => window.__opened))[0] || '';
      check('form: WhatsApp link', url.startsWith('https://wa.me/919564295656?text=') && decodeURIComponent(url).includes('Name: Test & Co\nPhone: 99'));
      await shot(p, 'phone-contact');
      quiet('phone', p);
    })(),
    (async () => {
      const p = await open({ reducedMotion: 'reduce' });
      await p.click('.land-nav li:nth-child(3) button', { force: true });
      await p.waitForTimeout(700);
      const h = await p.textContent('.step.on h2');
      check('reduced motion: stage button works', h === await p.textContent('.step:nth-of-type(3) h2'), h);
    })(),
    ...[320, 390, 768, 960, 1920].map(async w => {
      const p = await open({ viewport: { width: w, height: 800 } });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(`width ${w}: no sideways scroll`, over <= 0, over > 0 ? over + 'px' : '');
    }),
  ]);
  for (const r of results) if (r.status === 'rejected') check('run', false, r.reason.message.split('\n')[0]);
  console.log(failed ? `${failed} FAILED` : 'ALL PASSED', '- screenshots in', SHOTS);
  return failed;
}

async function repl() {
  const w = args.indexOf('--width');
  const page = await open({
    ...(has('--mobile') ? mobile : {}),
    ...(w >= 0 ? { viewport: { width: +args[w + 1], height: 820 } } : {}),
    ...(has('--reduced') ? { reducedMotion: 'reduce' } : {}),
  });
  const cmds = {
    stage: async a => stage(page, +a),
    goto: async a => { await goto(page, a); return 'at #' + a; },
    click: async a => { await page.click(a); await page.waitForTimeout(500); return 'ok'; },
    hover: async a => { await page.hover(a); await page.waitForTimeout(500); return 'ok'; },
    fill: async a => { const [, s, v] = a.match(/^(\S+)\s+(.*)$/); await page.fill(s, v); return 'ok'; },
    text: async a => page.textContent(a),
    eval: async a => JSON.stringify(await page.evaluate(a)),
    opened: async () => (await page.evaluate(() => window.__opened)).map(decodeURIComponent).join('\n') || 'none',
    ss: async a => { const [n = 'shot', ...s] = a.split(' ').filter(Boolean); return shot(page, n, s.join(' ')); },
    errors: async () => page.problems.join('\n') || 'none',
  };
  let failed = 0;
  for await (const line of readline.createInterface({ input: process.stdin })) {
    const [, c, a] = line.trim().match(/^(\S*)\s*(.*)$/);
    if (!c || c[0] === '#') continue;
    if (c === 'quit') break;
    try {
      if (!cmds[c]) throw new Error('unknown command; use ' + Object.keys(cmds).join(', '));
      console.log(`${line.trim()} -> ${await cmds[c](a)}`);
    } catch (e) { failed++; console.log(`${line.trim()} -> ERROR ${e.message.split('\n')[0]}`); }
  }
  return failed;
}

let bad = 1;
try { bad = await (args[0] === 'smoke' ? smoke() : repl()); }
finally { await browser.close(); server.close(); }
process.exit(bad ? 1 : 0);
