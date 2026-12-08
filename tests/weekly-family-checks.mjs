import assert from 'node:assert/strict';
const NativeDate=Date;
globalThis.Date=class extends NativeDate {
 constructor(...args){super(...(args.length?args:['2026-10-26T10:00:00Z']));}
 static now(){return NativeDate.parse('2026-10-26T10:00:00Z');}
};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_ENABLED='false';
const fixtures=[['Family Workshop','family-workshop','For children aged 5 and above.'],['Evening Comedy','evening-comedy','Adults only.'],['Unknown Activity','unknown-activity','Tickets available.'],['Negated Activity','negated-activity','Not suitable for children. Family-friendly refreshments nearby.'],['Saturday Family Crafts','saturday-family-crafts','For families and children aged 5 and above. Free entry.', 'Sat 31 Oct 2026'],['Saturday Adult Comedy','saturday-adult-comedy','Adults only. Free entry.', 'Sat 31 Oct 2026']];
const listing=fixtures.map(([title,slug,,day='Tue 27 Oct 2026'])=>`<h3><a href="https://experiencewakefield.co.uk/event/${slug}/">${title}</a></h3><div><img alt="Calendar">${day}</div><div>10:00 - 16:00</div><div>Wakefield Museum</div>`).join('');
let modelCalls=0;
let rawModelNote=null;
let outage=false;
const wxListing=`<h2>WX Family Session</h2><div>Wednesday 28 October 2026</div><div>Start time:10:30AM - End time: 3:30PM</div><a href="https://wxwakefield.co.uk/Whats-On/Details?event=family-session">More Info</a><h2>WX Unknown Session</h2><div>Wednesday 28 October 2026</div><a href="https://wxwakefield.co.uk/Whats-On/Details?event=unknown-session">More Info</a>`;
const wxPage=(title,audience)=>`<html><head><title>${title} | Wakefield Exchange</title></head><body><nav>Plan your visit</nav><h1>${title}</h1><p>Wednesday 28 October 2026</p><div>Start time:10:30AM - End time:3:30PM</div><div>AGE RANGE: <div>${audience}</div></div><p>Join us for storytelling.</p><div class="related-events-new"><h4>Other event</h4><p>Suitable for all ages</p></div><h2>Plan your visit</h2></body></html>`;

