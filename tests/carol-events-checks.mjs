import assert from 'node:assert/strict';
const RealDate=Date, now='2026-12-10T12:00:00Z';
globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return +new RealDate(now);}};
process.env.VERCEL_ENV='preview';
process.env.STATE_SIGNING_SECRET='carol-journey-test';
const cathedral='https://www.wakefieldcathedral.org.uk/whats-happening/events/';
const consort='https://www.stpetersconsort.co.uk/';
const trinity='https://www.achurchnearyou.com/church/10848/service-and-events/events/1386364/';
const south='https://www.achurchnearyou.com/church/18148/news/186910/christmas-services/';
const event={'@type':'Event',name:'Trinity Church Carol Service Sunday 13th December 2026',startDate:'2026-12-13T18:00:00Z',endDate:'2026-12-13T19:30:00Z',location:{name:'TrinityChurch',address:{postalCode:'WF5 9DW'}}};
const southHtml='<meta name="description" content="Christmas Services 2026"><div class="content"><p><b>CAROL SERVICE</b></p><p>Sunday 20th December - 6pm</p><p>Carols and mince pies.</p></div>';
const listing=(title,day,hours)=>`<article class="item-container"><div class="info-container"><h4>${title}</h4><ul class="event-details"><li>${day}</li><li>${hours}</li></ul></div></article>`;
const cathedralHtml=[
 listing('Yorkshire Philharmonic Choir - On Christmas Night','Saturday 12 Dec 2026','19:00 – 21:00'),
 listing('Advent Carol Service','Sunday 29 Nov 2026','15:00 – 16:00'),
 listing('Civic Carol Service','Wednesday 16 Dec 2026','19:00 – 21:00'),
 listing('Carols by Candlelight','Friday 18 Dec 2026','19:00 – 21:30'),
 listing('Christmas Eve: Lessons and Carols','Thursday 24 Dec 2026','16:00 – 17:00'),
 listing('Carols Singing (Cancelled)','Sunday 20 Dec 2026','14:00 – 15:00'),
 listing('ABBA Christmas','Saturday 19 Dec 2026','18:15 – 21:45'),
].join('');
const consortHtml='<div class="dmRespCol"><h2>Christmas Concert</h2><p>Britten · Carols · Seasonal Favourites</p><p>Horbury Church, Horbury, Wakefield</p><p>19th December 2026 - 19:30 - Tickets £12</p></div>';
globalThis.fetch=async input=>{
 const url=String(input);
 if(url.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
 if(url===cathedral)return new Response(cathedralHtml);
 if(url===cathedral+'event-highlights/')return new Response('<section class="flexible-content"><h3>Yorkshire Philharmonic Choir - On Christmas Night</h3><p>Saturday 12th December</p><p>Traditional carols in the programme.</p></section>');
 if(url===consort)return new Response(consortHtml);
 if(url===trinity)return new Response('<script type="application/ld+json">'+JSON.stringify(event)+'</script>');
 if(url===south)return new Response(southHtml);
 return new Response('',{status:404});
};
const {default:api}=await import('../api/chat.js');
let turn=0;
async function ask(q,prev){
 const messages=[...(prev?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await api({method:'POST',headers:{'x-forwarded-for':'carols-'+ ++turn},body:{messages,stateToken:prev?.stateToken??null}},res);
 assert.equal(res.code,200);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const broad=await ask('Where can I go for a Carol service or hear carols sung?');
assert.equal(broad.state.topic,'events');
assert.match(broad.reply,/Civic Carol Service[\s\S]*19:00/);
assert.match(broad.reply,/Horbury Church[\s\S]*19:30/);
assert.doesNotMatch(broad.reply,/couldn’t match|Wakefield Council|Advent Carol Service|Cancelled|ABBA|next seven days/);
assert.ok(broad.sources.some(x=>x.url===cathedral));
assert.ok(broad.sources.some(x=>x.url===consort));
const weekend=await ask('Any carol concerts at Wakefield Cathedral this weekend?');
assert.match(weekend.reply,/Yorkshire Philharmonic Choir[\s\S]*event-highlights/);
assert.doesNotMatch(weekend.reply,/Horbury Church|19 December/);
const ossett=await ask('What about Ossett?',broad);
assert.match(ossett.reply,/Trinity Church Carol Service[\s\S]*13 December 2026[\s\S]*18:00/);
assert.match(ossett.reply,/Christ Church South Ossett Carol Service[\s\S]*20 December 2026[\s\S]*18:00/);
assert.doesNotMatch(ossett.reply,/14 December|Wakefield Cathedral|Horbury Church|free entry/i);
assert.ok(ossett.sources.some(x=>x.url===trinity));
assert.ok(ossett.sources.some(x=>x.url===south));
const ossettSunday=await ask('Any carol services in Ossett this weekend?');
assert.match(ossettSunday.reply,/Trinity Church Carol Service/);
assert.doesNotMatch(ossettSunday.reply,/Christ Church South Ossett/);
const horbury=await ask('What about Horbury?',broad);
assert.match(horbury.reply,/Horbury Church/);
assert.doesNotMatch(horbury.reply,/Civic Carol Service/);
const eve=await ask('Carols on Christmas Eve at Wakefield Cathedral?');
assert.match(eve.reply,/24 December 2026[\s\S]*Lessons and Carols/);
assert.doesNotMatch(eve.reply,/18 December|Horbury/);
const no=await ask('Any carol services in Pontefract this weekend?');
assert.match(no.reply,/couldn’t verify any matching carol services or concerts in Pontefract/);
assert.doesNotMatch(no.reply,/Wakefield Council|Horbury Church/);
const {selectCarolCards,formatWeekCards}=await import('../lib/event-week-window.js');
const win={kind:'seasonal',start:'2026-12-10',from:'2026-12-10',end:'2026-12-31',today:'2026-12-10'};
const card=(title,date)=>({title,venue:'Wakefield test venue',startDate:date,endDate:date,sourceUrl:'https://example.org/'+encodeURIComponent(title)});
const earlyConcert=card('Big Band Concert','2026-12-11');
const lateCarol=card('Carol Service','2026-12-22');
const earlyCarol=card('Carols in Horbury','2026-12-19');
const out=formatWeekCards([lateCarol,earlyConcert,earlyCarol],win,{carols:true});
assert.match(out,/Carols in Horbury[\s\S]*Carol Service[\s\S]*Other concerts that include carols[\s\S]*Big Band Concert/);
assert.match(formatWeekCards([lateCarol,earlyConcert,earlyCarol],win,{carols:true,limit:2}),/Carols in Horbury[\s\S]*Carol Service/);
assert.doesNotMatch(formatWeekCards([lateCarol,earlyConcert,earlyCarol],win,{carols:true,limit:2}),/Big Band Concert/);
const full=Array.from({length:10},(_,i)=>card('Carol Service '+i,'2026-12-'+(13+i)));
assert.equal(selectCarolCards([earlyConcert,...full],win).length,10);
assert.ok(selectCarolCards([earlyConcert,...full],win).every(e=>e.title.includes('Carol Service')));
const bins=await ask('When are bins collected and how do I report a missed bin?');
assert.match(bins.reply,/bincollections[\s\S]*report-a-missed-bin/);
console.log('Carol services, concerts, date and town follow-ups, strict filters and independent council signposting pass.');
