(function () {
  "use strict";

  const root = window.NSK = window.NSK || {};
  root.UI = root.UI || {};

  const MODEL_URL = "assets/ships/frigate-v31.glb?v=3";
  let active = null;
  let libraryPromise = null;

  function libraries() {
    if (!libraryPromise) {
      libraryPromise = Promise.all([
        import("three"),
        import("three/addons/loaders/GLTFLoader.js"),
        import("three/addons/controls/OrbitControls.js"),
        import("three/addons/postprocessing/EffectComposer.js"),
        import("three/addons/postprocessing/RenderPass.js"),
        import("three/addons/postprocessing/UnrealBloomPass.js"),
        import("three/addons/postprocessing/OutputPass.js"),
        import("three/addons/libs/meshopt_decoder.module.js"),
      ]).then(function (m) {
        return {
          THREE: m[0], GLTFLoader: m[1].GLTFLoader, OrbitControls: m[2].OrbitControls,
          EffectComposer: m[3].EffectComposer, RenderPass: m[4].RenderPass,
          UnrealBloomPass: m[5].UnrealBloomPass, OutputPass: m[6].OutputPass,
          MeshoptDecoder: m[7].MeshoptDecoder,
        };
      });
    }
    return libraryPromise;
  }

  function disposeTree(tree) {
    if (!tree) return;
    tree.traverse(function (obj) {
      if (obj.geometry) obj.geometry.dispose();
      if (!obj.material) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach(function (mat) {
        Object.keys(mat).forEach(function (key) {
          const value = mat[key];
          if (value && value.isTexture) value.dispose();
        });
        mat.dispose();
      });
    });
  }

  function close() {
    if (!active) return;
    const session = active;
    active = null;
    if (session.frame) cancelAnimationFrame(session.frame);
    if (session.resizeObserver) session.resizeObserver.disconnect();
    if (session.onResize) window.removeEventListener("resize", session.onResize);
    if (session.controls) session.controls.dispose();
    if (session.composer) session.composer.dispose();
    disposeTree(session.model);
    if (session.renderer) {
      session.renderer.dispose();
      session.renderer.forceContextLoss();
    }
    if (session.onKey) session.modal.removeEventListener("keydown", session.onKey);
    session.modal.remove();
    document.body.style.overflow = session.oldOverflow;
    if (session.returnFocus && session.returnFocus.isConnected) session.returnFocus.focus();
  }

  function open() {
    close();
    const modal = document.createElement("div");
    modal.className = "ship3d-mask";
    modal.innerHTML = '<section class="ship3d-dialog" role="dialog" aria-modal="true" aria-labelledby="ship3d-title" tabindex="-1">'
      + '<header class="ship3d-head"><div class="ship3d-titleblock"><span class="ship3d-kicker">VESSEL PROFILE / 3D ASSET</span>'
      + '<h2 id="ship3d-title">护卫舰 · V31 艉焰版</h2><p>拖拽旋转 · 滚轮缩放 · 可切换标准视角</p></div>'
      + '<button class="ship3d-close" type="button" aria-label="关闭 3D 预览">×</button></header>'
      + '<div class="ship3d-stage"><div class="ship3d-status" role="status" aria-live="polite">正在准备本地 3D 运行时…</div></div>'
      + '<footer class="ship3d-toolbar" aria-label="模型视角">'
      + '<button type="button" data-view="iso" aria-pressed="true">三分之四</button>'
      + '<button type="button" data-view="top" aria-pressed="false">俯视</button>'
      + '<button type="button" data-view="bottom" aria-pressed="false">仰视</button>'
      + '<button type="button" data-view="bow" aria-pressed="false">艏视</button>'
      + '<button type="button" data-view="rear" aria-pressed="false">艉视</button>'
      + '<button type="button" data-view="reset" aria-pressed="false">复位</button></footer></section>';

    const session = {
      modal: modal, stage: modal.querySelector(".ship3d-stage"), status: modal.querySelector(".ship3d-status"),
      returnFocus: document.activeElement, oldOverflow: document.body.style.overflow,
      frame: 0, renderer: null, composer: null, controls: null, model: null, resizeObserver: null,
    };
    active = session;
    document.body.appendChild(modal);
    document.body.style.overflow = "hidden";

    modal.querySelector(".ship3d-close").addEventListener("click", close);
    modal.addEventListener("click", function (event) { if (event.target === modal) close(); });
    session.onKey = function (event) {
      if (event.key === "Escape") { event.preventDefault(); close(); return; }
      if (event.key !== "Tab") return;
      const items = Array.from(modal.querySelectorAll("button:not([disabled])"));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    modal.addEventListener("keydown", session.onKey);
    modal.querySelector(".ship3d-close").focus();

    libraries().then(function (L) {
      if (active !== session) return;
      const THREE = L.THREE;
      const stage = session.stage;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      session.renderer = renderer;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setClearColor(0x080c13, 1);
      stage.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080c13);
      const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 2000);
      camera.up.set(0, 1, 0);
      const composer = new L.EffectComposer(renderer);
      session.composer = composer;
      composer.addPass(new L.RenderPass(scene, camera));
      composer.addPass(new L.UnrealBloomPass(new THREE.Vector2(1, 1), 0.48, 0.42, 0.82));
      composer.addPass(new L.OutputPass());

      scene.add(new THREE.HemisphereLight(0xb8d5ff, 0x252b35, 2.0));
      const key = new THREE.DirectionalLight(0xfff0d5, 3.2);
      key.position.set(-2, 5, -4); scene.add(key);
      const fill = new THREE.DirectionalLight(0x5bbcff, 1.3);
      fill.position.set(3, 2, 4); scene.add(fill);
      const under = new THREE.DirectionalLight(0x9acfff, 2.4);
      under.position.set(1, -5, 2); under.visible = false; scene.add(under);

      const controls = new L.OrbitControls(camera, renderer.domElement);
      session.controls = controls;
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.minDistance = 0.5;
      controls.maxDistance = 1000;

      let center = new THREE.Vector3();
      let distance = 36;
      function setView(view) {
        under.visible = view === "bottom";
        camera.up.set(0, 1, 0);
        let offset;
        if (view === "top") { camera.up.set(0, 0, -1); offset = new THREE.Vector3(0, distance, 0); }
        else if (view === "bottom") { camera.up.set(0, 0, 1); offset = new THREE.Vector3(0, -distance, 0); }
        else if (view === "bow") offset = new THREE.Vector3(0, 0, -distance);
        else if (view === "rear") offset = new THREE.Vector3(0, 0, distance);
        else offset = new THREE.Vector3(distance * 0.63, distance * 0.54, -distance * 0.56);
        camera.position.copy(center).add(offset);
        controls.target.copy(center);
        controls.update();
      }
      session.setView = setView;
      modal.querySelectorAll("[data-view]").forEach(function (button) {
        button.addEventListener("click", function () {
          const view = button.getAttribute("data-view");
          if (view === "reset") { controls.reset(); setView("iso"); }
          else setView(view);
          modal.querySelectorAll("[data-view]").forEach(function (item) {
            item.setAttribute("aria-pressed", String(item === button && view !== "reset"));
          });
        });
      });

      function resize() {
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        renderer.setSize(rect.width, rect.height, false);
        composer.setSize(rect.width, rect.height);
        camera.aspect = rect.width / rect.height;
        camera.updateProjectionMatrix();
      }
      if (window.ResizeObserver) {
        session.resizeObserver = new ResizeObserver(resize);
        session.resizeObserver.observe(stage);
      } else {
        session.onResize = resize;
        window.addEventListener("resize", resize);
      }
      resize();
      function animate() {
        if (active !== session) return;
        session.frame = requestAnimationFrame(animate);
        controls.update();
        composer.render();
      }
      animate();

      session.status.textContent = "正在读取护卫舰模型…";
      const loader = new L.GLTFLoader();
      loader.setMeshoptDecoder(L.MeshoptDecoder);
      loader.load(MODEL_URL, function (gltf) {
        if (active !== session) { disposeTree(gltf.scene); return; }
        const model = gltf.scene;
        session.model = model;
        scene.add(model);
        const bounds = new THREE.Box3().setFromObject(model);
        center.copy(bounds.getCenter(new THREE.Vector3()));
        const size = bounds.getSize(new THREE.Vector3());
        distance = Math.max(size.x, size.y, size.z) * 1.9;
        controls.minDistance = distance * 0.08;
        controls.maxDistance = distance * 12;
        setView("iso");
        modal.querySelector('[data-view="iso"]').setAttribute("aria-pressed", "true");
        session.status.textContent = "护卫舰 V31 已加载 · 尾焰 Bloom 已启用 · "
          + size.x.toFixed(2) + " × " + size.y.toFixed(2) + " × " + size.z.toFixed(2);
      }, function (xhr) {
        if (active === session && xhr.total) session.status.textContent = "读取 GLB " + Math.round(xhr.loaded / xhr.total * 100) + "%";
      }, function (error) {
        if (active !== session) return;
        session.status.classList.add("error");
        session.status.textContent = "模型加载失败：" + (error && error.message ? error.message : "请用本地 HTTP 服务打开游戏");
      });
    }).catch(function (error) {
      if (active !== session) return;
      session.status.classList.add("error");
      session.status.textContent = "3D 运行时加载失败：" + (error && error.message ? error.message : error);
    });
  }

  root.UI.ShipPreview = { open: open, close: close };
})();
