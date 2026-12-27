/* gbanqi — 象棋暗棋（翻棋），懶載入 */
GAMES.gbanqi = (function () {
  var ROWS = 4, COLS = 8;
  // rank: 7將帥 6士仕 5象相 4車俥 3馬傌 2炮 1兵卒
  var RED = { 7: '帥', 6: '仕', 5: '相', 4: '俥', 3: '傌', 2: '炮', 1: '兵' };
  var BLACK = { 7: '將', 6: '士', 5: '象', 4: '車', 3: '馬', 2: '炮', 1: '卒' };
  var VALUE = { 7: 70, 6: 40, 5: 30, 4: 50, 3: 35, 2: 45, 1: 10 };
  var board, myColor, turn, sel, over, timers = [], gridEl, infoEl, captured;
  function idx(r, c) { return r * COLS + c; }
  function inside(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }
  function canCapture(a, b) {
    if (a.rank === 2) return true; // 炮跳吃不限大小（需炮架，另判）
    if (a.rank === 1 && b.rank === 7) return true; // 兵卒吃將帥
    if (a.rank === 7 && b.rank === 1) return false; // 將帥不能吃兵卒
    return a.rank >= b.rank;
  }
  /* 從 i 出發所有合法步：{to, capture}；翻棋另外處理 */
  function movesFrom(i, bd) {
    bd = bd || board;
    var p = bd[i];
    if (!p || !p.face) return [];
    var r = Math.floor(i / COLS), c = i % COLS, out = [];
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
      var r1 = r + d[0], c1 = c + d[1];
      if (!inside(r1, c1)) return;
      var j = idx(r1, c1), q = bd[j];
      if (p.rank === 2) {
        // 炮：走一格到空格；吃子隔恰一個炮架跳吃（炮架可遠可近，炮架與目標之間不能有其他棋）
        if (!q) out.push({ to: j, capture: false });
        var r2 = r, c2 = c, screens = 0;
        while (true) {
          r2 += d[0]; c2 += d[1];
          if (!inside(r2, c2)) break;
          var cell = bd[idx(r2, c2)];
          if (!cell) continue;
          screens++;
          if (screens === 2) {
            if (cell.face && cell.color !== p.color) out.push({ to: idx(r2, c2), capture: true });
            break;
          }
        }
      } else {
        if (!q) out.push({ to: j, capture: false });
        else if (q.face && q.color !== p.color && canCapture(p, q)) out.push({ to: j, capture: true });
      }
    });
    return out;
  }
  function hasAnyMove(color) {
    for (var i = 0; i < 32; i++) {
      var p = board[i];
      if (!p) continue;
      if (!p.face) return true; // 還能翻棋
      if (p.color === color && movesFrom(i).length) return true;
    }
    return false;
  }
  function pieceCount(color) {
    return board.filter(function (p) { return p && p.color === color; }).length;
  }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function stats() {
    gStats([['你的顏色', myColor ? (myColor === 'red' ? '紅' : '黑') : '未定（先翻者定）'],
      ['紅/黑剩', pieceCount('red') + '/' + pieceCount('black')],
      ['回合', over ? '結束' : turn === 'me' ? '你' : '電腦']]);
  }
  function render() {
    if (!gridEl) return;
    var targets = {};
    if (sel >= 0) movesFrom(sel).forEach(function (m) { targets[m.to] = m.capture; });
    gridEl.innerHTML = '';
    board.forEach(function (p, i) {
      var b = el('button', 'bq-cell', gridEl);
      b.type = 'button';
      if (!p) { b.classList.add('bq-empty'); }
      else if (!p.face) { b.classList.add('bq-back'); b.setAttribute('aria-label', '未翻開'); }
      else {
        b.classList.add(p.color === 'red' ? 'bq-red' : 'bq-black');
        b.textContent = (p.color === 'red' ? RED : BLACK)[p.rank];
      }
      if (i === sel) b.classList.add('bq-sel');
      if (targets[i] !== undefined) b.classList.add(targets[i] ? 'bq-cap' : 'bq-move');
      b.addEventListener('click', function () { tap(i); });
    });
    infoEl.textContent = captured.length
      ? '已吃掉：' + captured.map(function (p) { return (p.color === 'red' ? RED : BLACK)[p.rank]; }).join(' ')
      : '';
    stats();
  }
  function finish(win, msg) {
    over = true;
    if (win) { sfx('win'); buzz(80); burst(24); bd('banqi'); addXp(25); gBest('gbanqi', 1); }
    else { sfx('bad'); buzz(60); }
    gMsg(msg + ' 按「新遊戲」再來一局');
    render();
  }
  function checkEnd() {
    if (!myColor) return false;
    var aiColor = myColor === 'red' ? 'black' : 'red';
    if (!pieceCount(aiColor) || !hasAnyMove(aiColor)) { finish(true, '🎉 你贏了！電腦無棋可走。'); return true; }
    if (!pieceCount(myColor) || !hasAnyMove(myColor)) { finish(false, '電腦贏了，你無棋可走。'); return true; }
    return false;
  }
  function tap(i) {
    if (over || turn !== 'me') return;
    var p = board[i];
    if (sel >= 0) {
      var m = movesFrom(sel).filter(function (x) { return x.to === i; })[0];
      if (m) { doMove(sel, i, 'me'); return; }
    }
    if (p && !p.face) { doFlip(i, 'me'); return; }
    if (p && p.face && myColor && p.color === myColor) {
      sel = sel === i ? -1 : i;
      sfx('tap'); render();
      return;
    }
    sel = -1; render();
  }
  function doFlip(i, who) {
    var p = board[i];
    p.face = true;
    sel = -1;
    sfx('good'); buzz(15);
    if (!myColor) {
      myColor = who === 'me' ? p.color : (p.color === 'red' ? 'black' : 'red');
      gMsg('翻出' + (p.color === 'red' ? '紅' : '黑') + (p.color === 'red' ? RED : BLACK)[p.rank] +
        '，你執' + (myColor === 'red' ? '紅' : '黑') + '、電腦執' + (myColor === 'red' ? '黑' : '紅'));
    } else {
      gMsg((who === 'me' ? '你' : '電腦') + '翻出' + (p.color === 'red' ? RED : BLACK)[p.rank]);
    }
    endTurn(who);
  }
  function doMove(from, to, who) {
    var p = board[from], q = board[to];
    if (q) {
      captured.push(q);
      sfx('eat'); buzz(30);
      gMsg((who === 'me' ? '你' : '電腦') + '的' + (p.color === 'red' ? RED : BLACK)[p.rank] +
        ' 吃掉 ' + (q.color === 'red' ? RED : BLACK)[q.rank] + '！');
    } else {
      sfx('tap');
      gMsg((who === 'me' ? '你' : '電腦') + '移動' + (p.color === 'red' ? RED : BLACK)[p.rank]);
    }
    board[to] = p; board[from] = null;
    sel = -1;
    endTurn(who);
  }
  function endTurn(who) {
    render();
    if (checkEnd()) return;
    turn = who === 'me' ? 'ai' : 'me';
    render();
    if (turn === 'ai') later(aiTurn, 650);
  }
  /* 電腦 AI：兩層搜尋（我走完後對手最佳吃子）+ 翻棋位置評估 */
  function material(bd, color) {
    var v = 0;
    bd.forEach(function (p) {
      if (!p) return;
      var val = p.face ? VALUE[p.rank] : 22; // 未翻開以期望值計
      v += p.color === color ? val : -val;
    });
    return v;
  }
  function captureMoves(bd, color) {
    var out = [];
    for (var i = 0; i < 32; i++) {
      var p = bd[i];
      if (!p || !p.face || p.color !== color) continue;
      movesFrom(i, bd).forEach(function (m) {
        if (m.capture) out.push({ from: i, to: m.to, gain: VALUE[bd[m.to].rank] });
      });
    }
    return out.sort(function (a, b) { return b.gain - a.gain; });
  }
  /* 三層搜尋：我走 → 對手最佳吃子 → 我最佳反吃 */
  function searchScore(bd, aiColor) {
    var opp = captureMoves(bd, myColor)[0];
    if (!opp) return material(bd, aiColor);
    var bd2 = bd.slice();
    bd2[opp.to] = bd2[opp.from]; bd2[opp.from] = null;
    var mine = captureMoves(bd2, aiColor)[0];
    var v = material(bd2, aiColor);
    if (mine) v += mine.gain * 0.8;
    return v;
  }
  function aiTurn() {
    if (over) return;
    var LVL = (window.GLEVEL?GLEVEL():1);
    if (LVL === 0 && Math.random() < 0.45) {
      var facedown0 = [];
      board.forEach(function (pp, ii) { if (pp && !pp.face) facedown0.push(ii); });
      if (facedown0.length) { doFlip(facedown0[Math.floor(Math.random() * facedown0.length)], 'ai'); return; }
    }
    var aiColor = myColor === 'red' ? 'black' : 'red';
    var candidates = [];
    var i, p;
    for (i = 0; i < 32; i++) {
      p = board[i];
      if (!p || !p.face || p.color !== aiColor) continue;
      movesFrom(i).forEach(function (m) { candidates.push({ from: i, to: m.to, capture: m.capture }); });
    }
    var best = null, bestScore = -1e9;
    candidates.forEach(function (cand) {
      var bd = board.slice();
      var capturedVal = bd[cand.to] ? VALUE[bd[cand.to].rank] : 0;
      bd[cand.to] = bd[cand.from]; bd[cand.from] = null;
      var score = searchScore(bd, aiColor) + capturedVal * 0.35 + Math.random() * [14, 1.5, 0.2][LVL];
      if (bd[cand.to].rank === 2) {
        score += movesFrom(cand.to, bd).filter(function (m) { return m.capture; }).length * 7;
      }
      // 大棋被兵卒貼身威脅要扣分（searchScore 已含反吃，這裡再加重將帥安全）
      if (bd[cand.to].rank === 7) {
        var r = Math.floor(cand.to / COLS), c = cand.to % COLS;
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
          var rr = r + d[0], cc = c + d[1];
          if (!inside(rr, cc)) return;
          var q = bd[idx(rr, cc)];
          if (q && q.face && q.color === myColor && q.rank === 1) score -= 45;
        });
      }
      if (score > bestScore) { bestScore = score; best = cand; }
    });
    /* 翻棋期望值：依剩餘未知棋組成計算，位置風險一併算 */
    var unknown = board.filter(function (pp) { return pp && !pp.face; });
    var flipBest = null, flipScore = -1e9;
    if (unknown.length) {
      var avgAi = 0, avgMy = 0, nAi = 0, nMy = 0;
      unknown.forEach(function (pp) {
        if (pp.color === aiColor) { avgAi += VALUE[pp.rank]; nAi++; }
        else { avgMy += VALUE[pp.rank]; nMy++; }
      });
      avgAi = nAi ? avgAi / nAi : 0;
      avgMy = nMy ? avgMy / nMy : 0;
      var pAi = nAi / unknown.length;
      unknown.forEach(function (pp) {
        var ii = board.indexOf(pp);
        var r = Math.floor(ii / COLS), c = ii % COLS;
        // 期望子力：翻出我方 +avgAi、翻出對方 -avgMy（未翻開原本以 22 計）
        var score = material(board, aiColor) + pAi * (avgAi - 22) - (1 - pAi) * (avgMy - 22);
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
          var rr = r + d[0], cc = c + d[1];
          if (!inside(rr, cc)) return;
          var q = board[idx(rr, cc)];
          if (!q || !q.face) return;
          if (q.color === aiColor) score += VALUE[q.rank] * 0.3;
          else score -= VALUE[q.rank] * 0.45;
        });
        score += Math.random() * 2;
        if (score > flipScore) { flipScore = score; flipBest = ii; }
      });
    }
    if (best && (best.capture || flipBest === null || bestScore >= flipScore)) {
      doMove(best.from, best.to, 'ai'); return;
    }
    if (flipBest !== null) { doFlip(flipBest, 'ai'); return; }
    if (best) { doMove(best.from, best.to, 'ai'); return; }
    checkEnd();
  }
  function reset() {
    timers.forEach(clearTimeout); timers = [];
    var pieces = [];
    ['red', 'black'].forEach(function (color) {
      [7, 6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 1, 1, 1].forEach(function (rank) {
        pieces.push({ color: color, rank: rank, face: false });
      });
    });
    for (var i = pieces.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = pieces[i];
      pieces[i] = pieces[j]; pieces[j] = t;
    }
    board = pieces;
    myColor = null; turn = 'me'; sel = -1; over = false; captured = [];
    gBest('gbanqi');
    gMsg('暗棋開始，你先翻一顆棋定顏色');
    render();
  }
  return {
    hint: '象棋暗棋：32 顆棋蓋著洗牌，你先翻棋定顏色（紅／黑）。輪流翻棋或移動：將帥>士仕>象相>車俥>馬傌>炮>兵卒，兵卒可吃將帥、將帥不能吃兵卒；炮要隔一個炮架跳吃。吃光對方或讓對方無棋可走就贏',
    mount: function () {
      timers = []; GB.classList.add('banqi');
      var root = el('div', 'bq-root', GB);
      gridEl = el('div', 'bq-grid', root);
      infoEl = el('div', 'bq-info', root);
      reset();
    },
    reset: reset,
    stop: function () { timers.forEach(clearTimeout); timers = []; },
    resume: function () { if (!over && turn === 'ai') later(aiTurn, 400); },
    kill: function () { timers.forEach(clearTimeout); timers = []; gridEl = null; GB.classList.remove('banqi'); }
  };
})();
