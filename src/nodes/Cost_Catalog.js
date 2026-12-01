const cfg=$('Settings and Cost Catalog').first().json;
let q;try{q=JSON.parse(query);}catch(e){q={ids:query.split(',').map(x=>x.trim())};}
const ids=Array.isArray(q.ids)?q.ids:[];const rows=ids.length?cfg.catalog.filter(x=>ids.includes(x.id)):cfg.catalog;
return JSON.stringify({version:cfg.settings.version,currency:'USD',rates:'Installed national planning allowances. No live search. See source and status.',items:rows,missing:ids.filter(x=>!rows.some(r=>r.id===x)),sources:cfg.sources});
