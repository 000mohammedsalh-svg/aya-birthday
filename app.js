/**
 * منطق العدّاد التنازلي إلى ٢١ آب بتوقيت بغداد والموصل (UTC+3)
 * مع العبارة اليومية المتجدّدة وتخصيص المظهر واحتفالية عيد الميلاد
 */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG;
  const MESSAGES = Array.isArray(window.DAILY_MESSAGES) ? window.DAILY_MESSAGES : [];
  const STORAGE_KEY = "aya_bday_prefs_v1";
  const OFFSET_MS = (CFG.timezoneOffsetMinutes ?? 180) * 60 * 1000;
  const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  const MONTHS_AR = [
    "كانون الثاني",
    "شباط",
    "آذار",
    "نيسان",
    "أيار",
    "حزيران",
    "تموز",
    "آب",
    "أيلول",
    "تشرين الأول",
    "تشرين الثاني",
    "كانون الأول"
  ];

  // فحص رابط المعاينة المسبقة (?preview=birthday)
  const params = new URLSearchParams(window.location.search);
  const isPreviewBirthday = params.get("preview") === "birthday";

  // القوائم المسموحة لإعدادات المظهر المحفوظة محلياً
  const ALLOWED_THEMES = new Set(["midnight", "ivory", "burgundy", "emerald", "daylight"]);
  const ALLOWED_FONTS = new Set(["amiri", "ruqaa", "cairo", "tajawal", "marhey"]);
  const ALLOWED_NUMERALS = new Set(["western", "arabic"]);

  // تحميل التفضيلات المحفوظة محلياً لكل زائر
  const defaultPrefs = { ...CFG.defaults };
  let prefs = loadPrefs();
  let lastValues = {};
  let lastDayKey = "";
  let currentMode = null;
  let toastTimer = null;
  let particlesEngine = null;

  // عناصر الواجهة
  const el = {
    countdownView: document.getElementById("countdown-view"),
    birthdayView: document.getElementById("birthday-view"),
    previewBanner: document.getElementById("preview-banner"),
    mainTitle: document.getElementById("main-title"),
    mainSubtitle: document.getElementById("main-subtitle"),
    footerText: document.getElementById("footer-text"),
    liveClock: document.getElementById("live-baghdad-clock"),
    valMonths: document.getElementById("val-months"),
    valWeeks: document.getElementById("val-weeks"),
    valDays: document.getElementById("val-days"),
    valHours: document.getElementById("val-hours"),
    valMinutes: document.getElementById("val-minutes"),
    valSeconds: document.getElementById("val-seconds"),
    lblMonths: document.getElementById("lbl-months"),
    lblWeeks: document.getElementById("lbl-weeks"),
    lblDays: document.getElementById("lbl-days"),
    lblHours: document.getElementById("lbl-hours"),
    lblMinutes: document.getElementById("lbl-minutes"),
    lblSeconds: document.getElementById("lbl-seconds"),
    progressFill: document.getElementById("progress-fill"),
    progressLabel: document.getElementById("progress-label"),
    dailyQuote: document.getElementById("daily-quote"),
    quoteDate: document.getElementById("quote-date"),
    copyQuoteBtn: document.getElementById("copy-quote-btn"),
    // احتفالية عيد الميلاد
    bdayHeadline: document.getElementById("bday-headline"),
    bdaySubtitle: document.getElementById("bday-subtitle"),
    envelopeBtn: document.getElementById("envelope-btn"),
    envelopeHint: document.getElementById("envelope-hint"),
    bdayLetter: document.getElementById("bday-letter"),
    letterKicker: document.getElementById("letter-kicker"),
    letterBody: document.getElementById("letter-body"),
    sigPrefix: document.getElementById("sig-prefix"),
    sigName: document.getElementById("sig-name"),
    candleBtn: document.getElementById("candle-btn"),
    candleCaption: document.getElementById("candle-caption"),
    candleRelightBtn: document.getElementById("candle-relight-btn"),
    // لوحة التخصيص
    settingsToggle: document.getElementById("settings-toggle"),
    settingsClose: document.getElementById("settings-close"),
    settingsDrawer: document.getElementById("settings-drawer"),
    drawerBackdrop: document.getElementById("drawer-backdrop"),
    countdownScaleInput: document.getElementById("countdown-scale-input"),
    countdownScaleReadout: document.getElementById("countdown-scale-readout"),
    quoteScaleInput: document.getElementById("quote-scale-input"),
    quoteScaleReadout: document.getElementById("quote-scale-readout"),
    particlesToggle: document.getElementById("particles-toggle"),
    resetPrefsBtn: document.getElementById("reset-prefs-btn"),
    toast: document.getElementById("toast"),
    canvas: document.getElementById("ambient-canvas")
  };

  /* -------------------- أدوات الوقت والتقويم (بغداد / الموصل UTC+3) -------------------- */

  function getBaghdadParts(nowMs = Date.now()) {
    const shifted = new Date(nowMs + OFFSET_MS);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1, // 1..12
      day: shifted.getUTCDate(),         // 1..31
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
      ms: shifted.getUTCMilliseconds()
    };
  }

  function baghdadUtcMs(year, month, day, hour = 0, minute = 0, second = 0) {
    return Date.UTC(year, month - 1, day, hour, minute, second, 0) - OFFSET_MS;
  }

  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function addCalendarMonthsBaghdad(parts, monthsToAdd) {
    const total = (parts.year * 12 + (parts.month - 1)) + monthsToAdd;
    const newYear = Math.floor(total / 12);
    const newMonth = (total % 12) + 1;
    const clampedDay = Math.min(parts.day, daysInMonth(newYear, newMonth));
    return baghdadUtcMs(newYear, newMonth, clampedDay, parts.hour, parts.minute, parts.second);
  }

  function getDayOfYear(year, month, day) {
    const start = Date.UTC(year, 0, 1);
    const cur = Date.UTC(year, month - 1, day);
    return Math.floor((cur - start) / 86400000) + 1;
  }

  function computeCountdown(nowMs = Date.now()) {
    const p = getBaghdadParts(nowMs);
    const isBirthday = p.month === CFG.birthdayMonth && p.day === CFG.birthdayDay;

    if (isBirthday) {
      return { isBirthday: true, parts: p };
    }

    // تحديد أقرب ٢١ آب قادم
    let targetYear = p.year;
    if (
      p.month > CFG.birthdayMonth ||
      (p.month === CFG.birthdayMonth && p.day > CFG.birthdayDay)
    ) {
      targetYear += 1;
    }

    const targetMs = baghdadUtcMs(targetYear, CFG.birthdayMonth, CFG.birthdayDay, 0, 0, 0);
    const prevBirthdayMs = baghdadUtcMs(targetYear - 1, CFG.birthdayMonth, CFG.birthdayDay, 0, 0, 0);

    // نسبة التقدّم خلال العام نحو يوم الميلاد
    const totalYearMs = Math.max(1, targetMs - prevBirthdayMs);
    const elapsedMs = Math.max(0, Math.min(totalYearMs, nowMs - prevBirthdayMs));
    const progressPct = (elapsedMs / totalYearMs) * 100;

    // حساب الأشهر التقويمية بدقة ثم الأسابيع والأيام والساعات والدقائق والثواني
    let months = 0;
    while (addCalendarMonthsBaghdad(p, months + 1) <= targetMs) {
      months += 1;
      if (months >= 12) break;
    }

    const afterMonthsMs = addCalendarMonthsBaghdad(p, months);
    const remainingSec = Math.max(0, Math.floor((targetMs - afterMonthsMs) / 1000));

    const totalDays = Math.floor(remainingSec / 86400);
    const weeks = Math.floor(totalDays / 7);
    const days = totalDays % 7;
    const hours = Math.floor((remainingSec % 86400) / 3600);
    const minutes = Math.floor((remainingSec % 3600) / 60);
    const seconds = remainingSec % 60;

    return {
      isBirthday: false,
      parts: p,
      months,
      weeks,
      days,
      hours,
      minutes,
      seconds,
      progressPct
    };
  }

  /* -------------------- تنسيق الأرقام والمسمّيات العربية -------------------- */

  function formatDigits(str) {
    const s = String(str);
    if (prefs.numerals === "arabic") {
      return s.replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]);
    }
    return s;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function arabicUnitLabel(n, forms) {
    // forms = { zero, one, two, few, many }
    if (n === 0) return forms.zero;
    if (n === 1) return forms.one;
    if (n === 2) return forms.two;
    if (n >= 3 && n <= 10) return forms.few;
    return forms.many;
  }

  const UNIT_FORMS = {
    months: { zero: "أشهر", one: "شهر", two: "شهران", few: "أشهر", many: "شهراً" },
    weeks: { zero: "أسابيع", one: "أسبوع", two: "أسبوعان", few: "أسابيع", many: "أسبوعاً" },
    days: { zero: "أيام", one: "يوم", two: "يومان", few: "أيام", many: "يوماً" },
    hours: { zero: "ساعات", one: "ساعة", two: "ساعتان", few: "ساعات", many: "ساعةً" },
    minutes: { zero: "دقائق", one: "دقيقة", two: "دقيقتان", few: "دقائق", many: "دقيقةً" },
    seconds: { zero: "ثوانٍ", one: "ثانية", two: "ثانيتان", few: "ثوانٍ", many: "ثانيةً" }
  };

  /* -------------------- اختيار عبارة اليوم -------------------- */

  function getTodayMessage(parts) {
    const mmdd = `${pad2(parts.month)}-${pad2(parts.day)}`;
    if (CFG.specialDates && CFG.specialDates[mmdd]) {
      return CFG.specialDates[mmdd];
    }
    if (!MESSAGES.length) {
      return `كلّ يومٍ يقترب من عيد ميلادكِ هو يومٌ أجمل يا ${CFG.wifeName}.`;
    }
    const dayIndex = (getDayOfYear(parts.year, parts.month, parts.day) - 1) % MESSAGES.length;
    return MESSAGES[dayIndex];
  }

  function renderDailyQuote(parts) {
    const message = getTodayMessage(parts);
    el.dailyQuote.textContent = message;
    const dateText = `${parts.day} ${MONTHS_AR[parts.month - 1]} ${parts.year}`;
    el.quoteDate.textContent = formatDigits(`رسالة اليوم · ${dateText}`);
  }

  /* -------------------- تحديث الواجهة كل ثانية -------------------- */

  function setValueWithTick(node, key, num) {
    const formatted = formatDigits(pad2(num));
    if (lastValues[key] !== formatted) {
      node.textContent = formatted;
      if (lastValues[key] !== undefined && key !== "progress") {
        node.classList.remove("is-ticking");
        // إعادة تشغيل الحركة الدقيقة بسلاسة
        void node.offsetWidth;
        node.classList.add("is-ticking");
      }
      lastValues[key] = formatted;
    }
  }

  function updateClock(parts) {
    const h = pad2(parts.hour);
    const m = pad2(parts.minute);
    const s = pad2(parts.second);
    el.liveClock.textContent = formatDigits(`${h}:${m}:${s}`);
  }

  function applyMode(showBirthday) {
    const nextMode = showBirthday ? "birthday" : "countdown";
    if (currentMode === nextMode) return;
    currentMode = nextMode;

    el.countdownView.hidden = showBirthday;
    el.birthdayView.hidden = !showBirthday;
    el.previewBanner.hidden = !isPreviewBirthday;

    if (particlesEngine) {
      particlesEngine.setMode(nextMode);
    }
  }

  function tick() {
    const now = Date.now();
    const state = computeCountdown(now);
    const showBirthday = isPreviewBirthday || state.isBirthday;

    applyMode(showBirthday);
    updateClock(state.parts);

    if (showBirthday) return;

    setValueWithTick(el.valMonths, "months", state.months);
    setValueWithTick(el.valWeeks, "weeks", state.weeks);
    setValueWithTick(el.valDays, "days", state.days);
    setValueWithTick(el.valHours, "hours", state.hours);
    setValueWithTick(el.valMinutes, "minutes", state.minutes);
    setValueWithTick(el.valSeconds, "seconds", state.seconds);

    el.lblMonths.textContent = arabicUnitLabel(state.months, UNIT_FORMS.months);
    el.lblWeeks.textContent = arabicUnitLabel(state.weeks, UNIT_FORMS.weeks);
    el.lblDays.textContent = arabicUnitLabel(state.days, UNIT_FORMS.days);
    el.lblHours.textContent = arabicUnitLabel(state.hours, UNIT_FORMS.hours);
    el.lblMinutes.textContent = arabicUnitLabel(state.minutes, UNIT_FORMS.minutes);
    el.lblSeconds.textContent = arabicUnitLabel(state.seconds, UNIT_FORMS.seconds);

    const pct = Math.max(0, Math.min(100, state.progressPct));
    el.progressFill.style.width = `${pct.toFixed(2)}%`;
    el.progressLabel.textContent = formatDigits(`انقضى ${Math.round(pct)}% من انتظار ٢١ آب`);

    const dayKey = `${state.parts.year}-${state.parts.month}-${state.parts.day}-${prefs.numerals}`;
    if (dayKey !== lastDayKey) {
      lastDayKey = dayKey;
      renderDailyQuote(state.parts);
    }
  }

  /* -------------------- تهيئة النصوص من config.js -------------------- */

  function hydrateStaticContent() {
    document.title = CFG.siteTitle;
    el.mainTitle.textContent = CFG.siteTitle;
    el.mainSubtitle.textContent = formatDigits(`${CFG.subtitle} · ${CFG.timezoneLabel}`);
    el.footerText.textContent = CFG.footerText;

    const b = CFG.birthday;
    el.bdayHeadline.textContent = b.headline;
    el.bdaySubtitle.textContent = b.subtitle;
    el.envelopeHint.textContent = b.envelopeHint;
    el.letterKicker.textContent = b.envelopeOpenLabel;
    el.sigPrefix.textContent = b.signaturePrefix;
    el.sigName.textContent = b.signatureName;
    el.candleCaption.textContent = b.candlePrompt;
    el.candleRelightBtn.textContent = b.candleRelightLabel;

    el.letterBody.innerHTML = "";
    b.letterParagraphs.forEach((line) => {
      const p = document.createElement("p");
      p.textContent = line;
      el.letterBody.appendChild(p);
    });
  }

  /* -------------------- تفاعلات يوم عيد الميلاد -------------------- */

  function setupBirthdayInteractions() {
    el.envelopeBtn.addEventListener("click", () => {
      el.envelopeBtn.hidden = true;
      el.envelopeBtn.setAttribute("aria-expanded", "true");
      el.bdayLetter.hidden = false;
      if (particlesEngine && prefs.particles) {
        particlesEngine.burst(window.innerWidth / 2, window.innerHeight * 0.42, 28);
      }
    });

    el.candleBtn.addEventListener("click", () => {
      if (el.candleBtn.classList.contains("is-blown")) return;
      el.candleBtn.classList.add("is-blown");
      el.candleCaption.textContent = CFG.birthday.candleWishMessage;
      el.candleRelightBtn.hidden = false;
      const rect = el.candleBtn.getBoundingClientRect();
      if (particlesEngine && prefs.particles) {
        particlesEngine.burst(rect.left + rect.width / 2, rect.top + 26, 36);
      }
    });

    el.candleRelightBtn.addEventListener("click", () => {
      el.candleBtn.classList.remove("is-blown");
      el.candleCaption.textContent = CFG.birthday.candlePrompt;
      el.candleRelightBtn.hidden = true;
    });
  }

  /* -------------------- تخصيص المظهر وحفظه محلياً -------------------- */

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n / 5) * 5));
  }

  function sanitizePrefs(input) {
    const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
    return {
      theme: ALLOWED_THEMES.has(src.theme) ? src.theme : defaultPrefs.theme,
      font: ALLOWED_FONTS.has(src.font) ? src.font : defaultPrefs.font,
      numerals: ALLOWED_NUMERALS.has(src.numerals) ? src.numerals : defaultPrefs.numerals,
      countdownScale: clampNumber(src.countdownScale, 75, 125, defaultPrefs.countdownScale),
      quoteScale: clampNumber(src.quoteScale, 80, 135, defaultPrefs.quoteScale),
      particles: typeof src.particles === "boolean" ? src.particles : Boolean(defaultPrefs.particles)
    };
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return sanitizePrefs(defaultPrefs);
      const parsed = JSON.parse(raw);
      return sanitizePrefs(parsed);
    } catch {
      return sanitizePrefs(defaultPrefs);
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // تجاهل أخطاء التخزين الخاص
    }
  }

  function applyPrefs() {
    const root = document.documentElement;
    root.setAttribute("data-theme", prefs.theme);
    root.setAttribute("data-font", prefs.font);
    root.style.setProperty("--countdown-scale", String(prefs.countdownScale / 100));
    root.style.setProperty("--quote-scale", String(prefs.quoteScale / 100));

    // تحديث لون شريط المتصفح للجوال
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (bg) themeColorMeta.setAttribute("content", bg);
    }

    // تحديث حالة أزرار اللوحة
    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      const active = btn.getAttribute("data-theme-choice") === prefs.theme;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    document.querySelectorAll("[data-font-choice]").forEach((btn) => {
      const active = btn.getAttribute("data-font-choice") === prefs.font;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    document.querySelectorAll("[data-numerals-choice]").forEach((btn) => {
      const active = btn.getAttribute("data-numerals-choice") === prefs.numerals;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    el.countdownScaleInput.value = String(prefs.countdownScale);
    el.countdownScaleReadout.textContent = `${prefs.countdownScale}%`;
    el.quoteScaleInput.value = String(prefs.quoteScale);
    el.quoteScaleReadout.textContent = `${prefs.quoteScale}%`;
    el.particlesToggle.checked = Boolean(prefs.particles);

    // إعادة تحديث الأرقام والعنوان الفرعي وفق نظام الأرقام المختار
    el.mainSubtitle.textContent = formatDigits(`${CFG.subtitle} · ${CFG.timezoneLabel}`);
    lastValues = {};
    lastDayKey = "";
    tick();

    if (particlesEngine) {
      particlesEngine.setEnabled(Boolean(prefs.particles));
      particlesEngine.refreshColors();
    }
  }

  function setDrawerOpen(open) {
    el.settingsDrawer.classList.toggle("is-open", open);
    el.settingsDrawer.setAttribute("aria-hidden", String(!open));
    el.settingsToggle.setAttribute("aria-expanded", String(open));
    el.drawerBackdrop.hidden = !open;
  }

  function setupCustomizationControls() {
    el.settingsToggle.addEventListener("click", () => setDrawerOpen(true));
    el.settingsClose.addEventListener("click", () => setDrawerOpen(false));
    el.drawerBackdrop.addEventListener("click", () => setDrawerOpen(false));

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && el.settingsDrawer.classList.contains("is-open")) {
        setDrawerOpen(false);
      }
    });

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.theme = btn.getAttribute("data-theme-choice");
        savePrefs();
        applyPrefs();
      });
    });

    document.querySelectorAll("[data-font-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.font = btn.getAttribute("data-font-choice");
        savePrefs();
        applyPrefs();
      });
    });

    document.querySelectorAll("[data-numerals-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.numerals = btn.getAttribute("data-numerals-choice");
        savePrefs();
        applyPrefs();
      });
    });

    el.countdownScaleInput.addEventListener("input", () => {
      prefs.countdownScale = Number(el.countdownScaleInput.value);
      savePrefs();
      applyPrefs();
    });

    el.quoteScaleInput.addEventListener("input", () => {
      prefs.quoteScale = Number(el.quoteScaleInput.value);
      savePrefs();
      applyPrefs();
    });

    el.particlesToggle.addEventListener("change", () => {
      prefs.particles = el.particlesToggle.checked;
      savePrefs();
      applyPrefs();
    });

    el.resetPrefsBtn.addEventListener("click", () => {
      prefs = { ...defaultPrefs };
      savePrefs();
      applyPrefs();
      showToast("تمت إعادة المظهر الافتراضي");
    });
  }

  /* -------------------- نسخ عبارة اليوم -------------------- */

  function showToast(text) {
    el.toast.textContent = text;
    el.toast.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("is-visible"), 2200);
  }

  function setupCopyQuote() {
    el.copyQuoteBtn.addEventListener("click", async () => {
      const text = `«${el.dailyQuote.textContent}»`;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const area = document.createElement("textarea");
          area.value = text;
          document.body.appendChild(area);
          area.select();
          document.execCommand("copy");
          area.remove();
        }
        showToast("نُسخت عبارة اليوم");
      } catch {
        showToast("تعذّر النسخ تلقائياً");
      }
    });
  }

  /* -------------------- الخلفية الحية (نجوم هادئة / بتلات احتفالية) -------------------- */

  function createParticlesEngine(canvas) {
    const ctx = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let enabled = !reducedMotion && Boolean(prefs.particles);
    let mode = "countdown";
    let width = 0;
    let height = 0;
    let rafId = null;
    let stars = [];
    let petals = [];
    let bursts = [];
    let colors = { particle: "#E9CE91", petals: ["#EBCBA0", "#D9A09D", "#F5E6CA"] };

    function readColors() {
      const cs = getComputedStyle(document.documentElement);
      colors = {
        particle: cs.getPropertyValue("--particle").trim() || "#E9CE91",
        petals: [
          cs.getPropertyValue("--petal-1").trim() || "#EBCBA0",
          cs.getPropertyValue("--petal-2").trim() || "#D9A09D",
          cs.getPropertyValue("--petal-3").trim() || "#F5E6CA"
        ]
      };
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    }

    function seed() {
      const starCount = Math.min(54, Math.max(24, Math.floor((width * height) / 26000)));
      stars = Array.from({ length: starCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.6 + 0.5,
        vy: -(Math.random() * 0.14 + 0.04),
        vx: (Math.random() - 0.5) * 0.08,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.014 + 0.006,
        alpha: Math.random() * 0.45 + 0.18
      }));

      const petalCount = Math.min(34, Math.max(18, Math.floor(width / 42)));
      petals = Array.from({ length: petalCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 5 + 4,
        vy: Math.random() * 0.65 + 0.35,
        vx: (Math.random() - 0.5) * 0.45,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.02,
        sway: Math.random() * Math.PI * 2,
        colorIdx: Math.floor(Math.random() * 3),
        alpha: Math.random() * 0.5 + 0.28
      }));
    }

    function burst(cx, cy, count = 24) {
      if (!enabled) return;
      for (let i = 0; i < count; i += 1) {
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
        const sp = Math.random() * 3.2 + 1.4;
        bursts.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1.2,
          r: Math.random() * 2.8 + 1.2,
          life: 1,
          decay: Math.random() * 0.018 + 0.012,
          color: colors.petals[i % colors.petals.length]
        });
      }
    }

    function frame() {
      ctx.clearRect(0, 0, width, height);
      if (!enabled) return;

      if (mode === "countdown") {
        stars.forEach((s) => {
          s.x += s.vx;
          s.y += s.vy;
          s.phase += s.speed;
          if (s.y < -8) { s.y = height + 8; s.x = Math.random() * width; }
          if (s.x < -8) s.x = width + 8;
          if (s.x > width + 8) s.x = -8;
          const a = s.alpha * (0.55 + 0.45 * Math.sin(s.phase));
          ctx.globalAlpha = a;
          ctx.fillStyle = colors.particle;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        petals.forEach((p) => {
          p.sway += 0.016;
          p.x += p.vx + Math.sin(p.sway) * 0.35;
          p.y += p.vy;
          p.angle += p.spin;
          if (p.y > height + 18) { p.y = -18; p.x = Math.random() * width; }
          if (p.x < -18) p.x = width + 18;
          if (p.x > width + 18) p.x = -18;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = colors.petals[p.colorIdx];
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      if (bursts.length) {
        bursts = bursts.filter((b) => b.life > 0);
        bursts.forEach((b) => {
          b.x += b.vx;
          b.y += b.vy;
          b.vy += 0.045;
          b.life -= b.decay;
          ctx.globalAlpha = Math.max(0, b.life);
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(frame);
    }

    function start() {
      if (rafId) cancelAnimationFrame(rafId);
      if (enabled) rafId = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, width, height);
    }

    readColors();
    resize();
    window.addEventListener("resize", resize);
    start();

    return {
      setMode(next) {
        mode = next;
      },
      setEnabled(next) {
        enabled = next && !reducedMotion;
        start();
      },
      refreshColors: readColors,
      burst
    };
  }

  /* -------------------- تشغيل الموقع -------------------- */

  hydrateStaticContent();
  particlesEngine = createParticlesEngine(el.canvas);
  setupBirthdayInteractions();
  setupCustomizationControls();
  setupCopyQuote();
  applyPrefs();

  // إخفاء شريط التنقل عند تفعيل شريط المعاينة المسبقة
  const homeQuickNav = document.getElementById("home-quick-nav");
  if (homeQuickNav && isPreviewBirthday) homeQuickNav.hidden = true;

  // تسجيل Service Worker للعمل دون إنترنت (Offline PWA)
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // تحديث متزامن كل ثانية بدقة عالية
  setInterval(tick, 1000);
})();
