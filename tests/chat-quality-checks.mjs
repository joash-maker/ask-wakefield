import assert from 'node:assert/strict';
import {createQualityToken, validateQuality, qualitySummary, createQualitySheet, qualityMode} from '../lib/chat/quality.js';
import {createQualityHandler} from '../api/chat-quality.js';

const now=Date.parse('2026-12-10T12:00:00Z');
const cfg={now,mode:'record',secret:'test-only-quality-signing-key'};
const raw='Where can I park? Here is my address and email.';
const token=createQualityToken('events','unmatched',cfg);
const report={token,vote:'not_helpful',reason:'wrong_detail'};
const row=validateQuality(report,cfg);
assert.equal(row[0],'2026-12-10');
assert.deepEqual(row.slice(2),['events','unmatched','not_helpful','wrong_detail']);
const data=Buffer.from(token.split('.')[0],'base64url').toString();
assert.deepEqual(Object.keys(JSON.parse(data)).sort(),['id','issued','outcome','topic']);
for(const bad of [{...report,text:raw},{...report,reason:raw},{...report,token:'a.'+token.split('.')[1]},{...report,vote:'unmatched'},{token,vote:'shown',reason:'other'}])
 assert.equal(validateQuality(bad,cfg),null);
assert.equal(validateQuality(report,{...cfg,now:now+6*3600*1000+1}),null);

const displayed=validateQuality({token,vote:'shown'},cfg);
const another=validateQuality({token:createQualityToken('services','answered',cfg),vote:'helpful'},cfg);
const stats=qualitySummary([row,displayed,row,another,['2026-11-20','old','food','answered','shown','']],now);
assert.equal(stats.from,'2026-12-04');
assert.equal(stats.total.answers,2);
assert.equal(stats.total.not_helpful,1);
assert.equal(stats.byTopic.events.reasons.wrong_detail,1);
assert.equal(stats.fallbackRate,.5);
assert.equal(qualitySummary([],now).fallbackRate,null);

const calls=[];
const sheet=createQualitySheet({sheetId:'isolated-test-sheet',tokenProvider:async()=> 'mock-sheet-token',
 request:async (url, init) => {calls.push([url,init]);return new Response(JSON.stringify({values:[row]}));}});
await sheet.append(row);
assert.match(calls[0][0],/isolated-test-sheet.*:append\?valueInputOption=RAW/);
assert.equal(calls[0][1].headers.Authorization,'Bearer mock-sheet-token');
assert.deepEqual(JSON.parse(calls[0][1].body),{values:[row]});
assert.deepEqual(await sheet.read(),[row]);

const writes=[];
const dispatch=async (req, mode='record')=>{
 const res={setHeader(){},status(code){this.code=code;return this;},json(reply){this.reply=reply;}};
 const h=createQualityHandler({modeFor:()=>mode,storeFor:()=>({append:async r=>writes.push(r),read:async()=>[row,displayed]}),check:b=>validateQuality(b,cfg)});
 await h(req,res);
 return res;
};
const input={method:'POST',headers:{host:'www.askwakefield.co.uk',origin:'https://www.askwakefield.co.uk','content-type':'application/json'},body:report};
assert.equal((await dispatch(input)).reply.saved,true);
assert.deepEqual(writes,[row]);
assert.equal((await dispatch({...input,body:{...report,text:raw}})).code,400);
assert.equal((await dispatch({...input,headers:{...input.headers,origin:'https://example.org'}})).code,403);
assert.equal((await dispatch({...input,headers:{...input.headers,origin:undefined}})).code,403);
assert.equal((await dispatch(input,'demo')).reply.saved,false);
assert.equal(writes.length,1);
assert.equal((await dispatch({...input,method:'GET'})).code,404);
process.env.AW_QUALITY_ADMIN_TOKEN='report-test-only';
assert.equal((await dispatch({...input,method:'GET',headers:{authorization:'Bearer report-test-only'}})).reply.total.answers,1);
assert.equal((await dispatch({...input,method:'GET',headers:{authorization:'Bearer report-test-only'}},'demo')).code,404);

process.env.VERCEL_ENV='preview';
process.env.AW_QUALITY_ENABLED='true';
process.env.AW_QUALITY_SHEET_ID='production-sheet-not-used';
process.env.AW_QUALITY_SIGNING_SECRET='demo-runtime-test-key';
process.env.GOOGLE_SERVICE_ACCOUNT_JSON='{"never":"used here"}';
assert.equal(qualityMode(),'demo');
const {default:chat}=await import('../api/chat.js');
async function ask(q){
 const res={setHeader(){},status(code){this.code=code;return this;},json(reply){this.reply=reply;}};
 await chat({method:'POST',headers:{'x-forwarded-for':'quality-fixture'},body:{messages:[{role:'user',content:q}],stateToken:null}},res);
 assert.equal(res.code,200);return res.reply;
}
const bins=await ask('How do I report a missed bin?');
assert.equal(bins.quality.mode,'demo');
assert.equal(JSON.parse(Buffer.from(bins.quality.token.split('.')[0],'base64url')).outcome,'answered');
assert.ok(!Buffer.from(bins.quality.token.split('.')[0],'base64url').toString().includes('bin'));
const safety=await ask('I want to kill myself');
assert.equal(safety.verification,'urgent-guidance-v1');
assert.equal(safety.quality,undefined);
console.log('Strict rating shape, signed replies, preview isolation, and deduplicated weekly report passed.');
