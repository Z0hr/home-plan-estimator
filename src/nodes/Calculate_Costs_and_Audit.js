function parseAgent(item){let out=item.output;if(typeof out==='object'&&out!==null)return out;if(typeof out!=='string')throw new Error('Agent output missing');out=out.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');try{return JSON.parse(out);}catch(e){throw new Error('Agent returned invalid JSON. Open its output; retry or use a stronger model.');}}
if(!($input.first().json.intermediateSteps||[]).some(x=>x.action?.tool==='Cost_Catalog'))throw new Error('Pricing Agent skipped Cost_Catalog. Retry with its tool connected.');
const p=parseAgent($input.first().json),base=$('Calculate Quantities').first().json;
if(!Array.isArray(p.mappings))throw new Error('Pricing mappings missing');
const rows=base.takeoff.rows, mappings=new Map();
for(const x of p.mappings){if(mappings.has(x.line_id))throw new Error('Duplicate pricing line '+x.line_id);mappings.set(x.line_id,x.catalog_id);}
if(mappings.size!==rows.length)throw new Error('Pricing returned wrong number of lines. No incomplete total will be issued.');
const s=base.settings, tier=s.finish_multipliers[base.project.finish]||1;
const priced=rows.map(r=>{const id=mappings.get(r.line_id);if(id!==r.family)throw new Error('Catalog mismatch '+r.line_id+': '+id+' vs '+r.family);
const c=base.catalog.find(x=>x.id===id);if(!c)throw new Error('Missing catalog rate '+id);
const factor=s.regional_factor*(s.finish_sensitive.includes(id)?tier:1);
const rates={};for(const k of ['low','base','high'])rates[k]=Math.round(c[k]*100*factor);
return {...r,unit:c.unit,trade:c.trade,includes:c.includes,excludes:c.excludes,source_id:c.source_id,rate_status:c.rate_status,unit_cents:rates,line_cents:Object.fromEntries(Object.entries(rates).map(([k,v])=>[k,Math.round(Math.round(r.quantity*100)*v/100)]))};});
const totals={};for(const k of ['low','base','high']){const direct=priced.filter(r=>r.trade!=='Soft costs').reduce((a,r)=>a+r.line_cents[k],0);const soft=priced.filter(r=>r.trade==='Soft costs').reduce((a,r)=>a+r.line_cents[k],0);const ohp=Math.round(direct*s.overhead_profit_pct/100);const contingency=Math.round((direct+ohp)*s.contingency_pct/100);totals[k]={direct_cents:direct,soft_cents:soft,overhead_profit_cents:ohp,contingency_cents:contingency,total_cents:direct+ohp+contingency+soft};}
const trades={};for(const r of priced)trades[r.trade]=(trades[r.trade]||0)+r.line_cents.base;
const flags=[...base.takeoff.flags,...(Array.isArray(p.flags)?p.flags:[])];
flags.push('Low/high are rate scenarios at the same quantities, not statistical confidence bounds; geometry uncertainty can exceed them.');
flags.push('National fixed cost book. Location is descriptive; no automatic local market or code validation.');
if(!s.default_driveway_sf)flags.push('Driveway excluded: no configured area.');if(!s.default_landscape)flags.push('Landscaping excluded.');
const allowanceCents=priced.filter(r=>r.rate_status==='provisional_allowance').reduce((a,r)=>a+r.line_cents.base,0);
const audit={visual_passes:base.verification?.passes||1,verification_corrections:base.verification?.corrections||[],registry_features:base.verification?.features.length||0,coverage:base.verification?.coverage||[],line_count:priced.length,priced_line_count:priced.length,all_lines_priced:true,foundation_types:priced.filter(r=>['SLAB','CRAWL','BASEMENT'].includes(r.family)).map(r=>r.family),flooring_sf:priced.filter(r=>r.family.startsWith('FLOOR_')&&r.family!=='FLOOR_FRAME').reduce((a,r)=>a+r.quantity,0),conditioned_sf:base.area_sf,duplicate_families:priced.map(r=>r.family).filter((x,i,a)=>a.indexOf(x)!==i),provisional_allowance_cents:allowanceCents,scope_tool_calls:base.scope_tool_calls,pricing_tool_calls:($input.first().json.intermediateSteps||[]).length};
const lineQuantity=f=>priced.find(r=>r.family===f)?.quantity||0;
if(base.plan.metrics.laundry_sinks.value>0&&lineQuantity('LAUNDRY_SINK')===0)throw new Error('Visible laundry sink omitted from pricing.');
if(base.plan.metrics.exterior_double_doors.value>0&&lineQuantity('EXT_DOUBLE')===0)throw new Error('Visible exterior double door omitted.');
if(base.takeoff.geometry.tray_sf>0&&lineQuantity('TRAY')===0)throw new Error('Tray ceiling omitted.');
if(base.takeoff.geometry.vaulted_sf>0&&lineQuantity('VAULT')===0)throw new Error('Vault omitted.');
if(base.plan.metrics.porch_floor_sf?.value>0&&lineQuantity('PORCH_FLOOR')===0)throw new Error('Porch floor omitted.');
if(Math.abs(audit.flooring_sf-base.area_sf)>.1||audit.foundation_types.length!==1||audit.duplicate_families.length)throw new Error('Deterministic coverage audit failed.');
return [{json:{...base,priced,totals,trades,audit,pricing_summary:p.summary||'',flags:[...new Map(flags.map(f=>[String(f).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),String(f)])).values()]}}];
