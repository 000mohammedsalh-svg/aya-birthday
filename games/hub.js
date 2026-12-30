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

  function updateOnlineBadge() {
    const dot = document.getElementById("conn-dot");
    const txt = document.getElementById("conn-text");
    const online = navigator.onLine;
    dot.classList.toggle("is-offline", !online);
    txt.textContent = online ? "متصل بالإنترنت" : "وضع دون إنترنت (Offline)";
  }

  function renderHub() {
    const store = window.AyaHubStorage;
    const state = store.load();
    const profile = store.getActiveProfile(state);
    const avatar = state.avatars.find((a) => a.id === profile.selectedAvatarId) || state.avatars[0];

    const avBox = document.getElementById("hub-avatar");
    avBox.innerHTML = store.renderAvatarSvg(avatar);
    document.getElementById("hub-avatar-name").textContent = `${avatar.name} · (${profile.name})`;

    const dStats = profile.stats.domino;
    document.getElementById("hub-stats-line").textContent =
      `مباريات الدومينو: ${dStats.played} · انتصارات: ${dStats.wins} · هزائم: ${dStats.losses} · أفضل سلسلة: ${dStats.bestStreak}`;

    document.getElementById("sync-text").textContent =
      state.outbox.length
        ? `بانتظار المزامنة لاحقاً: ${state.outbox.length} نتيجة محفوظة محلياً`
        : "الحفظ المحلي مفعّل ومحدّث";

    document.getElementById("achievements-count").textContent =
      `الإنجازات: ${profile.achievements.length} / ${store.ACHIEVEMENTS_CATALOG.length}`;

    const list = document.getElementById("recent-matches");
    list.textContent = "";
    if (!state.matchHistory.length) {
      const empty = document.createElement("p");
      empty.style.margin = "4px 0 0";
      empty.textContent = "لا توجد مباريات مسجلة بعد — ابدأ أول جولة دومينو الآن وسيُحفظ سجلك محلياً تلقائياً.";
      list.appendChild(empty);
      return;
    }

    state.matchHistory.slice(0, 8).forEach((m) => {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:10px 12px;border-radius:12px;border:1px solid var(--surface-border);background:var(--bg-elevated);";

      const left = document.createElement("span");
      const outMap = { win: "فوز", loss: "خسارة", draw: "تعادل" };
      const modeMap = { draw: "سحب", block: "إغلاق" };
      left.textContent = `الدومينو (${modeMap[m.mode] || m.mode} · ${m.playerCount} لاعبين) — ${outMap[m.outcome] || m.outcome} · ${m.scoreSummary}`;

      const right = document.createElement("span");
      right.style.cssText = "font-size:0.8rem;color:var(--ink-subtle);direction:ltr;";
      right.textContent = new Date(m.playedAt).toLocaleDateString("ar-IQ");

      row.append(left, right);
      list.appendChild(row);
    });
  }

  updateOnlineBadge();
  window.addEventListener("online", updateOnlineBadge);
  window.addEventListener("offline", updateOnlineBadge);
  renderHub();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("../sw.js").catch(() => {});
  }
})();
