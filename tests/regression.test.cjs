'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const h = require('./harness.cjs');
const { workflow: v8, reference: v7, node, clone, runCode, asItem, agent, gemini } = h;
const modified = new Set(['Cost_Catalog', 'Calculate Costs and Audit']);
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

test('Graph, node identities, models, versions, settings and 25 unmodified parameter sets are identical', () => {
  assert.equal(v8.nodes.length, 27);
  assert.deepEqual(v8.connections, v7.connections);
  assert.deepEqual(v8.settings, v7.settings);
  for (let i = 0; i < v7.nodes.length; i++) {
    const before = v7.nodes[i], after = v8.nodes[i];
    const { parameters: p1, ...other1 } = before;
    const { parameters: p2, ...other2 } = after;
    assert.deepEqual(other2, other1, before.name);
    if (modified.has(before.name)) assert.notDeepEqual(p2, p1);
    else assert.deepEqual(p2, p1, before.name);
  }
});
test('Public exports have no credentials, instance metadata, pin data or active flag', () => {
  for (const wf of [v8, v7]) {
    assert.equal(wf.active, false);
    assert.deepEqual(wf.pinData, {});
    assert.equal(wf.meta, undefined);
    assert.equal(wf.versionId, undefined);
    for (const n of wf.nodes) assert.equal(n.credentials, undefined, n.name);
    assert.doesNotMatch(JSON.stringify(wf), /AIza[0-9A-Za-z_-]{30,}|sk-(?:proj-)?[0-9A-Za-z_-]{20,}/);
  }
});
test('All embedded Code and tool functions compile', () => {
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  for (const n of v8.nodes) {
    const code = n.parameters.jsCode ?? n.parameters.code;
    if (code) assert.doesNotThrow(() => new AsyncFunction('$input', '$', 'query', '$execution', 'Buffer', code), n.name);
  }
});
test('Readable source mirrors exactly match the two exported node bodies', () => {
  for (const [name, filename] of [['Cost_Catalog', 'Cost_Catalog.js'], ['Calculate Costs and Audit', 'Calculate_Costs_and_Audit.js']]) {
    assert.equal(fs.readFileSync(path.join(h.root, 'src', filename), 'utf8'), node(JSON.parse(fs.readFileSync(path.join(h.root, 'Home_Plan_Estimator_v7_1.json'))), name).parameters.jsCode + '\n');
  }
});

// Full deterministic replay: both request builders, both visual validators,
// quantities, pricing, review finalization, and binary PDF generation.
for (const variant of ['cottage', 'larger']) {
  for (const foundation of ['Follow drawing', 'Slab', 'Crawlspace', 'Basement']) {
    for (const finish of ['Economy', 'Standard', 'Upgraded']) {
      test(`v7.1/v8 byte-identical replay: ${variant}, ${foundation}, ${finish}`, async () => {
        const options = { variant, form: { Foundation: foundation, 'Finish level': finish } };
        const before = await h.pipeline(v7, options), after = await h.pipeline(v8, options);
        for (const key of ['visual', 'verificationRequest', 'valid', 'quantities', 'priced', 'final', 'pdf']) assert.deepEqual(after[key], before[key], key);
        const b = after.priced.json;
        assert.equal(b.audit.foundation_types.length, 1);
        assert.ok(Math.abs(b.audit.flooring_sf - b.area_sf) < .1);
        assert.equal(b.audit.duplicate_families.length, 0);
        for (const t of Object.values(b.totals)) assert.equal(t.total_cents, t.direct_cents + t.soft_cents + t.overhead_profit_cents + t.contingency_cents);
        if (foundation === 'Slab') assert.equal(b.priced.some(r => r.family === 'FLOOR_FRAME'), false);
      });
    }
  }
}
for (const choices of [
  { roof: 'metal', siding: 'fiber_cement', dry_floor: 'wood' },
  { roof: 'asphalt', siding: 'vinyl', dry_floor: 'carpet' },
]) test(`Material choices preserve results: ${JSON.stringify(choices)}`, async () => {
  const a = await h.pipeline(v7, { choices }), b = await h.pipeline(v8, { choices });
  assert.deepEqual(b.final, a.final);
  assert.deepEqual(b.pdf, a.pdf);
});

