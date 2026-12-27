/* gsnake — 由 index.html 拆出，懶載入 */
GAMES.gsnake = (function () {
  var N = 17, cv, ctx, body, dir, pend, food, timer, score, dead, run, speed;
  function cell() { return cv.width / N; }
  function paint() {
    if (!ctx) return;
    var s = cell(), i;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = cssVar('--field') || '#fff';
    for (i = 0; i < N * N; i++) {
      if ((Math.floor(i / N) + (i % N)) % 2) continue;
      ctx.globalAlpha = 0.45;
      ctx.fillRect((i % N) * s, Math.floor(i / N) * s, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = cssVar('--b') || '#BF4516';
    ctx.beginPath();
    ctx.arc((food % N + 0.5) * s, (Math.floor(food / N) + 0.5) * s, s * 0.32, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = cssVar('--accent') || '#0B6B4E';
    for (i = 0; i < body.length; i++) {
      ctx.globalAlpha = i === 0 ? 1 : 0.82;
      var p = s * (i === 0 ? 0.06 : 0.13);
      ctx.fillRect((body[i] % N) * s + p, Math.floor(body[i] / N) * s + p, s - 2 * p, s - 2 * p);
    }
    ctx.globalAlpha = 1;
    if (score > GAME.best.gsnake) gBest('gsnake', score);
    gStats([['分數', String(score)], ['最高', String(GAME.best.gsnake)]]);
  }
  function drop() {
    var free = [], i;
    for (i = 0; i < N * N; i++) if (body.indexOf(i) < 0) free.push(i);
    food = free.length ? free[Math.floor(Math.random() * free.length)] : -1;
  }
  function step() {
    dir = pend;
    var h = body[0], r = Math.floor(h / N), c = h % N;
    if (dir === 0) r--; else if (dir === 1) c++; else if (dir === 2) r++; else c--;
    if (r < 0 || c < 0 || r >= N || c >= N) return stop(true);
    var nh = r * N + c;
    if (body.indexOf(nh) >= 0 && nh !== body[body.length - 1]) return stop(true);
    body.unshift(nh);
    if (nh === food) {
      score += 10;
      sfx('eat'); buzz(12);
      speed = Math.max(70, speed - 4);
      clearInterval(timer); timer = setInterval(step, speed);
      drop();
    } else body.pop();
    paint();
  }
  function stop(lost) {
    clearInterval(timer); timer = 0; run = false;
    if (lost) {
      dead = true;
      gBest('gsnake', score);
      paint();
      gMsg('撞到了，' + score + ' 分', 'lose');
      if (score >= 30) bd('snake');
    }
  }
  function go() {
    if (dead || run) return;
    run = true;
    clearInterval(timer);
    timer = setInterval(step, speed);
    gMsg('');
  }
  function fit() {
    if (!cv) return;
    var w = Math.round(GB.clientWidth || 300), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(100, Math.round(w * dpr));
    cv.height = cv.width;
    paint();
  }
  return {
    hint: '滑動螢幕或按方向鍵控制方向，吃到橘點會變長，撞牆或咬到自己就結束。',
    mount: function () {
      cv = el('canvas', 'bsnake', GB);
      ctx = cv.getContext('2d');
      onSwipe(cv, this.dir);
      window.addEventListener('resize', fit);
    },
    reset: function () {
      body = [8 * N + 8, 8 * N + 7, 8 * N + 6];
      dir = pend = 1; score = 0; dead = false; run = false; speed = [190,150,115][(window.GLEVEL?GLEVEL():1)];
      clearInterval(timer); timer = 0;
      drop(); fit();
      gMsg('滑動或按方向鍵開始');
    },
    dir: function (d) {
      if (dead || !cv) return;
      if ((d === 0 && dir === 2) || (d === 2 && dir === 0) || (d === 1 && dir === 3) || (d === 3 && dir === 1)) return;
      if (d !== pend) sfx('move');
      pend = d;
      go();
    },
    stop: function () { if (run) { clearInterval(timer); timer = 0; run = false; gMsg('已暫停，滑動或按方向鍵繼續'); } },
    kill: function () { clearInterval(timer); timer = 0; run = false; window.removeEventListener('resize', fit); }
  };
})();
