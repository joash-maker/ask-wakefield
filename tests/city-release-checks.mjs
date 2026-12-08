import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {respectCatalogueReview} from '../lib/events/city-venues.js';
import {buildCatalogue} from '../lib/events/catalogue.js';

const RealDate=Date;
const now='2026-12-08T17:00:00Z';
globalThis.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return RealDate.parse(now);}};
process.env.VERCEL_ENV='production';
process.env.AW_EVENT_CATALOGUE_ENABLED='true';
process.env.STATE_SIGNING_SECRET='test-city-prod-release';
const privateKey=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'});
process.env.GOOGLE_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:'fixture@example.invalid',private_key:privateKey});
process.env.EVENTS_SHEET_ID='fixture';
const theatre='https://www.theatreroyalwakefield.co.uk', show=theatre+'/events/beauty';
const catalogueRecord={id:'held-event',sourceId:'theatre',title:'Beauty and the Beast',venue:'Theatre Royal Wakefield',startDate:'2026-12-12',endDate:'2026-12-12',sourceUrl:'https://experiencewakefield.co.uk/event/beauty-and-the-beast/',status:'scheduled',availability:'unknown',checkedAt:now,contentHash:'stored',issues:[],categories:[]};
const run={id:'run',sourceId:'theatre',status:'complete',startedAt:now};
const data={runs:[run],events:[{runId:run.id,event:catalogueRecord}],reviews:[]};
const item=buildCatalogue(data,{now:new Date(now)})[0];
const parsed={...catalogueRecord,title:'Beauty and the Beast 2026',sourceUrl:show,parser:'theatre-session',startTime:'19:00'};
assert.equal(respectCatalogueReview([parsed],[catalogueRecord]).length,0);
assert.equal(respectCatalogueReview([parsed],[{...parsed,startTime:'14:30'}]).length,1);
assert.equal(respectCatalogueReview([parsed],[{...catalogueRecord,title:'Different event'}]).length,1);
let held=true,storeAvailable=true,venueReads=0;
globalThis.fetch=async(urlArg,opts={})=>{
 const u=String(urlArg);
 if(u==='https://oauth2.googleapis.com/token')return Response.json({access_token:'test'});
 if(u.startsWith('https://sheets.googleapis.com/')){
  assert(!opts.method||opts.method==='GET','No catalogue or review writes in chat');
  if(!storeAvailable)return new Response('',{status:503});
  if(u.includes('?fields='))return Response.json({sheets:['AW_CollectedEvents','AW_CollectorRuns','AW_EventReviews'].map(title=>({properties:{title,gridProperties:{rowCount:1000}}}))});
  if(decodeURIComponent(u).includes('AW_CollectedEvents'))return Response.json({values:[[run.id,run.sourceId,JSON.stringify(catalogueRecord)]]});
  if(decodeURIComponent(u).includes('AW_CollectorRuns'))return Response.json({values:[[run.id,run.sourceId,now,now,run.status,JSON.stringify(run)]]});
  return Response.json({values:held?[[item.id,item.contentHash,'held',now,'private test note']]:[]});
 }
 if(u.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
 if(u===theatre+'/whats-on/'){venueReads++;return new Response(`<a class="c-media--event" href="${show}"><time itemprop="startDate" datetime="2026-12-12T19:00:00Z"></time></a>`);}
 if(u===show)return new Response('<h1 class="c-event-header__title">Beauty and the Beast 2026</h1><dl class="c-event-header__meta"><dt>Location:</dt><dd>Matcham Auditorium</dd></dl><section id="dates-and-times"><a class="c-instance" data-date="12-12-2026"><time class="c-instance__time">7:00pm</time><span class="c-instance__action">Book</span></a></section>');
 if(u==='https://rutlandmills.co.uk/events')return new Response('<article class="events-card"><div class="events-card-meta"><strong>Free event</strong></div><div class="events-card-copy"><h3>Independent Craft Fair</h3><time datetime="2026-12-12T12:00:00Z">Saturday, 12 December 2026 · 12:00–17:00</time><p>A family-friendly fair</p></div></article>');
 return new Response('',{status:404});
};
const {default:handler}=await import('../api/chat.js');
let counter=0;
async function ask(question="What’s on this Saturday in Wakefield city centre?"){
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'prod-city-more-'+ ++counter},body:{stateToken:null,messages:[{role:'user',content:question}]}},res);
 assert.equal(res.code,200);
 assert.doesNotMatch(JSON.stringify(res.body),/private test note/);
 return res.body;
}
const moderated=await ask();
assert.equal(moderated.verification,'weekly-catalogue-v1');
assert.match(moderated.reply,/Independent Craft Fair/);
assert.doesNotMatch(moderated.reply,/Beauty and the Beast/);
const districtHeld=await ask("What’s on this Saturday in Wakefield?");
assert.doesNotMatch(districtHeld.reply,/Beauty and the Beast/);
assert.match(districtHeld.reply,/Independent Craft Fair/);
held=false;
const open=await ask();
assert.match(open.reply,/Beauty and the Beast 2026/);
assert.match(open.reply,/Starts 19:00/);
assert.equal(open.reply.match(/Beauty and the Beast/g)?.length,1);
const before=venueReads;storeAvailable=false;
const fallback=await ask();
assert.equal(venueReads,before);
assert.doesNotMatch(fallback.reply,/Independent Craft Fair|Beauty and the Beast/);
console.log('Production city release: first-party city sources, held events stay hidden, moderated fallback fails closed.');
