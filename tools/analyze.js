const dsp = require('./dsp');
const files = process.argv.slice(2);
for (const f of files) {
  const w = dsp.readWav(f);
  const sr = w.sampleRate, x = w.samples;
  console.log('\n=== ' + f + ' ' + (x.length / sr).toFixed(2) + 's ===');
  const env = dsp.envelopeRms(x, Math.round(sr * 0.05), Math.round(sr * 0.01));
  // find local maxima of rms
  let maxR = 0; for (const e of env) maxR = Math.max(maxR, e.rms);
  const th = maxR * 0.35;
  const peaks = [];
  for (let i = 2; i < env.length - 2; i++) {
    if (env[i].rms > th && env[i].rms > env[i - 1].rms && env[i].rms > env[i + 1].rms) {
      if (!peaks.length || env[i].t - peaks[peaks.length - 1].t > sr * 0.08) peaks.push(env[i]);
      else if (env[i].rms > peaks[peaks.length - 1].rms) peaks[peaks.length - 1] = env[i];
    }
  }
  console.log('maxRMS', maxR.toFixed(4), 'peak count', peaks.length);
  for (const p of peaks.slice(0, 14)) {
    const st = dsp.stats(x, p.t, Math.min(x.length - p.t, Math.round(sr * 0.07)), sr);
    console.log(` t=${(p.t / sr).toFixed(2)} rms=${p.rms.toFixed(3)} centroid=${st.centroid.toFixed(0)} peakF=${st.peakF.toFixed(0)} bands ${Object.entries(st.bands).map(([k, v]) => k + '=' + (v * 100).toFixed(0) + '%').join(' ')}`);
  }
}
