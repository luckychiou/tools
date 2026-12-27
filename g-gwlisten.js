/* gwlisten — 由 index.html 拆出，懶載入 */
GAMES.gwlisten = (function () {
  var box = null, timers = [];
  var score = 0, q = 0, total = 10, cur = -1, lock = false;
  function stats() { gStats([['分數', String(score)], ['題目', Math.min(q + 1, total) + '/' + total], ['答對', String(Math.round(score / 100))]]); }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function next() {
    lock = false;
    if (q >= total) {
      gBest('gwlisten', score);
      if (score >= 700) bd('wlisten');
      box.innerHTML = '';
      el('div', 'ew-done', box).textContent = '🏁 完成！分數 ' + score + '／' + (total * 100);
      gMsg('聽音辨字完成，按「新遊戲」再來一輪', 'win');
      stats(); return;
    }
    cur = ewPick(1, 0)[0];
    render();
    later(function () { speak(WORDS[cur][0]); }, 350);
  }
  function render() {
    box.innerHTML = '';
    var big = el('button', 'ew-bigbtn', box);
    big.type = 'button'; big.textContent = '🔊 再聽一次';
    big.addEventListener('click', function () { speak(WORDS[cur][0]); });
    var nOpt = [2,3,4][(window.GLEVEL?GLEVEL():1)]; var opts = ewPick(nOpt, 0).filter(function (i) { return i !== cur; });
    while (opts.length < nOpt) { var j = ewPick(1, 0)[0]; if (j !== cur && opts.indexOf(j) < 0) opts.push(j); }
    var choices = ewShuffle(opts.concat([cur]));
    var grid = el('div', 'ew-opts', box);
    choices.forEach(function (i, n) {
      var b = el('button', 'ew-opt ew-c' + (n % 6), grid);
      b.type = 'button';
      b.textContent = WORDS[i][0];
      var sm = el('small', null, b);
      sm.textContent = WORDS[i][1];
      b.addEventListener('click', function () { answer(i, b); });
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
      grade(cur, true); save();
      gMsg('答對：' + w[0] + ' /' + w[5] + '/ = ' + w[2]);
    } else {
      sfx('bad'); buzz([15, 40, 15]);
      btn.classList.add('wrong');
      grade(cur, false); save();
      gMsg('你選的是 ' + WORDS[i][0] + '，正確是 ' + w[0] + ' = ' + w[2], 'lose');
      speak(w[0]);
    }
    q++; stats();
    later(next, 1500);
  }
  return {
    hint: '只聽發音、不看文字，從四個單字選出你聽到的那個，共 10 題。可以按「再聽一次」。答對／答錯都會記進單字複習排程。',
    mount: function () { box = el('div', 'ew-box', GB); },
    reset: function () {
      timers.forEach(clearTimeout); timers = [];
      score = 0; q = 0;
      if (box) next();
      gMsg('仔細聽，選出你聽到的單字');
    },
    stop: function () {}, resume: function () {},
    kill: function () { timers.forEach(clearTimeout); timers = []; }
  };
})();