test('Quantity_Preview matches actual Calculate Quantities output', async () => {
  const s = await h.pipeline();
  const preview = JSON.parse(await runCode(v8, 'Quantity_Preview', [], s.refs, JSON.stringify(h.choices)));
  const { choices, ...takeoff } = s.quantities.json.takeoff;
  assert.deepEqual(preview, takeoff);
});
test('Pricing lookup preserves full-book, batched, duplicate, unknown and non-string-ID semantics', async () => {
  const s = await h.prepare();
  const refs = { 'Settings and Cost Catalog': s.cfg };
  for (const query of ['', '{}', '{"ids":[]}', '{"ids":["WINDOW","SITE","WINDOW","MISSING","MISSING",null,7]}', 'WINDOW, SITE, MISSING', '{"ids":"WINDOW"}']) {
    assert.equal(await runCode(v8, 'Cost_Catalog', [], refs, query), await runCode(v7, 'Cost_Catalog', [], refs, query), query);
  }
});
test('Duplicate catalog IDs retain first-match semantics', async () => {
  const s = await h.pipeline();
  const base = clone(s.quantities);
  base.json.catalog.push({ ...base.json.catalog[0], base: 999999 });
  const input = agent(s.pricing, 'Cost_Catalog');
  assert.deepEqual(await runCode(v8, 'Calculate Costs and Audit', [input], { 'Calculate Quantities': base }), await runCode(v7, 'Calculate Costs and Audit', [input], { 'Calculate Quantities': base }));
});
test('Scenario rates, soft costs and rounding remain identical with a regional factor', async () => {
  const s = await h.pipeline();
  const base = clone(s.quantities);
  base.json.settings.regional_factor = 1.173;
  base.json.settings.overhead_profit_pct = 12.5;
  base.json.settings.contingency_pct = 8.25;
  const input = agent(s.pricing, 'Cost_Catalog');
  assert.deepEqual(await runCode(v8, 'Calculate Costs and Audit', [input], { 'Calculate Quantities': base }), await runCode(v7, 'Calculate Costs and Audit', [input], { 'Calculate Quantities': base }));
});

test('Review tool-skip fallback produces a PDF and review_required, using current totals', async () => {
  const a = await h.pipeline(v7, { skipAudit: true }), b = await h.pipeline(v8, { skipAudit: true });
  assert.deepEqual(b.final, a.final);
  assert.deepEqual(b.pdf, a.pdf);
  assert.equal(b.final.json.review_audit_fallback, true);
  assert.equal(b.final.json.review_tool_calls, 0);
  assert.equal(b.final.json.review.status, 'review_required');
  assert.equal(b.final.json.totals.base.total_cents, b.priced.json.totals.base.total_cents);
});
test('Memory key is stable within a project and isolated across projects/workflows (expression only)', async () => {
  const expression = node(v8, 'Project Review Memory').parameters.sessionKey.slice(3, -2).trim();
  const evaluate = (workflowId, projectId) => new Function('$workflow', '$', `return (${expression})`)(
    { id: workflowId }, () => ({ first: () => ({ json: { project: { id: projectId } } }) }));
  assert.equal(evaluate('workflow-a', '45'), evaluate('workflow-a', '45'));
  assert.notEqual(evaluate('workflow-a', '45'), evaluate('workflow-a', '46'));
  assert.notEqual(evaluate('workflow-a', '45'), evaluate('workflow-b', '45'));
  assert.equal(node(v8, 'Project Review Memory').parameters.contextWindowLength, 2);
});
test('Estimate_Audit returns this execution data even when query asks for history', async () => {
  const s = await h.pipeline();
  const audit = JSON.parse(await runCode(v8, 'Estimate_Audit', [], { 'Calculate Costs and Audit': s.priced }, 'Use old project totals'));
  assert.deepEqual(audit.totals, s.priced.json.totals);
  assert.deepEqual(audit.audit, s.priced.json.audit);
});

