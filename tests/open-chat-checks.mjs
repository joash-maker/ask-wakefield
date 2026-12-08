import assert from 'node:assert/strict';
const NativeDate=Date,now='2026-11-28T14:30:00Z';globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return NativeDate.parse(now);}};
process.env.ANTHROPIC_API_KEY='test';process.env.AI_COMPOSER_ENABLED='false';process.env.GOOGLE_PLACES_ENABLED='false';
const {openChatEnabled,checkOpenReply,obviouslyLocal,LABEL,REDIRECT,OPEN_PROMPT}=await import('../lib/chat/openChat.ts');
assert.equal(openChatEnabled({}),false);assert.equal(openChatEnabled({VERCEL_ENV:'production'}),false);
assert.equal(openChatEnabled({VERCEL_ENV:'preview'}),true);assert.equal(openChatEnabled({VERCEL_ENV:'preview',AI_OPEN_CHAT_ENABLED:'false'}),false);
assert.equal(checkOpenReply('Whisk eggs, flour and milk.'),null);
assert.equal(checkOpenReply('2. Bring comfortable shoes.'),null);
assert.equal(checkOpenReply('See www.example.com'),'link');
for (const note of [
 "This is choice 1 - it's asking about businesses.\n\nLOCAL",
 "This is choice 1 because it is local.",
 "2\n\nThis is a request for ideas and suggestions for a family day out.",
 "Choice: 2\n\nHere are some great spots.",
 "This is a request for help planning a family visit.",
 "Category: 2",

 "The response is as follows:\n**LOCAL**",
 "Here is my decision:\nREDIRECT",
]) assert.equal(checkOpenReply(note),'routing-note');
for(const q of ['What about Saturday?','And on Sunday?','Where else could we get a hot chocolate?','Live bands?','Anything in the evening?',"What's happening in the heart of Wakefield?",'Would there be any coffee shops open tonight?'])assert(obviouslyLocal(q),q);
for(const q of ['What should I wear to the Christmas market?','Can you help me invite a friend along tonight?','How do I make pancakes?','What about a present for my mum?','Thanks, anything else I should pack?'])assert(!obviouslyLocal(q),q);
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
assert.match(OPEN_PROMPT,/REDIRECT/);assert.match(OPEN_PROMPT,/116 123/);
// Help around a visit is answered and labelled.
answer='Layers and comfortable shoes are a safe bet for a winter market.';
const wear=await ask('What should I wear to a winter market?');
assert.equal(wear.verification,'open-chat-v1');assert.equal(wear.reply,answer+'\n\n'+LABEL);assert.deepEqual(wear.sources,[]);
// Unrelated requests get the fixed redirect.
answer='REDIRECT';
const pancakes=await ask('How do I make pancakes?',wear);
assert.equal(pancakes.verification,'open-chat-v1');assert.equal(pancakes.reply,REDIRECT);
// Local questions go to the verified pipeline.
answer='LOCAL';const local=await ask('Where can I get a coffee in Wakefield?',pancakes);assert.notEqual(local.verification,'open-chat-v1');
// A verbose routing result is not a general answer and must reach local lookup.
answer='This is choice 1 - it asks for places.\n\nLOCAL';
const leaked=await ask('Where can I get a vegan coffee in Wakefield?');
assert.notEqual(leaked.verification,'open-chat-v1');
assert.doesNotMatch(leaked.reply,/choice 1|\bLOCAL\b/);
// A general aside keeps the local context.
const context={...local.state};answer='REDIRECT';const sum=await ask('What is 7 x 8?',local);assert.equal(sum.state.topic,context.topic);
// Reviewed allergy wording is never replaced.
calls=0;const allergy=await ask('I have a severe nut allergy, which cafe food is safe?');assert.equal(calls,0);assert.equal(allergy.verification,'food-requirements-v1');
// Links are rejected and an outage falls back to the normal reply.
answer='Try http://example.com';assert.notEqual((await ask('Tell me a joke')).verification,'open-chat-v1');
answer=new Error('down');assert.notEqual((await ask('Tell me a joke')).verification,'open-chat-v1');
console.log('Open chat checks passed.');
const {within}=await import('../lib/within.js');
assert.equal(await within(new Promise(()=>{}),100,'fallback'),'fallback');
assert.equal(await within(Promise.reject(new Error('x')),100,'fallback'),'fallback');
assert.equal(await within(Promise.resolve('done'),100,'fallback'),'done');
console.log('Time budget checks passed.');
