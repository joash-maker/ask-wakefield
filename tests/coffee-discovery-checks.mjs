import assert from 'node:assert/strict';
const NativeDate=Date;
globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:['2026-11-15T13:00:00Z']));}static now(){return NativeDate.parse('2026-11-15T13:00:00Z');}};
process.env.ANTHROPIC_API_KEY='test';process.env.GOOGLE_PLACES_API_KEY='test';process.env.GOOGLE_PLACES_ENABLED='true';
process.env.AW_EVENT_CATALOGUE_ENABLED='false';
process.env.VERCEL_ENV='preview';
process.env.AI_COMPOSER_ENABLED='false';
const {broadCoffeeDiscovery,renderCoffeeDiscovery}=await import('../lib/coffee-discovery.js');
for(const q of ['Where can I get good food or coffee in Wakefield?',"I'm sure there's more coffee shops around Wakefield city",'Any cafes in the city centre?'])assert.equal(broadCoffeeDiscovery([{role:'user',content:q}]),true,q);
for(const q of ['What is coffee?','Where can I get vegan coffee?','Plan coffee and art','Independent coffee near Wakefield','Coffee for children','Starting with brunch and someone recommended a coffee shop/bar called Example'])assert.equal(broadCoffeeDiscovery([{role:'user',content:q}]),false,q);
assert.equal(broadCoffeeDiscovery([{role:'user',content:'Where can I get hot chocolate and coffee?'}]),true);
const anchor={latitude:53.683,longitude:-1.497};
const places=Array.from({length:12},(_,i)=>({id:'coffee-'+i,displayName:{text:'Fixture Coffee '+i},primaryType:'coffee_shop',businessStatus:'OPERATIONAL',location:{latitude:53.683+i*.0003,longitude:-1.497},formattedAddress:(i+1)+' Fixture Street, Wakefield WF1 1AA, UK',googleMapsUri:'https://maps.google.com/?cid='+i+'&g_mp=tracking',servesCoffee:true,servesLunch:i%2===0,currentOpeningHours:{openNow:i%2===0,weekdayDescriptions:['Monday: 07:00–16:00','Sunday: 09:00–15:00'],periods:[{open:{day:0,hour:9},close:{day:0,hour:15}}]}}));
let broken=false,streetMiss=false,unknownServices=false,hoursUnavailable=false,calls=0,genericCalls=0;
globalThis.fetch=async(url,opts={})=>{
 const u=String(url);
 if(u.includes('places.googleapis.com')){
  calls++;
  if(broken)return new Response('Unavailable',{status:503});
  const body=JSON.parse(opts.body);
  if(streetMiss && /in (?:Westgate|Wood Street|Fixture Street), Wakefield$/.test(body.textQuery)) return Response.json({places:[]});
  if(body.pageSize===1) {
   const name=body.textQuery==='Wakefield Kirkgate station'?'Wakefield Kirkgate':body.textQuery==='Wakefield Westgate station'?'Wakefield Westgate':'City anchor';
   return Response.json({places:[{location:anchor,displayName:{text:name}}]});
  }
  if (body.locationBias && /in (?:Northgate|Westmorland Street), Wakefield$/.test(body.textQuery)) return Response.json({places:[
   {...places[0],id:'north-cafe',displayName:{text:'Northgate Fixture'},formattedAddress:'18 Northgate, Wakefield WF1 1HE, UK'},
   {...places[0],id:'westmorland-cafe',displayName:{text:'Westmorland Fixture'},formattedAddress:'9 Westmorland St, Wakefield WF1 1PJ, UK'},
   {...places[0],id:'off-street',displayName:{text:'Wrong Street Fixture'},formattedAddress:'1 Wood Street, Wakefield WF1 2ED, UK'},
  ]});
  if (body.locationBias && /in (?:High Street, Horbury|Horbury)$/.test(body.textQuery)) return Response.json({places:[
   {...places[0],id:'high-street',displayName:{text:'Horbury Fixture'},formattedAddress:'8 High St, Horbury, Wakefield WF4 5AG, UK'},
   {...places[0],id:'wrong-town',displayName:{text:'Wrong Town Fixture'},formattedAddress:'8 High St, Normanton WF6 1PY, UK'},
  ]});
  if (body.locationBias && /in Ossett$/.test(body.textQuery)) return Response.json({places:[
   {...places[0],id:'ossett-cafe',displayName:{text:'Ossett Fixture'},formattedAddress:'5 Market Street, Ossett WF5 8BH, UK'},
   {...places[0],id:'wrong-town',displayName:{text:'Wrong Town Fixture'},formattedAddress:'5 Market Street, Horbury WF4 5AG, UK'},
  ]});
  if (body.locationBias && /in Wakefield (?:Kirkgate station|Westgate)$/.test(body.textQuery)) return Response.json({places:[
   {...places[0],id:'station-cafe',displayName:{text:'Station Fixture'},formattedAddress:'8 Kirkgate, Wakefield WF1 1US, UK'},
   {...places[0],id:'far-away',displayName:{text:'Far Fixture'},formattedAddress:'5 High St, Horbury WF4 5AG, UK',location:{latitude:53.661,longitude:-1.554}},
  ]});
  if (body.locationBias && /in (?:Westgate|Wood Street), Wakefield$/.test(body.textQuery)) return Response.json({places:[
   {...places[0],id:'wood-cafe',googleMapsUri:'https://maps.google.com/?cid=88',displayName:{text:'Wood Street Fixture'},formattedAddress:'12 Wood St, Wakefield WF1 2ED, UK'},
   {...places[0],id:'westgate-cafe',googleMapsUri:'https://maps.google.com/?cid=89',displayName:{text:'Westgate Fixture'},formattedAddress:'90 Westgate, Wakefield WF1 1EL, UK'},
   {...places[0],id:'bad-street',displayName:{text:'Wrong Street Fixture'},formattedAddress:'1 Northgate, Wakefield WF1 2ED, UK'},
   {...places[0],id:'bad-postcode',displayName:{text:'Out of Centre Fixture'},formattedAddress:'1 Westgate, Wakefield WF3 4DW, UK'},
  ]});
  assert(opts.headers['X-Goog-FieldMask'].includes('servesCoffee'),'Broad discovery must request actual coffee-service evidence');
  return Response.json({places:[...places.map(p=>unknownServices?{...p,servesCoffee:undefined,servesLunch:undefined}:p),{...places[0],id:'wrong-town',googleMapsUri:'https://maps.google.com/?cid=51',displayName:{text:'Outer Horbury Cafe'},formattedAddress:'Horbury, Wakefield',location:{latitude:53.661,longitude:-1.554}},{...places[0],id:'missing-coordinates',googleMapsUri:'https://maps.google.com/?cid=52',location:undefined,displayName:{text:'Missing Coordinates Cafe'}},{...places[0],id:'unknown-coffee',displayName:{text:'Unknown Service Cafe'},servesCoffee:undefined,servesLunch:undefined},{...places[0],id:'closed-permanently',displayName:{text:'Closed Cafe'},businessStatus:'CLOSED_PERMANENTLY'}]});
 }
 if(u==='https://experiencewakefield.co.uk/venue/kraft-koffee/') {
  if (hoursUnavailable) return new Response('Unavailable',{status:503});
  return new Response('<body><h3>Venue opening hours</h3><p>Saturday : 8:00 am - 4:00 pm</p><p>Sunday : 10:00 am - 3:00 pm</p><p>Monday : Closed</p><h3>Venue Details</h3></body>');
 }
 if(u.includes('anthropic.com')){genericCalls++;return Response.json({content:[{type:'text',text:"This is choice 1 - it's asking about businesses in the Wakefield district.\n\nLOCAL"}]});}
 return new Response('Not found',{status:404});
};
const {default:handler}=await import('../api/chat.js');
let n=0;
async function ask(q,prior,verification="coffee-discovery-v1"){
 const messages=[...(prior?.messages||[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'coffee-discovery-'+ ++n},socket:{},body:{messages,stateToken:prior?.stateToken}},res);
 assert.equal(res.code,200);assert.equal(res.body.verification,verification);assert(res.body.stateToken);
 const result={...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
 if(verification!=="coffee-discovery-v1")return result;
 assert.equal(result.sources.length,result.state.resultCards.length);
 for(const card of result.state.resultCards){assert(result.reply.includes(card.name));assert(result.reply.includes(card.address));assert(result.sources.some(s=>s.title.startsWith(card.name+' -')&&s.url===card.url));}
 assert(result.sources.every(s=>!s.url.includes('g_mp')));
 if (!result.reply.includes("These listings don’t confirm opening hours.")) assert.doesNotMatch(result.reply,/speciality|relaxed|popular|proper|espresso|sweet treats|solid option|open right now|On Track|RECENT|Esquires/);
 return result;
}
const first=await ask('Where can I get good food or coffee in Wakefield?');
assert.equal(genericCalls,0);
assert.match(first.reply,/Wakefield district/);assert.doesNotMatch(first.reply,/09:00|15:00|open until/);
// Exact iPhone report: an "on [street]" reply answers our location question.
const wood=await ask('Anything on wood street?',first);
assert.equal(wood.state.topic,'food');
assert.deepEqual(wood.state.constraints.coffeeStreets,['Wood Street']);
assert.match(wood.reply,/options on Wood Street/);
assert.match(wood.reply,/Wood Street Fixture/);
assert.doesNotMatch(wood.reply,/Westgate Fixture|Wrong Street|Fixture Coffee|This week runs/);
const north=await ask('Anything on Northgate?',first);
assert.match(north.reply,/options on Northgate/);
assert.match(north.reply,/Northgate Fixture/);
assert.doesNotMatch(north.reply,/Westmorland Fixture|Wrong Street/);
const westmorland=await ask('What about Westmorland St?',north);
assert.match(westmorland.reply,/Westmorland Fixture/);
assert.doesNotMatch(westmorland.reply,/Northgate Fixture/);
const ossett=await ask('In Ossett',westmorland);
assert.match(ossett.reply,/options in Ossett/);assert.match(ossett.reply,/Ossett Fixture/);
assert.doesNotMatch(ossett.reply,/Wrong Town/);
assert.deepEqual(ossett.state.constraints.coffeeStreets,[]);
const horbury=await ask('How about High Street, Horbury?',ossett);
assert.match(horbury.reply,/Horbury Fixture/);
assert.doesNotMatch(horbury.reply,/Wrong Town/);
const whichStation=await ask('Near the station?',first,'station-choice');
assert.match(whichStation.reply,/Westgate or Wakefield Kirkgate/);
const kirkgate=await ask('Kirkgate',whichStation);
assert.match(kirkgate.reply,/near Wakefield Kirkgate station/);
assert.match(kirkgate.reply,/Station Fixture/);
assert.doesNotMatch(kirkgate.reply,/Far Fixture/);
const westgate=await ask('Near Westgate station',first);
assert.match(westgate.reply,/near Wakefield Westgate station/);
assert.doesNotMatch(westgate.reply,/Far Fixture/);
// Exact four-turn production-like report: station/street routing succeeded
// but two separate provider searches returned no picks for real streets.
streetMiss=true;
const noStreetProvider=await ask('Westgate',first);
assert.match(noStreetProvider.reply,/RECENT Coffee Roasters/);
assert.match(noStreetProvider.reply,/don’t confirm opening hours/);
const kirkgateStreet=await ask('Kirkgate',noStreetProvider);
assert.equal(kirkgateStreet.state.topic,'food');
assert.deepEqual(kirkgateStreet.state.constraints.coffeeStreets,['Kirkgate']);
const reviewedWood=await ask('Wood Street',kirkgateStreet);
assert.match(reviewedWood.reply,/KRA:FT Koffee/);
assert.match(reviewedWood.reply,/Bakes by Vanilla Bean/);
assert.doesNotMatch(reviewedWood.reply,/RECENT Coffee Roasters/);
const retained=await ask('Fixture Street',first);
assert(retained.state.resultCards.length>=1,'A verified card already in this chat survives a street-provider miss');
assert(retained.state.resultCards.every(p=>first.state.resultCards.some(old=>old.id===p.id)));
const timedFirst=await ask('10 am',first);
const timedStreet=await ask('Wood Street',timedFirst);
assert.equal(timedStreet.state.resultCards.length,0,'Never reuse an undated record as open at a specific time');
streetMiss=false;


const streetOnly=await ask('Wood St, please',first);
assert.deepEqual(streetOnly.state.constraints.coffeeStreets,['Wood Street']);
const foodAtTime=await ask('10 am',first);
const woodAtTime=await ask('Anything on Wood Street?',foodAtTime);
assert.equal(woodAtTime.state.placeTime.hour,10);
assert.match(woodAtTime.reply,/on Wood Street.*listed open at 10am/);
const {extractIntentAndDelta}=await import('../lib/chat/intent.ts');
const noFoodContext={...first.state,topic:'general',constraints:{},resultCards:[],viewIds:[]};
assert.equal((await extractIntentAndDelta('Anything on Wood Street?',noFoodContext)).topic,'events');
assert.equal((await extractIntentAndDelta('What’s on Wood Street this weekend?',first.state)).topic,'events');
assert.equal((await extractIntentAndDelta('Are there events on Wood Street?',first.state)).topic,'events');

const areaOnly=await ask('Wakefield city centre, please',first);
assert.equal(areaOnly.state.area,'Wakefield city centre');
assert.match(areaOnly.reply,/Fixture Coffee/);
const city=await ask("I'm sure there's more coffee shops around Wakefield city",first);
assert.equal(city.state.area,'Wakefield city centre');assert.match(city.reply,/more checked listings in Wakefield city centre/);
assert.doesNotMatch(city.reply,/Outer Horbury|Missing Coordinates|Unknown Service|Closed Cafe/);
assert(city.state.resultCards.every(p=>!first.state.resultCards.some(old=>old.id===p.id)),'More should not repeat the previous shortlist');
const next=await ask('Any more?',city);assert.equal(next.state.area,'Wakefield city centre');
assert(next.state.resultCards.every(p=>!city.state.constraints.coffeeDiscovery.shownIds.includes(p.id)));
const now=await ask('Which coffee shops are open now in Wakefield city centre?',city);
assert.match(now.reply,/listed open now/);assert(now.state.resultCards.every(p=>+p.providerIds[0].split('-').at(-1)%2===0));
const hours=await ask('What are their Sunday opening hours?',city);
assert.match(hours.reply,/Sunday: 09:00–15:00/);assert.doesNotMatch(hours.reply,/Monday:/);assert.deepEqual(hours.state.resultCards.map(p=>p.id),city.state.resultCards.map(p=>p.id),'Their hours must keep the previously displayed branches');
// Replay the exact iPhone sequence through the chat API using signed state.
const kraft=await ask('Kraft coffee?',first,'named-local-place-v1');
assert.match(kraft.reply,/KRA:FT Koffee.*12 Wood Street/);
assert.match(kraft.reply,/Speciality coffee and fresh bakes/);
const kraftMap = kraft.reply.match(/\[Show on map\]\(([^)]+)\)/)?.[1];
assert(kraftMap);
assert.match(new URL(kraftMap).searchParams.get('query'), /KRA:FT Koffee, 12 Wood Street, Wakefield, WF1 2ED/);
const sat=await ask('What about Saturday?',kraft,'named-local-place-v1');
assert.match(sat.reply,/Saturday: 8:00 am - 4:00 pm/);
assert.doesNotMatch(sat.reply,/Sunday:|Fixture Coffee/);
assert.equal(sat.state.selectedId,kraft.state.selectedId);
const park=await ask('Where can I park nearby?',sat,'named-local-place-v1');
assert.match(park.reply,/For KRA:FT Koffee.*Merchant Gate car park.*WF1 2QN/);
assert.match(park.reply,/can’t see live spaces/);
assert(park.sources.some(s=>s.url.endsWith('/merchant-gate-car-park/')));
assert.doesNotMatch(park.reply,/Fixture Coffee/);
const directParking=await ask('Where can I park near Kraft coffee?',null,'named-local-place-v1');
assert.match(directParking.reply,/Merchant Gate/);
const tomorrow=await ask('Tomorrow',kraft,'named-local-place-v1');
assert.match(tomorrow.reply,/Monday: Closed/);
const unknownParking=await ask('Where can I park nearby?',await ask('Haus?',first,'named-local-place-v1'),'named-local-place-v1');
assert.match(unknownParking.reply,/haven’t verified a car park near Haus/);
assert.doesNotMatch(unknownParking.reply,/Merchant Gate/);
hoursUnavailable=true;
const incomplete=await ask('What about Saturday?',kraft,'named-local-place-v1');
assert.match(incomplete.reply,/couldn’t refresh its published hours/);
assert.doesNotMatch(incomplete.reply,/8:00 am|4:00 pm/);
hoursUnavailable=false;
assert(kraft.state.constraints.coffeeDiscovery.shownIds.includes(kraft.state.resultCards[0].id));
assert(kraft.sources.some(s=>s.url==='https://experiencewakefield.co.uk/venue/kraft-koffee/'));
const more=await ask('Any other coffee shops?',kraft);
assert.equal(more.state.operation,'more');
assert.doesNotMatch(more.reply,/KRA:FT/);
assert(more.state.resultCards.length>0);
assert(more.state.resultCards.every(p=>!first.state.resultCards.some(old=>old.id===p.id)));
const streets=await ask('Near westgate and wood street',more);
assert.deepEqual(streets.state.constraints.coffeeStreets,['Westgate','Wood Street']);
assert.match(streets.reply,/Wood Street Fixture/);assert.match(streets.reply,/Westgate Fixture/);
assert.doesNotMatch(streets.reply,/Wrong Street|Out of Centre/);
const ten=await ask('10 am',streets);
assert.equal(ten.state.placeTime.hour,10);
assert.match(ten.reply,/listed open at 10am/);
assert.doesNotMatch(ten.reply,/What time|Wrong Street|Out of Centre/);
const wide=await ask("I'm sure there are more options for coffee in the whole",ten);
assert.equal(wide.state.area,null);
assert.deepEqual(wide.state.constraints.coffeeStreets,[]);
assert.equal(wide.state.placeTime.hour,10);
assert.match(wide.reply,/Wakefield district/);
assert.doesNotMatch(wide.reply,/What time|Westgate Fixture|Wood Street Fixture/);
unknownServices=true;
const unknown=await ask('Any cafes in Wakefield city centre?');assert.equal(unknown.sources.length,0);assert.match(unknown.reply,/couldn’t verify/);
broken=true;
const unverifiedStreet=await ask('Anything on Silver Street?',first);
assert.match(unverifiedStreet.reply,/couldn’t verify coffee shops on Silver Street/);
assert.match(unverifiedStreet.reply,/check nearby streets/);
assert.doesNotMatch(unverifiedStreet.reply,/What time are you thinking/);
assert.equal(unverifiedStreet.state.resultCards.length,0);
const unavailable=await ask('Where can I get coffee in Wakefield city centre?');assert.equal(unavailable.sources.length,0);assert.match(unavailable.reply,/couldn’t verify/);
assert(calls>0);
// A source shown only in the retrieval batch cannot leak into source chips.
const mismatch=renderCoffeeDiscovery([{role:'user',content:'Coffee places?'}],{places:[{id:'a',name:'Only Checked Cafe',businessStatus:'OPERATIONAL',servesCoffee:true,serviceVerified:true,googleMapsUri:'https://maps.google.com/?cid=1'}],sources:[{title:'Unrelated Cafe',url:'https://unrelated.example/'}]},null,'Wakefield city centre');
assert.equal(mismatch.sources.length,1);assert.equal(mismatch.sources[0].title,'Only Checked Cafe - Google Places branch listing');
console.log('Coffee discovery passed: exact source/name/address membership, general vs open-now intent, fresh Sunday hours, city geography, more pagination, signed area retention and unavailable/unknown evidence.');

const resetRes={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'coffee-explicit-reset',cookie:'aw_state='+first.stateToken},socket:{},body:{messages:[{role:'user',content:'Which of those are free?'}],stateToken:null}},resetRes);
assert.equal(resetRes.code,200);assert.equal(resetRes.body.verification,'no-prior-list');
