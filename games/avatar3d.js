/**
 * =====================================================================
 *  محرك الشخصيات ثلاثية الأبعاد (3D Cartoon) — games/avatar3d.js
 * =====================================================================
 *  يعرض محمد وآية وأي شخصية مخصصة بنمط 3D Cartoon لطيف مع:
 *   - حركات تعبيرية: idle, hop, wave, climb, slide, celebrate, sad
 *   - معاينة دوّارة باللمس والفأرة
 *   - بديل تلقائي لـ SVG عند غياب WebGL أو Three.js
 * =====================================================================
 */
(function () {
  "use strict";

  function hasWebGL() {
    if (typeof THREE === "undefined") return false;
    try {
      const canvas = document.createElement("canvas");
      return !!(
        window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
      );
    } catch (_) {
      return false;
    }
  }

  function buildCharacterMesh(avatar) {
    const a = avatar || {};
    const group = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({
      color: a.skin || "#E2B48F",
      roughness: 0.65,
      metalness: 0.05
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: a.hairColor || "#261E1B",
      roughness: 0.75,
      metalness: 0.05
    });
    const outfitMat = new THREE.MeshStandardMaterial({
      color: a.outfitColor || "#1D3557",
      roughness: 0.6,
      metalness: 0.08
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: a.accentColor || "#D8B46C",
      roughness: 0.35,
      metalness: 0.45
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: a.eyeColor || "#2B1E18",
      roughness: 0.25
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.3 });

    // الجسم (Torso)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.72, 20), outfitMat);
    torso.position.y = 0.56;
    torso.castShadow = true;
    group.add(torso);

    // ياقة / حزام بلون الزينة
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.37, 0.1, 20), accentMat);
    belt.position.y = 0.34;
    group.add(belt);

    // الأرجل
    const legGeo = new THREE.CylinderGeometry(0.1, 0.09, 0.3, 14);
    const leftLeg = new THREE.Mesh(legGeo, outfitMat);
    leftLeg.position.set(-0.15, 0.15, 0);
    const rightLeg = new THREE.Mesh(legGeo, outfitMat);
    rightLeg.position.set(0.15, 0.15, 0);
    group.add(leftLeg, rightLeg);

    // الأذرع
    const armGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.5, 14);
    const leftArm = new THREE.Mesh(armGeo, outfitMat);
    leftArm.position.set(-0.42, 0.58, 0);
    leftArm.rotation.z = 0.22;
    const rightArm = new THREE.Mesh(armGeo, outfitMat);
    rightArm.position.set(0.42, 0.58, 0);
    rightArm.rotation.z = -0.22;
    group.add(leftArm, rightArm);

    // اليدين
    const handGeo = new THREE.SphereGeometry(0.085, 12, 12);
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.set(-0.48, 0.34, 0);
    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.set(0.48, 0.34, 0);
    group.add(leftHand, rightHand);

    // الرأس
    const headGroup = new THREE.Group();
    headGroup.position.y = 1.24;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 24), skinMat);
    head.castShadow = true;
    headGroup.add(head);

    // العيون
    const eyeGeo = new THREE.SphereGeometry(0.052, 12, 12);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.13, 0.04, 0.34);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.13, 0.04, 0.34);
    const shineGeo = new THREE.SphereGeometry(0.018, 8, 8);
    const leftShine = new THREE.Mesh(shineGeo, whiteMat);
    leftShine.position.set(-0.115, 0.06, 0.385);
    const rightShine = new THREE.Mesh(shineGeo, whiteMat);
    rightShine.position.set(0.145, 0.06, 0.385);
    headGroup.add(leftEye, rightEye, leftShine, rightShine);

    // الفم (ابتسامة لطيفة)
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.018, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: "#9B4D4D", roughness: 0.5 })
    );
    smile.position.set(0, -0.09, 0.345);
    smile.rotation.z = Math.PI;
    headGroup.add(smile);

    // الشعر / الحجاب
    const hairStyle = a.hairStyle || "short";
    if (hairStyle === "hijab") {
      const hijabWrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.415, 22, 22, 0, Math.PI * 2, 0, Math.PI * 0.72),
        hairMat
      );
      hijabWrap.rotation.x = -0.25;
      hijabWrap.position.y = 0.02;
      headGroup.add(hijabWrap);

      const hijabBack = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.45, 18), hairMat);
      hijabBack.position.set(0, -0.24, -0.06);
      headGroup.add(hijabBack);
    } else if (hairStyle === "long" || hairStyle === "curly") {
      const hairTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hairTop.rotation.x = -0.15;
      headGroup.add(hairTop);

      const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.48, 16), hairMat);
      hairBack.position.set(0, -0.22, -0.12);
      headGroup.add(hairBack);
    } else {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.395, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
        hairMat
      );
      hairCap.rotation.x = -0.2;
      hairCap.position.y = 0.03;
      headGroup.add(hairCap);
    }

    // الإكسسوارات
    if (a.accessory === "glasses") {
      const glassMat = new THREE.MeshStandardMaterial({ color: "#22252A", roughness: 0.3, metalness: 0.6 });
      const ringGeo = new THREE.TorusGeometry(0.085, 0.015, 8, 18);
      const lGlass = new THREE.Mesh(ringGeo, glassMat);
      lGlass.position.set(-0.13, 0.04, 0.38);
      const rGlass = new THREE.Mesh(ringGeo, glassMat);
      rGlass.position.set(0.13, 0.04, 0.38);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.018), glassMat);
      bridge.position.set(0, 0.04, 0.38);
      headGroup.add(lGlass, rGlass, bridge);
    } else if (a.accessory === "crown") {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.14, 6), accentMat);
      crown.position.set(0, 0.43, 0);
      headGroup.add(crown);
    }

    group.add(headGroup);

    group.userData.parts = {
      headGroup,
      leftArm,
      rightArm,
      leftHand,
      rightHand,
      torso
    };
    return group;
  }

  function applyPose(mesh, animName, t) {
    if (!mesh || !mesh.userData || !mesh.userData.parts) return;
    const { headGroup, leftArm, rightArm, leftHand, rightHand } = mesh.userData.parts;

    // إعادة تعيين افتراضية
    mesh.position.y = 0;
    mesh.rotation.z = 0;
    headGroup.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0.22);
    rightArm.rotation.set(0, 0, -0.22);
    leftHand.position.set(-0.48, 0.34, 0);
    rightHand.position.set(0.48, 0.34, 0);

    switch (animName) {
      case "hop":
        mesh.position.y = Math.abs(Math.sin(t * 6)) * 0.28;
        leftArm.rotation.z = 0.55;
        rightArm.rotation.z = -0.55;
        break;
      case "wave":
        rightArm.rotation.z = -2.3 + Math.sin(t * 9) * 0.35;
        rightHand.position.set(0.44, 0.85 + Math.sin(t * 9) * 0.06, 0.06);
        headGroup.rotation.z = Math.sin(t * 3) * 0.08;
        break;
      case "climb":
        mesh.position.y = Math.abs(Math.sin(t * 8)) * 0.18;
        leftArm.rotation.x = Math.sin(t * 8) * 0.7;
        rightArm.rotation.x = -Math.sin(t * 8) * 0.7;
        headGroup.rotation.x = -0.15;
        break;
      case "slide":
        mesh.rotation.z = Math.sin(t * 10) * 0.15;
        headGroup.rotation.x = 0.25;
        leftArm.rotation.z = 0.9;
        rightArm.rotation.z = -0.9;
        break;
      case "celebrate":
        mesh.position.y = Math.abs(Math.sin(t * 7)) * 0.35;
        leftArm.rotation.z = 2.4 + Math.sin(t * 10) * 0.25;
        rightArm.rotation.z = -2.4 - Math.sin(t * 10) * 0.25;
        leftHand.position.set(-0.42, 0.9, 0);
        rightHand.position.set(0.42, 0.9, 0);
        headGroup.rotation.y = Math.sin(t * 4) * 0.22;
        break;
      case "sad":
        headGroup.rotation.x = 0.32;
        leftArm.rotation.z = 0.12;
        rightArm.rotation.z = -0.12;
        mesh.position.y = -0.03;
        break;
      case "idle":
      default:
        mesh.position.y = Math.sin(t * 2.2) * 0.035;
        headGroup.rotation.y = Math.sin(t * 1.1) * 0.1;
        break;
    }
  }

  function createViewer(container, avatar, options) {
    const opts = options || {};
    const interactive = opts.interactive !== false;
    let currentAvatar = avatar;
    let currentAnim = opts.initialAnim || "idle";
    let animTimer = 0;
    let disposed = false;

    if (!hasWebGL()) {
      const renderFallback = () => {
        if (window.AyaStorage && typeof window.AyaStorage.renderAvatarSVG === "function") {
          container.innerHTML = window.AyaStorage.renderAvatarSVG(currentAvatar, opts.size || 160);
        } else {
          container.innerHTML = '<div style="padding:20px;text-align:center;">شخصية 2D</div>';
        }
      };
      renderFallback();
      return {
        isWebGL: () => false,
        setAvatar: (next) => {
          currentAvatar = next;
          renderFallback();
        },
        playAnimation: (name) => {
          currentAnim = name || "idle";
        },
        dispose: () => {
          disposed = true;
        }
      };
    }

    container.innerHTML = "";
    const width = container.clientWidth || opts.width || 240;
    const height = container.clientHeight || opts.height || 240;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.15, 3.1);
    camera.lookAt(0, 0.85, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 0.85);
    dirLight.position.set(2.5, 4, 3);
    scene.add(ambient, dirLight);

    // منصة دائرية ناعمة تحت الشخصية
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.82, 0.1, 28),
      new THREE.MeshStandardMaterial({ color: 0x263248, roughness: 0.7, transparent: true, opacity: 0.75 })
    );
    base.position.y = -0.05;
    scene.add(base);

    let charMesh = buildCharacterMesh(currentAvatar);
    scene.add(charMesh);

    let targetRotY = 0;
    let dragging = false;
    let lastX = 0;

    if (interactive) {
      const el = renderer.domElement;
      el.style.cursor = "grab";
      el.addEventListener("pointerdown", (e) => {
        dragging = true;
        lastX = e.clientX;
        el.style.cursor = "grabbing";
      });
      window.addEventListener("pointerup", () => {
        dragging = false;
        el.style.cursor = "grab";
      });
      window.addEventListener("pointermove", (e) => {
        if (!dragging || disposed) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        targetRotY += dx * 0.012;
      });
    }

    const clock = new THREE.Clock();
    let rafId = 0;

    function animate() {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = clock.getDelta();
      const elapsed = clock.getElapsedTime();

      if (animTimer > 0) {
        animTimer -= dt;
        if (animTimer <= 0) currentAnim = "idle";
      }

      charMesh.rotation.y += (targetRotY - charMesh.rotation.y) * 0.12;
      applyPose(charMesh, currentAnim, elapsed);
      renderer.render(scene, camera);
    }
    animate();

    return {
      isWebGL: () => true,
      setAvatar: (next) => {
        currentAvatar = next;
        scene.remove(charMesh);
        charMesh = buildCharacterMesh(currentAvatar);
        scene.add(charMesh);
      },
      playAnimation: (name, durationSec) => {
        currentAnim = name || "idle";
        animTimer = durationSec || (name === "idle" ? 0 : 2.2);
      },
      dispose: () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        renderer.dispose();
        if (renderer.domElement && renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
      }
    };
  }

  window.AyaAvatar3D = {
    hasWebGL,
    buildCharacterMesh,
    applyPose,
    createViewer
  };
})();
