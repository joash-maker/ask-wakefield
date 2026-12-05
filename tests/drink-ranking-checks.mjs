import assert from 'node:assert/strict';
import {preferCoffeeShops,checkMenus} from '../lib/outing-food.js';
const places=["McDonald's",'Starbucks','Burger King','Bob & Berts Wakefield'].map(name=>({id:name,name}));
const names=list=>list.map(p=>p.name);
assert.deepEqual(names(preferCoffeeShops(places,['hot_chocolate'])),['Starbucks','Bob & Berts Wakefield',"McDonald's",'Burger King']);
assert.deepEqual(preferCoffeeShops(places,['coffee']),places);
// A confirmed menu is worth more than the kind of business.
assert.equal(preferCoffeeShops([...places,{name:'KFC',hotChocolateMenu:true}],['hot_chocolate'])[0].name,'KFC');
// Food and plain coffee requests keep their existing order.
assert.deepEqual(preferCoffeeShops(places,['coffee','snack']),places);
assert.deepEqual(names(places)[0],"McDonald's",'The input order is not changed');
const lines=[];const log=console.info;console.info=line=>lines.push(line);
process.env.AW_MENU_BUDGET_MS='100';
const withSite=[{id:'a',name:'Cafe',website:'https://example.org'}];
assert.equal(await checkMenus(withSite,{call:()=>new Promise(()=>{})}),withSite);
await checkMenus(withSite,{call:async()=>({response:{ok:false},data:{}})});
await checkMenus(withSite,{});
// Prose around the JSON, split across blocks, no longer loses a proven menu.
const menu='https://example.org/menu';const realFetch=globalThis.fetch;
globalThis.fetch=async()=>new Response('<p>Hot chocolate with cream</p>');
process.env.AW_MENU_BUDGET_MS='7000';
const reply=text=>({call:async()=>({response:{ok:true},data:{stop_reason:'end_turn',content:[{type:'web_search_tool_result',content:[{url:menu}]},...text.map(t=>({type:'text',text:t}))]}})});
const proven=await checkMenus(withSite,reply(['Here is what I found:\n```json\n{"menus":[{"id":"a","url":"'+menu+'","quote":"Hot choco','late with cream"}]}\n```']));
assert.equal(proven[0].hotChocolateMenu,true);
assert.equal(await checkMenus(withSite,reply(['I could not find a menu.'])),withSite);
globalThis.fetch=realFetch;
console.info=log;
assert.match(lines[3],/stage=checked places=1 confirmed=1 stop=end_turn$/);
assert.match(lines[4],/stage=failed places=1 confirmed=0 error=SyntaxError stop=end_turn$/);
assert.match(lines[0],/^AW menu check \d+ms stage=timed-out places=1 confirmed=0$/);
assert.match(lines[1],/stage=provider-error/);
assert.match(lines[2],/stage=skipped/);
// The visitor-facing answer puts the coffee shop first.
const {answerPlannedOuting}=await import('../lib/outing-food.js');
const stop=(name,i)=>({id:'p'+i,name,sourceUrl:'https://maps.google.com/?cid='+i,sourceKind:'branch-listing',services:['coffee'],start:'07:00',end:'23:00',startMinute:420,endMinute:1380,dates:['2026-11-28']});
const context={card:{id:'e',title:'Winter Market'},dates:['2026-11-28'],start:'12:00',end:'22:00',area:'Wakefield'};
const answer=await answerPlannedOuting([{role:'user',content:'Where could we get a hot chocolate?'}],{constraints:{}},context,{needs:['hot_chocolate'],timing:'during',maxOptions:2},{discover:async()=>[stop("McDonald's",1),stop('Corner Cafe',2),stop('Starbucks',3)]},new Date('2026-11-28T15:00:00Z'));
assert.match(answer.reply,/Corner Cafe[^]*Starbucks/);assert.doesNotMatch(answer.reply,/McDonald/);
console.log('Drink ranking and menu timing checks passed.');
