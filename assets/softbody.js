/* Volumetric soft body for the crunchy squishy toys.
 *
 * The skin you see is skinned to a tetrahedral cage: 216 particles on three
 * spherical shells, ~840 tetrahedra, solved with XPBD. Nothing is displaced
 * per-vertex; the cage carries the volume, and the surface follows the cage.
 *
 *   - volume modulus high  -> pressing redistributes the fill, it never squashes it
 *   - shear modulus low    -> it folds and wrinkles instead of behaving like rubber
 *   - damping high         -> gooey return, no buzz
 *
 * Works head-lessly: `node tools/sim_test.js` measures the feel without a browser.
 * Browser: window.SoftBody. Node: module.exports.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SoftBody = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SHELLS = [0.34, 0.68, 0.94];
  const RINGS = 7;
  const LON = 10;
  const PER_SHELL = RINGS * LON + 2;
  const N = SHELLS.length * PER_SHELL;

  function dirOf(theta, phi) {
    const st = Math.sin(theta);
    return [st * Math.cos(phi), Math.cos(theta), st * Math.sin(phi)];
  }
  function nodeId(s, ring, lon) { return s * PER_SHELL + ring * LON + ((lon % LON) + LON) % LON; }
  function poleId(s, top) { return s * PER_SHELL + RINGS * LON + (top ? 0 : 1); }
  function ringTheta(k) { return Math.PI * (k + 1) / (RINGS + 1); }
  function lonPhi(l) { return 2 * Math.PI * l / LON; }

  function shapePoint(shape, dir, r) {
    if (shape.point) return shape.point(dir, r);
    const R = shape.radial ? shape.radial(dir) * r : r;
    return [dir[0] * R, dir[1] * R, dir[2] * R];
  }

  function tetVolume(p, i0, i1, i2, i3) {
    const ax = p[3 * i1] - p[3 * i0], ay = p[3 * i1 + 1] - p[3 * i0 + 1], az = p[3 * i1 + 2] - p[3 * i0 + 2];
    const bx = p[3 * i2] - p[3 * i0], by = p[3 * i2 + 1] - p[3 * i0 + 1], bz = p[3 * i2 + 2] - p[3 * i0 + 2];
    const cx = p[3 * i3] - p[3 * i0], cy = p[3 * i3 + 1] - p[3 * i0 + 1], cz = p[3 * i3 + 2] - p[3 * i0 + 2];
    return (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }

  function SoftBody(shape, opts) {
    this.shape = shape || { radial: function () { return 1; } };
    const P = this.params = Object.assign({
      hz: 120,
      substeps: 4,
      edgeIters: 2,
      volIters: 3,
      edgeAlpha: 0.06,     // XPBD compliance (larger = softer shear)
      volAlpha: 0.0015,    // near incompressible
      damping: 6.5,        // per second
      gravity: 0.03,
      velSmooth: 0.30,
      maxSpeed: 2.2,
      maxCorrection: 0.012,
      padCurve: 0.55,      // finger pad dome height (1/curvature)
      fingerFriction: 0.30,
      pinDepth: 0.10       // fraction of height pinned to the shelf
    }, opts || {});

    const n = N;
    this.pos = new Float32Array(3 * n);
    this.rest = new Float32Array(3 * n);
    this.vel = new Float32Array(3 * n);
    this.prev = new Float32Array(3 * n);
    this.invMass = new Float32Array(n).fill(1);
    this.pinned = new Uint8Array(n);

    this._build();

    this.heat = 0;               // press intensity 0..1, used for skin shading
    this.finger = {
      active: false, x: 0, y: 5, z: 0, r: 0.44, vx: 0, vy: 0, vz: 0,
      padCurve: P.padCurve
    };
    this.time = 0;
  }

  SoftBody.prototype._build = function () {
    const P = this.params, shape = this.shape, n = N;
    const pos = this.pos;

    // ---- particles -------------------------------------------------------
    for (let s = 0; s < SHELLS.length; s++) {
      const rf = SHELLS[s];
      for (let k = 0; k < RINGS; k++) {
        const theta = ringTheta(k);
        for (let l = 0; l < LON; l++) {
          const phi = lonPhi(l);
          const dir = dirOf(theta, phi);
          const id = nodeId(s, k, l);
          const p = shapePoint(shape, dir, rf);
          pos[3 * id] = p[0]; pos[3 * id + 1] = p[1]; pos[3 * id + 2] = p[2];
        }
      }
      [true, false].forEach(function (top) {
        const id = poleId(s, top);
        const p = shapePoint(shape, [0, top ? 1 : -1, 0], rf);
        pos[3 * id] = p[0]; pos[3 * id + 1] = p[1]; pos[3 * id + 2] = p[2];
      });
    }

    const yMin = Math.min.apply(null, Array.from({ length: n }, function (_, i) { return pos[3 * i + 1]; }));
    const yMax = Math.max.apply(null, Array.from({ length: n }, function (_, i) { return pos[3 * i + 1]; }));
    const pinY = yMin + (yMax - yMin) * P.pinDepth;
    for (let i = 0; i < n; i++) {
      if (pos[3 * i + 1] <= pinY) { this.invMass[i] = 0; this.pinned[i] = 1; }
      this.rest[3 * i] = pos[3 * i];
      this.rest[3 * i + 1] = pos[3 * i + 1];
      this.rest[3 * i + 2] = pos[3 * i + 2];
    }

    // ---- tetrahedra -----------------------------------------------------
    const tets = [];
    const six = [[0, 1, 2, 3], [0, 1, 4, 5], [1, 2, 3, 6], [1, 2, 5, 6], [1, 3, 6, 7], [1, 4, 5, 7], [1, 4, 6, 7]];
    for (let s = 0; s + 1 < SHELLS.length; s++) {
      for (let k = 0; k < RINGS - 1; k++) {
        for (let l = 0; l < LON; l++) {
          const l1 = (l + 1) % LON;
          const c = [
            nodeId(s, k, l), nodeId(s, k, l1), nodeId(s, k + 1, l1), nodeId(s, k + 1, l),
            nodeId(s + 1, k, l), nodeId(s + 1, k, l1), nodeId(s + 1, k + 1, l1), nodeId(s + 1, k + 1, l)
          ];
          for (let t = 0; t < 6; t++) {
            const q = six[t];
            tets.push(c[q[0]], c[q[1]], c[q[2]], c[q[3]]);
          }
        }
      }
      [true, false].forEach(function (top) {
        const ring = top ? 0 : RINGS - 1;
        for (let l = 0; l < LON; l++) {
          const l1 = (l + 1) % LON;
          const a = poleId(s, top), b = poleId(s + 1, top);
          const c0 = nodeId(s, ring, l), c1 = nodeId(s, ring, l1);
          const d0 = nodeId(s + 1, ring, l), d1 = nodeId(s + 1, ring, l1);
          tets.push(a, b, c0, c1);
          tets.push(b, c0, c1, d0);
          tets.push(b, c1, d0, d1);
        }
      });
    }

    this.tets = new Int32Array(tets);
    this.tetCount = tets.length / 4;
    this.tetV0 = new Float32Array(this.tetCount);
    for (let t = 0; t < this.tetCount; t++) {
      this.tetV0[t] = tetVolume(this.rest, this.tets[4 * t], this.tets[4 * t + 1], this.tets[4 * t + 2], this.tets[4 * t + 3]);
    }

    // ---- edges (unique) -------------------------------------------------
    const seen = new Set();
    const ea = [], eb = [];
    for (let t = 0; t < this.tetCount; t++) {
      for (let a = 0; a < 4; a++) {
        for (let b = a + 1; b < 4; b++) {
          const i = this.tets[4 * t + a], j = this.tets[4 * t + b];
          const key = i < j ? i + ':' + j : j + ':' + i;
          if (!seen.has(key)) { seen.add(key); ea.push(Math.min(i, j)); eb.push(Math.max(i, j)); }
        }
      }
    }
    this.eA = new Int32Array(ea);
    this.eB = new Int32Array(eb);
    this.edgeCount = ea.length;
    this.edgeRest = new Float32Array(this.edgeCount);
    for (let e = 0; e < this.edgeCount; e++) {
      const a = this.eA[e], b = this.eB[e];
      this.edgeRest[e] = Math.hypot(
        this.rest[3 * a] - this.rest[3 * b],
        this.rest[3 * a + 1] - this.rest[3 * b + 1],
        this.rest[3 * a + 2] - this.rest[3 * b + 2]
      );
    }

    this._lambdaE = new Float32Array(this.edgeCount);
    this._lambdaV = new Float32Array(this.tetCount);
    this._dt = 1 / this.params.hz;
    this._subDt = this._dt / this.params.substeps;
  };

  SoftBody.prototype.volumeRatio = function () {
    let v = 0, v0 = 0;
    for (let t = 0; t < this.tetCount; t++) {
      v += tetVolume(this.pos, this.tets[4 * t], this.tets[4 * t + 1], this.tets[4 * t + 2], this.tets[4 * t + 3]);
      v0 += this.tetV0[t];
    }
    return v / v0;
  };

  /* -------- surface weld -------------------------------------------------
     A surface point (theta, phi) is bilinearly welded to the four nodes of the
     shell cell it falls into; poles weld to a single node. */
  SoftBody.prototype.skinWeights = function (theta, phi) {
    const flat = theta / Math.PI;
    if (flat <= 1 / (RINGS + 1) - 1e-9) return { ids: [poleId(2, true)], w: [1], local: [0.5, 0.5] };
    if (flat >= RINGS / (RINGS + 1) + 1e-9) return { ids: [poleId(2, false)], w: [1], local: [0.5, 0.5] };
    let k = 0;
    for (let i = 0; i < RINGS - 1; i++) {
      if (flat >= ringTheta(i) / Math.PI) k = i;
    }
    const t0 = ringTheta(k) / Math.PI, t1 = ringTheta(k + 1) / Math.PI;
    const v = Math.max(0, Math.min(1, (flat - t0) / (t1 - t0)));
    const u = ((phi / (2 * Math.PI)) % 1 + 1) % 1;
    const li = Math.floor(u * LON);
    const uu = u * LON - li;
    const l0 = li % LON, l1 = (l0 + 1) % LON;
    const a = nodeId(2, k, l0), b = nodeId(2, k, l1), c = nodeId(2, k + 1, l0), d = nodeId(2, k + 1, l1);
    return {
      ids: [a, b, c, d],
      w: [(1 - uu) * (1 - v), uu * (1 - v), (1 - uu) * v, uu * v],
      local: [v, uu]
    };
  };

  SoftBody.prototype.restSurface = function (theta, phi) {
    return shapePoint(this.shape, dirOf(theta, phi), 1);
  };

  SoftBody.prototype.skinPoint = function (bind, restSurf, out) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < bind.ids.length; i++) {
      const id = bind.ids[i], w = bind.w[i];
      x += this.pos[3 * id] * w;
      y += this.pos[3 * id + 1] * w;
      z += this.pos[3 * id + 2] * w;
    }
    if (bind.ids.length === 1) {
      x += restSurf[0] - this.rest[3 * bind.ids[0]];
      y += restSurf[1] - this.rest[3 * bind.ids[0] + 1];
      z += restSurf[2] - this.rest[3 * bind.ids[0] + 2];
    }
    const o = out || [0, 0, 0];
    o[0] = x; o[1] = y; o[2] = z;
    return o;
  };

  /* -------- solve ------------------------------------------------------- */
  SoftBody.prototype._solveEdges = function () {
    const P = this.params, pos = this.pos, invMass = this.invMass;
    const alpha = P.edgeAlpha;
    for (let e = 0; e < this.edgeCount; e++) {
      const a = this.eA[e], b = this.eB[e];
      const wa = invMass[a], wb = invMass[b];
      if (wa === 0 && wb === 0) continue;
      const dx = pos[3 * a] - pos[3 * b], dy = pos[3 * a + 1] - pos[3 * b + 1], dz = pos[3 * a + 2] - pos[3 * b + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-9) continue;
      const C = len - this.edgeRest[e];
      const denom = wa + wb + alpha;
      let dlam = (-C - alpha * this._lambdaE[e]) / denom;
      if (Math.abs(dlam) > P.maxCorrection) dlam = dlam > 0 ? P.maxCorrection : -P.maxCorrection;
      this._lambdaE[e] += dlam;
      const k = dlam / len;
      if (wa) { pos[3 * a] += k * dx * wa; pos[3 * a + 1] += k * dy * wa; pos[3 * a + 2] += k * dz * wa; }
      if (wb) { pos[3 * b] -= k * dx * wb; pos[3 * b + 1] -= k * dy * wb; pos[3 * b + 2] -= k * dz * wb; }
    }
  };

  SoftBody.prototype._solveVolumes = function () {
    const P = this.params, pos = this.pos, invMass = this.invMass;
    const alpha = P.volAlpha;
    for (let t = 0; t < this.tetCount; t++) {
      const i0 = this.tets[4 * t], i1 = this.tets[4 * t + 1], i2 = this.tets[4 * t + 2], i3 = this.tets[4 * t + 3];
      const p0x = pos[3 * i0], p0y = pos[3 * i0 + 1], p0z = pos[3 * i0 + 2];
      const ax = pos[3 * i1] - p0x, ay = pos[3 * i1 + 1] - p0y, az = pos[3 * i1 + 2] - p0z;
      const bx = pos[3 * i2] - p0x, by = pos[3 * i2 + 1] - p0y, bz = pos[3 * i2 + 2] - p0z;
      const cx = pos[3 * i3] - p0x, cy = pos[3 * i3 + 1] - p0y, cz = pos[3 * i3 + 2] - p0z;
      const V = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
      const C = V - this.tetV0[t];

      const g1x = (by * cz - bz * cy) / 6, g1y = (bz * cx - bx * cz) / 6, g1z = (bx * cy - by * cx) / 6;
      const g2x = (cy * az - cz * ay) / 6, g2y = (cz * ax - cx * az) / 6, g2z = (cx * ay - cy * ax) / 6;
      const g3x = (ay * bz - az * by) / 6, g3y = (az * bx - ax * bz) / 6, g3z = (ax * by - ay * bx) / 6;
      const g0x = -(g1x + g2x + g3x), g0y = -(g1y + g2y + g3y), g0z = -(g1z + g2z + g3z);

      const w0 = invMass[i0], w1 = invMass[i1], w2 = invMass[i2], w3 = invMass[i3];
      const denom = w0 * (g0x * g0x + g0y * g0y + g0z * g0z) + w1 * (g1x * g1x + g1y * g1y + g1z * g1z) +
        w2 * (g2x * g2x + g2y * g2y + g2z * g2z) + w3 * (g3x * g3x + g3y * g3y + g3z * g3z) + alpha;
      if (denom < 1e-12) continue;
      let dlam = (-C - alpha * this._lambdaV[t]) / denom;
      const gmax = Math.max(
        Math.abs(g0x) + Math.abs(g0y) + Math.abs(g0z), Math.abs(g1x) + Math.abs(g1y) + Math.abs(g1z),
        Math.abs(g2x) + Math.abs(g2y) + Math.abs(g2z), Math.abs(g3x) + Math.abs(g3y) + Math.abs(g3z)
      );
      if (Math.abs(dlam) * gmax > P.maxCorrection) dlam = (dlam > 0 ? 1 : -1) * P.maxCorrection / (gmax || 1);
      this._lambdaV[t] += dlam;

      if (w0) { pos[3 * i0] += w0 * dlam * g0x; pos[3 * i0 + 1] += w0 * dlam * g0y; pos[3 * i0 + 2] += w0 * dlam * g0z; }
      if (w1) { pos[3 * i1] += w1 * dlam * g1x; pos[3 * i1 + 1] += w1 * dlam * g1y; pos[3 * i1 + 2] += w1 * dlam * g1z; }
      if (w2) { pos[3 * i2] += w2 * dlam * g2x; pos[3 * i2 + 1] += w2 * dlam * g2y; pos[3 * i2 + 2] += w2 * dlam * g2z; }
      if (w3) { pos[3 * i3] += w3 * dlam * g3x; pos[3 * i3 + 1] += w3 * dlam * g3y; pos[3 * i3 + 2] += w3 * dlam * g3z; }
    }
  };

  /* Finger pad: a shallow dome hanging off the finger centre. Nodes that end
     up inside the pad are pushed to its surface, and a dragging finger drags
     them sideways. */
  SoftBody.prototype._contacts = function (sub) {
    const f = this.finger;
    if (!f.active) return;
    const P = this.params, pos = this.pos, vel = this.vel, invMass = this.invMass;
    const r2 = f.r * f.r;
    const k = 1 / (2 * f.padCurve);
    for (let i = 0; i < N; i++) {
      if (invMass[i] === 0) continue;
      const dx = pos[3 * i] - f.x, dz = pos[3 * i + 2] - f.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      const padY = f.y + d2 * k;
      if (pos[3 * i + 1] <= padY) continue;
      pos[3 * i + 1] = padY;
      if (vel[3 * i + 1] > 0) vel[3 * i + 1] = 0;
      pos[3 * i] += f.vx * P.fingerFriction * sub;
      pos[3 * i + 2] += f.vz * P.fingerFriction * sub;
      this.heat = Math.min(1, this.heat + 0.02);
    }
  };

  SoftBody.prototype.step = function (dtScale) {
    const P = this.params, n = N, sub = this._subDt * (dtScale === undefined ? 1 : dtScale);
    const pos = this.pos, vel = this.vel, prev = this.prev;
    const damp = Math.exp(-P.damping * sub);

    for (let s = 0; s < P.substeps; s++) {
      // XPBD multipliers are per substep
      this._lambdaE.fill(0);
      this._lambdaV.fill(0);
      for (let i = 0; i < n; i++) {
        prev[3 * i] = pos[3 * i]; prev[3 * i + 1] = pos[3 * i + 1]; prev[3 * i + 2] = pos[3 * i + 2];
      }
      for (let i = 0; i < n; i++) {
        if (this.invMass[i] === 0) { vel[3 * i] = vel[3 * i + 1] = vel[3 * i + 2] = 0; continue; }
        vel[3 * i] *= damp;
        vel[3 * i + 1] = (vel[3 * i + 1] - P.gravity * sub) * damp;
        vel[3 * i + 2] *= damp;
        pos[3 * i] += vel[3 * i] * sub;
        pos[3 * i + 1] += vel[3 * i + 1] * sub;
        pos[3 * i + 2] += vel[3 * i + 2] * sub;
      }

      this._contacts(sub);
      for (let it = 0; it < P.edgeIters; it++) this._solveEdges();
      for (let it = 0; it < P.volIters; it++) this._solveVolumes();

      for (let i = 0; i < n; i++) {
        if (this.invMass[i] === 0) continue;
        vel[3 * i] = (pos[3 * i] - prev[3 * i]) / sub;
        vel[3 * i + 1] = (pos[3 * i + 1] - prev[3 * i + 1]) / sub;
        vel[3 * i + 2] = (pos[3 * i + 2] - prev[3 * i + 2]) / sub;
      }
      if (P.velSmooth > 0) {
        const w = P.velSmooth * 0.5;
        for (let e = 0; e < this.edgeCount; e++) {
          const a = this.eA[e], b = this.eB[e];
          const dvx = vel[3 * a] - vel[3 * b], dvy = vel[3 * a + 1] - vel[3 * b + 1], dvz = vel[3 * a + 2] - vel[3 * b + 2];
          vel[3 * a] -= w * dvx; vel[3 * a + 1] -= w * dvy; vel[3 * a + 2] -= w * dvz;
          vel[3 * b] += w * dvx; vel[3 * b + 1] += w * dvy; vel[3 * b + 2] += w * dvz;
        }
      }
      const vmax2 = P.maxSpeed * P.maxSpeed;
      for (let i = 0; i < n; i++) {
        const v2 = vel[3 * i] * vel[3 * i] + vel[3 * i + 1] * vel[3 * i + 1] + vel[3 * i + 2] * vel[3 * i + 2];
        if (v2 > vmax2) {
          const kk = P.maxSpeed / Math.sqrt(v2);
          vel[3 * i] *= kk; vel[3 * i + 1] *= kk; vel[3 * i + 2] *= kk;
        }
      }
    }
    this.heat *= Math.exp(-0.08);
    this.time += this._dt * (dtScale === undefined ? 1 : dtScale);
  };

  SoftBody.N = N;
  SoftBody.SHELLS = SHELLS;
  SoftBody.RINGS = RINGS;
  SoftBody.LON = LON;
  SoftBody.dirOf = dirOf;
  SoftBody.ringTheta = ringTheta;

  return SoftBody;
});
