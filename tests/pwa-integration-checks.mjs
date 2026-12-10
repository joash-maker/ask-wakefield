import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script);
const fn=html.slice(html.indexOf('function sendMessage('),html.indexOf('\nfunction sendMsg('));
const messages=[];let notices=0,request,removed=0;
const element=()=>({children:[],appendChild(child){this.children.push(child)},classList:{contains(){return false;},add(){}},style:{}});
const timers=new Map(),cleared=[];let timerId=0;
const ctx={mobileChat:{matches:false},chatGeneration:0,saveChat(){},setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>{cleared.push(id);timers.delete(id);},fmt:x=>x,isSending:false,sendBtn:{disabled:false},inputEl:{value:'Free things this weekend',focus(){}},chatWrap:element(),chipsGone:false,chipsEl:element(),chatHistory:[],msgsEl:{querySelectorAll(){return [{remove(){removed++}}]},appendChild(x){messages.push(x)},scrollTop:0,scrollHeight:0},escapeHtml:x=>x,document:{createElement:element},window:{__askWakefieldShowOffline(){notices++}},navigator:{onLine:false},XMLHttpRequest:function(){request=this;this.open=()=>{};this.setRequestHeader=()=>{};this.send=(body)=>{this.body=JSON.parse(body)}},stateToken:'signed-token'};
vm.createContext(ctx);vm.runInContext(fn+';sendMessage();',ctx);
assert.equal(ctx.inputEl.value,'Free things this weekend');assert.equal(ctx.isSending,false);assert.equal(ctx.sendBtn.disabled,false);assert.equal(ctx.chatHistory.length,0);assert.equal(messages.length,0);assert.equal(notices,1);
ctx.navigator.onLine=true;vm.runInContext('sendMessage();',ctx);
assert.equal(ctx.chatHistory.length,1);assert.equal(messages.length,2);assert.equal(request.body.stateToken,'signed-token');assert.equal(request.body.messages[0].content,'Free things this weekend');assert.equal(request.timeout,120000);const progress=[...timers].find(([,t])=>t.ms===12000);assert(progress);progress[1].fn();assert(messages[1].children[1].innerHTML.includes('checking the details'));request.ontimeout();assert(cleared.includes(progress[0]));assert.equal(ctx.isSending,false);
vm.runInContext('sendMessage();',ctx);request.responseText='bad JSON';request.status=200;request.onload();assert.equal(ctx.isSending,false);assert(messages.at(-1).children[1].innerHTML.includes('Something went wrong'));
const handlers={},deleted=[],cached=[],origin='https://example.test';let networkFails=false, fetchOptions;
const currentCache='ask-wakefield-shell-aw-release-unbuilt';
const swctx={
 URL, Request: class { constructor(path, options){this.path=path;assert.equal(options.cache,'reload');} },
 self:{location:{origin},addEventListener:(n,fn)=>handlers[n]=fn,skipWaiting(){},clients:{claim(){}}},
 caches:{
   keys:async()=>['ask-wakefield-shell-v0','ask-wakefield-shell-v1','ask-wakefield-shell-v2',currentCache,'unrelated-cache'],
   delete:async key=>deleted.push(key),
   open:async key=>{
     assert.equal(key,currentCache);
     return {addAll:async requests=>cached.push(...requests.map(r=>r.path)),match:async url=>{
       assert.equal(url,'/offline.html');return 'OFFLINE';
     }};
   }
 },
 fetch:async(req, options)=>{fetchOptions=options;if(networkFails)throw Error('Offline');return 'NETWORK'}
};
vm.createContext(swctx);vm.runInContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),swctx);
let pending;handlers.install({waitUntil:p=>pending=p});await pending;assert(cached.includes('/offline.html'));assert(cached.every(x=>!x.startsWith('/api/')));
handlers.activate({waitUntil:p=>pending=p});await pending;assert.deepEqual(deleted,['ask-wakefield-shell-v0','ask-wakefield-shell-v1','ask-wakefield-shell-v2']);
for(const req of [{method:'POST',url:origin+'/api/chat'},{method:'GET',url:origin+'/api/listings',mode:'navigate'},{method:'GET',url:'https://other.test/icon.png'}]){let intercepted=false;handlers.fetch({request:req,respondWith(){intercepted=true}});assert.equal(intercepted,false)}
const navigation=()=>{let response;handlers.fetch({request:{method:'GET',url:origin+'/',mode:'navigate'},respondWith:p=>response=p});return response};
assert.equal(await navigation(),'NETWORK');assert.equal(fetchOptions.cache,'no-store');networkFails=true;assert.equal(await navigation(),'OFFLINE');
const manifest=JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url)));
for(const icon of manifest.icons)assert(existsSync(new URL('..'+icon.src,import.meta.url)),icon.src);
for(const asset of cached)assert(existsSync(new URL('..'+asset,import.meta.url)),asset);
assert(html.includes('class="mobile-nav"'));assert(html.includes('Your district.'));assert(html.includes('--pwa-notice-bottom:calc(78px + env(safe-area-inset-bottom))'));
console.log('Integration checks passed: actual offline/reconnect send, service worker install/cleanup, API bypass, network/offline navigation, assets and redesign preservation.');

