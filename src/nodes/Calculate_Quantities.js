function parseAgent(item){let out=item.output;if(typeof out==='object'&&out!==null)return out;if(typeof out!=='string')throw new Error('Agent output missing');out=out.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');try{return JSON.parse(out);}catch(e){throw new Error('Agent returned invalid JSON. Open its output; retry or use a stronger model.');}}
function makeTakeoff(input,choices){
const {project,plan,settings:s}=input, m=plan.metrics, assumptions=[],flags=[];
const num=(k,d)=>{const z=m[k];if(z&&typeof z.value==='number'&&Number.isFinite(z.value)){if(z.confidence==='low')flags.push(k+': low visual confidence');return z.value;}assumptions.push(k+' assumed '+(Math.round(d*100)/100)+' (not readable/shown)');return d;};
const nonneg=(x)=>Math.max(0,x), area=project.known_area_sf||num('conditioned_area_sf',0);
if(area<400||area>5000)throw new Error('Area outside supported 400-5000 sq ft.');
if(project.known_area_sf&&m.conditioned_area_sf.value&&Math.abs(area-m.conditioned_area_sf.value)>1)flags.push('User area override '+area+' differs from drawing '+m.conditioned_area_sf.value);
const options=choices||{};
const allowed={foundation:['slab','crawlspace','basement'],siding:['vinyl','fiber_cement'],roof:['asphalt','metal'],dry_floor:['lvp','carpet','wood']};
for(const [k,vals]of Object.entries(allowed))if(options[k]&&!vals.includes(options[k]))throw new Error('Invalid '+k+' choice');
let foundation=plan.foundation_clue!=='unknown'?plan.foundation_clue:(options.foundation||s.default_foundation);
if(project.foundation!=='Follow drawing') foundation=project.foundation.toLowerCase();
if(!allowed.foundation.includes(foundation)){foundation=s.default_foundation;assumptions.push('Foundation default: '+foundation);}
if(plan.foundation_clue!=='unknown'&&foundation!==plan.foundation_clue)flags.push('Foundation override differs from drawing: '+plan.foundation_clue+' -> '+foundation);
const h=num('wall_height_ft',s.default_wall_height_ft), footprint=num('footprint_area_sf',area);
if(h<7||h>14||footprint<=0)throw new Error('Implausible wall height/footprint. Clarify the plan before estimating.');
if(footprint<area*.75||footprint>area*1.3){
  if(!project.known_area_sf)throw new Error('Visual footprint and floor area differ substantially. Confirm the drawing or enter the intended Known floor area.');
  flags.push('Manual floor-area override differs substantially from the observed footprint. Area-driven allowances use '+area+' SF; footprint-driven quantities use '+footprint+' SF. Confirm consistency before use.');
}
const width=num('footprint_width_ft',Math.sqrt(footprint*1.4)), depth=num('footprint_depth_ft',footprint/width);
let perimeter=num('perimeter_ft',2*(width+depth));
if(perimeter<4*Math.sqrt(footprint)*0.95||perimeter>8*Math.sqrt(footprint))throw new Error('Exterior perimeter is inconsistent with footprint.');
if(Math.abs(width*depth-footprint)/footprint>.15)flags.push('Bounding rectangle differs from footprint; roof/overhang geometry approximate.');
const partitions=num('partition_length_ft',area*s.default_partition_lf_per_sf);
if(partitions<0||partitions>area*.45)throw new Error('Partition length appears implausible.');
const bedrooms=Math.round(num('bedrooms',3)), baths=num('bathrooms',2), windows=Math.round(num('windows',Math.ceil(area/150))), single=Math.round(num('exterior_single_doors',2)), double=Math.round(num('exterior_double_doors',0)), slider=Math.round(num('exterior_sliding_doors',0)), interior=Math.round(num('interior_doors',bedrooms+Math.ceil(baths)+1)), closet=Math.round(num('closet_door_assemblies',bedrooms));
const count={};for(const [k,d]of Object.entries({toilets:Math.ceil(baths),bath_basins:Math.ceil(baths),showers:Math.max(0,Math.ceil(baths)-1),tub_showers:1,separate_tubs:0,kitchen_sinks:1,laundry_sinks:0,dishwashers:1,washers:1,fireplaces:0,step_sets:0})) count[k]=Math.round(num(k,d));
if(Object.values(count).some(x=>x<0||x>30)||[windows,single,double,slider,interior,closet].some(x=>x<0||x>80))throw new Error('Invalid fixture/opening count.');
let pitch=m.roof_pitch_rise?.value;
if(pitch===null||pitch===undefined){pitch=Number(options.roof_pitch_rise??s.default_pitch_rise);assumptions.push('Roof pitch '+pitch+':12 assumed; floor plan does not establish roof design.');}
if(pitch<2||pitch>12)throw new Error('Unsupported roof pitch; use a simple 2:12 to 12:12 roof.');
const overhang=s.default_overhang_ft,pitchFactor=Math.sqrt(1+(pitch/12)**2),roofProjected=footprint+perimeter*overhang+4*overhang**2, roofArea=roofProjected*pitchFactor;
let vaulted=num('vaulted_area_sf',0);
let tray=num('tray_area_sf',0);
if(tray===0&&(input.verification?.rooms||[]).some(r=>r.ceiling_type==='tray')){tray=area*.2;assumptions.push('Known unmeasured tray: 20% of floor area budget allowance.');flags.push('Tray extent needs measured confirmation.');}
if(vaulted===0&&(input.verification?.rooms||[]).some(r=>r.ceiling_type==='vault')){vaulted=area*.2;assumptions.push('Known unmeasured vault: 20% of floor area budget allowance.');flags.push('Vault extent needs measured confirmation.');}
if(tray>area||vaulted+tray>area*1.05)throw new Error('Ceiling regions exceed the floor area.');if(vaulted>area)throw new Error('Vaulted area exceeds home area.');
const ceiling=area+vaulted*(pitchFactor-1);
let openingArea=windows*15+single*21+double*42+slider*40;
const openings=(input.verification?.features||[]).filter(f=>['window','exterior_single','exterior_double','exterior_slider'].includes(f.kind));
if(openings.length){openingArea=openings.reduce((sum,f)=>{const fallback={window:15,exterior_single:21,exterior_double:42,exterior_slider:40}[f.kind];return sum+f.quantity*(f.width_ft&&f.height_ft?f.width_ft*f.height_ft:fallback*(f.kind==='window'?(f.units_per_opening||1):1));},0);}

assumptions.push('Unscheduled openings use 15 SF/window, 21 SF/single door, 42 SF/double, 40 SF/slider for surface deductions; counts retain their own evidence.');
const extWall=nonneg(perimeter*h-openingArea),gableArea=(Math.min(width,depth)**2*pitch/24); // two triangular gables, ridge along depth
assumptions.push('Simple gable roof, 1.5 ft overhang; ridge along the longer bounding dimension (assumed); gable wall area '+gableArea.toFixed(1)+' SF. No structural sizing implied.');
const wetWall=count.showers*85+count.tub_showers*60;
const wallDry=nonneg(extWall+2*partitions*h-2*(interior+closet)*21-wetWall), drywall=wallDry+ceiling;
const rooms=plan.rooms||[];
let tileArea=rooms.filter(x=>/bath|ensuite|laundry|mud/i.test(x.name)).reduce((a,x)=>a+(x.area_sf||((x.length_ft||0)*(x.width_ft||0))),0);
if(typeof m.wet_floor_sf?.value==='number')tileArea=m.wet_floor_sf.value;
if(!tileArea){tileArea=area*.12;assumptions.push('Tile floor assumed 12% of conditioned area.');}
if(tileArea>area)throw new Error('Wet-room area exceeds the conditioned floor area.');
if(tileArea>area*.5)flags.push('Wet-floor allocation exceeds 50%; verify room areas.');
const cabinetBase=num('base_cabinet_lf',20), cabinetUpper=num('upper_cabinet_lf',14), counter=num('countertop_sf',cabinetBase*2.2), patio=num('patio_sf',0),deck=num('deck_sf',0),porchRoof=num('porch_roof_sf',0),rail=num('railing_lf',0);
const roomsArea=rooms.reduce((a,x)=>a+(x.area_sf||((x.length_ft||0)*(x.width_ft||0))),0);
if(roomsArea>area*1.15)flags.push('Room areas exceed stated home area; check duplicate rooms/pages.');
if(patio>footprint||deck>footprint||porchRoof>footprint)flags.push('Large exterior area: verify dimension interpretation.');
const rows=[];
function add(key,qty,basis){if(!Number.isFinite(qty)||qty<0)throw new Error('Invalid quantity '+key);if(qty>0)rows.push({line_id:'L'+String(rows.length+1).padStart(3,'0'),family:key,quantity:Math.round(qty*100)/100,basis});}
add('SITE',1,'Ordinary-site allowance, not read from floor plan');add('TEMP',1,'One project');add('DUMP',1,'One project');if(s.include_utility_allowance)add('UTILITY',1,'Short connections allowance; distances unknown');
add({slab:'SLAB',crawlspace:'CRAWL',basement:'BASEMENT'}[foundation],footprint,'Footprint SF; foundation excavation/footings included');
if(foundation!=='slab')add('FLOOR_FRAME',area,'Raised first floor and subfloor; omitted for slab');
if(foundation==='basement')add('BASEMENT_STAIR',1,'Basic basement access stair allowance');
if(foundation==='crawlspace')add('CRAWL_ENV',footprint,'Crawlspace envelope allowance');
add('WALL_FRAME',area,'All exterior and interior wall framing package per floor SF');add('ROOF_FRAME',roofProjected,'Footprint + perimeter x overhang + 4 x overhang squared');add('VAULT',vaulted,'Verified vaulted-area framing premium');add('TRAY',tray,'Verified tray-ceiling complexity, distinct from vaults');
add(options.roof==='metal'?'ROOF_METAL':'ROOF_ASPHALT',roofArea,'Projected roof x sqrt(1+(pitch/12)^2); installed rate includes waste');
add('GUTTER',2*(Math.max(width,depth)+2*overhang),'Two gable-roof eaves; approximate');
add(options.siding==='fiber_cement'?'SIDING_FIBER':'SIDING_VINYL',extWall+gableArea,'Net exterior walls + assumed gable triangles');
add('WINDOW',windows,'Visual opening count; unknown count explicitly assumed');add('EXT_SINGLE',single,'Single-door assemblies');add('EXT_DOUBLE',double,'Double-door assemblies, not leaves');add('EXT_SLIDER',slider,'Sliding-door assemblies');add('INT_DOOR',interior,'Interior hinged openings');add('CLOSET_DOOR',closet,'Closet opening assemblies');
add('WALL_INS',extWall,'Net conditioned exterior wall area');add('CEIL_INS',ceiling,'Ceiling surface incl vault allowance');
add('DRYWALL',drywall,'Net exterior inner face + two partition faces - door deductions - shower wet walls + ceiling');add('PAINT',drywall,'Same drywall finish surfaces');
add('FLOOR_TILE',tileArea,'Wet-room areas or disclosed area allowance');add({carpet:'FLOOR_CARPET',wood:'FLOOR_WOOD',lvp:'FLOOR_LVP'}[options.dry_floor||'lvp'],area-tileArea,'Conditioned area less tile');add('TRIM',area,'Whole-house trim assembly per floor SF');
add('BASE_CAB',cabinetBase,'Kitchen base + island runs, appliance gaps excluded');add('UPPER_CAB',cabinetUpper,'Upper runs only');add('COUNTER',counter,'Counter surface incl island');add('BACKSPLASH',cabinetUpper*1.5,'Upper run x 1.5-ft backsplash height');add('SHELVES',bedrooms*8+6,'Bedroom closet shelf allowance plus linen');
const points=count.toilets+count.bath_basins+count.showers+count.tub_showers+count.separate_tubs+count.kitchen_sinks+count.laundry_sinks+count.dishwashers+count.washers;
add('PLUMB_POINT',points,'One rough-in point per fixture/appliance incl shared trunk allocation; water heater/bibs separately installed');
for(const[k,fam]of Object.entries({toilets:'TOILET',bath_basins:'VANITY',showers:'SHOWER',tub_showers:'TUB_SHOWER',separate_tubs:'TUB',kitchen_sinks:'KITCHEN_SINK',laundry_sinks:'LAUNDRY_SINK'}))add(fam,count[k],'Fixture count; supply and final setting only');
add('WATER_HEATER',1,'One electric water-heater allowance');add('HOSE_BIB',2,'Two exterior bibs assumed');add('ELECTRICAL',area,'Complete ordinary electrical assembly per conditioned SF; no separate basic panel/lights charge');
add('HVAC',area,'Complete heat-pump/duct system budget allowance; not load sizing');add('BATH_FAN',Math.ceil(baths),'One bath exhaust fan per bath');add('VENT',1,'Whole-home ventilation allowance');add('RANGE_HOOD',1,'Kitchen exhaust');
if(s.include_appliances){add('KITCHEN_APPLIANCES',1,'One kitchen package');if(count.washers)add('LAUNDRY_APPLIANCES',1,'One washer/dryer package');}
const porchFloor=num('porch_floor_sf',porchRoof);if(porchFloor===porchRoof&&porchFloor>0&&m.porch_floor_sf?.value==null)assumptions.push('Porch floor allowance equals its roof area; confirm elevation/material.');
add('PORCH_FLOOR',porchFloor,'Separate ground-level porch floor allowance; elevated porch design may change cost');
add('PATIO',patio,'Dimensioned or derived patio area; shape uncertainty retained');add('DECK',deck,'Deck area, not patio');add('PORCH_ROOF',porchRoof,'Separate porch roof package; excluded from main-house roof quantities');add('RAILING',rail,'Visible/derived railing length');add('STEPS',count.step_sets,'Exterior step sets');add('FIREPLACE',count.fireplaces,'Verified built-in fireplace count');add('STOVE',Math.round(num('wood_stoves',0)),'Verified wood-stove count; separate stove/flue allowance');add('CLEAN',area,'Final cleaning');
if(s.include_sprinkler_allowance){add('SPRINKLER',area,'Provisional residential sprinkler allowance; verify local requirements');assumptions.push('Fire-sprinkler allowance included; no local code determination made.');}
if(s.include_soft_costs){add('PERMITS',1,'Local fees unverified');add('DESIGN',1,'Design/engineering/survey allowance');add('FEES',1,'Impact/tap fee allowance; confirm locally');}
add('DRIVEWAY',s.default_driveway_sf,'User-configured driveway area; not inferred from floor plan');if(s.default_landscape)add('LANDSCAPE',1,'Configured landscape allowance');
assumptions.push('Wood framing; ordinary site; electric heat pump and water heater; installed rates include ordinary waste and material-tax allowance; no blanket sales tax added.');
assumptions.push('Regional factor '+s.regional_factor+': '+s.regional_factor_note);
assumptions.push('Finish tier '+project.finish+' changes only listed finish-sensitive items; tier multipliers are provisional.');
flags.push(...(plan.uncertainties||[]),...(options.flags||[]));
if(input.verification){for(const c of input.verification.coverage)if(c.status!=='complete')flags.push(c.category+' coverage '+c.status+': '+c.note);}
if(!m.perimeter_ft?.value)flags.push('Exterior perimeter inferred from bounding rectangle; recesses may increase wall quantities.');
return {rows,assumptions:[...new Set([...assumptions,...(options.assumptions||[])])],flags:[...new Set(flags)],geometry:{area_sf:area,footprint_sf:footprint,perimeter_ft:perimeter,partition_lf:partitions,wall_height_ft:h,vaulted_sf:vaulted,tray_sf:tray,roof_sf:roofArea,roof_projected_sf:roofProjected,ceiling_sf:ceiling,drywall_sf:drywall,tile_sf:tileArea,foundation,pitch_rise:pitch},choices:options};
}
if(!($input.first().json.intermediateSteps||[]).some(x=>x.action?.tool==='Quantity_Preview'))throw new Error('Scope Agent skipped Quantity_Preview. Retry the agent with its tool connected.');
const choices=parseAgent($input.first().json); const base=$('Validate Plan').first().json;
const t=makeTakeoff(base,choices);return [{json:{...base,takeoff:t,scope_tool_calls:($input.first().json.intermediateSteps||[]).length}}];
