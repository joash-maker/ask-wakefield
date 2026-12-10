import { bookingSignpost, requestsBooking, shortBookingRequest } from "./bookingPolicy.ts";
import type { ConversationState, TurnDelta } from "./types.ts";

type Kind = "paddlesports" | "pickleball" | "tennis" | "badminton" | "table tennis" | "basketball" | "football" | "cricket" | "walking" | "community" | "mixed";
type Visit = {detail:string, sourceUrl:string, lastVerified:string, juniorOnly?:boolean, maxAge?:number, minAge?:number};
type Entry = {name:string, area:string, sourceUrl:string, venueUrl?:string, bookingUrl?:string, enquiry?:boolean, reason?:string, junior?:boolean, minAge?:number, indoor?:boolean, free?:boolean, social?:boolean, visit?:Visit};
type ActivityQuery = {kind:Kind, area:string|null, focus:string|null, booking:boolean, firstVisit:boolean, indoor:boolean, outdoor:boolean, junior:boolean, age:number|null, freeOnly:boolean, timing:boolean, filter:boolean, more:boolean, social:boolean, bookForMe:boolean};

const centre = "https://www.wakefield.gov.uk/sport-and-leisure/leisure-centres-and-facilities/";
const racquet = "https://www.wakefield.gov.uk/sport-and-leisure/sport-activities-and-classes/racquet-sports";
const healthWalks="https://www.wakefield.gov.uk/sport-and-leisure/sport-activities-and-classes/walking/walking-groups";
const lightwaves="https://lightwaves.org.uk/facilities-prices/";
const pitches=centre+"hiring-playing-fields-and-sports-pitches";
const pickleballClub="https://www.wakefield.gov.uk/sport-and-leisure/sport-activities-and-classes/active-through-football/atf-wakefield-pickleball-club";
const reviewedOn="2026-12-09";
const firstVisitReviewedOn="2026-12-10";

