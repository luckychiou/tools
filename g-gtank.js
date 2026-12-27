/* gtank — 由 index.html 拆出，懶載入 */
GAMES.gtank = (function () {
  var N = 13, DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 0上 1右 2下 3左
  var MAPS = [
    ['.............',
     '.BB.BB.BB.BB.',
     '.BB.BB.BB.BB.',
     '.BB.BB.BB.BB.',
     '.BB.BB.BB.BB.',
     '......BB.....',
     'BB.BB...BB.BB',
     '..BB.BBB.BB..',
     '.BB.BB.BB.BB.',
     '.BB.BB.BB.BB.',
     '.BB.......BB.',
     '.BB..BBB..BB.',
     '.....B.B.....'],
    ['.............',
     '.SS.BB.BB.SS.',
     '.BB.BB.BB.BB.',
     '...BB...BB...',
     'BB.BB.S.BB.BB',
     'BB....S....BB',
     '..WW.BBB.WW..',
     '..WW.BBB.WW..',
     '.BB.BB.BB.BB.',
     '.BB..B.B..BB.',
     '....BB.BB....',
     '.BB..BBB..BB.',
     '.....B.B.....'],
    ['.............',
     '.FF.BB.BB.FF.',
     '.FF.BB.BB.FF.',
     '.BB.FFF.BB...',
     '.BB.FFF.BBB..',
     '....BBB......',
     'BB.BB...BB.BB',
     'BB...FFF...BB',
     '.BB.FFF.BB.B.',
     '.BB.....BB.B.',
     '.SS.BB.BB.SS.',
     '.BB..BBB..BB.',
     '.....B.B.....'],
    ['.............',
     '.B.B.B.B.B.B.',
     '.B.B.B.B.B.B.',
     '.B.B.SSS.B.B.',
     '...B.S.S.B...',
     'BBBB.S.S.BBBB',
     '....B...B....',
     '.WW.BBB.B.WW.',
     '.WW.B...B.WW.',
     '.BB.BB.BB.BB.',
     '.BB.BB.BB.BB.',
     '.....BBB.....',
     '.....B.B.....'],
    ['.............',
     '.SS..BBB..SS.',
     '.BB..B.B..BB.',
     '.BB..B.B..BB.',
     '....BB.BB....',
     'BB.BB...BB.BB',
     'BB.B.SSS.B.BB',
     '....B...B....',
     '.FF.BB.BB.FF.',
     '.FF.BB.BB.FF.',
     '.BB..BBB..BB.',
     '.BB..BBB..BB.',
     '.....B.B.....']
  ];
  var TILE = { '.': 0, B: 1, S: 2, W: 3, F: 4 }; // 1磚 2鋼 3水 4林
  var ITEMS = [
    ['star', '⭐', '火力升級'], ['tank', '🛡️', '生命 +1'], ['shield', '🔰', '無敵護盾'],
    ['boom', '💣', '全屏爆破'], ['clock', '⏰', '敵人凍結'], ['shovel', '🧱', '基地鋼牆']
  ];
  var cv = null, ctx = null, raf = 0, lastT = 0, active = false, paused = false;
  var grid = [], player = null, enemies = [], bullets = [], parts = [], floats = [], item = null;
  var stage = 1, score = 0, lives = 3, pLevel = 0, state = 'ready', stateT = 0;
  var toSpawn = 0, spawned = 0, spawnT = 0, spawnIdx = 0, freezeT = 0, shovelT = 0, baseAlive = true;
  var held = [], firing = false, fireCd = 0, animT = 0;
  var SPAWNS = [[0, 0], [6, 0], [12, 0]];

  function stats() {
    gStats([['分數', String(score)], ['關卡', '第 ' + stage + ' 關'],
      ['敵人', String(toSpawn + enemies.length)]]);
  }
  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= N || y >= N) return 2;
    return grid[y][x];
  }
  function baseRing(mat) {
    [[5, 11], [6, 11], [7, 11], [5, 12], [7, 12]].forEach(function (p) { grid[p[1]][p[0]] = mat; });
  }
  function loadStage() {
    var map = MAPS[(stage - 1) % MAPS.length];
    grid = map.map(function (row) {
      var out = [];
      for (var x = 0; x < N; x++) out.push(TILE[row.charAt(x)] || 0);
      return out;
    });
    baseRing(1);
    grid[12][6] = 0; grid[12][4] = 0;
    enemies = []; bullets = []; parts = []; floats = []; item = null;
    toSpawn = Math.min(20, 8 + stage * 2);
    spawned = 0; spawnT = 0.4; spawnIdx = 0; freezeT = 0; shovelT = 0;
    baseAlive = true; fireCd = 0;
    player = { x: 4.04, y: 12.04, dir: 0, speed: 3.4, shield: 3, spawnFx: 0.7, dead: false, respawnT: 0, phase: 0 };
    state = 'ready'; stateT = 0;
    stats();
    gMsg('第 ' + stage + ' 關：保護老鷹基地，消滅 ' + toSpawn + ' 輛敵軍。按方向或開火開始');
  }
  function overlaps(a, b) {
    return a.x < b.x + 0.92 && a.x + 0.92 > b.x && a.y < b.y + 0.92 && a.y + 0.92 > b.y;
  }
  function blocked(x, y, self) {
    if (x < 0 || y < 0 || x > N - 0.92 || y > N - 0.92) return true;
    var x0 = Math.floor(x), x1 = Math.floor(x + 0.92 - 0.001);
    var y0 = Math.floor(y), y1 = Math.floor(y + 0.92 - 0.001), tx, ty;
    for (ty = y0; ty <= y1; ty++) for (tx = x0; tx <= x1; tx++) {
      if (tx === 6 && ty === 12) return true; // 基地
      var t = tileAt(tx, ty);
      if (t === 1 || t === 2 || t === 3) return true;
    }
    var probe = { x: x, y: y }, all = enemies.concat(player && !player.dead ? [player] : []);
    for (var i = 0; i < all.length; i++) {
      if (all[i] === self || all[i].dead) continue;
      if (overlaps(probe, all[i])) return true;
    }
    return false;
  }
  function turnTo(t, dir) {
    if (t.dir === dir) return;
    var horiz = dir === 1 || dir === 3;
    // 轉向時把垂直軸吸附到最近的格線，方便鑽巷子
    var cur = horiz ? t.y : t.x;
    var cands = [Math.round(cur), Math.floor(cur), Math.ceil(cur)];
    for (var i = 0; i < cands.length; i++) {
      var nx = horiz ? t.x : cands[i], ny = horiz ? cands[i] : t.y;
      if (Math.abs(cands[i] - cur) <= 0.45 && !blocked(nx, ny, t)) { t.x = nx; t.y = ny; break; }
    }
    t.dir = dir;
  }
  function moveTank(t, dt) {
    var d = DIRS[t.dir], step = t.speed * dt;
    var nx = t.x + d[0] * step, ny = t.y + d[1] * step;
    if (!blocked(nx, ny, t)) { t.x = nx; t.y = ny; t.phase += step * 6; return true; }
    // 貼牆滑到齊格
    var gx = d[0] > 0 ? Math.ceil(t.x) : Math.floor(t.x);
    var gy = d[1] > 0 ? Math.ceil(t.y) : Math.floor(t.y);
    if (d[0] && Math.abs(gx - t.x) > 0.001 && Math.abs(gx - t.x) <= step && !blocked(gx, t.y, t)) { t.x = gx; return true; }
    if (d[1] && Math.abs(gy - t.y) > 0.001 && Math.abs(gy - t.y) <= step && !blocked(t.x, gy, t)) { t.y = gy; return true; }
    return false;
  }
  function myBullets(owner) {
    return bullets.filter(function (b) { return b.owner === owner; }).length;
  }
  function fire(t, fromPlayer) {
    var max = fromPlayer ? (pLevel >= 1 ? 2 : 1) : 1;
    if (myBullets(t) >= max) return false;
    var d = DIRS[t.dir];
    bullets.push({
      x: t.x + 0.46 + d[0] * 0.55, y: t.y + 0.46 + d[1] * 0.55, dir: t.dir,
      speed: fromPlayer ? 9 + pLevel * 1.6 : (t.kind === 'rapid' ? 9.5 : 7),
      owner: t, fromPlayer: !!fromPlayer
    });
    if (fromPlayer) sfx('swing');
    return true;
  }
  function explode(x, y, big) {
    var n = big ? 42 : 20;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.28, v = 1 + Math.random() * (big ? 5 : 3.4);
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.45 + Math.random() * 0.5, t: 0,
        c: ['#FFD27A', '#FF935F', '#E8572A', '#8A8F8A'][i % 4] });
    }
  }
  function spawnEnemy() {
    for (var k = 0; k < 3; k++) {
      var p = SPAWNS[(spawnIdx + k) % 3];
      var cand = { x: p[0] + 0.04, y: p[1] + 0.04 };
      var busy = enemies.concat(player && !player.dead ? [player] : []).some(function (t) { return overlaps(cand, t); });
      if (busy) continue;
      spawnIdx = (spawnIdx + k + 1) % 3;
      var roll = Math.random(), kind = 'basic', hp = 1, speed = 2.1, pts = 100;
      var armorP = Math.min(0.35, 0.08 + stage * 0.04);
      if (roll < armorP) { kind = 'armor'; hp = 3; speed = 1.9; pts = 400; }
      else if (roll < armorP + 0.2) { kind = 'fast'; speed = 3.4; pts = 200; }
      else if (roll < armorP + 0.42) { kind = 'rapid'; speed = 2.4; pts = 300; }
      enemies.push({
        x: cand.x, y: cand.y, dir: 2, kind: kind, hp: hp, pts: pts,
        speed: speed * [0.8,1,1.25][(window.GLEVEL?GLEVEL():1)] + Math.min(0.5, stage * 0.05),
        carrier: (spawned % 4 === 3), spawnFx: 0.8, thinkT: 0.3 + Math.random(),
        fireT: 0.8 + Math.random() * 1.4, phase: 0, flashT: 0
      });
      spawned++; toSpawn--;
      stats();
      return;
    }
    spawnT = 0.5; // 出生點被占，稍後再試
  }
  function dropItem(x, y) {
    var it = ITEMS[Math.floor(Math.random() * ITEMS.length)];
    item = { kind: it[0], icon: it[1], label: it[2],
      x: Math.max(0, Math.min(N - 1, Math.floor(x))), y: Math.max(0, Math.min(N - 1, Math.floor(y))), t: 12 };
  }
  function applyItem() {
    var it = item; item = null;
    sfx('good'); buzz(20); burst(24);
    if (it.kind === 'star') { pLevel = Math.min(3, pLevel + 1); gMsg('⭐ 火力升級 Lv.' + pLevel + (pLevel >= 3 ? '，可以打穿鋼牆' : pLevel >= 1 ? '，可以連發兩彈' : ''), 'win'); }
    else if (it.kind === 'tank') { lives++; gMsg('🛡️ 生命 +1，剩 ' + lives + ' 條', 'win'); }
    else if (it.kind === 'shield') { player.shield = 10; gMsg('🔰 無敵護盾 10 秒', 'win'); }
    else if (it.kind === 'clock') { freezeT = 8; gMsg('⏰ 敵軍凍結 8 秒', 'win'); }
    else if (it.kind === 'shovel') { baseRing(2); shovelT = 18; gMsg('🧱 基地換上鋼牆 18 秒', 'win'); }
    else if (it.kind === 'boom') {
      var gained = 0;
      enemies.slice().forEach(function (e) { gained += e.pts; explode(e.x + 0.46, e.y + 0.46, true); });
      score += gained; enemies = [];
      sfx('boom'); buzz([30, 50, 30]);
      gMsg('💣 全屏爆破 +' + gained + ' 分', 'win');
    }
    stats();
  }
  function killPlayer() {
    explode(player.x + 0.46, player.y + 0.46, true);
    sfx('boom'); buzz([40, 60, 40]);
    lives--; pLevel = 0;
    if (lives <= 0) { gameOver('坦克全滅了'); return; }
    player.dead = true; player.respawnT = 1.1;
    gMsg('被擊毀！剩 ' + lives + ' 條命');
    stats();
  }
  function gameOver(why) {
    state = 'over'; stateT = 0;
    var rec = gBest('gtank', score);
    gMsg(why + '，' + score + ' 分、第 ' + stage + ' 關' + (rec ? '，新紀錄' : ''), 'lose');
    addXp(8 + stage * 4);
    stats();
  }
  function stageClear() {
    state = 'clear'; stateT = 2.2;
    score += 500;
    gBest('gtank', score);
    bd('tank'); burst(44); sfx('win'); buzz([25, 50, 25]);
    gMsg('第 ' + stage + ' 關過關！獎勵 500 分', 'win');
    addXp(30);
    stats();
  }
  function hitTile(b) {
    var tx = Math.floor(b.x), ty = Math.floor(b.y);
    if (tx === 6 && ty === 12) {
      if (baseAlive) {
        baseAlive = false;
        explode(6.5, 12.5, true);
        sfx('boom'); buzz([50, 80, 50]);
        gameOver('基地被攻陷');
      }
      return true;
    }
    var t = tileAt(tx, ty);
    if (t === 1) {
      grid[ty][tx] = 0;
      // 子彈靠近格線時，連隔壁一格磚一起打掉（開出坦克能過的洞）
      var horiz = b.dir === 1 || b.dir === 3;
      var frac = horiz ? (b.y - ty) : (b.x - tx);
      var nx = horiz ? tx : tx + (frac < 0.5 ? -1 : 1);
      var ny = horiz ? ty + (frac < 0.5 ? -1 : 1) : ty;
      if (tileAt(nx, ny) === 1) grid[ny][nx] = 0;
      sfx('crack');
      return true;
    }
    if (t === 2) {
      if (b.fromPlayer && pLevel >= 3) { grid[ty][tx] = 0; sfx('crack'); }
      else sfx('hit');
      return true;
    }
    return false;
  }
  function updateBullets(dt) {
    var dead = [];
    bullets.forEach(function (b) {
      var dist = b.speed * dt, steps = Math.max(1, Math.ceil(dist / 0.08)), i;
      for (i = 0; i < steps; i++) {
        var d = DIRS[b.dir];
        b.x += d[0] * dist / steps; b.y += d[1] * dist / steps;
        if (b.x < 0 || b.y < 0 || b.x > N || b.y > N) { dead.push(b); return; }
        if (hitTile(b)) { dead.push(b); return; }
        if (state === 'over') { dead.push(b); return; }
        if (b.fromPlayer) {
          for (var j = 0; j < enemies.length; j++) {
            var e = enemies[j];
            if (e.spawnFx > 0) continue;
            if (b.x > e.x && b.x < e.x + 0.92 && b.y > e.y && b.y < e.y + 0.92) {
              dead.push(b);
              e.hp--; e.flashT = 0.12;
              if (e.hp <= 0) {
                explode(e.x + 0.46, e.y + 0.46, e.kind === 'armor');
                sfx('boom'); buzz(18);
                score += e.pts;
                floats.push({ x: e.x + 0.46, y: e.y, txt: '+' + e.pts, t: 0 });
                if (e.carrier) dropItem(e.x, e.y);
                enemies.splice(j, 1);
                stats();
              } else sfx('hit');
              return;
            }
          }
        } else if (player && !player.dead && player.spawnFx <= 0) {
          if (b.x > player.x && b.x < player.x + 0.92 && b.y > player.y && b.y < player.y + 0.92) {
            dead.push(b);
            if (player.shield > 0) sfx('hit');
            else killPlayer();
            return;
          }
        }
      }
    });
    // 子彈互撞抵銷
    bullets.forEach(function (a) {
      if (dead.indexOf(a) >= 0) return;
      bullets.forEach(function (b) {
        if (a === b || a.fromPlayer === b.fromPlayer || dead.indexOf(b) >= 0) return;
        if (Math.abs(a.x - b.x) < 0.28 && Math.abs(a.y - b.y) < 0.28) { dead.push(a); dead.push(b); }
      });
    });
    bullets = bullets.filter(function (b) { return dead.indexOf(b) < 0; });
  }
  function enemyThink(e, dt) {
    e.thinkT -= dt;
    var d = DIRS[e.dir];
    var aheadBlocked = blocked(e.x + d[0] * 0.12, e.y + d[1] * 0.12, e);
    if (e.thinkT > 0 && !aheadBlocked) return;
    e.thinkT = 0.4 + Math.random() * 0.9;
    var roll = Math.random(), dir;
    if (roll < 0.48) {
      // 朝基地推進
      var dx = 6 - e.x, dy = 12 - e.y;
      dir = Math.abs(dy) > Math.abs(dx) * 0.6 ? (dy > 0 ? 2 : 0) : (dx > 0 ? 1 : 3);
      if (Math.random() < 0.3) dir = dx > 0 ? 1 : 3;
    } else if (roll < 0.68 && player && !player.dead) {
      var px = player.x - e.x, py = player.y - e.y;
      dir = Math.abs(px) > Math.abs(py) ? (px > 0 ? 1 : 3) : (py > 0 ? 2 : 0);
    } else {
      dir = Math.floor(Math.random() * 4);
    }
    if (dir === (e.dir + 2) % 4 && Math.random() < 0.7) dir = (dir + 1) % 4; // 少走回頭路
    turnTo(e, dir);
  }
  function update(dt) {
    animT += dt;
    parts = parts.filter(function (p) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3 * dt;
      return p.t < p.life;
    });
    floats = floats.filter(function (f) { f.t += dt; f.y -= dt * 0.8; return f.t < 0.9; });
    if (state === 'clear') {
      stateT -= dt;
      if (stateT <= 0) { stage++; loadStage(); }
      return;
    }
    if (state !== 'play') return;
    if (freezeT > 0) freezeT -= dt;
    if (shovelT > 0) { shovelT -= dt; if (shovelT <= 0) baseRing(1); }
    if (item) { item.t -= dt; if (item.t <= 0) item = null; }
    // 玩家
    if (player.dead) {
      player.respawnT -= dt;
      if (player.respawnT <= 0) {
        player.x = 4.04; player.y = 12.04; player.dir = 0;
        player.dead = false; player.shield = 3; player.spawnFx = 0.6;
      }
    } else {
      if (player.shield > 0) player.shield -= dt;
      if (player.spawnFx > 0) player.spawnFx -= dt;
      if (held.length) {
        turnTo(player, held[held.length - 1]);
        moveTank(player, dt);
      }
      fireCd -= dt;
      if (firing && fireCd <= 0 && player.spawnFx <= 0) {
        if (fire(player, true)) fireCd = 0.22;
      }
      if (item && Math.abs(player.x + 0.46 - (item.x + 0.5)) < 0.85 &&
          Math.abs(player.y + 0.46 - (item.y + 0.5)) < 0.85) applyItem();
    }
    // 敵軍生成
    if (toSpawn > 0 && enemies.length < 4) {
      spawnT -= dt;
      if (spawnT <= 0) { spawnEnemy(); spawnT = Math.max(1.2, 2.6 - stage * 0.15); }
    }
    // 敵軍行動
    enemies.forEach(function (e) {
      if (e.flashT > 0) e.flashT -= dt;
      if (e.spawnFx > 0) { e.spawnFx -= dt; return; }
      if (freezeT > 0) return;
      enemyThink(e, dt);
      moveTank(e, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        fire(e, false);
        var aligned = player && !player.dead &&
          (Math.abs(e.x - player.x) < 0.5 || Math.abs(e.y - player.y) < 0.5 ||
           Math.abs(e.x - 6) < 0.5);
        e.fireT = aligned ? 0.5 + Math.random() * 0.7 : 0.9 + Math.random() * 1.5;
      }
    });
    updateBullets(dt);
    if (state === 'play' && toSpawn <= 0 && enemies.length === 0) stageClear();
  }
  function drawTank(t, color, dark) {
    var u = cv.width / N;
    ctx.save();
    ctx.translate((t.x + 0.46) * u, (t.y + 0.46) * u);
    ctx.rotate(t.dir * Math.PI / 2);
    var s = u * 0.46;
    ctx.fillStyle = dark;
    ctx.fillRect(-s, -s, s * 0.42, s * 2);
    ctx.fillRect(s * 0.58, -s, s * 0.42, s * 2);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    var off = (t.phase % 0.5) * s;
    for (var i = -2; i < 3; i++) {
      ctx.fillRect(-s, i * s * 0.5 + off - s * 0.25, s * 0.42, s * 0.14);
      ctx.fillRect(s * 0.58, i * s * 0.5 + off - s * 0.25, s * 0.42, s * 0.14);
    }
    ctx.fillStyle = color;
    ctx.fillRect(-s * 0.62, -s * 0.78, s * 1.24, s * 1.56);
    ctx.fillRect(-s * 0.13, -s * 1.28, s * 0.26, s * 0.85); // 砲管
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.44, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.2, 0, 6.29);
    ctx.fill();
    ctx.restore();
  }
  function draw() {
    if (!ctx || !cv.width || grid.length !== N) return;
    var W = cv.width, u = W / N, x, y;
    ctx.fillStyle = '#101410';
    ctx.fillRect(0, 0, W, W);
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var t = grid[y][x], px = x * u, py = y * u;
      if (t === 1) {
        ctx.fillStyle = '#A84A28';
        ctx.fillRect(px, py, u, u);
        ctx.fillStyle = '#C05F36';
        var bh = u / 4;
        for (var r = 0; r < 4; r++) {
          var shift = (r % 2) * u / 4;
          for (var cix = -1; cix < 3; cix++)
            ctx.fillRect(px + cix * u / 2 + shift + 1, py + r * bh + 1, u / 2 - 2, bh - 2);
        }
      } else if (t === 2) {
        ctx.fillStyle = '#B9C0C7';
        ctx.fillRect(px, py, u, u);
        ctx.fillStyle = '#E3E8ED';
        ctx.fillRect(px + 2, py + 2, u - 4, u / 2 - 2);
        ctx.fillStyle = '#7E878F';
        [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]].forEach(function (p) {
          ctx.beginPath(); ctx.arc(px + p[0] * u, py + p[1] * u, u * 0.06, 0, 6.29); ctx.fill();
        });
      } else if (t === 3) {
        ctx.fillStyle = '#1D4E9E';
        ctx.fillRect(px, py, u, u);
        ctx.strokeStyle = 'rgba(160,205,255,.85)';
        ctx.lineWidth = Math.max(1.5, u * 0.06);
        for (var wv = 0; wv < 2; wv++) {
          ctx.beginPath();
          var wy = py + u * (0.32 + wv * 0.36) + Math.sin(animT * 3 + x + wv * 2) * u * 0.05;
          ctx.moveTo(px + u * 0.12, wy);
          ctx.quadraticCurveTo(px + u * 0.3, wy - u * 0.14, px + u * 0.5, wy);
          ctx.quadraticCurveTo(px + u * 0.7, wy + u * 0.14, px + u * 0.88, wy);
          ctx.stroke();
        }
      }
    }
    // 基地
    ctx.fillStyle = baseAlive ? '#3A4A3A' : '#2A2A2A';
    ctx.fillRect(6 * u, 12 * u, u, u);
    ctx.font = Math.round(u * 0.82) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(baseAlive ? '🦅' : '💥', 6.5 * u, 12.55 * u);
    // 道具
    if (item && (item.t > 3 || Math.floor(animT * 5) % 2 === 0)) {
      ctx.fillStyle = 'rgba(255,210,90,.22)';
      ctx.fillRect(item.x * u, item.y * u, u, u);
      ctx.strokeStyle = '#FFD27A'; ctx.lineWidth = 2;
      ctx.strokeRect(item.x * u + 2, item.y * u + 2, u - 4, u - 4);
      ctx.font = Math.round(u * 0.72) + 'px sans-serif';
      ctx.fillText(item.icon, (item.x + 0.5) * u, (item.y + 0.55) * u);
    }
    // 敵軍
    enemies.forEach(function (e) {
      if (e.spawnFx > 0) { drawSpawn(e.x, e.y); return; }
      var color = e.kind === 'fast' ? '#7FB3D9' : e.kind === 'rapid' ? '#B48AD9' :
        e.kind === 'armor' ? (e.hp >= 3 ? '#5E9E4E' : e.hp === 2 ? '#D8B93A' : '#D94F3A') : '#9AA0A3';
      if (e.carrier && Math.floor(animT * 6) % 2 === 0) color = '#E83A2A';
      if (e.flashT > 0) color = '#FFFFFF';
      if (freezeT > 0) color = '#A8D8EA';
      drawTank(e, color, '#33373B');
    });
    // 玩家
    if (player && !player.dead) {
      if (player.spawnFx > 0) drawSpawn(player.x, player.y);
      else {
        drawTank(player, pLevel >= 2 ? '#D8B93A' : '#57B83E', '#2E4A24');
        if (player.shield > 0) {
          ctx.strokeStyle = Math.floor(animT * 8) % 2 ? 'rgba(120,220,255,.95)' : 'rgba(255,255,255,.7)';
          ctx.lineWidth = Math.max(2, u * 0.07);
          ctx.beginPath();
          ctx.arc((player.x + 0.46) * u, (player.y + 0.46) * u, u * 0.62, 0, 6.29);
          ctx.stroke();
        }
      }
    }
    // 子彈
    bullets.forEach(function (b) {
      ctx.fillStyle = b.fromPlayer ? '#FFE9A8' : '#FFB0A0';
      ctx.beginPath();
      ctx.arc(b.x * u, b.y * u, Math.max(2, u * 0.11), 0, 6.29);
      ctx.fill();
    });
    // 森林蓋在最上面
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      if (grid[y][x] !== 4) continue;
      ctx.fillStyle = 'rgba(24,84,40,.94)';
      ctx.fillRect(x * u, y * u, u, u);
      ctx.fillStyle = '#2E7D46';
      [[0.28, 0.3], [0.7, 0.24], [0.5, 0.55], [0.24, 0.74], [0.76, 0.72]].forEach(function (p) {
        ctx.beginPath(); ctx.arc((x + p[0]) * u, (y + p[1]) * u, u * 0.21, 0, 6.29); ctx.fill();
      });
    }
    // 爆炸粒子與浮分
    parts.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.c;
      var sz = u * 0.14;
      ctx.fillRect(p.x * u - sz / 2, p.y * u - sz / 2, sz, sz);
    });
    ctx.globalAlpha = 1;
    ctx.font = '700 ' + Math.round(u * 0.42) + 'px sans-serif';
    floats.forEach(function (f) {
      ctx.fillStyle = '#FFD27A';
      ctx.fillText(f.txt, f.x * u, f.y * u);
    });
    // HUD：生命與火力
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(W - u * 2.5, 0, u * 2.5, u * 0.62);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 ' + Math.round(u * 0.4) + 'px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('♥×' + Math.max(0, lives) + (pLevel ? ' ⭐' + pLevel : ''), W - u * 0.16, u * 0.34);
    ctx.textAlign = 'center';
    if (state === 'ready' || state === 'over' || state === 'clear') {
      ctx.fillStyle = 'rgba(0,0,0,.42)';
      ctx.fillRect(0, W * 0.4, W, W * 0.17);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 ' + Math.round(u * 0.95) + 'px sans-serif';
      ctx.fillText(state === 'ready' ? '第 ' + stage + ' 關' :
        state === 'clear' ? '過關！' : 'GAME OVER', W / 2, W * 0.485);
    }
  }
  function drawSpawn(x, y) {
    var u = cv.width / N, cx = (x + 0.46) * u, cy = (y + 0.46) * u;
    ctx.strokeStyle = '#FFD27A';
    ctx.lineWidth = Math.max(2, u * 0.07);
    for (var i = 0; i < 4; i++) {
      var a = animT * 9 + i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * u * 0.14, cy + Math.sin(a) * u * 0.14);
      ctx.lineTo(cx + Math.cos(a) * u * 0.46, cy + Math.sin(a) * u * 0.46);
      ctx.stroke();
    }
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
    cv.height = cv.width;
    draw();
  }
  function startPlay() {
    if (state === 'ready') { state = 'play'; gMsg(''); sfx('good'); }
  }
  function pressDir(dir, on) {
    var i = held.indexOf(dir);
    if (on) {
      if (i < 0) held.push(dir);
      startPlay();
    } else if (i >= 0) held.splice(i, 1);
  }
  function onKeyDown(e) {
    if (!active || paused) return;
    var k = e.key, dir = -1;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 0;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 1;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 2;
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 3;
    if (dir >= 0) { e.preventDefault(); if (!e.repeat) pressDir(dir, true); return; }
    if (k === ' ' || k === 'j' || k === 'J') { e.preventDefault(); firing = true; startPlay(); }
  }
  function onKeyUp(e) {
    var k = e.key, dir = -1;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 0;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 1;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 2;
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 3;
    if (dir >= 0) pressDir(dir, false);
    if (k === ' ' || k === 'j' || k === 'J') firing = false;
  }
  function padBtn(cls, label, aria, down, up) {
    var b = el('button', cls, null);
    b.type = 'button'; b.textContent = label;
    b.setAttribute('aria-label', aria);
    function on(e) { e.preventDefault(); b.classList.add('on'); down(); }
    function off(e) { if (e) e.preventDefault(); b.classList.remove('on'); up(); }
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('pointerleave', off);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }
  return {
    hint: '方向鍵／WASD 或左下方向鍵移動，空白鍵或右下「開火」射擊。保護底部老鷹基地，消滅全部敵軍過關；磚牆可以打掉，鋼牆要火力 Lv.3 才打得穿。閃紅的敵軍會掉道具：⭐火力、🛡️生命、🔰護盾、💣全屏爆破、⏰凍結、🧱基地鋼牆。',
    mount: function () {
      GB.classList.add('tank');
      cv = el('canvas', 'btank', GB);
      ctx = cv.getContext('2d');
      var pad = el('div', 'tankpad', GB);
      var dpad = el('div', 'dpad', pad);
      [[0, 'du', '▲', '上'], [3, 'dl', '◀', '左'], [1, 'dr', '▶', '右'], [2, 'dd', '▼', '下']].forEach(function (d) {
        dpad.appendChild(padBtn(d[1], d[2], d[3],
          function () { pressDir(d[0], true); },
          function () { pressDir(d[0], false); }));
      });
      el('div', 'tankmid', pad).textContent = '保護老鷹基地';
      pad.appendChild(padBtn('firebtn', '開火', '開火',
        function () { firing = true; startPlay(); },
        function () { firing = false; }));
      active = true; paused = false; held = []; firing = false;
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('keyup', onKeyUp);
      window.addEventListener('resize', fit);
    },
    reset: function () {
      stage = 1; score = 0; lives = 3; pLevel = 0;
      held = []; firing = false;
      loadStage();
      fit();
      draw();
      cancelAnimationFrame(raf);
      lastT = 0;
      raf = requestAnimationFrame(loop);
    },
    // 鍵盤由自己的 keydown/keyup 處理（要支援按住），這裡只負責開始
    dir: function () { startPlay(); },
    swing: function () { startPlay(); },
    stop: function () { paused = true; held = []; firing = false; },
    resume: function () { paused = false; lastT = 0; fit(); },
    kill: function () {
      active = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', fit);
      GB.classList.remove('tank');
      cv = null; ctx = null;
    }
  };
})();
