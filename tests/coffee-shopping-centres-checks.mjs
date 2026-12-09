import assert from 'node:assert/strict';
const RealDate=Date;const frozen='2026-12-09T09:40:00Z';
globalThis.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[frozen]));}static now(){return RealDate.parse(frozen);}};
Object.assign(process.env,{GOOGLE_PLACES_API_KEY:'fixture',AI_OPEN_CHAT_ENABLED:'true',VERCEL_ENV:'preview',ANSWERS_MODEL:'disabled',AI_COMPOSER_ENABLED:'false'});
const calls=[];
const loc={latitude:53.683,longitude:-1.497};
const row=(id,name,formattedAddress,data={})=>({id,displayName:{text:name},formattedAddress,location:loc,businessStatus:'OPERATIONAL',servesCoffee:true,googleMapsUri:'https://maps.google.com/?cid='+id,...data});
const data=[
 row('trinity','Trinity Test Café','Trinity Walk, Wakefield WF1 1QS'),
 row('ridings','Ridings Test Café','The Ridings Centre, Wakefield WF1 1DS'),
 row('latte','The Latte Lounge','174 Rooks Nest Road, Wakefield WF3 4DW'),
 row('ossett','Ossett Coffee Test','53 The Green, Ossett WF5 0AL'),
 row('adjacent','Next to Trinity Café','10 Fixture Street, Wakefield WF1 1AA'),
 row('closed','Grind Melt','The Ridings Centre, Wakefield WF1 1DS',{businessStatus:'CLOSED_PERMANENTLY'}),
];
let centreOutage=false, modelCalls=0;
globalThis.fetch=async(u,opts)=>{
 if(String(u).includes('places.googleapis.com')){
  const q=JSON.parse(opts.body);calls.push(q.textQuery);
  if(q.pageSize===1)return Response.json({places:[{location:loc}]});
  if(centreOutage&&/Shopping Centre, Wakefield/.test(q.textQuery))return new Response('',{status:503});
  return Response.json({places:data});
 }
 if(String(u).includes('anthropic.com')){modelCalls++;return Response.json({content:[{type:'text',text:'Choice: 1'}]});}
 return new Response('',{status:404});
};
const {default:handler}=await import('../api/chat.js');
let n=0;
async function ask(q,prior) {
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'mall-'+ ++n},body:{messages,stateToken:prior?.stateToken}},res);
 assert.equal(res.code,200);assert(res.body.stateToken);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const start=await ask('Where can I get good food or coffee in Wakefield?');
calls.length=0;
const malls=await ask('Any others in Trinity and the Ridings?',start);
assert.deepEqual(malls.state.constraints.coffeeCentres,['Trinity Walk','The Ridings']);
assert.match(malls.reply,/\*\*Trinity Walk\*\*[\s\S]*\*\*The Ridings\*\*/);
assert.match(malls.reply,/Amazsta Coffee/);
assert.doesNotMatch(malls.reply,/Ossett|The Latte Lounge|Next to Trinity|Grind Melt/);
assert(calls.some(q=>q.includes('Trinity Walk Shopping Centre, Wakefield')));
assert(calls.some(q=>q.includes('The Ridings Shopping Centre, Wakefield')));
const wake=await ask('Wakefield',malls);
assert.deepEqual(wake.state.constraints.coffeeCentres,malls.state.constraints.coffeeCentres);
assert.doesNotMatch(wake.reply,/Wakefield district|Ossett|The Latte Lounge|Next to Trinity/);
const city=await ask('Wakefield City Centre',wake);
assert.deepEqual(city.state.constraints.coffeeCentres,[]);
assert.match(city.reply,/Next to Trinity Café/);
assert.doesNotMatch(city.reply,/The Latte Lounge|Ossett Coffee/);
const single=await ask('Coffee at The Ridings Shopping Centre, Wakefield');
assert.deepEqual(single.state.constraints.coffeeCentres,['The Ridings']);
assert.doesNotMatch(single.reply,/Trinity Test Café|The Latte Lounge/);
const time=await ask('10 am',malls);
assert.equal(time.state.placeTime.hour,10);
assert.deepEqual(time.state.constraints.coffeeCentres,malls.state.constraints.coffeeCentres);
assert.doesNotMatch(time.reply,/Amazsta|Bob & Berts|Grind Melt|Latte Lounge/);
const explicitDistrict=await ask('Any more coffee shops across the whole district?',malls);
assert.equal(explicitDistrict.state.area,null);
assert.deepEqual(explicitDistrict.state.constraints.coffeeCentres,[]);
centreOutage=true;
const emptyMaps=await ask('Any others in Trinity and the Ridings?',start);
assert.match(emptyMaps.reply,/Bob & Berts[\s\S]*Amazsta Coffee/);
assert.match(emptyMaps.reply,/don’t confirm opening hours/);
assert(emptyMaps.sources.some(s=>s.url==='https://amazsta.com/pages/cafes'));
assert(emptyMaps.sources.some(s=>s.url==='https://trinitywalk.com/store/bob-berts/'));
assert.equal(modelCalls,0);
console.log('Shopping-centre conversation checks passed: scoped follow-ups, two centres, city expansion, closed branches, outage and time evidence.');
const {foodCentreForBranch}=await import('../lib/chat/foodLocation.ts');
 assert.equal(foodCentreForBranch('Amazsta Coffee','49 Bishopgate Walk, Wakefield WF1 1YB'),'The Ridings');
 assert.equal(foodCentreForBranch('Amazsta Coffee','49 Bishopgate Walk, Wakefield WF3 4DW'),undefined);
 assert.equal(foodCentreForBranch('Any Café','Opposite Trinity Walk, Wakefield WF1 1QS'),undefined);
