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
  let editingId = null;

  const el = {
    list: document.getElementById("avatars-list"),
    preview: document.getElementById("preview-avatar"),
    previewName: document.getElementById("preview-name"),
    form: document.getElementById("avatar-form"),
    name: document.getElementById("av-name"),
    hairStyle: document.getElementById("av-hair-style"),
    expression: document.getElementById("av-expression"),
    accessory: document.getElementById("av-accessory"),
    skin: document.getElementById("av-skin"),
    hairColor: document.getElementById("av-hair-color"),
    eyeColor: document.getElementById("av-eye-color"),
    outfitColor: document.getElementById("av-outfit-color"),
    accentColor: document.getElementById("av-accent-color"),
    newBtn: document.getElementById("new-avatar-btn"),
    deleteBtn: document.getElementById("delete-avatar-btn"),
    msg: document.getElementById("studio-msg")
  };

  function readForm() {
    return {
      id: editingId || undefined,
      name: el.name.value,
      hairStyle: el.hairStyle.value,
      expression: el.expression.value,
      accessory: el.accessory.value,
      skin: el.skin.value,
      hairColor: el.hairColor.value,
      eyeColor: el.eyeColor.value,
      outfitColor: el.outfitColor.value,
      accentColor: el.accentColor.value
    };
  }

  function fillForm(av) {
    editingId = av.id;
    el.name.value = av.name;
    el.hairStyle.value = av.hairStyle;
    el.expression.value = av.expression;
    el.accessory.value = av.accessory;
    el.skin.value = av.skin;
    el.hairColor.value = av.hairColor;
    el.eyeColor.value = av.eyeColor;
    el.outfitColor.value = av.outfitColor;
    el.accentColor.value = av.accentColor;
    el.deleteBtn.hidden = av.role === "default";
    updatePreview();
  }

  let use3D = true;
  let viewer3D = null;

  function updatePreview() {
    const clean = store.sanitizeAvatar(readForm());
    el.previewName.textContent = clean.name;
    if (use3D && window.AyaAvatar3D && window.AyaAvatar3D.hasWebGL()) {
      if (!viewer3D) {
        viewer3D = window.AyaAvatar3D.createViewer(el.preview, clean, { width: 180, height: 180 });
      } else {
        viewer3D.setAvatar(clean);
      }
    } else {
      if (viewer3D) {
        viewer3D.dispose();
        viewer3D = null;
      }
      el.preview.innerHTML = store.renderAvatarSvg(clean);
    }
  }

  const toggle3DBtn = document.getElementById("toggle-3d-btn");
  if (toggle3DBtn) {
    toggle3DBtn.addEventListener("click", () => {
      use3D = !use3D;
      toggle3DBtn.textContent = use3D ? "عرض 2D" : "عرض 3D";
      updatePreview();
    });
  }

  document.querySelectorAll(".anim-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (viewer3D) viewer3D.playAnimation(btn.getAttribute("data-anim"), 2.2);
    });
  });

  function renderList() {
    const state = store.load();
    const profile = store.getActiveProfile(state);
    el.list.textContent = "";

    state.avatars.forEach((av) => {
      const card = document.createElement("button");
      card.type = "button";
      const isSelected = av.id === profile.selectedAvatarId;
      card.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 10px;border-radius:16px;border:1px solid ${isSelected ? "var(--accent)" : "var(--surface-border)"};background:${isSelected ? "var(--accent-soft)" : "var(--bg-elevated)"};color:var(--ink);font-family:inherit;cursor:pointer;`;

      const circle = document.createElement("div");
      circle.className = "avatar-circle";
      circle.innerHTML = store.renderAvatarSvg(av);

      const label = document.createElement("strong");
      label.textContent = av.name;

      const sub = document.createElement("span");
      sub.style.cssText = "font-size:0.76rem;color:var(--ink-muted);";
      sub.textContent = isSelected ? "مختارة للّعب" : "اضغط للاختيار والتعديل";

      card.append(circle, label, sub);
      card.addEventListener("click", () => {
        store.selectAvatar(av.id);
        fillForm(av);
        renderList();
        el.msg.textContent = `تم اختيار الشخصية: ${av.name}`;
      });
      el.list.appendChild(card);
    });
  }

  [el.name, el.hairStyle, el.expression, el.accessory, el.skin, el.hairColor, el.eyeColor, el.outfitColor, el.accentColor]
    .forEach((ctrl) => ctrl.addEventListener("input", updatePreview));

  el.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const saved = store.upsertAvatar(readForm());
    store.selectAvatar(saved.id);
    editingId = saved.id;
    renderList();
    fillForm(saved);
    el.msg.textContent = `تم حفظ الشخصية «${saved.name}» محلياً بنجاح.`;
  });

  el.newBtn.addEventListener("click", () => {
    editingId = null;
    fillForm(store.sanitizeAvatar({
      id: "new-" + Date.now(),
      name: "شخصية جديدة",
      role: "custom",
      hairStyle: "wavy",
      expression: "happy",
      accessory: "star",
      skin: "#E5BA96",
      hairColor: "#2C2220",
      eyeColor: "#3D2B22",
      outfitColor: "#2C5E73",
      accentColor: "#D8B46C"
    }));
    editingId = null;
    el.deleteBtn.hidden = true;
    el.msg.textContent = "عدّل الشكل واضغط «حفظ التعديلات» لإضافة الشخصية الجديدة.";
  });

  el.deleteBtn.addEventListener("click", () => {
    if (!editingId) return;
    if (store.deleteAvatar(editingId)) {
      const state = store.load();
      const active = state.avatars.find((a) => a.id === store.getActiveProfile(state).selectedAvatarId) || state.avatars[0];
      fillForm(active);
      renderList();
      el.msg.textContent = "تم حذف الشخصية المخصّصة.";
    }
  });

  const initialState = store.load();
  const initialActive = initialState.avatars.find((a) => a.id === store.getActiveProfile(initialState).selectedAvatarId) || initialState.avatars[0];
  fillForm(initialActive);
  renderList();
})();