// A response from before New chat cannot overwrite a new conversation.
ctx.inputEl.value='New question';vm.runInContext('sendMessage();',ctx);
const stale=request;ctx.chatGeneration++;ctx.chatHistory=[];ctx.stateToken=null;ctx.isSending=true;
stale.status=200;stale.responseText=JSON.stringify({reply:'Old answer',stateToken:'old-token'});stale.onload();
assert.equal(ctx.chatHistory.length,0);assert.equal(ctx.stateToken,null);assert.equal(ctx.isSending,true);

assert(removed>0,'Sending a new question removes stale follow-up pills');

// The mobile bottom bar can overlap the input when a conversation expands
// or a tab restores it before the browser restores the page scroll.
const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const align = source.slice(source.indexOf('function alignMobileChat()'), source.indexOf('var chatHistory ='));
let inputBottom = 809;
const scrolls = [];
const mobile = vm.createContext({
  chatWrap: {classList:{contains:()=>true},getBoundingClientRect:()=>({top:247})},
  mobileChat:{matches:true},
  inputEl:{getBoundingClientRect:()=>({top:inputBottom-44,bottom:inputBottom})},
  document:{
    documentElement:{classList:{contains:()=>false}},
    querySelector:s=>s==='.mobile-nav'?{offsetHeight:63,getBoundingClientRect:()=>({top:737})}:{getBoundingClientRect:()=>({height:60})}
  },
  window:{innerHeight:800,scrollY:0,scrollTo:args=>scrolls.push(args)},
});
vm.runInContext(align+';alignMobileChat();',mobile);
assert.equal(scrolls.length,1,'Covered composer scrolls the chat under the header');
assert.equal(scrolls[0].top,179);
assert.equal(scrolls[0].behavior,'instant');
inputBottom=670;
vm.runInContext('alignMobileChat();',mobile);
assert.equal(scrolls.length,1,'A visible composer does not move the page');
mobile.mobileChat.matches=false;
inputBottom=809;
vm.runInContext('alignMobileChat();',mobile);
assert.equal(scrolls.length,1,'Desktop layout does not use mobile alignment');

// The café map destination uses the full address, not an ambiguous name alone.
// Verify the actual mobile rendering path decodes the URL query correctly.
const format = vm.createContext({});
const fmtSrc = html.slice(html.indexOf('function fmt(t)'),html.indexOf('function escapeHtml'));
vm.runInContext(fmtSrc,format);
const mapButton = format.fmt('[Show on map](https://www.google.com/maps/search/?api=1&query=KRA%3AFT%20Koffee%2C%20WF1%202ED)');
assert.match(mapButton,/class="chat-inline-link chat-map-link"/);
assert.match(mapButton,/api=1&amp;query=KRA%3AFT%20Koffee%2C%20WF1%202ED/);
assert.match(mapButton,/rel="noopener noreferrer">Show on map</);
