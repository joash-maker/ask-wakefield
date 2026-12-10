import {createQualitySheet, equal, qualityMode, qualitySummary, validateQuality} from '../lib/chat/quality.js';

const limits=new Map();
function allow(req){
 const now=Date.now();
 if(limits.size>2000)for(const [k,v] of limits) if(now-v.at>60000) limits.delete(k);
 const ip=String(req.headers?.['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].slice(0,100);
 let limit=limits.get(ip);
 if(!limit || now-limit.at>60000){if(limits.size>4000)return false;limit={at:now,count:0};limits.set(ip,limit);}
 return ++limit.count<=35;
}
export function createQualityHandler({modeFor=qualityMode,storeFor=createQualitySheet,check=validateQuality}={}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const mode=modeFor();
  if(req.method==='GET'){
   const token=process.env.AW_QUALITY_ADMIN_TOKEN;
   if(mode!=='record' || !token || !equal(req.headers?.authorization,'Bearer '+token))return res.status(404).json({error:'not_found'});
   try{return res.status(200).json(qualitySummary(await storeFor().read()));}
   catch{return res.status(503).json({error:'unavailable'});}
  }
  if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
  const host=String(req.headers?.host||'').toLowerCase();
  const origin=req.headers?.origin;
  const sameOrigin=Boolean(host && (origin==='https://'+host || (mode==='demo' && /^localhost(?::\d+)?$/.test(host) && origin==='http://'+host)));
  if(!sameOrigin || !/^application\/json(?:;|$)/i.test(req.headers?.['content-type']||''))return res.status(403).json({error:'same_origin_required'});
  if(!allow(req))return res.status(429).json({error:'try_again_later'});
  if(mode==='demo'){
   // Never write preview traffic anywhere. The browser labels these as unsaved.
   return res.status(200).json({saved:false,preview:true});
  }
  if(mode!=='record')return res.status(503).json({error:'unavailable'});
  const row=check(req.body,{mode});
  if(!row)return res.status(400).json({error:'invalid_or_expired'});
  try {await storeFor().append(row); return res.status(200).json({saved:true});}
  catch {return res.status(503).json({error:'unavailable'});}
 };
}
export default createQualityHandler();
