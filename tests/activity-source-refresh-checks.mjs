import assert from 'node:assert/strict';import fs from 'node:fs';import {load} from 'cheerio';import {ACTIVITY_DIRECTORY} from '../lib/activity-directory.js';
const $=load(fs.readFileSync('activities.html','utf8')),cards=$('article.card').toArray(),review=JSON.parse(fs.readFileSync('docs/site-scrutiny-2026-11-19/source-review.json','utf8'));
const refresh=JSON.parse(fs.readFileSync('docs/unified-pipeline/activity-evidence-2026-12-09.json','utf8'));
assert.equal(cards.length,20);assert.equal(review.length,20);
for(const [i,r] of ACTIVITY_DIRECTORY.entries()){
 const updated=r.name===refresh.name, evidence=updated?refresh:review[i];
 assert.equal(r.checkedOn,updated?refresh.checkedOn:'2026-11-19');
 assert.equal($(cards[i]).find('h3').text(),r.name);
 assert.equal($(cards[i]).find('.summary').text(),r.summary,'HTML and chat source record must not drift');
 assert($(cards[i]).find('.verified').text().includes(updated?'9 Dec':'19 Nov'));
 assert.equal(evidence.status,200);assert.equal(evidence.url,r.sourceUrl);
 assert.equal(evidence.publishedSummary,r.summary);assert(r.reviewScope);
}

assert.equal($(cards[8]).attr('data-age'),'unknown');assert.doesNotMatch($(cards[8]).find('.summary').text(),/women.s cricket|junior sessions/i);assert.equal($(cards[11]).attr('data-day'),'varies','One published occurrence does not establish a recurring weekday');assert.doesNotMatch($(cards[11]).find('.summary').text(),/19 November|16:00|free/);assert.equal($(cards[11]).attr('data-price'),'varies');assert.equal($(cards[17]).attr('data-price'),'varies');assert.match($(cards[17]).find('.summary').text(),/tuition fees separately/);assert($(cards[16]).attr('data-age').includes('5-11'),'Published 11-year-old eligibility must not disappear from the age band');assert(!$(cards[14]).attr('data-age').includes('adult'),'Do not carry unverified adult eligibility');
assert.doesNotMatch($('.hero-note').text(),/15 Sep/);
const measurements=JSON.parse(fs.readFileSync('docs/site-scrutiny-2026-11-19/responsive-results.json','utf8'));assert.equal(measurements.after.length,16);for(const r of measurements.after){assert(r.scrollWidth<=r.width,r.path+' overflow at '+r.width);assert.equal(r.smallInputs.length,0,r.path+' small form text at '+r.width);}
console.log('Source refresh checks passed: 20 reviewed records match HTML, unknown conditions remain unknown, and all 16 recorded CSS viewport checks passed.');
