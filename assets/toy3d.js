/* Crunchy Squishy — 3D squishy toy engine (three.js).
   Satisfying squash-and-stretch + spring rebound + layered crunch sound. */
(function () {
  'use strict';
  if (!window.THREE) return;

  var TOYS = {
    dumpling: { shape: 'dumpling', body: 0xf5ecd6, pleat: 0xe0c294, base: 0xd8ab6c },
    soap: { shape: 'soap', body: 0xd2e5f4, pleat: 0xffffff, base: 0x000000 }
  };

  function createToy3D(container, type) {
    var cfg = TOYS[type];
    if (!cfg || !container) return null;
    container.innerHTML = '';
    container.classList.add('toy-stage-3d');

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    var canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'manipulation';
    canvas.style.cursor = 'pointer';
    container.appendChild(canvas);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0.35, 5.4);
    camera.lookAt(0, -0.1, 0);

    var hemi = new THREE.HemisphereLight(0xffffff, 0xeadfca, 0.95);
    scene.add(hemi);
    var key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(3, 5.5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 20;
    key.shadow.camera.left = -4; key.shadow.camera.right = 4;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0004;
    scene.add(key);

    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.ShadowMaterial({ opacity: 0.22 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.45;
    ground.receiveShadow = true;
    scene.add(ground);

    var built = buildToy(cfg);
    var root = built.root;
    var squishy = built.squishy;
    scene.add(root);

    var counterEl = document.querySelector('[data-count="' + type + '"]');
    var count = 0;
    var squash = 0, squashTarget = 0, vel = 0;
    var pressed = false, squeezed = false, downAt = 0;

    function bump() { count += 1; if (counterEl) counterEl.textContent = String(count); }
    function vibrate(ms) { if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

    var raycaster = new THREE.Raycaster();
    var pointer = new THREE.Vector2();

    function hitTest(e) {
      var r = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObject(root, true).length > 0;
    }

    function onDown(e) {
      if (!hitTest(e)) return;
      if (e.cancelable) e.preventDefault();
      CrunchyAudio.ensureCtx();
      pressed = true; squeezed = false; downAt = Date.now();
      squashTarget = 1;
      CrunchyAudio.squish();
    }
    function onMove(e) {
      if (!pressed) return;
      squashTarget = hitTest(e) ? 1 : 0.35;
    }
    function onUp(e) {
      if (!pressed) return;
      pressed = false;
      squashTarget = 0;
      var dur = Date.now() - downAt;
      if (dur < 260) {
        CrunchyAudio.tap();
      } else if (squeezed) {
        CrunchyAudio.pop();
      }
    }

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function resize() {
      var w = container.clientWidth || 220;
      var h = container.clientHeight || 260;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    var K = 130, DAMP = 10.5, dt = 0.016;
    function tick() {
      requestAnimationFrame(tick);

      var acc = K * (squashTarget - squash) - DAMP * vel;
      vel += acc * dt;
      squash += vel * dt;
      if (Math.abs(squash - squashTarget) < 0.0005 && Math.abs(vel) < 0.0005) { squash = squashTarget; vel = 0; }

      if (pressed && !squeezed && squash > 0.85) {
        squeezed = true;
        bump();
        CrunchyAudio.crunch();
        vibrate(35);
      }

      var s = squash;
      squishy.scale.set(1 + 0.30 * s, 1 - 0.40 * s, 1 + 0.30 * s);
      if (!pressed && s > 0.02) {
        squishy.rotation.z = Math.sin(performance.now() * 0.025) * 0.035 * s;
        squishy.rotation.x = Math.cos(performance.now() * 0.02) * 0.02 * s;
      }

      renderer.render(scene, camera);
    }
    tick();

    return {
      reset: function () { squash = 0; squashTarget = 0; vel = 0; },
      dispose: function () { container.innerHTML = ''; }
    };
  }

  function buildToy(cfg) {
    var root = new THREE.Group();
    var squishy = new THREE.Group();
    root.add(squishy);

    if (cfg.shape === 'dumpling') {
      var body = new THREE.Mesh(
        new THREE.SphereGeometry(1, 64, 64),
        new THREE.MeshPhysicalMaterial({ color: cfg.body, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.28 })
      );
      body.scale.set(1, 0.8, 1);
      body.castShadow = true; body.receiveShadow = true;
      squishy.add(body);

      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.99, 0.075, 24, 72),
        new THREE.MeshStandardMaterial({ color: cfg.pleat, roughness: 0.55 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.3;
      ring.scale.set(1, 1, 0.92);
      ring.castShadow = true;
      squishy.add(ring);

      var base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.0, 0.26, 48),
        new THREE.MeshStandardMaterial({ color: cfg.base, roughness: 0.7 })
      );
      base.position.y = -0.92;
      base.castShadow = true; base.receiveShadow = true;
      root.add(base);
    } else {
      var soap = new THREE.Mesh(
        new THREE.SphereGeometry(1, 64, 48),
        new THREE.MeshPhysicalMaterial({ color: cfg.body, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.18 })
      );
      soap.scale.set(1.55, 0.6, 0.85);
      soap.rotation.z = -0.12;
      soap.castShadow = true; soap.receiveShadow = true;
      squishy.add(soap);
    }

    return { root: root, squishy: squishy };
  }

  window.CrunchyToy3D = { create: createToy3D };
})();
