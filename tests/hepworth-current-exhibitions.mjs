import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {buildCatalogue} from '../lib/events/catalogue.js';
import {parseListingStructured} from '../lib/events/parser.js';
import {getSource} from '../lib/events/sources.js';
import {reviewedHepworth,hepworthHighlights,hepworthCatalogueBlocks} from '../lib/events/reviewed-hepworth.js';
const NativeDate=Date;let clock='2026-12-30T21:20:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[clock]));}static now(){return NativeDate.parse(clock);}};
Object.assign(process.env,{VERCEL_ENV:'production',STATE_SIGNING_SECRET:'hepworth-test',AW_EVENT_CATALOGUE_ENABLED:'false',AI_COMPOSER_ENABLED:'true',ANTHROPIC_API_KEY:'fixture',AI_OPEN_CHAT_ENABLED:'true'});
const hp=getSource('hepworth');
const titles=hepworthHighlights.map(e=>e.title);
const block=(e,highlight=true)=>`<a class="c-block-item ${highlight?'o-media--reverse':''}" href="${e.sourceUrl}"><h3 class="c-block-item__heading">${e.title}</h3><p class="c-block-item__date">21 November 2026 – ${e.endDate==='2027-04-25'?'25 April 2027':'3 May 2027'}, £14 / £12 / FREE for Members, Wakefield District residents &amp; under 18s</p></a>`;
const listing=hepworthHighlights.map(e=>block(e)).join('')+hepworthHighlights.map(e=>block(e,false)).join('');
const parsed=parseListingStructured(listing,hp,clock);
assert.equal(parsed.filter(x=>x.highlight).length,2);
let unavailable=false,model=0;
const checked='2026-12-27T12:00:00Z';
const collected=hepworthHighlights.map((e,i)=>({...e,id:'hp-'+i,sourceId:'experience',venue:'The Hepworth Wakefield',startDate:'2026-11-21',checkedAt:checked,contentHash:'fixture-'+i,issues:i===0?['Conflicting priceRaw']:[],status:'scheduled',availability:'unknown',priceStatus:'conditional',priceRaw:'Free for residents'}));
const runs=[{id:'run',sourceId:'experience',startedAt:checked,finishedAt:checked,status:'complete'}];
const catalogue=buildCatalogue({runs,events:collected.map(event=>({runId:'run',sourceId:'experience',event})),reviews:[]});
assert.equal(catalogue.length,2);
const holdId=catalogue.find(e=>e.title===titles[0]).id;
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
Object.assign(process.env,{EVENTS_SHEET_ID:'fixture',GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'fixture@example.invalid',private_key:privateKey.export({type:'pkcs8',format:'pem'})})});
let manualHold=false;

globalThis.fetch=async (input)=>{
 const u=String(input);
 if(u==='https://oauth2.googleapis.com/token')return Response.json({access_token:'fixture'});
 if(u.startsWith('https://sheets.googleapis.com/')){
  if(u.includes('?fields='))return Response.json({sheets:['AW_CollectedEvents','AW_CollectorRuns','AW_EventReviews'].map(title=>({properties:{title,gridProperties:{rowCount:1000}}}))});
  const path=decodeURIComponent(u);
  if(path.includes('AW_CollectedEvents'))return Response.json({values:collected.map(e=>['run','experience',JSON.stringify(e)])});
  if(path.includes('AW_CollectorRuns'))return Response.json({values:[['run','experience',checked,checked,'complete','{}']]});
  if(path.includes('AW_EventReviews'))return Response.json({values:manualHold?[[holdId,'fixture','held','2026-12-30T21:19:00Z','Manual hold']]:[]});
  return Response.json({values:[]});
 }
 if(u.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
 if(u===hp.url)return unavailable?new Response('',{status:503}):new Response(listing);
 if(/anthropic|api.openai.com/.test(u)){model++;throw Error('No creative rewrite of named gallery listings');}
 return new Response('',{status:404});
};
const {default:handler}=await import('../api/chat.js');
let i=0;
async function ask(q,prior){
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'hepworth-regression-'+ ++i},body:{messages,stateToken:prior?.stateToken??null}},res);
 assert.equal(res.code,200,q);assert(res.body.stateToken,q);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const question="What's on at The Hepworth this weekend with times and cost?";
const check=r=>{
 for(const e of hepworthHighlights){
  assert(r.reply.includes(e.title),r.reply);
  assert(r.sources.some(s=>s.url===e.sourceUrl),r.reply);
  assert.equal(r.reply.split(e.title).length,2);
 }
 assert.match(r.reply,/10am to 4pm/);
 assert.match(r.reply,/£14.*£12/);
 assert(r.sources.every(s=>s.url.startsWith('https://hepworthwakefield.org/')));
 assert.equal(r.composedBy,'rules');
};
const first=await ask(question);check(first);
const aside=await ask('Is Ask Wakefield an official council service?');
const broad=await ask("What's on this weekend?");
check(await ask(question,broad));
check(await ask(question,aside));
check(await ask(question,first));
const sunday=await ask('What about Sunday?',first);
for(const title of titles)assert(sunday.reply.includes(title),sunday.reply);
unavailable=true;clock='2026-12-30T21:25:00Z';
process.env.AW_EVENT_CATALOGUE_ENABLED='true';
const fallback=await ask(question);check(fallback);
assert.match(fallback.reply,/couldn’t refresh the gallery’s site/);
const window={today:'2026-12-30',from:'2027-01-02',end:'2027-01-03'};
const candidate=reviewedHepworth(window)[0];
for(const block of [{decision:'held',status:'scheduled'}, {decision:'automatic',status:'cancelled'}, {decision:'automatic',status:'postponed'}, {decision:'automatic',status:'scheduled',availability:'sold-out'}, {}]){
 assert.equal(hepworthCatalogueBlocks(candidate,[block],window).length,1);
}
manualHold=true;
const held=await ask(question);
assert(!held.reply.includes(titles[0]),held.reply);
assert(held.reply.includes(titles[1]),held.reply);
manualHold=false;
clock='2027-01-07T10:00:00Z';
assert.equal(reviewedHepworth({today:'2027-01-07',from:'2027-01-09',end:'2027-01-10'}).length,0);
const expired=await ask(question);
for(const title of titles)assert(!expired.reply.includes(title),expired.reply);
assert.match(expired.reply,/couldn’t verify/);
assert.equal(model,0);
console.log('Hepworth exact titles, links, prices, opening hours, repeat and continuing chat, failure and expiry passed.');
