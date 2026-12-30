import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync} from 'node:crypto';
import {getSource} from '../lib/events/sources.js';
import {parseEventPage} from '../lib/events/parser.js';
import {pontefractCoffeeEvidence} from '../lib/chat/reviewedCoffee.ts';
import {atEventVenue,eventVenue} from '../lib/chat/venueScope.ts';
const NativeDate=Date;let clock='2026-12-09T11:31:00Z';
globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[clock]));}static now(){return NativeDate.parse(clock);}};
Object.assign(process.env,{VERCEL_ENV:'production',STATE_SIGNING_SECRET:'muse-fixtures',AW_EVENT_CATALOGUE_ENABLED:'true',EVENTS_SHEET_ID:'fixture',ANTHROPIC_API_KEY:'fixture',GOOGLE_PLACES_ENABLED:'true',GOOGLE_PLACES_API_KEY:'fixture',AI_OPEN_CHAT_ENABLED:'true',AI_COMPOSER_ENABLED:'false'});
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
process.env.GOOGLE_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:'fixture@example.invalid',private_key:privateKey.export({type:'pkcs8',format:'pem'})});
const theatre=getSource('theatre'),hp=getSource('hepworth'),wx=getSource('wx');
const title='Beauty and the Beast 2026';
const show=new URL('/events/beauty-and-the-beast-2026',theatre.url).href;
const museum='https://museumsandcastles.wakefield.gov.uk/whats-on/family-fun-at-wakefield-museum/';
const performance=(date,time)=>`<a class="c-instance" data-date="${date}"><time class="c-instance__time">${time}</time><span class="c-instance__action">Book</span></a>`;
const panto=`<h1 class="c-event-header__title">${title}</h1><meta property="og:description" content="A show for families"><dl class="c-event-header__meta"><dt>Location:</dt><dd>Matcham Auditorium</dd></dl><section id="dates-and-times">${performance('09-12-2026','10:00am')}${performance('09-12-2026','6:00pm')}${performance('10-12-2026','10:00am')}${performance('10-12-2026','7:00pm')}${performance('12-12-2026','2:30pm')}</section>`;
const exhibit='<a class="c-block-item" href="/whats-on/exhibition/"><h3 class="c-block-item__heading">Hepworth Fixture Exhibition</h3><p class="c-block-item__date">1 December 2026 – 25 April 2027</p></a>';
const familyPage='<section class="event-header"><h1>Family Fun at Wakefield Museum</h1><h2 class="event-when">5 December 2026 to 20 March 2027, 11am - 3pm</h2><h3 class="event-when">The next occurrence is Sat 12 December 2026</h3><h2 class="event-where">Wakefield Museum</h2></section><div id="event-calendar"><h4>5 December 2026 - 20 March 2027</h4><p>11am - 3pm</p></div><div id="event-ticket"><h4>Free, no booking required</h4></div><div id="event-aimedat"><h4>Families with children aged 3+</h4></div>';
const checked='2026-12-09T05:00:00Z';
const templates=parseEventPage(panto,theatre,show,checked);
const first=templates.find(e=>e.startTime==='10:00');
const send={id:'family',sourceId:'museums',title:'Fixture SEND Family Session',venue:'Wakefield Museum',sourceUrl:'https://museumsandcastles.wakefield.gov.uk/whats-on/send-family/',startDate:'2026-12-12',endDate:'2026-12-12',occurrenceDates:['2026-12-12'],checkedAt:checked,contentHash:'fixture',issues:[],status:'scheduled',priceStatus:'free',familyVerified:true,minAge:null,maxAge:null,categories:['family']};
const nostell=getSource('nostell');
let theatreDown=false,hpDown=false,model=0,read=[];
const loc={latitude:53.692,longitude:-1.309};
const cafe=(id,name,address)=>({id,displayName:{text:name},formattedAddress:address,location:loc,businessStatus:'OPERATIONAL',servesCoffee:true,servesLunch:true,googleMapsUri:'https://maps.google.com/?cid='+id});
globalThis.fetch=async (input,opts={})=>{
 const u=String(input);read.push(u);
 if(u==='https://oauth2.googleapis.com/token')return Response.json({access_token:'fixture'});
 if(u.startsWith('https://sheets.googleapis.com/')){
  if(u.includes('?fields='))return Response.json({sheets:['AW_CollectedEvents','AW_CollectorRuns','AW_EventReviews'].map(title=>({properties:{title,gridProperties:{rowCount:1000}}}))});
  const path=decodeURIComponent(u);
  if(path.includes('AW_CollectedEvents'))return Response.json({values:[['theatre-run','theatre',JSON.stringify(first)],['museum-run','museums',JSON.stringify(send)]]});
  if(path.includes('AW_CollectorRuns'))return Response.json({values:[['theatre-run','theatre',checked,checked,'complete','{}'],['museum-run','museums',checked,checked,'complete','{}']]});
  return Response.json({values:[]});
 }
 if(u.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
 if(u===theatre.url)return theatreDown?new Response('',{status:503}):new Response(`<a class="c-media--event" href="${show}"><time itemprop="startDate" datetime="2026-12-09T10:00:00Z"></time><time itemprop="endDate" datetime="2026-12-12T19:00:00Z"></time></a>`);
 if(u===show)return theatreDown?new Response('',{status:503}):new Response(panto);
 if(u===hp.url)return hpDown?new Response('',{status:503}):new Response(exhibit);
 if(u===wx.url)return new Response('',{status:503});
 if(u===museum)return new Response(familyPage);
 if(u.includes('family-fun-at-castleford-museum'))return new Response(familyPage.replaceAll('Wakefield Museum','Castleford Museum'));
 if(u.includes('family-fun-at-pontefract-museum'))return new Response(familyPage.replaceAll('Wakefield Museum','Pontefract Museum'));
 if(u.includes('christmas-at-the-museum'))return new Response(familyPage.replaceAll('Family Fun at Wakefield Museum','SEND Museum Session'));
 if(u===nostell.url)return new Response('<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'Event',name:'Fixture Family Book Fair',description:'A day out for families',startDate:'2026-12-12T11:00:00Z',endDate:'2026-12-12T16:00:00Z',location:{name:'Nostell'},url:nostell.url+'/book-fair'})+'</script>');

 if(u.includes('places.googleapis.com')){
  const q=JSON.parse(opts.body);
  return Response.json({places:q.pageSize===1?[{location:loc}]:[
   cafe('c1','Unverified Reason Cafe','3 Gillygate, Pontefract WF8 1PQ'),cafe('c2','Cromwells','1 Mauds Yard, Pontefract WF8 1AQ'),
   cafe('c3',"DJ's Cafe/Patisserie",'Mauds Yard, Pontefract WF8 1AQ'),
   cafe('c4','Cromwells Express','1 Other Street, Pontefract WF8 1AQ'),
  ]});
 }
 if(u.includes('anthropic')||u.includes('api.openai.com')){
   model++;
   if(u.includes('anthropic'))return Response.json({content:[{type:'text',text:'Bring a small umbrella just in case.'}]});
   return Response.json({output:[{content:[{type:'output_text',text:'Bring a small umbrella just in case.'}]}]});
 }
 return new Response('',{status:404});
};
const {default:handler}=await import('../api/chat.js');
let i=0;
async function ask(q,prior){
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'muse-replay-'+ ++i},body:{messages,stateToken:prior?.stateToken??null}},res);
 assert.equal(res.code,200,q);assert(res.body.stateToken,q);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
