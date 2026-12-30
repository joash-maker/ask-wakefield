import assert from "node:assert/strict";
const RealDate = Date;
let now = "2026-12-30T20:30:00Z";
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return RealDate.parse(now); }
};
process.env.VERCEL_ENV = "preview";
process.env.STATE_SIGNING_SECRET = "essential-signposts-test-secret";
process.env.AI_COMPOSER_ENABLED = "true";
process.env.ANTHROPIC_API_KEY = "fixture";
let network = 0;
globalThis.fetch = async () => {network++; return new Response("",{status:503});};
const {default:api}=await import("../api/chat.js");
let counter=0;
async function ask(q, prior) {
  const messages=[...(prior?.messages||[]),{role:"user",content:q}];
  const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await api({method:"POST",headers:{"x-forwarded-for":"essential-"+ ++counter},body:{messages,stateToken:prior?.stateToken??null}},res);
  assert.equal(res.code,200,q); assert.ok(res.body.stateToken,q);
  return {...res.body,messages:[...messages,{role:"assistant",content:res.body.reply}]};
}
const cases=[
 ["E19","Where is the nearest defibrillator in Featherstone?",/^If someone has collapsed and is unresponsive, call 999 immediately[\s\S]*DefibFinder[\s\S]*Featherstone|^If someone has collapsed and is unresponsive, call 999 immediately[\s\S]*Featherstone[\s\S]*DefibFinder/,"defibfinder.uk"],
 ["E8","How do I report a pothole in Pontefract?",/street, nearby landmark[\s\S]*0345 8 506 506/,"potholes-and-damaged-pavements"],
 ["E9","How much is bulky waste collection in Wakefield?",/£35[\s\S]*three eligible household items/,"request-a-bulky-collection"],
 ["E10","How do I apply for a Blue Badge?",/£10[\s\S]*up to 12 weeks/,"apply-for-a-blue-badge"],
 ["E1","Is there a pharmacy open late in Castleford?",/Castleford[\s\S]*NHS Find a pharmacy[\s\S]*haven’t confirmed an open pharmacy[\s\S]*111/,"find-a-pharmacy"],
 ["E2","Any NHS dentists taking new patients in Wakefield?",/NHS Find a dentist[\s\S]*Wakefield[\s\S]*haven’t verified current NHS places/,"find-a-dentist"],
 ["E3","How do I register with a GP in Ossett?",/free[\s\S]*NHS Find a GP[\s\S]*do not need ID/,"how-to-register-with-a-gp-surgery"],
 ["E4","What bus goes from Wakefield to Leeds?",/Wakefield to Leeds[\s\S]*110[\s\S]*haven’t verified the next or last bus/,"ServiceNumber=110"],
 ["E5","What are the train times from Normanton?",/from Normanton[\s\S]*Normanton departures[\s\S]*haven’t confirmed a departure/,"live-trains/departures/normanton"],
 ["E6","Where is the food bank in Hemsworth?",/Hemsworth Food Pantry[\s\S]*07907 104687[\s\S]*holiday sessions and availability are unconfirmed/,"hemsworthfoodpantry.org.uk"],
 ["E18","How do I contact Citizens Advice in Wakefield?",/0808 812 7134[\s\S]*27 King Street[\s\S]*closed until Monday 4 January 2027/,"wakefielddistrictcab.co.uk"],
];
let state;
for (const [id,q,pattern,source] of cases) {
  const fresh=await ask(q);
  const continuing=await ask(q,state);
  for (const r of [fresh,continuing]) {
    assert.match(r.reply,pattern,id+" "+r.reply);
    assert.ok(r.sources.some(s=>s.url.includes(source)),id);
    assert.doesNotMatch(r.reply,/couldn’t match that|events search/i,id);
  }
  state=continuing;
}
const p=await ask(cases[4][1]);
const sunday=await ask("What about Sunday?",p);
assert.match(sunday.reply,/Castleford[\s\S]*3 January 2027[\s\S]*NHS Find a pharmacy/);
assert.equal(sunday.state.constraints.essentialMode,"pharmacy");
const back=await ask("What about coming back?",await ask(cases[7][1]));
assert.match(back.reply,/return bus from Leeds to Wakefield[\s\S]*110/);
const referral=await ask("Do I need a referral?",await ask(cases[9][1]));
assert.match(referral.reply,/Hemsworth Food Pantry[\s\S]*contact them directly[\s\S]*referrals/);
const explicit=await ask("Any NHS dentists accepting patients in Pontefract?",p);
assert.equal(explicit.state.constraints.essentialMode,"dentist");
assert.equal(explicit.state.area,"Pontefract");
const emergency=await ask("I need a defib now",state);
assert.match(emergency.reply,/^If someone has collapsed and is unresponsive, call 999 immediately/);
assert.equal(network,0,"No network or model calls for signposting");
now="2027-01-05T12:00:00Z";
assert.doesNotMatch((await ask(cases[10][1])).reply,/closed until Monday 4 January/);
console.log("11 essential-service questions in both signed-chat modes, three follow-ups, intent switch, emergency priority and holiday expiry passed. No model/network calls.");
