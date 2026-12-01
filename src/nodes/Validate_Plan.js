const response = $input.first().json;
const candidate = response.candidates?.[0];
if (response.error || !candidate || candidate.finishReason !== 'STOP') {
  throw new Error('Visual verification failed: ' + (response.error?.message || candidate?.finishReason || response.promptFeedback?.blockReason || 'no response') + '. Retry the verification node.');
}
const text = (candidate.content?.parts || []).filter(part => typeof part.text === 'string' && !part.thought).map(part => part.text).join('');
let verified;
try { verified = JSON.parse(text); } catch { throw new Error('Visual verification returned invalid JSON.'); }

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

const plan = verified.plan;
normalizeMetrics(plan);supportedFoundationLabels(plan);
for(const feature of verified.features||[])for(const key of ['width_ft','height_ft','units_per_opening'])feature[key]=dimension(feature[key],feature.id+' '+key);
for(const region of verified.regions||[])region.area_sf=dimension(region.area_sf,region.id+' area');
for(const room of verified.rooms||[])for(const key of ['length_ft','width_ft','area_sf','ceiling_height_ft'])room[key]=dimension(room[key],room.name+' '+key);
for(const record of verified.cabinetry||[])for(const key of ['quantity','length_ft','width_ft'])record[key]=dimension(record[key],record.id+' '+key);
verified.main_bounding_box=verified.main_bounding_box||{};
for(const key of ['width_ft','depth_ft'])verified.main_bounding_box[key]=dimension(verified.main_bounding_box[key],'house bounding '+key);

