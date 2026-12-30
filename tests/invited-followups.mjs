import assert from "node:assert/strict";
import { runChatPipeline } from "../lib/chat/runtime.js";
import { attachState, decodeState } from "../lib/chat/transport.js";
import { readFileSync } from "node:fs";
const q = JSON.parse(readFileSync("docs/residents/questions.json"));
const Native = Date;
let now = "2026-12-30T18:00:00Z";
globalThis.Date = class extends Native {
  constructor(...args) {
    super(...(args.length ? args : [now]));
  }
  static now() {
    return Native.parse(now);
  }
};
globalThis.fetch = async () => new Response("", { status: 503 });
async function turn(content, prior, legacy = false) {
  const messages = [...(prior?.messages || []), { role: "user", content }];
  const r = await runChatPipeline(messages, legacy ? null : prior?.state);
  const state = decodeState(attachState({ setHeader() {} }, r.state));
  return {
    state,
    reply: r.reply,
    messages: [...messages, { role: "assistant", content: r.reply }],
  };
}
const first = await turn(q[13]);
assert.match(first.reply, /Which town or village/);
for (const legacy of [true, false]) {
  const city = await turn("Wakefield", first, legacy);
  assert.match(
    city.reply,
    /closed through 1 January[\s\S]*Wakefield One[\s\S]*01924 305 376/,
  );
  assert.match(
    first.reply,
    /free Friday warm space.*noon to 3pm.*New Year’s Day is unconfirmed/,
  );
  assert.doesNotMatch(
    city.reply,
    /Which town|couldn’t match|Next Generation|free Friday/,
  );
  const pont = await turn("Pontefract", first, legacy);
  assert.match(
    pont.reply,
    /Pontefract Library[\s\S]*St Mary’s Community Project/,
  );
  assert.doesNotMatch(pont.reply, /Wakefield One/);
}
const next = await turn("Horbury", first);
assert.match(next.reply, /Mon 1pm to 3pm/);
assert.doesNotMatch(next.reply, /Mon 10am/);
assert.match(
  (await turn("Knottingley", first)).reply,
  /couldn’t confirm a warm space in Knottingley itself.*nearby Ferrybridge.*couldn’t verify its session times/,
);
for (const legacy of [false, true]) {
  const tots = await turn(q[11]);
  const swapped = await turn("What about Knottingley instead?", tots, legacy);
  assert.match(
    swapped.reply,
    /Knottingley.*Wild Tots.*couldn’t confirm.*01977 670953/,
  );
  assert.doesNotMatch(swapped.reply, /Featherstone|couldn’t match|Ferrybridge/);
  assert.match(
    (await turn("How about Featherstone instead?", swapped, legacy)).reply,
    /Oakhill/,
  );
  assert.match(
    (await turn("What about Horbury instead?", tots, legacy)).reply,
    /toddler session in Horbury/,
  );
  const bored = await turn(q[18]);
  for (const reply of [
    "Not those — something different",
    "Not those, something different",
    "Something different",
  ]) {
    const other = await turn(reply, bored, legacy);
    const links = (r) =>
      [...r.reply.matchAll(/\((https:[^)]+)\)/g)].map((m) => m[1]);
    assert.equal(new Set(links(other)).size, 3);
    assert.ok(links(other).every((url) => !links(bored).includes(url)));
  }
}
const bins = await turn(q[0], first);
assert.ok(!bins.state.constraints.awaitWarmTown);
assert.doesNotMatch((await turn("Wakefield", bins)).reply, /warm spaces/i);
const walk = await turn(q[9]);
assert.match(walk.reply, /Which day/);
assert.match(
  (await turn("Saturday", walk)).reply,
  /Saturday 2 January 2027[\s\S]*Pugneys[\s\S]*9am/,
);
assert.match(
  (await turn("Tomorrow", walk)).reply,
  /31 December[\s\S]*8:30am to 2:30pm/,
);
assert.match(
  (await turn(q[2])).reply,
  /can’t confirm live road closures[\s\S]*one.network\/custom\/wakefield/,
);
assert.match((await turn(q[14])).reply, /guidance on laptops[\s\S]*headphones/);
now = "2027-04-01T13:00:00Z";
assert.doesNotMatch(
  (await turn("Warm spaces in Wakefield")).reply,
  /31 March|10am to 3pm/,
);
console.log("Separate signed and history-only clarification tests passed.");
