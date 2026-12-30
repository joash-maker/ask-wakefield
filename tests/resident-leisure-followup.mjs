import assert from "node:assert/strict";
const RealDate = Date;
let now = "2026-12-30T20:12:00Z";
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return RealDate.parse(now); }
};
process.env.VERCEL_ENV = "preview";
process.env.STATE_SIGNING_SECRET = "resident-leisure-regression-test";
let html = "";
globalThis.fetch = async () => new Response(html, {status: html ? 200 : 503});
const {default:api} = await import("../api/chat.js");
let i = 0;
async function ask(q, prior) {
  const messages = [...(prior?.messages || []), {role:"user",content:q}];
  const res = {setHeader(){},status(code){this.code=code;return this},json(body){this.body=body;return this}};
  await api({method:"POST",headers:{"x-forwarded-for":"leisure-"+ ++i},body:{messages,stateToken:prior?.stateToken ?? null}},res);
  assert.equal(res.code,200,q);
  assert.ok(res.body.stateToken);
  assert.doesNotMatch(res.body.reply,/couldn’t match that to a local answer/);
  return {...res.body,messages:[...messages,{role:"assistant",content:res.body.reply}]};
}
const swim=await ask("Swimming tonight in Wakefield");
assert.match(swim.reply,/30 December 2026[\s\S]*closes at 4pm/);
assert.equal(swim.state.constraints.residentLeisureSwim,true);
assert.equal(swim.state.constraints.residentLeisureGym,false);
const tomorrow=await ask("What about tomorrow evening?",swim);
assert.match(tomorrow.reply,/31 December 2026[\s\S]*closes at 2pm[\s\S]*6:30am to 2pm/);
assert.match(tomorrow.reply,/Pool timetable/);
assert.equal(tomorrow.state.dateRange.from,"2026-12-31");
assert.equal(tomorrow.state.area,"Wakefield");
assert.ok(tomorrow.sources.some(s=>s.url.includes("christmas-and-new-year-opening-times")));
const both=await ask("Swimming times / a gym class tonight in Wakefield.");
assert.equal(both.state.constraints.residentLeisureSwim,true);
assert.equal(both.state.constraints.residentLeisureGym,true);
const bothTomorrow=await ask("What about tomorrow evening?",both);
assert.match(bothTomorrow.reply,/Pool timetable[\s\S]*Classes and booking/);
const fri=await ask("What about Friday?",bothTomorrow);
assert.match(fri.reply,/1 January 2027[\s\S]*closed all day/);
const direct=await ask("Swimming tomorrow evening in Wakefield");
assert.match(direct.reply,/31 December 2026[\s\S]*closes at 2pm/);
const gym=await ask("A gym class tonight in Wakefield");
const gymTomorrow=await ask("What about tomorrow evening?",gym);
assert.doesNotMatch(gymTomorrow.reply,/Pool timetable/);
assert.match(gymTomorrow.reply,/Classes and booking/);
// Future date uses that date's timetable, never today's or cancelled/other-site sessions.
now="2027-01-03T16:00:00Z";
const row={Name:"Box Fit",StartUtc:"2027-01-04T18:30:00Z",SiteId:"SL",TypeInd:"class"};
html='<input id="timetable-data" value=\''+JSON.stringify([
 {Date:"2027-01-03",Evening:[]},
 {Date:"2027-01-04",Evening:[row,{...row,Name:"Yoga",Cancelled:true},{...row,Name:"Dance",SiteId:"AP"}]}
])+'\'>';
const later=await ask("A gym class tonight in Wakefield");
const monday=await ask("What about tomorrow evening?",later);
assert.match(monday.reply,/4 January 2027[\s\S]*18:30 Box Fit/);
assert.doesNotMatch(monday.reply,/Yoga|Dance/);
html="";
const noData=await ask("A gym class tomorrow evening in Wakefield");
assert.match(noData.reply,/4 January 2027[\s\S]*couldn’t confirm a session for that evening/);
console.log("Signed API: holiday hours, exact bare day swap, activity retention, repeat refinement and dated timetable checks passed.");