globalThis.fetch=async url=>{
 const u=String(url);
 if(u.includes('anthropic.com')){modelCalls++;if(rawModelNote)return Response.json({content:[{type:'text',text:rawModelNote}]});throw new Error('No model permitted');}
 if(u==='https://wxwakefield.co.uk/whats-on') return new Response(wxListing);
 if(u.includes('event=family-session'))return new Response(outage ? 'Unavailable' : wxPage('WX Family Session','Children Young People Families'),{status:outage?503:200});
 if(u.includes('event=unknown-session'))return new Response(wxPage('WX Unknown Session','Adults'));
 if(u==='https://experiencewakefield.co.uk/whats-on/')return new Response(listing);
 const fixture=fixtures.find(([,slug])=>u===`https://experiencewakefield.co.uk/event/${slug}/`);
 if(fixture)return new Response(outage ? 'Unavailable' : `<html><head><title>${fixture[0]}</title></head><nav>Families</nav><section class="postHeading"><h1>${fixture[0]}</h1><div class="date">${fixture[3]||"Tue 27 Oct 2026"}</div><div class="time">10:00 - 16:00</div><div class="venue">Wakefield Museum</div>${fixture[3]?'<div class="cost">Free</div>':""}</section><section class="postContent"><h2>About</h2><p>${fixture[2]}</p></section><div class="related-events">For children</div></html>`,{status:outage?503:200});
 return new Response('Not found',{status:404});
};
const {default:handler}=await import('../api/chat.js');
let calls=0;
async function ask(text,prior=[] ,stateToken){
 const messages=[...prior,{role:'user',content:text}];
 const res={setHeader(){},status(n){this.code=n;return this;},json(b){this.body=b;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':`family-${++calls}`},socket:{},body:{messages,stateToken}},res);
 assert.equal(res.code,200);return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const first=await ask("What can we do with the kid's this week?");
assert.equal(first.verification,'weekly-cards-v1');
assert.match(first.reply,/Family Workshop/);
assert.match(first.reply,/WX Family Session/);
assert.doesNotMatch(first.reply,/WX Unknown Session/);
assert.doesNotMatch(first.reply,/Evening Comedy|Unknown Activity|Negated Activity|cannot yet verify a weekly shortlist/);
assert.equal(first.state.constraints.eventWeek.filters.family,true);
assert.ok(first.sources.some(s=>s.url.endsWith('/family-workshop/')));
const second=await ask('For the October half term',first.messages,first.stateToken);
assert.equal(second.verification,'weekly-followup-v1');
assert.match(second.reply,/Family Workshop/);assert.match(second.reply,/Monday 26 October 2026 to Sunday 1 November 2026/);
assert.doesNotMatch(second.reply,/Diggerland|Stockeld|£25|half term in England/i);
assert.equal(second.state.constraints.eventWeek.filters.family,true);
const third=await ask('What about Thursday?',second.messages,second.stateToken);
assert.equal(third.verification,'weekly-followup-v1');
assert.doesNotMatch(third.reply,/Family Workshop/);
const standalone=await ask('What can we do for October half term?');
assert.equal(standalone.verification,'half-term-dates-needed');
assert.match(standalone.reply,/dates vary/);
outage=true;
const unavailable=await ask('What can we do with the kids this week?');
assert.match(unavailable.reply,/event pages could not be read/);
assert.match(unavailable.reply,/Free places to try/);
assert(unavailable.sources.every(s=>/\/for-families\/|\/thornes-park$/.test(s.url)));
const emptyFollow=await ask('For the October half term',unavailable.messages,unavailable.stateToken);
assert.match(emptyFollow.reply,/could not confirm children/);
assert.doesNotMatch(emptyFollow.reply,/missing price|particular weekday/);
assert(emptyFollow.sources.every(s=>/\/for-families\/|\/thornes-park$/.test(s.url)));
assert.equal(modelCalls,0);
// Preview enables the general responder: reproduce the exact phone prompts
// with the same would-be model leaks and verify it is never called.
process.env.VERCEL_ENV='preview';
process.env.AI_COMPOSER_ENABLED='false';
outage=false;
rawModelNote='2\n\nThis is a request for ideas and suggestions for a family day out.';
const budget=await ask('What free or low-cost things can families do in Wakefield this week?');
assert.equal(budget.state.topic,'events');
assert.equal(budget.state.family,true);
assert.equal(budget.state.freeOnly,true);
assert.match(budget.reply,/Saturday Family Crafts/);
assert.doesNotMatch(budget.reply,/Saturday Adult Comedy|General AI answer|This is a request/);
rawModelNote='Choice: 2\n\nThis is a request for help planning a visit or day out with children.';
const saturday=await ask('A place to take the kids on Saturday',budget.messages,budget.stateToken);
assert.equal(saturday.state.family,true);
assert.equal(saturday.state.freeOnly,true,'Keep the budget restriction on the follow-up.');
assert.equal(saturday.state.weekday,'saturday');
assert.match(saturday.reply,/Saturday 31 October 2026/);
assert.match(saturday.reply,/Saturday Family Crafts/);
assert.doesNotMatch(saturday.reply,/WX Family Session|Saturday Adult Comedy|General AI answer|Choice: 2/);
assert.ok(saturday.sources.some(s=>s.url.endsWith('/saturday-family-crafts/')));
const fresh=await ask('A place to take the kids on Saturday');
assert.match(fresh.reply,/Saturday Family Crafts/);
assert.equal(fresh.state.family,true);
outage=true;
const unavailableSaturday=await ask('A place to take the kids on Saturday');
assert.doesNotMatch(unavailableSaturday.reply,/Choice: 2|General AI answer|Saturday Family Crafts/);
assert.match(unavailableSaturday.reply,/Some event pages could not be read/);
assert.match(unavailableSaturday.reply,/not scheduled events/);
assert.equal(modelCalls,0,'Dated family lookups must bypass the general model even during a source outage.');

console.log('Weekly family checks passed: exact-page suitability, exclusions, signed half-term/day context, dates clarification and no model fallback.');
