/* gsud — 由 index.html 拆出，懶載入 */
GAMES.gsud = (function () {
  var LV = [['入門', 58], ['超簡單', 50], ['簡單', 42], ['普通', 34], ['難', 28]];
  var sol = [], puz = [], val = [], note = [], cells = [], diffBtns = [], padBtns = [];
  var sel = -1, secs = 0, timer = 0, started = false, done = false, noteMode = false, ready = false;

  function cand(g, i) {
    var r = Math.floor(i / 9), c = i % 9, used = {}, k, br, bc, rr, cc, out = [];
    for (k = 0; k < 9; k++) { used[g[r * 9 + k]] = 1; used[g[k * 9 + c]] = 1; }
    br = Math.floor(r / 3) * 3; bc = Math.floor(c / 3) * 3;
    for (rr = 0; rr < 3; rr++) for (cc = 0; cc < 3; cc++) used[g[(br + rr) * 9 + bc + cc]] = 1;
    for (k = 1; k <= 9; k++) if (!used[k]) out.push(k);
    return out;
  }
  function mix(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function fill(g, i) {
    while (i < 81 && g[i]) i++;
    if (i >= 81) return true;
    var cs = mix(cand(g, i)), k;
    for (k = 0; k < cs.length; k++) {
      g[i] = cs[k];
      if (fill(g, i + 1)) return true;
    }
    g[i] = 0;
    return false;
  }
  // 解的數量，最多數到 limit（只要知道是不是唯一解）
  function nsol(g, limit) {
    var i, best = -1, bn = 10, cs;
    for (i = 0; i < 81; i++) {
      if (g[i]) continue;
      cs = cand(g, i);
      if (cs.length < bn) { bn = cs.length; best = i; if (bn <= 1) break; }
    }
    if (best < 0) return 1;
    if (bn === 0) return 0;
    cs = cand(g, best);
    var n = 0;
    for (i = 0; i < cs.length; i++) {
      g[best] = cs[i];
      n += nsol(g, limit - n);
      g[best] = 0;
      if (n >= limit) break;
    }
    return n;
  }
  function make() {
    var g = [], i;
    for (i = 0; i < 81; i++) g.push(0);
    fill(g, 0);
    sol = g.slice();
    var order = [];
    for (i = 0; i < 81; i++) order.push(i);
    mix(order);
    var cur = g.slice(), left = 81, keep = Math.max(20, LV[GAME.sudLv][1] + [8,0,-6][(window.GLEVEL?GLEVEL():1)]);
    for (i = 0; i < order.length && left > keep; i++) {
      var p = order[i], v = cur[p];
      if (!v) continue;
      cur[p] = 0;
      if (nsol(cur.slice(), 2) !== 1) cur[p] = v; else left--;
    }
    puz = cur;
  }
  function rel(i, j) {
    return Math.floor(i / 9) === Math.floor(j / 9) || i % 9 === j % 9 ||
      (Math.floor(Math.floor(i / 9) / 3) === Math.floor(Math.floor(j / 9) / 3) &&
       Math.floor((i % 9) / 3) === Math.floor((j % 9) / 3));
  }
  function at(i) { return puz[i] || val[i] || 0; }
  function bad(i) {
    var v = at(i), j;
    if (!v) return false;
    for (j = 0; j < 81; j++) if (j !== i && rel(i, j) && at(j) === v) return true;
    return false;
  }
  function full() {
    for (var i = 0; i < 81; i++) if (!at(i)) return false;
    return true;
  }
  function stats() {
    var k = 'gsud' + GAME.sudLv, b = GAME.best[k];
    gStats([['難度', LV[GAME.sudLv][0]], ['時間', secs + ' 秒'], ['最快', b ? b + ' 秒' : '—']]);
  }
  function padState() {
    var cnt = {}, i, v;
    for (i = 0; i < 81; i++) { v = at(i); if (v) cnt[v] = (cnt[v] || 0) + 1; }
    for (i = 0; i < 9; i++) padBtns[i].className = cnt[i + 1] >= 9 ? 'full' : '';
  }
  function draw() {
    var sv = sel >= 0 ? at(sel) : 0, i, k;
    for (i = 0; i < 81; i++) {
      var b = cells[i], fix = !!puz[i], v = at(i), cls = 'sc' + (fix ? ' fix' : '');
      if (sel >= 0 && i !== sel && rel(i, sel)) cls += ' rel';
      if (v && sv && v === sv) cls += ' same';
      if (v && bad(i)) cls += ' bad';
      if (i === sel) cls += ' sel';
      b.className = cls;
      b.children[0].textContent = v ? String(v) : '';
      var nt = b.children[1];
      nt.hidden = !!v;
      if (!v) for (k = 0; k < 9; k++) nt.children[k].textContent = (note[i] && note[i][k]) ? String(k + 1) : '';
    }
    stats();
    padState();
  }
  function tick() { if (started && !done) { secs++; stats(); } }
  function begin() { if (!timer && started && !done) timer = setInterval(tick, 1000); }
  function halt() { clearInterval(timer); timer = 0; }
  function win() {
    done = true; halt();
    var t = Math.max(1, secs), rec = gBest('gsud' + GAME.sudLv, t, true);
    sel = -1; draw();
    gMsg('解開了，' + t + ' 秒' + (rec ? '，新紀錄' : ''), 'win');
    bd('sud'); burst(44);
    addXp(10 + GAME.sudLv * 25);
  }
  function put(v) {
    if (done || sel < 0 || puz[sel]) return;
    if (noteMode && v) {
      if (!note[sel]) note[sel] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      note[sel][v - 1] = note[sel][v - 1] ? 0 : 1;
      val[sel] = 0;
      sfx('move');
    } else if (v) {
      val[sel] = val[sel] === v ? 0 : v;
      note[sel] = null;
      sfx(val[sel] && bad(sel) ? 'bad' : 'place');
    } else {
      val[sel] = 0; note[sel] = null; sfx('tap');
    }
    if (!started) { started = true; begin(); }
    draw();
    if (full()) {
      var okAll = true;
      for (var i = 0; i < 81; i++) if (bad(i)) okAll = false;
      if (okAll) win(); else gMsg('填滿了，但有重複的數字', 'lose');
    }
  }
  function pick(i) {
    sel = i; sfx('tap');
    if (!started) { started = true; begin(); }
    draw();
  }
  function setLv(n) {
    GAME.sudLv = n;
    diffBtns.forEach(function (b, k) { b.setAttribute('aria-pressed', String(k === n)); });
    save();
    API.reset();
  }
  var API = {
    hint: '點空格再按下面的數字；同一個數字再按一次可以清掉。按「筆記」可以在格子裡記候選數字。每列、每行、每宮都要有 1～9，重複的會變紅色。',
    flagBtn: true,
    flagLabel: '筆記',
    setFlag: function (v) { noteMode = !!v; },
    mount: function () {
      GB.classList.add('sud');
      var root = el('div', 'bsud', GB);
      var dif = el('div', 'sdiff', root);
      dif.setAttribute('role', 'group');
      dif.setAttribute('aria-label', '難度');
      diffBtns = [];
      LV.forEach(function (d, k) {
        var b = el('button', '', dif);
        b.type = 'button';
        b.textContent = d[0];
        b.setAttribute('aria-pressed', String(k === GAME.sudLv));
        b.addEventListener('click', function () { if (GAME.sudLv !== k) setLv(k); });
        diffBtns.push(b);
      });
      var grid = el('div', 'sgrid', root), i, k;
      cells = [];
      for (i = 0; i < 81; i++) cells.push(null);
      for (var blk = 0; blk < 9; blk++) {
        var bx = el('div', 'sblk', grid);
        for (k = 0; k < 9; k++) {
          var r = Math.floor(blk / 3) * 3 + Math.floor(k / 3), c = (blk % 3) * 3 + (k % 3), idx = r * 9 + c;
          var b = el('button', 'sc', bx);
          b.type = 'button';
          b.setAttribute('data-i', String(idx));
          el('span', '', b);
          var nt = el('span', 'nt', b);
          for (var m = 0; m < 9; m++) el('i', '', nt);
          cells[idx] = b;
        }
      }
      grid.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.sc') : null;
        if (b) pick(Number(b.getAttribute('data-i')));
      });
      var pad = el('div', 'spad', root);
      padBtns = [];
      for (i = 1; i <= 9; i++) {
        (function (n) {
          var b = el('button', '', pad);
          b.type = 'button';
          b.textContent = String(n);
          b.addEventListener('click', function () { put(n); });
          padBtns.push(b);
        })(i);
      }
      var cl = el('button', 'cl', pad);
      cl.type = 'button';
      cl.textContent = '清除';
      cl.addEventListener('click', function () { put(0); });
      ready = true;
    },
    reset: function () {
      if (!ready) return;
      gMsg('出題中…');
      halt();
      sel = -1; secs = 0; started = false; done = false;
      val = []; note = [];
      for (var i = 0; i < 81; i++) { val.push(0); note.push(null); }
      make();
      draw();
      gMsg('');
    },
    // 方向鍵移動游標
    dir: function (d) {
      if (sel < 0) { pick(40); return; }
      var r = Math.floor(sel / 9), c = sel % 9;
      if (d === 0) r = (r + 8) % 9;
      else if (d === 1) c = (c + 1) % 9;
      else if (d === 2) r = (r + 1) % 9;
      else c = (c + 8) % 9;
      pick(r * 9 + c);
    },
    typeKey: function (k) {
      if (k >= '1' && k <= '9') { put(Number(k)); return true; }
      if (k === '0' || k === 'Backspace' || k === 'Delete') { put(0); return true; }
      if (k === 'n' || k === 'N') { GFLAG.click(); return true; }
      return false;
    },
    stop: halt,
    resume: begin,
    kill: function () { halt(); GB.classList.remove('sud'); }
  };
  return API;
})();
