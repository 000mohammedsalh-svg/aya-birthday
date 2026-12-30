/**
 * =====================================================================
 *  منطق لعبة السلم والثعبان 3D — games/snakes.js
 * =====================================================================
 */
(function () {
  "use strict";

  const { WORLDS, PLAY_MODES, PRESENTATION_STYLES, SURPRISE_CARDS, ARABIC_RIDDLES, STORY_SNIPPETS } =
    window.AyaSnakesData;

  const setupSection = document.getElementById("setupSection");
  const playSection = document.getElementById("playSection");
  const worldsGrid = document.getElementById("worldsGrid");
  const playModeSelect = document.getElementById("playModeSelect");
  const presentationSelect = document.getElementById("presentationSelect");
  const opponentSelect = document.getElementById("opponentSelect");
  const startGameBtn = document.getElementById("startGameBtn");
  const rollDiceBtn = document.getElementById("rollDiceBtn");
  const backToSetupBtn = document.getElementById("backToSetupBtn");
  const boardCanvasWrap = document.getElementById("boardCanvasWrap");
  const storyBar = document.getElementById("storyBar");
  const playersStatus = document.getElementById("playersStatus");
  const toggleSoundBtn = document.getElementById("toggleSoundBtn");
  const toggleChatBtn = document.getElementById("toggleChatBtn");
  const localChatDrawer = document.getElementById("localChatDrawer");
  const closeChatBtn = document.getElementById("closeChatBtn");
  const localChatLog = document.getElementById("localChatLog");
  const localChatForm = document.getElementById("localChatForm");
  const localChatInput = document.getElementById("localChatInput");
  const eventModal = document.getElementById("eventModal");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalOptions = document.getElementById("modalOptions");
  const modalCloseBtn = document.getElementById("modalCloseBtn");

  let selectedWorldId = "treasure";
  let soundEnabled = true;
  let audioCtx = null;

  let gameState = null;
  let renderer3D = null;
  let scene3D = null;
  let camera3D = null;
  let diceMesh = null;
  let playerMeshes = [];
  let snakeMeshes = [];
  let rafId = 0;

  function fairRoll() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return (buf[0] % 6) + 1;
    }
    return Math.floor(Math.random() * 6) + 1;
  }

  function playTone(freq, dur, type) {
    if (!soundEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  function tileToGrid(tile) {
    const idx = tile - 1;
    const row = Math.floor(idx / 10);
    const colInRow = idx % 10;
    const col = row % 2 === 0 ? colInRow : 9 - colInRow;
    return { row, col };
  }

  function tileToWorldPos(tile) {
    const { row, col } = tileToGrid(tile);
    return {
      x: (col - 4.5) * 1.15,
      z: (4.5 - row) * 1.15
    };
  }

  function initSetupUI() {
    const prefs = window.AyaStorage && window.AyaStorage.getSnakesPrefs
      ? window.AyaStorage.getSnakesPrefs()
      : { world: "treasure", playMode: "classic", presentation: "cinematic", soundEnabled: true };

    selectedWorldId = prefs.world || "treasure";
    soundEnabled = prefs.soundEnabled !== false;
    toggleSoundBtn.textContent = soundEnabled ? "🔊 الصوت: مفعّل" : "🔇 الصوت: صامت";

    worldsGrid.innerHTML = "";
    Object.values(WORLDS).forEach((w) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "world-card" + (w.id === selectedWorldId ? " active" : "");
      btn.innerHTML = `<div style="font-size:1.5rem">${w.icon}</div><strong>${w.name}</strong><p style="font-size:0.82rem;opacity:0.8;margin:4px 0 0">${w.desc}</p>`;
      btn.addEventListener("click", () => {
        selectedWorldId = w.id;
        document.querySelectorAll(".world-card").forEach((el) => el.classList.remove("active"));
        btn.classList.add("active");
      });
      worldsGrid.appendChild(btn);
    });

    playModeSelect.innerHTML = PLAY_MODES.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
    playModeSelect.value = prefs.playMode || "classic";

    presentationSelect.innerHTML = PRESENTATION_STYLES.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
    presentationSelect.value = prefs.presentation || "cinematic";
  }

  function createDottedDiceMesh() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.95, 0.95),
      new THREE.MeshStandardMaterial({ color: "#FFFDF7", roughness: 0.35 })
    );
    group.add(body);

    const pipGeo = new THREE.SphereGeometry(0.075, 10, 10);
    const pipMat = new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.4 });

    const addPip = (x, y, z) => {
      const p = new THREE.Mesh(pipGeo, pipMat);
      p.position.set(x, y, z);
      group.add(p);
    };

    // وجه 1 (أعلى +Y)
    addPip(0, 0.48, 0);
    // وجه 6 (أسفل -Y)
    [-0.22, 0.22].forEach((x) => [-0.24, 0, 0.24].forEach((z) => addPip(x, -0.48, z)));
    // وجه 2 (+Z)
    addPip(-0.2, 0.2, 0.48);
    addPip(0.2, -0.2, 0.48);
    // وجه 5 (-Z)
    addPip(0, 0, -0.48);
    [-0.22, 0.22].forEach((x) => [-0.22, 0.22].forEach((y) => addPip(x, y, -0.48)));
    // وجه 3 (+X)
    addPip(0.48, 0, 0);
    addPip(0.48, 0.22, 0.22);
    addPip(0.48, -0.22, -0.22);
    // وجه 4 (-X)
    [-0.22, 0.22].forEach((y) => [-0.22, 0.22].forEach((z) => addPip(-0.48, y, z)));

    return group;
  }

  function build3DBoard(world) {
    cleanup3D();
    boardCanvasWrap.innerHTML = "";
    const w = boardCanvasWrap.clientWidth || 720;
    const h = boardCanvasWrap.clientHeight || 480;

    scene3D = new THREE.Scene();
    scene3D.background = new THREE.Color(world.colors.sky);

    camera3D = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera3D.position.set(0, 11.5, 11.5);
    camera3D.lookAt(0, 0, 0);

    renderer3D = new THREE.WebGLRenderer({ antialias: true });
    renderer3D.setSize(w, h);
    renderer3D.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    boardCanvasWrap.appendChild(renderer3D.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    const dir = new THREE.DirectionalLight(0xfff4d6, 0.9);
    dir.position.set(6, 14, 8);
    scene3D.add(ambient, dir);

    // إطار اللوحة
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.4, 12.2),
      new THREE.MeshStandardMaterial({ color: world.colors.frame, roughness: 0.7 })
    );
    frame.position.y = -0.25;
    scene3D.add(frame);

    // 100 خانة
    const tileGeo = new THREE.BoxGeometry(1.08, 0.12, 1.08);
    const matA = new THREE.MeshStandardMaterial({ color: world.colors.boardA, roughness: 0.65 });
    const matB = new THREE.MeshStandardMaterial({ color: world.colors.boardB, roughness: 0.65 });

    for (let t = 1; t <= 100; t++) {
      const pos = tileToWorldPos(t);
      const tileMesh = new THREE.Mesh(tileGeo, t % 2 === 0 ? matA : matB);
      tileMesh.position.set(pos.x, 0, pos.z);
      scene3D.add(tileMesh);
    }

    // السلالم
    const ladderMat = new THREE.MeshStandardMaterial({ color: world.colors.ladder, roughness: 0.5 });
    Object.entries(world.ladders).forEach(([fromStr, to]) => {
      const p1 = tileToWorldPos(Number(fromStr));
      const p2 = tileToWorldPos(to);
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const len = Math.hypot(dx, dz);
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, len), ladderMat);
      ladder.position.set((p1.x + p2.x) / 2, 0.12, (p1.z + p2.z) / 2);
      ladder.rotation.y = Math.atan2(dx, dz);
      scene3D.add(ladder);
    });

    // الثعابين المتحركة
    snakeMeshes = [];
    const snakeMat = new THREE.MeshStandardMaterial({ color: world.colors.snake, roughness: 0.45 });
    Object.entries(world.snakes).forEach(([fromStr, to]) => {
      const p1 = tileToWorldPos(Number(fromStr));
      const p2 = tileToWorldPos(to);
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(p1.x, 0.18, p1.z),
        new THREE.Vector3((p1.x + p2.x) / 2 + 0.55, 0.55, (p1.z + p2.z) / 2),
        new THREE.Vector3(p2.x, 0.16, p2.z)
      );
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.11, 8, false), snakeMat);
      scene3D.add(tube);
      snakeMeshes.push(tube);
    });

    // النرد ثلاثي الأبعاد
    diceMesh = createDottedDiceMesh();
    diceMesh.position.set(6.4, 0.8, 4.8);
    scene3D.add(diceMesh);

    // شخصيات اللاعبين 3D
    playerMeshes = gameState.players.map((pl, idx) => {
      const m = window.AyaAvatar3D.buildCharacterMesh(pl.avatar);
      m.scale.setScalar(0.55);
      const p = tileToWorldPos(pl.pos);
      m.position.set(p.x + (idx === 0 ? -0.22 : 0.22), 0.08, p.z);
      scene3D.add(m);
      return m;
    });

    const clock = new THREE.Clock();
    function loop() {
      rafId = requestAnimationFrame(loop);
      const t = clock.getElapsedTime();
      snakeMeshes.forEach((s, i) => {
        s.position.y = Math.sin(t * 2.5 + i) * 0.04;
      });
      playerMeshes.forEach((m, i) => {
        if (m) window.AyaAvatar3D.applyPose(m, gameState.players[i].anim || "idle", t);
      });
      if (diceMesh && gameState.rolling) {
        diceMesh.rotation.x += 0.24;
        diceMesh.rotation.y += 0.31;
      }
      renderer3D.render(scene3D, camera3D);
    }
    loop();
  }

  function render2DFallback(world) {
    cleanup3D();
    boardCanvasWrap.innerHTML = "";
    const grid = document.createElement("div");
    grid.className = "fallback-2d-board";

    for (let r = 9; r >= 0; r--) {
      for (let c = 0; c < 10; c++) {
        const col = r % 2 === 0 ? c : 9 - c;
        const tileNum = r * 10 + col + 1;
        const cell = document.createElement("div");
        cell.className = "tile-2d";
        cell.style.background = tileNum % 2 === 0 ? world.colors.boardA : world.colors.boardB;
        let mark = "";
        if (world.ladders[tileNum]) mark = "🪜";
        if (world.snakes[tileNum]) mark = "🐍";
        cell.innerHTML = `<span>${tileNum}${mark}</span><div class="tokens-2d" id="t2d-${tileNum}"></div>`;
        grid.appendChild(cell);
      }
    }
    boardCanvasWrap.appendChild(grid);
    sync2DTokens();
  }

  function sync2DTokens() {
    document.querySelectorAll(".tokens-2d").forEach((el) => (el.innerHTML = ""));
    gameState.players.forEach((pl, idx) => {
      const box = document.getElementById("t2d-" + pl.pos);
      if (box) {
        const dot = document.createElement("span");
        dot.className = "token-dot";
        dot.style.background = idx === 0 ? "#2563eb" : "#db2777";
        box.appendChild(dot);
      }
    });
  }

  function cleanup3D() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (renderer3D) {
      renderer3D.dispose();
      renderer3D = null;
    }
  }

  function updateStatusBar() {
    playersStatus.innerHTML = gameState.players
      .map(
        (pl, i) =>
          `<span class="player-pill ${i === gameState.turn ? "active" : ""}">${pl.name}: خانة ${pl.pos}</span>`
      )
      .join("");
  }

  function syncPositions() {
    if (renderer3D) {
      gameState.players.forEach((pl, idx) => {
        const p = tileToWorldPos(pl.pos);
        if (playerMeshes[idx]) {
          playerMeshes[idx].position.x = p.x + (idx === 0 ? -0.22 : 0.22);
          playerMeshes[idx].position.z = p.z;
        }
      });
    } else {
      sync2DTokens();
    }
    updateStatusBar();
  }

  function showModal(title, body, options, onDone) {
    modalTitle.textContent = title;
    modalBody.textContent = body;
    modalOptions.innerHTML = "";
    if (options && options.length) {
      modalCloseBtn.classList.add("hidden");
      options.forEach((opt, idx) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-secondary";
        b.textContent = opt;
        b.addEventListener("click", () => {
          eventModal.classList.remove("open");
          onDone(idx);
        });
        modalOptions.appendChild(b);
      });
    } else {
      modalCloseBtn.classList.remove("hidden");
      modalCloseBtn.onclick = () => {
        eventModal.classList.remove("open");
        if (onDone) onDone();
      };
    }
    eventModal.classList.add("open");
  }

  function finishGame(winnerIdx) {
    gameState.finished = true;
    const winner = gameState.players[winnerIdx];
    winner.anim = "celebrate";
    playTone(587, 0.25, "triangle");
    setTimeout(() => playTone(784, 0.35, "triangle"), 180);

    if (window.AyaStorage && typeof window.AyaStorage.recordSnakesMatch === "function") {
      window.AyaStorage.recordSnakesMatch({
        won: winnerIdx === 0,
        world: gameState.world.id,
        playMode: gameState.playMode
      });
    }

    showModal("🎉 مبروك الفوز!", `وصل ${winner.name} إلى الخانة 100 في ${gameState.world.name}!`, null, () => {
      rollDiceBtn.disabled = true;
    });
  }

  function handleTurn() {
    if (!gameState || gameState.finished || gameState.rolling) return;
    gameState.rolling = true;
    rollDiceBtn.disabled = true;
    playTone(320, 0.12, "square");

    const roll = fairRoll();
    const pl = gameState.players[gameState.turn];

    setTimeout(() => {
      gameState.rolling = false;
      storyBar.textContent = `نتيجة نرد ${pl.name}: ${roll}`;

      let nextPos = pl.pos + roll;
      if (nextPos > 100) nextPos = pl.pos;
      pl.pos = nextPos;
      pl.anim = "hop";
      playTone(440, 0.1, "sine");
      syncPositions();

      const world = gameState.world;
      const afterSpecial = () => {
        pl.anim = "idle";
        if (pl.pos === 100) {
          finishGame(gameState.turn);
          return;
        }
        gameState.turn = (gameState.turn + 1) % gameState.players.length;
        updateStatusBar();

        const nextPlayer = gameState.players[gameState.turn];
        if (nextPlayer.isAI) {
          setTimeout(handleTurn, 750);
        } else {
          rollDiceBtn.disabled = false;
        }
      };

      if (world.ladders[pl.pos]) {
        const target = world.ladders[pl.pos];
        pl.pos = target;
        pl.anim = "climb";
        playTone(620, 0.22, "triangle");
        storyBar.textContent = `${pl.name} صعد سلماً إلى الخانة ${target}! 🪜`;
        syncPositions();
      } else if (world.snakes[pl.pos]) {
        const target = world.snakes[pl.pos];
        pl.pos = target;
        pl.anim = "slide";
        playTone(210, 0.25, "sawtooth");
        storyBar.textContent = `${pl.name} انزلق مع ثعبان إلى الخانة ${target} 🐍`;
        syncPositions();
      }

      if (gameState.playMode === "story" && pl.pos % 15 === 0 && pl.pos < 100 && !pl.isAI) {
        const card = SURPRISE_CARDS[Math.floor(Math.random() * SURPRISE_CARDS.length)];
        pl.pos = Math.max(1, Math.min(99, pl.pos + card.delta));
        syncPositions();
        showModal(`✨ ${card.title}`, card.text, null, afterSpecial);
        return;
      }

      if (gameState.playMode === "riddles" && pl.pos % 12 === 0 && pl.pos < 100 && !pl.isAI) {
        const riddle = ARABIC_RIDDLES[Math.floor(Math.random() * ARABIC_RIDDLES.length)];
        showModal("🧩 لغز عربي", riddle.q, riddle.options, (chosen) => {
          if (chosen === riddle.answer) {
            pl.pos = Math.min(99, pl.pos + 2);
            storyBar.textContent = "إجابة صحيحة! +2 خطوات إضافية 🌟";
            syncPositions();
          }
          afterSpecial();
        });
        return;
      }

      setTimeout(afterSpecial, 450);
    }, 500);
  }

  function startGame() {
    const world = WORLDS[selectedWorldId] || WORLDS.treasure;
    const playMode = playModeSelect.value;
    const presentation = presentationSelect.value;
    const vsAI = opponentSelect.value === "ai";

    if (window.AyaStorage && typeof window.AyaStorage.saveSnakesPrefs === "function") {
      window.AyaStorage.saveSnakesPrefs({
        world: world.id,
        playMode,
        presentation,
        soundEnabled
      });
    }

    const avatars = window.AyaStorage ? window.AyaStorage.getAvatars() : [];
    const p1Avatar = avatars[0] || { skin: "#E2B48F", outfitColor: "#1D3557" };
    const p2Avatar = avatars[1] || { skin: "#ECC6A8", outfitColor: "#7E3543", hairStyle: "hijab" };

    gameState = {
      world,
      playMode,
      presentation,
      turn: 0,
      rolling: false,
      finished: false,
      players: [
        { name: "محمد", pos: 1, isAI: false, anim: "idle", avatar: p1Avatar },
        { name: vsAI ? "آية (كمبيوتر)" : "آية", pos: 1, isAI: vsAI, anim: "idle", avatar: p2Avatar }
      ]
    };

    setupSection.classList.add("hidden");
    playSection.classList.remove("hidden");
    rollDiceBtn.disabled = false;
    storyBar.textContent = `${world.icon} ${world.name} — ${STORY_SNIPPETS[0]}`;

    if (window.AyaAvatar3D && window.AyaAvatar3D.hasWebGL()) {
      build3DBoard(world);
    } else {
      render2DFallback(world);
    }
    updateStatusBar();
  }

  startGameBtn.addEventListener("click", startGame);
  rollDiceBtn.addEventListener("click", handleTurn);
  backToSetupBtn.addEventListener("click", () => {
    cleanup3D();
    playSection.classList.add("hidden");
    setupSection.classList.remove("hidden");
  });

  toggleSoundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    toggleSoundBtn.textContent = soundEnabled ? "🔊 الصوت: مفعّل" : "🔇 الصوت: صامت";
  });

  toggleChatBtn.addEventListener("click", () => localChatDrawer.classList.toggle("open"));
  closeChatBtn.addEventListener("click", () => localChatDrawer.classList.remove("open"));
  localChatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const txt = localChatInput.value.trim();
    if (!txt) return;
    const item = document.createElement("div");
    item.textContent = "أنت: " + txt;
    localChatLog.appendChild(item);
    localChatLog.scrollTop = localChatLog.scrollHeight;
    localChatInput.value = "";
  });

  initSetupUI();
})();
