import assert from 'node:assert/strict';
import {default as handler} from '../api/chat.js';
import {bookingSignpost,contextualBooking} from '../lib/chat/bookingPolicy.ts';
process.env.STATE_SIGNING_SECRET='fixture-booking-state';
process.env.AI_OPEN_CHAT_ENABLED='true';
process.env.ANTHROPIC_API_KEY='test-must-not-reach-model';
const original=globalThis.fetch;
let attempts=[];
globalThis.fetch=async (url,opts)=>{
 attempts.push([String(url),opts?.method||'GET']);
 return new Response('',{status:503});
};
let i=0;
async function ask(q,previous){
 const messages=[...(previous?.messages??[]),{role:'user',content:q}];
 const reply={setHeader(){},status(n){this.code=n;return this;},json(out){this.body=out;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'book-'+ ++i},body:{messages,stateToken:previous?.stateToken??null}},reply);
 assert.equal(reply.code,200,q);
 return {...reply.body,messages:[...messages,{role:'assistant',content:reply.body.reply}]};
}
const exact='https://www.wakefield.gov.uk/sport-and-leisure/leisure-centres-and-facilities/aspire-thepark/';
const check=r=>{
 assert.equal(r.verification,'district-booking-signpost-v1');
 assert.equal(r.composedBy,'rules');
 assert.match(r.reply,/I can’t check live availability\./);
 assert.deepEqual(r.followups,[]);
 assert.doesNotMatch(r.reply,/\bslots? (?:available|open)\b|here are|costs?|£|playtomic\.com|affiliate/);
};
try{
 const p=await ask('Where can I play pickleball in Pontefract?');
 assert.match(p.reply,/Aspire@ThePark/);
 const first=await ask('Where can I book?',p);
 check(first);
 assert.equal(first.reply,'**Aspire@ThePark** · [Official booking or timetable]('+exact+')\n\nI can’t check live availability.');
 assert.deepEqual(first.sources.map(s=>s.url),[exact]);
 const attempt=await ask('Can you book it for me?',first);
 check(attempt);assert.match(attempt.reply,/I can’t make bookings for you/);assert.deepEqual(attempt.sources.map(s=>s.url),[exact]);
 const broad=await ask('Where can I play pickleball?');
 const several=await ask('Where can I book?',broad);
 check(several);
 assert.equal(several.reply.split('\n\n')[0].split('\n').length,4);
 assert.match(several.reply,/Wakefield Pickleball Club.*Ask the venue about booking/);
 const social=await ask('Social games',broad);
 const socialBooking=await ask('Where can I book?',social);
 check(socialBooking);
 assert.match(socialBooking.reply,/Wakefield Pickleball Club.*Ask the venue about booking/);
 assert.doesNotMatch(socialBooking.reply,/Thornes|Featherstone|Aspire@ThePark/);
 const taster=await ask('Where can I kayak in Normanton?');
 const tasterBooking=await ask('How can I book it?',taster);
 check(tasterBooking);assert.match(tasterBooking.reply,/Send a booking enquiry.*book-taster-session/);
 assert.doesNotMatch(tasterBooking.reply,/first session|Equipment/);
 const padel=await ask('Where can I play padel?');
 const padelBooking=await ask('Where can I book?',padel);
 check(padelBooking);assert.deepEqual(padelBooking.sources.map(s=>s.url),['https://wakefieldsportsclub.com/padel/']);
 const basketball=await ask('Where can I play basketball?');
 const venue=await ask('Where can I book?',basketball);
 check(venue);assert.match(venue.reply,/Venue page.*lightwaves.org.uk.*Ask the venue about booking/);
 const none=await ask('Where can I book?');
 check(none);assert.match(none.reply,/Which venue or activity/);assert.deepEqual(none.sources,[]);
 assert.deepEqual(attempts,[],'Review and booking handoffs must never fetch slots, call models or contact a venue');
}finally{globalThis.fetch=original;}
const rejected=bookingSignpost([{name:'A court',venueUrl:'https://official.example/',bookingUrl:'https://aggregator.example/affiliate'}]);
assert.doesNotMatch(rejected.reply,/aggregator/);assert.match(rejected.reply,/Ask the venue about booking/);
const hidden=bookingSignpost([{name:'A court',venueUrl:'https://official.example/',bookingUrl:'https://official.example/book?utm_source=affiliate'}]);
assert.doesNotMatch(hidden.reply,/utm_source/);
const event=contextualBooking({topic:'events',constraints:{eventFocus:{id:'theatre'}},viewIds:['theatre','bookfair'],resultCards:[
 {entityType:'event',id:'theatre',title:'Beauty and the Beast',venue:'Theatre Royal Wakefield',sourceUrl:'https://www.theatreroyalwakefield.co.uk/events/beauty-and-the-beast-2026'},
 {entityType:'event',id:'bookfair',title:'Pre-loved Book Fair',venue:'Nostell',sourceUrl:'https://experiencewakefield.co.uk/venue/nostell/'},
]});
assert.equal(event.length,1);
assert.match(bookingSignpost(event).reply,/theatreroyalwakefield.co.uk\/events\/beauty-and-the-beast-2026/);
console.log('Booking signposts: one and several venues, narrowed scope, first-party-only links, no availability checks or booking actions.');
