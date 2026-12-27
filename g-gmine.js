/* gmine — 由 index.html 拆出，懶載入 */
GAMES.gmine = (function () {
  var N = 9, MINES = [7,10,14][(window.GLEVEL?GLEVEL():1)], mine, open, flag, root, started, dead, won, secs, timer, flagMode, press, peek = -1;
  function around(i, fn) {
    var r = Math.floor(i / N), c = i % N;
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      var nr = r + dr, nc = c + dc;
      if (nr >= 0 && nc >= 0 && nr < N && nc < N) fn(nr * N + nc);
    }
  }
  function count(i) { var n = 0; around(i, function (j) { if (mine[j]) n++; }); return n; }
  function isAround(a, b) {
    var r = Math.abs(Math.floor(a / N) - Math.floor(b / N)), c = Math.abs((a % N) - (b % N));
    return r <= 1 && c <= 1 && a !== b;
  }
  function setPeek(i) { if (peek !== i) { peek = i; draw(); } }
  function plant(safe) {
    var pool = [], i;
    for (i = 0; i < N * N; i++) if (i !== safe) pool.push(i);
    around(safe, function (j) { var k = pool.indexOf(j); if (k >= 0) pool.splice(k, 1); });
    for (i = 0; i < MINES && pool.length; i++) {
      var k = Math.floor(Math.random() * pool.length);
      mine[pool[k]] = 1; pool.splice(k, 1);
    }
  }
  function stats() {
    var f = 0, i;
    for (i = 0; i < N * N; i++) if (flag[i]) f++;
    gStats([['地雷', String(MINES - f)], ['時間', secs + ' 秒'],
      ['最快', GAME.best.gmine ? GAME.best.gmine + ' 秒' : '—']]);
  }
  function draw() {
    for (var i = 0; i < N * N; i++) {
      var b = root.children[i], t = '', cls = 'mc';
      if (open[i]) {
        cls += ' op';
        if (mine[i]) { t = '✸'; cls += ' bomb'; }
        else { var n = count(i); if (n) { t = String(n); cls += ' n' + n; } }
      } else if (peek >= 0 && mine[i] && isAround(peek, i)) { t = '✸'; cls += ' peek'; }
      else if (flag[i]) { t = '▲'; cls += ' fl'; }
      if (peek >= 0 && !open[i] && !mine[i] && isAround(peek, i)) cls += ' peekSafe';
      b.textContent = t;
      b.className = cls;
    }
    stats();
  }
  function tick() { if (!dead && !won && started) { secs++; stats(); } }
  function begin() {
    if (timer) return;
    timer = setInterval(tick, 1000);
  }
  function halt() { clearInterval(timer); timer = 0; }
  function flood(i) {
    var q = [i];
    while (q.length) {
      var k = q.pop();
      if (open[k] || flag[k]) continue;
      open[k] = 1;
      if (!count(k)) around(k, function (j) { if (!open[j] && !mine[j]) q.push(j); });
    }
  }
  function check() {
    var left = 0, i;
    for (i = 0; i < N * N; i++) if (!mine[i] && !open[i]) left++;
    if (left) return;
    won = true; halt();
    var t = Math.max(1, secs), rec = gBest('gmine', t, true);
    for (i = 0; i < N * N; i++) if (mine[i]) flag[i] = 1;
    draw();
    gMsg('全部清完，' + t + ' 秒' + (rec ? '，新紀錄' : ''), 'win');
    bd('mine'); burst(40);
  }
  function tap(i, asFlag) {
    if (dead || won) return;
    if (asFlag) {
      if (open[i]) return;
      flag[i] = flag[i] ? 0 : 1;
      sfx('flag');
      draw();
      return;
    }
    if (flag[i] || open[i]) return;
    if (!started) { started = true; plant(i); begin(); }
    if (mine[i]) {
      dead = true; halt();
      sfx('boom'); buzz([40, 60, 80]);
      for (var k = 0; k < N * N; k++) if (mine[k]) open[k] = 1;
      draw();
      gMsg('踩到地雷了', 'lose');
      return;
    }
    flood(i);
    sfx('pop');
    draw();
    check();
  }
  return {
    hint: '點格子開啟，數字是周圍的地雷數。長按格子，或先按「插旗」再點，可以標記地雷。按著已開啟的數字不放，可以偷看周圍哪幾格是地雷，放開就藏回去。',
    mount: function () {
      root = el('div', 'bmine', GB);
      for (var i = 0; i < N * N; i++) {
        var b = el('button', 'mc', root);
        b.type = 'button';
        b.setAttribute('data-i', String(i));
      }
      root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      root.addEventListener('pointerdown', function (e) {
        var b = e.target.closest ? e.target.closest('.mc') : null;
        if (!b) return;
        var i = Number(b.getAttribute('data-i'));
        if (open[i] && count(i) > 0 && !dead && !won) { press = { i: i, long: true, peek: true }; setPeek(i); return; }
        press = { i: i, long: false };
        press.t = setTimeout(function () {
          if (press && press.i === i) { press.long = true; tap(i, true); }
        }, 450);
      });
      root.addEventListener('pointerup', function (e) {
        if (!press) return;
        clearTimeout(press.t);
        if (press.peek) { press = null; setPeek(-1); return; }
        var b = e.target.closest ? e.target.closest('.mc') : null;
        var long = press.long, i = press.i;
        press = null;
        if (!b || long) return;
        if (Number(b.getAttribute('data-i')) !== i) return;
        tap(i, flagMode || e.button === 2);
      });
      root.addEventListener('pointercancel', function () { if (press) { clearTimeout(press.t); press = null; } setPeek(-1); });
      root.addEventListener('pointerleave', function () { if (press) { clearTimeout(press.t); press = null; } setPeek(-1); });
    },
    reset: function () {
      MINES = [7,10,14][(window.GLEVEL?GLEVEL():1)]; mine = []; open = []; flag = [];
      for (var i = 0; i < N * N; i++) { mine.push(0); open.push(0); flag.push(0); }
      started = false; dead = false; won = false; secs = 0; press = null; peek = -1;
      halt(); draw(); gMsg('');
    },
    flagBtn: true,
    setFlag: function (v) { flagMode = v; },
    stop: halt,
    resume: function () { if (started && !dead && !won) begin(); },
    kill: halt
  };
})();
