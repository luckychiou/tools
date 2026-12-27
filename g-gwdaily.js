/* gwdaily — 由 index.html 拆出，懶載入 */
GAMES.gwdaily = (function () {
  var box = null, timers = [];
  var score = 0, q = 0, total = 10, cur = -1, lock = false, seed = 1;
  function stats() {
    var d = GAME.daily || {};
    gStats([['分數', String(score)], ['題目', Math.min(q + 1, total) + '/' + total], ['連續天數', String(d.streak || 0) + ' 天']]);
  }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function today() {
    var t = new Date();
    return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate();
  }
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  function pickSeeded() { return Math.floor(rnd() * WORDS.length); }
  function next() {
    lock = false;
    if (q >= total) { finish(); return; }
    cur = pickSeeded();
    var kind = q % 3; // 0 英選中 1 聽音選字 2 中選英
    render(kind);
    if (kind === 1) later(function () { speak(WORDS[cur][0]); }, 350);
  }
  function render(kind) {
    var w = WORDS[cur];
    box.innerHTML = '';
    var hint = el('div', 'ew-hint', box);
    if (kind === 0) hint.textContent = w[0] + '　' + w[1] + ' /' + w[5] + '/ 是什麼意思？';
    else if (kind === 1) {
      hint.textContent = '🎧 聽發音，選出單字';
      var rb = el('button', 'ew-bigbtn', box);
      rb.type = 'button'; rb.textContent = '🔊 再聽一次';
      rb.addEventListener('click', function () { speak(w[0]); });
    } else hint.textContent = '「' + w[2] + '」的英文是？';
    var opts = [];
    while (opts.length < 3) { var j = pickSeeded(); if (j !== cur && opts.indexOf(j) < 0) opts.push(j); }
    var choices = opts.concat([cur]);
    for (var i = choices.length - 1; i > 0; i--) {
      var k = Math.floor(rnd() * (i + 1)), t = choices[i]; choices[i] = choices[k]; choices[k] = t;
    }
    var grid = el('div', 'ew-opts', box);
    choices.forEach(function (idx, n) {
      var b = el('button', 'ew-opt ew-c' + (n % 6), grid);
      b.type = 'button';
      b.textContent = kind === 0 ? WORDS[idx][2] : WORDS[idx][0];
      b.addEventListener('click', function () { answer(idx, b); });
    });
    stats();
  }
  function answer(i, btn) {
    if (lock) return;
    lock = true;
    var w = WORDS[cur];
    if (i === cur) {
      score += 100; sfx('good'); buzz(20);
      btn.classList.add('right');
      speak(w[0]); grade(cur, true);
      gMsg('答對：' + w[0] + ' = ' + w[2]);
    } else {
      sfx('bad'); buzz([15, 40, 15]);
      btn.classList.add('wrong');
      grade(cur, false);
      gMsg('正確是 ' + w[0] + ' = ' + w[2], 'lose');
      speak(w[0]);
    }
    save();
    q++; stats();
    later(next, 1400);
  }
  function finish() {
    var t = today(), d = GAME.daily || { date: '', streak: 0 };
    if (d.date !== t) {
      var y = new Date(Date.now() - 86400000);
      var ys = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
      d.streak = d.date === ys ? (d.streak || 0) + 1 : 1;
      d.date = t;
      GAME.daily = d;
      save();
    }
    gBest('gwdaily', score);
    if (d.streak >= 3) bd('wdaily');
    box.innerHTML = '';
    el('div', 'ew-done', box).textContent =
      '📅 今日挑戰完成！分數 ' + score + '／' + (total * 100) + '，連續 ' + d.streak + ' 天';
    gMsg('明天再來，連續天數不要斷', 'win');
    stats();
  }
  return {
    hint: '每日挑戰：每天固定 10 題（英選中、聽音選字、中選英輪流），同一天題目相同。完成打卡累積連續天數，答對／答錯記進複習排程。',
    mount: function () { box = el('div', 'ew-box', GB); },
    reset: function () {
      timers.forEach(clearTimeout); timers = [];
      score = 0; q = 0; total = [8,10,12][(window.GLEVEL?GLEVEL():1)];
      var t = new Date();
      seed = t.getFullYear() * 372 + (t.getMonth() + 1) * 31 + t.getDate();
      if (box) next();
      gMsg('今日挑戰開始，10 題全對拿滿分');
    },
    stop: function () {}, resume: function () {},
    kill: function () { timers.forEach(clearTimeout); timers = []; }
  };
})();
