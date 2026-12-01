/* Sound engine for the crunchy squishy toys.
 *
 * Everything you hear here is a slice of a real CC0 recording, cut and
 * filtered offline by tools/build_audio.js — no synthesised beeps, no toy
 * squeak, no music, no voice-over.
 *
 *   crack-1..8    one wax/bead pop, 70 ms, spectral centre 2.4-3.1 kHz
 *   press-1..3    the low thud of a squeeze, 300-360 ms, 100% under 500 Hz
 *   release-1..3  the airy return, 180-220 ms, centre 470-630 Hz
 *   tap-1..2      a short knuckle rap, 55 ms
 *   wax-1..2      pre-mixed shell break: 5-6 offset pops over a soft body
 *
 * iOS: the audio session must be declared *inside* the first gesture, before
 * the AudioContext is created, or Safari keeps the phone on silent and the
 * user hears nothing.
 */
(function () {
  'use strict';

  var FILES = {
    crack: ['/assets/audio/crack-1.wav', '/assets/audio/crack-2.wav', '/assets/audio/crack-3.wav',
      '/assets/audio/crack-4.wav', '/assets/audio/crack-5.wav', '/assets/audio/crack-6.wav',
      '/assets/audio/crack-7.wav', '/assets/audio/crack-8.wav'],
    press: ['/assets/audio/press-1.wav', '/assets/audio/press-2.wav', '/assets/audio/press-3.wav'],
    release: ['/assets/audio/release-1.wav', '/assets/audio/release-2.wav', '/assets/audio/release-3.wav'],
    tap: ['/assets/audio/tap-1.wav', '/assets/audio/tap-2.wav'],
    wax: ['/assets/audio/wax-1.wav', '/assets/audio/wax-2.wav']
  };

  function SoundKit() {
    this.ctx = null;
    this.buffers = {};
    this.enabled = true;
    this.volume = 0.85;
    this.loading = null;
    this.ready = false;
    this.onStatus = null;
  }

  SoundKit.prototype._status = function (s) { if (this.onStatus) this.onStatus(s); };

  /* Must be called synchronously from a user gesture. */
  SoundKit.prototype.unlock = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return Promise.resolve();
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve();
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) { /* older Safari simply has no audio session API */ }
    this.ctx = new AC();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(this.ctx.destination);
    this._status('on');
    return this.load();
  };

  SoundKit.prototype.load = function () {
    if (this.loading) return this.loading;
    var self = this;
    var names = Object.keys(FILES);
    var jobs = [];
    names.forEach(function (name) {
      self.buffers[name] = [];
      FILES[name].forEach(function (url, i) {
        jobs.push(fetch(url).then(function (r) {
          if (!r.ok) throw new Error(url + ' ' + r.status);
          return r.arrayBuffer();
        }).then(function (buf) {
          return new Promise(function (res, rej) {
            self.ctx.decodeAudioData(buf, function (dec) { self.buffers[name][i] = dec; res(); }, rej);
          });
        }));
      });
    });
    this.loading = Promise.all(jobs).then(function () {
      self.ready = true;
      self._status('ready');
    }).catch(function (err) {
      self.loading = null;
      self._status('error:' + err.message);
    });
    return this.loading;
  };

  SoundKit.prototype.setEnabled = function (on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? this.volume : 0;
    if (on) this.unlock();
  };

  SoundKit.prototype.setVolume = function (v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.enabled) this.master.gain.value = this.volume;
  };

  SoundKit.prototype._play = function (name, gain, rate) {
    if (!this.enabled || !this.ctx || !this.ready) return null;
    var list = this.buffers[name];
    if (!list || !list.length) return null;
    var buf = list[Math.floor(Math.random() * list.length)];
    if (!buf) return null;
    var src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate || 1 + (Math.random() - 0.5) * 0.06;
    var g = this.ctx.createGain();
    g.gain.value = gain === undefined ? 1 : gain;
    src.connect(g); g.connect(this.master);
    src.start(this.ctx.currentTime + 0.001);
    return { src: src, gain: g, buf: buf };
  };

  /* A squeeze: one low thud, plus one to three pops landing together. */
  SoundKit.prototype.press = function (intensity) {
    var k = Math.max(0, Math.min(1, intensity === undefined ? 0.7 : intensity));
    this._play('press', 0.55 + 0.35 * k, 0.95 + 0.1 * k);
    var pops = 1 + Math.floor(Math.random() * 3);
    for (var i = 0; i < pops; i++) this._play('crack', (0.30 + 0.25 * k) * (i === 0 ? 1 : 0.6 + Math.random() * 0.3), 0.96 + Math.random() * 0.1);
    return pops;
  };

  SoundKit.prototype.extraCrack = function () {
    this._play('crack', 0.22 + Math.random() * 0.18, 0.94 + Math.random() * 0.14);
  };

  SoundKit.prototype.release = function () { this._play('release', 0.5, 1); };
  SoundKit.prototype.tap = function () { this._play('tap', 0.42, 1); };
  SoundKit.prototype.wax = function () { this._play('wax', 0.8, 1); };

  window.SoundKit = SoundKit;
})();
