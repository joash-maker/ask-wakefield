import assert from 'node:assert/strict';
import {getSource} from '../lib/events/sources.js';
import {parseEventPage,parseListingStructured} from '../lib/events/parser.js';
import {readCityVenues,mergeCityVenueEvidence} from '../lib/events/city-venues.js';
import {buildCatalogue} from '../lib/events/catalogue.js';
import {selectWeekCards,confirmedDayCards} from '../lib/event-week-window.js';

const now=new Date('2026-12-08T16:00:00Z');
const day={from:'2026-12-12',start:'2026-12-12',end:'2026-12-12',kind:'day'};
const theatre=getSource('theatre'),hepworth=getSource('hepworth'),rutland=getSource('rutland-mills');
const show='https://www.theatreroyalwakefield.co.uk/events/story';
const theatreListing=`<a class="c-media--event" href="${show}"><time itemprop="startDate" datetime="2026-12-10T14:30:00Z"></time><time itemprop="endDate" datetime="2026-12-17T19:00:00Z"></time></a><a class="c-media--event" href="/events/next-week"><time itemprop="startDate" datetime="2026-12-17T19:00Z"></time></a>`;
const perf=(date,time,status='Buy tickets')=>`<a class="c-instance" data-date="${date}"><time class="c-instance__time">${time}</time><span class="c-instance__action">${status}</span></a>`;
const theatreDetail=`<header><h1>Theatre Royal Wakefield</h1></header><meta property="og:description" content="A show for families"><h1 class="c-event-header__title">Winter Story</h1><dl class="c-event-header__meta"><dt>Location:</dt><dd>Matcham Auditorium</dd></dl><section id="dates-and-times">${perf('12-12-2026','2:30pm')}${perf('12-12-2026','7:00pm')}${perf('12-12-2026','10:00am','Sold out')}${perf('12-12-2026','11:00am','Cancelled')}${perf('17-12-2026','7:00pm')}</section>`;
const hp='<a class="c-block-item" href="/whats-on/exhibit/"><h3 class="c-block-item__heading">Winter Art</h3><p class="c-block-item__date">21 November 2026 – 25 April 2027, free for residents</p></a><a class="c-block-item" href="/whats-on/unknown/"><h3 class="c-block-item__heading">Unscheduled Workshop</h3><p class="c-block-item__date">Selected dates in December</p></a>';
const rm='<article class="events-card"><div class="events-card-meta"><strong>£15</strong></div><div class="events-card-copy"><h3>Craft Fair</h3><time datetime="2026-12-12T12:00:00Z">Saturday, 12 December 2026 · 12:00–17:00</time><p>A family-friendly fair</p></div></article><article class="events-card"><h3>Tileyard North Christmas Markets</h3><time datetime="2026-11-27T12:00:00Z">Friday, 27 November 2026, 12:00 — Thursday, 24 December 2026, 17:00</time></article>';
const tr=parseEventPage(theatreDetail,theatre,show,now.toISOString());
assert.deepEqual(tr.map(e=>e.startTime),['14:30','19:00','10:00','11:00','19:00']);
assert(tr.every(e=>e.title==='Winter Story'&&e.familyVerified));
assert.equal(new Set(tr.map(e=>e.id)).size,5);
assert.equal(tr[2].availability,'sold-out');
assert.equal(tr[3].status,'cancelled');
const data={runs:[{sourceId:'theatre',id:'run',startedAt:now.toISOString(),status:'complete'}],events:tr.map(event=>({runId:'run',event})),reviews:[]};
assert.equal(buildCatalogue(data,{now}).filter(e=>e.visible&&e.startDate===day.start&&e.availability!=='sold-out').length,2);
assert.equal(parseListingStructured(hp,hepworth,now.toISOString()).length,1);
assert.equal(parseListingStructured(hp,hepworth,now.toISOString())[0].priceStatus,'conditional');
assert.equal(parseListingStructured(rm,rutland,now.toISOString())[1].occurrenceDates,undefined);
const read=async url=>{
 if(url===theatre.url)return theatreListing;
 if(url===show)return theatreDetail;
 if(url===hepworth.url)throw Error('timeout');
 if(url===rutland.url)return rm;
 throw Error('A performance outside the selected window must not be requested: '+url);
};
const batch=await readCityVenues(day,{read,now});
assert(batch.partial);
assert.deepEqual(batch.sources.map(s=>[s.id,s.count,s.partial]),[['hepworth',0,true],['theatre',4,false],['rutland-mills',2,false]]);
const market={...batch.events.find(e=>e.title.includes('Markets')),title:'Tileyard North Christmas Market',sourceUrl:'https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/',occurrenceDates:[day.start]};
const city=mergeCityVenueEvidence(batch.events,[market,{...tr[0],sourceUrl:'https://experiencewakefield.co.uk/event/winter-story/',startDate:'2026-12-10',endDate:'2026-12-17'}]);
assert.equal(city.filter(x=>/Christmas Markets?/.test(x.title)).length,1);
assert(!city.some(x=>x.sourceUrl.includes('winter-story')));
const selected=confirmedDayCards(selectWeekCards(city,day,now),day);
assert.deepEqual(selected.filter(e=>e.title==='Winter Story').map(e=>e.startTime),['14:30','19:00']);
assert(selected.some(e=>e.title==='Craft Fair'));
assert(!selected.some(e=>e.startDate==='2026-12-17'));
console.log('City venue checks passed: source failure isolation, exact performances, pricing, date safety and overlap.');

