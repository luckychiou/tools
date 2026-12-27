/* gwmatch — 由 index.html 拆出，懶載入 */
GAMES.gwmatch = (function () {
  var grid = null, cards = [], open = [], lock = false, timers = [];
  var score = 0, round = 1, moves = 0, matched = 0, graded = {};
  function stats() { gStats([['分數', String(score)], ['回合', String(round)], ['步數', String(moves)]]); }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function deal() {
    open = []; lock = false; matched = 0; graded = {};
    var idx = ewPick([4,6,8][(window.GLEVEL?GLEVEL():1)], 9), deck = [];
    idx.forEach(function (i) {
      deck.push({ i: i, kind: 'en' }); deck.push({ i: i, kind: 'zh' });
    });
    ewShuffle(deck);
    grid.innerHTML = ''; cards = [];
    deck.forEach(function (c, n) {
      var b = el('button', 'ew-card ew-c' + (n % 6), grid);
      b.type = 'button'; b.textContent = '？';
      b.setAttribute('aria-label', '翻牌');
      var card = { i: c.i, kind: c.kind, el: b, up: false, done: false };
      b.addEventListener('click', function () { flip(card); });
      cards.push(card);
    });
    stats();
    gMsg('翻開兩張牌，把英文和中文意思配成一對（共 6 對）');
  }
  function flip(card) {
    if (lock || card.up || card.done) return;
    card.up = true;
    card.el.classList.add('up');
    card.el.textContent = card.kind === 'en' ? WORDS[card.i][0] : WORDS[card.i][2];
    sfx('tap');
    open.push(card);
    if (open.length < 2) return;
    moves++; stats();
    var a = open[0], b = open[1];
    if (a.i === b.i && a.kind !== b.kind) {
      a.done = b.done = true; open = []; matched++;
      a.el.classList.add('done'); b.el.classList.add('done');
      score += 100; sfx('good'); buzz(20);
      speak(WORDS[a.i][0]);
      if (!graded[a.i]) { graded[a.i] = 1; grade(a.i, true); save(); }
      stats();
      if (matched >= 6) {
        score += Math.max(0, 200 - moves * 10);
        gBest('gwmatch', score);
        if (round >= 3) bd('wmatch');
        gMsg('第 ' + round + ' 回合完成！分數 ' + score + '，下一回合…', 'win');
        round++; moves = 0;
        later(deal, 1600);
      } else gMsg('配對成功：' + WORDS[a.i][0] + ' = ' + WORDS[a.i][2]);
    } else {
      lock = true; sfx('bad');
      [a, b].forEach(function (c) {
        if (!graded[c.i]) { graded[c.i] = 1; grade(c.i, false); }
      });
      save();
      later(function () {
        [a, b].forEach(function (c) {
          c.up = false; c.el.classList.remove('up'); c.el.textContent = '？';
        });
        open = []; lock = false;
      }, 900);
    }
  }
  return {
    hint: '翻牌配對：把英文單字和它的中文意思配成一對，共 6 對。配對成功會唸出發音，也會記進單字複習排程。',
    mount: function () { grid = el('div', 'ew-grid', GB); },
    reset: function () {
      timers.forEach(clearTimeout); timers = [];
      score = 0; round = 1; moves = 0;
      if (grid) deal();
    },
    stop: function () {}, resume: function () {},
    kill: function () { timers.forEach(clearTimeout); timers = []; }
  };
})();
