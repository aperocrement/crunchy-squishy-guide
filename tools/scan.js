const dsp = require('./dsp');
const f = process.argv[2], winMs = +process.argv[3] || 350, topN = +process.argv[4] || 8;
const w = dsp.readWav(f), sr = w.sampleRate, x = w.samples;
const win = Math.round(sr * winMs / 1000), hop = Math.round(sr * 0.02);
const rows = [];
for (let i = 0; i + win < x.length; i += hop) {
  let s = 0; for (let k = 0; k < win; k++) s += x[i + k] * x[i + k];
  rows.push({ i, rms: Math.sqrt(s / win) });
}
rows.sort((a, b) => b.rms - a.rms);
const shown = [];
for (const r of rows) {
  if (shown.some(s => Math.abs(s.i - r.i) < win * 1.6)) continue;
  shown.push(r);
  const st = dsp.stats(x, r.i, win, sr);
  console.log(`t=${(r.i / sr).toFixed(2)} rms=${r.rms.toFixed(3)} cent=${st.centroid.toFixed(0)} peakF=${st.peakF.toFixed(0)} lt500=${(st.bands.lt500*100).toFixed(0)}% 2-4k=${(st.bands.b2k_4k*100).toFixed(0)}% >4k=${((st.bands.b4k_8k+st.bands.gt8k)*100).toFixed(0)}%`);
  if (shown.length >= topN) break;
}
