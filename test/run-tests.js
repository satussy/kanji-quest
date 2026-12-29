/**
 * Kanji Quest — ad-hoc test suite
 * Run with: node test/run-tests.js
 * 
 * These are focused smoke checks, not a full canonical suite.
 * They validate the overlay data, quiz logic, and zukan filter behavior.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OVERLAY_PATH = path.join(ROOT, 'js/enrich-rest.js');
const APP_PATH = path.join(ROOT, 'js/app.js');
const INDEX_PATH = path.join(ROOT, 'index.html');
const SW_PATH = path.join(ROOT, 'sw.js');

// ——— helpers ———

function loadOverlay() {
  const text = fs.readFileSync(OVERLAY_PATH, 'utf-8');
  const m = text.match(/window\.KANJI_ENRICH_REST = (\{.*?\});\s*(?:\/\/[^\n]*)?\s*$/s);
  if (!m) throw new Error('KANJI_ENRICH_REST not found in enrich-rest.js');
  return JSON.parse(m[1]);
}

function readFile(p) {
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p, 'utf-8');
}

// ——— tests ———

let passed = 0;
let failed = 0;

function assert(cond, label, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.error('FAIL: ' + label);
  if (detail) console.error('  detail: ' + String(detail).slice(0, 300));
}

// --- main ---

try {
  const overlay = loadOverlay();
  console.log('📦 loaded ' + Object.keys(overlay).length + ' overlay entries\n');

  // --- overlay structure ---
  assert(Object.keys(overlay).length === 1515, 'overlay entry count is 1515');
  const placeholder = Object.values(overlay).filter(function(d) { return d.meaning === '日本語の説明は準備中'; }).length;
  assert(placeholder === 143, 'placeholder count is 143', 'got ' + placeholder);
  assert(Object.keys(overlay).length - placeholder === 1372, 'japanese-definition count is 1372');

  // --- no bad patterns in meanings ---
  var badRE = [
    /\[\[/,
    /\{\{/,
    /thumb\s*\|/i,
    /<[A-Za-z][^>]*>/,
    /\bcategory\b/i,
    /^={2,}/m,
    new RegExp('\\[https?://')
  ];
  for (var i = 0; i < badRE.length; i++) {
    var re = badRE[i];
    var label = ['wiki link', 'template', 'image/thumb', 'HTML tag', 'category', 'heading', 'single-bracket URL'][i];
    var hits = Object.entries(overlay).filter(function(d) { return re.test(d[1].meaning); }).map(function(d) { return d[0]; });
    assert(hits.length === 0, 'no ' + label + ' in overlay meanings', hits.length ? hits.slice(0, 5) : '');
  }

  // --- specific kanji meanings ---
  var expected = {
    '一': '数の1',
    '人': '人間',
    '年': '時間の単位',
    '十': '九の次の数',
    '三': '（数字）3',
    '二': '（数字）2',
    '本': '植物の根',
    '出': '出る勢い',
    '見': 'みる。目にする'
  };
  for (var ch in expected) {
    var needle = expected[ch];
    var meaning = overlay[ch] ? overlay[ch].meaning : '';
    assert(meaning.indexOf(needle) >= 0, ch + ' meaning contains ' + needle, meaning.slice(0, 120));
  }
  assert(overlay['彙'] && overlay['彙'].meaning.indexOf('http') < 0, '彙 has no http URL');

  // Additional enrichment spot checks and the intentional placeholder policy.
  var spotChecks = [
    ['一', '個数'],
    ['年', '歳'],
    ['十', '多数'],
    ['本', '草本'],
    ['出', 'て で'],
    ['見', '考え方']
  ];
  for (var s = 0; s < spotChecks.length; s++) {
    var scCh = spotChecks[s][0];
    var scNeedle = spotChecks[s][1];
    var scMeaning = overlay[scCh] ? overlay[scCh].meaning : '';
    assert(scMeaning.indexOf(scNeedle) >= 0, scCh + ' meaning contains ' + scNeedle, scMeaning.slice(0, 120));
  }
  assert(overlay['況'] && overlay['況'].meaning === '日本語の説明は準備中', '況 is an intentional placeholder');

  // --- app.js checks ---
  var appText = readFile(APP_PATH);
  assert(appText !== null, 'app.js exists');
  assert(appText.indexOf('function compoundQuestion') >= 0, 'compoundQuestion defined');
  assert(appText.indexOf('quizState.word') >= 0, 'quizState.word exists');
  assert(appText.indexOf('まだやっていない') >= 0, 'zukan label is まだやっていない');
  assert(appText.indexOf('? "すべて" : "まだやっていない"') < 0, 'zukan label no longer swaps to すべて');
  assert(!/\(\s*zukanState\.uncollected\s*\?\s*["']すべて["']\s*:\s*["']まだやっていない["']\s*\)/.test(appText), 'zukan old conditional absent with flexible whitespace');
  assert(appText.indexOf('表示中') >= 0 && appText.indexOf('クリックですべて表示') >= 0, 'zukan aria-label has 表示中');

  // --- index/sw checks ---
  var indexText = readFile(INDEX_PATH);
  assert(indexText !== null, 'index.html exists');
  assert(indexText.indexOf('src="js/enrich-rest.js"') >= 0, 'index loads js/enrich-rest.js');
  assert(indexText.indexOf('KANJI_ENRICH_REST') >= 0 && indexText.indexOf('window.KANJI_DATA.forEach') >= 0, 'index merges overlay into KANJI_DATA');

  var swText = readFile(SW_PATH);
  assert(swText !== null, 'sw.js exists');
  assert(swText.indexOf("'kanji-quest-pwa-v7'") >= 0, 'PWA cache bumped to v7');
  assert(swText.indexOf("'./js/enrich-rest.js'") >= 0, 'sw precaches enrich-rest.js');

  // --- CI/package wiring ---
  var pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
  assert(pkg.scripts && pkg.scripts.test === 'node test/run-tests.js', 'package test script');
  assert(pkg.scripts && pkg.scripts['test:e2e'] === 'node test/e2e/smoke.mjs', 'package e2e script');
  assert(pkg.devDependencies && pkg.devDependencies.playwright, 'playwright devDependency');
  var ciText = readFile(path.join(ROOT, '.github/workflows/ci.yml'));
  assert(ciText !== null, 'ci.yml exists');
  ['npm ci', 'npm test', 'playwright install', 'npm run test:e2e', 'node --check', 'kanji-quest-pwa-v7'].forEach(function (token) {
    assert(ciText.indexOf(token) >= 0, 'CI contains ' + token);
  });

  // --- syntax and lock checks ---
  assert(fs.existsSync(path.join(ROOT, 'package-lock.json')), 'package-lock.json exists');
  [APP_PATH, SW_PATH, OVERLAY_PATH].forEach(function(p) {
    try {
      execFileSync('node', ['--check', p], { stdio: 'pipe' });
      assert(true, 'syntax OK: ' + path.basename(p));
    } catch (e) {
      assert(false, 'syntax OK: ' + path.basename(p), e.stderr);
    }
  });

  console.log('🧪 results: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
} catch (e) {
  console.error('❌ test error: ' + e.message);
  process.exit(1);
}
