'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const h = require('./harness.cjs');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
function compile(wf, name, items, refs, query) {
  const code = h.node(wf, name).parameters.jsCode;
  const fn = new AsyncFunction('$input', '$', 'query', 'Buffer', code);
  const input = { first: () => items[0] };
  const select = name => ({ first: () => refs[name] });
  const ctx = { helpers: { prepareBinaryData: async bytes => ({ data: bytes.toString('base64') }) } };
  return () => fn.call(ctx, input, select, query, Buffer);
}
async function compare(label, name, items, refs, query, repeats) {
  const before = compile(h.reference, name, items, refs, query);
  const after = compile(h.workflow, name, items, refs, query);
  for (let i = 0; i < Math.min(100, repeats); i++) { await before(); await after(); }
  const samples = { v7_1: [], v8: [] };
  // Alternate order between rounds to reduce warm-up / ordering bias.
  for (let round = 0; round < 7; round++) {
    const order = round % 2 ? [['v8', after], ['v7_1', before]] : [['v7_1', before], ['v8', after]];
    for (const [key, run] of order) {
      const start = performance.now();
      for (let i = 0; i < repeats; i++) await run();
      samples[key].push((performance.now() - start) / repeats);
    }
  }
  const median = a => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)];
  const oldMs = median(samples.v7_1), newMs = median(samples.v8);
  return { label, iterations_per_round: repeats, rounds: 7, median_ms_per_call: { v7_1: oldMs, v8: newMs }, ratio_v7_1_over_v8: oldMs / newMs };
}
(async () => {
  const s = await h.pipeline();
  const requested = JSON.stringify({ ids: s.quantities.json.takeoff.rows.map(r => r.family) });
  const pricing = [h.agent(s.pricing, 'Cost_Catalog')];
  const results = [];
  results.push(await compare('Normal 71-entry catalog tool request', 'Cost_Catalog', [], { 'Settings and Cost Catalog': s.cfg }, requested, 1500));
  results.push(await compare('Normal 52-line pricing and audit', 'Calculate Costs and Audit', pricing, { 'Calculate Quantities': s.quantities }, '', 700));
  results.push(await compare('Normal 14-page PDF generation', 'Create Downloadable PDF', [s.final], {}, '', 30));
  const stress = h.clone(s.cfg);
  stress.json.catalog = Array.from({ length: 3000 }, (_, i) => ({ ...stress.json.catalog[0], id: `STRESS_${i}` })).concat(stress.json.catalog);
  const stressBase = h.clone(s.quantities); stressBase.json.catalog = stress.json.catalog;
  results.push(await compare('Synthetic future-growth stress: 3,071-entry catalog pricing', 'Calculate Costs and Audit', pricing, { 'Calculate Quantities': stressBase }, '', 200));
  const report = { node: process.version, environment: 'Local isolated Node.js; AI/network/n8n scheduling excluded',
    note: 'Microbenchmarks vary by machine. They do not measure end-to-end workflow latency or API cost.', results };
  fs.writeFileSync(path.join(h.root, 'examples/benchmark-results.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