const conflicting={...batch.events.find(e=>e.title==='Craft Fair'),startTime:'13:00',endTime:'18:00',sourceUrl:'https://experiencewakefield.co.uk/event/craft-fair/'};
const merged=mergeCityVenueEvidence(batch.events,[conflicting]);
const fair=merged.filter(e=>e.title==='Craft Fair');
assert.equal(fair.length,1);
assert.equal(fair[0].startTime,null);
assert.equal(fair[0].timeConflict,true);

const {formatWeekCards}=await import('../lib/event-week-window.js');
const reply=formatWeekCards(selected,day);
assert.equal(reply.match(/Winter Story/g)?.length,1);
assert.match(reply,/14:30 or 19:00/);
assert.doesNotMatch(reply,/10:00|11:00|17 December/);

process.env.VERCEL_ENV='preview';process.env.VERCEL_GIT_COMMIT_REF='preview/lokki-city-guide';
const fetchBefore=globalThis.fetch;
globalThis.fetch=()=>{throw Error('Read-only preview must not call production storage');};
try {
 for(const path of ['submit-event','submit-listing','admin-listings','event-catalogue','event-collector','public-listings']){
  const {default:handler}=await import('../api/'+path+'.js');
  const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await handler({method:'POST',body:{}},res);
  assert.equal(res.code,503);
  assert.match(res.body.error,/read-only city guide preview/);
 }
} finally {globalThis.fetch=fetchBefore;}
const {readTheatreSession}=await import('../lib/events/city-venues.js');
const current=await readTheatreSession(tr[1],async()=>theatreDetail);
assert.equal(current.eventDetailCard.startTime,'19:00');
assert.deepEqual(current.eventDetailCard.dates,[day.start]);
assert.equal(current.eventDetailCard.endTime,null);
assert.deepEqual(await readTheatreSession(tr[2],async()=>theatreDetail),{unavailable:true});
assert.deepEqual(await readTheatreSession({...tr[1],startTime:'18:00'},async()=>theatreDetail),{unavailable:true});
assert.equal(await readTheatreSession({...tr[1],sourceUrl:'https://example.com/events/story'},async()=>{throw Error('off site');}),null);

// Re-run the known venue list when a week answer becomes one specific day.
const RealDate=Date;
globalThis.Date=class extends RealDate{constructor(...v){super(...(v.length?v:['2026-12-08T17:00:00Z']));}static now(){return Date.parse('2026-12-08T17:00:00Z');}};
const laterDetail=theatreDetail.replaceAll('12-12-2026','19-12-2026');
let reads=0, parkingReplay=false;
globalThis.fetch=async input=>{
 const u=String(input);
 if(u.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
 if(u===theatre.url)return new Response(theatreListing.replaceAll('12-17','12-21'));
 if(u===show){reads++;return new Response(parkingReplay?theatreDetail.replaceAll("Winter Story","Beauty and the Beast 2026"):laterDetail);}
 if(u===hepworth.url)return new Response(hp);
 if(u===rutland.url)return new Response(rm);
 return new Response('',{status:404});
};
try{
 const {runChatPipeline}=await import('../lib/chat/runtime.js');
 const turn=q=>[{role:'user',content:q}];
 const weekly=await runChatPipeline(turn("What's on next week in Wakefield city centre?"),null);
 const afterWeek=reads;
 const saturday=await runChatPipeline(turn("What about Saturday?"),weekly.state);
 assert(reads>afterWeek,'City Saturday must query the source again instead of reusing the shortlist');
 assert.match(saturday.reply,/Saturday 19 December 2026/);
 assert.match(saturday.reply,/14:30 or 19:00/);
 assert.doesNotMatch(saturday.reply,/17 December|12 December|10:00|11:00/);
 // Replay the iPhone exchange through the real HTTP handler and signed-state
 // round trips, not the in-memory pipeline alone.
 parkingReplay=true;
 process.env.STATE_SIGNING_SECRET='test-city-preview-signing-key';
 const {default:handler}=await import('../api/chat.js');
 let index=0;
 const ask=async(q,prior=null)=>{
  const messages=[...(prior?.messages||[]),...turn(q)];
  const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await handler({method:'POST',headers:{'x-forwarded-for':'city-alias-'+ ++index},body:{messages,stateToken:prior?.stateToken||null}},res);
  assert.equal(res.code,200);
  assert(res.body.stateToken);
  return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
 };
 const list=await ask("What’s on this Saturday in Wakefield city centre?");
 assert.match(list.reply,/Beauty and the Beast 2026/);
 const park=await ask("Where can I park for Beauty and the Beast?",list);
 assert.match(park.reply,/Merchant Gate Multi-Storey.*Unity House/s);
 assert.doesNotMatch(park.reply,/Which event/);
 assert.equal(park.state.resultCards.find(r=>r.id===park.state.constraints.eventFocus.id).fields.parser,'theatre-session');
 const wrong=await ask("Where can I park for Beauty and the Beast 2027?",list);
 assert.match(wrong.reply,/Which event/);
 const clarification=await ask("Where can I park for the show you mentioned?",list);
 assert.match(clarification.reply,/Which event/);
 const recovery=await ask("Beauty & The Beast",clarification);
 assert.match(recovery.reply,/Merchant Gate Multi-Storey.*Unity House/s);
 assert.equal(recovery.state.operation,'parking');
 assert.equal(recovery.state.constraints.pendingEventParking,undefined);
 const drinks=await ask("Any hot chocolate near there?",park);
 assert.match(drinks.reply,/when it finishes/);
 assert.doesNotMatch(drinks.reply,/couldn’t refresh/);
} finally {globalThis.fetch=fetchBefore;globalThis.Date=RealDate;}
