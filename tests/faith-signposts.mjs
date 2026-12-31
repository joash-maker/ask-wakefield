import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {faithDelta,faithAnchors} from "../lib/chat/faithServices.ts";
import {initialState} from "../lib/chat/state.ts";
const RealDate=Date;
let now="2026-12-31T12:47:00Z";
globalThis.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return RealDate.parse(now);}};
Object.assign(process.env,{VERCEL_ENV:"preview",STATE_SIGNING_SECRET:"faith-signposts-fixture",AI_COMPOSER_ENABLED:"true",ANTHROPIC_API_KEY:"fixture"});
let network=0;
globalThis.fetch=async()=>{network++;return new Response("",{status:503});};
const {default:api}=await import("../api/chat.js");
let i=0;
async function ask(q,prior,legacy=false){
 const messages=[...(prior?.messages||[]),{role:"user",content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await api({method:"POST",headers:{"x-forwarded-for":"faith-regression-"+ ++i},body:{messages,stateToken:legacy?null:prior?.stateToken??null}},res);
 assert.equal(res.code,200,q);assert.ok(res.body.stateToken,q);
 return {...res.body,messages:[...messages,{role:"assistant",content:res.body.reply}]};
}
const qs=JSON.parse(readFileSync(new URL("../docs/residents/faith-spotcheck-2026-12-31.json",import.meta.url),"utf8"));
let prior;
for(const [i,q] of qs.entries()){
 const fresh=await ask(q); const inChat=await ask(q,prior);
 for(const r of [fresh,inChat]){
  assert.equal(r.verification,"faith-signposts-v1",q);
  assert.doesNotMatch(r.reply,/couldn’t match that|Would you like help with the next step\?/i);
  assert(r.sources.length>0,q);
  assert.match(r.reply,/Wakefield|Ossett/,q);
  if(i<4){
   assert.match(r.reply,/couldn’t verify an evening, watchnight or crossover church service/);
   assert.match(r.reply,/10am Morning Prayer and 12:30pm Eucharist with healing/);
   assert.doesNotMatch(r.reply,/\b14:30|\b2:30pm/);
   assert(r.sources.some(s=>s.url.includes("this-weeks-services")));
  }
  if(i===4)assert.match(r.reply,/Trinity Church[\s\S]*10am worship[\s\S]*not confirmation for a particular date/);
  if(i===5)assert.match(r.reply,/Wakefield Cathedral[\s\S]*usual Sunday service/);
 }
 prior=inChat;
}
const initial=await ask("Church service");
assert.match(initial.reply,/Which town in the Wakefield district/);
for(const legacy of [false,true]){
 const ossett=await ask("Ossett",initial,legacy);
 assert.match(ossett.reply,/Ossett[\s\S]*Trinity Church[\s\S]*10am worship/);
 assert.equal(ossett.state.area,"Ossett");
 assert.equal(ossett.state.constraints.faithMode,"church");
 const sunday=await ask("What about Sunday?",ossett,legacy);
 assert.match(sunday.reply,/Trinity Church[\s\S]*10am/);
}
const watch=await ask("Watchnight service");
const other=await ask("Ossett",watch);
assert.match(other.reply,/Ossett[\s\S]*Trinity Church[\s\S]*haven’t verified a service/);
assert.doesNotMatch(other.reply,/10am worship/);
for(const [town,a] of Object.entries(faithAnchors)){
 const r=await ask("Sunday service in "+town);
 assert(r.reply.includes(a.name),r.reply);
 assert(r.reply.includes(a.sunday),r.reply);
 assert(r.sources.some(s=>s.url===a.service.url));
 assert(r.sources.some(s=>s.url===a.seasonal.url));
}
for(const [q,expected] of [
 ["Mosque prayers tonight in Wakefield","Ghausia Masjid Institute"],
 ["Synagogue near me in Wakefield","United Synagogue"],
 ["Hindu temple in Castleford","National Council of Hindu Temples"],
 ["Sikh gurdwara in Wakefield","Gurdwara Bhat Sikh Council"],
 ["Buddhist temple in Pontefract","The Buddhist Society"],
 ["Temple near me","Which tradition"],
 ["Catholic mass Ossett","Catholic Diocese of Leeds"],
 ["Easter church service in Castleford","All Saints Parish Church"],
 ["Remembrance service in Pontefract","St Giles’ Church"],
 ["Sunday worship in Featherstone","Featherstone Methodist Church"],
]){
 const r=await ask(q);
 assert.equal(r.verification,"faith-signposts-v1",r.reply);assert(r.reply.includes(expected),r.reply);
 assert.doesNotMatch(r.reply,/couldn’t match that/);
}
for(const q of ["Evensong in Ossett","Church service in Ossett at 6pm","Sunday service in Ossett after 7pm"]){
 const r=await ask(q);assert.match(r.reply,/haven’t verified a service/);assert.doesNotMatch(r.reply,/10am worship/);
}
const mosqueReply=await ask("Mosque",undefined);
assert.equal((await ask("Castleford",mosqueReply)).state.constraints.faithMode,"mosque");
assert.equal(network,0,"Faith signposts must not use model or network");
now="2027-01-01T20:00:00Z";
assert.doesNotMatch((await ask("Church service tonight in Wakefield")).reply,/10am Morning Prayer and 12:30pm Eucharist/);
assert.doesNotMatch((await ask("New Year's Eve church service in Wakefield")).reply,/Thursday 31 December 2026/);
now="2026-12-31T12:47:00Z";
assert.doesNotMatch((await ask("New Year's Eve 2027 church service in Wakefield")).reply,/Thursday 31 December 2026/);
for(const q of ["Where do I park for the cathedral?","What’s on at Wakefield Cathedral this weekend?","Coffee on Church Street","Christmas Eve Midnight Mass in Wakefield","Christingle in Ossett","Carols at Wakefield Cathedral","Church toddler group in Ossett","Sunday bus service to Leeds","What is body mass?"]){
 assert.equal(faithDelta(q,initialState()),undefined,q);
}
assert.equal(faithDelta("coffee in Ossett",initial.state),undefined);
console.log("Six faith spotchecks in fresh and continuing chats, nine church anchors, typed town/date continuity (signed and legacy), multi-faith routing, wrong-date and non-faith safeguards passed separately.");
