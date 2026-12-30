import { places, urls } from "./residentCalendar.ts";
import { londonCalendar } from "../event-request-policy.js";

export const warmIntent =
  /\b(?:warm (?:welcome )?spaces?|warm hubs?|somewhere (?:to keep |to stay )?warm)\b/i;
export const townPrompt = "Which town or village are you near?";
const community: Record<string, string> = {
  Wakefield:
    "Next Generation at Lightwaves and St Catherine’s Church Centre in Belle Vue",
  Pontefract: "St Mary’s Community Project in Chequerfield",
  Castleford: "Castleford Heritage Trust at Queens Mill",
  Knottingley: "Ferrybridge Community Centre",
  "South Elmsall": "Westfield Centre",
  Fitzwilliam: "Red Roof Centre",
  Kinsley: "Red Roof Centre",
  Havercroft: "Havercroft and Ryhill Community Learning Centre",
};
const libraries = places.filter((p) => p.category === "Library");
const towns = [
  ...new Set([
    ...libraries.map((p) => p.town),
    ...Object.keys(community),
    "South Kirkby",
    "Moorthorpe",
  ]),
];
export function warmAnswer(q: string, pending: boolean) {
  const direct = warmIntent.test(q);
  const text = q
    .toLowerCase()
    .trim()
    .replace(/[,.!?]+$/, "")
    .replace(/^(?:i’m |i'm |i am )?(?:in |near |around )?/, "")
    .replace(/ (?:city centre|town centre|please)$/, "");
  const town = towns.find((t) =>
    direct
      ? new RegExp("\\b" + t + "\\b", "i").test(
          q.replace(/wakefield district/gi, ""),
        )
      : pending && text === t.toLowerCase(),
  );
  if (!direct && !town) return;
  const today = londonCalendar().today;
  const winter = today >= "2026-12-01" && today <= "2027-03-31";
  const holiday = today >= "2026-12-25" && today <= "2027-01-01";
  const sources = [
    { title: "Wakefield Council warm spaces", url: urls.warm },
    { title: "Warm Welcome map", url: urls.warmMap },
  ];
  let reply = "";
  if (winter) {
    reply =
      "Wakefield district libraries offer free warm spaces from 10am to 3pm during opening hours until 31 March 2027. Shorter library hours apply where relevant. ";
    if (holiday) {
      reply +=
        "The [holiday timetable](" +
        urls.xmas0 +
        ") lists council libraries as closed through 1 January. ";
      sources.push({ title: "Council holiday hours", url: urls.xmas0 });
    }
    const library = libraries.find((p) => p.town === town);
    if (library) {
      const schedule = library.hours
        .split(", ")
        .map((day) => {
          const m = day.match(
            /^(\w+) (\d+)(?::\d+)?(am|pm) (?:to|-) (\d+)(?::\d+)?pm$/,
          );
          if (!m) return "";
          const [, label, start, period, end] = m;
          return (
            label +
            " " +
            (period === "pm" ? start + "pm" : "10am") +
            " to " +
            Math.min(3, Number(end)) +
            "pm"
          );
        })
        .filter(Boolean);
      reply +=
        "\n\n[" +
        library.name +
        "](" +
        library.url +
        ")" +
        (town === "Wakefield"
          ? " at Wakefield One, Burton Street (01924 305 376)"
          : "") +
        ". Outside holidays the usual warm space hours are " +
        (town === "Wakefield"
          ? "10am to 3pm Monday to Saturday"
          : schedule.join(", ")) +
        ". ";
      sources.push({ title: library.name, url: library.url });
    }
    const option = community[town || "Wakefield"];
    if (option)
      reply +=
        "\n\nThe [council programme](" +
        urls.warm +
        ") includes " +
        option +
        ". I haven’t confirmed today’s sessions. ";
    if (!town || town === "Wakefield") {
      reply +=
        "St Catherine’s normally runs a [free Friday warm space](" +
        urls.stCath +
        ") from noon to 3pm with food available. " +
        (holiday ? "New Year’s Day is unconfirmed. " : "") +
        "[Call 01924 211130](" +
        urls.stContact +
        ") before travelling. ";
      sources.push(
        { title: "St Catherine’s weekly programme", url: urls.stCath },
        { title: "St Catherine’s contact", url: urls.stContact },
      );
    }
    if (town && !library && !option)
      reply += "I couldn’t confirm a named warm space in " + town + ". ";
  }
  reply +=
    "[Find your nearest warm space](" +
    urls.warmMap +
    ") and check the session before travelling." +
    (town ? "" : "\n\n" + townPrompt);
  return { reply, sources, verification: "trusted-navigation-v1" };
}
