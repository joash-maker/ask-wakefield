// Monday 30 November 2026: the market only opens Thursday to Sunday.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const NativeDate=Date;let now='2026-11-30T11:15:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_API_KEY='fixture';process.env.AW_EVENT_CATALOGUE_ENABLED='false';
process.env.AI_OPEN_CHAT_ENABLED='true';
const url='https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/';
const html=fs.readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
let routed=0;
globalThis.fetch=async(u,o)=>{
 if(String(u)===url)return new Response(html);
 // Only open-chat routing counts. Menu and planning calls are separate.
 if(String(o?.body||'').includes('Decide which of these the latest message is'))routed++;
 return new Response('Not found',{status:404});
};
const {default:handler}=await import('../api/chat.js');let n=0;
async function ask(q,prior){
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'closed-'+ ++n},socket:{},body:{messages,stateToken:prior?.stateToken}},res);
 assert.equal(res.code,200);return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const question="If I'm heading to the Tileyard North Christmas Market tonight, would there be any coffee shops open, and what's the best place for parking?";
const closed=/isn’t listed as open on Monday 30 November 2026\. The next listed opening is Thursday 3 December 2026, 16:00–22:00\./;
const first=await ask(question);
assert.match(first.reply,closed);
assert.doesNotMatch(first.reply,/car park|Coffee and hot drinks|here’s how I’d plan/i,'No visit plan for a closed day');
for(const q of ['Is it still on?','Has it been cancelled?','Is the market open tonight?']){
 const a=await ask(q,first);assert.match(a.reply,closed,q);assert.doesNotMatch(a.reply,/cannot browse|General AI answer/i,q);
}
for(const q of ['Yes please','Would you like parking and coffee ideas for Thursday 3 December 2026?','Parking and coffee on Thursday?']){
 const a=await ask(q,first);
 assert.match(a.reply,/16:00–22:00 on Thursday 3 December 2026/,q);assert.match(a.reply,/Tileyard North car park/,q);assert.match(a.reply,/Coffee and hot drinks/,q);
 const b=await ask('Is it still on?',a);
 assert.match(b.reply,/^Yes, Tileyard North Christmas Market is listed for Thursday 3 December 2026, 16:00–22:00\. I can’t confirm last-minute changes/,q);
}
// "Tonight" must not narrow a later question about the whole week.
assert.equal(first.state.timeWindow?.label,'evening');
const planned=await ask('Yes please',first);
for(const from of [first,planned]){
 const week=await ask('Any other markets or events happening in and around Wakefield today and this week?',from);
 assert.equal(week.state.timeWindow,null);assert.equal(week.state.selectedName,null);
 assert.match(week.reply,/This week runs from Monday 30 November 2026/);assert.match(week.reply,/Tileyard North Christmas Market/);
}
now='2026-12-03T11:30:00Z';
const open=await ask('Is the Tileyard North Christmas Market still on?');
assert.match(open.reply,/^Yes, .+ is listed for today, Thursday 3 December 2026, 16:00–22:00\./);
now='2026-12-03T22:30:00Z';
assert.match((await ask('Is the Tileyard North Christmas Market on tonight?')).reply,/was listed until 22:00 today, so it has finished/);
const {asksStillOn}=await import('../lib/chat/openChat.ts');
for(const q of ['Is it still on?','Is that still happening tonight?','Has the market been cancelled?'])assert(asksStillOn(q),q);
for(const q of ['Is that on Northgate?','Is it open to dogs?','Is this on the bus route?'])assert(!asksStillOn(q),q);
assert.equal(routed,0,'These questions never go to the open AI answer');
console.log('Closed-day and still-on answers verified');
