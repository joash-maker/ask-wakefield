import assert from 'node:assert/strict';
import {districtCafeTown,namedMenuPlan} from '../lib/chat/namedMenu.ts';
process.env.STATE_SIGNING_SECRET='coffee-menu-fixture';
process.env.GOOGLE_PLACES_ENABLED='true';
process.env.GOOGLE_PLACES_API_KEY='fixture';
process.env.AI_OPEN_CHAT_ENABLED='true';
process.env.ANTHROPIC_API_KEY='fixture-no-menu-call';
const original=globalThis.fetch;
const loc={latitude:53.683,longitude:-1.493};
const row=(id,name,address)=>({id,displayName:{text:name},formattedAddress:address,location:loc,businessStatus:'OPERATIONAL',servesCoffee:true,servesLunch:true,googleMapsUri:'https://maps.google.com/?cid='+id});
const places=[
 row('100','KRA:FT Wakefield','14 Wood St, Wakefield WF1 2ED'),
 row('200','Wired Whippet Coffee','53a The Grn, Ossett WF5 0AL'),
 row('300','Coffee Stop','Suite 8, The Junction, Charles St, Horbury, Wakefield WF4 5FH'),
 row('400','Lush bakery and co cafe','198 Castleford Rd, Normanton WF6 1PY'),
 row('450','Starbucks Coffee','Colorado Way, Castleford WF10 4SB'),
 row('500','Neptune Diner','5-7 Westmorland St, Wakefield WF1 1PN'),
 row('600','Breakfast Wakefield','9 Westmorland St, Wakefield WF1 1PJ'),
 row('700','Mocca Moocho','10 Cross Square, Wakefield WF1 1PH')
];
const {default:handler}=await import("../api/chat.js");
let i=0,aiCalls=0;
globalThis.fetch=async (input,opts={})=>{
 const u=String(input);
 if(u.includes('anthropic')||u.includes('api.openai.com')){aiCalls++;return new Response('',{status:503});}
 if(u.includes('places.googleapis.com')){
  const q=JSON.parse(opts.body);
  return Response.json({places:q.pageSize===1?[{location:loc}]:places});
 }
 return new Response('',{status:404});
};
async function ask(q,prior){
 const messages=[...(prior?.messages??[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'menu-'+ ++i},body:{messages,stateToken:prior?.stateToken??null}},res);
 assert.equal(res.code,200,q);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
try{
 assert.equal(districtCafeTown("198 Castleford Road, Normanton WF6 1PY",null,"Castleford"),"Normanton");
 assert.equal(districtCafeTown("198 Castleford Road Normanton WF6 1PY"),"Normanton");
 assert.equal(districtCafeTown("Castleford Road, WF6 1PY"),"Normanton");
 assert.equal(districtCafeTown("Colorado Way, Castleford WF10 4SB"),"Castleford");
 assert.equal(districtCafeTown("10 Cross Square, Wakefield WF1 1PH"),"Wakefield (WF1)");
 assert.equal(districtCafeTown("St Mary’s Lane, Outwood, Wakefield WF1 2PF"),"Outwood");
 const broad=await ask('Where can I get good food or coffee in Wakefield?');
 assert.match(broad.reply,/\*\*Normanton\*\*[\s\S]*Lush bakery and co cafe/);
 const city=await ask('Anything near Wakefield city centre?',broad);
 assert.match(city.reply,/Wakefield city centre/);
 const more=await ask('Any others?',city);
 assert.doesNotMatch(more.reply,/Lush bakery and co cafe/);
 const fixed=await ask('Does M&S cafe do coffee only?',more);
 assert.equal(fixed.verification,'district-named-menu-v1');assert.equal(fixed.composedBy,'rules');
 assert.match(fixed.reply,/Not just coffee[\s\S]*toasties and soup[\s\S]*18 Kirkgate/);
 assert.equal(fixed.state.selectedId,'AW-015');
 assert(fixed.sources.some(s=>s.url==='https://mnscafe.co.uk/'));
 assert.doesNotMatch(fixed.reply,/A few options|What time are you thinking|Neptune Diner/);
 assert.deepEqual(fixed.followups,[]);
 const adaptive=await ask('Does it have oat milk?',fixed);
 assert.match(adaptive.reply,/couldn’t verify that menu detail for M&S Café/);
 const clearer=await ask('Does KRA:FT Koffee only serve coffee?');
 assert.match(clearer.reply,/fresh bakes/);
 const missing=await ask('Does Imaginary Acorn Café serve cakes?',more);
 assert.match(missing.reply,/couldn’t verify that menu detail/);
 assert.doesNotMatch(missing.reply,/A few options/);
 assert.equal(aiCalls,0);
 assert.equal(namedMenuPlan('Does M&S Cafe in Leeds do coffee only?',fixed.state),undefined);
}finally{globalThis.fetch=original;}
console.log('Named menu checks passed: signed follow-up, branch sources, no guessed menu, and street names never displace towns.');
