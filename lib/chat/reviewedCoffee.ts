import type {CanonicalRecord} from "./types.ts";
// Reviewed 9 Dec 2026. Joined to the exact named branch and local address.
// Only stable menu/setting facts are included, never inferred hours or prices.
export function pontefractCoffeeEvidence(r:CanonicalRecord){
  const name=String(r.title).normalize("NFKD").replace(/[^a-zA-Z0-9 ]/g,"").toLowerCase();
  const address=String(r.address||"");
  if (!/\bmauds?\s+yard\b/i.test(address) || !/\bWF8\s*1AQ\b/i.test(address+" "+(r.postcode||""))) return null;
  if (/^djs caf[eé](?:patisserie| patisserie)?$/.test(name)) return {
    name:r.title,reason:"Coffee and patisserie, with bakes from its sister bakery at Queen’s Mill.",
    url:"https://experiencewakefield.co.uk/venue/djs-cafe-patisserie/", rank:1,
  };
  if (/^cromwells(?: restaurant(?: and tea room)?)?$/.test(name) && /\b1\s+mauds?\s+yard\b/i.test(address)) return {
    name:r.title,reason:"A sit-down tea room serving a house blend from local roaster RECENT.",
    url:"https://www.cromwellsofpontefract.com/menu", rank:2,
  };
  return null;
}
