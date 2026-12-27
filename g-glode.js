/* glode — 由 index.html 拆出，懶載入 */
GAMES.glode = (function () {
  var COLS = 24, ROWS = 14;
  var LEVELS = [
    ['.....................X..',
     '.....................X..',
     '.....................X..',
     '..E..$.............$.X..',
     '#########H##....##H#####',
     '.........H..----..H.....',
     '.........H..$.E...H.....',
     '....##H##########H##....',
     '......H..........H......',
     '.....$H......$..$H......',
     '##H#######....#######H##',
     '..H..................H..',
     '..H...$....P......E.$H..',
     '########################'],
    ['............X...........',
     '............X...........',
     '............X...........',
     '......E$....X...$.......',
     '.....######H#######.....',
     '-----......H.......-----',
     '..$........H.....E...$..',
     '####H####......####H####',
     '....H....------....H....',
     '....H...$......$...H....',
     'SSS#########H########SSS',
     '............H...........',
     '.$.E..$....PH.......E.$.',
     '########################'],
    ['...........X............',
     '..........$X.$..........',
     '........###H####........',
     '...........H............',
     '...$E......H........$...',
     '#####H####....SSSSHSSSSS',
     '.....H....----....H.....',
     '.....H.$....E...$.H.....',
     '......##H######H##......',
     '........H------H........',
     '........H...$..H........',
     '####H###........###H####',
     '..$.H.E.....P....E.H.$..',
     '########################'],
    ['............X...........',
     '............X...........',
     '............X...........',
     '..$........$X........$..',
     '###H##...SSSHSS...##H###',
     '...H..---...H..---..H...',
     '...H..E....$H....E..H...',
     '....##H###....###H##....',
     '......H...----...H......',
     '..$...H.....$....H...$..',
     '###H##...###H##...###H##',
     '...H..---...H..---...H..',
     '.E.H...$...PH...$....HE.',
     'SSSSSSSSSSSSSSSSSSSSSSSS']
  ];
  var cv = null, ctx = null, raf = 0, lastT = 0, active = false, paused = false;
  var grid = [], holes = {}, golds = {}, goldLeft = 0, exitOpen = false;
  var player = null, enemies = [], stage = 1, score = 0, lives = 5;
  var state = 'ready', stateT = 0, animT = 0, digCd = 0;
  var held = [], pSpawn = [11, 12], eSpawns = [];

  function stats() {
    gStats([['分數', String(score)], ['關卡', '第 ' + stage + ' 關'],
      ['金塊', String(goldLeft) + '／生命 ♥×' + Math.max(0, lives)]]);
  }
  function tile(x, y) {
    if (x < 0 || x >= COLS) return 'S';
    if (y < 0) return '.';
    if (y >= ROWS) return 'S';
    return grid[y][x];
  }
  function isSolid(x, y) { var t = tile(x, y); return t === '#' || t === 'S'; }
  function isLadder(x, y) {
    var t = tile(x, y);
    return t === 'H' || (t === 'X' && exitOpen);
  }
  function loadStage() {
    var map = LEVELS[(stage - 1) % LEVELS.length];
    grid = []; golds = {}; goldLeft = 0; holes = {}; exitOpen = false; eSpawns = [];
    for (var y = 0; y < ROWS; y++) {
      var row = [];
      for (var x = 0; x < COLS; x++) {
        var c = map[y].charAt(x);
        if (c === '$') { golds[x + ',' + y] = 1; goldLeft++; c = '.'; }
        else if (c === 'P') { pSpawn = [x, y]; c = '.'; }
        else if (c === 'E') { eSpawns.push([x, y]); c = '.'; }
        row.push(c);
      }
      grid.push(row);
    }
    resetActors();
    state = 'ready'; stateT = 0; digCd = 0;
    stats();
    gMsg('第 ' + stage + ' 關：收集全部 ' + goldLeft + ' 塊金塊，再爬到頂端出口。按方向開始');
  }
  function makeActor(x, y, isPlayer) {
    return { x: x + 0.11, y: y + 0.05, w: 0.78, h: 0.95, vy: 0, face: 1,
      isPlayer: !!isPlayer, speed: isPlayer ? 3.7 : [2.2,2.55,2.95][(window.GLEVEL?GLEVEL():1)] + Math.random() * 0.35 + Math.min(0.5, stage * 0.06),
      path: null, pathT: Math.random() * 0.4, trapped: 0, carry: false, respawnT: 0, phase: 0, climb: false };
  }
  function resetActors() {
    player = makeActor(pSpawn[0], pSpawn[1], true);
    enemies = eSpawns.map(function (p) { return makeActor(p[0], p[1], false); });
    held = [];
  }
  function centerTile(a) {
    return [Math.floor(a.x + a.w / 2), Math.floor(a.y + a.h / 2)];
  }
  function collides(x, y, a) {
    var x0 = Math.floor(x + 0.06), x1 = Math.floor(x + a.w - 0.06);
    var y0 = Math.floor(y + 0.04), y1 = Math.floor(y + a.h - 0.02);
    for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++)
      if (isSolid(tx, ty)) return true;
    return false;
  }
  function supported(a) {
    var feetY = Math.floor(a.y + a.h + 0.06);
    var x0 = Math.floor(a.x + 0.14), x1 = Math.floor(a.x + a.w - 0.14);
    for (var tx = x0; tx <= x1; tx++) {
      if (isSolid(tx, feetY)) return true;
      if (isLadder(tx, feetY) && Math.abs(a.y + a.h - feetY) < 0.25) return true;
    }
    return false;
  }
  function onLadder(a) {
    var c = centerTile(a);
    return isLadder(c[0], c[1]) || isLadder(c[0], Math.floor(a.y + a.h - 0.1));
  }
  function onRope(a) {
    var c = centerTile(a);
    return tile(c[0], c[1]) === '-' && a.y + a.h - c[1] < 1.15;
  }
  function inHole(a) {
    var c = centerTile(a);
    return !!holes[c[0] + ',' + c[1]];
  }
  // dir: 0上 1右 2下 3左，-1 不動
  function moveActor(a, dir, dt) {
    var c = centerTile(a);
    var ladder = onLadder(a), rope = onRope(a), sup = supported(a), hole = inHole(a);
    a.climb = false;
    if (dir === 0 && (ladder || hole)) {
      // 對齊梯子欄位再往上爬
      var targetX = c[0] + 0.11;
      if (Math.abs(a.x - targetX) > 0.03 && !collides(targetX, a.y, a))
        a.x += Math.max(-dt * 4, Math.min(dt * 4, targetX - a.x));
      var ny = a.y - a.speed * 0.78 * dt;
      if (!collides(a.x, ny, a)) { a.y = ny; a.phase += dt * 7; a.climb = true; }
      a.vy = 0;
      return;
    }
    if (dir === 2 && (ladder || isLadder(c[0], Math.floor(a.y + a.h + 0.1)))) {
      var tx2 = c[0] + 0.11;
      if (Math.abs(a.x - tx2) > 0.03 && !collides(tx2, a.y, a))
        a.x += Math.max(-dt * 4, Math.min(dt * 4, tx2 - a.x));
      var ny2 = a.y + a.speed * 0.78 * dt;
      if (!collides(a.x, ny2, a)) { a.y = ny2; a.phase += dt * 7; a.climb = true; }
      a.vy = 0;
      return;
    }
    if (!sup && !ladder && !(rope && dir !== 2)) {
      // 掉落（可左右微調）
      a.vy = Math.min(9, a.vy + 26 * dt);
      if (dir === 1 || dir === 3) {
        a.face = dir === 1 ? 1 : -1;
        var fx = a.x + (dir === 1 ? 1 : -1) * a.speed * 0.72 * dt;
        if (!collides(fx, a.y, a)) a.x = fx;
      }
      var fy = a.y + a.vy * dt;
      if (collides(a.x, fy, a)) {
        // 落到地面齊格
        a.y = Math.floor(fy + a.h) - a.h + 0.001;
        if (collides(a.x, a.y, a)) a.y = Math.floor(a.y) + 0.05;
        a.vy = 0;
      } else a.y = fy;
      return;
    }
    a.vy = 0;
    if (dir === 1 || dir === 3) {
      a.face = dir === 1 ? 1 : -1;
      if (rope && !sup) a.climb = true; // 吊繩移動
      var nx = a.x + (dir === 1 ? 1 : -1) * a.speed * dt;
      if (!collides(nx, a.y, a)) { a.x = nx; a.phase += dt * 9; }
      else {
        var gx = dir === 1 ? Math.ceil(a.x + a.w) - a.w - 0.001 : Math.floor(a.x) + 0.001;
        if (!collides(gx, a.y, a)) a.x = gx;
      }
    }
    // 站在梯子上不動時吸附，避免滑落
    if (ladder && dir === -1) a.vy = 0;
  }
  function dig(side) { // side -1 左 1 右
    if (state !== 'play' || digCd > 0 || !player || player.respawnT > 0) return;
    if (!supported(player) && !onLadder(player)) return;
    var c = centerTile(player);
    var tx = c[0] + side, ty = Math.floor(player.y + player.h + 0.06);
    if (tile(tx, ty) !== '#') { sfx('bad'); return; }
    if (isSolid(tx, ty - 1)) return;
    var occupied = enemies.some(function (e) {
      var ec = centerTile(e); return ec[0] === tx && ec[1] === ty - 1;
    });
    if (occupied) return;
    grid[ty][tx] = '0';
    holes[tx + ',' + ty] = 4.6;
    digCd = 0.28;
    player.face = side;
    sfx('crack'); buzz(10);
  }
  function neighbors(x, y) {
    var out = [], c = tile(x, y);
    function add(nx, ny) {
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !isSolid(nx, ny)) out.push([nx, ny]);
    }
    if (isLadder(x, y) || holes[x + ',' + y]) { add(x, y - 1); add(x, y + 1); add(x - 1, y); add(x + 1, y); }
    else if (c === '-') { add(x - 1, y); add(x + 1, y); add(x, y + 1); }
    else if (isSolid(x, y + 1) || isLadder(x, y + 1)) {
      add(x - 1, y); add(x + 1, y);
      if (isLadder(x, y + 1)) add(x, y + 1);
    } else { add(x, y + 1); add(x - 1, y); add(x + 1, y); }
    return out;
  }
  function findPath(sx, sy, tx, ty) {
    // Dijkstra，洞的成本高（敵人盡量避開，但必要時會掉進去）
    var dist = {}, prev = {}, pq = [[0, sx, sy]];
    dist[sx + ',' + sy] = 0;
    while (pq.length) {
      var bi = 0;
      for (var i = 1; i < pq.length; i++) if (pq[i][0] < pq[bi][0]) bi = i;
      var cur = pq.splice(bi, 1)[0], d = cur[0], x = cur[1], y = cur[2];
      if (d > (dist[x + ',' + y] || 1e9)) continue;
      neighbors(x, y).forEach(function (n) {
        var nd = d + 1 + (holes[n[0] + ',' + n[1]] ? 7 : 0);
        var k = n[0] + ',' + n[1];
        if (nd < (dist[k] === undefined ? 1e9 : dist[k])) {
          dist[k] = nd; prev[k] = [x, y];
          pq.push([nd, n[0], n[1]]);
        }
      });
    }
    var target = [tx, ty];
    if (dist[tx + ',' + ty] === undefined) {
      var bestD = 1e9;
      Object.keys(dist).forEach(function (k) {
        var p = k.split(','), px = Number(p[0]), py = Number(p[1]);
        var dd = (px - tx) * (px - tx) + (py - ty) * (py - ty);
        if (dd < bestD) { bestD = dd; target = [px, py]; }
      });
    }
    var path = [], node = target, guard = 0;
    while (node && !(node[0] === sx && node[1] === sy) && guard++ < 400) {
      path.unshift(node);
      node = prev[node[0] + ',' + node[1]];
    }
    return path;
  }
  function enemyDir(e, dt) {
    var c = centerTile(e), pc = centerTile(player);
    e.pathT -= dt;
    if (e.pathT <= 0) {
      e.path = findPath(c[0], c[1], pc[0], pc[1]);
      e.pathT = 0.45;
    }
    if (!e.path || !e.path.length) return -1;
    var n = e.path[0];
    var dx = (n[0] + 0.5) - (e.x + e.w / 2), dy = (n[1] + 0.5) - (e.y + e.h / 2);
    if (Math.abs(dx) < 0.18 && Math.abs(dy) < 0.3) { e.path.shift(); return enemyDir(e, 0); }
    if (Math.abs(dy) > 0.35 && Math.abs(dx) < 0.45) return dy < 0 ? 0 : 2;
    if (Math.abs(dx) > 0.12) return dx > 0 ? 1 : 3;
    return dy < 0 ? 0 : 2;
  }
  function killPlayer(why) {
    if (state !== 'play') return;
    lives--; stats();
    sfx('lose'); buzz([40, 60, 40]);
    if (lives <= 0) {
      state = 'over';
      var rec = gBest('glode', score);
      gMsg(why + '，' + score + ' 分、第 ' + stage + ' 關' + (rec ? '，新紀錄' : ''), 'lose');
      addXp(8 + stage * 4);
    } else {
      state = 'dying'; stateT = 1.2;
      gMsg(why + '！剩 ' + lives + ' 條命');
    }
  }
  function stageClear() {
    state = 'clear'; stateT = 2.2;
    score += 1000;
    if (lives < 9) lives++;
    gBest('glode', score);
    bd('lode'); burst(44); sfx('win'); buzz([25, 50, 25]);
    gMsg('第 ' + stage + ' 關過關！獎勵 1000 分＋一條命', 'win');
    addXp(30);
    stats();
  }
  function update(dt) {
    animT += dt;
    if (digCd > 0) digCd -= dt;
    // 洞回復
    Object.keys(holes).forEach(function (k) {
      holes[k] -= dt;
      if (holes[k] <= 0) {
        var p = k.split(','), hx = Number(p[0]), hy = Number(p[1]);
        delete holes[k];
        grid[hy][hx] = '#';
        var pc = centerTile(player);
        if (pc[0] === hx && pc[1] === hy) killPlayer('被埋在洞裡');
        enemies.forEach(function (e) {
          var ec = centerTile(e);
          if (ec[0] === hx && ec[1] === hy && e.respawnT <= 0) {
            score += 75; stats();
            e.respawnT = 2.5; e.trapped = 0; e.carry = false;
            e.x = -10; e.y = -10;
            sfx('boom');
          }
        });
      }
    });
    if (state === 'clear') {
      stateT -= dt;
      if (stateT <= 0) { stage++; loadStage(); }
      return;
    }
    if (state === 'dying') {
      stateT -= dt;
      if (stateT <= 0) loadStage();
      return;
    }
    if (state !== 'play') return;
    var dir = held.length ? held[held.length - 1] : -1;
    moveActor(player, dir, dt);
    // 撿金塊
    var pc = centerTile(player), pk = pc[0] + ',' + pc[1];
    if (golds[pk]) {
      delete golds[pk]; goldLeft--;
      score += 250; sfx('good'); buzz(12);
      if (goldLeft <= 0) {
        exitOpen = true;
        gMsg('金塊收齊了！爬到頂端出口', 'win');
        sfx('level'); burst(30);
      }
      stats();
    }
    if (exitOpen && pc[1] <= 0 && tile(pc[0], 0) === 'X') { stageClear(); return; }
    if (player.y > ROWS) { killPlayer('掉下去了'); return; }
    enemies.forEach(function (e) {
      if (e.respawnT > 0) {
        e.respawnT -= dt;
        if (e.respawnT <= 0) {
          var sp = eSpawns[Math.floor(Math.random() * eSpawns.length)];
          e.x = sp[0] + 0.11; e.y = sp[1] + 0.05; e.vy = 0; e.path = null;
        }
        return;
      }
      var ec = centerTile(e);
      if (holes[ec[0] + ',' + ec[1]] && supported(e)) {
        // 掉進洞裡被困住
        if (!e.trapped) {
          e.trapped = 2.6;
          if (e.carry) {
            e.carry = false;
            var gk = ec[0] + ',' + (ec[1] - 1);
            if (!golds[gk]) { golds[gk] = 1; goldLeft++; exitOpen = false; stats(); }
          }
          sfx('pop');
        }
        e.trapped -= dt;
        if (e.trapped <= 0) {
          e.trapped = 0;
          moveActor(e, 0, dt); // 爬出洞
          if (!inHole(e)) e.path = null;
          else e.trapped = 0.3;
        }
        return;
      }
      e.trapped = 0;
      // 敵人撿金塊
      var ek = ec[0] + ',' + ec[1];
      if (golds[ek] && !e.carry) {
        delete golds[ek]; e.carry = true; goldLeft--; stats();
      }
      moveActor(e, enemyDir(e, dt), dt);
      if (e.y > ROWS) { e.respawnT = 2; e.x = -10; e.y = -10; e.carry = false; }
    });
    // 保險：金塊全被守衛帶走又遺失時，出口照樣開
    if (!exitOpen && goldLeft <= 0 && !Object.keys(golds).length &&
        !enemies.some(function (e) { return e.carry; })) {
      exitOpen = true;
      gMsg('金塊收齊了！爬到頂端出口', 'win');
    }
    // 被抓到（站在敵人頭上不算）
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.respawnT > 0 || e.trapped) continue;
      var dx = Math.abs((e.x + e.w / 2) - (player.x + player.w / 2));
      var dy = (player.y + player.h) - e.y;
      if (dx < 0.55 && Math.abs((e.y + e.h / 2) - (player.y + player.h / 2)) < 0.62 && dy > 0.35) {
        killPlayer('被守衛抓到了');
        return;
      }
    }
  }
  function draw() {
    if (!ctx || !cv.width || !grid.length) return;
    var W = cv.width, u = W / COLS, H = u * ROWS, x, y;
    ctx.fillStyle = '#14100C';
    ctx.fillRect(0, 0, W, H);
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      var t = grid[y][x], px = x * u, py = y * u;
      if (t === '#') {
        ctx.fillStyle = '#8A4B2A';
        ctx.fillRect(px, py, u, u);
        ctx.fillStyle = '#A85F36';
        ctx.fillRect(px + 1, py + 1, u - 2, u / 2 - 2);
        ctx.fillRect(px + 1, py + u / 2 + 1, u / 2 - 2, u / 2 - 2);
        ctx.fillRect(px + u / 2 + 1, py + u / 2 + 1, u / 2 - 2, u / 2 - 2);
      } else if (t === 'S') {
        ctx.fillStyle = '#6E7680';
        ctx.fillRect(px, py, u, u);
        ctx.fillStyle = '#98A0AA';
        ctx.fillRect(px + 2, py + 2, u - 4, u * 0.4);
      } else if (t === 'H' || (t === 'X' && exitOpen)) {
        ctx.strokeStyle = t === 'X' ? '#FFD27A' : '#C9A86A';
        ctx.lineWidth = Math.max(2, u * 0.11);
        ctx.beginPath();
        ctx.moveTo(px + u * 0.22, py); ctx.lineTo(px + u * 0.22, py + u);
        ctx.moveTo(px + u * 0.78, py); ctx.lineTo(px + u * 0.78, py + u);
        ctx.moveTo(px + u * 0.22, py + u * 0.5); ctx.lineTo(px + u * 0.78, py + u * 0.5);
        ctx.stroke();
      } else if (t === '-') {
        ctx.strokeStyle = '#D8C9A8';
        ctx.lineWidth = Math.max(2, u * 0.1);
        ctx.beginPath();
        ctx.moveTo(px, py + u * 0.18); ctx.lineTo(px + u, py + u * 0.18);
        ctx.stroke();
      } else if (t === '0') {
        var remain = holes[x + ',' + y] || 0;
        if (remain < 0.9 && Math.floor(animT * 8) % 2 === 0) {
          ctx.fillStyle = 'rgba(168,95,54,.55)';
          ctx.fillRect(px, py, u, u);
        }
        ctx.strokeStyle = 'rgba(255,210,122,.5)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 1, py + 1, u - 2, u - 2);
      }
    }
    if (exitOpen) {
      ctx.font = Math.round(u * 0.9) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (x = 0; x < COLS; x++) if (grid[0][x] === 'X')
        ctx.fillText('🚪', (x + 0.5) * u, u * 0.55);
    }
    Object.keys(golds).forEach(function (k) {
      var p = k.split(','), gx = Number(p[0]), gy = Number(p[1]);
      var bob = Math.sin(animT * 4 + gx) * u * 0.05;
      ctx.fillStyle = '#FFD23A';
      ctx.beginPath();
      ctx.moveTo((gx + 0.5) * u, (gy + 0.18) * u + bob);
      ctx.lineTo((gx + 0.82) * u, (gy + 0.78) * u + bob);
      ctx.lineTo((gx + 0.18) * u, (gy + 0.78) * u + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFF3B0';
      ctx.beginPath();
      ctx.arc((gx + 0.42) * u, (gy + 0.5) * u + bob, u * 0.09, 0, 6.29);
      ctx.fill();
    });
    enemies.forEach(function (e) { if (e.respawnT <= 0) drawRunner(e, '#E8572A', '#7A2A14', u); });
    if (player && state !== 'dying') drawRunner(player, '#3DBB8B', '#14532D', u);
    if (state === 'ready' || state === 'over' || state === 'clear') {
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillRect(0, H * 0.4, W, H * 0.2);
      ctx.fillStyle = state === 'over' ? '#FF6B5E' : '#FFD27A';
      ctx.font = '700 ' + Math.round(u * 1.5) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(state === 'ready' ? '第 ' + stage + ' 關' :
        state === 'clear' ? '過關！' : 'GAME OVER', W / 2, H * 0.5);
    }
  }
  function drawRunner(a, color, dark, u) {
    var cx = (a.x + a.w / 2) * u, top = a.y * u;
    var legSwing = Math.sin(a.phase) * u * 0.22;
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(2.4, u * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    // 腿
    if (a.climb) {
      ctx.moveTo(cx, top + u * 0.58); ctx.lineTo(cx - u * 0.2, top + u * 0.92);
      ctx.moveTo(cx, top + u * 0.58); ctx.lineTo(cx + u * 0.2, top + u * 0.84);
    } else if (a.vy > 0.5) {
      ctx.moveTo(cx, top + u * 0.58); ctx.lineTo(cx - u * 0.24, top + u * 0.86);
      ctx.moveTo(cx, top + u * 0.58); ctx.lineTo(cx + u * 0.24, top + u * 0.86);
    } else {
      ctx.moveTo(cx, top + u * 0.58); ctx.lineTo(cx + legSwing, top + u * 0.95);
      ctx.moveTo(cx, top + u * 0.58); ctx.lineTo(cx - legSwing, top + u * 0.95);
    }
    ctx.stroke();
    // 身體
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, u * 0.24);
    ctx.beginPath();
    ctx.moveTo(cx, top + u * 0.3);
    ctx.lineTo(cx, top + u * 0.6);
    ctx.stroke();
    // 手臂（吊繩時往上抓）
    ctx.lineWidth = Math.max(2.2, u * 0.14);
    ctx.beginPath();
    if (a.climb && onRope(a)) {
      ctx.moveTo(cx, top + u * 0.36); ctx.lineTo(cx - u * 0.18, top + u * 0.05);
      ctx.moveTo(cx, top + u * 0.36); ctx.lineTo(cx + u * 0.18, top + u * 0.05);
    } else {
      ctx.moveTo(cx, top + u * 0.38); ctx.lineTo(cx - legSwing * 0.8, top + u * 0.62);
      ctx.moveTo(cx, top + u * 0.38); ctx.lineTo(cx + legSwing * 0.8, top + u * 0.62);
    }
    ctx.stroke();
    // 頭
    ctx.fillStyle = '#F2C894';
    ctx.beginPath();
    ctx.arc(cx + a.face * u * 0.04, top + u * 0.18, u * 0.17, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + a.face * u * 0.04, top + u * 0.14, u * 0.18, Math.PI, 0);
    ctx.fill();
    if (a.carry) {
      ctx.fillStyle = '#FFD23A';
      ctx.beginPath();
      ctx.arc(cx, top - u * 0.08, u * 0.13, 0, 6.29);
      ctx.fill();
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
    var w = Math.round(GB.clientWidth || 340), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(cv.width * ROWS / COLS);
    draw();
  }
  function startPlay() {
    if (state === 'ready') { state = 'play'; gMsg(''); sfx('good'); }
  }
  function pressDir(dir, on) {
    var i = held.indexOf(dir);
    if (on) { if (i < 0) held.push(dir); startPlay(); }
    else if (i >= 0) held.splice(i, 1);
  }
  function onKeyDown(e) {
    if (!active || paused) return;
    var k = e.key, dir = -1;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 0;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 1;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 2;
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 3;
    if (dir >= 0) { e.preventDefault(); if (!e.repeat) pressDir(dir, true); return; }
    if (k === 'z' || k === 'Z' || k === 'q' || k === 'Q') { startPlay(); dig(-1); }
    if (k === 'x' || k === 'X' || k === 'e' || k === 'E') { startPlay(); dig(1); }
  }
  function onKeyUp(e) {
    var k = e.key, dir = -1;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 0;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 1;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 2;
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 3;
    if (dir >= 0) pressDir(dir, false);
  }
  function holdBtn(cls, label, aria, down, up) {
    var b = el('button', cls, null);
    b.type = 'button'; b.textContent = label;
    b.setAttribute('aria-label', aria);
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.classList.add('on'); down(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      b.addEventListener(ev, function (e) { e.preventDefault(); b.classList.remove('on'); if (up) up(); });
    });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }
  return {
    hint: '方向鍵／WASD 或左下方向鍵移動爬梯，右下「挖左／挖右」（鍵盤 Z／X）挖洞困住守衛。收集全部金塊後頂端出口會出現，爬上去過關。洞會回復，別被埋住；守衛會撿金塊，掉進洞會掉出來。',
    mount: function () {
      GB.classList.add('lode');
      cv = el('canvas', 'blode', GB);
      ctx = cv.getContext('2d');
      var pad = el('div', 'tankpad', GB);
      var dpad = el('div', 'dpad', pad);
      [[0, 'du', '▲', '上'], [3, 'dl', '◀', '左'], [1, 'dr', '▶', '右'], [2, 'dd', '▼', '下']].forEach(function (d) {
        dpad.appendChild(holdBtn(d[1], d[2], d[3],
          function () { pressDir(d[0], true); },
          function () { pressDir(d[0], false); }));
      });
      el('div', 'tankmid', pad).textContent = '收集金塊，爬到出口';
      var digs = el('div', 'digbtns', pad);
      digs.appendChild(holdBtn('digbtn', '⛏ 挖左', '挖左邊的洞', function () { startPlay(); dig(-1); }));
      digs.appendChild(holdBtn('digbtn', '挖右 ⛏', '挖右邊的洞', function () { startPlay(); dig(1); }));
      active = true; paused = false; held = [];
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('keyup', onKeyUp);
      window.addEventListener('resize', fit);
    },
    reset: function () {
      stage = 1; score = 0; lives = 5;
      loadStage();
      fit();
      draw();
      cancelAnimationFrame(raf);
      lastT = 0;
      raf = requestAnimationFrame(loop);
    },
    dir: function () { startPlay(); },
    stop: function () { paused = true; held = []; },
    resume: function () { paused = false; lastT = 0; fit(); },
    kill: function () {
      active = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', fit);
      GB.classList.remove('lode');
      cv = null; ctx = null;
    }
  };
})();
