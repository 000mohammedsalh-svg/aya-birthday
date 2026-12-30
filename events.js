/**
 * =====================================================================
 *  نظام الأحداث والمناسبات الخاصة — events.js
 * =====================================================================
 *  مستقل تماماً عن نظام الرسائل اليومية (messages.js).
 *  يدعم المناسبات السنوية المتكررة والتواريخ ذات المرة الواحدة،
 *  والعدّاد التنازلي (countdown) أو التصاعدي (countup)،
 *  وأولوية العرض عند تزامن أكثر من مناسبة.
 *
 *  ملاحظة أمان وصدق:
 *   - فقط عيد ميلاد آية (21 أغسطس) محدّد بتاريخ فعلي هنا.
 *   - المناسبات الأخرى (الخطوبة، أول لقاء) غير محددة (date: null)
 *     ولم يتم اختراع أي تواريخ لها، وتبقى جاهزة لإدخالك لاحقاً.
 *   - قفل المفاجآت برمز سري (unlockMode: "code") يتطلب ربط الخادم
 *     (Supabase في المرحلة الثالثة) لحماية الرمز بشكل حقيقي.
 * =====================================================================
 */

window.SPECIAL_EVENTS = [
  {
    id: "aya-birthday",
    title: "عيد ميلاد آية",
    subtitle: "٢١ آب · يوم ميلاد حبيبة قلبي وزوجتي وشريكة حياتي",
    type: "countdown",        // countdown | countup | celebration
    recurring: true,          // يتكرر سنوياً
    date: "08-21",            // MM-DD للمناسبات السنوية (أو YYYY-MM-DD للمرة الواحدة)
    enabled: true,
    priority: 100,
    unlockMode: "auto",       // auto | code (server-side in Phase 3)
    themeOverride: null,      // اختياري: midnight | ivory | burgundy | emerald | daylight
    message: "كل عامٍ وأنتِ بألف خير يا حبيبة قلبي آية — من محمد.",
    imageUrl: null
  },
  {
    id: "engagement-anniversary",
    title: "ذكرى الخطوبة",
    subtitle: "مناسبة خاصة — جاهزة لإضافة التاريخ الفعلي من قبلك.",
    type: "countup",          // عدّاد تصاعدي يوضّح المدة منذ المناسبة
    recurring: true,
    date: null,               // مثال عند التفعيل لاحقاً: "2024-05-14"
    enabled: false,
    priority: 80,
    unlockMode: "auto",
    themeOverride: "burgundy",
    message: "",
    imageUrl: null
  },
  {
    id: "first-meeting",
    title: "ذكرى أول لقاء",
    subtitle: "مناسبة خاصة — جاهزة لإضافة التاريخ الفعلي من قبلك.",
    type: "countup",
    recurring: true,
    date: null,               // مثال عند التفعيل لاحقاً: "2023-10-02"
    enabled: false,
    priority: 70,
    unlockMode: "auto",
    themeOverride: "ivory",
    message: "",
    imageUrl: null
  }
];

window.AyaEventsEngine = (function () {
  const OFFSET_MS = ((window.SITE_CONFIG && window.SITE_CONFIG.timezoneOffsetMinutes) || 180) * 60 * 1000;

  function getBaghdadParts(nowMs = Date.now()) {
    const shifted = new Date(nowMs + OFFSET_MS);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds()
    };
  }

  function baghdadUtcMs(y, m, d, h = 0, mi = 0, s = 0) {
    return Date.UTC(y, m - 1, d, h, mi, s, 0) - OFFSET_MS;
  }

  function parseEventDate(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [y, m, d] = dateStr.split("-").map(Number);
      return { hasYear: true, year: y, month: m, day: d };
    }
    if (/^\d{2}-\d{2}$/.test(dateStr)) {
      const [m, d] = dateStr.split("-").map(Number);
      return { hasYear: false, year: null, month: m, day: d };
    }
    return null;
  }

  function evaluateEvent(ev, nowMs = Date.now()) {
    const p = getBaghdadParts(nowMs);
    const parsed = parseEventDate(ev.date);
    if (!parsed || !ev.enabled) {
      return { ...ev, status: "unscheduled", isToday: false, daysDiff: null, yearsElapsed: null };
    }

    const isToday = p.month === parsed.month && p.day === parsed.day && (ev.recurring || !parsed.hasYear || p.year === parsed.year);

    if (ev.type === "countup" && parsed.hasYear) {
      const startMs = baghdadUtcMs(parsed.year, parsed.month, parsed.day);
      const elapsedDays = Math.floor((nowMs - startMs) / 86400000);
      const yearsElapsed = Math.max(0, p.year - parsed.year - (p.month < parsed.month || (p.month === parsed.month && p.day < parsed.day) ? 1 : 0));
      return { ...ev, status: elapsedDays >= 0 ? "active" : "upcoming", isToday, daysDiff: elapsedDays, yearsElapsed };
    }

    // countdown / annual recurrence
    let targetYear = parsed.hasYear && !ev.recurring ? parsed.year : p.year;
    if (ev.recurring && (p.month > parsed.month || (p.month === parsed.month && p.day > parsed.day))) {
      targetYear += 1;
    }
    const targetMs = baghdadUtcMs(targetYear, parsed.month, parsed.day);
    const daysRemaining = isToday ? 0 : Math.ceil((targetMs - nowMs) / 86400000);
    return {
      ...ev,
      status: daysRemaining < 0 ? "passed" : isToday ? "today" : "upcoming",
      isToday,
      daysDiff: daysRemaining,
      targetYear
    };
  }

  function getActiveEvents(nowMs = Date.now()) {
    const list = Array.isArray(window.SPECIAL_EVENTS) ? window.SPECIAL_EVENTS : [];
    return list
      .map((ev) => evaluateEvent(ev, nowMs))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }

  function getTopPriorityToday(nowMs = Date.now()) {
    const matches = getActiveEvents(nowMs).filter((ev) => ev.enabled && ev.isToday);
    return matches.length ? matches[0] : null;
  }

  return {
    getBaghdadParts,
    parseEventDate,
    evaluateEvent,
    getActiveEvents,
    getTopPriorityToday
  };
})();
