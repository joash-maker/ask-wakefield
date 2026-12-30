import assert from "node:assert/strict";

const NativeDate = Date,
  now = "2026-12-30T16:34:00Z";
globalThis.Date = class extends NativeDate {
  constructor(...a) {
    super(...(a.length ? a : [now]));
  }
  static now() {
    return NativeDate.parse(now);
  }
};
process.env.VERCEL_ENV = "preview";
process.env.VERCEL_GIT_COMMIT_REF = "preview/chat-signoff";
process.env.STATE_SIGNING_SECRET = "district-guide-fixture";
globalThis.fetch = async (input) =>
  String(input).endsWith("/robots.txt") ? new Response("User-agent: *\nAllow: /") :
  String(input) === "https://hepworthwakefield.org/whats-on/"
    ? new Response(
        '<a class="c-block-item" href="/whats-on/exhibition/"><h3 class="c-block-item__heading">Winter Sculpture</h3><p class="c-block-item__date">1 December 2026 – 25 April 2027</p></a>',
      )
    : new Response("", { status: 503 });
const { default: handler } = await import("../api/chat.js");
let turn = 0;
async function ask(q, prior) {
  const messages = [...(prior?.messages || []), { role: "user", content: q }];
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await handler(
    {
      method: "POST",
      headers: { "x-forwarded-for": "guide-" + ++turn },
      body: { messages, stateToken: prior?.stateToken ?? null },
    },
    res,
  );
  assert.equal(res.code, 200);
  assert(res.body.stateToken);
  return {
    ...res.body,
    messages: [...messages, { role: "assistant", content: res.body.reply }],
  };
}
const prompts = [
  "When are my bins collected in Wakefield?",
  "What's on at The Hepworth this weekend?",
  "Family day out tomorrow with a 5 year old, somewhere with parking",
  "Best coffee shop in Pontefract?",
  "I'm bored",
];
const bins = await ask(prompts[0]);
assert.match(
  bins.reply,
  /bincollections.*full postcode.*house number and street/,
);
const gallery = await ask(prompts[1], bins);
assert.equal(gallery.state.dateRange.start, "2027-01-02");
assert.equal(gallery.state.dateRange.end, "2027-01-03");
assert.match(
  gallery.reply,
  /Winter Sculpture[\s\S]*10am to 4pm[\s\S]*£14[\s\S]*Welcome Desk/,
);
const family = await ask(prompts[2], gallery);
assert.equal(family.reply, (await ask(prompts[2])).reply);
assert.equal(family.state.constraints.venueScope, null);
assert.deepEqual(family.state.ages, [5]);
assert.match(
  family.reply,
  /31 December 2026[\s\S]*Anglers Country Park[\s\S]*parking costs £1[\s\S]*Pugneys[\s\S]*New Year’s Eve/,
);
assert.equal(family.sources.length, 4);
assert.match(family.reply,/close at 2:30pm/);
for (const chip of family.followups) {
  const next = await ask(chip, family);
  assert.equal(next.state.dateRange.start, "2026-12-31");
  assert.deepEqual(next.state.ages, [5]);
  if (chip === "Indoors only")
    assert.doesNotMatch(next.reply, /Pugneys|Anglers/);
  else assert.doesNotMatch(next.reply, /Hepworth/);
}
const coffee = await ask(prompts[3], family);
assert.match(coffee.reply, /DJ’s Cafe[\s\S]*Cromwells/);
assert.doesNotMatch(coffee.reply, /What time are you/);
assert.equal(coffee.sources.length, 2);
const open = await ask(coffee.followups[0], coffee);
assert.doesNotMatch(open.reply, /DJ’s|Cromwells/);
assert(!open.followups.includes("Any others?"));
for (const q of [prompts[4], "Surprise me", "What should we do?"]) {
  const ideas = await ask(q, coffee);
  assert.equal(ideas.sources.length, 3);
  assert.match(
    ideas.reply,
    /Whereabouts/,
  );
  assert.equal(new Set(ideas.sources.map(s=>s.url)).size,3);
  assert.doesNotMatch(ideas.reply,/Anglers Country Park|Pugneys|Hepworth|Wakefield Museum|Pontefract Museum/);
  assert.equal(ideas.state.area, null);
  assert.equal(ideas.reply.split("?").length, 2);
}
const wider = await ask(gallery.followups[0], gallery);
assert.equal(wider.state.constraints.venueScope ?? null, null);
assert.equal(wider.state.dateRange.start, "2027-01-02");
const there = await ask("What about Saturday there?", gallery);
assert.equal(there.state.constraints.venueScope, "hepworth");
console.log("December audit conversation and fresh-chat replay passed.");
