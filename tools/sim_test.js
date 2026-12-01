// Head-less feel measurement: presses the cage model, reports the numbers in spec 4.2.
'use strict';
const SoftBody = require('../assets/softbody.js');

const SPHERE = { radial: () => 1.0 };

// press right at the top; probes sit inside the pad and at its rim
const PRESS = { theta: 0, phi: 0 };
const DENT_PROBES = [
  { theta: 0.0, phi: 0 }, { theta: 0.2, phi: 0 }, { theta: 0.35, phi: 0 },
  { theta: 0.5, phi: 0 }, { theta: 0.35, phi: Math.PI / 2 },
];
const EQ = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ theta: Math.PI / 2, phi: i * Math.PI / 4 }));

function makeProbe(body, sp) {
  const bind = body.skinWeights(sp.theta, sp.phi);
  const rest = body.restSurface(sp.theta, sp.phi);
  return () => body.skinPoint(bind, rest);
}

function run(opts) {
  opts = opts || {};
  const shape = opts.shape || SPHERE;
  const body = new SoftBody(shape, opts.params || {});
  const R = opts.R || 1.0;

  for (let i = 0; i < 240; i++) body.step();
  const settleVol = body.volumeRatio();

  const top = makeProbe(body, PRESS);
  const dentProbes = DENT_PROBES.map(sp => makeProbe(body, sp));
  const rest = top();
  const eq = EQ.map(sp => makeProbe(body, sp));
  const eqRest = eq.map(f => Math.hypot(f()[0], f()[2]));

  const f = body.finger;
  f.r = opts.fingerR || 0.34;
  f.active = false;
  f.x = rest[0]; f.z = rest[2];
  f.y = rest[1] + f.r + 0.03;

  const targetDent = opts.targetDent || 0.268;
  const speed = 0.18;
  const dt = 1 / body.params.hz;
  let dent = 0, n = 0, minVol = 1, maxBulge = 0;
  f.active = true;
  while (dent < targetDent && n < 5 * body.params.hz) {
    f.y -= speed * dt;
    body.step();
    dent = Math.max(...dentProbes.map(p => rest[1] - p()[1]));
    minVol = Math.min(minVol, body.volumeRatio());
    for (let i = 0; i < eq.length; i++) {
      const p = eq[i]();
      maxBulge = Math.max(maxBulge, Math.hypot(p[0], p[2]) - eqRest[i]);
    }
    n++;
  }
  const dentHeld = Math.max(...dentProbes.map(p => rest[1] - p()[1]));
  const pressMs = Math.round(n * dt * 1000);

  for (let i = 0; i < Math.round(0.35 * body.params.hz); i++) {
    body.step();
    minVol = Math.min(minVol, body.volumeRatio());
    for (let i2 = 0; i2 < eq.length; i2++) {
      const p = eq[i2]();
      maxBulge = Math.max(maxBulge, Math.hypot(p[0], p[2]) - eqRest[i2]);
    }
  }
  const heldDent = Math.max(...dentProbes.map(p => rest[1] - p()[1]));

  // release
  f.active = false;
  let settle = null, overshoot = 0;
  const samples = [];
  for (let i = 0; i < Math.round(4 * body.params.hz); i++) {
    f.y += 2.2 * dt;
    body.step();
    const d = rest[1] - Math.max(...dentProbes.map(p => p()[1]));
    samples.push({ t: i * dt, d });
    if (d < 0) overshoot = Math.max(overshoot, -d);
    if (settle === null && d <= 0.1 * dentHeld && d >= -0.035) settle = i * dt;
  }
  const finalVol = body.volumeRatio();
  const tail = samples.slice(Math.round(2.6 * body.params.hz));
  let hi = -1e9, lo = 1e9;
  for (const s of tail) { hi = Math.max(hi, s.d); lo = Math.min(lo, s.d); }

  return {
    particles: SoftBody.N, tets: body.tetCount, edges: body.edgeCount,
    settleVol: +settleVol.toFixed(4),
    dent: +dentHeld.toFixed(3),
    bulge: +maxBulge.toFixed(3),
    minVol: +minVol.toFixed(4),
    finalVol: +finalVol.toFixed(4),
    pressMs,
    holdDrift: +(heldDent - dentHeld).toFixed(4),
    reboundSec: settle === null ? 'never' : +settle.toFixed(2),
    overshoot: +overshoot.toFixed(4),
    jitter: +(hi - lo).toFixed(4),
  };
}

module.exports = { run, SPHERE, PRESS, DENT_PROBES, EQ };

if (require.main === module) {
  console.log(JSON.stringify(run({}), null, 2));
}
