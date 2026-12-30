import { load } from "cheerio";
import { dateLabel } from "../event-week-window.js";
import {
  answer,
  closedOn,
  dayOfWeek,
  link,
  londonTime,
  places,
  urls,
} from "./residentCalendar.ts";

async function page(key: string) {
  try {
    const res = await fetch(urls[key], {
      signal: AbortSignal.timeout(3500),
      headers: {
        "User-Agent": "AskWakefield/2.0 (+https://www.askwakefield.co.uk)",
      },
    });
    if (res.ok) {
      const html = await res.text();
      if (html.length < 3200000) return html;
    }
  } catch {}
  return "";
}
export function recycling(q: string, date: string) {
  const key = /castleford|glasshoughton|pontefract/i.test(q)
    ? "glhw"
    : /south kirkby|hemsworth/i.test(q)
      ? "skhw"
      : "tip3";
  const site = places.find((p) => p.url === urls[key])!;
  const day = dayOfWeek(date),
    start = day === 0 ? "09:00" : "08:00",
    end = day === 0 || day === 6 ? "16:00" : "17:00",
    now = londonTime();
  const holiday = date >= "2026-12-21" && date <= "2027-01-01";
  const winter = date >= "2026-10-26" && date < "2027-03-28";
  const status = ["2026-12-25", "2026-12-26", "2027-01-01"].includes(date)
    ? "Closed for the holiday."
    : winter
      ? (now >= start && now < end
          ? "Within published hours"
          : "Outside published hours") +
        " at " +
        now +
        ". Today’s hours are " +
        start +
        " to " +
        end +
        "."
      : "Check the current timetable. I can’t confirm opening now.";
  return answer(
    link(site.name, key) +
      " (" +
      {
        tip3: "Denby Dale Road, WF2 7AH",
        skhw: "Brigantian Way, WF9 3TH",
        glhw: "Glasshoughton, WF10 5JW",
      }[key] +
      ")\n" +
      dateLabel(date) +
      ". " +
      status +
      " No live queue information. Weekend queues can close early.\n\n" +
      site.note +
      "." +
      (holiday ? " " + link("Holiday hours", "tip1") : ""),
    holiday ? [key, "tip1"] : [key],
  );
}

