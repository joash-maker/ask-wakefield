import assert from 'node:assert/strict';
import {insideWakefieldDistrict} from '../lib/chat/wakefieldBoundary.js';
process.env.STATE_SIGNING_SECRET='district-boundary-fixture';
process.env.GOOGLE_PLACES_API_KEY='district-boundary-fixture';
process.env.GOOGLE_PLACES_ENABLED='true';
process.env.VERCEL_ENV='preview';
const RealDate=Date;
globalThis.Date=class extends RealDate {
 constructor(...args){super(...(args.length?args:['2026-12-14T11:30:00Z']));}
 static now(){return RealDate.parse('2026-12-14T11:30:00Z');}
};
const coord=(latitude,longitude)=>({latitude,longitude});
const wf=coord(53.684,-1.498), ossett=coord(53.679,-1.582), cas=coord(53.721,-1.324), horsforth=coord(53.834,-1.634), meanwood=coord(53.835,-1.563);
for(const point of [wf,ossett,cas,coord(53.647,-1.414),coord(53.596,-1.282)]) assert.equal(insideWakefieldDistrict(point),true);
for(const point of [horsforth,meanwood,coord(53.643,-1.781),null,{},coord('53.684',-1.498)]) assert.equal(insideWakefieldDistrict(point),false);
const row=(id,name,formattedAddress,location)=>({id,displayName:{text:name},formattedAddress,location,
 primaryType:'greek_restaurant',businessStatus:'OPERATIONAL',servesLunch:true,googleMapsUri:'https://maps.google.com/?cid='+id});
const places=[
 row('1','THE AGORA greek cuisine','207 New Rd Side, Horsforth, Leeds LS18 4DR',horsforth),
 row('2','Little Athens Café','570 Meanwood Rd, Leeds LS6 4AZ',meanwood),
 row('3','Gyros Bros','34 Wood St, Wakefield WF1 2HB',wf),
 row('4','Ossett Gyros','47 Bank St, Ossett WF5 8PR',ossett),
 row('5','Trigono','59 Airedale Rd, Castleford WF10 3EE',cas),
 row('6','Unlocated venue','Wakefield',undefined),
];
const book='https://www.nationaltrust.org.uk/visit/yorkshire/nostell/events/0a7e1e7b-28b5-4b99-a4a7-0bcc2ba8aa8d';
const {getSource}=await import('../lib/events/sources.js');
const nos=getSource('nostell').url;
const ntEvent=(name,url,description)=>({'@context':'https://schema.org','@type':'Event',name,url,description,audience:{audienceType:'Families'},location:{name:'Nostell'},startDate:'2026-12-20T11:00:00Z',endDate:'2026-12-20T16:00:00Z',offers:{price:0,priceCurrency:'GBP'}});
globalThis.fetch=async (inpt,opts={})=>{
 const u=String(inpt);
 if(u.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /');
 if(u===nos || u===book) return new Response('<script type="application/ld+json">'+JSON.stringify([
  ntEvent('Pre-loved Book Fair',book,'Families are welcome. Free event. No booking needed.'),
  ntEvent('Outdoor family walk',nos+'/walk','Outdoor activity for families. Free event.')
 ])+'</script>');
 if(u.includes('places.googleapis.com')){
  const q=JSON.parse(opts.body);
  return Response.json({places:q.pageSize===1?[{location:/castleford/i.test(q.textQuery)?cas:wf}]:places});
 }
 return new Response('',{status:404});
};
const {default:handler}=await import('../api/chat.js');
let turn=0;
async function ask(q,p){
 const messages=[...(p?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'district-'+ ++turn},body:{messages,stateToken:p?.stateToken??null}},res);
 assert.equal(res.code,200,q);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const greek=await ask('Where can I get Greek food in Wakefield?');
assert.match(greek.reply,/Gyros Bros/);
assert.match(greek.reply,/Ossett Gyros/);
assert.match(greek.reply,/Trigono/);
assert.doesNotMatch(greek.reply,/AGORA|Little Athens|Horsforth|Meanwood|Unlocated venue/);
assert.ok(greek.sources.every(s=>!/[?&]cid=[126]$/.test(s.url)));
const local=await ask('Anything in Castleford?',greek);
assert.equal(local.state.area,'Castleford');
assert.match(local.reply,/Trigono/);
assert.doesNotMatch(local.reply,/AGORA|Little Athens|Ossett Gyros|Gyros Bros/);
const leeds=await ask('What about Leeds?',local);
assert.match(leeds.reply,/outside that area/i);
const weekend=await ask('What free things can I do with kids aged 4 and 7 in Wakefield this weekend?');
const indoor=await ask('Anything indoors?',weekend);
const sunday=await ask('What about Sunday?',indoor);
assert.equal(sunday.state.freeOnly,true);
assert.equal(sunday.state.constraints.eventSetting,'indoor');
assert.deepEqual(sunday.state.ages,[4,7]);
assert.match(sunday.reply,/Pre-loved Book Fair/);
assert.match(sunday.reply,/20 December 2026/);
assert.doesNotMatch(sunday.reply,/Outdoor family walk/);
assert.ok(sunday.sources.some(s=>s.url===book));
console.log('District food excludes two reported Leeds venues; named towns still work; verified indoor Sunday event retained.');
