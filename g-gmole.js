/* gmole — 由 index.html 拆出，懶載入 */
GAMES.gmole = (function () {
  var N = 9, SECS = 30, root, st, score, left, combo, tick, nextAt, over, elapsed;
  function empty() { return { kind: 0, until: 0 }; }
  function draw() {
    for (var i = 0; i < N; i++) {
      var m = root.children[i].firstChild, s = st[i];
      m.className = 'mole' + (s.kind ? ' up' : '') + (s.kind === 2 ? ' bomb' : '') + (s.hit ? ' hit' : '');
    }
    var mult = 1 + Math.min(2, Math.floor(combo / 5));
    if (score > GAME.best.gmole) gBest('gmole', score);
    gStats([['分數', String(score)], ['剩餘', Math.ceil(left) + ' 秒'],
      ['最高', String(GAME.best.gmole)]]);
    if (!over) gMsg(combo >= 3 ? '連擊 ×' + combo + '（' + mult + ' 倍分）' : '');
  }
  function step() {
    var dt = 0.1, i;
    left -= dt; elapsed += dt;
    var prog = Math.min(1, elapsed / SECS);
    for (i = 0; i < N; i++) {
      if (st[i].kind) { st[i].until -= dt; if (st[i].until <= 0) st[i] = empty(); }
    }
    nextAt -= dt;
    if (nextAt <= 0) {
      var free = [];
      for (i = 0; i < N; i++) if (!st[i].kind) free.push(i);
      if (free.length) {
        var k = free[Math.floor(Math.random() * free.length)];
        st[k] = { kind: Math.random() < 0.8 ? 1 : 2, until: 0.95 - 0.43 * prog, hit: false };
      }
      nextAt = 0.72 - 0.4 * prog;
    }
    if (left <= 0) {
      left = 0; over = true;
      clearInterval(tick); tick = 0;
      for (i = 0; i < N; i++) st[i] = empty();
      gBest('gmole', score);
      draw();
      gMsg('時間到，' + score + ' 分', 'lose');
      if (score >= 200) bd('mole');
      return;
    }
    draw();
  }
  function run() { if (!tick && !over) tick = setInterval(step, 100); }
  function hit(i) {
    if (over) return;
    run();
    var s = st[i];
    if (s.kind === 1) {
      sfx('hit'); buzz(10);
      combo++;
      score += 10 * (1 + Math.min(2, Math.floor(combo / 5)));
      st[i] = { kind: 1, until: 0.12, hit: true };
    } else if (s.kind === 2) {
      sfx('boom'); buzz([30, 50, 30]);
      combo = 0; score = Math.max(0, score - 20);
      st[i] = empty();
      gMsg('打到炸彈，−20', 'lose');
      draw();
      return;
    } else { combo = 0; sfx('tap'); }
    draw();
  }
  return {
    hint: '地鼠冒出來就點它，連續打中有加成。深色的是炸彈，打到倒扣 20 分。限時 30 秒。',
    mount: function () {
      root = el('div', 'bmole', GB);
      for (var i = 0; i < N; i++) {
        var b = el('button', 'hole', root);
        b.type = 'button';
        b.setAttribute('data-i', String(i));
        el('span', 'mole', b);
      }
      root.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.hole') : null;
        if (b) hit(Number(b.getAttribute('data-i')));
      });
    },
    reset: function () {
      st = []; for (var i = 0; i < N; i++) st.push(empty());
      score = 0; left = [40,30,25][(window.GLEVEL?GLEVEL():1)]; combo = 0; over = false; elapsed = 0; nextAt = 0.4;
      clearInterval(tick); tick = 0;
      draw();
      gMsg('點任一格開始');
    },
    stop: function () { if (tick) { clearInterval(tick); tick = 0; if (!over) gMsg('已暫停，點一下繼續'); } },
    kill: function () { clearInterval(tick); tick = 0; }
  };
})();
