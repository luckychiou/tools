/* gwchain — 由 index.html 拆出，懶載入 */
GAMES.gwchain = (function () {
  var box = null, timers = [];
  var score = 0, chain = [], used = {}, need = '', lives = 3, lock = false;
  function stats() { gStats([['分數', String(score)], ['連鎖', String(chain.length)], ['生命', '♥×' + Math.max(0, lives)]]); }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function wordsStarting(ch) {
    var out = [];
    for (var i = 0; i < WORDS.length; i++)
      if (WORDS[i][0][0] === ch && !used[i]) out.push(i);
    return out;
  }
  function newChain() {
    chain = []; used = {};
    var start = ewPick(1, 8)[0];
    pushWord(start, '電腦先出');
    need = WORDS[start][0].slice(-1);
    render();
  }
  function pushWord(i, who) {
    used[i] = 1; chain.push(i);
    speak(WORDS[i][0]);
    gMsg(who + '：' + WORDS[i][0] + '（' + WORDS[i][2] + '），接 ' + WORDS[i][0].slice(-1).toUpperCase() + ' 開頭');
  }
  function render() {
    box.innerHTML = '';
    var hist = el('div', 'ew-chain', box);
    hist.textContent = chain.map(function (i) { return WORDS[i][0]; }).join(' → ');
    var hint = el('div', 'ew-hint', box);
    hint.textContent = '接「' + need.toUpperCase() + '」開頭的單字';
    var valid = wordsStarting(need);
    if (!valid.length) { winRound(); return; }
    var opts = [valid[Math.floor(Math.random() * valid.length)]];
    var guard = 0;
    while (opts.length < 4 && guard++ < 200) {
      var j = ewPick(1, 0)[0];
      if (opts.indexOf(j) < 0 && !used[j]) opts.push(j);
    }
    ewShuffle(opts);
    var grid = el('div', 'ew-opts', box);
    opts.forEach(function (i, n) {
      var b = el('button', 'ew-opt ew-c' + (n % 6), grid);
      b.type = 'button'; b.textContent = WORDS[i][0];
      var sm = el('small', null, b);
      sm.textContent = WORDS[i][2];
      b.addEventListener('click', function () { pick(i, b); });
    });
    stats();
  }
  function pick(i, btn) {
    if (lock) return;
    if (WORDS[i][0][0] !== need) {
      lives--; sfx('bad'); buzz([15, 40, 15]);
      btn.classList.add('wrong');
      grade(i, false); save();
      if (lives <= 0) {
        gBest('gwchain', score);
        box.innerHTML = '';
        el('div', 'ew-done', box).textContent = '🏁 結束！分數 ' + score + '，最長連鎖 ' + chain.length;
        gMsg('生命用完，按「新遊戲」再來', 'lose');
        stats(); return;
      }
      gMsg('要接 ' + need.toUpperCase() + ' 開頭喔，剩 ' + lives + ' 條命');
      stats();
      return;
    }
    lock = true;
    score += 50 + chain.length * 5;
    sfx('good'); buzz(15);
    grade(i, true); save();
    pushWord(i, '你接');
    need = WORDS[i][0].slice(-1);
    stats();
    later(function () {
      lock = false;
      var replies = wordsStarting(need);
      if (!replies.length) { winRound(); return; }
      var r = replies[Math.floor(Math.random() * replies.length)];
      pushWord(r, '電腦接');
      need = WORDS[r][0].slice(-1);
      render();
    }, 900);
  }
  function winRound() {
    var bonus = 200 + chain.length * 20;
    score += bonus;
    gBest('gwchain', score);
    if (chain.length >= 8) bd('wchain');
    gMsg('電腦接不下去了，你贏了！+' + bonus + ' 分，開新連鎖', 'win');
    stats();
    later(newChain, 1800);
  }
  return {
    hint: '英文接龍：用上一個單字的最後一個字母開頭接新單字，從四個選項裡選。接錯扣一條命（共 3 條），讓電腦接不下去就贏一回合。',
    mount: function () { box = el('div', 'ew-box', GB); },
    reset: function () {
      timers.forEach(clearTimeout); timers = [];
      score = 0; lives = [5,3,2][(window.GLEVEL?GLEVEL():1)]; lock = false;
      if (box) newChain();
    },
    stop: function () {}, resume: function () {},
    kill: function () { timers.forEach(clearTimeout); timers = []; }
  };
})();
