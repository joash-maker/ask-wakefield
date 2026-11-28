import assert from 'node:assert/strict';import fs from 'node:fs';import {generateKeyPairSync} from 'node:crypto';
const NativeDate=Date,now='2026-11-28T13:45:00Z';globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_ENABLED='false';process.env.AW_EVENT_CATALOGUE_ENABLED='true';process.env.EVENTS_SHEET_ID='test';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});process.env.GOOGLE_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:'test@example.invalid',private_key:privateKey.export({type:'pkcs8',format:'pem'})});
const event={id:'source-event',sourceId:'museums',title:'Museum Craft Morning',venue:'Wakefield Museum',sourceUrl:'https://museumsandcastles.wakefield.gov.uk/whats-on/craft/',startDate:'2026-11-28',endDate:'2026-11-28',checkedAt:'2026-11-28T05:00:00Z',contentHash:'facts',issues:[],status:'scheduled',priceStatus:'unknown',categories:['arts'],minAge:null,maxAge:null};
const url='https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/';
const html=fs.readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
globalThis.fetch=async u=>{
 const s=String(u);
 if(s==='https://oauth2.googleapis.com/token')return Response.json({access_token:'test-only'});
 if(s.startsWith('https://sheets.googleapis.com/')){
  if(s.includes('?fields='))return Response.json({sheets:['AW_CollectedEvents','AW_CollectorRuns','AW_EventReviews'].map(title=>({properties:{title,gridProperties:{rowCount:1000}}}))});
  if(decodeURIComponent(s).includes('AW_CollectedEvents'))return Response.json({values:[['run','museums',JSON.stringify(event)]]});
  if(decodeURIComponent(s).includes('AW_CollectorRuns'))return Response.json({values:[['run','museums',event.checkedAt,event.checkedAt,'complete','{}']]});
  return Response.json({values:[]});
 }
 return s===url?new Response(html):new Response('Not found',{status:404});
};
const {default:handler}=await import('../api/chat.js');let n=0;
async function ask(q,prior){const res={setHeader(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};const messages=[...(prior?.messages||[]),{role:'user',content:q}];await handler({method:'POST',headers:{'x-forwarded-for':'seasonal-'+ ++n},socket:{},body:{messages,stateToken:prior?.stateToken}},res);assert.equal(res.code,200);return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};}
const week=await ask("What's on this week in Wakefield?");
assert.equal(week.verification,'weekly-catalogue-v1');assert.match(week.reply,/Museum Craft Morning/);assert.match(week.reply,/Tileyard North Christmas Market/);
const bands=await ask('Live bands?',await ask('What about Saturday?',week));
assert.match(bands.reply,/Tileyard North Christmas Market[^\n]*advertises live music/);
console.log('Catalogue seasonal checks passed.');
