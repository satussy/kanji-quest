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

async function quizQuestionInfo(page) {
  return page.evaluate(function () {
    var displayed = document.querySelector('.quiz-reading').textContent.trim();
    var options = Array.from(document.querySelectorAll('.quiz-options button[data-char]'))
      .map(function (b) { return b.dataset.char; });
    var matches = options.filter(function (ch) {
      return window.__kanjiQuizTest.readingFor(ch) === displayed;
    });
    return { reading: displayed, options: options, matches: matches };
  });
}

async function main() {
  const server = await startServer();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  // Deterministic quiz/home selection for this smoke test. Production still uses Math.random.
  await page.addInitScript(() => {
    let seed = 0x9e3779b9;
    Math.random = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  });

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

    // Seeded collected chars: the "uncollected" filter must exclude them, and reset must return all.
    await page.evaluate(() => localStorage.setItem('kq_collected_v1', JSON.stringify(['一', '人'])));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#zk-grid .zk-item');
    const uncollectedBtn = page.locator('[data-zk-uncollected]');
    const hasChar = (ch) => page.evaluate((c) => Array.from(document.querySelectorAll('.zk-item')).some((el) =>
      (el.getAttribute('aria-label') || '').indexOf(c + '（') === 0
    ), ch);
    assert(await hasChar('一') && await hasChar('人'), 'seeded collected chars are visible in the all view before filtering');
    await uncollectedBtn.click();
    assert((await hasChar('一')) === false, 'collected 一 is excluded from the uncollected view');
    assert((await hasChar('人')) === false, 'collected 人 is excluded from the uncollected view');
    assert((await page.locator('#zk-grid .zk-item.is-collected').count()) === 0, 'no collected items in uncollected view');
    const pagerText = await page.locator('#zk-pager').innerText();
    assert(pagerText.indexOf('2134 ひょうじ') >= 0, 'uncollected total is 2134, got ' + pagerText);
    assert(pagerText.indexOf('2 / 2136 かいた') >= 0, 'collected count is 2/2136, got ' + pagerText);
    await uncollectedBtn.click();
    const pagerTextReset = await page.locator('#zk-pager').innerText();
    assert(pagerTextReset.indexOf('2136 ひょうじ') >= 0, 'reset returns to 2136, got ' + pagerTextReset);
    console.log('PASS | zukan collected seeding/filter exclusion');

    // --- 4+ special link ---
    await page.goto(base + '/#/home', { waitUntil: 'networkidle' });
    const href = await page.locator('.st-special').getAttribute('href');
    const char = decodeURIComponent(href.split('/').pop());
    const inLevel4 = await page.evaluate(function (c) { return window.KANJI_LEVEL_4_PLUS.includes(c); }, char);
    assert(inLevel4, 'special char is 4+/junior-high level: ' + char);
    const specialText = await page.locator('.st-special').innerText();
    assert(specialText.indexOf(char) < 0, 'special card does not display the target char: ' + char);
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
      const info = await quizQuestionInfo(page);
      if (info.matches.length === 1) {
        await page.locator('.quiz-options button[data-char="' + info.matches[0] + '"]').click();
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

    // Wrong answer and ambiguous homophones: exercise non-answer feedback, ambiguous reads, and next.
    await page.goto(base + '/#/quiz', { waitUntil: 'networkidle' });
    await page.waitForSelector('.quiz-question');
    const wrongInfo = await quizQuestionInfo(page);
    const wrongChar = wrongInfo.options.find((ch) => wrongInfo.matches.indexOf(ch) === -1);
    assert(wrongChar, 'quiz has a wrong option');
    await page.locator('.quiz-options button[data-char="' + wrongChar + '"]').click();
    await page.waitForSelector('.quiz-feedback');
    const wrongFeedback = await page.locator('.quiz-feedback').innerText();
    assert(wrongFeedback.indexOf('ここを みてみよう') >= 0, 'wrong answer shows gentle feedback: ' + wrongFeedback.slice(0, 120));
    const wrongClass = await page.locator('.quiz-options button[data-char="' + wrongChar + '"]').getAttribute('class');
    assert(/wrong/.test(wrongClass), 'wrong option has wrong class');
    const correctClass = await page.locator('.quiz-options button[data-char="' + wrongInfo.matches[0] + '"]').getAttribute('class');
    assert(/correct/.test(correctClass), 'correct option has correct class');
    await page.locator('[data-action="next-quiz"]').click();
    await page.waitForSelector('.quiz-question');

    const ambiguous = await page.evaluate(() => window.__kanjiQuizTest.setAmbiguousQuestion());
    assert(ambiguous, 'ambiguous quiz question is available');
    assert(ambiguous.matches.length >= 3, 'ambiguous group has 3+ matches');
    const ambiguousAnswer = ambiguous.matches.find((ch) => ch !== ambiguous.answer);
    assert(ambiguousAnswer, 'ambiguous group has a non-answer match');
    await page.locator('.quiz-options button[data-char="' + ambiguousAnswer + '"]').click();
    await page.waitForSelector('.quiz-feedback');
    const ambiguousFeedback = await page.locator('.quiz-feedback').innerText();
    assert(ambiguousFeedback.indexOf('せいかい！') >= 0, 'ambiguous homophone is accepted: ' + ambiguousFeedback.slice(0, 120));
    const ambiguousClass = await page.locator('.quiz-options button[data-char="' + ambiguousAnswer + '"]').getAttribute('class');
    assert(/correct/.test(ambiguousClass), 'ambiguous homophone has correct class');
    assert(!/wrong/.test(ambiguousClass), 'ambiguous homophone is not marked wrong');
    await page.locator('[data-action="next-quiz"]').click();
    await page.waitForSelector('.quiz-question');
    console.log('PASS | quiz wrong/ambiguous/next');

    // Reading regression: にがおえ is 似 (似顔絵), not 嬢.
    const readingPairs = await page.evaluate(() => {
      const niji = window.kanjiByChar('似');
      const jiu = window.kanjiByChar('嬢');
      return {
        nijiReading: window.__kanjiQuizTest.readingFor('似'),
        jiuReading: window.__kanjiQuizTest.readingFor('嬢'),
        nijiCompounds: (niji ? niji.compounds || [] : []).map((c) => c.word + ':' + c.reading),
        jiuCompounds: (jiu ? jiu.compounds || [] : []).map((c) => c.word + ':' + c.reading)
      };
    });
    assert(readingPairs.nijiReading === 'にがおえ', '似 should map to にがおえ (似顔絵)');
    assert(readingPairs.jiuReading !== 'にがおえ', '嬢 must not map to にがおえ');
    assert(readingPairs.jiuReading.indexOf('じょう') >= 0, '嬢 should retain じょう reading');
    assert(readingPairs.nijiCompounds.indexOf('似顔絵:にがおえ') >= 0, '似 should have 似顔絵/にがおえ');
    assert(readingPairs.jiuCompounds.indexOf('嬢:じょう') >= 0, '嬢 should have 嬢/じょう');
    console.log('PASS | reading map 似/にがおえ vs 嬢/じょう');

    // --- quest must not include collected kanji; shorter/empty when needed ---
    await page.goto(base + '/#/home', { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem('kq_collected_v1', JSON.stringify(['一', '人']));
      localStorage.removeItem('kq_quest_v1');
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.KANJI_DATA && window.KANJI_DATA.length === 2136);
    const questExcluded = await page.evaluate(() => {
      const q = window.Store.quest();
      const collected = window.Store.collected();
      return { chars: q.chars, collected: Array.from(collected), total: q.chars.length };
    });
    assert(questExcluded.chars.length === 3, 'quest has 3 chars when enough remain, got ' + questExcluded.chars.length);
    assert(questExcluded.chars.every(function (c) { return questExcluded.collected.indexOf(c) === -1; }),
      'quest must exclude collected chars: ' + questExcluded.chars.join(','));
    const questUI = await page.locator('.quest-item .qi-kanji').allInnerTexts();
    assert(questUI.length === 3, 'home shows 3 quest items, got ' + questUI.length);
    assert(questUI.every(function (c) { return ['一', '人'].indexOf(c) === -1; }),
      'home quest must exclude collected chars: ' + questUI.join(','));
    console.log('PASS | quest excludes collected');

    // Fewer than 3 uncollected: use the remaining ones, never collected ones.
    await page.evaluate(() => {
      const all = window.KANJI_DATA.map(function (k) { return k.char; });
      const keep = ['一', '人'];
      localStorage.setItem('kq_collected_v1', JSON.stringify(all.filter(function (c) { return keep.indexOf(c) === -1; })));
      localStorage.removeItem('kq_quest_v1');
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.KANJI_DATA && window.KANJI_DATA.length === 2136);
    const questShort = await page.evaluate(() => {
      const q = window.Store.quest();
      const collected = window.Store.collected();
      return { chars: q.chars, total: q.chars.length, collected: Array.from(collected) };
    });
    assert(questShort.chars.length === 2, 'quest uses remaining 2 when fewer than 3, got ' + questShort.chars.length);
    assert(questShort.chars.indexOf('一') !== -1 && questShort.chars.indexOf('人') !== -1,
      'short quest should use the remaining 一/人: ' + questShort.chars.join(','));
    assert(questShort.chars.every(function (c) { return questShort.collected.indexOf(c) === -1; }),
      'short quest must exclude collected chars: ' + questShort.chars.join(','));
    const shortUI = await page.locator('.quest-item .qi-kanji').allInnerTexts();
    assert(shortUI.length === 2, 'home shows 2 quest items when only 2 remain, got ' + shortUI.length);
    console.log('PASS | quest shorter than 3 when needed');

    // All collected: quest is empty, not a list of collected kanji.
    await page.evaluate(() => {
      localStorage.setItem('kq_collected_v1', JSON.stringify(window.KANJI_DATA.map(function (k) { return k.char; })));
      localStorage.removeItem('kq_quest_v1');
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.KANJI_DATA && window.KANJI_DATA.length === 2136);
    const questEmpty = await page.evaluate(() => {
      const q = window.Store.quest();
      return { chars: q.chars, total: q.chars.length };
    });
    assert(questEmpty.chars.length === 0, 'quest is empty when all collected, got ' + questEmpty.chars.length);
    const emptyUI = await page.locator('.st-quest').innerText();
    assert(emptyUI.indexOf('ぜんぶ') >= 0, 'empty quest should say all collected, got: ' + emptyUI.slice(0, 200));
    console.log('PASS | quest empty when all collected');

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
