/* gbat — 由 index.html 拆出，懶載入 */
GAMES.gbat = (function () {
  var PITCHES = 10, HIT = 0.86;
  var cv, ctx, raf, last, t, dur, live, judged, pitch, score, hr, over, swingAt, waitT;
  function fit() {
    if (!cv) return;
    var w = Math.round(GB.clientWidth || 300), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(100, Math.round(w * dpr));
    cv.height = cv.width;
    paint();
  }
  function paint() {
    if (!ctx) return;
    var w = cv.width, h = cv.height, cx = w / 2;
    ctx.clearRect(0, 0, w, h);
    // 打擊道
    ctx.fillStyle = cssVar('--field') || '#fff';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(w * 0.3, 0, w * 0.4, h);
    ctx.globalAlpha = 1;
    // 好球帶
    var hy = h * HIT, acc = cssVar('--accent') || '#0B6B4E';
    ctx.fillStyle = acc;
    ctx.globalAlpha = 0.16;
    ctx.fillRect(w * 0.18, hy - h * 0.045, w * 0.64, h * 0.09);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = acc;
    ctx.lineWidth = Math.max(2, w * 0.006);
    ctx.beginPath(); ctx.moveTo(w * 0.18, hy); ctx.lineTo(w * 0.82, hy); ctx.stroke();
    // 本壘板
    ctx.fillStyle = cssVar('--card') || '#fff';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.11, h * 0.945); ctx.lineTo(cx + w * 0.11, h * 0.945);
    ctx.lineTo(cx + w * 0.11, h * 0.975); ctx.lineTo(cx, h * 0.995); ctx.lineTo(cx - w * 0.11, h * 0.975);
    ctx.closePath(); ctx.fill();
    // 球棒
    if (swingAt != null) {
      var p = Math.min(1, (performance.now() - swingAt) / 150);
      var ang = (-1.15 + 1.9 * p);
      ctx.save();
      ctx.translate(cx + w * 0.26, hy + h * 0.02);
      ctx.rotate(ang);
      ctx.strokeStyle = cssVar('--ink') || '#222';
      ctx.lineWidth = w * 0.035;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 1 - p * 0.45;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-w * 0.34, 0); ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
      if (p >= 1) swingAt = null;
    }
    // 球
    if (t != null && t <= 1.001) {
      var r = w * (0.018 + 0.042 * t), by = h * (0.03 + 0.9 * t);
      ctx.fillStyle = cssVar('--b') || '#BF4516';
      ctx.beginPath(); ctx.arc(cx, by, r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.arc(cx - r * 0.3, by - r * 0.3, r * 0.26, 0, 6.2832); ctx.fill();
    }
    gStats([['分數', String(score)], ['球數', pitch + '／' + PITCHES], ['最高', String(GAME.best.gbat)]]);
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (!last) last = ts;
    var dt = Math.min(120, ts - last);
    last = ts;
    if (live && !judged) {
      t += dt / dur;
      if (t >= 1) { t = 1; judge(true); }
    }
    paint();
  }
  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } }
  function halt() { if (raf) { cancelAnimationFrame(raf); raf = 0; } clearTimeout(waitT); waitT = 0; last = 0; }
  function nextPitch() {
    if (pitch >= PITCHES) {
      over = true; live = false; judged = true;
      gBest('gbat', score);
      paint();
      gMsg('打完 ' + PITCHES + ' 球，' + score + ' 分（全壘打 ' + hr + '）', 'win');
      return;
    }
    pitch++;
    t = 0; dur = Math.max(600, [1500,1250,1000][(window.GLEVEL?GLEVEL():1)] - (pitch - 1) * 58);
    live = true; judged = false;
    gMsg('');
  }
  function judge(passed) {
    judged = true; live = false;
    var err = Math.abs(t - HIT), txt, cls = '', pts = 0;
    if (passed) { txt = '沒揮棒'; }
    else if (err <= 0.022) { pts = 100; hr++; txt = '全壘打！＋100'; cls = 'win'; }
    else if (err <= 0.055) { pts = 40; txt = '安打 ＋40'; cls = 'win'; }
    else if (err <= 0.095) { pts = 5; txt = '界外球 ＋5'; }
    else txt = t < HIT ? '揮太早' : '揮太慢';
    score += pts;
    if (score > GAME.best.gbat) gBest('gbat', score);
    gMsg(txt, cls);
    if (pts === 100) { bd('hr'); burst(44); sfx('crack'); setTimeout(function () { sfx('win'); }, 90); }
    else if (pts > 0) sfx('crack');
    paint();
    clearTimeout(waitT);
    waitT = setTimeout(nextPitch, passed ? 650 : 900);
  }
  return {
    hint: '球往下飛，進到綠色好球帶時點畫面（或按空白鍵）揮棒。越接近中線打得越遠，一局 10 球。',
    mount: function () {
      cv = el('canvas', 'bbat', GB);
      ctx = cv.getContext('2d');
      cv.addEventListener('pointerdown', function (e) { e.preventDefault(); GBat.swing(); });
      window.addEventListener('resize', fit);
    },
    reset: function () {
      halt();
      pitch = 0; score = 0; hr = 0; over = false; live = false; judged = true;
      t = null; swingAt = null; dur = 1250;
      fit(); start();
      gMsg('準備…');
      clearTimeout(waitT);
      waitT = setTimeout(nextPitch, 850);
    },
    swing: function () {
      if (over || judged || !live) return;
      sfx('swing');
      swingAt = performance.now();
      judge(false);
    },
    stop: function () { halt(); if (!over) gMsg('已暫停，回到這頁會繼續'); },
    resume: function () { if (!over && cv) { start(); if (judged && !live) { clearTimeout(waitT); waitT = setTimeout(nextPitch, 700); } } },
    kill: function () { halt(); window.removeEventListener('resize', fit); }
  };
})();
