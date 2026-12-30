import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runChatPipeline } from "../lib/chat/runtime.js";
import { places, urls, closedOn } from "../lib/chat/residentCalendar.ts";
const questions = JSON.parse(readFileSync("docs/residents/questions.json"));
const Original = Date;
let now = "2026-12-30T16:34:00Z";
globalThis.Date = class extends Original {
  constructor(...args) {
    super(...(args.length ? args : [now]));
  }
  static now() {
    return Original.parse(now);
  }
};
let html = "";
globalThis.fetch = async () => new Response(html, { status: html ? 200 : 503 });
const ask = (q, s) => runChatPipeline([{ role: "user", content: q }], s);
assert.ok(places.length >= 100);
assert.equal(new Set(places.map((p) => p.name)).size, places.length);
for (const town of [
  "Normanton",
  "Knottingley",
  "South Kirkby",
  "Horbury",
  "Featherstone",
  "Ossett",
  "Hemsworth",
  "Pontefract",
  "Castleford",
  "Wakefield",
])
  assert.ok(places.filter((p) => p.town === town).length >= 5, town);
for (const p of places)
  assert.ok(p.checked && p.url.startsWith("https://") && p.category && p.town);
for (const [mode, continuing] of [
  ["fresh", false],
  ["continuing", true],
]) {
  let state,
    seen = new Set();
  for (const [i, q] of questions.entries()) {
    const r = await ask(q, continuing ? state : null);
    state = r.state;
    assert.ok(r.reply.trim(), mode + " " + (i + 1));
    assert.doesNotMatch(r.reply, /Not stated on official source|\(undefined\)/);
    if (i === 4)
      assert.match(
        r.reply,
        /Denby Dale Road[\s\S]*Within published hours[\s\S]*17:00[\s\S]*Permit/i,
      );
    if (i === 7) {
      assert.match(
        r.reply,
        /Free plan for Saturday 2 January 2027[\s\S]*9:30am/,
      );
      assert.deepEqual(state.ages, [5, 9]);
    }
    if (i === 8) {
      assert.doesNotMatch(r.reply, /Museum/);
      assert.match(
        r.reply,
        /31 December 2026[\s\S]*Hepworth[\s\S]*10am to 4pm[\s\S]*free/,
      );
    }
    if (i === 9) assert.match(r.reply, /buggy[\s\S]*café[\s\S]*Which day/);
    if (i === 10) assert.match(r.reply, /Free plan[\s\S]*Sandal Castle/);
    if (i === 11) assert.match(r.reply, /Oakhill[\s\S]*01977 723923/);
    if (i === 12)
      assert.match(r.reply, /Cluntergate[\s\S]*4 January 2027[\s\S]*10am/);
    if (i === 14)
      assert.match(
        r.reply,
        /Broken Bridge[\s\S]*free Wi-Fi[\s\S]*guidance on laptops[\s\S]*Cromwells/,
      );
    if (i === 15) {
      assert.match(r.reply, /Twisted Tree[\s\S]*Whitwood[\s\S]*for 6/);
      assert.doesNotMatch(r.reply, /coffee|time are you/i);
    }
    if (i === 16) assert.match(r.reply, /no evening opening/);
    if (i === 17)
      assert.match(
        r.reply,
        /York Knights[\s\S]*DIY Kitchens Stadium[\s\S]*8 January 2027[\s\S]*19:30/,
      );
    if (i >= 18) {
      assert.equal(r.sources.length, 3);
      if (continuing)
        for (const source of r.sources)
          assert.ok(!seen.has(source.url), source.url);
    }
    r.sources.forEach((source) => seen.add(source.url));
  }
}
for (const town of ["Wakefield", "Pontefract", "Castleford"]) {
  assert.equal(closedOn(town + " Museum", "2027-01-03"), true);
  assert.equal(closedOn(town + " Museum", "2027-01-04"), false);
  assert.match(
    (await ask("Is " + town + " Museum open tomorrow?")).reply,
    /Closed on Thursday 31 December/,
  );
}
const pram = await ask(questions[9]);
assert.match((await ask("Tomorrow", pram.state)).reply, /8:30am to 2:30pm/);
assert.match(
  (await ask("Pram walk with a cafe tomorrow")).reply,
  /8:30am to 2:30pm/,
);
assert.match((await ask("Parks in South Kirkby")).reply, /Northfield/);
assert.match(
  (await ask("When do Castleford Tigers play next?")).reply,
  /Barrow Raiders/,
);
const story = (day) =>
  '<details><div class="titleDiv">Storytime</div><div class="datesDiv">' +
  day +
  '</div><div class="startTimeDiv">10am</div><div class="endTimeDiv">10:30am</div> Under 5s Free: Yes Booking required: No Location: Featherstone Library</details>';
const oldFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const period = new URL(url).searchParams.get("defaultDateRange");
  return new Response(
    story("31 Dec 2026") +
      (period === "In next month" ? story("7 Jan 2027") : ""),
  );
};
assert.match((await ask(questions[11])).reply, /7 January 2027/);
globalThis.fetch = oldFetch;
now = "2026-12-31T11:00:00Z";
assert.match((await ask("Pram walk with a cafe tomorrow")).reply, /closed/i);
now = "2027-01-01T11:00:00Z";
assert.match((await ask(questions[4])).reply, /Closed for the holiday/);
now = "2027-01-03T16:30:00Z";
assert.match(
  (await ask(questions[8])).reply,
  /4 January 2027[\s\S]*Wakefield Museum[\s\S]*9am/,
);
now = "2027-01-04T17:00:00Z";
const item = {
  Name: "Box Fit",
  StartUtc: "2027-01-04T18:30:00Z",
  SiteId: "SL",
  TypeInd: "class",
};
html =
  '<input id="timetable-data" value=\'' +
  JSON.stringify([
    {
      Date: "2027-01-04",
      Evening: [
        item,
        { ...item, Name: "Yoga", Cancelled: true },
        { ...item, Name: "Dance", SiteId: "AP" },
      ],
    },
  ]) +
  "'>";
const r = await ask(questions[16]);
assert.match(r.reply, /18:30 Box Fit/);
assert.doesNotMatch(r.reply, /Yoga|Dance/);
now = "2027-01-08T19:30:00Z";
assert.match((await ask(questions[17])).reply, /Bradford/);
assert.ok(urls.tg);
console.log(
  "Resident routing in 40 simulated turns, expiry, source conflicts and site filtering passed.",
);
