// Prints what gait.js makes of the measured curves: node dev/gaittest.mjs
import * as g from '../src/gait.js'
const D = 57.2958
for (const v of [0.8, 1.2, 1.6, 2.0, 2.5, 3.5, 4.5]) {
  const S = g.strideLength(v), off = g.offAt(v), o = g.newFoot(), rows = []; let ymin = 9, ymax = 0, slide = 0, over = 0, clr = 9, jump = 0, pf, py, worst = 0, kmax = 0
  for (let i = 0; i <= 400; i++) { const p = i / 400; g.ankle(o, p, v); const h = g.pelvisHeight(p, v); ymin = Math.min(ymin, h); ymax = Math.max(ymax, h); const L = Math.hypot(o.f - 0.0087 * Math.cos(p * 6.2832), h - g.HIP - o.y); over = Math.max(over, L); const knee = Math.acos(Math.min(1, (L * L - g.THIGH ** 2 - g.SHIN ** 2) / (2 * g.THIGH * g.SHIN))) * D; if (!o.down) { kmax = Math.max(kmax, knee); clr = Math.min(clr, o.y - g.under(o)) }
    if (pf !== undefined) { jump = Math.max(jump, Math.abs(o.f - pf) * 400, 0) } pf = o.f; const e = Math.abs(knee - g.kneeAngle(p, v) * D); if (o.down && p > 0.13 && p < 0.48) worst = Math.max(worst, e); if (i % 40 === 0) rows.push([p, +knee.toFixed(0), +(g.kneeAngle(p, v) * D).toFixed(0), +(g.hipAngle(p, v) * D).toFixed(0), +(o.pitch * D).toFixed(0), +o.f.toFixed(2), +o.y.toFixed(3)].join('/')) }
  console.log(`v ${v} stride ${S.toFixed(2)} cadence ${(v / S * 120).toFixed(0)}/min off ${off.toFixed(2)} pelvis ${ymin.toFixed(3)}..${ymax.toFixed(3)} longest leg ${over.toFixed(3)} swing knee ${kmax.toFixed(0)} clearance ${(clr * 1000).toFixed(0)}mm knee error in stance ${worst.toFixed(1)}`); console.log('   p/knee/data/hip/pitch/f/y  ' + rows.join('  '))
}
