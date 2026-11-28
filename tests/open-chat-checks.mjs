import assert from 'node:assert/strict';
const NativeDate=Date,now='2026-11-28T14:30:00Z';globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.AI_COMPOSER_ENABLED='false';process.env.GOOGLE_PLACES_ENABLED='false';
const {openChatEnabled,checkOpenReply,LABEL}=await import('../lib/chat/openChat.ts');
assert.equal(openChatEnabled({}),false);assert.equal(openChatEnabled({VERCEL_ENV:'production'}),false);
assert.equal(openChatEnabled({VERCEL_ENV:'preview'}),true);assert.equal(openChatEnabled({VERCEL_ENV:'preview',AI_OPEN_CHAT_ENABLED:'false'}),false);
assert.equal(checkOpenReply('Whisk eggs, flour and milk.'),null);
assert.equal(checkOpenReply('See www.example.com'),'link');
let answer,calls=0;
globalThis.fetch=async u=>{
 if(String(u).includes('api.anthropic.com')){calls++;if(answer instanceof Error)throw answer;return Response.json({content:[{type:'text',text:answer}]});}
 return new Response('Not found',{status:404});
};
const {runChatPipeline}=await import('../lib/chat/runtime.js');
const ask=async(q,prior)=>{const messages=[...(prior?.messages||[]),{role:'user',content:q}];const r=await runChatPipeline(messages,prior?.state||null);return {...r,messages:[...messages,{role:'assistant',content:r.reply}]};};
// Disabled: nothing changes and no model is asked.
answer='unused';const off=await ask('How do I make pancakes?');assert.notEqual(off.verification,'open-chat-v1');assert.equal(calls,0);
process.env.AI_OPEN_CHAT_ENABLED='true';
answer='Whisk eggs, flour and milk, then fry thin ladlefuls.';
const pancakes=await ask('How do I make pancakes?');
assert.equal(pancakes.verification,'open-chat-v1');assert.equal(pancakes.reply,answer+'\n\n'+LABEL);assert.deepEqual(pancakes.sources,[]);
// Local questions go to the verified pipeline.
answer='LOCAL';const local=await ask('Where can I get a coffee in Wakefield?',pancakes);assert.notEqual(local.verification,'open-chat-v1');
// A general aside keeps the local context.
const context={...local.state};answer='Seven eights are 56.';const sum=await ask('What is 7 x 8?',local);assert.equal(sum.state.topic,context.topic);
// Reviewed allergy wording is never replaced.
calls=0;const allergy=await ask('I have a severe nut allergy, which cafe food is safe?');assert.equal(calls,0);assert.equal(allergy.verification,'food-requirements-v1');
// Links are rejected and an outage falls back to the normal reply.
answer='Try http://example.com';assert.notEqual((await ask('Tell me a joke')).verification,'open-chat-v1');
answer=new Error('down');assert.notEqual((await ask('Tell me a joke')).verification,'open-chat-v1');
console.log('Open chat checks passed.');
