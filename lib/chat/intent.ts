import { faithDelta } from "./faithServices.ts";
import { essentialDelta } from "./essentialServices.ts";
import {residentDelta} from "./residents.ts";
import { visitDelta } from "./visitIdeas.ts";
import { activityTopic } from "../events/activity-search.js";
import { christmasWindow, seasonalServiceKind } from "../events/seasonal-services.js";
import { localActivitiesDelta } from "./localActivities.ts";
import { districtGuideDelta } from "./districtGuide.ts";
import { acceptsOffer, asksStillOn } from "./openChat.ts";
import type { ConversationState, TurnDelta, Topic } from "./types.ts";
import { eventWeekWindow, weekdayInWindow } from "../event-week-window.js";
import { childAges, datedLeisureRequest, isLeisureDiscovery, londonCalendar } from "../event-request-policy.js";
import { outingTime } from "../outing-time.js";
import { selectedOuting, outingParty } from "../outing-companion.js";
import { contextualOutingPlan, fallbackOutingPlan } from "../outing-planner.js";
import {
  requestedPlaceTimeConstraint,
  outingServices,
} from "./providers/sourceReaders.js";
import { identityText, placeDay, placeParkingFollowup, resolvePlace, selectedLocalPlace, shortPlaceDay } from "./entityIdentity.ts";
import { PLACES } from "../askwakefield-places-data.js";
import { foodCentres, foodLocationReply, foodStreets } from "./foodLocation.ts";
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
// Relax only punctuation, "&"/"and", and a trailing edition year.
// A short alias must identify one listing, not just contain an event keyword.
const spokenTitle=(value:string)=>norm(value.replace(/&/g," and ").replace(/\btheater\b/gi,"theatre"));
const editionless=(value:string)=>spokenTitle(value).replace(/\s+20\d{2}$/,"");
function matchSpokenEvent(question:string,previous:ConversationState){
  const q=spokenTitle(question), clock=outingTime(question,false);
  const includes=(title:string)=>(" "+q+" ").includes(" "+title+" ");
  const date=previous.weekday&&previous.dateRange
    ? weekdayInWindow(previous.weekday,previous.dateRange)
    : previous.dateRange?.kind==="day"?previous.dateRange.start:null;
  const candidates=previous.resultCards.filter(c=>c.entityType==="event"&&typeof c.title==="string"&&c.title&&
    (!date||c.dates?.includes(date)||c.occurrenceDates?.includes(date)||c.startDate===date||
      (c.startDate&&c.startDate<=date&&c.endDate>=date)));
  const exact=candidates.filter(c=>includes(spokenTitle(c.title))).sort((a,b)=>b.title.length-a.title.length);
  const choices=exact.length?exact.filter(c=>spokenTitle(c.title)===spokenTitle(exact[0].title)):candidates.filter(c=>{
    const alias=editionless(c.title);
    return alias.split(" ").length>=3&&alias!==spokenTitle(c.title)&&includes(alias)&&
      // If they supply a year it must match exactly.
      !new RegExp(" "+alias+" 20\\d{2}(?: |$)").test(" "+q+" ");
  });
  const groups=new Set(choices.map(c=>JSON.stringify([editionless(c.title),spokenTitle(c.venue||""),c.sourceUrl||c.url||c.id])));
  if(groups.size!==1)return undefined;
  const clockMatches=(c:any)=>clock!=null&&typeof c.start==="string"&&Number(c.start.slice(0,2))*60+Number(c.start.slice(3,5))===clock;
  return choices.find(clockMatches)||choices.find(c=>c.id===previous.selectedId)||choices[0];
}
export async function extractIntentAndDelta(
  question: string,
  previous: ConversationState,
  messages: any[] = [],
): Promise<TurnDelta> {
  const q = question.trim().replace(/\bwhare\b/gi,"where"),
    n = norm(q),
    cal = londonCalendar();
  const essential = essentialDelta(q, previous); if (essential) return essential;
  const faith = faithDelta(q,previous); if(faith)return faith;
  const resident = residentDelta(q,previous); if(resident)return resident;
  const visit = visitDelta(q, previous);
  if (visit) return visit;
  // "Where can we park?" is a parking question. "Thornes Park" is not.
  const asksParking =
    /\bparking\b|\bwhere (?:\w+ ){0,3}park\b|\b(?:place|somewhere) to park\b/i.test(
      q,
    );
  const delta: TurnDelta = {
    question: q,
    operation: "discover",
    requirements: { missingPriorList: false },
    reference:
      /\b(?:it|there|nearby|those|them|these|that|still|same|else|instead|what about|how about)\b/i.test(
        q,
      ),
  };
  // Resolve the current turn's venue before considering any earlier selection.
  const venueText = q.replace(/^(?:and |so )?(?:what about |how about |tell me about |where is |is |what time (?:does|do) |when (?:does|do) )/i, "")
    .replace(/[?!. ]+$/, "")
    .replace(/(?:['’]s)?\s+(?:open|close|opening hours)(?:\s+(?:right now|now|today|tonight|tomorrow|(?:on\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)))?$/i, "")
    .replace(/\s+(?:bar|deli)\s+(?:in\s+)?wakefield$/i, "")
    .replace(/\s+(?:in\s+)?wakefield(?: city centre)?$/i, "");
  const exactVenue = resolvePlace({name: venueText});
  if (!asksParking && exactVenue && /^AW-R01[2-5]$/.test(exactVenue.id)) {
    const hours = /\b(?:hours?|open|close|closing)\b/i.test(q);
    const day = q.match(placeDay)?.[1]?.toLowerCase();
    const visitDate = day && ["today","tomorrow"].includes(day) ? eventWeekWindow(day) : undefined;
    const weekday = visitDate
      ? new Intl.DateTimeFormat("en-GB",{weekday:"long",timeZone:"Europe/London"}).format(new Date(visitDate.start+"T12:00:00Z")).toLowerCase()
      : day;
    return {...delta,topic:"food",newTopic:true,area:"Wakefield city centre",
      operation:hours ? "hours" : "detail",selectedId:exactVenue.id,selectedName:exactVenue.name,
      ...(weekday ? {weekday} : {}),...(visitDate ? {dateRange:visitDate} : {})};
  }
  const shortGyros = /^(?:(?:any|some)\s+)?gyros[?!. ]*$/i.test(q);
  const heldDiningArea = previous.topic === "food" && previous.area && previous.area !== "Wakefield city centre";
  const dishInWakefield = /^(?:(?:where (?:can|could) (?:i|we) (?:get|eat|find)|(?:find|recommend) (?:me )?|any)\s+)?(?:some )?gyros(?: (?:in|near) (?:the )?wakefield(?: city centre| district)?)?[?!. ]*$/i.test(q);
  if (dishInWakefield && !(shortGyros && heldDiningArea)) return {
    ...delta, topic:"food", newTopic:true, operation:"detail",
    area:"Wakefield city centre", selectedId:"AW-R011", selectedName:"Gyros Bros",
  };
  const clockRequirement = requestedPlaceTimeConstraint([
    { role: "user", content: q },
  ]);
  if (clockRequirement) delta.placeTime = clockRequirement;
  if (/\bany time|all day\b/i.test(q)) delta.placeTime = null;
  const acknowledgement =
    /^(?:(?:thanks(?: a lot)?|thank you(?: very much)?|cheers|great|lovely|brilliant|perfect|cool|ok(?:ay)?|sounds good)[!,.\s]*){1,3}$/i.test(
      q,
    );
  // Taking up the offer made after a closed day.
  const offered = previous.constraints.eventFocus?.offerDate;
  if (offered && acceptsOffer(q))
    return {
      question: "Parking and coffee",
      topic: "events",
      operation: "parking",
      selectedId: previous.selectedId || undefined,
      selectedName: previous.selectedName || undefined,
      dateRange: {
        kind: "day",
        start: offered,
        end: offered,
        from: offered,
        today: cal.today,
      },
      weekday: new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        timeZone: "Europe/London",
      })
        .format(new Date(offered + "T12:00:00Z"))
        .toLowerCase(),
    };
  if (
    /^yes(?: please)?[!.\s]*$/i.test(q) &&
    previous.dateRange?.kind === "this-week" &&
    previous.dateRange.today === previous.dateRange.end
  ) {
    return {
      question: q,
      topic: "events",
      operation: "discover",
      dateRange: eventWeekWindow("next week")!,
    };
  }
  // Widen the previous search, rather than interpreting a reply to our offer
  // as a new business. Keep the filters and refresh the open-now evidence.
  const wider = /^(?:(?:yes(?: please)?[, ]+)?(?:try|check|search) (?:a |the )?wider area|widen (?:it|the search)|across (?:the )?(?:whole )?district|search the whole district|widen to wakefield city centre)[?!. ]*$/i.test(q);
  const acceptWider = /^(?:yes(?: please)?|yeah|sure|go ahead|please do)[?!. ]*$/i.test(q);
  if (previous.topic === "food" && previous.placeTime?.mode === "now" &&
      previous.lastIntent === "food.discovery" && previous.constraints.checkedOpenSearch === true &&
      (wider || acceptWider)) {
    const narrow = foodStreets(previous.constraints.coffeeStreets).length > 0 ||
      foodCentres(previous.constraints.coffeeCentres).length > 0;
    const explicitDistrict = /\bdistrict\b/i.test(q);
    const area = narrow && !explicitDistrict ? previous.area || "Wakefield city centre" : null;
    if (narrow || previous.area) return {...delta,topic:"food",reference:true,operation:"filter",
      area,clearSelection:true,placeTime:{mode:"now"},dateRange:null,weekday:null,
      needs:previous.needs,requirements:{...delta.requirements,checkedOpenSearch:true,
        coffeeStreets:[],coffeeCentres:[],coffeeLocation:null,eventFocus:null,outing:null}};
    if (wider) return {...delta,topic:"food",operation:"clarify",
      requirements:{...delta.requirements,alreadyDistrictFoodSearch:true}};
  }
  if (acknowledgement || (acceptWider && previous.topic === "food" && previous.selectedId)) {
    delta.operation = "ack";
    return delta;
  }
  // A setting refinement is not a new outing. Keep the signed date, ages
  // and budget, and have retrieval check the full eligible listings again.
  const indoorRefinement = previous.topic === "events" &&
    /^(?:(?:and|so|what about|how about|anything|something)\s+)?(?:indoors?|outdoors?|under cover)(?:\s+(?:in|near)\s+([a-z ]+))?[?!. ]*$/i.exec(q);
  if (indoorRefinement) {
    const town = indoorRefinement[1]?.trim();
    const area = town && /^(?:castleford|pontefract|ossett|horbury|normanton|featherstone|knottingley|hemsworth|south elmsall|south kirkby|wakefield city centre)$/i.test(town)
      ? town[0].toUpperCase() + town.slice(1).toLowerCase() : undefined;
    if (!town || area) return {...delta,topic:"events",operation:"discover",reference:true,clearSelection:true,
      ...(area ? {area} : {}),
      requirements:{...delta.requirements,eventSetting:/^.*\boutdoors?\b/i.test(q) ? "outdoor" : "indoor", ...(area ? {venueScope:null} : {})}};
  }
  const cuisine = /^(?:(?:and|any|what about|how about|some|find me|where (?:can|could) (?:i|we) (?:get|find|eat))\s+)?(greek|italian|indian|chinese|thai|turkish|mexican|japanese|korean|vietnamese|bangladeshi)(?:\s+(?:food|restaurants?|takeaways?|places?))?(?:\s+(?:in|near)\s+(wakefield(?: city centre| district)?|castleford|pontefract|ossett|horbury|normanton|featherstone|knottingley|hemsworth|south elmsall|south kirkby))?[?!. ]*$/i.exec(q);
  if (cuisine || shortGyros && heldDiningArea) {
    const town = cuisine?.[2]?.toLowerCase();
    return {...delta,topic:"food",operation:"discover",newTopic:previous.topic!=="food",reference:previous.topic==="food",
      ...(town ? {area:/^wakefield(?: district)?$/.test(town) ? null : town[0].toUpperCase()+town.slice(1)} : {}),
      needs:["food"],clearSelection:true,
      requirements:{...delta.requirements,restaurantSearch:true,cuisine:cuisine ? cuisine[1].toLowerCase() : "greek",diningStyle:/\btakeaways?\b/i.test(q)||shortGyros?"takeaway":/\brestaurants?\b/i.test(q)?"restaurant":undefined}};
  }
  const localActivities = localActivitiesDelta(q,previous);
  if (localActivities) return localActivities;
  const guide = districtGuideDelta(q, previous);
  if (guide) return guide;
  // Resolve short follow-ups against an explicitly selected café before
  // generic date/parking routes. Full new searches still go through routing.
  const priorPlace = selectedLocalPlace(previous);
  const parkingTarget = asksParking ? q.match(/\b(?:near|by|for|at)\s+(.+?)[?!. ]*$/i)?.[1] : undefined;
  const namedParking = parkingTarget ? resolvePlace({name: parkingTarget}) : undefined;
  const placeParking = namedParking || (placeParkingFollowup.test(q) ? priorPlace : undefined);
  const asksHours = /\b(?:opening hours|open|close|closing|what time)\b/i.test(q);
  const anchoredHours = priorPlace && (shortPlaceDay.test(q) ||
    (asksHours && /^(?:(?:and|so)\s+)?(?:when (?:does it|do they)|is it|are they|what (?:time|are (?:its|their) hours)|opening hours|(?:open|closed)\b)/i.test(q) &&
      !/\b(?:caf[eé]s|coffee shops|other|events?|market)\b/i.test(q) &&
      !/\b(?:near|in|at)\s+[a-z]/i.test(q.replace(/\bat \d/g, ""))));
  if (placeParking || anchoredHours) {
    const p = placeParking || priorPlace!;
    const day = q.match(placeDay)?.[1]?.toLowerCase();
    const namedDay = day && !["today", "tomorrow"].includes(day) ? day : undefined;
    const visitDate = !placeParking && day && !namedDay ? eventWeekWindow(day) : undefined;
    const dateWeekday = visitDate && new Intl.DateTimeFormat("en-GB", {weekday:"long", timeZone:"Europe/London"}).format(new Date(visitDate.start+"T12:00:00Z")).toLowerCase();
    return { ...delta, topic:"food", operation:placeParking ? "parking" : "hours", reference:true,
      selectedId:p.id, selectedName:p.name,
      ...(visitDate ? {dateRange:visitDate} : {}),
      ...(namedDay || dateWeekday ? {weekday:namedDay || dateWeekday} : {}) };
  }
  const genericOpen = /^(?:and |so |what about )?(?:(?:is (?:there )?)?(?:anything|anywhere)(?: else)? (?:still )?open|what(?:['’]s| is) open)(?: (?:right )?now)?(?: (?:in|near) [a-z ]{2,32})?[?!. ]*$/i.test(q);
  const mealOpen = /\b(?:food|lunch|dinner|caf[eé]s?|coffee|restaurants?|takeaways?|sit[- ]down|dine[- ]in|places? to eat|somewhere to eat)\b/i.test(q) &&
    !/\b(?:events?|market|festival|pharmacy|chemist|family|kids?|gluten|allerg\w*|vegan|wheelchair|accessible|halal|parking|station|after|before)\b/i.test(q);
  if ((clockRequirement?.mode === "now" || genericOpen) && !/\b(?:tomorrow|tonight|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|after|before|later|next|weekend|at \d|market|festival|pharmacy|chemist|library|supermarket|swimming|car park)\b/i.test(q) && !exactVenue && (genericOpen || mealOpen && !/^(?:is|does) (?!there\b|any\b|anywhere\b|anything\b)/i.test(q))) {
    const town = q.match(/\b(pontefract|castleford|ossett|horbury|normanton|featherstone|knottingley|hemsworth|south elmsall|south kirkby)\b/i)?.[1];
    const locationWords = q.match(/\b(?:in|on|near|around|at|by)\s+([\p{L} .,'’&-]+?)(?:\s+(?:open (?:right )?now|(?:right )?now))?[?!. ]*$/iu)?.[1]?.trim();
    const local = locationWords ? foodLocationReply("coffee in " + locationWords, previous) : undefined;
    const nearCalder = /\b(?:near|around|by)\s+(?:denby dale road|calder park|durkar)\b/i.test(q);
    const area = nearCalder ? "Calder Park and Durkar" : local?.area ?? (town ? town[0].toUpperCase()+town.slice(1).toLowerCase() :
      /\b(?:wakefield city|city centre|in town|central wakefield)\b/i.test(q) ? "Wakefield city centre" :
      /\bwakefield(?: district)?\b/i.test(q) ? null : previous.topic === "food" ? previous.area : null);
    const preserveScope = !locationWords && area === previous.area && previous.topic === "food";
    const inherited = previous.topic === "food" ? previous.needs : [];
    const lastCategory = /\b(?:cafe|coffee|espresso|bakery)\b/i.test(priorPlace?.type || "") ? "coffee"
      : /\b(?:restaurant|deli|takeaway|diner|pizzeria)\b/i.test(priorPlace?.type || "") ? "food" : null;
    const needs = mealOpen ? [!/\b(?:lunch|dinner)\b/i.test(q) && /\b(?:caf[eé]s?|coffee)\b/i.test(q) ? "coffee" : "food"]
      : inherited.length ? inherited : lastCategory ? [lastCategory] : [];
    const nowDining = /\b(?:takeaways?|pickup|collection)\b/i.test(q) ? "takeaway" :
      /\b(?:restaurants?|sit[- ]down|dine[- ]in)\b/i.test(q) ? "sit-down" :
      !mealOpen ? previous.constraints.nowDining ?? null : null;
    if (needs.length && needs.every(n=>n==="coffee" || n==="food")) return {...delta,topic:"food",operation:"filter",
      newTopic:previous.topic!=="food",clearSelection:true,area,weekday:null,dateRange:null,placeTime:{mode:"now"},needs,
      requirements:{...delta.requirements,checkedOpenSearch:true,restaurantSearch:needs[0]==="food",nowDining,
        cuisine:mealOpen ? null : previous.constraints.cuisine ?? null,eventFocus:null,outing:null,
        coffeeStreets:(nearCalder ? [] : local?.streets) ?? (preserveScope ? previous.constraints.coffeeStreets : []),
        coffeeCentres:local?.centres ?? (preserveScope ? previous.constraints.coffeeCentres : []),
        coffeeLocation:local?.locality ? local.area : preserveScope ? previous.constraints.coffeeLocation : null}};
    if (!needs.length && genericOpen && !/\b(?:events?|market|pharmacy|chemist|library|supermarket|swimming|shops?|car park)\b/i.test(q) && ["general","food"].includes(previous.topic))
      return {...delta,operation:"clarify",requirements:{...delta.requirements,openKindClarification:true}};
  }
  const foodLocation = foodLocationReply(q, previous);
  if (foodLocation) return {
    ...delta,
    topic: "food",
    operation: foodLocation.askStation ? "clarify" : foodLocation.more ? "more" : "filter",
    newTopic: previous.topic !== "general" && previous.topic !== "food",
    reference: true,
    clearSelection: true,
    area: foodLocation.area,
    requirements: {
      ...delta.requirements,
      coffeeStreets: foodLocation.streets || [],
      coffeeCentres: foodLocation.centres || [],
      coffeeLocation: foodLocation.station || foodLocation.locality ? foodLocation.area : null,
      pendingStation: Boolean(foodLocation.askStation),
    },
  };
  const music =
    /\b(?:music(?:al)?|gigs?|concerts?|live bands?|choirs?|jazz|blues|orchestra)\b/i.test(
      q,
    );
  const noMusic =
    /\b(?:no|not|without|exclude|skip|avoid|anything but)\s+(?:live\s+)?(?:music|gigs?|concerts?|bands?)\b/i.test(
      q,
    );
  const restrictions: string[] = [];
  for (const [pattern, label] of [
    [/dairy.free|lactose|milk allergy/i, "dairy-free"],
    [/\bvegan\b/i, "vegan"],
    [/gluten.free|coeliac/i, "gluten-free"],
    [/nut.free|nut allergy|allerg(?:y|ies)|anaphylaxis/i, "allergy"],
    [/wheelchair|step.free|accessible/i, "accessibility"],
    [/dog.friendly|with (?:our|my|the) dog/i, "dog access"],
  ] as [RegExp, string][]) {
    if (pattern.test(q)) restrictions.push(label);
  }
  if (restrictions.length) delta.restrictions = restrictions;
  const needs: string[] = [];
  if (/\b(?:coffee|caf[eé]s?|caffeine|cappuccino|latte|espresso)\b/i.test(q))
    needs.push("coffee");
  if (
    /hot chocolate|cocoa|something warm for (?:the )?(?:little ones|kids)/i.test(
      q,
    )
  )
    needs.push("hot_chocolate");
  if (!needs.length && /somewhere (?:\w+ ){0,2}to (?:warm up|sit down)/i.test(q))
    needs.push("coffee");
  if (/\b(?:desserts?|cakes?|puddings?)\b/i.test(q)) needs.push("dessert");
  if (
    /\b(?:snack|bite|quick food|fast food|burgers?|chips|fries|peckish|something quick|mcdonald|greggs)\b/i.test(
      q,
    )
  )
    needs.push("snack");
  if (
    /\b(?:dinner|meal|good food|eat|eating|hungry|starving|restaurants?|lunch|thali|takeaway|delivery|brunch|breakfast)\b/i.test(
      q,
    )
  )
    needs.push("food");
  const carols = /\b(?:christmas carols?|carols by candlelight|carols? (?:services?|concerts?|singing|sung)|lessons and carols|(?:hear|sing|singing|any|find) (?:some |the )?carols|carols? (?:at|in|near|on|this|next))\b/i.test(q) || /^carols[?!. ]*$/i.test(q.trim());
  const serviceKind = seasonalServiceKind(q);
  const christmasMarkets = /\b(?:christmas|festive)\s+markets?\b/i.test(q);
  const generalMarkets = !christmasMarkets && /^(?:(?:are there|show me) )?(?:(?:any|what|which|local) )?markets?\b/i.test(q);
  const workshop = !/\b(?:how to|instructions|tutorial|at home|what (?:winter|summer|spring|autumn) festivals? feature)\b/i.test(q) ? activityTopic(q) : null;
  const datedLeisure = datedLeisureRequest(q);
  const familyDiscovery = isLeisureDiscovery(q) &&
    /\b(?:famil(?:y|ies)|kids?|children)\b/i.test(q);
  const asksForPlaces = /\b(?:somewhere|(?:a |any )?places?)\s+to\s+take\b|\bwhere\s+(?:can|should|could)\s+(?:i|we)\s+take\b/i.test(q);
  const isEvent =
    datedLeisure || familyDiscovery ||
    christmasMarkets || generalMarkets || carols || serviceKind || workshop ||
    /\b(?:what(?:'|’)s on|what is on|events?|happening|festivals?|weekend|exhibition|parade|light up)\b/i.test(q) ||
    music;
  const isGuide =
    /rainy day|wet weather|indoor activities|coffee.*books.*art|three hours.*(?:books|art)|plan.*(?:museum|gallery|cathedral)/i.test(
      q,
    );
  const isActivity =
    /\b(?:sports?|fitness|swimming|clubs?|community|walking groups?|running|padel|gym|tutoring|music lessons?|after.school)\b/i.test(
      q,
    ) && !isEvent;
  const services =
    /\b(?:bins?|parking|transport|pharmac\w*|chemist|council|pothole|library|libraries|bus|train|station)\b/i.test(
      q,
    );
  let topic: Topic | undefined = isEvent
    ? "events"
    : isGuide
      ? "guide"
      : isActivity
        ? "activities"
        : needs.length
          ? "food"
          : services
            ? "services"
            : undefined;
  if (previous.topic === "events" && asksParking) topic = "events";
  if (
    previous.constraints.indoorGuide &&
    /city centre|parking/i.test(q) &&
    !needs.length
  )
    topic = "guide";
  if (
    /parking|tell me.*about|more.*details|what time|when.*start|family.friendly/i.test(
      q,
    ) &&
    previous.selectedId &&
    previous.resultCards.some(
      (c) => c.id === previous.selectedId && c.entityType === "event",
    ) &&
    !needs.length
  )
    topic = "events";
  // "Tell me about the Christmas market" points at the one market already listed.
  const described =
    /\b(?:tell me|more about|what about|how about|details|what time|when|how much|parking|park)\b/i.test(q)
      ? q.match(/\b(?:the|that) (?:christmas |festive )?(market|fair|show|concert|trail|workshop)\b/i)?.[1]
      : null;
  const matching = described
    ? previous.resultCards.filter(
        (c) =>
          c.entityType === "event" &&
          new RegExp("\\b" + described + "s?\\b", "i").test(c.title || ""),
      )
    : [];
  const spokenOf = matchSpokenEvent(q,previous);
  const pendingParking=previous.constraints.pendingEventParking;
  if (pendingParking && spokenOf &&
    (spokenTitle(q)===spokenTitle(spokenOf.title)||spokenTitle(q)===editionless(spokenOf.title))) {
    return {
      question:q, topic:"events", operation:"parking", reference:true,
      selectedId:spokenOf.id,selectedName:spokenOf.title,
    };
  }
  const namedEvent =
    spokenOf || (matching.length === 1 ? matching[0] : undefined);
  if (namedEvent && (!needs.length || /\bparking\b/i.test(q))) {
    topic = "events";
    delta.selectedId = namedEvent.id;
    delta.selectedName = namedEvent.title;
    delta.operation = "detail";
  }
  const place =
    PLACES.find((p) => !/^AW-R01[2-5]$/.test(p.id) && (" " + n + " ").includes(" " + norm(p.name) + " ")) ||
    resolvePlace({name: q.replace(/^(?:what about|how about|tell me about|where is)\s+/i, "").replace(/[?!. ]+$/, "")}) ||
    resolvePlace({name: venueText});
  if (place && !isEvent && !isGuide && !services) {
    topic = "food";
    delta.selectedName = place.name;
    delta.selectedId = place.id;
    delta.operation = /hours|open|close|closing/i.test(q) ? "hours" : "detail";
  }
  if (
    (previous.constraints.familyPlan && !isEvent) ||
    (previous.constraints.cityItinerary &&
      !/what(?:['’]s| is) on|events?|weekend/i.test(q))
  )
    topic = "guide";
  if (!topic) topic = previous.topic;
  delta.topic = topic;
  delta.newTopic =
    topic !== previous.topic &&
    !delta.reference &&
    previous.topic !== "general" &&
    !namedEvent;
  if (
    previous.constraints.eventFocus?.id &&
    topic === "food" &&
    !/tomorrow|next week|castleford|pontefract|ossett|horbury|normanton/i.test(
      q,
    )
  )
    delta.newTopic = false;
  if (delta.newTopic && !delta.selectedId)
    delta.operation = "discover";
  if (
    !delta.newTopic &&
    previous.topic === topic &&
    previous.resultCards.length
  )
    delta.operation = delta.operation === "detail" ? "detail" : "filter";
  if (
    /\b(?:hours|open|close|closing)\b|what time|when do.*start/i.test(q) &&
    !isEvent
  )
    delta.operation = "hours";
  if (asksParking) delta.operation = "parking";
  // "What about parking?" after coffee is still a parking question.
  if (
    asksParking &&
    previous.topic === "food" &&
    !previous.selectedName &&
    /^(?:(?:and|so) )?(?:(?:what|how) about )?parking[?!. ]*$/i.test(q)
  )
    delta.topic = topic = "events";
  if (/\b(?:more|others?|another|alternatives)\b/i.test(q) && !delta.selectedId) {
    delta.operation = "more";
    if (topic === "food" && !previous.constraints.eventFocus && !previous.constraints.outing?.anchor) delta.clearSelection = true;
  }
  if (
    /\b(?:full list|whole list|show all|all again|start again|reset)\b/i.test(q)
  ) {
    delta.resetFilters = true;
    delta.operation = "filter";
    if (previous.topic === "events") delta.area = null;
  }
  if (music) {
    if (noMusic) {
      delta.excludeCategories = ["music"];
      delta.includeCategories = [];
    } else delta.includeCategories = ["music"];
  }
  // "Anything in the evening?" after a music search asks for anything at all.
  if (
    !music &&
    /^\W*(?:(?:and|so|is there)\s+)?anything\s+(?:(?:on\s+)?(?:in the (?:morning|afternoon|evening)|tonight|this evening))\b/i.test(
      q,
    )
  )
    delta.anyCategory = true;
  let weekday = q
    .match(
      /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
    )?.[1]
    ?.toLowerCase();
  // Tonight is a London-local calendar date, not a request for clarification.
  // Apply only to event discovery, not a café's opening-hours enquiry.
  let range = eventWeekWindow(q);
  if (topic === "events" && !range && !/\bweekend\b/i.test(q))
    range = christmasWindow(q, cal.today) as typeof range;
  if (carols || serviceKind) {
    delta.includeCategories = [serviceKind || "carols"];
    delta.anyCategory = true;
    delta.clearSelection = true;
    delete delta.selectedId;
    delete delta.selectedName;
    delta.operation = "discover";
    if (serviceKind && !range && !weekday && previous.topic === "events" && previous.dateRange)
      range = previous.dateRange;
  }
  // A written calendar date takes precedence over a relative weekday.
  const explicitDate = topic === "events" && q.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
  if (explicitDate) {
    const month = ["january","february","march","april","may","june","july","august","september","october","november","december"].indexOf(explicitDate[2].toLowerCase()) + 1;
    const d = explicitDate[3] + "-" + String(month).padStart(2, "0") + "-" + explicitDate[1].padStart(2, "0");
    const parsed = new Date(d + "T12:00:00Z");
    if (Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === d) {
      range = { kind: "day", start: d, end: d, from: d, today: cal.today };
      weekday = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][parsed.getUTCDay()];
    }
  }
  if (!range && topic === "events" && /\b(?:tonight|this evening)\b/i.test(q) && !weekday)
    range = eventWeekWindow("today");
  if (!range && /\bweekend\b/i.test(q))
    range = {
      kind: "weekend",
      start: cal.saturday,
      end: cal.sunday,
      from: cal.today > cal.saturday ? cal.today : cal.saturday,
      today: cal.today,
    };
  if (
    !range &&
    weekday &&
    (!previous.dateRange || previous.dateRange.kind === "day" ||
      ((workshop || previous.constraints.eventActivity || previous.includeCategories.some(c=>c==="market" || c==="christmas-market")) &&
        (weekdayInWindow(weekday,previous.dateRange) || "") < cal.today))
  ) {
    const base = new Date(cal.today + "T12:00:00Z");
    const target = [
      "sunday",
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
    ].indexOf(weekday);
    base.setUTCDate(base.getUTCDate() + ((target - base.getUTCDay() + 7) % 7));
    const d = base.toISOString().slice(0, 10);
    range = { kind: "day", start: d, end: d, from: d, today: cal.today };
  }
  if ((carols || serviceKind) && !range && !weekday) {
    const end = new Date(cal.today + "T12:00:00Z");
    end.setUTCDate(end.getUTCDate() + 30);
    range = {kind:"seasonal",start:cal.today,from:cal.today,end:end.toISOString().slice(0,10),today:cal.today};
  }
  if ((carols || serviceKind) && !weekday) delta.weekday = null;
  if (christmasMarkets && !carols && !namedEvent && !/tileyard|hepworth|wood street|light up|wakefield christmas market\b|tell me|what time|when|start|close/i.test(q) && !needs.length && !/parking/i.test(q)) {
    delta.includeCategories = ["christmas-market"];
    if (!range && !weekday) {
      const end = new Date(cal.today + "T12:00:00Z");
      end.setUTCDate(end.getUTCDate() + 30);
      range = { kind: "seasonal", start: cal.today, from: cal.today, end: end.toISOString().slice(0, 10), today: cal.today };
      delta.timeWindow = null;
      delta.resetFilters = true;
      delta.operation = "discover";
    }
  }
  if (range) {
    delta.dateRange = range;
    if (
      topic === "events" &&
      (range.start !== previous.dateRange?.start ||
        range.end !== previous.dateRange?.end)
    )
      delta.operation = "discover";
  }
  if (weekday) delta.weekday = weekday;
  if (/\b(?:clear|any|all|no particular)\s+(?:dates?|days?)\b/i.test(q)) {
    delta.dateRange = null;
    delta.weekday = null;
  }
  if (/\b(?:evening|tonight|night|after work)\b/i.test(q))
    delta.timeWindow = { startHour: 17, endHour: 24, label: "evening" };
  if (/\bmorning\b/i.test(q))
    delta.timeWindow = { startHour: 0, endHour: 12, label: "morning" };
  if (/\bafternoon\b/i.test(q))
    delta.timeWindow = { startHour: 12, endHour: 17, label: "afternoon" };
  if (/\bany time|all day\b/i.test(q)) delta.timeWindow = null;
  const budgetPreference = /\b(?:low[- ]cost|inexpensive|cheap|budget[- ]friendly)\b/i.test(q);
  if (budgetPreference && (familyDiscovery || previous.family)) {
    // Free is an honest starting point; never guess what "low-cost" means.
    delta.freeOnly = true;
    delta.requirements = {...delta.requirements, lowCostPreference: true};
  } else if (/\b(?:free|no charge|no cost)\b/i.test(q)) {
    delta.freeOnly = true;
    delta.requirements = {...delta.requirements, lowCostPreference: false};
  }
  if (familyDiscovery || (previous.family && asksForPlaces)) {
    delta.requirements = {...delta.requirements, familyVisitDiscovery: true};
    if (!namedEvent && !asksParking && !delta.selectedId) delta.clearSelection = true;
  }
  if (/\b(?:events? only|only (?:show |list )?(?:me )?(?:actual |scheduled )?events?)\b/i.test(q))
    delta.requirements = {...delta.requirements, familyVisitDiscovery: false};
  if (/\b(?:paid|ticketed)\b/i.test(q)) delta.paidOnly = true;
  if (/\b(?:famil(?:y|ies)|kids?|children)\b/i.test(q)) delta.family = true;
  const ages = childAges(q, Boolean(previous.family || delta.family));
  if (ages.length) {
    delta.ages = ages;
    delta.family = true;
  }
  if (/\b(?:include (?:non.family events|adult events|events for adults)|(?:remove|clear|drop) (?:the )?(?:family|kids?|children.?s) filter|(?:not|no longer) (?:just |only )?for (?:the )?(?:kids?|children)|(?:all|any) ages welcome isn.t (?:needed|required))\b/i.test(q)) {
    delta.family = false;
    delta.ages = [];
  }
  if (needs.length) delta.needs = needs;
  const restaurantQuery = needs.length === 1 && needs[0] === "food" &&
    /\b(?:places? to eat|somewhere to eat|good food|restaurants?|sunday lunch|sunday dinner|sunday roast)\b/i.test(q) && !delta.selectedId;
  if (needs.length || delta.selectedId) {
    delta.requirements = {...delta.requirements, restaurantSearch: restaurantQuery, cuisine:null, diningStyle:null};
    if (restaurantQuery) {
      delta.clearSelection = true;
      delta.needs = ["food"];
      delta.excludeNeeds = ["coffee", "snack", "hot_chocolate", "dessert"];
    }
  }

  if (/food\s+or\s+(?:a\s+)?coffee/i.test(q)) delta.needs = ["coffee"];
  if (
    /\b(?:(?:no|without|skip(?: the)?)\s+coffee|(?:just|only) desserts?)\b/i.test(
      q,
    )
  ) {
    delta.excludeNeeds = ["coffee"];
    delta.requirements = { coffeeRequired: false };
    if (!needs.length) delta.needs = ["dessert"];
  }
  const area = q.match(
    /\b(pontefract|castleford|ossett|horbury|normanton|featherstone|knottingley|hemsworth|south elmsall|south kirkby|denby dale)\b/i,
  )?.[1];
  if (serviceKind && /\blupset\b/i.test(q)) delta.area = "Lupset";
  else if (area) delta.area = area[0].toUpperCase() + area.slice(1);
  else if (familyDiscovery && /\bin wakefield(?=\s+(?:this|next|today|tomorrow|on)\b|[?.!]*$)/i.test(q))
    delta.area = null;
  else if (
    /wakefield city|(?:city|town) cent(?:re|er)|\b(?:heart|centre|center|middle) of (?:the )?(?:city|town|wakefield)\b(?! district)|\bcentral wakefield\b|\bin(?:to)? town\b|northgate|wood street|burton street|trinity walk/i.test(
      q,
    )
  )
    delta.area = "Wakefield city centre";
  else if (
    /\bacross (?:the )?district|anywhere in wakefield|whole district|wakefield district/i.test(
      q,
    )
  )
    delta.area = null;
  // Keep street-level food filters separately from the city-wide event area.
  if (topic === "food") {
    const streets = [
      /\bwestgate\b(?!\s+(?:end|station|retail))/i.test(q) ? "Westgate" : "",
      /\bwood street\b/i.test(q) ? "Wood Street" : "",
    ].filter(Boolean);
    if (streets.length) {
      delta.area = "Wakefield city centre";
      delta.clearSelection = !delta.selectedId;
      delta.requirements = {...delta.requirements, coffeeStreets: streets, coffeeCentres: []};
    } else if (
      delta.area !== undefined ||
      (delta.operation === "more" && /\bin the whole[?!. ]*$/i.test(q))
    ) {
      if (/\bin the whole[?!. ]*$/i.test(q)) delta.area = null;
      delta.requirements = {...delta.requirements, coffeeStreets: [], coffeeCentres: []};
    }
  }
  if (
    /what time|when.*(?:start|begin|finish)|starts?|finishes?/i.test(q) &&
    previous.selectedId
  )
    delta.operation = "hours";
  if (
    /\b(?:tell me|more about|sounds good|sounds lovely|fancy|heading to)\b/i.test(
      q,
    ) &&
    isEvent
  )
    delta.operation = "detail";
  const namedMarket =
    !/\b(?:besides|other than|apart from|aside from|except|instead of)\b/i.test(q) &&
    /tileyard.*(?:christmas|market)|wakefield christmas market|wood street.*christmas|christmas.*wood street|hepworth wakefield festive market|light up wakefield/i.exec(
      q,
    );
  // "Coffee and parking at the market" is one visit: keep the destination.
  const marketParking = Boolean(namedMarket) && asksParking;
  if (namedMarket && (!needs.length || marketParking)) {
    delta.topic = "events";
    delta.newTopic = false;
    delta.selectedName = /tileyard/i.test(q)
      ? "Tileyard North Christmas Market"
      : /hepworth/i.test(q)
        ? "The Hepworth Wakefield Festive Market"
        : /light up/i.test(q)
          ? "Light Up Wakefield"
          : "Wakefield Christmas Market";
    delta.operation = /what time|when|close|start/i.test(q)
      ? "hours"
      : asksParking
        ? "parking"
        : "detail";
  }
  if (/\b(?:it|that|this)\b/i.test(q) && previous.selectedId) {
    delta.selectedId = previous.selectedId;
    delta.selectedName = previous.selectedName || undefined;
  }
  // Parking for the event already being discussed, even with a new day.
  if (
    asksParking &&
    !namedMarket &&
    !namedEvent &&
    previous.constraints.eventFocus?.offerDate &&
    previous.selectedName
  ) {
    delta.topic = "events";
    delta.newTopic = false;
    delta.selectedId = previous.selectedId || undefined;
    delta.selectedName = previous.selectedName;
    delta.operation = "parking";
  }
  if (namedEvent && /what time|when.*(?:start|begin|finish|close)|hours/i.test(q)) delta.operation = "hours";
  // "What's happening in the heart of Wakefield?" is a fresh, broad look at the
  // city. Search again rather than filtering an earlier shortlist, keep any
  // chosen day, and drop a music or time filter the visitor did not repeat.
  const broad = datedLeisure ||
    /what(?:[’']s| is) (?:on|happening)|anything (?:on|happening|going on)|\bhappening\b|\bgoing on\b|things to do|\bevents?\b|anything (?:for )?free|(?:anything|what) else\b/i.test(
      q,
    );
  if (
    delta.area === "Wakefield city centre" &&
    broad &&
    !namedMarket &&
    !namedEvent &&
    !needs.length &&
    !asksParking &&
    !isGuide &&
    !isActivity
  ) {
    delta.topic = "events";
    delta.newTopic = false;
    delta.operation = "discover";
    delete delta.selectedId;
    delete delta.selectedName;
    if (!music) delta.anyCategory = true;
    if (!/\b(?:morning|afternoon|evening|tonight|night|after work)\b/i.test(q))
      delta.timeWindow = null;
    if (!range && !weekday && !previous.dateRange)
      delta.dateRange = eventWeekWindow("this week");
  }
  // A new question about a whole week or weekend leaves "tonight" behind.
  if (
    broad &&
    range &&
    range.kind !== "day" &&
    !namedMarket &&
    !namedEvent &&
    !needs.length &&
    !/\b(?:morning|afternoon|evening|tonight|night|after work)\b/i.test(q)
  ) {
    delta.timeWindow = null;
    if (!music) delta.anyCategory = true;
  }
  // Widening from the city to the district needs a fresh search too.
  if (
    delta.area === null &&
    previous.area === "Wakefield city centre" &&
    delta.topic === "events"
  )
    delta.operation = "discover";
  // An activity refinement searches the full catalogue, not the old shortlist.
  // A date-only follow-up keeps the activity and all other requirements.
  if (generalMarkets && !namedEvent && !asksParking) {
    delta.includeCategories = ["market"];
    delta.anyCategory = true;
    delta.operation = "discover";
    delta.clearSelection = true;
    if (!delta.dateRange && !previous.dateRange && !weekday)
      delta.dateRange = eventWeekWindow("next seven days");
  }
  if (workshop && !namedEvent && !asksParking) {
    delta.topic = "events";
    delta.operation = "discover";
    delta.clearSelection = true;
    delta.anyCategory = true;
    delta.requirements = {...delta.requirements, eventActivity: workshop};
    // Leave an undated fresh question on the existing live topic-search path.
  } else if (topic === "events" && (delta.resetFilters || (broad && !delta.reference && !namedEvent && delta.freeOnly===undefined && delta.paidOnly===undefined) || christmasMarkets || generalMarkets || carols || serviceKind)) {
    delta.requirements = {...delta.requirements, eventActivity: null};
  }
  // Structured interpretation belongs to this stage. A planner may supply
  // intent fields, never record facts, prose or URLs.
  const station =
    q.match(
      /\b(westgate|kirkgate)(?:\s+(?:train|railway))?\s+station\b/i,
    )?.[1] ||
    (previous.constraints.pendingStation
      ? q.match(/^\s*(westgate|kirkgate)[?.!\s]*$/i)?.[1]
      : null);
  if (
    station &&
    (needs.length ||
      previous.constraints.outing?.anchor ||
      previous.constraints.pendingStation) &&
    !/tomorrow|next|20\d{2}/i.test(q)
  ) {
    const label = `Wakefield ${station[0].toUpperCase() + station.slice(1).toLowerCase()} station`;
    delta.topic = "food";
    delta.newTopic = false;
    delta.area = label;
    delta.requirements = {
      pendingStation: false,
      outing: {
        anchor: {
          id: "station:" + station.toLowerCase(),
          label,
          date: cal.today,
          start: new Intl.DateTimeFormat("en-GB", {
            timeZone: "Europe/London",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).format(new Date()),
        },
        party: outingParty(q, previous.constraints.outing?.party),
        seating: previous.constraints.outing?.seating,
        plan: {
          intent: "food_drink",
          needs: needs.length
            ? needs
            : previous.constraints.outing?.plan?.needs || ["coffee"],
          timing: "during",
        },
      },
    };
  } else if (
    needs.length &&
    /\bwakefield\s+(?:(?:train|railway)\s+)?station\b/i.test(q)
  ) {
    delta.topic = "food";
    delta.newTopic = false;
    delta.requirements = { pendingStation: true };
    delta.operation = "clarify";
  }
  if (/half.term/i.test(q) && !previous.dateRange && !range) {
    delta.topic = "events";
    delta.operation = "clarify";
  }
  if (/^\s*(?:I(?:['’]m| am)|we(?:['’]re| are)) heading to[. …]*$/i.test(q)) {
    delta.operation = "clarify";
    delta.newTopic = false;
  }
  if (
    /\b(?:plan|planning|itinerary|organise|arrange)\b/i.test(q) &&
    /\b(?:evening|night|outing|visit)\b/i.test(q) &&
    !needs.length
  ) {
    delta.operation = "detail";
    delta.requirements = { ...delta.requirements, eveningPlan: true };
  } else delta.requirements = { ...delta.requirements, eveningPlan: false };
  // A full, independently scoped café/food question starts a new search.
  // An outing anchor only survives when the wording actually refers to it.
  const standaloneFood = previous.topic !== "food" && topic === "food" &&
    /^(?:where (?:can|should|could) (?:we|i) (?:get|find|go)|find me|show me|recommend)\b/i.test(q) &&
    /\b(?:in|around) (?:the )?(?:wakefield|city cent(?:re|er)|district)\b/i.test(q) &&
    !/\b(?:nearby|beforehand|afterwards|there|after the|before the|near the)\b/i.test(q);
  if (standaloneFood) {
    delta.newTopic = true;
    delta.topic = "food";
    delta.clearSelection = true;
  }
  const context = selectedOuting(previous);
  if (
    !standaloneFood && context &&
    (needs.length ||
      previous.constraints.outing?.activeTopic === "warmup" ||
      /warm(?:ing)? up|sit down/i.test(q)) &&
    (!isEvent || needs.length) &&
    !station &&
    !asksParking &&
    !/\b(?:BSL|parking|parade|switch.on|tickets?)\b/i.test(q)
  ) {
    const service: any = outingServices();
    const raw = service.plan
      ? await service.plan(messages, previous, context)
      : null;
    let plan = contextualOutingPlan(q, raw, previous.constraints.outing || {});
    if (!plan || plan.intent !== "food_drink")
      plan = contextualOutingPlan(
        q,
        fallbackOutingPlan(q, previous.constraints.outing?.plan || {}),
        previous.constraints.outing || {},
      );
    if (plan?.intent === "food_drink" && !plan.scopeChanged) {
      delta.topic = "food";
      delta.newTopic = false;
      const referenceText = q.replace(
        /\b(?:that|this|the same)\s+(?:time|evening|day|area)\b/gi,
        "",
      );
      plan.referencePrevious =
        plan.referencePrevious &&
        (outingTime(q) != null ||
          /\b(?:that|those|them|these|it|still|there|they)\b/i.test(
            referenceText,
          ));
      delta.planner = plan;
      delta.needs = plan.needs;
    }
  }
  if (
    /^Help me find an activity in /i.test(q) ||
    (previous.constraints.activitySearch && !needs.length && (!topic || topic === "activities"))
  ) {
    delta.topic = "activities";
    delta.newTopic = false;
  }
  if (
    previous.topic === "general" &&
    /which of those|which ones|any of them/i.test(q)
  ) {
    delta.topic = "events";
  }
  if (/\bBSL\b/i.test(q) && !needs.length) {
    delta.topic = "general";
    delta.newTopic = false;
  }
  if (
    !previous.resultCards.some((c) => c.entityType === "event") &&
    /which of those|any of them|which ones/i.test(q) &&
    /free|paid|start|cost/i.test(q)
  ) {
    delta.topic = "events";
    delta.requirements = { ...delta.requirements, missingPriorList: true };
  }
  // "Is it still on?" is about the chosen event, even straight after food talk.
  // "Is it open?" may mean a café just mentioned, so only the event wording counts.
  if (
    asksStillOn(q) &&
    !/\bis (?:it|that|this) (?:still )?open\b/i.test(q) &&
    !namedEvent &&
    !namedMarket &&
    previous.constraints.eventFocus &&
    previous.selectedName
  ) {
    delta.topic = "events";
    delta.newTopic = false;
    delta.selectedId = previous.selectedId || undefined;
    delta.selectedName = previous.selectedName;
    delta.operation = "detail";
    delete delta.planner;
    delete delta.needs;
  }
  // Times, price or another day for the event already being discussed.
  const timesAsked =
    /\bwhat time (?:does|do|is|will) (?:it|that|this|the (?:market|event|show|fair|concert))\b|\bwhen (?:does|do|will|is) (?:it|that|this|the (?:market|event|show|fair|concert)) (?:close|open|start|finish|end|shut|closing)/i.test(
      q,
    );
  const priceAsked =
    /\bhow much (?:is|does) (?:it|that|this|entry|admission)\b|\bis (?:it|entry|admission) free\b|\bdo (?:we|i|you) (?:need|have) to (?:pay|book)\b/i.test(
      q,
    );
  const focused = previous.resultCards.find(
    (c) => c.id === previous.constraints.eventFocus?.id,
  );
  const severalDays = Boolean(
    focused &&
      ((focused.occurrenceDates?.length || 0) > 1 ||
        (focused.endDate && focused.startDate !== focused.endDate)),
  );
  const anotherDay =
    severalDays &&
    /^(?:(?:and|so) )?(?:(?:what|how) about )?(?:on )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tonight|tomorrow)[?!. ]*$/i.test(
      q,
    );
  // With one café on screen, "it" may well mean the café.
  const oneStop =
    previous.constraints.outing?.activeTopic === "warmup" &&
    previous.constraints.outing?.currentIds?.length === 1 &&
    !/\bthe (?:market|event|show|fair|concert)\b/i.test(q);
  if (
    !namedEvent &&
    !namedMarket &&
    previous.constraints.eventFocus &&
    previous.selectedName &&
    (anotherDay || ((timesAsked || priceAsked) && !oneStop))
  ) {
    delta.topic = "events";
    delta.newTopic = false;
    delta.selectedId = previous.selectedId || undefined;
    delta.selectedName = previous.selectedName;
    delta.operation = timesAsked ? "hours" : "detail";
    delete delta.planner;
    delete delta.needs;
    // A weekday asked about inside a week means the next one coming.
    if (anotherDay && !delta.dateRange && delta.weekday) {
      const next = new Date(cal.today + "T12:00:00Z");
      const wanted = [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ].indexOf(delta.weekday);
      next.setUTCDate(next.getUTCDate() + ((wanted - next.getUTCDay() + 7) % 7));
      const d = next.toISOString().slice(0, 10);
      delta.dateRange = { kind: "day", start: d, end: d, from: d, today: cal.today };
    }
  }
  // "Anything else?" and "the full list" leave the chosen event behind.
  const wholeList =
    /\b(?:anything|what) else (?:is )?(?:on\b|happening)|\b(?:anything|what) else on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(?:full|whole) list\b/i.test(
      q,
    );
  // "Any other festivals?" or "besides Light Up" asks about other events.
  const otherEvents =
    /\b(?:besides|other than|apart from|aside from)\b|\bany other\b|\bother (?:festivals?|events?|markets?|things)\b/i.test(q) &&
    /\b(?:festivals?|events?|markets?|on|happening|things|anything)\b/i.test(q);
  // Parking somewhere else is not about the chosen event.
  const elsewhere = asksParking
    ? q.match(/\b(?:for|near|at|by) the (cathedral|hepworth|theatre|museum|art house|library|station|trinity walk|ridings)\b/i)?.[1]
    : null;
  if (
    previous.selectedName &&
    !namedEvent &&
    !namedMarket &&
    (wholeList ||
      otherEvents ||
      (elsewhere &&
        !previous.selectedName.toLowerCase().includes(elsewhere.toLowerCase())))
  ) {
    delta.clearSelection = true;
    delete delta.selectedId;
    delete delta.selectedName;
    // An undated "any other festivals?" is not about the day already chosen.
    if (otherEvents && !delta.dateRange && !delta.weekday) delta.dateRange = null as any;
    if (wholeList || otherEvents) {
      delta.topic = "events";
      delta.newTopic = false;
      delta.operation = "discover";
      if (!delta.dateRange && delta.weekday) delta.weekday = undefined;
    }
  }
  if (delta.topic==="events" && !asksParking && /\b(?:indoors?|under cover|rainy day|outdoors?)\b/i.test(q)) {
    delta.requirements = {...delta.requirements,eventSetting:/\boutdoors?\b/i.test(q)?"outdoor":"indoor"};
    if (!namedEvent) {delta.operation="discover";delta.clearSelection=true;}
  }
  if (delta.topic==="events" && (delta.resetFilters || (broad && !delta.reference && !/\b(?:indoors?|under cover|rainy day|outdoors?)\b/i.test(q)))) {
    delta.requirements = {...delta.requirements,eventSetting:null};
  }
  const label = identityText(venueText);
  const hasVenueType = /\b(?:bar|lounge|deli|bistro|pizzeria|restaurant|cafe|coffee shop|gift shop|kitchen)$/.test(label) && label.split(" ").length > 1;
  const looksNamed = /^(?:where is|tell me about|is .+ open)\b/i.test(q) ||
    /^[\p{Lu}][\p{L}\d '&+.-]{1,60}$/u.test(venueText) ||
    (/^(?:what about|how about)\b/i.test(q) && !delta.needs?.length);
  if (!place && !namedEvent && !isEvent && !isActivity && !isGuide && !services && !asksParking &&
      (previous.topic === "food" || hasVenueType) &&
      (looksNamed || hasVenueType) && /^[\p{L}\d][\p{L}\d '&+.-]{1,60}$/u.test(venueText) &&
      label.split(" ").length <= 6 && !/\b(?:there|it|they|which|ones|what|when|how|yes|yeah|sure|wider|search|try|check|please|go ahead|does|are|could|would|should|typical|hours|just|skip|without|desserts?|sushi|pizza|burgers?|steak|tapas|curry|sandwiches|somewhere|anything|anywhere|any|other|others|more|else|near|now|late|in|at|around|only|free|cheap|after|before|book|east|west|north|south|menu|vegan|takeaways|breakfast|brunch|lunch|dinner|week|options|places|tomorrow|today|tonight|cafes|restaurants|open|closing|like)\b/.test(label) &&
      delta.area === undefined && delta.weekday === undefined && !delta.dateRange && (!delta.needs?.length || hasVenueType)) {
    return {...delta,topic:"food",operation:"detail",clearSelection:true,placeTime:null,
      requirements:{...delta.requirements,unverifiedVenueLabel:venueText,eventFocus:null,outing:null}};
  }
  return delta;
}
