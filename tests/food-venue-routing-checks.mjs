import assert from 'node:assert/strict';
process.env.STATE_SIGNING_SECRET='coffee-menu-fixture';
process.env.GOOGLE_PLACES_ENABLED='true';
process.env.GOOGLE_PLACES_API_KEY='fixture';
process.env.AI_OPEN_CHAT_ENABLED='true';
process.env.ANTHROPIC_API_KEY='fixture-no-menu-call';
const original=globalThis.fetch;
const loc={latitude:53.683,longitude:-1.493};
const row=(id,name,address)=>({id,displayName:{text:name},formattedAddress:address,location:loc,businessStatus:'OPERATIONAL',servesCoffee:true,servesLunch:true,googleMapsUri:'https://maps.google.com/?cid='+id});
const places=[
 {...row('080','Gyros Bros','34 Wood St, Wakefield WF1 2HB'),primaryType:'greek_restaurant',servesCoffee:false},
 row('100','KRA:FT Wakefield','14 Wood St, Wakefield WF1 2ED'),
 row('200','Wired Whippet Coffee','53a The Grn, Ossett WF5 0AL'),
 row('300','Coffee Stop','Suite 8, The Junction, Charles St, Horbury, Wakefield WF4 5FH'),
 row('400','Lush bakery and co cafe','198 Castleford Rd, Normanton WF6 1PY'),
 row('450','Starbucks Coffee','Colorado Way, Castleford WF10 4SB'),
 row('500','Neptune Diner','5-7 Westmorland St, Wakefield WF1 1PN'),
 row('600','Breakfast Wakefield','9 Westmorland St, Wakefield WF1 1PJ'),
 row('700','Mocca Moocho','10 Cross Square, Wakefield WF1 1PH')
];
const {default:handler}=await import("../api/chat.js");
let i=0,aiCalls=0,nowSearches=0,provideOpen=true;
const diningMasks=new Set();
globalThis.fetch=async (input,opts={})=>{
 const u=String(input);
 if(u.includes('anthropic')||u.includes('api.openai.com')){aiCalls++;return new Response('',{status:503});}
 if(u.includes('places.googleapis.com')){
  const q=JSON.parse(opts.body);
  if(q.openNow){
   nowSearches++;
   const mask=opts.headers['X-Goog-FieldMask'] || opts.headers['x-goog-fieldmask'] || '';
   diningMasks.add(mask);
   const option=(id,name,openNow,position=loc)=>({...row(id,name,'5 Wood Street, Wakefield WF1 2ED'),primaryType:'restaurant',dineIn:true,location:position,currentOpeningHours:openNow===undefined?{}:{openNow}});
   return Response.json({places:[
    ...(provideOpen?[option('810','Open Fixture',true)]:[]),
    ...(provideOpen?[{...option('815','Wrong Street Fixture',true),formattedAddress:'5 Westgate, Wakefield WF1 1AA'}]:[]),
    ...(provideOpen?[
      {...option('851','Pickup Fixture',true),formattedAddress:'10 Wood St, Wakefield WF1 2ED',dineIn:false,takeout:true,primaryType:q.includedType==='meal_takeaway'?'meal_takeaway':'restaurant'},
      {...option('852','No Dining Evidence',true),formattedAddress:'12 Wood St, Wakefield WF1 2ED',dineIn:undefined,takeout:undefined},
      {...option('853','Duplicate One',true),formattedAddress:'18 Wood St, Wakefield WF1 2ED',dineIn:true,takeout:true},
      {...option('854','Duplicate Two',true),formattedAddress:'18 Wood Street, Wakefield WF1 2ED',dineIn:true,takeout:true},
      {...option('856','Munchiz Wakefield',true),formattedAddress:'16 Wood St, Wakefield WF1 2ED',dineIn:true,takeout:true},
      {...option('855','Qubana',true),formattedAddress:'1-3 Wood St, Wakefield WF1 2EL',dineIn:undefined}
    ]:[]),
    option('820','Closed Fixture',false),option('830','Unknown Fixture',undefined),
    option('840','Leeds Fixture',true,{latitude:53.8,longitude:-1.55})
   ]});
  }
  return Response.json({places:q.pageSize===1?[{location:loc}]:places});
 }
 return new Response('',{status:404});
};
async function ask(q,prior){
 const messages=[...(prior?.messages??[]),{role:'user',content:q}];
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'POST',headers:{origin:'https://www.askwakefield.co.uk','x-forwarded-for':'menu-'+ ++i},body:{messages,stateToken:prior?.stateToken??null}},res);
 assert.equal(res.code,200,q);
 return {...res.body,messages:[...messages,{role:'assistant',content:res.body.reply}]};
}
try{
 let turn;
 for(const q of ["Gyros", "Gyros brother", "Places to eat", "Gyros Bros"]){
  turn=await ask(q,turn);
  assert.match(turn.reply,/Gyros Bros/);
  assert.doesNotMatch(turn.reply,/KRA:FT|Neptune Diner|couldn’t match/);
  if(q!=="Places to eat"){assert.match(turn.reply,/34 Wood Street[\s\S]*gyrosbrosbooking\.com/);assert.equal(turn.state.selectedName,"Gyros Bros");}
 }
 const fresh=await ask('Gyros Bros?');
 assert.match(fresh.reply,/34 Wood Street/);
 const position=await ask('Where can I get gyros in Wakefield?');
 assert.match(position.reply,/Gyros Bros/);
 const coffee=await ask('Where can I get good food or coffee in Wakefield?');
 assert.match(coffee.reply,/KRA:FT/);
 for(const [query,pattern] of [
  ['Lost Property bar Wakefield',/Lost Property[\s\S]*3 Albion Court[\s\S]*experiencewakefield/],
  ['Paitre deli',/Paître[\s\S]*83 Westgate/],
  ['Stir Day and Night',/Stir Day & Night[\s\S]*4 Wood Street/],
  ['Haus gift shop',/Haus Gift Shop[\s\S]*41 Northgate/],
  ['Haus Coffee',/Haus Coffee & Plants[\s\S]*45 Northgate/],
 ]) {
  for(const prior of [undefined, fresh]){
   const match=await ask(query,prior);
   assert.match(match.reply,pattern,query);
   assert.doesNotMatch(match.reply,/Gyros Bros/,query);
  }
 }
 const miss=await ask('What about Amber Fox Bistro?',fresh);
 assert.match(miss.reply,/couldn’t verify a listing for “Amber Fox Bistro”/);
 assert.doesNotMatch(miss.reply,/Gyros Bros|KRA:FT/);
 assert.equal(miss.state.selectedName,null);
 const realFollow=await ask('Is it open now?',fresh);
 assert.match(realFollow.reply,/Gyros Bros[\s\S]*couldn’t refresh/);
 const book=await ask('Where can I book?',fresh);
 assert.match(book.reply,/Gyros Bros[\s\S]*can’t check live availability/);
 const goodFood=await ask('Where can I go for good food in Wakefield?');
 assert.match(goodFood.reply,/Gyros Bros/);
 assert.doesNotMatch(goodFood.reply,/KRA:FT|Wired Whippet/);
 const noHours=await ask('Is Paître open now?',fresh);
 assert.match(noHours.reply,/Paître[\s\S]*couldn’t refresh/);
 assert.doesNotMatch(noHours.reply,/Gyros Bros|Open Fixture/);
 const open=await ask('Any restaurants open now in Wakefield city centre?');
 assert.match(open.reply,/listed open now[\s\S]*Open Fixture[\s\S]*kitchen/);
 assert.doesNotMatch(open.reply,/Closed Fixture|Unknown Fixture|Leeds Fixture/);
 const openFollow=await ask('Anything open now?',await ask('Places to eat in Wakefield city centre'));
 assert.match(openFollow.reply,/Open Fixture/);
 const street=await ask('Any restaurants open now on Wood Street?');
 assert.match(street.reply,/on Wood Street[\s\S]*Open Fixture/);
 assert.doesNotMatch(street.reply,/Wrong Street Fixture|Pickup Fixture|No Dining Evidence|Duplicate One|Duplicate Two|Munchiz Wakefield/);
 assert.match(street.reply,/Sit-down restaurants[\s\S]*Qubana[\s\S]*https:\/\/www.qubana.co.uk\/contact/);
 assert.deepEqual(street.followups,["Try a wider area"]);
 for(const wording of ["Yes", "Yes please", "Try a wider area"]) {
  const wide=await ask(wording,street);
  assert.match(wide.reply,/Sit-down restaurants in Wakefield city centre, listed open now[\s\S]*Wrong Street Fixture/,wording);
  assert.doesNotMatch(wide.reply,/verify a listing for|Pickup Fixture|Duplicate/,wording);
  assert.equal(wide.state.area,"Wakefield city centre",wording);
  const district=await ask("Try a wider area",wide);
  assert.match(district.reply,/Sit-down restaurants in the Wakefield district, listed open now/);
  assert.doesNotMatch(district.reply,/try a wider area|Leeds Fixture/);
  const all=await ask("Try a wider area",district);
  assert.match(all.reply,/already checked across the Wakefield district/);
 }
 const ack=await ask("Yes",fresh);
 assert.doesNotMatch(ack.reply,/verify a listing for/);
 const filteredAgain=await ask('Anything else open now?',street);
 assert.match(filteredAgain.reply,/Sit-down restaurants/);
 assert.doesNotMatch(filteredAgain.reply,/Pickup Fixture|Duplicate/);
 const takeaway=await ask('Any takeaways open now on Wood Street?');
 assert.match(takeaway.reply,/Takeaway options[\s\S]*Pickup Fixture/);
 assert.doesNotMatch(takeaway.reply,/Open Fixture|Duplicate One|Duplicate Two|No Dining Evidence|Munchiz Wakefield/);
 assert.ok([...diningMasks].some(mask=>mask.includes('places.dineIn')));
 assert.ok([...diningMasks].some(mask=>mask.includes('places.takeout')));
 const leeds=await ask('Any restaurants open now in Leeds?');
 assert.match(leeds.reply,/outside that area/);
 assert.doesNotMatch(leeds.reply,/Fixture/);
 const otherAfterVenue=await ask('Anything else open now?',fresh);
 assert.match(otherAfterVenue.reply,/Open Fixture/);
 assert.doesNotMatch(otherAfterVenue.reply,/Gyros Bros/);
 const openAsk=await ask('Is anything open now?');
 assert.match(openAsk.reply,/somewhere to eat, a café, or something else/);
 provideOpen=false;
 const noOpen=await ask('Any restaurants open now in Wakefield city centre?');
 assert.match(noOpen.reply,/couldn’t verify any sit-down restaurants listed as open now/);
 assert.doesNotMatch(noOpen.reply,/Gyros Bros|KRA:FT|Closed Fixture|Unknown Fixture/);
 assert.ok(nowSearches >= 3);
 assert.equal(aiCalls,0);
}finally{globalThis.fetch=original;}
console.log('Short dish and venue terms, restaurant-only retrieval and unchanged coffee discovery passed.');
