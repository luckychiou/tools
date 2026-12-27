/* gpac — 由 index.html 拆出，懶載入 */
GAMES.gpac = (function () {
  var COLS = 19, ROWS = 22, DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  var MAZE = [
    '###################',
    '#........#........#',
    '#.##.###.#.###.##.#',
    '#o##.###.#.###.##o#',
    '#.................#',
    '#.##.#.#####.#.##.#',
    '#....#...#...#....#',
    '####.###.#.###.####',
    '####.#.......#.####',
    '####.#..#-#..#.####',
    '####...#GGG#...####',
    '####.#.#####.#.####',
    '####.#.......#.####',
    '####.#.#####.#.####',
    '#........#........#',
    '#.##.###.#.###.##.#',
    '#o.#.....P.....#.o#',
    '##.#.#.#####.#.#.##',
    '#....#...#...#....#',
    '#.######.#.######.#',
    '#.................#',
    '###################'
  ];
  var GHOSTS = [
    { name: 'Blinky', color: '#FF3B30', corner: [17, 1], delay: 0 },
    { name: 'Pinky', color: '#FF9DE2', corner: [1, 1], delay: 1.5 },
    { name: 'Inky', color: '#00D5E8', corner: [17, 20], delay: 4 },
    { name: 'Clyde', color: '#FFB347', corner: [1, 20], delay: 7 }
  ];
  var FRUITS = ['🍒', '🍓', '🍊', '🍎', '🍈', '🍇'];
  var cv = null, ctx = null, raf = 0, lastT = 0, active = false, paused = false;
  var dots = {}, dotsLeft = 0, dotsEaten = 0, pac = null, ghosts = [];
  var stage = 1, score = 0, lives = 3, extraGiven = false, state = 'ready', stateT = 0;
  var mode = 'scatter', modeT = 0, modeIdx = 0, frightT = 0, chain = 0, fruit = null, animT = 0;
  var MODES = [['scatter', 7], ['chase', 20], ['scatter', 7], ['chase', 20],
               ['scatter', 5], ['chase', 20], ['scatter', 5], ['chase', 9999]];

  function tile(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
    return MAZE[y].charAt(x);
  }
  function stats() {
    gStats([['分數', String(score)], ['關卡', '第 ' + stage + ' 關'], ['生命', '♥×' + Math.max(0, lives)]]);
  }
  function resetPositions() {
    pac = { x: 9.5, y: 16.5, dir: 3, want: 3, speed: 3.3 + Math.min(0.6, stage * 0.07) };
    var starts = [[9.5, 8.5], [9.5, 10.5], [8.5, 10.5], [10.5, 10.5]];
    ghosts = GHOSTS.map(function (g, i) {
      return { x: starts[i][0], y: starts[i][1], dir: i % 2 ? 1 : 3, name: g.name,
        color: g.color, corner: g.corner, delay: g.delay, mode: i === 0 ? 'out' : 'house',
        speed: [2.6,3.0,3.5][(window.GLEVEL?GLEVEL():1)] + Math.min(0.7, stage * 0.08) };
    });
    modeIdx = 0; mode = 'scatter'; modeT = MODES[0][1];
    frightT = 0; chain = 0; fruit = null;
  }
  function loadStage() {
    dots = {}; dotsLeft = 0; dotsEaten = 0;
    for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
      var c = tile(x, y);
      if (c === '.' || c === 'o') { dots[x + ',' + y] = c; dotsLeft++; }
    }
    resetPositions();
    state = 'ready'; stateT = 0;
    stats();
    gMsg('第 ' + stage + ' 關：吃完所有豆子，避開四隻鬼。按方向或滑動開始');
  }
  function walkable(x, y, ghost) {
    var c = tile(x, y);
    if (c === '#') return false;
    if (c === '-') return !!ghost;
    if (c === 'G') return !!ghost;
    return true;
  }
  // 沿格線移動：到格中心才轉向
  function moveEnt(e, dt, decide, isGhost) {
    var remain = e.speed * dt, guard = 0;
    while (remain > 0 && guard++ < 8) {
      var cx = Math.floor(e.x) + 0.5, cy = Math.floor(e.y) + 0.5;
      var atCenter = Math.abs(e.x - cx) < 0.001 && Math.abs(e.y - cy) < 0.001;
      if (atCenter) {
        var nd = decide(e, Math.floor(e.x), Math.floor(e.y));
        if (nd >= 0) e.dir = nd;
        var d0 = DIRS[e.dir];
        if (!walkable(Math.floor(e.x) + d0[0], Math.floor(e.y) + d0[1], isGhost)) return;
      }
      var d = DIRS[e.dir];
      var distToCenter;
      if (d[0] > 0) distToCenter = (Math.floor(e.x - 0.5) + 1.5) - e.x;
      else if (d[0] < 0) distToCenter = e.x - (Math.ceil(e.x - 0.5) - 0.5);
      else if (d[1] > 0) distToCenter = (Math.floor(e.y - 0.5) + 1.5) - e.y;
      else distToCenter = e.y - (Math.ceil(e.y - 0.5) - 0.5);
      var step = Math.min(remain, distToCenter);
      e.x += d[0] * step; e.y += d[1] * step;
      // 吸附浮點誤差
      if (Math.abs(e.x - Math.round(e.x - 0.5) - 0.5) < 0.001) e.x = Math.round(e.x - 0.5) + 0.5;
      if (Math.abs(e.y - Math.round(e.y - 0.5) - 0.5) < 0.001) e.y = Math.round(e.y - 0.5) + 0.5;
      remain -= step;
      if (step < distToCenter) break;
    }
  }
  function pacDecide(e, tx, ty) {
    var w = DIRS[e.want];
    if (walkable(tx + w[0], ty + w[1], false)) return e.want;
    var d = DIRS[e.dir];
    if (walkable(tx + d[0], ty + d[1], false)) return e.dir;
    return -1;
  }
  function ghostTarget(g) {
    if (g.mode === 'eyes') return [9, 8];
    if (frightT > 0) return null;
    if (mode === 'scatter') return g.corner;
    var px = Math.floor(pac.x), py = Math.floor(pac.y), pd = DIRS[pac.dir];
    if (g.name === 'Blinky') return [px, py];
    if (g.name === 'Pinky') return [px + pd[0] * 4, py + pd[1] * 4];
    if (g.name === 'Inky') {
      var ax = px + pd[0] * 2, ay = py + pd[1] * 2, b = ghosts[0];
      return [ax * 2 - Math.floor(b.x), ay * 2 - Math.floor(b.y)];
    }
    var dx = g.x - pac.x, dy = g.y - pac.y;
    return (dx * dx + dy * dy > 64) ? [px, py] : g.corner;
  }
  function ghostDecide(g, tx, ty) {
    var opts = [];
    for (var d = 0; d < 4; d++) {
      if (d === (g.dir + 2) % 4) continue;
      if (walkable(tx + DIRS[d][0], ty + DIRS[d][1], g.mode === 'eyes' || g.mode === 'leaving')) opts.push(d);
    }
    if (!opts.length) return (g.dir + 2) % 4;
    if (g.mode === 'leaving') {
      // 朝門口 (9,9) 走：先移到中央列再往上
      if (tx < 9 && opts.indexOf(1) >= 0) return 1;
      if (tx > 9 && opts.indexOf(3) >= 0) return 3;
      if (opts.indexOf(0) >= 0) return 0;
      return opts[0];
    }
    var target = ghostTarget(g);
    if (!target) return opts[Math.floor(Math.random() * opts.length)];
    var best = opts[0], bestDist = 1e9;
    opts.forEach(function (d) {
      var nx = tx + DIRS[d][0] - target[0], ny = ty + DIRS[d][1] - target[1];
      var dist = nx * nx + ny * ny;
      if (dist < bestDist) { bestDist = dist; best = d; }
    });
    return best;
  }
  function addScore(n) {
    score += n;
    if (!extraGiven && score >= 10000) {
      extraGiven = true; lives++;
      toast('♥ 10000 分獎勵一條命'); sfx('level');
    }
    stats();
  }
  function eatAtPac() {
    var tx = Math.floor(pac.x), ty = Math.floor(pac.y), key = tx + ',' + ty;
    if (Math.abs(pac.x - (tx + 0.5)) > 0.4 || Math.abs(pac.y - (ty + 0.5)) > 0.4) return;
    var c = dots[key];
    if (c) {
      delete dots[key]; dotsLeft--; dotsEaten++;
      if (c === 'o') {
        addScore(50);
        frightT = Math.max(2.5, 7.5 - stage * 0.7);
        chain = 0;
        ghosts.forEach(function (g) {
          if (g.mode === 'out') g.dir = (g.dir + 2) % 4;
        });
        sfx('combo'); buzz(15);
      } else {
        addScore(10);
        sfx(dotsEaten % 2 === 0 ? 'waka1' : 'waka2');
      }
      if ((dotsEaten === 60 || dotsEaten === 130) && !fruit)
        fruit = { x: 9.5, y: 12.5, t: 9, pts: 300 + (stage - 1) * 200 };
      if (dotsLeft <= 0) stageClear();
    }
    if (fruit && Math.abs(pac.x - fruit.x) < 0.6 && Math.abs(pac.y - fruit.y) < 0.6) {
      addScore(fruit.pts); sfx('good'); buzz(15);
      gMsg(FRUITS[Math.min(FRUITS.length - 1, stage - 1)] + ' +' + fruit.pts + ' 分', 'win');
      fruit = null;
    }
  }
  function stageClear() {
    state = 'clear'; stateT = 2.2;
    gBest('gpac', score);
    bd('pac'); burst(44); sfx('win'); buzz([25, 50, 25]);
    gMsg('第 ' + stage + ' 關過關！' + score + ' 分', 'win');
    addXp(30);
  }
  function die() {
    state = 'dying'; stateT = 1.4;
    sfx('lose'); buzz([40, 60, 40]);
  }
  function gameOver() {
    state = 'over';
    var rec = gBest('gpac', score);
    gMsg('被鬼抓完了，' + score + ' 分、第 ' + stage + ' 關' + (rec ? '，新紀錄' : ''), 'lose');
    addXp(8 + stage * 4);
    stats();
  }
  function update(dt) {
    animT += dt;
    if (state === 'clear') {
      stateT -= dt;
      if (stateT <= 0) { stage++; loadStage(); }
      return;
    }
    if (state === 'dying') {
      stateT -= dt;
      if (stateT <= 0) {
        lives--; stats();
        if (lives <= 0) gameOver();
        else { resetPositions(); state = 'ready'; gMsg('剩 ' + lives + ' 條命，按方向繼續'); }
      }
      return;
    }
    if (state !== 'play') return;
    if (frightT > 0) frightT -= dt;
    else {
      modeT -= dt;
      if (modeT <= 0 && modeIdx < MODES.length - 1) {
        modeIdx++; mode = MODES[modeIdx][0]; modeT = MODES[modeIdx][1];
        ghosts.forEach(function (g) { if (g.mode === 'out') g.dir = (g.dir + 2) % 4; });
      }
    }
    if (fruit) { fruit.t -= dt; if (fruit.t <= 0) fruit = null; }
    moveEnt(pac, dt, pacDecide, false);
    eatAtPac();
    if (state !== 'play') return;
    ghosts.forEach(function (g) {
      if (g.mode === 'house') {
        g.delay -= dt;
        g.y = 10.5 + Math.sin(animT * 6 + g.x) * 0.12;
        if (g.delay <= 0) { g.mode = 'leaving'; g.y = 10.5; }
        return;
      }
      var sp = g.speed;
      if (g.mode === 'eyes') g.speed = 6;
      else if (g.mode === 'leaving') g.speed = 2.0;
      else if (frightT > 0) g.speed = 2.2;
      moveEnt(g, dt, ghostDecide, g.mode === 'eyes' || g.mode === 'leaving');
      g.speed = sp;
      if (g.mode === 'leaving' && Math.floor(g.y) <= 8) g.mode = 'out';
      if (g.mode === 'eyes' && Math.floor(g.x) === 9 && Math.floor(g.y) === 8) {
        g.mode = 'leaving'; g.x = 9.5; g.y = 10.5; g.dir = 0;
      }
    });
    // 碰撞
    for (var i = 0; i < ghosts.length; i++) {
      var g = ghosts[i];
      if (g.mode !== 'out') continue;
      var dx = g.x - pac.x, dy = g.y - pac.y;
      if (dx * dx + dy * dy < 0.36) {
        if (frightT > 0) {
          var pts = [200, 400, 800, 1600][Math.min(3, chain)];
          chain++;
          addScore(pts);
          g.mode = 'eyes';
          sfx('good'); buzz(20);
          gMsg('吃掉 ' + g.name + ' +' + pts + ' 分', 'win');
        } else { die(); return; }
      }
    }
  }
  function draw() {
    if (!ctx || !cv.width) return;
    var W = cv.width, u = W / COLS, H = u * ROWS, x, y;
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, W, H);
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      var c = tile(x, y);
      if (c === '#') {
        ctx.fillStyle = '#191970';
        ctx.fillRect(x * u, y * u, u, u);
        ctx.strokeStyle = '#3D5AFE';
        ctx.lineWidth = Math.max(1.4, u * 0.09);
        ctx.beginPath();
        if (tile(x, y - 1) !== '#') { ctx.moveTo(x * u, y * u + 1); ctx.lineTo((x + 1) * u, y * u + 1); }
        if (tile(x, y + 1) !== '#') { ctx.moveTo(x * u, (y + 1) * u - 1); ctx.lineTo((x + 1) * u, (y + 1) * u - 1); }
        if (tile(x - 1, y) !== '#') { ctx.moveTo(x * u + 1, y * u); ctx.lineTo(x * u + 1, (y + 1) * u); }
        if (tile(x + 1, y) !== '#') { ctx.moveTo((x + 1) * u - 1, y * u); ctx.lineTo((x + 1) * u - 1, (y + 1) * u); }
        ctx.stroke();
      } else if (c === '-') {
        ctx.fillStyle = '#FFB8DE';
        ctx.fillRect(x * u, y * u + u * 0.42, u, u * 0.16);
      }
    }
    Object.keys(dots).forEach(function (key) {
      var p = key.split(','), dx = Number(p[0]), dy = Number(p[1]);
      ctx.fillStyle = '#FFE9C9';
      ctx.beginPath();
      if (dots[key] === 'o') {
        if (Math.floor(animT * 4) % 2 === 0) {
          ctx.arc((dx + 0.5) * u, (dy + 0.5) * u, u * 0.34, 0, 6.29);
          ctx.fill();
        }
      } else {
        ctx.arc((dx + 0.5) * u, (dy + 0.5) * u, Math.max(1.6, u * 0.11), 0, 6.29);
        ctx.fill();
      }
    });
    if (fruit) {
      ctx.font = Math.round(u * 0.95) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(FRUITS[Math.min(FRUITS.length - 1, stage - 1)], fruit.x * u, fruit.y * u);
    }
    ghosts.forEach(function (g) { drawGhost(g, u); });
    if (state !== 'dying' || stateT > 0.7) drawPac(u);
    if (state === 'ready' || state === 'over' || state === 'clear') {
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillRect(0, H * 0.42, W, H * 0.13);
      ctx.fillStyle = state === 'over' ? '#FF3B30' : '#FFE600';
      ctx.font = '700 ' + Math.round(u * 1.15) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(state === 'ready' ? 'READY!' : state === 'clear' ? '過關！' : 'GAME OVER', W / 2, H * 0.485);
    }
  }
  function drawPac(u) {
    if (!pac) return;
    var mouth = state === 'dying' ? (1.4 - stateT) * 1.2 :
      Math.abs(Math.sin(animT * 6)) * 0.32 + 0.04;
    var base = [ -Math.PI / 2, 0, Math.PI / 2, Math.PI ][pac.dir];
    ctx.fillStyle = '#FFE600';
    ctx.beginPath();
    ctx.moveTo(pac.x * u, pac.y * u);
    ctx.arc(pac.x * u, pac.y * u, u * 0.46, base + mouth * Math.PI, base + (2 - mouth) * Math.PI);
    ctx.closePath();
    ctx.fill();
  }
  function drawGhost(g, u) {
    var cx = g.x * u, cy = g.y * u, r = u * 0.46;
    var frightened = frightT > 0 && g.mode === 'out';
    var blink = frightened && frightT < 2 && Math.floor(animT * 6) % 2 === 0;
    if (g.mode !== 'eyes') {
      ctx.fillStyle = frightened ? (blink ? '#FFFFFF' : '#2121DE') : g.color;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.12, r, Math.PI, 0);
      ctx.lineTo(cx + r, cy + r * 0.88);
      var feet = 4, fw = (r * 2) / feet;
      for (var i = 0; i < feet; i++) {
        var fx = cx + r - fw * i;
        ctx.lineTo(fx - fw / 2, cy + r * (0.55 + (Math.floor(animT * 10) % 2) * 0.18));
        ctx.lineTo(fx - fw, cy + r * 0.88);
      }
      ctx.closePath();
      ctx.fill();
    }
    if (frightened) {
      ctx.fillStyle = blink ? '#FF3B30' : '#FFC9A8';
      ctx.beginPath();
      ctx.arc(cx - r * 0.34, cy - r * 0.22, r * 0.13, 0, 6.29);
      ctx.arc(cx + r * 0.34, cy - r * 0.22, r * 0.13, 0, 6.29);
      ctx.fill();
      ctx.strokeStyle = blink ? '#FF3B30' : '#FFC9A8';
      ctx.lineWidth = Math.max(1.4, u * 0.07);
      ctx.beginPath();
      for (var m = 0; m <= 4; m++) {
        var mx = cx - r * 0.5 + m * r * 0.25;
        var my = cy + r * 0.32 + (m % 2 ? -r * 0.14 : r * 0.05);
        if (m === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
      }
      ctx.stroke();
      return;
    }
    var d = DIRS[g.dir];
    [-0.36, 0.36].forEach(function (off) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(cx + off * r + d[0] * r * 0.14, cy - r * 0.28 + d[1] * r * 0.14, r * 0.24, r * 0.3, 0, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#2121DE';
      ctx.beginPath();
      ctx.arc(cx + off * r + d[0] * r * 0.3, cy - r * 0.28 + d[1] * r * 0.3, r * 0.15, 0, 6.29);
      ctx.fill();
    });
  }
  function loop(ts) {
    if (!active) return;
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.05, lastT ? (ts - lastT) / 1000 : 0.016);
    lastT = ts;
    if (!paused) { update(dt); draw(); }
  }
  function fit() {
    if (!cv) return;
    var w = Math.round(GB.clientWidth || 320), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(cv.width * ROWS / COLS);
    draw();
  }
  function setDir(d) {
    if (!pac) return;
    pac.want = d;
    if (state === 'ready') { state = 'play'; gMsg(''); sfx('good'); }
  }
  function padBtn(cls, label, aria, dir) {
    var b = el('button', cls, null);
    b.type = 'button'; b.textContent = label;
    b.setAttribute('aria-label', aria);
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault(); b.classList.add('on'); setDir(dir);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      b.addEventListener(ev, function () { b.classList.remove('on'); });
    });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }
  return {
    hint: '方向鍵／WASD、滑動或下方方向鍵移動，吃完所有豆子過關。大力丸可以反吃鬼（連吃 200→400→800→1600 分），鬼閃白表示快恢復了。水果出現記得去吃，10000 分獎勵一條命。',
    mount: function () {
      GB.classList.add('pac');
      cv = el('canvas', 'bpac', GB);
      ctx = cv.getContext('2d');
      onSwipe(cv, setDir);
      var pad = el('div', 'pacpad', GB);
      var dpad = el('div', 'dpad', pad);
      [[0, 'du', '▲', '上'], [3, 'dl', '◀', '左'], [1, 'dr', '▶', '右'], [2, 'dd', '▼', '下']].forEach(function (d) {
        dpad.appendChild(padBtn(d[1], d[2], d[3], d[0]));
      });
      active = true; paused = false;
      window.addEventListener('resize', fit);
    },
    reset: function () {
      stage = 1; score = 0; lives = 3; extraGiven = false;
      loadStage();
      fit();
      draw();
      cancelAnimationFrame(raf);
      lastT = 0;
      raf = requestAnimationFrame(loop);
    },
    dir: setDir,
    stop: function () { paused = true; },
    resume: function () { paused = false; lastT = 0; fit(); },
    kill: function () {
      active = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      GB.classList.remove('pac');
      cv = null; ctx = null;
    }
  };
})();