// Reviewed source-backed directory. Programme information here is never a live slot,
// price or opening-hours promise. A first-visit detail requires its own evidence.
const entries:Record<Exclude<Kind,"mixed">,Entry[]> = {
 paddlesports:[
  {name:"Knottingley Canoe Club",area:"Normanton",sourceUrl:"https://knottingleycanoeclub.com/taster-session",bookingUrl:"https://knottingleycanoeclub.com/book-taster-session",enquiry:true,indoor:true,reason:"Beginner pool tasters at Normanton Leisure.",visit:{detail:"The club advertises a free, term-time indoor pool taster. Equipment is provided; bring swimwear and a towel. Use the club’s page to enquire about the next taster.",sourceUrl:"https://knottingleycanoeclub.com/taster-session",lastVerified:reviewedOn}},
  {name:"West Yorkshire Canoe Club",area:"South Elmsall",sourceUrl:"https://westyorkshirecanoeclub.com/",indoor:true,reason:"The club publishes indoor pool sessions at Minsthorpe Leisure Centre. Check its calendar for the next one."},
  {name:"Umbrella Canoe Club",area:"Wakefield",sourceUrl:"https://gopaddling.info/clubs/umbrella-family-centre-cic/",junior:true,minAge:8},
 ],
 pickleball:[
  {name:"Thornes Park Stadium",area:"Wakefield",sourceUrl:centre+"thornes-park-stadium",bookingUrl:racquet,indoor:true,reason:"Indoor court. A good starting point in Wakefield itself."},
  {name:"Featherstone Sports Complex",area:"Featherstone",sourceUrl:centre+"featherstone-sports-complex",bookingUrl:racquet,indoor:true,reason:"Another indoor option."},
  {name:"Aspire@ThePark",area:"Pontefract",sourceUrl:centre+"aspire-thepark/",bookingUrl:centre+"aspire-thepark/",reason:"Outdoor court at Pontefract Park."},
  {name:"Wakefield Pickleball Club",area:"South Elmsall",sourceUrl:pickleballClub,social:true,reason:"Social play at Minsthorpe Community College. The Council lists it as welcoming to beginners; check the club’s page for its next session.",visit:{detail:"New players are welcome at the social session at Minsthorpe Community College. Check the club information before going, and ask what it costs and whether you need a paddle.",sourceUrl:pickleballClub,lastVerified:firstVisitReviewedOn}},
 ],
 tennis:[
  {name:"Aspire@ThePark",area:"Pontefract",sourceUrl:centre+"aspire-thepark/",bookingUrl:racquet,reason:"Outdoor tennis courts at Pontefract Park."},
  {name:"Carr Lodge Park",area:"Horbury",sourceUrl:racquet,reason:"Public tennis courts listed by Wakefield Council."},
  {name:"Walton Parish Recreation Ground",area:"Walton",sourceUrl:racquet,reason:"Another public tennis option listed by the Council."},
 ],
 badminton:[
  {name:"Lightwaves Leisure & Community Centre",area:"Wakefield city centre",sourceUrl:lightwaves,venueUrl:lightwaves,indoor:true,reason:"Indoor courts on Lower York Street. The venue lists equipment hire."},
  {name:"Featherstone Sports Complex",area:"Featherstone",sourceUrl:centre+"featherstone-sports-complex",bookingUrl:racquet,indoor:true,reason:"The Council lists four indoor badminton courts."},
 ],
 "table tennis":[
  {name:"Thornes Park Stadium",area:"Wakefield",sourceUrl:racquet,indoor:true,free:true,reason:"The Council describes free drop-in tables when the facility is open, with equipment provided."},
  {name:"Lightwaves Leisure & Community Centre",area:"Wakefield city centre",sourceUrl:lightwaves,venueUrl:lightwaves,indoor:true,reason:"The venue lists table hire and equipment hire."},
 ],
 basketball:[
  {name:"Lightwaves Leisure & Community Centre",area:"Wakefield city centre",sourceUrl:lightwaves,venueUrl:lightwaves,indoor:true,reason:"The venue lists full-hall basketball hire. Enquire directly if you want to book."},
 ],
 football:[
  {name:"Lightwaves Leisure & Community Centre",area:"Wakefield city centre",sourceUrl:lightwaves,venueUrl:lightwaves,indoor:true,reason:"Indoor five-a-side hall hire."},
  {name:"Aspire@ThePark",area:"Pontefract",sourceUrl:pitches,bookingUrl:pitches,reason:"Outdoor 4G pitch listed for hire by Wakefield Council."},
  {name:"Featherstone Sports Complex",area:"Featherstone",sourceUrl:pitches,bookingUrl:pitches,reason:"Outdoor 3G pitch listed for hire by Wakefield Council."},
 ],
 cricket:[
  {name:"Wakefield Thornes Cricket Club",area:"Wakefield",sourceUrl:"https://www.ycspl.co.uk/clubs-grounds/clubs-grounds-sprotbrough-worsborough-bridge/",venueUrl:"https://wakefieldthornescc.play-cricket.com/",reason:"The league lists senior, women’s and junior cricket at its Field Lane ground.",junior:true},
  {name:"Calder Grove Cricket Club",area:"Calder Grove",sourceUrl:"https://www.pitchero.com/clubs/caldergrovecricketclub/",reason:"A club on Denby Dale Road. Ask the club which teams are recruiting."},
  {name:"Ossett Cricket Club",area:"Ossett",sourceUrl:"https://yourossettclub.co.uk/cricket/",reason:"The club publishes senior and junior programmes.",junior:true,visit:{detail:"The club describes All Stars for ages 5 to 8 as games that introduce catching, bowling and batting with soft balls and plastic bats. Ask the club whether the next programme is running before making plans.",sourceUrl:"https://yourossettclub.co.uk/cricket/",lastVerified:firstVisitReviewedOn,juniorOnly:true,minAge:5,maxAge:8}},
  {name:"Castleford Cricket Club",area:"Castleford",sourceUrl:"https://www.pitchero.com/clubs/castlefordcricketclub/contact",reason:"Its club page lists contacts for joining and enquiries."},
  {name:"Ackworth Cricket Club",area:"Ackworth",sourceUrl:"https://www.ycspl.co.uk/clubs-grounds/clubs-grounds-ackworth-eden-madras/",reason:"The league lists the club’s ground on Wakefield Road."},
 ],
 walking:[
  {name:"Wakefield Walking Club",area:"Wakefield",sourceUrl:"https://www.wakefieldwalkingclub.org.uk/",reason:"Organised walks at several distances.",visit:{detail:"Look for the club’s easier Wednesday walk, around five miles. Check the published grade and distance before you choose your first route.",sourceUrl:"https://www.wakefieldwalkingclub.org.uk/walk-types/",lastVerified:firstVisitReviewedOn}},
  {name:"Wakefield & District Ramblers",area:"Wakefield district",sourceUrl:"https://www.ramblersyorkshire.org/area-groups/wakefield-and-district.html",reason:"Its group programme is a good place to look for longer walks."},
  {name:"Wakefield Council health walks",area:"Wakefield district",sourceUrl:healthWalks,reason:"A timetable of group walks across the district.",visit:{detail:"Health walks are free and led by trained volunteers. They run for about 20 to 90 minutes; wear sensible shoes and clothes suitable for the weather.",sourceUrl:healthWalks,lastVerified:firstVisitReviewedOn}},
 ],
 community:[
  {name:"Dad Matters Wakefield & District",area:"Wakefield district",sourceUrl:"https://dadmattersyorkshire.uk/wakefield/",reason:"Peer support and activities for dads."},
  {name:"Wakefield Scouts",area:"Wakefield district",sourceUrl:"https://www.wakefieldscouts.org.uk/local-groups/",reason:"Find a local group or ask about volunteering.",junior:true},
  {name:"Community Wakefield activities",area:"Wakefield district",sourceUrl:"https://communitywakefield.org/activities",reason:"Browse local groups and activities by area or interest."},
 ],
};

