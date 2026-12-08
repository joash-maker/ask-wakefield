// After talking about the Tileyard market, "any other festivals?" must leave
// the market behind and the day already chosen, not repeat the market page.
import assert from "node:assert/strict";
import fs from "node:fs";
const NativeDate = Date, now = "2026-12-05T15:05:00Z";
globalThis.Date = class extends NativeDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return NativeDate.parse(now); } };
Object.assign(process.env, { ANTHROPIC_API_KEY: "t", GOOGLE_PLACES_API_KEY: "f", AI_OPEN_CHAT_ENABLED: "true", AW_EVENT_CATALOGUE_ENABLED: "false" });
const market = fs.readFileSync(new URL("./fixtures/tileyard-christmas-2026.html", import.meta.url), "utf8");
const prompts = [];
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (u.includes("anthropic.com")) {
    const p = String(JSON.parse(o.body).messages[0].content);
    prompts.push(p);
    return new Response(JSON.stringify({ content: [{ type: "text", text: /no date/.test(p) ? "I can't confirm other winter festivals right now. Experience Wakefield's what's on listings are the best place to check. Are you after markets, light trails or family events?" : "LOCAL" }] }));
  }
  if (/tileyard-north-christmas-market/.test(u)) return new Response(market);
  return new Response("no", { status: 404 });
};
console.info = console.warn = console.error = () => {};
const { default: handler } = await import("../api/chat.js");
let n = 0;
for (const follow of ["Are there winter festivals besides Light Up Wakefield?", "Any other festivals this winter?"]) {
  let prior;
  for (const q of ["Is the Tileyard market on today?", follow]) {
    const messages = [...(prior?.messages || []), { role: "user", content: q }];
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await handler({ method: "POST", headers: { "x-forwarded-for": "f" + ++n }, socket: {}, body: { messages, stateToken: prior?.stateToken } }, res);
    prior = { ...res.body, messages: [...messages, { role: "assistant", content: res.body.reply }] };
  }
  assert.equal(prior.verification, "open-chat-v1", follow + " -> " + prior.reply);
  assert.doesNotMatch(prior.reply, /Tileyard|For Saturday/i, follow);
}
console.log("PASS other events follow-up");
