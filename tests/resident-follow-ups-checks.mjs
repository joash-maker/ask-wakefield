import assert from 'node:assert/strict';
const RealDate=Date;
const now='2026-12-14T11:15:00Z';
globalThis.Date=class extends RealDate{
 constructor(...args){super(...(args.length?args:[now]));}
 static now(){return +new RealDate(now);}
};
process.env.VERCEL_ENV='preview';
process.env.STATE_SIGNING_SECRET='resident-follow-ups-test';
process.env.GOOGLE_PLACES_ENABLED='true';
process.env.GOOGLE_PLACES_API_KEY='fixture';
const museumUrl='https://museumsandcastles.wakefield.gov.uk/whats-on/family-fun-at-castleford-museum/';
const museumHTML='<div class="event-header"><h1>Family Fun at Castleford Museum</h1><h3 class="event-when">The next occurrence is Sat 19 December 2026</h3><h2 class="event-where">Castleford Museum</h2></div><div id="event-calendar"><p>11am - 3pm</p></div><div id="event-aimedat"><h4>Families with children aged 3+</h4></div><div id="event-ticket"><h4>Free, no booking required</h4></div>';
const loc={latitude:53.726,longitude:-1.353};
const queries=[];
globalThis.fetch=async (input,opts={})=>{
 const u=String(input);
 if(u===museumUrl) return new Response(museumHTML);
 if(u.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /');
 if(u.includes('places.googleapis.com')){
   const q=JSON.parse(opts.body);
   queries.push(q.textQuery);
   return Response.json({places:q.pageSize===1?[{location:loc}]:[
    {id:'coffee',displayName:{text:'Unrelated Castleford Cafe'},primaryType:'cafe',formattedAddress:'Castleford WF10 1AD',location:loc,businessStatus:'OPERATIONAL',servesCoffee:true,servesLunch:true,googleMapsUri:'https://maps.google.com/?cid=1234'},
    {id:'restaurant',displayName:{text:'Castleford Test Restaurant'},primaryType:'restaurant',formattedAddress:'Castleford WF10 1AD',location:loc,businessStatus:'OPERATIONAL',servesLunch:true,googleMapsUri:'https://maps.google.com/?cid=2234'},
    {id:'wakefield',displayName:{text:'Wakefield City Greek Restaurant'},primaryType:'greek_restaurant',formattedAddress:'Wood St, Wakefield WF1 2HB',location:{latitude:53.683,longitude:-1.493},businessStatus:'OPERATIONAL',servesLunch:true,googleMapsUri:'https://maps.google.com/?cid=3234'}
   ]});
 }
 return new Response('',{status:404});
};
const {default:api}=await import('../api/chat.js');
let i=0;
async function ask(q,p){
 const messages=[...(p?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await api({method:'POST',headers:{'x-forwarded-for':'resident-'+ ++i},body:{messages,stateToken:p?.stateToken??null}},res);
 assert.equal(res.code,200,q);assert.ok(res.body.stateToken);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const first=await ask('Free things for kids aged 4 and 7 this weekend?');
const indoor=await ask('Indoors in Castleford?',first);
assert.equal(indoor.state.area,'Castleford');
assert.equal(indoor.state.freeOnly,true);
assert.equal(indoor.state.constraints.eventSetting,'indoor');
assert.deepEqual(indoor.state.ages,[4,7]);
assert.match(indoor.reply,/Family Fun at Castleford Museum/);
assert.match(indoor.reply,/19 December 2026/);
assert.ok(indoor.sources.some(s=>s.url===museumUrl));
const sunday=await ask('What about Sunday?',indoor);
assert.equal(sunday.state.area,'Castleford');
assert.equal(sunday.state.constraints.eventSetting,'indoor');
assert.equal(sunday.state.freeOnly,true);
assert.doesNotMatch(sunday.reply,/Family Fun at Castleford Museum|here’s what’s on across the district/);

const food=await ask('Any places to eat in Castleford?');
const greek=await ask('What about Greek food?',food);
assert.equal(greek.state.area,'Castleford');
assert.equal(greek.state.constraints.cuisine,'greek');
assert.match(greek.reply,/couldn’t verify a Greek food option in Castleford/);
assert.doesNotMatch(greek.reply,/Unrelated Castleford Cafe|Wakefield City Greek Restaurant|Castleford Test Restaurant/);
assert.ok(queries.some(q=>/greek restaurants/i.test(q)&&/castleford/i.test(q)),JSON.stringify(queries));
const gyros=await ask('Gyros',greek);
assert.equal(gyros.state.area,'Castleford');
assert.doesNotMatch(gyros.reply,/Gyros Bros|Wakefield City Greek Restaurant/);
const ponte=await ask('Somewhere to eat in Pontefract');
const takeaway=await ask('Any Greek food?',ponte);
assert.equal(takeaway.state.area,'Pontefract');
assert.match(takeaway.reply,/Gillygate Fisheries[\s\S]*takeaway/);
assert.ok(takeaway.sources.some(s=>s.url==='https://gillygatefisheries.co.uk/delivery'));
const reset=await ask('Places to eat',greek);
assert.equal(reset.state.constraints.cuisine,null);

const theatre=await ask("What's on at the theatre?");
assert.equal(theatre.state.constraints.venueScope,'theatre');
const parking=await ask('Where can I park?',theatre);
assert.match(parking.reply,/Theatre Royal Wakefield[\s\S]*Merchant Gate[\s\S]*Unity House/);
assert.ok(parking.sources.some(s=>s.url==='https://www.theatreroyalwakefield.co.uk/visiting/getting-here'));
assert.match(parking.reply,/can’t check live spaces/);
console.log('Resident conversations preserve family budget, dates, ages and area, cuisine and town, and venue parking, through the signed public API.');
