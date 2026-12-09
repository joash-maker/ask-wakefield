import { bookingSignpost, knownBookingVenue, requestsBooking, shortBookingRequest } from "./bookingPolicy.ts";
import { load } from "cheerio";
import { eventWeekWindow, weekdayInWindow } from "../event-week-window.js";
import { londonCalendar } from "../event-request-policy.js";
import type { ConversationState, TurnDelta } from "./types.ts";

const council = "https://www.wakefield.gov.uk/sport-and-leisure/";
const centre = council + "leisure-centres-and-facilities/";
const aspire = centre + "aspire-thepark/";
const sunLane = centre + "sun-lane-leisure";
const normanton = centre + "normanton-leisure";
const experience = "https://experiencewakefield.co.uk/";
const sportIndex = council + "sport-activities-and-classes";
const groups = [
  { label:"Gyms and swimming", kinds:["gym","swimming"], picks:[
    ["Normanton Leisure", "Normanton", normanton, "Gym and pool.", ["gym","swimming"]],
    ["Sun Lane Leisure", "Wakefield city centre", sunLane, "Pool, gym and fitness classes.", ["gym","swimming"]],
  ] },
  { label:"Padel and squash", kinds:["padel","squash"], picks:[
    ["Wakefield Padel Club", "Wakefield", "https://wakefieldsportsclub.com/padel/", "Outdoor courts. Use the club’s booking link for slots.", ["padel"]],
    ["Wakefield Sports Club", "Wakefield", "https://wakefieldsportsclub.com/", "The club lists a squash section.", ["squash"]],
  ] },
  { label:"Running and walking", kinds:["running","walking"], picks:[
    ["Wakefield District Harriers", "Wakefield", "https://wakefieldharriers.co.uk/road-xc/", "Road and cross-country running groups.", ["running"]],
    ["Council walking groups", "", council + "sport-activities-and-classes/walking/walking-groups-timetable", "A district-wide starting point for group walks.", ["walking"]],
  ] },
  { label:"Pilates and yoga", kinds:["pilates","yoga"], picks:[
    ["Aspire@ThePark", "Pontefract", aspire, "Its timetable covers yoga and fitness Pilates.", ["pilates","yoga"]],
  ] },
] as const;
const areas = ["Wakefield city centre","Castleford","Pontefract","Ossett","Horbury","Normanton","Featherstone","Knottingley","Hemsworth","South Elmsall","Sandal","Stanley"];
const kinds = [
  ["pilates", /\b(?:pilates|palatise)\b/i],
  ["yoga", /\b(?:yoga|yogo)\b/i],
  ["padel", /\b(?:padel|paddle tennis)\b/i],
  ["squash", /\bsquash\b/i],
  ["gym", /\bgyms?\b/i],
  ["swimming", /\b(?:swim(?:ming)?|pools?)\b/i],
  ["running", /\b(?:running|parkrun)\b/i],
  ["walking", /\b(?:walking|group walks?)\b/i],
] as const;
const dayRe = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight|(?:this |next )?weekend|this week|next week)\b/i;
type Sport = { kind:string|null, area:string|null, day:string|null, date:string|null, beginner:boolean, time:string|null, minutes:number|null, after:boolean, timeUnclear:boolean, age:number|null, budget:string|null, more:boolean, booking?:boolean, bookForMe?:boolean };
const fresh:Sport = {kind:null,area:null,day:null,date:null,beginner:false,time:null,minutes:null,after:false,timeUnclear:false,age:null,budget:null,more:false};
const follow = /^(?:(?:what|how) about |anything |any others? |in |near |around |on |for |only |actually,? )?/i;
const titleCase = (s:string) => s[0].toUpperCase() + s.slice(1);
const broadSport = /^(?:(?:what|which) (?:local )?(?:sports? and leisure activities|sports?, gyms, running clubs, swimming and fitness activities|sports? (?:or|and|&) fitness(?: activities)?|leisure activities|sports?)(?: (?:can i do|are available))?|(?:explore )?(?:sports? (?:and|&) (?:fitness|leisure)|leisure activities))(?: (?:in|across|around) (?:the )?wakefield(?: district)?)?[?.!]*$/i;
const foodGuide = /^(?:(?:explore|show me|tell me about|what about) )?(?:wakefield(?: district)?['’]s )?(?:food (?:and|&) drink|food scene)(?: (?:in|across|around) (?:the )?wakefield(?: district)?)?[?.!]*$/i;
const cultureGuide = /^(?:(?:explore|show me|tell me about) )?(?:local )?(?:arts?,? culture (?:and|&) heritage|arts? (?:and|&) culture|culture (?:and|&) heritage)(?: (?:in|across|around) (?:the )?wakefield(?: district)?)?[?.!]*$/i;

export function districtGuideDelta(q:string, previous:ConversationState):TurnDelta|undefined {
  if (foodGuide.test(q)) return {
    question:q, topic:"food", operation:"discover", newTopic:true,
    needs:["coffee"], requirements:{districtGuideMode:"food"},
  };
  if (cultureGuide.test(q)) return {question:q,topic:"guide",operation:"discover",newTopic:true,requirements:{districtGuideMode:"culture"}};
  const prior:Sport|undefined = previous.topic === "activities" ? previous.constraints.sportGuide : undefined;
  const broad = broadSport.test(q);
  const booking=requestsBooking(q);
  // Keep council services, event queries and established directory handoffs on their own paths.
  if (/^Help me find an activity in |\b(?:coffee|café|cafe|restaurants?|bins?|pharmacy|parking|bus|train|what.s on|festival|concert|weather|swimming lessons?|running club.*suits my ability|independent running club)\b/i.test(q)) return;
  const specific = kinds.find(([,pattern]) => pattern.test(q))?.[0];
  const area = areas.find(a => new RegExp("\\b" + a + "\\b","i").test(q));
  const dayMatch = q.match(dayRe)?.[1]?.toLowerCase();
  const explicitDistrict = /\b(?:whole district|across the district|anywhere in wakefield)\b/i.test(q);
  const anyLevel = /\b(?:any level|any ability|doesn[’' ]?t have to be (?:for )?beginners?)\b/i.test(q);
  const anyPrice = /\b(?:any price|no budget limit|paid is fine)\b/i.test(q);
  const beginner = /\b(?:beginners?|new to it|first time)\b/i.test(q);
  const time = q.match(/\b(?:morning|afternoon|evening)\b/i)?.[0]?.toLowerCase();
  const clock = q.match(/\b(1[0-2]|[1-9])(?::([0-5]\d))?\s*([ap])\.?m\.?\b|\b([01]\d|2[0-3]):([0-5]\d)\b/i);
  const minutes = clock ? (clock[3] ? (+clock[1] % 12 + (clock[3].toLowerCase()==="p"?12:0))*60 + +(clock[2]||0) : +clock[4]*60 + +clock[5]) : undefined;
  const age = /\b(?:aged?|years? old|for (?:a |an )?\d{1,2})\b/i.test(q)
    ? q.match(/\b(\d{1,2})\b/)?.[1] : undefined;
  const budget = q.match(/\b(?:only )?free\b|\blow[- ]cost\b|(?:under|up to)\s*£\s*\d{1,3}/i)?.[0]?.toLowerCase();
  const more = /^(?:any (?:more|others?)|more|what else|anything else|other options)[?.!]*$/i.test(q);
  const justRefining = /^(?:any time|all day|morning|afternoon|evening|beginners?(?: only)?|first time|only free(?: ones)?|free|today|tomorrow|tonight|(?:(?:this|next) )?weekend|(?:(?:this|next) )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?: (?:morning|afternoon|evening))?|nearby)[?.!]*$/i.test(q.replace(follow,""));
  const bareClock = !clock && /(?:\b(?:at|around|after|from)\s+|^)\d{1,2}(?=[?.!\s]*$|\s+(?:please|on)\b)/i.test(q);
  const isClockRefinement = (clock || bareClock) && /^(?:at |after |from )?[\d: .apm!?]+$/i.test(q);
  const asksCost = /^(?:how much(?: does it cost)?|what(?:’|')?s the price|is it free|prices?|fees?)[?.!]*$/i.test(q.replace(follow,""));
  const scopeText = q.replace(follow,"").replace(/[?.!]+$/,"").trim().toLowerCase();
  const scoped = Boolean(explicitDistrict || (area && (scopeText===area.toLowerCase() ||
    (dayMatch && scopeText.startsWith(area.toLowerCase()+" ")))));
  const standalone = specific && prior?.kind && specific!==prior.kind && /^(?:find|where can|where is)/i.test(q) && !/there|same|instead/i.test(q);
  const activityRequest = specific && (prior || q.length<26 || /\b(?:where|when|find|play|join|book|near|in wakefield|class(?:es)?|sessions?|courts?)\b/i.test(q));
  if (!broad && !activityRequest && !(prior && (shortBookingRequest(q) || justRefining || isClockRefinement || asksCost || anyLevel || anyPrice || scoped || more || (/^(?:actually|for|only|what about|how about|in|near)\b/i.test(q) && (dayMatch || area || age || budget))))) return;
  const plan:Sport = {...(prior && !broad && !standalone ? prior : fresh), more, booking, bookForMe:/\byou\b.*\b(?:book|reserve)\b/i.test(q)};
  if (specific && !broad) plan.kind=specific;
  if (area) plan.area=area;
  if (explicitDistrict) plan.area=null;
  if (anyLevel) plan.beginner=false;
  else if (beginner) plan.beginner=true;
  if (time) {
    plan.time=time;
    plan.minutes=null;
    plan.after=false;
    plan.timeUnclear=false;
  }
  if (minutes != null) {
    plan.minutes=minutes;
    plan.timeUnclear=false;
    plan.after=/\b(?:after|from)\b/i.test(q);
  }
  if (bareClock) plan.timeUnclear=true;
  if (/\b(?:any time|all day)\b/i.test(q)) {
    plan.time=null;
    plan.minutes=null;
    plan.after=false;
    plan.timeUnclear=false;
  }
  if (age && +age < 100) plan.age=+age;
  if (anyPrice) plan.budget=null;
  else if (budget) plan.budget=budget;
  else if (asksCost) plan.budget="price to check";
  if (dayMatch) {
    plan.day=dayMatch;
    const exactDay = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(dayMatch);
    const day = exactDay ? weekdayInWindow(dayMatch, eventWeekWindow("this week")!) : undefined;
    const week = exactDay && (day != null && day < londonCalendar().today || /\bnext\s/i.test(q)) ? "next week" : "this week";
    plan.date = exactDay ? weekdayInWindow(dayMatch,eventWeekWindow(week)!) : ["today","tonight","tomorrow"].includes(dayMatch) ? eventWeekWindow(dayMatch==="tonight"?"today":dayMatch)?.start ?? null : null;
  }
  return {question:q,topic:"activities",operation:broad?"discover":"filter",newTopic:!prior || broad || Boolean(standalone),area:plan.area,reference:!broad,requirements:{districtGuideMode:"sport",sportGuide:plan}};
}

function result(reply:string, sources:{title:string,url:string}[], verification:string) {
  return {reply,sources:[...new Map(sources.map(s=>[s.url,s])).values()],verification};
}

export function foodAndCultureGuide(mode:string) {
  if (mode==="food") {
    const picks = [
      ["Coffee and bakeries", "Eller Coffee in Ossett", experience+"venue/eller-coffee/", "Start here if coffee is the main event."],
      ["Lunch by the river", "Queen’s Mill Tearooms in Castleford", experience+"venue/queens-mill-tearooms/", "Homemade food and coffee roasted at the mill."],
      ["More places to eat", "Experience Wakefield’s food and drink guide", experience+"plan-your-visit/food-drink/", "Browse pubs, farm shops, restaurants and afternoon tea across the district."],
    ];
    return result("From an independent coffee stop to lunch in a historic mill, here are a few ways to explore the Wakefield district.\n\n"+picks.map(([group,name,url,note])=>`**${group}**\n[${name}](${url}) · ${note}`).join("\n\n")+"\n\nWould you like coffee or somewhere to eat in a particular town?",picks.map(([,title,url])=>({title,url})),"district-food-guide-v1");
  }
  return result("Here are a few ways into the Wakefield district’s arts, culture and heritage.\n\n**Art indoors**\n[The Hepworth Wakefield](https://hepworthwakefield.org/) for sculpture and exhibitions.\n\n**Art outdoors**\n[Yorkshire Sculpture Park](https://ysp.org.uk/) for sculpture in the landscape.\n\n**Local history**\n[Pontefract Castle](https://museumsandcastles.wakefield.gov.uk/visit/pontefract-castle/plan-your-visit-to-pontefract-castle/) for the story of the castle ruins.\n\nThese are places to explore, not dated listings. Are you looking for a gallery, a heritage visit or what’s on?",[{title:"The Hepworth Wakefield",url:"https://hepworthwakefield.org/"},{title:"Yorkshire Sculpture Park",url:"https://ysp.org.uk/"},{title:"Pontefract Castle",url:"https://museumsandcastles.wakefield.gov.uk/visit/pontefract-castle/plan-your-visit-to-pontefract-castle/"}],"district-culture-guide-v1");
}

// Only use exact dated rows from the centre’s official timetable. Never infer
// a session, price, spaces or suitability from a programme page or generic hours.
export function readAspireClasses(html:string, sport:Sport, now=Date.now()) {
  const kind = kinds.find(([k]) => k===sport.kind)?.[1];
  if (!kind || !sport.date || sport.age != null || sport.budget || sport.timeUnclear || html.length > 3_000_000) return [];
  const raw = load(html)("#timetable-data").attr("value");
  if (!raw) return [];
  let days:unknown;
  try { days=JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(days)) return [];
  const rows = days.filter(d=>typeof d?.Date==="string" && d.Date.slice(0,10)===sport.date)
    .flatMap(d=>(sport.time?[titleCase(sport.time)]:["Morning","Afternoon","Evening"]).flatMap(part=>Array.isArray(d[part])?d[part]:[]));
  const prettyTime = new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"Europe/London"});
  const iso = new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"});
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const start = Date.parse(row.StartUtc);
    if (row.SiteId!=="AP" || row.TypeInd!=="class" || typeof row.Name!=="string" || !/^[a-z][a-z /-]{0,39}$/i.test(row.Name) || !kind.test(row.Name) ||
       !Number.isFinite(start) || start <= now || iso.format(start)!==sport.date ||
       row.IsCancelled===true || row.Cancelled===true || /cancelled|canceled/i.test(row.Description || "") ||
       (sport.beginner && !/\b(?:suitable for beginners|ideal for beginners|all abilities|all fitness levels|no experience (?:needed|required))\b/i.test(row.Description || ""))) continue;
    const clock = prettyTime.format(start);
    const [hours,minutes]=clock.split(":").map(Number);
    const local=hours*60+minutes;
    if (sport.minutes!=null && (sport.after ? local<sport.minutes : local!==sport.minutes)) continue;
    const key=row.Name+":"+start;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({title:row.Name,start,clock});
  }
  return out.sort((a,b)=>a.start-b.start).slice(0,3);
}

export async function sportGuide(sport:Sport) {
  const {kind,area,day,date,time,beginner,age,budget,more}=sport;
  const clock = sport.timeUnclear ? "time to clarify" : sport.minutes==null ? "" : (sport.after?"from ":"at ")+String(Math.floor(sport.minutes/60)).padStart(2,"0")+":"+String(sport.minutes%60).padStart(2,"0");
  const filter = [day && titleCase(day),time,clock,beginner && "beginner-friendly",age && "age "+age,budget].filter(Boolean).join(", ");
  const scope = area ? "in "+area : "across the Wakefield district";
  const sections = groups.map(group=>({...group, picks:group.picks.filter(([,town,, ,tags])=>
    (!kind || (tags as readonly string[]).includes(kind)) && (!area || town.toLowerCase()===area.toLowerCase()))})).filter(g=>g.picks.length);
  const programme = sections.flatMap(g=>g.picks.map(([title,,url])=>({title,url})));
  if(sport.booking)return bookingSignpost(programme.map(({title,url})=>knownBookingVenue(title)??{name:title,venueUrl:url}),sport.bookForMe);
  const selected = kind ? (kind==="pilates" || kind==="yoga" ? titleCase(kind) : kind) : "sport and leisure";
  const paths = sections.map(g=> (sections.length>1 ? "**"+g.label+"**\n" : "") + g.picks.map(([name,town,url,note])=>`- [${name}](${url})${town?" · "+town:""}. ${note}`).join("\n"));
  if (date && (kind==="pilates" || kind==="yoga") && (!area || area==="Pontefract") && !budget && age==null && !more) {
    try {
      const response = await fetch(aspire,{signal:AbortSignal.timeout(4500),headers:{"User-Agent":"AskWakefield/2.0 (+https://www.askwakefield.co.uk)"}});
      const sessions = response.ok ? readAspireClasses(await response.text(),sport) : [];
      if (sessions.length) {
        const when = new Intl.DateTimeFormat("en-GB",{weekday:"long",day:"numeric",month:"long",timeZone:"Europe/London"}).format(new Date(date+"T12:00:00Z"));
        return result(`**Published sessions for ${when}**\nAspire@ThePark, Pontefract\n\n${sessions.map(row=>`- ${row.title} · ${row.clock}`).join("\n")}\n\n[Official timetable and booking](${aspire})\n\nTimes are from the council timetable. Check prices and spaces before booking.`,programme,"district-sport-session-v1");
      }
    } catch {}
  }
  const fallback = `[Browse the council’s sport and activity directory](${sportIndex})`;
  const intro = (filter || more || !programme.length)
    ? `I haven’t verified ${more?"another":"a"} ${kind?"match for "+selected:"session"} ${scope}${filter?" ("+filter+")":""}.`
    : `Here ${sections.length>1?"are a few ways to get moving":"are places to start for "+selected} ${scope}.`;
  const end = sport.timeUnclear ? "What time did you mean? Please include am or pm." : !filter && !more && !kind ? "What would you like to try, and is there a town that suits you?" : "";
  return result([intro, (filter || more) && programme.length ? "**Programme links, not confirmed matches**" : "", ...paths,
    !programme.length ? fallback : "Check the provider’s page for current times, costs and booking.",end].filter(Boolean).join("\n\n"),
    programme.length?programme:[{title:"Wakefield Council sport and activities",url:sportIndex}],"district-sport-guide-v1");
}
