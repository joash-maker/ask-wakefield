import assert from 'node:assert/strict';
import {checkComposition,composeResponse,composerEnabled,providerOrder} from '../lib/chat/composer.ts';
const draft=`If you’re heading to [Winter Market](https://example.org/market), it’s listed for 12:00–22:00 on Saturday 28 November.

The organisers advise using the Courtyard car park. Please check the car park signs for the parking terms.

I haven’t checked live spaces or evening closing times.

[Corner Cafe](https://example.org/cafe) lists coffee until 15:00.`;
const titles=['Winter Market','Corner Cafe'];
const keep='Please check the car park signs for the parking terms.\n\nI haven’t checked live spaces or evening closing times.';
const good=`I’d use the Courtyard car park for [Winter Market](https://example.org/market) on Saturday, listed 12pm to 10pm.\n\n${keep}\n\n[Corner Cafe](https://example.org/cafe) lists coffee until 3pm.`;
assert.equal(checkComposition(good,draft,titles),null);
const bad=(change,reason)=>assert.match(String(checkComposition(change,draft,titles)),reason,change);
bad(good+' It closes at 11pm.',/new-/);
bad(good+' Parking costs £3.',/new-/);
bad(good+' Postcode WF1 5JT.',/new-/);
bad(good+' The car park is free.',/new-claim:free/);
bad(good+' It is a short walk.',/new-claim:walk/);
bad(good+' Starbucks does it too.',/new-/);
bad(good+' Try the Hepworth as well.',/new-name/);
bad(good+' [Map](https://evil.example/x)',/new-url|changed-link/);
bad(good+' See www.evil.example now.',/new-url/);
bad(good.replace('https://example.org/cafe','https://example.org/market'),/changed-link/);
bad(good.replace('I haven’t checked live spaces or evening closing times.',''),/dropped-caveat/);
bad(good.replace('until 3pm','until 10pm'),/moved-time/);
bad('',/empty/);
bad(good.replace('[Corner Cafe](https://example.org/cafe) lists coffee until 3pm.','Coffee is listed until 3pm.'),/dropped-item/);

// Provider selection and fail-safe behaviour.
assert.equal(composerEnabled({}),false);
assert.equal(composerEnabled({VERCEL_ENV:'production'}),false);
assert.equal(composerEnabled({VERCEL_ENV:'preview'}),false);
assert.equal(composerEnabled({VERCEL_ENV:'preview',AI_COMPOSER_ENABLED:'true'}),true);
assert.equal(composerEnabled({VERCEL_ENV:'preview',AI_COMPOSER_ENABLED:'false'}),false);
const env={AI_COMPOSER_ENABLED:'true',ANTHROPIC_API_KEY:'a',OPENAI_API_KEY:'o',OPENAI_VERIFY_MODEL:'m'};
assert.deepEqual(providerOrder(env),['anthropic','openai']);
assert.deepEqual(providerOrder({...env,AI_PRIMARY_PROVIDER:'openai'}),['openai','anthropic']);
assert.deepEqual(providerOrder({...env,AI_FALLBACK_ENABLED:'false'}),['anthropic']);
assert.deepEqual(providerOrder({ANTHROPIC_API_KEY:'a',OPENAI_API_KEY:'o'}),['anthropic'],'No model name is invented');
const response={reply:draft,followups:[],sources:[]};
const retrieval={mode:'event-parking-food',candidateIds:['a'],records:titles.map(title=>({title,fields:{}})),context:{}};
const messages=[{role:'user',content:'Parking and coffee?'}];
const anthropic=text=>new Response(JSON.stringify({content:[{type:'text',text}]}));
const openai=text=>new Response(JSON.stringify({status:'completed',output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text}]}]}));
const run=async(handlers,state={restrictions:[]},r=retrieval)=>{
 const calls=[];
 globalThis.fetch=async url=>{const p=String(url).includes('anthropic')?'anthropic':'openai';calls.push(p);return handlers[p]();};
 return {...await composeResponse(response,r,state,messages,env),calls};
};
let a=await run({anthropic:()=>anthropic(good),openai:()=>{throw Error('unused');}});
assert.equal(a.composedBy,'anthropic');assert.equal(a.reply,good);assert.deepEqual(a.calls,['anthropic']);
for(const fail of [()=>new Response('',{status:529}),()=>{throw new DOMException('slow','TimeoutError');},()=>new Response(JSON.stringify({stop_reason:'max_tokens',content:[]}))]){
 a=await run({anthropic:fail,openai:()=>openai(good)});
 assert.equal(a.composedBy,'openai');assert.equal(a.reply,good);
}
// A rejected rewrite goes straight to the verified draft, with no second wait.
a=await run({anthropic:()=>anthropic(good+' It is free.'),openai:()=>openai(good)});
assert.equal(a.composedBy,'rules');assert.deepEqual(a.calls,['anthropic']);
a=await run({anthropic:()=>new Response('',{status:500}),openai:()=>openai('Open until midnight!')});
assert.equal(a.composedBy,'rules');assert.equal(a.reply,draft,'A useful verified answer is never replaced by an error');
for(const [state,r] of [[{restrictions:['allergy']},retrieval],[{restrictions:[]},{...retrieval,mode:'guidance'}],[{restrictions:[]},{...retrieval,candidateIds:[]}],[{restrictions:[]},{...retrieval,context:{closed:true}}]]){
 a=await run({},state,r);assert.equal(a.composedBy,'rules');assert.deepEqual(a.calls,[]);
}
// The model sees short references, and the real links come back.
let sent='';
globalThis.fetch=async(url,options)=>{sent=JSON.parse(options.body).messages[0].content;return anthropic(good.replace('(https://example.org/market)','(L1)').replace('[Corner Cafe](https://example.org/cafe)','[the cafe](L2)'));};
let masked=await composeResponse(response,retrieval,{restrictions:[]},messages,env);
assert.doesNotMatch(sent,/https:/);assert.equal(masked.composedBy,'anthropic');assert.equal(masked.reply,good);
for(const wrong of [good.replace('(https://example.org/market)','(L9)'),good.replace('[Winter Market](https://example.org/market)','[Winter Market](L2)')]){
 a=await run({anthropic:()=>anthropic(wrong)});assert.equal(a.composedBy,'rules',wrong);
}
console.log('Composer checks passed: invented facts rejected, caveats kept, provider fallback and safe default.');
