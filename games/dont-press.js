/**
 * منطق لعبة «لا تضغط!» (Don't Press!)
 * - فصل برمجي صارم بين: ضغط اللاعب ("player_press") | ضغط الشخصية ("character_press") | انتهاء المهلة ("timeout")
 * - سجل قواعد نشطة يحافظ دائماً على أولوية القاعدة الأقدم عند حدوث تداخل مقصود.
 * - تخزين محلي مستقل لكل نمط (الجولات / غير المحدود) دون المساس بأي مفتاح آخر في الموقع.
 */
(function () {
  "use strict";

  const DATA = window.DontPressData;
  const STORAGE_KEY = "aya_dont_press_v1";
  const ALLOWED_THEMES = new Set(["midnight", "ivory", "burgundy", "emerald", "daylight"]);
  const ALLOWED_FONTS = new Set(["amiri", "ruqaa", "cairo", "tajawal", "marhey"]);
  const PROMPTS_PER_ROUND = 5;
  const MAX_LIVES = 3;

  // مزامنة سمة وخط الموقع العام إن وُجدا (قراءة فقط!)
  try {
    const rawSitePrefs = localStorage.getItem("aya_bday_prefs_v1");
    if (rawSitePrefs) {
      const p = JSON.parse(rawSitePrefs);
      if (p && ALLOWED_THEMES.has(p.theme)) document.documentElement.setAttribute("data-theme", p.theme);
      if (p && ALLOWED_FONTS.has(p.font)) document.documentElement.setAttribute("data-font", p.font);
    }
  } catch { /* ignore */ }

  // تسجيل Service Worker للعمل دون إنترنت
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("../sw.js").catch(() => {});
  }

  // ==================== التخزين المحلي المستقل ====================
  const DEFAULT_STORE = {
    rounds: { best: 0, last: 0, attempts: 0 },
    endless: { best: 0, last: 0, attempts: 0 },
    prefs: {
      buttonColor: "crimson",
      buttonSize: "lg",
      soundEnabled: true,
      showRuleHint: true
    }
  };

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredCloneSafe(DEFAULT_STORE);
      const parsed = JSON.parse(raw);
      return {
        rounds: sanitizeStats(parsed && parsed.rounds),
        endless: sanitizeStats(parsed && parsed.endless),
        prefs: sanitizePrefs(parsed && parsed.prefs)
      };
    } catch {
      return structuredCloneSafe(DEFAULT_STORE);
    }
  }

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function sanitizeStats(src) {
    const s = src && typeof src === "object" ? src : {};
    return {
      best: Math.max(0, Math.floor(Number(s.best) || 0)),
      last: Math.max(0, Math.floor(Number(s.last) || 0)),
      attempts: Math.max(0, Math.floor(Number(s.attempts) || 0))
    };
  }

  function sanitizePrefs(src) {
    const p = src && typeof src === "object" ? src : {};
    const validColor = DATA.BUTTON_COLORS.some((c) => c.id === p.buttonColor) ? p.buttonColor : "crimson";
    const validSize = DATA.BUTTON_SIZES.some((s) => s.id === p.buttonSize) ? p.buttonSize : "lg";
    return {
      buttonColor: validColor,
      buttonSize: validSize,
      soundEnabled: typeof p.soundEnabled === "boolean" ? p.soundEnabled : true,
      showRuleHint: typeof p.showRuleHint === "boolean" ? p.showRuleHint : true
    };
  }

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch { /* ignore */ }
  }

  let store = loadStore();

  // ==================== مؤثرات صوتية خفيفة (Web Audio API) ====================
  let audioCtx = null;

  function playTone(freq, duration, type, volume) {
    if (!store.prefs.soundEnabled) return;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(volume || 0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch { /* ignore */ }
  }

  const sfx = {
    press() { playTone(320, 0.09, "triangle", 0.09); },
    good() { playTone(520, 0.1, "sine", 0.08); setTimeout(() => playTone(700, 0.14, "sine", 0.08), 80); },
    bad() { playTone(190, 0.22, "sawtooth", 0.06); },
    actor() { playTone(430, 0.11, "square", 0.04); setTimeout(() => playTone(360, 0.12, "square", 0.04), 90); },
    roundWin() { playTone(523, 0.12, "sine", 0.08); setTimeout(() => playTone(659, 0.12, "sine", 0.08), 90); setTimeout(() => playTone(784, 0.2, "sine", 0.08), 180); }
  };

  // ==================== مراجع العناصر ====================
  const el = {
    setup: document.getElementById("dp-setup"),
    play: document.getElementById("dp-play"),
    statRoundsBest: document.getElementById("stat-rounds-best"),
    statRoundsLast: document.getElementById("stat-rounds-last"),
    statRoundsAttempts: document.getElementById("stat-rounds-attempts"),
    statEndlessBest: document.getElementById("stat-endless-best"),
    statEndlessLast: document.getElementById("stat-endless-last"),
    statEndlessAttempts: document.getElementById("stat-endless-attempts"),
    startRoundsBtn: document.getElementById("start-rounds-btn"),
    startEndlessBtn: document.getElementById("start-endless-btn"),

    hudMode: document.getElementById("hud-mode"),
    hudRound: document.getElementById("hud-round"),
    hudScore: document.getElementById("hud-score"),
    hudLives: document.getElementById("hud-lives"),
    rulesCount: document.getElementById("rules-count"),
    toggleSoundBtn: document.getElementById("toggle-sound-btn"),
    quitBtn: document.getElementById("quit-btn"),

    instructionBox: document.getElementById("instruction-box"),
    catBadge: document.getElementById("cat-badge"),
    ruleTag: document.getElementById("rule-tag"),
    instructionText: document.getElementById("instruction-text"),
    cueWrap: document.getElementById("cue-wrap"),
    timerFill: document.getElementById("timer-fill"),
    timerLabel: document.getElementById("timer-label"),
    timerSeconds: document.getElementById("timer-seconds"),

    actor: document.getElementById("actor"),
    actorBubble: document.getElementById("actor-bubble"),
    actorSvg: document.getElementById("actor-svg"),
    bigBtn: document.getElementById("big-btn"),
    bigBtnSub: document.getElementById("big-btn-sub"),
    feedbackBar: document.getElementById("feedback-bar"),

    toast: document.getElementById("interruption-toast"),
    toastText: document.getElementById("interruption-text"),

    rulesModal: document.getElementById("rules-modal"),
    rulesList: document.getElementById("rules-list"),
    openRulesBtn: document.getElementById("open-rules-btn"),
    closeRulesBtn: document.getElementById("close-rules-btn"),

    settingsModal: document.getElementById("settings-modal"),
    settingsRoast: document.getElementById("settings-roast"),
    colorSwatches: document.getElementById("color-swatches"),
    sizeButtons: document.getElementById("size-buttons"),
    settingSound: document.getElementById("setting-sound"),
    settingRuleHint: document.getElementById("setting-rule-hint"),
    openSettingsSetup: document.getElementById("open-settings-btn-setup"),
    openSettingsPlay: document.getElementById("open-settings-btn-play"),
    closeSettingsBtn: document.getElementById("close-settings-btn"),

    roundModal: document.getElementById("round-modal"),
    roundModalBody: document.getElementById("round-modal-body"),
    continueRoundBtn: document.getElementById("continue-round-btn"),
    withdrawBtn: document.getElementById("withdraw-btn"),

    endModal: document.getElementById("end-modal"),
    endModalTitle: document.getElementById("end-modal-title"),
    endModalBody: document.getElementById("end-modal-body"),
    endScore: document.getElementById("end-score"),
    endBest: document.getElementById("end-best"),
    endRound: document.getElementById("end-round"),
    retryBtn: document.getElementById("retry-btn"),
    backModesBtn: document.getElementById("back-modes-btn")
  };

  // ==================== حالة اللعبة ====================
  const state = {
    mode: "rounds", // "rounds" | "endless"
    active: false,
    paused: false,
    score: 0,
    lives: MAX_LIVES,
    round: 1,
    promptInRound: 0,
    totalPrompts: 0,
    // سجل القواعد النشطة: المفتاح ruleKey -> { key, label, action, text, order, conflictedNotes: [] }
    activeRules: new Map(),
    pendingTrapQueue: [],
    usedRuleKeys: new Set(),
    recentIds: [],
    currentPrompt: null,
    promptResolved: true,
    timerRaf: null,
    timerStart: 0,
    timerDuration: 3000,
    nextTimer: null,
    actorTimer: null,
    actorActionTimer: null,
    toastTimer: null,
    toastFollowTimer: null,
    lastRoastIndex: -1
  };

  // ==================== أدوات مساعدة ====================
  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function renderSetupStats() {
    el.statRoundsBest.textContent = String(store.rounds.best);
    el.statRoundsLast.textContent = String(store.rounds.last);
    el.statRoundsAttempts.textContent = String(store.rounds.attempts);
    el.statEndlessBest.textContent = String(store.endless.best);
    el.statEndlessLast.textContent = String(store.endless.last);
    el.statEndlessAttempts.textContent = String(store.endless.attempts);
  }

  function applyPrefs() {
    const color = DATA.BUTTON_COLORS.find((c) => c.id === store.prefs.buttonColor) || DATA.BUTTON_COLORS[0];
    const size = DATA.BUTTON_SIZES.find((s) => s.id === store.prefs.buttonSize) || DATA.BUTTON_SIZES[2];
    el.bigBtn.style.setProperty("--dp-btn-main", color.main);
    el.bigBtn.style.setProperty("--dp-btn-dark", color.dark);
    el.bigBtn.style.setProperty("--dp-btn-glow", color.glow);
    el.bigBtn.style.setProperty("--dp-btn-ink", color.ink);
    el.bigBtn.style.setProperty("--dp-btn-size", `${size.px}px`);
    el.toggleSoundBtn.textContent = store.prefs.soundEnabled ? "🔊 الصوت" : "🔇 مكتوم";
    el.settingSound.checked = store.prefs.soundEnabled;
    el.settingRuleHint.checked = store.prefs.showRuleHint;
    renderSettingsControls();
  }

  function showRoast(list) {
    let idx = Math.floor(Math.random() * list.length);
    if (list.length > 1 && idx === state.lastRoastIndex) idx = (idx + 1) % list.length;
    state.lastRoastIndex = idx;
    el.settingsRoast.textContent = list[idx];
  }

  function renderSettingsControls() {
    el.colorSwatches.textContent = "";
    DATA.BUTTON_COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dp-swatch-btn" + (store.prefs.buttonColor === c.id ? " is-selected" : "");
      const dot = document.createElement("span");
      dot.className = "dp-swatch-dot";
      dot.style.backgroundColor = c.main;
      const lbl = document.createElement("span");
      lbl.textContent = c.name;
      btn.append(dot, lbl);
      btn.addEventListener("click", () => {
        store.prefs.buttonColor = c.id;
        saveStore();
        applyPrefs();
        showRoast(DATA.COLOR_CHANGE_ROASTS);
      });
      el.colorSwatches.appendChild(btn);
    });

    el.sizeButtons.textContent = "";
    DATA.BUTTON_SIZES.forEach((s) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dp-swatch-btn" + (store.prefs.buttonSize === s.id ? " is-selected" : "");
      btn.textContent = s.name;
      btn.addEventListener("click", () => {
        store.prefs.buttonSize = s.id;
        saveStore();
        applyPrefs();
        showRoast(DATA.SIZE_CHANGE_ROASTS);
      });
      el.sizeButtons.appendChild(btn);
    });
  }

  function buildCharacterSvg(char, mood) {
    const eyes = mood === "worried"
      ? `<circle cx="24" cy="30" r="4" fill="#fff"/><circle cx="40" cy="30" r="4" fill="#fff"/><circle cx="24" cy="31" r="2" fill="${char.accent}"/><circle cx="40" cy="31" r="2" fill="${char.accent}"/>`
      : `<circle cx="24" cy="30" r="3.4" fill="${char.accent}"/><circle cx="40" cy="30" r="3.4" fill="${char.accent}"/><circle cx="25" cy="29" r="1.1" fill="#fff"/><circle cx="41" cy="29" r="1.1" fill="#fff"/>`;
    const mouth = mood === "cheer"
      ? `<path d="M24 41 Q32 48 40 41" stroke="${char.accent}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
      : mood === "worried"
        ? `<path d="M25 44 Q32 39 39 44" stroke="${char.accent}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
        : `<line x1="26" y1="42" x2="38" y2="42" stroke="${char.accent}" stroke-width="2.5" stroke-linecap="round"/>`;
    const ears = char.id === "cat"
      ? `<polygon points="14,22 20,6 28,18" fill="${char.body}" stroke="${char.accent}" stroke-width="2"/><polygon points="50,22 44,6 36,18" fill="${char.body}" stroke="${char.accent}" stroke-width="2"/>`
      : char.id === "bot"
        ? `<line x1="32" y1="14" x2="32" y2="5" stroke="${char.accent}" stroke-width="2.5"/><circle cx="32" cy="5" r="3.5" fill="${char.cheek}"/>`
        : "";
    return `<svg viewBox="0 0 64 64" width="68" height="68" xmlns="http://www.w3.org/2000/svg">${ears}<rect x="12" y="14" width="40" height="40" rx="${char.id === "bot" ? 12 : 20}" fill="${char.body}" stroke="${char.accent}" stroke-width="2.5"/><circle cx="19" cy="38" r="3.5" fill="${char.cheek}" opacity="0.55"/><circle cx="45" cy="38" r="3.5" fill="${char.cheek}" opacity="0.55"/>${eyes}${mouth}</svg>`;
  }

  function hideActor() {
    el.actor.className = "dp-actor";
    el.actorBubble.textContent = "";
    clearTimeout(state.actorActionTimer);
  }

  function showActor(char, mood, text, cssClass) {
    el.actorSvg.innerHTML = buildCharacterSvg(char, mood);
    el.actorBubble.textContent = text;
    el.actor.className = `dp-actor ${cssClass}`;
  }

  function clearTimers() {
    if (state.timerRaf) cancelAnimationFrame(state.timerRaf);
    state.timerRaf = null;
    clearTimeout(state.nextTimer);
    clearTimeout(state.actorTimer);
    clearTimeout(state.actorActionTimer);
  }

  function hideToast() {
    clearTimeout(state.toastTimer);
    clearTimeout(state.toastFollowTimer);
    el.toast.classList.remove("is-open");
  }

  function maybeShowFourthWall() {
    if (!state.active || state.paused || state.totalPrompts < 3) return;
    if (Math.random() > 0.24) return;
    const msg = pickRandom(DATA.FOURTH_WALL_MESSAGES);
    hideToast();
    el.toastText.textContent = msg.text;
    el.toast.classList.add("is-open");
    if (msg.followUp) {
      state.toastFollowTimer = setTimeout(() => {
        if (!state.active) return;
        el.toastText.textContent = msg.followUp;
      }, 2800);
    }
    state.toastTimer = setTimeout(hideToast, msg.followUp ? 6200 : 4200);
  }

  function updateHud() {
    el.hudMode.textContent = state.mode === "rounds" ? "الجولات" : "غير المحدود";
    el.hudRound.textContent = state.mode === "rounds"
      ? `${state.round} (${Math.min(state.promptInRound + 1, PROMPTS_PER_ROUND)}/${PROMPTS_PER_ROUND})`
      : `${state.round}`;
    el.hudScore.textContent = String(state.score);
    el.hudLives.textContent = "❤️".repeat(Math.max(0, state.lives)) + "🖤".repeat(Math.max(0, MAX_LIVES - state.lives));
    el.rulesCount.textContent = String(state.activeRules.size);
  }

  function renderCue(cue) {
    el.cueWrap.textContent = "";
    if (!cue) return;
    if (cue.type === "emoji") {
      const span = document.createElement("span");
      span.className = "dp-cue-emoji";
      span.textContent = cue.emoji;
      span.setAttribute("aria-label", cue.label || "");
      el.cueWrap.appendChild(span);
    } else if (cue.type === "color") {
      const div = document.createElement("div");
      div.className = "dp-cue-color";
      div.style.backgroundColor = cue.color;
      div.setAttribute("aria-label", cue.label || "");
      el.cueWrap.appendChild(div);
    } else if (cue.type === "number") {
      const span = document.createElement("span");
      span.className = "dp-cue-number";
      span.textContent = cue.value;
      el.cueWrap.appendChild(span);
    }
  }

  // ==================== حساب عدّاد الاستجابة العادل ====================
  function computeDurationMs(prompt, level) {
    if (prompt.isSilent) {
      return Math.max(2400, 3200 - (level - 1) * 90);
    }
    const text = prompt.text || "";
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    // زمن قراءة مريح بحسب طول التعليمة + نصف ثانية (500ms) لاتخاذ القرار
    const baseReadMs = 1200 + words * 280 + text.length * 18;
    const decisionMarginMs = 500;
    const difficultyCutMs = Math.min(900, (level - 1) * 110);
    const total = baseReadMs + decisionMarginMs - difficultyCutMs;
    return Math.max(1500, Math.min(5400, Math.round(total)));
  }

  // ==================== توليد التعليمة القادمة ====================
  function pickNextPrompt() {
    const level = state.round;

    // 1) في أول جولتين: نضمن بداية واضحة ومضحكة بدون فخاخ مربكة أو شاشات صامتة
    if (state.totalPrompts === 0) {
      return Object.assign({}, DATA.INSTRUCTIONS[0]);
    }
    if (state.totalPrompts === 1) {
      return Object.assign({}, DATA.INSTRUCTIONS.find((i) => i.id === "p-shower") || DATA.INSTRUCTIONS[1]);
    }

    // 2) تنفيذ فخ مؤجل جاهز إذا حان وقته
    const readyTrapIdx = state.pendingTrapQueue.findIndex((t) => state.totalPrompts >= t.dueAt);
    if (readyTrapIdx !== -1) {
      const trap = state.pendingTrapQueue.splice(readyTrapIdx, 1)[0];
      const pair = DATA.RULE_PAIRS.find((r) => r.key === trap.key);
      if (trap.phase === "conflict") {
        // تسجل التعليمة المتناقضة كملاحظة فقط — لا تلغي القاعدة الأقدم!
        const existingRule = state.activeRules.get(pair.key);
        if (existingRule) existingRule.conflictedNotes.push(pair.conflict.text);
        state.pendingTrapQueue.push({ key: pair.key, phase: "trigger", dueAt: state.totalPrompts + 2 });
        return {
          id: pair.conflict.id,
          category: "trap",
          text: pair.conflict.text,
          expected: "any",
          isRuleNotice: true,
          ruleBadge: "تعارض مقصود!",
          pressReply: "تذكّر القاعدة الأقدم قبل أن يأتي الاختبار…",
          dontReply: "ممتاز، ابقَ منتبهاً للقاعدة الأقدم!"
        };
      }
      if (trap.phase === "trigger") {
        const olderRule = state.activeRules.get(pair.key);
        return {
          id: `trigger-${pair.key}-${state.totalPrompts}`,
          category: "trap",
          text: pair.triggerText,
          cue: pair.cue,
          ruleKey: pair.key,
          expected: olderRule ? olderRule.action : pair.primary.action,
          ruleBadge: `أولوية: ${pair.label}`,
          winText: pair.winHint,
          loseText: pair.loseHint
        };
      }
    }

    // 3) إدخال قاعدة جديدة قابلة للفخاخ المؤجلة من الجولة 2+ (بحد أقصى 4 قواعد نشطة)
    const unusedPairs = DATA.RULE_PAIRS.filter((p) => !state.usedRuleKeys.has(p.key));
    if (state.totalPrompts >= 2 && unusedPairs.length > 0 && Math.random() < (level >= 3 ? 0.24 : 0.16)) {
      const pair = pickRandom(unusedPairs);
      state.usedRuleKeys.add(pair.key);
      state.activeRules.set(pair.key, {
        key: pair.key,
        label: pair.label,
        action: pair.primary.action,
        text: pair.primary.text,
        order: state.activeRules.size + 1,
        conflictedNotes: []
      });
      state.pendingTrapQueue.push({ key: pair.key, phase: "conflict", dueAt: state.totalPrompts + 3 });
      return {
        id: pair.primary.id,
        category: "simple",
        text: pair.primary.text,
        cue: pair.cue,
        ruleKey: pair.key,
        expected: pair.primary.action,
        ruleBadge: store.prefs.showRuleHint && level <= 3 ? "قاعدة دائمة!" : null,
        winText: "تم تثبيت القاعدة في الذاكرة… لا تنسَها!",
        loseText: `انتبه! القاعدة الجديدة تقول: ${pair.primary.text}`
      };
    }

    // 4) اختيار تعليمة متنوعة مع الحفاظ الدائم على المرح والعبثية في كل المستويات
    let pool = DATA.INSTRUCTIONS.filter((item) => item.minLevel <= Math.max(2, level + 1));
    if (level >= 3) {
      // نبقي التعليمات العبثية والشخصية والساخرة حاضرة دائماً
      const funPool = pool.filter((item) => ["absurd", "weird", "personal", "sarcastic", "cryptic", "silent"].includes(item.category));
      if (funPool.length && Math.random() < 0.65) {
        pool = funPool;
      }
    }
    const freshPool = pool.filter((item) => !state.recentIds.includes(item.id));
    const chosen = pickRandom(freshPool.length ? freshPool : pool);
    state.recentIds.push(chosen.id);
    if (state.recentIds.length > 8) state.recentIds.shift();
    return Object.assign({}, chosen);
  }

  // ==================== بدء / إيقاف / عرض التعليمة ====================
  function startGame(mode) {
    clearTimers();
    hideToast();
    hideActor();
    closeAllModals();

    state.mode = mode;
    state.active = true;
    state.paused = false;
    state.score = 0;
    state.lives = MAX_LIVES;
    state.round = 1;
    state.promptInRound = 0;
    state.totalPrompts = 0;
    state.activeRules = new Map();
    state.pendingTrapQueue = [];
    state.usedRuleKeys = new Set();
    state.recentIds = [];
    state.promptResolved = true;

    el.setup.classList.add("dp-hidden");
    el.play.classList.remove("dp-hidden");
    el.feedbackBar.className = "dp-feedback";
    el.feedbackBar.textContent = "استعد… ولا تصدق كل ما تقرأ!";
    updateHud();

    state.nextTimer = setTimeout(nextPrompt, 420);
  }

  function nextPrompt() {
    if (!state.active || state.paused) return;
    hideActor();

    const prompt = pickNextPrompt();
    state.currentPrompt = prompt;
    state.promptResolved = false;

    el.instructionBox.className = "dp-instruction-box";
    if (prompt.isSilent) el.instructionBox.classList.add("is-silent");
    if (prompt.category === "trap") el.instructionBox.classList.add("is-trap");

    el.catBadge.textContent = DATA.CATEGORY_LABELS[prompt.category] || "تحدي";
    if (prompt.ruleBadge) {
      el.ruleTag.textContent = prompt.ruleBadge;
      el.ruleTag.classList.remove("dp-hidden");
    } else {
      el.ruleTag.classList.add("dp-hidden");
    }

    el.instructionText.textContent = prompt.isSilent ? "…" : prompt.text;
    el.bigBtnSub.textContent = prompt.isSilent ? "هدوء…" : "أو لا تفعل…";
    el.bigBtn.disabled = false;
    renderCue(prompt.cue);
    updateHud();

    // حساب وتفعيل عدّاد الاستجابة
    state.timerDuration = computeDurationMs(prompt, state.round);
    state.timerStart = performance.now();
    el.timerFill.classList.remove("is-urgent");
    el.timerLabel.textContent = prompt.isSilent ? "صمت مريب…" : "عدّاد الاستجابة";
    runTimerLoop();

    // جدولة تدخل الشخصيات العشوائي (لا يؤثر على النقاط إلا وفق المشهد المحدد!)
    scheduleCharacterEvent(prompt);
    maybeShowFourthWall();
  }

  function runTimerLoop() {
    const step = (now) => {
      if (!state.active || state.paused || state.promptResolved) return;
      const elapsed = now - state.timerStart;
      const remaining = Math.max(0, state.timerDuration - elapsed);
      const ratio = remaining / state.timerDuration;
      el.timerFill.style.transform = `scaleX(${ratio})`;
      el.timerSeconds.textContent = `${(remaining / 1000).toFixed(1)} ث`;
      if (ratio < 0.35) el.timerFill.classList.add("is-urgent");

      if (remaining <= 0) {
        // انتهاء المهلة = تُسجَّل تلقائياً على أنها «لا أضغط»
        resolvePrompt("timeout");
        return;
      }
      state.timerRaf = requestAnimationFrame(step);
    };
    state.timerRaf = requestAnimationFrame(step);
  }

  function scheduleCharacterEvent(prompt) {
    if (state.totalPrompts < 2 || prompt.isRuleNotice) return;
    if (Math.random() > (state.round >= 3 ? 0.52 : 0.34)) return;

    const char = pickRandom(DATA.CHARACTERS);
    const delay = Math.max(350, Math.round(state.timerDuration * 0.25));

    state.actorTimer = setTimeout(() => {
      if (!state.active || state.paused || state.promptResolved) return;

      // على تعليمات "dont": قد تضغط الشخصية بدل اللاعب (المشهد 1) أو تتراجع (المشهد 2)
      if (prompt.expected === "dont" && !prompt.isSilent) {
        const roll = Math.random();
        if (roll < 0.38) {
          // المشهد الأول: الشخصية تنظر إلى الزر وتضغط بدلاً عن اللاعب — لا يُحتسب خطأ!
          showActor(char, "worried", `${char.name}: سأقترب قليلاً…`, "is-approaching");
          sfx.actor();
          state.actorActionTimer = setTimeout(() => {
            if (!state.active || state.paused || state.promptResolved) return;
            showActor(char, "confused", char.lines.press_instead, "is-pressing");
            el.bigBtn.classList.add("is-pressed");
            setTimeout(() => el.bigBtn.classList.remove("is-pressed"), 180);
            resolvePrompt("character_press", char);
          }, Math.max(480, Math.round(state.timerDuration * 0.28)));
          return;
        }
        if (roll < 0.72) {
          // المشهد الثاني: تتظاهر بالضغط ثم تتراجع في اللحظة الأخيرة — إذا ضغط اللاعب يُحتسب خطأ!
          showActor(char, "worried", `${char.name}: سأضغط… لحظة!`, "is-approaching");
          sfx.actor();
          state.actorActionTimer = setTimeout(() => {
            if (!state.active || state.paused || state.promptResolved) return;
            showActor(char, "cheer", char.lines.fakeout, "is-retreating");
          }, 520);
          return;
        }
      }

      // تدخلات تعبيرية خفيفة لا تغيّر التحكيم
      const mood = pickRandom(["cheer", "confused", "worried"]);
      showActor(char, mood, `${char.name}: ${char.lines[mood]}`, "is-visible");
    }, delay);
  }

  /**
   * التحكيم الصارم حسب مصدر الحدث:
   *  - "player_press": ضغط فعلي من اللاعب
   *  - "character_press": ضغط من الشخصية المتدخلة (لا يُحتسب ضغطاً من اللاعب أبداً!)
   *  - "timeout": انتهاء المهلة (يُحتسب «لا أضغط»)
   */
  function resolvePrompt(source, actorChar) {
    if (!state.active || state.promptResolved) return;
    state.promptResolved = true;
    clearTimers();
    el.bigBtn.disabled = true;

    const p = state.currentPrompt;
    let isCorrect = false;
    let feedbackMsg = "";
    let feedbackKind = "is-good";

    if (source === "character_press") {
      // لا يُسجل ضغط الشخصية كضغط من اللاعب أبداً ولا يُخصم أي خطأ
      isCorrect = true;
      feedbackKind = "is-actor";
      feedbackMsg = `${actorChar ? actorChar.name : "الشخصية"} ضغط بدلاً عنك! لم يُسجّل كضغط منك ولم نخسرك أي نقطة.`;
      state.score += 10;
      sfx.actor();
    } else {
      const playerAction = source === "player_press" ? "press" : "dont";

      // إن كان هناك قاعدة قديمة فعّالة لنفس ruleKey نأخذها دائماً
      let expected = p.expected;
      if (p.ruleKey && state.activeRules.has(p.ruleKey)) {
        expected = state.activeRules.get(p.ruleKey).action;
      }

      if (expected === "any") {
        isCorrect = true;
        feedbackMsg = playerAction === "press" ? (p.pressReply || "اختيار رائع!") : (p.dontReply || "اختيار ذكي!");
      } else if (playerAction === expected) {
        isCorrect = true;
        feedbackMsg = p.winText || "أحسنت!";
      } else {
        isCorrect = false;
        feedbackMsg = p.loseText || "خطأ! ركّز في المرة القادمة.";
      }

      if (isCorrect) {
        state.score += 10 + Math.min(15, (state.round - 1) * 2);
        feedbackKind = "is-good";
        el.instructionBox.classList.add("is-good");
        sfx.good();
      } else {
        state.lives -= 1;
        feedbackKind = "is-bad";
        el.instructionBox.classList.add("is-bad");
        sfx.bad();
      }
    }

    el.feedbackBar.className = `dp-feedback ${feedbackKind}`;
    el.feedbackBar.textContent = feedbackMsg;
    state.totalPrompts += 1;
    state.promptInRound += 1;
    updateHud();

    // التحقق من الخسارة
    if (state.lives <= 0) {
      state.nextTimer = setTimeout(() => finishRun(false), 1200);
      return;
    }

    // في نمط الجولات: بعد إكمال الجولة بنجاح نعرض خيار الانسحاب أو المتابعة
    if (state.promptInRound >= PROMPTS_PER_ROUND) {
      if (state.mode === "rounds") {
        state.nextTimer = setTimeout(showRoundCompleteModal, 1150);
        return;
      }
      // في غير المحدود: نرفع المستوى تلقائياً
      state.round += 1;
      state.promptInRound = 0;
    }

    const pauseMs = isCorrect ? 1050 : 1450;
    state.nextTimer = setTimeout(nextPrompt, pauseMs);
  }

  function showRoundCompleteModal() {
    if (!state.active) return;
    state.paused = true;
    sfx.roundWin();
    el.roundModalBody.textContent = `أنهيت الجولة ${state.round} بنجاح وبمجموع ${state.score} نقطة! هل تريد الانسحاب وحفظ نتيجتك الحالية أم المتابعة لجولة أصعب وأكثر جنوناً؟`;
    el.roundModal.classList.add("is-open");
  }

  function finishRun(withdrawn) {
    clearTimers();
    hideActor();
    hideToast();
    state.active = false;
    state.paused = false;

    const bucket = store[state.mode];
    bucket.attempts += 1;
    bucket.last = state.score;
    const isNewBest = state.score > bucket.best;
    if (isNewBest) bucket.best = state.score;
    saveStore();
    renderSetupStats();

    el.endModalTitle.textContent = withdrawn ? "انسحاب ذكي!" : "انتهت المحاولة";
    el.endModalBody.textContent = withdrawn
      ? `حفظنا نتيجتك الحالية (${state.score} نقطة)${isNewBest ? " — وهو رقم قياسي جديد!" : "."} قرار حكيم أو جبن استراتيجي، نترك الحكم لك.`
      : `استنفدت أخطاءك الثلاثة${isNewBest ? "، لكنك سجّلت رقماً قياسياً جديداً!" : ". لا بأس، الزر يسامحك غالباً."}`;
    el.endScore.textContent = String(state.score);
    el.endBest.textContent = String(bucket.best);
    el.endRound.textContent = String(state.round);
    closeAllModals();
    el.endModal.classList.add("is-open");
  }

  function closeAllModals() {
    el.rulesModal.classList.remove("is-open");
    el.settingsModal.classList.remove("is-open");
    el.roundModal.classList.remove("is-open");
    el.endModal.classList.remove("is-open");
  }

  function openRulesModal() {
    if (state.active && !state.paused) {
      state.paused = true;
      if (state.timerRaf) cancelAnimationFrame(state.timerRaf);
    }
    el.rulesList.textContent = "";
    if (!state.activeRules.size) {
      const p = document.createElement("p");
      p.textContent = "لا توجد قواعد دائمة بعد. عندما تظهر قاعدة مثل «اضغط إذا رأيت فأراً» ستُحفظ هنا!";
      el.rulesList.appendChild(p);
    } else {
      state.activeRules.forEach((rule) => {
        const div = document.createElement("div");
        div.className = "dp-rule-item";
        const span = document.createElement("span");
        span.textContent = `#${rule.order} · ${rule.text}`;
        const strong = document.createElement("strong");
        strong.textContent = rule.action === "press" ? "اضغط" : "لا تضغط";
        div.append(span, strong);
        el.rulesList.appendChild(div);
      });
    }
    el.rulesModal.classList.add("is-open");
  }

  function resumeFromModal() {
    closeAllModals();
    if (state.active && state.paused && !state.promptResolved) {
      state.paused = false;
      // إعادة تشغيل العدّاد بهدوء بمهلة كافية للقراءة
      state.timerStart = performance.now();
      runTimerLoop();
    } else if (state.active && state.paused) {
      state.paused = false;
      nextPrompt();
    }
  }

  // ==================== ربط الأحداث ====================
  el.startRoundsBtn.addEventListener("click", () => startGame("rounds"));
  el.startEndlessBtn.addEventListener("click", () => startGame("endless"));

  el.bigBtn.addEventListener("click", () => {
    if (!state.active || state.paused || state.promptResolved) return;
    sfx.press();
    resolvePrompt("player_press");
  });

  // دعم لوحة المفاتيح (Space / Enter) على الحاسوب
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && state.active && !state.paused && !state.promptResolved) {
      e.preventDefault();
      sfx.press();
      el.bigBtn.classList.add("is-pressed");
      setTimeout(() => el.bigBtn.classList.remove("is-pressed"), 140);
      resolvePrompt("player_press");
    }
  });

  el.toggleSoundBtn.addEventListener("click", () => {
    store.prefs.soundEnabled = !store.prefs.soundEnabled;
    saveStore();
    applyPrefs();
  });

  el.quitBtn.addEventListener("click", () => finishRun(true));

  el.openRulesBtn.addEventListener("click", openRulesModal);
  el.closeRulesBtn.addEventListener("click", resumeFromModal);

  const openSettings = () => {
    if (state.active && !state.paused) {
      state.paused = true;
      if (state.timerRaf) cancelAnimationFrame(state.timerRaf);
    }
    el.settingsModal.classList.add("is-open");
  };
  el.openSettingsSetup.addEventListener("click", openSettings);
  el.openSettingsPlay.addEventListener("click", openSettings);
  el.closeSettingsBtn.addEventListener("click", resumeFromModal);

  el.settingSound.addEventListener("change", () => {
    store.prefs.soundEnabled = el.settingSound.checked;
    saveStore();
    applyPrefs();
  });

  el.settingRuleHint.addEventListener("change", () => {
    store.prefs.showRuleHint = el.settingRuleHint.checked;
    saveStore();
  });

  el.continueRoundBtn.addEventListener("click", () => {
    closeAllModals();
    state.round += 1;
    state.promptInRound = 0;
    state.paused = false;
    updateHud();
    nextPrompt();
  });

  el.withdrawBtn.addEventListener("click", () => {
    closeAllModals();
    finishRun(true);
  });

  el.retryBtn.addEventListener("click", () => startGame(state.mode));
  el.backModesBtn.addEventListener("click", () => {
    closeAllModals();
    clearTimers();
    hideActor();
    hideToast();
    state.active = false;
    el.play.classList.add("dp-hidden");
    el.setup.classList.remove("dp-hidden");
    renderSetupStats();
  });

  // تهيئة أولية
  applyPrefs();
  renderSetupStats();
})();
