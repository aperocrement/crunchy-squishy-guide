
      (function () {
        'use strict';
        var stage = document.getElementById('stage');
        var hint = document.getElementById('stageHint');

        /* If the 3D library failed to load, say so in the stage instead of
           leaving a dead page — the rest of the page stays readable. */
        function showStageFallback() {
          var fb = document.getElementById('stageFallback');
          if (fb) fb.classList.add('show');
          if (hint) hint.style.display = 'none';
        }
        if (!window.THREE) { showStageFallback(); return; }

        /* ================= state ================= */
        var state = {
          toy: 'dumpling',
          mode: 'air',            // 'air' | 'crisp'
          firmness: 0.60,         // 0..1 -> spring k 14..58
          persist: 0.70,          // 0..1 -> plastic dent decay
          gloss: 0.65,            // 0..1 -> clearcoat / env reflection
          sound: true,
          volume: 0.9,
          squishCount: 0,
          maxDepthSeen: 0
        };

        function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
        function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
        function hash1(n) { var s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); }

        /* ================= geometry builders (all original) ================= */
        function buildDumpling() {
          // gyoza: long crescent body, ends pinched shut and drooping, a
          // narrow gathered seam ridge along the top with folds leaning
          // alternately front/back, flat golden pan-fried bottom — a plump
          // sphere with ripples on top reads as a dough ball, not a dumpling
          var geo = new THREE.SphereGeometry(1, 110, 76);
          var pos = geo.attributes.position;
          var colors = new Float32Array(pos.count * 3);
          var v = new THREE.Vector3();
          for (var i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            var nx = clamp(v.x, -1, 1);
            var bow = 0.26 * (1 - nx * nx);                       // crescent sweep from above
            var x = v.x * 1.30;
            var y = v.y * 0.72;                                   // flatter belly than a bun
            var z = v.z * 0.50 + bow * (1 - Math.abs(v.y) * 0.30);
            var endT = sstep(0.55, 1.0, Math.abs(nx));            // pinched ends
            z *= 1 - 0.30 * endT;                                 // ends close up
            y -= endT * 0.15 * (1 - Math.abs(v.z) * 0.6);         // and droop down
            // seam: narrow gathered ridge along the top arc
            var topness = sstep(0.02, 0.42, v.y);
            var seamBand = (1 - sstep(0.09, 0.24, Math.abs(v.z))) * topness;
            var ph = v.x * 15.0 + 0.5;                            // ~6 hand-pinched folds
            var pleat = Math.sin(ph);
            var pinch = Math.sign(pleat) * Math.pow(Math.abs(pleat), 0.7);
            z += pinch * 0.105 * seamBand;                        // folds lean front/back alternately
            z *= 1 - 0.38 * seamBand * (1 - Math.abs(pinch));     // ridge pinched thin between folds
            y += (0.5 + 0.5 * Math.cos(ph)) * 0.06 * seamBand;    // scalloped ridge crest
            y += seamBand * 0.055;                                // ridge stands proud of the belly
            if (y < -0.44) y = -0.44 + (y + 0.44) * 0.26;         // flat base so it sits like a gyoza
            pos.setXYZ(i, x, y, z);
            // dough white; fold valleys shaded; bottom toasted golden
            var shade = 1 - 0.16 * seamBand * Math.max(0, -pleat) - 0.05 * seamBand - 0.02 * hash1(i * 1.7);
            var toast = (1 - sstep(-0.47, -0.20, y)) * 0.55;
            colors[i * 3]     = shade * (1 - toast) + 1.00 * toast;
            colors[i * 3 + 1] = shade * (1 - toast) + 0.80 * toast;
            colors[i * 3 + 2] = shade * (1 - toast) + 0.48 * toast;
          }
          geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          geo.computeVertexNormals();
          return geo;
        }

        function buildSoap() {
          // superellipsoid bar: squarish with rounded corners (low exponent),
          // stamped oval + ring pressed into the top, faint two-tone swirl
          var nu = 110, nv = 72, a = 0.98, b = 0.52, c = 0.68, e = 0.45;
          function spow(x) { return Math.sign(x) * Math.pow(Math.abs(x), e); }
          var positions = [], colors = [], indices = [];
          for (var j = 0; j <= nv; j++) {
            var phi = -Math.PI / 2 + Math.PI * j / nv;
            var cp = spow(Math.cos(phi)), sp = spow(Math.sin(phi));
            for (var i = 0; i <= nu; i++) {
              var th = 2 * Math.PI * i / nu;
              var x = a * cp * spow(Math.cos(th));
              var y = b * sp;
              var z = c * cp * spow(Math.sin(th));
              if (y > 0) { // stamp: center oval + surrounding ring groove
                var q = (x / 0.55) * (x / 0.55) + (z / 0.38) * (z / 0.38);
                var oval = Math.exp(-q);
                var ring = Math.exp(-Math.pow(Math.sqrt(q) - 1.35, 2) / 0.06);
                y -= (0.030 * oval + 0.016 * ring) * sstep(0.12, 0.45, y);
              }
              positions.push(x, y, z);
              var sw = 0.5 + 0.5 * Math.sin(x * 4.5 + z * 6.5 + y * 3.0); // marbled swirl
              var m = sw * 0.35;
              colors.push(1.0, 1.0 - 0.10 * m, 1.0 - 0.08 * m);
            }
          }
          for (var jj = 0; jj < nv; jj++) {
            for (var ii = 0; ii < nu; ii++) {
              var p0 = jj * (nu + 1) + ii, p1 = p0 + 1, p2 = p0 + nu + 1, p3 = p2 + 1;
              indices.push(p0, p2, p1, p1, p2, p3);
            }
          }
          var geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
          geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
          geo.setIndex(indices);
          geo.computeVertexNormals();
          return geo;
        }

        function buildSalmon() {
          // fillet slab: flat rounded plank, tail end narrower, diagonal
          // white fat bands (myomeres) baked in as vertex colors
          var nu = 110, nv = 64, a = 1.32, b = 0.37, c = 0.62, e = 0.55;
          function spow(x) { return Math.sign(x) * Math.pow(Math.abs(x), e); }
          var positions = [], colors = [], indices = [];
          // vertex colors are LINEAR space: [1,0.40,0.20] linear renders as
          // pale peach (≈ sRGB 1,0.66,0.48) — the "expired" look. These are
          // the linear values of the reference video's deep orange sRGB
          // #FF6A00 and a warm cream fat stripe, so the flesh stays deep
          // and saturated, never pale.
          var flesh = [1.0, 0.145, 0.015], cream = [1.0, 0.90, 0.76];
          for (var j = 0; j <= nv; j++) {
            var phi = -Math.PI / 2 + Math.PI * j / nv;
            var cp = spow(Math.cos(phi)), sp = spow(Math.sin(phi));
            for (var i = 0; i <= nu; i++) {
              var th = 2 * Math.PI * i / nu;
              var x = a * cp * spow(Math.cos(th));
              var y = b * sp;
              var z = c * cp * spow(Math.sin(th));
              var tail = sstep(0.55, 1.25, -x);   // narrow tail end
              z *= 1 - 0.38 * tail;
              y *= 1 - 0.22 * tail;
              positions.push(x, y, z);
              // fat stripes: THIN WAVY lines (myomeres), not broad bands.
              // They live in the vertex colors of the welded render mesh,
              // so when the tet cage folds, the stripes stretch and bend
              // with the surface — they are not a fixed UV texture.
              var band = Math.sin((x * 1.02 + z * 0.50) * 9.0 + Math.sin(z * 3.2 + x * 0.9) * 1.15 + Math.sin(x * 2.3) * 0.4);
              var s = sstep(0.88, 0.97, band) * 0.96;
              var belly = y < 0 ? 0.94 : 1.0;
              colors.push((flesh[0] + (cream[0] - flesh[0]) * s) * belly,
                          (flesh[1] + (cream[1] - flesh[1]) * s) * belly,
                          (flesh[2] + (cream[2] - flesh[2]) * s) * belly);
            }
          }
          for (var jj = 0; jj < nv; jj++) {
            for (var ii = 0; ii < nu; ii++) {
              var p0 = jj * (nu + 1) + ii, p1 = p0 + 1, p2 = p0 + nu + 1, p3 = p2 + 1;
              indices.push(p0, p2, p1, p1, p2, p3);
            }
          }
          var geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
          geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
          geo.setIndex(indices);
          geo.computeVertexNormals();
          return geo;
        }

        var TOYS = {
          dumpling: { build: buildDumpling, scale: [0.94, 0.95, 1.0], color: 0xf8ecd6, attenuation: 0xf2cf9e, attDist: 2.2, roughness: 0.38, transmission: 0.55, thickness: 1.2, core: [1.0, 0.79, 0.47], oozeMul: 1.0 }, // core deepened from (1,.88,.64): against pale dough the old tint was invisible when it bulged through cracks
          soap:     { build: buildSoap,     scale: [1.0, 1.0, 1.0],   color: 0xaecde8, attenuation: 0x93bcdd, attDist: 2.2, roughness: 0.30, transmission: 0.48, thickness: 1.2, core: [1.0, 1.0, 1.0], oozeMul: 1.0 },
          // salmon: transmission cut 0.85 -> 0.50 and attenuation deepened +
          // shortened, so light stops washing the flesh out to pale peach;
          // ooze nearly off (a fish fillet has no soft core to bulge out,
          // and the ooze lift was part of why pressing it looked like swelling)
          salmon:   { build: buildSalmon,   scale: [1.0, 1.0, 1.0],   color: 0xffa75e, attenuation: 0xff5a26, attDist: 0.65, roughness: 0.20, transmission: 0.28, thickness: 1.1, core: [1.0, 0.38, 0.20], oozeMul: 0.3 }
        };

        /* ================= three setup ================= */
        var renderer;
        try {
          renderer = new THREE.WebGLRenderer({ antialias: true });
        } catch (e) { showStageFallback(); return; }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        stage.appendChild(renderer.domElement);

        /* Software rasterizers (SwiftShader / llvmpipe — capture machines
           and very old devices) need seconds per frame for the transmission
           pass and would wedge the main thread. On those, degrade honestly:
           clearcoat material instead of transmission, DPR 1, no shadow
           maps, no PMREM bake. Real GPUs get the full jelly look. */
        var softwareGL = false;
        try {
          var glCtx = renderer.getContext();
          var dbgExt = glCtx.getExtension('WEBGL_debug_renderer_info');
          var rname = dbgExt ? String(glCtx.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : '';
          if (/swiftshader|llvmpipe|software renderer/i.test(rname)) softwareGL = true;
        } catch (e) {}
        if (softwareGL) {
          renderer.setPixelRatio(1);
          renderer.shadowMap.enabled = false;
        }

        var scene = new THREE.Scene();

        /* Background: warm gradient matching the stage CSS vars, so the
           transmission pass refracts the room color, not black. */
        function makeBgTexture() {
          var cs = getComputedStyle(document.documentElement);
          var a = cs.getPropertyValue('--stage-a').trim() || '#ffe9d2';
          var b = cs.getPropertyValue('--stage-b').trim() || '#ffd9c2';
          var cv = document.createElement('canvas'); cv.width = 32; cv.height = 512;
          var ctx = cv.getContext('2d');
          var g = ctx.createLinearGradient(0, 0, 0, 512);
          g.addColorStop(0, a); g.addColorStop(1, b);
          ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 512);
          var tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace;
          return tex;
        }
        scene.background = makeBgTexture();
        if (window.matchMedia) {
          var mq = window.matchMedia('(prefers-color-scheme: dark)');
          if (mq.addEventListener) mq.addEventListener('change', function () { scene.background = makeBgTexture(); });
        }

        var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
        camera.position.set(0, 0.55, 4.7);
        camera.lookAt(0, -0.05, 0);

        /* Environment: PMREM RoomEnvironment + custom HDR window panes
           (color values > 1) — this is what draws the long soft highlight
           streaks across the jelly. Deferred until after the first frames:
           PMREM baking is heavy on low-end CPUs and must not block page
           load; scene.environment is picked up automatically once set. */
        function initEnvironment() {
          if (softwareGL) return; // lights carry the scene on software GL
          try {
            var envScene = null;
            try { envScene = new THREE.RoomEnvironment(); } catch (e1) { envScene = null; }
            if (!envScene) {
              envScene = new THREE.Scene();
              var room = new THREE.Mesh(
                new THREE.BoxGeometry(24, 24, 24),
                new THREE.MeshBasicMaterial({ side: THREE.BackSide })
              );
              room.material.color.setRGB(0.42, 0.38, 0.34);
              envScene.add(room);
            }
            function addPane(w, h, rgb, px, py, pz) {
              var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial());
              m.material.color.setRGB(rgb[0], rgb[1], rgb[2]);
              m.position.set(px, py, pz);
              m.lookAt(0, 0, 0);
              envScene.add(m);
            }
            // window grid on the left
            for (var pr = 0; pr < 2; pr++) for (var pc = 0; pc < 3; pc++) {
              addPane(1.5, 2.1, [12, 11, 10], -4.6, 1.9 - pr * 2.7, -2.6 + pc * 2.6);
            }
            addPane(4.5, 3.0, [6, 5, 4.5], 3.8, 2.6, -4.4);   // rim pane behind-right
            addPane(5.0, 3.4, [7, 6.8, 6.2], 0, 4.6, 0.6);    // soft top light
            var pmrem = new THREE.PMREMGenerator(renderer);
            scene.environment = pmrem.fromScene(envScene, 0.04).texture;
            pmrem.dispose();
          } catch (e2) { /* lights below still carry the scene */ }
        }

        /* Key light with soft shadow + gentle warm fill */
        var key = new THREE.DirectionalLight(0xfff2df, 2.6);
        key.position.set(2.5, 4.5, 2.5);
        key.castShadow = !softwareGL;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.camera.left = -2.4; key.shadow.camera.right = 2.4;
        key.shadow.camera.top = 2.4; key.shadow.camera.bottom = -2.4;
        key.shadow.camera.near = 1; key.shadow.camera.far = 12;
        key.shadow.camera.updateProjectionMatrix();
        key.shadow.radius = 4;
        key.shadow.bias = -0.0003;
        key.shadow.normalBias = 0.03;
        scene.add(key);
        scene.add(new THREE.HemisphereLight(0xfff4e2, 0x8a5f43, 0.5));

        var group = new THREE.Group();
        scene.add(group);

        /* Contact shadow catcher */
        var floor = new THREE.Mesh(
          new THREE.CircleGeometry(3.4, 40),
          new THREE.ShadowMaterial({ opacity: 0.16 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.98;
        floor.receiveShadow = true;
        scene.add(floor);

        /* ---- shell flakes (crisp mode) ----
           Calibrated against real wax-cracking videos: the wax shell
           cracks IN PLACE first — plates stay attached and gap open along
           the cracks (vertex loop, body.region/crack). Only then do a few
           flakes come away at crack edges. Three sizes were rejected by
           the user in turn: whole sheets peeling off (tissue paper),
           a blizzard of snowflakes, and 0.06–0.11 rad crumbs that read
           as dandruff on a phone screen. So flakes are now clearly
           visible thin pieces, ~0.20–0.34 rad across with torn jittered
           edges, and their motion is a PEEL, not a burst: the flake
           hinges up off the shell, curls over, drops, and the fallen
           pieces gather into one small pile on the floor. */
        var shardGeos = [];
        (function makeShardGeos() {
          var tv = new THREE.Vector3();
          for (var v = 0; v < 6; v++) {
            var R = 0.95 + (v % 3) * 0.12;
            var g = new THREE.SphereGeometry(R, 5, 4, v * 0.9, 0.20 + (v % 3) * 0.05 + hash1(v * 3.3) * 0.05, 0.55, 0.18 + ((v + 1) % 3) * 0.05 + hash1(v * 5.1) * 0.05);
            var pp = g.attributes.position;
            for (var i = 0; i < pp.count; i++) {
              tv.fromBufferAttribute(pp, i);
              tv.x += (hash1(i * 3.1 + v * 7.0) - 0.5) * 0.055;
              tv.y += (hash1(i * 5.7 + v * 7.0) - 0.5) * 0.055;
              tv.z += (hash1(i * 9.3 + v * 7.0) - 0.5) * 0.055;
              pp.setXYZ(i, tv.x, tv.y, tv.z);
            }
            var cen = new THREE.Vector3();
            for (var i2 = 0; i2 < pp.count; i2++) { tv.fromBufferAttribute(pp, i2); cen.add(tv); }
            cen.divideScalar(pp.count);
            var nrmC = cen.clone().normalize();
            g.translate(-cen.x, -cen.y, -cen.z);
            g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(nrmC, new THREE.Vector3(0, 0, 1)));
            g.computeVertexNormals();
            shardGeos.push(g);
          }
        })();
        var SHARD_N = 72;
        var shards = [];
        for (var si = 0; si < SHARD_N; si++) {
          var sm = new THREE.Mesh(
            shardGeos[si % shardGeos.length],
            new THREE.MeshStandardMaterial({ color: 0xfdf3df, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, flatShading: true, transparent: true, emissive: 0x2a1e10 }) // faint warm emissive: a flake turned away from the key light read as a dark splinter in the v10 probe shot
          );
          sm.visible = false;
          scene.add(sm);
          shards.push({
            mesh: sm, active: false, phase: 0, t: 0, life: 0,
            vel: new THREE.Vector3(), angVel: new THREE.Vector3(),
            nrm: new THREE.Vector3(0, 0, 1), basePos: new THREE.Vector3(), baseQ: new THREE.Quaternion(),
            hinge: new THREE.Vector3(1, 0, 0), peelT: 0, peelDur: 0.6, peelDir: 1,
            pileOff: new THREE.Vector3(), landed: false
          });
        }
        var shardCursor = 0;
        var pileCount = 0; // fallen flakes gather into one small pile
        var _sv = new THREE.Vector3(), _sq = new THREE.Quaternion(), _sx = new THREE.Vector3(1, 0, 0), _sz = new THREE.Vector3(0, 0, 1);
        function spawnShards(worldPoint, localPoint, n) {
          var nrmW = _sv.copy(localPoint).normalize().applyQuaternion(group.quaternion).clone();
          for (var i = 0; i < n; i++) {
            var s = shards[shardCursor]; shardCursor = (shardCursor + 1) % SHARD_N;
            s.active = true; s.phase = 0; s.t = 0; s.life = 3.0 + Math.random() * 0.8;
            s.peelT = 0; s.peelDur = 0.45 + Math.random() * 0.30; s.landed = false;
            s.nrm.copy(nrmW);
            // tangent direction across the cracked face
            var tx = Math.random() - 0.5, ty = Math.random() - 0.5, tz = Math.random() - 0.5;
            var tan = new THREE.Vector3(tx, ty, tz).cross(nrmW);
            if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0); else tan.normalize();
            // hinge axis: the flake stays attached along one torn edge
            // and flips up around it — a peel, never a burst
            s.hinge.copy(tan);
            s.peelDir = Math.random() < 0.5 ? 1 : -1;
            s.basePos.copy(worldPoint).addScaledVector(tan, (Math.random() - 0.5) * 0.30).addScaledVector(nrmW, 0.02);
            s.mesh.position.copy(s.basePos);
            s.baseQ.setFromUnitVectors(_sz, nrmW);
            s.mesh.quaternion.copy(s.baseQ);
            s.mesh.rotateZ(Math.random() * Math.PI * 2);
            s.baseQ.copy(s.mesh.quaternion);
            var sc = 0.9 + Math.random() * 0.45;
            s.mesh.scale.set(sc, sc, sc * 0.22); // squashed along the normal: visibly thin
            s.mesh.material.opacity = 1;
            s.mesh.visible = true;
            // pile target: one small heap on the floor in front of the toy
            var pa = Math.random() * Math.PI * 2, pr = Math.random() * 0.20;
            s.pileOff.set(Math.cos(pa) * pr, 0, Math.sin(pa) * pr * 0.7);
            s.vel.set(0, 0, 0);
            s.angVel.set(0, 0, 0);
          }
        }

        /* ================= softbody: per-vertex spring =================
           base : rest position per vertex (geometry space)
           nrm  : rest normal per vertex
           off  : elastic offset vector, integrated with velocity
           vel  : offset velocity — acc = -k*off - c*vel
           plastic : persistent dent depth along -normal, decays slowly */
        var mesh = null, curMat = null, curGeo = null;
        var body = null;
        var oozeMul = 1; // per-toy soft-core ooze strength (salmon: nearly off)
        var squash = 0, squashVel = 0;
        var pressDepthNow = 0; // 0..~0.6 world-ish dent depth
        var crackOpen = 0; // crisp mode: 0..~1.2 how far the fractured shell plates have gaped open

        function initBody(geo) {
          var pos = geo.attributes.position, nor = geo.attributes.normal;
          body = {
            count: pos.count,
            base: new Float32Array(pos.array),
            nrm: new Float32Array(nor.array),
            off: new Float32Array(pos.count * 3),
            vel: new Float32Array(pos.count * 3),
            plastic: new Float32Array(pos.count),
            crack: new Float32Array(pos.count),   // crisp mode: fracture amount per vertex (on the crack lines)
            crackDir: new Float32Array(pos.count * 3), // crisp mode: tangent direction AWAY from the nearest crack line — vertices beside a line move apart along it, opening a real gap (v11: colour + normal lift alone read as scratches on pale dough)
            region: new Float32Array(pos.count),  // crisp mode: how deep inside the fractured plate area a vertex is
            ooze: new Float32Array(pos.count)     // crisp mode: soft core bulging through cracks
          };
        }

        function grabRadius() { return state.mode === 'crisp' ? 0.50 : 0.55; }

        /* ---- crisp mode: full-surface fracture + soft core ooze ----
           A press spawns 7 jagged crack lines radiating from the touch
           point (like the wax-cracking videos: the shell doesn't dent in
           one spot, it fractures across the whole pressed face). Cracked
           vertices whiten (wax stress-whitening) and the plates between
           the lines lift and gap open in the vertex loop; while you keep
           pressing, the soft core bulges out along the cracks (ooze) and
           takes on the core tint. */
        var baseColors = null, coreColor = [1, 1, 1];
        function refreshColors() {
          if (!curGeo || !baseColors || !body) return;
          var attr = curGeo.attributes.color;
          var arr = attr.array, cr = body.crack, oz = body.ooze, rg = body.region;
          for (var i = 0; i < body.count; i++) {
            // Wax stress-whitens: the plates go PALE. But on the pale
            // dough toy, whitening alone has ~zero contrast (probe
            // screenshot, v10: the crack read as a few dark scratches —
            // the only visible part was groove shading). So now the
            // groove itself carries a real shadow (it is a physically
            // opened gap as of v11, so the shading is depth, not a
            // drawn line) while the plates still whiten.
            var w = Math.min(1, cr[i] * 0.55 + rg[i] * 0.20);
            var shade = 1 - 0.30 * cr[i]; // shadow inside the opened groove
            var om = Math.min(1, oz[i]) * 0.55;
            arr[i * 3]     = (baseColors[i * 3] * (1 - w) + 1.00 * w) * shade * (1 - om) + coreColor[0] * om;
            arr[i * 3 + 1] = (baseColors[i * 3 + 1] * (1 - w) + 0.965 * w) * shade * (1 - om) + coreColor[1] * om;
            arr[i * 3 + 2] = (baseColors[i * 3 + 2] * (1 - w) + 0.885 * w) * shade * (1 - om) + coreColor[2] * om;
          }
          attr.needsUpdate = true;
        }
        function applyCrack(center, radius) {
          if (!body) return;
          var base = body.base, cr = body.crack, rgA = body.region;
          var samples = [center.x, center.y, center.z];
          var lines = 8;
          for (var L = 0; L < lines; L++) {
            var ang = (L / lines) * Math.PI * 2 + Math.random() * 0.6;
            var dx = Math.cos(ang), dy = (Math.random() - 0.5) * 0.9, dz = Math.sin(ang);
            var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= dl; dy /= dl; dz /= dl;
            var px = center.x, py = center.y, pz = center.z;
            var steps = 14;
            for (var s = 1; s <= steps; s++) {
              px += dx * (radius / steps); py += dy * (radius / steps); pz += dz * (radius / steps);
              dx += (Math.random() - 0.5) * 0.35; dy += (Math.random() - 0.5) * 0.35; dz += (Math.random() - 0.5) * 0.35;
              var nl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= nl; dy /= nl; dz /= nl;
              samples.push(px, py, pz);
            }
          }
          var lw = 0.085;
          for (var i = 0; i < body.count; i++) {
            var bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
            var dcx = bx - center.x, dcy = by - center.y, dcz = bz - center.z;
            var dc = Math.sqrt(dcx * dcx + dcy * dcy + dcz * dcz);
            if (dc > radius * 1.15) continue;
            var dmin = 1e9, qx = 0, qy = 0, qz = 0;
            for (var q = 0; q < samples.length; q += 3) {
              var ex = bx - samples[q], ey = by - samples[q + 1], ez = bz - samples[q + 2];
              var dd = ex * ex + ey * ey + ez * ez;
              if (dd < dmin) { dmin = dd; qx = samples[q]; qy = samples[q + 1]; qz = samples[q + 2]; }
            }
            dmin = Math.sqrt(dmin);
            var fade = 1 - dc / (radius * 1.15);
            var amt = 0;
            if (dmin < lw) amt = (1 - dmin / lw) * (0.62 + 0.50 * fade); // first press must already crack visibly — one application was too faint in the final probe shot
            if (dc < radius * 0.45) amt = Math.max(amt, 0.45 * (1 - dc / (radius * 0.45))); // crazed center, kept light so it whitens, not muddies
            if (amt > cr[i]) {
              cr[i] = Math.min(1, amt);
              // remember which way this vertex separates from the line:
              // vector from the nearest crack sample, flattened onto the
              // surface tangent plane. Both sides of a line get opposite
              // directions, so the groove physically opens in the loop.
              var gx2 = bx - qx, gy2 = by - qy, gz2 = bz - qz;
              var nnx = body.nrm[i * 3], nny = body.nrm[i * 3 + 1], nnz = body.nrm[i * 3 + 2];
              var nd = gx2 * nnx + gy2 * nny + gz2 * nnz;
              gx2 -= nd * nnx; gy2 -= nd * nny; gz2 -= nd * nnz;
              var gl = Math.sqrt(gx2 * gx2 + gy2 * gy2 + gz2 * gz2);
              if (gl > 1e-5) { body.crackDir[i * 3] = gx2 / gl; body.crackDir[i * 3 + 1] = gy2 / gl; body.crackDir[i * 3 + 2] = gz2 / gl; }
            }
            var rgAmt = (1 - dc / (radius * 1.15)) * 0.95; // plate area around the lines
            if (rgAmt > rgA[i]) rgA[i] = rgAmt;
          }
          refreshColors();
        }

        // velocity impulse at a local point; inward=true pushes toward center
        function impulseAt(lp, strength, radiusMul, inward, plasticBump) {
          if (!body) return;
          var r = grabRadius() * (radiusMul || 1);
          var r2 = r * r * 0.35;
          var base = body.base, nrm = body.nrm, vel = body.vel, pl = body.plastic;
          var sgn = inward ? -1 : 1;
          for (var i = 0; i < body.count; i++) {
            var dx = base[i * 3] - lp.x, dy = base[i * 3 + 1] - lp.y, dz = base[i * 3 + 2] - lp.z;
            var d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > r2 * 9) continue;
            var fall = Math.exp(-d2 / r2);
            if (fall < 0.01) continue;
            var s = strength * fall * sgn;
            vel[i * 3] += nrm[i * 3] * s;
            vel[i * 3 + 1] += nrm[i * 3 + 1] * s;
            vel[i * 3 + 2] += nrm[i * 3 + 2] * s;
            if (plasticBump) pl[i] = Math.min(1, pl[i] + fall * plasticBump);
          }
        }

        /* ================= salmon: XPBD tetrahedral soft body =================
           The salmon no longer uses the per-vertex spring above. It is a
           true volumetric soft body, rebuilt after the open-source
           Squishy Lab architecture (MIT — architecture only, this code is
           original): an SDF-generated tetrahedral cage (417 particles /
           1536 tets / 2228 edges, denser toward the middle) solved with
           XPBD distance + volume constraints at a fixed 120 Hz, and the
           high-res render surface welded onto the cage with barycentric
           coordinates, so the surface folds wherever the volume folds.
           Tuning follows the jelly recipe (ratios learned, no code
           copied): volume near-incompressible, shear soft, damping high,
           gravity light — plus viscoelastic anchors that creep while
           pressed and recover with tau ~1.2 s, which is what makes the
           rebound take seconds instead of snapping back. Numerically
           verified before shipping: press dents IN 0.26 (never swells),
           sides bulge +0.066, volume 98.6% under full press, recovery to
           10% residual in ~1.3 s with one small overshoot (0.023) and
           no jitter, drag-fold stable, rim height stdev 0.049 (real
           folds at cage resolution). */
        var tet = null;
        var tetWeldT = null, tetWeldW = null;
        var tetAcc = 0;
        var TET_H = 1 / 120;
        var tetAnchorP = null, tetNormal = null;
        var tetDrag = new THREE.Vector3();
        var tetPressT0 = 0;
        var tetGrabObj = null;
        var tetAuto = null;

        function tetMakeGrab(center, radius) {
          var list = [], ws = [];
          for (var i = 0; i < tet.N; i++) {
            var dx = tet.rest[i * 3] - center.x, dy = tet.rest[i * 3 + 1] - center.y, dz = tet.rest[i * 3 + 2] - center.z;
            var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d < radius) { list.push(i); ws.push(0.25 + 0.75 * (0.5 + 0.5 * Math.cos(Math.PI * d / radius))); }
          }
          return { list: list, w: new Float32Array(ws), desired: new Float32Array(list.length * 3) };
        }
        function tetFillDesired(grab, anchor, target) {
          var dx = target.x - anchor.x, dy = target.y - anchor.y, dz = target.z - anchor.z;
          for (var g = 0; g < grab.list.length; g++) {
            var ri = grab.list[g] * 3, w = grab.w[g];
            grab.desired[g * 3]     = tet.rest[ri]     + dx * w;
            grab.desired[g * 3 + 1] = tet.rest[ri + 1] + dy * w;
            grab.desired[g * 3 + 2] = tet.rest[ri + 2] + dz * w;
          }
        }
        function tetImpulse(center, dir, strength, radius) {
          if (!tet) return;
          tet.creepOn = true;
          for (var i = 0; i < tet.N; i++) {
            var dx = tet.rest[i * 3] - center.x, dy = tet.rest[i * 3 + 1] - center.y, dz = tet.rest[i * 3 + 2] - center.z;
            var d2 = dx * dx + dy * dy + dz * dz, rr = radius * radius;
            if (d2 > rr) continue;
            var f = Math.exp(-d2 / (rr * 0.35)) * strength;
            tet.vel[i * 3] += dir.x * f; tet.vel[i * 3 + 1] += dir.y * f; tet.vel[i * 3 + 2] += dir.z * f;
          }
        }
        function buildSalmonWeld(geo) {
          var posA = geo.attributes.position, cnt = posA.count;
          tetWeldT = new Int32Array(cnt * 4);
          tetWeldW = new Float32Array(cnt * 4);
          var rest = tet.rest, tets = tet.tets, M = tet.M;
          var CELL = 0.4, buckets = {}, cents = new Float32Array(M * 3);
          for (var m = 0; m < M; m++) {
            var cx = 0, cy = 0, cz = 0;
            for (var s = 0; s < 4; s++) { var pi = tets[m * 4 + s] * 3; cx += rest[pi]; cy += rest[pi + 1]; cz += rest[pi + 2]; }
            cx /= 4; cy /= 4; cz /= 4;
            cents[m * 3] = cx; cents[m * 3 + 1] = cy; cents[m * 3 + 2] = cz;
            var key = Math.floor(cx / CELL) + ',' + Math.floor(cy / CELL) + ',' + Math.floor(cz / CELL);
            (buckets[key] = buckets[key] || []).push(m);
          }
          function bary(px, py, pz, m, out) {
            var a = tets[m * 4] * 3, b = tets[m * 4 + 1] * 3, c = tets[m * 4 + 2] * 3, d = tets[m * 4 + 3] * 3;
            var v0x = rest[b] - rest[a], v0y = rest[b + 1] - rest[a + 1], v0z = rest[b + 2] - rest[a + 2];
            var v1x = rest[c] - rest[a], v1y = rest[c + 1] - rest[a + 1], v1z = rest[c + 2] - rest[a + 2];
            var v2x = rest[d] - rest[a], v2y = rest[d + 1] - rest[a + 1], v2z = rest[d + 2] - rest[a + 2];
            var det = v0x * (v1y * v2z - v1z * v2y) - v0y * (v1x * v2z - v1z * v2x) + v0z * (v1x * v2y - v1y * v2x);
            if (Math.abs(det) < 1e-12) return false;
            var qx = px - rest[a], qy = py - rest[a + 1], qz = pz - rest[a + 2];
            var u = (qx * (v1y * v2z - v1z * v2y) - qy * (v1x * v2z - v1z * v2x) + qz * (v1x * v2y - v1y * v2x)) / det;
            var v = (v0x * (qy * v2z - qz * v2y) - v0y * (qx * v2z - qz * v2x) + v0z * (qx * v2y - qy * v2x)) / det;
            var w = (v0x * (v1y * qz - v1z * qy) - v0y * (v1x * qz - v1z * qx) + v0z * (v1x * qy - v1y * qx)) / det;
            out[0] = 1 - u - v - w; out[1] = u; out[2] = v; out[3] = w;
            return true;
          }
          var bw = [0, 0, 0, 0];
          for (var vi = 0; vi < cnt; vi++) {
            var px = posA.getX(vi), py = posA.getY(vi), pz = posA.getZ(vi);
            var bx = Math.floor(px / CELL), by = Math.floor(py / CELL), bz = Math.floor(pz / CELL);
            var bestMin = -1e9, bestM = -1, best = null;
            for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) for (var oz = -1; oz <= 1; oz++) {
              var arr2 = buckets[(bx + ox) + ',' + (by + oy) + ',' + (bz + oz)];
              if (!arr2) continue;
              for (var ai = 0; ai < arr2.length; ai++) {
                var mm = arr2[ai];
                if (!bary(px, py, pz, mm, bw)) continue;
                var mn = Math.min(bw[0], bw[1], bw[2], bw[3]);
                if (mn > bestMin) { bestMin = mn; bestM = mm; best = bw.slice(); }
              }
            }
            if (bestM < 0 || bestMin < -0.30) { // rare straggler: wider fallback scan
              for (var m2 = 0; m2 < M; m2++) {
                if (!bary(px, py, pz, m2, bw)) continue;
                var mn2 = Math.min(bw[0], bw[1], bw[2], bw[3]);
                if (mn2 > bestMin) { bestMin = mn2; bestM = m2; best = bw.slice(); }
              }
            }
            if (bestM < 0) { bestM = 0; best = [1, 0, 0, 0]; }
            for (var s2 = 0; s2 < 4; s2++) { tetWeldT[vi * 4 + s2] = tets[bestM * 4 + s2]; tetWeldW[vi * 4 + s2] = best[s2]; }
          }
        }
        var _tetTarget = new THREE.Vector3();
        function stepSalmonTet(dt, arr, t) {
          tet.tauRec = 0.55 + state.persist * 0.9; // persist slider = how slow the rebound is
          if (dragDelta.lengthSq() > 0) { tetDrag.add(dragDelta); dragDelta.set(0, 0, 0); }
          var grab = null;
          var maxDepth = 0.36 - state.firmness * 0.12; // firmness slider = how deep a press can go
          var nowMs = performance.now();
          if (pressing && tetAnchorP && tetGrabObj) {
            // moving grab point: the thumb target ramps in along the
            // surface normal and follows the drag — a fold, not a
            // static radial dent
            var held = (nowMs - tetPressT0) / 1000;
            var dr = Math.min(1, held / 0.5);
            var depthNow = maxDepth * (1 - Math.pow(1 - dr, 3));
            _tetTarget.copy(tetAnchorP).addScaledVector(tetDrag, 0.8).addScaledVector(tetNormal, -depthNow);
            tetFillDesired(tetGrabObj, tetAnchorP, _tetTarget);
            grab = tetGrabObj;
          } else if (tetAuto) {
            var ph = (nowMs - tetAuto.t0) / (tetAuto.until - tetAuto.t0);
            if (ph >= 1) tetAuto = null;
            else {
              var depthA = maxDepth * Math.sin(Math.PI * ph);
              _tetTarget.copy(tetAuto.center).addScaledVector(tetAuto.normal, -depthA);
              tetFillDesired(tetAuto.grab, tetAuto.center, _tetTarget);
              grab = tetAuto.grab;
            }
          }
          tetAcc = Math.min(tetAcc + dt, TET_H * 4);
          while (tetAcc >= TET_H) { tetStep(tet, TET_H, grab); tetAcc -= TET_H; }
          // weld the render surface onto the cage (+ idle breathing + pinch)
          var pos = tet.pos, base = body.base, nrm = body.nrm;
          var pp = 1 / Math.sqrt(pinch.s);
          var ax = pinch.axis.x, ay = pinch.axis.y, az = pinch.axis.z;
          var curMax = 0;
          for (var i = 0; i < body.count; i++) {
            var ix = i * 3, iy = ix + 1, iz = ix + 2;
            var t0 = tetWeldT[i * 4] * 3, t1 = tetWeldT[i * 4 + 1] * 3, t2 = tetWeldT[i * 4 + 2] * 3, t3 = tetWeldT[i * 4 + 3] * 3;
            var w0 = tetWeldW[i * 4], w1 = tetWeldW[i * 4 + 1], w2 = tetWeldW[i * 4 + 2], w3 = tetWeldW[i * 4 + 3];
            var px = w0 * pos[t0] + w1 * pos[t1] + w2 * pos[t2] + w3 * pos[t3];
            var py = w0 * pos[t0 + 1] + w1 * pos[t1 + 1] + w2 * pos[t2 + 1] + w3 * pos[t3 + 1];
            var pz = w0 * pos[t0 + 2] + w1 * pos[t1 + 2] + w2 * pos[t2 + 2] + w3 * pos[t3 + 2];
            px += Math.sin(t * 2.2 + base[iy] * 3.0) * 0.007;
            pz += Math.cos(t * 1.9 + base[iy] * 2.6) * 0.006;
            if (pinch.s !== 1) {
              var dpar = px * ax + py * ay + pz * az;
              px = ax * dpar * pinch.s + (px - ax * dpar) * pp;
              py = ay * dpar * pinch.s + (py - ay * dpar) * pp;
              pz = az * dpar * pinch.s + (pz - az * dpar) * pp;
            }
            var inw = -((px - base[ix]) * nrm[ix] + (py - base[iy]) * nrm[iy] + (pz - base[iz]) * nrm[iz]);
            if (inw > curMax) curMax = inw;
            arr[ix] = px; arr[iy] = py; arr[iz] = pz;
          }
          return curMax;
        }

        /* Salmon slab SDF: thick rounded fillet, tail (-x) narrower + thinner.
           Matches the render geometry proportions (half extents 1.32 x 0.37 x 0.62). */
        function salmonSDF(x, y, z) {
          var t = sstep(0.55, 1.30, -x);
          var by = 0.37 * (1 - 0.22 * t), bz = 0.62 * (1 - 0.38 * t), bx = 1.32;
          var r = 0.24;
          var qx = Math.abs(x) - (bx - r), qy = Math.abs(y) - (by - r), qz = Math.abs(z) - (bz - r);
          var ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0);
          return Math.sqrt(ax * ax + ay * ay + az * az) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - r;
        }

        /* Cage: structured grid (denser toward the middle via power-mapped axes),
           nodes kept where SDF <= margin (cage slightly larger than the render
           surface so every surface vertex embeds inside a tet), Kuhn 6-tet split
           per fully-populated cell. */
        function buildSalmonCage() {
          var NX = 13, NY = 5, NZ = 7, i, j, k;
          var xs = [], ys = [], zs = [];
          for (i = 0; i < NX; i++) { var u = -1 + 2 * i / (NX - 1); xs.push(1.42 * Math.sign(u) * Math.pow(Math.abs(u), 1.35)); }
          for (j = 0; j < NY; j++) { ys.push(-0.46 + 0.92 * j / (NY - 1)); }
          for (k = 0; k < NZ; k++) { var w = -1 + 2 * k / (NZ - 1); zs.push(0.72 * Math.sign(w) * Math.pow(Math.abs(w), 1.2)); }
          var idOf = {}, rest = [];
          for (i = 0; i < NX; i++) for (j = 0; j < NY; j++) for (k = 0; k < NZ; k++) {
            if (salmonSDF(xs[i], ys[j], zs[k]) <= 0.26) {
              idOf[i + ',' + j + ',' + k] = rest.length / 3;
              rest.push(xs[i], ys[j], zs[k]);
            }
          }
          var N = rest.length / 3;
          function cid(i, j, k) { var v = idOf[i + ',' + j + ',' + k]; return v === undefined ? -1 : v; }
          // Kuhn triangulation: chains from corner 000 to 111
          var CHAINS = [
            [[0,0,0],[1,0,0],[1,1,0],[1,1,1]],
            [[0,0,0],[1,0,0],[1,0,1],[1,1,1]],
            [[0,0,0],[0,1,0],[1,1,0],[1,1,1]],
            [[0,0,0],[0,1,0],[0,1,1],[1,1,1]],
            [[0,0,0],[0,0,1],[1,0,1],[1,1,1]],
            [[0,0,0],[0,0,1],[0,1,1],[1,1,1]]
          ];
          var tets = [];
          function tetVol(p, a, b, c, d) {
            var ax = p[b*3]-p[a*3], ay = p[b*3+1]-p[a*3+1], az = p[b*3+2]-p[a*3+2];
            var bx = p[c*3]-p[a*3], by = p[c*3+1]-p[a*3+1], bz = p[c*3+2]-p[a*3+2];
            var cx = p[d*3]-p[a*3], cy = p[d*3+1]-p[a*3+1], cz = p[d*3+2]-p[a*3+2];
            return (ax*(by*cz-bz*cy) - ay*(bx*cz-bz*cx) + az*(bx*cy-by*cx)) / 6;
          }
          for (i = 0; i < NX - 1; i++) for (j = 0; j < NY - 1; j++) for (k = 0; k < NZ - 1; k++) {
            var c = [cid(i,j,k), cid(i+1,j,k), cid(i,j+1,k), cid(i+1,j+1,k), cid(i,j,k+1), cid(i+1,j,k+1), cid(i,j+1,k+1), cid(i+1,j+1,k+1)];
            var full = true; for (var q = 0; q < 8; q++) if (c[q] < 0) full = false;
            if (!full) continue;
            // corner index in c[] for offset (dx,dy,dz): dx + dy*2 + dz*4
            for (var ch = 0; ch < 6; ch++) {
              var chn = CHAINS[ch], tt = [];
              for (var s = 0; s < 4; s++) tt.push(c[chn[s][0] + chn[s][1] * 2 + chn[s][2] * 4]);
              var V = tetVol(rest, tt[0], tt[1], tt[2], tt[3]);
              if (Math.abs(V) < 1e-8) continue;
              if (V < 0) { var tmp = tt[1]; tt[1] = tt[2]; tt[2] = tmp; }
              tets.push(tt[0], tt[1], tt[2], tt[3]);
            }
          }
          var M = tets.length / 4;
          // unique edges from tets
          var edgeSet = {}, edges = [];
          for (var m = 0; m < M; m++) {
            var t4 = [tets[m*4], tets[m*4+1], tets[m*4+2], tets[m*4+3]];
            for (var e1 = 0; e1 < 4; e1++) for (var e2 = e1 + 1; e2 < 4; e2++) {
              var a = Math.min(t4[e1], t4[e2]), b = Math.max(t4[e1], t4[e2]), key = a + '_' + b;
              if (!edgeSet[key]) { edgeSet[key] = 1; edges.push(a, b); }
            }
          }
          var E = edges.length / 2;
          var restVol = new Float32Array(M), restLen = new Float32Array(E);
          var totalVol = 0;
          for (m = 0; m < M; m++) { restVol[m] = Math.abs(tetVol(rest, tets[m*4], tets[m*4+1], tets[m*4+2], tets[m*4+3])); totalVol += restVol[m]; }
          for (var e = 0; e < E; e++) {
            var a3 = edges[e*2]*3, b3 = edges[e*2+1]*3;
            var dx = rest[b3]-rest[a3], dy = rest[b3+1]-rest[a3+1], dz = rest[b3+2]-rest[a3+2];
            restLen[e] = Math.sqrt(dx*dx + dy*dy + dz*dz);
          }
          var floorY = Infinity;
          for (i = 0; i < N; i++) floorY = Math.min(floorY, rest[i*3+1]);
          return {
            N: N, M: M, E: E,
            rest: new Float32Array(rest), tets: new Int32Array(tets), edges: new Int32Array(edges),
            restVol: restVol, restLen: restLen, totalVol: totalVol, floorY: floorY,
            pos: new Float32Array(rest), prev: new Float32Array(rest), vel: new Float32Array(N * 3), anchor: new Float32Array(rest), anchorVel: new Float32Array(N * 3), zeta: 0.6,
            tauCreep: 0.35, tauRec: 1.18, creepOn: false,
            lamE: new Float32Array(E), lamV: new Float32Array(M),
            // tuning (Jelly-Baby-style ratios, own numbers): near-incompressible
            // volume, soft shear edges, strong-ish damping, light gravity
            alphaVol: 0.0012, alphaEdge: 0.02, damp: 1.5, gravity: -1.4, iters: 2, kShape: 5
          };
        }

        /* grab: { list: [particleIdx...], w: Float32Array weights, desired: Float32Array(3k) } or null */
        function tetStep(B, h, grab) {
          var N = B.N, pos = B.pos, prev = B.prev, vel = B.vel;
          var dampF = Math.exp(-B.damp * h);
          var i, ix;
          for (i = 0; i < N; i++) {
            ix = i * 3;
            var rsx = (B.anchor[ix] - pos[ix]) * B.kShape * h, rsy = (B.anchor[ix+1] - pos[ix+1]) * B.kShape * h, rsz = (B.anchor[ix+2] - pos[ix+2]) * B.kShape * h;
            vel[ix] = vel[ix] * dampF + rsx; vel[ix + 1] = vel[ix + 1] * dampF + B.gravity * h + rsy; vel[ix + 2] = vel[ix + 2] * dampF + rsz;
            prev[ix] = pos[ix]; prev[ix + 1] = pos[ix + 1]; prev[ix + 2] = pos[ix + 2];
            pos[ix] += vel[ix] * h; pos[ix + 1] += vel[ix + 1] * h; pos[ix + 2] += vel[ix + 2] * h;
          }
          // viscoelastic anchors: creep toward current shape fast, recover to
          // true rest slowly — this is what makes the rebound take seconds
          var kc = B.creepOn ? 1 - Math.exp(-h / B.tauCreep) : 0;
          // anchor recovery is an underdamped spring (zeta ~0.6): the rest
          // shape returns over seconds with ONE small overshoot, no jitter.
          // While a grab is active the spring is overdamped so a held
          // press never wobbles.
          var om = 1 / (B.zeta * B.tauRec), kRec = om * om, cRec = 2 * B.zeta * om * (grab ? 2.2 : 1);
          var AV = B.anchorVel;
          for (i = 0; i < N; i++) {
            var ai = i * 3;
            var ddx = pos[ai] - B.anchor[ai], ddy = pos[ai+1] - B.anchor[ai+1], ddz = pos[ai+2] - B.anchor[ai+2];
            var dm = Math.sqrt(ddx*ddx + ddy*ddy + ddz*ddz);
            var gate = kc * sstep(0.012, 0.055, dm); // creep only where the material is really deformed — gravity sag must not rewrite the rest shape
            B.anchor[ai]   += ddx * gate; B.anchor[ai+1] += ddy * gate; B.anchor[ai+2] += ddz * gate;
            AV[ai]   += ((B.rest[ai]   - B.anchor[ai])   * kRec - AV[ai]   * cRec) * h;
            AV[ai+1] += ((B.rest[ai+1] - B.anchor[ai+1]) * kRec - AV[ai+1] * cRec) * h;
            AV[ai+2] += ((B.rest[ai+2] - B.anchor[ai+2]) * kRec - AV[ai+2] * cRec) * h;
            B.anchor[ai] += AV[ai] * h; B.anchor[ai+1] += AV[ai+1] * h; B.anchor[ai+2] += AV[ai+2] * h;
          }
          var A = B.anchor, e2i, a3, b3;
          for (e2i = 0; e2i < B.E; e2i++) {
            a3 = B.edges[e2i*2]*3; b3 = B.edges[e2i*2+1]*3;
            var adx = A[b3]-A[a3], ady = A[b3+1]-A[a3+1], adz = A[b3+2]-A[a3+2];
            B.restLen[e2i] = Math.sqrt(adx*adx + ady*ady + adz*adz);
          }
          for (var m2 = 0; m2 < B.M; m2++) {
            var ta = B.tets[m2*4]*3, tb = B.tets[m2*4+1]*3, tc2 = B.tets[m2*4+2]*3, td = B.tets[m2*4+3]*3;
            var v1x = A[tb]-A[ta], v1y = A[tb+1]-A[ta+1], v1z = A[tb+2]-A[ta+2];
            var v2x = A[tc2]-A[ta], v2y = A[tc2+1]-A[ta+1], v2z = A[tc2+2]-A[ta+2];
            var v3x = A[td]-A[ta], v3y = A[td+1]-A[ta+1], v3z = A[td+2]-A[ta+2];
            B.restVol[m2] = Math.abs(v1x*(v2y*v3z-v2z*v3y) - v1y*(v2x*v3z-v2z*v3x) + v1z*(v2x*v3y-v2y*v3x)) / 6;
          }
          B.lamE.fill(0); B.lamV.fill(0);
          var aTildeE = B.alphaEdge / (h * h), aTildeV = B.alphaVol / (h * h);
          var tets = B.tets, edges = B.edges;
          for (var it = 0; it < B.iters; it++) {
            // grab: soft positional pull toward the moving thumb target
            if (grab) {
              for (var g = 0; g < grab.list.length; g++) {
                var gi = grab.list[g] * 3, beta = grab.w[g] * 0.55;
                pos[gi]     += (grab.desired[g*3]     - pos[gi])     * beta;
                pos[gi + 1] += (grab.desired[g*3 + 1] - pos[gi + 1]) * beta;
                pos[gi + 2] += (grab.desired[g*3 + 2] - pos[gi + 2]) * beta;
              }
            }
            // distance (shear) constraints, relative strain form
            for (var e = 0; e < B.E; e++) {
              var a = edges[e*2] * 3, b = edges[e*2+1] * 3;
              var dx = pos[b] - pos[a], dy = pos[b+1] - pos[a+1], dz = pos[b+2] - pos[a+2];
              var L = Math.sqrt(dx*dx + dy*dy + dz*dz); if (L < 1e-9) continue;
              var L0 = B.restLen[e];
              var C = L / L0 - 1;
              var gx = dx / (L * L0), gy = dy / (L * L0), gz = dz / (L * L0);
              var denom = 2 * (gx*gx + gy*gy + gz*gz) + aTildeE;
              var dl = (-C - aTildeE * B.lamE[e]) / denom;
              B.lamE[e] += dl;
              pos[a] -= gx * dl; pos[a+1] -= gy * dl; pos[a+2] -= gz * dl;
              pos[b] += gx * dl; pos[b+1] += gy * dl; pos[b+2] += gz * dl;
            }
            // volume constraints, relative volume-change form: stiff
            for (var m = 0; m < B.M; m++) {
              var ia = tets[m*4] * 3, ib = tets[m*4+1] * 3, ic = tets[m*4+2] * 3, id = tets[m*4+3] * 3;
              var e1x = pos[ib]-pos[ia], e1y = pos[ib+1]-pos[ia+1], e1z = pos[ib+2]-pos[ia+2];
              var e2x = pos[ic]-pos[ia], e2y = pos[ic+1]-pos[ia+1], e2z = pos[ic+2]-pos[ia+2];
              var e3x = pos[id]-pos[ia], e3y = pos[id+1]-pos[ia+1], e3z = pos[id+2]-pos[ia+2];
              var V = (e1x*(e2y*e3z-e2z*e3y) - e1y*(e2x*e3z-e2z*e3x) + e1z*(e2x*e3y-e2y*e3x)) / 6;
              var V0 = B.restVol[m];
              var C2 = V / V0 - 1;
              // grads of V: g_b = (e2 x e3)/6, g_c = (e3 x e1)/6, g_d = (e1 x e2)/6, g_a = -(sum)
              var gbx = (e2y*e3z - e2z*e3y) / 6, gby = (e2z*e3x - e2x*e3z) / 6, gbz = (e2x*e3y - e2y*e3x) / 6;
              var gcx = (e3y*e1z - e3z*e1y) / 6, gcy = (e3z*e1x - e3x*e1z) / 6, gcz = (e3x*e1y - e3y*e1x) / 6;
              var gdx = (e1y*e2z - e1z*e2y) / 6, gdy = (e1z*e2x - e1x*e2z) / 6, gdz = (e1x*e2y - e1y*e2x) / 6;
              var gax = -(gbx + gcx + gdx), gay = -(gby + gcy + gdy), gaz = -(gbz + gcz + gdz);
              var s = (gax*gax + gay*gay + gaz*gaz + gbx*gbx + gby*gby + gbz*gbz +
                       gcx*gcx + gcy*gcy + gcz*gcz + gdx*gdx + gdy*gdy + gdz*gdz) / (V0 * V0) + aTildeV;
              var dl2 = (-C2 - aTildeV * B.lamV[m]) / s;
              B.lamV[m] += dl2;
              var fa = dl2 / V0;
              pos[ia] += gax * fa; pos[ia+1] += gay * fa; pos[ia+2] += gaz * fa;
              pos[ib] += gbx * fa; pos[ib+1] += gby * fa; pos[ib+2] += gbz * fa;
              pos[ic] += gcx * fa; pos[ic+1] += gcy * fa; pos[ic+2] += gcz * fa;
              pos[id] += gdx * fa; pos[id+1] += gdy * fa; pos[id+2] += gdz * fa;
            }
            // floor: the slab rests on its underside
            for (i = 0; i < N; i++) { ix = i * 3 + 1; if (pos[ix] < B.floorY) pos[ix] = B.floorY; }
          }
          for (i = 0; i < N * 3; i++) vel[i] = (pos[i] - prev[i]) / h;
        }


        function applyGloss() {
          if (!curMat) return;
          var g = state.gloss;
          // mapped so the default slider position (0.65) lands exactly on
          // clearcoat 0.35 / clearcoatRoughness 0.12 / envMapIntensity 1.0
          curMat.clearcoat = 0.02 + g * 0.51;
          curMat.clearcoatRoughness = 0.30 - g * 0.277;
          curMat.envMapIntensity = 0.35 + g * 1.0;
          curMat.roughness = Math.max(0.05, curMat.userData.baseRough - (g - 0.65) * 0.10 + (state.mode === 'crisp' ? 0.05 : 0));
        }

        function buildToy(keyName) {
          state.toy = keyName;
          var def = TOYS[keyName];
          if (mesh) {
            group.remove(mesh);
            mesh.geometry.dispose();
            mesh.material.dispose();
          }
          curGeo = def.build();
          // Direction safeguard: the press pushes vertices along -normal.
          // If a parametric builder's winding ever came out inward, pressing
          // would push the surface OUT (the salmon "swelling" bug class).
          // Sample normals against the centroid; if most point inward,
          // flip the triangle winding and recompute before anything uses them.
          (function ensureOutward(g) {
            if (!g.index || !g.attributes.normal) return;
            var p = g.attributes.position, n = g.attributes.normal;
            var cx = 0, cy = 0, cz = 0, i;
            for (i = 0; i < p.count; i++) { cx += p.getX(i); cy += p.getY(i); cz += p.getZ(i); }
            cx /= p.count; cy /= p.count; cz /= p.count;
            var neg = 0, tot = 0;
            for (i = 0; i < p.count; i += 37) {
              var d = n.getX(i) * (p.getX(i) - cx) + n.getY(i) * (p.getY(i) - cy) + n.getZ(i) * (p.getZ(i) - cz);
              tot++; if (d < 0) neg++;
            }
            if (tot && neg > tot * 0.4) {
              var idx = g.index.array;
              for (i = 0; i < idx.length; i += 3) { var t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
              g.index.needsUpdate = true;
              g.computeVertexNormals();
            }
          })(curGeo);
          oozeMul = def.oozeMul || 1;
          curMat = new THREE.MeshPhysicalMaterial({
            color: def.color,
            vertexColors: true,
            transmission: softwareGL ? 0 : def.transmission,
            roughness: def.roughness,
            clearcoat: 0.35,
            clearcoatRoughness: 0.12,
            ior: 1.4,
            thickness: def.thickness,
            attenuationColor: new THREE.Color(def.attenuation),
            attenuationDistance: def.attDist,
            envMapIntensity: 1.0,
            specularIntensity: 1.0
          });
          curMat.userData.baseRough = def.roughness;
          mesh = new THREE.Mesh(curGeo, curMat);
          mesh.castShadow = true;
          mesh.scale.set(def.scale[0], def.scale[1], def.scale[2]);
          curGeo.computeBoundingBox();
          mesh.position.y = -0.96 - curGeo.boundingBox.min.y * def.scale[1];
          group.add(mesh);
          initBody(curGeo);
          tet = null; tetAuto = null; tetGrabObj = null; tetAnchorP = null;
          if (keyName === 'salmon') {
            tet = buildSalmonCage();
            buildSalmonWeld(curGeo);
            for (var st = 0; st < 24; st++) tetStep(tet, TET_H, null); // settle onto the floor before first frame
          }
          baseColors = new Float32Array(curGeo.attributes.color.array);
          coreColor = def.core;
          pressDepthNow = 0;
          crackOpen = 0;
          applyGloss();
          squashVel += 1.6; // welcome bounce
          var btns = document.querySelectorAll('.toy-btn');
          for (var i = 0; i < btns.length; i++) {
            btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-toy') === keyName ? 'true' : 'false');
          }
        }

        /* ================= audio: real CC0 recordings =================
           Why the earlier build was silent on iPhone (Wakppuball research):
           Web Audio runs on the ambient/ringer channel, so the hardware
           silent switch mutes it — AudioContext.state still says "running",
           no error anywhere. Native apps like Wakppuball set the audio
           session to playback ("sound works even in silent mode").
           Fix order matters: inside the FIRST user gesture, synchronously
           set navigator.audioSession.type = 'playback' BEFORE creating /
           resuming the AudioContext. The on-load auto-press must never try
           to play (no gesture = silent by design on iOS).
           Sounds are real Freesound recordings (CC0), decoded once into
           buffers and fired on the same frame as the press = low latency. */
        var audioCtx = null, masterGain = null, audioUnlocked = false;
        var buffers = { press: [], taps: [], release: null, drag: null, crack: [], thud: null };
        var buffersReady = false;
        var SND = {
          press: ['data:application/octet-stream;base64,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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+1LE6YMLdGK8D3NAgn0ZFYXNJPFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7UsTBg8foNqTEpGTAAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV', 'data:application/octet-stream;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYyLjEyLjEwMgAAAAAAAAAAAAAA//tAwAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAABKAAA9HgAGCQ0NEBQXFxoeISElKCsrLzI2Njk9QEBDR0dKTlFRVVhbW19iZmZpbHBwc3d6en6BhISIi4uPkpaWmZygoKOnqqqtsbS0uLu/v8LFxcnM0NDT1tra3eHk5Ojr7u7y9fn5/P8AAAAATGF2YzYyLjI4AAAAAAAAAAAAAAAAJANyAAAAAAAAPR7IGfuuAAAAAAD/+1DEAAFJpEx+rWGHAVQMGs3dJPAgAAHJYHWIhr87CA7803lowL0w6QH9K+E4x8ASMDUBRy7CXaJBQ0OmCgJVhcSV1dSnxoZnDbVY4+NH0GzIDCPUJjAOC13//wJ/////9ABlNi9VPt2PNiD8Np3xMKmgM3DTM4QwMpAKPSvNqfNg6EAkBCyAcACJkyBqBIDBm9GmoLGHFlzAuBT+XK5T2Lkf2HpMGyBer97k6i/GG4A42nZ8CNSqMjfrc/8VpTL8DIMN4O472ljxU7N02Iyh//tSxAwDzIxo5g9zQwFyjZ3B/mgRqzb7SN3jQzkCTLYeM1E00OWjRxVPf6Pl1PDUNvoNBFC7gGszDJjCkzBAiy6yExlLV5MJaI3NpEbdyGLtqWR+HpbKqWboJnLOkzIQtQaOEz+Gabh9Rqa8mPB2aJD5jsaGMhyaVD5t25ibowEMlDBToz+0BmzdsTMsTurzaQDaAgIQMYGARB5Vjlo2Vl0GsRR/Kd35fL5RgzuX15ipDD6QJDdPzVJSYWMD1D7BbYOvQQUzfxKjFaDWN7bzWxL/+1LECYPMfG7oD29CSWOMXEH94Fk4OYNDIT1Zz11jk2jr3js9j1+DqvjbiDdyjfvDPJXcEhQVFGFEGFIGRCGJAIDnBb5uSwzgRJ54Gk7vvWyl+W1h2I0MajsAwzKYre3qm8djlfh3HyUmZacTtmE0i1xg/wL+YU8GCn5lKAYCPmYEJyKmrCBm9ASpOIpgl3GSIurvQQgaYIAaYijgolNYreGIGWpKJgoXISFlx5vodj8ZppVhelNqnma7Nspe9j7GkrY1PUdEMQGDPDBBAPs68v/7UsQJA8vEXuIP8yKBVQudAf7sCSjDhBMPDoLhwwQqDKKcBmZ3qAeAyS1Ywhw03UExQAYIJfeJgElW9c8QRBdas41SPOTpxpt8YZpJh+bkdldHT8CN6y+//+j///////QeRQXnGZSjt54WtpqYj5rQD4koBt8CHMRp4kci1mElhv0AYYJAZyMXCGbGMgAQCjIYQCyTyBMeBIOlkxKntgeSym9WpJifkEOS2nzwrYUVvt/V1yrilTiWi1ww6EYENvVNNhAuOnXRMTEcMwCRN2zd//tSxA0DzLBu7A/3QQmLjt9CvPAAMimyNZS8NgmQMfCnOLRNVkIFpglAigoKgKsgwDR4QKIhCAVQImINNaawyES90n4eJ4aspe9sc/ar5xOH5ZSX5RzKk3q2YISEx2/9c6QiJjL9GbMKIRUxjQkDAnAcMJQDwwPQEDAkAdMEICowFgCzAOAFDgQAcA2TAoCwBw8BNAzwC7nKLcX1Dieq7SkWU8b6kUbizr8R0olarlzpXH62NTfEtBpPFtj6tBI7m1IzKjv8I0MKEEk5EiKzFQD/+1LEBoAMFFj6GewAAXgPJrcy8ABOOEod0wQgLTCKAFMB4CwwEwVzCnCXZwNAGmBcAICgBTBCAcMBwAQwTgCwwCKkflLNA8FeV7E3tm08F0vE3SMReMyjLN66N+bk5B2QDUkINABN/HAAgUJufL5bYOgAAAAABCgACFkXRNDRAwMMbYHDITRAMkgBiF6JErpIRl9jfFzKKdMhsgNZEi3jtAtk6KAqnw/ywNarcISHLprVK21oYrIkeishKKC9EPVCgkdduBT1CAzLXc8CAYwgEf/7UsQFA8tUeRw914AZao7jgrrwA0xcAkwmApBAYPCAYXhqYohEYOAKmeWgMLQvDAfBoB3VnJLAuTkJqwM4VEZIDyFnbWQmr9U7ZWteURzMTNCn+OyvWGK98S+tYzPtNTdyiktv6ZhcSPLYYNBskAIgsKBmMJBBMJAAMHwYMGAvBwQmAQPmCQCjACGCYNCwDMqZUjBNlOgRXjXFtSh1NRzLUGLaCrYj2BGeyXZW5+zLl0xXi/Pxt7NbIbCflFkCgVUAABAMCFQuSBgAAAAAAysq//tSxAgADFCHKbm3gAl7kSZnM4ABASyfILEyCdUKsEMXAQwFMHAzBRtYUwEPDhNghIHCRBBKOhc44CoJOF2ZRkNqrHwQZOmoLmj4Vr4ZlcsqO5znWr6ZpjnOdjpGManU6qc3L//+OWAAAASt+uAAAAOUkIfLwGQcV4JcJrJOH2afMQiDV+IGlWIAwNy10t6rE3weKcfSGHHXY+jbstnX2ficoMZXClaXBWSz65hZjNLhNU9qXOBSSimpJiNSi1/f/DkXpouLagCAA3Ew+iADIQj/+1LEBQPLbHsiXawAGXqO4oG8aBkcWcATMvkDBHVNQAcMIQMqJOOXRWDigkcJhgJsZnOigLfeSq4Wao+0yXxOH4g2kAx/dt+4CdirG4/bgRs70RidmW5w+8jiU8RsTlmvkUPcHrSGQyBxViYkHO64QXNnZO0DKWFEBg0aw4KAKkTcMzSGx4CYlAZxGDABlzgOPKGgQCrCIwBaJ9EVnWZisWGGHReIxqIu7NO1GrrotdfFnMggJrT3LxTBbx+XdjNNTRb3CggMxiTTwE7ehCeIlP/7UsQGA0t4mRQt5YHJQhMiArbwATwquA4AAog50KCGgaEFAhYyR1cI0lpkh1sKnkoeiUJwdhWEYEA5HIsEdQX1h0ep2khmYFUSnjQXnA0wGCCtNj1am99RC19Lz0/S+wOXAUhcseJs4UYADAYeCwOZMWmEFJigGYgBmVgyr04XsTpTmhuROGzEAQpdLhEo9VLtviRmWDrbFaDr1ao7DFiy1VbJBcc3g7x7Y+N5/x/v5fw85nYqOHKcIbhm9SmGAKYXL4GBpETSQBhAxIAALEA0//tSxA2ADXydChnMAAGGESWnMYAAmN0AiNZIB3nBBIMhARYOWoR0RksdsQ5LZmGZXBQZAtoBBUjxK9Yq7PbMtQ0lyGBfjHdq1yfpLWrkuCgg4ACIrBU/Vmtyt+f1b1txLHcLCdXUAABjAgh0AAAAWbC5l4k3WRpgIAAGdCSLlUCLtCZ0J4U6Q5TSStWHOdYqlmWwbUu/AKKanmvSaq/FR242wdy27ymB3ttxSU17bL2VtchL/Q5EWucorb9S+evXr3P+T4jojRWAAAgACosGAW3/+1LEBIALfJc7uYeAATwR5g+w8AEAAAAABnAZtd7L4y6zzqrKXMpXMk6xNP1OWjRtoE0gS0MUrSsHSTkYporpXF5VSedH+bsaE/b7NzHBhF5KQwiWJ6JFevJoLawzRa2t/2XGP+qZ7AAUAAMCRxSVmxojuobp4JGu8humkWBLfLlLEc4iECNlMSwT2yoY2logKV+4VjsjCxt9IinclhWxnBuYFHRxUaSVC5NVffyQc0zv4/+o9EAAwAGhoCpeggLgpmNALqiETmoCkMRl0FmZaP/7UsQNAAoMfypVh4AJ5hLkizWQAczW3WDyEOJYW5VjhfM8EyWpab0OY1CpFKznKnHJYSSfRu2pjSrydsQtEyFAp1lTeNmD/uuVdSBqAAAABsgoVNuNNFIM2WN2WMg8SeDpJrFRghpm0gtXNEcARUzpsEtzGMh4UomIuTXJG2TNMRVTRZQ9wQWno19kS0nHZMoKnssxQBlqY7OyyTJ0KVKl1omKLNfVhUzeIHJsmWBLml9C4jF3oqSKzS6aZGpZuxm13tkjAAYB/AAAAVWBqKN7//tSxAYAC+CZMNmcAAl4kyb3MPABdxMNcSVijCgktRQNk9AMkiyCVmyqCo0jWXRKHgOxsL/00O1KLSV4QCBY5uB4z38fftUjLJZDsQdtx5jWV38mUJiLUSvd+B6al1/abfP/5+nl9tUAAAEgK6oJp68AAAAABi4Wai2pgR2YUGNfX6RAPH3QTFgWTL6U4WQwlVeiMAYiRAxjKVKfLGr1IPo9BxDCxv68VzoX0+BxAuSOtir2CroqnXLOI6+g1tvd//0UzUj5KhbOBoUbKEipOcj/+1LEBQALyIsmGbwACXiTJmcy8AGOmHAa3wUBoiGGDRjAKYCNMEYYY0PBi4iaYQMvHIzKcWWASIbW72MDs4WEVM+sO2sq9O4il8roIzGKz/XsLuWoahhyH7lcGu61mAnmxz//+kt5u7BAAAALCCnAAAAPcYkBAW6VIe8MkoultR4aKg8NBA2JNRVrpmIAtUcxwqA8gFMIO0ubBGewVoBAfJ97IrIts2FwL8b6ukV/fqSfN1yrUOQ0k5K1JFiZxvxMb/7geG4jdQAAK/wAvwAAAP/7UsQEgAuQlTE5l4AJTZGln7TwATtJLQhtTXRt4uGX9R+Q1S7ia8mTtad9nIGnXQF0KI/pw6QcyjJUJk6WI4jIf7YTpcnKX2DjeVG5vVXIojqL6P23vaMUCEkEoQtKUhW+n29f9yXERAAAFAABwQidShrYWqgga1VBdLslAFsJ9+RoMsdsRcZrxUnikCSjESUzgnmxmUrKxpFvZ1zeE5MKsXnBgjQrTag9yjwpmZTq19XF5aU/hPucXry0AMADzAAbqNa0l3g1YjBcBRVSJdUO//tSxAqDSkyPKkzhhwk1kaXOsvAAAZBtYAimHJbFoEJiFygTnLzk1H0ezlYYxAwIJAWF5aeVKzZ8yX2R6xceLTvmkxNUu+Nyoe12zN+i28a0BMABQKoPqJNioKChYDdRU1Am4tOZRSW4udhsFPKoSclxFymVtU89VNW1IP4T9SL73TtebdsTUx1vCiw+2N/25IhXxmJslfZ3jMbxRxYtvj8bLBgSM50Qy2WTsU7MyHAyOrTDiTMeDEwoCTFYYM/EYFYMzIRjGgxMKAoCqsFDo7z/+1LEGIAQqJkUGcyAAUAPZAe28AOgUYPG0wZQShqZpkods6R/TCATICqIKQL6MJRHZlLnWeEeXNcUZENAReafyzEFBkOA4q3JuTBgqMPKGWCLMmWihXE49evZyurVy7oFRtZeaHBD/HoCAwOIOJU0KhkmMDAkOawaYxbYVAERAQIBwshGy5wFWTIZh7HOj1MfiGKx2hjxXoXCOhAJ1IsErXFaHFvVbk3sc8jZAnjz7fMUKdznQ27pTCoAAJwAYAAAJGM2YRnLpPWr2AmXP22BA//7UsQLgApMiytVp4Apz5Lj5zeAAau3sMOVD7WWmkxAdQrT0NJDo7CTl+SkhKkOZaUqheJ1lhK6dhZaMT2j59eDFxbUJ9K9o+vB3mvhRkpswEECGCChIAAAA/1FBOZ0iGCjBnDaBAwHDIcrgEdMXGC5hpx46DZCITXsCkwwEDeRKsCNDilCZUGHckvGncl6vBliAR8pGW/gaHC7TckVmty9/3fp3XfR+Lk4jcpcsllTYeuA6mETzzz/P2kUsqtVrT90lIgq4sEHAALRCT4JLEIA//tSxAYADAyXKrmXgAlzEme3HvAABRMwY1kQuWkGARBpkezBpZcg8SDjEMRpXjAScFoI8IWLWfrOTEV5vLgZgsem46UcTczEyysVE/HcERDgrJ9MLDpxQ19lzcFem2K/1pQNsXWeq2TUzAAIBINsKba0goAAAAAQUICiy8nGbR9hIEwJiPUQkIISRSrs4mYsZzoQqn2wU4LQWANQaZBG6LpYV7+Ohqwq4TFC29ViscFW5sbUqE5NnULD5BRMY3zKdPc/q5P31QAAAIYIOAAAADz/+1LEBQALsJMrOZeAAUuQJEezgAMOcA3YQQgAnnoausAmoKjVQEICS2+BoDX4fmxRlwJGez5icSEF3fCAM5Kl4yi9lzRCwQs2i3nnKpmZhcGOOr156h6jSZlwrp3sJkPpr627j33fCtCAkpPRMvmDQ3SVKPBAkUSBRaDIRCCJTixwyalYidEBEJ631jrkKxuWn/cXrBcPLXjthrkalsYjj5YV5HQ5WJm1q5elGfZX9ibty/dPWwtt4AN0CggARE1lOB0HxUIZMMkw2R20RwNciP/7UsQKg8o8ix4tZYlBOJCkAYemSycZIOTRvQXYgIWi+w4LK2nqDRt8Yfa3E4aY3AI1iCU0wTNJUhsUqnrh6vdSuwc0wxZH6OhytRHut12HzdKgZzgRidQcBGmCsoWGTKFGHRqGwOMDiiIokdfyuFhUObc13qncVrEUeR3ltTCIJa4nwvnYZDgomQnROuohTbOlethOHyHWQiYZJaYrGusQAyXcNHig0XuARphSmDhI7ApZouiMh1Wiq0FDIjJNvqrQoAvBh7XGJPuoMxRsjvIi//tSxBiDSjyHHg1hiUlKEaSJrDA5SPjQ0nRZIuKB1WKj+qgsHBxxcQtvRYdNKHEA11DZhuusAYUHC4FbzYlFU+B4oyGDAcIKOJrG9UUDvjhouhStJrzJ1lE8GRHEMrFGT0D5Mhu4IZfKx4Sy4nMjwzLrRrGcJzJQbpWD0/LBzJoh6uy7VXnby3UAwATSA90kafMqCobl1S+SHdHNPZYIFNsHQMFhhZ0L4EaVytPVTC4iFF5T75mUavWj9bmiRYe7iM13z/W5I92x7Cp3t/l3mbP/+1LEJAAJ+I0kVZeACckS5Gc1gADrncsbXWjHaQEQAUYkuAAAADQCJpjw4JEkVhDoVQ4QFEJU2pEzpJEFBcCEQFLUoNgUMuKX0XeNpQMdYFYqiLXn2WeieWTTcWuvpd12ljKB9I+8DlumYva3aVS6VfWhyrF1BHEaSu1iM0+sa/Hn/edy9+dOxxwYqEfNaggKQmkrK3JQYWvFVUkErKkhV5O6MCLng7ShAwEfwjI4iEkxQ0fRaAWzrFqOA0UGqEaq2ZLsipcnzq75xhTP7PaxoP/7UsQhA0ogjyQ9h4AZRhEkAZwk+WYvZtPXLURy1H1ifMS6+h8w3IRIZGh6i4Tis9SIERAKtHeJFRaLiwaEQgGwdE1YjWUVkIVKRCYgG8qa6kGbxxrrlObE4LBY6LjhORCFZ5ITqLomXrFk8QI5EpNBaM2J6WUICe06QgclCFmEQg8EUIpdA4QHAKFK5BbSRIIGNGTjDHpoO6xJwFDFUUQ2ECxHaYpD9C/dOuepiRwA2F10aTQdG3zgUxBI/AoygSYk5DL54pAgvycQgQl0QlPC//tSxC2DyjSNICzhJ9lGESQBnDErwZpxZJTYbSXPSKGJqYGk7oAkxasMEYxpHLHVwvQGwTBV6qtUcIdB+qfqR4G50b0Lp46iaOcddPXnV1HY3brV2L603YQmw93NqkABANqGDYnQvgREXmWKJOeQAWqposwaitsUmZQAxCaDMVURpamSJqxl4IsoRtq2sPDAdC4buHhYOEG8KtepfZu+6sgs5qxizkD5fvzGVvHW9sTYMLdfrgKvYEyZwhQSdhek9lZkXZVSCYJ5loXgLwIPoEr/+1LEOYHKKIskrOGF2TqRZEGcJPs+OhBzEyV4KZJ0tldBwWXSyLvtRjgaIjBo8dQyZRsK4w2t4JnKIlpNShtU9ncIAWVOewg2AGNw01NMYIjIQ4iliOIW8DXK9PSwMtL9AiSTGRsmQEmMCE8BNDitMddfJACgZA4NJBeAeC4ZIhWgCrByFESFAsa7KJtWS7KZs4YMUE7Ts5VenI3j4MkhhTdchGgKrN2QuZe5IAcsXhftmTcRZyWq0k9FRo+MlbnPN3JImnQcmDURKQ2mHnVzdf/7UsRHg8pYgR4tYSXZO5EkQZwxK1617oXX6ML2H1zplsW98USJmFoICM4Y2UlcxpOd8V4F4moopAKLXhKxrKXzAiDDgm6pWysVYPDCtHsFiq6VuTRQCRhtgMtjWJSE0SovOEB55hiDYtqjeZ3IauNt0AgJ5Ep+zqEzLixJyw0umKDQua7iYpiBOKboRyFmrAYsqCYmlBwxb1FxI4iAedYyKigLPoRDDDIoQR0UmYtiUGZLdTvsq1Kz3N1zV9J5mKJn7OUbXG+rAMAAl0NRBUq8//tSxFSDyeh9Hi1hiUlCkGOBrLC5Q5BsLuBcJDJJteJfU6ixLhQtrIKiStYEgJHTFlNZQGUzBVbWKrDyRhgUtoHj4RWVVTWFeofDH2RYsusMkuoI3eJ4qy8OLG9LIBHrTD9Em2RqDv4yxyEPUb0KEO5II5EBFgqQEnlAPQW5DuA0y6GHpotyavBMBNLjLb245ejkoSLHESnMKD3EGMqserxs1FqwrqKCXeoAsAUYCllAlztLYunXPCMqAJorci+wMU8S24wADhhQ5iQybhctY6f/+1LEYoFKJI0gTLDUSTERJFWcGPpylLrMmZu4tCDAlHZodwJ0zaN5Aa5gBpA5jqrGzDbsGyyHLZ1c1/As9B5YkIgLNIq+uxZohOFWIwvsgmCvDCU5HEChpZLNM8wjBZlbW7KOImi1Yde72Ussno5yNTVJIkvaKS6fjseHuHMcqEsyGeEy+RcIGigtsW8Aoycj0KLlgCNLQ1yjwy0QCCH0DoHhgtNSkiMXtAzkJhf1WwuizMvqzBCmRieLkRUJSEavHRbTbR1Z/Q4e4x6H0VnHmv/7UsRxg0m4iyZMMHRJLRFkRZwY+9aj6+O4B2n9lLUffFAUaFgAuGDwz4yBe5dxpBgOc4EgDKs5UByT80YKUXEIFYgo1fo0EwCUml2lcrpVVtOJwvbu4tYLUPrWP1pHHLtKTA9ZqZu7Z7tWg0UIFynAJmGDrQQjQqAw1fjXC2aAEGKgccaSHojeCYGYxq5BWRHgUMVjauHHveicge+LrvM/LiT7lU71mTY4TMpKoMLJHNYP6+avZUteepvb6RS8plIBGBwrgoJU+CHFWdwF2Fup//tSxIMDylCLIizhhdk8kKPBrDC70OGDiViAJkzJUtxwp7CkSvkBDInl87hesuo8qumANBezjZqlAHyNEQPRqMJLW0sYZuM9v25ll7JIhegIAQlDoRNMxgIHEASCY0HU00DQxFZDFQIWDgUCjLUNmo0yBYZgaCVK2AoaQGr7cRpinnJSpdVW/c5R4WgbQmCnVFaVa/p/6yn+TZrFtpeGG/wDRgwCMMFRICBRSmDAZCUuGj4A9HTYKE7gsY/ZEVihppEXtIRJFu2ZyTJdVL9cLBr/+1LEkAPKTIcaLWUnyTKQI0GcJdkbXWt+GH+l1YuhHmhSlNmLMiW9uPccn0U6bVZZ0FZNKjMPUOf80XYMgU51B1UyDky0oVMGURmaRmuIoXloAEaCsdLQIHPoteHFKgqPD5hijaqEVvJdKAg5CNjmsR2nfW/IWOxNvZVR37sEJq0UV7TSLGIsc5Xu8nrLiudK+3rHcYohDkIMWSuO33gOnCzagISWBoPBQQYOmBhou5wS4aC74F1hl4GgRpyFCGjJEyW7GgSJdodEGQiAIMGBgP/7UsSeg0nMgRguZMfJSBCigbwk+EDAYDA4kkWjq/bDFPwKm8hfUf1r9uEUgqDNpIXclbhvtbft1ZK6UMTrtPskNA01K7dyrNQ/dtcJ5AphsqkAACAA1leTLBONi483qOxYihAEZkLI4yMKguCRgIysw2JTEYpMNhU0WtQhComoOIKIJxEDTIZTNXwghFRiwGGEQ4RB1bpECTEpLNcFAwcHmmFoU6XCddYg0LlJ2JdQxF9SqEkaGmvgsaRQ1HyEFtFyr0j7SNnAyC27Y8pZTRRt//tSxKwDzIiNAg5nQEHSkp+B3ewBwJrmGvy5Rn8g70yT8IW3m04PmZpnnvSrmOwzH1JxmOYIGV5LmVaZmjcXGpD7mAwNmAgLmoKEmPIHmIDIGrp/DwUmHALHHvJrMOYQFmcHJEAGJhxjombcsBkoqqFB8gT11pwESkCiQzggVCyc2ZZMQLTPCsOCIIZTHnqMNDS9b+Bgu8FKDQYIDgKICQXIqZ1btK1hlkOS2vmu2aorO8pFhT92Hv8JyTRDXTmzQDGkWTBYmzIkDQcDZgYKpgT/+1LEnYARxJ72dc4AElqS4UM7sAEQhgMAwiE0wnGMxNIQwyMUwVH80hQIYMkyaCgxZE8DexNBmDIZsoKcgnhYoWmZclAIkZsDnIocDazowY2KxgGBqQ6i4oCkAIq4eB3FbrDTTAqBMuTPSLct5oCgRMJvEhHcb9+35h9K54FQw60t9qeQQuG37u0nbORARWYrBmfcXGYAnnnm5mYQYWPGDABlx2cQcGArJF9mnBZsECAgcSbh6vMhgDrR4zrU1uI46oTYGJOAAybx+dQY3A2jw//7UsRpA9IMmP4d3YAKHJPfwd3oMWMMCOjbsjOjgdHICRihAyLTKJhKJi0bC8F5o4uMopgzp9mitwmUvaN8pWy1MJ/G6KYyuZYQ20AQU6mrGUny7ly5Y6DNvxUxHLj37xOXhUDOsWCzDCwzsnOJHgsUGdCJhgsYGGGPWZyR0bJvHtxm+DmVLGmknqGgcgZOUcSycVGapKTki/QNVm7EHP3BhwjDmaDlm0Y0fUaB4ZC33hqWrFhpNJy18pVV77XEpmeKDPNBzrKKO0/z/OyqtUjl//tSxDsD0GCc/g5vQwH+El/B3egp+z2DpV9PO/e5ldAi6jIExDUTlAEinLsIkJg5ZMfAjPw0zQtCIIDThyyMSAZi2UbAtmwPmMImbOGKCgpSZxgdxWFiwVSkR0QFBAVNy/OqwBRIyAo14oCjBENM4OItsErkYsp0/6rWexWWWY46zc2PxFajUrMNN/D81DcAPFALWHU3OuNfppTuvbEF3qjVMdx5PqVbPlFwawg0TCoWZcumujb4GBDKuzJQcHJwrMAouMcER2TCZ2joVVws7MH/+1LEF4POAJMADu9BQaKR38HM7FgEU6YCX/XGVYYPIAIcCACDihpiQogJIISYG6TqR+BppSTx3dyKITb2O9GH8lsg95ZJUnZ+Ao04sEU3M8MrlvpOEgJ6TOn2OejRDEz6wgUC5gLJINOo1YAoKIAMwR6NtFSgYuuM6IWCUJQ1pofFqkyosYcImKBBywqneEDqRj8lyR4HIpdgbiuxWaytNlUrs77x/Gc4Q7KL8NPpEalrKXYyF56K/+WrFKWfejA8GjzJNxhYMqNDLAcvWQq4sP/7UsQJA8wMjP4O70FJiZFgArugABu/DMmV6vIybcNLBKKGl+y+LGgfA5dFWVKNMOawdOuTMXWGALJ3JU8ZaUi1FVqwPYpBYBM3pzVagoaDK7PWppz7mVvK5BjJdfby+5woO4YukcaowIZTHcRJ6ViAs4qCm37isshxVQRAKYmkMYcA8HAAzBXsBrnNe2AzBXkEspQBtPO4Ac95mWLAN6DBAiXxtubHoVOLwbrnYyqamIXljfl92MNny53O7GpNQYaz3fG3vhhBNIQEwgAAACwZ//tSxAWAC/CdIzmtAAFzEKW3NYAAcUeTOUWmMyXkF6Dn8MqHPdkQL9ISRHk4HaQEIFsyy7xy2JkQrxuDWiLV8xYGLBHfhq1c+AaLXHQAwdMN1/7vL//9+po6l5yJZv////n//7cSHLFvMAAAAOUAADSYOAAAAAAwEEwxszZ5WIFXVPGqjmdhWI1I5YbUMluz7BkdhK4LLYbAyqi91StgS+r0Wd27kg9Vmo1c/HGrzXtxU1qv6pjlrPvf5+Xp08pXZjUu7McHajASMDJeOTIkNy//+1LEBQPLLIEIHdwAAXWR4IHc7FgIXBEIBcwABAwJAZCMAAKxBL8VAAFDgDhGZG4TI32YEaeMVcJuTcY85Bv5EnSfnT4JogdTXmsyaMWmlRHD8P1lJufrmMG4/jvdymvdfBe9RkG/B/jRBniABeEyxGTjPAVGpASYrWRHGJCJi84EDCoV+N1ZQwkZTUJrU40/TtOEYIiln2p23/YA9hjweLA7A43LKW0nU/lLzuqSI518+40L2cqa13cC4V8+fha1ojFWg/yQVvWFfWJDowglVP/7UsQHg8nAhQgN5YfBWxJgQcylqKHAyJH0CGmGQdt4YWp26kda8KCm0wW0gau+KwqHpjQF3GpQPGalIAUgMOs7+gCWsVster9KZXi1r/zXTlY5kjIZMOYy4aNIiArkNqIwcYhAKoGHyFnqIqWphdBL+hxAc5agUjOHMooYdIHmdNgwz4NoKBPdDMkYkQlGCI1mZv6jNlSPdnsYgK/If0Hh+NanIsSy+eu7vjE6LMlZYzEBRoBscd9hSJjiPNFWMSJ6zNYVPQLTROUM/MNbBQth//tSxBMDymSTAg5pCcFRkl+BzS04kPQuPLoKjYiuJjxWgjTYRGCDODSYe32ZplXXIiJQDDzvscBwbb6UWAm1fGf2mCkud8hJNVBoLQ63ddgkXSIBI/Rh33uX6Z/xIYOiN9XKIRqrA1aWFeJ5n/UcGLw+hfujlDhvACTJqitSf7nYsFAHKleaD0db8JA8R5r3EsNuv805mgw9NSJELIooHmQAAJDUf4Lkz+M3jhoESyp74epHLTIMxiAh4+boO9JY4DZRHgXVH60NOqFmpwwI3Fj/+1LEHQPKTJT6DemwgT8SH8GtnaiTHz4AR6zZJaxCqdqjIVDy1MyIupeyzvLGYBH4BixQvQ9DtzieTrTkgplhxUmfN0WjgKOSuILAmGwaOOT7NUetVUytJMiBWbTk5SvGYGWgJKndX+1FH1vS89aDolE9UYAtfHAE/j57EtUkDnxtmdRhcus+HUJ4QHiVHduNCMGEDpBpoMupcrafxlDITAc8+rxzbOzClFHKUQfSyBYMAoYkBSHGzctpbxrrZq5IW490DYvHWgKC//pnckF3k//7UsQpg8oMkQANbWnBTRIgQrdAAFrOOKKF9qAuCxlsTObsA1lgAYkGUt4KOy48LHWM2GPAZOSH3FlnSdcVwGtYT4LIJgvkcMiBkD4LJCgXLlkOqPSPWxIO2o0Hal00ByT6/OPw2jHoPQUAhpCMRjEZxuMOpu60Dmu8Z2DobOFwYzZuZKc+BBMDgGMhxvKBfOZpaNzU7HQIkuM+hAgo7IoEAWDmFJ4l8DJDE0CoRAW8GCCwAVprxgGDCgSwYSAAQGcCiZucFmue+XMw4Q4dI7lO//tSxDWAEsTFDhndAAFJjqKDuYAAZheFjABEsvTgxrfv/n5nV6czb+Rvs+rSW4d////wsb7/+yuJwJF56ye/yxhUOA81GLRYCiOCAYPA4KBMBCUsivIKB0xAJTFgRMODECAZQxCUXaSFVK0ETCsKw1lrEXFiKL0m/CtDTXke5BTU31+RKajUtpccbu8f//+9qP7KBqGnzKWGGAiGEIOK9FQGRWSELjLVGgTZwBgbBABhiGiyC/1cxSHUXjlBbaVXXbyYUaR75T1FJaKOmEQ/Zsn/+1LEHwPKCI8KDuVtAUQQYUG9GTg5qAUtZve1DqqmCtsfwUO/9TtMylzT6MHJJEhCEBYMCQ4AB6DAwAEwIQAU8wS0OYVT4aXP1Y0k6ZUQvempIYf+Dg6kmvFpZH6ZrAFHsAfje6K22SxYeYqsQ9uwLd/9hTHImToqM9OI/eJTLYIAwPFAEvovIYNA63lmtgcZRUvEZrDaEcnhU3KpMEisrjeMTeuQgqUtvK73aSEFwEuJZf1+U1CMsf/Lk5vX/vdbn//5U57frOSUKMGANMYkPP/7UsQsAAnYgwwVzIACW5jgwzuwAMagGODIKOHicMJQWUDDikBgJG/rrn4jdAYcAMZ5gcbgYFRnaw5quVoqNAJvL/kU+bv2nClSxTCT55CIaMBSWmmsDRMZmjjZVJoHoHjJCZe8+1oYLAuEBwwCQPHtFjCKSC8aCdM2KjHghPgwEBBwXhDn3efuT8r8+XAEDSTwo6S9////n+v//wZw4l6kpOU4NL0xFLowAUoxaFA4sWkBFyZqnMYYjkQhKTA0YJgQWuMjxJMkivAg2hgfgAKh//tQxBcAD+SlDhndAAFJkKJHuYAAIix4ccRqWAQYlSkAyM3TsIZoCWcER1zoyCSjQC/CDxgxRlzhUDKum38KgSJYTLWX8i0dZTXoL28qTVF84oD19XZwrdmf3z+TGW+fKuVpUST2IAZTlB4sVmFAAHAUODab8AAYCKUqmBgHXCYDABf8xCHFSBAOZ+uaAWmghSpnejtFDWDnk0XZlurWrhQiQ1f7VzjlbX445U9XHWOsq1nmX/+FvvU1bxjzZgNhAExsHRoXpRBQDGKg2joJAP/7UsQLg8mwhwoOZO0BMpDhQcydqKLphOq0kyIkUN4YuPLDrzCsxWJGak/MN1SoH7WWVt9vs3MckD1ezBcYc5WiE4v2MEc/3Ch2voNl8gCPcxUHTBoQHhUmCoIEJtWOUSyVPq3YRKodKuwFDNZuIqkLWPlKqbF9SwAa8ZdO93J43IV4iPIv/upmQEugnBi+pQSy/NGxU/aLqjAgChZIAAO3o5WjAZZbGyz5jGg+imxQQhAx2TwAWEFAHLXeIYPQZCcJfit73YyaBlsaFrxkF8Mc//tSxBwASiR7H0zh4alDkac1l7FnLOfFIjyBWzymobGtnHPDfx77koZwAeHhigaSiLbckaexEIaQ6DLDWSwy0pQZCaCwSAU3DrhnSqYKjOlWl9UzDFr86D4YjJcdKpFYHicZHS69SSueZWmMXCMTiSe+0ZRvVZXW93VtSUXH5TTmaDMdMTAQNwgSmhDQKqWjALR8LAI4AR5mBcsyHjMQB3VmqrqtaSdHoyEw9zOyxsyk/VDM01+G4OEJOPrPasbvdAKw2+gMrWqdGU/DOs0djg3/+1LEKQPJyIcGDu2nwUKQ4MHdSLgnL8OIIwdCpAiJAjMGmUsidO3IoaUXOlFB78aAQM9MAeoYTgbMdsV4m/poojTR+WgPkmgHeCPy0+xmTSl6nFJ009ApDvQfWYkEMWmn1zWcAOrAEFCNAYDgAog2UyCAF7y9dkkcFCUYSYx+hNmeqU1GklhIVRoKDHOfUxPG8WFrX9St3UGwX06Oyhza67imkKl1GY0n60SLmv57qAAMQjJ70VSA4aAP1MEAA8kEjOlDjMB46l+puASDUGtw/f/7UsQ3gUm4mQYOZm0BPxEjtY0xLAv/D8aVFuJy/KntJQ9josTpwBQybX/nS9Q4EA0K4jpDIwP778J5za/rxqZghcH1YA0JAroEyclGoymKAo+D0oxYRtAqCBwpc4GAmPsgJrInJnp2KkAMaROM1qXw72MkUN17xbRnwVASqFO9iyP2J691CfdHva9VoJbOa/IP515mp0cufGEowOLiyyYj7jKcveIEwCxBFBd5nW6csGriG4bnX+C60GinLofqUDWge0WNhUprD5iioFke7qDK//tSxEaDSfyHEC09FIE8kuCBvTWg9BaCgmpSbWoWZSf0xPn+YJfqDk80j0NSEGYu3DY6CGmINIqss9dULEIMbFZHVFKE1u3nDIVouEmYa5m/jcQXXSvm7XvA0QCnlufe39duk6XfMEsAEKeYQBJJ/PJwOlvYu+vkDCAI61xF11ja4qUuec6FIxw3GKJRsGAxrf0HhFzu5YbeOAQOP4LMA3pc5UZOtCgd3rWemeGFUgjqZd4vBxrfSMAupo6zgrg9X3JgUVFvNH6FEhWRCwz8E3P/+1LEVQPKKJcEDelNQUESoEG9RaCWuyogC5mwZODaY7DqlQiCpmGTmcAsOfmZl8jVOGyY1J23xlYUUGWYpqRuiocW7mkCjmPK1A4B5U9ROBFdq5mG8/rGog8hz2oLChoWeYMBo9qiWOFig2hDTEmFrsrXqgCPmwAcrYy+nh5iINTxKph7CHo67IJGjhwFi8JysUsRM3DMPfm9BFkYcVpDHAXn9YLjPrRBxmvucb89y6oBIRp5YDRgIAWnRQGgRz4W1d03XVkib8hvsNFH7g7Gdv/7UsRiA8oAiQIOaa0BTJSgAbe2wCYF7gobKI7EJl9QujA9KRZbzpZUNcRMTK9MHWWKSqOixDMz6xmHGpe6AVQ/hzU7QRaOCCRR2KLZdwQk0yGLFRrT7RNSbY6QM2Y17GctXuYyJIkU3Ubm9mL/jBVIlG5CBYWSgIcgClGaKqTKYOUNWZSkAvgSSepESAaT3ojcKKvmvL9FIAICp58wA4ZImJMHKdCIeagkZwcjMoaCiasj6gecoIxBiDX2VrKMAwYQiYgosRYjTyUpN6WSyGIc//tSxG4DyfSFAg3prQFMEqABjky4lj2lEncgdBgN0veJCKp/YDD3l3gYG+9QhZgJOKdCJQwCUFDIDATY4JZAgq72nguQrAW6TqmkfRISEG3ZL6v+huvmyWYTii8peR4qbFqYYnByJNzNfSGz2OETNmJZK9j603C4HfqVa4m6Sl6U15ULCDOxEMQIkDCgKApBYxJABJ2nqAKXJptNbmbgyyIGhCv0nWkkWak3BiUCORLiqLOQgPE5EKHdEyxMjxuSU9ii9S/ozr6XtaC/sFCMYML/+1LEeoHKAIUQrWEQgTkQYkGdMWiATIBQWpzGwUKAgAD8g4OBJIPm6zwEDRNyf8LEHAbFPU2fdmrPTGIf9lsdp4Yh8AkRhQimrEngiyU0gzceh2Ixt+qojdavkWkLOMPFzHAVpqMxiq4ceAMvBwdA7BlgxEOnwiSLUm1ZyACUCkKD61+CrztA9WQP1lBbugVMIxiwk4s1Lo90AOA2PV01xNp348X/6Z6oEm6qHmABMGKctXAC0PnbEZcoq2NBo2DIPHFnJZtFZtwDBXZOh3+Smv/7UsSJA8mwgxANZSfBPhBhgbyloGf4C0jRMipaDBuhxXs1i4l9ZPC5PsxmBzSXZjATllLx8HK78njyfzB1ZeIAAYFBERddgRgBVGjwJXdtwU9yUNGBdIYMDjJ3amaZUpq7YYdb6zFpfIDIDEfrUSktRuZxUzT67LK3fTMs/ugPgTH3nBUE1q4YNdMSRT8XM7wKJzCScYCHefYd0gUpStcyfKcaZp0ImRoAkDfyLySnN8fFkT+S+e1PhieGKtJOSdkAe9Ypcq3eM8cHDvKQug1I//tSxJiDycCNBg3lcIE+E2BBvLYQ1qcQhp1xZFCrUOApfL7vpUbzAisxtWRBMBExCJGF+BrA1ACCIwAGHQYhDkwYmEVC8QAIsO+k6oEYdkwldM0s92YMIgEiskv2lojINGLocutKFnPNGWFDwNz39qG6D08044oYbDsizC5yRUlnhZSHycMYsA+A+usyp02IYOFmpYCeUtul4ok3UwuJDi0gM/gYIALJpbViZUOaeNilv1GRg4HutXxrwgVEJnMCJnwGMqXFi5AeytUMhiw+mHr/+1LEp4PKNJsADmlNQUSTIAG9NahmqukLaa15kKKa+c/WJR4a1/5u8MHYH8a3mYxFjTUTNRgM2EpjMDIFEmZVQhroCHb3kbKVBiIpmVwSYYEQGuPC4QZB5x2MGXCFUAMKTDgJJUilbRm4rPGLSSZUq/IDVwz9XRQ3Y5/Imn/KqK3hK7kZHmJ0u0DToekzYG0Gb/I3BJYNTjSM4MJMMODKEI044MsAggVAQeZ4fGZERkAEMipk+CZCNg3B4wB6CIx20LJTJMYwceB3AcSGZdQWKv/7UsS0A8wQmPoN9guBYZLfga5I+MFrxEuRCnG5xRAj+Lxv2NGTepK/yjUZAABAackMGRlRq60ZiLI3mIFpiBabRaRDwQLMcdNUrNoBOGaNScHlZhEZk0QsKASUywNAxGZE5yplnUqnp2lwmEq364EQfW4YNrlRotUXalT/8H85tIGB0nRj6RlSQFGhgYCEA61OqAuSXNQMMuvgMbISWIsphqZC4M114WGsBXasKw+ORaGo1cYGIAZqU3Jr2TcGS3sv5cCKr1Iodf8I1fjTzcVV//tSxLWDzmSa/A5lL0FGEaHBvCmgERUPJgY4cazNZeMNjACgIArIIGTAVzqlSuMHAE4uMTLgBJjT+KbP01QxUFrUhd2tPsoEgU3ansLZINH4DTKwvkUwKwCiNesREuv1ifts4Leb3qHyXG84+ox8TDmlENND4ICphYAmDwAYDQQGFjA4bpizhg0PmuNuZxDq0ldsgvsoMTYkMuiVecbAPMJZSXazWxggdoS9lIO4d6YRADKIq0x0jb6ZgGolf0xcidd0xSqfqN32ajD6CNy0cxX/+1LEsQNKuH8UTekHwT4RoUGtoTgDETTFY/MWiEwaEjNAcaCChQYGCRVA5QFjN2OMXiYmABQAzUtwWsAtEuHCmIOBLE5xYXPRON5WBxwGE2tQIVyFMgKwCoO+shhs3OCOFI84MmbLfMBtm2T1GBoZ7+gYGBmJBZhROITo0kVBgKMEpiYQKAJhgCgoZStHBDSy24JPl6keRE5TJrz9R2HZSm0p7GmrWk0jK4WZSFFKsGEj+opmndRPP/OH/SN20gQMKGU6oYzDQVSeRCYmMoseA//7UsS8A8sImP4Oak0BcxNfgc1NoDrqHsIaWu4VBR2IOJ0vE2aVUQhQln9sYUY6ILMWcqTPT8BvjSi+bGjg4RFfGKJQjZ5NKX1Ef3H0lG8xNP0kIfAIpxISi7q0n2MAjfAwQJkw9BKgie5g4cxyACY8QztbEUzIGAye1S8nnWGUDIBjVLhMZFQo2sXZFGLrrGNAmD2pZiGNSsjzEcJ9tZkPJ9udFpP31kq9MAhcw2VAEG4Gbd6gYrwc2Hdi7+oGBcJmAMsacUogCNFhuKYL+Fr0//tSxL+Dy+SM/g5qTQFHEeEBvDWgD0r11oeZcRc7lmnq0gNBnrOOxHpLaq5op4e7OmA7jep8SZ98QZ95wehbXzE/gAyDQ4yqKRa5HB06iyxikUao6DWzC2AGtWrXBquKXAdRYNlYjFWcGRxpan5GdzgN3QguhwGlYV4OZ67LBytVY6QWq0x4tVmBH+spfpUxCAISD9Ed7IlOGAJlmJgAxiHVlKUgwJDE6lDFENg4WoYg/J5kVciwfCYrzMhGCqusevNmwIzk1dr/j+bLGcAUB63/+1LExQPJ7J0CLmWtEV0T34HcxaDnAyUdujIwXKa7SmSh7ZZDxcRt5mZOIgmjElC4MQHQCDaWYTBrWMK6gxhgPHY8gdCAQ9HRYJhbprINU+Gl33IG1KSzkdnNQt/ASTP64TrdtdkYtptIP3N7/cvIiWf48rrIE7NqBslWywbR1vFnv0IrABvwwAmbPqgLMLDPMkwBVxBgqAqHgJE8wjuEwWDkvIsHBFFWOGrIhfZRR1JtX8irvBG2eBZedIY2taQvlTp/EQq3/EUwmgMy70wqRv/7UsTPg4p8nvwOaa1BMpOgCcy1oJU9hyP6wvyXqLXyeoaAMwCA8VAVTaWl5jF4oDKkAFCVbVEwYAIiB43YgAx9AgOKuvRVE/TnMGPcmprrGl7VPv5QAYN2eQK6lI3KisCIkybLnyRABMSz6isDNNfGYlVeH9NvLhtlKniFgpEYACwGouggHDGtyjAsIC+6qK/FDAaD59CzZikByO8LhtpYMQDLFFHx27lemEA0y+GbFWKBUJML3zNAlrEYh5325mOgbqbvdoHYCDGK5c+bFQPi//tSxN0Dyvyc/A7qDQFjEx8BzSmwWo6F2Q6jANwtZ9RS9ZmdyKZBd0vaky0ovKZxU4ktVRQM7I6FAo2T/FgMQCFVRTeKSEVwA8899DhdlBgxiB28rtAQDzLVGVyixTt6VAo0Os3NcxRPYrax/5lOjXQSwhbwbxNfyj+VJg41KWlUGR1Zhec00uzD4JQccRuwFCZkZaHtNOYuDRZt0GtvgMchtVKaLOo8ZAv1O09iLggQe5+kBG6eUQMSC02aLt34NhS63GcEJXfWNcaPxWqPqNf/+1LE4oPLKJr6DumtQWQTHwHdNajnXMKgTMJwCMEQNSoSnJQKMRUmMRwGBwAqWvMHASYvqQe3koCiuFhkiCowVQIwO0BTVJcM8JWYIWK9rUtqUjq4JVa1scozDSAAiDrOdTIrABkSTaAcIPsx/WIQmt3ZITkf7nPzBwBJsvqBgWGKfZqpsIAVeOm3NeCpy3Bz1BiaTCknNbQwRlxRyV0lPYeF1pbTVaQLhAo6C5JJCuSAHH13H4jFa7atqlZHdHJoOrMsUEDAwAcsEhJKqoMXVf/7UsTnA8zEovAO7a2BW5ReQc0psBA0amGBiVAkJCaYgYssuDEqqoaqqqEJppAxyywSFVVRAxVUGBgWmGBiVgkJK0RAwcsiAMGPQuFlkQg5GkcCeWEEsiUEoLA8OZMNwy0SQKJAj4tizLvKlno0ooHHoAoSFlCwuGcJCrIqKcVFv4sK/xVv8WZxdmK9Yo39Quz9YpVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tSxOaDytii7g5qDUGNFFzB3cmoVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+1LE54MRIIrwTLB2STGLmURmGKhVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==', 'data:application/octet-stream;base64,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'],
          taps: ['data:application/octet-stream;base64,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', 'data:application/octet-stream;base64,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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU='],
          release: 'data:application/octet-stream;base64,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',
          drag: 'data:application/octet-stream;base64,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bfOBkY+g7iY9IZUWLhTw4gthM+dNEQNyOMglBgIDGkGRICj0zxiaPrIoHgyB2cyx/akam5bctVqa5D1DRWmmhYKjOlWQkAAAOMx5Yji70x02thOLMqMG8zD1zI4zYMVQMMAGWDMOwqg36KxlNNTTqTbiFI0xFQeONIstA0g1KjF3OdORriPBz7OilFM4i3MuYgO+ZgHZtK8yNQmVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVX/+1LEmgDMrGibDeslCXuMjeG+aMhVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7UsSVgcqgLg0P+6ogCgBAAbAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tSxKGDwAAAAAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+1LEoYPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==',
          crack: ['data:application/octet-stream;base64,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AiuKjTSMzYVxYwbEYjShSYEcLNgYNBpEBMyAGZ6iw4xwkwpweADh8oYMQMYNAspH0ONmFMmLNmJEjqMRozBhgMba4nGsOCBJlSAcXX3DanLKS6sUTLZ2qdU6/WnVojGHHVVhp5xoMhFG2lSl24nQPu3ZQdMF1Ielb+Km7EbManqj/Sl3Zyd7Qxllt05CpEqCIpRMH2VWIxqZKhknMm2ctqahEoau1HrNSyO51iaJCrNAiaxr7KV1XjL/+6LE8wCfHaL/TWE1g+Qw3cWdJniUbjbMgaFYleZaWytMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVS+xgwxhwhZowYIlHmmVmgPmoYgY8hkWSMSYAzYwRUAADMklTrZWQDQBm2hsxgUEmOTnElmuBlQUbm4eu0bcU6IXCBUCZ5ibymcGcdW0d24d3EevgeukbEsZlccOAAkoEOm2amaDmWcnOonIknUznw+nVvHh0HtxHPbGnRGlPBwsxQkCATDkg4k+DFgQUyFNDTc84ZNrjWg0oNIGLJGmZZmCAAoPIrIrJFNOrSILHOVwUZL4CgQHT0NO0pk0JNIvEps70alTtP1TQy5Lks5a67Lu2ZTayHio5iTagOhcGqSaq6qowW5BSdEiqiocg1pm1RuLg6Ya1poJN1Ts6HWka+8SsoVMQU1FMy4xMDBV//ugxIaD4FFe2g1hHIAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV', 'data:application/octet-stream;base64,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RNStbnZgCUyOJvwjNGQyNGhEAokTRSki0h9sas2hW7TUtWjGLNe7Mkv/+6DE7wGe3S8OzWWay+QooEWsJ5NPkCszEoOV5Yo2/xbfr4WP7/gBgAAITsJcj0nCikcfporLC6Tzt6piXIcdVS+jSDeLmlvVygQoGTC3FfZBk0HS5lTIi2yjxeItks6TF7kcpuMLCxiDWiI/SVwUxWGhUhpA37YmTVF3QG+jDUiXQdddL1JfAkBaJrstqP9Goal0pfUEgVjLKr8L/JrQTArIl2vy8TjTMVmnaEo96a8uQybFA9J0+SVNmb0H4JTQyeXHQSj6u1p6dZOnmly7zkxdlmn8dPraVzzlYCQAQHhKWutPJT1atowZDkIzx0JRkfY8zEVj6611ml1vQmK1ba20eZW1ZCgr31SEpG1LZO1VBYNWxc7DHIfuEP011lTMWqNzdNyG3X6oMjylsm2OAIdEt05FL1aU6lAVVlsrJUeUfWgxNoDJkxS5RruGtSaeRjdiH4L+mNoaNpnUARwGlQCJ9qhXU4MQg9rzIWiM7VYjkXBCpAokCPBMgpUVoS1EUga8GOELxx46wkWOGC4S8CG6kFvsubi3Bl7HVdKYqrM9XiwpjLPGluw78ORefkMPQy+zwvg8bwQRJRoqcD4eGw8DwPiANhwCgRBYHQdBwLiQJBkLAqHhoPh4uUXUXOFipQjMHyVEQkJYugNmSYhLFjpRGYNIVk00piUVVu000VaqTEFNRTMuMTD/+6DE8YIcGZ785+GR2+YtzxmcJ1kwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=', 'data:application/octet-stream;base64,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TP/lFaQCQCAAAAEQQV0cAg6zKiS7LzIBWSkRpxDIlhCrkuayXIJYUjn/+6DEEoAejWMumYyAA1Ilo+OfkAAZ1frMDVVPnhCJQgFEHKQ6iqMiigIKOGaA+oBLM3VuYi1F90AVUxxRdUzpTIzGvUTYqkstYmBW1MI9IhtYByBh7Gsah3ZsvKENVSybi2yQrMGoLKe+GXWMMYWNEr1DSiksmYhSPSRy8UtFVwICABWw0DTmBRySu057XQAmZx6izMbyAJ/FgphaLlP07WbwwiXy10qtLZrVaV5E/Gcw7l2Hoflv15b1lVPaxqw0/WX4VrdbOrhnj330s6yuWr/51L/Ndv5S7IMFirsFbudX//LDQAAAEjUAlE7DRBOhzDXElAng6hNWUM0xD5E8BpNaBkJiPDUYNKLlizKiKKKgw4CWZMJUIgNdw6UC84GZbkv5tBEycBbEAMEWWLTPUAUDRGQFmcWZB4cSh0NNYABoOG7cRVKAjAIKVGQmBrtgpLZWt3UvZAwF7WQvJJIGUpuZvLHn+iMIj784w0pk1tW5MJrzxpipEtEUyYNtsDjW7b+w7TVoZay5MohqNU0Mw7jlWtYS6VV6uW8M7PNU1N/PmssstVcsss+VQ0HECUGg6WTQT+88ltIAFgAAA+JT0y7MCu1E2uzEtjy5l1U9SBoOQBJzIepEAJyjbHVhpHcuZOVXQRAZTM0ALwRkbp2HWfSOCpAyhgqdYVRyphNqgTY9zPExWC3KMnL/+6DEKICYkY8JLDzXS06sz4WHj5nQGcAAkYu1Io0J3MczMX04VMaSOHyOFQzMMRma2Wr1eJ04tqhTqhL6WE3i5EpSiHTvZIz2b5YVa9YYsJ9BekZq2AS/9kjnokRRnDt7Uj6c5J2OIonEkjcJBWUSS8o+XjQUJRmfW/mkSJEiSJUS373OChsJtEZh5yWHMBWCUdWQstjbPHTdiB4TFozDTtOi8TwvU9LZGir6TSTJTaVXXYydqz3RWhfhq6sKKxe1DkkulQsRUaZpfIsqFTDCSRA6kgSVCDo0JiY6li/28ge3nRQMdJfi6lUVJMR3EBKgn5oHWhCrjQ3BHHSW4upmF/UaaQpDTePVEJ86EqdRfTuO86EuhJpEqJiUBOyaE2ISPokIsoyjDL4cZ9IUrWJua2qWSVqa2pdLleb3j+JPpY5GrWBgYIHHR0l//6yssByumV300qurplVqpsrVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU='],
          thud: 'data:application/octet-stream;base64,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dK1MisTQdHEuqqrNtXDetesNNdq18Mz1CrXNN5Q8Vr/KWEdVFm820b4T+T+aCK6Bg9pnmXIWgZdIr5k0BHFY/pjZBBmLiIAYfQo5gzCimEkHYYZ4OphaAMBggxgrAGneYEEl/TKdAsgNVDFB4aBUeQuQVCyqGjonak8Ohl5EE6Jic622jMZWQoGiwCjjEPCqxCgFRS6iJ6YCv2oQuUQE3F8HTdxs7BVzNFdt8otSrJoCYKjIoHxKCQCjQ2MDBOSrTZaQljhslIiqjbmqeysmo8lIiy6jbKJWrmyiTUbciVTYaQrLwaVTg9lpWp5krg9mSqSj2VrhrKyU8lGpxlK4bko19yVw2MlYgTDRExKIktyp//uixPYDIL1q1k9pE4vlr1TF7KW5YJoWpVBoatSxSpYr+qdoq1SUxVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ=='
        };
        var lastPressIdx = -1, lastCrackIdx = -1, lastTapIdx = -1, pressVoice = null;
        var pressSustained = false, lastDragSnd = 0, dragSndAcc = 0;
        var silentEl = null;

        var audioStatusEl = document.getElementById('audioStatus');
        function setAudioStatus(txt) { if (audioStatusEl) audioStatusEl.textContent = txt; }

        function loadBuffers() {
          if (!audioCtx || buffersReady) return;
          var jobs = [];
          function load(url) {
            return fetch(url).then(function (r) { return r.arrayBuffer(); })
              .then(function (ab) { return audioCtx.decodeAudioData(ab); })
              .catch(function () { return null; });
          }
          SND.press.forEach(function (u, i) { jobs.push(load(u).then(function (b) { buffers.press[i] = b; })); });
          SND.crack.forEach(function (u, i) { jobs.push(load(u).then(function (b) { buffers.crack[i] = b; })); });
          SND.taps.forEach(function (u, i) { jobs.push(load(u).then(function (b) { buffers.taps[i] = b; })); });
          jobs.push(load(SND.release).then(function (b) { buffers.release = b; }));
          jobs.push(load(SND.drag).then(function (b) { buffers.drag = b; }));
          jobs.push(load(SND.thud).then(function (b) { buffers.thud = b; }));
          Promise.all(jobs).then(function () {
            buffersReady = true;
            var ok = 0;
            buffers.press.forEach(function (b) { if (b) ok++; });
            buffers.crack.forEach(function (b) { if (b) ok++; });
            buffers.taps.forEach(function (b) { if (b) ok++; });
            if (buffers.release) ok++;
            if (buffers.drag) ok++;
            if (buffers.thud) ok++;
            if (ok === 0) setAudioStatus('Audio failed to load — check your network and refresh');
            else if (audioUnlocked) setAudioStatus('Sound ready · real recordings (CC0), deeper squeeze = louder');
          });
        }

        // MUST run synchronously inside a user-gesture handler.
        function unlockAudio() {
          // 1) Playback session first: this is what un-mutes the silent switch.
          try {
            if ('audioSession' in navigator) navigator.audioSession.type = 'playback';
          } catch (e) { /* non-iOS browsers: no-op */ }
          // 2) Create + resume the context inside the same gesture.
          if (!audioCtx) {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) { setAudioStatus('This browser does not support Web Audio'); return; }
            try { audioCtx = new AC({ latencyHint: 'interactive' }); }
            catch (e) { audioCtx = new AC(); }
            masterGain = audioCtx.createGain();
            masterGain.gain.value = state.volume;
            // gentle high-shelf cut across the whole mix: insurance so no
            // recording can ever turn shrill on small phone speakers
            var shelf = audioCtx.createBiquadFilter();
            shelf.type = 'highshelf'; shelf.frequency.value = 6800; shelf.gain.value = -2.0;
            var comp = audioCtx.createDynamicsCompressor();
            comp.threshold.value = -18; comp.ratio.value = 6;
            masterGain.connect(shelf); shelf.connect(comp); comp.connect(audioCtx.destination);
          }
          if (audioCtx.state === 'suspended') audioCtx.resume();
          // 3) iOS 15 fallback (no audioSession API): silent <audio> loop
          //    keeps the media channel warm in old webviews.
          if (!('audioSession' in navigator) && !silentEl) {
            silentEl = new Audio('data:application/octet-stream;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYyLjEyLjEwMgAAAAAAAAAAAAAA//tAwAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAoAAARCgAQEBYWHR0dIyMpKSkvLzU1NTs7QUFBSEhOTk5UVFpaWmBgZmZmbGxycnJ5eX9/f4WFi4uLkZGXl5ednaOjo6qqsLCwtra8vLzCwsjIyM7O1dXV29vh4eHn5+3t7fPz+fn5//8AAAAATGF2YzYyLjI4AAAAAAAAAAAAAAAAJAV8AAAAAAAAEQrbF3OAAAAAAAD/+xDEAAPAAAGkAAAAIAAANIAAAARMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EsQpg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EMRTg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sSxH0DwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sQxKcDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xLE0IPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EsTVg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sSxNWDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sQxNYDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xLE1YPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EsTVg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sSxNWDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sQxNYDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xLE1YPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EsTVg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sSxNWDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sQxNYDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xLE1YPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EsTVg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sSxNWDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sQxNYDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xLE1YPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EsTVg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sSxNWDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//sQxNYDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xLE1YPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EsTVg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sSxNWDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV');
            silentEl.loop = true; silentEl.volume = 0.01;
            var p = silentEl.play(); if (p && p.catch) p.catch(function () {});
          }
          audioUnlocked = true;
          loadBuffers();
          setAudioStatus('Sound on · squeeze to try it');
        }
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden && audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        });

        function pickIdx(len, last) {
          if (len <= 1) return 0;
          var i;
          do { i = Math.floor(Math.random() * len); } while (i === last);
          return i;
        }
        function fire(buf, opts) {
          if (!buf || !audioCtx || !masterGain) return null;
          var t = audioCtx.currentTime;
          var src = audioCtx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = opts.rate || 1;
          var g = audioCtx.createGain();
          // 10ms attack ramp on every voice: no click, no hard onset, even
          // when a buffer happens to start mid-waveform
          g.gain.setValueAtTime(0.001, t);
          g.gain.exponentialRampToValueAtTime(Math.max(0.0015, opts.gain), t + 0.010);
          if (opts.fadeOut) {
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.010 + opts.fadeOut);
            try { src.stop(t + 0.010 + opts.fadeOut + 0.05); } catch (e) {} // slice ends here, not at the buffer's end
          }
          if (opts.lp) {
            var lp = audioCtx.createBiquadFilter();
            lp.type = 'lowpass'; lp.frequency.value = opts.lp; lp.Q.value = 0.4;
            src.connect(lp); lp.connect(g);
          } else {
            src.connect(g);
          }
          g.connect(masterGain);
          src.start(t, opts.offset || 0);
          return { src: src, gain: g };
        }
        /* Sound design v4 — one gesture, one sound, nothing stacked:
           contact (short soft tap) -> press (ONE short wet squelch
           slice, fired once when the dent deepens) -> release (one soft
           pop). Holding still after the press slice decays = SILENCE:
           nothing loops and nothing sustains under a held finger.
           v3's bug, found by measurement: playPress played the full
           1.0–1.9 s MrFossy buffer, whose spectrum is a sustained
           broadband hiss (centroid 4049–4098 Hz, 54–56% of energy in
           4–8 kHz, steady across every 100ms window) — while holding,
           that IS the "air leaking" sound the user reported. The asset
           files are now baked through cascaded lowpasses (measured
           after processing: centroid 518–834 Hz, 98–100% of energy
           below 2 kHz, ≤0.3% above 4 kHz) and the runtime fires only a
           0.3–0.4 s slice of one. v3 also layered the crisp mode's
           wet-tissue thud under every air press — that leak is removed;
           the thud now sounds ONLY under crisp crack bursts, where it
           was calibrated. playbackRate stays within ±6% everywhere. */
        function stopVoice(v) {
          if (!v || !audioCtx) return;
          try {
            var t = audioCtx.currentTime;
            v.gain.gain.cancelScheduledValues(t);
            v.gain.gain.setValueAtTime(Math.max(0.001, v.gain.gain.value), t);
            v.gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
            v.src.stop(t + 0.06);
          } catch (e) {}
        }
        function playContact(depth) {
          if (!state.sound || !audioUnlocked || !buffersReady) return;
          var d = clamp(depth != null ? depth : 0.4, 0, 1);
          var idx = pickIdx(buffers.taps.length, lastTapIdx); lastTapIdx = idx;
          fire(buffers.taps[idx], { gain: 0.34 + d * 0.30, rate: 0.96 + Math.random() * 0.08 });
        }
        function playPress(opts) {
          opts = opts || {};
          if (!state.sound || !audioUnlocked || !buffersReady) return;
          var depth = clamp(opts.depth != null ? opts.depth : 0.5, 0, 1);
          stopVoice(pressVoice); // a new squeeze never piles onto the last one
          var idx = pickIdx(buffers.press.length, lastPressIdx); lastPressIdx = idx;
          var buf = buffers.press[idx];
          if (!buf) return;
          var rate = (1.0 - depth * 0.06) * (0.98 + Math.random() * 0.04);
          // ONE short slice, then silence: the press is an event, not a
          // sustained bed. No thud layer here — that is crisp mode's
          // soft-core body and does not belong under a plain squishy.
          pressVoice = fire(buf, {
            gain: 0.34 + depth * 0.42, rate: rate,
            offset: Math.random() * Math.max(0.05, buf.duration - 0.6),
            fadeOut: 0.30 + Math.random() * 0.12
          });
        }
        /* Low body of the press: 45t "wet squish 1" (Freesound 546086),
           measured centroid 169 Hz, 94% of energy below 500 Hz — the
           closest match to the soft-core thud measured in real wax
           videos (centroid 300–500 Hz, 80–92% below 500 Hz, 80–100ms).
           The asset is already low-passed at 1000 Hz and gained up at
           build time (the preview is ~-30 dB); here it is one short
           90–120ms slice, fired UNDER the crack bursts. A press without
           this layer has no low body and reads as plastic hiss. */
        function playThud(depth, volMul) {
          if (!state.sound || !audioUnlocked || !buffersReady || !buffers.thud) return;
          var d = clamp(depth != null ? depth : 0.5, 0, 1);
          fire(buffers.thud, {
            gain: (0.30 + d * 0.35) * (volMul || 1),
            rate: 0.96 + Math.random() * 0.05,
            offset: Math.random() * 0.12,
            fadeOut: 0.09 + Math.random() * 0.03,
            lp: 1000
          });
        }
        function playCrack(depth, layers) {
          if (!state.sound || !audioUnlocked || !buffersReady) return;
          // Built from MEASURED YouTube audio this time (2 wax-cracking
          // videos, 140 s, frame-by-frame spectral analysis), not from
          // text descriptions: one press = TWO layers at once —
          // (1) soft-core thud: centroid 300–500 Hz, 80–100ms;
          // (2) shell bursts: clusters of 60–70ms broadband bursts,
          // only 2–3 per second, centroid 2.4–3.0 kHz, ~60% of energy
          // in 1–4 kHz, ~2% above 8 kHz.
          // "Plastic being squeezed" measured as the exact inverse:
          // centroid 4–7 kHz, most energy above 4 kHz, no low body
          // (the old Fupicat crackle: centroid 7210 Hz, 88% above
          // 4 kHz). The previous build also pitched slices up to
          // 1.18x and stacked 3–5 ticks 30–70ms apart — thinner and
          // denser than the real thing, i.e. dandruff for the ears.
          // Source now: Zott820 "Wet Crunching 2" (Freesound 655707,
          // sweet-pepper crunch, measured burst 76ms, centroid
          // 3804 Hz, 40% in 2–4 kHz — closest of 14 candidates),
          // pre-filtered with a 6 kHz lowpass at build time to pull
          // the centroid toward ~3.2 kHz, plus a runtime 6 kHz
          // lowpass per voice as insurance.
          playThud(depth, 1);
          var n = Math.max(1, Math.min(3, layers || 2));
          for (var i = 0; i < n; i++) {
            (function (k) {
              var idx = pickIdx(buffers.crack.length, lastCrackIdx); lastCrackIdx = idx;
              var buf = buffers.crack[idx];
              if (!buf) return;
              var go = function () {
                fire(buf, {
                  gain: (0.24 + depth * 0.30) * (0.8 + Math.random() * 0.4),
                  rate: 0.98 + Math.random() * 0.07,
                  offset: Math.random() * Math.max(0.05, buf.duration - 0.2),
                  fadeOut: 0.06 + Math.random() * 0.015,
                  lp: 6000
                });
              };
              // bursts arrive 2–3 per second in the real videos:
              // stagger 110–200ms, never the old 30–70ms machine-gun
              if (k === 0) go(); else setTimeout(go, (110 + Math.random() * 90) * k);
            })(i);
          }
        }
        function playDrag() {
          if (!state.sound || !audioUnlocked || !buffersReady || !buffers.drag) return;
          // short slice only: the raw drag buffer measured centroid
          // 3973 Hz (a sustained rub-hiss); the baked file is lowpassed
          // to centroid 557 Hz and each knead tick plays ~0.18 s of it
          fire(buffers.drag, { gain: 0.16, rate: 0.92 + Math.random() * 0.08, offset: Math.random() * 0.2, fadeOut: 0.18 });
        }
        // strength: release energy 0..1; held: seconds held (longer = bigger)
        // Release in the measured videos is a soft, low, wet "pff":
        // centroid ~1000 Hz, 60% of energy below 500 Hz — NOT a clean
        // UI pop (the old Qvantor bubble pop measured spectral flatness
        // 0.000, a pure sine; deleted). Source now: florianreichelt
        // "multiple bubbles bursting" (Freesound 683100), measured pop
        // 35ms, centroid 618 Hz. Exactly ONE short slice per release,
        // kept quiet.
        function playRelease(strength, held) {
          if (!state.sound || !audioUnlocked || !buffersReady) return;
          var s = clamp(strength || 0.4, 0.1, 1);
          var h = Math.min(1, (held || 0) / 1.2);
          stopVoice(pressVoice); pressVoice = null;
          if (buffers.release) {
            fire(buffers.release, {
              gain: 0.16 + s * 0.16 + h * 0.05,
              rate: 0.96 + Math.random() * 0.06,
              offset: Math.random() * 0.35,
              fadeOut: 0.05 + Math.random() * 0.03,
              lp: 3800
            });
          }
        }

        /* ================= interaction =================
           one pointer on toy  : press (hold) / drag-knead / tap-poke
           one pointer off toy : rotate
           two pointers        : pinch-stretch, volume preserving */
        var raycaster = new THREE.Raycaster();
        var pointer = new THREE.Vector2();
        var pointers = new Map();
        var pressing = false, rotating = false;
        var grabLocal = null, anchorLocal = null, grabWorld = null;
        var dragDelta = new THREE.Vector3(); // accumulated local-space knead pull
        var downTime = 0, downX = 0, downY = 0, movedMax = 0;
        var pressStartDepth = 0, crackTickAt = 0;
        var userInteracted = false;
        var pinch = { active: false, startDist: 0, s: 1, sVel: 0, target: 1, axis: new THREE.Vector3(1, 0, 0) };
        var dragPlane = new THREE.Plane();
        var tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();

        function setPointer(e) {
          var r = renderer.domElement.getBoundingClientRect();
          pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
          pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
        }
        function pickToy(e) {
          if (!mesh) return null;
          setPointer(e);
          raycaster.setFromCamera(pointer, camera);
          var hits = raycaster.intersectObject(mesh);
          return hits.length ? hits[0] : null;
        }
        function worldOnPlane(e, plane, out) {
          setPointer(e);
          raycaster.setFromCamera(pointer, camera);
          return raycaster.ray.intersectPlane(plane, out);
        }
        // world-space delta -> mesh local (geometry) space delta
        function worldDeltaToLocal(d, out) {
          out.copy(d).applyQuaternion(tmpQ.copy(group.quaternion).invert());
          out.x /= mesh.scale.x; out.y /= mesh.scale.y; out.z /= mesh.scale.z;
          return out;
        }
        var tmpQ = new THREE.Quaternion();

        var el = renderer.domElement;
        el.style.touchAction = 'none';
        el.addEventListener('pointerdown', function (e) {
          unlockAudio(); // synchronous in the gesture: playback session set before resume
          userInteracted = true;
          hint.style.opacity = '0';
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          try { el.setPointerCapture(e.pointerId); } catch (err) {}
          if (pointers.size === 2) {
            // second finger lands: switch to pinch, cancel press/rotate
            pressing = false; rotating = false;
            var pts = Array.from(pointers.values());
            pinch.active = true;
            pinch.startDist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
            pinch.target = pinch.s;
            return;
          }
          var hit = pickToy(e);
          downTime = performance.now(); downX = e.clientX; downY = e.clientY; movedMax = 0;
          if (hit) {
            pressing = true;
            grabWorld = hit.point.clone();
            grabLocal = mesh.worldToLocal(hit.point.clone());
            anchorLocal = grabLocal.clone();
            dragDelta.set(0, 0, 0);
            pressStartDepth = pressDepthNow;
            crackTickAt = 0;
            pressSustained = false;
            impulseAt(grabLocal, 0.9, 1, true, 0.16);
            if (tet && state.toy === 'salmon') {
              tet.creepOn = true;
              tetAnchorP = anchorLocal.clone();
              tetNormal = (hit.face && hit.face.normal) ? hit.face.normal.clone().normalize() : new THREE.Vector3(0, 0, 1);
              tetDrag.set(0, 0, 0);
              tetPressT0 = performance.now();
              tetGrabObj = tetMakeGrab(tetAnchorP, 0.55);
              tetImpulse(tetAnchorP, tetNormal, -0.7, 0.5);
            }
            // Every press opens with the soft contact sound only; the long
            // squeeze joins once the dent actually deepens (animate loop).
            // The old build guessed "tap" from the time since the previous
            // press (<260ms) and swapped samples — fast repeat presses got
            // the wrong sound entirely. That heuristic is gone.
            if (state.mode === 'crisp') {
              // no wet contact squelch under a wax shell: the first crack
              // is the measured pair — low thud + 2 short crunch bursts
              applyCrack(grabLocal, 0.85); spawnShards(grabWorld, grabLocal, 2);
              playCrack(0.5, 2);
            } else {
              playContact(0.4);
            }
            state.squishCount++;
            document.getElementById('statCount').textContent = state.squishCount;
          } else {
            rotating = true;
          }
        });
        el.addEventListener('pointermove', function (e) {
          if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch.active && pointers.size === 2) {
            var pts = Array.from(pointers.values());
            var dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
            pinch.target = clamp(dist / pinch.startDist, 0.55, 1.9);
            // pinch axis in local space, from the two rays at toy depth
            var depthC = camera.position.distanceTo(group.position);
            setPointer({ clientX: pts[0].x, clientY: pts[0].y });
            raycaster.setFromCamera(pointer, camera);
            raycaster.ray.at(depthC, tmpV);
            setPointer({ clientX: pts[1].x, clientY: pts[1].y });
            raycaster.setFromCamera(pointer, camera);
            raycaster.ray.at(depthC, tmpV2);
            tmpV2.sub(tmpV);
            if (tmpV2.lengthSq() > 1e-6) {
              worldDeltaToLocal(tmpV2.normalize(), pinch.axis);
              pinch.axis.normalize();
            }
            return;
          }
          if (pressing) {
            movedMax = Math.max(movedMax, Math.hypot(e.clientX - downX, e.clientY - downY));
            // knead: pull the grabbed patch along the drag, on the camera plane
            camera.getWorldDirection(tmpV3);
            dragPlane.setFromNormalAndCoplanarPoint(tmpV3, grabWorld);
            if (worldOnPlane(e, dragPlane, tmpV)) {
              tmpV.sub(grabWorld); // world delta since last move
              if (tmpV.lengthSq() > 1e-8) {
                // knead sound: soft squelch ticks while the hand actually
                // travels — distance-accumulated and time-throttled, so a
                // still hold stays silent and a fast rub can't machine-gun
                dragSndAcc += tmpV.length();
                var nowM = performance.now();
                if (dragSndAcc > 0.14 && nowM - lastDragSnd > 170) { playDrag(); dragSndAcc = 0; lastDragSnd = nowM; }
                worldDeltaToLocal(tmpV, tmpV2);
                dragDelta.add(tmpV2);
                grabWorld.copy(grabWorld).add(tmpV);
              }
            }
            var hit = pickToy(e);
            if (hit) { grabLocal = mesh.worldToLocal(hit.point.clone()); grabWorld = hit.point.clone(); }
          } else if (rotating && pointers.size === 1) {
            var prev = el._lastRot || { x: e.clientX, y: e.clientY };
            group.rotation.y += (e.clientX - prev.x) * 0.008;
            group.rotation.x += (e.clientY - prev.y) * 0.005;
            group.rotation.x = clamp(group.rotation.x, -0.6, 0.6);
            el._lastRot = { x: e.clientX, y: e.clientY };
          }
        });
        function endPointer(e) {
          pointers.delete(e.pointerId);
          if (pinch.active) {
            if (pointers.size < 2) { pinch.active = false; pinch.target = 1; }
            return;
          }
          if (pressing && grabLocal) {
            var held = (performance.now() - downTime) / 1000;
            var isTap = held < 0.25 && movedMax < 8;
            if (isTap) {
              // poke: sharp inward impulse + whole-body squash bounce.
              // No release sound here: the contact sound already covered
              // the poke — a second sound on release made taps sound doubled
              impulseAt(grabLocal, 4.2, 1, true, 0.30);
              if (tet && state.toy === 'salmon' && tetAnchorP) tetImpulse(tetAnchorP, tetNormal, -2.6, 0.5);
              squashVel -= 4.4;
            } else {
              var strength = clamp(pressDepthNow * 1.4, 0.15, 1);
              impulseAt(grabLocal, 3.4 + strength * 3.4, 1.3, false, 0);
              if (tet && state.toy === 'salmon' && tetAnchorP) tetImpulse(tetAnchorP, tetNormal, 0.9, 0.55);
              squashVel += 3.0 * strength;
              playRelease(strength, held);
            }
          }
          pressing = false; rotating = false;
          el._lastRot = null;
        }
        el.addEventListener('pointerup', endPointer);
        el.addEventListener('pointercancel', endPointer);

        /* ================= ui wiring ================= */
        var toyBtns = document.querySelectorAll('.toy-btn');
        for (var tb = 0; tb < toyBtns.length; tb++) {
          toyBtns[tb].addEventListener('click', function () { unlockAudio(); buildToy(this.getAttribute('data-toy')); });
        }
        buildToy('dumpling');

        var modeBadge = document.getElementById('modeBadge');
        function setMode(m) {
          state.mode = m;
          document.getElementById('modeAir').setAttribute('aria-pressed', m === 'air' ? 'true' : 'false');
          document.getElementById('modeCrisp').setAttribute('aria-pressed', m === 'crisp' ? 'true' : 'false');
          modeBadge.textContent = m === 'air' ? 'Air mode' : 'Crisp mode';
          applyGloss();
        }
        document.getElementById('modeAir').addEventListener('click', function () { setMode('air'); });
        document.getElementById('modeCrisp').addEventListener('click', function () { setMode('crisp'); });

        function bindSlider(id, outId, fn) {
          var rng = document.getElementById(id), out = document.getElementById(outId);
          rng.addEventListener('input', function () { out.textContent = rng.value; fn(rng.value / 100); });
        }
        bindSlider('rngFirm', 'outFirm', function (v) { state.firmness = v; });
        bindSlider('rngPersist', 'outPersist', function (v) { state.persist = v; });
        bindSlider('rngGloss', 'outGloss', function (v) { state.gloss = v; applyGloss(); });

        var sw = document.getElementById('swSound');
        sw.addEventListener('click', function () {
          unlockAudio();
          state.sound = !state.sound;
          sw.setAttribute('aria-checked', state.sound ? 'true' : 'false');
          if (state.sound) { setAudioStatus('Sound on · squeeze to try it'); playRelease(0.6, 0.3); }
          else setAudioStatus('Sound off');
        });

        document.getElementById('btnReset').addEventListener('click', function () {
          if (tet) { tet.pos.set(tet.rest); tet.prev.set(tet.rest); tet.vel.fill(0); tet.anchor.set(tet.rest); tet.anchorVel.fill(0); tetAuto = null; }
          if (body) { body.plastic.fill(0); body.off.fill(0); body.vel.fill(0); body.crack.fill(0); body.crackDir.fill(0); body.region.fill(0); body.ooze.fill(0); refreshColors(); }
          pressDepthNow = 0;
          crackOpen = 0;
          state.maxDepthSeen = 0;
          document.getElementById('statDepth').textContent = '0%';
          squashVel += 3.0;
        });

        // programmatic squish (also gives the audit something to see)
        function autoSquish() {
          if (!mesh || !body) return;
          var p = new THREE.Vector3(0.22, 0.28, 0.52); // ON the front surface of all three toys — the old (0.25,0.30,0.93) floated ~0.3 in front of the dumpling, so the demo crack barely formed (v10 probe shot)
          if (tet && state.toy === 'salmon') {
            // virtual thumb: a 1.8 s press-and-release through the same
            // grab machinery a real finger uses, so the demo shows the
            // real dent, bulge and slow rebound
            tet.creepOn = true;
            tetAuto = { t0: performance.now(), until: performance.now() + 1800, center: p.clone(), normal: p.clone().normalize(), grab: tetMakeGrab(p, 0.55) };
            state.squishCount++;
            document.getElementById('statCount').textContent = state.squishCount;
            if (state.mode === 'crisp') { applyCrack(p, 0.8); setTimeout(function () { playCrack(0.7, 2); }, 160); }
            else { playContact(0.5); setTimeout(function () { playPress({ depth: 0.8 }); }, 100); setTimeout(function () { playRelease(0.7, 0.45); }, 1500); }
            return;
          }
          impulseAt(p, 4.6, 1.1, true, 0.5);
          squashVel -= 2.4;
          var wp = p.clone(); mesh.localToWorld(wp);
          if (state.mode !== 'crisp') {
            playContact(0.5);
            setTimeout(function () { playPress({ depth: 0.8 }); }, 100);
          }
          if (state.mode === 'crisp') { applyCrack(p, 0.8); applyCrack(p, 0.66); spawnShards(wp, p, 2); setTimeout(function () { playCrack(0.7, 2); }, 160); } // two passes ≈ one real press-and-hold (the hold loop re-applies applyCrack every ~0.4 s)
          state.squishCount++;
          document.getElementById('statCount').textContent = state.squishCount;
          setTimeout(function () {
            impulseAt(p, 3.2, 1.3, false, 0);
            squashVel += 1.6;
            playRelease(0.7, 0.45);
          }, 420);
        }
        document.getElementById('btnAuto').addEventListener('click', function () { unlockAudio(); autoSquish(); });

        bindSlider('rngVol', 'outVol', function (v) {
          state.volume = v;
          if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(v, audioCtx.currentTime, 0.02);
        });
        function testSound() {
          unlockAudio();
          var tries = 0;
          (function go() {
            if (buffersReady) {
              playContact(0.55);
              setTimeout(function () { playPress({ depth: 0.85 }); }, 240);
              setTimeout(function () { playCrack(0.85, 3); }, 800);
              setTimeout(function () { playRelease(0.85, 0.8); }, 1300);
            } else if (++tries < 15) setTimeout(go, 120);
            else setAudioStatus('Audio still loading — try again in a second');
          })();
        }
        document.getElementById('btnTestSound').addEventListener('click', testSound);
        document.getElementById('btnSoundTest').addEventListener('click', testSound);

        /* ================= resize ================= */
        function resize() {
          var w = stage.clientWidth, h = stage.clientHeight;
          if (!w || !h) return;
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        window.addEventListener('resize', resize);
        resize();

        /* ================= main loop ================= */
        var clock = new THREE.Clock();
        var statEl = document.getElementById('statDepth');
        var statTick = 0;

        /* Start the loop via rAF only: the first frame compiles the big
           transmission shader, which must not run inside the parser-blocking
           script — on slow software WebGL it would stall DOMContentLoaded. */
        function animateKickoff() { requestAnimationFrame(animate); }

        function animate() {
          requestAnimationFrame(animate);
          var dt = Math.min(clock.getDelta(), 0.033);
          var t = clock.elapsedTime;
          if (!body || !curGeo) { renderer.render(scene, camera); return; }

          // pinch stretch spring (elastic return to 1 when released)
          pinch.sVel += (-70 * (pinch.s - pinch.target) - 9 * pinch.sVel) * dt;
          pinch.s += pinch.sVel * dt;
          pinch.s = clamp(pinch.s, 0.4, 2.2);
          var pinchPerp = 1 / Math.sqrt(pinch.s);
          var ax = pinch.axis.x, ay = pinch.axis.y, az = pinch.axis.z;

          // spring constants from sliders — retuned from "melted playdough"
          // to firm foam: high base stiffness so the first touch already
          // pushes back, moderate damping (ζ≈0.7) so the rebound is quick
          // with a slight overshoot instead of a slow ooze back
          var k = 14 + state.firmness * 44;        // ~40 at default
          var c = 5 + state.firmness * 8;          // ~10 at default
          var kQuad = 3.2;                          // progressive resistance: pushback grows with depth²
          var maxDent = 0.52 + (1 - state.firmness) * 0.30;
          var recovery = 0.5 + Math.pow(1 - state.persist, 1.6) * 7.5;
          var pDecay = Math.exp(-recovery * dt);
          var r = grabRadius();
          var r2 = r * r * 0.35;
          var pressingNow = pressing && grabLocal && anchorLocal;
          // press force fades as the dent nears max depth: fast smooth sink
          // at first, then it firms up — you feel the toy resist, not clay give
          var depthRatio = clamp(pressDepthNow / maxDent, 0, 1);
          var pressAcc = pressingNow ? 64 * Math.min(1, (performance.now() - downTime) / 160) * Math.max(0.06, 1 - depthRatio * depthRatio) : 0;
          var plasticRate = state.mode === 'crisp' ? 1.8 : 0.55;
          var hasDrag = dragDelta.lengthSq() > 1e-10;
          // shell plates gape open while you press into the cracked face,
          // and settle to slightly-open when you let go (the fracture
          // itself stays until reset — real wax does not heal)
          var crackTarget = state.mode === 'crisp' ? (pressingNow ? 0.55 + depthRatio * 0.65 : 0.5) : 0; // released wax stays visibly gaped (0.35 nearly closed the v10 crack)
          crackOpen += (crackTarget - crackOpen) * Math.min(1, dt * 7);

          var posAttr = curGeo.attributes.position;
          var arr = posAttr.array;
          var curMax = 0;
          if (tet && state.toy === 'salmon') {
            curMax = stepSalmonTet(dt, arr, t);
          } else {
          var base = body.base, nrm = body.nrm, off = body.off, vel = body.vel, pl = body.plastic;
          var ozA = body.ooze;
          var ozDecay = Math.exp(-0.05 * dt); // core relaxes back very slowly
          var curMax = 0;
          var gx = pressingNow ? anchorLocal.x : 0, gy = pressingNow ? anchorLocal.y : 0, gz = pressingNow ? anchorLocal.z : 0;

          for (var i = 0; i < body.count; i++) {
            var ix = i * 3, iy = ix + 1, iz = ix + 2;
            var nx = nrm[ix], ny = nrm[iy], nz = nrm[iz];

            if (pressingNow) {
              var dx = base[ix] - gx, dy = base[iy] - gy, dz = base[iz] - gz;
              var d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < r2 * 9) {
                var fall = Math.exp(-d2 / r2);
                if (fall > 0.01) {
                  // push inward toward the center, dent-then-rebound via the spring
                  var pa = pressAcc * fall * dt;
                  vel[ix] -= nx * pa; vel[iy] -= ny * pa; vel[iz] -= nz * pa;
                  pl[i] = Math.min(1, pl[i] + fall * plasticRate * dt);
                  if (hasDrag) { // knead pull on the same grabbed patch
                    off[ix] += dragDelta.x * fall * 2.3 * 0.5;
                    off[iy] += dragDelta.y * fall * 2.3 * 0.5;
                    off[iz] += dragDelta.z * fall * 2.3 * 0.5;
                  }
                }
              }
              // rim bulge: flesh displaced by the dent wells up in a ring
              // around the press point — local volume compensation, so the
              // press reads as a dent with a raised rim, not the whole toy
              // swelling up
              var distR = Math.sqrt(d2);
              if (distR > r * 0.85 && distR < r * 2.1) {
                var rimD = distR - r * 1.3;
                var rimF = Math.exp(-(rimD * rimD) / (r * r * 0.30));
                var rp = pressAcc * rimF * 0.16 * dt;
                vel[ix] += nx * rp; vel[iy] += ny * rp; vel[iz] += nz * rp;
              }
              if (state.mode === 'crisp' && d2 < 2.02) {
                // soft core wells up THROUGH THE CRACK LINES first of
                // all: growth is weighted by the vertex's crack amount,
                // so the core bulges out of the opened grooves (where a
                // real wax toy shows its filling) instead of lifting the
                // whole pressed face like a swelling
                var fallO = Math.exp(-d2 / 0.224);
                if (fallO > 0.01) ozA[i] = Math.min(1, ozA[i] + fallO * dt * 2.4 * oozeMul * (0.15 + 0.85 * body.crack[i]));
              }
            }
            pl[i] *= pDecay;
            ozA[i] *= ozDecay;

            // per-vertex spring with velocity + progressive stiffening:
            // the deeper a vertex is pushed, the harder it pushes back
            var od2 = off[ix] * off[ix] + off[iy] * off[iy] + off[iz] * off[iz];
            var kk = k * (1 + kQuad * Math.min(od2, 0.8));
            vel[ix] += (-kk * off[ix] - c * vel[ix]) * dt;
            vel[iy] += (-kk * off[iy] - c * vel[iy]) * dt;
            vel[iz] += (-kk * off[iz] - c * vel[iz]) * dt;
            off[ix] += vel[ix] * dt;
            off[iy] += vel[iy] * dt;
            off[iz] += vel[iz] * dt;
            // clamp offsets so a hard knead can't tear the surface
            var ol2 = off[ix] * off[ix] + off[iy] * off[iy] + off[iz] * off[iz];
            if (ol2 > 0.72) {
              var os = 0.85 / Math.sqrt(ol2);
              off[ix] *= os; off[iy] *= os; off[iz] *= os;
            }

            // compose: rest + elastic + plastic dent + core ooze lift + idle breathing
            var dentD = pl[i] * maxDent;
            var ozLift = ozA[i] * 0.22 * oozeMul;
            // crisp shell plates: grooves sink, plates lift — and as of
            // v11 the surface also separates LATERALLY along each crack
            // line (crackDir, stored by applyCrack). The v10 probe
            // screenshot showed why lift alone failed: every plate rose
            // together on a smooth falloff, no gap ever opened, and on
            // the pale dough the whitening had no contrast — the crack
            // read as a few dark scratches. Now the two sides of a line
            // move apart by up to ~0.06 each at full crackOpen, the
            // groove sinks 0.045 and plates lift 0.07: a real opening
            // with raised lips, shaded by the recomputed normals.
            var shellDisp = 0, gapX = 0, gapY = 0, gapZ = 0;
            if (state.mode === 'crisp' && crackOpen > 0.01) {
              shellDisp = body.region[i] * (1 - body.crack[i]) * 0.07 * crackOpen - body.crack[i] * 0.045 * crackOpen;
              var gs = body.crack[i] * 0.06 * crackOpen;
              if (gs > 0.0005) {
                gapX = body.crackDir[ix] * gs; gapY = body.crackDir[iy] * gs; gapZ = body.crackDir[iz] * gs;
              }
            }
            var inward = -(off[ix] * nx + off[iy] * ny + off[iz] * nz);
            var tot = dentD + Math.max(0, inward);
            if (tot > curMax) curMax = tot;
            var px = base[ix] + off[ix] + gapX + nx * (ozLift - dentD + shellDisp) + Math.sin(t * 2.2 + base[iy] * 3.0) * 0.019;
            var py = base[iy] + off[iy] + gapY + ny * (ozLift - dentD + shellDisp);
            var pz = base[iz] + off[iz] + gapZ + nz * (ozLift - dentD + shellDisp) + Math.cos(t * 1.9 + base[iy] * 2.6) * 0.015;

            // pinch: stretch along axis, squash perpendicular, volume preserved
            if (pinch.s !== 1) {
              var dpar = px * ax + py * ay + pz * az;
              px = ax * dpar * pinch.s + (px - ax * dpar) * pinchPerp;
              py = ay * dpar * pinch.s + (py - ay * dpar) * pinchPerp;
              pz = az * dpar * pinch.s + (pz - az * dpar) * pinchPerp;
            }
            arr[ix] = px; arr[iy] = py; arr[iz] = pz;
          }
          if (hasDrag) dragDelta.set(0, 0, 0);
          }
          posAttr.needsUpdate = true;
          curGeo.computeVertexNormals();
          pressDepthNow = curMax;

          // the long squeeze sound joins once, when the dent deepens past
          // the contact stage — a press is contact -> squeeze -> release
          if (pressing && !pressSustained && curMax > 0.16) {
            pressSustained = true;
            // crisp mode gets NO long wet squelch under the crackle —
            // that was exactly the "plastic being squeezed" sound the
            // user rejected; thud + sparse bursts only
            if (state.mode === 'crisp') playCrack(clamp(curMax / 0.7, 0.25, 1), 2);
            else playPress({ depth: clamp(curMax / 0.7, 0.25, 1) });
          }

          // crisp: while you hold, the fracture keeps spreading across the
          // face — more crack lines, more shards, more crackle layers
          if (pressing && state.mode === 'crisp' && curMax > 0.13) {
            crackTickAt -= dt;
            if (crackTickAt <= 0) {
              var depth01 = clamp(curMax / 0.8, 0, 1);
              playCrack(depth01, curMax > 0.45 ? 2 : 1);
              if (anchorLocal) applyCrack(anchorLocal, 0.62 + depth01 * 0.38);
              if (grabWorld) spawnShards(grabWorld, anchorLocal, 1);
              crackTickAt = 0.34 + Math.random() * 0.16;
            }
          }
          if (pressing) squashVel -= dt * 1.7; // gentler: whole-body squash is seasoning, the local dent is the main event
          if (state.mode === 'crisp') refreshColors(); // ooze tint grows/relaxes over time

          // whole-body squash spring: py = 1+sq, pxz = 1/sqrt(py)
          // stiffer + lightly damped: snaps back with a bounce, no wallow
          squashVel += (-120 * squash - 8.5 * squashVel) * dt;
          squash += squashVel * dt;
          squash = clamp(squash, -0.5, 0.42);
          var py2 = 1 + squash;
          var pxz = 1 / Math.sqrt(Math.max(0.4, py2));
          if (pxz > 1.05) pxz = 1.05; // cap sideways spread: pressing must never read as the toy inflating
          group.scale.set(pxz, py2, pxz);

          // idle life
          if (!userInteracted) group.rotation.y = Math.sin(t * 0.35) * 0.35;
          group.position.y = Math.sin(t * 1.4) * 0.015;

          // shell flakes: PEEL off the crack (hinge up around one torn
          // edge), curl free, drop, then gather into one small pile —
          // at no point do they burst off the face as dust
          for (var p = 0; p < shards.length; p++) {
            var sh = shards[p];
            if (!sh.active) continue;
            sh.t += dt; sh.life -= dt;
            var sm2 = sh.mesh;
            if (sh.life <= 0) { sh.active = false; sm2.visible = false; continue; }
            if (sh.phase === 0) {
              // peel: still attached, rotating up around the hinge edge
              // while the free edge lifts off the shell surface
              sh.peelT += dt / sh.peelDur;
              var pk = Math.min(1, sh.peelT);
              var ease = pk * pk * (3 - 2 * pk);
              sm2.position.copy(sh.basePos).addScaledVector(sh.nrm, ease * 0.10);
              sm2.quaternion.copy(sh.baseQ);
              sm2.rotateOnWorldAxis(sh.hinge, sh.peelDir * ease * 1.25);
              if (pk >= 1) {
                sh.phase = 1;
                sh.vel.copy(sh.nrm).multiplyScalar(0.22);
                sh.vel.y -= 0.05;
                sh.angVel.set((Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 3.2);
              }
            } else if (sh.phase === 1) {
              sh.vel.y -= 4.6 * dt;
              sm2.position.addScaledVector(sh.vel, dt);
              sm2.rotateX(sh.angVel.x * dt); sm2.rotateY(sh.angVel.y * dt); sm2.rotateZ(sh.angVel.z * dt);
              if (sm2.position.y < -0.90) {
                sm2.position.y = -0.90;
                sh.phase = 2;
                if (!sh.landed) { sh.landed = true; pileCount++; }
              }
            } else {
              // rest: glide into the little pile in front of the toy and
              // stack a hair higher with each flake that joins it
              var pileY = -0.93 + Math.min(10, pileCount) * 0.006;
              tmpV.set(0.30 + sh.pileOff.x, pileY, 0.95 + sh.pileOff.z);
              sm2.position.lerp(tmpV, Math.min(1, dt * 2.6));
              sh.angVel.multiplyScalar(Math.max(0, 1 - dt * 5));
              sm2.rotateX(sh.angVel.x * dt); sm2.rotateZ(sh.angVel.z * dt);
            }
            if (sh.life < 0.5) sm2.material.opacity = Math.max(0, sh.life / 0.5);
          }

          // stats (throttled)
          if (++statTick % 12 === 0) {
            var pct = Math.round(clamp(curMax / 0.85, 0, 1) * 100);
            if (pct > state.maxDepthSeen) state.maxDepthSeen = pct;
            statEl.textContent = state.maxDepthSeen + '%';
          }

          renderer.render(scene, camera);
        }
        animateKickoff();

        // bake the PMREM environment once the page is alive (see initEnvironment)
        setTimeout(initEnvironment, 80);

        // opening demo squish (visual only — no gesture yet, so iOS stays silent by design)
        setTimeout(autoSquish, 900);
      })();
    