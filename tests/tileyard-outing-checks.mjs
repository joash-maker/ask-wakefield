import assert from 'node:assert/strict';
import fs from 'node:fs';
const NativeDate=Date,now='2026-11-28T13:45:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_ENABLED='false';process.env.AW_EVENT_CATALOGUE_ENABLED='false';
const url='https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/';
const html=fs.readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
globalThis.fetch=async u=>String(u)===url?new Response(html):new Response('Not found',{status:404});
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
