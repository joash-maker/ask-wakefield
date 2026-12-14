import assert from "node:assert/strict";
import { datedCalderParkHours } from "../lib/chat/reviewedLateCoffee.ts";
const html=(entries, h="Wakefield - Calder Park DT", escaped=true)=>{
 const json=JSON.stringify(entries);
 return '<h1>'+h+'</h1><script>'+ (escaped ? JSON.stringify(json) : json) + '</script>';
};
const today={open:true,openTime:"06:00:00",closeTime:"22:00:00",date:"2026-12-14T00:00:00.0000000"};
const when=(dt)=>new Date(dt);
assert.equal(datedCalderParkHours(html([today]),when("2026-12-14T05:00:00Z"),19*60).closes,1320);
assert.equal(datedCalderParkHours(html([today]),when("2026-12-14T18:00:00Z"),22*60),null);
assert.equal(datedCalderParkHours(html([today]),when("2026-12-14T18:13:00Z")).closes,1320);
for (const [input, whenAt] of [
 [html([today]),"2026-12-14T22:00:00Z"],
 [html([today]),"2026-12-15T18:00:00Z"],
 [html([today],"Wakefield Snowhill DT"),"2026-12-14T18:00:00Z"],
 [html([{...today,open:false}]),"2026-12-14T18:00:00Z"],
 [html([today,{...today,closeTime:"20:00:00"}]),"2026-12-14T18:00:00Z"],
]) assert.equal(datedCalderParkHours(input,when(whenAt)),null);
assert.equal(datedCalderParkHours(html([{...today,closeTime:"22:00:00",date:"2026-07-14T00:00:00"}]),when("2026-07-14T21:00:00Z")),null,"22:00 BST is already closing");

process.env.STATE_SIGNING_SECRET="late-coffee-fixture";
process.env.GOOGLE_PLACES_ENABLED="true";
process.env.GOOGLE_PLACES_API_KEY="fixture";
const {default:handler}=await import("../api/chat.js");
const realFetch=globalThis.fetch, RealDate=globalThis.Date;
let negative=false, operator=true, lookups=0, i=0;
const position={latitude:53.68,longitude:-1.50};
const row=(id,name,formattedAddress,primaryType,fields={})=>({
 id,displayName:{text:name},formattedAddress,primaryType,location:position,
 businessStatus:"OPERATIONAL",servesCoffee:true,currentOpeningHours:{openNow:true,periods:[{open:{day:1,hour:9},close:{day:1,hour:21}}],weekdayDescriptions:["Monday: 09:00–21:00"]},
 googleMapsUri:"https://maps.google.com/?cid="+id,...fields,
});
const cafe=row("c","City Coffee Shop","12 Northgate, Wakefield WF1 3BH","coffee_shop");
const distal=row("p","Pontefract Coffee Shop","8 Ropergate, Pontefract WF8 1LP","coffee_shop");
const restaurant=row("r","Smokehouse Fixture","19 Northgate, Wakefield WF1 3BH","restaurant");
const corner=row("ck","Corner Kitchen Café","1-3 High Street, Normanton WF6 2AD","cafe",{
 currentOpeningHours:{openNow:true,weekdayDescriptions:["Monday: 7:30 AM – 1:30 AM"],periods:[{open:{day:1,hour:7,minute:30},close:{day:2,hour:1,minute:30}}]}
});
const calder=row("cx","Starbucks Coffee","Plot 17 Calder Park, Wakefield WF2 7UA","coffee_shop",{businessStatus:"CLOSED_TEMPORARILY"});
globalThis.Date=class extends RealDate{
 constructor(...xs){super(...(xs.length ? xs : ["2026-12-14T18:13:00Z"]));}
 static now(){return new RealDate("2026-12-14T18:13:00Z").valueOf();}
};
globalThis.fetch=async (input,opt={})=>{
 const u=String(input);
 if(u==="https://www.starbucks.co.uk/store-locator/16939"){
  lookups++;
  return operator ? new Response(html([today])) : new Response("",{status:503});
 }
 if(u.includes("places.googleapis.com")){
  const q=JSON.parse(opt.body);
  if(q.pageSize===1) return Response.json({places:[{location:position}]});
  return Response.json({places:[restaurant,cafe,distal,corner,...(negative?[calder]:[])]});
 }
 return new Response("",{status:404});
};
async function ask(content){
 const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:"POST",headers:{origin:"https://www.askwakefield.co.uk","x-forwarded-for":"late-"+ ++i},body:{messages:[{role:"user",content}]}},res);
 assert.equal(res.code,200);
 return res.body.reply;
}
try {
 const result=await ask("Any coffee shops open right now?");
 assert.match(result,/Starbucks Calder Park drive-through[\s\S]*06:00–22:00[\s\S]*starbucks\.co\.uk[\s\S]*City Coffee Shop[\s\S]*Pontefract Coffee Shop/);
 assert.doesNotMatch(result,/Smokehouse Fixture|kitchen|Corner Kitchen/);
 const named=await ask("Any coffee shops open now near Denby Dale Road?");
 assert.match(named,/Calder Park and Durkar[\s\S]*Starbucks Calder Park/);
 assert.doesNotMatch(named,/Pontefract Coffee Shop|City Coffee Shop/);
 const remote=await ask("Any coffee shops open now in Pontefract?");
 assert.match(remote,/Pontefract Coffee Shop/);
 assert.doesNotMatch(remote,/Calder Park/);
 assert.equal(lookups,2);
 const after=await ask("Any coffee shops open after 7 pm?");
 assert.match(after,/hours extending past 7pm on Monday[\s\S]*Starbucks Calder Park[\s\S]*06:00–22:00[\s\S]*City Coffee Shop[\s\S]*Pontefract Coffee Shop/);
 assert.doesNotMatch(after,/listed open now|Smokehouse Fixture|Corner Kitchen|couldn’t confirm its Monday hours/);
 assert.equal((after.match(/06:00–22:00/g)||[]).length,1);
 const afterClose=await ask("Any coffee shops open after 10 pm?");
 assert.doesNotMatch(afterClose,/Calder Park/);
 const tomorrow=await ask("Any coffee shops open after 7 pm tomorrow?");
 assert.doesNotMatch(tomorrow,/Calder Park/);
 negative=true;
 const explicitClosure=await ask("Any coffee shops open right now?");
 assert.doesNotMatch(explicitClosure,/Calder Park/);
 negative=false; operator=false;
 const outage=await ask("Any coffee shops open right now?");
 assert.doesNotMatch(outage,/Calder Park/);
 assert.match(outage,/City Coffee Shop/);
} finally {globalThis.fetch=realFetch;globalThis.Date=RealDate;}
console.log("Late coffee check passed: first-party dates, city priority, category, scope, closure and outage.");