const kinds:[Exclude<Kind,"mixed">,RegExp][]=[
 ["paddlesports",/\b(?:kayak(?:s|ing)?|canoe(?:s|ing)?|paddlesports?|stand[ -]up paddle(?:boarding)?|paddle[ -]?board(?:s|ing)?|sup(?: clubs?| sessions?| lessons?)?|paddle clubs?|paddling (?:clubs?|sessions?)|where.{0,30}paddl(?:e|ing))\b/i],
 ["pickleball",/\b(?:pickle[ -]?ball|pickelball|pic[ck]leball)\b/i],
 ["table tennis", /\b(?:table[ -]tennis|ping[ -]?pong)\b/i],
 ["tennis", /\btennis\b/i],
 ["badminton", /\b(?:badminton|badmington)\b/i],
 ["basketball", /\bbasketball\b/i],
 ["football", /\b(?:play football|football pitches?|(?:five|5)[ -]a[ -]side)\b/i],
 ["cricket",/\b(?:cricket|criket)\b/i],
];
const areas=["Wakefield city centre","Wakefield itself","South Elmsall","Calder Grove","Castleford","Pontefract","Featherstone","Knottingley","Normanton","Ackworth","Ossett","Horbury","Hemsworth","Walton","Sandal","Stanley","Westgate","Wood Street","Kirkgate"];
const outside=/\b(?:in|near|around|across|about) (?:leeds|bradford|huddersfield|barnsley|dewsbury|sheffield|york|kirklees)\b/i;
const handoff = /\b(?:parking|where (?:can|should) (?:i|we) park|bus|train|coffee|cafe|café|restaurants?|weather|what.s on|festival|bins?|tax|road closures)\b/i;
const localContext=/\b(?:clubs?|groups?|courts?|sessions?|training|join|play|find|where|wakefield|beginner|in|near)\b/i;
const aliases = new Map<string,Entry>();
for(const group of Object.values(entries))for(const e of group)aliases.set(e.name.toLowerCase(),e);
const isArea = (q:string,a:string)=>new RegExp("\\b"+a+"\\b","i").test(q);
const mixed = /\bwalking(?: groups?)?\b/i;
const community = /\bcommunity (?:groups?|clubs?|activities)\b/i;
const short = /^(?:(?:and|what about|how about|actually|in|near|around|on|for)\s+)?(?:[a-z ]{1,28})(?:[?!.]+)?$/i;

