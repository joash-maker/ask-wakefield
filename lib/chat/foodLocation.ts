import { identityText, postcodeOf } from "./entityIdentity.ts";

const towns = [
  "Ossett", "Horbury", "Normanton", "Castleford", "Pontefract", "Featherstone",
  "Knottingley", "Hemsworth", "South Elmsall", "South Kirkby", "Ackworth",
  "Sandal", "Crofton", "Wrenthorpe", "Walton", "Stanley", "Outwood",
];
const townMap = new Map(towns.map(t => [identityText(t), t]));
const endings: Record<string, string> = {
  st: "street", rd: "road", ln: "lane", ave: "avenue", dr: "drive",
  ct: "court", pl: "place", sq: "square", grn: "green",
};
const streetEnd = / (?:street|road|lane|avenue|drive|court|place|square|green|way|crescent|terrace|grove|row|yard|gardens|parade)$/;
const streetKey = (value: string) => identityText(value).replace(/\b[a-z]+$/, s => endings[s] || s);
const label = (value: string) => value.replace(/\b\w/g, c => c.toUpperCase());
export function foodStreets(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap(v => {
    if (typeof v !== "string" || v.length > 64) return [];
    const k = streetKey(v);
    return (["westgate", "kirkgate", "northgate", "southgate", "bull ring", "the springs"].includes(k) ||
      (streetEnd.test(k) && k.split(" ").length <= 6 && !/\b(?:anything|events?|whats|happening|parking|tomorrow|today|weekend|coffee|cafes?|near|on|in)\b/.test(k)))
      ? [label(k)] : [];
  }))].slice(0, 2);
}

export function onFoodStreet(address: string, streets: string[], area: string) {
  const postcode = postcodeOf(address);
  if (!postcode?.startsWith("WF")) return false;
  if (area === "Wakefield city centre" && postcode.slice(0, -3) !== "WF1") return false;
  const town = townMap.get(identityText(area));
  const parts = address.split(",").map(s => identityText(s));
  if (town && !parts.some(s => s === identityText(town) || s.startsWith(identityText(town) + " wf"))) return false;
  return parts.some(s => {
    const road = streetKey(s.replace(/^(?:\d+[a-z]?(?:\s+\d+[a-z]?)?\s+)/, ""));
    return streets.some(street => streetKey(street) === road);
  });
}

type FoodLocation = {area: string; streets?: string[]; station?: boolean; locality?: boolean; askStation?: boolean};
export function foodLocationReply(question: string, state: any): FoodLocation | undefined {
  if (state?.constraints?.eventFocus || state?.constraints?.outing?.anchor) return;
  const raw = identityText(question);
  const explicit = raw.match(/^(?:(?:where can i get|where can i find|find me|show me|any|some|good) )?(?:good )?(?:coffee(?: shops?)?|cafes?)(?: (?:on|near|around|by|in)) (.+)$/);
  if (!explicit && (state?.topic !== "food" || !state.constraints?.coffeeDiscovery)) return;
  const q = (explicit?.[1] || raw
    .replace(/^(?:and|so) /,"")
    .replace(/^(?:anything(?: else)?|what about|how about) /,"")
    .replace(/^(?:on|near|around|by|in) /,""))
    .replace(/ please$/, "");
  if (/^(?:the )?(?:wakefield )?(?:train |railway )?station$/.test(q))
    return {area: "Wakefield city centre", askStation: true};
  const stop = q.match(/^(?:(?:the|wakefield) )?(westgate|kirkgate)(?: (?:train |railway )?station)$/) ||
    (state?.constraints?.pendingStation && q.match(/^(westgate|kirkgate)$/));
  if (stop) return {area: "Wakefield " + label(stop[1]) + " station", station: true};
  const town = townMap.get(q);
  if (town) return {area: town, locality: true};
  if (/^(?:wakefield )?(?:(?:the )?(?:city|town) cent(?:re|er)|central wakefield)$/.test(q))
    return {area: "Wakefield city centre"};

  // An unqualified street is resolved in the current town, or Wakefield city.
  // A supplied town overrides that context, including "High Street, Horbury".
  let streetText = q;
  let streetTown: string | undefined;
  for (const [name, town] of townMap) {
    const ending = q.endsWith(" in " + name) ? " in " + name : " " + name;
    if (q.endsWith(ending)) {
      streetText = q.slice(0, -ending.length);
      streetTown = town;
      break;
    }
  }
  streetText = streetText.replace(/(?: in)? wakefield(?: city centre)?$/, "");
  const pieces = streetText.split(/ (?:and|or) /);
  const streets = foodStreets(pieces);
  if (streets.length && streets.length === pieces.length)
    return {area: streetTown || townMap.get(identityText(state?.area)) || "Wakefield city centre", streets};
}
