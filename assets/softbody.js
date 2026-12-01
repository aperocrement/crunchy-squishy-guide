/* Volumetric soft body — XPBD tetrahedral cage, skinned surface.
 *
 * The visible skin is NOT simulated directly. A spherical-shell lattice
 * (216 particles / ~840 tetrahedra, 120 Hz) is mapped into the toy's shape
 * and simulated with XPBD:
 *   - high volume modulus -> each tet resists volume change (near incompressible)
 *   - low shear modulus   -> soft edge constraints, so it folds instead of
 *                            turning into a rigid body
 *   - heavy damping       -> gooey, air-filled, no buzzing
 *
 * Pressing dents the surface and pushes volume out at the sides (never a
 * ballooning at the press point), and release drifts back slowly with a small
 * overshoot.
 *
 * Surface vertices are welded to the outer shell by bilinear (ring, lon)
 * weights, so the skin inherits the cage deformation.
 *
 * No three.js dependency: works in the browser (window.SoftBody) and in node
 * (module.exports), so the feel can be measured head-lessly in tools/sim_test.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SoftBody = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SHELLS = [0.34, 0.68, 0.94];   // radial fractions of the shape's radius
  const RINGS = 7;                     // latitude rings per shell
  const LON = 10;                      // longitude segments per ring
  const PER_SHELL = RINGS * LON + 2;   // + two poles
  const N = SHELLS.length * PER_SHELL; // 216

  function dirOf(theta, phi) {
    const st = Math.sin(theta);
    return [st * Math.cos(phi), Math.cos(theta), st * Math.sin(phi)];
  }

  function nodeId(s, ring, lon) { return s * PER_SHELL + ring * LON + ((lon % LON) + LON) % LON; }
  function poleId(s, top) { return s * PER_SHELL + RINGS * LON + (top ? 0 : 1); }
  function ringTheta(k) { return Math.PI * (k + 1) / (RINGS + 1); }
  function lonPhi(l) { return 2 * Math.PI * l / LON; }

  function volumeOf(p0, p1, p2, p3) {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    const cx = p3[0] - p0[0], cy = p3[1] - p0[1], cz = p3[2] - p0[2];
    return (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }

  function SoftBody(shape, opts) {
    this.shape = shape;
    const n = N;
    this.pos = new Float32Array(3 * n);
    this.rest = new Float32Array(3 * n);
    this.vel = new Float32Array(3 * n);
    this.prev = new Float32Array(3 * n);
    this.invMass = new Float32Array(n).fill(1);
    this.pinned = new Uint8Array(n);

    const place = (id, dir, radiusFrac) => {
      const R = shape.radial(dir);
      let v = [dir[0] * R * radiusFrac, dir[1] * R * radiusFrac, dir[2] * R * radiusFrac];
      if (shape.warp) v = shape.warp(v, dir, radiusFrac);
      this.pos[3 * id] = this.rest[3 * id] = v[0];
      this.pos[3 * id + 1] = this.rest[3 * id + 1] = v[1];
      this.pos[3 * id + 2] = this.rest[3 * id + 2] = v[2];
    };

    for (let s = 0; s < SHELLS.length; s++) {
      for (let k = 0; k < RINGS; k++) {
        const theta = ringTheta(k);
        for (let l = 0; l < LON; l++) {
          place(nodeId(s, k, l), dirOf(theta, lonPhi(l)), SHELLS[s]);
        }
      }
      place(poleId(s, true), dirOf(0, 0), SHELLS[s]);
      place(poleId(s, false), dirOf(Math.PI, 0), SHELLS[s]);
    }

    /* The toy sits on a plate: the bottom pole + lowest ring are anchored,
       which keeps the base still (and keeps the contact solve out of the
       stiff volume constraint, where it used to pump energy). */
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) { minY = Math.min(minY, this.rest[3 * i + 1]); maxY = Math.max(maxY, this.rest[3 * i + 1]); }
    const pinBelow = minY + (maxY - minY) * 0.10;
    for (let i = 0; i < n; i++) {
      if (this.rest[3 * i + 1] <= pinBelow) { this.invMass[i] = 0; this.pinned[i] = 1; }
    }

    /* ---------- tetrahedra ---------- */
    const tets = [];
    const tvol = [];
    const addTet = (a, b, c, d) => {
      const v = volumeOf(
        [this.rest[3 * a], this.rest[3 * a + 1], this.rest[3 * a + 2]],
        [this.rest[3 * b], this.rest[3 * b + 1], this.rest[3 * b + 2]],
        [this.rest[3 * c], this.rest[3 * c + 1], this.rest[3 * c + 2]],
        [this.rest[3 * d], this.rest[3 * d + 1], this.rest[3 * d + 2]]);
      if (Math.abs(v) < 1e-7) return;
      if (v < 0) { tets.push(a, b, d, c); tvol.push(-v); }
      else { tets.push(a, b, c, d); tvol.push(v); }
    };

    // Kuhn decomposition along the main cube diagonal 0-7: six tets, no gaps
    const hexTets = [
      [0, 1, 3, 7], [0, 1, 5, 7], [0, 2, 3, 7],
      [0, 2, 6, 7], [0, 4, 5, 7], [0, 4, 6, 7],
    ];

    for (let s = 0; s < SHELLS.length - 1; s++) {
      for (let k = 0; k < RINGS - 1; k++) {
        for (let l = 0; l < LON; l++) {
          const l2 = (l + 1) % LON;
          const c = [
            nodeId(s, k, l), nodeId(s, k, l2), nodeId(s, k + 1, l), nodeId(s, k + 1, l2),
            nodeId(s + 1, k, l), nodeId(s + 1, k, l2), nodeId(s + 1, k + 1, l), nodeId(s + 1, k + 1, l2),
          ];
          for (const t of hexTets) addTet(c[t[0]], c[t[1]], c[t[2]], c[t[3]]);
        }
      }
      // caps: fan the two poles together with the outermost rings
      for (let l = 0; l < LON; l++) {
        const l2 = (l + 1) % LON;
        const pA = poleId(s, true), pB = poleId(s + 1, true);
        const a0 = nodeId(s, 0, l), a1 = nodeId(s, 0, l2);
        const b0 = nodeId(s + 1, 0, l), b1 = nodeId(s + 1, 0, l2);
        addTet(pA, a0, a1, b0); addTet(pA, a1, b1, b0); addTet(pB, b1, b0, pA);

        const qA = poleId(s, false), qB = poleId(s + 1, false);
        const c0 = nodeId(s, RINGS - 1, l), c1 = nodeId(s, RINGS - 1, l2);
        const d0 = nodeId(s + 1, RINGS - 1, l), d1 = nodeId(s + 1, RINGS - 1, l2);
        addTet(qA, c0, d0, c1); addTet(qA, d0, d1, c1); addTet(qB, d0, qA, d1);
      }
    }

    this.tets = new Int32Array(tets);
    this.tetV0 = new Float32Array(tvol);
    this.tetCount = tvol.length;
    this.restVolume = tvol.reduce((a, b) => a + b, 0);

    /* ---------- edges ---------- */
    const seen = new Set();
    const eA = [], eB = [], restLen = [];
    for (let t = 0; t < this.tetCount; t++) {
      for (let a = 0; a < 4; a++) {
        for (let b = a + 1; b < 4; b++) {
          const ia = this.tets[4 * t + a], ib = this.tets[4 * t + b];
          const lo = Math.min(ia, ib), hi = Math.max(ia, ib);
          const key = lo * 1000 + hi;
          if (seen.has(key)) continue;
          seen.add(key);
          eA.push(lo); eB.push(hi);
          restLen.push(Math.hypot(
            this.rest[3 * hi] - this.rest[3 * lo],
            this.rest[3 * hi + 1] - this.rest[3 * lo + 1],
            this.rest[3 * hi + 2] - this.rest[3 * lo + 2]));
        }
      }
    }
    this.eA = new Int32Array(eA);
    this.eB = new Int32Array(eB);
    this.edgeRest = new Float32Array(restLen);
    this.edgeCount = eA.length;

    /* ---------- parameters (measured in tools/sim_test.js) ---------- */
    this.params = Object.assign({
      hz: 120,
      substeps: 4,
      edgeIters: 2,
      volIters: 3,
      volAlpha: 0.0015,
      edgeAlpha: 0.30,
      maxCorrection: 0.012,
      solveRelax: 1,
      maxForce: 0.35,
      damping: 7.0,
      gravity: 0.06,
      floorY: -0.98,
      floorStiff: 300,
      floorDamp: 35,
      floorFriction: 5,
      fingerFriction: 0.30,
      padCurve: 0.55,
      velSmooth: 0.35,
      maxSpeed: 2.2,
    }, opts);
    this._dt = 1 / this.params.hz;
    this._subDt = this._dt / this.params.substeps;
    this._lambdaV = new Float32Array(this.tetCount);
    this._lambdaE = new Float32Array(this.edgeCount);

    this.finger = { x: 0, y: 2.4, z: 0, r: 0.40, active: false, vx: 0, vy: 0, vz: 0 };
    this.time = 0;
  }

  SoftBody.prototype.step = function (dtScale) {
    const P = this.params;
    const sub = this._subDt * (dtScale === undefined ? 1 : dtScale);
    const n = N;
    const pos = this.pos, vel = this.vel;
    if (!this.force) this.force = new Float32Array(3 * n);

    for (let s = 0; s < P.substeps; s++) {
      const F = this.force;
      F.fill(0);
      this._springForces();          // shear / shape (soft)
      this._volumeForces();          // near-incompressible core
      for (let i = 0; i < n; i++) if (this.invMass[i] !== 0) F[3 * i + 1] -= P.gravity;

      const damp = Math.exp(-P.damping * sub);
      for (let i = 0; i < n; i++) {
        if (this.invMass[i] === 0) { vel[3 * i] = 0; vel[3 * i + 1] = 0; vel[3 * i + 2] = 0; continue; }
        vel[3 * i] = (vel[3 * i] + F[3 * i] * sub) * damp;
        vel[3 * i + 1] = (vel[3 * i + 1] + F[3 * i + 1] * sub) * damp;
        vel[3 * i + 2] = (vel[3 * i + 2] + F[3 * i + 2] * sub) * damp;
        pos[3 * i] += vel[3 * i] * sub;
        pos[3 * i + 1] += vel[3 * i + 1] * sub;
        pos[3 * i + 2] += vel[3 * i + 2] * sub;
      }

      this._contacts(sub);

      // hard speed limit: a bad frame must never launch a node
      const vmax2 = P.maxSpeed * P.maxSpeed;
      for (let i = 0; i < n; i++) {
        const v2 = vel[3 * i] * vel[3 * i] + vel[3 * i + 1] * vel[3 * i + 1] + vel[3 * i + 2] * vel[3 * i + 2];
        if (v2 > vmax2) {
          const k = P.maxSpeed / Math.sqrt(v2);
          vel[3 * i] *= k; vel[3 * i + 1] *= k; vel[3 * i + 2] *= k;
        }
      }
    }
    this.time += this._dt * (dtScale === undefined ? 1 : dtScale);
  };

  /* Soft edge springs: low shear modulus, plus viscous damping along each
     edge (this is what swallows the buzz without swallowing the slow return). */
  SoftBody.prototype._springForces = function () {
    const P = this.params, pos = this.pos, vel = this.vel, F = this.force;
    const k = P.edgeK, c = P.edgeDamp;
    for (let e = 0; e < this.edgeCount; e++) {
      const a = this.eA[e], b = this.eB[e];
      const dx = pos[3 * a] - pos[3 * b], dy = pos[3 * a + 1] - pos[3 * b + 1], dz = pos[3 * a + 2] - pos[3 * b + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-9) continue;
      const nx = dx / len, ny = dy / len, nz = dz / len;
      const C = len - this.edgeRest[e];
      const rel = (vel[3 * a] - vel[3 * b]) * nx + (vel[3 * a + 1] - vel[3 * b + 1]) * ny + (vel[3 * a + 2] - vel[3 * b + 2]) * nz;
      let f = -(k * C + c * rel);
      if (f > P.maxForce) f = P.maxForce; else if (f < -P.maxForce) f = -P.maxForce;
      F[3 * a] += f * nx; F[3 * a + 1] += f * ny; F[3 * a + 2] += f * nz;
      F[3 * b] -= f * nx; F[3 * b + 1] -= f * ny; F[3 * b + 2] -= f * nz;
    }
  };

  /* Per-tet volume springs: high volume modulus (near incompressible), with a
     little volumetric damping so a press does not ring. */
  SoftBody.prototype._volumeForces = function () {
    const P = this.params, pos = this.pos, F = this.force;
    const k = P.volK, c = P.volDamp;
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
      const w0 = this.invMass[i0], w1 = this.invMass[i1], w2 = this.invMass[i2], w3 = this.invMass[i3];
      let f = -(k * C);
      if (f > P.maxForce) f = P.maxForce; else if (f < -P.maxForce) f = -P.maxForce;
      F[3 * i0] += f * g0x; F[3 * i0 + 1] += f * g0y; F[3 * i0 + 2] += f * g0z;
      F[3 * i1] += f * g1x; F[3 * i1 + 1] += f * g1y; F[3 * i1 + 2] += f * g1z;
      F[3 * i2] += f * g2x; F[3 * i2 + 1] += f * g2y; F[3 * i2 + 2] += f * g2z;
      F[3 * i3] += f * g3x; F[3 * i3 + 1] += f * g3y; F[3 * i3 + 2] += f * g3z;
      void c; void w0; void w1; void w2; void w3;
    }
  };

  SoftBody.prototype._solveEdges = function () {
    const P = this.params, pos = this.pos;
    const alpha = P.edgeAlpha;
    for (let e = 0; e < this.edgeCount; e++) {
      const a = this.eA[e], b = this.eB[e];
      const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2];
      const bx = pos[3 * b], by = pos[3 * b + 1], bz = pos[3 * b + 2];
      const dx = ax - bx, dy = ay - by, dz = az - bz;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-9) continue;
      const C = len - this.edgeRest[e];
      const nx = dx / len, ny = dy / len, nz = dz / len;
      const wa = this.invMass[a], wb = this.invMass[b];
      if (wa + wb === 0) continue;
      const dlam = (-C - alpha * this._lambdaE[e]) / (wa + wb + alpha) * this.params.solveRelax;
      this._lambdaE[e] += dlam;
      pos[3 * a] += nx * dlam * wa; pos[3 * a + 1] += ny * dlam * wa; pos[3 * a + 2] += nz * dlam * wa;
      pos[3 * b] -= nx * dlam * wb; pos[3 * b + 1] -= ny * dlam * wb; pos[3 * b + 2] -= nz * dlam * wb;
    }
  };

  SoftBody.prototype._solveVolumes = function () {
    const P = this.params, pos = this.pos;
    const alpha = P.volAlpha;
    for (let t = 0; t < this.tetCount; t++) {
      const i0 = this.tets[4 * t], i1 = this.tets[4 * t + 1], i2 = this.tets[4 * t + 2], i3 = this.tets[4 * t + 3];
      const p0x = pos[3 * i0], p0y = pos[3 * i0 + 1], p0z = pos[3 * i0 + 2];
      const p1x = pos[3 * i1], p1y = pos[3 * i1 + 1], p1z = pos[3 * i1 + 2];
      const p2x = pos[3 * i2], p2y = pos[3 * i2 + 1], p2z = pos[3 * i2 + 2];
      const p3x = pos[3 * i3], p3y = pos[3 * i3 + 1], p3z = pos[3 * i3 + 2];
      const ax = p1x - p0x, ay = p1y - p0y, az = p1z - p0z;
      const bx = p2x - p0x, by = p2y - p0y, bz = p2z - p0z;
      const cx = p3x - p0x, cy = p3y - p0y, cz = p3z - p0z;
      const V = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
      const C = V - this.tetV0[t];
      const g1x = (by * cz - bz * cy) / 6, g1y = (bz * cx - bx * cz) / 6, g1z = (bx * cy - by * cx) / 6;
      const g2x = (cy * az - cz * ay) / 6, g2y = (cz * ax - cx * az) / 6, g2z = (cx * ay - cy * ax) / 6;
      const g3x = (ay * bz - az * by) / 6, g3y = (az * bx - ax * bz) / 6, g3z = (ax * by - ay * bx) / 6;
      const g0x = -(g1x + g2x + g3x), g0y = -(g1y + g2y + g3y), g0z = -(g1z + g2z + g3z);
      const w0 = this.invMass[i0], w1 = this.invMass[i1], w2 = this.invMass[i2], w3 = this.invMass[i3];
      const denom = w0 * (g0x * g0x + g0y * g0y + g0z * g0z) + w1 * (g1x * g1x + g1y * g1y + g1z * g1z) +
        w2 * (g2x * g2x + g2y * g2y + g2z * g2z) + w3 * (g3x * g3x + g3y * g3y + g3z * g3z) + alpha;
      if (denom < 1e-12) continue;
      let dlam = (-C - alpha * this._lambdaV[t]) / denom;
      const maxG = Math.max(
        Math.abs(g0x) + Math.abs(g0y) + Math.abs(g0z),
        Math.abs(g1x) + Math.abs(g1y) + Math.abs(g1z),
        Math.abs(g2x) + Math.abs(g2y) + Math.abs(g2z),
        Math.abs(g3x) + Math.abs(g3y) + Math.abs(g3z));
      dlam *= P.solveRelax;
      if (maxG > 1e-12 && Math.abs(dlam) * maxG > P.maxCorrection) {
        dlam = (dlam > 0 ? 1 : -1) * P.maxCorrection / maxG;
      }
      this._lambdaV[t] += dlam;
      pos[3 * i0] += g0x * dlam * w0; pos[3 * i0 + 1] += g0y * dlam * w0; pos[3 * i0 + 2] += g0z * dlam * w0;
      pos[3 * i1] += g1x * dlam * w1; pos[3 * i1 + 1] += g1y * dlam * w1; pos[3 * i1 + 2] += g1z * dlam * w1;
      pos[3 * i2] += g2x * dlam * w2; pos[3 * i2 + 1] += g2y * dlam * w2; pos[3 * i2 + 2] += g2z * dlam * w2;
      pos[3 * i3] += g3x * dlam * w3; pos[3 * i3 + 1] += g3y * dlam * w3; pos[3 * i3 + 2] += g3z * dlam * w3;
    }
  };

  /* Board + finger as penalty forces. A positional clamp fighting a stiff
     volume constraint injects energy and blows the cage up, so nothing is
     clamped here. */
  SoftBody.prototype._contacts = function (h) {
    const pos = this.pos, P = this.params, n = N;
    const f = this.finger;
    if (!f.active) return;
    // A finger pad, not a ball: the contact is a shallow dome (flat-ish pad
    // with a rounded rim). A sphere would let nodes slide around it, which
    // caps the dent at a fraction of the travel and never feels like a thumb.
    const padR = f.r, curve = P.padCurve, r2 = padR * padR;
    for (let i = 0; i < n; i++) {
      if (this.invMass[i] === 0) continue;
      const dx = pos[3 * i] - f.x, dz = pos[3 * i + 2] - f.z;
      const rr = dx * dx + dz * dz;
      if (rr > r2) continue;
      const padY = f.y + rr / (2 * curve);   // pad bottom, lowest at the centre
      if (pos[3 * i + 1] > padY) {           // node is above the pad = inside it
        pos[3 * i + 1] = padY;
        pos[3 * i] += f.vx * P.fingerFriction * h;
        pos[3 * i + 2] += f.vz * P.fingerFriction * h;
      }
    }
  };

  SoftBody.prototype.volumeRatio = function () {
    const pos = this.pos;
    let v = 0;
    for (let t = 0; t < this.tetCount; t++) {
      const i0 = this.tets[4 * t], i1 = this.tets[4 * t + 1], i2 = this.tets[4 * t + 2], i3 = this.tets[4 * t + 3];
      v += volumeOf(
        [pos[3 * i0], pos[3 * i0 + 1], pos[3 * i0 + 2]],
        [pos[3 * i1], pos[3 * i1 + 1], pos[3 * i1 + 2]],
        [pos[3 * i2], pos[3 * i2 + 1], pos[3 * i2 + 2]],
        [pos[3 * i3], pos[3 * i3 + 1], pos[3 * i3 + 2]]);
    }
    return v / this.restVolume;
  };

  /* Bilinear bindings of a surface direction to the OUTER shell nodes. */
  SoftBody.prototype.skinWeights = function (theta, phi) {
    const last = SHELLS.length - 1;
    const tMin = ringTheta(0), tMax = ringTheta(RINGS - 1);
    if (theta <= tMin) return { ids: [poleId(last, true), nodeId(last, 0, 0)], w: [1, 0] };
    if (theta >= tMax) return { ids: [poleId(last, false), nodeId(last, RINGS - 1, 0)], w: [1, 0] };
    const g = (theta - tMin) / (tMax - tMin) * (RINGS - 1);
    const k = Math.min(RINGS - 2, Math.floor(g));
    const fk = g - k;
    const gl = phi / (2 * Math.PI) * LON;
    const l = Math.floor(gl);
    const fl = gl - l;
    return {
      ids: [nodeId(last, k, l), nodeId(last, k, l + 1), nodeId(last, k + 1, l), nodeId(last, k + 1, l + 1)],
      w: [(1 - fk) * (1 - fl), (1 - fk) * fl, fk * (1 - fl), fk * fl],
    };
  };

  SoftBody.prototype.restSurface = function (theta, phi) {
    const dir = dirOf(theta, phi);
    const R = this.shape.radial(dir);
    let v = [dir[0] * R, dir[1] * R, dir[2] * R];
    if (this.shape.warp) v = this.shape.warp(v, dir, 1);
    return v;
  };

  SoftBody.prototype.skinPoint = function (bind, restSurf, out) {
    let rx = 0, ry = 0, rz = 0;
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i < bind.ids.length; i++) {
      const id = bind.ids[i], w = bind.w[i];
      rx += w * this.rest[3 * id]; ry += w * this.rest[3 * id + 1]; rz += w * this.rest[3 * id + 2];
      px += w * this.pos[3 * id]; py += w * this.pos[3 * id + 1]; pz += w * this.pos[3 * id + 2];
    }
    out = out || [0, 0, 0];
    out[0] = px + restSurf[0] - rx;
    out[1] = py + restSurf[1] - ry;
    out[2] = pz + restSurf[2] - rz;
    return out;
  };

  SoftBody.N = N;
  SoftBody.SHELLS = SHELLS;
  SoftBody.RINGS = RINGS;
  SoftBody.LON = LON;
  SoftBody.dirOf = dirOf;
  SoftBody.ringTheta = ringTheta;
  return SoftBody;
});
