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
const southHtml='<meta name="description" content="Christmas Services 2026"><div class="content"><p><b>CAROL SERVICE</b></p><p>Sunday 20th December - 6pm</p><p>Carols and mince pies.</p><p>CHRISTINGLE</p><p>Thursday 24th December - 4pm</p><p>A family-friendly celebration.</p></div>';
const listing=(title,day,hours)=>`<article class="item-container"><div class="info-container"><h4>${title}</h4><ul class="event-details"><li>${day}</li><li>${hours}</li></ul></div></article>`;
const cathedralHtml=[
 listing('Yorkshire Philharmonic Choir - On Christmas Night','Saturday 12 Dec 2026','19:00 – 21:00'),
 listing('Advent Carol Service','Sunday 29 Nov 2026','15:00 – 16:00'),
 listing('Civic Carol Service','Wednesday 16 Dec 2026','19:00 – 21:00'),
 listing('Carols by Candlelight','Friday 18 Dec 2026','19:00 – 21:30'),
 listing('Christmas Eve: Lessons and Carols','Thursday 24 Dec 2026','16:00 – 17:00'),
 listing('Carols Singing (Cancelled)','Sunday 20 Dec 2026','14:00 – 15:00'),
 listing('ABBA Christmas','Saturday 19 Dec 2026','18:15 – 21:45'),
 listing('Nativity Family Fun workshop','Tuesday 22 Dec 2026','11:00 – 14:00'),
 listing('Carols by Candlelight','Tuesday 22 Dec 2026','19:00 – 21:30'),
].join('');
const consortHtml='<div class="dmRespCol"><h2>Christmas Concert</h2><p>Britten · Carols · Seasonal Favourites</p><p>Horbury Church, Horbury, Wakefield</p><p>19th December 2026 - 19:30 - Tickets £12</p></div>';
const parish=(id,path)=>'https://www.achurchnearyou.com/church/'+id+'/service-and-events/'+path;
const structured=(data)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const service=(name,startDate,endDate,postalCode)=>({'@type':'Event',name,startDate,endDate,location:{address:{postalCode}}});
const lupsetChristingle=parish(18189,'events/1381620/');
const lupsetMass=parish(18189,'events/1381646/');
const knottingley=parish(18170,'');
const stJohn=parish(7365,'events/892256/');
const fixtures=new Map([
 [lupsetChristingle,service('Christingle','2026-12-13T16:00:00Z','2026-12-13T17:00:00Z','WF2 8AA')],
 [lupsetMass,service('Midnight Mass','2026-12-24T23:30:00Z','2026-12-25T00:30:00Z','WF2 8AA')],
 [stJohn,service('Christmas Eve Midnight Communion','2026-12-24T23:00:00Z','2026-12-24T23:59:00Z','WF1 2QU')],
 [knottingley,{'@type':'Church',events:[
  service('Christingle and Crib Service','2026-12-24T16:00:00Z','2026-12-24T17:00:00Z','WF11 9AN'),
  service('Christingle in another town','2026-12-24T10:00:00Z','2026-12-24T11:00:00Z','LS1 1AA'),
 ]}],
]);
globalThis.fetch=async input=>{
 const url=String(input);
 if(url.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
 if(url===cathedral)return new Response(cathedralHtml);
 if(url===cathedral+'event-highlights/')return new Response('<section class="flexible-content"><h3>Yorkshire Philharmonic Choir - On Christmas Night</h3><p>Saturday 12th December</p><p>Traditional carols in the programme.</p></section>');
 if(url===consort)return new Response(consortHtml);
 if(url===trinity)return new Response('<script type="application/ld+json">'+JSON.stringify(event)+'</script>');
 if(url===south)return new Response(southHtml);
 if(fixtures.has(url))return new Response(structured(fixtures.get(url)));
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
const christmas=await ask("What's on at Wakefield Cathedral this Christmas?");
assert.match(christmas.reply,/Civic Carol Service[\s\S]*16 December 2026/);
assert.match(christmas.reply,/Lessons and Carols[\s\S]*24 December 2026/);
assert.match(christmas.reply,/Nativity Family Fun workshop[\s\S]*22 December 2026/);
assert.doesNotMatch(christmas.reply,/This week runs|Horbury|Advent Carol Service/);
const mass=await ask('Midnight mass in Wakefield on Christmas Eve?');
assert.match(mass.reply,/St John’s Church, Wakefield[\s\S]*23:00/);
assert.match(mass.reply,/St George’s, Lupset[\s\S]*23:30/);
assert.doesNotMatch(mass.reply,/Wakefield Council|South Ossett|25 December/);
assert.ok(mass.sources.some(x=>x.url===lupsetMass));
const christingle=await ask('Any Christingle services near Pontefract?');
assert.match(christingle.reply,/Knottingley[\s\S]*24 December 2026[\s\S]*16:00/);
assert.doesNotMatch(christingle.reply,/Lupset|Ossett|another town/);
const tight=await ask('Any Christingle services in Pontefract?');
assert.match(tight.reply,/couldn’t verify any Christingle services in Pontefract/);
assert.doesNotMatch(tight.reply,/Knottingley|Wakefield Council/);
const parishEve=await ask('Christingle on Christmas Eve in Ossett?');
assert.match(parishEve.reply,/South Ossett[\s\S]*24 December 2026[\s\S]*16:00/);
assert.doesNotMatch(parishEve.reply,/Carol Service|18:00/);
const tooLate=await ask('Midnight Mass on Christmas Day?');
assert.match(tooLate.reply,/couldn’t verify/);
assert.doesNotMatch(tooLate.reply,/Lupset|23:30/);
console.log('Carol services, concerts, date and town follow-ups, strict filters and independent council signposting pass.');
const {readCityVenues}=await import('../lib/events/city-venues.js');
const christmasEve={kind:'day',start:'2026-12-24',from:'2026-12-24',end:'2026-12-24',today:'2026-12-10'};
const down=()=>{throw new DOMException('Timeout','TimeoutError');};
const backup=await readCityVenues(christmasEve,{sourceIds:['lupset-midnight','south-ossett-carols'],read:down});
assert.equal(backup.partial,true);
assert.equal(backup.events.length,2);
assert.equal(backup.events.find(e=>e.sourceId==='lupset-midnight').startTime,'23:30');
assert.ok(backup.events.every(e=>e.parser==='reviewed-christmas-service'));
const empty=await readCityVenues(christmasEve,{sourceIds:['lupset-midnight'],read:async()=>'<html>No published services</html>'});
assert.deepEqual(empty.events,[]);
const cancelled=await readCityVenues(christmasEve,{sourceIds:['lupset-midnight'],read:async()=>structured({...fixtures.get(lupsetMass),eventStatus:'https://schema.org/EventCancelled'})});
assert.equal(cancelled.events[0].status,'cancelled');
assert.notEqual(cancelled.events[0].parser,'reviewed-christmas-service');
const missing=await readCityVenues(christmasEve,{sourceIds:['lupset-midnight'],read:async()=>{throw new Error('Source returned HTTP 404');}});
assert.deepEqual(missing.events,[]);
const oldBackup=await readCityVenues({...christmasEve,start:'2027-12-24',end:'2027-12-24',from:'2027-12-24'}, {sourceIds:['lupset-midnight'],now:new Date('2027-12-10T12:00:00Z'),read:down});
assert.deepEqual(oldBackup.events,[]);
const cachedCathedral=await readCityVenues({...christmasEve,start:"2026-12-10",from:"2026-12-10"},{
 sourceIds:["cathedral"],reviewedSeasonalCathedral:true,read:down
});
assert.ok(cachedCathedral.events.some(e=>e.title==="Civic Carol Service"));
assert.ok(cachedCathedral.events.some(e=>e.startDate==="2026-12-22"));
const ordinaryCathedral=await readCityVenues(christmasEve,{sourceIds:["cathedral"],read:down});
assert.deepEqual(ordinaryCathedral.events,[]);
