import { readFileSync } from "node:fs";
// Inline the same CSVs for serverless deployment. Direct Node tests read the files.
declare const RESIDENT_PLACES: string, RESIDENT_SOURCES: string;
const catalogue =
  typeof RESIDENT_PLACES === "string"
    ? RESIDENT_PLACES
    : readFileSync(
        new URL("../../docs/residents/core-100.csv", import.meta.url),
        "utf8",
      );
const register =
  typeof RESIDENT_SOURCES === "string"
    ? RESIDENT_SOURCES
    : readFileSync(
        new URL("../../docs/residents/sources.csv", import.meta.url),
        "utf8",
      );
import { dateLabel } from "../event-week-window.js";

// Controlled CSV exports have one line per record.
function rows(text: string) {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const width = header.split(",").length;
  return lines.map((line) => {
    const values = [
      ...("," + line).matchAll(/,(?:"((?:[^"]|"")*)"|([^,"]*))(?=,|$)/g),
    ]
      .map((m) => (m[1] ?? m[2]).replaceAll('""', '"'))
      .map((v) => (v === "Not stated on official source" ? "" : v));
    if (values.length !== width) throw Error("Malformed resident data");
    return values;
  });
}
export const places = rows(catalogue).map(
  ([
    name,
    town,
    category,
    url,
    checked,
    hours,
    season,
    cost,
    parking,
    pram,
    wheel,
    setting,
    age,
    baby,
    wifi,
    booking,
    dogs,
    note,
  ]) => ({
    name,
    town,
    category,
    url,
    checked,
    hours,
    season,
    cost,
    parking,
    pram,
    wheel,
    setting,
    age,
    baby,
    wifi,
    booking,
    dogs,
    note,
  }),
);
export const urls: Record<string, string> = Object.fromEntries(
  rows(register).map(([key, , , url]) => [key, url]),
);
export const londonTime = (ms = Date.now()) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(ms);
export const dayOfWeek = (date: string) =>
  new Date(date + "T12:00:00Z").getUTCDay();
export function link(title: string, key: string) {
  return "[" + title + "](" + urls[key] + ")";
}
export function answer(reply: string, keys: string[], choices: string[] = []) {
  return {
    reply,
    sources: keys.map((k) => ({
      url: urls[k],
      title:
        places.find((p) => p.url === urls[k])?.name ||
        (
          {
            xmas0: "Council holiday hours",
            story: "Accessible trails",
            tots: "Library sessions",
            walk4: "Health walk times",
            tip1: "Recycling holiday hours",
            swim: "Swimming timetable",
            tg: "Tigers match centre",
          } as Record<string, string>
        )[k] ||
        "Official details",
    })),
    choices,
  };
}
export function closedOn(text: string, date: string) {
  if (!date) return false;
  if (/hepworth/i.test(text) && date >= "2026-12-24" && date <= "2026-12-26")
    return true;
  if (date < "2026-12-25" || date > "2027-01-05") return false;
  return (
    (date < "2027-01-04" &&
      /\b(wakefield|castleford|pontefract) museum\b/i.test(text)) ||
    (date < "2027-01-02" &&
      /pontefract castle|featherstone library/i.test(text)) ||
    (date >= "2026-12-31" && date <= "2027-01-01" && /library/i.test(text)) ||
    (date === "2026-12-30" && /pontefract library/i.test(text)) ||
    /keep caf[eé]|pontefract castle visitor centre/i.test(text)
  );
}
export function galleryDay(date: string) {
  return (
    date >= "2026-12-27" &&
    date <= "2027-02-28" &&
    dayOfWeek(date) !== 1 &&
    !closedOn("Hepworth", date)
  );
}
export function parkCafe(date: string) {
  if (date >= "2026-12-27" && date <= "2026-12-31") return "8:30am to 2:30pm";
  if (date === "2027-01-02") return "from 9am";
  if (date >= "2026-12-24" && date <= "2027-01-01") return "closed";
  return "";
}
export function datedFamily(date: string, indoor: boolean, free: boolean) {
  const when = dateLabel(date);
  if (indoor) {
    if (date === "2027-01-04")
      return answer(
        "On " +
          when +
          ", " +
          link("Wakefield Museum", "7") +
          " reopens at 9am and " +
          link("Pontefract Museum", "10") +
          " reopens at 10am. Entry is free at both. Pick the nearer one and have each child find an object they would put in a time capsule.",
        ["7", "10"],
      );
    if (galleryDay(date) && !free)
      return answer(
        "For " +
          when +
          ", try a sculpture hunt at " +
          link("The Hepworth Wakefield", "1") +
          ". The winter schedule lists 10am to 4pm with the Christmas closure ending on 26 December. Entry is free for district residents and under-18s, otherwise £14 or £12. Show your exhibition ticket for £5 visitor parking on Thornes Lane. Take turns finding a sculpture that looks like an animal.",
        ["1"],
      );
    return answer(
      "I couldn’t confirm an indoor venue for " +
        when +
        ". For a free rainy-day plan at home, make a mini museum. Each child picks three objects, writes clues and gives the other a tour. Which town should I check for an indoor session?",
      [],
    );
  }
  const castle = date === "2027-01-02";
  const first = castle
    ? "At 9:30am, explore " +
      link("Pontefract Castle", "9") +
      ". The grounds reopen that morning. The café and visitor centre stay closed until 6 January. Bring a picnic."
    : "Start in daylight at " +
      link("Sandal Castle", "12") +
      ". The grounds are open every day, including bank holidays. The small car park is free from 9am until " +
      (date.slice(5) >= "04-01" && date.slice(5) < "10-01"
        ? "7:45pm"
        : "5:30pm") +
      ".";
  return answer(
    "Free plan for " +
      when +
      ". " +
      first +
      "\n\n" +
      (castle
        ? "After lunch, try the enclosed play area at " +
          link("Pontefract Park", "parks4") +
          ". The park opens daily with free parking."
        : "After lunch, follow the free nature trail at " +
          link("Thornes Park", "30") +
          ". The park opens every day.") +
      " Let the younger child spot shapes and the older one sketch a map.",
    castle ? ["9", "parks4"] : ["12", "30"],
  );
}
