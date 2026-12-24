// Approximate power simulation for the "Authoring Advantage" within-class design.
// Six concepts x two items; each student authors two of six. Paired comparison of
// per-student accuracy on authored vs non-authored concepts. 2,000 reps per cell,
// two-sided alpha .05. This is a planning tool, not an analysis of human data.
const SEED = 20261224;
let t = SEED >>> 0;
const rnd = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
function randn() { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const sig = (x) => 1 / (1 + Math.exp(-x));
const tCrit = { 30: 2.045, 60: 2.001 };
function sim(n, beta, reps = 2000) {
  let hits = 0;
  for (let r = 0; r < reps; r++) {
    const diffs = [];
    for (let s = 0; s < n; s++) {
      const ability = randn() * 0.8;
      const order = [0, 1, 2, 3, 4, 5].sort(() => rnd() - 0.5);
      const authored = new Set(order.slice(0, 2));
      let aS = 0, aN = 0, nS = 0, nN = 0;
      for (let c = 0; c < 6; c++) {
        const cdiff = randn() * 0.4;
        for (let i = 0; i < 2; i++) {
          const p = sig(-0.2 + ability + cdiff + randn() * 0.4 + (authored.has(c) ? beta : 0));
          const y = rnd() < p ? 1 : 0;
          if (authored.has(c)) { aS += y; aN++; } else { nS += y; nN++; }
        }
      }
      diffs.push(aS / aN - nS / nN);
    }
    const m = diffs.reduce((x, y) => x + y, 0) / n;
    const sd = Math.sqrt(diffs.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1));
    if (Math.abs(m / (sd / Math.sqrt(n))) > tCrit[n]) hits++;
  }
  return hits / reps;
}
const rows = [];
for (const n of [30, 60]) {
  const row = { n, power: {} };
  for (const OR of [1.5, 2, 2.5, 3]) row.power[OR] = Math.round(sim(n, Math.log(OR)) * 100);
  rows.push(row);
  console.log('n=' + n + ' ' + [1.5, 2, 2.5, 3].map((OR) => 'OR ' + OR + ': ' + row.power[OR] + '%').join(' | '));
}
const lines = ['# Authoring Advantage — approximate power simulation', '', 'Seed: ' + SEED + '; 2,000 replications per cell; two-sided alpha .05; paired t approximation to the planned mixed-effects model. This is a planning calculation, not evidence from a classroom.', '', '| Students | OR 1.5 | OR 2.0 | OR 2.5 | OR 3.0 |', '|---:|---:|---:|---:|---:|'];
for (const row of rows) lines.push('| ' + row.n + ' | ' + row.power[1.5] + '% | ' + row.power[2] + '% | ' + row.power[2.5] + '% | ' + row.power[3] + '% |');
lines.push('', 'Reading: with one class of 30 students, the design has useful power only for large authoring effects (roughly OR 2.0 and above). It is a pilot, not a confirmatory trial. The mixed-effects model planned in EVALUATION_PLAN.md is more efficient than this paired approximation but will still be limited by the number of students and items.');
console.log('\n' + lines.join('\n'));
