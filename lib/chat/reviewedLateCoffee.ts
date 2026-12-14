import { load } from "cheerio";
import { identityText, postcodeOf } from "./entityIdentity.ts";

export const calderParkCoffee = {
  title: "Starbucks Calder Park drive-through",
  address: "Plot 17, Calder Park, Wakefield WF2 7UA",
  postcode: "WF2 7UA",
  sourceUrl: "https://www.starbucks.co.uk/store-locator/16939",
};
export const isCalderParkCoffee = (p: any) =>
  /\bstarbucks\b/.test(identityText(p.name || p.title)) &&
  (postcodeOf(p.address || p.postcode) === "WF27UA" ||
    /\bcalder park\b/.test(identityText(p.address)));
// This exact branch has conflicting evening hours in public listings.
export function cornerKitchenUnverifiedEvening(p: any) {
  return /^corner kitchen(?: cafe)?$/.test(identityText(p.name || p.title)) &&
    postcodeOf(p.address || p.postcode) === "WF62AD";
}
export function coffeeShopCategory(p: any) {
  const coffee = /^(?:cafe|coffee_shop|coffee_stand|coffee_store)$/;
  return coffee.test(p.primaryType || "") ||
    (!p.primaryType && Array.isArray(p.types) && p.types.some((t: string) => coffee.test(t)));
}

// The operator includes dated hours in the page; never use an undated
// weekly schedule, a stale response or another branch to infer "open now".
export function datedCalderParkHours(html: string, now: Date, afterMinute?: number) {
  if (!/^wakefield calder park dt$/.test(identityText(load(html)("h1").first().text()))) return null;
  const at = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23",
  }).formatToParts(now).map(p=>[p.type,p.value]));
  const date = `${at.year}-${at.month}-${at.day}`;
  const minute = +at.hour * 60 + +at.minute;
  const options = new Set<string>();
  for (const match of html.replace(/\\+"/g,'"').matchAll(/\{[^{}]{0,520}"date"\s*:\s*"[^"]+"[^{}]{0,520}\}/g)) {
    try {
      const row = JSON.parse(match[0]);
      if (typeof row.open === "boolean" && typeof row.date === "string" && row.date.startsWith(date+"T"))
        options.add(JSON.stringify([row.open,row.openTime,row.closeTime]));
    } catch {}
  }
  if (options.size !== 1) return null;
  const [open,start,end] = JSON.parse([...options][0]);
  const parse = (s: unknown) => {
    if (typeof s !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(s)) return null;
    return +s.slice(0,2)*60 + +s.slice(3,5);
  };
  const starts = parse(start), closes = parse(end);
  if (!open || starts === null || closes === null || closes <= starts ||
      (afterMinute === undefined ? minute < starts || minute >= closes : closes <= Math.max(minute,afterMinute))) return null;
  const label = (m: number) => String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
  return {closes, text:`Drive-through off Denby Dale Road. Starbucks lists today’s hours as ${label(starts)}–${label(closes)}.`};
}

export async function checkedCalderParkCoffee(now = new Date(), afterMinute?: number) {
  try {
    const r = await fetch(calderParkCoffee.sourceUrl, {redirect:"error",cache:"no-store",signal:AbortSignal.timeout(2300)});
    if (r.ok) return datedCalderParkHours(await r.text(),now,afterMinute);
  } catch {}
  return null;
}
