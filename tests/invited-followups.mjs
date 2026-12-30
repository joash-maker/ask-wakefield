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
    city.reply,
    /free Friday warm space.*noon to 3pm.*New Year’s Day is unconfirmed/,
  );
  assert.doesNotMatch(city.reply, /Which town|couldn’t match/);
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
  /Ferrybridge Community Centre/,
);
const bins = await turn(q[0], first);
assert.ok(!bins.state.constraints.awaitWarmTown);
assert.doesNotMatch((await turn("Wakefield", bins)).reply, /warm spaces/i);
const walk = await turn(q[9]);
assert.match(walk.reply, /Which day/);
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
