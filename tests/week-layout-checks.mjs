// The week answer was a wall of repeated dates, and Makers Wonderland went missing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const NativeDate=Date,now='2026-11-30T12:30:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_ENABLED='false';process.env.AW_EVENT_CATALOGUE_ENABLED='false';
const market=readFileSync(new URL('./fixtures/tileyard-christmas-2026.html',import.meta.url),'utf8');
const list=[
 ['pooch','Pooch Passport Challenge','Mon 30 November 2026','Pontefract Castle'],
 ['lunch','Lunchtime Concert','Tue 01 December 2026','Wakefield Cathedral'],
 ['panto','Tinsel: Family Christmas Show','Sat 05 December 2026','Theatre Royal Wakefield'],
 ...Array.from({length:6},(_,i)=>['day'+i,'Dated Thing '+i,`Wed 0${2+(i%4)} December 2026`,'Hall '+i]),
 ...Array.from({length:4},(_,i)=>['run'+i,'Long Run '+i,'Now - Sun 06 December 2026','Gallery '+i]),
 ['makers-wonderland','Makers Wonderland','Now - Wed 23 December 2026','The Art House',['Art','Christmas','Craft','Market']],
];
const listing='<html><body>'+list.map(([slug,title,date,venue,tags])=>`<h3><a href="https://experiencewakefield.co.uk/event/${slug}/">${title}</a></h3><div>Calendar ${date}</div><div>10:00 - 16:00</div><div>Map pin ${venue}</div>${(tags||['Art']).map(t=>`<span>${t}</span>`).join('')}`).join('')+'</body></html>';
globalThis.fetch=async url=>{
 const u=String(url);
 if(u==='https://experiencewakefield.co.uk/whats-on/')return new Response(listing,{status:200});
 if(/tileyard-north-christmas-market/.test(u))return new Response(market,{status:200});
 return new Response('not found',{status:404});
};
const {extractExperienceListingEventCards}=await import('../api/chat.js');
const cards=extractExperienceListingEventCards(listing,'2026-11-30');
assert.deepEqual(cards.find(c=>c.title==='Makers Wonderland').categories,['market']);
assert.deepEqual(cards.find(c=>c.title==='Lunchtime Concert').categories,[]);
const {default:handler}=await import('../api/chat.js');
const messages=[];let previous,i=0;
async function ask(content){
 messages.push({role:'user',content});
 const res={setHeader(){},status(n){this.code=n;return this;},json(b){this.body=b;return this;}};
 await handler({method:'POST',headers:{'x-forwarded-for':'week-'+(i++)},socket:{},body:{messages:[...messages],stateToken:previous?.stateToken}},res);
 assert.equal(res.code,200);previous=res.body;messages.push({role:'assistant',content:res.body.reply});
 console.log('\n> '+content+'\n'+res.body.reply);return res.body;
}
const week=await ask('What is happening in Wakefield this week?');
const at=text=>week.reply.indexOf(text);
assert(at('Today')>=0&&at('Today')<at('Pooch Passport Challenge'),'Today comes first');
assert(at('Pooch Passport Challenge')<at('Markets this week'),'Markets follow today');
assert(at('Makers Wonderland')>at('Markets')&&at('Makers Wonderland')<at('Also coming up'));
assert(at('Tileyard North Christmas Market')>at('Markets')&&at('Tileyard North Christmas Market')<at('Also coming up'));
assert.doesNotMatch(week.reply,/evening out/);
assert.match(week.reply,/Thursday 3 December 2026 16:00–22:00/);
const count=text=>(text.match(/\[Event details\]/g)||[]).length;
assert.match(week.reply,/say “show me the rest”/);
const rest=await ask('Show me the rest');
assert(count(rest.reply)>count(week.reply));assert.doesNotMatch(rest.reply,/show me the rest|General AI/);
const today=await ask('Anything happening in Wakefield today?');
assert.match(today.reply,/Pooch Passport Challenge/);assert.match(today.reply,/Also running at the moment[\s\S]*Makers Wonderland/);
// Consecutive daily sessions become one range.
const {formatWeekCards,eventWeekWindow}=await import('../lib/event-week-window.js');
const days=['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04'];
const daily=formatWeekCards([{title:'Daily Trail',venue:'Museum',startDate:days[0],endDate:days.at(-1),occurrenceDates:days,sessionTimes:days.map(date=>({date,start:'10:00',end:'16:00'})),sourceUrl:'https://experiencewakefield.co.uk/event/daily/'}],eventWeekWindow('this week'));
assert.match(daily,/Daily from Monday 30 November 2026 to Friday 4 December 2026 10:00–16:00/);
console.log('Week layout verified');