export function localActivitiesDelta(q:string,previous:ConversationState):TurnDelta|undefined {
 if(handoff.test(q))return;
 const prior:ActivityQuery|undefined=previous.topic==="activities"?previous.constraints.localActivities:undefined;
 const area=areas.find(a=>isArea(q,a));
 const district=/\b(?:wakefield district|whole district|across the district|anywhere in wakefield)\b/i.test(q);
 const mention=kinds.find(([,re])=>re.test(q))?.[0];
 const candidateKind=mention || prior?.kind;
 const candidates=candidateKind&&candidateKind!=="mixed"?entries[candidateKind]:[...aliases.values()];
 const named=candidates.find(e=>q.toLowerCase().includes(e.name.toLowerCase()));
 const namedKind=named?Object.entries(entries).find(([,rows])=>rows.includes(named))?.[0] as Kind|undefined:undefined;
 const racket=/\b(?:padel|paddle tennis)\b/i.test(q);
 const active:Kind|undefined=(!racket&&mention&&(localContext.test(q)||q.split(/\s+/).length<=2)?mention:undefined)||(!racket&&!prior?namedKind:undefined)
  ||(community.test(q)&&mixed.test(q)?"mixed":community.test(q)&&!/\b(?:dad matters|parent support|support groups?)\b/i.test(q)?"community":undefined)
  ||(/^(?:find (?:me )?|show (?:me )?)?(?:local )?walking groups?[?.!]*$/i.test(q) || /\b(?:walking groups?|health walks)\b/i.test(q)&&/\b(?:find|join|beginner|first|where|in wakefield|near|in ossett)\b/i.test(q)?"walking":undefined);
 const booking=requestsBooking(q);
 const firstVisit=/\b(?:beginner|beginners|first time|first session|first visit|taster|what to expect|kit|bring)\b/i.test(q);
 const timing=/\b(?:today|tomorrow|tonight|this weekend|next weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|when|what time|open now|spaces?|available now)\b/i.test(q);
 const junior=/\b(?:juniors?|children|kids?|aged? \d+|under[- ]\d+)\b/i.test(q);
 const indoor=/\bindoors?\b/i.test(q);
 const outdoor=/\boutdoors?\b/i.test(q);
 const age=q.match(/\b(?:aged?\s+|for (?:a |an )?)(\d{1,2})(?:\b|[- ]year)/i)?.[1]??q.match(/\b(\d{1,2})[- ]years?[- ]old\b/i)?.[1];
 const freeOnly=/\bfree\b/i.test(q);
 const narrowing=/\b(?:free|how much|prices?|cost|fees?|outdoor|girls?|women|adults? only|wheelchair|accessible)\b/i.test(q);
 const outsideDistrict=outside.test(q);
 const social=/\b(?:social(?: games?| sessions?| play)?|play(?:ing)? solo|drop[ -]in|join a (?:game|group))\b/i.test(q);
 const more=/^(?:any (?:others?|more)|what else|anything else|more options)[?.!]*$/i.test(q);
 const constraint=Boolean(area||district||booking||firstVisit||timing||junior||indoor||outdoor||age||narrowing||social||outsideDistrict);
 const bareBooking=shortBookingRequest(q)||/^(?:(?:where|how) (?:can|do) (?:i|we) (?:book|join)|booking|book( it)?|how much|first session|what should (?:i|we) bring)(?:[?!.]+)?$/i.test(q);
 const sensibleFollow=prior&&!racket&&(more||(constraint&&short.test(q))||bareBooking||/^(?:what happens|what should|what do i need|does it|do i need).{0,62}[?.!]*$/i.test(q)&&firstVisit||/^(?:are there |any |what about |how about |how much |which ).{1,65}[?.!]*$/i.test(q)&&constraint&&!/\b(?:cinemas?|museums?|galleries|statues|dramas?|library|schools?|playgrounds?|restaurants?|shows?)\b/i.test(q));
 const kind=active||(sensibleFollow?prior?.kind:undefined);
 if(!kind)return;
 const same=prior?.kind===kind;
 const priorArea=same&&!district?prior?.area:null;
 const scope=(area==="Wakefield itself"?"Wakefield":area)??priorArea??null;
 const plan:ActivityQuery={kind,area:outsideDistrict?"outside":scope,focus:named?.name??(same&&!area&&!district?prior?.focus??null:null),booking,firstVisit,indoor:indoor||(same&&!area&&!outdoor&&!!prior?.indoor),outdoor:outdoor||(same&&!area&&!indoor&&!!prior?.outdoor),junior:junior||(same&&!area&&!!prior?.junior),age:age?+age:same?prior?.age??null:null,freeOnly:freeOnly||(same&&!area&&!!prior?.freeOnly),timing,filter:narrowing&&!freeOnly&&!outdoor,more,social:social||(same&&!area&&!!prior?.social),bookForMe:/\byou\b.*\b(?:book|reserve)\b/i.test(q)};
 return {question:q,topic:"activities",operation:"discover",newTopic:!same,area:plan.area,requirements:{localActivities:plan}};
}

