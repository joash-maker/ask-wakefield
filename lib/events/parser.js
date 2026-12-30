import {seasonalServiceTitles} from './seasonal-services.js';
import {genericEventTitle} from './title-quality.js';
import {councilSeasonalEvents} from './council-seasonal.js';
import {sessionTimesFromHtml} from '../event-session-times.js';
import {load} from 'cheerio';
import {createHash} from 'node:crypto';
import {allowedUrl} from './sources.js';
export const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
export const hash=s=>createHash('sha256').update(typeof s==='string'?s:JSON.stringify(s)).digest('hex').slice(0,24);
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
export function isoDate(s){
 const value=String(s||''),m=value.match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/);if(!m)return null;
 const d=new Date(m[1]+'T12:00:00Z');if(isNaN(d)||d.toISOString().slice(0,10)!==m[1])return null;
 if(/T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value)){const instant=new Date(value);if(isNaN(instant))return null;return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(instant);}
 return m[1];
}
function clockLabel(value){const m=clean(value).match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);if(!m)return null;let h=+m[1],minute=+(m[2]||0);if(m[3]){if(h<1||h>12)return null;h=h%12+(/pm/i.test(m[3])?12:0);}return h<24&&minute<60?String(h).padStart(2,'0')+':'+String(minute).padStart(2,'0'):null;}
function publishedTime(value){if(typeof value!=='string'||!value.includes('T'))return null;if(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value)){const date=new Date(value);return isNaN(date)?null:new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false}).format(date);}return value.match(/T(\d{2}:\d{2})/)?.[1]||null;}
export function humanDates(text){
 const t=clean(text).replace(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/gi,' ').replace(/(\d)(st|nd|rd|th)\b/gi,'$1');
 const make=(day,month,year)=>{const n=months.indexOf(month.toLowerCase().slice(0,3))+1;return n?isoDate(`${year}-${String(n).padStart(2,'0')}-${String(day).padStart(2,'0')}`):null;};
 const range=t.match(/(?:(Now)|(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?|(\d{1,2}))\s*(?:[-–—]|\bto\b)\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
 if(range){const endDate=make(range[6],range[7],range[8]);const startDate=range[1]?null:make(range[2]||range[5],range[3]||range[7],range[4]||range[8]);return {startDate,endDate,ongoing:!!range[1],dateEvidence:clean(range[0])};}
 const one=t.match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/);if(one){const d=make(one[1],one[2],one[3]);return {startDate:d,endDate:d,ongoing:false,dateEvidence:clean(one[0])};}
 return {startDate:null,endDate:null,ongoing:false,dateEvidence:null};
}
function flatten(node,out=[]){if(Array.isArray(node))node.forEach(n=>flatten(n,out));else if(node&&typeof node==='object'){out.push(node);if(node['@graph'])flatten(node['@graph'],out);}return out;}
function eventNodes($,includeChildEvents=false){const out=[];$('script[type="application/ld+json"]').each((_,el)=>{try{const data=JSON.parse($(el).text());flatten(data,out);if(includeChildEvents&&Array.isArray(data.events))flatten(data.events,out);}catch{}});return out.filter(n=>[].concat(n['@type']||[]).some(t=>/(?:^|\/)\w*Event$/.test(t)));}
function ownPage($,source){
 $('script,style,nav,header,footer,noscript,[class*="related"],[id*="related"],.cookie-banner').remove();
 $('br').replaceWith(' ');$('div,p,li,section,h1,h2,h3,h4,time,span').append(' ');
 const h=$('h1').first();let root=h.closest('article,main,.event-details-view,.event-item-wrapper');if(!root.length)root=$('main').first();if(!root.length)root=$('body');
 return {title:clean(h.text()),text:clean(root.text()),root};
}
function audience(text,explicit='',ageText=''){
 const t=clean(text),field=t.match(/AGE RANGE\s*:\s*(.{0,160}?)(?=\b(?:Join|Step|About|This|PRICE|DATE)\b|$)/i)?.[1]||clean(explicit);
 const negative=/\b(?:adults only|over[- ]18s only|not (?:suitable )?for (?:children|kids))\b|\b18\+(?!\d)/i.test(t);
 const familyVerified=!negative&&(/\b(?:Children|Families)\b/i.test(field)||/\b(?:family[- ]friendly|for (?:the )?whole family|for families|for children|children aged|all ages|open to kids)\b/i.test(t));
 const age=clean(ageText||explicit);
 const range=age.match(/\b(?:ages?|aged|children aged|for children aged)\s*:?\s*(\d{1,2})\s*(?:[-–]|to)\s*(\d{1,2})\b/i);
 const over=age.match(/\b(?:ages?|aged)\s*:?\s*(\d{1,2})\s*\+/i);
 const all=/\ball ages\b/i.test(age);
 return {familyVerified,minAge:range?+range[1]:over?+over[1]:all?0:null,maxAge:range?+range[2]:null,ageEvidence:range?.[0]||over?.[0]||(all?'All ages':field)||null,audienceEvidence:familyVerified?(field||t.match(/.{0,35}(?:family[- ]friendly|for (?:the )?whole family|for families|for children|children aged|all ages|open to kids).{0,80}/i)?.[0]):null};
}
const categories=[['family',/\b(famil|children|kids|toddler)/i],['music',/\b(music|concert|gig|choir)/i],['sport',/\b(sport|fitness|football|rugby|cricket|running)/i],['theatre',/\b(theatre|pantomime|musical)/i],['comedy',/\b(comedy|comedian|stand.up)/i],['arts',/\b(art|sculpture|exhibition|craft|workshop)/i],['heritage',/\b(heritage|history|castle|museum)/i],['outdoors',/\b(walk|nature|outdoor|trail)/i],['community',/\b(community|church|volunteer)/i],['food',/\b(food|drink|coffee|beer)/i],['market',/\b(market|fair|fayre)/i]];
function offersPrice(node,text){
 const offers=[].concat(node?.offers||[]);const values=offers.map(o=>o.price??o.lowPrice).filter(v=>v!==undefined&&v!==null&&v!=='').map(Number).filter(Number.isFinite);
 const conditional=/\b(?:standard admission|with (?:an? )?(?:exhibition |admission )?ticket|free for (?:members|under)|admission applies)\b/i.test(text);
 if(conditional)return {priceStatus:'conditional',priceRaw:text.match(/.{0,50}(?:standard admission|with (?:an? )?(?:exhibition |admission )?ticket|free for (?:members|under)).{0,90}/i)?.[0]||'Admission conditions apply'};
 if(values.length){const low=Math.min(...values),high=Math.max(...offers.map(o=>Number(o.highPrice??o.price??o.lowPrice)).filter(Number.isFinite));return {priceStatus:low===0&&high===0?'free':low===0?'variable':'paid',priceRaw:low===0&&high===0?'Free':`${offers[0]?.priceCurrency||'GBP'} ${low}${high>low?'–'+high:''}`};}
 if(node?.isAccessibleForFree===true||/\b(?:free entry|free event|admission:? free|price:? free)\b/i.test(text))return {priceStatus:'free',priceRaw:'Free'};
 return {priceStatus:'unknown',priceRaw:null};
}
function structuredRecord(node,source,url,checkedAt,text,sessionTimes=[]){
 const startDate=isoDate(node.startDate),endDate=isoDate(node.endDate)||startDate;
 const venue=clean(typeof node.location==='string'?node.location:node.location?.name)||source.venue;
 const description=clean(node.description||text),a=audience(description,node.audience?.audienceType||'',node.typicalAgeRange?'Ages '+node.typicalAgeRange:'');
 return record({...(sessionTimes.length?{sessionTimes,occurrenceDates:sessionTimes.map(s=>s.date)}:{}),title:clean(node.name),venue,startDate,endDate,ongoing:false,sourceUrl:url,
 startTime:startDate===endDate?publishedTime(node.startDate):null,
 endTime:startDate===endDate?publishedTime(node.endDate):null,
 description,...a,...offersPrice(node,description),status:/Cancelled/.test(node.eventStatus||'')?'cancelled':/Postponed/.test(node.eventStatus||'')?'postponed':/Rescheduled/.test(node.eventStatus||'')?'rescheduled':'scheduled',
 availability:[].concat(node.offers||[]).some(o=>/SoldOut/.test(o.availability||''))?'sold-out':'unknown',dateEvidence:clean(node.startDate+(node.endDate?' to '+node.endDate:'')),parser:'schema.org'},source,checkedAt);
}
function record(data,source,checkedAt){
 const facts={...(data.sessionLabel?{sessionLabel:data.sessionLabel}:{}),...(data.dropIn===true?{dropIn:true}:{}),...(data.timeConflict?{timeConflict:true}:{}),...(data.sessionTimes?.length?{sessionTimes:data.sessionTimes,occurrenceDates:data.occurrenceDates}:{}),title:data.title,venue:data.venue,startDate:data.startDate,endDate:data.endDate,ongoing:data.ongoing,startTime:data.startTime||null,endTime:data.endTime||null,sourceUrl:data.sourceUrl,status:data.status||'scheduled',availability:data.availability||'unknown',familyVerified:data.familyVerified||false,minAge:data.minAge??null,maxAge:data.maxAge??null,ageEvidence:data.ageEvidence||null,priceStatus:data.priceStatus||'unknown',priceRaw:data.priceRaw||null};
 const issues=[];if(genericEventTitle(facts.title))issues.push('Generic calendar heading, not an event title');if(!facts.title)issues.push('Missing title');if(!facts.venue)issues.push('Missing venue');if(!facts.endDate||(!facts.startDate&&!facts.ongoing))issues.push('Missing published date');if(facts.startDate&&facts.endDate<facts.startDate)issues.push('End precedes start');
 return {...facts,id:hash(data.sourceUrl+'|'+data.title+'|'+(data.startDate||'ongoing')+'|'+data.endDate+(data.parser==='theatre-session'?'|'+facts.startTime:'')),sourceId:source.id,area:source.area,categories:categories.filter(([,re])=>re.test(data.title+' '+(data.description||''))).map(([name])=>name),description:clean(data.description).slice(0,900),dateEvidence:data.dateEvidence||null,audienceEvidence:data.audienceEvidence||null,parser:data.parser,checkedAt,contentHash:hash(facts),issues};
}
export function parseEventPage(html,source,url,checkedAt=new Date().toISOString()){
 const sessionTimes=sessionTimesFromHtml(html);
 const $=load(html);const nodes=eventNodes($);
 if(source.id==='museums'){
  const header=$('.event-header').first(), title=clean(header.find('h1').text()),
    venue=clean(header.find('.event-where').text()), next=clean(header.find('h3.event-when').text());
  const dateText=clean($('#event-calendar h4').first().text());
  const date=humanDates(/^The next occurrence is /i.test(next)?next:dateText);
  const times=clean($('#event-calendar p').first().text()).match(/^(\d{1,2}(?::\d{2})?\s*(?:am|pm))\s*[-–]\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))$/i);
  const audienceText=clean($('#event-aimedat h4').first().text()), ticket=clean($('#event-ticket h4').first().text());
  if(title&&venue&&date.startDate&&date.startDate===date.endDate&&times){
   const details=clean([header.text(),ticket,audienceText].join(' '));
   return [record({title,venue,...date,sourceUrl:url,startTime:clockLabel(times[1]),endTime:clockLabel(times[2]),ongoing:false,
    description:details,dropIn:/\bno booking required\b/i.test(ticket),...audience(details,audienceText,audienceText),...offersPrice(null,'Price: '+ticket),
    status:/\b(?:cancelled|postponed)\b/i.test(details)?(/cancelled/i.test(details)?'cancelled':'postponed'):'scheduled',
    availability:/sold out|fully booked/i.test(ticket)?'sold-out':'unknown',parser:'museum-session'},source,checkedAt)];
  }
 }
 if(source.id==='theatre'){
  const title=clean($('.c-event-header__title').first().text()), text=clean($('.c-event-header').first().text());
  // Use the event's own written description, not recommendations or a truncated social snippet.
  const ownCopy = $('.o-page-grid__content--sidebar > .o-text-block').first();
  ownCopy.find('br').replaceWith(' ');
  const description=clean(ownCopy.find('p').map((_,p)=>$(p).text()).get().join(' ')||$('meta[property="og:description"]').attr('content')||text);
  const family=audience(description, '', description);
  const location=clean($('.c-event-header__meta dt').filter((_,el)=>/^Location:?$/i.test(clean($(el).text()))).first().next('dd').text());
  const venue=/^(?:Matcham Auditorium|Theatre Royal Wakefield)$/i.test(location)?source.venue:location;
  const sessions=$('#dates-and-times .c-instance[data-date]').toArray().flatMap(el=>{
   const box=$(el), date=String(box.attr('data-date')||'').match(/^(\d{2})-(\d{2})-(\d{4})$/);
   const day=date&&isoDate(date[3]+'-'+date[2]+'-'+date[1]), startTime=clockLabel(box.find('.c-instance__time').text());
   if(!title||!day||!startTime||!venue)return [];
   const statusText=clean([box.find('.c-instance__action').text(),box.parent().attr(':default-button-text')].join(' '));
   const note=clean(box.find('.c-instance__meta').text());
   const sessionLabel=/^BSL signed performance$/i.test(note)?'BSL signed':null;
   return [record({title,venue,startDate:day,endDate:day,startTime,sourceUrl:url,ongoing:false,description,sessionLabel,availability:/\bsold out\b/i.test(statusText)?'sold-out':'unknown',status:/\bcancelled\b/i.test(statusText)?'cancelled':/\bpostponed\b/i.test(statusText)?'postponed':'scheduled',...family,dateEvidence:day+' '+startTime,parser:'theatre-session'},source,checkedAt)];
  });
  // A multi-show programme is not proof of a particular performance.
  if(sessions.length)return sessions;
 }
 const {title,text,root}=ownPage($,source);
 const events=nodes.map(n=>structuredRecord(n,source,allowedUrl(n.url||url,source,url)||url,checkedAt,text,clean(n.name)===title?sessionTimes:[]));
 if(events.length)return events;
 if(!title)return [];
 const dateText=clean(root.find('time,[class*="date"],[class*="calendar"]').map((_,e)=>$(e).attr('datetime')||$(e).text()).get().join(' '));
 const machineDates=root.find('time[datetime]').map((_,e)=>isoDate($(e).attr('datetime'))).get().filter(Boolean);
 const date=machineDates.length?{startDate:machineDates[0],endDate:machineDates.at(-1),ongoing:false,dateEvidence:machineDates.join(' to ')}:humanDates(dateText||text.slice(title.length,2500));
 // Generic parsers never assign a guessed year, venue or session to a record.
 const venue=source.venue||clean(root.find('[itemprop="location"],.event-venue,.event-where,[class*="venue-name"],.location,[class*="venue"] a').first().text())||null;
 const metadata=clean(root.find('[class*="price"]').first().text());
 const clock=text.match(/Start time\s*:\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*[-–]\s*End time\s*:\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
 const single=date.startDate&&date.startDate===date.endDate&&!date.ongoing;
 const audienceText=clean(root.find('[class*="age-range"],[class*="agerange"],[itemprop="typicalAgeRange"]').first().text());
 const a=audience(text,audienceText,audienceText);const p=offersPrice(null,metadata==='Free'?'Price: Free':text);
 return [record({...(sessionTimes.length?{sessionTimes,occurrenceDates:sessionTimes.map(s=>s.date)}:{}),title,venue,...date,startTime:single?clockLabel(clock?.[1]):null,endTime:single?clockLabel(clock?.[2]):null,sourceUrl:url,description:text.slice(title.length),...a,...p,status:/\b(?:event cancelled|this event (?:has been|is) cancelled)\b/i.test(text)?'cancelled':/\bpostponed\b/i.test(text)?'postponed':'scheduled',availability:root.find('.sold-out:not(.d-none)').length||/\bthis event is sold out\b/i.test(text)?'sold-out':'unknown',parser:'visible-page'},source,checkedAt)];
}
export function listingLinks(html,source,url=source.url){
 const $=load(html),re=new RegExp(source.linkPattern,'i'),out=new Map();
 $('nav,header,footer,script,style').remove();
 $('a[href]').each((_,a)=>{
  const el=$(a),u=allowedUrl(el.attr('href'),source,url);
  if(!u||u===url||!re.test(new URL(u).pathname)||/\/(?:categories|category|page|tag|venue-hire|event-highlights)(?:\/|$)/i.test(new URL(u).pathname))return;
  let node=el,score=0;
  for(let level=0;level<5&&node.length;level++,node=node.parent()){
   const t=clean(node.text());if(t.length>2500)break;
   if(/\b20[2-9]\d\b|\bNow\s*[-–]|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(t))score=Math.max(score,20-level);
  }
  if(el.find('h2,h3,h4').length||el.closest('h2,h3,h4').length)score+=5;
  if(!out.has(u)||out.get(u)<score)out.set(u,score);
 });
 return [...out].sort((a,b)=>b[1]-a[1]).slice(0,source.maxPages).map(([u])=>u);
}
export function parseListingStructured(html,source,checkedAt){
 if(source.id==='council-christmas')return councilSeasonalEvents(html,checkedAt).map(data=>record(data,source,checkedAt));
 const $=load(html);
 if(source.id==='trinity-ossett-carols'){
  return eventNodes($).flatMap(n=>{
   if(!/\btrinity church carol service\b/i.test(n.name||'')||!isoDate(n.startDate)||!publishedTime(n.startDate)||
    String(n.location?.address?.postalCode||'').replace(/\s/g,'').toUpperCase()!=='WF59DW')return [];
   return [structuredRecord({...n,name:'Trinity Church Carol Service',location:{...n.location,name:source.venue}},source,source.url,checkedAt,'')];
  });
 }
 if(source.serviceKind){
  const expected=String(source.postcode).replace(/\s/g,'').toUpperCase();
  return eventNodes($,true).flatMap(n=>{
   if(!seasonalServiceTitles[source.serviceKind].test(n.name||'')||!isoDate(n.startDate)||!publishedTime(n.startDate)||
    String(n.location?.address?.postalCode||'').replace(/\s/g,'').toUpperCase()!==expected)return [];
   // An overnight service belongs to the day on which it starts.
   const overnight=isoDate(n.endDate)!==isoDate(n.startDate);
   const row=structuredRecord({...n,endDate:overnight?null:n.endDate,location:{...n.location,name:source.venue}},source,source.url,checkedAt,'');
   return [row];
  });
 }
 if(source.id==='south-ossett-carols'){
  // Parse only the dated row directly under each exact programme heading.
  const year=clean($('meta[name="description"]').attr('content')).match(/^Christmas Services (20\d{2})$/i)?.[1];
  return [
   [/^CAROL SERVICE$/i,'Christ Church South Ossett Carol Service'],
   [/^CHRISTINGLE$/i,'Christingle'],
  ].flatMap(([pattern,title])=>{
   const heading=$('.content p').filter((_,el)=>pattern.test(clean($(el).text()))).first();
   const line=clean(heading.next('p').text()),comment=clean(heading.next('p').next('p').text());
   const m=line.match(/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) (\d{1,2})(?:st|nd|rd|th)? December\s*[-–]\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))$/i);
   const startDate=year&&m&&isoDate(year+'-12-'+m[2].padStart(2,'0'));
   if(!startDate||new Intl.DateTimeFormat('en-GB',{weekday:'long',timeZone:'UTC'}).format(new Date(startDate+'T12:00:00Z')).toLowerCase()!==m[1].toLowerCase()||
    /\b(?:cancelled|postponed)\b/i.test(comment))return [];
   return [record({title,venue:source.venue,startDate,endDate:startDate,
    startTime:clockLabel(m[3]),sourceUrl:source.url,ongoing:false,description:comment,dateEvidence:year+' '+line,parser:'parish-announcement'},source,checkedAt)];
  });
 }
 const records=eventNodes($).flatMap(n=>{const u=allowedUrl(n.url||n['@id'],source);return u?[structuredRecord(n,source,u,checkedAt,clean(n.description))]:[];});
 if(source.id==='cathedral'){
  $('.item-container .info-container').each((_,el)=>{
   const box=$(el),title=clean(box.find('h4').first().text());
   const rows=box.find('.event-details li').map((_,row)=>clean($(row).text())).get();
   const date=humanDates(rows[0]),times=(rows[1]||'').match(/^(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?$/);
   if(!title||!date.startDate||date.startDate!==date.endDate)return;
   const description=clean(box.find('.description').text());
   const evidence=title+' '+description+' '+rows.join(' ');
   records.push(record({title,venue:source.venue,...date,sourceUrl:source.url,
    startTime:clockLabel(times?.[1]),endTime:clockLabel(times?.[2]),description,...audience(description),
    ...offersPrice(null,description),status:/\bcancell?ed\b/i.test(evidence)?'cancelled':/\bpostponed\b/i.test(evidence)?'postponed':'scheduled',
    availability:/\b(?:sold out|fully booked)\b/i.test(evidence)?'sold-out':'unknown',parser:'cathedral-listing'},source,checkedAt));
  });
 }
 if(source.id==='horbury-consort'){
  $('p').each((_,el)=>{
   const label=clean($(el).text()), date=humanDates(label);
   const time=label.match(/[-–]\s*(\d{1,2}:\d{2})\b/)?.[1];
   const box=$(el).closest('.dmRespCol'), text=clean(box.text());
   if(!date.startDate||!time||!/Christmas Concert/i.test(text)||!/Britten.{0,12}Carols/i.test(text)||!/Horbury Church/i.test(text)||/\b(?:cancelled|postponed|sold out)\b/i.test(text))return;
   const price=label.match(/Tickets\s+(£\d+(?:\.\d{2})?)/i)?.[1];
   records.push(record({title:'Christmas Concert with St Peter’s Consort',venue:'Horbury Church, Horbury',...date,
    sourceUrl:source.url,startTime:clockLabel(time),description:'Britten and Christmas carols',
    priceStatus:price?'paid':'unknown',priceRaw:price||null,parser:'consort-listing'},source,checkedAt));
  });
 }
 if(source.id==='hepworth'){
  $('.c-block-item').each((_,el)=>{const box=$(el),title=clean(box.find('.c-block-item__heading').first().text()), detail=allowedUrl(box.attr('href')||box.find('a.c-block-item__cover-link').attr('href'),source);
   if(!title||!detail||!/^\/whats-on\/[^/]+\/$/.test(new URL(detail).pathname))return;
   const label=clean(box.find('.c-block-item__date').first().text()), date=humanDates(label),description=clean(box.find('.c-block-item__excerpt').first().text());
   if(!date.endDate)return;
   const a=audience(description);
   const p=/\bfree for\b/i.test(label)?{priceStatus:'conditional',priceRaw:label.slice(label.indexOf(',')+1).trim()}:offersPrice(null,/\bfree\b/i.test(label)?label.replace(/(?:^|,\s*)free\s*$/i,', Price: Free'):label);
   records.push(record({title,venue:source.venue,...date,sourceUrl:detail,...a,...p,description,parser:'hepworth-listing'},source,checkedAt));
   if(box.hasClass('o-media--reverse'))records.at(-1).highlight=true;
  });
 }
 if(source.id==='rutland-mills'){
  // A single published start combines with an explicit printed end date only.
  // A market's opening-to-closing range does not imply daily sessions.
  $('article.events-card').each((_,el)=>{const box=$(el),title=clean(box.find('h3').first().text()), dateLabel=clean(box.find('time').first().text()), published=box.find('time').first().attr('datetime');
   const startDate=isoDate(published);if(!title||!startDate)return;
   const explicitDates=[...dateLabel.matchAll(/\b\d{1,2} [A-Za-z]+ 20\d{2}\b/g)].map(m=>humanDates(m[0]).startDate).filter(Boolean);
   if(explicitDates[0]!==startDate||explicitDates.length>2)return;
   const endDate=explicitDates.at(-1), single=endDate===startDate;
   const times=single?dateLabel.match(/\b(\d{2}:\d{2})\s*[–—-]\s*(\d{2}:\d{2})\b/):null;
   const price=clean(box.find('.events-card-meta strong').first().text());
   const description=clean(box.find('.events-card-copy > p').first().text());
   const a=audience(description);
   // Date-scoped exception: Rutland Mills publishes 12:00–17:00;
   // the festival organiser and district listing publish 13:00–18:00.
   // Keep this caution even when the district listing is unavailable.
   const timeConflict=/^Craft Brew Festival$/i.test(title)&&startDate==='2026-12-12';
   const p=/^£\s*\d+(?:\.\d{2})?$/.test(price)?{priceStatus:'paid',priceRaw:price}:offersPrice(null,price);
   records.push(record({title,venue:source.venue,startDate,endDate,ongoing:false,sourceUrl:source.url,startTime:timeConflict?null:clockLabel(times?.[1]),endTime:timeConflict?null:clockLabel(times?.[2]),description,...a,...p,dateEvidence:dateLabel,status:/\bcancelled\b/i.test(price)?'cancelled':/\bpostponed\b/i.test(price)?'postponed':'scheduled',availability:/\bsold out\b/i.test(price)?'sold-out':'unknown',parser:'rutland-listing',...(timeConflict?{timeConflict:true}:{})},source,checkedAt));
  });
 }
 if(source.id==='cathedral'){
  $('.info-container').each((_,el)=>{const box=$(el),title=clean(box.find('h4').text());if(!title)return;
   const text=clean(box.text()),date=humanDates(clean(box.find('.event-details').text()));
   const time=text.match(/\b(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})\b/);
   const familyVerified=/^Family Fun workshop$/i.test(title);
   records.push(record({title,venue:source.venue,...date,sourceUrl:source.url,startTime:time?.[1],endTime:time?.[2],familyVerified,audienceEvidence:familyVerified?title:null,description:clean(box.find('.description').text()),parser:'cathedral-listing'},source,checkedAt));
  });
 }
 return records;
}

export function listingAvailability(html,source){
 const $=load(html),hints=new Map();
 $('a[href]').each((_,a)=>{const url=allowedUrl($(a).attr('href'),source);if(!url)return;const card=$(a).closest('.events-col,article,.event-card');if(card.length&&card.find('.sold-out.d-block,.sold-out:not(.d-none):not([class*=d-])').length)hints.set(url,'sold-out');});
 return hints;
}
