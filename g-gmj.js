/* gmj — 台灣麻將（台數／風圈／莊家連莊／花牌／槓），懶載入 */
GAMES.gmj = (function () {
  var HONORS = ['東', '南', '西', '北', '中', '發', '白'];
  var SUITS = ['萬', '筒', '條'];
  var FLOWERS = ['春', '夏', '秋', '冬', '梅', '蘭', '菊', '竹'];
  var NAMES = ['你', '下家', '對家', '上家'];
  var BASE = 100, TAI = 50; // 底 100、每台 50，金額無上限
  var wall, hands, melds, piles, flowers, phase, lastTile, lastFrom, timers = [];
  var root, aiRow, centerEl, handEl, actEl, over;
  var money = [0, 0, 0, 0];
  var roundWind = 0, dealer = 0, streak = 0, handNo = 0, matchOver = false;
  var kongDraw = false, lastDrawSelf = false;
  function tname(t) {
    if (t >= 34) return FLOWERS[t - 34];
    return t < 27 ? (t % 9 + 1) + SUITS[Math.floor(t / 9)] : HONORS[t - 27];
  }
  function tglyph(t) {
    var cp;
    if (t >= 34) return FLOWERS[t - 34];
    if (t < 9) cp = 0x1F007 + t;
    else if (t < 18) cp = 0x1F019 + (t - 9);
    else if (t < 27) cp = 0x1F010 + (t - 18);
    else cp = [0x1F000, 0x1F001, 0x1F002, 0x1F003, 0x1F004, 0x1F005, 0x1F006][t - 27];
    return String.fromCodePoint(cp);
  }
  function seatWind(i) { return (i - dealer + 4) % 4; } // 0東1南2西3北
  function counts(hand) {
    var c = new Array(34).fill(0);
    hand.forEach(function (t) { if (t < 34) c[t]++; });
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
  /* 枚舉所有拆解（面子+將），供算台取最高 */
  function decompose(hand, meldCount) {
    var out = [], c = counts(hand), need = 5 - meldCount;
    function rec(cc, sets, pair) {
      if (sets.length === need) {
        if (cc.every(function (n) { return !n; })) out.push({ sets: sets.slice(), pair: pair });
        return;
      }
      var i = 0;
      while (i < 34 && !cc[i]) i++;
      if (i >= 34) return;
      if (cc[i] >= 3) {
        cc[i] -= 3; sets.push({ type: 'pong', tile: i, concealed: true });
        rec(cc, sets, pair); sets.pop(); cc[i] += 3;
      }
      if (i < 27 && i % 9 <= 6 && cc[i + 1] && cc[i + 2]) {
        cc[i]--; cc[i + 1]--; cc[i + 2]--;
        sets.push({ type: 'chow', tile: i, concealed: true });
        rec(cc, sets, pair); sets.pop();
        cc[i]++; cc[i + 1]++; cc[i + 2]++;
      }
    }
    for (var i = 0; i < 34; i++) {
      if (c[i] >= 2) {
        c[i] -= 2;
        rec(c.slice(), [], i);
        c[i] += 2;
      }
    }
    return out;
  }
  /* 算台：winner 胡牌者，from 放槍者（自摸 = winner），opts {selfDraw, kongWin, robKong, lastTileWin} */
  function calcTai(winner, from, opts) {
    var hand = hands[winner], ms = melds[winner];
    var decomps = decompose(hand, ms.length);
    var best = null;
    decomps.forEach(function (d) {
      var sets = ms.map(function (m) {
        return { type: m.type, tile: m.tiles[0], concealed: !!m.concealed };
      }).concat(d.sets);
      var list = [], tai = 0;
      function add(name, n) { if (n) { list.push(name + ' ' + n + '台'); tai += n; } }
      var concealed = ms.every(function (m) { return m.concealed; });
      if (concealed && opts.selfDraw) add('門清自摸', 3);
      else { if (concealed) add('門清', 1); if (opts.selfDraw) add('自摸', 1); }
      if (opts.kongWin) add('槓上開花', 1);
      if (opts.robKong) add('搶槓', 1);
      if (opts.lastTileWin) add(opts.selfDraw ? '海底撈月' : '河底撈魚', 1);
      // 花牌每張 1 台
      add('花牌×' + flowers[winner].length, flowers[winner].length);
      // 刻子類
      var pongs = sets.filter(function (s) { return s.type !== 'chow'; });
      var chows = sets.filter(function (s) { return s.type === 'chow'; });
      pongs.forEach(function (s) {
        if (s.tile >= 31) add(HONORS[s.tile - 27] + '刻', 1);
        if (s.tile === 27 + roundWind) add('圈風刻', 1);
        if (s.tile === 27 + seatWind(winner)) add('門風刻', 1);
      });
      var concealedPongs = pongs.filter(function (s) { return s.concealed; }).length;
      if (concealedPongs === 3) add('三暗刻', 2);
      if (concealedPongs >= 4) add('四暗刻', 5);
      if (!chows.length) add('碰碰胡', 4);
      if (!pongs.length && d.pair < 27) add('平胡', 2);
      // 花色
      var allTiles = hand.concat(ms.reduce(function (a, m) { return a.concat(m.tiles); }, []));
      var suitsUsed = {}, honorsUsed = false;
      allTiles.forEach(function (t) {
        if (t < 27) suitsUsed[Math.floor(t / 9)] = 1; else honorsUsed = true;
      });
      var suitCount = Object.keys(suitsUsed).length;
      if (suitCount === 0) add('字一色', 16);
      else if (suitCount === 1 && !honorsUsed) add('清一色', 8);
      else if (suitCount === 1 && honorsUsed) add('混一色', 4);
      // 三元 / 四喜
      var dragonPongs = pongs.filter(function (s) { return s.tile >= 31; }).length;
      if (dragonPongs === 3) add('大三元', 8);
      else if (dragonPongs === 2 && d.pair >= 31) add('小三元', 4);
      var windPongs = pongs.filter(function (s) { return s.tile >= 27 && s.tile <= 30; }).length;
      if (windPongs === 4) add('大四喜', 16);
      else if (windPongs === 3 && d.pair >= 27 && d.pair <= 30) add('小四喜', 8);
      // 全求人 / 半求人
      if (ms.length === 4 && !opts.selfDraw) add('全求人', 2);
      else if (ms.length === 4 && opts.selfDraw) add('半求人', 1);
      // 莊家台 / 連莊台
      if (winner === dealer || from === dealer) {
        add('莊家', 1);
        if (streak) add('連' + streak + '拉' + streak, streak * 2);
      }
      if (!best || tai > best.tai) best = { tai: tai, list: list };
    });
    return best || { tai: 0, list: [] };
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
    else if (t >= 34) b.classList.add('mj-flower');
    else if (t >= 27) b.classList.add('mj-honor');
    else b.classList.add('mj-s' + Math.floor(t / 9));
    return b;
  }
  function meldText(m) {
    return (m.type === 'kong' ? '槓' : m.type === 'pong' ? '碰' : '吃') +
      m.tiles.map(tname).join('');
  }
  function render() {
    if (!root) return;
    aiRow.innerHTML = '';
    ['下家', '對家', '上家'].forEach(function (nm, k) {
      var i = k + 1, box = el('div', 'mj-ai', aiRow);
      el('div', 'mj-ai-name', box).textContent =
        nm + '・' + HONORS[seatWind(i)] + '風' + (i === dealer ? '（莊）' : '') +
        ' ' + money[i] + '元（' + hands[i].length + '張）' +
        (flowers[i].length ? ' 花:' + flowers[i].map(tname).join('') : '') +
        (melds[i].length ? ' ' + melds[i].map(meldText).join(' ') : '');
      el('div', 'mj-pile', box).textContent = piles[i].map(tglyph).join(' ');
    });
    centerEl.innerHTML = '';
    el('div', 'mj-wall', centerEl).textContent =
      HONORS[roundWind] + '風圈・第' + handNo + '局・' + NAMES[dealer] + '莊' +
      (streak ? '（連' + streak + '）' : '') + '・牌牆剩 ' + wall.length + ' 張・底' + BASE + '台' + TAI;
    if (lastTile !== null) {
      var lt = tileEl(lastTile, 'mj-last');
      lt.disabled = true;
      centerEl.appendChild(lt);
      el('div', 'mj-from', centerEl).textContent = NAMES[lastFrom] + ' 打出';
    }
    handEl.innerHTML = '';
    melds[0].forEach(function (m) {
      var g = el('span', 'mj-meld', handEl);
      m.tiles.forEach(function (t) { var b = tileEl(t, 'mj-open'); b.disabled = true; g.appendChild(b); });
    });
    if (flowers[0].length) {
      var fg = el('span', 'mj-meld', handEl);
      flowers[0].forEach(function (t) { var b = tileEl(t, 'mj-open mj-flower'); b.disabled = true; fg.appendChild(b); });
    }
    hands[0].slice().sort(function (a, b) { return a - b; }).forEach(function (t) {
      var b = tileEl(t, '');
      b.disabled = phase !== 'discard';
      b.addEventListener('click', function () { playerDiscard(t); });
      handEl.appendChild(b);
    });
    el('div', 'mj-pile mj-mypile', handEl).textContent =
      '你・' + HONORS[seatWind(0)] + '風' + (dealer === 0 ? '（莊）' : '') + ' ' + money[0] +
      '元｜捨牌：' + piles[0].map(tglyph).join(' ');
    gStats([['風圈', HONORS[roundWind] + '風圈'], ['你的金額', money[0] + '元'],
      ['狀態', over ? '本局結束' : phase === 'discard' ? '請打牌' : phase === 'claim' ? '可碰吃槓胡' : phase === 'wait' ? '按按鈕繼續' : '電腦思考中']]);
  }
  function actions(list) {
    actEl.innerHTML = '';
    list.forEach(function (a) {
      var b = el('button', 'mj-act' + (a[2] ? ' mj-act-main' : ''), actEl);
      b.type = 'button'; b.textContent = a[0];
      b.addEventListener('click', a[1]);
    });
  }
  /* 摸牌（含花牌補花、槓後補牌），回傳摸到的牌或 null（牌牆空） */
  function drawTile(i) {
    while (wall.length) {
      var t = wall.pop();
      if (t >= 34) { flowers[i].push(t); continue; }
      hands[i].push(t);
      return t;
    }
    return null;
  }
  function settle(winner, from, opts) {
    over = true; phase = 'over'; clearTimers();
    var r = calcTai(winner, from, opts);
    var amount = BASE + r.tai * TAI;
    var payText;
    if (opts.selfDraw) {
      for (var i = 0; i < 4; i++) if (i !== winner) { money[i] -= amount; money[winner] += amount; }
      payText = '三家各付 ' + amount + ' 元';
    } else {
      money[from] -= amount; money[winner] += amount;
      payText = NAMES[from] + ' 放槍付 ' + amount + ' 元';
    }
    if (money[0] > (GAME.best.gmj || 0)) { GAME.best.gmj = money[0]; save(); }
    gBest('gmj');
    if (winner === 0) { sfx('win'); buzz(80); burst(26); bd('mj'); addXp(30); }
    else { sfx('bad'); buzz(60); }
    var taiText = r.list.length ? r.list.join('、') : '無台（只有底）';
    gMsg((winner === 0 ? '🎉 你胡牌了！' : NAMES[winner] + ' 胡牌') +
      (opts.selfDraw ? '（自摸）' : '') + ' ' + r.tai + ' 台：' + taiText +
      '。底' + BASE + '＋' + r.tai + '台×' + TAI + '＝' + amount + ' 元，' + payText +
      '。你的金額 ' + money[0] + ' 元');
    advanceDealer(winner);
  }
  function drawGame() {
    over = true; phase = 'over'; clearTimers();
    gMsg('牌牆摸完，流局。莊家連莊。你的金額 ' + money[0] + ' 元');
    advanceDealer(dealer); // 流局莊家連莊
  }
  function advanceDealer(winner) {
    var dealerStays = winner === dealer;
    if (dealerStays) streak++;
    else { streak = 0; dealer = (dealer + 1) % 4; if (dealer === 0) roundWind++; }
    if (roundWind > 3) {
      matchOver = true;
      gMsg('一將打完！最終金額：你 ' + money[0] + '、下家 ' + money[1] +
        '、對家 ' + money[2] + '、上家 ' + money[3] + ' 元');
      actions([['再打一將', function () { newMatch(); }, true]]);
    } else {
      actions([['下一局（' + HONORS[roundWind] + '風圈・' + NAMES[dealer] + '莊' +
        (streak ? '連' + streak : '') + '）', function () { deal(); }, true]]);
    }
    render();
  }
  function afterDiscard(from) {
    var t = lastTile, i;
    // 胡牌優先：玩家先問，電腦依序
    if (from !== 0 && canWin(hands[0].concat([t]), melds[0].length)) { offerClaim(true); return; }
    for (i = 1; i < 4; i++) {
      if (i === from) continue;
      if (canWin(hands[i].concat([t]), melds[i].length)) {
        hands[i].push(t);
        settle(i, from, { selfDraw: false, lastTileWin: wall.length === 0 });
        return;
      }
    }
    // 電腦碰／槓（跳過玩家吃牌優先權簡化：玩家可碰吃時先問玩家）
    if (from !== 0 && offerClaim(false)) return;
    if (aiClaimCheck(from)) return;
    nextTurn((from + 1) % 4);
  }
  function removeTiles(i, t, n) {
    var removed = 0;
    hands[i] = hands[i].filter(function (x) {
      if (x === t && removed < n) { removed++; return false; }
      return true;
    });
  }
  function aiPong(i, t, from) {
    removeTiles(i, t, 2);
    melds[i].push({ type: 'pong', tiles: [t, t, t], concealed: false });
    piles[from].pop(); lastTile = null;
    gMsg(NAMES[i] + ' 碰 ' + tname(t));
    sfx('tap'); render();
    waitNext('▶ ' + NAMES[i] + '出牌', function () { if (!over) aiDiscard(i); });
  }
  function aiKong(i, t, from) {
    removeTiles(i, t, 3);
    melds[i].push({ type: 'kong', tiles: [t, t, t, t], concealed: false });
    piles[from].pop(); lastTile = null;
    gMsg(NAMES[i] + ' 槓 ' + tname(t));
    sfx('tap'); render();
    waitNext('▶ ' + NAMES[i] + '補牌出牌', function () { if (!over) aiDrawDiscard(i, true); });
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
    var canKong = c[t] >= 3, canPong = c[t] >= 2;
    var chows = lastFrom === 3 ? chowOptions(t) : [];
    if (!canRon && !canKong && !canPong && !chows.length) return false;
    phase = 'claim';
    var list = [];
    if (canRon) list.push(['胡！', function () {
      hands[0].push(t);
      settle(0, lastFrom, { selfDraw: false, lastTileWin: wall.length === 0 });
    }, true]);
    if (canKong) list.push(['槓', function () {
      removeTiles(0, t, 3);
      melds[0].push({ type: 'kong', tiles: [t, t, t, t], concealed: false });
      piles[lastFrom].pop(); lastTile = null;
      sfx('good'); buzz(30);
      playerDraw(true);
    }]);
    if (canPong) list.push(['碰', function () {
      removeTiles(0, t, 2);
      melds[0].push({ type: 'pong', tiles: [t, t, t], concealed: false });
      piles[lastFrom].pop(); lastTile = null;
      sfx('good'); buzz(30);
      phase = 'discard'; kongDraw = false;
      gMsg('碰！請打一張牌');
      playerTurnActions();
      render();
    }]);
    chows.forEach(function (p) {
      list.push(['吃 ' + tname(p[0]) + tname(p[1]), function () {
        p.forEach(function (x) { hands[0].splice(hands[0].indexOf(x), 1); });
        melds[0].push({ type: 'chow', tiles: [p[0], t, p[1]].sort(function (a, b) { return a - b; }), concealed: false });
        piles[lastFrom].pop(); lastTile = null;
        sfx('good'); buzz(30);
        phase = 'discard'; kongDraw = false;
        gMsg('吃！請打一張牌');
        playerTurnActions();
        render();
      }]);
    });
    list.push(['過', function () {
      actions([]);
      // 過了之後電腦仍可碰槓
      var from = lastFrom;
      if (aiClaimCheck(from)) return;
      nextTurn((from + 1) % 4);
    }]);
    actions(list);
    gMsg(NAMES[lastFrom] + ' 打出 ' + tname(t) + '，要碰吃槓胡嗎？');
    render();
    return true;
  }
  /* 玩家回合按鈕：自摸、暗槓、補槓 */
  function playerTurnActions() {
    var list = [], c = counts(hands[0]);
    if (canWin(hands[0], melds[0].length)) {
      list.push(['自摸胡！', function () {
        settle(0, 0, { selfDraw: true, kongWin: kongDraw, lastTileWin: wall.length === 0 });
      }, true]);
    }
    for (var t = 0; t < 34; t++) {
      if (c[t] === 4) (function (tt) {
        list.push(['暗槓 ' + tname(tt), function () {
          removeTiles(0, tt, 4);
          melds[0].push({ type: 'kong', tiles: [tt, tt, tt, tt], concealed: true });
          sfx('good'); buzz(30);
          playerDraw(true);
        }]);
      })(t);
    }
    melds[0].forEach(function (m) {
      if (m.type === 'pong' && c[m.tiles[0]] >= 1) (function (mm) {
        list.push(['補槓 ' + tname(mm.tiles[0]), function () {
          var tt = mm.tiles[0];
          // 搶槓檢查
          for (var i = 1; i < 4; i++) {
            if (canWin(hands[i].concat([tt]), melds[i].length)) {
              hands[i].push(tt);
              settle(i, 0, { selfDraw: false, robKong: true });
              return;
            }
          }
          removeTiles(0, tt, 1);
          mm.type = 'kong'; mm.tiles.push(tt);
          sfx('good'); buzz(30);
          playerDraw(true);
        }]);
      })(m);
    });
    actions(list);
  }
  function playerDraw(fromKong) {
    kongDraw = !!fromKong;
    var t = drawTile(0);
    if (t === null) { drawGame(); return; }
    lastTile = null;
    phase = 'discard';
    sfx('tap');
    gMsg((fromKong ? '槓後補牌' : '摸到') + ' ' + tname(t) + '，請打一張牌');
    playerTurnActions();
    render();
  }
  function nextTurn(i) {
    if (over) return;
    if (!wall.length) { drawGame(); return; }
    if (i === 0) { playerDraw(false); return; }
    phase = 'ai';
    render();
    waitNext('▶ ' + NAMES[i] + '出牌', function () { if (!over) aiDrawDiscard(i, false); });
  }
  /* ===== 電腦 AI：向聽數 + 有效進張(ukeire) + 台數價值 + 後段防守 =====
     等級 idx 0-9（畫面 1-10 級）：低級靠失誤率與雜訊弱化，絕不亂改規則；
     4 級起用向聽，5 級起加進張，中級防守弱，8-10 級全力（向聽→進張→安全牌）。 */
  var MJ_BLUNDER = [0.50, 0.40, 0.30, 0.15, 0.08, 0.05, 0.03, 0.01, 0.005, 0];
  var MJ_NOISE = [4200, 3200, 2200, 900, 480, 300, 180, 60, 25, 0];
  var MJ_DEF = [0, 0, 0.10, 0.25, 0.40, 0.55, 0.70, 1, 1, 1];
  function mjLvl() { return window.GLEVEL10 ? GLEVEL10() : 4; }
  /* 向聽數：16 張制胡牌 = 5 組面子 + 1 將。聽牌=0、胡牌=-1。
     c 為 34 種牌計數，meldCount 為已副露（吃碰槓）組數。DFS 枚舉面子/搭子/將，取最佳拆解。 */
  var shantenCache = {}, shantenCacheSize = 0;
  function shantenOf(c, meldCount) {
    var key = meldCount + String.fromCharCode.apply(null, c);
    var hit = shantenCache[key];
    if (hit !== undefined) return hit;
    var need = 5 - meldCount, cc = c.slice(), best = 99, memo = {};
    (function dfs(pos, m, t, p) {
      while (pos < 34 && !cc[pos]) pos++;
      if (pos >= 34) {
        var tt = Math.min(t, Math.max(0, need - m));
        var s = 2 * need - 2 * m - tt - p;
        if (s < best) best = s;
        return;
      }
      var k = pos + ',' + m + ',' + t + ',' + p + ',' + String.fromCharCode.apply(null, cc.slice(pos));
      if (memo[k]) return;
      memo[k] = 1;
      var suit = pos < 27, r = pos % 9;
      if (m < need && cc[pos] >= 3) { cc[pos] -= 3; dfs(pos, m + 1, t, p); cc[pos] += 3; }
      if (m < need && suit && r <= 6 && cc[pos + 1] && cc[pos + 2]) {
        cc[pos]--; cc[pos + 1]--; cc[pos + 2]--; dfs(pos, m + 1, t, p);
        cc[pos]++; cc[pos + 1]++; cc[pos + 2]++;
      }
      if (cc[pos] >= 2) {
        if (!p) { cc[pos] -= 2; dfs(pos, m, t, 1); cc[pos] += 2; }
        if (t < need - m) { cc[pos] -= 2; dfs(pos, m, t + 1, p); cc[pos] += 2; }
      }
      if (suit && t < need - m) {
        if (r <= 7 && cc[pos + 1]) { cc[pos]--; cc[pos + 1]--; dfs(pos, m, t + 1, p); cc[pos]++; cc[pos + 1]++; }
        if (r <= 6 && cc[pos + 2]) { cc[pos]--; cc[pos + 2]--; dfs(pos, m, t + 1, p); cc[pos]++; cc[pos + 2]++; }
      }
      cc[pos]--; dfs(pos, m, t, p); cc[pos]++;
    })(0, 0, 0, 0);
    if (++shantenCacheSize > 30000) { shantenCache = {}; shantenCacheSize = 0; }
    shantenCache[key] = best;
    return best;
  }
  /* 有效進張：摸到能讓向聽進步的牌種與剩餘張數（扣除已見：自己手牌、捨牌河、副露） */
  function ukeireOf(c, meldCount, visible, baseShanten) {
    var types = 0, total = 0, tiles = [];
    for (var x = 0; x < 34; x++) {
      var remain = 4 - (visible ? visible[x] : c[x]);
      if (remain <= 0) continue;
      // 只驗與手牌有關聯的牌（同張或同花色 ±2），孤張不可能讓向聽進步
      var related = c[x] > 0;
      if (!related && x < 27) {
        var r = x % 9;
        related = (r > 0 && c[x - 1]) || (r < 8 && c[x + 1]) ||
          (r > 1 && c[x - 2]) || (r < 7 && c[x + 2]);
      }
      if (!related) continue;
      c[x]++;
      if (shantenOf(c, meldCount) < baseShanten) { types++; total += remain; tiles.push(x); }
      c[x]--;
    }
    return { types: types, count: total, tiles: tiles };
  }
  function honorTaiValue(t, ctx) { // 字牌刻子台數價值：三元/圈風/門風 = 1 台
    if (t >= 31) return 1;
    if (t === 27 + ctx.roundWind) return 1;
    if (t === 27 + ctx.seatWind) return 1;
    return 0;
  }
  /* 棄牌後手牌形狀價值：字牌對子、對子/刻子、清一色/混一色傾向、孤張懲罰 */
  function shapeBonus(c, ctx) {
    var v = 0, suitTiles = [0, 0, 0], honorTiles = 0, i;
    for (i = 0; i < 34; i++) {
      if (!c[i]) continue;
      if (i < 27) suitTiles[Math.floor(i / 9)] += c[i]; else honorTiles += c[i];
      if (c[i] === 2) v += i >= 27 ? 14 + honorTaiValue(i, ctx) * 46 : 7;
      if (c[i] >= 3) v += i >= 27 ? 30 + honorTaiValue(i, ctx) * 70 : 16;
      if (c[i] === 1) {
        if (i >= 27) v -= honorTaiValue(i, ctx) ? 4 : 16; // 孤張客風優先打
        else {
          var r = i % 9, near = (r > 0 && c[i - 1]) || (r < 8 && c[i + 1]) ||
            (r > 1 && c[i - 2]) || (r < 7 && c[i + 2]);
          if (!near) v -= (r === 0 || r === 8) ? 18 : 10; // 孤張邊張優先打
        }
      }
    }
    (ctx.meldTiles || []).forEach(function (t) {
      if (t < 27) suitTiles[Math.floor(t / 9)]++; else honorTiles++;
    });
    var sorted = suitTiles.slice().sort(function (a, b) { return b - a; });
    if (sorted[0] >= 9) { // 往清一色（8台）/混一色（4台）靠
      v += (sorted[0] - 8) * (sorted[1] === 0 ? 26 : 15) - sorted[1] * 12 - sorted[2] * 12;
      if (sorted[1] === 0 && honorTiles === 0) v += 60;
    }
    return v;
  }
  /* 每張牌的危險度 0-100：中張最危險；已見越多越安全；對手捨過的現物最安全，筋牌次之 */
  function dangerTable(ctx) {
    var danger = new Array(34).fill(0);
    for (var t = 0; t < 34; t++) {
      var base;
      if (t >= 27) base = honorTaiValue(t, ctx) ? 26 : 18;
      else { var r = t % 9; base = [28, 38, 48, 58, 62, 58, 48, 38, 28][r]; }
      var seen = ctx.visible ? ctx.visible[t] : 0;
      if (seen >= 4) { danger[t] = 0; continue; }
      if (seen === 3) base *= 0.22;
      else if (seen === 2) base *= 0.55;
      var worst = 0;
      (ctx.opponents || []).forEach(function (o) {
        var w = o.threat; // 0-1：副露多/後段越高
        if (!w) return;
        var f = 1;
        if (o.pileSet[t]) f = 0.12; // 現物
        else if (t < 27) {
          var rr = t % 9;
          if ((rr >= 3 && o.pileSet[t - 3]) || (rr <= 5 && o.pileSet[t + 3])) f = 0.62; // 筋
        }
        if (base * w * f > worst) worst = base * w * f;
      });
      danger[t] = worst;
    }
    return danger;
  }
  /* 評估所有棄牌候選，回傳排序後清單（分數高 = 優先打） */
  function evaluateDiscards(hand, meldCount, ctx, lvl) {
    var c0 = counts(hand), seenTile = {}, cands = [];
    hand.forEach(function (t) {
      if (seenTile[t]) return;
      seenTile[t] = 1;
      var c = c0.slice(); c[t]--;
      cands.push({ tile: t, counts: c, shanten: shantenOf(c, meldCount) });
    });
    var bestShanten = Math.min.apply(null, cands.map(function (x) { return x.shanten; }));
    var danger = dangerTable(ctx);
    // 防守權重：自己聽牌主攻、一向聽攻守兼顧、二向聽以上後段棄胡防守
    var threatMax = 0;
    (ctx.opponents || []).forEach(function (o) { threatMax = Math.max(threatMax, o.threat); });
    var defW = 0;
    if (threatMax > 0) {
      if (bestShanten <= 0) defW = 26;
      else if (bestShanten === 1) defW = 130;
      else defW = ctx.wallLeft <= 16 ? 520 : 300;
      defW *= MJ_DEF[lvl] * threatMax;
    }
    var useUkeire = lvl >= 3;
    cands.forEach(function (x) {
      x.shape = shapeBonus(x.counts, ctx);
      x.danger = danger[x.tile];
      x.ukeire = { types: 0, count: 0, tiles: [] };
    });
    if (useUkeire) {
      // 只對最佳向聽中形狀前 8 名算進張，控制手機耗時
      var top = cands.filter(function (x) { return x.shanten === bestShanten; })
        .sort(function (a, b) { return (b.shape - b.danger * defW) - (a.shape - a.danger * defW); })
        .slice(0, 8);
      top.forEach(function (x) {
        var visible = ctx.visible ? ctx.visible.slice() : x.counts.slice();
        // ctx.visible 已含棄牌前手牌，打出的牌仍算已見一張，不再加
        x.ukeire = ukeireOf(x.counts, meldCount, visible, x.shanten);
      });
    }
    cands.forEach(function (x) {
      x.score = -x.shanten * 10000
        + x.ukeire.count * 120 + x.ukeire.types * 90
        + x.shape
        - x.danger * defW
        + Math.random() * MJ_NOISE[lvl];
    });
    cands.sort(function (a, b) { return b.score - a.score; });
    return cands;
  }
  function chooseDiscardPure(hand, meldCount, ctx, lvl) {
    if (Math.random() < MJ_BLUNDER[lvl]) {
      return hand[Math.floor(Math.random() * hand.length)];
    }
    return evaluateDiscards(hand, meldCount, ctx, lvl)[0].tile;
  }
  /* 由目前牌局組 AI 上下文（已見牌、對手威脅） */
  function aiContext(i) {
    var visible = counts(hands[i]), opponents = [];
    for (var p = 0; p < 4; p++) {
      piles[p].forEach(function (t) { visible[t]++; });
      melds[p].forEach(function (m) { m.tiles.forEach(function (t) { visible[t]++; }); });
    }
    for (var q = 0; q < 4; q++) {
      if (q === i) continue;
      var threat = 0;
      if (melds[q].length >= 4) threat = 1;
      else if (melds[q].length === 3) threat = 0.9;
      else if (melds[q].length === 2 && wall.length <= 36) threat = 0.45;
      else if (wall.length <= 16) threat = 0.55;
      else if (wall.length <= 28) threat = 0.25;
      var pileSet = {};
      piles[q].forEach(function (t) { pileSet[t] = 1; });
      opponents.push({ seat: q, meldCount: melds[q].length, threat: threat, pileSet: pileSet });
    }
    return {
      visible: visible, opponents: opponents, wallLeft: wall.length,
      seatWind: seatWind(i), roundWind: roundWind,
      meldTiles: melds[i].reduce(function (a, m) { return a.concat(m.tiles); }, [])
    };
  }
  function aiDiscardChoiceFor(i) {
    return chooseDiscardPure(hands[i], melds[i].length, aiContext(i), mjLvl());
  }
  /* 吃/碰/槓決策：模擬副露後最佳棄牌的向聽與進張，對比不副露。
     回傳 {take, afterShanten, afterUkeire, passShanten} */
  function claimEvalPure(hand, meldCount, t, kind, option, ctx, lvl) {
    if (lvl < 3) { // 低級不做昂貴模擬，機率式副露
      return { take: Math.random() < [0.30, 0.40, 0.50][lvl] || (t >= 27 && Math.random() < 0.7),
        afterShanten: 99, afterUkeire: 0, passShanten: 99, passUkeire: 0 };
    }
    var c = counts(hand);
    var passShanten = shantenOf(c, meldCount);
    var passUkeire = ukeireOf(c, meldCount, ctx.visible, passShanten);
    var rest = hand.slice();
    function remove(x, n) {
      for (var k = 0; k < n; k++) rest.splice(rest.indexOf(x), 1);
    }
    var taiBonus = 0;
    if (kind === 'pong') { remove(t, 2); taiBonus = honorTaiValue(t, ctx); }
    else if (kind === 'kong') { remove(t, 3); taiBonus = honorTaiValue(t, ctx); }
    else { option.forEach(function (x) { remove(x, 1); }); }
    var afterShanten, afterUkeire;
    if (kind === 'kong') { // 槓後補牌：以補牌前手牌向聽/進張估
      var ck = counts(rest);
      afterShanten = shantenOf(ck, meldCount + 1);
      afterUkeire = ukeireOf(ck, meldCount + 1, ctx.visible, afterShanten);
    } else {
      var best = evaluateDiscards(rest, meldCount + 1,
        Object.assign({}, ctx, { opponents: [] }), Math.max(lvl, 7))[0];
      afterShanten = best.shanten;
      afterUkeire = best.ukeire;
    }
    var take;
    {
      var noise = lvl >= 7 ? 0 : (Math.random() - 0.5) * (7 - lvl);
      if (afterShanten < passShanten) take = true; // 向聽進步就副露搶速度
      else if (afterShanten === passShanten) {
        take = afterUkeire.count + taiBonus * 14 + noise >= passUkeire.count - 2 ||
          (afterShanten === 0 && afterUkeire.count >= 4);
      } else {
        take = taiBonus > 0 && passShanten >= 3 && afterShanten === passShanten + 1 &&
          kind === 'kong' && ctx.wallLeft > 24;
      }
      if (kind === 'chow' && afterShanten >= passShanten && lvl >= 7) {
        // 高級吃牌保守：不進向聽就不吃（保留門清與彈性），除非聽牌且進張夠寬
        take = afterShanten === 0 && afterUkeire.count >= 6;
      }
    }
    return { take: take, afterShanten: afterShanten, afterUkeire: afterUkeire.count,
      passShanten: passShanten, passUkeire: passUkeire.count };
  }
  function chowOptionsFor(hand, t) {
    var opts = [], c = counts(hand);
    if (t >= 27) return opts;
    [[t - 2, t - 1], [t - 1, t + 1], [t + 1, t + 2]].forEach(function (p) {
      if (p[0] < 0 || p[1] > 26) return;
      if (Math.floor(p[0] / 9) !== Math.floor(t / 9) || Math.floor(p[1] / 9) !== Math.floor(t / 9)) return;
      if (c[p[0]] && c[p[1]]) opts.push(p);
    });
    return opts;
  }
  function aiChow(i, option, t, from) {
    option.forEach(function (x) { hands[i].splice(hands[i].indexOf(x), 1); });
    melds[i].push({ type: 'chow', tiles: [option[0], t, option[1]].sort(function (a, b) { return a - b; }), concealed: false });
    piles[from].pop(); lastTile = null;
    gMsg(NAMES[i] + ' 吃 ' + tname(t));
    sfx('tap'); render();
    waitNext('▶ ' + NAMES[i] + '出牌', function () { if (!over) aiDiscard(i); });
  }
  /* 電腦副露檢查：碰/槓優先於吃，吃只能吃上家（下家吃 from 的牌） */
  function aiClaimCheck(from) {
    var t = lastTile, lvl = mjLvl(), i;
    for (i = 1; i < 4; i++) {
      if (i === from) continue;
      var c = counts(hands[i]), ctx = aiContext(i);
      if (c[t] >= 3 && claimEvalPure(hands[i], melds[i].length, t, 'kong', null, ctx, lvl).take) {
        aiKong(i, t, from); return true;
      }
      if (c[t] >= 2 && claimEvalPure(hands[i], melds[i].length, t, 'pong', null, ctx, lvl).take) {
        aiPong(i, t, from); return true;
      }
    }
    var next = (from + 1) % 4;
    if (next !== 0) {
      var opts = chowOptionsFor(hands[next], t);
      if (opts.length) {
        var ctx2 = aiContext(next), bestOpt = null, bestEv = null;
        opts.forEach(function (o) {
          var ev = claimEvalPure(hands[next], melds[next].length, t, 'chow', o, ctx2, lvl);
          if (!bestEv || ev.afterShanten < bestEv.afterShanten ||
            (ev.afterShanten === bestEv.afterShanten && ev.afterUkeire > bestEv.afterUkeire)) {
            bestEv = ev; bestOpt = o;
          }
        });
        if (bestEv && bestEv.take) { aiChow(next, bestOpt, t, from); return true; }
      }
    }
    return false;
  }
  /* 暗槓/補槓決策：槓後向聽不退步、或聽牌進張不變窄太多才槓 */
  function kongSelfDecision(i, t, isAdded) {
    var lvl = mjLvl();
    if (lvl < 3) return Math.random() < 0.75;
    var ctx = aiContext(i);
    var bestDiscard = evaluateDiscards(hands[i], melds[i].length,
      Object.assign({}, ctx, { opponents: [] }), Math.max(lvl, 7))[0];
    var rest = hands[i].slice();
    var removeN = isAdded ? 1 : 4;
    for (var k = 0; k < removeN; k++) rest.splice(rest.indexOf(t), 1);
    var ck = counts(rest);
    var meldAfter = melds[i].length + (isAdded ? 0 : 1);
    var afterShanten = shantenOf(ck, meldAfter);
    var afterUkeire = ukeireOf(ck, meldAfter, ctx.visible, afterShanten);
    if (afterShanten > bestDiscard.shanten) return false; // 槓了向聽退步不槓
    if (bestDiscard.shanten === 0 && afterUkeire.count < bestDiscard.ukeire.count * 0.6) return false;
    if (isAdded && wall.length <= 14 && bestDiscard.shanten >= 1) return false; // 後段防搶槓/放槍
    return true;
  }
  function aiDrawDiscard(i, fromKong) {
    if (over || !root) return;
    var t = drawTile(i);
    if (t === null) { drawGame(); return; }
    if (canWin(hands[i], melds[i].length)) {
      settle(i, i, { selfDraw: true, kongWin: fromKong, lastTileWin: wall.length === 0 });
      return;
    }
    // 電腦暗槓／補槓
    var c = counts(hands[i]), k;
    for (k = 0; k < 34; k++) {
      if (c[k] === 4 && kongSelfDecision(i, k, false)) {
        removeTiles(i, k, 4);
        melds[i].push({ type: 'kong', tiles: [k, k, k, k], concealed: true });
        gMsg(NAMES[i] + ' 暗槓');
        render();
        waitNext('▶ ' + NAMES[i] + '補牌出牌', function () { if (!over) aiDrawDiscard(i, true); });
        return;
      }
    }
    for (var m = 0; m < melds[i].length; m++) {
      var mm = melds[i][m];
      if (mm.type === 'pong' && c[mm.tiles[0]] >= 1 && kongSelfDecision(i, mm.tiles[0], true)) {
        var tt = mm.tiles[0];
        if (canWin(hands[0].concat([tt]), melds[0].length)) {
          phase = 'claim';
          actions([['搶槓胡！', function () {
            hands[0].push(tt);
            settle(0, i, { selfDraw: false, robKong: true });
          }, true], ['過', function () {
            removeTiles(i, tt, 1); mm.type = 'kong'; mm.tiles.push(tt);
            aiDrawDiscard(i, true);
          }]]);
          gMsg(NAMES[i] + ' 補槓 ' + tname(tt) + '，可以搶槓！');
          render();
          return;
        }
        removeTiles(i, tt, 1);
        mm.type = 'kong'; mm.tiles.push(tt);
        gMsg(NAMES[i] + ' 補槓 ' + tname(tt));
        render();
        waitNext('▶ ' + NAMES[i] + '補牌出牌', function () { if (!over) aiDrawDiscard(i, true); });
        return;
      }
    }
    aiDiscard(i);
  }
  function aiDiscard(i) {
    var t = aiDiscardChoiceFor(i);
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
    phase = 'ai'; kongDraw = false;
    actions([]);
    sfx('tap');
    render();
    later(function () { if (!over) afterDiscard(0); }, 400);
  }
  function deal() {
    clearTimers();
    wall = [];
    for (var t = 0; t < 34; t++) for (var k = 0; k < 4; k++) wall.push(t);
    for (var f = 34; f < 42; f++) wall.push(f); // 8 張花牌
    for (var i = wall.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), tmp = wall[i];
      wall[i] = wall[j]; wall[j] = tmp;
    }
    hands = [[], [], [], []];
    melds = [[], [], [], []];
    piles = [[], [], [], []];
    flowers = [[], [], [], []];
    for (var n = 0; n < 16; n++) for (var p = 0; p < 4; p++) hands[p].push(wall.pop());
    // 起手花牌補花
    for (var q = 0; q < 4; q++) {
      hands[q] = hands[q].filter(function (t) {
        if (t >= 34) { flowers[q].push(t); return false; }
        return true;
      });
      while (hands[q].length < 16 && wall.length) {
        var nt = wall.pop();
        if (nt >= 34) flowers[q].push(nt); else hands[q].push(nt);
      }
    }
    handNo++;
    over = false; lastTile = null; lastFrom = dealer; kongDraw = false;
    gBest('gmj');
    gMsg(HONORS[roundWind] + '風圈第' + handNo + '局，' + NAMES[dealer] + '莊' +
      (streak ? '連' + streak : '') + '，你是' + HONORS[seatWind(0)] + '風');
    if (dealer === 0) playerDraw(false);
    else { phase = 'ai'; render(); waitNext('▶ ' + NAMES[dealer] + '出牌', function () { if (!over) aiDrawDiscard(dealer, false); }); }
  }
  function newMatch() {
    money = [0, 0, 0, 0];
    roundWind = 0; dealer = 0; streak = 0; handNo = 0; matchOver = false;
    deal();
  }
  return {
    hint: '台灣麻將 16 張・一將四圈（東南西北風圈）：莊家輪替連莊，底100台50算台（門清、自摸、碰碰胡、清一色、花牌、莊家連莊台…），金額無上限。點手牌打出，按「▶」換下一家，可碰、吃上家、槓、胡',
    mount: function () {
      GB.classList.add('mj');
      timers = [];
      root = el('div', 'mj-root', GB);
      aiRow = el('div', 'mj-ais', root);
      centerEl = el('div', 'mj-center', root);
      actEl = el('div', 'mj-actions', root);
      handEl = el('div', 'mj-hand', root);
      newMatch();
    },
    reset: newMatch,
    stop: function () { clearTimers(); },
    resume: function () { if (!over && phase === 'ai') later(function () { nextTurn((lastFrom + 1) % 4); }, 400); },
    kill: function () { clearTimers(); root = null; GB.classList.remove('mj'); },
    _test: { shanten: function (hand, meldCount) { return shantenOf(counts(hand), meldCount || 0); },
      ukeire: function (hand, meldCount, visible) {
        var c = counts(hand);
        return ukeireOf(c, meldCount || 0, visible || c.slice(), shantenOf(c, meldCount || 0));
      },
      evaluateDiscards: evaluateDiscards, chooseDiscard: chooseDiscardPure,
      claimEval: claimEvalPure, chowOptionsFor: chowOptionsFor, canWin: canWin }
  };
})();
