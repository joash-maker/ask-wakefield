import assert from 'node:assert/strict';
import fs from 'node:fs';
const NativeDate=Date,now='2026-11-28T13:45:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_API_KEY='fixture';process.env.AW_EVENT_CATALOGUE_ENABLED='false';
const url='https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/';
const html=fs.readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
globalThis.fetch=async u=>String(u)===url?new Response(html):new Response('Not found',{status:404});
// Places answers 404 until the replay below supplies results.
const {default:handler}=await import('../api/chat.js');let n=0;
async function ask(q,prior){
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'tileyard-'+ ++n},socket:{},body:{messages,stateToken:prior?.stateToken}},res);
 assert.equal(res.code,200);return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
for(const q of [
 "If you're heading to the Tileyard North Christmas Market tonight, would there be any coffee shops open, and what's the best place for parking?",
 "Would there be any coffee shops open, and what's the best place for parking at Tileyard North Christmas Market tonight?",
]){
 const a=await ask(q);
 assert.doesNotMatch(a.reply,/Which event|Where are you heading/,q);
 assert.match(a.reply,/Tileyard North car park/,q);assert.match(a.reply,/Coffee and hot drinks/,q);
 assert(a.sources.some(s=>s.url==='https://wakefieldchristmasmarkets.co.uk/'),q);
 assert.match(a.reply,/may fill up/,q);assert.match(a.reply,/permit holders only during the day on weekdays/,q);
 assert.match(a.reply,/If it’s full, try The Hepworth’s pay and display car park on Thornes Lane/,q);
 for(const u of ['https://hebblewharfresidents.org/car-parking/','https://hepworthwakefield.org/your-visit/getting-here/'])assert(a.sources.some(s=>s.url===u),q+u);
 assert.doesNotMatch(a.reply,/WF1 5JT|free parking|5:30/i,'Unverified parking claims stay out');
 assert.equal(a.composedBy,'rules');
 console.log('--- '+q+'\n'+a.reply+'\n');
}
const first=await ask("I'm heading to Tileyard North Christmas Market tonight");
const both=await ask("Any coffee, and where should we park?",first);
assert.match(both.reply,/Tileyard North car park/);assert.match(both.reply,/Coffee and hot drinks/);
console.log(both.reply);
// With the composer on, the packaged pipeline accepts a faithful rewrite and
// falls back to the verified answer when the model embellishes it.
process.env.AI_COMPOSER_ENABLED='true';
let embellish=false;
globalThis.fetch=async(u,options)=>{
 if(String(u)===url)return new Response(html);
 if(String(u).includes('anthropic.com')){
  const body=JSON.parse(options.body);
  if(!body.system?.startsWith('You are Ask Wakefield, a friendly, practical'))return new Response('',{status:404});
  const draft=body.messages[0].content.split('VERIFIED DRAFT:\n')[1].split('\n\nKEEP EXACTLY:')[0];
  return new Response(JSON.stringify({content:[{type:'text',text:'Here’s my suggestion.\n\n'+draft+(embellish?'\n\nParking is free after 5:30pm.':'')}]}));
 }
 return new Response('Not found',{status:404});
};
const question="Would there be any coffee shops open, and what's the best place for parking at Tileyard North Christmas Market tonight?";
const composed=await ask(question);
assert.equal(composed.composedBy,'anthropic');assert.match(composed.reply,/^Here’s my suggestion/);
embellish=true;
const rejected=await ask(question);
assert.equal(rejected.composedBy,'rules');assert.doesNotMatch(rejected.reply,/free after/);
console.log('Tileyard outing checks passed.');
// Replay of the 28 November live test: evening drinks, a catalogue answer that
// includes the seasonal market, and "live bands" on its trading day.
process.env.AI_COMPOSER_ENABLED='false';
const day=[0,1,2,3,4,5,6];
const cafe=(id,name,close)=>({id,displayName:{text:name},businessStatus:'OPERATIONAL',formattedAddress:'1 Test Street, Wakefield WF1 1AA',location:{latitude:53.6766,longitude:-1.4905},servesCoffee:true,googleMapsUri:'https://maps.google.com/?cid='+id,
 currentOpeningHours:{openNow:true,periods:[{open:{day:6,hour:8,minute:0,date:{year:2026,month:11,day:28}},close:{day:6,hour:close,minute:0,date:{year:2026,month:11,day:28}}}]}});
globalThis.fetch=async u=>{
 if(String(u)===url)return new Response(html);
 if(String(u).includes('places.googleapis.com'))return new Response(JSON.stringify({places:[cafe('1','Afternoon Cafe',16),cafe('2','Evening Cafe',21)]}));
 return new Response('Not found',{status:404});
};
const market=await ask(question);
console.log('--- market\n'+market.reply);
assert.match(market.reply,/Evening Cafe/);assert.doesNotMatch(market.reply,/Afternoon Cafe/,'A cafe shut at 4pm cannot serve a visit tonight');
const chocolate=await ask('Could we get a hot chocolate?',market);
assert.match(chocolate.reply,/^I’ve confirmed drink service, but not hot chocolate/);assert.match(chocolate.reply,/Evening Cafe/);
assert.doesNotMatch(chocolate.reply,/Afternoon Cafe/,'A cafe shut at 4pm cannot serve a visit tonight');
console.log('--- hot chocolate\n'+chocolate.reply);
const week=await ask("What's on this week in Wakefield?");
const saturday=await ask('What about Saturday?',week);
assert.match(saturday.reply,/Tileyard North Christmas Market/);
const bands=await ask('Live bands?',saturday);
assert.match(bands.reply,/Tileyard North Christmas Market[^\n]*advertises live music/);
const late=await ask('Anything in the evening?',bands);
// "Anything" drops the music filter, so the market is listed in its own right.
assert.match(late.reply,/Tileyard North Christmas Market[\s\S]*12:00–22:00/);assert.doesNotMatch(late.reply,/music events/);
console.log('--- bands\n'+late.reply);
// A hand-checked venue leads, with its date and limits, without hiding later options.
globalThis.fetch=async u=>{
 if(String(u)===url)return new Response(html);
 if(String(u).includes('places.googleapis.com'))return new Response(JSON.stringify({places:[cafe('2','Evening Cafe',21),{...cafe('3','CoffeeWrite',17),formattedAddress:'4 Marygate, Wakefield WF1 1NX'}]}));
 return new Response('Not found',{status:404});
};
const listed=await ask('Where could we get a hot chocolate?',await ask("I'm heading to Tileyard North Christmas Market today"));
console.log('--- checked venue\n'+listed.reply);
assert.match(listed.reply,/CoffeeWrite[\s\S]*own menu[\s\S]*checked online on 28 November 2026[\s\S]*Evening Cafe/);
assert.match(listed.reply,/haven’t confirmed hot chocolate at the other places/);assert.doesNotMatch(listed.reply,/^I’ve confirmed drink service, but not/);
console.log('Live replay checks passed.');
