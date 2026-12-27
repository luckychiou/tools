/* gmatch — 由 index.html 拆出，懶載入 */
GAMES.gmatch = (function () {
  var N = 8, K = 6, MOVES = 30, g, root, score, left, sel, busy, dead;
  var HUE = [150, 45, 0, 265, 200, 320], SYM = ['●', '◆', '▲', '■', '★', '✚'];
  function at(r, c) { return (r < 0 || c < 0 || r >= N || c >= N) ? -1 : g[r * N + c]; }
  function runs() {
    var hit = {}, r, c, i, k;
    for (r = 0; r < N; r++) for (c = 0; c < N - 2; c++) {
      k = at(r, c);
      if (k < 0) continue;
      if (at(r, c + 1) === k && at(r, c + 2) === k) for (i = 0; i < 3; i++) hit[r * N + c + i] = 1;
    }
    for (c = 0; c < N; c++) for (r = 0; r < N - 2; r++) {
      k = at(r, c);
      if (k < 0) continue;
      if (at(r + 1, c) === k && at(r + 2, c) === k) for (i = 0; i < 3; i++) hit[(r + i) * N + c] = 1;
    }
    return Object.keys(hit).map(Number);
  }
  function draw(marks) {
    for (var i = 0; i < N * N; i++) {
      var b = root.children[i], v = g[i];
      b.textContent = v < 0 ? '' : SYM[v];
      b.className = 'mt' + (i === sel ? ' sel' : '') + (marks && marks.indexOf(i) >= 0 ? ' gone' : '');
      if (v < 0) b.style.visibility = 'hidden';
      else { b.style.visibility = ''; b.style.setProperty('--h', String(HUE[v])); }
    }
    if (score > GAME.best.gmatch) gBest('gmatch', score);
    gStats([['分數', String(score)], ['剩餘', String(left) + ' 步'], ['最高', String(GAME.best.gmatch)]]);
  }
  function fall() {
    for (var c = 0; c < N; c++) {
      var w = N - 1;
      for (var r = N - 1; r >= 0; r--) if (g[r * N + c] >= 0) { g[w * N + c] = g[r * N + c]; w--; }
      for (; w >= 0; w--) g[w * N + c] = Math.floor(Math.random() * K);
    }
  }
  function resolve(chain) {
    var hit = runs();
    if (!hit.length) {
      busy = false;
      if (!movable()) { shuffle(); draw(); }
      if (left <= 0) {
        dead = true; gBest('gmatch', score);
        gMsg('步數用完，' + score + ' 分', 'lose');
      }
      return;
    }
    score += hit.length * 10 * chain;
    sfx(chain > 1 ? 'combo' : 'clear');
    draw(hit);
    if (chain > 1) { gMsg('連鎖 ×' + chain, 'win'); sfx('combo'); if (chain >= 3) bd('chain'); }
    setTimeout(function () {
      hit.forEach(function (i) { g[i] = -1; });
      fall();
      draw();
      setTimeout(function () { resolve(chain + 1); }, 110);
    }, 140);
  }
  function wouldMatch(a, b) {
    var t = g[a]; g[a] = g[b]; g[b] = t;
    var ok = runs().length > 0;
    t = g[a]; g[a] = g[b]; g[b] = t;
    return ok;
  }
  function movable() {
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var i = r * N + c;
      if (c + 1 < N && wouldMatch(i, i + 1)) return true;
      if (r + 1 < N && wouldMatch(i, i + N)) return true;
    }
    return false;
  }
  function shuffle() {
    do {
      for (var i = 0; i < N * N; i++) g[i] = Math.floor(Math.random() * K);
    } while (runs().length || !movable());
  }
  function tap(i) {
    if (busy || dead) return;
    if (sel < 0) { sel = i; sfx('tap'); draw(); return; }
    if (sel === i) { sel = -1; draw(); return; }
    var a = sel, r1 = Math.floor(a / N), c1 = a % N, r2 = Math.floor(i / N), c2 = i % N;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) { sel = i; sfx('tap'); draw(); return; }
    sel = -1;
    if (!wouldMatch(a, i)) {
      sfx('bad');
      draw();
      root.children[a].classList.add('nope');
      root.children[i].classList.add('nope');
      setTimeout(function () { draw(); }, 240);
      return;
    }
    var t = g[a]; g[a] = g[i]; g[i] = t;
    left--; busy = true;
    draw();
    gMsg('');
    setTimeout(function () { resolve(1); }, 90);
  }
  return {
    hint: '點兩個相鄰的方塊交換，連成三個以上同樣的圖案就會消除，一共 30 步。',
    mount: function () {
      root = el('div', 'bmatch', GB);
      for (var i = 0; i < N * N; i++) {
        var b = el('button', 'mt', root);
        b.type = 'button';
        b.setAttribute('data-i', String(i));
      }
      root.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.mt') : null;
        if (b) tap(Number(b.getAttribute('data-i')));
      });
    },
    reset: function () {
      g = []; for (var i = 0; i < N * N; i++) g.push(0);
      score = 0; left = [40,30,22][(window.GLEVEL?GLEVEL():1)]; sel = -1; busy = false; dead = false;
      shuffle(); draw(); gMsg('');
    }
  };
})();
