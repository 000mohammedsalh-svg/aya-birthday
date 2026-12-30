/**
 * =====================================================================
 *  طبقة الحفظ المحلي والمزامنة المشتركة للألعاب — games/storage.js
 * =====================================================================
 *  تفصل بين:
 *   1. الحساب / الملف الشخصي (الإحصائيات والإنجازات وسجل المباريات)
 *   2. الشخصية البصرية (المظهر فقط — لا يؤثّر أبداً في قواعد أو حظ اللعب)
 *
 *  تعمل 100% دون إنترنت (Offline)، ومُجهّزة بمعرّفات فريدة (clientMatchId)
 *  وقائمة انتظار مزامنة (outbox) للربط الآمن مع Supabase في المرحلة الثالثة
 *  من دون تكرار النتائج أو فقدان البيانات.
 * =====================================================================
 */
(function () {
  "use strict";

  const DB_KEY = "aya_hub_storage_v1";
  const SCHEMA_VERSION = 1;

  const DEFAULT_AVATARS = [
    {
      id: "avatar-mohammed",
      name: "محمد",
      role: "default",
      skin: "#E2B48F",
      hairStyle: "short",
      hairColor: "#261E1B",
      eyeColor: "#3D2B22",
      outfitColor: "#1D3557",
      accentColor: "#D8B46C",
      accessory: "glasses",
      expression: "smile"
    },
    {
      id: "avatar-aya",
      name: "آية",
      role: "default",
      skin: "#ECC6A8",
      hairStyle: "hijab",
      hairColor: "#7E3543",
      eyeColor: "#4A3228",
      outfitColor: "#7E3543",
      accentColor: "#E8C589",
      accessory: "crown",
      expression: "happy"
    }
  ];

  const DEFAULT_PROFILES = [
    {
      id: "profile-guest",
      name: "لاعب محلي",
      type: "local",
      selectedAvatarId: "avatar-mohammed",
      stats: {
        domino: { played: 0, wins: 0, losses: 0, draws: 0, totalPoints: 0, bestStreak: 0, currentStreak: 0 },
        snakes: { played: 0, wins: 0, losses: 0 }
      },
      achievements: [],
      cosmetics: ["classic-ivory", "felt-emerald"]
    }
  ];

  const DEFAULT_DOMINO_PREFS = {
    tileColor: "ivory",      // ivory | pearl | walnut | navy | rose
    pipColor: "charcoal",    // charcoal | gold | burgundy | navy | emerald
    tileStyle: "classic",    // classic | rounded | luxury
    tableTheme: "felt",      // felt | midnight | walnut | burgundy | sand
    soundEnabled: true,
    defaultMode: "draw",     // draw | block
    defaultPlayers: 2,       // 2 | 4
    defaultTarget: 100,      // configurable
    defaultDifficulty: "medium" // easy | medium | hard
  };

  const ACHIEVEMENTS_CATALOG = [
    { id: "first_win", title: "أول انتصار", desc: "الفوز في أول مباراة لك." },
    { id: "domino_master_5", title: "صاحب الخبرة", desc: "تحقيق 5 انتصارات في الدومينو." },
    { id: "streak_3", title: "سلسلة متألقة", desc: "الفوز في 3 مباريات متتالية." },
    { id: "hard_ai_win", title: "انتصار ذكي", desc: "الفوز على الكمبيوتر بالمستوى الصعب." },
    { id: "team_win", title: "روح الفريق", desc: "الفوز في مباراة دومينو من 4 لاعبين بنظام الفرق." },
    { id: "snakes_first_win", title: "بطل السلالم", desc: "الفوز في أول مباراة سلم وثعبان 3D." },
    { id: "snakes_world_explorer", title: "مستكشف العوالم", desc: "الفوز في عالمين مختلفين من السلم والثعبان." },
    { id: "snakes_riddle_master", title: "عاشق الألغاز", desc: "إنهاء مباراة في نمط الألغاز العربية." },
    { id: "snakes_story_lover", title: "رفيق القصة", desc: "إنهاء مباراة في نمط القصة والمفاجآت." },
    { id: "snakes_veteran_5", title: "مغامر متمرس", desc: "الفوز في 5 مباريات سلم وثعبان 3D." }
  ];

  const ALLOWED_TILE_COLORS = new Set(["ivory", "pearl", "walnut", "navy", "rose"]);
  const ALLOWED_PIP_COLORS = new Set(["charcoal", "gold", "burgundy", "navy", "emerald"]);
  const ALLOWED_TILE_STYLES = new Set(["classic", "rounded", "luxury"]);
  const ALLOWED_TABLE_THEMES = new Set(["felt", "midnight", "walnut", "burgundy", "sand"]);
  const ALLOWED_DIFFICULTIES = new Set(["easy", "medium", "hard"]);

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function sanitizeHex(val, fallback) {
    return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
  }

  function sanitizeAvatar(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const validHair = new Set(["short", "wavy", "long", "hijab", "curly"]);
    const validAcc = new Set(["none", "glasses", "crown", "bow", "star"]);
    const validExpr = new Set(["smile", "happy", "wink", "cool"]);
    return {
      id: typeof src.id === "string" && src.id.length <= 64 ? src.id : uuid(),
      name: typeof src.name === "string" ? src.name.trim().slice(0, 24) || "شخصية" : "شخصية",
      role: src.role === "default" ? "default" : "custom",
      skin: sanitizeHex(src.skin, "#E2B48F"),
      hairStyle: validHair.has(src.hairStyle) ? src.hairStyle : "short",
      hairColor: sanitizeHex(src.hairColor, "#261E1B"),
      eyeColor: sanitizeHex(src.eyeColor, "#3D2B22"),
      outfitColor: sanitizeHex(src.outfitColor, "#1D3557"),
      accentColor: sanitizeHex(src.accentColor, "#D8B46C"),
      accessory: validAcc.has(src.accessory) ? src.accessory : "none",
      expression: validExpr.has(src.expression) ? src.expression : "smile"
    };
  }

  function sanitizeDominoPrefs(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const target = Number(src.defaultTarget);
    return {
      tileColor: ALLOWED_TILE_COLORS.has(src.tileColor) ? src.tileColor : DEFAULT_DOMINO_PREFS.tileColor,
      pipColor: ALLOWED_PIP_COLORS.has(src.pipColor) ? src.pipColor : DEFAULT_DOMINO_PREFS.pipColor,
      tileStyle: ALLOWED_TILE_STYLES.has(src.tileStyle) ? src.tileStyle : DEFAULT_DOMINO_PREFS.tileStyle,
      tableTheme: ALLOWED_TABLE_THEMES.has(src.tableTheme) ? src.tableTheme : DEFAULT_DOMINO_PREFS.tableTheme,
      soundEnabled: typeof src.soundEnabled === "boolean" ? src.soundEnabled : true,
      defaultMode: src.defaultMode === "block" ? "block" : "draw",
      defaultPlayers: Number(src.defaultPlayers) === 4 ? 4 : 2,
      defaultTarget: Number.isFinite(target) ? Math.min(500, Math.max(20, Math.round(target))) : 100,
      defaultDifficulty: ALLOWED_DIFFICULTIES.has(src.defaultDifficulty) ? src.defaultDifficulty : "medium"
    };
  }

  function initialState() {
    return {
      version: SCHEMA_VERSION,
      activeProfileId: DEFAULT_PROFILES[0].id,
      profiles: clone(DEFAULT_PROFILES),
      avatars: clone(DEFAULT_AVATARS),
      dominoPrefs: clone(DEFAULT_DOMINO_PREFS),
      matchHistory: [],
      outbox: [],
      roomPrefs: {
        privateRoomConnected: false,
        lastUpdated: new Date().toISOString()
      }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) return initialState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return initialState();

      const base = initialState();
      const avatars = Array.isArray(parsed.avatars) && parsed.avatars.length
        ? parsed.avatars.map(sanitizeAvatar)
        : base.avatars;

      // ضمان بقاء شخصيتي محمد وآية الافتراضيتين متاحتين دائماً
      DEFAULT_AVATARS.forEach((def) => {
        if (!avatars.some((a) => a.id === def.id)) {
          avatars.unshift(clone(def));
        }
      });

      const profiles = Array.isArray(parsed.profiles) && parsed.profiles.length
        ? parsed.profiles
        : base.profiles;

      const activeProfileId = profiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : profiles[0].id;

      return {
        version: SCHEMA_VERSION,
        activeProfileId,
        profiles,
        avatars,
        dominoPrefs: sanitizeDominoPrefs(parsed.dominoPrefs),
        matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory.slice(0, 120) : [],
        outbox: Array.isArray(parsed.outbox) ? parsed.outbox.slice(0, 200) : [],
        roomPrefs: parsed.roomPrefs && typeof parsed.roomPrefs === "object" ? parsed.roomPrefs : base.roomPrefs
      };
    } catch {
      return initialState();
    }
  }

  function save(state) {
    try {
      state.roomPrefs.lastUpdated = new Date().toISOString();
      localStorage.setItem(DB_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function getActiveProfile(state = load()) {
    return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
  }

  function selectAvatar(avatarId) {
    const state = load();
    if (!state.avatars.some((a) => a.id === avatarId)) return state;
    const profile = getActiveProfile(state);
    profile.selectedAvatarId = avatarId;
    save(state);
    return state;
  }

  function upsertAvatar(avatarData) {
    const state = load();
    const clean = sanitizeAvatar(avatarData);
    const idx = state.avatars.findIndex((a) => a.id === clean.id);
    if (idx >= 0) {
      // الحفاظ على دور الشخصية الافتراضية
      clean.role = state.avatars[idx].role;
      state.avatars[idx] = clean;
    } else {
      clean.role = "custom";
      state.avatars.push(clean);
    }
    save(state);
    return clean;
  }

  function deleteAvatar(avatarId) {
    const state = load();
    const target = state.avatars.find((a) => a.id === avatarId);
    if (!target || target.role === "default") return false;
    state.avatars = state.avatars.filter((a) => a.id !== avatarId);
    state.profiles.forEach((p) => {
      if (p.selectedAvatarId === avatarId) p.selectedAvatarId = DEFAULT_AVATARS[0].id;
    });
    save(state);
    return true;
  }

  function saveDominoPrefs(partial) {
    const state = load();
    state.dominoPrefs = sanitizeDominoPrefs({ ...state.dominoPrefs, ...partial });
    save(state);
    return state.dominoPrefs;
  }

  function unlockAchievement(profile, id) {
    if (!profile.achievements.includes(id)) {
      profile.achievements.push(id);
      return true;
    }
    return false;
  }

  function recordMatchResult(entry) {
    const state = load();
    const clientMatchId = entry.clientMatchId || uuid();

    // منع تكرار تسجيل المباراة نفسها عند إعادة المحاولة أو المزامنة
    if (state.matchHistory.some((m) => m.clientMatchId === clientMatchId)) {
      return { duplicate: true, newlyUnlocked: [] };
    }

    const profile = getActiveProfile(state);
    const game = entry.game === "snakes" ? "snakes" : "domino";
    const stats = profile.stats[game];

    stats.played += 1;
    const outcome = entry.outcome; // "win" | "loss" | "draw"
    if (game === "domino") {
      if (outcome === "win") {
        stats.wins += 1;
        stats.currentStreak += 1;
        stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
      } else if (outcome === "loss") {
        stats.losses += 1;
        stats.currentStreak = 0;
      } else {
        stats.draws += 1;
      }
      stats.totalPoints += Number(entry.pointsScored) || 0;
    }

    const newlyUnlocked = [];
    if (outcome === "win") {
      if (unlockAchievement(profile, "first_win")) newlyUnlocked.push("first_win");
      if (game === "domino" && stats.wins >= 5 && unlockAchievement(profile, "domino_master_5")) {
        newlyUnlocked.push("domino_master_5");
      }
      if (game === "domino" && stats.currentStreak >= 3 && unlockAchievement(profile, "streak_3")) {
        newlyUnlocked.push("streak_3");
      }
      if (game === "domino" && entry.opponentType === "ai" && entry.difficulty === "hard" && unlockAchievement(profile, "hard_ai_win")) {
        newlyUnlocked.push("hard_ai_win");
      }
      if (game === "domino" && entry.playerCount === 4 && unlockAchievement(profile, "team_win")) {
        newlyUnlocked.push("team_win");
      }
    }

    const record = {
      clientMatchId,
      profileId: profile.id,
      avatarId: profile.selectedAvatarId,
      game,
      mode: entry.mode || "draw",
      playerCount: entry.playerCount || 2,
      opponentType: entry.opponentType || "ai",
      difficulty: entry.difficulty || null,
      targetScore: entry.targetScore || 100,
      outcome,
      scoreSummary: String(entry.scoreSummary || "").slice(0, 80),
      pointsScored: Number(entry.pointsScored) || 0,
      playedAt: new Date().toISOString(),
      syncStatus: "pending"
    };

    state.matchHistory.unshift(record);
    if (state.matchHistory.length > 120) state.matchHistory.length = 120;

    // إضافة لقائمة المزامنة الجاهزة للربط مع Supabase لاحقاً
    state.outbox.push({
      id: uuid(),
      type: "match_result",
      clientMatchId,
      payload: record,
      createdAt: record.playedAt
    });
    if (state.outbox.length > 200) state.outbox = state.outbox.slice(-200);

    save(state);
    return { duplicate: false, record, newlyUnlocked };
  }

  function renderAvatarSvg(avatar) {
    const a = sanitizeAvatar(avatar);
    let hairSvg = "";
    if (a.hairStyle === "hijab") {
      hairSvg = `
        <path d="M22 50c0-20 12-32 28-32s28 12 28 32v28c0 6-6 10-12 10H34c-6 0-12-4-12-10V50z" fill="${a.hairColor}"/>
        <path d="M28 50c0-15 10-25 22-25s22 10 22 25c0 14-10 23-22 23S28 64 28 50z" fill="${a.skin}"/>
      `;
    } else if (a.hairStyle === "long") {
      hairSvg = `
        <path d="M24 44c0-17 11-28 26-28s26 11 26 28v34c0 4-3 6-7 6H31c-4 0-7-2-7-6V44z" fill="${a.hairColor}"/>
        <circle cx="50" cy="49" r="21" fill="${a.skin}"/>
        <path d="M29 44c3-14 14-21 21-21s18 7 21 21c-6-6-13-9-21-9s-15 3-21 9z" fill="${a.hairColor}"/>
      `;
    } else if (a.hairStyle === "wavy" || a.hairStyle === "curly") {
      hairSvg = `
        <circle cx="50" cy="49" r="21" fill="${a.skin}"/>
        <path d="M26 46c-2-14 8-28 24-28s26 14 24 28c-3-8-9-12-15-11-4-4-14-4-18 0-6-1-12 3-15 11z" fill="${a.hairColor}"/>
        ${a.hairStyle === "curly" ? `<circle cx="31" cy="34" r="7" fill="${a.hairColor}"/><circle cx="69" cy="34" r="7" fill="${a.hairColor}"/><circle cx="50" cy="24" r="8" fill="${a.hairColor}"/>` : ""}
      `;
    } else {
      hairSvg = `
        <circle cx="50" cy="49" r="21" fill="${a.skin}"/>
        <path d="M29 45c1-15 10-24 21-24s20 9 21 24c-4-7-11-10-21-10s-17 3-21 10z" fill="${a.hairColor}"/>
      `;
    }

    let eyesSvg = `
      <circle cx="42" cy="49" r="2.7" fill="${a.eyeColor}"/>
      <circle cx="58" cy="49" r="2.7" fill="${a.eyeColor}"/>
      <circle cx="42.9" cy="48.1" r="0.9" fill="#FFFFFF"/>
      <circle cx="58.9" cy="48.1" r="0.9" fill="#FFFFFF"/>
    `;
    if (a.expression === "wink") {
      eyesSvg = `
        <circle cx="42" cy="49" r="2.7" fill="${a.eyeColor}"/>
        <path d="M54 49c2-2.5 5.5-2.5 7.5 0" stroke="${a.eyeColor}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      `;
    }

    let mouthSvg = `<path d="M43 59c3 4 11 4 14 0" stroke="#7A3E36" stroke-width="2.1" fill="none" stroke-linecap="round"/>`;
    if (a.expression === "happy") {
      mouthSvg = `<path d="M42 58c2 6 14 6 16 0z" fill="#C45C5C"/>`;
    } else if (a.expression === "cool") {
      mouthSvg = `<path d="M44 60c4 1.5 9 1 12-1" stroke="#7A3E36" stroke-width="2.1" fill="none" stroke-linecap="round"/>`;
    }

    let accSvg = "";
    if (a.accessory === "glasses") {
      accSvg = `
        <g stroke="${a.accentColor}" stroke-width="2.2" fill="rgba(255,255,255,0.14)">
          <circle cx="42" cy="49" r="7"/>
          <circle cx="58" cy="49" r="7"/>
          <line x1="49" y1="49" x2="51" y2="49"/>
        </g>
      `;
    } else if (a.accessory === "crown") {
      accSvg = `<path d="M37 24l3-9 10 6 10-6 3 9H37z" fill="${a.accentColor}" stroke="rgba(0,0,0,0.22)" stroke-width="1"/>`;
    } else if (a.accessory === "bow") {
      accSvg = `<path d="M50 22l-8-4v8l8-4zm0 0l8-4v8l-8-4z" fill="${a.accentColor}"/><circle cx="50" cy="22" r="2.2" fill="#FFF"/>`;
    } else if (a.accessory === "star") {
      accSvg = `<path d="M68 25l1.8 4 4.2.5-3.2 2.8.9 4.2-3.7-2.2-3.7 2.2.9-4.2-3.2-2.8 4.2-.5z" fill="${a.accentColor}"/>`;
    }

    return `
      <svg viewBox="0 0 100 100" role="img" aria-label="${a.name}">
        <defs>
          <radialGradient id="avbg-${a.id}" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stop-color="${a.accentColor}" stop-opacity="0.26"/>
            <stop offset="100%" stop-color="${a.outfitColor}" stop-opacity="0.16"/>
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="48" fill="url(#avbg-${a.id})"/>
        <path d="M21 92c3-16 14-24 29-24s26 8 29 24z" fill="${a.outfitColor}"/>
        <path d="M43 69l7 10 7-10" fill="${a.accentColor}" opacity="0.88"/>
        ${hairSvg}
        <circle cx="35" cy="55" r="3" fill="#E39B9B" opacity="0.38"/>
        <circle cx="65" cy="55" r="3" fill="#E39B9B" opacity="0.38"/>
        ${eyesSvg}
        ${mouthSvg}
        ${accSvg}
      </svg>
    `.trim();
  }

  function getSnakesPrefs() {
    const db = load();
    return Object.assign(
      { world: "treasure", playMode: "classic", presentation: "cinematic", soundEnabled: true },
      db.snakesPrefs || {}
    );
  }

  function saveSnakesPrefs(prefs) {
    const db = load();
    db.snakesPrefs = Object.assign(getSnakesPrefs(), prefs || {});
    save(db);
    return db.snakesPrefs;
  }

  function getAvatars() {
    const db = load();
    return db.avatars || DEFAULT_AVATARS;
  }

  function recordSnakesMatch(info) {
    const db = load();
    const profile = db.profiles.find((p) => p.id === db.activeProfileId) || db.profiles[0];
    if (!profile.stats.snakes) profile.stats.snakes = { played: 0, wins: 0, losses: 0, worldsWon: [] };
    if (!Array.isArray(profile.stats.snakes.worldsWon)) profile.stats.snakes.worldsWon = [];

    const clientMatchId = info.clientMatchId || uuid();
    if (!Array.isArray(db.matchHistory)) db.matchHistory = [];
    if (db.matchHistory.some((m) => m.clientMatchId === clientMatchId)) {
      return profile;
    }

    profile.stats.snakes.played += 1;
    if (info.won) {
      profile.stats.snakes.wins += 1;
      if (info.world && !profile.stats.snakes.worldsWon.includes(info.world)) {
        profile.stats.snakes.worldsWon.push(info.world);
      }
    } else {
      profile.stats.snakes.losses += 1;
    }

    const unlock = (id) => {
      if (!profile.achievements.includes(id)) profile.achievements.push(id);
    };
    if (profile.stats.snakes.wins >= 1) unlock("snakes_first_win");
    if (profile.stats.snakes.worldsWon.length >= 2) unlock("snakes_world_explorer");
    if (profile.stats.snakes.wins >= 5) unlock("snakes_veteran_5");
    if (info.playMode === "riddles") unlock("snakes_riddle_master");
    if (info.playMode === "story") unlock("snakes_story_lover");

    const entry = {
      clientMatchId,
      game: "snakes",
      world: info.world || "treasure",
      playMode: info.playMode || "classic",
      won: !!info.won,
      playedAt: new Date().toISOString()
    };
    db.matchHistory.unshift(entry);
    if (db.matchHistory.length > 50) db.matchHistory.length = 50;
    if (!Array.isArray(db.outbox)) db.outbox = [];
    db.outbox.push(entry);

    save(db);
    return profile;
  }

  const api = {
    DB_KEY,
    ACHIEVEMENTS_CATALOG,
    DEFAULT_DOMINO_PREFS,
    load,
    save,
    getActiveProfile,
    getAvatars,
    selectAvatar,
    upsertAvatar,
    deleteAvatar,
    saveDominoPrefs,
    getSnakesPrefs,
    saveSnakesPrefs,
    recordMatchResult,
    recordSnakesMatch,
    renderAvatarSvg,
    renderAvatarSVG: renderAvatarSvg,
    sanitizeAvatar,
    sanitizeDominoPrefs
  };

  window.AyaHubStorage = api;
  window.AyaStorage = api;
})();
