'use strict';
// Separate, explicitly mocked test workflows. Never import these as production.
// The production JSON remains intact; its real AI nodes are not replaced there.
const fs = require('node:fs');
const path = require('node:path');
const h = require('./harness.cjs');
const codeNode = (name, code, index) => ({ id: `replay-${index}`, name,
  type: 'n8n-nodes-base.code', typeVersion: 2, position: [index * 260, 0],
  parameters: { jsCode: code } });
const variants = [
  { slug: 'standard-crawl', form: { Foundation: 'Follow drawing', 'Finish level': 'Standard' } },
  { slug: 'upgraded-slab', form: { Foundation: 'Slab', 'Finish level': 'Upgraded' } },
  { slug: 'economy-basement-review-fallback', form: { Foundation: 'Basement', 'Finish level': 'Economy', 'Project ID (optional)': '45' }, skipAudit: true },
];
(async () => {
  const dir = path.join(h.root, 'tests/generated'); fs.mkdirSync(dir, { recursive: true });
  for (const [label, wf] of [['v7', h.reference], ['v8', h.workflow]]) {
    for (const options of variants) {
      const state = await h.pipeline(wf, options);
      const id = `replay-${label}-${options.slug}`;
      const manual = { id: 'replay-trigger', name: 'Manual Replay', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [-520, 0], parameters: {} };
      const nodes = [manual, codeNode('Synthetic Upload (TEST ONLY)', `return [${JSON.stringify(h.form(options.form))}];`, 0)];
      function actual(name) {
        const n = h.clone(h.node(wf, name));
        n.position = [nodes.length * 260, 0];
        nodes.push(n);
      }
      const mock = (name, code) => nodes.push(codeNode(name, code, nodes.length));
      actual('Settings and Cost Catalog'); actual('Prepare Visual Input');
      mock('Vision Reader - Gemini', `// MOCKED model response, no network or API spend.\nreturn [${JSON.stringify(h.gemini(state.data.initial))}];`);
      actual('Validate Initial Plan'); actual('Prepare Visual Verification');
      mock('Visual Verification - Gemini', `// MOCKED model response.\nreturn [${JSON.stringify(h.gemini(state.data.verified))}];`);
      actual('Validate Plan');
      mock('1 Scope Agent', `// MOCKED agent; execute its actual tool code inside this Code-node test.\nconst output=${JSON.stringify(h.choices)};\nasync function tool(query){${h.node(wf, 'Quantity_Preview').parameters.jsCode}}\nconst observation=await tool.call(this,JSON.stringify(output));\nif(JSON.parse(observation).error)throw new Error(observation);\nreturn [{json:{output:JSON.stringify(output),intermediateSteps:[{action:{tool:'Quantity_Preview'},observation}]}}];`);
      actual('Calculate Quantities');
      mock('2 Catalog Pricing Agent', `// MOCKED agent; use actual catalog tool code.\nconst rows=$input.first().json.takeoff.rows;\nasync function tool(query){${h.node(wf, 'Cost_Catalog').parameters.jsCode}}\nconst observation=await tool.call(this,JSON.stringify({ids:rows.map(row=>row.family)}));\nif(JSON.parse(observation).missing.length)throw new Error('Missing fixture rate');\nreturn [{json:{output:JSON.stringify({mappings:rows.map(row=>({line_id:row.line_id,catalog_id:row.family})),flags:[],summary:'Synthetic pricing selection'}),intermediateSteps:[{action:{tool:'Cost_Catalog'},observation}]}}];`);
      actual('Calculate Costs and Audit');
      mock('3 Review Agent', `// MOCKED review; this does NOT test a live model or memory persistence.\nasync function tool(query){${h.node(wf, 'Estimate_Audit').parameters.jsCode}}\nconst observation=await tool.call(this,'Review current execution');\nreturn [{json:{output:${JSON.stringify(JSON.stringify(state.review))},intermediateSteps:${options.skipAudit ? '[]' : "[{action:{tool:'Estimate_Audit'},observation}]"}}}];`);
      actual('Finalize Reviewed Estimate'); actual('Create Downloadable PDF');
      mock('Assert Replay Result (TEST ONLY)', `const result=$input.first();\nconst buffer=await this.helpers.getBinaryDataBuffer(0,'estimate_pdf');\nif(buffer.subarray(0,5).toString()!=='%PDF-'||!buffer.toString('ascii').endsWith('%%EOF\\n'))throw new Error('Invalid PDF header/trailer');\nif(result.json.totals.base.total_cents!==${state.priced.json.totals.base.total_cents})throw new Error('Unexpected base total');\nif(result.json.review.status!==${JSON.stringify(state.final.json.review.status)})throw new Error('Unexpected review status');\nif(result.json.pdf_pages!==${state.pdf.json.pdf_pages})throw new Error('Unexpected page count');\nreturn [{json:{replay_id:${JSON.stringify(id)},models_mocked:true,base_total_cents:result.json.totals.base.total_cents,pdf_pages:result.json.pdf_pages,pdf_byte_length:buffer.length,pdf_base64:buffer.toString('base64'),review_status:result.json.review.status,audit:result.json.audit}}];`);
      const connections = {};
      for (let i = 0; i < nodes.length - 1; i++) connections[nodes[i].name] = { main: [[{ node: nodes[i + 1].name, type: 'main', index: 0 }]] };
      const replay = { id, name: `TEST ONLY - ${id}`, nodes, connections, active: false, settings: h.clone(wf.settings), pinData: {} };
      fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(replay, null, 2) + '\n');
    }
  }
  console.log('Built six local n8n replay workflows. AI responses are synthetic; actual code and tool bodies are retained.');
})().catch(error => { console.error(error); process.exitCode = 1; });
