/* gmj — 由 index.html 拆出，懶載入 */
GAMES.gmj = (function () {
  var HONORS = ['東', '南', '西', '北', '中', '發', '白'];
  var SUITS = ['萬', '筒', '條'];
  var wall, hands, melds, piles, phase, lastTile, lastFrom, score, timers = [], root, aiRow, centerEl, handEl, actEl, over;
  function tname(t) { return t < 27 ? (t % 9 + 1) + SUITS[Math.floor(t / 9)] : HONORS[t - 27]; }
  function tglyph(t) {
    var cp;
    if (t < 9) cp = 0x1F007 + t;            // 一萬～九萬
    else if (t < 18) cp = 0x1F019 + (t - 9); // 一筒～九筒
    else if (t < 27) cp = 0x1F010 + (t - 18); // 一條～九條
    else cp = [0x1F000, 0x1F001, 0x1F002, 0x1F003, 0x1F004, 0x1F005, 0x1F006][t - 27];
    return String.fromCodePoint(cp);
  }
  function counts(hand) {
    var c = new Array(34).fill(0);
    hand.forEach(function (t) { c[t]++; });
    return c;
  }
  function setsOk(c, need) {
    if (!need) return c.every(function (n) { return !n; });
    var i = 0;
    while (i < 34 && !c[i]) i++;
    if (i >= 34) return false;
    if (c[i] >= 3) {
      c[i] -= 3;
      if (setsOk(c, need - 1)) { c[i] += 3; return true; }
      c[i] += 3;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
      c[i]--; c[i + 1]--; c[i + 2]--;
      if (setsOk(c, need - 1)) { c[i]++; c[i + 1]++; c[i + 2]++; return true; }
      c[i]++; c[i + 1]++; c[i + 2]++;
    }
    return false;
  }
  function canWin(hand, meldCount) {
    var c = counts(hand), need = 5 - meldCount, i;
    for (i = 0; i < 34; i++) {
      if (c[i] >= 2) {
        c[i] -= 2;
        if (setsOk(c.slice(), need)) { c[i] += 2; return true; }
        c[i] += 2;
      }
    }
    return false;
  }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function waitNext(label, fn) {
    phase = 'wait';
    actions([[label, function () { actions([]); fn(); }, true]]);
    render();
  }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function tileEl(t, cls) {
    var b = el('button', 'mj-tile ' + (cls || ''), null);
    b.type = 'button';
    b.textContent = tglyph(t);
    b.title = tname(t);
    b.setAttribute('aria-label', tname(t));
    if (t === 31) b.classList.add('mj-red');
    else if (t === 32) b.classList.add('mj-green');
    else if (t >= 27) b.classList.add('mj-honor');
    else b.classList.add('mj-s' + Math.floor(t / 9));
    return b;
  }
  function render() {
    if (!root) return;
    aiRow.innerHTML = '';
    ['下家', '對家', '上家'].forEach(function (nm, k) {
      var i = k + 1, box = el('div', 'mj-ai', aiRow);
      el('div', 'mj-ai-name', box).textContent = nm + '（' + hands[i].length + ' 張）' +
        (melds[i].length ? ' 碰吃 ' + melds[i].map(function (m) { return m.map(tname).join(''); }).join(' ') : '');
      el('div', 'mj-pile', box).textContent = piles[i].map(tglyph).join(' ');
    });
    centerEl.innerHTML = '';
    el('div', 'mj-wall', centerEl).textContent = '牌牆剩 ' + wall.length + ' 張';
    if (lastTile !== null) {
      var lt = tileEl(lastTile, 'mj-last');
      lt.disabled = true;
      centerEl.appendChild(lt);
      el('div', 'mj-from', centerEl).textContent = ['你', '下家', '對家', '上家'][lastFrom] + ' 打出';
    }
    handEl.innerHTML = '';
    melds[0].forEach(function (m) {
      var g = el('span', 'mj-meld', handEl);
      m.forEach(function (t) { var b = tileEl(t, 'mj-open'); b.disabled = true; g.appendChild(b); });
    });
    hands[0].slice().sort(function (a, b) { return a - b; }).forEach(function (t) {
      var b = tileEl(t, '');
      b.disabled = phase !== 'discard';
      b.addEventListener('click', function () { playerDiscard(t); });
      handEl.appendChild(b);
    });
    el('div', 'mj-pile mj-mypile', handEl).textContent = '你的捨牌：' + piles[0].map(tglyph).join(' ');
    gStats([['分數', score], ['牌牆', wall.length], ['狀態', over ? '結束' : phase === 'discard' ? '請打牌' : phase === 'claim' ? '可碰吃胡' : phase === 'wait' ? '按按鈕繼續' : '電腦思考中']]);
  }
  function actions(list) {
    actEl.innerHTML = '';
    list.forEach(function (a) {
      var b = el('button', 'mj-act' + (a[2] ? ' mj-act-main' : ''), actEl);
      b.type = 'button'; b.textContent = a[0];
      b.addEventListener('click', a[1]);
    });
  }
  function endGame(msg, pts) {
    over = true; phase = 'over'; clearTimers();
    score = pts;
    if (pts > (GAME.best.gmj || 0)) { GAME.best.gmj = pts; save(); }
    gBest('gmj');
    gMsg(msg);
    actions([['再來一局', function () { reset(); }, true]]);
    render();
  }
  function playerWin(selfDraw) {
    var pts = 300 + (selfDraw ? 100 : 0) + (melds[0].length ? 0 : 100);
    sfx('win'); buzz(80); burst(26); bd('mj');
    addXp(30);
    endGame('🎉 胡牌了！' + (selfDraw ? '自摸 ' : '') + (melds[0].length ? '' : '門清 ') + '底 300' + (selfDraw ? '＋自摸 100' : '') + (melds[0].length ? '' : '＋門清 100') + '，共 ' + pts + ' 分', pts);
  }
  function afterDiscard(from) {
    var t = lastTile, i;
    if (from !== 0 && canWin(hands[0].concat([t]), melds[0].length)) { offerClaim(true); return; }
    for (i = 1; i < 4; i++) {
      if (i === from) continue;
      if (canWin(hands[i].concat([t]), melds[i].length)) {
        sfx('bad'); buzz(60);
        endGame(['', '下家', '對家', '上家'][i] + ' 胡了你的牌（' + tname(t) + '），這局結束。按「新遊戲」再來。', score);
        return;
      }
    }
    if (from !== 0 && offerClaim(false)) return;
    nextTurn((from + 1) % 4);
  }
  function chowOptions(t) {
    var opts = [], c = counts(hands[0]);
    if (t >= 27) return opts;
    [[t - 2, t - 1], [t - 1, t + 1], [t + 1, t + 2]].forEach(function (p) {
      if (p[0] < 0 || p[1] > 26) return;
      if (Math.floor(p[0] / 9) !== Math.floor(t / 9) || Math.floor(p[1] / 9) !== Math.floor(t / 9)) return;
      if (c[p[0]] && c[p[1]]) opts.push(p);
    });
    return opts;
  }
  function offerClaim(canRon) {
    var t = lastTile, c = counts(hands[0]);
    var canPong = c[t] >= 2;
    var chows = lastFrom === 3 ? chowOptions(t) : [];
    if (!canRon && !canPong && !chows.length) return false;
    phase = 'claim';
    var list = [];
    if (canRon) list.push(['胡！', function () { hands[0].push(t); playerWin(false); }, true]);
    if (canPong) list.push(['碰', function () {
      var removed = 0;
      hands[0] = hands[0].filter(function (x) { if (x === t && removed < 2) { removed++; return false; } return true; });
      melds[0].push([t, t, t]);
      piles[lastFrom].pop();
      lastTile = null;
      sfx('good'); buzz(30);
      phase = 'discard';
      gMsg('碰！請打一張牌');
      actions([]);
      render();
    }]);
    chows.forEach(function (p) {
      list.push(['吃 ' + tname(p[0]) + tname(p[1]), function () {
        p.forEach(function (x) { hands[0].splice(hands[0].indexOf(x), 1); });
        melds[0].push([p[0], t, p[1]].sort(function (a, b) { return a - b; }));
        piles[lastFrom].pop();
        lastTile = null;
        sfx('good'); buzz(30);
        phase = 'discard';
        gMsg('吃！請打一張牌');
        actions([]);
        render();
      }]);
    });
    list.push(['過', function () {
      actions([]);
      nextTurn((lastFrom + 1) % 4);
    }]);
    actions(list);
    gMsg('上家／電腦打出 ' + tname(t) + '，要碰吃胡嗎？');
    render();
    return true;
  }
  function nextTurn(i) {
    if (over) return;
    if (!wall.length) { endGame('牌牆摸完，流局。按「新遊戲」再來。', score); return; }
    if (i === 0) {
      var t = wall.pop();
      hands[0].push(t);
      lastTile = null;
      phase = 'discard';
      sfx('tap');
      gMsg('摸到 ' + tname(t) + '，請打一張牌');
      if (canWin(hands[0], melds[0].length)) {
        actions([['自摸胡！', function () { playerWin(true); }, true]]);
      } else actions([]);
      render();
      return;
    }
    phase = 'ai';
    render();
    waitNext('▶ ' + ['你', '下家', '對家', '上家'][i] + '出牌', function () { if (!over) aiTurn(i); });
  }
  function aiDiscardChoice(hand) {
    var c = counts(hand), best = hand[0], bestScore = 1e9;
    hand.forEach(function (t) {
      var v = c[t] * 10;
      if (t < 27) {
        if (t % 9 > 0) v += c[t - 1] * 4;
        if (t % 9 < 8) v += c[t + 1] * 4;
        if (t % 9 > 1) v += c[t - 2] * 2;
        if (t % 9 < 7) v += c[t + 2] * 2;
      }
      v += Math.random() * 3;
      if (v < bestScore) { bestScore = v; best = t; }
    });
    return best;
  }
  function aiTurn(i) {
    if (over || !root) return;
    if (!wall.length) { endGame('牌牆摸完，流局。按「新遊戲」再來。', score); return; }
    hands[i].push(wall.pop());
    if (canWin(hands[i], melds[i].length)) {
      sfx('bad');
      endGame(['', '下家', '對家', '上家'][i] + ' 自摸胡牌，這局結束。按「新遊戲」再來。', score);
      return;
    }
    var t = aiDiscardChoice(hands[i]);
    hands[i].splice(hands[i].indexOf(t), 1);
    piles[i].push(t);
    lastTile = t; lastFrom = i;
    sfx('tap');
    render();
    later(function () { if (!over) afterDiscard(i); }, 600);
  }
  function playerDiscard(t) {
    if (phase !== 'discard' || over) return;
    hands[0].splice(hands[0].indexOf(t), 1);
    piles[0].push(t);
    lastTile = t; lastFrom = 0;
    phase = 'ai';
    actions([]);
    sfx('tap');
    render();
    later(function () { if (!over) afterDiscard(0); }, 400);
  }
  function reset() {
    clearTimers();
    wall = [];
    for (var t = 0; t < 34; t++) for (var k = 0; k < 4; k++) wall.push(t);
    for (var i = wall.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), tmp = wall[i];
      wall[i] = wall[j]; wall[j] = tmp;
    }
    hands = [[], [], [], []];
    melds = [[], [], [], []];
    piles = [[], [], [], []];
    for (var n = 0; n < 16; n++) for (var p = 0; p < 4; p++) hands[p].push(wall.pop());
    score = 0; over = false; lastTile = null; lastFrom = 0;
    hands[0].push(wall.pop());
    phase = 'discard';
    gBest('gmj');
    gMsg('新局開始，你先打牌（點一張手牌打出）');
    if (canWin(hands[0], 0)) actions([['自摸胡！', function () { playerWin(true); }, true]]);
    else actions([]);
    render();
  }
  return {
    hint: '台灣麻將 16 張：你對三家電腦，點手牌打出，按「▶」換下一家，可碰、可吃上家、可胡牌（簡化計分）',
    mount: function () {
      GB.classList.add('mj');
      timers = [];
      root = el('div', 'mj-root', GB);
      aiRow = el('div', 'mj-ais', root);
      centerEl = el('div', 'mj-center', root);
      actEl = el('div', 'mj-actions', root);
      handEl = el('div', 'mj-hand', root);
      reset();
    },
    reset: reset,
    stop: function () { clearTimers(); },
    resume: function () { if (!over && phase === 'ai') later(function () { nextTurn((lastFrom + 1) % 4); }, 400); },
    kill: function () { clearTimers(); root = null; GB.classList.remove('mj'); }
  };
})();
