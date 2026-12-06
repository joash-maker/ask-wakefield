import assert from 'node:assert/strict';
import fs from 'node:fs';
const NativeDate = Date;
let now = '2026-11-26T19:26:00Z';
let findAlternate = false;
const menuCandidates = [];
globalThis.Date = class extends NativeDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return NativeDate.parse(now); }
};
Object.assign(process.env, { ANTHROPIC_API_KEY: 'fixture', GOOGLE_PLACES_API_KEY: 'fixture', AW_EVENT_CATALOGUE_ENABLED: 'false', AI_OPEN_CHAT_ENABLED: 'false' });
const market = fs.readFileSync(new URL('./fixtures/tileyard-christmas-2026.html', import.meta.url), 'utf8');
const source = 'https://experiencewakefield.co.uk';
const events = [
  ['City Evening Concert', 'Thu 26 November 2026', '19:30 - 21:00', 'Wakefield Cathedral'],
  ['City Saturday Workshop', 'Sat 28 November 2026', '12:00 - 14:00', 'The Art House'],
  ['District Saturday Workshop', 'Sat 28 November 2026', '12:00 - 14:00', 'Pontefract Castle'],
  ['City Later Concert', 'Thu 17 December 2026', '19:30 - 21:00', 'Wakefield Cathedral'],
  ['City Next Saturday Workshop', 'Sat 12 December 2026', '12:00 - 14:00', 'The Art House'],
];
const place = (name, id) => ({ id, displayName: { text: name }, businessStatus: 'OPERATIONAL', websiteUri: 'https://example.com', formattedAddress: '1 Test Street, Wakefield WF1 1AA', location: { latitude: 53.6766, longitude: -1.4905 }, servesCoffee: true, googleMapsUri: 'https://maps.google.com/?cid=' + id,
  currentOpeningHours: { periods: [{ open: { day: 4, hour: 8, minute: 0, date: { year: 2026, month: 11, day: 26 } }, close: { day: 4, hour: 22, minute: 0, date: { year: 2026, month: 11, day: 26 } } }] } });
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('tileyard-north-christmas-market')) return new Response(market);
  if (u === source + '/whats-on/') return new Response('<html><body>' + events.map(([name, date, time, venue], index) => `<h3><a href="${source}/event/benchmark-${index}/">${name}</a></h3><p>Calendar ${date}</p><p>Clock ${time}</p><p>Map pin ${venue}</p>`).join('') + '</body></html>');
  const record = u.match(/\/event\/benchmark-(\d+)\//);
  if (record) {
    const [name, date, time, venue] = events[Number(record[1])];
    return new Response(`<h1>${name}</h1><p>${date} ${time} ${venue}</p><h2>About</h2><p>A local event.</p>`);
  }
  if (u.includes('places.googleapis.com')) {
    const places = [place('Evening Café', '1'), place('Late Coffee', '2')];
    if (findAlternate) places.push(place('Riverside Cocoa', '3'));
    return Response.json({ places });
  }
  if (u.includes('anthropic.com')) {
    const request = JSON.parse(init.body);
    if (request.system?.startsWith('OUTING_MENU_CHECK_V2')) {
      menuCandidates.push(JSON.parse(request.messages[0].content).map(p => p.id));
      return Response.json({ content: [
        { type: 'web_search_tool_result', content: [{ url: 'https://example.com/menu' }] },
        { type: 'text', text: JSON.stringify({ menus: [{ id: '3', url: 'https://example.com/menu', quote: 'Classic hot chocolate with milk' }] }) },
      ] });
    }
  }
  if (u === 'https://example.com/menu') return new Response('<html><body>Classic hot chocolate with milk</body></html>');
  return new Response('not found', { status: 404 });
};
const { default: handler } = await import('../api/chat.js');
let id = 0;
async function ask(q, prior) {
  const messages = [...(prior?.messages || []), { role: 'user', content: q }];
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ method: 'POST', headers: { 'x-forwarded-for': 'city-benchmark-' + ++id }, socket: {}, body: { messages, stateToken: prior?.stateToken } }, res);
  assert.equal(res.code, 200);
  return { ...res.body, messages: [...messages, { role: 'assistant', content: res.body.reply }] };
}
const parking = await ask("Would there be any coffee shops open, and what's the best place for parking at Tileyard North Christmas Market tonight?");
const cocoa = await ask('Where else could we get a hot chocolate?', parking);
findAlternate = true;
const alternate = await ask('Where else could we get a hot chocolate?', parking);
findAlternate = false;
const city = await ask("What's happening in the heart of Wakefield?", cocoa);
const saturday = await ask('What about Saturday?', city);

now = '2026-12-06T17:20:00Z';
const tonight = await ask("What's on in Wakefield tonight?");
const cityTonight = await ask("What's happening in the heart of Wakefield?", tonight);
const nextSaturday = await ask('What about Saturday?', cityTonight);
assert.match(parking.reply, /Tileyard North car park/);
assert.match(cocoa.reply, /haven’t found another place.*confirm serves hot chocolate/i);
assert.match(alternate.reply, /Riverside Cocoa/);
assert.doesNotMatch(alternate.reply, /Evening Café|Late Coffee/);
assert.deepEqual(menuCandidates, [['3']]);
assert(alternate.sources.some(source => source.url === 'https://example.com/menu'));

assert.match(city.reply, /City Evening Concert/);
assert.equal(city.state.area, 'Wakefield city centre');
assert.match(saturday.reply, /City Saturday Workshop/);
assert.doesNotMatch(saturday.reply, /District Saturday Workshop|City Evening Concert/);
assert.doesNotMatch(tonight.reply, /City Later Concert/);
assert.match(nextSaturday.reply, /City Next Saturday Workshop/);
console.log('City-centre outing benchmark passed.');
