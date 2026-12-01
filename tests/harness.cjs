'use strict';
// Run the actual exported node code. The AI responses below are SYNTHETIC,
// intentionally fixed fixtures. This is not an n8n emulator or an AI evaluation.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const workflow = JSON.parse(fs.readFileSync(path.join(__dirname, 'prototype-v8.json')));
const reference = JSON.parse(fs.readFileSync(path.join(__dirname, 'reference-v7.1.json')));
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const clone = value => structuredClone(value);
const asItem = json => ({ json });
const FIXED_DATE = '2026-11-30T12:00:00.000Z';
class TestDate extends Date {
  constructor(...args) { super(...(args.length ? args : [FIXED_DATE])); }
  static now() { return new Date(FIXED_DATE).valueOf(); }
}
const node = (wf, name) => {
  const found = wf.nodes.find(n => n.name === name);
  assert.ok(found, `Missing node: ${name}`);
  return found;
};
async function runCode(wf, name, items, refs = {}, query = '') {
  const params = node(wf, name).parameters;
  const code = params.jsCode ?? params.code;
  assert.equal(typeof code, 'string', `No code in ${name}`);
  const select = name => {
    assert.ok(refs[name], `No fixture reference for ${name}`);
    const values = Array.isArray(refs[name]) ? refs[name] : [refs[name]];
    return { first: () => values[0], all: () => values };
  };
  const input = { first: () => items[0], all: () => items, item: items[0] };
  const helpers = {
    async getBinaryDataBuffer(index, key) {
      return Buffer.from(items[index].binary[key].data, 'base64');
    },
    async prepareBinaryData(bytes, fileName, mimeType) {
      return { data: Buffer.from(bytes).toString('base64'), fileName, mimeType };
    },
  };
  return new AsyncFunction('$input', '$', 'query', '$execution', 'Buffer', 'Date', code)
    .call({ helpers }, input, select, query, { id: 'offline-execution-001' }, Buffer, TestDate);
}
function gemini(value, extra = {}) {
  return asItem({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }], ...extra });
}
function agent(output, tool) {
  return asItem({ output: JSON.stringify(output), intermediateSteps: tool ? [{ action: { tool }, observation: 'Synthetic fixture tool observation' }] : [] });
}
function form(overrides = {}, bytes = Buffer.from('89504e470d0a1a0a0000000049454e44ae426082', 'hex')) {
  return { json: { 'Project name': 'Synthetic Cottage', 'Location / ZIP': 'Example only - national rates',
    'Finish level': 'Standard', Foundation: 'Follow drawing', 'Project ID (optional)': 'fixture-house', ...overrides },
    binary: { Plan_file: { data: bytes.toString('base64'), mimeType: 'image/png', fileName: 'synthetic-placeholder.png' } } };
}
function fixture(schema, secondSchema, variant = 'cottage') {
  const area = variant === 'larger' ? 2160 : 1378;
  const width = variant === 'larger' ? 54 : 47.5;
  const depth = area / width;
  const metricNames = schema.properties.metrics.items.properties.name.enum;
  const values = { conditioned_area_sf: area, stories: 1, footprint_area_sf: area,
    footprint_width_ft: width, footprint_depth_ft: depth, perimeter_ft: 2 * (width + depth),
    wall_height_ft: 9, partition_length_ft: area * .11, vaulted_area_sf: 0,
    roof_pitch_rise: 6, bedrooms: 3, bathrooms: 2, windows: 8,
    exterior_single_doors: 2, exterior_double_doors: 1, exterior_sliding_doors: 0,
    interior_doors: 7, closet_door_assemblies: 3, toilets: 2, bath_basins: 3,
    showers: 1, tub_showers: 1, separate_tubs: 0, kitchen_sinks: 1,
    laundry_sinks: 1, dishwashers: 1, washers: 1, base_cabinet_lf: 24,
    upper_cabinet_lf: 14, countertop_sf: 52.8, patio_sf: 160, deck_sf: 0,
    porch_roof_sf: 0, railing_lf: 0, step_sets: 1, fireplaces: 0 };
  const observation = { readable: true, page_count: 1, building_type: 'single_family_detached',
    foundation_clue: 'crawlspace', roof_clue: 'Synthetic simple gable assumption',
    metrics: metricNames.map(name => ({ name, value: values[name] ?? null,
      basis: 'printed', evidence: `SYNTHETIC FIXTURE: ${name}`, confidence: 'high' })),
    rooms: [], notes: ['Synthetic test response, not a real vision read.'], uncertainties: [], unsupported_features: [] };
  const featureCounts = { window: 8, exterior_single: 2, exterior_double: 1,
    interior_door: 7, closet_door: 3, toilet: 2, bath_basin: 3, shower: 1,
    tub_shower: 1, kitchen_sink: 1, laundry_sink: 1, dishwasher: 1, washer: 1, step_set: 1 };
  const features = Object.entries(featureCounts).flatMap(([kind, count]) => Array.from({ length: count }, (_, i) => ({
    id: `${kind}-${i + 1}`, kind, location: `Synthetic ${kind} location ${i + 1}`, quantity: 1,
    units_per_opening: kind === 'window' ? 1 : null, width_ft: null, height_ft: null,
    evidence: 'Synthetic registry record, not derived from an uploaded plan.' })));
  const rooms = [
    ['Living / kitchen', 500, 'dry'], ['Primary bedroom', 175, 'dry'],
    ['Bedroom 2', 150, 'dry'], ['Bedroom 3', 150, 'dry'],
    ['Ensuite', 65, 'tile'], ['Bath', 45, 'tile'], ['Laundry / mud', 60, 'tile'],
  ].map(([name, area, floor_finish]) => ({ name, length_ft: null, width_ft: null,
    area_sf: area, floor_finish, ceiling_type: 'flat', ceiling_height_ft: 9, evidence: 'Synthetic test room' }));
  observation.rooms = rooms.map(({ name, length_ft, width_ft, area_sf, evidence }) => ({ name, length_ft, width_ft, area_sf, evidence }));
  const region = (id, kind, length, width) => ({ id, kind, name: `Synthetic ${kind}`, basis: 'derived',
    area_sf: length * width, components: [{ operation: 'add', length_ft: length, width_ft: width, evidence: 'Synthetic dimensions' }], evidence: 'Synthetic region' });
  const verified = { plan: clone(observation), features,
    coverage: secondSchema.properties.coverage.items.properties.category.enum.map(category => ({ category, status: 'complete', note: 'Complete synthetic inventory' })),
    rooms, regions: [region('footprint-1', 'footprint', width, depth), region('patio-1', 'patio', 20, 8)],
    cabinetry: [
      { id: 'base-1', kind: 'base', location: 'Synthetic kitchen', quantity: 24, length_ft: 24, width_ft: null, evidence: 'Synthetic run' },
      { id: 'upper-1', kind: 'upper', location: 'Synthetic kitchen', quantity: 14, length_ft: 14, width_ft: null, evidence: 'Synthetic run' },
      { id: 'counter-1', kind: 'counter', location: 'Synthetic kitchen', quantity: 52.8, length_ft: 24, width_ft: 2.2, evidence: 'Synthetic counter' },
    ], main_bounding_box: { width_ft: width, depth_ft: depth, evidence: 'Synthetic bounding rectangle' },
    corrections: [], unresolved: [] };
  return { initial: observation, verified };
}
async function prepare(wf = workflow, options = {}) {
  const uploaded = form(options.form);
  const cfg = (await runCode(wf, 'Settings and Cost Catalog', [uploaded]))[0];
  const visual = (await runCode(wf, 'Prepare Visual Input', [cfg]))[0];
  const refs = { 'Settings and Cost Catalog': cfg, 'Prepare Visual Input': visual };
  const firstSchema = visual.json.request.generationConfig.responseJsonSchema;
  // Obtain the actual second-pass schema through the actual preparation node.
  const dummy = { settings: cfg.json.settings, plan: {} };
  const second = (await runCode(wf, 'Prepare Visual Verification', [], { ...refs, 'Validate Initial Plan': asItem(dummy) }))[0];
  const data = fixture(firstSchema, second.json.request.generationConfig.responseJsonSchema, options.variant);
  if (options.change) options.change(data);
  const initial = (await runCode(wf, 'Validate Initial Plan', [gemini(data.initial)], refs))[0];
  refs['Validate Initial Plan'] = initial;
  const verificationRequest = (await runCode(wf, 'Prepare Visual Verification', [], refs))[0];
  const valid = (await runCode(wf, 'Validate Plan', [gemini(data.verified)], refs))[0];
  refs['Validate Plan'] = valid;
  return { cfg, visual, verificationRequest, data, valid, refs };
}
const choices = { foundation: 'crawlspace', roof: 'asphalt', siding: 'vinyl', dry_floor: 'lvp', roof_pitch_rise: 6, assumptions: [], flags: [] };
async function pipeline(wf = workflow, options = {}) {
  const state = await prepare(wf, options);
  const selected = { ...choices, ...options.choices };
  const quantities = (await runCode(wf, 'Calculate Quantities', [agent(selected, 'Quantity_Preview')], state.refs))[0];
  const pricing = { mappings: quantities.json.takeoff.rows.map(r => ({ line_id: r.line_id, catalog_id: r.family })), flags: [], summary: 'Synthetic pricing selection' };
  const priced = (await runCode(wf, 'Calculate Costs and Audit', [agent(pricing, 'Cost_Catalog')], { 'Calculate Quantities': quantities }))[0];
  const review = { status: 'budget_ready', summary: 'Synthetic offline review. Not a real AI review.', findings: [], memory_note: 'Synthetic new project' };
  const final = (await runCode(wf, 'Finalize Reviewed Estimate', [agent(review, options.skipAudit ? null : 'Estimate_Audit')], { 'Calculate Costs and Audit': priced }))[0];
  const pdf = (await runCode(wf, 'Create Downloadable PDF', [final]))[0];
  return { ...state, quantities, pricing, priced, review, final, pdf };
}
module.exports = { root, workflow, reference, clone, node, runCode, asItem, gemini, agent, form, fixture, prepare, pipeline, choices };
