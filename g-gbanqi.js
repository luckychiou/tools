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
  /* ===== 電腦 AI：alpha-beta + 迭代加深 + 置換表 + 吃子延伸搜尋 + 翻棋期望值 =====
     棋盤編碼：0 空、99 未翻開、正數紅/負數黑（絕對值 rank 1兵2炮3馬4車5象6士7將）。
     未翻棋的身分不進搜尋：只用「剩餘棋種組成」(pool，由已翻/已吃推得) 算翻棋期望值。
     等級 idx 0-9：深度/時間/失誤率拉開，10 級迭代加深至約 1.4 秒、零失誤。 */
  var BQ_VAL = [0, 12, 55, 38, 52, 34, 46, 95];
  var BQ_DEPTH = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
  var BQ_TIME = [60, 80, 120, 200, 350, 500, 700, 900, 1100, 1400];
  var BQ_BLUNDER = [0.40, 0.32, 0.24, 0.16, 0.10, 0.06, 0.035, 0.015, 0.005, 0];
  var BQ_NOISE = [30, 24, 18, 13, 9, 6, 4, 2, 1, 0];
  var BQ_NEI = [];
  for (var bi = 0; bi < 32; bi++) {
    var br = Math.floor(bi / COLS), bc = bi % COLS, nb = [];
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
      if (inside(br + d[0], bc + d[1])) nb.push(idx(br + d[0], bc + d[1]));
    });
    BQ_NEI.push(nb);
  }
  function bqCanCap(aRank, bRank) {
    if (aRank === 2) return true;
    if (aRank === 1 && bRank === 7) return true;
    if (aRank === 7 && bRank === 1) return false;
    return aRank >= bRank;
  }
  /* 產生 sign 方所有合法步（移動+吃子，不含翻棋），吃子依 MVV-LVA 排序在前 */
  function bqGenMoves(b, sign) {
    var out = [];
    for (var i = 0; i < 32; i++) {
      var p = b[i];
      if (!p || p === 99 || (p > 0) !== (sign > 0)) continue;
      var rank = Math.abs(p), r = Math.floor(i / COLS), c = i % COLS;
      for (var d = 0; d < 4; d++) {
        var dr = [-1, 1, 0, 0][d], dc = [0, 0, -1, 1][d];
        var r1 = r + dr, c1 = c + dc;
        if (!inside(r1, c1)) continue;
        var j = idx(r1, c1), q = b[j];
        if (rank === 2) {
          if (!q) out.push({ from: i, to: j, cap: 0, ord: 0 });
          var r2 = r, c2 = c, screens = 0;
          while (true) {
            r2 += dr; c2 += dc;
            if (!inside(r2, c2)) break;
            var cell = b[idx(r2, c2)];
            if (!cell) continue;
            screens++;
            if (screens === 2) {
              if (cell !== 99 && (cell > 0) !== (sign > 0)) {
                out.push({ from: i, to: idx(r2, c2), cap: Math.abs(cell),
                  ord: 1000 + BQ_VAL[Math.abs(cell)] * 10 - BQ_VAL[2] });
              }
              break;
            }
          }
        } else {
          if (!q) out.push({ from: i, to: j, cap: 0, ord: 0 });
          else if (q !== 99 && (q > 0) !== (sign > 0) && bqCanCap(rank, Math.abs(q))) {
            out.push({ from: i, to: j, cap: Math.abs(q),
              ord: 1000 + BQ_VAL[Math.abs(q)] * 10 - BQ_VAL[rank] });
          }
        }
      }
    }
    out.sort(function (a, b2) { return b2.ord - a.ord; });
    return out;
  }
  /* 局面評估（aiSign 視角）：子力、行動力、威脅/懸空子、炮架、兵貼將、將帥安全 */
  function bqEvaluate(b, aiSign, ctx) {
    var v = ctx.unknownSigned; // 未翻棋期望子力（組成已知、位置未知，總和固定）
    var myMob = 0, oppMob = 0, myPieces = 0, oppPieces = 0;
    var attacked = {}; // square -> 最便宜攻擊者價值
    var i, p, rank, mine;
    for (i = 0; i < 32; i++) {
      p = b[i];
      if (!p || p === 99) continue;
      rank = Math.abs(p); mine = (p > 0) === (aiSign > 0);
      v += mine ? BQ_VAL[rank] : -BQ_VAL[rank];
      if (mine) myPieces++; else oppPieces++;
    }
    for (i = 0; i < 32; i++) {
      p = b[i];
      if (!p || p === 99) continue;
      rank = Math.abs(p); mine = (p > 0) === (aiSign > 0);
      var sign = p > 0 ? 1 : -1;
      var ms = bqGenMovesAt(b, i, sign);
      var mob = ms.length, bestThreat = 0;
      ms.forEach(function (m) {
        if (m.cap) {
          if (!attacked[m.to] || BQ_VAL[rank] < attacked[m.to]) attacked[m.to] = BQ_VAL[rank];
          var gain = BQ_VAL[m.cap] - (BQ_VAL[rank] < BQ_VAL[m.cap] ? 0 : BQ_VAL[rank] * 0.55);
          if (gain > bestThreat) bestThreat = gain;
        }
      });
      if (mine) { myMob += mob; v += bestThreat * 0.10; }
      else { oppMob += mob; v -= bestThreat * 0.10; }
      if (rank === 2) { // 炮：有炮架對著敵子/未翻棋才有威脅，完全無架扣分
        var lines = bqCannonLines(b, i, sign);
        v += (mine ? 1 : -1) * (lines.enemy * 5 + lines.unknown * 2.5 - (lines.screens === 0 ? 7 : 0));
      }
      if (rank === 1) { // 兵卒貼敵將帥
        BQ_NEI[i].forEach(function (j) {
          var q = b[j];
          if (q && q !== 99 && Math.abs(q) === 7 && (q > 0) !== (p > 0)) {
            v += mine ? 12 : -12;
          }
        });
      }
      if (rank === 7) { // 將帥安全：鄰格未翻棋（可能翻出兵卒）與可吃將的敵子
        var risk = 0;
        BQ_NEI[i].forEach(function (j) {
          var q = b[j];
          if (q === 99) risk += 3;
          else if (q && (q > 0) !== (p > 0) && bqCanCap(Math.abs(q), 7)) risk += 6;
        });
        v += mine ? -risk : risk;
        v += (mine ? 1 : -1) * mob * 0.8;
      }
    }
    // 懸空子：被較便宜的敵子攻擊且無保護
    for (var sq in attacked) {
      var victim = b[sq];
      if (!victim || victim === 99) continue;
      var vVal = BQ_VAL[Math.abs(victim)], aVal = attacked[sq];
      if (aVal >= vVal) continue;
      var defended = false;
      BQ_NEI[sq].forEach(function (j) {
        var q = b[j];
        if (q && q !== 99 && (q > 0) === (victim > 0) && j !== +sq &&
          bqCanCap(Math.abs(q), Math.abs(victim)) && Math.abs(q) !== 2) defended = true;
      });
      var pen = Math.min(vVal * 0.35, (vVal - aVal) * (defended ? 0.10 : 0.25));
      v += (victim > 0) === (aiSign > 0) ? -pen : pen;
    }
    v += (myMob - oppMob) * 0.32;
    // 領先時鼓勵換子（子力差放大），落後時保留複雜度
    var matDiff = v - ctx.unknownSigned;
    if (matDiff > 0) v += matDiff * (32 - myPieces - oppPieces) * 0.004;
    return v;
  }
  function bqGenMovesAt(b, i, sign) {
    var p = b[i], rank = Math.abs(p), r = Math.floor(i / COLS), c = i % COLS, out = [];
    for (var d = 0; d < 4; d++) {
      var dr = [-1, 1, 0, 0][d], dc = [0, 0, -1, 1][d];
      var r1 = r + dr, c1 = c + dc;
      if (!inside(r1, c1)) continue;
      var j = idx(r1, c1), q = b[j];
      if (rank === 2) {
        if (!q) out.push({ from: i, to: j, cap: 0 });
        var r2 = r, c2 = c, screens = 0;
        while (true) {
          r2 += dr; c2 += dc;
          if (!inside(r2, c2)) break;
          var cell = b[idx(r2, c2)];
          if (!cell) continue;
          screens++;
          if (screens === 2) {
            if (cell !== 99 && (cell > 0) !== (sign > 0)) {
              out.push({ from: i, to: idx(r2, c2), cap: Math.abs(cell) });
            }
            break;
          }
        }
      } else {
        if (!q) out.push({ from: i, to: j, cap: 0 });
        else if (q !== 99 && (q > 0) !== (sign > 0) && bqCanCap(rank, Math.abs(q))) {
          out.push({ from: i, to: j, cap: Math.abs(q) });
        }
      }
    }
    return out;
  }
  function bqCannonLines(b, i, sign) {
    var r = Math.floor(i / COLS), c = i % COLS, enemy = 0, unknown = 0, screens = 0;
    for (var d = 0; d < 4; d++) {
      var dr = [-1, 1, 0, 0][d], dc = [0, 0, -1, 1][d];
      var r2 = r, c2 = c, sc = 0;
      while (true) {
        r2 += dr; c2 += dc;
        if (!inside(r2, c2)) break;
        var cell = b[idx(r2, c2)];
        if (!cell) continue;
        sc++;
        if (sc === 1) screens++;
        if (sc === 2) {
          if (cell === 99) unknown++;
          else if ((cell > 0) !== (sign > 0)) enemy++;
          break;
        }
      }
    }
    return { enemy: enemy, unknown: unknown, screens: screens };
  }
  function bqHasFlip(b) {
    for (var i = 0; i < 32; i++) if (b[i] === 99) return true;
    return false;
  }
  function bqFaceupCount(b, sign) {
    var n = 0;
    for (var i = 0; i < 32; i++) {
      var p = b[i];
      if (p && p !== 99 && (p > 0) === (sign > 0)) n++;
    }
    return n;
  }
  /* alpha-beta（max/min）+ 置換表 + 吃子延伸；ctx 含 pool 組成與時間上限 */
  function bqSearch(b, depth, alpha, beta, aiSign, turnSign, ctx, ply) {
    ctx.nodes++;
    if ((ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) ctx.abort = true;
    if (ctx.abort) return bqEvaluate(b, aiSign, ctx);
    var myLeft = bqFaceupCount(b, aiSign) + ctx.poolAi;
    var oppLeft = bqFaceupCount(b, -aiSign) + ctx.poolOpp;
    if (!myLeft) return -100000 + ply;
    if (!oppLeft) return 100000 - ply;
    if (depth <= 0) return bqQuiesce(b, alpha, beta, aiSign, turnSign, ctx, ply, 0);
    var key = null, ttMove = null;
    if (depth >= 2) {
      key = turnSign + '|' + b.join(',');
      var hit = ctx.tt[key];
      if (hit && hit.depth >= depth) {
        if (hit.flag === 0) return hit.score;
        if (hit.flag === 1 && hit.score > alpha) alpha = hit.score;
        if (hit.flag === 2 && hit.score < beta) beta = hit.score;
        if (alpha >= beta) return hit.score;
        ttMove = hit.move;
      } else if (hit) ttMove = hit.move;
    }
    var moves = bqGenMoves(b, turnSign);
    if (!moves.length) {
      if (bqHasFlip(b)) return bqEvaluate(b, aiSign, ctx); // 只能翻棋，期望值近似
      return turnSign === aiSign ? -100000 + ply : 100000 - ply;
    }
    if (ttMove) {
      for (var ti = 0; ti < moves.length; ti++) {
        if (moves[ti].from === ttMove.from && moves[ti].to === ttMove.to) {
          moves[ti].ord += 100000;
          break;
        }
      }
      moves.sort(function (a, b2) { return b2.ord - a.ord; });
    }
    var alpha0 = alpha, beta0 = beta, bestMove = moves[0], i, nb, score;
    if (turnSign === aiSign) {
      var best = -Infinity;
      for (i = 0; i < moves.length; i++) {
        nb = b.slice(); nb[moves[i].to] = nb[moves[i].from]; nb[moves[i].from] = 0;
        score = bqSearch(nb, depth - 1, alpha, beta, aiSign, -turnSign, ctx, ply + 1);
        if (score > best) { best = score; bestMove = moves[i]; }
        if (best > alpha) alpha = best;
        if (alpha >= beta || ctx.abort) break;
      }
      if (key && !ctx.abort) {
        ctx.tt[key] = { depth: depth, score: best, move: bestMove,
          flag: best <= alpha0 ? 2 : best >= beta0 ? 1 : 0 };
      }
      return best;
    }
    var worst = Infinity;
    for (i = 0; i < moves.length; i++) {
      nb = b.slice(); nb[moves[i].to] = nb[moves[i].from]; nb[moves[i].from] = 0;
      score = bqSearch(nb, depth - 1, alpha, beta, aiSign, -turnSign, ctx, ply + 1);
      if (score < worst) { worst = score; bestMove = moves[i]; }
      if (worst < beta) beta = worst;
      if (alpha >= beta || ctx.abort) break;
    }
    if (key && !ctx.abort) {
      ctx.tt[key] = { depth: depth, score: worst, move: bestMove,
        flag: worst <= alpha0 ? 2 : worst >= beta0 ? 1 : 0 };
    }
    return worst;
  }
  /* 吃子延伸搜尋：只搜吃子，避免水平線效應（剛吃完就停、看不到回吃） */
  function bqQuiesce(b, alpha, beta, aiSign, turnSign, ctx, ply, qd) {
    var stand = bqEvaluate(b, aiSign, ctx);
    if (qd >= 8 || ctx.abort) return stand;
    if (turnSign === aiSign) {
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
    } else {
      if (stand <= alpha) return stand;
      if (stand < beta) beta = stand;
    }
    var caps = bqGenMoves(b, turnSign).filter(function (m) { return m.cap; });
    var best = stand, i, nb, score;
    for (i = 0; i < caps.length; i++) {
      // delta pruning：吃掉也追不回就跳過
      if (turnSign === aiSign && stand + BQ_VAL[caps[i].cap] + 30 < alpha) continue;
      if (turnSign !== aiSign && stand - BQ_VAL[caps[i].cap] - 30 > beta) continue;
      nb = b.slice(); nb[caps[i].to] = nb[caps[i].from]; nb[caps[i].from] = 0;
      score = bqQuiesce(nb, alpha, beta, aiSign, -turnSign, ctx, ply + 1, qd + 1);
      if (turnSign === aiSign) {
        if (score > best) best = score;
        if (best > alpha) alpha = best;
      } else {
        if (score < best) best = score;
        if (best < beta) beta = best;
      }
      if (alpha >= beta) break;
    }
    return best;
  }
  /* 翻棋期望值：依剩餘棋種組成逐種模擬翻開，含對手回應搜尋；位置風險自然入帳
     （翻在敵大子旁邊，翻出自己大子會被吃、翻出敵子可能被我吃） */
  function bqFlipValue(b, pos, aiSign, ctx, depth) {
    var total = 0, ev = 0;
    ctx.pool.forEach(function (k) { total += k.count; });
    if (!total) return -Infinity;
    for (var i = 0; i < ctx.pool.length; i++) {
      var k = ctx.pool[i];
      var nb = b.slice();
      nb[pos] = k.sign * k.rank;
      var sub = {
        pool: ctx.pool.map(function (x, xi) {
          return xi === i ? { sign: x.sign, rank: x.rank, count: x.count - 1 } : x;
        }).filter(function (x) { return x.count > 0; }),
        poolAi: ctx.poolAi - (k.sign === aiSign ? 1 : 0),
        poolOpp: ctx.poolOpp - (k.sign === aiSign ? 0 : 1),
        unknownSigned: ctx.unknownSigned - (k.sign === aiSign ? BQ_VAL[k.rank] : -BQ_VAL[k.rank]),
        tt: ctx.tt, nodes: ctx.nodes, deadline: ctx.deadline, abort: ctx.abort
      };
      var score = depth > 0
        ? bqSearch(nb, depth, -Infinity, Infinity, aiSign, -aiSign, sub, 1)
        : bqEvaluate(nb, aiSign, sub);
      ctx.nodes = sub.nodes;
      if (sub.abort) ctx.abort = true;
      ev += (k.count / total) * score;
      if (ctx.abort) break;
    }
    return ev;
  }
  /* 主決策：回傳 {type:'move',from,to} 或 {type:'flip',at}，附深度/節點/耗時供測試 */
  function bqChoose(b, aiSign, lvl, timeCapMs) {
    var t0 = Date.now();
    var budget = timeCapMs || BQ_TIME[lvl];
    var poolMap = {}, unknownSigned = 0, poolAi = 0, poolOpp = 0, flips = [];
    // pool 組成由呼叫端以 ctxPool 傳入（真實牌局由已翻/已吃推得）；未傳時由未翻棋組成推得
    var poolSrc = b._pool || null;
    if (poolSrc) {
      poolSrc.forEach(function (k) {
        poolMap[k.sign + ':' + k.rank] = { sign: k.sign, rank: k.rank, count: k.count };
      });
    }
    for (var i = 0; i < 32; i++) {
      if (b[i] === 99) {
        flips.push(i);
        if (!poolSrc) {
          // 測試棋盤：未翻棋組成即 pool（只用組成、不用位置身分）
        }
      }
    }
    if (!poolSrc && b._poolFromBoard) {
      b._poolFromBoard.forEach(function (k) {
        var key = k.sign + ':' + k.rank;
        if (!poolMap[key]) poolMap[key] = { sign: k.sign, rank: k.rank, count: 0 };
        poolMap[key].count++;
      });
    }
    var pool = Object.keys(poolMap).map(function (k) { return poolMap[k]; });
    pool.forEach(function (k) {
      if (k.sign === aiSign) { poolAi += k.count; unknownSigned += BQ_VAL[k.rank] * k.count; }
      else { poolOpp += k.count; unknownSigned -= BQ_VAL[k.rank] * k.count; }
    });
    var moves = bqGenMoves(b, aiSign);
    // 失誤：低級偶爾隨機走/翻（合法步內）
    if (Math.random() < BQ_BLUNDER[lvl] && (moves.length || flips.length)) {
      if (flips.length && (!moves.length || Math.random() < 0.5)) {
        return { type: 'flip', at: flips[Math.floor(Math.random() * flips.length)],
          depth: 0, nodes: 0, ms: Date.now() - t0, blunder: true };
      }
      var rm = moves[Math.floor(Math.random() * moves.length)];
      return { type: 'move', from: rm.from, to: rm.to, depth: 0, nodes: 0,
        ms: Date.now() - t0, blunder: true };
    }
    var ctx = { pool: pool, poolAi: poolAi, poolOpp: poolOpp,
      unknownSigned: unknownSigned, tt: {}, nodes: 0,
      deadline: t0 + budget, abort: false };
    var bestMove = null, bestMoveScore = -Infinity, depthReached = 0;
    if (moves.length) {
      var moveBudget = flips.length ? budget * 0.62 : budget;
      ctx.deadline = t0 + moveBudget;
      var ordered = moves.slice();
      for (var depth = 1; depth <= BQ_DEPTH[lvl]; depth++) {
        ctx.abort = false;
        var alpha = -Infinity, curBest = null, curScore = -Infinity, complete = true;
        for (var mi = 0; mi < ordered.length; mi++) {
          var mv = ordered[mi];
          var nb = b.slice(); nb[mv.to] = nb[mv.from]; nb[mv.from] = 0;
          var score = bqSearch(nb, depth - 1, alpha, Infinity, aiSign, -aiSign, ctx, 1);
          if (ctx.abort) { complete = false; break; }
          score += Math.random() * BQ_NOISE[lvl] * (depth === BQ_DEPTH[lvl] ? 1 : 0.3);
          mv._s = score;
          if (score > curScore) { curScore = score; curBest = mv; }
          if (score > alpha) alpha = score;
        }
        if (complete && curBest) {
          bestMove = curBest; bestMoveScore = curScore; depthReached = depth;
          ordered.sort(function (a, b2) { return (b2._s || 0) - (a._s || 0); });
          if (curScore > 90000) break;
          if (Date.now() - t0 > moveBudget * 0.55 && depth >= 7) break;
        } else break;
        if (Date.now() > ctx.deadline) break;
      }
      if (!bestMove) { bestMove = moves[0]; bestMoveScore = bqEvaluate(b, aiSign, ctx); }
    }
    var bestFlip = null, bestFlipScore = -Infinity;
    if (flips.length && pool.length) {
      ctx.deadline = t0 + budget;
      ctx.abort = false;
      // 先用淺層期望值（翻開+對手最佳吃子回應近似）篩位置，再深算前幾名
      var quick = flips.map(function (pos) {
        var ev = bqFlipValue(b, pos, aiSign, ctx, 0);
        // 位置風險微調：鄰格敵大子多、或鄰格是我大子可保護
        var risk = 0;
        BQ_NEI[pos].forEach(function (j) {
          var q = b[j];
          if (q && q !== 99) {
            if ((q > 0) !== (aiSign > 0)) risk -= BQ_VAL[Math.abs(q)] * 0.05;
            else risk += BQ_VAL[Math.abs(q)] * 0.03;
          }
        });
        return { pos: pos, ev: ev + risk };
      }).sort(function (a, b2) { return b2.ev - a.ev; });
      var refineN = lvl >= 7 ? 6 : lvl >= 4 ? 4 : 2;
      var flipDepth = Math.max(1, Math.min(depthReached - 1, lvl >= 7 ? 5 : 3));
      for (var fi = 0; fi < Math.min(refineN, quick.length); fi++) {
        ctx.abort = false;
        var ev2 = bqFlipValue(b, quick[fi].pos, aiSign, ctx, flipDepth);
        ev2 += Math.random() * BQ_NOISE[lvl];
        if (!ctx.abort && ev2 > bestFlipScore) { bestFlipScore = ev2; bestFlip = quick[fi].pos; }
        if (Date.now() > ctx.deadline) break;
      }
      if (bestFlip === null && quick.length) {
        bestFlip = quick[0].pos; bestFlipScore = quick[0].ev;
      }
    }
    var result;
    if (bestMove && (bestFlip === null || bestMoveScore >= bestFlipScore)) {
      result = { type: 'move', from: bestMove.from, to: bestMove.to, score: bestMoveScore };
    } else if (bestFlip !== null) {
      result = { type: 'flip', at: bestFlip, score: bestFlipScore };
    } else if (bestMove) {
      result = { type: 'move', from: bestMove.from, to: bestMove.to, score: bestMoveScore };
    } else {
      result = { type: 'none' };
    }
    result.depth = depthReached;
    result.nodes = ctx.nodes;
    result.ms = Date.now() - t0;
    return result;
  }
  /* 真實牌局：由 board 物件轉編碼棋盤，pool 由全集扣除已翻與已吃推得（不偷看未翻身分） */
  function aiTurn() {
    if (over) return;
    if (!myColor) { // 理論上玩家先翻定色；保險隨機翻
      var fd = [];
      board.forEach(function (p, i) { if (p && !p.face) fd.push(i); });
      if (fd.length) doFlip(fd[Math.floor(Math.random() * fd.length)], 'ai');
      return;
    }
    var aiColor = myColor === 'red' ? 'black' : 'red';
    var aiSign = aiColor === 'red' ? 1 : -1;
    var b = board.map(function (p) {
      if (!p) return 0;
      if (!p.face) return 99;
      return (p.color === 'red' ? 1 : -1) * p.rank;
    });
    var remain = {};
    ['red', 'black'].forEach(function (color) {
      [7, 6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 1, 1, 1].forEach(function (rank) {
        var k = (color === 'red' ? 1 : -1) + ':' + rank;
        remain[k] = (remain[k] || 0) + 1;
      });
    });
    board.forEach(function (p) {
      if (p && p.face) remain[(p.color === 'red' ? 1 : -1) + ':' + p.rank]--;
    });
    captured.forEach(function (p) {
      remain[(p.color === 'red' ? 1 : -1) + ':' + p.rank]--;
    });
    b._pool = Object.keys(remain).filter(function (k) { return remain[k] > 0; })
      .map(function (k) {
        var parts = k.split(':');
        return { sign: +parts[0], rank: +parts[1], count: remain[k] };
      });
    var lvl = window.GLEVEL10 ? GLEVEL10() : 4;
    var choice = bqChoose(b, aiSign, lvl);
    if (choice.type === 'move') doMove(choice.from, choice.to, 'ai');
    else if (choice.type === 'flip') doFlip(choice.at, 'ai');
    else checkEnd();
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
    kill: function () { timers.forEach(clearTimeout); timers = []; gridEl = null; GB.classList.remove('banqi'); },
    _test: { choose: bqChoose, genMoves: bqGenMoves, evaluate: bqEvaluate,
      canCap: bqCanCap, movesFrom: movesFrom, VAL: BQ_VAL }
  };
})();