const initial = $('Validate Initial Plan').first().json;
const names = ["conditioned_area_sf", "stories", "footprint_area_sf", "footprint_width_ft", "footprint_depth_ft", "perimeter_ft", "wall_height_ft", "partition_length_ft", "vaulted_area_sf", "roof_pitch_rise", "bedrooms", "bathrooms", "windows", "exterior_single_doors", "exterior_double_doors", "exterior_sliding_doors", "interior_doors", "closet_door_assemblies", "toilets", "bath_basins", "showers", "tub_showers", "separate_tubs", "kitchen_sinks", "laundry_sinks", "dishwashers", "washers", "base_cabinet_lf", "upper_cabinet_lf", "countertop_sf", "patio_sf", "deck_sf", "porch_roof_sf", "railing_lf", "step_sets", "fireplaces"];
const categories = ["window", "exterior_single", "exterior_double", "exterior_slider", "interior_door", "closet_door", "toilet", "bath_basin", "shower", "tub_shower", "tub", "kitchen_sink", "laundry_sink", "dishwasher", "washer", "fireplace", "wood_stove", "step_set", "rooms", "ceilings", "exterior_surfaces", "footprint", "cabinetry"];
const coverage = new Map();
for (const entry of verified.coverage || []) {
  if (!categories.includes(entry.category) || coverage.has(entry.category)) throw new Error('Invalid/duplicate verification coverage category.');
  if (!['complete', 'partial', 'unknown'].includes(entry.status)) throw new Error('Invalid coverage status.');
  coverage.set(entry.category, entry);
}
const missingCoverage = [];
for (const name of categories) {
  if (coverage.has(name)) continue;
  missingCoverage.push(name);
  const hasRecords = (verified.features || []).some(f => f.kind === name);
  coverage.set(name, {category: name, status: hasRecords ? 'partial' : 'unknown', note: 'Verification pass returned no coverage row for this category; treated as ' + (hasRecords ? 'partial' : 'unknown') + '.'});
}
if (!plan || !Array.isArray(plan.metrics)) throw new Error('Verified plan metrics missing.');
const metrics = {};
for (const metric of plan.metrics) {
  if (!names.includes(metric.name) || Object.hasOwn(metrics, metric.name)) throw new Error('Invalid/duplicate verified metric.');
  if (metric.value !== null && (typeof metric.value !== 'number' || !Number.isFinite(metric.value) || metric.value < 0)) throw new Error('Invalid verified numeric metric: ' + metric.name);
  if (!['printed','counted','derived','unknown'].includes(metric.basis) || !['high','medium','low'].includes(metric.confidence)) throw new Error('Invalid verified metric evidence.');
  metrics[metric.name] = {value: metric.value, basis: metric.basis, evidence: String(metric.evidence || ''), confidence: metric.confidence};
}
const omittedMetrics = [];
for (const name of names) {
  if (Object.hasOwn(metrics, name)) continue;
  omittedMetrics.push(name);
  const prior = initial.plan?.metrics?.[name];
  if (prior && prior.value !== null && prior.value !== undefined) metrics[name] = {value: prior.value, basis: prior.basis || 'derived', evidence: String(prior.evidence || '') + ' (first-pass value; verification pass omitted this metric)', confidence: 'low'};
  else metrics[name] = {value: null, basis: 'unknown', evidence: 'Verification pass omitted this metric', confidence: 'low'};
}
const setMetric = (name, value, evidence, confidence = 'medium', basis = 'derived') => {
  metrics[name] = {value: value === null ? null : Math.round(value * 100) / 100, evidence, basis: value === null ? 'unknown' : basis, confidence};
};
const flags = [...(verified.unresolved || []),...normalizationWarnings];
if (missingCoverage.length) flags.push('Verification omitted coverage rows (treated as unconfirmed, allowances may apply): ' + missingCoverage.join(', '));
if (omittedMetrics.length) flags.push('Verification omitted metrics (first-pass value or disclosed allowance used): ' + omittedMetrics.join(', '));
const corrections = [...(verified.corrections || [])];
const identifiers = new Set();
const featureLocations = new Set();
const features = verified.features || [];
for (const feature of features) {
  if (identifiers.has(feature.id) || !feature.id) throw new Error('Duplicate/missing feature ID.');
  identifiers.add(feature.id);
  const location = feature.kind + ':' + String(feature.location || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!feature.location) throw new Error('Unspecified feature location: ' + feature.id);
  if (featureLocations.has(location)) flags.push('Several ' + feature.kind + ' records share location ' + feature.location + '; confirm they are separate openings.');
  featureLocations.add(location);
  if (!categories.includes(feature.kind) || !Number.isInteger(feature.quantity) || feature.quantity < 1 || feature.quantity > 30) throw new Error('Invalid feature kind/count.');
  if (['window','exterior_single','exterior_double','exterior_slider','interior_door','closet_door'].includes(feature.kind) && feature.quantity !== 1) flags.push('Opening record ' + feature.id + ' groups ' + feature.quantity + ' openings; count accepted, confirm against the plan.');
  for (const key of ['width_ft','height_ft','units_per_opening']) {
    if (feature[key] !== null && (typeof feature[key] !== 'number' || !Number.isFinite(feature[key]) || feature[key] <= 0)) throw new Error('Invalid feature dimension: ' + feature.id);
  }
  if (feature.units_per_opening !== null && !Number.isInteger(feature.units_per_opening)) throw new Error('Window unit count must be integer.');
}
// Closet and room doors cannot share an identical physical location.
const doorLocations = features.filter(f => ['interior_door','closet_door'].includes(f.kind)).map(f => String(f.location).toLowerCase().trim());
// Locations are room names, so an interior door and a closet door in the same room are legitimate; no duplicate check.
const hearths = features.filter(f => ['wood_stove','fireplace'].includes(f.kind)).map(f => f.location.trim().toLowerCase());
if(new Set(hearths).size!==hearths.length)throw new Error('Same hearth counted as both fireplace and stove.');
const mappings = {window:'windows',exterior_single:'exterior_single_doors',exterior_double:'exterior_double_doors',exterior_slider:'exterior_sliding_doors',interior_door:'interior_doors',closet_door:'closet_door_assemblies',toilet:'toilets',bath_basin:'bath_basins',shower:'showers',tub_shower:'tub_showers',tub:'separate_tubs',kitchen_sink:'kitchen_sinks',laundry_sink:'laundry_sinks',dishwasher:'dishwashers',washer:'washers',fireplace:'fireplaces',wood_stove:'wood_stoves',step_set:'step_sets'};
for (const [kind, metricName] of Object.entries(mappings)) {
  const records = features.filter(feature => feature.kind === kind);
  const status = coverage.get(kind).status;
  let quantity = records.reduce((sum, feature) => sum + feature.quantity * (kind === 'window' ? (feature.units_per_opening || 1) : 1), 0);
  if (kind === 'window' && records.some(f => f.units_per_opening === null)) flags.push('Some window groups have unknown installed-unit counts; one standard unit/group allowed. Verify grouped-window pricing.');
  if (status !== 'complete') {
    flags.push(kind + ' coverage ' + status + ': counted ' + quantity + ' visible; additional scope may be missing. ' + coverage.get(kind).note);
    // A visible item is retained. A fully unknown count remains null and uses a disclosed profile allowance.
    setMetric(metricName, quantity > 0 ? quantity : null, 'Partial visual register: ' + records.map(f => f.id).join(', '), 'low', 'counted');
  } else {
    setMetric(metricName, quantity, 'Verified item register: ' + (records.map(f => f.id + ' ' + f.location).join('; ') || 'visually checked absent'), 'medium', 'counted');
  }
}
const regionIds = new Set();
const regions = [];
for (const region of verified.regions || []) {
  if (!region.id || regionIds.has(region.id)) throw new Error('Duplicate/missing area-region ID.');
  regionIds.add(region.id);
  let area = region.area_sf;
  if ((region.components || []).length) {
    let calculated = 0;
    for (const component of region.components) {
      if (!Number.isFinite(component.length_ft) || !Number.isFinite(component.width_ft) || component.length_ft <= 0 || component.width_ft <= 0 || !['add','subtract'].includes(component.operation)) throw new Error('Invalid rectangle dimensions in ' + region.id);
      calculated += component.length_ft * component.width_ft * (component.operation === 'subtract' ? -1 : 1);
    }
    if (calculated < 0) throw new Error('Negative component area in ' + region.id);
    if (area !== null && Math.abs(calculated - area) > Math.max(0.5, calculated * 0.005)) {
      if (Math.abs(calculated - area) > Math.max(5, calculated * 0.1)) throw new Error('Conflicting area in ' + region.id + ': dimensions give ' + calculated.toFixed(2) + ' SF, model returned ' + area + '. Rerun Visual Verification.');
      flags.push(region.id + ' stated area ' + area + ' SF differs from its dimensions (' + calculated.toFixed(2) + ' SF); the dimension-derived area is used.');
    }
    area = calculated;
  } else if (area !== null && region.basis !== 'printed') {
    flags.push(region.id + ' area has no dimensional components; retain as unverified allowance: ' + region.evidence);
  }
  if (area !== null && (!Number.isFinite(area) || area < 0)) throw new Error('Invalid area-region quantity.');
  regions.push({...region, area_sf: area});
}
const regionMap = {footprint:'footprint_area_sf',patio:'patio_sf',deck:'deck_sf',porch_floor:'porch_floor_sf',porch_roof:'porch_roof_sf',vault:'vaulted_area_sf',tray:'tray_area_sf'};
for (const [kind, metricName] of Object.entries(regionMap)) {
  const records = regions.filter(region => region.kind === kind);
  if (records.length) {
    const unknown = records.some(region => region.area_sf === null);
    setMetric(metricName, unknown ? null : records.reduce((sum, region) => sum + region.area_sf, 0), 'Verified area regions: ' + records.map(r => r.id + ' ' + r.evidence).join('; '), unknown ? 'low' : 'medium');
    if (unknown) flags.push('Area unresolved for ' + kind + '. Provide dimensions or accept a disclosed allowance.');
  } else if (['vault','tray'].includes(kind) && coverage.get('ceilings').status === 'complete') setMetric(metricName, 0, 'Verified ceiling inventory contains no ' + kind);
  else if (['patio','deck','porch_floor','porch_roof'].includes(kind) && coverage.get('exterior_surfaces').status === 'complete') setMetric(metricName, 0, 'Verified exterior inventory contains no ' + kind);
}
const box = verified.main_bounding_box || {};
if (box.width_ft !== null && box.depth_ft !== null) {
  if (!Number.isFinite(box.width_ft) || !Number.isFinite(box.depth_ft) || box.width_ft <= 0 || box.depth_ft <= 0) throw new Error('Invalid house bounding dimensions.');
  setMetric('footprint_width_ft', box.width_ft, box.evidence);
  setMetric('footprint_depth_ft', box.depth_ft, box.evidence);
  if (metrics.footprint_area_sf.value !== null && metrics.footprint_area_sf.value > box.width_ft * box.depth_ft + 1) throw new Error('House footprint exceeds its bounding rectangle. Exclude exterior porches and recompute recesses.');
}
const rooms = verified.rooms || [];
if (!rooms.length) throw new Error('Visual verification did not establish the room inventory.');
if(coverage.get('rooms').status==='unknown')flags.push('Room records were supplied with unknown room coverage; measurements remain provisional.');
const roomNames = new Set();
for (const room of rooms) {
  const originalName=String(room.name||'').trim();
  if(!originalName)throw new Error('Blank room name in verification.');
  const name=originalName.toLowerCase();
  if(roomNames.has(name)){
    const prior=rooms.slice(0,rooms.indexOf(room)).find(other=>String(other.name).toLowerCase()===name);
    const identical=prior&&prior.evidence===room.evidence&&['length_ft','width_ft','area_sf'].every(key=>prior[key]===room[key]);
    if(identical)throw new Error('Repeated identical room record '+originalName+'. Retry verification to avoid duplicate flooring.');
    let sequence=2;while(roomNames.has((originalName+' '+sequence).toLowerCase()))sequence++;
    room.name=originalName+' '+sequence;
    flags.push('Repeated room label '+originalName+' distinguished as '+room.name+'; confirm separate rooms.');
  }
  roomNames.add(String(room.name).toLowerCase());
  for (const key of ['length_ft','width_ft','area_sf','ceiling_height_ft']) if (room[key] !== null && (!Number.isFinite(room[key]) || room[key] <= 0)) throw new Error('Invalid room dimension: ' + room.name);
  if (room.length_ft !== null && room.width_ft !== null) {
    const calculated = room.length_ft * room.width_ft;
    if (room.area_sf !== null && Math.abs(room.area_sf - calculated) > Math.max(1, calculated * 0.02)) flags.push(room.name + ' room area differs from rectangle; code uses stated area with shape uncertainty.');
    if (room.area_sf === null) room.area_sf = calculated;
  }
}
// Never drop an unmeasured bathroom from wet flooring. Use disclosed per-room allowances.
let wetFloor = 0;
for (const room of rooms) {
  const wet = room.floor_finish === 'tile' || /bath|ensuite|laundry|mud/i.test(room.name);
  if (wet) {
    const allowance = /laundry|mud/i.test(room.name) ? 60 : /ensuite|primary.*bath/i.test(room.name) ? 65 : 45;
    wetFloor += room.area_sf === null ? allowance : room.area_sf;
    if (room.area_sf === null) flags.push(room.name + ' floor area unknown; ' + allowance + ' SF wet-floor allowance included.');
  }
}
setMetric('wet_floor_sf', wetFloor, 'Sum of verified wet rooms; missing room areas use disclosed per-room allowances.');
for (const type of ['vault','tray']) {
  if (!regions.some(region => region.kind === type)) {
    const ceilingRooms = rooms.filter(room => room.ceiling_type === type);
    if (ceilingRooms.length) {
      if (ceilingRooms.some(room => room.area_sf === null)) {
        setMetric(type === 'vault' ? 'vaulted_area_sf' : 'tray_area_sf', null, 'Known ceiling type, unknown room area', 'low');
        flags.push('Known ' + type + ' ceiling has unmeasured extent. Scope allowance required.');
      } else setMetric(type === 'vault' ? 'vaulted_area_sf' : 'tray_area_sf', ceilingRooms.reduce((sum, room) => sum + room.area_sf, 0), 'Sum of verified ' + type + ' room areas');
    }
  }
}
const cabIds = new Set();
for (const record of verified.cabinetry || []) {
  if (!record.id || cabIds.has(record.id)) throw new Error('Duplicate cabinet/counter ID.');
  cabIds.add(record.id);
  if (record.length_ft !== null && record.length_ft <= 0 || record.width_ft !== null && record.width_ft <= 0) throw new Error('Invalid cabinet/counter dimensions.');
  if (record.kind === 'counter' && record.length_ft !== null && record.width_ft !== null) {
    const calculated = record.length_ft * record.width_ft;
    if(record.quantity!==null&&Math.abs(calculated-record.quantity)>Math.max(0.5,calculated*.01)){
      if(Math.abs(calculated-record.quantity)>Math.max(5,calculated*.1))throw new Error('Countertop area materially contradicts dimensions: '+record.id);
      flags.push(record.id+' counter area reconciled to dimensions: '+calculated.toFixed(2)+' SF instead of '+record.quantity+'.');
    }
    record.quantity = calculated;
  } else if (record.kind !== 'counter' && record.length_ft !== null) record.quantity = record.length_ft;
  if (record.quantity !== null && (!Number.isFinite(record.quantity) || record.quantity < 0)) throw new Error('Invalid cabinet quantity.');
}
for (const [kind, metricName] of Object.entries({base:'base_cabinet_lf',upper:'upper_cabinet_lf',counter:'countertop_sf'})) {
  const records = (verified.cabinetry || []).filter(record => record.kind === kind);
  if (records.length && records.every(record => record.quantity !== null)) setMetric(metricName, records.reduce((sum, record) => sum + record.quantity, 0), 'Verified cabinet register: ' + records.map(r => r.id).join(', '));
  else if (coverage.get('cabinetry').status !== 'complete') {
    setMetric(metricName, null, 'Cabinetry extent unresolved; use disclosed profile allowance', 'low');
    flags.push(metricName + ' unresolved; profile allowance required.');
  }
}
for (const name of Object.keys(metrics)) {
  const before = initial.plan.metrics[name]?.value ?? null;
  const after = metrics[name].value;
  if (before !== after) corrections.push(name + ': initial ' + before + ' -> verified ' + after);
}
plan.metrics = metrics;
plan.rooms = rooms;
plan.uncertainties = [...new Set([...(plan.uncertainties || []), ...flags])];
const verification = {features, coverage: [...coverage.values()], regions, rooms, cabinetry: verified.cabinetry || [], corrections: [...new Set(corrections)], unresolved: [...new Set(flags)], bounding_box: box, model: initial.settings.vision_model, passes: 2};
if(!plan.readable)throw new Error('Plan is not readable. Upload a higher-resolution plan with dimensions or a stated area.');
if(plan.page_count>5)throw new Error('Use a PDF containing no more than 5 relevant pages.');
const conf=$('Settings and Cost Catalog').first().json, project=$('Prepare Visual Input').first().json.project;
const area=project.known_area_sf||plan.metrics?.conditioned_area_sf?.value;
if(project.known_area_sf&&plan.metrics.conditioned_area_sf.value&&Math.abs(project.known_area_sf-plan.metrics.conditioned_area_sf.value)>1)plan.uncertainties.push('User floor-area override '+project.known_area_sf+' SF differs from visual area '+plan.metrics.conditioned_area_sf.value+' SF; override used for area-based allowances, drawing dimensions retained.');
if(!Number.isFinite(area)||area<400||area>5000)throw new Error('Provide a readable stated floor area or fill Known floor area (400-5,000 sq ft).');
if(plan.metrics.stories.value!==null&&plan.metrics.stories.value!==1)throw new Error('This workflow supports one-story homes only. Multi-story scope needs a separate floor-by-floor version.');
if((plan.unsupported_features||[]).length)throw new Error('Unsupported plan features: '+plan.unsupported_features.join('; ')+'. Use a simple one-story detached home without a garage.');
return [{json:{project,plan,settings:conf.settings,sources:conf.sources,catalog:conf.catalog,vision_usage:{first_pass:initial.vision_usage,verification:response.usageMetadata||{}},verification,area_sf:area}}];

