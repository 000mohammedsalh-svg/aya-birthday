(function () {
  "use strict";

  const ALLOWED_THEMES = new Set(["midnight", "ivory", "burgundy", "emerald", "daylight"]);
  const ALLOWED_FONTS = new Set(["amiri", "ruqaa", "cairo", "tajawal", "marhey"]);

  function applySavedSiteTheme() {
    try {
      const raw = localStorage.getItem("aya_bday_prefs_v1");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && ALLOWED_THEMES.has(p.theme)) document.documentElement.setAttribute("data-theme", p.theme);
      if (p && ALLOWED_FONTS.has(p.font)) document.documentElement.setAttribute("data-font", p.font);
    } catch {
      // تجاهل أخطاء التخزين الخاص
    }
  }

  function renderEvents() {
    const grid = document.getElementById("events-grid");
    if (!grid || !window.AyaEventsEngine) return;
    grid.textContent = "";

    const events = window.AyaEventsEngine.getActiveEvents();
    events.forEach((ev) => {
      const card = document.createElement("article");
      card.className = "event-card";
      if (ev.status === "unscheduled") card.classList.add("is-unscheduled");
      if (ev.isToday) card.classList.add("is-today");

      const meta = document.createElement("div");
      meta.className = "event-meta-row";

      const badge = document.createElement("span");
      badge.className = "event-badge";
      if (ev.status === "unscheduled") {
        badge.classList.add("is-muted");
        badge.textContent = "لم يُحدَّد التاريخ بعد";
      } else if (ev.isToday) {
        badge.textContent = "اليوم 🎉";
      } else if (ev.recurring) {
        badge.textContent = "سنوية متكررة";
      } else {
        badge.textContent = "تاريخ خاص";
      }

      const priority = document.createElement("span");
      priority.textContent = `الأولوية: ${ev.priority || 0}`;
      meta.append(badge, priority);

      const title = document.createElement("h2");
      title.className = "event-title";
      title.textContent = ev.title;

      const sub = document.createElement("p");
      sub.className = "event-subtitle";
      sub.textContent = ev.subtitle;

      const counter = document.createElement("div");
      counter.className = "event-counter";

      const num = document.createElement("span");
      num.className = "event-number";
      const lbl = document.createElement("span");
      lbl.className = "event-counter-label";

      if (ev.status === "unscheduled") {
        num.textContent = "—";
        lbl.textContent = ev.type === "countup" ? "عدّاد تصاعدي عند التفعيل" : "جاهزة للضبط";
      } else if (ev.isToday) {
        num.textContent = "0";
        lbl.textContent = "المناسبة قائمة اليوم";
      } else if (ev.type === "countup") {
        num.textContent = String(ev.daysDiff);
        lbl.textContent = `يوماً منذ المناسبة`;
      } else {
        num.textContent = String(ev.daysDiff);
        lbl.textContent = ev.daysDiff === 1 ? "يوم متبقٍ" : "يوماً متبقياً";
      }

      counter.append(num, lbl);
      card.append(meta, title, sub, counter);

      if (ev.id === "aya-birthday" && ev.enabled) {
        const link = document.createElement("a");
        link.href = "./";
        link.className = "nav-pill-link";
        link.style.alignSelf = "flex-start";
        link.style.border = "1px solid var(--surface-border)";
        link.textContent = "فتح العدّاد التفصيلي";
        card.appendChild(link);
      }

      grid.appendChild(card);
    });
  }

  applySavedSiteTheme();
  renderEvents();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
})();
