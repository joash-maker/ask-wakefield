// Source-reviewed signposts only. No AI, location tracking, booking, or live availability.
import type { ConversationState, TurnDelta } from "./types.ts";
import { londonCalendar } from "../event-request-policy.js";
import { eventDiscoveryWindow, dateLabel } from "../event-week-window.js";

const refs = {
  defib: ["British Heart Foundation DefibFinder", "https://www.defibfinder.uk/"],
  cpr: ["Resuscitation Council UK emergency guidance", "https://www.resus.org.uk/additional-guidance/guidance-defibrillators"],
  pharmacy: ["NHS Find a pharmacy", "https://www.nhs.uk/service-search/pharmacy/find-a-pharmacy/"],
  dentist: ["NHS Find a dentist", "https://www.nhs.uk/service-search/find-a-dentist"],
  dentistHelp: ["NHS dental appointments", "https://www.nhs.uk/nhs-services/dentists/how-to-find-an-nhs-dentist/"],
  gp: ["NHS Find a GP", "https://www.nhs.uk/service-search/find-a-gp/"],
  gpHelp: ["NHS GP registration", "https://www.nhs.uk/nhs-services/gps/how-to-register-with-a-gp-surgery/"],
  urgent: ["NHS 111", "https://111.nhs.uk/"],
  metro: ["West Yorkshire Metro journey planner", "https://www.wymetro.com/plan-a-journey/"],
  bus110: ["Metro route 110 timetable", "https://www.wymetro.com/buses/bus-timetables/timetable/?ServiceNumber=110"],
  rail: ["National Rail journey planner", "https://www.nationalrail.co.uk/"],
  normanton: ["National Rail Normanton departures", "https://www.nationalrail.co.uk/live-trains/departures/normanton/"],
  pantry: ["Hemsworth Food Pantry", "https://hemsworthfoodpantry.org.uk/information/"],
  food: ["Wakefield Council help with food", "https://www.wakefield.gov.uk/money-benefits-and-support/housing-and-bills/help-with-food"],
  cab: ["Citizens Advice Wakefield District contact details", "https://wakefielddistrictcab.co.uk/contact-us/"],
  cabHoliday: ["Citizens Advice Wakefield holiday and office information", "https://www.citizensadvice.org.uk/about-us/contact-us/local-citizens-advice/0014K000009EMKOQA4/"],
  cabNational: ["Citizens Advice other ways to get help", "https://www.citizensadvice.org.uk/about-us/contact-us/"],
} as const;
type Key = keyof typeof refs;
const link = (k: Key) => "[" + refs[k][0] + "](" + refs[k][1] + ")";
const result = (reply: string, keys: Key[]) => ({
  reply, sources: keys.map(k => ({title: refs[k][0], url: refs[k][1]})), followups: [],
});
const towns = ["Wakefield", "Castleford", "Pontefract", "Ossett", "Horbury", "Normanton", "Featherstone", "Knottingley", "Hemsworth", "South Elmsall", "South Kirkby", "Leeds"];
const townIn = (s: string) => towns.find(t => new RegExp("\\b"+t+"\\b","i").test(s));
const localTownIn = (s: string) => townIn(s.replace(/\bLeeds\b/gi,""));
const pharmacy = /\b(?:pharmac(?:y|ies|ist)|chemists?)\b/i;
const namedPharmacy = /\b(?:asda|sainsbury[’']?s|trinity walk|boots|rowlands|numark)\b/i;
const dateRefinement = /^(?:(?:what|how) about |and |on )?(?:today|tonight|tomorrow|(?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|this weekend)(?: (?:morning|afternoon|evening))?[?!. ]*$/i;
const returnRefinement = /^(?:(?:and |what about |how about )?(?:the )?(?:last |next |first )?(?:return(?: bus| journey| train)?|bus back|train back|coming back|getting back|(?:getting |going )?back to [a-z ]+))(?:\s+(?:tonight|tomorrow|today|on (?:saturday|sunday)))?[?!. ]*$/i;
const referralRefinement = /^(?:(?:and |but )?(?:do (?:i|we) need|can (?:i|we) (?:go|apply|get help) without|what about|how (?:do|can) (?:i|we) get|is (?:a |the )?)\s+(?:a |an )?(?:referral|voucher)(?: needed|required)?|(?:who|where) can refer (?:me|us)|can (?:i|we) self[- ]refer)[?!. ]*$/i;
const offDistrict = /\b(?:Bradford|Huddersfield|Sheffield|Manchester|London|York|Kirklees|Barnsley|Doncaster|Halifax|Dewsbury)\b/i;

export function essentialDelta(q: string, previous: ConversationState): TurnDelta | undefined {
  const prior = previous.topic === "services" ? previous.constraints.essentialMode : undefined;
  const date = dateRefinement.test(q);
  const originalPharmacy = previous.topic === "services" && pharmacy.test(previous.question);
  const returnQuestion = returnRefinement.test(q) || /^(?:(?:and |what about )?(?:how|when|what time) (?:do|can|is|does) (?:i|we|the last bus|the last train) (?:get back|go back|return|leave)|(?:and |what about )?(?:the )?last (?:bus|train) back(?: from [a-z ]+)?)[?!. ]*$/i.test(q);
  const referralQuestion = referralRefinement.test(q) || /^(?:(?:do (?:i|we) need a (?:referral|voucher))(?: or can (?:i|we) (?:just )?(?:turn up|go directly))?|can (?:i|we) (?:just )?(?:turn up|go directly)|i (?:do not|don[’']t) have a (?:referral|voucher))[?!. ]*$/i.test(q);
  const area = localTownIn(q);
  const otherCity = offDistrict.test(q) || (!area && /\bleeds\b/i.test(q));
  const basic = (mode: string, extra: Record<string, unknown> = {}, chosenArea: string | null = area || null): TurnDelta => ({
    question: q, topic:"services", operation:"discover", newTopic:true, clearSelection:true,
    area:chosenArea, dateRange:eventDiscoveryWindow(q,null) || null,
    requirements:{essentialMode:mode,...extra},
  });
  // Emergency navigation must outrank other local intent classifiers.
  if (/\b(?:defib(?:rillators?)?|aed|cardiac arrest)\b/i.test(q)) return basic("defib");
  if (pharmacy.test(q) && !namedPharmacy.test(q) && !otherCity)
    return basic("pharmacy");
  if (date && (prior === "pharmacy" || originalPharmacy)) return basic("pharmacy", {}, previous.area);
  if (/\b(?:nhs dentist|dentists?|dental (?:practice|appointment|care))\b/i.test(q) && !otherCity) return basic("dentist");
  if (/\b(?:gp|doctors?|general practitioner|doctor[’']s surgery|gp surgery|medical practice)\b/i.test(q) && /\b(?:register|registration|new patients?|find|where|which|local|nearest|sign up|change|join|accepting)\b/i.test(q) && !otherCity) return basic("gp");
  if (/\b(?:food ?banks?|food pantr(?:y|ies)|emergency food|food parcels?)\b/i.test(q) && !/\b(?:donate|volunteer|fundrais\w*|collection point)\b/i.test(q) && !otherCity)
    return basic("food", {}, area || (prior === "food" ? previous.area : null));
  if (prior === "food" && referralQuestion) return basic("food", {essentialReferral:true}, previous.area);
  if (/\bcitizens[’']? advice\b/i.test(q) && !otherCity) return basic("cab");
  // Scope transport to clear journey/departure questions, not venue outings.
  const bus = /\b(?:bus|buses)\b/i.test(q);
  const train = /\b(?:train|trains|rail)\b/i.test(q);
  const journey = /\b(?:to|from|between|timetable|times?|departures?|last|first|next|catch|return)\b/i.test(q);
  if (prior === "bus" && returnQuestion) {
    const old = previous.constraints;
    return basic("bus", {essentialOrigin:old.essentialDestination || null, essentialDestination:old.essentialOrigin || null, essentialReturn:true}, previous.area);
  }
  if (prior === "train" && returnQuestion) {
    const old = previous.constraints;
    return basic("train", {essentialOrigin:old.essentialDestination || null, essentialDestination:old.essentialOrigin || null, essentialReturn:true}, previous.area);
  }
  if (bus && journey && /\bleeds\b/i.test(q) && !offDistrict.test(q) && !/cathedral|hepworth|sculpture park|theatre|castle park/i.test(q)) {
    const wake = area || (previous.area && towns.includes(previous.area) && previous.area !== "Leeds" ? previous.area : null);
    const fromLeeds = /\bfrom leeds\b|\bleeds\s+to\b/i.test(q);
    return basic("bus", {essentialOrigin:fromLeeds?"Leeds":wake, essentialDestination:fromLeeds?wake:"Leeds"}, wake);
  }
  if (train && journey && area && !/\b(?:parking|cafe|coffee|restaurant|food|walk|hepworth|sculpture park)\b/i.test(q)) {
    const from = q.match(/\bfrom\s+([a-z ]+)/i)?.[1] || "";
    const to = q.match(/\bto\s+([a-z ]+)/i)?.[1] || "";
    return basic("train",{essentialOrigin:townIn(from.split(/\bto\b/i)[0]) || (townIn(to) === area ? null : area), essentialDestination:townIn(to.split(/\bfrom\b/i)[0]) || null}, area);
  }
}

export function essentialAnswer(mode:string, s:ConversationState) {
  const area = s.area ? " in " + s.area : " in the Wakefield district";
  const day = s.dateRange?.kind === "day" ? " on " + dateLabel(s.dateRange.from) : "";
  const urgent = "If you need urgent medical help, call 111 or use " + link("urgent") + ". For a life-threatening emergency, call 999.";
  const from = s.constraints.essentialOrigin;
  const to = s.constraints.essentialDestination;
  const travel = from && to ? " from " + from + " to " + to : from ? " from " + from : to ? " to " + to : "";
  switch (mode) {
    case "defib": return result("If someone has collapsed and is unresponsive, call 999 immediately. The ambulance call handler can guide you through CPR and locate the nearest accessible defibrillator. Do not delay the call to search a map.\n\nFor planning ahead"+area+", use "+link("defib")+" and enter your town or postcode there. I cannot verify a particular device’s current availability.",["defib","cpr"]);
    case "pharmacy": return result("For a pharmacy"+area+day+", use "+link("pharmacy")+" to search your town or postcode and check the individual pharmacy’s published hours. Ring the pharmacy before travelling, especially on Sundays or bank holidays. I haven’t confirmed an open pharmacy for that time.\n\n"+urgent,["pharmacy","urgent"]);
    case "dentist": return result("Use "+link("dentist")+" to search for NHS dentists"+area+". Choose the new-patient filter, then call the practice to confirm whether it can offer an NHS appointment or waiting list. I haven’t verified current NHS places. If you cannot find one, the "+link("dentistHelp")+" page explains how to contact your local integrated care board. For urgent dental help, call 111 or use "+link("urgent")+".",["dentist","dentistHelp","urgent"]);
    case "gp": return result("Registration with a GP in England is free. Use "+link("gp")+" to search your postcode on the NHS website, then select a surgery offering registration and complete its form online or at the practice. You do not need ID, proof of address, immigration status or an NHS number. Check the practice’s catchment and whether it accepts new patients. "+link("gpHelp")+" explains the process. I can’t confirm individual practice availability.",["gp","gpHelp"]);
    case "bus": {
      const known = (from === "Wakefield" && to === "Leeds") || (from === "Leeds" && to === "Wakefield");
      return result((s.constraints.essentialReturn?"For the return bus":"For the bus")+travel+day+", use "+link("metro")+" with your actual travel date and departure or arrival time. "+(known?"Arriva's 110 links Wakefield and Leeds bus stations: "+link("bus110")+". Select the direction and stop. ":"")+"Check updated departures and holiday changes before setting off. I haven’t verified the next or last bus, journey duration, or fare." + (!from || !to ? " Which town are you starting from or travelling to?" : ""),known?["metro","bus110"]:["metro"]);
    }
    case "train": return result("For trains"+travel+day+", use "+link("rail")+" to choose the date, destination and travel time. "+(from==="Normanton"?"For departures from Normanton, use "+link("normanton")+". ":"")+"Check disruption, changes and fares there. I haven’t confirmed a departure, direct service or ticket price.",from==="Normanton"?["rail","normanton"]:["rail"]);
    case "food": {
      const local = s.area==="Hemsworth";
      return result((local?"Hemsworth Food Pantry: call or text 07907 104687, or contact the team through "+link("pantry")+". You can contact them directly; they also take referrals from Citizens Advice, schools and other agencies. Ask the pantry to confirm the collection location. Parcels are arranged in advance. Their usual deadline is Thursday 5pm for Friday 9–10am collection, but ring first: holiday sessions and availability are unconfirmed.\n\n":"")+"For emergency food help"+area+", "+link("food")+" explains the council referral route. Use its Request assistance online link or call the council on 0345 8 506 506 for help finding the right service. Do not put personal details in this chat.",local?["pantry","food"]:["food"]);
    }
    case "cab": {
      const today=londonCalendar().today;
      const closed=today>="2026-12-25"&&today<"2027-01-04";
      return result("Citizens Advice Wakefield District offers free, confidential advice. The local Adviceline is 0808 812 7134, normally Monday to Friday 9am–5pm. The Wakefield office is at 27 King Street, WF1 2SR. The local team lists drop-ins Mon/Thu 10am–3pm and Tue 10am–1pm, without an appointment. Its national listing gives different Mon/Thu hours, so confirm with "+link("cab")+" before travelling. "+(closed?"Its published festive notice says local services are closed until Monday 4 January 2027. ":"Check current opening times before visiting. ")+"If the local service is unavailable, see "+link("cabNational")+".",["cab","cabHoliday","cabNational"]);
    }
    default: throw new Error("Unknown essential service");
  }
}
