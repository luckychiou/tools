/* gwsent — 由 index.html 拆出，懶載入 */
GAMES.gwsent = (function () {
  var box = null, timers = [];
  var score = 0, q = 0, total = 8, cur = -1, words = [], built = [], used = [], tries = 0, order = [];
  function stats() { gStats([['分數', String(score)], ['題目', Math.min(q + 1, total) + '/' + total], ['嘗試', String(tries)]]); }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function next() {
    if (q >= total) {
      gBest('gwsent', score);
      if (score >= 500) bd('wsent');
      box.innerHTML = '';
      var d = el('div', 'ew-done', box);
      d.textContent = '🏁 完成！分數 ' + score + '／' + (total * 100);
      gMsg('句子重組完成，按「新遊戲」再來一輪', 'win');
      stats();
      return;
    }
    var guard = 0;
    do { cur = ewPick(1, 0)[0]; guard++; }
    while (WORDS[cur][3].split(' ').length > 9 && guard < 60);
    words = WORDS[cur][3].replace(/[.,!?;:]$/, '').split(' ');
    built = []; used = []; tries = 0;
    order = ewShuffle(words.map(function (x, n) { return n; }));
    render();
  }
  function render() {
    var w = WORDS[cur];
    box.innerHTML = '';
    var hint = el('div', 'ew-hint', box);
    hint.textContent = '🇹🇼 ' + w[4];
    var slot = el('div', 'ew-slot ew-sent', box);
    slot.textContent = built.length ? built.join(' ') : '點下面的單字，排出正確句子';
    var row = el('div', 'ew-letters', box);
    order.forEach(function (n) {
      var b = el('button', 'ew-word ew-c' + (n % 6), row);
      b.type = 'button'; b.textContent = words[n];
      if (used.indexOf(n) >= 0) { b.disabled = true; b.classList.add('used'); }
      b.addEventListener('click', function () {
        used.push(n); built.push(words[n]); sfx('tap');
        if (built.length >= words.length) check(); else render();
      });
    });
    var tools = el('div', 'ew-tools', box);
    var mk = function (label, fn) {
      var b = el('button', 'ew-tool', tools);
      b.type = 'button'; b.textContent = label;
      b.addEventListener('click', fn);
    };
    mk('↩ 退一格', function () { built.pop(); used.pop(); sfx('tap'); render(); });
    mk('🔊 聽整句', function () { speak(w[3]); });
    stats();
  }
  function check() {
    var w = WORDS[cur];
    tries++;
    if (built.join(' ') === words.join(' ')) {
      var gain = Math.max(40, 100 - (tries - 1) * 20);
      score += gain; sfx('good'); buzz(20);
      speak(w[3]); grade(cur, true); save();
      gMsg('答對 +' + gain + '：' + w[3]);
      q++; later(next, 1800);
    } else {
      sfx('bad'); buzz([15, 40, 15]);
      grade(cur, false); save();
      gMsg('順序不對，再想想（主詞＋動詞＋受詞）', 'lose');
      built = []; used = [];
      later(render, 800);
    }
    stats();
  }
  return {
    hint: '看中文翻譯，把打亂的英文單字點成正確句子，共 8 句。答對會唸出整句，也會記進單字複習排程。',
    mount: function () { box = el('div', 'ew-box', GB); },
    reset: function () {
      timers.forEach(clearTimeout); timers = [];
      score = 0; q = 0; total = [6,8,10][(window.GLEVEL?GLEVEL():1)];
      if (box) next();
      gMsg('點單字排出正確的英文句子');
    },
    stop: function () {}, resume: function () {},
    kill: function () { timers.forEach(clearTimeout); timers = []; }
  };
})();
