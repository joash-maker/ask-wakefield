import { galleryDay, parkCafe, urls } from "./residentCalendar.ts";
import { dateLabel, eventWeekWindow } from "../event-week-window.js";
import { childAges } from "../event-request-policy.js";
import type { ConversationState, TurnDelta } from "./types.ts";

// Reviewed 30 December 2026. Park facilities and regular hours are planning
// information. They cannot establish live opening or availability.
const parks =
  "https://www.wakefield.gov.uk/parks-countryside-and-outdoor-spaces/parks/";
const anglers = {
  title: "Anglers Country Park",
  url: parks + "anglers-country-park/",
};
const pugneys = {
  title: "Pugneys Country Park",
  url: parks + "pugneys-country-park/",
};
export const hepworthVisit = {
  title: "Gallery hours, tickets and parking",
  url: "https://hepworthwakefield.org/your-visit/",
};
const link = (source: typeof anglers) =>
  "[" + source.title + "](" + source.url + ")";

export function galleryInfo(from: string, end: string) {
  const winter = from >= "2026-12-27" && end <= "2027-02-28";
  const hours = winter
    ? "Usual winter hours are Tuesday to Sunday, 10am to 4pm. "
    : "";
  const prices = winter
    ? "Exhibitions cost £14 or £12, with free entry for Wakefield district residents, under-18s and members. "
    : "";
  const parking = winter
    ? "For £5 parking on Thornes Lane, show or buy an exhibition ticket at the Welcome Desk. "
    : "There’s paid parking on Thornes Lane. Check hours and admission before travelling. ";
  return (
    hours +
    prices +
    parking +
    "Check session times and booking on the gallery page."
  );
}

export function visitDelta(
  q: string,
  previous: ConversationState,
): TurnDelta | undefined {
  const refine =
    previous.constraints.visitMode === "parks" &&
    previous.topic === "events" &&
    !previous.area &&
    !previous.freeOnly &&
    !previous.paidOnly &&
    !previous.restrictions.length &&
    !previous.constraints.venueScope &&
    !previous.timeWindow &&
    !previous.weekday &&
    !previous.includeCategories.length &&
    /^(?:indoors?|outdoors?|both|all options)(?: only)?[?!. ]*$/i.test(q);
  // Only use this general guide when all the words are accounted for.
  // Named places, towns, budgets and access needs require their own lookup.
  const family =
    /\bfamily (?:day out|outing|activities)|\bday out (?:with|for) (?:the |my |our )?(?:kids|children)\b/i.test(
      q,
    );
  const remaining = q
    .toLowerCase()
    .replace(
      /\b(?:family|day out|outing|activities|kids|children|today|tomorrow|this weekend|with|for|a|an|somewhere|parking|car park|to park|and|in wakefield|district|the|my|our|please|ideas|indoors?|outdoors?|\d{1,2}[- ]years?[- ]old)\b/g,
      "",
    )
    .replace(/[\s,.?!]/g, "");
  if (
    !refine &&
    (!family || remaining || !/\b(?:parking|car park|to park)\b/i.test(q))
  )
    return;
  const setting = /indoor/i.test(q)
    ? "indoor"
    : /outdoor/i.test(q)
      ? "outdoor"
      : null;
  return {
    question: q,
    topic: "events",
    operation: "discover",
    newTopic: !refine,
    reference: refine,
    family: true,
    clearSelection: true,
    ...(refine
      ? {}
      : { ages: childAges(q, true), dateRange: eventWeekWindow(q) || null }),
    requirements: {
      visitMode: "parks",
      eventSetting: setting,
      familyVisitDiscovery: true,
      venueScope: null,
    },
  };
}

export function visitIdeas(s: ConversationState) {
  const ideas = [
    {
      source: anglers,
      text: "Follow the Room on the Broom trail and look for birds by the lake. The park is listed as open 24 hours. On-site parking costs £1 for two hours or £2 for four between 9am and 6pm.",
    },
    {
      source: pugneys,
      text: "Try Pirates’ Cove playground and the Blown Away trail. On-site parking costs £1 for two hours or £2 for four. Check gate times before setting off.",
    },
    {
      source: hepworthVisit,
      text:
        "Take turns spotting shapes in the sculptures indoors. " +
        galleryInfo(s.dateRange?.from || "", s.dateRange?.end || "").trim(),
    },
  ];
  const day = s.dateRange;
  const date = day
    ? " for " +
      dateLabel(day.from) +
      (day.end !== day.from ? " to " + dateLabel(day.end) : "")
    : "";
  const age = s.ages.length
    ? " with " +
      (s.ages.length === 1
        ? "a " + s.ages[0] + "-year-old"
        : "children aged " + s.ages.join(" and "))
    : "";
  const setting = s.constraints.eventSetting;
  const selected =
    setting === "indoor"
      ? ideas.slice(2)
      : setting === "outdoor"
        ? ideas.slice(0, 2)
        : ideas;
  const options = selected.filter(
    ({ source }) =>
      !day ||
      source === anglers ||
      (source === hepworthVisit
        ? galleryDay(day.from)
        : Boolean(parkCafe(day.from) && parkCafe(day.from) !== "closed")),
  );
  if (!options.length)
    return {
      reply:
        "I couldn’t confirm an indoor visit with parking for that date. Would a different day work?",
      sources: [],
      choices: ["Outdoors only"],
    };
  const holiday = day?.from.endsWith("-12-31");
  const caveat = holiday
    ? "It’s New Year’s Eve. " +
      (day?.from === "2026-12-31" && setting !== "indoor"
        ? "Park cafés close at 2:30pm. [Council holiday times](" +
          urls.xmas0 +
          ")"
        : "Check for early closing before travelling.")
    : "Check opening times and parking before travelling.";
  return {
    reply:
      "Starting points" +
      date +
      age +
      ". I haven’t confirmed individual activities or parking availability.\n\n" +
      options
        .map(
          ({ source, text }) =>
            link(
              source === hepworthVisit
                ? { ...source, title: "The Hepworth Wakefield" }
                : source,
            ) +
            "\n" +
            text,
        )
        .join("\n\n") +
      "\n\n" +
      caveat +
      (setting ? "" : "\n\nWould you prefer indoors or outdoors?"),
    sources: [
      ...options.map((o) => o.source),
      ...(day?.from === "2026-12-31" && setting !== "indoor"
        ? [{ title: "Council holiday times", url: urls.xmas0 }]
        : []),
    ],
    choices: setting
      ? ["All options", setting === "indoor" ? "Outdoors only" : "Indoors only"]
      : ["Indoors only", "Outdoors only"],
  };
}
