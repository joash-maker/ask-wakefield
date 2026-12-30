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
const thornes = { title: "Thornes Park", url: parks + "thornes-park/" };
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
  if (
    /^(?:i(?:['’]?m| am) bored|we(?:['’]?re| are) bored|surprise (?:me|us)(?:\s*[,.:–—-]\s*something new to try this week in the district)?|what should (?:we|i) do|any ideas)(?: please)?[?!. ]*$/i.test(
      q,
    )
  )
    return {
      question: q,
      topic: "guide",
      operation: "discover",
      newTopic: true,
      requirements: { visitMode: "ideas", ideasThisWeek: /this week/i.test(q) },
    };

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

export function everydayIdeas(intro = "Let’s fix that. Here are three ideas.") {
  return {
    reply:
      intro +
      "\n\n" +
      link(anglers) +
      " for a lakeside wander and a spot of birdwatching.\n\n" +
      "[The Hepworth Wakefield](" +
      hepworthVisit.url +
      ") for an indoor sculpture hunt. Check admission and opening times first.\n\n" +
      "For a free outing, explore " +
      link(thornes) +
      " and follow the nature trail.\n\n" +
      "Whereabouts are you, and who’s coming along?",
    sources: [anglers, hepworthVisit, thornes],
    choices: [
      "Family day out with parking",
      "What’s on this week?",
      "Coffee in Pontefract",
    ],
  };
}

export function visitIdeas(s: ConversationState) {
  if (s.constraints.visitMode === "ideas") {
    if (!s.constraints.ideasThisWeek) return everydayIdeas();
    const week = eventWeekWindow("this week")!;
    return everydayIdeas("From "+dateLabel(week.from)+" to "+dateLabel(week.end)+", try a mini challenge. These are ideas you can do yourself. Check holiday hours first.");
  }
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
  const options =
    setting === "indoor"
      ? ideas.slice(2)
      : setting === "outdoor"
        ? ideas.slice(0, 2)
        : ideas;
  const holiday = day?.from.endsWith("-12-31");
  const caveat = holiday
    ? "It’s New Year’s Eve. Check for early closing before travelling, especially for cafés and toilets."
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
    sources: options.map((o) => o.source),
    choices: setting
      ? ["All options", setting === "indoor" ? "Outdoors only" : "Indoors only"]
      : ["Indoors only", "Outdoors only"],
  };
}
