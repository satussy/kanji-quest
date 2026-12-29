/**
 * Kanji Quest — Playwright smoke test (P1)
 * Run with: npm run test:e2e
 *
 * Serves the static app on an ephemeral localhost port and checks the
 * actual UI: overlay merge, zukan filter/label, 4+ special link, quiz
 * answer/next, and service-worker offline reload.
 *
 * This is a focused smoke test, not a canonical end-to-end suite.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function startServer() {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/index.html';
      const file = path.resolve(ROOT, '.' + rel);
      if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, 'index.html')) {
        res.writeHead(403); res.end('forbidden'); return;
      }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500); res.end('server error');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const server = await startServer();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  try {
    // --- home + data/overlay merge ---
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.KANJI_DATA && window.KANJI_DATA.length === 2136);
    await page.waitForFunction(() => window.KANJI_ENRICH_REST && Object.keys(window.KANJI_ENRICH_REST).length === 1515);
    const data = await page.evaluate(() => ({
      dataLen: window.KANJI_DATA.length,
      enrichLen: Object.keys(window.KANJI_ENRICH_REST || {}).length,
      i: (window.kanjiByChar('一') || {}).meaning || '',
      kyou: (window.kanjiByChar('況') || {}).meaning || '',
      noJp: window.KANJI_DATA.filter(function (k) { return !/[ぁ-んァ-ヶ一-鿿]/.test(k.meaning || ''); }).length,
      placeholder: window.KANJI_DATA.filter(function (k) { return k.meaning === '日本語の説明は準備中'; }).length
    }));
    assert(data.dataLen === 2136, 'KANJI_DATA length is 2136, got ' + data.dataLen);
    assert(data.enrichLen === 1515, 'overlay length is 1515, got ' + data.enrichLen);
    assert(data.i.indexOf('数の1') >= 0, '一 meaning merged from overlay: ' + data.i.slice(0, 120));
    assert(data.kyou === '日本語の説明は準備中', '況 placeholder applied: ' + data.kyou);
    assert(data.noJp === 0, 'no English-only meanings, got ' + data.noJp);
    assert(data.placeholder === 143, 'placeholder count is 143, got ' + data.placeholder);
    console.log('PASS | home data/overlay merge');

    // --- zukan filter/label ---
    await page.goto(base + '/#/zukan', { waitUntil: 'networkidle' });
    const btn = page.locator('[data-zk-uncollected]');
    assert((await btn.innerText()) === 'まだやっていない', 'zukan button initial label');
    await btn.click();
    assert((await btn.innerText()) === 'まだやっていない', 'zukan label stays まだやっていない after toggle');
    assert((await btn.getAttribute('aria-pressed')) === 'true', 'zukan aria-pressed true');
    assert((await page.locator('#zk-grid > *').count()) > 0, 'zukan grid has entries when filtered');
    await btn.click();
    assert((await btn.getAttribute('aria-pressed')) === 'false', 'zukan aria-pressed false after second click');
    assert((await page.locator('#zk-grid > *').count()) > 0, 'zukan grid has entries after reset');
    console.log('PASS | zukan label/filter/aria');

    // --- 4+ special link ---
    await page.goto(base + '/#/home', { waitUntil: 'networkidle' });
    const href = await page.locator('.st-special').getAttribute('href');
    const char = decodeURIComponent(href.split('/').pop());
    const inLevel4 = await page.evaluate(function (c) { return window.KANJI_LEVEL_4_PLUS.includes(c); }, char);
    assert(inLevel4, 'special char is 4+/junior-high level: ' + char);
    await page.locator('.st-special').click();
    await page.waitForFunction(() => location.hash.indexOf('#/write/') === 0);
    await page.waitForFunction(function (c) { return document.body.innerText.indexOf(c) >= 0; }, char);
    console.log('PASS | 4+ special link -> write page (' + char + ')');

    // --- quiz: identify correct option, answer, next ---
    await page.goto(base + '/#/quiz', { waitUntil: 'networkidle' });
    await page.waitForSelector('.quiz-question');
    for (let round = 0; round < 3; round++) {
      const options = page.locator('.quiz-options button[data-char]');
      assert((await options.count()) === 4, 'quiz shows 4 options');
      const matches = await page.evaluate(function () {
        function kreading(kk) {
          if (!kk) return '';
          var kun = (kk.kun || '').trim();
          var on = (kk.on || '').trim();
          if (kun && on) return kun + '（' + on + '）';
          if (kun) return kun;
          if (on) return on;
          return '';
        }
        function compoundQuestion(kk) {
          if (!kk) return null;
          var kun = (kk.kun || '').trim().replace(/-+$/, '');
          if (!kun) return null;
          var candidates = [];
          var seen = {};
          (kk.compounds || []).forEach(function (c) {
            if (!c || !c.word || !c.reading) return;
            if (c.word.charAt(0) !== kk.char) return;
            var reading2 = (c.reading || '').trim();
            if (!reading2 || reading2 === kun) return;
            if (reading2.indexOf(kun) !== 0) return;
            var okurigana = reading2.slice(kun.length);
            if (!okurigana || !/^[ぁ-ゖー]+$/.test(okurigana)) return;
            if (seen[reading2]) return;
            seen[reading2] = true;
            candidates.push({ word: c.word, reading: reading2 });
          });
          if (!candidates.length) return null;
          candidates.sort(function (a, b) {
            if (a.reading.length !== b.reading.length) return a.reading.length - b.reading.length;
            if (a.word.length !== b.word.length) return a.word.length - b.word.length;
            var aTe = /[てで]$/.test(a.word);
            var bTe = /[てで]$/.test(b.word);
            if (aTe !== bTe) return aTe ? 1 : -1;
            return 0;
          });
          return candidates[0];
        }
        const displayed = document.querySelector('.quiz-reading').textContent.trim();
        return Array.from(document.querySelectorAll('.quiz-options button[data-char]'))
          .map(function (b) { return b.dataset.char; })
          .filter(function (ch) {
            const k = window.kanjiByChar(ch);
            const comp = compoundQuestion(k);
            const r = comp ? comp.reading : (kreading(k) || k.char);
            return r === displayed;
          });
      });
      if (matches.length === 1) {
        await page.locator('.quiz-options button[data-char="' + matches[0] + '"]').click();
        await page.waitForSelector('.quiz-feedback');
        const feedback = await page.locator('.quiz-feedback').innerText();
        assert(feedback.indexOf('せいかい！') >= 0, 'quiz correct answer accepted: ' + feedback.slice(0, 120));
      } else {
        // Ambiguous homophones: still exercise the answer/next path.
        await options.nth(0).click();
        await page.waitForSelector('.quiz-feedback');
        console.log('NOTE | quiz round ' + (round + 1) + ' ambiguous reading, exercised answer path only');
      }
      await page.locator('[data-action="next-quiz"]').click();
      await page.waitForSelector('.quiz-question');
    }
    console.log('PASS | quiz render/answer/next (3 rounds)');

    // --- service worker / offline reload ---
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
    await page.reload({ waitUntil: 'networkidle' });
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.KANJI_DATA && window.KANJI_DATA.length === 2136, null, { timeout: 15000 });
    await context.setOffline(false);
    console.log('PASS | service worker offline reload');

    if (pageErrors.length) {
      throw new Error('page errors: ' + pageErrors.join(' | ').slice(0, 500));
    }
    console.log('E2E PASS');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error('E2E FAIL:', e.message);
  process.exit(1);
});
