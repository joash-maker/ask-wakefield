// The collector follows Experience Wakefield's listing pages, so an event on
// page 3 (like the Hepworth lantern workshop) reaches the catalogue.
import assert from 'node:assert/strict';
import {getSource} from '../lib/events/sources.js';
import {nextListingPage} from '../lib/events/parser.js';
import {collectSource} from '../lib/events/collector.js';
import {latestSnapshots} from '../lib/events/store.js';
const source=getSource('experience'),base='https://experiencewakefield.co.uk';
assert.equal(source.listingPages,15);
assert.equal(nextListingPage(`<a href="/whats-on/page/2/">Next</a>`,source,source.url),base+'/whats-on/page/2/');
assert.equal(nextListingPage(`<a href="/whats-on/page/2/">2</a><a href="/whats-on/page/4/">4</a>`,source,base+'/whats-on/page/3/'),base+'/whats-on/page/4/');
assert.equal(nextListingPage(`<a href="https://evil.test/whats-on/page/2/">Next</a>`,source,source.url),null);
const card=(slug,title,next)=>`<h3><a href="${base}/event/${slug}/">${title}</a></h3><p>Sun 06 Dec 2026</p>${next?`<a href="${next}">Next</a>`:''}`;
const pages={[source.url]:card('craft-brew','Craft Brew Festival','/whats-on/page/2/'),[base+'/whats-on/page/2/']:card('carols','Carols','/whats-on/page/3/'),[base+'/whats-on/page/3/']:card('family-workshop-festive-lantern-making','Family Workshop: Festive Lantern Making')};
const event=title=>`<html><head><script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Event',name:title,startDate:'2026-12-06',endDate:'2026-12-23',location:{name:'The Hepworth Wakefield'}})}</script></head><body><h1>${title}</h1><p>Sun 06 Dec 2026 - Wed 23 Dec 2026</p></body></html>`;
const read=[];const fetchPage=async u=>{read.push(u);if(pages[u])return pages[u];const t=Object.values(pages).join('').match(new RegExp(`${u.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}">([^<]+)`))?.[1];return event(t||'Event');};
const db={events:[],runs:[],reviews:[]};const store={async load(){return structuredClone(db);},async saveRun(run,events){db.runs.push(structuredClone(run));db.events.push(...events.map(e=>({runId:run.id,sourceId:run.sourceId,event:e})));return run;}};
const run=await collectSource('experience',{store,now:new Date('2026-12-05T05:00:00Z'),fetchPage});
assert.equal(run.listingPages,3);assert.equal(run.discovered,3);
assert.ok(latestSnapshots(db).some(e=>/Lantern/.test(e.title)),'Page 3 event reaches the catalogue');
// A tight time budget stops cleanly and leaves the rest for the next night.
const db2={events:[],runs:[],reviews:[]};const store2={...store,async load(){return structuredClone(db2);},async saveRun(r,ev){db2.runs.push(r);return r;}};
const short=await collectSource('experience',{store:store2,now:new Date('2026-12-05T05:00:00Z'),fetchPage,budgetMs:-1});
assert.ok(short.errors.some(e=>/Time budget/.test(e.message)));assert.equal(short.status,'failed','Nothing read means the previous snapshot is kept');
console.log('PASS listing pages');
