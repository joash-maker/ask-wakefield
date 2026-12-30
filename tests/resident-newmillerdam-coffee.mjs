import assert from "node:assert/strict";
import { runChatPipeline } from "../lib/chat/runtime.js";
import { places } from "../lib/chat/residentCalendar.ts";
const NativeDate = Date;
let now = "2026-12-30T11:30:00Z";
globalThis.Date = class extends NativeDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return NativeDate.parse(now); }
};
globalThis.fetch = async () => new Response("", { status: 503 });
const ask=(q,prev=null)=>runChatPipeline([{role:"user",content:q}],prev);
assert.equal(places.length,107);
for (const spelling of ["New Miller Dam","Newmillerdam","New-miller-dam"]) {
  const r=await ask("A walk around "+spelling+" – is there a café nearby?");
  assert.match(r.reply,/Newmillerdam Country Park[\s\S]*1.5-mile[\s\S]*Boathouse Newmillerdam/);
  assert.equal(r.state.area,"Newmillerdam");
  assert.ok(r.sources.some(s=>s.url.includes("boathousenewmillerdam.com")));
  assert.doesNotMatch(r.reply,/Pugneys|couldn’t verify a listing/);
  const tomorrow=await ask("What about tomorrow evening?",r.state);
  assert.match(tomorrow.reply,/31 December 2026[\s\S]*Newmillerdam[\s\S]*don't extend into the evening/);
  assert.equal(tomorrow.state.area,"Newmillerdam");
}
const r=await ask("Best coffee in Wakefield – somewhere I can sit with a laptop.");
assert.match(r.reply,/Vinyl Café North[\s\S]*CoffeeWrite[\s\S]*Wi-Fi[\s\S]*aren’t confirmed/);
assert.ok(r.sources.some(s=>s.url.includes("breakfast-and-brunch-wakefield")));
assert.ok(r.sources.some(s=>s.url.includes("coffeewritewakefield")));
assert.doesNotMatch(r.reply,/Mocca Moocho|Marmalade on the Square|free Wi-Fi/);
const swap=await ask("What about Pontefract?",r.state);
assert.equal(swap.state.area,"Pontefract");
assert.match(swap.reply,/Broken Bridge[\s\S]*free Wi-Fi/);
const back=await ask("What about Wakefield?",swap.state);
assert.match(back.reply,/Vinyl Café North[\s\S]*CoffeeWrite/);
const evening=await ask("What about tomorrow evening?",r.state);
assert.match(evening.reply,/31 December 2026[\s\S]*couldn’t verify an alternative/);
assert.equal(evening.state.area,"Wakefield");
assert.doesNotMatch(evening.reply,/couldn’t verify a listing/);
const nowLate=await (async()=>{now="2026-12-30T19:30:00Z";return ask("Any coffee shops open now to work on a laptop in Wakefield?");})();
assert.match(nowLate.reply,/Neither of my checked work-friendly café options/);
console.log("Newmillerdam aliases, source evidence, Wakefield laptop places, town and evening follow-ups passed.");
