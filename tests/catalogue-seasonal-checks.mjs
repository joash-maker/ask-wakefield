import assert from 'node:assert/strict';import fs from 'node:fs';import {generateKeyPairSync} from 'node:crypto';
const NativeDate=Date,now='2026-11-28T13:45:00Z';globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_ENABLED='false';process.env.AW_EVENT_CATALOGUE_ENABLED='true';process.env.EVENTS_SHEET_ID='test';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});process.env.GOOGLE_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:'test@example.invalid',private_key:privateKey.export({type:'pkcs8',format:'pem'})});
const event={id:'source-event',sourceId:'museums',title:'Museum Craft Morning',venue:'Wakefield Museum',sourceUrl:'https://museumsandcastles.wakefield.gov.uk/whats-on/craft/',startDate:'2026-11-28',endDate:'2026-11-28',checkedAt:'2026-11-28T05:00:00Z',contentHash:'facts',issues:[],status:'scheduled',priceStatus:'unknown',categories:['arts'],minAge:null,maxAge:null};
const url='https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/';
// As collected from the district listing: a bare run with no session dates,
// competing with longer runs that finish sooner.
const run=(title,venue,endDate,sourceUrl)=>({...event,id:title,title,venue,sourceUrl,startDate:'2026-11-01',endDate});
const dated=(title,venue,sourceUrl,startTime,endTime)=>({...event,id:title,title,venue,sourceUrl,startTime,endTime});
const collected=[event,
 dated('Cathedral Craft Fair','Wakefield Cathedral','https://www.wakefieldcathedral.org.uk/whats-happening/events/','10:00','15:00'),
 dated('Exchange Comedy Night','WX Wakefield Exchange','https://wxwakefield.co.uk/Whats-On/Details?event=comedy','18:30','22:00'),
 dated('Estate Ghost Walk','Nostell','https://www.nationaltrust.org.uk/visit/yorkshire/nostell/events/ghost','17:30','19:30'),
 {...run('Tileyard North Christmas Market','Tileyard North','2026-12-20',url),startDate:'2026-11-26'},
 run('Gallery Exhibition','The Hepworth Wakefield','2026-12-01','https://hepworthwakefield.org/whats-on/gallery/'),
 run('Castle Trail','Sandal Castle','2026-12-02','https://museumsandcastles.wakefield.gov.uk/whats-on/trail/'),
 run('Mining Display','National Coal Mining Museum','2026-12-03','https://www.ncm.org.uk/whats-on/display/')];
const html=fs.readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
globalThis.fetch=async u=>{
 const s=String(u);
 if(s==='https://oauth2.googleapis.com/token')return Response.json({access_token:'test-only'});
 if(s.startsWith('https://sheets.googleapis.com/')){
  if(s.includes('?fields='))return Response.json({sheets:['AW_CollectedEvents','AW_CollectorRuns','AW_EventReviews'].map(title=>({properties:{title,gridProperties:{rowCount:1000}}}))});
  if(decodeURIComponent(s).includes('AW_CollectedEvents'))return Response.json({values:collected.map(e=>['run','museums',JSON.stringify(e)])});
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
assert.equal(week.reply.match(/Tileyard North Christmas Market\n/g)?.length,1);
const evening=await ask('Anything in the evening?',bands);
assert.match(evening.reply,/Tileyard North Christmas Market/);assert.doesNotMatch(evening.reply,/music events/);
// Asking for the heart of the city searches again and leaves out the district.
const afterBands=await ask('Anything in the evening?',bands);
for(const q of ["What's happening in the heart of Wakefield?","It's not giving me what's in the heart of Wakefield that's happening?","What's on in the centre of Wakefield?","Anything on in town?"]){
 for(const prior of [bands,afterBands,week,undefined]){
  const central=await ask(q,prior);
  for(const title of [/Cathedral Craft Fair/,/Exchange Comedy Night/,/Tileyard North Christmas Market/])assert.match(central.reply,title,q+'\n'+central.reply);
  assert.doesNotMatch(central.reply,/Estate Ghost Walk|music events|What day/,q);
 }
}
const district=await ask('What about across the whole district?',await ask("What's on in the centre of Wakefield?",week));
assert.match(district.reply,/Estate Ghost Walk/);
const citySaturday=await ask('What about Saturday?',await ask("What's on in the centre of Wakefield?",week));
assert.match(citySaturday.reply,/^For Wakefield city on Saturday 28 November 2026:/);
assert.doesNotMatch(citySaturday.reply,/\nFor Saturday 28 November 2026:/);
console.log('Catalogue seasonal checks passed.');