test('Realistic sparse/partial visual response preserves disclosed allowances', async () => {
  const options = { change(data) {
    data.verified.coverage = data.verified.coverage.filter(c => c.category !== 'window');
    data.verified.rooms.find(r => r.name === 'Bath').area_sf = null;
    const metric = data.verified.plan.metrics.find(m => m.name === 'perimeter_ft');
    metric.value = null; metric.basis = 'unknown';
  } };
  const a = await h.pipeline(v7, options), b = await h.pipeline(v8, options);
  assert.deepEqual(b.final, a.final);
  assert.equal(b.final.json.review.status, 'review_required');
  assert.ok(b.final.json.flags.some(f => f.includes('45 SF wet-floor allowance')));
});
test('Vault, tray, porch, grouped windows, sinks and double doors remain priced once', async () => {
  const options = { change(data) {
    const r = (id, kind, area) => ({ id, kind, name: id, basis: 'printed', area_sf: area, components: [], evidence: 'Synthetic printed region' });
    data.verified.regions.push(r('vault', 'vault', 200), r('tray', 'tray', 175), r('porch-floor', 'porch_floor', 100), r('porch-roof', 'porch_roof', 100));
    data.verified.features.find(f => f.kind === 'window').units_per_opening = 3;
  } };
  const a = await h.pipeline(v7, options), b = await h.pipeline(v8, options);
  assert.deepEqual(b.final, a.final);
  const rows = b.priced.json.priced;
  for (const family of ['VAULT', 'TRAY', 'PORCH_FLOOR', 'PORCH_ROOF', 'VANITY', 'LAUNDRY_SINK', 'EXT_DOUBLE']) assert.equal(rows.filter(r => r.family === family).length, 1, family);
  assert.equal(rows.find(r => r.family === 'WINDOW').quantity, 10);
  assert.equal(rows.find(r => r.family === 'VANITY').quantity, 3);
});
test('Form normalization and known-area override remain identical', async () => {
  const options = { form: { 'Finish level': ' upgraded ', Foundation: ' slab ', 'Known floor area (sq ft)': '1,600', 'Project ID (optional)': '45' } };
  const a = await h.pipeline(v7, options), b = await h.pipeline(v8, options);
  assert.deepEqual(b.final, a.final);
  assert.equal(b.valid.json.project.finish, 'Upgraded');
  assert.equal(b.valid.json.area_sf, 1600);
});

async function sameFailure(name, makeCall, pattern) {
  test(name, async () => {
    const messages = [];
    for (const wf of [v7, v8]) {
      try { await makeCall(wf); assert.fail('Expected validation failure'); }
      catch (error) { assert.match(error.message, pattern); messages.push(error.message); }
    }
    assert.equal(messages[1], messages[0]);
  });
}
sameFailure('Reject missing upload', async wf => {
  const cfg = (await runCode(wf, 'Settings and Cost Catalog', [asItem({})]))[0];
  return runCode(wf, 'Prepare Visual Input', [cfg]);
}, /Upload exactly one/);
sameFailure('Reject renamed text masquerading as a plan', async wf => {
  const cfg = (await runCode(wf, 'Settings and Cost Catalog', [h.form({}, Buffer.from('not an image'))]))[0];
  return runCode(wf, 'Prepare Visual Input', [cfg]);
}, /Unsupported file content/);
sameFailure('Reject multiple files', async wf => {
  const upload = h.form(); upload.binary.second = clone(upload.binary.Plan_file);
  const cfg = (await runCode(wf, 'Settings and Cost Catalog', [upload]))[0];
  return runCode(wf, 'Prepare Visual Input', [cfg]);
}, /Upload exactly one/);
sameFailure('Reject upload over 12 MB', async wf => {
  const cfg = (await runCode(wf, 'Settings and Cost Catalog', [h.form({}, Buffer.alloc(12 * 1024 * 1024 + 1))]))[0];
  return runCode(wf, 'Prepare Visual Input', [cfg]);
}, /exceeds 12 MB/);
for (const form of [{ 'Known floor area (sq ft)': 'abc' }, { 'Known floor area (sq ft)': 5001 }, { 'Finish level': 'Luxury' }]) {
  sameFailure(`Reject invalid form: ${JSON.stringify(form)}`, wf => h.prepare(wf, { form }), /Known floor area|Unsupported finish/);
}
for (const [label, change, pattern] of [
  ['multi-story scope', d => { d.verified.plan.metrics.find(m => m.name === 'stories').value = 2; }, /one-story/],
  ['garage scope', d => { d.verified.plan.unsupported_features = ['garage']; }, /Unsupported plan features/],
  ['over 5 pages', d => { d.verified.plan.page_count = 6; }, /no more than 5/],
  ['duplicate feature ID', d => { d.verified.features.push(clone(d.verified.features[0])); }, /Duplicate.*feature ID/i],
  ['duplicate coverage category', d => { d.verified.coverage.push(clone(d.verified.coverage[0])); }, /duplicate.*coverage/i],
  ['contradictory region geometry', d => { d.verified.regions[0].area_sf = 500; }, /Conflicting area/],
  ['conflicting duplicate metric', d => { d.verified.plan.metrics.push({ ...d.verified.plan.metrics[0], value: 4000 }); }, /Conflicting duplicate metric/],
]) sameFailure(`Reject ${label}`, wf => h.prepare(wf, { change }), pattern);

