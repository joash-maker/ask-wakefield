import { PLACES } from "../askwakefield-places-data.js";
export const identityText = (value: unknown) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const postcodeOf = (value: unknown) =>
  String(value || "")
    .toUpperCase()
    .match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/)?.[0]
    ?.replace(/\s/g, "") || null;
// These descriptions were checked against the corresponding branch pages.
export const placeReasons: Record<string, {text: string, source?: string}> = {
  "AW-028": { text: "Speciality coffee just outside Wakefield Westgate station.", source: "https://experiencewakefield.co.uk/venue/on-track-coffee/" },
  "AW-031": { text: "Speciality coffee and fresh bakes from independent suppliers." },
  "AW-032": { text: "An independent speciality coffee shop that also sells plants." },
  "AW-035": { text: "Brownies, blondies and cookies to sit in or take away.", source: "https://experiencewakefield.co.uk/venue/bakes-by-vanilla-bean/" },
};
export function selectedLocalPlace(state: any) {
  if (state?.topic !== "food") return undefined;
  return resolvePlace({id: state.selectedId, name: state.selectedName});
}
// "Anything on Wood Street?" can mean events in a fresh chat. In a food
// conversation it answers the location question. Only match a location-only
// follow-up: explicit event requests still use the event route.
export function foodStreetReply(question: string, state: any): string[] {
  if (state?.topic !== "food" || !state.constraints?.coffeeDiscovery ||
      state.constraints.eventFocus || state.constraints.outing?.anchor) return [];
  const q = identityText(question);
  const m = q.match(/^(?:(?:and|so) )?(?:(?:anything(?: else)?|what about|how about) )?(?:(?:on|near|around|by|in) )?(wood (?:street|st)|westgate)(?: (?:and|or) (wood (?:street|st)|westgate))?(?: please)?$/);
  if (!m) return [];
  return [...new Set(m.slice(1).filter(Boolean).map(x => x === "westgate" ? "Westgate" : "Wood Street"))];
}
export const placeDay = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow)\b/i;
export const shortPlaceDay = /^(?:(?:and|what about|how about)\s+)?(?:on\s+)?(?:(?:this|next)\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow)[?!. ]*$/i;
export const placeParkingFollowup = /^(?:(?:and|what about|how about)\s+)?(?:(?:where (?:\w+ ){0,3}park|is there parking|any parking|parking|car parks?)(?:\s+(?:near(?:by| (?:it|there))|around there|close by|there))?)[?!. ]*$/i;

const aliases: Record<string, string> = {
  "kraft coffee": "KRA:FT Koffee",
  "kraft koffee": "KRA:FT Koffee",
  "kra ft wakefield": "KRA:FT Koffee",
  "kra ft coffee": "KRA:FT Koffee",
  haus: "Haus Coffee & Plants",
  "haus coffee and plants": "Haus Coffee & Plants",
  "bob berts wakefield": "Bob & Berts, Trinity Walk",
  "caffe nero": "Caffé Nero, Trinity Walk",
};
export function resolvePlace(raw: any) {
  const name = identityText(raw.name || raw.title || raw.displayName?.text);
  const explicit = PLACES.find(
    (p) =>
      p.id === raw.id ||
      identityText(p.name) === name ||
      p.name === aliases[name],
  );
  const code = postcodeOf(raw.postcode || raw.address || raw.formattedAddress);
  if (
    explicit &&
    (!code || code === postcodeOf(explicit.postcode) || raw.id === explicit.id)
  )
    return explicit;
  return code
    ? PLACES.find(
        (p) =>
          identityText(p.name).split(" ").slice(0, 2).join(" ") ===
            name.split(" ").slice(0, 2).join(" ") &&
          code === postcodeOf(p.postcode),
      )
    : undefined;
}
