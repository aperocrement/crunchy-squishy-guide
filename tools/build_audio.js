// Builds the site's audio clips from real CC0 recordings.
// Sources (all CC0 1.0, Freesound):
//   655707  Zott820 "Wet Crunching 2"      -> crack slices
//   546086  45t "wet squish 1"             -> press rumble
//   683100  florianreichelt "bubbles"      -> release pop
// Output: ../assets/audio/*.wav (44.1 kHz mono 16-bit), plus a measurement report.
'use strict';
const fs = require('fs');
const path = require('path');
const dsp = require('./dsp');

const RAW = path.join(__dirname, 'audio_raw');
const OUT = path.join(__dirname, '..', 'assets', 'audio');
fs.mkdirSync(OUT, { recursive: true });

const report = [];
function save(name, samples, sr, meta) {
  dsp.normalize(samples, meta.peak || 0.92);
  dsp.fadeEdges(samples, sr, meta.fadeInMs || 1.5, meta.fadeOutMs || 6);
  dsp.writeWav(path.join(OUT, name + '.wav'), samples, sr);
  const st = dsp.stats(samples, 0, samples.length, sr);
  let peak = 0; for (const v of samples) peak = Math.max(peak, Math.abs(v));
  report.push({
    file: name + '.wav',
    durMs: Math.round(samples.length / sr * 1000),
    peak: +peak.toFixed(2),
    centroid: Math.round(st.centroid),
    peakF: Math.round(st.peakF),
    lt500: +(st.bands.lt500 * 100).toFixed(1),
    b500_2k: +(st.bands.b500_2k * 100).toFixed(1),
    b2k_4k: +(st.bands.b2k_4k * 100).toFixed(1),
    b4k_8k: +(st.bands.b4k_8k * 100).toFixed(1),
    gt8k: +(st.bands.gt8k * 100).toFixed(1),
    kbps: Math.round(samples.length * 2 / 1024),
  });
}

function slice(x, sr, t0, ms) {
  const i0 = Math.round(t0 * sr), n = Math.round(ms / 1000 * sr);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = x[i0 + i] || 0;
  return y;
}

const crunch = dsp.readWav(path.join(RAW, '655707_2558531-hq.wav'));
const squish = dsp.readWav(path.join(RAW, '546086_11374968-hq.wav'));
const bubbles = dsp.readWav(path.join(RAW, '683100_6253486-hq.wav'));

/* ---------- 1. bead crack: 60-70 ms slices, centreed 2.4-3.0 kHz ---------- */
// Candidate onsets chosen by scanning RMS peaks in the raw file (see report).
const crackOnsets = [0.215, 0.505, 0.63, 1.51, 5.05, 8.59, 10.17, 0.33];
const crackCuts = [];
crackOnsets.forEach((t, i) => {
  let y = slice(crunch.samples, crunch.sampleRate, t, 70);
  y = dsp.highpass(y, crunch.sampleRate, 1100, 0.707);
  y = dsp.lowpassCascade(y, crunch.sampleRate, 4400, 0.707, 2);
  crackCuts.push(y);
  save('crack-' + (i + 1), y, crunch.sampleRate, { peak: 0.95, fadeInMs: 0.6, fadeOutMs: 10 });
});

/* ---------- 2. press: low rumble, >=97% energy under 500 Hz ---------- */
const pressCuts = [[26.80, 0.36], [27.14, 0.30], [28.10, 0.30]];
pressCuts.forEach(([t, ms], i) => {
  let y = slice(squish.samples, squish.sampleRate, t, ms * 1000);
  y = dsp.lowpassCascade(y, squish.sampleRate, 520, 0.707, 2);
  y = dsp.lowpassCascade(y, squish.sampleRate, 640, 0.707, 1);
  save('press-' + (i + 1), y, squish.sampleRate, { peak: 0.95, fadeInMs: 2, fadeOutMs: 40 });
});

/* ---------- 3. release: bubble pop ---------- */
[[0.23, 0.22], [0.36, 0.18], [0.63, 0.20]].forEach(([t, ms], i) => {
  let y = slice(bubbles.samples, bubbles.sampleRate, t, ms * 1000);
  y = dsp.highpass(y, bubbles.sampleRate, 260, 0.707);
  y = dsp.lowpassCascade(y, bubbles.sampleRate, 2600, 0.707, 1);
  save('release-' + (i + 1), y, bubbles.sampleRate, { peak: 0.85, fadeInMs: 3, fadeOutMs: 20 });
});

/* ---------- 4. tap: soft, short, no damage ---------- */
[[0.215, 55], [0.505, 55]].forEach(([t, ms], i) => {
  let y = slice(crunch.samples, crunch.sampleRate, t, ms);
  y = dsp.lowpassCascade(y, crunch.sampleRate, 2400, 0.707, 2);
  y = dsp.highpass(y, crunch.sampleRate, 380, 0.707);
  save('tap-' + (i + 1), y, crunch.sampleRate, { peak: 0.5, fadeInMs: 1.2, fadeOutMs: 8 });
});

/* ---------- 5. wax shell: one big rip = staggered cracks + soft body ---------- */
function mixAt(dst, src, offsetMs, gain, sr) {
  const off = Math.round(offsetMs / 1000 * sr);
  for (let i = 0; i < src.length; i++) {
    const j = off + i;
    if (j >= 0 && j < dst.length) dst[j] += src[i] * gain;
  }
}
[[0, 300], [14, 380]].forEach(([start, dur], v) => {
  const sr = crunch.sampleRate;
  const n = Math.round(dur / 1000 * sr);
  const y = new Float32Array(n);
  const picks = v === 0 ? [5, 6, 4, 7, 2] : [7, 4, 0, 3, 5, 6];
  picks.forEach((p, i) => {
    const c = crackCuts[p];
    const stretched = new Float32Array(Math.round(c.length * 1.35));
    for (let k = 0; k < stretched.length; k++) stretched[k] = c[Math.floor(k / 1.35)] || 0;
    mixAt(y, stretched, i * 11 + (i === 0 ? 0 : 4), 1 - i * 0.11, sr);
  });
  // body: low-passed squish under the rip, so the shell feels thick
  let body = slice(squish.samples, squish.sampleRate, 26.80, 300);
  body = dsp.lowpassCascade(body, squish.sampleRate, 260, 0.707, 2);
  mixAt(y, body, 6, 0.5, sr);
  save('wax-' + (v + 1), y, sr, { peak: 1.0, fadeInMs: 0.5, fadeOutMs: 55 });
});

/* ---------- report ---------- */
fs.writeFileSync(path.join(__dirname, 'audio-report.json'), JSON.stringify(report, null, 2));
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('file', 14) + pad('ms', 6) + pad('cent', 7) + pad('peakF', 7) + pad('<500', 7) + pad('0.5-2k', 8) + pad('2-4k', 7) + pad('4-8k', 7) + pad('>8k', 6) + 'KB');
for (const r of report) {
  console.log(pad(r.file, 14) + pad(r.durMs, 6) + pad(r.centroid, 7) + pad(r.peakF, 7) + pad(r.lt500, 7) + pad(r.b500_2k, 8) + pad(r.b2k_4k, 7) + pad(r.b4k_8k, 7) + pad(r.gt8k, 6) + r.kbps);
}