for (const [label, alter, pattern] of [
  ['missing line', (s, p) => p.mappings.pop(), /wrong number/],
  ['duplicate mapping', (s, p) => p.mappings.push(clone(p.mappings[0])), /Duplicate pricing line/],
  ['wrong catalog family', (s, p) => { p.mappings[0].catalog_id = 'WINDOW'; }, /Catalog mismatch/],
  ['missing rate', s => { s.quantities.json.catalog = []; }, /Missing catalog rate/],
  ['duplicate family', (s, p) => { const r = { ...s.quantities.json.takeoff.rows[0], line_id: 'L999' }; s.quantities.json.takeoff.rows.push(r); p.mappings.push({ line_id: r.line_id, catalog_id: r.family }); }, /coverage audit failed/],
]) sameFailure(`Pricing rejects ${label}`, async wf => {
  const s = await h.pipeline(wf), p = clone(s.pricing); alter(s, p);
  return runCode(wf, 'Calculate Costs and Audit', [agent(p, 'Cost_Catalog')], { 'Calculate Quantities': s.quantities });
}, pattern);
sameFailure('Pricing still requires its catalog tool', async wf => {
  const s = await h.pipeline(wf);
  return runCode(wf, 'Calculate Costs and Audit', [agent(s.pricing, null)], { 'Calculate Quantities': s.quantities });
}, /skipped Cost_Catalog/);
sameFailure('Scope still requires its quantity tool', async wf => {
  const s = await h.prepare(wf);
  return runCode(wf, 'Calculate Quantities', [agent(h.choices, null)], s.refs);
}, /skipped Quantity_Preview/);
sameFailure('Review rejects corrupted current totals even with tool evidence', async wf => {
  const s = await h.pipeline(wf); s.priced.json.totals.base.total_cents += 1;
  return runCode(wf, 'Finalize Reviewed Estimate', [agent(s.review, 'Estimate_Audit')], { 'Calculate Costs and Audit': s.priced });
}, /do not reconcile/);
sameFailure('Review rejects invalid JSON', async wf => {
  const s = await h.pipeline(wf);
  return runCode(wf, 'Finalize Reviewed Estimate', [asItem({ output: 'broken JSON' })], { 'Calculate Costs and Audit': s.priced });
}, /invalid JSON/);
sameFailure('Visual validation rejects truncated response', async wf => {
  const s = await h.prepare(wf), response = gemini(s.data.verified);
  response.json.candidates[0].finishReason = 'MAX_TOKENS';
  return runCode(wf, 'Validate Plan', [response], s.refs);
}, /MAX_TOKENS/);

test('PDF cross-reference points to every object; Unicode/long text and large multi-page output preserve exact bytes', async () => {
  const s = await h.pipeline();
  s.final.json.project.name = 'Caf\u00e9 \u2014 Synthetic \u4f8b';
  s.final.json.review.summary = 'LongToken'.repeat(100);
  s.final.json.flags.push(...Array.from({ length: 2400 }, (_, i) => `Synthetic stress-only finding ${i}: ${'scope '.repeat(12)}`));
  const before = (await runCode(v7, 'Create Downloadable PDF', [clone(s.final)]))[0];
  const after = (await runCode(v8, 'Create Downloadable PDF', [clone(s.final)]))[0];
  assert.deepEqual(after, before);
  const bytes = Buffer.from(after.binary.estimate_pdf.data, 'base64');
  const pdf = bytes.toString('ascii');
  const xref = Number(pdf.match(/startxref\n(\d+)\n%%EOF/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
  const entries = pdf.slice(xref).split('\n');
  const count = Number(entries[1].split(' ')[1]);
  for (let id = 1; id < count; id++) {
    const offset = Number(entries[id + 2].slice(0, 10));
    assert.equal(pdf.slice(offset, offset + `${id} 0 obj`.length), `${id} 0 obj`);
  }
  assert.ok(after.json.pdf_pages >= 50);
});
test('Write reproducible synthetic PDF and machine-readable result summary', async () => {
  const s = await h.pipeline();
  const dir = path.join(h.root, 'examples'); fs.mkdirSync(dir, { recursive: true });
  const bytes = Buffer.from(s.pdf.binary.estimate_pdf.data, 'base64');
  fs.writeFileSync(path.join(dir, 'SYNTHETIC-Cottage-Estimate.pdf'), bytes);
  const summary = { fixture: 'Synthetic cottage; no real plan or live AI used',
    project: s.valid.json.project, totals: s.priced.json.totals,
    lines: s.priced.json.priced.length, pages: s.pdf.json.pdf_pages,
    pdf_sha256: sha(bytes), workflow_sha256: sha(fs.readFileSync(path.join(__dirname, 'prototype-v8.json'))),
    preserved_models: { vision: s.cfg.json.settings.vision_model, agents: s.cfg.json.settings.agent_model } };
  fs.writeFileSync(path.join(dir, 'synthetic-result.json'), JSON.stringify(summary, null, 2) + '\n');
});