const markdownLink=(label:string,url:string)=>"["+label+"]("+url+")";
const nameLink=(e:Entry)=>markdownLink(e.name,e.sourceUrl);
const render=(e:Entry,booking:boolean)=>"- "+nameLink(e)+" · "+e.area+"."+(e.reason?" "+e.reason:"")+(booking&&e.bookingUrl&&e.bookingUrl!==e.sourceUrl?" "+markdownLink("Booking information",e.bookingUrl)+".":"");
const source=(e:Entry)=>({title:e.name,url:e.sourceUrl});
function bookingEntry(e:Entry) {
 // Go Paddling and league sites evidence the listing but do not book for it.
 const venueUrl=e.venueUrl??(/(?:gopaddling\.info|ycspl\.co\.uk|communitywakefield\.org)/i.test(e.sourceUrl)?undefined:e.sourceUrl);
 return {name:e.name,venueUrl,bookingUrl:e.bookingUrl,enquiry:e.enquiry};
}
const labels:Record<Kind,string>={paddlesports:"paddlesports clubs",pickleball:"pickleball options",tennis:"tennis courts",badminton:"badminton courts","table tennis":"table tennis venues",basketball:"basketball venues",football:"football pitches",cricket:"cricket clubs",walking:"walking groups",community:"community groups",mixed:"clubs and groups"};
function chipOptions(plan:ActivityQuery) {
 if(plan.kind==="mixed")return ["Find a walking group","Find community groups","What cricket clubs are there?"];
 if(plan.kind==="paddlesports")return plan.firstVisit?["Where can I book?","Any in South Elmsall?"]:["What happens at a first session?","Where can I book?"];
 if(plan.kind==="pickleball")return plan.booking?["Any indoor courts?","Any in Pontefract?"]:["Where can I book?","Any indoor courts?","Social games"];
 if(["tennis","badminton","table tennis","basketball","football"].includes(plan.kind)&&!plan.booking)return ["Where can I book?"];
 if(plan.kind==="cricket")return plan.junior?["Any in Ossett?"]:["Any junior cricket clubs?","Any in Ossett?"];
 if(plan.kind==="walking"&&!plan.firstVisit)return ["What should I bring?"];
 return [];
}

