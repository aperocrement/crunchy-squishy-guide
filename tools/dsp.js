// Minimal DSP toolkit: WAV I/O, radix-2 FFT, biquad filters, envelope + spectral stats.
// No dependencies. Used offline to cut and measure audio clips for the site.
'use strict';

const fs = require('fs');

function readWav(file) {
  const buf = fs.readFileSync(file);
  let off = 12, fmt = null, data = null;
  while (off < buf.length - 8) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      fmt = {
        audioFormat: buf.readUInt16LE(off + 8),
        channels: buf.readUInt16LE(off + 10),
        sampleRate: buf.readUInt32LE(off + 12),
        bits: buf.readUInt16LE(off + 22),
      };
    } else if (id === 'data') {
      data = buf.subarray(off + 8, off + 8 + size);
    }
    off += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad wav ' + file);
  if (fmt.bits !== 16 || fmt.audioFormat !== 1) throw new Error('only 16-bit PCM supported');
  const n = data.length / 2;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = data.readInt16LE(i * 2) / 32768;
  return { sampleRate: fmt.sampleRate, channels: fmt.channels, samples: out };
}

function writeWav(file, samples, sampleRate) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    let v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
}

// ---------- FFT ----------
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi, nci = cr * wi + ci * wr;
        cr = ncr; ci = nci;
      }
    }
  }
}

function spectrumMag(x, start, len, sampleRate) {
  let n = 1; while (n < len) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < len; i++) {
    const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (len - 1)); // Hann
    re[i] = (x[start + i] || 0) * w;
  }
  fft(re, im);
  const half = n / 2;
  const mag = new Float64Array(half);
  for (let i = 0; i < half; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / half;
  return { mag, bin: sampleRate / n };
}

function stats(x, start, len, sampleRate) {
  const { mag, bin } = spectrumMag(x, start, len, sampleRate);
  let sum = 0, wsum = 0, peak = 0, peakF = 0;
  const bands = { lt500: 0, b500_2k: 0, b2k_4k: 0, b4k_8k: 0, gt8k: 0 };
  for (let i = 1; i < mag.length; i++) {
    const f = i * bin;
    const p = mag[i] * mag[i];
    sum += p; wsum += p * f;
    if (p > peak) { peak = p; peakF = f; }
    if (f < 500) bands.lt500 += p;
    else if (f < 2000) bands.b500_2k += p;
    else if (f < 4000) bands.b2k_4k += p;
    else if (f < 8000) bands.b4k_8k += p;
    else bands.gt8k += p;
  }
  return {
    centroid: sum ? wsum / sum : 0,
    peakF,
    bands: {
      lt500: bands.lt500 / sum,
      b500_2k: bands.b500_2k / sum,
      b2k_4k: bands.b2k_4k / sum,
      b4k_8k: bands.b4k_8k / sum,
      gt8k: bands.gt8k / sum,
    },
  };
}

// ---------- biquad ----------
function biquad(x, sampleRate, type, f, q) {
  const w0 = 2 * Math.PI * f / sampleRate, a = Math.sin(w0) / (2 * q), c = Math.cos(w0);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
  else if (type === 'highpass') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
  else throw new Error('type');
  a0 = 1 + a; a1 = -2 * c; a2 = 1 - a;
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

function lowpassCascade(x, sampleRate, f, q, times) {
  let y = x;
  for (let i = 0; i < (times || 2); i++) y = biquad(y, sampleRate, 'lowpass', f, q || 0.707);
  return y;
}

function highpass(x, sampleRate, f, q) { return biquad(x, sampleRate, 'highpass', f, q || 0.707); }

function normalize(x, peakTarget) {
  let p = 0;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  const g = p > 1e-9 ? peakTarget / p : 1;
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}

function fadeEdges(x, sampleRate, msIn, msOut) {
  const ni = Math.round(sampleRate * msIn / 1000), no = Math.round(sampleRate * msOut / 1000);
  for (let i = 0; i < ni && i < x.length; i++) x[i] *= i / ni;
  for (let i = 0; i < no && i < x.length; i++) x[x.length - 1 - i] *= i / no;
  return x;
}

function envelopeRms(x, win, hop) {
  const out = [];
  for (let i = 0; i + win <= x.length; i += hop) {
    let s = 0;
    for (let k = 0; k < win; k++) s += x[i + k] * x[i + k];
    out.push({ t: i, rms: Math.sqrt(s / win) });
  }
  return out;
}

module.exports = { readWav, writeWav, fft, spectrumMag, stats, biquad, lowpassCascade, highpass, normalize, fadeEdges, envelopeRms };
