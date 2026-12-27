/* gwpop — 由 index.html 拆出，懶載入 */
GAMES.gwpop = (function () {
  var grid = null, timers = [];
  var N = 6, cells = [], types = [], sel = -1, lock = false;
  var score = 0, moves = 20;
  function stats() { gStats([['分數', String(score)], ['剩餘步數', String(moves)], ['單字種類', String(types.length)]]); }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function rndType() { return types[Math.floor(Math.random() * types.length)]; }
  function findMatches() {
    var hit = {}, x, y, i;
    for (y = 0; y < N; y++) for (x = 0; x < N - 2; x++) {
      i = y * N + x;
      if (cells[i] >= 0 && cells[i] === cells[i + 1] && cells[i] === cells[i + 2])
        hit[i] = hit[i + 1] = hit[i + 2] = 1;
    }
    for (x = 0; x < N; x++) for (y = 0; y < N - 2; y++) {
      i = y * N + x;
      if (cells[i] >= 0 && cells[i] === cells[i + N] && cells[i] === cells[i + 2 * N])
        hit[i] = hit[i + N] = hit[i + 2 * N] = 1;
    }
    return Object.keys(hit).map(Number);
  }
  function draw() {
    grid.innerHTML = '';
    cells.forEach(function (t, i) {
      var b = el('button', 'ew-pop ew-c' + (types.indexOf(t) % 6) + (i === sel ? ' sel' : ''), grid);
      b.type = 'button';
      b.textContent = t >= 0 ? WORDS[t][0] : '';
      b.addEventListener('click', function () { tap(i); });
    });
    stats();
  }
  function tap(i) {
    if (lock || moves <= 0) return;
    if (sel < 0) { sel = i; sfx('tap'); draw(); return; }
    if (sel === i) { sel = -1; draw(); return; }
    var dx = Math.abs((sel % N) - (i % N)), dy = Math.abs(Math.floor(sel / N) - Math.floor(i / N));
    if (dx + dy !== 1) { sel = i; sfx('tap'); draw(); return; }
    var a = sel; sel = -1;
    swap(a, i);
    if (!findMatches().length) {
      lock = true; draw(); sfx('bad');
      later(function () { swap(a, i); lock = false; draw(); }, 280);
      return;
    }
    moves--; lock = true; draw();
    later(resolve, 200);
  }
  function swap(a, b) { var t = cells[a]; cells[a] = cells[b]; cells[b] = t; }
  function resolve() {
    var hit = findMatches();
    if (!hit.length) {
      lock = false; draw();
      if (moves <= 0) finish();
      return;
    }
    var seen = {};
    hit.forEach(function (i) {
      if (!seen[cells[i]]) {
        seen[cells[i]] = 1;
        speak(WORDS[cells[i]][0]);
        grade(cells[i], true);
        gMsg('消除 ' + WORDS[cells[i]][0] + ' = ' + WORDS[cells[i]][2]);
      }
      cells[i] = -1;
    });
    save();
    score += hit.length * 30;
    sfx('good'); buzz(20);
    draw();
    later(function () {
      for (var x = 0; x < N; x++) {
        var col = [];
        for (var y = N - 1; y >= 0; y--) if (cells[y * N + x] >= 0) col.push(cells[y * N + x]);
        for (var y2 = N - 1; y2 >= 0; y2--) cells[y2 * N + x] = col.length ? col.shift() : rndType();
      }
      draw();
      later(resolve, 220);
    }, 220);
  }
  function finish() {
    gBest('gwpop', score);
    if (score >= 800) bd('wpop');
    gMsg('步數用完！分數 ' + score + '，按「新遊戲」再來', 'win');
  }
  function deal() {
    types = ewPick([4,5,6][(window.GLEVEL?GLEVEL():1)], 7);
    do {
      cells = [];
      for (var i = 0; i < N * N; i++) cells.push(rndType());
    } while (findMatches().length);
    sel = -1; lock = false;
    draw();
  }
  return {
    hint: '單字消消樂：點兩個相鄰方塊交換，湊滿三個相同英文單字就消除並唸出發音。20 步內盡量拿高分，消除的單字會記進複習排程。',
    mount: function () { grid = el('div', 'ew-popgrid', GB); },
    reset: function () {
      timers.forEach(clearTimeout); timers = [];
      score = 0; moves = [26,20,15][(window.GLEVEL?GLEVEL():1)];
      if (grid) deal();
      gMsg('交換相鄰單字，湊三個相同就消除');
    },
    stop: function () {}, resume: function () {},
    kill: function () { timers.forEach(clearTimeout); timers = []; }
  };
})();
