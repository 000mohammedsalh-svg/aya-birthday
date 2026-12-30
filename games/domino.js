/**
 * محرك لعبة الدومينو الحقيقية (Double-Six — 28 قطعة)
 * يدعم: لاعبين أو 4 لاعبين (فريقين)، Draw وBlock، هدف نقاط قابل للتغيير،
 * ذكاء اصطناعي عادل من 3 مستويات، اللعب المحلي مع ستارة خصوصية، وصوتيات Web Audio.
 */
(function () {
  "use strict";

  const ALLOWED_THEMES = new Set(["midnight", "ivory", "burgundy", "emerald", "daylight"]);
  const ALLOWED_FONTS = new Set(["amiri", "ruqaa", "cairo", "tajawal", "marhey"]);

  try {
    const raw = localStorage.getItem("aya_bday_prefs_v1");
    if (raw) {
      const p = JSON.parse(raw);
      if (p && ALLOWED_THEMES.has(p.theme)) document.documentElement.setAttribute("data-theme", p.theme);
      if (p && ALLOWED_FONTS.has(p.font)) document.documentElement.setAttribute("data-font", p.font);
    }
  } catch { /* ignore */ }

  const store = window.AyaHubStorage;
  const AI = window.DominoAI;

  // مواقع النقاط داخل شبكة 3x3
  const PIP_MAP = {
    0: [],
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
  };

  let prefs = store.load().dominoPrefs;
  let audioCtx = null;
  let game = null;
  let selectedTileId = null;
  let aiTimer = null;
  let chatMuted = false;

  const el = {
    app: document.getElementById("domino-app"),
    setupPanel: document.getElementById("setup-panel"),
    gamePanel: document.getElementById("game-panel"),
    optPlayType: document.getElementById("opt-play-type"),
    optMode: document.getElementById("opt-mode"),
    optPlayers: document.getElementById("opt-players"),
    optDifficulty: document.getElementById("opt-difficulty"),
    optTarget: document.getElementById("opt-target"),
    prefTileColor: document.getElementById("pref-tile-color"),
    prefPipColor: document.getElementById("pref-pip-color"),
    prefTileStyle: document.getElementById("pref-tile-style"),
    prefTable: document.getElementById("pref-table"),
    startBtn: document.getElementById("start-match-btn"),
    soundSetupBtn: document.getElementById("sound-toggle-setup"),
    soundGameBtn: document.getElementById("sound-toggle-game"),
    scoresGroup: document.getElementById("scores-group"),
    metaBadge: document.getElementById("meta-badge"),
    opponentsRow: document.getElementById("opponents-row"),
    chainArea: document.getElementById("chain-area"),
    placeLeftBtn: document.getElementById("place-left-btn"),
    placeRightBtn: document.getElementById("place-right-btn"),
    drawBtn: document.getElementById("draw-btn"),
    passBtn: document.getElementById("pass-btn"),
    statusBanner: document.getElementById("status-banner"),
    handOwnerLabel: document.getElementById("hand-owner-label"),
    handPipCount: document.getElementById("hand-pip-count"),
    handTiles: document.getElementById("hand-tiles"),
    logList: document.getElementById("log-list"),
    chatToggleBtn: document.getElementById("chat-toggle-btn"),
    chatCard: document.getElementById("chat-card"),
    chatMuteBtn: document.getElementById("chat-mute-btn"),
    chatMsgs: document.getElementById("chat-msgs"),
    newSetupBtn: document.getElementById("new-setup-btn"),
    passOverlay: document.getElementById("pass-overlay"),
    passTitle: document.getElementById("pass-title"),
    revealHandBtn: document.getElementById("reveal-hand-btn"),
    roundOverlay: document.getElementById("round-overlay"),
    roundTitle: document.getElementById("round-title"),
    roundSummary: document.getElementById("round-summary"),
    roundScores: document.getElementById("round-scores"),
    nextRoundBtn: document.getElementById("next-round-btn"),
    backSetupBtn: document.getElementById("back-setup-btn")
  };

  /* -------------------- الصوتيات (Web Audio API محلياً 100%) -------------------- */

  function playTone(kind) {
    if (!prefs.soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (kind === "place") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.06);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.085);
      } else if (kind === "draw") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.06);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.start(now);
        osc.stop(now + 0.075);
      } else if (kind === "win") {
        [523.25, 659.25, 783.99].forEach((freq, i) => {
          const o = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          o.connect(g); g.connect(audioCtx.destination);
          o.type = "sine";
          o.frequency.setValueAtTime(freq, now + i * 0.11);
          g.gain.setValueAtTime(0.12, now + i * 0.11);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.35);
          o.start(now + i * 0.11);
          o.stop(now + i * 0.11 + 0.36);
        });
      } else if (kind === "pass") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(210, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
      }
    } catch { /* ignore */ }
  }

  /* -------------------- تطبيق وحفظ تفضيلات التخصيص -------------------- */

  function applyVisualPrefs() {
    el.app.setAttribute("data-tile-color", prefs.tileColor);
    el.app.setAttribute("data-pip-color", prefs.pipColor);
    el.app.setAttribute("data-tile-style", prefs.tileStyle);
    el.app.setAttribute("data-table", prefs.tableTheme);

    el.prefTileColor.value = prefs.tileColor;
    el.prefPipColor.value = prefs.pipColor;
    el.prefTileStyle.value = prefs.tileStyle;
    el.prefTable.value = prefs.tableTheme;
    el.optMode.value = prefs.defaultPlayers === 4 ? "block" : prefs.defaultMode;
    el.optMode.disabled = prefs.defaultPlayers === 4;
    el.optPlayers.value = String(prefs.defaultPlayers);
    el.optTarget.value = String(prefs.defaultTarget);
    el.optDifficulty.value = prefs.defaultDifficulty;

    const soundTxt = prefs.soundEnabled ? "الصوت: مفعّل" : "الصوت: مكتوم";
    el.soundSetupBtn.textContent = soundTxt;
    el.soundGameBtn.textContent = prefs.soundEnabled ? "🔊 الصوت" : "🔇 مكتوم";
  }

  function updatePref(partial) {
    prefs = store.saveDominoPrefs(partial);
    applyVisualPrefs();
  }

  /* -------------------- بناء مجموعة 28 قطعة Double-Six -------------------- */

  function createFullSet() {
    const tiles = [];
    for (let a = 0; a <= 6; a += 1) {
      for (let b = a; b <= 6; b += 1) {
        tiles.push({ id: `${a}-${b}`, a, b });
      }
    }
    return tiles;
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function sumPips(hand) {
    return hand.reduce((acc, t) => acc + t.a + t.b, 0);
  }

  function findStartingPlayerAndTile(players) {
    // قاعدة البداية: أعلى قطعة مزدوجة متاحة
    for (let v = 6; v >= 0; v -= 1) {
      for (let p = 0; p < players.length; p += 1) {
        const found = players[p].hand.find((t) => t.a === v && t.b === v);
        if (found) return { seat: p, tile: found, reason: `أعلى قطعة مزدوجة (${v}|${v})` };
      }
    }
    // حالة نادرة (في لاعبين فقط): لا توجد مزدوجة -> أعلى مجموع نقاط
    let bestSeat = 0;
    let bestTile = players[0].hand[0];
    let bestScore = -1;
    players.forEach((pl, idx) => {
      pl.hand.forEach((t) => {
        const sc = (t.a + t.b) * 10 + Math.max(t.a, t.b);
        if (sc > bestScore) {
          bestScore = sc;
          bestSeat = idx;
          bestTile = t;
        }
      });
    });
    return { seat: bestSeat, tile: bestTile, reason: `لا توجد مزدوجة — أعلى مجموع نقاط (${bestTile.a}|${bestTile.b})` };
  }

  /* -------------------- رسم قطعة دومينو -------------------- */

  function createHalfEl(value) {
    const half = document.createElement("div");
    half.className = "d-half";
    const active = new Set(PIP_MAP[value] || []);
    for (let i = 0; i < 9; i += 1) {
      const cell = document.createElement("span");
      if (active.has(i)) cell.className = "pip";
      half.appendChild(cell);
    }
    return half;
  }

  function createTileEl(a, b, orientation, extraClass = "") {
    const tile = document.createElement("div");
    tile.className = `d-tile ${orientation === "vertical" ? "is-vertical" : "is-horizontal"} ${extraClass}`.trim();
    const div = document.createElement("div");
    div.className = "d-divider";
    tile.append(createHalfEl(a), div, createHalfEl(b));
    tile.setAttribute("aria-label", `قطعة ${a} و ${b}`);
    return tile;
  }

  /* -------------------- بدء المباراة والجولات -------------------- */

  function startMatch() {
    if (aiTimer) clearTimeout(aiTimer);
    const playType = el.optPlayType.value === "local" ? "local" : "ai";
    const playerCount = Number(el.optPlayers.value) === 4 ? 4 : 2;
    const mode = playerCount === 4 ? "block" : (el.optMode.value === "block" ? "block" : "draw");
    const difficulty = ["easy", "medium", "hard"].includes(el.optDifficulty.value) ? el.optDifficulty.value : "medium";
    const targetRaw = Number(el.optTarget.value);
    const targetScore = Number.isFinite(targetRaw) ? Math.min(500, Math.max(20, Math.round(targetRaw))) : 100;

    updatePref({
      defaultMode: mode,
      defaultPlayers: playerCount,
      defaultTarget: targetScore,
      defaultDifficulty: difficulty
    });

    const state = store.load();
    const profile = store.getActiveProfile(state);
    const activeAv = state.avatars.find((a) => a.id === profile.selectedAvatarId) || state.avatars[0];

    const players = playerCount === 2
      ? [
          { seat: 0, name: activeAv.name, team: 0, isHuman: true, hand: [], passedSuits: new Set() },
          { seat: 1, name: playType === "local" ? "اللاعب 2" : "الكمبيوتر", team: 1, isHuman: playType === "local", hand: [], passedSuits: new Set() }
        ]
      : [
          { seat: 0, name: activeAv.name, team: 0, isHuman: true, hand: [], passedSuits: new Set() },
          { seat: 1, name: playType === "local" ? "اللاعب 2" : "خصم 1", team: 1, isHuman: playType === "local", hand: [], passedSuits: new Set() },
          { seat: 2, name: playType === "local" ? "اللاعب 3" : "زميلك", team: 0, isHuman: playType === "local", hand: [], passedSuits: new Set() },
          { seat: 3, name: playType === "local" ? "اللاعب 4" : "خصم 2", team: 1, isHuman: playType === "local", hand: [], passedSuits: new Set() }
        ];

    game = {
      playType,
      playerCount,
      mode,
      difficulty,
      targetScore,
      roundNumber: 0,
      scores: [0, 0], // team/player 0 vs team/player 1
      lastWinnerSeat: null,
      players,
      boneyard: [],
      chain: [],
      leftEnd: null,
      rightEnd: null,
      turnSeat: 0,
      forcedTileId: null,
      consecutivePasses: 0,
      roundOver: false,
      matchOver: false,
      log: [],
      hiddenForPass: false
    };

    el.setupPanel.hidden = true;
    el.gamePanel.hidden = false;
    el.roundOverlay.hidden = true;
    el.passOverlay.hidden = true;

    startRound();
  }

  function startRound() {
    if (aiTimer) clearTimeout(aiTimer);
    selectedTileId = null;
    game.roundNumber += 1;
    game.chain = [];
    game.leftEnd = null;
    game.rightEnd = null;
    game.boneyard = [];
    game.consecutivePasses = 0;
    game.roundOver = false;
    game.log = [];

    const deck = shuffle(createFullSet());
    game.players.forEach((pl, idx) => {
      pl.hand = deck.slice(idx * 7, idx * 7 + 7);
      pl.passedSuits = new Set();
    });

    if (game.playerCount === 2 && game.mode === "draw") {
      game.boneyard = deck.slice(14);
    }

    if (game.roundNumber === 1 || game.lastWinnerSeat === null) {
      const start = findStartingPlayerAndTile(game.players);
      game.turnSeat = start.seat;
      game.forcedTileId = start.tile.id;
      addLog(`الجولة ${game.roundNumber}: يبدأ ${game.players[start.seat].name} بـ ${start.reason}.`);
    } else {
      game.turnSeat = game.lastWinnerSeat;
      game.forcedTileId = null;
      addLog(`الجولة ${game.roundNumber}: يبدأ ${game.players[game.turnSeat].name} (فائز الجولة السابقة).`);
    }

    game.hiddenForPass = game.playType === "local";
    renderGame();
    maybeTriggerTurn();
  }

  function addLog(text) {
    game.log.unshift(text);
    if (game.log.length > 40) game.log.length = 40;
  }

  /* -------------------- تنفيذ الحركات والتحقق الصارم -------------------- */

  function canPlayOnSide(tile, side) {
    if (game.forcedTileId && tile.id !== game.forcedTileId) return false;
    if (game.leftEnd === null || game.rightEnd === null) return true;
    return side === "left"
      ? (tile.a === game.leftEnd || tile.b === game.leftEnd)
      : (tile.a === game.rightEnd || tile.b === game.rightEnd);
  }

  function playMove(seat, tileId, side) {
    if (game.roundOver || seat !== game.turnSeat) return false;
    const pl = game.players[seat];
    const idx = pl.hand.findIndex((t) => t.id === tileId);
    if (idx < 0) return false;
    const tile = pl.hand[idx];
    if (!canPlayOnSide(tile, side)) return false;

    pl.hand.splice(idx, 1);
    game.forcedTileId = null;
    game.consecutivePasses = 0;
    selectedTileId = null;

    if (game.chain.length === 0) {
      game.chain.push({ a: tile.a, b: tile.b, playedBy: seat });
      game.leftEnd = tile.a;
      game.rightEnd = tile.b;
      addLog(`${pl.name} افتتح بـ [${tile.a}|${tile.b}]`);
    } else if (side === "left") {
      // توجيه القطعة ليتطابق يمينها مع الطرف الأيسر للسلسلة
      const oriented = tile.b === game.leftEnd
        ? { a: tile.a, b: tile.b, playedBy: seat }
        : { a: tile.b, b: tile.a, playedBy: seat };
      game.chain.unshift(oriented);
      game.leftEnd = oriented.a;
      addLog(`${pl.name} وضع [${oriented.a}|${oriented.b}] يساراً`);
    } else {
      // توجيه القطعة ليتطابق يسارها مع الطرف الأيمن للسلسلة
      const oriented = tile.a === game.rightEnd
        ? { a: tile.a, b: tile.b, playedBy: seat }
        : { a: tile.b, b: tile.a, playedBy: seat };
      game.chain.push(oriented);
      game.rightEnd = oriented.b;
      addLog(`${pl.name} وضع [${oriented.a}|${oriented.b}] يميناً`);
    }

    playTone("place");

    if (pl.hand.length === 0) {
      finishRound("domino", seat);
      return true;
    }

    advanceTurn();
    return true;
  }

  function drawOne(seat) {
    if (game.roundOver || seat !== game.turnSeat || game.mode !== "draw" || !game.boneyard.length) return;
    const pl = game.players[seat];
    const drawn = game.boneyard.pop();
    pl.hand.push(drawn);
    playTone("draw");
    addLog(`${pl.name} سحب قطعة (${game.boneyard.length} متبقية)`);
    renderGame();
  }

  function passTurn(seat) {
    if (game.roundOver || seat !== game.turnSeat) return;
    const pl = game.players[seat];
    // تسجيل الأرقام التي لم يستطع اللاعب اللعب عندها (معلومة عامة على الطاولة)
    if (game.leftEnd !== null) pl.passedSuits.add(game.leftEnd);
    if (game.rightEnd !== null) pl.passedSuits.add(game.rightEnd);

    game.consecutivePasses += 1;
    playTone("pass");
    addLog(`${pl.name} مرّر دوره`);

    if (game.consecutivePasses >= game.playerCount) {
      finishRound("blocked", null);
      return;
    }

    advanceTurn();
  }

  function advanceTurn() {
    game.turnSeat = (game.turnSeat + 1) % game.playerCount;
    if (game.playType === "local") {
      game.hiddenForPass = true;
    }
    renderGame();
    maybeTriggerTurn();
  }

  function finishRound(reason, dominoWinnerSeat) {
    game.roundOver = true;
    if (aiTimer) clearTimeout(aiTimer);

    const teamSums = [0, 0];
    game.players.forEach((pl) => {
      teamSums[pl.team] += sumPips(pl.hand);
    });

    const teamLabel = (t) => game.playerCount === 4
      ? (t === 0 ? "فريقك (أنت وزميلك)" : "الفريق الخصم")
      : game.players[t].name;

    let winnerTeam = null;
    let gained = 0;
    let title = "";
    let summary = "";

    if (reason === "domino") {
      const winner = game.players[dominoWinnerSeat];
      winnerTeam = winner.team;
      gained = teamSums[1 - winnerTeam];
      game.scores[winnerTeam] += gained;
      game.lastWinnerSeat = dominoWinnerSeat;
      title = `انتهت الجولة — فاز ${teamLabel(winnerTeam)}!`;
      summary = `${winner.name} أنهى جميع قطعه وحصل ${teamLabel(winnerTeam)} على ${gained} نقطة (مجموع قطع الخصم المتبقية).`;
    } else {
      // لعبة مغلقة: الأقل نقاطاً يفوز بالفارق
      if (teamSums[0] < teamSums[1]) {
        winnerTeam = 0;
        gained = teamSums[1] - teamSums[0];
        game.scores[0] += gained;
        game.lastWinnerSeat = 0;
        title = `أُغلقت اللعبة — فاز ${teamLabel(0)}!`;
        summary = `مجموع قطعك (${teamSums[0]}) أقل من الخصم (${teamSums[1]}). الفارق المكتسب: +${gained} نقطة.`;
      } else if (teamSums[1] < teamSums[0]) {
        winnerTeam = 1;
        gained = teamSums[0] - teamSums[1];
        game.scores[1] += gained;
        game.lastWinnerSeat = 1;
        title = `أُغلقت اللعبة — فاز ${teamLabel(1)}!`;
        summary = `مجموع قطع الخصم (${teamSums[1]}) أقل من قطعك (${teamSums[0]}). الفارق المكتسب للخصم: +${gained} نقطة.`;
      } else {
        game.lastWinnerSeat = null;
        title = "تعادل في الإغلاق!";
        summary = `تساوى مجموع النقاط المتبقية (${teamSums[0]} مقابل ${teamSums[1]}). لم تُضف نقاط لأي طرف.`;
      }
    }

    // فحص الوصول إلى هدف النقاط
    const reached = game.scores[0] >= game.targetScore || game.scores[1] >= game.targetScore;
    if (reached) {
      game.matchOver = true;
      const matchWinTeam = game.scores[0] >= game.scores[1] ? 0 : 1;
      title = matchWinTeam === 0
        ? `مبروك! فاز ${teamLabel(0)} بالمباراة 🎉`
        : `انتهت المباراة — فاز ${teamLabel(1)}`;

      const outcome = game.scores[0] === game.scores[1]
        ? "draw"
        : (matchWinTeam === 0 ? "win" : "loss");

      store.recordMatchResult({
        game: "domino",
        mode: game.mode,
        playerCount: game.playerCount,
        opponentType: game.playType,
        difficulty: game.playType === "ai" ? game.difficulty : null,
        targetScore: game.targetScore,
        outcome,
        pointsScored: game.scores[0],
        scoreSummary: `${game.scores[0]} - ${game.scores[1]}`
      });
    }

    playTone("win");
    el.roundTitle.textContent = title;
    el.roundSummary.textContent = summary;
    el.roundScores.textContent = `النتيجة الكلية: ${teamLabel(0)} (${game.scores[0]}) — ${teamLabel(1)} (${game.scores[1]}) · الهدف: ${game.targetScore}`;
    el.nextRoundBtn.textContent = game.matchOver ? "مباراة جديدة بنفس الإعدادات" : "الجولة التالية";
    el.roundOverlay.hidden = false;
    renderGame();
  }

  /* -------------------- دور الذكاء الاصطناعي العادل -------------------- */

  function maybeTriggerTurn() {
    if (game.roundOver) return;
    const pl = game.players[game.turnSeat];
    if (pl.isHuman) {
      if (game.playType === "local" && game.hiddenForPass) {
        el.passTitle.textContent = `دور ${pl.name}`;
        el.passOverlay.hidden = false;
      } else {
        el.passOverlay.hidden = true;
      }
      return;
    }

    // بناء لقطة معلومات عامة فقط — بدون أي قطع مخفية للخصوم!
    aiTimer = setTimeout(() => {
      if (game.roundOver) return;
      const oppPassed = new Set();
      game.players.forEach((other) => {
        if (other.team !== pl.team) {
          other.passedSuits.forEach((s) => oppPassed.add(s));
        }
      });

      const move = AI.chooseMove(game.difficulty, {
        hand: pl.hand.slice(),
        leftEnd: game.leftEnd,
        rightEnd: game.rightEnd,
        forcedTileId: game.forcedTileId,
        playedTiles: game.chain.map((c) => ({ a: c.a, b: c.b })),
        opponentPassedSuits: oppPassed,
        boneyardCount: game.boneyard.length,
        mySeat: pl.seat,
        playerCount: game.playerCount
      });

      if (move) {
        playMove(pl.seat, move.tile.id, move.side);
      } else if (game.mode === "draw" && game.boneyard.length > 0) {
        drawOne(pl.seat);
        maybeTriggerTurn();
      } else {
        passTurn(pl.seat);
      }
    }, 620);
  }

  /* -------------------- عرض الطاولة والقطع -------------------- */

  function renderGame() {
    // شريط النتائج
    el.scoresGroup.textContent = "";
    const activePl = game.players[game.turnSeat];

    const t0Label = game.playerCount === 4 ? "فريقك" : game.players[0].name;
    const t1Label = game.playerCount === 4 ? "الخصم" : game.players[1].name;

    [
      { label: t0Label, score: game.scores[0], team: 0 },
      { label: t1Label, score: game.scores[1], team: 1 }
    ].forEach((t) => {
      const pill = document.createElement("span");
      pill.className = "score-pill" + (activePl.team === t.team ? " is-turn" : "");
      pill.textContent = `${t.label}: ${t.score}`;
      el.scoresGroup.appendChild(pill);
    });

    el.metaBadge.textContent = `الهدف: ${game.targetScore} · ${game.mode === "draw" ? "سحب" : "إغلاق"}${game.mode === "draw" ? ` (${game.boneyard.length})` : ""}`;

    // الخصوم / الزملاء (عدد القطع فقط — مخفية تماماً!)
    el.opponentsRow.textContent = "";
    game.players.forEach((pl) => {
      if (game.playType === "local" && pl.seat === game.turnSeat) return;
      if (game.playType === "ai" && pl.seat === 0) return;
      const badge = document.createElement("div");
      badge.className = "opp-badge" + (pl.seat === game.turnSeat ? " is-turn" : "");
      badge.textContent = `${pl.name}: ${pl.hand.length} قطع`;
      el.opponentsRow.appendChild(badge);
    });

    // السلسلة على الطاولة
    el.chainArea.textContent = "";
    if (!game.chain.length) {
      const ph = document.createElement("span");
      ph.className = "chain-placeholder";
      ph.textContent = "الطاولة جاهزة — ابدأ بأول قطعة";
      el.chainArea.appendChild(ph);
    } else {
      const leftMark = document.createElement("span");
      leftMark.className = "end-marker";
      leftMark.title = "الطرف الأيسر المتاح";
      leftMark.textContent = String(game.leftEnd);
      el.chainArea.appendChild(leftMark);

      game.chain.forEach((c) => {
        const isDouble = c.a === c.b;
        el.chainArea.appendChild(createTileEl(c.a, c.b, isDouble ? "vertical" : "horizontal"));
      });

      const rightMark = document.createElement("span");
      rightMark.className = "end-marker";
      rightMark.title = "الطرف الأيمن المتاح";
      rightMark.textContent = String(game.rightEnd);
      el.chainArea.appendChild(rightMark);
    }

    // حالة اليد الحالية
    const showSeat = game.playType === "local" ? game.turnSeat : 0;
    const viewPl = game.players[showSeat];
    const isMyTurn = !game.roundOver && game.players[game.turnSeat].isHuman && game.turnSeat === showSeat && !game.hiddenForPass;

    el.handOwnerLabel.textContent = `قطع ${viewPl.name}`;
    el.handPipCount.textContent = `مجموع النقاط: ${sumPips(viewPl.hand)}`;
    el.handTiles.textContent = "";

    const legalMoves = isMyTurn
      ? AI.getLegalMoves(viewPl.hand, game.leftEnd, game.rightEnd, game.forcedTileId)
      : [];
    const playableIds = new Set(legalMoves.map((m) => m.tile.id));

    viewPl.hand.forEach((tile) => {
      const playable = isMyTurn && playableIds.has(tile.id);
      const cls = `in-hand${playable ? " is-playable" : ""}${selectedTileId === tile.id ? " is-selected" : ""}`;
      const node = createTileEl(tile.a, tile.b, "vertical", cls);
      if (playable) {
        node.addEventListener("click", () => handleHumanTileClick(tile));
      }
      el.handTiles.appendChild(node);
    });

    // أزرار التحكم (اليسار / اليمين / السحب / التمرير)
    const selectedTile = selectedTileId ? viewPl.hand.find((t) => t.id === selectedTileId) : null;
    const showDual = Boolean(isMyTurn && selectedTile && game.chain.length > 0 && canPlayOnSide(selectedTile, "left") && canPlayOnSide(selectedTile, "right") && game.leftEnd !== game.rightEnd);
    el.placeLeftBtn.hidden = !showDual;
    el.placeRightBtn.hidden = !showDual;
    if (showDual) {
      el.placeLeftBtn.textContent = `يسار (${game.leftEnd})`;
      el.placeRightBtn.textContent = `يمين (${game.rightEnd})`;
    }

    const canDraw = isMyTurn && legalMoves.length === 0 && game.mode === "draw" && game.boneyard.length > 0;
    const canPass = isMyTurn && legalMoves.length === 0 && !canDraw;
    el.drawBtn.hidden = !canDraw;
    el.passBtn.hidden = !canPass;

    // شريط الحالة
    if (game.roundOver) {
      el.statusBanner.textContent = "انتهت الجولة.";
    } else if (!isMyTurn) {
      el.statusBanner.textContent = `دور ${activePl.name}…`;
    } else if (game.forcedTileId) {
      el.statusBanner.textContent = `دورك للبدء بالقطعة المحددة (${game.forcedTileId.replace("-", "|")})`;
    } else if (showDual) {
      el.statusBanner.textContent = "هذه القطعة تناسب الطرفين — اختر اليسار أو اليمين.";
    } else if (canDraw) {
      el.statusBanner.textContent = "لا توجد قطعة مطابقة في يدك — اسحب قطعة.";
    } else if (canPass) {
      el.statusBanner.textContent = "لا توجد حركة متاحة — مرّر دورك.";
    } else {
      el.statusBanner.textContent = "دورك الآن — اختر قطعة مضاءة للعبها.";
    }

    // سجل الجولة
    el.logList.textContent = "";
    game.log.forEach((line) => {
      const div = document.createElement("div");
      div.textContent = line;
      el.logList.appendChild(div);
    });
  }

  function handleHumanTileClick(tile) {
    if (!game || game.roundOver || !game.players[game.turnSeat].isHuman) return;

    if (game.chain.length === 0) {
      playMove(game.turnSeat, tile.id, "right");
      return;
    }

    const leftOk = canPlayOnSide(tile, "left");
    const rightOk = canPlayOnSide(tile, "right");

    if (leftOk && rightOk && game.leftEnd !== game.rightEnd) {
      selectedTileId = tile.id;
      renderGame();
      return;
    }

    if (leftOk) playMove(game.turnSeat, tile.id, "left");
    else if (rightOk) playMove(game.turnSeat, tile.id, "right");
  }

  /* -------------------- ربط الأزرار والتفاعلات -------------------- */

  el.prefTileColor.addEventListener("change", () => updatePref({ tileColor: el.prefTileColor.value }));
  el.prefPipColor.addEventListener("change", () => updatePref({ pipColor: el.prefPipColor.value }));
  el.prefTileStyle.addEventListener("change", () => updatePref({ tileStyle: el.prefTileStyle.value }));
  el.prefTable.addEventListener("change", () => updatePref({ tableTheme: el.prefTable.value }));

  const toggleSound = () => updatePref({ soundEnabled: !prefs.soundEnabled });
  el.soundSetupBtn.addEventListener("click", toggleSound);
  el.soundGameBtn.addEventListener("click", toggleSound);

  el.optPlayers.addEventListener("change", () => {
    const isFour = Number(el.optPlayers.value) === 4;
    if (isFour) el.optMode.value = "block";
    el.optMode.disabled = isFour;
  });

  el.startBtn.addEventListener("click", startMatch);
  el.placeLeftBtn.addEventListener("click", () => { if (selectedTileId) playMove(game.turnSeat, selectedTileId, "left"); });
  el.placeRightBtn.addEventListener("click", () => { if (selectedTileId) playMove(game.turnSeat, selectedTileId, "right"); });
  el.drawBtn.addEventListener("click", () => drawOne(game.turnSeat));
  el.passBtn.addEventListener("click", () => passTurn(game.turnSeat));

  el.revealHandBtn.addEventListener("click", () => {
    game.hiddenForPass = false;
    el.passOverlay.hidden = true;
    renderGame();
  });

  el.nextRoundBtn.addEventListener("click", () => {
    if (game.matchOver) {
      startMatch();
    } else {
      el.roundOverlay.hidden = true;
      startRound();
    }
  });

  const backToSetup = () => {
    if (aiTimer) clearTimeout(aiTimer);
    el.roundOverlay.hidden = true;
    el.passOverlay.hidden = true;
    el.gamePanel.hidden = true;
    el.setupPanel.hidden = false;
  };
  el.backSetupBtn.addEventListener("click", backToSetup);
  el.newSetupBtn.addEventListener("click", backToSetup);

  el.chatToggleBtn.addEventListener("click", () => {
    el.chatCard.hidden = !el.chatCard.hidden;
  });
  el.chatMuteBtn.addEventListener("click", () => {
    chatMuted = !chatMuted;
    el.chatMuteBtn.textContent = chatMuted ? "إلغاء الكتم" : "كتم";
  });

  document.querySelectorAll("[data-quick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (chatMuted || !game) return;
      const msg = document.createElement("div");
      msg.className = "chat-bubble";
      msg.textContent = `${game.players[game.turnSeat].name}: ${btn.getAttribute("data-quick")}`;
      el.chatMsgs.prepend(msg);
      while (el.chatMsgs.children.length > 14) el.chatMsgs.lastChild.remove();
    });
  });

  applyVisualPrefs();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("../sw.js").catch(() => {});
  }
})();
