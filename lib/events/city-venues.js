import {reviewedSeasonalService} from './seasonal-services.js';
// Bounded, read-only first-party fallback when the stored catalogue is not enabled.
import {createSourceFetcher} from './collector.js';
import {getSource} from './sources.js';
import {isoDate,parseListingStructured,parseEventPage,listingLinks} from './parser.js';
import {load} from 'cheerio';
import {allowedUrl} from './sources.js';

const ids=['hepworth','theatre','rutland-mills'];
const museumFamilyPage='https://museumsandcastles.wakefield.gov.uk/whats-on/family-fun-at-wakefield-museum/';
const districtMuseumPages=[
 museumFamilyPage,
 ...['family-fun-at-castleford-museum','family-fun-at-pontefract-museum','christmas-at-the-museum'].map(slug=>new URL('../'+slug+'/',museumFamilyPage).href),
];
const cached=new Map();
function publishedTheatreLinks(html,source,window){
 const $=load(html),found=new Set();
 $('a.c-media--event[href]').each((_,el)=>{
  const box=$(el),url=allowedUrl(box.attr('href'),source),from=isoDate(box.find('time[itemprop="startDate"]').attr('datetime')),
   to=isoDate(box.find('time[itemprop="endDate"]').attr('datetime'))||from;
  if(url&&/\/events\/[^/]+\/?$/.test(new URL(url).pathname)&&from&&from<=window.end&&to>=window.from)found.add(url);
 });
 return [...found];
}
function matches(e,window){return !e.issues.length&&e.endDate>=window.from&&(!e.startDate||e.startDate<=window.end);}
export async function readCityVenues(window,{read=null,now=new Date(),includeMuseum=false,museumOnly=false,districtFamily=false,reviewedSeasonalCathedral=false,sourceIds=/** @type {string[]|null} */ (null)}={}){
 const results=await Promise.all((sourceIds || (museumOnly?['museums']:includeMuseum?[...ids,'museums']:ids)).map(async id=>{
  let timer;
  const status={id,events:[],partial:false};
  const source=getSource(id);
  let budgetExceeded=false;
  const limit=new Promise(resolve=>{timer=setTimeout(()=>{
   budgetExceeded=true;
   resolve({id,events:(status.events.length ? status.events : reviewedSeasonalService(source,now,reviewedSeasonalCathedral)).filter(e=>matches(e,window)),partial:true});
  },districtFamily?8500:6500);timer.unref?.();});
  const task=(async()=>{
  const key=id+'|'+(id==='theatre'?window.from+'|'+window.end:id==='museums'&&districtFamily?'district-family':'listing'),saved=!read&&cached.get(key);
  if(saved&&now-saved.at<180000)return {...saved.value,events:saved.value.events.filter(e=>matches(e,window))};
  try{
   const fetchPage=read?(url=>read(url,source)):createSourceFetcher(source,{timeoutMs:4500});
   const checkedAt=now.toISOString();
   if(id==='museums'){
    for(const url of districtFamily?districtMuseumPages:[museumFamilyPage]){
     if(budgetExceeded)break;
     try{
      const rows=parseEventPage(await fetchPage(url),source,url,checkedAt).filter(e=>e.parser==='museum-session'&&e.familyVerified&&!e.issues.length);
      if(!rows.length)status.partial=true;
      status.events.push(...rows);
     }catch{status.partial=true;}
    }
   }else if(id==='cathedral'){
    // A named concert may advertise carols only on the organiser's details
    // page. Match the exact name and calendar day; never infer its date there.
    const highlightsUrl=new URL('event-highlights/',source.url).href;
    const highlights=fetchPage(highlightsUrl).catch(()=>null);
    status.events=parseListingStructured(await fetchPage(source.url),source,checkedAt);
    status.partial=!status.events.some(e=>!e.issues.length);
    const details=await highlights;
    if(details){
     const $=load(details);
     const match=new Set();
     $('h3').each((_,el)=>{
      const heading=$(el),text=heading.closest('.flexible-content').find('h3,p').map((_,n)=>$(n).text()).get().join(' ').replace(/(\d)(st|nd|rd|th)\b/gi,'$1');
      if(/\bcarols?\b/i.test(text))for(const e of status.events){
       if(heading.text().trim()!==e.title||!e.startDate)continue;
       const date=new Date(e.startDate+'T12:00:00Z');
       const day=date.getUTCDate(),month=new Intl.DateTimeFormat('en-GB',{month:'long',timeZone:'UTC'}).format(date);
       if(new RegExp('\\b'+day+'\\s+'+month+'\\b','i').test(text))match.add(e.id);
      }
     });
     status.events=status.events.map(e=>match.has(e.id)&&!/\bcarols?\b/i.test(e.title+' '+e.description)?{...e,description:(e.description+' Published programme includes carols.').trim(),sourceUrl:highlightsUrl}:e);
    }
   }else if(id==='theatre'){
    const html=await fetchPage(source.url);
    const all=publishedTheatreLinks(html,source,window);
    status.partial=all.length>3;
    // Requests share one robots-aware reader. Keep volume limited and the
    // overall answer deadline bounded at the caller.
    for(const url of all.slice(0,3)){
     if(budgetExceeded)break;
     try{
      const records=parseEventPage(await fetchPage(url),source,url,checkedAt).filter(e=>e.parser==='theatre-session');
      if(!records.length)status.partial=true;
      status.events.push(...records);
     }catch{status.partial=true;}
    }
    if(!all.length)status.partial=true;
   }else if(id==='nostell'&&districtFamily){
    const html=await fetchPage(source.url);
    status.events=parseListingStructured(html,source,checkedAt).filter(e=>matches(e,window));
    if(!status.events.some(e=>e.familyVerified)){
     const pages=listingLinks(html,source);
     status.partial=pages.length>3;
     for(const url of pages.slice(0,3)){
      if(budgetExceeded)break;
      try{status.events.push(...parseEventPage(await fetchPage(url),source,url,checkedAt).filter(e=>matches(e,window)&&e.familyVerified));}
      catch{status.partial=true;}
     }
    }
    if(!status.events.some(e=>e.familyVerified))status.partial=true;
   }else{
    status.events=parseListingStructured(await fetchPage(source.url),source,checkedAt);
    status.partial=!status.events.some(e=>!e.issues.length);
   }
  }catch(error){
   status.partial=true;
   const transient=error?.name==='TimeoutError'||error?.name==='AbortError'||error?.name==='TypeError'||
     /^Source returned HTTP (?:429|5\d{2})$/.test(error?.message||'');
   if(transient && !status.events.length)status.events=reviewedSeasonalService(source,now,reviewedSeasonalCathedral);
  }
  if(!read&&!status.partial&&!budgetExceeded){
   if(cached.size>=24)cached.delete(cached.keys().next().value);
   cached.set(key,{at:now,value:status});
  }
  return {...status,events:status.events.filter(e=>matches(e,window))};
  })();
  return Promise.race([task,limit]).finally(()=>clearTimeout(timer));
 }));
 return {events:results.flatMap(r=>r.events),partial:results.some(r=>r.partial),sources:results.map(r=>({id:r.id,count:r.events.length,partial:r.partial}))};
}
export function mergeCityVenueEvidence(primary,existing){
 const norm=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const keyUrl=e=>{try{const u=new URL(e.sourceUrl||e.url);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')+u.search;}catch{return null;}};
 const title=e=>norm(e.title)
  .replace(/^tileyard north christmas markets?$/,'tileyard north christmas market')
  .replace(/^(?:wakefield )?craft brew festival$/,'craft brew festival')
  .replace(/^beauty and the beast 20\d{2}$/,'beauty and the beast');
 const venue=e=>norm(e.venue);
 const superseded=(p,e)=>{
  const samePath=keyUrl(p)&&keyUrl(p)===keyUrl(e),sameNamed=title(p)===title(e)&&venue(p)===venue(e);
  if(!samePath&&!sameNamed)return false;
  if(p.parser==='theatre-session'){
   // An aggregate date range never replaces individual performances.
   const start=e.startDate||'0000-01-01',end=e.endDate||e.startDate;
   return samePath||sameNamed&&end&&p.startDate<=end&&start<=p.endDate;
  }
  if(p.parser==='museum-session') return samePath || sameNamed;
  if(title(p)==='tileyard north christmas market'){
   // The overall range isn't proof of individual dates or hours.
   return !e.occurrenceDates?.length && sameNamed;
  }
  return title(p)===title(e)&&p.startDate===e.startDate&&p.endDate===(e.endDate||e.startDate);
 };
 const enrichedMarket=existing.some(x=>title(x)==='tileyard north christmas market'&&x.occurrenceDates?.length);
 const chosen=primary.filter(p=>!(enrichedMarket&&title(p)==='tileyard north christmas market')).map(p=>{
  if(p.parser==='theatre-session')return p;
  const variants=existing.filter(e=>superseded(p,e));
  const differ=(a,b)=>a!=null&&b!=null&&a!==b;
  const conflict=variants.some(e=>differ(p.startTime,e.startTime||e.start)||differ(p.endTime,e.endTime||e.end));
  const prices=variants.some(e=>e.priceRaw&&p.priceRaw&&norm(e.priceRaw)!==norm(p.priceRaw));
  return {...p,...(variants.some(e=>e.status==='cancelled'||e.status==='postponed')?{status:variants.some(e=>e.status==='cancelled')?'cancelled':'postponed'}:{}),
   ...(conflict?{start:null,end:null,startTime:null,endTime:null,timeConflict:true}:{}),...(prices?{priceRaw:null,priceStatus:'unknown'}:{})};
 });
 return [...chosen,...existing.filter(e=>!primary.some(p=>superseded(p,e)))];
}

// Refresh only the performance previously selected; never switch dates or
// silently choose the other showing when this one is no longer advertised.
export async function readTheatreSession(card,read=null){
 const source=getSource('theatre'), url=allowedUrl(card.sourceUrl, source);
 if(!url||!/^\/events\/[^/]+\/?$/.test(new URL(url).pathname))return null;
 try{
  const readPage=read||createSourceFetcher(source,{timeoutMs:3200});
  const checkedAt=new Date().toISOString();
  const events=parseEventPage(await readPage(url),source,url,checkedAt).filter(e=>e.parser==='theatre-session'&&!e.issues.length);
  if(!events.length)return null;
  const e=events.find(e=>e.startDate===card.startDate&&e.startTime===(card.startTime||card.start));
  if(!e)return {unavailable:true};
  return ['cancelled','postponed'].includes(e.status)||e.availability==='sold-out'?{unavailable:true}:{
   eventDetailCard:{...e,dates:[e.startDate],occurrenceDates:[e.startDate]},
   structured:{eventCards:[e]},text:e.description,
  };
 }catch{return null;}
}


// Only supplement a healthy catalogue. A hold, cancellation, sold-out
// status or stale reviewed listing cannot be bypassed by a live source.
export function respectCatalogueReview(incoming,blocked){
 const key=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const title=v=>key(v).replace(/\s+20\d{2}$/,'').replace(/^tileyard north christmas markets?$/,'tileyard north christmas market').replace(/^(?:wakefield )?craft brew festival$/,'craft brew festival');
 const venue=v=>key(v).replace(/^wx(?: wakefield exchange)?$/,'wakefield exchange').replace(/^the (hepworth wakefield)$/,'$1');
 const url=v=>{try{const u=new URL(v);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')+u.search;}catch{return null;}};
 return incoming.filter(e=>!blocked.some(b=>{
  if(!e.endDate||!b.endDate||e.endDate<(b.startDate||'0000-01-01')||b.endDate<(e.startDate||'0000-01-01'))return false;
  const a=url(e.sourceUrl), shared=!!a&&[b.sourceUrl,...(b.links||[])].map(url).includes(a);
  const sameTitle=title(e.title)===title(b.title);
  // A venue calendar URL may hold dozens of different events.
  if(!sameTitle||(!shared&&venue(e.venue)!==venue(b.venue)))return false;
  return !(e.parser==='theatre-session'&&b.parser==='theatre-session'&&e.startTime&&b.startTime&&e.startTime!==b.startTime);
 }));
}
