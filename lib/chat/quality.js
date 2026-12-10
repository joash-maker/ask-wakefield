import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import {accessToken} from '../events/store.js';

const topics = new Set(['events','food','guide','activities','services','general']);
export const outcomes = new Set(['answered','clarified','unmatched','no_verified_results']);
export const reasons = new Set(['wrong_detail','did_not_answer','missing_option','source_link','other']);
const votes = new Set(['shown','helpful','not_helpful']);
const isoDay = (ms) => new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/London', year:'numeric', month:'2-digit', day:'2-digit'}).format(ms);
const dateRange = (now, days) => { const end=isoDay(now), d=new Date(end+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()-days+1);return {from:d.toISOString().slice(0,10),through:end}; };
const demoSecret = randomUUID();
const sign = (value,key) => createHmac('sha256',key).update('aw-quality-v1:'+value).digest('base64url');
export const equal = (a,b) => typeof a==='string' && typeof b==='string' && a.length===b.length && timingSafeEqual(Buffer.from(a,'utf16le'),Buffer.from(b,'utf16le'));
export const inboxReady = () => process.env.VERCEL_ENV==='production' && process.env.AW_QUALITY_ENABLED==='true' &&
 Boolean(process.env.AW_QUALITY_SIGNING_SECRET && process.env.AW_QUALITY_SHEET_ID && process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
export const qualityMode = () => inboxReady()?'record':process.env.VERCEL_ENV==='preview'?'demo':null;
const secretFor = (mode) => process.env.AW_QUALITY_SIGNING_SECRET || (mode==='demo'?demoSecret:null);
export function createQualityToken(topic,outcome,{mode=qualityMode(),secret=secretFor(mode),now=Date.now()}={}){
 if(!mode || !secret || !outcomes.has(outcome))return null;
 const f={id:randomUUID(),topic:topics.has(topic)?topic:'general',outcome,issued:now};
 const body=Buffer.from(JSON.stringify(f)).toString('base64url');
 return body+'.'+sign(body,secret);
}
export function validateQuality(body,{mode=qualityMode(),secret=secretFor(mode),now=Date.now()}={}){
 if(!mode || !secret || !body || typeof body!=='object' || Array.isArray(body) ||
  Object.keys(body).some(k=>!['token','vote','reason'].includes(k)) || !votes.has(body.vote) ||
  (body.vote==='not_helpful' ? !reasons.has(body.reason) : body.reason!==undefined))return null;
 const m=typeof body.token==='string' && body.token.length<512 && /^([\w-]+)\.([\w-]{43})$/.exec(body.token);
 if(!m || !equal(sign(m[1],secret),m[2]))return null;
 try {
  const f=JSON.parse(Buffer.from(m[1],'base64url').toString());
  if(!/^[a-f0-9-]{36}$/.test(f.id)||!topics.has(f.topic)||!outcomes.has(f.outcome)||
     !Number.isSafeInteger(f.issued) || f.issued>now || f.issued < now-6*3600*1000)return null;
  return [isoDay(f.issued),f.id,f.topic,f.outcome,body.vote,body.reason||''];
 } catch {return null;}
}
export function qualitySummary(rows,now=Date.now()){
 const {from,through}=dateRange(now,7);
 const answers=new Map(),ratings=new Map();
 for(const [day,id,topic,outcome,vote,reason] of rows){
  if(day<from||day>through||!topics.has(topic)||!outcomes.has(outcome)||!votes.has(vote)||!id)continue;
  answers.set(id,{topic,outcome}); // A vote also proves the answer reached the user.
  if(vote!=='shown' && !ratings.has(id))ratings.set(id,{vote,reason});
 }
 const empty=()=>({answers:0,answered:0,clarified:0,unmatched:0,no_verified_results:0,helpful:0,not_helpful:0,reasons:{}});
 const total=empty(),byTopic={};
 for(const [id,a] of answers){
  const rating=ratings.get(id);
  for(const tally of [total,byTopic[a.topic] ||= empty()]){
   tally.answers++;tally[a.outcome]++;
   if(rating){tally[rating.vote]++;if(reasons.has(rating.reason))tally.reasons[rating.reason]=(tally.reasons[rating.reason]||0)+1;}
  }
 }
 const fallbackRate=total.answers?(total.unmatched+total.no_verified_results)/total.answers:null;
 return {from,through,total,byTopic,fallbackRate};
}
export function createQualitySheet({request=fetch,tokenProvider=accessToken,sheetId=process.env.AW_QUALITY_SHEET_ID}={}){
 const root='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(sheetId)+'/values/';
 const range=encodeURIComponent("'Quality'!A:F");
 async function call(suffix='',row=null){
  const token=await tokenProvider();
  const res=await request(root+range+suffix,{method:row?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   ...(row?{body:JSON.stringify({values:[row]})}:{}),signal:AbortSignal.timeout(6500)});
  if(!res.ok)throw new Error('Quality storage unavailable');
  return res.json();
 }
 return {append:row=>call(':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',row),
  read:async ()=>(await call()).values||[]};
}
