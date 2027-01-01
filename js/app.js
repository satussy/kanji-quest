// ルーター＋7画面の描画＋操作（Canvas書き取り／読みクイズ／「これ よめる？」／進捗・ずかんのlocalStorage）。
// 依存なしの素のJS。ビルド不要。
(function () {
  "use strict";

  var app = document.getElementById("app");
  var topbarTitle = document.getElementById("topbar-title");
  var backBtn = document.querySelector("[data-action='back']");

  var GOAL = 5;

  // ---- ユーティリティ ----
  function route() {
    var h = location.hash || "#/home";
    if (h.indexOf("#/") !== 0) h = "#/home";
    return h;
  }
  function safeDecode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function parseRoute() {
    var h = route();
    var parts = h.replace(/^#\//, "").split("/");
    return { name: parts[0] || "home", arg: parts[1] ? safeDecode(parts[1]) : null };
  }
  function navigate(r) {
    var cur = route();
    if (cur !== r) {
      stack.push(cur);
      if (stack.length > 30) stack.shift();
      location.hash = r;
    } else {
      render();
    }
  }
  function goBack() {
    if (stack.length) {
      var prev = stack.pop();
      location.hash = prev;
    } else {
      location.hash = "#/home";
    }
  }
  var stack = [];

  // ---- SVG 絵（プレースホルダ：え→かんじの変形用） ----
  function pictureSVG(key) {
    var s = '<svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-hidden="true">';
    switch (key) {
      case "mountain":
        s += '<path d="M8 56 L24 24 L34 42 L42 30 L56 56 Z" fill="#E8E2D6" stroke="#2B2B2B" stroke-width="2"/>';
        break;
      case "river":
        s += '<path d="M10 18 C20 12,28 24,38 18 S54 12,58 18" fill="none" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        s += '<path d="M12 34 C22 28,30 40,40 34 S54 28,56 34" fill="none" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        s += '<path d="M14 50 C24 44,32 56,42 50 S54 44,56 50" fill="none" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "sun":
        s += '<circle cx="32" cy="32" r="14" fill="#F59E0B"/>';
        for (var i = 0; i < 8; i++) {
          var a = (i * Math.PI) / 4;
          var x1 = 32 + Math.cos(a) * 20, y1 = 32 + Math.sin(a) * 20;
          var x2 = 32 + Math.cos(a) * 26, y2 = 32 + Math.sin(a) * 26;
          s += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#2B2B2B" stroke-width="2" stroke-linecap="round"/>';
        }
        break;
      case "moon":
        s += '<path d="M40 12 A22 22 0 1 0 40 52 A18 18 0 1 1 40 12 Z" fill="#EFE8DC" stroke="#2B2B2B" stroke-width="2"/>';
        break;
      case "rain":
        s += '<path d="M16 22 Q16 12 26 12 Q30 4 38 6 Q46 8 46 18 Q54 20 52 28 L14 28 Q12 22 16 22 Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2"/>';
        s += '<line x1="22" y1="34" x2="20" y2="44" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        s += '<line x1="34" y1="34" x2="32" y2="46" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        s += '<line x1="46" y1="34" x2="44" y2="42" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "star":
        s += '<path d="M32 8 L37 24 L54 24 L40 35 L46 52 L32 41 L18 52 L24 35 L10 24 L27 24 Z" fill="#F59E0B" stroke="#2B2B2B" stroke-width="1.5"/>';
        break;
      case "rock":
        s += '<path d="M14 52 Q14 28 32 26 Q50 24 54 44 Q56 52 46 54 Z" fill="#E8E2D6" stroke="#2B2B2B" stroke-width="2"/>';
        s += '<path d="M24 44 Q30 34 40 36" fill="none" stroke="#959086" stroke-width="2"/>';
        break;
      case "stone":
        s += '<ellipse cx="24" cy="38" rx="12" ry="10" fill="#E8E2D6" stroke="#2B2B2B" stroke-width="2"/>';
        s += '<ellipse cx="44" cy="42" rx="11" ry="9" fill="#EFE8DC" stroke="#2B2B2B" stroke-width="2"/>';
        break;
      case "forest":
        s += '<circle cx="20" cy="24" r="12" fill="#2E7D32" opacity="0.9"/><rect x="18" y="34" width="4" height="18" fill="#601400"/>';
        s += '<circle cx="42" cy="30" r="14" fill="#2E7D32"/><rect x="40" y="42" width="4" height="16" fill="#601400"/>';
        s += '<circle cx="54" cy="40" r="9" fill="#1B5E20"/><rect x="52" y="48" width="4" height="12" fill="#601400"/>';
        break;
      case "fish":
        s += '<path d="M12 32 Q28 14 46 32 Q28 50 12 32 Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2"/>';
        s += '<path d="M46 32 L58 24 L56 32 L58 40 Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2"/>';
        s += '<circle cx="26" cy="30" r="2" fill="#2B2B2B"/>';
        break;
      case "fire":
        s += '<path d="M32 8 C38 18 50 22 50 36 C50 46 42 52 32 52 C22 52 14 46 14 36 C14 28 20 24 24 20 C22 28 26 32 32 32 C30 24 30 14 32 8 Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "earth":
        s += '<circle cx="32" cy="32" r="18" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2"/>';
        s += '<path d="M20 24 Q28 18 34 24 Q40 30 34 36 Q26 40 22 34 Q18 28 20 24 Z" fill="#E8F5E9" stroke="#2E7D32" stroke-width="1.6"/>';
        break;
      case "sky":
        s += '<circle cx="24" cy="22" r="10" fill="#F59E0B"/>';
        s += '<path d="M14 44 Q14 34 24 34 Q30 26 40 30 Q46 34 42 40 Q38 46 28 44 Q20 46 14 44 Z" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="2"/>';
        break;
      case "cloud":
        s += '<path d="M16 44 Q10 44 10 36 Q10 28 20 28 Q22 18 34 18 Q46 18 46 30 Q54 32 52 40 Q50 46 40 44 Q34 48 26 46 Q20 48 16 44 Z" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="2"/>';
        break;
      case "lightning":
        s += '<path d="M36 8 L20 34 L30 34 L24 56 L44 26 L32 26 L40 8 Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "air":
        s += '<path d="M12 22 Q24 14 36 22 Q44 27 48 22" fill="none" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        s += '<path d="M14 36 Q26 28 38 36 Q44 40 48 35" fill="none" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        s += '<path d="M20 48 Q28 44 34 47" fill="none" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "flower":
        s += '<circle cx="32" cy="32" r="9" fill="#FFEEDE" stroke="#E4572E" stroke-width="2"/>';
        for (var f = 0; f < 6; f++) {
          var fa = (f * Math.PI * 2) / 6;
          var fx = 32 + Math.cos(fa) * 15, fy = 32 + Math.sin(fa) * 15;
          s += '<circle cx="' + fx + '" cy="' + fy + '" r="7" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="1.6"/>';
        }
        break;
      case "animal":
        s += '<circle cx="32" cy="34" r="16" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<circle cx="22" cy="22" r="6" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<circle cx="42" cy="22" r="6" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<circle cx="26" cy="34" r="2" fill="#2B2B2B"/><circle cx="38" cy="34" r="2" fill="#2B2B2B"/>';
        break;
      case "gate":
        s += '<path d="M14 52 L14 22 Q32 8 50 22 L50 52 Z" fill="#EDF0FF" stroke="#2E5EAA" stroke-width="2.5" stroke-linejoin="round"/>';
        s += '<line x1="32" y1="10" x2="32" y2="52" stroke="#2E5EAA" stroke-width="2"/>';
        break;
      case "paper":
        s += '<path d="M16 10 L40 10 L46 16 L46 50 L16 50 Z" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<path d="M40 10 L40 16 L46 16" fill="none" stroke="#2E5EAA" stroke-width="2"/>';
        s += '<line x1="22" y1="24" x2="38" y2="24" stroke="#959086" stroke-width="2" stroke-linecap="round"/>';
        s += '<line x1="22" y1="32" x2="38" y2="32" stroke="#959086" stroke-width="2" stroke-linecap="round"/>';
        break;
      case "circle":
        s += '<circle cx="32" cy="32" r="18" fill="#FFEEDE" stroke="#E4572E" stroke-width="2"/>';
        break;
      case "color":
        s += '<circle cx="22" cy="24" r="10" fill="#E4572E"/>';
        s += '<circle cx="42" cy="24" r="10" fill="#2E5EAA"/>';
        s += '<circle cx="32" cy="44" r="10" fill="#F59E0B"/>';
        break;
      case "middle":
        s += '<line x1="10" y1="32" x2="54" y2="32" stroke="#2E5EAA" stroke-width="3" stroke-linecap="round"/>';
        s += '<circle cx="32" cy="32" r="6" fill="#E4572E"/>';
        break;
      case "up":
        s += '<path d="M32 14 L48 36 L38 36 L38 52 L26 52 L26 36 L16 36 Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "down":
        s += '<path d="M32 50 L48 28 L38 28 L38 12 L26 12 L26 28 L16 28 Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "heart":
        s += '<path d="M32 52C12 40 8 28 16 20C22 14 30 18 32 24C34 18 42 14 48 20C56 28 52 40 32 52Z" fill="#E4572E" stroke="#2B2B2B" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "scale":
        s += '<line x1="32" y1="10" x2="32" y2="52" stroke="#2B2B2B" stroke-width="3" stroke-linecap="round"/>';
        s += '<line x1="14" y1="24" x2="50" y2="24" stroke="#2B2B2B" stroke-width="3" stroke-linecap="round"/>';
        s += '<path d="M10 34 L18 34 L16 46 L6 46 Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<path d="M46 34 L54 34 L52 46 L42 46 Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        break;
      default:
        s += '<circle cx="32" cy="32" r="20" fill="#EFE8DC" stroke="#2B2B2B" stroke-width="2"/>';
    }
    return s + "</svg>";
  }

  // ---- 画面パーツ ----
  function kunLabel(k) {
    if (!k) return "";
    return (k.kun || "").trim() || (k.on || "").trim() || "";
  }
  function kreading(k) {
    if (!k) return "";
    var kun = (k.kun || "").trim();
    var on = (k.on || "").trim();
    if (kun && on) return kun + "（" + on + "）";
    if (kun) return kun;
    if (on) return on;
    return "";
  }
  function readingsHTML(k) {
    if (!k) return "";
    var parts = [];
    if ((k.on || "").trim()) parts.push('<span class="on">音 ' + k.on + '</span>');
    if ((k.kun || "").trim()) parts.push('<span class="kun">訓 ' + k.kun + '</span>');
    if (!parts.length) return '<p class="readings">' + k.char + '</p>';
    return '<p class="readings">' + parts.join(' ・ ') + '</p>';
  }

  // 熟語（kun 読み＋送り仮名）をクイズ用に1つ選ぶ。
  // 例: 勉 → { word: "勉める", reading: "つとめる" }（答えの頭の漢字は 勉）
  // 条件: 語が頭の漢字から始まり、読みが kun 読みで始まり、残りが送り仮名（ひらがな）であること。
  // 音読みだけの熟語（例: 勉学 = べんがく）や、kun 読みそのもの（送り仮名なし）は対象外。
  function compoundQuestion(k) {
    if (!k) return null;
    var kun = (k.kun || "").trim().replace(/-+$/, "");
    if (!kun) return null;
    var candidates = [];
    var seen = {};
    (k.compounds || []).forEach(function (c) {
      if (!c || !c.word || !c.reading) return;
      if (c.word.charAt(0) !== k.char) return; // 頭の漢字が語の最初の字
      var reading = (c.reading || "").trim();
      if (!reading || reading === kun) return; // 送り仮名なし
      if (reading.indexOf(kun) !== 0) return; // kun 読みで始まらない（音読みの熟語など）
      var okurigana = reading.slice(kun.length);
      if (!okurigana || !/^[ぁ-ゖー]+$/.test(okurigana)) return; // 残りがひらがなでない
      if (seen[reading]) return;
      seen[reading] = true;
      candidates.push({ word: c.word, reading: reading });
    });
    if (!candidates.length) return null;
    candidates.sort(function (a, b) {
      // 短い読み・短い語を優先（quiz で読みが分かりやすい）
      if (a.reading.length !== b.reading.length) return a.reading.length - b.reading.length;
      if (a.word.length !== b.word.length) return a.word.length - b.word.length;
      // 同じ長さなら、て/で 形の活用形より辞書形を優先（例: 勉める > 勉めて）
      var aTe = /[てで]$/.test(a.word);
      var bTe = /[てで]$/.test(b.word);
      if (aTe !== bTe) return aTe ? 1 : -1;
      return 0;
    });
    return candidates[0];
  }

  function questionReading(k) {
    var comp = compoundQuestion(k);
    return comp ? comp.reading : (kreading(k) || k.char);
  }

  function celebrateHTML(k) {
    return '<div class="screen">' +
      '<div class="celebrate" role="status">' +
        '<div class="big-glyph">' + k.char + '</div>' +
        '<div class="hale">はなまる！</div>' +
        '<p class="sub">' + k.char + ' を コレクションに ついか したよ。</p>' +
      '</div>' +
      '<div class="write-actions">' +
        '<button class="btn btn-primary" data-action="next-kanji">つぎの かんじ</button>' +
        '<button class="btn btn-ghost" data-action="go-home">ホーム</button>' +
      '</div>' +
    '</div>';
  }

  // テーマ内の未習得（まだ書き取りしていない）字からランダムに1つ選ぶ。
  // 全部習得済みなら、そのテーマの字から再抽選する（行き止まりにしない）。
  function pickThemeChar(chars, collectedSet) {
    var known = typeof window.kanjiByChar === "function"
      ? chars.filter(function (c) { return !!window.kanjiByChar(c); })
      : chars;
    var pool = known.length ? known : chars;
    var uncollected = pool.filter(function (c) { return !collectedSet.has(c); });
    var chosen = uncollected.length ? uncollected : pool;
    return chosen[Math.floor(Math.random() * chosen.length)];
  }

  // 4級以上（6年漢字 + 中学漢字）からランダム1つ。データに無い字は除外。
  function pickLevel4PlusChar() {
    var pool = (window.KANJI_LEVEL_4_PLUS || []).filter(function (c) {
      return typeof window.kanjiByChar === "function" && !!window.kanjiByChar(c);
    });
    if (!pool.length) return "";
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ---- 画面 ----
  function renderHome() {
    var found = Store.foundToday();
    var count = found.length;
    var collectedSet = Store.collected();
    var collected = collectedSet.size;
    var quest = Store.questProgress();
    var questTotal = quest.chars.length;

    var circlesHTML = "";
    for (var i = 0; i < GOAL; i++) {
      if (found[i]) {
        circlesHTML += '<div class="goal-circle is-found"><span class="gc-kanji">' + found[i] + '</span></div>';
      } else {
        circlesHTML += '<div class="goal-circle"><span class="gc-num">' + (i + 1) + '</span></div>';
      }
    }

    var themes = [
      { name: "やまの かんじ", chars: ["山", "岩", "石", "土"], icon: "mountain", tint: "#DCE7CF" },
      { name: "みずの かんじ", chars: ["川", "雨", "海", "池"], icon: "river", tint: "#F6E3C4" },
      { name: "そらの かんじ", chars: ["日", "月", "星", "空", "雲", "電", "気"], icon: "sun", tint: "#F3E7C9" },
      { name: "しぜんの かんじ", chars: ["森", "魚", "木", "林", "花", "鳥", "犬", "虫", "馬"], icon: "forest", tint: "#CFE0C8" },
      { name: "ほかの かんじ", chars: ["火", "門", "紙", "丸", "赤", "白", "青", "黒", "中", "上", "下"], icon: "star", tint: "#EFE8D6" }
    ];
    var themesHTML = themes.map(function (t) {
      var ch = pickThemeChar(t.chars, collectedSet);
      var charsHTML = t.chars.map(function (c) { return '<span class="theme-kanji">' + c + '</span>'; }).join("");
      return '<a class="theme-card" href="#/kanji/' + encodeURIComponent(ch) + '">' +
        '<div class="theme-art" style="background:' + t.tint + '">' + pictureSVG(t.icon) + '</div>' +
        '<div class="theme-body">' +
          '<span class="theme-name">' + t.name + '</span>' +
          '<span class="theme-chars">' + charsHTML + '</span>' +
        '</div>' +
        '<span class="material-symbols-outlined theme-arrow" aria-hidden="true">arrow_forward</span>' +
      '</a>';
    }).join("");

    var collectedArr = Array.from(collectedSet);
    var tilesHTML = "";
    for (var ti = 0; ti < 4; ti++) {
      var c = collectedArr[ti];
      if (c) {
        var k = window.kanjiByChar(c);
        tilesHTML += '<div class="collection-tile"><span class="ct-kanji">' + c + '</span><span class="ct-reading">' + (k ? k.kun : "") + '</span></div>';
      } else {
        tilesHTML += '<div class="collection-tile empty"><span class="ct-kanji">?</span></div>';
      }
    }

    var specialChar = pickLevel4PlusChar();

    var questCharsHTML = questTotal
      ? quest.chars.map(function (c) {
          var done = quest.done.indexOf(c) !== -1;
          var href = done ? "#/kanji/" + encodeURIComponent(c) : "#/write/" + encodeURIComponent(c);
          return '<a class="quest-item' + (done ? " is-done" : "") + '" href="' + href + '">' +
            '<span class="qi-kanji">' + c + '</span>' +
            (done ? '<span class="qi-state">できた</span><span class="material-symbols-outlined qi-check">check</span>' : '') +
          '</a>';
        }).join("")
      : '<div class="st-quest-empty st-empty">きょうの クエストは ぜんぶ かいたよ。<br><a class="st-btn st-btn--primary" href="#/zukan">ずかんを みる</a></div>';

    var questNote = questTotal === 0
      ? 'きょうの クエストは ぜんぶ かいたよ。'
      : questTotal + 'こ かいたら クエスト できた。ペナルティや タイマーは なし。';

    app.innerHTML = '<div class="stitch-home">' +
      '<header class="st-header">' +
        '<div class="st-brand">' +
          '<svg class="st-brand-mark" viewBox="0 0 40 40" aria-hidden="true">' +
            '<path d="M20 3C12 11 7 18 7 24.5A13 13 0 0 0 33 24.5C33 18 28 11 20 3Z" fill="#1F5B3A"/>' +
            '<path d="M20 8C20 8 20 17 20 26" stroke="#DCE7CF" stroke-width="2" stroke-linecap="round"/>' +
            '<circle cx="29" cy="11" r="3.2" fill="#F2C14E"/>' +
          '</svg>' +
          '<span class="st-brand-name">漢字探検隊！</span>' +
        '</div>' +
        '<a class="st-icon-btn" href="#/parent" aria-label="おうちのかたへ"><span class="material-symbols-outlined">settings</span></a>' +
      '</header>' +

      '<div class="st-hero">' +
        '<p class="st-greet">おはよう！</p>' +
        '<h1 class="st-title">' +
          '<svg class="st-chest" viewBox="0 0 32 32" aria-hidden="true">' +
            '<path d="M6 13h20v10a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V13Z" fill="#B7793F"/>' +
            '<path d="M5 13h22v4H5z" fill="#8F5A2B"/>' +
            '<rect x="14" y="12" width="4" height="14" rx="1" fill="#F2C14E"/>' +
            '<path d="M9 13h14" stroke="#6B4423" stroke-width="1.5"/>' +
            '<circle cx="16" cy="19.5" r="1.6" fill="#6B4423"/>' +
          '</svg>' +
          '<span>今日の探検</span>' +
        '</h1>' +
        '<p class="st-concept">かんじを たんけんして、はっけんしよう。</p>' +
      '</div>' +

      '<section class="st-card st-goal">' +
        '<div class="st-goal-head">' +
          '<h2 class="st-goal-title">きょうは 5こ みつけよう</h2>' +
          '<span class="st-count">' + count + ' / ' + GOAL + '</span>' +
        '</div>' +
        '<div class="st-circles">' + circlesHTML + '</div>' +
        '<p class="st-note">見つけたか、かいたかで ふえていきます。</p>' +
      '</section>' +

      '<section class="st-card st-quest">' +
        '<div class="st-quest-head">' +
          '<h2 class="st-quest-title">きょうのクエスト ' + questTotal + 'こ</h2>' +
          '<span class="st-count">' + quest.done.length + ' / ' + quest.total + '</span>' +
        '</div>' +
        '<div class="st-quest-chars">' + questCharsHTML + '</div>' +
        '<p class="st-note">' + questNote + '</p>' +
      '</section>' +

      '<section class="st-themes">' + themesHTML + '</section>' +

      '<a class="st-card st-special" href="' +
        (specialChar ? "#/write/" + encodeURIComponent(specialChar) : "#/home") + '">' +
        '<div class="st-special-text">' +
          '<span class="st-special-label">とくべつ たんけん ・ 4級以上</span>' +
          '<h3 class="st-special-title">むずかしい かんじに ちょうせん</h3>' +
        '</div>' +
        '<span class="st-icon-btn st-special-arrow"><span class="material-symbols-outlined">arrow_forward</span></span>' +
      '</a>' +

      '<a class="st-card st-collection" href="#/zukan">' +
        '<div class="st-collection-head">' +
          '<h2 class="st-collection-title">あつめた かんじ ' + collected + ' こ</h2>' +
          '<span class="st-collection-link">ずかんを みる <span class="material-symbols-outlined">chevron_right</span></span>' +
        '</div>' +
        '<div class="st-tiles">' + tilesHTML + '</div>' +
      '</a>' +

      '<div class="st-corner">' +
        '<div class="st-bubble">きょうも ジャングルで はっけんしよう！</div>' +
        '<svg class="st-creature" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4C22 4 36 18 36 27C36 34.7 29.7 40 22 40C14.3 40 8 34.7 8 27C8 18 22 4 22 4Z" fill="#2B2B2B"/><circle cx="17.5" cy="26" r="2" fill="#FFF8EC"/><circle cx="26.5" cy="26" r="2" fill="#FFF8EC"/><path d="M19 31C20.5 32.5 23.5 32.5 25 31" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</div>' +
    '</div>';

    topbarTitle.textContent = "漢字探検隊！";
    backBtn.hidden = true;
    setActiveTab(null);
  }

  function renderKanji(char) {
    var k = window.kanjiByChar(char);
    var title = k ? (kunLabel(k) + "の かんじ") : "かんじの はっけん";
    var head =
      '<div class="app-head">' +
        '<button type="button" class="app-back" data-action="back" aria-label="もどる">‹</button>' +
        '<div class="app-title">' + title + '</div>' +
      '</div>';

    if (!k) {
      app.innerHTML = '<div class="st-discovery">' + head +
        '<section class="st-card st-empty">' +
          '<h2 class="st-card-title">かんじが みつかりませんでした</h2>' +
          '<p class="st-empty-text">その かんじは まだ データに ないよ。ホームから やってみよう。</p>' +
          '<a class="st-btn st-btn--primary" href="#/home">ホームへ</a>' +
        '</section>' +
      '</div>';
      topbarTitle.textContent = "かんじの はっけん";
      backBtn.hidden = false;
      setActiveTab(null);
      return;
    }

    // 発見で進捗（みつけた）
    Store.addFound(char);

    var examples = k.compounds.slice(0, 3).map(function (c) {
      return '<div class="st-example"><span class="st-example-kanji"><ruby>' + c.word + '<rt>' + c.reading + '</rt></ruby></span></div>';
    }).join("");

    var comps = k.compounds.map(function (c) {
      return '<div class="st-compound">' +
          '<span class="st-compound-word">' + c.word + '</span>' +
          '<span class="st-compound-reading">' + c.reading + '</span>' +
          '<span class="st-compound-meaning">' + c.meaning + '</span>' +
        '</div>';
    }).join("");

    app.innerHTML = '<div class="st-discovery">' +
      head +
      '<section class="st-card st-morph" aria-label="えから かんじに へんしん">' +
        '<p class="st-card-label">えから かんじに へんしん！</p>' +
        '<div class="st-morph-stages">' +
          '<div class="st-stage">' +
            '<div class="st-stage-art">' + pictureSVG(k.picture) + '</div>' +
            '<span class="st-stage-label">1. え</span>' +
          '</div>' +
          '<div class="st-stage">' +
            '<div class="st-stage-art">' +
            '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
              '<path d="M32 10V54" stroke="#2E5EAA" stroke-width="5" stroke-linecap="round"/>' +
              '<path d="M14 22H50" stroke="#2E5EAA" stroke-width="5" stroke-linecap="round"/>' +
              '<path d="M14 42H50" stroke="#2E5EAA" stroke-width="5" stroke-linecap="round"/>' +
            '</svg>' +
            '</div>' +
            '<span class="st-stage-label">2. せん</span>' +
          '</div>' +
          '<div class="st-stage st-stage--canji">' +
            '<span class="st-stage-kanji">' + k.char + '</span>' +
            '<span class="st-stage-label">3. かんじ</span>' +
          '</div>' +
        '</div>' +
        '<p class="st-morph-note">えの かたちが、かんじの せんに なったよ。</p>' +
      '</section>' +
      '<section class="st-card st-hero">' +
        '<div class="st-hero-kanji">' + k.char + '</div>' +
        '<p class="st-hero-reading"><span class="st-reading">' + (k.kun ? k.kun : k.on) + '</span>' + (k.kun && k.on ? '<span class="st-reading-sep" aria-hidden="true">・</span><span class="st-reading st-reading--on">' + k.on + '</span>' : '') + '</p>' +
        '<p class="st-hero-meaning">' + k.meaning + '</p>' +
        '<div class="st-examples">' + examples + '</div>' +
      '</section>' +
      '<section class="st-card st-origin">' +
        '<h2 class="st-card-title">なりたち（成り立ち）</h2>' +
        '<p class="st-origin-text">' + k.origin + '</p>' +
        '<p class="st-card-note">※ 子ども向けの簡略化の一例です。</p>' +
      '</section>' +
      '<section class="st-card st-compounds">' +
        '<h2 class="st-card-title">なかま（熟語）</h2>' +
        '<div class="st-compound-grid">' + comps + '</div>' +
      '</section>' +
      '<div class="st-actions">' +
        '<a class="st-btn st-btn--primary" href="#/write/' + encodeURIComponent(k.char) + '">' +
          '<span class="material-symbols-outlined" aria-hidden="true">edit</span>かいてみる' +
        '</a>' +
        '<a class="st-btn st-btn--secondary" href="#/quiz">よみクイズ</a>' +
      '</div>' +
      '<div class="st-corner">' +
        '<div class="st-bubble">えから かんじに なったね。すてきだよ！</div>' +
        '<svg class="st-creature" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4C22 4 36 18 36 27C36 34.7 29.7 40 22 40C14.3 40 8 34.7 8 27C8 18 22 4 22 4Z" fill="#2B2B2B"></path><circle cx="17.5" cy="26" r="2" fill="#FFF8EC"></circle><circle cx="26.5" cy="26" r="2" fill="#FFF8EC"></circle><path d="M19 31C20.5 32.5 23.5 32.5 25 31" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round"></path></svg>' +
      '</div>' +
    '</div>';

    topbarTitle.textContent = "かんじの はっけん";
    backBtn.hidden = false;
    setActiveTab(null);
  }

  var writingDoneFor = null;
  function renderWrite(char) {
    var k = window.kanjiByChar(char);
    if (!k) { app.innerHTML = '<div class="screen center"><p>かんじが みつかりませんでした。</p><a class="btn btn-ghost mt" href="#/home">ホームへ</a></div>'; return; }
    if (writingDoneFor === char) {
      app.innerHTML = celebrateHTML(k);
      topbarTitle.textContent = "かいてみよう";
      backBtn.hidden = false;
      setActiveTab(null);
      return;
    }
    app.innerHTML = '<div class="screen">' +
      '<div class="app-head">' +
        '<a class="app-back" href="#/home" aria-label="トップページへ">‹</a>' +
        '<a class="app-title app-title--home" href="#/home" aria-label="トップページへ">かいてみよう</a>' +
      '</div>' +
      '<div class="card st-card">' +
        '<div class="row-between"><strong>' + k.char + '（' + kunLabel(k) + '）を なぞってみよう</strong></div>' +
        '<p class="small muted">大きくかいて、できたら「できた！」で ゴール。（筆順の判定はまだしません）</p>' +
        '<p class="write-meaning"><span class="write-meaning-label">いみ</span>' + k.meaning + '</p>' +
        '<div class="write-stage">' +
          '<div class="write-guide-wrap">' +
            '<canvas id="writeCanvas"></canvas>' +
          '</div>' +
        '</div>' +
        '<div class="write-actions">' +
          '<button class="btn btn-ghost" data-action="clear-canvas">なぞりなおし</button>' +
          '<button class="btn btn-primary" data-action="done-writing">できた！</button>' +
        '</div>' +
        '<div class="write-corner">' +
          '<div class="st-bubble">大きくかいたら「できた！」で ゴール。できた字は ずかんに たまるよ。</div>' +
          '<svg class="st-creature" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4C22 4 36 18 36 27C36 34.7 29.7 40 22 40C14.3 40 8 34.7 8 27C8 18 22 4 22 4Z" fill="#2B2B2B"></path><circle cx="17.5" cy="26" r="2" fill="#FFF8EC"></circle><circle cx="26.5" cy="26" r="2" fill="#FFF8EC"></circle><path d="M19 31C20.5 32.5 23.5 32.5 25 31" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round"></path></svg>' +
        '</div>' +
        '<div class="write-collection">' +
          '<a class="st-collection-link" href="#/zukan"><span class="material-symbols-outlined" aria-hidden="true">collections</span>ずかん</a>' +
          '<span class="write-collected">あつめた かんじ ' + Store.collected().size + ' こ</span>' +
        '</div>' +
      '</div>' +
    '</div>';

    backBtn.hidden = true;
    setActiveTab(null);

    var c = document.getElementById("writeCanvas");
    if (c) initCanvas(c, char);
  }

  function initCanvas(canvas, char) {
    var k = window.kanjiByChar(char);
    var dpr = window.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(240, rect.width || 320);
    var h = Math.max(240, Math.min(w, 420));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.height = h + "px";
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // ガイドライン（なぞりの元）
    ctx.fillStyle = "#D9CFC0";
    ctx.font = Math.round(Math.min(w * 0.62, 320)) + 'px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(char, w / 2, h / 2);

    var drawing = false;
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    canvas.addEventListener("pointerdown", function (e) {
      drawing = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      ctx.strokeStyle = "#2B2B2B";
      ctx.lineWidth = Math.max(3, w * 0.012);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      var p = pos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = pos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      e.preventDefault();
    });
    function endDraw() { drawing = false; }
    canvas.addEventListener("pointerup", endDraw);
    canvas.addEventListener("pointercancel", endDraw);
    canvas.addEventListener("pointerleave", endDraw);
  }

  function clearCanvas() {
    var c = document.getElementById("writeCanvas");
    if (!c) return;
    var ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    // ガイドラインを再描画
    var char = currentWriteChar();
    if (!char) return;
    var dpr = window.devicePixelRatio || 1;
    var w = c.width / dpr, h = c.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#D9CFC0";
    ctx.font = Math.round(Math.min(w * 0.62, 320)) + 'px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(char, w / 2, h / 2);
  }
  function currentWriteChar() {
    var r = parseRoute();
    return r.name === "write" ? r.arg : null;
  }

  function quizSceneSVG() {
    // えほんの場面（装飾。色は藍＋紙、朱は使わない）
    return '<svg viewBox="0 0 200 110" role="img" aria-label="えほんの 場面">' +
      '<rect x="4" y="6" width="192" height="98" rx="12" fill="#FFF8EC" stroke="#E0D6C4" stroke-width="2"/>' +
      '<circle cx="150" cy="34" r="14" fill="#2E5EAA"/>' +
      '<path d="M10 88C40 60 70 74 100 58C130 42 160 66 190 50V88H10Z" fill="#D7E2FF"/>' +
      '<path d="M10 88C40 60 70 74 100 58C130 42 160 66 190 50" fill="none" stroke="#2B2B2B" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M40 88V70M70 88V76M120 88V68M160 88V74" stroke="#2B2B2B" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
  }

  // 読み上げ（未対応/失敗時は静かに何もしない）
  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "ja-JP";
      window.speechSynthesis.speak(u);
    } catch (err) { /* 未対応/失敗は無視 */ }
  }

  function renderQuiz() {
    if (!quizState.char) newQuestion();
    var opts = quizState.options.map(function (ch) {
      var state = "";
      if (quizState.answered) {
        var k = window.kanjiByChar(ch);
        if (k && questionReading(k) === quizState.reading) state = "correct";
        else if (ch === quizState.chosen) state = "wrong";
      }
      var disabled = quizState.answered ? "disabled" : "";
      return '<button class="quiz-option ' + state + '" data-action="answer" data-char="' + ch + '" ' + disabled + '>' + ch + '</button>';
    }).join("");

    var feedback = "";
    if (quizState.answered) {
      var correctNote = quizState.word ? " " + quizState.word + "（" + quizState.reading + "）" : "";
      feedback = quizState.correct
        ? '<div class="quiz-feedback">せいかい！' + correctNote + ' <button class="btn btn-primary mt" data-action="next-quiz">つぎの もんだい</button></div>'
        : '<div class="quiz-feedback gentle">ここを みてみよう（まちがえても だいじょうぶ）<button class="btn btn-ghost mt" data-action="next-quiz">つぎの もんだい</button></div>';
    } else {
      feedback = '<div class="quiz-feedback">「' + quizState.reading + '」は どれかな？</div>';
    }

    app.innerHTML = '<div class="screen">' +
      '<div class="app-head">' +
        '<button class="app-back" data-action="back" aria-label="もどる">‹</button>' +
        '<div class="app-title">みつけてみよう</div>' +
      '</div>' +
      '<div class="card st-card">' +
        '<div class="quiz-scene">' + quizSceneSVG() + '</div>' +
        '<div class="quiz-question"><div class="quiz-reading">' + quizState.reading + '</div>' +
        '<button type="button" class="quiz-speak" data-action="speak"><span class="material-symbols-outlined" aria-hidden="true">volume_up</span>聞く</button>' +
        '<p class="muted small">とどく よみは どれ？</p></div>' +
        '<div class="quiz-options">' + opts + '</div>' +
        feedback +
      '</div>' +
      '<div class="st-corner">' +
        '<div class="st-bubble">' + (quizState.answered
          ? (quizState.correct ? "せいかい！ よく 見つけたね。" : "ここを みてみよう。もう いちど やってみよう。")
          : "この ことばの よみは どれかな？") + '</div>' +
        '<svg class="st-creature" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4C22 4 36 18 36 27C36 34.7 29.7 40 22 40C14.3 40 8 34.7 8 27C8 18 22 4 22 4Z" fill="#2B2B2B"></path><circle cx="17.5" cy="26" r="2" fill="#FFF8EC"></circle><circle cx="26.5" cy="26" r="2" fill="#FFF8EC"></circle><path d="M19 31C20.5 32.5 23.5 32.5 25 31" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round"></path></svg>' +
      '</div>' +
    '</div>';

    backBtn.hidden = true;
    setActiveTab("quiz");
  }

  var quizState = { char: null, options: [], reading: "", word: "", answered: false, correct: false, chosen: null };
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function newQuestion() {
    var chars = window.KANJI_DATA.map(function (k) { return k.char; });
    var answer = chars[Math.floor(Math.random() * chars.length)];
    var k = window.kanjiByChar(answer);
    var comp = compoundQuestion(k);
    quizState.char = answer;
    quizState.options = shuffle([answer].concat(shuffle(chars.filter(function (c) { return c !== answer; })).slice(0, 3)));
    // 熟語（kun + 送り仮名）があればその読みを出す。なければ従来の単字クイズ。
    quizState.reading = questionReading(k);
    quizState.word = comp ? comp.word : "";
    quizState.answered = false;
    quizState.correct = false;
    quizState.chosen = null;
  }

  function handleAnswer(ch) {
    if (quizState.answered) return;
    var k = window.kanjiByChar(ch);
    var correct = !!k && questionReading(k) === quizState.reading;
    quizState.chosen = ch;
    quizState.correct = correct;
    quizState.answered = true;
    if (correct) {
      // 曖昧な同音異字で選んだ場合も、その語（あれば）を正解表示に使う。
      var comp = compoundQuestion(k);
      quizState.word = comp ? comp.word : "";
    }
    renderQuiz();
  }

  // Test-only hook: a deterministic ambiguous-homophone question for the e2e.
  window.__kanjiQuizTest = {
    readingFor: function (ch) {
      var k = window.kanjiByChar(ch);
      return k ? questionReading(k) : "";
    },
    setAmbiguousQuestion: function () {
      var groups = {};
      window.KANJI_DATA.forEach(function (k) {
        var r = questionReading(k);
        if (!r) return;
        (groups[r] = groups[r] || []).push(k.char);
      });
      var reading = null;
      for (var r in groups) {
        if (groups[r].length >= 3) {
          reading = r;
          break;
        }
      }
      if (!reading) return false;
      var group = groups[reading];
      var answer = group[0];
      var options = group.slice(0, 4);
      while (options.length < 4) {
        var extra = window.KANJI_DATA[Math.floor(Math.random() * window.KANJI_DATA.length)].char;
        if (options.indexOf(extra) === -1) options.push(extra);
      }
      quizState.char = answer;
      quizState.options = shuffle(options);
      quizState.reading = reading;
      quizState.word = "";
      quizState.answered = false;
      quizState.correct = false;
      quizState.chosen = null;
      renderQuiz();
      return {
        reading: reading,
        answer: answer,
        options: options,
        matches: options.filter(function (ch) {
          return questionReading(window.kanjiByChar(ch)) === reading;
        })
      };
    }
  };

  // ---- 成果（これ よめる？） ----
  var reveal = { list: [], idx: 0, revealed: false };
  function renderResult() {
    var found = Store.foundToday();
    var count = found.length;
    var met = count >= GOAL;
    if (!reveal.list.length || reveal.list[0] === undefined) {
      reveal.list = (found.length ? found : window.KANJI_DATA.map(function (k) { return k.char; })).slice();
      reveal.idx = 0;
      reveal.revealed = false;
    }

    // ゴール 5この まる（みつけた ぶんは 藍、ぜんぶ そろったら さいごは 朱）
    var circlesHTML = "";
    for (var i = 0; i < GOAL; i++) {
      if (i < count) {
        var isLast = met && i === GOAL - 1;
        circlesHTML += '<div class="result-circle' + (isLast ? " is-vermilion" : "") + '"><span class="result-circle-kanji">' + found[i] + '</span></div>';
      } else {
        circlesHTML += '<div class="result-circle is-empty"><span class="result-circle-num">' + (i + 1) + '</span></div>';
      }
    }

    // きょう みつけた かんじ（5こまで。みつけた ぶんだけ ふえる）
    var shown = found.slice(0, GOAL);
    var tilesHTML = "";
    for (var s = 0; s < GOAL; s++) {
      if (s < shown.length) {
        var sk = window.kanjiByChar(shown[s]);
        tilesHTML += '<div class="result-tile"><span class="result-tile-kanji">' + shown[s] + '</span><span class="result-tile-reading">' + (sk ? kunLabel(sk) : "") + '</span></div>';
      } else {
        tilesHTML += '<div class="result-tile is-empty"><span class="result-tile-kanji">?</span></div>';
      }
    }
    var moreHTML = count > GOAL
      ? '<p class="result-tile-more">ほか ' + (count - GOAL) + ' こ も みつけたよ</p>'
      : "";
    var shelfNote = count === 0
      ? '<p class="result-section-note">きょうは まだ みつけていないよ。ホームから かんじを みつけよう。</p>'
      : '<p class="result-section-note">みつけた ぶんだけ ならびます。</p>';

    // これ よめる？（タップで こたえ）
    var revealHTML = "";
    if (reveal.idx < reveal.list.length) {
      var ch = reveal.list[reveal.idx];
      var k = window.kanjiByChar(ch);
      if (reveal.revealed) {
        revealHTML = '<div class="result-reveal result-reveal--answered">' +
          '<span class="result-reveal-kanji">' + ch + '</span>' +
          '<div class="result-answer">' +
            '<span class="result-answer-reading">' + (k ? kunLabel(k) : "") + '！</span>' +
            '<span class="result-answer-meta">' + (k.on ? '<span class="on">音 ' + k.on + '</span>' : '') + (k.on && k.kun ? ' ・ ' : '') + (k.kun ? '<span class="kun">訓 ' + k.kun + '</span>' : '') + '</span>' +
            '<span class="result-answer-meaning">' + (k ? k.meaning : "") + '</span>' +
          '</div>' +
          '<div class="result-reveal-actions">' +
            (reveal.idx < reveal.list.length - 1
              ? '<button type="button" class="btn btn-primary" data-action="next-reveal">つぎへ</button>'
              : '<button type="button" class="btn btn-primary" data-action="restart-reveal">もういちど</button>') +
          '</div>' +
        '</div>';
      } else {
        revealHTML = '<button type="button" class="result-reveal" data-action="reveal">' +
          '<span class="result-reveal-prompt">これ よめるかな？</span>' +
          '<span class="result-reveal-kanji">' + ch + '</span>' +
          '<span class="result-reveal-hint">タップで こたえ</span>' +
        '</button>';
      }
    } else {
      revealHTML = '<div class="result-reveal result-reveal--answered">' +
        '<p class="result-reveal-prompt">ぜんぶ こたえたよ！</p>' +
        '<button type="button" class="btn btn-primary" data-action="restart-reveal">もういちど</button>' +
      '</div>';
    }

    var writeCh = reveal.idx < reveal.list.length ? reveal.list[reveal.idx] : "";
    var writeHref = writeCh ? "#/write/" + encodeURIComponent(writeCh) : "";

    app.innerHTML = '<div class="screen result-screen">' +
      '<div class="app-head">' +
        '<button type="button" class="app-back" data-action="back" aria-label="もどる">‹</button>' +
        '<div class="app-title">きょうの せいか</div>' +
      '</div>' +

      '<section class="result-hero' + (met ? " is-met" : "") + '" aria-label="' + count + ' / ' + GOAL + ' こ みつけた">' +
        '<span class="result-badge">' + (met ? GOAL + 'こ たっせい！ はなまる！' : 'あと ' + (GOAL - count) + 'こ みつけよう') + '</span>' +
        '<div class="result-circles" aria-hidden="true">' + circlesHTML + '</div>' +
      '</section>' +

      '<section class="result-shelf">' +
        '<h2 class="result-section-title">きょう みつけた かんじ</h2>' +
        shelfNote +
        '<div class="result-tiles">' + tilesHTML + '</div>' +
        moreHTML +
      '</section>' +

      '<section class="result-quiz">' +
        '<h2 class="result-section-title">これ よめる？</h2>' +
        '<p class="result-section-note">かんじを タップで こたえが でるよ。</p>' +
        revealHTML +
      '</section>' +

      '<section class="result-closing">' +
        '<p class="result-closing-text">きょうも たのしく かんじを みつけたね！</p>' +
        '<p class="result-closing-next">あしたは『<ruby>雨<rt>あめ</rt></ruby>』に ちょうせんできるよ</p>' +
      '</section>' +

      '<div class="result-corner">' +
        '<div class="result-bubble">おうちの ひとに みせてみよう！</div>' +
        '<svg class="result-creature" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4C22 4 36 18 36 27C36 34.7 29.7 40 22 40C14.3 40 8 34.7 8 27C8 18 22 4 22 4Z" fill="#2B2B2B"></path><circle cx="17.5" cy="26" r="2" fill="#FFF8EC"></circle><circle cx="26.5" cy="26" r="2" fill="#FFF8EC"></circle><path d="M19 31C20.5 32.5 23.5 32.5 25 31" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round"></path></svg>' +
      '</div>' +

      '<nav class="result-nav" aria-label="ほかの 画面">' +
        '<a class="result-chip" href="#/home">ホーム</a>' +
        (writeHref ? '<a class="result-chip" href="' + writeHref + '">書き取り</a>' : '') +
        '<a class="result-chip" href="#/quiz">クイズ</a>' +
        '<a class="result-chip" href="#/zukan">ずかん</a>' +
        '<a class="result-chip" href="#/parent">かたへ</a>' +
      '</nav>' +
    '</div>';

    topbarTitle.textContent = "きょうの せいか";
    backBtn.hidden = true;
    setActiveTab("result");
  }

  function renderParent() {
    var found = Store.foundToday();
    var collected = Store.collected();
    var foundItems = found.map(function (ch) {
      var k = window.kanjiByChar(ch);
      return { ch: ch, kun: k ? kunLabel(k) : "" };
    });
    var collectedList = Array.from(collected).map(function (ch) {
      var k = window.kanjiByChar(ch);
      return k || { char: ch, kun: "", picture: "rock" };
    });
    var samples = collectedList.slice(0, 6);

    var quote = foundItems.length
      ? "「" + foundItems[0].ch + "」の 字、ほんとうの " + foundItems[0].kun + " の かたちに そっくりだね！よく 見つけたね"
      : "「山」の 字、ほんとうの 山の かたちに そっくりだね！よく 見つけたね";

    var foundHTML = foundItems.length
      ? '<ul class="p-chars">' + foundItems.map(function (it) {
          return '<li class="p-char"><span class="p-char-kanji">' + it.ch + "</span>" +
            (it.kun ? '<span class="p-reading">（' + it.kun + "）</span>" : "") + "</li>";
        }).join("") + "</ul>"
      : '<p class="p-note">まだ ありません。きょうの クイズか 書き取りで、はじめて 出会ってみましょう。</p>';

    var samplesHTML = samples.length
      ? '<div class="p-samples">' + samples.map(function (k) {
          return '<figure class="p-sample">' +
            '<div class="p-sample-art">' + pictureSVG(k.picture) + "</div>" +
            '<figcaption class="p-sample-kanji">' + k.char + "</figcaption>" +
            '<span class="p-sample-reading">' + kunLabel(k) + "</span>" +
          "</figure>";
        }).join("") + "</div>"
      : '<div class="p-empty">' +
          "<p>まだ きろくは ありません。</p>" +
          "<p>書き取りで できた 字が ここに ならびます。</p>" +
          '<button type="button" class="btn btn-primary" data-nav="home">かんじを かく へ</button>' +
        "</div>";

    app.innerHTML = '<div class="screen parent-screen">' +
      '<div class="app-head">' +
        '<button type="button" class="app-back" data-action="back" aria-label="もどる">‹</button>' +
        '<div class="app-title">おうちのかたへ</div>' +
      '</div>' +

      '<section class="p-hint" aria-labelledby="p-hint-title">' +
        '<div class="p-hint-head">' +
          '<span class="material-symbols-outlined p-hint-icon" aria-hidden="true">chat_bubble</span>' +
          '<h2 class="p-label" id="p-hint-title">きょうの こえかけの ヒント</h2>' +
        "</div>" +
        '<p class="p-quote">「' + quote + "」</p>" +
        '<p class="p-meta">こえを かける より、そばで 見ている だけでも じゅうぶん です。</p>' +
      "</section>" +

      '<div class="p-grid">' +
        '<article class="p-card">' +
          '<div class="p-card-head">' +
            '<h2 class="p-label">きょう 出会った 漢字</h2>' +
            '<span class="p-count">' + found.length + "こ</span>" +
          "</div>" +
          foundHTML +
          '<p class="p-note">みつけた（発見・書き取り）</p>' +
        "</article>" +
        '<article class="p-card">' +
          '<div class="p-card-head">' +
            '<h2 class="p-label">あつめた 漢字</h2>' +
            '<span class="p-count">' + collectedList.length + "こ</span>" +
          "</div>" +
          '<p class="p-note">ずかんに ふえていきます。</p>' +
          '<button type="button" class="p-link" data-nav="zukan">ずかんを みる' +
            '<span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span>' +
          "</button>" +
        "</article>" +
      "</div>" +

      '<section class="p-kiroku" aria-labelledby="p-kiroku-title">' +
        '<div class="p-kiroku-head">' +
          '<h2 class="p-kiroku-title" id="p-kiroku-title">かいた 文字の きろく</h2>' +
          '<span class="p-count">あつめた 漢字 ' + collectedList.length + " こ</span>" +
        "</div>" +
        samplesHTML +
      "</section>" +

      '<section class="p-points" aria-labelledby="p-points-title">' +
        '<div class="p-points-head">' +
          '<span class="material-symbols-outlined p-points-icon" aria-hidden="true">favorite_border</span>' +
          '<h2 class="p-label" id="p-points-title">あそびかたの ポイント</h2>' +
        "</div>" +
        '<ul class="p-points-list">' +
          "<li>「きょうは " + GOAL + "こ みつけよう」は、日付が 変わると 0に なります。ふりだしで だいじょうぶ。</li>" +
          "<li>書き取りは 筆順の 判定を しません。「できた！」で ゴールです。</li>" +
          "<li>まちがいは 「ここを みてみよう」の だけ。赤バツ・ブザー・減点・タイマー・ランキングは ありません。</li>" +
        "</ul>" +
      "</section>" +

      '<footer class="p-foot">' +
        '<button type="button" class="btn btn-ghost" data-nav="home">ホーム</button>' +
        '<button type="button" class="btn btn-ghost" data-nav="zukan">ずかん</button>' +
      "</footer>" +
    "</div>";

    topbarTitle.textContent = "おうちのかたへ";
    backBtn.hidden = true;
    setActiveTab("parent");
  }

  // ---- ずかん（Stitch Collection.html 準拠） ----
  // index.html は触らないため、ずかんのスタイルは描画時に1度だけ読み込む。
  function ensureZukanStyles() {
    var href = "css/zukan.css";
    if (document.querySelector('link[href="' + href + '"]')) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }

  // 32px の成り立ち絵（Stitch の tile 左上の pictogram）
  function zukanOriginSVG(picture) {
    var s = '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">';
    switch (picture) {
      case "mountain":
        s += '<path d="M4 25L12 10L17 18L22 12L28 25H4Z" fill="#EDF0FF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "river":
        s += '<path d="M6 12C10 8 14 16 18 12C22 8 26 16 28 14" stroke="#2E5EAA" stroke-width="2.2" stroke-linecap="round"/>';
        s += '<path d="M6 20C10 16 14 24 18 20C22 16 26 24 28 22" stroke="#2E5EAA" stroke-width="2.2" stroke-linecap="round"/>';
        break;
      case "sun":
        s += '<circle cx="16" cy="16" r="8" fill="#FFEEDE" stroke="#2E5EAA" stroke-width="2"/>';
        break;
      case "moon":
        s += '<path d="M20 8A12 12 0 1 0 20 24A9.5 9.5 0 1 1 20 8Z" fill="#EFE8DC" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "rain":
        s += '<path d="M10 14C10 10 13 8 16 8C18 4 24 4 26 8C29 8 31 10 31 13C31 16 29 18 26 18H12C9 18 7 16 7 13C7 11 8 10 10 14Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<line x1="13" y1="21" x2="11" y2="26" stroke="#2E5EAA" stroke-width="2" stroke-linecap="round"/>';
        s += '<line x1="19" y1="21" x2="17" y2="27" stroke="#2E5EAA" stroke-width="2" stroke-linecap="round"/>';
        s += '<line x1="25" y1="20" x2="24" y2="25" stroke="#2E5EAA" stroke-width="2" stroke-linecap="round"/>';
        break;
      case "star":
        s += '<path d="M16 6L19 13L27 14L21 19L23 27L16 22L9 27L11 19L5 14L13 13Z" fill="#FFEEDE" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        break;
      case "rock":
        s += '<path d="M8 25C8 16 15 11 22 13C28 15 30 21 28 25C22 28 14 28 8 25Z" fill="#E8E2D6" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<path d="M14 22C18 17 24 18 26 22" stroke="#2E5EAA" stroke-width="1.6" stroke-linecap="round"/>';
        break;
      case "stone":
        s += '<ellipse cx="13" cy="21" rx="8" ry="7" fill="#EFE8DC" stroke="#2E5EAA" stroke-width="2"/>';
        s += '<ellipse cx="23" cy="23" rx="7" ry="6" fill="#E8E2D6" stroke="#2E5EAA" stroke-width="2"/>';
        break;
      case "forest":
        s += '<circle cx="11" cy="15" r="7" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<rect x="10" y="21" width="2" height="7" fill="#2E7D32" opacity="0.6"/>';
        s += '<circle cx="22" cy="12" r="8" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<rect x="21" y="19" width="2" height="9" fill="#2E7D32" opacity="0.6"/>';
        break;
      case "fish":
        s += '<path d="M6 16C14 8 24 8 28 16C24 24 14 24 6 16Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<path d="M28 16L33 11L31 16L33 21Z" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<circle cx="14" cy="14" r="1.6" fill="#2B2B2B"/>';
        break;
      case "fire":
        s += '<path d="M16 6C20 12 26 14 26 22C26 28 22 31 16 31C10 31 6 28 6 22C6 18 10 16 12 13C11 18 14 21 16 21C14 16 14 9 16 6Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="1.8" stroke-linejoin="round"/>';
        break;
      case "earth":
        s += '<circle cx="16" cy="16" r="13" fill="#D7E2FF" stroke="#2E5EAA" stroke-width="2"/>';
        s += '<path d="M11 15C15 11 20 13 22 17C24 21 20 24 16 23C12 22 9 19 11 15Z" fill="#E8F5E9" stroke="#2E7D32" stroke-width="1.4"/>';
        break;
      case "sky":
        s += '<circle cx="13" cy="13" r="7" fill="#F59E0B"/>';
        s += '<path d="M8 25C8 21 12 19 16 20C19 14 27 15 28 21C32 22 31 27 26 27C24 30 16 30 14 27C10 28 8 27 8 25Z" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="1.8"/>';
        break;
      case "cloud":
        s += '<path d="M11 25C8 25 7 22 9 20C9 16 14 14 17 16C19 10 27 11 28 17C32 18 32 24 28 25C26 28 16 28 14 27C12 27 11 26 11 25Z" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="1.8" stroke-linejoin="round"/>';
        break;
      case "lightning":
        s += '<path d="M19 6L11 20L17 20L14 30L23 16L17 16L21 6Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="1.8" stroke-linejoin="round"/>';
        break;
      case "air":
        s += '<path d="M7 16C12 12 18 18 23 16C27 14 30 13 32 13" stroke="#2E5EAA" stroke-width="2.2" stroke-linecap="round" fill="none"/>';
        s += '<path d="M9 24C14 20 20 26 25 24C29 22 31 21 32 21" stroke="#2E5EAA" stroke-width="2.2" stroke-linecap="round" fill="none"/>';
        break;
      case "flower":
        s += '<circle cx="16" cy="17" r="6" fill="#FFEEDE" stroke="#E4572E" stroke-width="1.6"/>';
        for (var g = 0; g < 6; g++) {
          var ga = (g * Math.PI * 2) / 6;
          var gx = 16 + Math.cos(ga) * 10, gy = 17 + Math.sin(ga) * 10;
          s += '<circle cx="' + gx + '" cy="' + gy + '" r="5" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="1.4"/>';
        }
        break;
      case "animal":
        s += '<circle cx="16" cy="20" r="11" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<circle cx="9" cy="13" r="5" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<circle cx="23" cy="12" r="5" fill="#E8F5E9" stroke="#2E7D32" stroke-width="2"/>';
        s += '<circle cx="12" cy="20" r="1.6" fill="#2B2B2B"/><circle cx="20" cy="20" r="1.6" fill="#2B2B2B"/>';
        break;
      case "gate":
        s += '<path d="M7 28L7 15C11 9 21 7 25 11L25 28Z" fill="#EDF0FF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<line x1="16" y1="10" x2="16" y2="28" stroke="#2E5EAA" stroke-width="1.6"/>';
        break;
      case "paper":
        s += '<path d="M10 9L24 9L28 13L28 27L10 27Z" fill="#FFFFFF" stroke="#2E5EAA" stroke-width="2" stroke-linejoin="round"/>';
        s += '<path d="M24 9L24 13L28 13" fill="none" stroke="#2E5EAA" stroke-width="1.8"/>';
        s += '<line x1="14" y1="17" x2="23" y2="17" stroke="#959086" stroke-width="1.8" stroke-linecap="round"/>';
        s += '<line x1="14" y1="22" x2="23" y2="22" stroke="#959086" stroke-width="1.8" stroke-linecap="round"/>';
        break;
      case "circle":
        s += '<circle cx="16" cy="16" r="11" fill="#FFEEDE" stroke="#E4572E" stroke-width="1.8"/>';
        break;
      case "color":
        s += '<circle cx="11" cy="13" r="5" fill="#E4572E"/>';
        s += '<circle cx="23" cy="13" r="5" fill="#2E5EAA"/>';
        s += '<circle cx="17" cy="24" r="5" fill="#F59E0B"/>';
        break;
      case "middle":
        s += '<line x1="6" y1="16" x2="26" y2="16" stroke="#2E5EAA" stroke-width="2.4" stroke-linecap="round"/>';
        s += '<circle cx="16" cy="16" r="3.4" fill="#E4572E"/>';
        break;
      case "up":
        s += '<path d="M16 8L24 20L19 20L19 27L13 27L13 20L8 20Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="1.8" stroke-linejoin="round"/>';
        break;
      case "down":
        s += '<path d="M16 24L24 12L19 12L19 5L13 5L13 12L8 12Z" fill="#FFEEDE" stroke="#E4572E" stroke-width="1.8" stroke-linejoin="round"/>';
        break;
      default:
        s += '<circle cx="16" cy="16" r="10" fill="#EFE8DC" stroke="#2E5EAA" stroke-width="2"/>';
    }
    return s + "</svg>";
  }

  var ZK_THEME_FOR = {
    "山": "やま", "岩": "やま", "石": "やま", "土": "やま",
    "川": "みず", "雨": "みず", "海": "みず", "池": "みず",
    "日": "そら", "月": "そら", "星": "そら", "空": "そら", "雲": "そら", "電": "そら", "気": "そら",
    "森": "しぜん", "魚": "しぜん", "木": "しぜん", "林": "しぜん", "花": "しぜん", "鳥": "しぜん", "犬": "しぜん", "虫": "しぜん", "馬": "しぜん",
    "火": "ほか", "門": "ほか", "紙": "ほか",
    "丸": "ほか", "赤": "ほか", "白": "ほか", "青": "ほか", "黒": "ほか",
    "中": "ほか", "上": "ほか", "下": "ほか"
  };
  var ZK_THEME_ORDER = ["すべて", "やま", "みず", "そら", "しぜん", "ほか"];
  var zukanState = { query: "", theme: "すべて", page: 1, uncollected: false };
  var ZK_PAGE = 60;

  function zkMatches(k, q) {
    if (!q) return true;
    var qq = q.toLowerCase();
    return (k.char || "").toLowerCase().indexOf(qq) >= 0 ||
      (k.kun || "").toLowerCase().indexOf(qq) >= 0 ||
      (k.on || "").toLowerCase().indexOf(qq) >= 0 ||
      (k.meaning || "").toLowerCase().indexOf(qq) >= 0;
  }

  function zkItemHTML(k, has) {
    var theme = ZK_THEME_FOR[k.char] || "ほか";
    var href = "#/kanji/" + encodeURIComponent(k.char);
    return '<a class="zk-item ' + (has ? "is-collected" : "is-new") + '" href="' + href + '" data-theme="' + theme + '"' +
      ' aria-label="' + k.char + "（" + (k.kun || "") + "）" + (has ? " かいた" : " まだ") + "》>" +
      '<div class="zk-top">' +
        '<span class="zk-origin">' + zukanOriginSVG(k.picture) + "</span>" +
        '<span class="zk-thumb" aria-hidden="true">' + k.char + "</span>" +
      "</div>" +
      '<div class="zk-bottom">' +
        '<div class="zk-kanji" aria-hidden="true">' + k.char + "</div>" +
        '<p class="zk-reading">' + (k.kun || "") + "</p>" +
        '<span class="zk-state">' + (has ? "かいた" : "まだ") + "</span>" +
      "</div>" +
    "</a>";
  }

  function renderZukanList() {
    var grid = app.querySelector("#zk-grid");
    var pager = app.querySelector("#zk-pager");
    if (!grid || !pager) return;
    var q = zukanState.query.trim();
    var collected = Store.collected();
    var filtered = window.KANJI_DATA.filter(function (k) {
      var theme = ZK_THEME_FOR[k.char] || "ほか";
      if (zukanState.uncollected && collected.has(k.char)) return false;
      return (zukanState.theme === "すべて" || theme === zukanState.theme) && zkMatches(k, q);
    });
    var total = filtered.length;
    var pages = Math.max(1, Math.ceil(total / ZK_PAGE));
    if (zukanState.page > pages) zukanState.page = pages;
    if (zukanState.page < 1) zukanState.page = 1;
    var start = (zukanState.page - 1) * ZK_PAGE;
    var pageItems = filtered.slice(start, start + ZK_PAGE);
    grid.innerHTML = pageItems.map(function (k) {
      return zkItemHTML(k, collected.has(k.char));
    }).join("") || '<p class="zk-empty-hint">' + (zukanState.uncollected ? "まだ やっていない かんじは ないよ。" : "ヒットなし。かんじ・よみ・いみで さがしてみて。") + "</p>";

    var collectedTotal = window.KANJI_DATA.filter(function (k) { return collected.has(k.char); }).length;
    pager.innerHTML =
      '<button type="button" class="zk-page-btn" data-zk-page="' + (zukanState.page - 1) + '"' + (zukanState.page <= 1 ? " disabled" : "") + ">‹</button>" +
      '<span class="zk-page-info">' + zukanState.page + " / " + pages + "（" + total + " ひょうじ）</span>" +
      '<button type="button" class="zk-page-btn" data-zk-page="' + (zukanState.page + 1) + '"' + (zukanState.page >= pages ? " disabled" : "") + ">›</button>" +
      '<span class="zk-collected-info">' + collectedTotal + " / " + window.KANJI_DATA.length + " かいた</span>";

    var prev = pager.querySelector('[data-zk-page="' + (zukanState.page - 1) + '"]');
    var next = pager.querySelector('[data-zk-page="' + (zukanState.page + 1) + '"]');
    if (prev) prev.addEventListener("click", function () { zukanState.page -= 1; renderZukanList(); });
    if (next) next.addEventListener("click", function () { zukanState.page += 1; renderZukanList(); });
  }

  function renderZukan() {
    ensureZukanStyles();

    var collected = Store.collected();
    var n = collected.size;

    var pillsHTML = ZK_THEME_ORDER.map(function (label) {
      return '<button type="button" class="zk-pill" data-zk-theme="' + label + '" aria-pressed="' + (label === zukanState.theme ? "true" : "false") + '">' + label + "</button>";
    }).join("");

    app.innerHTML =
      '<div class="screen zk-screen">' +
        '<div class="app-head">' +
          '<a class="app-back" href="#/home" aria-label="ホームへ もどる">‹</a>' +
          '<div class="app-title">かんじずかん</div>' +
        "</div>" +

        '<section class="zk-filters" aria-label="かんじを さがす／テーマ">' +
          '<input id="zk-search" class="zk-search" type="search" placeholder="かんじ・よみ・いみで さがす" aria-label="search" />' +
          '<div class="zk-pill-row" role="group" aria-label="テーマ">' + pillsHTML + "</div>" +
          '<div class="zk-filter-row">' +
            '<button type="button" class="zk-pill" data-zk-uncollected="true" aria-pressed="' + (zukanState.uncollected ? "true" : "false") + '" aria-label="' + (zukanState.uncollected ? "まだやっていないだけを表示中（クリックですべて表示）" : "まだやっていないだけを表示") + '">まだやっていない</button>' +
          "</div>" +
        "</section>" +

        '<section class="zk-grid" id="zk-grid" aria-label="かんじの ずかん"></section>' +

        '<div class="zk-pager" id="zk-pager" role="navigation" aria-label="ページ"></div>' +

        '<div class="zk-corner">' +
          '<p class="zk-bubble">' + (n === 0 ? "かんじを かくと、ずかんに ふえるよ。" : n + "こ あつまってきたね！") + "</p>" +
          '<svg class="zk-creature" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4C22 4 36 18 36 27C36 34.7 29.7 40 22 40C14.3 40 8 34.7 8 27C8 18 22 4 22 4Z" fill="#2B2B2B"/><circle cx="17.5" cy="26" r="2" fill="#FFF8EC"/><circle cx="26.5" cy="26" r="2" fill="#FFF8EC"/><path d="M19 31C20.5 32.5 23.5 32.5 25 31" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round"/></svg>' +
        "</div>" +
      "</div>";

    var searchInput = app.querySelector("#zk-search");
    searchInput.addEventListener("input", function () {
      zukanState.query = searchInput.value;
      zukanState.page = 1;
      renderZukanList();
    });
    app.querySelectorAll(".zk-pill[data-zk-theme]").forEach(function (pill) {
      pill.addEventListener("click", function () {
        zukanState.theme = pill.getAttribute("data-zk-theme");
        zukanState.page = 1;
        app.querySelectorAll(".zk-pill").forEach(function (p) { p.setAttribute("aria-pressed", p === pill ? "true" : "false"); });
        renderZukanList();
      });
    });
    var uncollectedBtn = app.querySelector("[data-zk-uncollected]");
    if (uncollectedBtn) uncollectedBtn.addEventListener("click", function () {
      zukanState.uncollected = !zukanState.uncollected;
      zukanState.page = 1;
      uncollectedBtn.setAttribute("aria-pressed", zukanState.uncollected ? "true" : "false");
      uncollectedBtn.setAttribute("aria-label", zukanState.uncollected ? "まだやっていないだけを表示中（クリックですべて表示）" : "まだやっていないだけを表示");
      renderZukanList();
    });

    renderZukanList();

    topbarTitle.textContent = "かんじずかん";
    backBtn.hidden = true;
    setActiveTab("zukan");
  }

  function setActiveTab(name) {
    document.querySelectorAll(".tab").forEach(function (t) {
      t.classList.toggle("active", t.getAttribute("data-nav") === name);
    });
  }

  // ---- 描画の振り分け ----
  function render() {
    var r = parseRoute();
    document.body.classList.toggle("is-home", r.name === "home");
    backBtn.hidden = true;
    if (r.name === "home") renderHome();
    else if (r.name === "kanji") renderKanji(r.arg);
    else if (r.name === "write") renderWrite(r.arg);
    else if (r.name === "quiz") renderQuiz();
    else if (r.name === "result") renderResult();
    else if (r.name === "parent") renderParent();
    else if (r.name === "zukan") renderZukan();
    else renderHome();
  }

  // ---- イベント（委譲） ----
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-action],[data-nav],[data-char]");
    if (!t) return;
    var action = t.getAttribute("data-action");
    var nav = t.getAttribute("data-nav");
    if (nav) { navigate("#/" + nav); return; }
    if (action === "back") { goBack(); return; }
    if (action === "go-home") { navigate("#/home"); return; }
    if (action === "answer") { handleAnswer(t.getAttribute("data-char")); return; }
    if (action === "speak") { speak(quizState.reading); return; }
    if (action === "next-quiz") { newQuestion(); renderQuiz(); return; }
    if (action === "reveal") { reveal.revealed = true; renderResult(); return; }
    if (action === "next-reveal") { reveal.idx += 1; reveal.revealed = false; renderResult(); return; }
    if (action === "restart-reveal") { reveal.idx = 0; reveal.revealed = false; renderResult(); return; }
    if (action === "done-writing") {
      var ch = currentWriteChar();
      if (ch) {
        Store.addCollected(ch);
        Store.addFound(ch);
        Store.addQuestDone(ch);
        writingDoneFor = ch;
        render();
      }
      return;
    }
    if (action === "next-kanji") {
      var chars = window.KANJI_DATA.map(function (k) { return k.char; });
      var cur = currentWriteChar();
      var i = chars.indexOf(cur);
      var next = chars[(i + 1) % chars.length];
      writingDoneFor = null;
      navigate("#/write/" + encodeURIComponent(next));
      return;
    }
    if (action === "clear-canvas") { clearCanvas(); return; }
  });

  // タブは data-nav による委譲ハンドラで処理（二重登録しない）

  window.addEventListener("hashchange", function () {
    // 履歴スタック（手動ナビ時に積む）
    var cur = parseRoute();
    // hashchange のみで呼ばれた場合、back で来たかは分からないので簡易化：
    // render のみ。stack は navigate() で積む。
    render();
  });

  // 初回
  render();
})();
