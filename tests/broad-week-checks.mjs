// "Tonight" followed by "this week" returned a single evening show.
import assert from 'node:assert/strict';
const NativeDate=Date,now='2026-11-30T11:53:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
const {selectWeekCards,eventWeekWindow}=await import('../lib/event-week-window.js');
const window=eventWeekWindow('this week');
const card=(title,venue,startDate,endDate,extra={})=>({title,venue,startDate,endDate,sourceUrl:'https://experiencewakefield.co.uk/event/'+title.toLowerCase().replace(/\W+/g,'-')+'/',...extra});
const runs=['Ghost Walk','Art Workshops','Panto','Santa Workshop'].map((t,i)=>card(t,'Venue '+i,'2026-11-01','2026-12-0'+(7+i%2),{occurrenceDates:['2026-12-03']}));
const market=card('Tileyard North Christmas Market','Tileyard North','2026-11-26','2026-12-20',{occurrenceDates:['2026-12-03','2026-12-04']});
const days=Array.from({length:14},(_,i)=>card('Show '+i,'Hall '+i,'2026-12-0'+(1+i%6),'2026-12-0'+(1+i%6)));
const cards=[...days,...runs,market];
const titles=list=>list.map(c=>c.title);
assert(!titles(selectWeekCards(cards,window)).includes(market.title),'The cap can drop the market');
const asked=selectWeekCards(cards,window,new Date(),c=>/market/i.test(c.title));
assert(titles(asked).includes(market.title),'Asking for markets keeps it');assert.equal(asked.length,10);
console.log('Broad week selection verified');
