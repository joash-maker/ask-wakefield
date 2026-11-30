// "Anything happening today?" showed one Nostell event while longer runs were hidden.
import assert from 'node:assert/strict';
const NativeDate=Date,now='2026-11-30T12:14:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_ENABLED='false';process.env.AW_EVENT_CATALOGUE_ENABLED='false';
const {selectWeekCards}=await import('../lib/event-week-window.js');
const day={kind:'day',start:'2026-11-30',end:'2026-11-30',from:'2026-11-30',today:'2026-11-30'};
const runs=Array.from({length:8},(_,i)=>({title:'Run '+i,venue:'Venue '+i,startDate:'2026-11-07',endDate:'2026-12-23',sourceUrl:'https://experiencewakefield.co.uk/event/run-'+i+'/'}));
assert.equal(selectWeekCards(runs,day).length,6);
assert.equal(selectWeekCards(runs,{...day,kind:'this-week',end:'2026-12-06'}).length,3,'Week lists are unchanged');
const records=[['Pooch Passport Challenge','Mon 30 November 2026'],['Makers Wonderland','Sat 07 November 2026 - Wed 23 December 2026'],['Weekend Jazz Night','Fri 27 November 2026 - Tue 01 December 2026']];
const listing='<html><body>'+records.map(([title,date],i)=>`<h3><a href="https://experiencewakefield.co.uk/event/day-${i}/">${title}</a></h3><p>Calendar ${date}</p><p>Clock 10:00 - 16:00</p><p>Map pin The Art House</p>`).join('')+'</body></html>';
globalThis.fetch=async url=>{
 const detail=String(url).match(/\/event\/day-(\d+)\//);
 if(detail){const [title,date]=records[Number(detail[1])];return new Response(`<h1>${title}</h1><p>${date} 10:00 - 16:00 The Art House</p><h2>About</h2><p>A local event.</p>`,{status:200});}
 const found=String(url)==='https://experiencewakefield.co.uk/whats-on/';
 return new Response(found?listing:'not found',{status:found?200:404});
};
const {default:handler}=await import('../api/chat.js');
const res={setHeader(){},status(n){this.code=n;return this;},json(b){this.body=b;return this;}};
await handler({method:'POST',headers:{'x-forwarded-for':'running-1'},socket:{},body:{messages:[{role:'user',content:'Anything happening in Wakefield today?'}]}},res);
const {reply,sources}=res.body;console.log(reply);
assert.match(reply,/Pooch Passport Challenge/);
assert.match(reply,/Also running at the moment\nI haven’t confirmed today’s opening for these, so check before you go\.\n\nMakers Wonderland\nThe Art House · until Wednesday 23 December 2026/);
assert(reply.indexOf('Pooch Passport')<reply.indexOf('Also running'));
assert.doesNotMatch(reply,/Weekend Jazz Night/,'A short range is not treated as running today');
assert(sources.some(s=>s.url.endsWith('/event/day-1/')));
const spread=['Castle','Castle','Castle','Castle','Museum','Mine','Gallery','Library','Art House'].map((venue,i)=>({title:'Spread '+i,venue,startDate:'2026-11-07',endDate:'2026-12-'+(10+i),sourceUrl:'https://experiencewakefield.co.uk/event/spread-'+i+'/'}));
assert.equal(new Set(selectWeekCards(spread,day).map(c=>c.venue)).size,6,'Six running places come from six venues');
// The follow-up that fell to the general AI answer.
process.env.AI_OPEN_CHAT_ENABLED='true';
const {checkOpenReply,obviouslyLocal}=await import('../lib/chat/openChat.ts');
const question='No, just checking if there was any live events happening';
assert(obviouslyLocal(question));
assert.equal(checkOpenReply("I can't check what's on live right now, so I'd recommend checking directly with venues."),'cannot-check');
assert.equal(checkOpenReply('I cannot check the weather here, so take a coat.'),null);
const follow={setHeader(){},status(n){this.code=n;return this;},json(b){this.body=b;return this;}};
await handler({method:'POST',headers:{'x-forwarded-for':'running-2'},socket:{},body:{messages:[{role:'user',content:'Anything happening in Wakefield today?'},{role:'assistant',content:reply},{role:'user',content:question}],stateToken:res.body.stateToken}},follow);
console.log(follow.body.reply);
assert.match(follow.body.reply,/^I haven’t found a live performance listed for Monday 30 November 2026 in the listings I checked\./);
assert.doesNotMatch(follow.body.reply,/General AI answer|Pooch Passport|Makers Wonderland/);
console.log('Day answers list longer runs with a warning');
