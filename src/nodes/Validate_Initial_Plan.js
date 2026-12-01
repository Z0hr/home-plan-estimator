const r=$input.first().json;
if(r.error)throw new Error('Gemini API error: '+JSON.stringify(r.error).slice(0,400));
const candidate=r.candidates?.[0];
if(!candidate||candidate.finishReason!=='STOP')throw new Error('Gemini could not finish the plan read: '+(candidate?.finishReason||r.promptFeedback?.blockReason||'no candidate')+'. If MAX_TOKENS, reduce PDF pages or increase maxOutputTokens in Prepare Visual Input.');
const text=(candidate.content?.parts||[]).filter(x=>typeof x.text==='string'&&!x.thought).map(x=>x.text).join('');
let plan;try{plan=JSON.parse(text);}catch(e){throw new Error('Gemini returned invalid JSON. Retry with a clearer image.');}

const normalizationWarnings=[];
function optionalNumber(value,label){
  if(value===null||value===undefined||typeof value==='string'&&value.trim()==='')return null;
  const number=typeof value==='number'?value:typeof value==='string'?Number(value.replace(/,/g,'').trim()):NaN;
  if(!Number.isFinite(number)||number<0)throw new Error('Invalid numeric measurement for '+label+'.');
  return number;
}
function dimension(value,label){
  const number=optionalNumber(value,label);
  if(number===0){normalizationWarnings.push(label+' supplied as zero; treated as unknown, allowance/review required.');return null;}
  return number;
}
function normalizeMetrics(plan){
  if(!plan||!Array.isArray(plan.metrics))throw new Error('Plan metrics array missing. Retry this visual pass.');
  const normalized=new Map();
  for(const original of plan.metrics){
    const metric={...original,value:optionalNumber(original.value,original.name)};
    const prior=normalized.get(metric.name);
    if(prior){if(prior.value!==metric.value)throw new Error('Conflicting duplicate metric '+metric.name+'. Retry this visual pass.');normalizationWarnings.push('Repeated identical metric '+metric.name+' merged.');continue;}
    normalized.set(metric.name,metric);
  }
  plan.metrics=[...normalized.values()];
  plan.uncertainties=[...(Array.isArray(plan.uncertainties)?plan.uncertainties:[])];
}
function supportedFoundationLabels(plan){
  const labels=Array.isArray(plan.unsupported_features)?plan.unsupported_features:[];
  const allowed=/^(?:(?:unfinished|standard|assumed|requested)\s+)?(?:slab(?:-on-grade)?|crawl\s*space|basement)(?:\s+(?:foundation|foundation requested|option|requested|only))?$/i;
  const supported=labels.filter(label=>allowed.test(String(label).trim()));
  if(supported.length)normalizationWarnings.push('Supported foundation selection retained as a budget assumption: '+supported.join(', ')+'. Basement finish/extra conditioned stories require separate scope.');
  plan.unsupported_features=labels.filter(label=>!allowed.test(String(label).trim()));
}

normalizeMetrics(plan);supportedFoundationLabels(plan);
const names=["conditioned_area_sf", "stories", "footprint_area_sf", "footprint_width_ft", "footprint_depth_ft", "perimeter_ft", "wall_height_ft", "partition_length_ft", "vaulted_area_sf", "roof_pitch_rise", "bedrooms", "bathrooms", "windows", "exterior_single_doors", "exterior_double_doors", "exterior_sliding_doors", "interior_doors", "closet_door_assemblies", "toilets", "bath_basins", "showers", "tub_showers", "separate_tubs", "kitchen_sinks", "laundry_sinks", "dishwashers", "washers", "base_cabinet_lf", "upper_cabinet_lf", "countertop_sf", "patio_sf", "deck_sf", "porch_roof_sf", "railing_lf", "step_sets", "fireplaces"];
if(!Array.isArray(plan.metrics))throw new Error('Gemini metrics array missing.');
const metrics={};for(const metric of plan.metrics){if(!names.includes(metric.name)||Object.hasOwn(metrics,metric.name))throw new Error('Unknown or duplicate metric from Gemini: '+metric.name);
if(metric.value!==null&&(typeof metric.value!=='number'||!Number.isFinite(metric.value)))throw new Error('Invalid numeric value for '+metric.name);
if(!['printed','counted','derived','unknown'].includes(metric.basis)||!['high','medium','low'].includes(metric.confidence)||typeof metric.evidence!=='string')throw new Error('Invalid evidence for '+metric.name);
const {name,...details}=metric;metrics[name]=details;}
const missing=names.filter(x=>!Object.hasOwn(metrics,x));
for(const name of missing)metrics[name]={value:null,basis:'unknown',evidence:'First visual pass omitted this metric; verification must resolve it',confidence:'low'};
if(missing.length)normalizationWarnings.push('First pass omitted '+missing.join(', ')+'. Sent to second visual pass as unknown.');
plan.uncertainties.push(...normalizationWarnings);
plan.metrics=metrics;
if(!plan.readable)throw new Error('Plan is not readable. Upload a higher-resolution plan with dimensions or a stated area.');
if(plan.page_count>5)throw new Error('Use a PDF containing no more than 5 relevant pages.');
const conf=$('Settings and Cost Catalog').first().json, project=$('Prepare Visual Input').first().json.project;
const area=project.known_area_sf||plan.metrics?.conditioned_area_sf?.value;
if(area!==null&&area!==undefined&&(!Number.isFinite(area)||area<400||area>5000))throw new Error('Floor area outside supported range.');
if(plan.metrics.stories.value!==null&&plan.metrics.stories.value!==1)throw new Error('This workflow supports one-story homes only. Multi-story scope needs a separate floor-by-floor version.');
if((plan.unsupported_features||[]).length)throw new Error('Unsupported plan features: '+plan.unsupported_features.join('; ')+'. Use a simple one-story detached home without a garage.');
return [{json:{project,plan,settings:conf.settings,sources:conf.sources,catalog:conf.catalog,vision_usage:r.usageMetadata||{},area_sf:area}}];