const matches = [
  [
    "2027-01-08T19:30",
    "trin2",
    "Wakefield Trinity v York Knights, Max Jowitt testimonial at DIY Kitchens Stadium. Adult ticket £15",
  ],
  [
    "2027-01-22T19:30",
    "trin0",
    "Bradford Bulls v Wakefield Trinity at Bartercard Odsal",
  ],
  [
    "2027-01-28T20:00",
    "trnews",
    "Wakefield Trinity v Leeds Rhinos at home, DIY Kitchens Stadium",
  ],
  [
    "2027-02-05T20:00",
    "trsaints",
    "St Helens v Wakefield Trinity at BrewDog Stadium",
  ],
  [
    "2027-01-10T14:00",
    "tig4",
    "Barrow Raiders v Castleford Tigers at Speed Competitions Stadium",
  ],
  [
    "2027-01-16T15:00",
    "tig0",
    "Castleford Tigers v London Broncos at The OneBore Stadium",
  ],
  [
    "2027-01-29T17:30",
    "tg",
    "Catalans Dragons v Castleford Tigers at Stade Gilbert Brutus",
  ],
  [
    "2027-02-06T17:30",
    "tg",
    "Castleford Tigers v Warrington Wolves at The OneBore Stadium",
  ],
];
export function fixture(q: string, date: string) {
  const tigers = /tigers/i.test(q),
    schedule = tigers ? "tg" : "trfix";
  const next = matches.find(
    ([when, key]) =>
      key.startsWith("tr") !== tigers &&
      when > date + "T" + londonTime() &&
      when.slice(0, 10) >= date,
  );
  if (!next || date < "2026-12-30")
    return answer(
      "I can’t confirm the next kick-off. " +
        link("Check the club’s fixture list", schedule) +
        ".",
      [schedule],
    );
  const [when, key, game] = next;
  return answer(
    game +
      ".\n" +
      dateLabel(when.slice(0, 10)) +
      " at " +
      when.slice(11) +
      " UK time. " +
      link("Club announcement", key) +
      (key === "trsaints" ? " and " + link("Trinity schedule", "trnews") : "") +
      ". Check for changes before setting off.",
    key === "trsaints" ? [key, "trnews"] : [key],
  );
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
export async function group(toddler: boolean, date: string) {
  const key = toddler ? "tots" : "walk4",
    $ = load(
      toddler ? (await page("month")) || (await page(key)) : await page(key),
    );
  for (const el of $("details").toArray()) {
    const row = $(el),
      title = clean(row.find(".titleDiv").text()),
      day = clean(row.find(".datesDiv").text()),
      all = clean(row.text());
    if (
      !/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/.test(day) ||
      /cancelled|postponed/i.test(all)
    )
      continue;
    const ms = Date.parse(day + " 12:00 UTC");
    if (!Number.isFinite(ms)) continue;
    const iso = new Date(ms).toISOString().slice(0, 10);
    if (iso <= date || closedOn(all, iso)) continue;
    const clock = (sel: string) =>
      clean(row.find(sel).text()).match(
        /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i,
      )?.[0];
    const a = clock(".startTimeDiv"),
      b = clock(".endTimeDiv");
    if (!a || !b) continue;
    const when = dateLabel(iso) + ", " + a + " to " + b;
    if (
      toddler &&
      /^story\s*time$/i.test(title) &&
      /Location:\s*Featherstone Library/i.test(all) &&
      /Under 5s/i.test(all) &&
      /Free:\s*Yes/i.test(all) &&
      /Booking required:\s*No/i.test(all)
    )
      return answer(
        link("Featherstone Library Storytime", key) +
          " for under-fives. " +
          when +
          ". Free, no booking required. Select In next month and Featherstone Library on the council events page. " +
          link("Library details", "lib6"),
        [key, "lib6"],
      );
    if (
      !toddler &&
      title === "Horbury Health Walk" &&
      /Cluntergate Centre/i.test(all) &&
      /Free:\s*Yes/i.test(all)
    )
      return answer(
        link(title, key) +
          " meets at The Cluntergate Centre. " +
          when +
          ". It’s free. Wear sensible shoes." +
          (/dogs are not allowed/i.test(all) ? " No dogs." : ""),
        [key],
      );
  }
  if (
    !toddler &&
    date >= "2026-12-30" &&
    date + "T" + londonTime() < "2027-01-04T10:00" &&
    !$("details").length
  )
    return answer(
      link("Horbury Health Walk", key) +
        " meets at The Cluntergate Centre on Monday 4 January 2027, 10am to 11:30am. Free, no dogs. Wear sensible shoes. Check the listing for changes.",
      [key],
    );
  if (!toddler)
    return answer(
      "The " +
        link("Horbury Health Walk", key) +
        " meets at The Cluntergate Centre. I couldn’t confirm the next date. Select Horbury on the timetable.",
      [key],
    );
  return answer(
    link("Oakhill Family Hub", "groups0") +
      " in Featherstone has an online registration form. Call 01977 723923 for the next toddler session and to book starred groups. Buses 144 and 146 stop nearby. I haven’t confirmed an age-specific session time." +
      (date >= "2026-12-24" && date <= "2026-12-31"
        ? " The library’s Storytime listing clashes with its " +
          link("31 December closure", "xmas0") +
          "."
        : " " + link("Featherstone Library sessions", "tots")),
    [
      "groups0",
      date >= "2026-12-24" && date <= "2026-12-31" ? "xmas0" : "tots",
    ],
  );
}
export async function tonight(q: string, date: string) {
  const swim = /swim/i.test(q), gym = /gym|class/i.test(q);
  // Date-specific centre hours from the council's 2026/27 holiday table.
  // Centre opening is not a verified pool session, price or class space.
  const holidayHours: Record<string, {hours: string; close: string} | null> = {
    "2026-12-24": {hours: "6:30am to 2pm", close: "14:00"},
    "2026-12-25": null,
    "2026-12-26": null,
    "2026-12-27": {hours: "8:30am to 5:30pm", close: "17:30"},
    "2026-12-28": {hours: "9am to 4pm", close: "16:00"},
    "2026-12-29": {hours: "9am to 4pm", close: "16:00"},
    "2026-12-30": {hours: "9am to 4pm", close: "16:00"},
    "2026-12-31": {hours: "6:30am to 2pm", close: "14:00"},
    "2027-01-01": null,
  };
  const holiday = Object.hasOwn(holidayHours, date);
  const hours = holidayHours[date];
  if (holiday && (!hours || hours.close <= "17:00"))
    return answer(
      "Sun Lane has no evening opening on " + dateLabel(date) + ". " +
        (hours ? "The centre closes at " + hours.hours.split(" to ")[1] + " (published centre hours " + hours.hours + "). " : "It is closed all day. ") +
        link("Council holiday hours", "xmas0") + ". " +
        (hours ? "If daytime suits you, check the session timetable; centre hours don’t guarantee a pool session or class. " : "Try a different day. ") +
        (swim ? link("Pool timetable, select Sun Lane", "swim") + ". " : "") +
        link(gym ? "Classes and booking at Sun Lane" : "Choose another day at Sun Lane", "sport2") +
        ". Would another evening suit you?",
      swim ? ["xmas0", "sport2", "swim"] : ["xmas0", "sport2"],
    );
  const html = await page("sport2");
  let days: any = [];
  try {
    days = JSON.parse(load(html)("#timetable-data").attr("value") || "[]");
  } catch {}
  const rows = Array.isArray(days)
    ? days.find((d) => d?.Date?.slice?.(0, 10) === date)?.Evening
    : null;
  const options: string[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const ms = Date.parse(r?.StartUtc),
      clock = Number.isFinite(ms) ? londonTime(ms) : "";
    if (
      !clock ||
      ms <= Date.now() ||
      clock < "17:00" ||
      (holiday && hours && clock >= hours.close) ||
      new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(
        ms,
      ) !== date ||
      r.SiteId !== "SL" ||
      r.IsCancelled ||
      r.Cancelled ||
      r.BookingsAvailable === 0 ||
      /cancelled|canceled/i.test(r.Description) ||
      !/^[a-z][a-z /-]{1,45}$/i.test(r.Name || "")
    )
      continue;
    if ((gym && r.TypeInd === "class") || (swim && /swim/i.test(r.Name)))
      options.push(clock + " " + r.Name);
  }
  return answer(
    "Sun Lane Leisure, " +
      dateLabel(date) +
      ". " +
      (options.length
        ? [...new Set(options)].sort().slice(0, 4).join(", ") +
          ". Check spaces and price before travelling."
        : "I couldn’t confirm a session for that evening.") +
      (holiday && hours ? " The centre closes at " + hours.hours.split(" to ")[1] + ". " + link("Council holiday hours", "xmas0") + "." : "") +
      " " +
      link("Classes and booking", "sport2") +
      (swim ? " " + link("Pool timetable, select Sun Lane", "swim") : ""),
    [...(swim ? ["sport2", "swim"] : ["sport2"]), ...(holiday && hours ? ["xmas0"] : [])],
  );
}
