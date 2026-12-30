/**
 * =====================================================================
 *  الذكاء الاصطناعي العادل للدومينو — games/domino-ai.js
 * =====================================================================
 *  يلتزم هذا الملف بالمعلومات العامة المتاحة للّاعب فقط:
 *   - يده الخاصة
 *   - أطراف السلسلة والقطع المكشوفة على الطاولة
 *   - سجل التمريرات (أي الأرقام مرّر عندها الخصم سابقاً)
 *   - عدد القطع المتبقية في السحب
 *  ولا يستطيع أبداً رؤية قطع الخصوم المخفية أو الغش.
 * =====================================================================
 */
(function () {
  "use strict";

  function getLegalMoves(hand, leftEnd, rightEnd, forcedTileId) {
    const moves = [];
    for (const tile of hand) {
      if (forcedTileId && tile.id !== forcedTileId) continue;

      if (leftEnd === null || rightEnd === null) {
        moves.push({ tile, side: "right" });
        continue;
      }

      const matchLeft = tile.a === leftEnd || tile.b === leftEnd;
      const matchRight = tile.a === rightEnd || tile.b === rightEnd;

      if (matchLeft) moves.push({ tile, side: "left" });
      if (matchRight && (leftEnd !== rightEnd || !matchLeft)) {
        moves.push({ tile, side: "right" });
      }
    }
    return moves;
  }

  function tilePips(tile) {
    return tile.a + tile.b;
  }

  function resultingEnds(tile, side, leftEnd, rightEnd) {
    if (leftEnd === null || rightEnd === null) {
      return { left: tile.a, right: tile.b };
    }
    if (side === "left") {
      const nextLeft = tile.a === leftEnd ? tile.b : tile.a;
      return { left: nextLeft, right: rightEnd };
    }
    const nextRight = tile.b === rightEnd ? tile.a : tile.b;
    return { left: leftEnd, right: nextRight };
  }

  function countMySuits(hand, excludeId) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const t of hand) {
      if (t.id === excludeId) continue;
      counts[t.a] += 1;
      if (t.b !== t.a) counts[t.b] += 1;
    }
    return counts;
  }

  function countUnseenSuits(hand, playedTiles) {
    // كل رقم يظهر في 7 قطع ضمن مجموعة Double-Six
    const seen = [0, 0, 0, 0, 0, 0, 0];
    const mark = (t) => {
      seen[t.a] += 1;
      if (t.b !== t.a) seen[t.b] += 1;
    };
    for (const t of hand) mark(t);
    for (const t of playedTiles) mark(t);
    return seen.map((c) => Math.max(0, 7 - c));
  }

  function chooseMove(difficulty, publicState) {
    const {
      hand,
      leftEnd,
      rightEnd,
      forcedTileId = null,
      playedTiles = [],
      opponentPassedSuits = new Set()
    } = publicState;

    const moves = getLegalMoves(hand, leftEnd, rightEnd, forcedTileId);
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];

    // سهل: اختيار عشوائي بين الحركات القانونية
    if (difficulty === "easy") {
      return moves[Math.floor(Math.random() * moves.length)];
    }

    const unseen = countUnseenSuits(hand, playedTiles);

    let bestMove = moves[0];
    let bestScore = -Infinity;

    for (const move of moves) {
      const { tile, side } = move;
      const myCounts = countMySuits(hand, tile.id);
      const ends = resultingEnds(tile, side, leftEnd, rightEnd);
      const pips = tilePips(tile);
      const isDouble = tile.a === tile.b;

      let score = 0;

      // متوسط: التخلص من القطع الثقيلة والمزدوجات ودعم تنوع اليد
      score += pips * 1.4;
      if (isDouble) {
        score += myCounts[tile.a] > 0 ? 5.5 : 2.0;
      }
      score += (myCounts[ends.left] + myCounts[ends.right]) * 2.1;

      if (difficulty === "hard") {
        // صعب: استثمار سجل تمريرات الخصم (معلومة عامة) وحساب الأرقام المتبقية
        if (opponentPassedSuits.has(ends.left)) score += 9.5;
        if (opponentPassedSuits.has(ends.right)) score += 9.5;

        // تفضيل جعل الطرفين على رقم نملك منه عدداً جيداً مقارنة بالقطع غير المرئية
        score += myCounts[ends.left] * 2.4 - unseen[ends.left] * 0.65;
        score += myCounts[ends.right] * 2.4 - unseen[ends.right] * 0.65;

        // إن كانت اليد فيها قطعة مزدوجة واحدة وبلا دعم، نحرص على التخلص منها مبكراً
        if (isDouble) score += 3.2;

        // إن كان بالإمكان ترك طرفين متشابهين نسيطر عليهما
        if (ends.left === ends.right && myCounts[ends.left] >= 2) {
          score += 5.0;
        }
      }

      // كسر تعادل عشوائي طفيف لتفادي التكرار الآلي
      score += Math.random() * 0.4;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    return bestMove;
  }

  window.DominoAI = {
    getLegalMoves,
    chooseMove,
    tilePips
  };
})();
