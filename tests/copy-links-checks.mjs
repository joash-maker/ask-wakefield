import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// Wiring checks
assert.match(index, /function messagePlainText/);
assert.match(index, /function appendCopyLink/);
assert.match(index, /copyPlainText\(messagePlainText\(bWrap\)/);
assert.match(index, /Could not copy\. Check browser permissions/);
assert.doesNotMatch(index, /navigator\.clipboard\.writeText\(reply\)/);
assert.doesNotMatch(index, /body\.innerText\.trim\(\)/);

// Pure copy of the link rule used by the page
function appendCopyLink(label, url, seen, parts) {
  const cleanLabel = String(label || '').replace(/\s+/g, ' ').trim();
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) {
    if (cleanLabel) parts.push(cleanLabel);
    return;
  }
  if (seen.has(cleanUrl)) {
    if (cleanLabel && cleanLabel !== cleanUrl) parts.push(cleanLabel);
    return;
  }
  seen.add(cleanUrl);
  parts.push(cleanLabel && cleanLabel !== cleanUrl ? cleanLabel + ': ' + cleanUrl : cleanUrl);
}

const seen = new Set();
const parts = [];
appendCopyLink('Event details', 'https://wxwakefield.co.uk/event/beer', seen, parts);
appendCopyLink('Event details', 'https://wxwakefield.co.uk/event/beer', seen, parts);
appendCopyLink('Beer Festival — official event page', 'https://wxwakefield.co.uk/event/beer', seen, parts);
appendCopyLink('Another event', 'https://experiencewakefield.co.uk/event/2', seen, parts);
assert.equal(parts[0], 'Event details: https://wxwakefield.co.uk/event/beer');
assert.equal(parts.filter(p => p.includes('https://wxwakefield.co.uk/event/beer')).length, 1);
assert.equal(parts.at(-1), 'Another event: https://experiencewakefield.co.uk/event/2');

console.log('copy-links-checks: passed');

// Exercise the actual formatter and both copy entry points with the markup
// produced for a dated answer. CSS layout must not create transcript breaks.
const vm = await import('node:vm');
const {load} = await import('cheerio');
const $ = load('<div id="chat"><div class="msg"><div class="msg-label">You</div><div class="msg-text">Tomorrow</div></div><div class="msg"><div class="msg-label">Ask Wakefield</div><div class="msg-text result-bubble"><p class="result-note">For Wednesday 9 December 2026:</p><article class="event-result"><h3>Beauty and the Beast 2026</h3><div class="event-meta">Theatre Royal Wakefield · Starts 10:00 or 18:00 · BSL signed</div><div class="event-actions"><a href="https://theatre.example/event">Check tickets</a><button>Parking</button></div></article><details class="result-more"><summary>Show more events</summary><article class="event-result"><h3>Winter crafts</h3><div class="event-meta">Wakefield Museum · Free</div></article></details><details class="result-more"><summary>Also running</summary><p>I haven’t confirmed that day’s opening.</p><article class="event-result"><h3>Festive Afternoon Tea</h3><div class="event-meta">The Hepworth Wakefield · until Saturday</div><div class="event-actions"><a href="https://gallery.example/event">Event details</a></div></article></details><p>Would you like a closer look?</p></div></div></div>');
function node(el) {
  if (!el) return null;
  const selection = $(el);
  return {
    nodeType: el.type === 'text' ? 3 : 1,
    tagName: el.name?.toUpperCase(),
    textContent: selection.text(),
    href: selection.attr('href'),
    classList: {contains: name => selection.hasClass(name)},
    querySelector: sel => node(selection.find(sel).get(0)),
    querySelectorAll: sel => selection.find(sel).toArray().map(node),
    get childNodes() {return (el.children || []).map(node);},
    get nextElementSibling() {return node(selection.next().get(0));},
  };
}
const clipboard = [];
const copyContext = {
  navigator: {clipboard:{writeText: async text => {clipboard.push(text);}}},
  msgsEl: node($('#chat').get(0)),
  document: {getElementById: () => ({innerHTML:'Copy'})},
  setTimeout() {},
};
vm.createContext(copyContext);
const copyCode = index.slice(index.indexOf('function copyTextToClipboard'),index.indexOf('// COPY EMBED'));
vm.runInContext(copyCode,copyContext);
const copied = vm.runInContext('messagePlainText(msgsEl.querySelectorAll(".msg")[1])',copyContext);
assert.match(copied,/For Wednesday 9 December 2026:\n\nBeauty and the Beast 2026\nTheatre Royal Wakefield · Starts 10:00 or 18:00 · BSL signed\nCheck tickets: https:\/\/theatre\.example\/event/);
assert.match(copied,/Winter crafts\nWakefield Museum · Free\n\nAlso running\nI haven’t confirmed that day’s opening\.\n\nFestive Afternoon Tea\nThe Hepworth Wakefield/);
assert.match(copied,/Event details: https:\/\/gallery\.example\/event\n\nWould you like a closer look/);
assert.doesNotMatch(copied,/Show more events|Parking/);
vm.runInContext('copyPlainText(messagePlainText(msgsEl.querySelectorAll(".msg")[1]));copyChatHistory()',copyContext);
assert.equal(clipboard[0],copied);
assert.equal(clipboard[1],'You:\nTomorrow\n\n'+copied);
console.log('Copy preserves separate event names, venues and sources in both individual replies and full chats.');
