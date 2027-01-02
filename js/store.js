// 状態の保存（localStorage）。
// - collected: 書き取りで完成した漢字（ずかん/コレクションに残る）
// - daily: 今日の「みつけた」漢字（ホームの「きょうは 5こ みつけよう」進捗）
// - quest: 今日の「きょうのクエスト Nこ」（Nは未取得が3つ以上なら3、1〜2字なら残り、0なら空。書いた字で完了。ペナルティ/制限/タイマーなし）
// 日付が変わったら daily / quest はリセット。localStorageが使えない環境でも落ちないようtry/catch。
(function () {
  var KEY_COLLECTED = "kq_collected_v1";
  var KEY_DAILY = "kq_daily_v1";
  var KEY_QUEST = "kq_quest_v1";
  var QUEST_SIZE = 3;
  var GOAL = 5;

  function todayKey() {
    var d = new Date();
    var m = ("0" + (d.getMonth() + 1)).slice(-2);
    var day = ("0" + d.getDate()).slice(-2);
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      /* 保存できない環境ではメモリのみで継続 */
    }
  }

  // 日付から 3 字を決定的に選ぶ（同じ日は毎回同じ）。取得済みは除外し、
  // 残りが 3 未満なら残りだけ、0 なら [] を返す。
  function pickQuestChars(dateStr, n, collectedSet) {
    var data = window.KANJI_DATA;
    if (!data || !data.length) return [];
    var collected = collectedSet || new Set();
    var pool = data.filter(function (k) { return !collected.has(k.char); });
    if (!pool.length) return [];
    var s = 2166136261 >>> 0;
    for (var i = 0; i < dateStr.length; i++) s = (s ^ dateStr.charCodeAt(i)) >>> 0;
    var seen = {};
    var out = [];
    var guard = 0;
    while (out.length < n && guard < pool.length * 200) {
      s = (s * 1664525 + 1013904223) >>> 0;
      var j = s % pool.length;
      if (!seen[j]) { seen[j] = true; out.push(pool[j].char); }
      guard++;
    }
    return out;
  }

  var Store = {
    GOAL: GOAL,

    collected: function () {
      var arr = readJSON(KEY_COLLECTED, []);
      return new Set(arr);
    },
    addCollected: function (ch) {
      var s = this.collected();
      s.add(ch);
      writeJSON(KEY_COLLECTED, Array.from(s));
      return s;
    },
    isCollected: function (ch) {
      return this.collected().has(ch);
    },

    // 今日のみつけた漢字（Set）
    daily: function () {
      var d = readJSON(KEY_DAILY, null);
      var tk = todayKey();
      if (!d || d.date !== tk) {
        d = { date: tk, found: [] };
        writeJSON(KEY_DAILY, d);
      }
      return new Set(d.found);
    },
    addFound: function (ch) {
      var s = this.daily();
      s.add(ch);
      writeJSON(KEY_DAILY, { date: todayKey(), found: Array.from(s) });
      return s;
    },
    foundToday: function () {
      return Array.from(this.daily());
    },
    dailyCount: function () {
      return this.foundToday().length;
    },
    goalMet: function () {
      return this.dailyCount() >= GOAL;
    },

    // きょうのクエスト（3 字）。日付が変われば新しい 3 字と done でリセット。
    // ペナルティ・制限・タイマーは持たない。localStorage が使えなくても落ちない。
    quest: function () {
      var q = readJSON(KEY_QUEST, null);
      var tk = todayKey();
      if (!q || q.date !== tk) {
        var chars = pickQuestChars(tk, QUEST_SIZE, this.collected());
        q = { date: tk, chars: chars, done: [] };
        writeJSON(KEY_QUEST, q);
      }
      return q;
    },
    addQuestDone: function (ch) {
      var q = this.quest();
      if (q.chars.indexOf(ch) === -1) return q;
      if (q.done.indexOf(ch) === -1) q.done.push(ch);
      writeJSON(KEY_QUEST, q);
      return q;
    },
    questProgress: function () {
      var q = this.quest();
      var done = (q.done || []).filter(function (c) { return q.chars.indexOf(c) !== -1; });
      return { chars: q.chars, done: done, total: q.chars.length, completed: done.length >= q.chars.length };
    },
  };

  window.Store = Store;
})();