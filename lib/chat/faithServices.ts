// Source-reviewed signposts, not a live worship timetable. No location tracking,
// speculative services, bookings, or model-generated venue/time claims.
import type { ConversationState, TurnDelta } from "./types.ts";
import { londonCalendar } from "../event-request-policy.js";
import { eventDiscoveryWindow, dateLabel } from "../event-week-window.js";
import { seasonalServiceKind } from "../events/seasonal-services.js";

type Ref = { title: string; url: string };
const ref = (title:string,url:string):Ref => ({title,url});
const link = (r:Ref) => "["+r.title+"]("+r.url+")";
const checked = "31 December 2026";
const finder=ref("A Church Near You (Church of England finder)","https://www.achurchnearyou.com/");
const catholic=ref("Catholic Diocese of Leeds parish finder","https://www.dioceseofleeds.org.uk/directory-parishes/");
const methodist=ref("Aire & Calder Methodist churches","https://www.aireandcaldercircuit.org.uk/churches/");
const baptist=ref("Yorkshire Baptist Association contact","https://www.yba.org.uk/contact");
const mosque=ref("Ghausia Masjid Institute prayer timetable, Wakefield","https://www.gmiwakefield.co.uk/prayertimes");
const synagogue=ref("United Synagogue community finder","https://theus.org.uk/find-a-community/");
const hindu=ref("National Council of Hindu Temples UK","https://www.thenchtuk.org/");
const sikh=ref("Gurdwara Bhat Sikh Council UK directory","https://gbscuk.co.uk/about-us-gurdwara-bhat-skih-council/organisation/");
const buddhist=ref("The Buddhist Society","https://www.thebuddhistsociety.org/");
const cathedralWeek=ref("Wakefield Cathedral, this week's services","https://www.wakefieldcathedral.org.uk/worship-and-music/services/this-weeks-services/");
type Anchor={name:string; tradition:string; sunday:string; service:Ref; seasonal:Ref; denomination:string};
const church=(name:string,tradition:string,sunday:string,service:string,seasonal:string,denomination="anglican"):Anchor=>({
 name,tradition,sunday,service:ref(name+" service times",service),seasonal:ref(name+" seasonal services or notices",seasonal),denomination,
});
export const faithAnchors:Record<string,Anchor>={
 Wakefield:church("Wakefield Cathedral","Church of England","8am Holy Communion during choir term; other times vary outside choir term","https://www.wakefieldcathedral.org.uk/worship-and-music/services/",cathedralWeek.url),
 Pontefract:church("St Giles’ Church","Church of England","10:15am Parish Eucharist","https://cofe-pontefract.co.uk/st-giles/","https://cofe-pontefract.co.uk/st-giles/"),
 Castleford:church("All Saints Parish Church","Church of England","10am Sung Mass","https://castlefordteamparish.co.uk/","https://castlefordteamparish.co.uk/calendar/"),
 Ossett:church("Trinity Church","Church of England","10am worship (Holy Communion; all-age worship on the first Sunday)","https://www.achurchnearyou.com/church/10848/service-and-events/","https://www.achurchnearyou.com/church/10848/service-and-events/"),
 Horbury:church("St Peter and St Leonard (St Peter’s)","Church of England, Catholic tradition","10:30am Sung Mass","https://horburychurch.com/services/","https://horburychurch.com/"),
 Normanton:church("St John the Baptist Catholic Church","Roman Catholic","10am Mass, subject to the weekly bulletin","https://www.stjohnthebaptistnormanton.org.uk/about","https://www.stjohnthebaptistnormanton.org.uk/about","catholic"),
 Featherstone:church("Featherstone Methodist Church","Methodist","10:45am worship","https://www.aireandcaldercircuit.org.uk/churches/featherstone/","https://www.aireandcaldercircuit.org.uk/worship/preaching-plan/","methodist"),
 Knottingley:church("St Botolph’s Church","Church of England","10am Parish Eucharist","https://www.stbotolphsknottingley.org.uk/","https://www.stbotolphsknottingley.org.uk/calendar/"),
 Hemsworth:church("St Helen’s Parish Church","Church of England, Catholic tradition","9:45am Sung Mass","https://parishofhemsworth.wordpress.com/","https://parishofhemsworth.wordpress.com/"),
};
const towns=["Pontefract","Castleford","Ossett","Horbury","Normanton","Featherstone","Knottingley","Hemsworth","South Kirkby","South Elmsall","Lupset","Sandal","Walton","Agbrigg","Ackworth","Altofts","Wrenthorpe","Wakefield"];
const outside=["Leeds","Bradford","Huddersfield","Dewsbury","Barnsley","Sheffield","York","Doncaster","Halifax","Manchester","London"];
const areaPattern = [...towns,...outside].join("|");
const townIn=(q:string)=>[...towns,...outside].find(t=>new RegExp("\\b"+t+"\\b","i").test(q));
const placeOnly=new RegExp("^(?:(?:what|how) about |(?:in|near) |and )?("+areaPattern+")(?: city centre| town centre| instead)?[?.! ]*$","i");
const dayOnly=/^(?:(?:what|how) about |and |on )?(?:today|tonight|tomorrow|(?:this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend)|new year['’]?s? (?:eve|day))(?: (?:morning|afternoon|evening))?[?!. ]*$/i;
const religious=/\b(?:church(?:es)?|worship|watch\s*night|crossover|mass|evensong|communion|cathedral|chapels?|mosques?|masjid|temples?|synagogues?|gurdwaras?|mandir|jum[u']?ah|jumu['’]?ah|salah|prayer|shabbat|sabbath|hindu|sikh|buddhist|jewish|muslim|christian|faith|anglican|catholic|methodist|baptist|pentecostal|orthodox|quaker|ramadan|eid|diwali|hanukkah|passover|vaisakhi)\b/i;
const explicitService=/\bservice of remembrance\b|\b(?:sunday|saturday|easter|christmas|new year['’]?s? (?:eve|day)|remembrance|watch\s*night|crossover)\s+(?:\w+\s+)?services?\b/i;
const season=/\b(?:new year['’]?s? (?:eve|day)|nye|watch\s*night|crossover|christmas|easter|good friday|holy week|remembrance|eid|ramadan|diwali|hanukkah|passover|vaisakhi)\b/i;
const dayWords=/\b(?:today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|next week|this week|morning|afternoon|evening|late|now|\d{1,2}\s+(?:jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*))\b/i;
const specificRite=/\b(?:mass|evensong|communion|eucharist|prayer|watch\s*night|crossover)\b/i;
const clockTime=/\b(?:at|after|before|from|until)\s+\d{1,2}(?::\d{2})?\b|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i;
const explicitOther=/\b(?:parking|park|car park|coffee|caf[eé]|restaurants?|food bank|bus(?:es)?|trains?|roadworks?|street|schools?|nursery|toddler|baby group|concerts?|markets?|tour|architecture|museum|wedding venue|hall hire|hire a hall|church hall hire|customer service|council service|service station|church street|chapel street|mass screening|body mass|mass shooting|crossovers? suv)\b/i;
type Faith="church"|"mosque"|"synagogue"|"hindu"|"sikh"|"buddhist"|"temple"|"general";
function kind(q:string):Faith {
 if(/\b(?:mosques?|masjid|muslim|islam|jum[u']?ah|jumu['’]?ah|salah|ramadan|eid)\b/i.test(q))return "mosque";
 if(/\b(?:synagogues?|jewish|shabbat|hanukkah|passover)\b/i.test(q))return "synagogue";
 if(/\b(?:gurdwaras?|sikh|vaisakhi)\b/i.test(q))return "sikh";
 if(/\b(?:hindu|mandir|diwali)\b/i.test(q))return "hindu";
 if(/\b(?:buddhist|buddhism)\b/i.test(q))return "buddhist";
 if(/\btemples?\b/i.test(q))return "temple";
 if(/\b(?:church(?:es)?|watch\s*night|crossover|mass|evensong|communion|cathedral|chapels?|christian|sunday (?:service|worship)|christmas|easter|remembrance|anglican|catholic|methodist|baptist|pentecostal|orthodox|quaker)\b/i.test(q))return "church";
 return "general";
}
function denomination(q:string):string | null {
 if(/\b(?:roman catholic|catholic|rc church)\b/i.test(q))return "catholic";
 if(/\b(?:anglican|church of england|c of e)\b/i.test(q))return "anglican";
 if(/\bmethodist\b/i.test(q))return "methodist";
 if(/\bbaptist\b/i.test(q))return "baptist";
 if(/\b(?:pentecostal|orthodox|quaker|united reformed|salvation army|evangelical)\b/i.test(q))return "other";
 return null;
}
function timing(q:string){return season.test(q)||dayWords.test(q)||clockTime.test(q)||specificRite.test(q)?q:null;}
const seasonalLegacy=(q:string)=>!!seasonalServiceKind(q)||/\bcarols?\b/i.test(q);
export function faithDelta(q:string, previous:ConversationState):TurnDelta|undefined {
 q=q.trim();
 const prior=previous.topic==="services" && typeof previous.constraints.faithMode==="string";
 const townReply=prior && placeOnly.test(q);
 const dayReply=prior && dayOnly.test(q);
 // Existing verified Christmas listings retain their own established route.
 // Do not steal parking, food, transport, concerts, school or venue tours.
 if(!townReply&&!dayReply){
  if((seasonalLegacy(q)&&(!/\b(?:new year|watch\s*night|crossover)\b/i.test(q))&&!(londonCalendar().today.slice(5)>"12-25"&&/\b(?:today|tonight|tomorrow)\b/i.test(q)))||explicitOther.test(q))return;
  if(!religious.test(q)&&!explicitService.test(q))return;
  if(/\bwhat(?:['’]s| is) on\b/i.test(q)&&/\bcathedral\b/i.test(q)&&!(/\b(?:services?|worship|mass|prayer|communion|evensong)\b/i.test(q)))return;
  if(/\b(?:what is|what does|meaning of|history of)\b/i.test(q)&&!(/\b(?:near|in|where|time)\b/i.test(q)))return;
 }
 const mode=townReply||dayReply?previous.constraints.faithMode:kind(q);
 const area=townIn(q) || (dayReply || (prior && /^(?:church(?:es)?|mosque|synagogue|hindu temple|sikh|gurdwara|buddhist|catholic|anglican|methodist|baptist)[?.! ]*$/i.test(q))?previous.area:null);
 const dateText=townReply?previous.constraints.faithTiming||null:timing(q);
 const den=townReply||dayReply?previous.constraints.faithDenomination||null:denomination(q);
 return {question:q,topic:"services",operation:"discover",newTopic:true,clearSelection:true,
  area:area||null,dateRange:eventDiscoveryWindow(dateText||"",null)||null,
  requirements:{faithMode:mode,faithTiming:dateText,faithDenomination:den}};
}
function make(reply:string,refs:Ref[],followups:string[]=[]){
 return {reply,sources:[...new Map(refs.map(r=>[r.url,r])).values()],followups};
}
const chooseTown="Which town in the Wakefield district are you looking in?";
const dates=(text:string):string[]=>text.match(/\b20\d{2}\b/g)||[];
export function faithAnswer(s:ConversationState){
 const mode=s.constraints.faithMode as Faith, q=String(s.constraints.faithTiming||""), den=s.constraints.faithDenomination;
 const town=s.area||"the Wakefield district";
 const inArea=" in "+town;
 const question=s.area?"":"\n\n"+chooseTown;
 const outsideArea=s.area&&outside.includes(s.area);
 const isNye=(/\b(?:new year['’]?s? eve|nye|watch\s*night|crossover)\b/i.test(q)&&(!dates(q).length||dates(q).includes("2026"))&&!/\b(?:tomorrow|next week|next month|next year|next sunday|next saturday)\b/i.test(q))||
  (/\b(?:tonight|today|this evening)\b/i.test(q)&&londonCalendar().today==="2026-12-31");
 const daytime=mode==="church"&&(!den||den==="anglican")&&!outsideArea&&(!s.area||s.area==="Wakefield")&&isNye&&londonCalendar().today==="2026-12-31";
 if(daytime){
  return make("For New Year’s Eve (Thursday 31 December 2026)"+inArea+", I couldn’t verify an evening, watchnight or crossover church service.\n\n"+
   link(cathedralWeek)+" lists daytime services only: 10am Morning Prayer and 12:30pm Eucharist with healing. Its current programme lists no evening service; the afternoon prayer is not listed today. This does not establish that no other church is holding a service. Checked "+checked+".\n\n"+
   "Check the Cathedral’s own timetable for late changes, or use "+link(finder)+" to check other local Anglican churches."+question,[cathedralWeek,finder]);
 }
 if(mode!=="church"){
  const target=mode==="mosque"?mosque:mode==="synagogue"?synagogue:mode==="hindu"?hindu:mode==="sikh"?sikh:mode==="buddhist"?buddhist:null;
  const kindLabel=mode==="mosque"?"mosque or prayer service":mode==="synagogue"?"synagogue service":mode==="hindu"?"Hindu temple":mode==="sikh"?"gurdwara":mode==="buddhist"?"Buddhist worship or meditation": "place of worship";
  if(target){
   const local=mode==="mosque" && (!s.area||s.area==="Wakefield");
   return make("For "+kindLabel+" enquiries"+inArea+", "+(local?"start with "+link(target)+".":"I haven't verified a local venue"+(outsideArea?" (outside the Wakefield district)":"")+". "+(mode==="mosque"?"For Wakefield city, not necessarily your town, see ":"For further enquiries, see ")+link(target)+".")+" I haven’t verified a specific service time or availability. Check with the venue or organisation before travelling."+question,[target]);
  }
  return make("I can help with places of worship"+inArea+". I can point you towards "+link(finder)+", "+link(mosque)+", "+link(synagogue)+", "+link(hindu)+", "+link(sikh)+" or "+link(buddhist)+". I haven't confirmed a specific service time or nearest venue.\n\nWhich tradition"+(s.area?"":" and town")+" are you looking for?",[finder,mosque,synagogue,hindu,sikh,buddhist]);
 }
 const anchor=outsideArea?null:faithAnchors[s.area||"Wakefield"];
 const suitable=anchor && (!den||anchor.denomination===den)?anchor:null;
 const signpost=den==="catholic"?catholic:den==="methodist"?methodist:den==="baptist"?baptist:finder;
 // Do not turn a Sunday routine into a date-confirmed recommendation. Other
 // days, evening windows, seasonal holidays or explicit dates require a
 // dated programme. Link the source rather than recycling a Sunday time.
 const regular=!q||(/\bsundays?\b/i.test(q)&&!specificRite.test(q)&&!season.test(q)&&!clockTime.test(q)&&!(/\b(?:tonight|evening|afternoon|late|after|before|\d{1,2}\s+(?:jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*))\b/i.test(q)));
 const date=s.dateRange?.kind==="day"?" on "+dateLabel(s.dateRange.from):"";
 if(!suitable) return make("For church services"+inArea+date+", I haven’t verified a matching church or service time"+(outsideArea?" (outside the Wakefield district)":"")+". Use "+link(signpost)+" to find or ask about the town and check the church’s own service list. "+(den==="other"?"This finder covers Anglican churches only; tell me the denomination or church name for a more specific source. ":"")+"I haven’t confirmed a service for the requested date."+question,[signpost]);
 const localTitle=s.area?town:"Wakefield city (one starting point in the district)";
 const heading="For church services in "+localTitle+":\n\n**"+suitable.name+"** ("+suitable.tradition+"). ";
 if(regular && londonCalendar().today>="2026-12-31" && londonCalendar().today<="2027-03-31"){
  return make(heading+"Its published usual Sunday service is "+suitable.sunday+". "+link(suitable.service)+".\n\nThis is the regular pattern, not confirmation for a particular date. Check "+link(suitable.seasonal)+" for holiday or other changes before travelling. Checked "+checked+". "+(den?"":"For other churches, use "+link(finder)+".")+question,[suitable.service,suitable.seasonal,...(den?[]:[finder])]);
 }
 return make(heading+"Check "+link(suitable.seasonal)+" for the date you want. I haven’t verified a service"+date+" at the requested time, so I wouldn’t assume the usual Sunday programme applies. Check directly with the church before travelling. "+(den?"":"For other churches, use "+link(finder)+".")+question,[suitable.seasonal,...(den?[]:[finder])]);
}