export function localActivitiesAnswer(plan:ActivityQuery) {
 const result=(reply:string,sources:{title:string,url:string}[],choices=chipOptions(plan))=>({reply,sources,verification:"district-activity-discovery-v1",choices});
 if(plan.area==="outside")return result("Ask Wakefield covers the Wakefield district. I don’t have checked "+labels[plan.kind]+" for that area.",[],[]);
 if(plan.more) {
  const url="https://www.askwakefield.co.uk/activities";
  return result("I haven’t verified any more "+labels[plan.kind]+(plan.area?" in "+plan.area:" for that search")+". You could try another town or "+markdownLink("browse local activities",url)+".",[{title:"Ask Wakefield activities",url}],[]);
 }
 if(plan.kind==="mixed"){
  const blocks:[string,Entry[]][]=[["Clubs",[entries.cricket[0],entries.paddlesports[0]]],["Walking",entries.walking],["Community",entries.community]];
  if(plan.booking)return bookingSignpost(blocks.flatMap(([,group])=>group.map(bookingEntry)),plan.bookForMe);
  return result("Here are a few groups across the Wakefield district.\n\n"+blocks.map(([title,items])=>"**"+title+"**\n"+items.map(v=>render(v,false)).join("\n")).join("\n\n")+"\n\nUse the group’s page to check joining arrangements and upcoming dates.",blocks.flatMap(([,rows])=>rows.map(source)));
 }
 let rows=entries[plan.kind];
 const selected=plan.focus?rows.find(e=>e.name===plan.focus):null;
 if(selected)rows=[selected];
 else if(plan.area)rows=rows.filter(e=>e.area===plan.area || (plan.area==="Wakefield"&&e.area==="Wakefield city centre") || ((plan.kind==="community"||plan.kind==="walking")&&e.area==="Wakefield district"));
 if(plan.indoor)rows=rows.filter(e=>e.indoor);
 if(plan.kind==="pickleball"&&plan.social)rows=rows.filter(e=>e.social);

 if(plan.outdoor&&plan.kind==="pickleball")rows=rows.filter(e=>!e.indoor);
 if(plan.freeOnly&&plan.kind==="table tennis")rows=rows.filter(e=>e.free);
 if(plan.freeOnly&&plan.kind==="paddlesports")rows=rows.filter(e=>e.visit&&/free/.test(e.visit.detail));
 if(plan.age!=null)rows=rows.filter(e=>e.minAge==null||plan.age!>=e.minAge);
 if(plan.junior&&plan.kind==="cricket")rows=rows.filter(e=>e.junior);
 if(plan.booking)return bookingSignpost(rows.map(bookingEntry),plan.bookForMe);
 if(!rows.length){
  const directory=plan.kind==="pickleball"?racquet:plan.kind==="walking"?healthWalks:"https://www.askwakefield.co.uk/activities?category=sport";
  return result("I haven’t verified "+labels[plan.kind]+(plan.area?" in "+plan.area:" matching that request")+". "+markdownLink("Check the activity directory",directory)+", or try another town in the Wakefield district.",[{title:"Activity directory",url:directory}],[]);
 }
 const scope=plan.area?" in "+plan.area:" across the Wakefield district";
 const heading=selected?"**"+selected.name+"**":"Here are "+labels[plan.kind]+scope+".";
 const tail=plan.timing?"I haven’t checked availability for that time. Check directly before travelling.":(plan.filter||plan.freeOnly&&!["paddlesports","table tennis"].includes(plan.kind)||plan.outdoor&&plan.kind!=="pickleball"||plan.age!=null)?"I haven’t verified that requirement. Check with the provider before booking.":plan.kind==="pickleball"&&!plan.social?"For Aspire courts, use the "+markdownLink("Aspire racquet sports timetable and booking guide",racquet)+" to check prices and available slots.":plan.kind==="cricket"?"Check directly about training, fees and places before joining.":"Check the provider’s page for current dates and places.";
 const canShowVisit = plan.firstVisit || (plan.kind==="paddlesports"&&(!plan.junior||plan.freeOnly));
 const reviewedVisits = canShowVisit ? rows.filter(({visit})=>visit?.lastVerified && visit.sourceUrl &&
  (!visit.juniorOnly || plan.junior || plan.age != null) &&
  (plan.age==null || ((visit.minAge==null || plan.age>=visit.minAge) && (visit.maxAge==null || plan.age<=visit.maxAge)))) : [];
 const details=reviewedVisits.map(e=>"**What to expect at a first session: "+e.name+"**\n"+
  e.visit!.detail+" "+markdownLink(plan.kind==="paddlesports"?"Club taster information":"First-visit details",e.visit!.sourceUrl)+".");
 const picks=plan.kind==="pickleball"&&rows.some(e=>e.social)&&rows.some(e=>!e.social)
   ? ["**Book a court**\n"+rows.filter(e=>!e.social).map(e=>render(e,plan.booking)).join("\n"),"**Join a social game**\n"+rows.filter(e=>e.social).map(e=>render(e,plan.booking)).join("\n")].join("\n\n")
   : rows.map(e=>render(e,plan.booking)).join("\n");
 return result([heading,picks,...details,tail].join("\n\n"),[...rows.map(source),...reviewedVisits.filter(e=>e.visit!.sourceUrl!==e.sourceUrl).map(e=>({title:e.name+" first-visit details",url:e.visit!.sourceUrl})),...rows.flatMap(e=>plan.booking&&e.bookingUrl?[{title:e.name+" booking information",url:e.bookingUrl}]:[]),...(plan.kind==="pickleball"?[{title:"Aspire racquet sports",url:racquet}]:[])]);
}
