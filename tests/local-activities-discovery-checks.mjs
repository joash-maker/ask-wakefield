import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from 'cheerio';
import {runChatPipeline} from '../lib/chat/runtime.js';
import {default as handler} from '../api/chat.js';
const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const greeting="Ey up! I'm Ask Wakefield. I help people who live in the district — days out, food, clubs, sport and everyday local questions. Whereabouts are you?";
const $=load(page);
assert.equal($('#welcomeMsg').text(),greeting);
assert.equal($('.welcome-row img').attr('alt'),'');
assert.match(page,/welcomeReset/);
assert(readFileSync(new URL('../icons/rhubarb-stalk.svg',import.meta.url),'utf8').startsWith('<svg'));
process.env.STATE_SIGNING_SECRET='fixture-discovery-state';
process.env.AI_OPEN_CHAT_ENABLED='false';
const saved=globalThis.fetch;
globalThis.fetch=async (input)=>{
 const url=String(input);
 if(url.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
 return new Response('',{status:503});
};
let n=0;
async function ask(q,prior){
 const messages=[...(prior?.messages??[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'discovery-fixture-'+ ++n},body:{messages,stateToken:prior?.stateToken??null}},res);
 assert.equal(res.code,200,q);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
try{
 const cases=[
  ['What cricket clubs are there in Wakefield?',/Wakefield Thornes Cricket Club[\s\S]*Calder Grove Cricket Club[\s\S]*Ossett Cricket Club/],
  ['Which criket clubs can I join?',/Wakefield Thornes Cricket Club/],
  ['Are there junior cricket clubs in Ossett?',/Ossett Cricket Club/],
  ['Cricket in Ackworth',/Ackworth Cricket Club/],
  ['Is there a pickleball court in Wakefield?',/Thornes Park Stadium[\s\S]*Featherstone Sports Complex[\s\S]*Aspire@ThePark/],
  ['Whare can I play pickle ball in Pontefract?',/Aspire@ThePark[\s\S]*Outdoor court/],
  ['Where do I play pickelball indoors?',/Thornes Park Stadium[\s\S]*Featherstone Sports Complex/],
  ['Paddle clubs in Wakefield?',/Knottingley Canoe Club[\s\S]*West Yorkshire Canoe Club[\s\S]*Umbrella Canoe Club[\s\S]*What to expect at a first session: Knottingley/],
  ['Who does SUP in Wakefield?',/Knottingley Canoe Club/],
  ['Whare can I kayak in Normanton?',/Knottingley Canoe Club/],
  ['Canoeing clubs in South Elmsall',/West Yorkshire Canoe Club/],
  ['What local clubs, walking groups and community groups can I join in Wakefield?',/\*\*Clubs\*\*[\s\S]*\*\*Walking\*\*[\s\S]*Wakefield Walking Club[\s\S]*\*\*Community\*\*[\s\S]*Dad Matters[\s\S]*Wakefield Scouts/],
 ];
 for(const [q,expect] of cases){
  const r=await ask(q);assert.match(r.reply,expect,q);assert.equal(r.verification,'district-activity-discovery-v1',q);
  assert(r.sources.length>0,q);assert(r.sources.every(s=>s.url.startsWith('https://')),q);
  assert.equal(r.composedBy,'rules',q);
 }
 const bare=await ask('Where can I play pickleball?');
 assert.match(bare.reply,/Book a court[\s\S]*Thornes Park Stadium[\s\S]*Join a social game[\s\S]*Wakefield Pickleball Club/);
 assert(bare.followups.includes('Social games'));
 const social=await ask('Social games',bare);
 assert.match(social.reply,/Minsthorpe Community College/);
 assert.doesNotMatch(social.reply,/Featherstone Sports Complex|Thornes Park Stadium/);
 for(const [q,found] of [
   ['Where can I play tennis?',/Aspire@ThePark[\s\S]*Carr Lodge Park/],
   ['Where can I play badminton?',/Lightwaves[\s\S]*Featherstone Sports Complex/],
   ['Where can I play table tennis?',/Thornes Park Stadium[\s\S]*Lightwaves/],
   ['Where can I play basketball?',/Lightwaves[\s\S]*full-hall basketball hire/],
   ['Where can I play football?',/Indoor five-a-side hall hire[\s\S]*Outdoor 4G pitch/],
   ['Where can I play cricket?',/Wakefield Thornes Cricket Club/],
 ]) {
   const a=await ask(q);assert.match(a.reply,found,q);assert.equal(a.verification,'district-activity-discovery-v1',q);
 }
 const unknown=await ask('Where can I play Quidditch?');
 assert.equal(unknown.verification,'unverified-local-sport');
 assert.match(unknown.reply,/haven’t found a verified place/);
 assert.match(unknown.reply,/browse local sports and activities/);
 const paddle=await ask('Paddle clubs in Wakefield?');
 const clarify=await ask("I'm hoping to find any kind of kayak clubs or canoeing clubs in Wakefield district",paddle);
 assert.match(clarify.reply,/Knottingley Canoe Club/);
 for(const chip of ['What happens at a first session?','Where can I book?']){
  assert(paddle.followups.includes(chip),JSON.stringify(paddle.followups));
  const n=await ask(chip,paddle);
  if(chip==="Where can I book?"){
   assert.match(n.reply,/book-taster-session/);assert.match(n.reply,/I can’t check live availability/);
   assert.doesNotMatch(n.reply,/What to expect|free, term-time indoor pool taster/);
  } else assert.match(n.reply,/free, term-time indoor pool taster/);
 }
 const date=await ask('What about Sunday?',paddle);
 assert.match(date.reply,/haven’t checked availability/);
 const cheap=await ask('Any free ones?',paddle);
 assert.match(cheap.reply,/free, term-time indoor pool taster/);assert.doesNotMatch(cheap.reply,/West Yorkshire Canoe Club|Umbrella Canoe Club/);
 const eight=await ask('Can a 7-year-old join the Umbrella Canoe Club?');
 assert.doesNotMatch(eight.reply,/\[Umbrella Canoe Club\]/);
 const racket=await ask('Where can I play padel?',paddle);
 assert.match(racket.reply,/Wakefield Padel Club|Wakefield Sports Club/);assert.doesNotMatch(racket.reply,/Knottingley Canoe Club/);
 const pickle=await ask('Pickleball in Pontefract');
 const book=await ask('Whare can I book?',pickle);assert.match(book.reply,/Aspire@ThePark/);assert.doesNotMatch(book.reply,/Featherstone|Thornes Park Stadium/);
 const cr=await ask('What cricket clubs are there in Wakefield?');
 const ossett=await ask('Any in Ossett?',cr);assert.match(ossett.reply,/Ossett Cricket Club/);assert.doesNotMatch(ossett.reply,/Castleford Cricket Club/);
 const out=await ask('What cricket clubs are there in Leeds?');assert.match(out.reply,/covers the Wakefield district/);assert.doesNotMatch(out.reply,/Wakefield Thornes Cricket Club/);
 const bins=await ask('How do I report a missed bin?',cr);
 assert.match(bins.reply,/report-a-missed-bin-collection/);
 const juniors=await ask('Any junior cricket clubs?',bins);assert.match(juniors.reply,/Ossett Cricket Club/);
 const more=await ask('Any others?',cr);assert.match(more.reply,/haven’t verified any more cricket clubs/);
 process.env.AI_OPEN_CHAT_ENABLED='true';process.env.ANTHROPIC_API_KEY='fixture-must-not-call';
 const random=await runChatPipeline([{role:'user',content:'Whare can I?'}]);
 assert.equal(random.verification,'incomplete-local-question');
 assert.deepEqual(random.sources,[]);
 assert.doesNotMatch(random.reply,/Wakefield Council/);
 assert.equal(random.composedBy,'rules');
 assert.match(random.reply,/What would you like to find/);
 assert.doesNotMatch(random.reply,/Knottingley Canoe Club|Thornes Park Stadium/);
 console.log('Local discovery: 12 prompts, spelling variants, area/booking follow-ups, reviewed first visits, separate padel, and graceful fallback.');
}finally{globalThis.fetch=saved;}
