/* gtetris — 由 index.html 拆出，懶載入 */
GAMES.gtetris = (function () {
  var COLS = 10, ROWS = 20;
  var SHAPES = [
    [[1, 1, 1, 1]],
    [[1, 1], [1, 1]],
    [[0, 1, 0], [1, 1, 1]],
    [[0, 1, 1], [1, 1, 0]],
    [[1, 1, 0], [0, 1, 1]],
    [[1, 0, 0], [1, 1, 1]],
    [[0, 0, 1], [1, 1, 1]]
  ];
  var HUE = [190, 45, 265, 125, 0, 220, 25];
  var grid, cur, nxt, bag, score, lines, level, dead, run, timer, cv, ctx;
  function drawBag() {
    if (!bag.length) {
      bag = [0, 1, 2, 3, 4, 5, 6];
      for (var i = bag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1)), t = bag[i]; bag[i] = bag[j]; bag[j] = t;
      }
    }
    return bag.pop();
  }
  function hit(shape, x, y) {
    for (var r = 0; r < shape.length; r++) for (var c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      var gx = x + c, gy = y + r;
      if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
      if (gy >= 0 && grid[gy][gx] >= 0) return true;
    }
    return false;
  }
  function spawn() {
    cur = { k: nxt, shape: SHAPES[nxt], x: 0, y: 0 };
    cur.x = Math.floor((COLS - cur.shape[0].length) / 2);
    nxt = drawBag();
    if (hit(cur.shape, cur.x, cur.y)) {
      cur.y = -1;
      if (hit(cur.shape, cur.x, cur.y)) { over(); return; }
    }
  }
  function speed() { return Math.max(80, [880,720,560][(window.GLEVEL?GLEVEL():1)] - (level - 1) * 65); }
  function arm() {
    clearInterval(timer); timer = 0;
    if (run && !dead) timer = setInterval(tick, speed());
  }
  function tick() {
    if (!cur || dead) return;
    if (!hit(cur.shape, cur.x, cur.y + 1)) { cur.y++; paint(); }
    else lock();
  }
  function lock() {
    var r, c;
    for (r = 0; r < cur.shape.length; r++) for (c = 0; c < cur.shape[r].length; c++) {
      if (!cur.shape[r][c]) continue;
      var gy = cur.y + r, gx = cur.x + c;
      if (gy < 0) { over(); return; }
      grid[gy][gx] = cur.k;
    }
    var cleared = 0;
    for (r = ROWS - 1; r >= 0; r--) {
      var full = true;
      for (c = 0; c < COLS; c++) if (grid[r][c] < 0) { full = false; break; }
      if (full) {
        grid.splice(r, 1);
        var row = []; for (c = 0; c < COLS; c++) row.push(-1);
        grid.unshift(row);
        cleared++; r++;
      }
    }
    if (!cleared) sfx('place');
    if (cleared) {
      score += [0, 100, 300, 500, 800][cleared] * level;
      lines += cleared;
      var nl = 1 + Math.floor(lines / 10);
      if (cleared === 4) { bd('tet'); gMsg('Tetris！一次消四行', 'win'); }
      else if (nl > level) { sfx('level'); gMsg('升到等級 ' + nl, 'win'); }
      else { sfx('clear'); gMsg('消了 ' + cleared + ' 行', 'win'); }
      level = nl;
    }
    spawn();
    arm();
    paint();
  }
  function over() {
    dead = true; run = false;
    clearInterval(timer); timer = 0;
    gBest('gtetris', score);
    paint();
    gMsg('堆滿了，' + score + ' 分', 'lose');
  }
  function move(dx) {
    if (!cur || dead) return;
    if (!hit(cur.shape, cur.x + dx, cur.y)) { cur.x += dx; sfx('move'); paint(); }
  }
  function rotate() {
    if (!cur || dead) return;
    var s = cur.shape, h = s.length, w = s[0].length, out = [], r, c;
    for (c = 0; c < w; c++) { var row = []; for (r = h - 1; r >= 0; r--) row.push(s[r][c]); out.push(row); }
    var kicks = [0, -1, 1, -2, 2];
    for (var i = 0; i < kicks.length; i++) {
      if (!hit(out, cur.x + kicks[i], cur.y)) {
        cur.shape = out; cur.x += kicks[i]; sfx('rotate'); paint(); return;
      }
    }
  }
  function soft() {
    if (!cur || dead) return;
    if (!hit(cur.shape, cur.x, cur.y + 1)) { cur.y++; score += 1; paint(); }
    else lock();
  }
  function hard() {
    if (!cur || dead) return;
    var d = 0;
    while (!hit(cur.shape, cur.x, cur.y + 1)) { cur.y++; d++; }
    score += d * 2;
    sfx('drop');
    buzz(15);
    lock();
  }
  function cell(x, y, size, k, ghost) {
    var lt = cssVar('--tlt') || '72%';
    ctx.beginPath();
    var r = Math.max(2, size * 0.16);
    if (ctx.roundRect) ctx.roundRect(x + 1, y + 1, size - 2, size - 2, r);
    else ctx.rect(x + 1, y + 1, size - 2, size - 2);
    if (ghost) {
      ctx.strokeStyle = 'hsl(' + HUE[k] + ',58%,' + lt + ')';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'hsl(' + HUE[k] + ',58%,' + lt + ')';
      ctx.fill();
    }
  }
  function paint() {
    if (!ctx || !cv.width) return;
    var W = cv.width, unit = W / 15, wellW = unit * COLS;
    ctx.clearRect(0, 0, W, cv.height);
    ctx.fillStyle = cssVar('--field') || '#fff';
    ctx.fillRect(0, 0, wellW, cv.height);
    var r, c;
    ctx.strokeStyle = cssVar('--rule') || '#ddd';
    ctx.lineWidth = 1;
    for (c = 1; c < COLS; c++) { ctx.beginPath(); ctx.moveTo(c * unit, 0); ctx.lineTo(c * unit, cv.height); ctx.stroke(); }
    for (r = 1; r < ROWS; r++) { ctx.beginPath(); ctx.moveTo(0, r * unit); ctx.lineTo(wellW, r * unit); ctx.stroke(); }
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++)
      if (grid[r][c] >= 0) cell(c * unit, r * unit, unit, grid[r][c], false);
    if (cur && !dead) {
      var gy = cur.y;
      while (!hit(cur.shape, cur.x, gy + 1)) gy++;
      for (r = 0; r < cur.shape.length; r++) for (c = 0; c < cur.shape[r].length; c++) {
        if (!cur.shape[r][c]) continue;
        if (gy !== cur.y && gy + r >= 0) cell((cur.x + c) * unit, (gy + r) * unit, unit, cur.k, true);
        if (cur.y + r >= 0) cell((cur.x + c) * unit, (cur.y + r) * unit, unit, cur.k, false);
      }
    }
    var sx = wellW + unit * 0.5;
    ctx.fillStyle = cssVar('--muted') || '#666';
    ctx.font = '600 ' + Math.round(unit * 0.52) + 'px ' + (cssVar('--ui') || 'sans-serif');
    ctx.fillText('下一個', sx, unit * 0.9);
    var ns = SHAPES[nxt], nsize = unit * 0.82;
    var nx = sx + (unit * 4 - ns[0].length * nsize) / 2;
    for (r = 0; r < ns.length; r++) for (c = 0; c < ns[r].length; c++)
      if (ns[r][c]) cell(nx + c * nsize, unit * 1.3 + r * nsize, nsize, nxt, false);
    ctx.fillStyle = cssVar('--muted') || '#666';
    ctx.fillText('等級', sx, unit * 4.4);
    ctx.fillStyle = cssVar('--ink') || '#111';
    ctx.font = '700 ' + Math.round(unit * 0.95) + 'px ' + (cssVar('--mono') || 'monospace');
    ctx.fillText(String(level), sx, unit * 5.5);
    if (score > GAME.best.gtetris) gBest('gtetris', score);
    gStats([['分數', String(score)], ['行數', String(lines)], ['最高', String(GAME.best.gtetris)]]);
  }
  function fit() {
    if (!cv) return;
    var w = Math.round(GB.clientWidth || 320), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(cv.width * ROWS / 15);
    cv.style.height = Math.round(w * ROWS / 15) + 'px';
    paint();
  }
  function padBtn(label, fn, aria) {
    var b = el('button', '', null);
    b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', aria);
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); fn(); });
    return b;
  }
  return {
    hint: '方向鍵或滑動移動，↑ 或點一下畫面旋轉，空白鍵直接落下。湊滿一整行就會消除，等級越高掉得越快。',
    mount: function () {
      GB.classList.add('tet');
      cv = el('canvas', 'btet', GB);
      ctx = cv.getContext('2d');
      onSwipe(cv, this.dir);
      cv.addEventListener('click', function () { rotate(); });
      var pad = el('div', 'tpad', GB);
      pad.appendChild(padBtn('◀', function () { move(-1); }, '左移'));
      pad.appendChild(padBtn('▶', function () { move(1); }, '右移'));
      pad.appendChild(padBtn('⟳', rotate, '旋轉'));
      pad.appendChild(padBtn('▼', soft, '加速下落'));
      pad.appendChild(padBtn('⤓', hard, '直接落下'));
      window.addEventListener('resize', fit);
    },
    reset: function () {
      grid = [];
      for (var r = 0; r < ROWS; r++) { var row = []; for (var c = 0; c < COLS; c++) row.push(-1); grid.push(row); }
      bag = []; score = 0; lines = 0; level = 1; dead = false; run = true;
      nxt = drawBag();
      spawn();
      fit();
      arm();
      gMsg('');
    },
    dir: function (d) {
      if (dead || !cv) return;
      if (!run) { run = true; arm(); gMsg(''); }
      if (d === 3) move(-1); else if (d === 1) move(1);
      else if (d === 2) soft(); else if (d === 0) rotate();
    },
    swing: function () { if (!dead && cv) hard(); },
    stop: function () {
      if (run && !dead) { run = false; clearInterval(timer); timer = 0; gMsg('已暫停，按方向鍵繼續'); }
    },
    resume: function () { if (!dead && cv && !run) { run = true; arm(); gMsg(''); } },
    kill: function () {
      clearInterval(timer); timer = 0; run = false;
      window.removeEventListener('resize', fit);
      GB.classList.remove('tet');
    }
  };
})();
