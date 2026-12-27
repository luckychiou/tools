/* gsol — 由 index.html 拆出，懶載入 */
GAMES.gsol = (function () {
  var SUITS = ['♠', '♥', '♦', '♣'], SUITN = ['黑桃', '紅心', '方塊', '梅花'];
  var RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var stock = [], waste = [], found = [[], [], [], []], tab = [[], [], [], [], [], [], []];
  var sel = null, hintFrom = null, hintTo = null, moves = 0, secs = 0;
  var started = false, done = false, timer = 0, hist = [], autoT = 0, root = null;
  function red(c) { return c.s === 1 || c.s === 2; }
  function name(c) { return SUITN[c.s] + ' ' + RANKS[c.r]; }
  function top(a) { return a.length ? a[a.length - 1] : null; }
  function fmt(t) { return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  function stats() {
    var b = GAME.best.gsol;
    gStats([['步數', String(moves)], ['時間', fmt(secs)], ['最快', b ? fmt(b) : '—']]);
  }
  function snap() {
    return JSON.stringify({ stock: stock, waste: waste, found: found, tab: tab, moves: moves });
  }
  function pushHist() {
    hist.push(snap());
    if (hist.length > 300) hist.shift();
  }
  function begin() { if (!timer && started && !done) timer = setInterval(function () { secs++; stats(); }, 1000); }
  function halt() { clearInterval(timer); timer = 0; }
  function touch() { if (!started) { started = true; begin(); } }
  function canFound(c, f) {
    var t = top(found[f]);
    if (!t) return c.r === 1;
    return t.s === c.s && c.r === t.r + 1;
  }
  function foundFor(c) {
    for (var f = 0; f < 4; f++) if (canFound(c, f)) return f;
    return -1;
  }
  function canTab(c, col) {
    var t = top(tab[col]);
    if (!t) return c.r === 13;
    return t.up && red(t) !== red(c) && c.r === t.r - 1;
  }
  function movable(col, idx) {
    var a = tab[col], i;
    if (idx < 0 || idx >= a.length || !a[idx].up) return false;
    for (i = idx; i < a.length - 1; i++) {
      if (!a[i + 1].up || red(a[i]) === red(a[i + 1]) || a[i + 1].r !== a[i].r - 1) return false;
    }
    return true;
  }
  function selCards() {
    if (!sel) return [];
    if (sel.from === 'waste') return waste.length ? [top(waste)] : [];
    if (sel.from === 'found') return found[sel.col].length ? [top(found[sel.col])] : [];
    return tab[sel.col].slice(sel.idx);
  }
  function takeSel() {
    var cards;
    if (sel.from === 'waste') cards = [waste.pop()];
    else if (sel.from === 'found') cards = [found[sel.col].pop()];
    else {
      cards = tab[sel.col].splice(sel.idx);
      var t = top(tab[sel.col]);
      if (t && !t.up) t.up = true;
    }
    return cards;
  }
  function foundCount() {
    return found[0].length + found[1].length + found[2].length + found[3].length;
  }
  function afterMove() {
    moves++; sel = null; hintFrom = null; hintTo = null;
    touch(); draw(); stats();
    if (foundCount() === 52) { win(); return; }
    // 牌堆與棄牌都空了、桌面全翻開，就自動收完
    if (!stock.length && !waste.length && tab.every(function (a) {
      return a.every(function (c) { return c.up; });
    })) autoCollect(true);
  }
  function win() {
    done = true; halt();
    clearInterval(autoT); autoT = 0;
    var t = Math.max(1, secs), rec = gBest('gsol', t, true);
    draw(); stats();
    gMsg('接龍完成了，' + moves + ' 步、' + fmt(t) + (rec ? '，新紀錄' : ''), 'win');
    bd('sol'); burst(52); addXp(60);
  }
  function moveToTab(col) {
    var cards = selCards();
    if (!cards.length || (sel.from === 'tab' && sel.col === col)) return false;
    if (!canTab(cards[0], col)) return false;
    pushHist();
    tab[col] = tab[col].concat(takeSel());
    sfx('place'); buzz(8);
    afterMove();
    return true;
  }
  function moveToFound(f) {
    var cards = selCards();
    if (cards.length !== 1) return false;
    if (f < 0) f = foundFor(cards[0]);
    if (f < 0 || !canFound(cards[0], f)) return false;
    if (sel.from === 'found' && sel.col === f) return false;
    pushHist();
    found[f].push(takeSel()[0]);
    sfx('good'); buzz(8);
    afterMove();
    return true;
  }
  // 點已選的單張牌再點一次：自動找位置（先收牌區、再桌面）
  function autoMove() {
    var cards = selCards();
    if (cards.length !== 1) return false;
    if (sel.from !== 'found' && moveToFound(-1)) return true;
    for (var col = 0; col < 7; col++) {
      if (sel.from === 'tab' && sel.col === col) continue;
      if (canTab(cards[0], col)) return moveToTab(col);
    }
    return false;
  }
  function sameSel(a, b) {
    return a && b && a.from === b.from && a.col === b.col && a.idx === b.idx;
  }
  function pick(next) {
    hintFrom = null; hintTo = null;
    if (sameSel(sel, next)) {
      var cards = selCards();
      if (cards.length === 1 && autoMove()) return;
      sel = null; sfx('tap'); draw();
      return;
    }
    sel = next; sfx('tap'); draw();
  }
  function drawStock() {
    if (done || autoT) return;
    if (!stock.length && !waste.length) return;
    pushHist();
    sel = null; hintFrom = null; hintTo = null;
    if (!stock.length) {
      stock = waste.reverse();
      stock.forEach(function (c) { c.up = false; });
      waste = [];
      sfx('move');
    } else {
      var n = Math.min(GAME.solDraw === 3 ? 3 : 1, stock.length);
      for (var i = 0; i < n; i++) { var c = stock.pop(); c.up = true; waste.push(c); }
      sfx('move'); buzz(6);
    }
    moves++; touch(); draw(); stats();
  }
  function undo() {
    if (!hist.length || autoT) { if (!hist.length) gMsg('沒有可以復原的步'); return; }
    var s = JSON.parse(hist.pop());
    stock = s.stock; waste = s.waste; found = s.found; tab = s.tab; moves = s.moves;
    sel = null; hintFrom = null; hintTo = null; done = false;
    sfx('move'); draw(); stats(); gMsg('');
    begin();
  }
  function findHint() {
    var col, idx, f, c;
    // 1. 桌面／棄牌頂牌收進收牌區
    for (col = 0; col < 7; col++) {
      c = top(tab[col]);
      if (c && c.up && foundFor(c) >= 0)
        return { from: { from: 'tab', col: col, idx: tab[col].length - 1 }, to: { from: 'found', col: foundFor(c) }, msg: name(c) + ' 可以收進右上收牌區' };
    }
    c = top(waste);
    if (c && foundFor(c) >= 0)
      return { from: { from: 'waste', col: 0, idx: waste.length - 1 }, to: { from: 'found', col: foundFor(c) }, msg: '棄牌 ' + name(c) + ' 可以收進右上收牌區' };
    // 2. 桌面移牌，優先能翻開蓋牌的
    var best = null;
    for (col = 0; col < 7; col++) {
      for (idx = 0; idx < tab[col].length; idx++) {
        if (!movable(col, idx)) continue;
        c = tab[col][idx];
        for (var d = 0; d < 7; d++) {
          if (d === col || !canTab(c, d)) continue;
          if (!tab[d].length && idx === 0) continue; // 整列 K 搬去空列沒意義
          var reveal = idx > 0 && !tab[col][idx - 1].up;
          var h = { from: { from: 'tab', col: col, idx: idx }, to: { from: 'tab', col: d },
            msg: name(c) + (tab[d].length ? ' 移到 ' + name(top(tab[d])) + ' 上' : ' 移到空列') + (reveal ? '，可以翻開下面的牌' : '') };
          if (reveal) return h;
          if (!best) best = h;
        }
      }
    }
    if (best) return best;
    // 3. 棄牌移到桌面
    c = top(waste);
    if (c) for (col = 0; col < 7; col++) if (canTab(c, col))
      return { from: { from: 'waste', col: 0, idx: waste.length - 1 }, to: { from: 'tab', col: col },
        msg: '棄牌 ' + name(c) + (tab[col].length ? ' 移到 ' + name(top(tab[col])) + ' 上' : ' 移到空列') };
    // 4. 收牌區的牌移回桌面（偶爾需要）
    for (f = 0; f < 4; f++) {
      c = top(found[f]);
      if (!c) continue;
      for (col = 0; col < 7; col++) if (canTab(c, col))
        return { from: { from: 'found', col: f, idx: found[f].length - 1 }, to: { from: 'tab', col: col },
          msg: '收牌區的 ' + name(c) + ' 可以移回 ' + name(top(tab[col])) + ' 上' };
    }
    // 5. 翻牌堆
    if (stock.length) return { from: { from: 'stock', col: 0 }, to: null, msg: '點左上牌堆翻牌' };
    if (waste.length) return { from: { from: 'stock', col: 0 }, to: null, msg: '點左上空位，把棄牌翻回牌堆再翻一輪' };
    return null;
  }
  function hint() {
    if (done || autoT) return;
    var h = findHint();
    sel = null;
    if (!h) { hintFrom = null; hintTo = null; draw(); gMsg('看不到可移的牌，開新局試試'); sfx('bad'); return; }
    hintFrom = h.from; hintTo = h.to;
    sfx('tap'); draw(); gMsg('提示：' + h.msg);
  }
  function autoStep() {
    var col, c, f;
    c = top(waste);
    if (c && (f = foundFor(c)) >= 0) { found[f].push(waste.pop()); return true; }
    for (col = 0; col < 7; col++) {
      c = top(tab[col]);
      if (c && c.up && (f = foundFor(c)) >= 0) {
        found[f].push(tab[col].pop());
        var t = top(tab[col]);
        if (t && !t.up) t.up = true;
        return true;
      }
    }
    return false;
  }
  function autoCollect(free) {
    if (done || autoT) return;
    sel = null; hintFrom = null; hintTo = null;
    // 先確認真的有牌可收，避免白白記一筆復原
    var probe = top(waste), any = !!(probe && foundFor(probe) >= 0);
    if (!any) for (var col = 0; col < 7; col++) {
      var c = top(tab[col]);
      if (c && c.up && foundFor(c) >= 0) { any = true; break; }
    }
    if (!any) { if (!free) { gMsg('現在沒有牌可以自動收'); sfx('bad'); } draw(); return; }
    pushHist(); touch();
    if (!free) moves++;
    autoT = setInterval(function () {
      if (!autoStep()) {
        clearInterval(autoT); autoT = 0;
        draw(); stats();
        if (foundCount() === 52) win();
        return;
      }
      sfx('place');
      draw(); stats();
      if (foundCount() === 52) {
        clearInterval(autoT); autoT = 0;
        win();
      }
    }, 130);
  }
  function cardEl(c, from, col, idx) {
    var b = el('button', 'pcard' + (c.up ? (red(c) ? ' red' : '') : ' down'), null);
    b.type = 'button';
    b.setAttribute('data-from', from);
    b.setAttribute('data-col', String(col));
    b.setAttribute('data-idx', String(idx));
    if (c.up) {
      b.setAttribute('aria-label', name(c));
      var cn = el('span', 'cn', b);
      cn.textContent = RANKS[c.r] + SUITS[c.s];
      var pip = el('span', 'pip', b);
      pip.textContent = SUITS[c.s];
    } else {
      b.setAttribute('aria-label', '蓋著的牌');
    }
    var here = { from: from, col: col, idx: idx };
    if (sel && sel.from === from && sel.col === col &&
        (from === 'tab' ? idx >= sel.idx : idx === sel.idx)) b.classList.add('sel');
    if (sameSel(hintFrom, here)) b.classList.add('hint');
    return b;
  }
  function slotEl(label, from, col, aria) {
    var b = el('button', 'slot', null);
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('data-from', from);
    b.setAttribute('data-col', String(col));
    b.setAttribute('data-idx', '-1');
    b.setAttribute('aria-label', aria);
    if (hintTo && hintTo.from === from && hintTo.col === col) b.classList.add('hint');
    if (hintFrom && hintFrom.from === from && from === 'stock') b.classList.add('hint');
    return b;
  }
  function draw() {
    if (!root) return;
    while (root.firstChild) root.removeChild(root.firstChild);
    var topRow = el('div', 'soltop', root), col, i;
    // 牌堆
    var stockBox = el('div', 'solstock', topRow);
    if (stock.length) {
      var sb = cardEl({ s: 0, r: 1, up: false }, 'stock', 0, stock.length - 1);
      sb.setAttribute('aria-label', '牌堆，剩 ' + stock.length + ' 張，點一下翻牌');
      if (hintFrom && hintFrom.from === 'stock') sb.classList.add('hint');
      stockBox.appendChild(sb);
      el('span', 'cnt', stockBox).textContent = String(stock.length);
    } else {
      stockBox.appendChild(slotEl(waste.length ? '↻' : '', 'stock', 0,
        waste.length ? '把棄牌翻回牌堆' : '牌堆空了'));
    }
    // 棄牌（顯示最後三張，扇形展開）
    var wasteBox = el('div', 'solwaste', topRow);
    if (waste.length) {
      var show = waste.slice(-3);
      show.forEach(function (c, k) {
        var idx = waste.length - show.length + k;
        var ce = cardEl(c, 'waste', 0, idx);
        ce.style.left = (k * 24) + '%';
        ce.style.zIndex = String(k + 1);
        if (k < show.length - 1) ce.style.pointerEvents = 'none';
        wasteBox.appendChild(ce);
      });
    } else {
      wasteBox.appendChild(slotEl('', 'waste', 0, '棄牌區'));
    }
    el('div', '', topRow); // 空格，讓棄牌扇形有地方展開
    // 收牌區
    for (col = 0; col < 4; col++) {
      if (found[col].length) topRow.appendChild(cardEl(top(found[col]), 'found', col, found[col].length - 1));
      else topRow.appendChild(slotEl('A', 'found', col, '收牌區，從 A 開始收'));
    }
    // 桌面七列
    var tabRow = el('div', 'soltab', root);
    for (col = 0; col < 7; col++) {
      var colEl = el('div', 'solcol', tabRow);
      if (!tab[col].length) {
        colEl.appendChild(slotEl('K', 'tab', col, '空列，只能放 K'));
      } else {
        for (i = 0; i < tab[col].length; i++) colEl.appendChild(cardEl(tab[col][i], 'tab', col, i));
      }
    }
    // 控制列
    var ctl = el('div', 'solctl', root);
    function ctlBtn(label, fn) {
      var b = el('button', 'gbtn', ctl);
      b.type = 'button'; b.textContent = label;
      b.addEventListener('click', fn);
      return b;
    }
    ctlBtn('復原', undo);
    ctlBtn('提示', hint);
    ctlBtn('自動收', function () { autoCollect(false); });
    var seg = el('div', 'seg', ctl);
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', '翻牌張數');
    [1, 3].forEach(function (n) {
      var b = el('button', '', seg);
      b.type = 'button';
      b.textContent = '抽' + n + '張';
      b.setAttribute('aria-pressed', String((GAME.solDraw === 3 ? 3 : 1) === n));
      b.addEventListener('click', function () {
        if ((GAME.solDraw === 3 ? 3 : 1) === n) return;
        GAME.solDraw = n; save();
        API.reset();
        gMsg('改成抽' + n + '張，重新開局');
      });
    });
  }
  function onClick(e) {
    if (done || autoT) return;
    var b = e.target.closest ? e.target.closest('[data-from]') : null;
    if (!b) return;
    var from = b.getAttribute('data-from');
    var col = Number(b.getAttribute('data-col'));
    var idx = Number(b.getAttribute('data-idx'));
    if (from === 'stock') { drawStock(); return; }
    if (from === 'waste') {
      if (!waste.length) return;
      pick({ from: 'waste', col: 0, idx: waste.length - 1 });
      return;
    }
    if (from === 'found') {
      if (sel && selCards().length === 1 && !(sel.from === 'found' && sel.col === col)) {
        if (moveToFound(col)) return;
      }
      if (found[col].length) pick({ from: 'found', col: col, idx: found[col].length - 1 });
      else if (sel) { sfx('bad'); shake(GB); }
      return;
    }
    // 桌面
    if (sel && !(sel.from === 'tab' && sel.col === col)) {
      if (moveToTab(col)) return;
      // 移不過去就改選點到的牌（如果可以選）
      if (idx >= 0 && movable(col, idx)) { pick({ from: 'tab', col: col, idx: idx }); return; }
      sfx('bad'); shake(GB);
      return;
    }
    if (idx >= 0 && movable(col, idx)) pick({ from: 'tab', col: col, idx: idx });
  }
  var API = {
    hint: '點一張牌選起來，再點要放的位置；已選的牌再點一次會自動找位置。桌面紅黑交替、由大到小疊，空列只能放 K；右上收牌區由 A 開始同花色往上收。點左上牌堆翻牌，翻完可以再翻一輪。',
    mount: function () {
      GB.classList.add('sol');
      root = el('div', 'bsol', GB);
      root.addEventListener('click', onClick);
    },
    reset: function () {
      halt();
      clearInterval(autoT); autoT = 0;
      var deck = [], s, r, i;
      for (s = 0; s < 4; s++) for (r = 1; r <= 13; r++) deck.push({ s: s, r: r, up: false });
      for (i = deck.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1)), t = deck[i]; deck[i] = deck[j]; deck[j] = t;
      }
      tab = [[], [], [], [], [], [], []];
      for (var col = 0; col < 7; col++)
        for (i = 0; i <= col; i++) tab[col].push(deck.pop());
      tab.forEach(function (a) { top(a).up = true; });
      stock = deck; waste = []; found = [[], [], [], []];
      sel = null; hintFrom = null; hintTo = null;
      GAME.solDraw = [1,1,3][(window.GLEVEL?GLEVEL():1)]; moves = 0; secs = 0; started = false; done = false; hist = [];
      draw(); stats(); gMsg('');
    },
    typeKey: function (k) {
      if (k === 'u' || k === 'U') { undo(); return true; }
      if (k === 'h' || k === 'H') { hint(); return true; }
      return false;
    },
    swing: function () { autoCollect(false); },
    stop: halt,
    resume: begin,
    kill: function () {
      halt();
      clearInterval(autoT); autoT = 0;
      GB.classList.remove('sol');
      root = null;
    }
  };
  return API;
})();
