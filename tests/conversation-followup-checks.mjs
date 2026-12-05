// Whole conversations that broke in stress testing on 30 November.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const NativeDate=Date,now='2026-12-05T11:00:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_API_KEY='fixture';process.env.AW_EVENT_CATALOGUE_ENABLED='false';
const market=readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
const list=[['panto','Tinsel: Family Christmas Show','Sat 05 December 2026','Theatre Royal Wakefield'],['makers-wonderland','Makers Wonderland','Now - Wed 23 December 2026','The Art House','Market']];
const listing='<html><body>'+list.map(([s,t,d,v,tag='Art'])=>`<h3><a href="https://experiencewakefield.co.uk/event/${s}/">${t}</a></h3><div>Calendar ${d}</div><div>10:00 - 16:00</div><div>Map pin ${v}</div><span>${tag}</span>`).join('')+'</body></html>';
const cafe={id:'1',displayName:{text:'Evening Cafe'},businessStatus:'OPERATIONAL',formattedAddress:'1 Westgate, Wakefield WF1 1AA',location:{latitude:53.68,longitude:-1.49},servesCoffee:true,servesDinner:true,googleMapsUri:'https://maps.google.com/?cid=1',
 currentOpeningHours:{openNow:true,periods:Array.from({length:8},(_,i)=>{const date={year:2026,month:12,day:5+i},day=(6+i)%7;return {open:{day,hour:8,minute:0,date},close:{day,hour:22,minute:0,date}};})}};
globalThis.fetch=async u=>{
 u=String(u);
 if(u.includes('places.googleapis.com'))return new Response(JSON.stringify({places:[cafe]}));
 if(u==='https://experiencewakefield.co.uk/whats-on/')return new Response(listing);
 if(u.includes('tileyard-north-christmas-market'))return new Response(market);
 const found=list.find(x=>u.includes('/event/'+x[0]+'/'));
 if(found)return new Response(`<h1>${found[1]}</h1><p>${found[2]} 10:00 - 16:00 ${found[3]}</p><h2>About</h2><p>A local event.</p>`);
 return new Response('not found',{status:404});
};
const {default:handler}=await import('../api/chat.js');let n=0;
async function ask(q,prior){
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'follow-'+ ++n},socket:{},body:{messages,stateToken:prior?.stateToken}},res);
 assert.equal(res.code,200,q);console.log('> '+q+'\n'+res.body.reply+'\n');
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
// A shortened market name, then times, price and another day.
let a=await ask('Is the Tileyard market on today?');
assert.match(a.reply,/^Yes, Tileyard North Christmas Market is listed for today/);
a=await ask('What about Thursday?',a);
assert.match(a.reply,/Thursday 10 December 2026, 16:00–22:00/);
a=await ask('What time does it close?',a);
assert.match(a.reply,/listed until 22:00 on Thursday 10 December 2026/);
a=await ask('How much is it to get in?',a);
assert.match(a.reply,/^Tileyard North Christmas Market is listed as free to enter\./);assert.doesNotMatch(a.reply,/Browse more than/);
a=await ask('Where can I park?',a);assert.match(a.reply,/Tileyard North car park/);
// A weekday asked inside a week means that day, not every date.
let w=await ask("What's on this week in Wakefield?");
w=await ask('Tell me about the Christmas market',w);
assert.match(w.reply,/^Tileyard North Christmas Market runs on/);
const monday=await ask('What about Monday?',w);
assert.match(monday.reply,/isn’t listed as open on Monday 7 December 2026/);assert.doesNotMatch(monday.reply,/26 November/);
const other=await ask('Anything else on Monday?',monday);
assert.doesNotMatch(other.reply,/Tileyard North Christmas Market (?:runs|isn’t)/);assert.match(other.reply,/Makers Wonderland/);
// Narrowing by town, venue, markets and price.
const weekend=await ask('Any markets this weekend?');
assert.match(weekend.reply,/^This weekend is/);assert.doesNotMatch(weekend.reply,/Tinsel/);
assert.match((await ask('Which one has food?',weekend)).reply,/^I cannot verify that extra requirement/);
assert.match((await ask("What's on in Castleford this weekend?")).reply,/^I couldn’t find a listing that names Castleford/);
const theatre=await ask("What's on at Theatre Royal this week?");
assert.match(theatre.reply,/Tinsel/);assert.doesNotMatch(theatre.reply,/Makers Wonderland/);
const music=await ask('Any gigs tonight?');
assert.match((await ask('Anything for free this week?',music)).reply,/Tileyard North Christmas Market/);
// Parking somewhere else leaves the chosen event behind.
const cathedral=await ask('Where do I park for the cathedral?',a);
assert.match(cathedral.reply,/^I haven’t checked parking for the cathedral/);
// Suggested stops never invent a closing time.
assert.match((await ask("I'm heading to Tileyard North Christmas Market today")).reply,/Evening Cafe[\s\S]*listed open until 10pm/);
// After closing time on Sunday there is nothing left to plan for today.
const Fixed=globalThis.Date,late='2026-12-06T21:00:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[late]));}static now(){return NativeDate.parse(late);}};
const night=await ask("I'm heading to Tileyard North Christmas Market tonight, any coffee and where do I park?");
assert.match(night.reply,/^Tileyard North Christmas Market has finished for today\. The next listed opening is Thursday 10 December 2026/);
assert.doesNotMatch((await ask('Anything happening in Wakefield today?')).reply,/Tileyard North Christmas Market/);
const undated=await ask('Tileyard Christmas market parking and hot chocolate');
assert.match(undated.reply,/Thursday 10 December 2026/);assert.doesNotMatch(undated.reply,/has finished/);
globalThis.Date=Fixed;
console.log('Conversation follow-ups verified');
