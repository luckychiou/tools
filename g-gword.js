/* gword — 由 index.html 拆出，懶載入 */
GAMES.gword = (function () {
  var field = null, optsBox = null, startBox = null;
  var chips = [], raf = 0, lastT = 0, active = false, paused = false;
  var state = 'ready', score = 0, lives = 3, combo = 0, correct = 0, level = 1;
  var spawnT = 0, target = null, graded = {}, usedRecent = [];
  function stats() {
    gStats([['分數', String(score)], ['連對', '×' + combo], ['生命', '♥×' + Math.max(0, lives)]]);
  }
  var GRADES = [['初級', 0.7], ['中級', 1], ['高級', 1.35]];
  function wordGrade(i) {
    var n = WORDS[i][0].length;
    return n <= 6 ? 0 : n <= 9 ? 1 : 2;
  }
  function grade() { return GAME.wordLv || 0; }
  function pickWord() {
    // 依分級篩選單字，優先出到期複習與沒學過的字；避免短時間重複
    var pool = [], i, g = grade();
    for (i = 0; i < WORDS.length; i++) {
      if (usedRecent.indexOf(i) >= 0 || wordGrade(i) > g) continue;
      if (!seen(i) || WD.srs[i][1] <= dayNo()) pool.push(i);
    }
    if (!pool.length) for (i = 0; i < WORDS.length; i++)
      if (usedRecent.indexOf(i) < 0 && wordGrade(i) <= g) pool.push(i);
    var idx = pool[Math.floor(Math.random() * pool.length)];
    usedRecent.push(idx);
    if (usedRecent.length > 24) usedRecent.shift();
    return idx;
  }
  function spawn() {
    var i = pickWord(), w = WORDS[i];
    var en2zh = Math.random() < 0.55;
    var chip = el('div', 'wdef-chip', field);
    chip.textContent = en2zh ? w[0] : w[2];
    var small = el('small', null, chip);
    small.textContent = en2zh ? w[1] + ' ' + w[5] : '選出英文';
    var c = { i: i, en2zh: en2zh, x: 18 + Math.random() * 64, y: -34,
      speed: (20 + level * 3 + Math.random() * 6) * GRADES[grade()][1] * [0.75,1,1.3][(window.GLEVEL?GLEVEL():1)], el: chip };
    chip.style.left = c.x + '%';
    chip.style.top = c.y + 'px';
    chips.push(c);
  }
  function setOptions() {
    optsBox.innerHTML = '';
    if (!target) return;
    var w = WORDS[target.i], choices = [target.i], guard = 0;
    while (choices.length < 4 && guard++ < 200) {
      var j = Math.floor(Math.random() * WORDS.length);
      if (choices.indexOf(j) < 0) choices.push(j);
    }
    choices.sort(function () { return Math.random() - 0.5; });
    choices.forEach(function (j, n) {
      var b = el('button', 'wdef-opt', optsBox);
      b.type = 'button';
      b.textContent = (n + 1) + '. ' + (target.en2zh ? WORDS[j][2] : WORDS[j][0]);
      b.setAttribute('data-j', String(j));
      b.addEventListener('click', function () { answer(j, b); });
    });
    gMsg(target.en2zh ? '「' + w[0] + '」是什麼意思？' : '「' + w[2] + '」的英文是？');
  }
  function refreshTarget() {
    var best = null;
    chips.forEach(function (c) { if (!best || c.y > best.y) best = c; });
    if (best !== target) {
      target = best;
      chips.forEach(function (c) { c.el.classList.toggle('target', c === target); });
      setOptions();
    }
  }
  function removeChip(c, boom) {
    var k = chips.indexOf(c);
    if (k >= 0) chips.splice(k, 1);
    if (boom) {
      c.el.classList.add('boom');
      setTimeout(function () { if (c.el.parentNode) c.el.parentNode.removeChild(c.el); }, 200);
    } else if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
    if (target === c) target = null;
  }
  function answer(j, btn) {
    if (state !== 'play' || !target || paused) return;
    var c = target, w = WORDS[c.i];
    if (j === c.i) {
      combo++; correct++;
      var pts = 10 * (1 + Math.min(2, Math.floor(combo / 5)));
      score += pts;
      if (score > GAME.best.gword) gBest('gword', score);
      if (!graded[c.i]) { graded[c.i] = 1; grade(c.i, true); save(); }
      sfx(combo % 5 === 0 ? 'combo' : 'crack'); buzz(10);
      speak(w[0]);
      gMsg('✅ ' + w[0] + ' ' + w[1] + ' ' + w[2] + '　+' + pts, 'win');
      if (btn) btn.classList.add('right');
      removeChip(c, true);
      if (correct % 10 === 0) { level++; sfx('level'); gMsg('⬆️ 第 ' + level + ' 級，單字掉得更快了', 'win'); }
      if (score >= 300) bd('word');
      stats();
      refreshTarget();
    } else {
      combo = 0;
      if (!graded[c.i]) { graded[c.i] = 1; grade(c.i, false); save(); }
      sfx('bad'); buzz([15, 40, 15]);
      if (btn) { btn.classList.add('wrong'); setTimeout(function () { btn.classList.remove('wrong'); }, 350); }
      gMsg('❌ 再想想，「' + (c.en2zh ? w[0] : w[2]) + '」…', 'lose');
      stats();
    }
  }
  function miss(c) {
    var w = WORDS[c.i];
    lives--; combo = 0;
    if (!graded[c.i]) { graded[c.i] = 1; grade(c.i, false); save(); }
    sfx('boom'); buzz([40, 60, 40]);
    removeChip(c, false);
    stats();
    if (lives <= 0) {
      state = 'over';
      gBest('gword', score);
      optsBox.innerHTML = '';
      gMsg('基地被攻陷，' + score + ' 分、答對 ' + correct + ' 字。按「新遊戲」再來', 'lose');
      addXp(8 + correct);
    } else {
      gMsg('💥 ' + w[0] + ' ' + w[1] + ' ' + w[2] + '，剩 ' + lives + ' 條命', 'lose');
      refreshTarget();
    }
  }
  function update(dt) {
    if (state !== 'play') return;
    spawnT -= dt;
    var interval = Math.max(1.0, (2.6 - level * 0.16) / GRADES[grade()][1]);
    if (spawnT <= 0 && chips.length < 4) { spawn(); spawnT = interval; }
    var H = field.clientHeight || 360, line = H - 30;
    for (var k = chips.length - 1; k >= 0; k--) {
      var c = chips[k];
      c.y += c.speed * dt;
      c.el.style.top = c.y + 'px';
      if (c.y >= line) { miss(c); if (state !== 'play') return; }
    }
    refreshTarget();
  }
  function loop(ts) {
    if (!active) return;
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.05, lastT ? (ts - lastT) / 1000 : 0.016);
    lastT = ts;
    if (!paused) update(dt);
  }
  function start() {
    if (state !== 'ready') return;
    state = 'play';
    startBox.hidden = true;
    spawnT = 0;
    sfx('good');
    gMsg('單字掉下來了，選正確答案擊落它！');
  }
  return {
    hint: '英文單字會從上方掉下來，點下方正確的中文意思（或英文）擊落它，別讓它碰到基地。答對會唸出發音，答對／答錯都會記進單字複習排程。鍵盤按 1～4 也可以作答。',
    mount: function () {
      GB.classList.add('word');
      var lvs = el('div', 'wdef-lvs', GB);
      GRADES.forEach(function (gr, gi) {
        var b = el('button', 'wdef-lv', lvs);
        b.type = 'button'; b.textContent = gr[0];
        b.setAttribute('aria-pressed', String(grade() === gi));
        b.addEventListener('click', function () {
          GAME.wordLv = gi; save();
          Array.prototype.forEach.call(lvs.children, function (x, xi) {
            x.setAttribute('aria-pressed', String(xi === gi));
          });
          sfx('tap');
          gMsg('已切換到' + gr[0] + '，按「新遊戲」重新開始');
        });
      });
      field = el('div', 'wdef-field', GB);
      el('div', 'wdef-base', field).textContent = '🏰';
      startBox = el('div', 'wdef-start', field);
      var sb = el('button', null, startBox);
      sb.type = 'button'; sb.textContent = '▶ 開始防衛';
      sb.addEventListener('click', start);
      optsBox = el('div', 'wdef-opts', GB);
      active = true; paused = false;
    },
    reset: function () {
      chips.forEach(function (c) { if (c.el.parentNode) c.el.parentNode.removeChild(c.el); });
      chips = []; target = null; graded = {}; usedRecent = [];
      score = 0; lives = 3; combo = 0; correct = 0; level = 1; spawnT = 0;
      state = 'ready';
      if (startBox) startBox.hidden = false;
      if (optsBox) optsBox.innerHTML = '';
      stats();
      gMsg('按「開始防衛」，用正確答案擊落掉下來的單字');
      cancelAnimationFrame(raf);
      lastT = 0;
      raf = requestAnimationFrame(loop);
    },
    typeKey: function (k) {
      var n = parseInt(k, 10);
      if (state === 'ready' && (k === ' ' || k === 'Enter')) { start(); return true; }
      if (n >= 1 && n <= 4 && optsBox && optsBox.children[n - 1]) {
        optsBox.children[n - 1].click();
        return true;
      }
      return false;
    },
    stop: function () { paused = true; },
    resume: function () { paused = false; lastT = 0; },
    kill: function () {
      active = false;
      cancelAnimationFrame(raf);
      GB.classList.remove('word');
      field = null; optsBox = null; startBox = null; chips = []; target = null;
    }
  };
})();
