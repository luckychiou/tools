/* gwspell — 由 index.html 拆出，懶載入 */
GAMES.gwspell = (function () {
  var box = null, timers = [];
  var score = 0, q = 0, total = 10, cur = -1, built = [], used = [], hinted = false, done = false, letters = [];
  function stats() { gStats([['分數', String(score)], ['題目', Math.min(q + 1, total) + '/' + total], ['答對', String(Math.round(score / 100))]]); }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function next() {
    if (q >= total) {
      done = true;
      gBest('gwspell', score);
      if (score >= 700) bd('wspell');
      box.innerHTML = '';
      var d = el('div', 'ew-done', box);
      d.textContent = '🏁 完成！分數 ' + score + '／' + (total * 100);
      gMsg('拼字完成，按「新遊戲」再來一輪', 'win');
      stats();
      return;
    }
    cur = ewPick(1, [7,10,0][(window.GLEVEL?GLEVEL():1)])[0];
    built = []; used = []; hinted = false;
    letters = ewShuffle(WORDS[cur][0].split(''));
    render();
  }
  function render() {
    var w = WORDS[cur];
    box.innerHTML = '';
    var hint = el('div', 'ew-hint', box);
    hint.textContent = w[2] + '　' + w[1] + '　/' + w[5] + '/';
    var slot = el('div', 'ew-slot', box);
    slot.textContent = built.length ? built.join(' ') : '點下面的字母拼出單字';
    var row = el('div', 'ew-letters', box);
    letters.forEach(function (ch, n) {
      var b = el('button', 'ew-letter ew-c' + (n % 6), row);
      b.type = 'button'; b.textContent = ch;
      if (used.indexOf(n) >= 0) { b.disabled = true; b.classList.add('used'); }
      b.addEventListener('click', function () {
        used.push(n); built.push(ch); sfx('tap');
        if (built.length >= w[0].length) check(); else render();
      });
    });
    var tools = el('div', 'ew-tools', box);
    var mk = function (label, fn) {
      var b = el('button', 'ew-tool', tools);
      b.type = 'button'; b.textContent = label;
      b.addEventListener('click', fn);
    };
    mk('🔊 聽發音', function () { speak(w[0]); });
    mk('↩ 退一格', function () { built.pop(); used.pop(); sfx('tap'); render(); });
    mk('💡 提示 (-20)', function () {
      if (!hinted) { hinted = true; score = Math.max(0, score - 20); }
      gMsg('第一個字母是 ' + w[0][0] + '，共 ' + w[0].length + ' 個字母');
      stats();
    });
    stats();
  }
  function check() {
    var w = WORDS[cur], ans = built.join('');
    if (ans === w[0]) {
      score += 100; sfx('good'); buzz(20);
      speak(w[0]); grade(cur, true); save();
      gMsg('答對：' + w[0] + ' = ' + w[2]);
      q++; later(next, 1100);
    } else {
      sfx('bad'); buzz([15, 40, 15]);
      grade(cur, false); save();
      gMsg('拼錯了（' + ans + '），再試一次', 'lose');
      built = []; used = [];
      later(render, 700);
    }
    stats();
  }
  return {
    hint: '看中文意思和音標，點字母拼出英文單字，共 10 題。可以聽發音，提示扣 20 分。答對／答錯都會記進單字複習排程。',
    mount: function () { box = el('div', 'ew-box', GB); },
    reset: function () {
      timers.forEach(clearTimeout); timers = [];
      score = 0; q = 0; done = false;
      if (box) next();
      gMsg('點字母拼出單字，拼對會唸出發音');
    },
    stop: function () {}, resume: function () {},
    kill: function () { timers.forEach(clearTimeout); timers = []; }
  };
})();
