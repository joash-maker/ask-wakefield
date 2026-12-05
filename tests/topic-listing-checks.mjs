// A topic question finds the matching live listing before any "can't confirm" fallback.
import assert from "node:assert/strict";
const NativeDate = Date, now = "2026-12-05T15:05:00Z";
globalThis.Date = class extends NativeDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return NativeDate.parse(now); } };
Object.assign(process.env, { ANTHROPIC_API_KEY: "t", AI_OPEN_CHAT_ENABLED: "true", AW_EVENT_CATALOGUE_ENABLED: "false" });
const listing = `<html><body><h3><a href="https://experiencewakefield.co.uk/event/family-workshop-festive-lantern-making/">Family Workshop: Festive Lantern Making</a></h3><div>Calendar Sun 06 Dec 2026 - Wed 23 Dec 2026</div><div>11:00 - 15:45</div><div>Map pin The Hepworth Wakefield</div><span>Free</span></body></html>`;
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (u.includes("anthropic.com")) return new Response(JSON.stringify({ content: [{ type: "text", text: "LOCAL" }] }));
  if (u === "https://experiencewakefield.co.uk/whats-on/") return new Response("<html><body></body></html>");
  if (u.startsWith("https://experiencewakefield.co.uk/?s=lantern")) return new Response(listing);
  if (u.endsWith("/event/family-workshop-festive-lantern-making/")) return new Response('<html><body><a href="https://hepworthwakefield.org/whats-on/family-workshop-festive-lantern-making/">Visit the website</a></body></html>');
  if (u.startsWith("https://hepworthwakefield.org/")) return new Response("<html><body><h1>Family Workshop</h1><p>Sunday 6, Sunday 20, Tuesday 22, Wednesday 23 December, drop-in 11am - 3.45pm (closed for lunch 1 - 1.30pm)</p><p>Suitable for families with children aged 2 - 12 years old</p><p>FREE with an exhibition ticket</p><p>On Sunday 20 December, our Festive Lantern Making workshop will start at 10am following on from our Brunch with Santa.</p></body></html>");
  return new Response("no", { status: 404 });
};
console.info = console.warn = console.error = () => {};
const { default: handler } = await import("../api/chat.js");
const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
await handler({ method: "POST", headers: { "x-forwarded-for": "t1" }, socket: {}, body: { messages: [{ role: "user", content: "Lantern making in Wakefield?" }] } }, res);
assert.equal(res.body.verification, "topic-listing-v1", res.body.reply);
assert.match(res.body.reply, /^Yes, The Hepworth Wakefield is running Family Workshop: Festive Lantern Making on Sunday 6, Sunday 20, Tuesday 22 and Wednesday 23 December/);
assert.doesNotMatch(res.body.reply, /Experience Wakefield lists|is listed from/);
assert.match(res.body.reply, /drop-in 11am to 3.45pm \(closed for lunch 1 to 1.30pm\)/);
assert.match(res.body.reply, /children aged 2 to 12/);
assert.match(res.body.reply, /On Sunday 20 December it starts at 10am/);
assert.match(res.body.reply, /free with an exhibition ticket/i);
assert.ok(res.body.sources.some((x) => x.url.includes("hepworthwakefield.org")));
assert.ok(res.body.sources[0].url.includes("festive-lantern-making"));
console.log("PASS topic listing");
