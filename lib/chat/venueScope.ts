import { seasonalServiceKind } from "../events/seasonal-services.js";
import { eventWeekWindow } from "../event-week-window.js";
import type { ConversationState, TurnDelta } from "./types.ts";

const venues = [
  {id:"cathedral", name:"Wakefield Cathedral", alias:/\b(?:wakefield cathedral|the cathedral)\b/i, key:/^wakefield cathedral$/i, host:"wakefieldcathedral.org.uk", url:"https://www.wakefieldcathedral.org.uk/whats-happening/events/"},
  {id:"hepworth", name:"The Hepworth Wakefield", alias:/\b(?:the )?hepworth(?: wakefield)?\b/i, key:/^(?:the )?hepworth(?: wakefield)?(?: galleries)?$/i, host:"hepworthwakefield.org", url:"https://hepworthwakefield.org/whats-on/"},
  {id:"ysp", name:"Yorkshire Sculpture Park", alias:/\b(?:ysp|yorkshire sculpture park)\b/i, key:/^(?:ysp|yorkshire sculpture park)(?:,? wakefield)?$/i, host:"ysp.org.uk", url:"https://ysp.org.uk/whats-on/events"},
  {id:"wx", name:"WX Wakefield Exchange", alias:/\b(?:wx(?: wakefield exchange| exchange)?|wakefield exchange)\b/i, key:/^(?:wx(?: wakefield exchange| exchange)?|wakefield exchange)$/i, host:"wxwakefield.co.uk", url:"https://wxwakefield.co.uk/whats-on"},
  {id:"theatre", name:"Theatre Royal Wakefield", alias:/\b(?:theatre royal(?: wakefield)?|wakefield theatre royal)\b/i, key:/^(?:theatre royal(?: wakefield)?|wakefield theatre royal|matcham auditorium)$/i, host:"theatreroyalwakefield.co.uk", url:"https://www.theatreroyalwakefield.co.uk/whats-on/"},
  {id:"nostell", name:"Nostell", alias:/\bnostell\b/i, key:/^(?:nt |national trust )?nostell(?: priory)?(?:,? national trust)?$/i, host:null, url:"https://www.nationaltrust.org.uk/visit/yorkshire/nostell/events"},
  {id:"pontefract-castle", name:"Pontefract Castle", alias:/\bpontefract castle\b/i, key:/^pontefract castle$/i, host:null, url:"https://museumsandcastles.wakefield.gov.uk/visit/pontefract-castle/plan-your-visit-to-pontefract-castle/"},
] as const;
export const eventVenue = (id:unknown)=>venues.find(v=>v.id===id);
export function atEventVenue(record:any, venue:NonNullable<ReturnType<typeof eventVenue>>){
  const name=String(record.venue||record.fields?.venue||"").trim();
  if (venue.key.test(name)) return true;
  if (!venue.host) return false;
  try {return new URL(record.sourceUrl || record.url).hostname.replace(/^www\./,"")===venue.host;} catch {return false;}
}
export function applyVenueScope(q:string, delta:TurnDelta, previous:ConversationState):TurnDelta {
  const venue=venues.find(v=>v.alias.test(q)) ||
    (/\b(?:what(?:[’']?s| is) on|events?|shows?)\s+at\s+the theatre(?=\s+(?:today|tomorrow|this|next)\b|[?!.\s]*$)/i.test(q)
      ? eventVenue("theatre") : undefined);
  const explicitEvents=Boolean(seasonalServiceKind(q)) || /\b(?:what(?:[’']?s| is) on|events?|exhibitions?|shows?|carols?|happening|programme|calendar)\b/i.test(q);
  const softName=venue && q.replace(venue.alias,"").replace(/\b(?:at|in|near|what about|how about|and)\b|[!?,.]/gi,"").trim().length===0;
  const scoped=venue && (explicitEvents || softName && previous.topic==="events") && !/\b(?:near|parking|drive|from|between|route|how .{0,15} get|coffee|café|food)\b/i.test(q);
  if (scoped && !delta.selectedId && !delta.selectedName) return {
    ...delta,topic:"events",operation:"discover",area:null,
    dateRange:delta.dateRange || (previous.topic==="events" && (softName || !delta.newTopic) ? previous.dateRange : null) || eventWeekWindow("this week"),
    weekday:delta.weekday ?? (softName ? previous.weekday : null),
    clearSelection:true, reference:true,
    requirements:{...delta.requirements,venueScope:venue.id},
  };
  if (!venue && previous.constraints.venueScope &&
      (delta.topic === "events" || delta.family) &&
      !/\b(?:there|that (?:place|venue)|at it|same place)\b/i.test(q) &&
      /\b(?:plan (?:a |an |my |our )?(?:day|weekend|saturday|sunday) with (?:the )?(?:kids|children)|family (?:day out|outing)|day out with|where can (?:we|i) take|things to do|somewhere to take)\b/i.test(q))
    return {...delta,topic:"events",newTopic:true,operation:"discover",clearSelection:true,
      dateRange:delta.dateRange || (delta.weekday ? eventWeekWindow("next seven days") : null),
      requirements:{...delta.requirements,venueScope:null}};
  if (!venue && previous.constraints.venueScope &&
      (delta.area!=null || /\b(?:whole district|across (?:the )?wakefield|anywhere in wakefield)\b/i.test(q) || explicitEvents && delta.operation==="discover" && !delta.reference))
    return {...delta,operation:"discover",clearSelection:true,requirements:{...delta.requirements,venueScope:null}};
  return delta;
}
