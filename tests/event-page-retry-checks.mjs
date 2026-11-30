// The live preview twice failed to load the market page, then loaded it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const NativeDate=Date,now='2026-11-30T11:44:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_API_KEY='fixture';process.env.AW_EVENT_CATALOGUE_ENABLED='false';
const url='https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/';
const html=fs.readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
let failures=0,loads=0,failWith=503;
globalThis.fetch=async u=>{
 if(String(u)!==url)return new Response('Not found',{status:404});
 loads++;
 if(failures>0){failures--;if(failWith==='network')throw new TypeError('fetch failed');return new Response('Busy',{status:failWith});}
 return new Response(html);
};
const {default:handler}=await import('../api/chat.js');let n=0;
async function ask(q,prior){
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'retry-'+ ++n},socket:{},body:{messages,stateToken:prior?.stateToken}},res);
 assert.equal(res.code,200);return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const question="I'm heading to the Tileyard North Christmas Market tonight. Any coffee, and where should I park?";
const closed=/isn’t listed as open on Monday 30 November 2026/;
for(const kind of [503,'network']){
 failWith=kind;failures=1;loads=0;
 assert.match((await ask(question)).reply,closed,'One blip is retried: '+kind);assert.equal(loads,2);
}
failWith=503;failures=2;loads=0;
const down=await ask(question);
assert.match(down.reply,/^I couldn’t load the event page for Tileyard North Christmas Market just now, so I can’t confirm whether it’s open\. Please ask me again in a moment\./);
assert(down.reply.includes(url));assert.doesNotMatch(down.reply,/help with parking or booking/i);assert.equal(loads,2,'Only one retry');
assert.match((await ask('Is it still on?',down)).reply,closed,'The next question still knows the event');
console.log('Event page retry and failure wording verified');
