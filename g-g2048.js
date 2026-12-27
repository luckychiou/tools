/* g2048 — 由 index.html 拆出，懶載入 */
GAMES.g2048 = (function () {
  var N = 4, g, score, dead, won, root, fresh = [];
  function hue(v) { return Math.max(0, 150 - (Math.round(Math.log(v) / Math.LN2) - 1) * 15); }
  function add() {
    var e = [], i;
    for (i = 0; i < N * N; i++) if (!g[i]) e.push(i);
    if (!e.length) return;
    var k = e[Math.floor(Math.random() * e.length)];
    g[k] = Math.random() < [0.95,0.9,0.8][(window.GLEVEL?GLEVEL():1)] ? 2 : 4;
    fresh.push(k);
  }
  function draw() {
    for (var i = 0; i < N * N; i++) {
      var c = root.children[i], v = g[i];
      c.textContent = v ? String(v) : '';
      c.className = 'tl' + (v ? ' on' : '') + (v >= 1024 ? ' sm' : v >= 128 ? ' md' : '') +
        (fresh.indexOf(i) >= 0 ? ' pop' : '');
      if (v) c.style.setProperty('--h', String(hue(v))); else c.style.removeProperty('--h');
    }
    fresh = [];
    if (score > GAME.best.g2048) gBest('g2048', score);
    gStats([['分數', String(score)], ['最高', String(GAME.best.g2048)]]);
  }
  function move(dir) {
    var moved = false, gained = 0, k, j, a, b;
    for (k = 0; k < N; k++) {
      var idx = [];
      for (j = 0; j < N; j++) {
        var r, c;
        if (dir === 3) { r = k; c = j; } else if (dir === 1) { r = k; c = N - 1 - j; }
        else if (dir === 0) { r = j; c = k; } else { r = N - 1 - j; c = k; }
        idx.push(r * N + c);
      }
      var vals = [];
      for (j = 0; j < N; j++) if (g[idx[j]]) vals.push(g[idx[j]]);
      var out = [];
      for (a = 0; a < vals.length; a++) {
        if (a + 1 < vals.length && vals[a] === vals[a + 1]) {
          out.push(vals[a] * 2); gained += vals[a] * 2; a++;
        } else out.push(vals[a]);
      }
      while (out.length < N) out.push(0);
      for (b = 0; b < N; b++) {
        if (g[idx[b]] !== out[b]) { moved = true; if (out[b] > (g[idx[b]] || 0)) fresh.push(idx[b]); }
        g[idx[b]] = out[b];
      }
    }
    if (moved) { score += gained; add(); }
    return moved;
  }
  function stuck() {
    for (var i = 0; i < N * N; i++) {
      if (!g[i]) return false;
      var r = Math.floor(i / N), c = i % N;
      if (c + 1 < N && g[i] === g[i + 1]) return false;
      if (r + 1 < N && g[i] === g[i + N]) return false;
    }
    return true;
  }
  return {
    hint: '滑動螢幕或按方向鍵移動，碰到相同數字會合併，目標是湊出 2048。',
    mount: function () {
      root = el('div', 'b2048', GB);
      for (var i = 0; i < N * N; i++) el('div', 'tl', root);
      onSwipe(root, this.dir);
    },
    reset: function () {
      g = []; for (var i = 0; i < N * N; i++) g.push(0);
      score = 0; dead = false; won = false; fresh = [];
      add(); add(); draw(); gMsg('');
    },
    dir: function (d) {
      if (dead || !root) return;
      var before = score;
      if (!move(d)) { sfx('tap'); return; }
      sfx(score > before ? 'merge' : 'move');
      var hit2048 = false, i;
      for (i = 0; i < N * N; i++) if (g[i] >= 2048) hit2048 = true;
      draw();
      if (hit2048 && !won) { won = true; gMsg('湊到 2048 了，可以繼續玩', 'win'); bd('g2048'); burst(46); }
      if (stuck()) {
        dead = true;
        gBest('g2048', score);
        draw();
        gMsg('沒有空格了，' + score + ' 分', 'lose');
      }
    }
  };
})();
