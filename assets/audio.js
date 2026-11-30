/* Crunchy Squishy — synthesized sound engine (Web Audio).
   NOTE: synthetic, never heard by a human ear. Test on a real phone before
   publishing, or replace with recordings of a real crunchy squishy. */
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

  function noise(dur, freq, q, type, gain, attack, decay) {
    var c = ensureCtx(); if (!c) return;
    var src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    var g = c.createGain();
    var t = c.currentTime;
    var a = attack || 0.005, dcy = decay || dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + a + dcy + 0.02);
  }

  function tone(freq, dur, gain, type, slideTo) {
    var c = ensureCtx(); if (!c) return;
    var o = c.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    var g = c.createGain(); var t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }

  function tap() {
    noise(0.03, 900, 1.2, 'bandpass', 0.26, 0.003, 0.03);
    setTimeout(function () { noise(0.03, 700, 1.2, 'bandpass', 0.18, 0.003, 0.03); }, 60);
  }

  function creak() {
    noise(0.28, 320, 3, 'lowpass', 0.15, 0.03, 0.25);
    tone(180, 0.22, 0.05, 'triangle', 90);
  }

  function crunch() {
    noise(0.1, 2200, 1.5, 'highpass', 0.28, 0.002, 0.09);
    for (var i = 0; i < 7; i++) {
      (function (i) {
        setTimeout(function () {
          noise(0.018, 1800 + Math.random() * 2600, 2, 'bandpass', 0.2, 0.001, 0.016);
        }, i * 16 + Math.random() * 10);
      })(i);
    }
    tone(95, 0.09, 0.1, 'sine', 60);
  }

  function crack() {
    tone(2400, 0.05, 0.12, 'square', 500);
    noise(0.16, 3400, 1, 'highpass', 0.32, 0.001, 0.14);
    for (var i = 0; i < 12; i++) {
      (function (i) {
        setTimeout(function () {
          noise(0.02, 2600 + Math.random() * 3800, 3, 'bandpass', 0.18, 0.001, 0.018);
        }, i * 9 + Math.random() * 8);
      })(i);
    }
    tone(140, 0.1, 0.08, 'sine', 70);
  }

  window.CrunchyAudio = {
    ensureCtx: ensureCtx, setEnabled: setEnabled, setVolume: setVolume,
    isEnabled: isEnabled, tap: tap, creak: creak, crunch: crunch, crack: crack
  };
})();
