import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from 'cheerio';
import {interior,applyShell} from '../scripts/sync-brand-shell.mjs';
const html=id=>readFileSync(new URL('../'+id+'.html',import.meta.url),'utf8');
const home=load(html('index'));
const homeTargets=home('.district-footer nav a').map((_,a)=>home(a).attr('href').replace(/^#/,'/#')).get();
assert.equal(homeTargets.length,11);
for(const id of interior){
 const raw=html(id), $=load(raw);
 assert.equal(applyShell(raw,id),raw,'Run node scripts/sync-brand-shell.mjs after updating the homepage header or footer');
 assert.equal($('.aw-interior-nav[aria-label="Main navigation"]').length,1,id);
 assert.equal($('.aw-interior-nav .wordmark').text(),'askwakefield.');
 assert.equal($('.aw-interior-nav .nav-ask').attr('href'),'/#assistant');
 assert.equal($('link[href^="/brand-shell.css"]').length,1,id);
 assert.equal($('footer .wordmark img').attr('alt'),'');
 assert.equal($('footer img').attr('src'),'/icons/rhubarb-stalk.svg');
 assert.equal($('footer [aria-current=page]').attr('href'),'/'+id);
 assert.deepEqual($('footer nav a').map((_,a)=>$(a).attr('href')).get(),homeTargets);
 assert.ok(!$('footer').text().includes('Wakefield from Sandal Castle'));
 assert.equal($('footer a[href^="/admin"]').length,0);
 assert.equal($('h1').length,1);
 assert.ok($('#page-content,#activity-filters').length);
}
assert.match(load(html('activities'))('footer').text(),/does not mean a provider has been inspected, accredited or endorsed/);
console.log('All nine interiors match the homepage navigation and footer and retain their own page landmark.');
