import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runChatPipeline } from "../lib/chat/runtime.js";

const questions = JSON.parse(
  readFileSync(new URL("../docs/residents/questions.json", import.meta.url)),
);
const NativeDate = Date;
let now = "2026-12-30T16:34:00Z";
globalThis.Date = class extends NativeDate {
  constructor(...args) {
    super(...(args.length ? args : [now]));
  }
  static now() {
    return NativeDate.parse(now);
  }
};
globalThis.fetch = async () => new Response("", { status: 404 });
const ask = (q, previous) =>
  runChatPipeline([{ role: "user", content: q }], previous);
let state;
for (const n of [1, 2, 3, 4, 5, 6, 7, 14, 19, 20]) {
  const result = await ask(questions[n - 1], state);
  state = result.state;
  if ([2, 4, 14].includes(n)) {
    assert.equal(result.reply, (await ask(questions[n - 1])).reply);
    assert.equal(result.verification, "trusted-navigation-v1");
  }
  if (n === 2)
    assert.match(result.reply, /Carter Street.*Sunday.*Merchant Gate/);
  if (n === 4) assert.match(result.reply, /15 February, back 22 February/);
  if (n === 6 || n === 7) {
    assert.equal(state.freeOnly, false);
    assert.equal(state.area, null);
    assert.equal(state.dateRange.start, "2027-01-02");
  }
  if (n === 7) {
    const plan = await ask(questions[7], state);
    assert.equal(plan.state.constraints.venueScope ?? null, null);
    assert.deepEqual(plan.state.ages, [5, 9]);
    assert.equal(plan.state.weekday, "saturday");
    assert.ok(plan.state.dateRange);
    assert.doesNotMatch(plan.reply, /matching listings at The Hepworth/);
  }
  if (n === 14)
    assert.match(
      result.reply,
      /10am to 3pm.*31 March 2027.*nearest warm space/,
    );
  if (n === 20)
    assert.match(
      result.reply,
      /30 December 2026.*3 January 2027[\s\S]*Thornes Park/,
    );
}
now = "2027-09-02T10:00:00Z";
assert.doesNotMatch((await ask(questions[3])).reply, /15 February/);
assert.doesNotMatch((await ask(questions[13])).reply, /10am to 3pm/);
