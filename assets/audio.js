/* Crunchy Squishy — synthesized sound engine (Web Audio).
   Richer layered synthesis: bead-crunch + soft foam squish + elastic pop.
   NOTE: still synthetic; a real recording would be even better. Test on a real phone. */
(function () {
  'use strict';
  var ctx = null, master = null, noiseBuf = null;
  var state = { enabled: true, volume: 0.8 };

  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      applyGain();
      var len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') { ctx.resume().catch(function () {}); }
    return ctx;
  }

  function applyGain() { if (master) master.gain.value = state.enabled ? state.volume : 0; }
  function setEnabled(v) { state.enabled = !!v; applyGain(); }
  function setVolume(v) { state.volume = Math.max(0, Math.min(1, v)); applyGain(); }
  function isEnabled() { return state.enabled; }

  // band-passed noise burst with attack/decay envelope
  function noise(dur, freq, q, type, gain, attack, decay) {
    var c = ensureCtx(); if (!c) return;
    var src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    var g = c.createGain();
    var t = c.currentTime;
    var a = attack || 0.004, dcy = (decay === undefined ? dur : decay);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + a + dcy + 0.03);
  }

  // filter sweep over noise (foam / air)
  function noiseSweep(dur, f0, f1, gain, attack, decay) {
    var c = ensureCtx(); if (!c) return;
    var src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), c.currentTime + dur); f.Q.value = 0.8;
    var g = c.createGain();
    var t = c.currentTime;
    var a = attack || 0.02, dcy = (decay === undefined ? dur : decay);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + a + dcy + 0.03);
  }

  function tone(freq, dur, gain, type, slideTo) {
    var c = ensureCtx(); if (!c) return;
    var o = c.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    var g = c.createGain(); var t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }

  // many short crisp bead pops (the "crunch")
  function beadPops(n, spread, f0, f1, gain) {
    for (var i = 0; i < n; i++) {
      (function (i) {
        setTimeout(function () {
          noise(0.012 + Math.random() * 0.02, f0 + Math.random() * (f1 - f0), 3, 'bandpass', gain * (0.6 + Math.random() * 0.4), 0.001, 0.015);
        }, i * spread + Math.random() * spread);
      })(i);
    }
  }

  // light tap / poke
  function tap() {
    noise(0.028, 950, 1.4, 'bandpass', 0.22, 0.003, 0.028);
    setTimeout(function () { noise(0.028, 720, 1.4, 'bandpass', 0.16, 0.003, 0.028); }, 55);
  }

  // creak (half-press)
  function creak() {
    noise(0.28, 320, 3, 'lowpass', 0.13, 0.03, 0.25);
    tone(180, 0.22, 0.045, 'triangle', 90);
  }

  // soft foam/air press — the body of the squeeze
  function squish() {
    noiseSweep(0.28, 700, 160, 0.16, 0.03, 0.26);
    tone(95, 0.2, 0.07, 'sine', 60);
  }

  // satisfying bead crunch: crackle + body + thump
  function crunch() {
    noise(0.09, 2400, 1.2, 'highpass', 0.2, 0.002, 0.08);
    beadPops(14, 13, 1600, 5200, 0.2);
    noiseSweep(0.14, 900, 200, 0.14, 0.01, 0.13);
    tone(88, 0.12, 0.12, 'sine', 55);
  }

  // elastic rebound pop — "boing"
  function pop() {
    tone(180, 0.14, 0.11, 'sine', 380);
    noise(0.05, 1200, 1, 'bandpass', 0.12, 0.002, 0.045);
  }

  // one-time wax crack (crispy corner)
  function crack() {
    tone(2400, 0.05, 0.12, 'square', 500);
    noise(0.16, 3400, 1, 'highpass', 0.3, 0.001, 0.14);
    beadPops(12, 9, 2600, 6400, 0.17);
    tone(140, 0.1, 0.08, 'sine', 70);
  }

  window.CrunchyAudio = {
    ensureCtx: ensureCtx, setEnabled: setEnabled, setVolume: setVolume,
    isEnabled: isEnabled, tap: tap, creak: creak, squish: squish,
    crunch: crunch, pop: pop, crack: crack
  };
})();
