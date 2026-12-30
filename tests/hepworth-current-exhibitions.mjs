import assert from 'node:assert/strict';
import {parseListingStructured} from '../lib/events/parser.js';
import {getSource} from '../lib/events/sources.js';
import {reviewedHepworth,hepworthHighlights} from '../lib/events/reviewed-hepworth.js';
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
globalThis.fetch=async (input)=>{
 const u=String(input);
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
const fallback=await ask(question);check(fallback);
assert.match(fallback.reply,/couldn’t refresh the gallery’s site/);
clock='2027-01-07T10:00:00Z';
assert.equal(reviewedHepworth({today:'2027-01-07',from:'2027-01-09',end:'2027-01-10'}).length,0);
const expired=await ask(question);
for(const title of titles)assert(!expired.reply.includes(title),expired.reply);
assert.match(expired.reply,/couldn’t verify/);
assert.equal(model,0);
console.log('Hepworth exact titles, links, prices, opening hours, repeat and continuing chat, failure and expiry passed.');
