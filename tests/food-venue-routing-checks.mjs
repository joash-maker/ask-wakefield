import assert from 'node:assert/strict';
process.env.STATE_SIGNING_SECRET='coffee-menu-fixture';
process.env.GOOGLE_PLACES_ENABLED='true';
process.env.GOOGLE_PLACES_API_KEY='fixture';
process.env.AI_OPEN_CHAT_ENABLED='true';
process.env.ANTHROPIC_API_KEY='fixture-no-menu-call';
const original=globalThis.fetch;
const loc={latitude:53.683,longitude:-1.493};
const row=(id,name,address)=>({id,displayName:{text:name},formattedAddress:address,location:loc,businessStatus:'OPERATIONAL',servesCoffee:true,servesLunch:true,googleMapsUri:'https://maps.google.com/?cid='+id});
const places=[
 {...row('080','Gyros Bros','34 Wood St, Wakefield WF1 2HB'),primaryType:'greek_restaurant',servesCoffee:false},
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
 let turn;
 for(const q of ["Gyros", "Gyros brother", "Places to eat", "Gyros Bros"]){
  turn=await ask(q,turn);
  assert.match(turn.reply,/Gyros Bros/);
  assert.doesNotMatch(turn.reply,/KRA:FT|Neptune Diner|couldn’t match/);
  if(q!=="Places to eat"){assert.match(turn.reply,/34 Wood Street[\s\S]*gyrosbrosbooking\.com/);assert.equal(turn.state.selectedName,"Gyros Bros");}
 }
 const fresh=await ask('Gyros Bros?');
 assert.match(fresh.reply,/34 Wood Street/);
 const position=await ask('Where can I get gyros in Wakefield?');
 assert.match(position.reply,/Gyros Bros/);
 const coffee=await ask('Where can I get good food or coffee in Wakefield?');
 assert.match(coffee.reply,/KRA:FT/);
 assert.equal(aiCalls,0);
}finally{globalThis.fetch=original;}
console.log('Short dish and venue terms, restaurant-only retrieval and unchanged coffee discovery passed.');