const cases=[
 [["Is Ask Wakefield an official council service?","Are you run by the council?","Is this a council service?","Is Ask Wakefield run by Wakefield Council?"],/independent.*not a Wakefield Council service/],
 [["Who made you?","Who runs Ask Wakefield?","Who built this website?"],/Mediahubink Limited/],
 [["Do you save my chats?","What happens to my messages?","Ask Wakefield privacy policy"],/Privacy information/],
 [["Bins","When are my bins collected?","What day is bin collection?","When do I put the bin out?"],/\/bincollections\)/],
 [["My bin wasn’t collected","My bins have not been emptied","Missed bin","They didn’t collect my bin"],/\/report-a-missed-bin-collection\)/],
 [["Road closures today","Any roadworks in Pontefract?","Is Leeds Road closed today?","Streetworks tomorrow"],/can’t confirm live road closures[\s\S]*roadworks-closures-and-highway-licensing/],
 [["How do I report a pothole?"],/potholes-and-damaged-pavements[\s\S]*0345 8 506 506/],
 [[
   "Pay Council Tax","Can you check my council tax bill?","Where do I get a parking permit?",
   "How do I apply for planning permission?","Contact Wakefield Council","Council services","Where can I find Wakefield Council services?","Help me with a Wakefield local service such as bins, parking, transport, council tax, roads, libraries or finding an official source."],
  /visit \[Wakefield Council\]\(https:\/\/www\.wakefield\.gov\.uk\/\)\.$/],
 [["What about Leeds?","What’s on in Leeds tonight?","In Bradford","Huddersfield"],/outside that area/],
];
for(const [questions,expected] of cases)for(const q of questions){
 const r=await ask(q);
 assert.match(r.reply,expected,q);
 if (r.reply.startsWith('Ask Wakefield is independent. For help with council services')) {
   assert.deepEqual(r.sources,[{title:'Wakefield Council',url:'https://www.wakefield.gov.uk/'}],q);
   assert.doesNotMatch(r.reply,/postcode|address|verified|live|wait until/i,q);
 }
 assert.equal(r.verification,'trusted-navigation-v1',q);
 assert.deepEqual(r.followups,[],q);
}
assert.equal(model,0);
const direct=await ask("What's on this week in Wakefield?");
assert.match(direct.reply,/Today · Starts 18:00/);
assert.doesNotMatch(direct.reply,/Today · Starts 10:00/);
assert(read.includes(show));
clock='2026-12-09T08:00:00Z';
const pre=await ask("What's on this week in Wakefield?");
assert.match(pre.reply,/Today · Starts 10:00 or 18:00/);
clock='2026-12-09T11:31:00Z';
const venue=await ask("What's on at The Hepworth this week?",direct);
assert.match(venue.reply,/The Hepworth Wakefield[\s\S]*Hepworth Fixture Exhibition/);
assert.doesNotMatch(venue.reply,/Beauty and the Beast|Fixture SEND/);
assert.equal(venue.state.constraints.venueScope,'hepworth');
const aside=await ask('Is Ask Wakefield an official council service?',venue);
assert.match(aside.reply,/No\./);
assert.equal(aside.state.constraints.venueScope,'hepworth');
const civicAside=await ask("My bin wasn’t collected",aside);
assert.deepEqual(civicAside.sources.map(s=>s.url),['https://www.wakefield.gov.uk/bins-recycling-and-environmental-health/bins/report-a-missed-bin-collection']);
assert.equal(civicAside.state.constraints.venueScope,'hepworth');
const narrowed=await ask("What about Saturday?",civicAside);
assert.match(narrowed.reply,/The Hepworth Wakefield[\s\S]*Official venue listings/);
assert.doesNotMatch(narrowed.reply,/Beauty and the Beast|Fixture SEND/);
const wider=await ask("What's on across the whole district this week?",narrowed);
assert.equal(wider.state.constraints.venueScope??null,null);
assert.match(wider.reply,/Beauty and the Beast/);
const wxOnly=await ask("What's on at WX this week?");
assert.match(wxOnly.reply,/couldn’t verify[\s\S]*WX Wakefield Exchange[\s\S]*Official venue listings/);
assert.doesNotMatch(wxOnly.reply,/Beauty and the Beast|Fixture SEND/);
assert(!atEventVenue({venue:"Theatre Royal Wakefield",sourceUrl:show},eventVenue("hepworth")));
hpDown=true;
clock="2026-12-09T11:36:00Z";
const down=await ask("Any exhibitions at The Hepworth next week?");
assert.match(down.reply,/couldn’t verify[\s\S]*Official venue listings/);
assert.doesNotMatch(down.reply,/Beauty and the Beast|Fixture SEND/);
theatreDown=true;
clock="2026-12-09T11:36:00Z";
const fail=await ask("What's on this week in Wakefield?");
assert.doesNotMatch(fail.reply,/Beauty and the Beast/);
const family=await ask('What free or low-cost things can families do in Wakefield this week?');
assert.match(family.reply,/Fixture SEND Family Session/);
const ages=await ask('Anything or fun activities for kids 4 and 7 years old',family);
assert.match(ages.reply,/Family Fun at Wakefield Museum[\s\S]*Ages 3\+/);
assert.deepEqual(ages.state.ages,[4,7]);
assert(ages.sources.some(s=>s.url===museum));
const swim=await ask('Help me find the right swimming lesson in Wakefield');
assert.match(swim.reply,/swimming|Aspire/i);
assert.notEqual(swim.verification,'trusted-navigation-v1');
assert(swim.sources.some(s=>s.url.startsWith('https://www.wakefield.gov.uk/') && s.url!=='https://www.wakefield.gov.uk/'));
const cafeReply=await ask("Where can I get coffee in Pontefract?");
assert.match(cafeReply.reply,/I’d start with DJ's Cafe\/Patisserie[\s\S]*sister bakery[\s\S]*Cromwells[\s\S]*local roaster RECENT/);
assert(cafeReply.sources.some(s=>s.url==='https://www.cromwellsofpontefract.com/menu'));
assert.equal(pontefractCoffeeEvidence({title:'Cromwells',address:'2 Canal Side, Castleford WF10 1AA'}),null);
const activities=readFileSync(new URL('../activities.html',import.meta.url),'utf8');
assert.match(activities,/value="sport"/);
assert.doesNotMatch(activities,/19 Nov, 4|Loading approved community listings/);
assert.match(readFileSync(new URL('../index.html',import.meta.url),'utf8'),/href="\/activities\?category=sport"[\s\S]{0,160}graphic sport/);
console.log('Live audit prompts, council-service paraphrases, named venue continuity, provider failure, performance clocks, family age and evidence-backed coffee replay passed.');

// Exercise the real request handler on the read-only preview branch. Public
// sources are controlled fixtures; the Sheets and model calls are observed.
Object.assign(process.env,{VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/chat-signoff',AI_COMPOSER_ENABLED:'true',AI_FALLBACK_ENABLED:'false'});
clock='2026-12-09T12:15:00Z';theatreDown=false;hpDown=false;
const familyPrompt='What family activities can I do in Wakefield this weekend?';
const prompts=['How do I report a missed bin?','When are bins collected and how do I report a missed bin?','Are there any road closures in Wakefield today?','Is Ask Wakefield an official council service?','What about Leeds?',familyPrompt,'Recommend a good coffee shop in Pontefract'];
let baseline, startSheets=read.filter(u=>u.startsWith('https://sheets.googleapis.com/')).length;
for(const mode of ['anthropic','openai','none']){
 delete process.env.ANTHROPIC_API_KEY;delete process.env.OPENAI_API_KEY;delete process.env.OPENAI_MODEL;
 process.env.AI_PRIMARY_PROVIDER=mode;
 if(mode==='anthropic')process.env.ANTHROPIC_API_KEY='fixture';
 if(mode==='openai'){process.env.OPENAI_API_KEY='fixture';process.env.OPENAI_MODEL='fixture';}
 const replies=[];
 for(const q of prompts){
   const calls=model,r=await ask(q);
   if(q===familyPrompt){
     for(const name of ['Wakefield','Castleford','Pontefract'])assert(r.reply.includes('Family Fun at '+name+' Museum'),mode+' '+name);
     assert.match(r.reply,/Beauty and the Beast 2026/);
     assert(!r.reply.includes('7 December'));
   }
   if(q==='When are bins collected and how do I report a missed bin?')
   assert.deepEqual(r.sources.map(s=>new URL(s.url).pathname),['/bincollections','/bins-recycling-and-environmental-health/bins/report-a-missed-bin-collection']);
 if(q.startsWith('How do I report'))assert.deepEqual(r.sources.map(s=>new URL(s.url).pathname),['/bins-recycling-and-environmental-health/bins/report-a-missed-bin-collection']);
 if(q.startsWith('Are there any road closures'))assert.match(r.reply,/can’t confirm live road closures/);
 if(q!==familyPrompt&&!q.includes('coffee'))assert.equal(model,calls,'Civic requests must never call an AI model');
   assert(!r.reply.includes('invented answer'));
   replies.push({reply:r.reply,verification:r.verification,sources:r.sources,followups:r.followups});
 }
 if(!baseline)baseline=replies;else assert.deepEqual(replies,baseline,mode);
 const assistant=await ask('What should I pack for a day out?');
 assert.equal(assistant.composedBy,mode==='none'?'rules':mode,'The configured provider is exercised by a model-backed answer');
}
assert.equal(read.filter(u=>u.startsWith('https://sheets.googleapis.com/')).length,startSheets,'Protected preview must not read the production catalogue');
console.log('Read-only preview family fallback and three-mode provider routing passed.');
