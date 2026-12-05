// Open questions about events with no date go to the friendly open reply,
// not to a "what day and type?" prompt or a failed lookup of a named event.
import assert from "node:assert/strict";
Object.assign(process.env, { ANTHROPIC_API_KEY: "t", AI_OPEN_CHAT_ENABLED: "true", AW_EVENT_CATALOGUE_ENABLED: "false" });
const prompts = [];
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (u.includes("anthropic.com")) {
    const b = JSON.parse(o.body);
    prompts.push(String(b.messages[0].content));
    return new Response(JSON.stringify({ content: [{ type: "text", text: "I can't confirm that yet. Experience Wakefield's what's on listings are the best place to check. Is it a one-off workshop or a drop-in?" }] }));
  }
  return new Response("no", { status: 404 });
};
console.info = console.warn = console.error = () => {};
const { default: handler } = await import("../api/chat.js");
let n = 0;
for (const q of ["What winter festivals feature lantern making?", "Are there winter festivals besides Light Up Wakefield?"]) {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: "POST", headers: { "x-forwarded-for": "o" + ++n }, socket: {}, body: { messages: [{ role: "user", content: q }] } }, res);
  assert.equal(res.body.verification, "open-chat-v1", q);
  assert.doesNotMatch(res.body.reply, /What day and type|couldn.t load the event page/i, q);
  assert.match(prompts.at(-1), /no date/i, q);
}
console.log("PASS open event questions");
