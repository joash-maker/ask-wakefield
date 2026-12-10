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

// Landmarks are named areas, not street names, branch names or whole towns.
const centres = {
  "Trinity Walk": /^(?:the )?trinity(?: walk)?(?: shopping cent(?:re|er))?$/,
  "The Ridings": /^(?:the )?ridings(?: shopping)?(?: cent(?:re|er))?$/,
};
export type FoodCentre = keyof typeof centres;

export function foodCentres(value: unknown): FoodCentre[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((v): v is FoodCentre =>
        typeof v === "string" && Object.hasOwn(centres, v)))]
    : [];
}

export function foodCentreAt(address: string): FoodCentre | undefined {
  if (!/^WF1\d[A-Z]{2}$/.test(postcodeOf(address) || "")) return;
  const parts = address.split(",").map(identityText)
    .filter(s => !/\b(?:near|opposite|outside|behind|beside)\b/.test(s));
  if (parts.some(s => /\btrinity walk\b/.test(s))) return "Trinity Walk";
  if (parts.some(s => /\b(?:the ridings|ridings (?:shopping )?cent(?:re|er))\b/.test(s))) return "The Ridings";
}

// First-party centre or operator directory only. Not opening-hours evidence.
export const reviewedCentreCafes = [
  {name: "Bob & Berts", address: "Trinity Walk Shopping Centre, Wakefield WF1 1QS", source: "https://trinitywalk.com/store/bob-berts/", reason: "Coffee and freshly prepared meals.", servesFood: true},
  {name: "Caffè Nero", address: "Trinity Walk Shopping Centre, Wakefield WF1 1QS", source: "https://trinitywalk.com/store/caffe-nero/", reason: "Coffee-focused stop while you’re shopping.", servesFood: false},
  {name: "Amazsta Coffee", address: "Bishopgate Walk, The Ridings Shopping Centre, Wakefield WF1 1YB", source: "https://amazsta.com/pages/cafes", reason: "Coffee, cakes and açaí bowls.", servesFood: true},
  {name: "Grind Melt", address: "The Ridings Shopping Centre, Wakefield WF1 1DS", source: "https://www.ridingscentre.com/shops/grind-melt/", reason: "Coffee, milkshakes, breakfast and lunch.", servesFood: true},
];

export function foodBranchName(value: unknown) {
  return identityText(value).replace(/\bwakefield\b/g, "").replace(/\band\b/g, "").replace(/\s+/g, " ").trim();
}
export function foodCentreForBranch(name: unknown, address: string): FoodCentre | undefined {
  const stated = foodCentreAt(address);
  if (stated) return stated;
  const code = postcodeOf(address);
  if (!code) return;
  // Some directories omit the shopping centre from the postal address.
  // An exact reviewed name AND postcode can establish branch membership.
  const source = reviewedCentreCafes.find(p =>
    code === postcodeOf(p.address) && foodBranchName(p.name) === foodBranchName(name));
  return source ? foodCentreAt(source.address) : undefined;
}

type FoodLocation = {area: string; streets?: string[]; station?: boolean; locality?: boolean; askStation?: boolean; centres?: FoodCentre[]; more?: boolean};
export function foodLocationReply(question: string, state: any): FoodLocation | undefined {
  const raw = identityText(question);
  const explicit = raw.match(/^(?:(?:where can i get|where can i find|find me|show me|any|some|good) )?(?:good )?(?:coffee(?: shops?)?|cafes?)(?: (?:on|near|around|by|in|at)) (.+)$/);
  const isSoftProximity = /\b(?:near|around|nearby|close to)\b/i.test(question);
  if (!explicit && (state?.constraints?.eventFocus || state?.constraints?.outing?.anchor ||
    state?.topic !== "food" || !state.constraints?.coffeeDiscovery)) return;
  const q = (explicit?.[1] || raw
    .replace(/^(?:and|so) /,"")
    .replace(/^(?:anything(?: else)?|any (?:others?|more|alternatives)|what about|how about) /,"")
    .replace(/^(?:on|near|around|by|in|at) /,""))
    .replace(/ please$/, "");
  const parts = q.replace(/(?:,? (?:in )?wakefield(?: city centre)?)$/, "").split(/ (?:and|or) /);
  const matches = parts.flatMap(part =>
    (Object.keys(centres) as FoodCentre[]).filter(key => centres[key].test(part)));
  if (matches.length && matches.length === parts.length)
    return {area:"Wakefield city centre", centres:foodCentres(matches), more:/\b(?:other|more|alternatives)\w*\b/i.test(question)};
  if (q === "wakefield" && !explicit)
    return {area:"Wakefield city centre", centres:foodCentres(state?.constraints?.coffeeCentres)};
  if (/^(?:the )?(?:wakefield )?(?:train |railway )?station$/.test(q))
    return {area: "Wakefield city centre", askStation: true};
  const stop = q.match(/^(?:(?:the|wakefield) )?(westgate|kirkgate)(?: (?:train |railway )?station)$/) ||
    (state?.constraints?.pendingStation && q.match(/^(westgate|kirkgate)$/));
  if (stop) return {area: "Wakefield " + label(stop[1]) + " station", station: true};
  const town = townMap.get(q);
  if (town) return {area: town, locality: true};
  if (/^(?:wakefield )?(?:(?:the )?(?:city|town) cent(?:re|er)|central wakefield)$/.test(q))
    return {area: "Wakefield city centre"};

  // Soft proximity ("near", "around") should not hard-filter to an exact street.
  // City-centre scope still returns verified open-now places; exact "on" stays strict.
  if (isSoftProximity && /street|st\b|road|rd\b|lane|ln\b/i.test(q))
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
