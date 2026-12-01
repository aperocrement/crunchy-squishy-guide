/* The toys themselves: soft-body cage -> skinned surface -> three.js.
 *
 * One controller per stage element:
 *   <div class="stage" data-squishy="dumpling" data-count="#statCount"></div>
 *
 * Kinds: dumpling, soap (reusable crunch) and goose-egg / sweet-potato /
 * pineapple-bun / milk-brick / oreo (one-time wax crack).
 */
(function () {
  'use strict';

  var TAU = Math.PI * 2;

  /* ---------------------------------------------------------------- shapes
     All shapes are defined on the unit sphere: point(dir, r) with r = radius
     fraction, so cage, skin and shell all come from one function. */
  function polarShape(fn) {
    return {
      point: function (d, r) {
        return fn(d[0], d[1], d[2], r);
      }
    };
  }

  var SHAPES = {
    dumpling: polarShape(function (x, y, z, r) {
      var phi = Math.atan2(z, x);
      var up = Math.max(y, 0);
      // seven pleats pinched at the top of the bun, tucked ends, flat pan bottom
      var ridge = 0.5 + 0.5 * Math.cos(7 * phi);
      var amp = 0.30 * Math.pow(up, 1.6);
      var rad = 1 + amp * ridge;
      var wide = 1 + 0.15 * Math.pow(1 - y, 2);
      var taper = 1 - 0.12 * Math.pow(Math.abs(x), 4);
      var px = x * r * rad * wide * 1.30 * taper;
      var pz = z * r * rad * wide * 0.94;
      var py = y * r * (y < 0 ? 0.50 : 1.02) + 0.07 * Math.pow(up, 2.2) * ridge;
      var pinch = 0.94 + 0.06 * Math.abs(Math.cos(phi));
      return [px * pinch, py, pz];
    }),
    soap: polarShape(function (x, y, z, r) {
      var edge = 1 + 0.12 * (1 - y * y) * (1 - z * z);
      return [x * r * 1.34 * edge, y * r * 0.62, z * r * 0.80 * edge];
    }),
    'goose-egg': polarShape(function (x, y, z, r) {
      var egg = 1 + 0.16 * (1 - y * y);
      return [x * r * 0.86 * egg, y * r * 1.16, z * r * 0.86 * egg];
    }),
    'sweet-potato': polarShape(function (x, y, z, r) {
      var lump = 1 + 0.06 * Math.cos(3.1 * Math.atan2(z, x)) * (1 - y * y);
      return [x * r * 1.42 * lump, y * r * 0.72, z * r * 0.86 * lump];
    }),
    'pineapple-bun': polarShape(function (x, y, z, r) {
      var phi = Math.atan2(z, x), th = Math.acos(Math.max(-1, Math.min(1, y)));
      var grid = 1 + 0.035 * Math.sin(7 * phi) * Math.sin(6 * th);
      return [x * r * 1.06 * grid, y * r * 0.94, z * r * 1.06 * grid];
    }),
    'milk-brick': polarShape(function (x, y, z, r) {
      return [x * r * 1.18, y * r * 0.74, z * r * 0.78];
    }),
    oreo: polarShape(function (x, y, z, r) {
      return [x * r * 1.12, y * r * 0.44, z * r * 1.12];
    })
  };

  var TOYS = {
    dumpling: {
      label: 'Dumpling', shape: 'dumpling', kind: 'squish',
      color: 0xf3e7d2, sheen: 0xfff6e8, roughness: 0.72, clearcoat: 0.75,
      cage: { edgeAlpha: 6, volAlpha: 0.002, damping: 5.5, pinDepth: 0.16 },
      shelf: 'steamer'
    },
    soap: {
      label: 'Soap', shape: 'soap', kind: 'squish',
      color: 0xe8a3b0, sheen: 0xffd9df, roughness: 0.36, clearcoat: 1,
      cage: { edgeAlpha: 4, volAlpha: 0.0015, damping: 4.5, pinDepth: 0.06 },
      shelf: 'tile'
    },
    'goose-egg': { label: 'Goose Egg', shape: 'goose-egg', kind: 'wax', color: 0xf6efe0 },
    'sweet-potato': { label: 'Sweet Potato', shape: 'sweet-potato', kind: 'wax', color: 0xc9763f },
    'pineapple-bun': { label: 'Pineapple Bun', shape: 'pineapple-bun', kind: 'wax', color: 0xe8b96a },
    'milk-brick': { label: 'Milk Brick', shape: 'milk-brick', kind: 'wax', color: 0xf4ece0 },
    oreo: { label: 'Oreo', shape: 'oreo', kind: 'wax', color: 0x4a3428 }
  };

  var sound = null;
  function kit() {
    if (!sound) sound = new window.SoundKit();
    return sound;
  }

  /* --------------------------------------------------------------- helpers */
  function envTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.00, '#e8f0ff');
    grad.addColorStop(0.35, '#ffffff');
    grad.addColorStop(0.58, '#ffe9c8');
    grad.addColorStop(0.80, '#b08a63');
    grad.addColorStop(1.00, '#3a2a1e');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 64);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.ellipse(34, 14, 22, 9, 0, 0, Math.PI * 2); g.fill();
    var t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function softShadowTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(0,0,0,0.42)');
    rg.addColorStop(0.55, 'rgba(0,0,0,0.16)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function Stage(el) {
    this.el = el;
    this.kind = el.getAttribute('data-squishy');
    this.def = TOYS[this.kind];
    if (!this.def) return;
    var countSel = el.getAttribute('data-count');
    var depthSel = el.getAttribute('data-depth');
    this.countEl = countSel ? document.querySelector(countSel) : null;
    this.depthEl = depthSel ? document.querySelector(depthSel) : null;
    this.fragments = [];
    this.freshBtn = document.querySelector('[data-fresh="' + this.kind + '"]');
    this.presses = 0;
    this.t = 0;
    this.memory = 0.564;         // seconds for the visible dent to fall to 10%
    this.memT = 99;
    this.topIdx = -1;
    this.bodyR = 1;
    this.state = 'live';
    this._visible = true;

    if (!this._webgl()) { el.classList.add('stage-failed'); return; }
    this._build();
    this._bind();
    var self = this;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        self._visible = entries[0].isIntersecting;
      }, { threshold: 0.15 }).observe(el);
    }
    this._loop();
  }

  Stage.prototype._webgl = function () {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  };

  Stage.prototype._build = function () {
    var w = this.el.clientWidth || 340, h = this.el.clientHeight || 340;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.el.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 20);
    var dist = w / h < 0.85 ? 5.5 : 4.9;
    this.camera.position.set(0, 0.34, dist);
    this.camera.lookAt(0, -0.18, 0);

    this.scene.environment = envTexture();
    if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = 0.85;
    this.scene.add(new THREE.HemisphereLight(0xfff3e2, 0x2b1b16, 0.75));
    var key = new THREE.DirectionalLight(0xfff0d8, 2.4);
    key.position.set(2.2, 4.2, 2.8); this.scene.add(key);
    var rim = new THREE.DirectionalLight(0x9fc4ff, 0.9);
    rim.position.set(-2.6, 1.4, -2.2); this.scene.add(rim);
    var fill = new THREE.PointLight(0xffffff, 2.6, 12, 2);
    fill.position.set(0, 1.6, 2.6); this.scene.add(fill);

    var shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, depthWrite: false, opacity: 0.75 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.02;
    this.scene.add(shadow);

    if (this.def.shelf === 'steamer') this.scene.add(this._steamer());
    if (this.def.shelf === 'tile') this.scene.add(this._tile());

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this._buildSkin();
    if (this.def.kind === 'wax') this._buildShell();
    this._fit();
  };

  /* every toy gets the same on-screen footprint, sitting on the shelf */
  Stage.prototype._fit = function () {
    this.skinGeo.computeBoundingBox();
    var bb = this.skinGeo.boundingBox;
    var size = new THREE.Vector3();
    bb.getSize(size);
    var s = 1.86 / Math.max(size.x, size.y, size.z);
    this.group.scale.setScalar(s);
    this.group.position.y = -0.99 - bb.min.y * s;
    var hiY = -1e9, hiI = -1;
    for (var vi = 0; vi < this.skinBase.length / 3; vi++) {
      if (this.skinBase[3 * vi + 1] > hiY) { hiY = this.skinBase[3 * vi + 1]; hiI = vi; }
    }
    this.topIdx = hiI;
    this.bodyR = Math.max(0.001, hiY - bb.min.y);
    this.topBaseY = hiY;
    if (location.search.indexOf('debug') >= 0) console.log('FIT', this.kind, 'minY', bb.min.y.toFixed(3), 'size', size.x.toFixed(2), size.y.toFixed(2), 's', s.toFixed(3), 'posY', this.group.position.y.toFixed(3));
  };

  Stage.prototype._steamer = function () {
    var g = new THREE.Group();
    var mat = new THREE.MeshPhysicalMaterial({ color: 0xd8b98c, roughness: 0.78, metalness: 0.02, clearcoat: 0.3 });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.085, 18, 72), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.04;
    g.add(ring);
    return g;
  };

  Stage.prototype._tile = function () {
    var mat = new THREE.MeshPhysicalMaterial({ color: 0xf7f0e6, roughness: 0.62, clearcoat: 0.25 });
    var m = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.14, 0.1, 64), mat);
    m.position.y = -1.08;
    return m;
  };

  /* The visible skin, welded to the cage with bilinear weights. */
  Stage.prototype._buildSkin = function () {
    var def = this.def;
    var shape = SHAPES[def.shape];
    this.shape = shape;
    this.body = new window.SoftBody(shape, def.cage || {});
    for (var s = 0; s < 200; s++) this.body.step();

    var seg = this.def.kind === 'wax' ? 40 : 56;
    var geo = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
    var pos = geo.attributes.position;
    var n = pos.count;
    var base = new Float32Array(3 * n);
    var off = new Float32Array(3 * n);
    var ids = [], wts = [];
    var mem = new Float32Array(3 * n);

    var v = new THREE.Vector3();
    for (var i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      var theta = Math.acos(Math.max(-1, Math.min(1, v.y)));
      var phi = Math.atan2(v.z, v.x);
      var p = shape.point([v.x, v.y, v.z], 1);
      base[3 * i] = p[0]; base[3 * i + 1] = p[1]; base[3 * i + 2] = p[2];
      var bind = this.body.skinWeights(theta, phi);
      ids.push(bind.ids); wts.push(bind.w);
      var cx = 0, cy = 0, cz = 0;
      for (var k = 0; k < bind.ids.length; k++) {
        var id = bind.ids[k], w = bind.w[k];
        cx += this.body.rest[3 * id] * w;
        cy += this.body.rest[3 * id + 1] * w;
        cz += this.body.rest[3 * id + 2] * w;
      }
      off[3 * i] = p[0] - cx; off[3 * i + 1] = p[1] - cy; off[3 * i + 2] = p[2] - cz;
    }

    var arr0 = geo.attributes.position.array;
    for (var q = 0; q < base.length; q++) arr0[q] = base[q];
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    this.skinBase = base; this.skinOff = off; this.skinIds = ids; this.skinW = wts; this.skinMem = mem;

    var mat = new THREE.MeshPhysicalMaterial({
      color: def.color,
      roughness: def.roughness === undefined ? 0.55 : def.roughness,
      clearcoat: def.clearcoat === undefined ? 0.8 : def.clearcoat,
      clearcoatRoughness: 0.22,
      sheen: 0.6,
      sheenColor: new THREE.Color(def.sheen || 0xffffff),
      sheenRoughness: 0.7
    });
    this.skinMat = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.group.add(this.mesh);
    this.skinGeo = geo;
  };

  Stage.prototype._buildShell = function () {
    var shellScale = 1.035;
    var geo = new THREE.SphereGeometry(1, 44, 30);
    var pos = geo.attributes.position, v = new THREE.Vector3();
    for (var i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      var p = this.shape.point([v.x, v.y, v.z], shellScale);
      pos.setXYZ(i, p[0], p[1], p[2]);
    }
    geo.computeVertexNormals();
    this.shellMat = new THREE.MeshPhysicalMaterial({
      color: this.def.color, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.3
    });
    this.shell = new THREE.Mesh(geo, this.shellMat);
    this.group.add(this.shell);
    this.shellGeo = geo;

    this.coreMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7e6c9, roughness: 0.66, clearcoat: 0.35, sheen: 0.5, sheenColor: 0xfff0d0
    });
    this.coreMesh = new THREE.Mesh(geo.clone(), this.coreMat);
    this.coreMesh.scale.set(1.02, 0.86, 1.02);
    this.coreMesh.visible = false;
    this.group.add(this.coreMesh);

    this.cracks = new THREE.Group();
    this.cracks.visible = false;
    for (var c = 0; c < 4; c++) {
      var pts = [];
      var a0 = TAU * c / 4 + 0.3;
      for (var t = 0; t <= 14; t++) {
        var phi = a0 + (t / 14 - 0.5) * 0.9 + Math.sin(t * 2.1 + c) * 0.05;
        var theta = 0.35 + 0.9 * (t / 14) + Math.sin(t * 1.7 + c) * 0.03;
        var dir = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
        var p2 = this.shape.point(dir, shellScale + 0.004);
        pts.push(new THREE.Vector3(p2[0], p2[1], p2[2]));
      }
      var lg = new THREE.BufferGeometry().setFromPoints(pts);
      this.cracks.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x3a2a22, transparent: true, opacity: 0 })));
    }
    this.group.add(this.cracks);

    this.fragments = [];
    this.shelfY = -1.0;
  };

  Stage.prototype._spawnFragments = function () {
    var pieces = 5;
    var R = (this.bodyR || 1) * 0.40;
    var mat = this.shellMat.clone();
    mat.roughness = Math.min(1, mat.roughness + 0.15);
    var inner = new THREE.MeshPhysicalMaterial({ color: 0xe6cfae, roughness: 0.95, clearcoat: 0.05 });

    for (var i = 0; i < pieces; i++) {
      var ang = TAU * i / pieces + Math.random() * 0.25;
      var lift = 0.25 + Math.random() * 0.35;         // height on the body, 0 = base
      var rr = R * (0.85 + Math.random() * 0.3);

      // one chunky shard: flat-ish, thick, irregular edges
      var g = new THREE.IcosahedronGeometry(rr * 0.78, 1);
      var pos = g.attributes.position, v = new THREE.Vector3();
      for (var j = 0; j < pos.count; j++) {
        v.fromBufferAttribute(pos, j);
        var k = 1 + (Math.random() - 0.5) * 0.28;
        pos.setXYZ(j, v.x * k, v.y * 0.30 * (1 + (Math.random() - 0.5) * 0.5), v.z * k);
      }
      g.computeVertexNormals();

      var m = new THREE.Mesh(g, mat);
      var core = new THREE.Mesh(g, inner);
      core.scale.setScalar(0.96);
      m.add(core);

      m.position.set(
        Math.cos(ang) * R * 2.05,
        -0.72 + lift * 0.9,
        Math.sin(ang) * R * 2.05
      );
      m.rotation.set((Math.random() - 0.5) * 0.7, ang, (Math.random() - 0.5) * 0.7);

      m.userData.vel = new THREE.Vector3(Math.cos(ang), 0.1, Math.sin(ang))
        .multiplyScalar(0.35 + Math.random() * 0.45);
      m.userData.spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2.2);
      m.userData.landed = false;
      this.group.add(m);
      this.fragments.push(m);
    }
  };

  /* ---------------------------------------------------------- interaction */
  Stage.prototype._bind = function () {
    var self = this;
    var el = this.el;
    var ray = new THREE.Raycaster();
    var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
    var pt = new THREE.Vector3();

    function toWorld(ev) {
      var r = self.renderer.domElement.getBoundingClientRect();
      var nx = ((ev.clientX - r.left) / r.width) * 2 - 1;
      var ny = -(((ev.clientY - r.top) / r.height) * 2 - 1);
      ray.setFromCamera({ x: nx, y: ny }, self.camera);
      if (!ray.ray.intersectPlane(plane, pt)) return null;
      return pt.clone();
    }

    function down(ev) {
      ev.preventDefault();
      kit().unlock();
      if (self.state === 'cracked') return;
      var w = toWorld(ev);
      self.pressing = true;
      self.pressStart = performance.now();
      self.pressDepth = 0;
      self.fingerX = w ? w.x : 0;
      self.fingerZ = w ? w.z : 0;
      self.presses++;
      if (self.countEl) self.countEl.textContent = String(self.presses);
      var f = self.body.finger;
      f.active = true;
      f.r = 0.30;
      f.x = self.fingerX;
      f.z = self.fingerZ;
      f.y = self.topBaseY + 0.32;
      kit().press(0.8);
      self.lastCrack = performance.now();
      el.classList.add('pressing');
    }

    function move(ev) {
      if (!self.pressing) return;
      var w = toWorld(ev);
      if (!w) return;
      self.fingerX = w.x; self.fingerZ = w.z;
      var f = self.body.finger;
      f.vx = 0; f.vz = 0; f.x = w.x; f.z = w.z;
    }

    function up(ev) {
      if (!self.pressing) return;
      self.pressing = false;
      if (ev && ev.preventDefault) ev.preventDefault();
      var held = performance.now() - self.pressStart;
      self.body.finger.active = false;
      el.classList.remove('pressing');

      if (self.def.kind === 'wax' && self.state === 'live') {
        if (held < 260) { kit().tap(); self.wobble = 0.35; }
        else if (held > 300) self._crack();
        return;
      }
      if (held < 260) { kit().tap(); self.wobble = 0.4; }
      else kit().release();
    }

    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    if (this.freshBtn) {
      this.freshBtn.addEventListener('click', function () { self._fresh(); });
    }
    if (location.search.indexOf('sim') >= 0) {
      setTimeout(function () {
        self.pressing = true;
        self.pressStart = performance.now();
        self.pressDepth = 0;
        var f = self.body.finger;
        f.active = true; f.r = 0.30; f.x = 0; f.z = 0; f.y = self.topBaseY + 0.32;
        self.presses = 1;
        if (self.countEl) self.countEl.textContent = '1';
        for (var i = 0; i < 150; i++) self._update(1 / 60);
        self._visible = true;
        if (self.def.kind === 'wax' && location.search.indexOf('crack') >= 0) {
          self.body.finger.active = false;
          self.pressing = false;
          self._crack();
          for (var j = 0; j < 90; j++) self._update(1 / 60);
        }
        self.renderer.render(self.scene, self.camera);
      }, 400);
    }
    if (location.search.indexOf('autopress') >= 0) {
      setTimeout(function () {
        var r = self.renderer.domElement.getBoundingClientRect();
        self.el.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + r.width * 0.5, clientY: r.top + r.height * 0.42, bubbles: true }));
      }, 500);
    }
    el.addEventListener('squishy:reset', function () { self._fresh(); });
  };

  Stage.prototype._crack = function () {
    if (this.state !== 'live') return;
    this.state = 'cracked';
    kit().wax();
    if (navigator.vibrate) { try { navigator.vibrate(1); } catch (e) { } }
    this.shell.visible = false;
    this.coreMesh.visible = true;
    if (!this.crackedLabel) {
      var lab = document.createElement('span');
      lab.className = 'cracked-label';
      lab.textContent = 'Cracked';
      this.el.appendChild(lab);
      this.crackedLabel = lab;
    }
    this.crackedLabel.style.opacity = '1';
    this.cracks.visible = false;
    this._spawnFragments();
    this.el.classList.add('cracked');
    if (this.freshBtn) { this.freshBtn.disabled = false; this.freshBtn.hidden = false; }
  };

  Stage.prototype._fresh = function () {
    var self = this;
    this.state = 'live';
    this.fragments.forEach(function (m) { self.group.remove(m); m.geometry.dispose(); m.material.dispose(); });
    this.fragments = [];
    this.shell.visible = true;
    this.coreMesh.visible = false;
    this.cracks.visible = false;
    this.cracks.children.forEach(function (l) { l.material.opacity = 0; });
    this.el.classList.remove('cracked');
    if (this.freshBtn) this.freshBtn.disabled = true;
    if (this.def.kind === 'wax') {
      this.body = new window.SoftBody(this.shape, { edgeAlpha: 3, volAlpha: 0.0022, damping: 6 });
      for (var i = 0; i < 200; i++) this.body.step();
      this.skinMem.fill(0);
    }
  };

  /* --------------------------------------------------------------- frame */
  Stage.prototype._resize = function () {
    var w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  Stage.prototype._loop = function () {
    var self = this;
    var last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!self._visible) return;
      if (self.el.clientWidth !== self._lastW || self.el.clientHeight !== self._lastH) {
        self._lastW = self.el.clientWidth; self._lastH = self.el.clientHeight;
        self._resize();
      }
      self._update(dt);
      self.renderer.render(self.scene, self.camera);
    }
    requestAnimationFrame(frame);
  };

  Stage.prototype._update = function (dt) {
    var body = this.body, f = body.finger;

    if (this.pressing) {
      var maxDepth = 0.72 * this.bodyR;
      this.pressDepth = Math.min(maxDepth, (this.pressDepth || 0) + dt * maxDepth * 0.75);
      f.y = this.topBaseY + f.r + 0.02 - this.pressDepth;
      if (this.def.kind === 'wax' && this.state === 'live') {
        var held = performance.now() - this.pressStart;
        if (held > 320) this.cracks.visible = true;
        if (this.cracks.visible) {
          this.cracks.children.forEach(function (l) {
            l.material.opacity = Math.min(0.55, l.material.opacity + dt * 2.2);
          });
        }
      }
      if (this.def.kind === 'squish' && performance.now() - (this.lastCrack || 0) > 380) {
        kit().extraCrack();
        this.lastCrack = performance.now();
      }
    } else if (f.active === false) {
      f.y += dt * 4;
    }

    this._acc = (this._acc || 0) + dt;
    var step = 1 / 120, guard = 0;
    while (this._acc >= step && guard < 8) { body.step(); this._acc -= step; guard++; }

    this._skinUpdate(dt);

    for (var i = 0; i < this.fragments.length; i++) {
      var m = this.fragments[i];
      if (m.userData.landed) continue;
      m.userData.vel.y -= 1.15 * dt;
      m.position.addScaledVector(m.userData.vel, dt);
      m.rotation.x += m.userData.spin.x * dt;
      m.rotation.y += m.userData.spin.y * dt;
      m.rotation.z += m.userData.spin.z * dt;
      if (m.position.y < this.shelfY + 0.02) {
        m.position.y = this.shelfY + 0.02;
        m.userData.vel.set(0, 0, 0);
        m.userData.landed = true;
        m.rotation.z = (Math.random() - 0.5) * 0.35;
      }
    }

    if (this.wobble > 0) {
      this.group.rotation.z = Math.sin(performance.now() / 40) * this.wobble * 0.05;
      this.wobble *= Math.exp(-dt * 5);
      if (this.wobble < 0.002) { this.wobble = 0; this.group.rotation.z = 0; }
    }
  };

  Stage.prototype._skinUpdate = function (dt) {
    var pos = this.body.pos, ids = this.skinIds, wts = this.skinW, base = this.skinBase, off = this.skinOff;
    var mem = this.skinMem;
    var geo = this.skinGeo, arr = geo.attributes.position.array;
    var pressed = this.pressing;
    var n = arr.length / 3;

    /* release: one damped bounce, ~1.3 s back to 10 % with a small overshoot */
    var amp = 1;
    if (!pressed) {
      this.memT += dt;
      amp = Math.exp(-this.memT / 0.52) * Math.cos((Math.PI * 2 * this.memT) / 2.2);
      if (Math.abs(amp) < 0.004 && this.memT > 1.2) { amp = 0; this.memT = 99; }
    } else {
      this.memT = 0;
    }

    for (var i = 0; i < n; i++) {
      var idl = ids[i], wl = wts[i];
      var dx = 0, dy = 0, dz = 0;
      for (var k = 0; k < idl.length; k++) {
        var id = idl[k], w = wl[k];
        dx += pos[3 * id] * w; dy += pos[3 * id + 1] * w; dz += pos[3 * id + 2] * w;
      }
      var sx = dx + off[3 * i], sy = dy + off[3 * i + 1], sz = dz + off[3 * i + 2];

      if (pressed) {
        mem[3 * i] = sx - base[3 * i];
        mem[3 * i + 1] = sy - base[3 * i + 1];
        mem[3 * i + 2] = sz - base[3 * i + 2];
      } else {
        mem[3 * i] *= (i === 0 ? 1 : 1);
      }
    }

    /* lateral push-out: whatever goes down has to go sideways */
    var dentSig = 0;
    if (this.topIdx >= 0) dentSig = -mem[3 * this.topIdx + 1] / (this.bodyR || 1);
    if (dentSig < 0) dentSig = 0;
    var bulgeK = 0.25 * dentSig;

    for (var j = 0; j < n; j++) {
      var bx = base[3 * j], by = base[3 * j + 1], bz = base[3 * j + 2];
      var mx = mem[3 * j] * amp, my = mem[3 * j + 1] * amp, mz = mem[3 * j + 2] * amp;
      var fall = 1 - Math.min(1, Math.abs(by) / (0.55 * (this.bodyR || 1)));
      var grow = 1 + bulgeK * amp * fall;
      arr[3 * j] = (bx + mx) * grow;
      arr[3 * j + 1] = by + my;
      arr[3 * j + 2] = (bz + mz) * grow;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();

    var dent = -mem[3 * (this.topIdx >= 0 ? this.topIdx : 0) + 1];
    if (this.depthEl && this.pressing) {
      this.depthEl.textContent = Math.min(100, Math.round((dent / (0.42 * this.bodyR)) * 100)) + '%';
    }
  };

  /* ------------------------------------------------------------------ boot */
  function boot() {
    var stages = document.querySelectorAll('[data-squishy]');
    Array.prototype.forEach.call(stages, function (el) {
      try { new Stage(el); } catch (e) {
        el.classList.add('stage-failed');
        if (window.console) console.warn('stage failed', e && (e.stack || e.message || e));
      }
    });

    var bar = document.querySelector('.sound-bar');
    if (bar) {
      var toggle = bar.querySelector('[data-sound-toggle]');
      var volume = bar.querySelector('[data-volume]');
      if (toggle) toggle.addEventListener('click', function () {
        var on = toggle.getAttribute('aria-pressed') !== 'true';
        toggle.setAttribute('aria-pressed', String(on));
        toggle.textContent = on ? '🔊' : '🔇';
        kit().setEnabled(on);
      });
      if (volume) volume.addEventListener('input', function () { kit().setVolume(parseFloat(volume.value)); });
    }

    var hint = document.querySelector('[data-sound-hint]');
    if (hint) {
      window.addEventListener('pointerdown', function once() {
        hint.classList.add('gone');
        window.removeEventListener('pointerdown', once);
      }, { once: true });
    }

    var reset = document.querySelector('[data-reset]');
    if (reset) reset.addEventListener('click', function () {
      document.querySelectorAll('[data-squishy]').forEach(function (el) {
        el.dispatchEvent(new CustomEvent('squishy:reset'));
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
