import { eventWeekWindow, eventDiscoveryWindow, dateLabel } from "../event-week-window.js";
import { londonCalendar, childAges } from "../event-request-policy.js";
import type { ConversationState, TurnDelta } from "./types.ts";
import {
  closedOn,
  answer,
  datedFamily,
  link,
  places,
  urls,
  parkCafe,
  londonTime,
} from "./residentCalendar.ts";
import { fixture, group, recycling, tonight } from "./residentSources.ts";

// Only a short location reply can inherit a search. Do not drop extra requirements.
const areas = [...new Set(places.map((p) => p.town))];
function toddlerArea(q: string, previous: ConversationState) {
  const swap = q
    .trim()
    .match(
      /^(?:(?:what|how) about |(?:and |try )?(?:in |near )?)([a-z ]+?)(?: instead)?[?.! ]*$/i,
    );
  if (previous.constraints.residentMode === "tots" && swap) {
    const area = areas.find((t) => t.toLowerCase() === swap[1].toLowerCase());
    if (area) return area;
  }
  if (/toddler|parent group|baby group/i.test(q)) {
    return ["Featherstone", "Knottingley"].find((t) =>
      new RegExp("\\b" + t + "\\b", "i").test(
        q.replace(/wakefield district/gi, ""),
      ),
    );
  }
}
const pool = [
  [
    "parks6",
    "Look for signs of the old colliery on a woodland walk. Open daily.",
  ],
  [
    "parks11",
    "Try a ten-minute listening walk through the woodland and heath. Open daily.",
  ],
  [
    "parks15",
    "Take a sketchbook and draw the same view twice, once from memory. Open daily, with free parking adjacent to the library.",
  ],
  [
    "parks16",
    "See how many tree shapes you can spot in the woods. Open daily.",
  ],
  [
    "parks17",
    "Take a pair of binoculars to look for birds. Open daily with free parking at Heath.",
  ],
  [
    "walton",
    "Walk between the woodland and the ponds. Open daily with free parking.",
  ],
  [
    "parks8",
    "Follow the surfaced paths at Alverthorpe Meadows and Wrenthorpe Park. Open daily with free parking off Wrenthorpe Lane.",
  ],
  [
    "parks9",
    "Take binoculars to Stanley Marsh and follow the circular path. Open daily with free parking.",
  ],
  [
    "parks10",
    "Try a photo walk by the ponds at Fitzwilliam Country Park. Open daily with free parking.",
  ],
  ["parks13", "Take a kite to Heath Common. Open daily with free parking."],
  [
    "parks4",
    "Take a ball to Pontefract Park or try the play area. Open daily with free parking.",
  ],
  [
    "12",
    "Draw the skyline at Sandal Castle. Free entry every day including bank holidays.",
  ],
  [
    "30",
    "Follow the free nature trail at Thornes Park. The park opens every day.",
  ],
  [
    "17",
    "Spot birds from the hides at Anglers Country Park. The park opens 24 hours. Parking costs £1 for two hours between 9am and 6pm.",
  ],
  [
    "7",
    "Hunt for unusual objects indoors at Wakefield Museum. Entry is free. Check opening times first.",
  ],
  [
    "10",
    "Explore the displays at Pontefract Museum indoors for free. Check opening times first.",
  ],
  [
    "1",
    "Pick a favourite sculpture at The Hepworth Wakefield. District residents and under-18s enter free. Check gallery hours first.",
  ],
];
export function seenIdeas(history: string, prior: unknown) {
  return pool
    .map(([key]) => key)
    .filter((key) => {
      const p = places.find((v) => v.url === urls[key])!;
      return (
        (Array.isArray(prior) && prior.includes(key)) ||
        history
          .toLowerCase()
          .includes(
            p.name.toLowerCase().replace("the hepworth wakefield", "hepworth"),
          ) ||
        history.includes(p.url)
      );
    });
}
let cursor = Math.floor(Math.random() * pool.length);
export function freshIdeas(state: ConversationState) {
  const span = state.dateRange,
    seen = state.constraints.seenIdeas || [];
  const available = pool.filter(
    ([key]) =>
      !seen.includes(key) &&
      !closedOn(
        places.find((p) => p.url === urls[key])!.name,
        londonCalendar().today,
      ) &&
      (!span || !["1", "7", "10"].includes(key)),
  );
  if (!available.length)
    return answer(
      "You’ve seen all the places I can confirm for that request. Try a free photo challenge instead. Find three local details you’ve never noticed before. Which town should I check next?",
      [],
    );
  const start = cursor++ % available.length;
  const options = available.slice(start).concat(available.slice(0, start));
  const inside = options.find(([k]) => ["1", "7", "10"].includes(k));
  const picks = [
    ...options.filter(([k]) => !["1", "7", "10"].includes(k)).slice(0, 2),
    ...(inside ? [inside] : []),
  ];
  for (const item of options)
    if (picks.length < 3 && !picks.includes(item)) picks.push(item);
  const intro = span
    ? "From " +
      dateLabel(span.from) +
      " to " +
      dateLabel(span.end) +
      ", try these in daylight."
    : "Fancy a change?";
  if (!picks.some(([, text]) => /free|£/i.test(text))) {
    const priced = options.find(([, text]) => /free|£/i.test(text));
    if (priced) picks[picks.length - 1] = priced;
  }
  return answer(
    intro +
      "\n\n" +
      picks
        .map(
          ([key, note]) =>
            link(places.find((p) => p.url === urls[key])!.name, key) +
            "\n" +
            note,
        )
        .join("\n\n") +
      "\n\nWhereabouts are you, and who’s coming along?",
    picks.map((p) => p[0]),
    ["Something different", "Free family ideas this week"],
  );
}
export function residentDelta(
  q: string,
  previous: ConversationState,
): TurnDelta | undefined {
  const cal = londonCalendar();
  const basic = (mode: string, extra: Partial<TurnDelta> = {}): TurnDelta => ({
    question: q,
    operation: "discover",
    topic: "guide",
    newTopic: true,
    clearSelection: true,
    requirements: { residentMode: mode },
    ...extra,
  });
  // Place aliases and a work-friendly café request are discovery tasks,
  // not unknown venue names. Only short follow-ups inherit these modes.
  const dam = /\bnew[\s-]*miller[\s-]*dam\b/i;
  const dateFollowUp = /^(?:(?:what|how) about |and )?(?:today|tomorrow|(?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|this weekend)(?: (?:morning|afternoon|evening))?[?!. ]*$/i;
  const explicitDay = eventDiscoveryWindow(q, null) ||
    (/\bthis weekend\b/i.test(q) ? {
      kind: "weekend", start: cal.saturday, from: cal.saturday < cal.today ? cal.today : cal.saturday,
      end: cal.sunday, today: cal.today,
    } : /\b(?:right now|open now|tonight)\b/i.test(q) ? {
      kind: "day", start: cal.today, from: cal.today, end: cal.today, today: cal.today,
    } : null);
  const priorMode = previous.constraints.residentMode;
  const damFollowUp = priorMode === "dam-walk" && dateFollowUp.test(q);
  if ((dam.test(q) && /\b(walk|walking|stroll|park|caf[eé]|coffee|lakeside)\b/i.test(q) &&
       !/\b(?:directions|bus|train|cycling|bikes?|event|events|restaurant)\b/i.test(q)) || damFollowUp) {
    return basic("dam-walk", {
      area: "Newmillerdam",
      dateRange: explicitDay || (damFollowUp ? previous.dateRange : null),
      requirements: { residentMode: "dam-walk", residentEvening: /evening|tonight|after (?:[5-9]|1[0-2])\b/i.test(q) },
    });
  }
  const workRequest = /\b(?:laptop|wi[ -]?fi|somewhere to work|work remotely)\b/i.test(q) &&
    /\b(?:caf[eé]s?|coffee)\b/i.test(q);
  const swap = q.trim().match(/^(?:(?:what|how) about |(?:and |try )?(?:in |near )?)([a-z ]+?)(?: instead)?[?.! ]*$/i);
  const swapArea = priorMode === "work" && swap
    ? areas.find((t) => t.toLowerCase() === swap[1].trim().toLowerCase() ||
        (t === "Wakefield" && /^wakefield city centre$/i.test(swap[1])))
    : undefined;
  const workFollowUp = priorMode === "work" && dateFollowUp.test(q);
  const areaQuery = q.replace(/wakefield district/gi, "");
  const mentionedArea = areas.filter((t) => t !== "Wakefield").find((t) => new RegExp("\\b" + t + "\\b", "i").test(areaQuery)) ||
    (/\bwakefield\b/i.test(areaQuery) ? "Wakefield" : undefined);
  if ((workRequest && !/\b(?:leeds|york|bradford|huddersfield|manchester)\b/i.test(q)) || swapArea || workFollowUp) {
    return basic("work", {
      topic: "food", needs: ["coffee"],
      area: swapArea || (workFollowUp ? previous.area : mentionedArea || "Wakefield"),
      dateRange: explicitDay || ((swapArea || workFollowUp) ? previous.dateRange : null),
      requirements: { residentMode: "work", residentEvening: /evening|tonight|after (?:[5-9]|1[0-2])\b/i.test(q),
        residentWifiRequired: /\b(?:wi[ -]?fi|internet)\b/i.test(q) || Boolean((swapArea || workFollowUp) && previous.constraints.residentWifiRequired), residentNow: /\b(?:right now|open now)\b/i.test(q) },
    });
  }
  // Preserve the activity and venue when a visitor accepts the leisure
  // route's invitation to choose another evening. Carry explicit flags
  // rather than treating a bare date refinement as a new venue search.
  const leisureDate = explicitDay?.kind === "day" ? explicitDay : null;
  const leisureFollowUp = priorMode === "leisure" && previous.topic === "guide" &&
    dateFollowUp.test(q) && !/morning|afternoon/i.test(q) && leisureDate;
  const leisureRequest = /tonight|evening/i.test(q) && leisureDate &&
    /swim|gym class/i.test(q) && /wakefield|sun lane/i.test(q) &&
    !/kids|child|beginner|free|after|before|under|£|pontefract|castleford|ossett|horbury|normanton/i.test(q);
  if (leisureRequest || leisureFollowUp) {
    const swim = leisureFollowUp
      ? previous.constraints.residentLeisureSwim ?? /swim/i.test(previous.question)
      : /swim/i.test(q);
    const gym = leisureFollowUp
      ? previous.constraints.residentLeisureGym ?? /gym|class/i.test(previous.question)
      : /gym|class/i.test(q);
    return basic("leisure", {
      area: "Wakefield", dateRange: leisureDate,
      requirements: { residentMode: "leisure", residentLeisureSwim: swim, residentLeisureGym: gym },
    });
  }
  const requested =
    (/today|tomorrow|next (saturday|sunday)/i.test(q)
      ? eventWeekWindow(q)?.from
      : null) ||
    (/this weekend/i.test(q)
      ? cal.saturday < cal.today
        ? cal.today
        : cal.saturday
      : null);
  if (requested && closedOn(q, requested))
    return basic("closed", {
      dateRange: {
        kind: "day",
        start: requested,
        from: requested,
        end: requested,
        today: cal.today,
      },
    });
  if (
    /\b(tip|recycling centre|hwrc)\b/i.test(q) &&
    /ossett|south kirkby|glasshoughton|hemsworth|castleford|pontefract|wakefield/i.test(
      q,
    ) &&
    /open now|open today|open at the moment/i.test(q)
  )
    return basic("waste");
  if (
    /\b(wakefield trinity|castleford tigers)\b/i.test(q) &&
    /next|upcoming/i.test(q) &&
    /play|kick.?off|match|game|fixture/i.test(q) &&
    !/home|away|women|academy|reserves|league/i.test(q)
  )
    return basic("fixtures");
  const area = toddlerArea(q, previous);
  if (area) return basic("tots", { area });
  if (/horbury/i.test(q) && /walk(?:ing)? (group|club)|health walk/i.test(q))
    return basic("walk");
  if (
    /\bsunday (?:lunch|roast|dinner)\b/i.test(q) &&
    (/normanton|whitwood|castleford|horbury|ossett/i.test(q) ||
      (!/\b(in|near|at) /i.test(q) &&
        previous.topic === "food" &&
        previous.area === "Normanton")) &&
    !/vegan|halal|gluten|wheelchair|£/i.test(q)
  )
    return basic("meal", {
      topic: "food",
      area:
        q.match(/normanton|whitwood|castleford|horbury|ossett/i)?.[0] ||
        "Normanton",
      needs: ["food"],
      requirements: { residentMode: "meal", restaurantSearch: true },
    });
  if (
    /^(?:i(?:['’]?m| am) bored|we(?:['’]?re| are) bored|surprise (?:me|us)|what should (?:we|i) do|any ideas|(?:not (?:those|these)\b[\s,.:;!–—-]*)?something (?:different|new))(?:\s*[,.:–—-]?\s*(?:something (?:new|different) (?:to try )?)?(?:this week|tomorrow|this weekend)(?: in the district)?)?(?: please)?[?!. ]*$/i.test(
      q,
    )
  )
    return basic("ideas", {
      dateRange: /weekend/i.test(q)
        ? {
            kind: "weekend",
            from: cal.saturday < cal.today ? cal.today : cal.saturday,
            start: cal.saturday,
            end: cal.sunday,
            today: cal.today,
          }
        : eventWeekWindow(q) ||
          (previous.constraints.residentMode === "ideas" &&
          /something (?:different|new)/i.test(q)
            ? previous.dateRange
            : null),
    });
  if (
    /^(?:any |some )?(?:other|different|new) ideas[?!. ]*$/i.test(q) &&
    previous.constraints.residentMode === "ideas"
  )
    return basic("ideas", { dateRange: previous.dateRange });
  const local = q.match(
    /^(?:show me |any |what |which )?(?:local )?(places|parks|libraries|caf[eé]s|restaurants|things to do)(?: are there)? in ([a-z ]+?)[?.!]*$/i,
  );
  if (
    local &&
    places.some((p) => p.town.toLowerCase() === local[2].toLowerCase())
  )
    return basic("town", { area: local[2] });
  if (
    /\b(there|that place|he[pP]worth|museum|castle|ysp|theatre|pontefract|castleford|ossett|horbury|normanton|featherstone|knottingley|hemsworth|south kirkby|leeds|york|wheelchair|dog|£|bus|accessible)\b/i.test(
      q,
    ) ||
    /£|\d\s*(?:am|pm)|after |before /i.test(q)
  )
    return;
  const saturday = /saturday/i.test(q),
    sat = cal.saturday < cal.today ? cal.followingSaturday : cal.saturday;
  const day = saturday
    ? sat
    : /sunday/i.test(q)
      ? cal.sunday
      : /tomorrow/i.test(q)
        ? cal.tomorrow
        : /weekend/i.test(q)
          ? sat > cal.sunday
            ? cal.sunday
            : sat
          : cal.today;
  const dateRange = {
    kind: "day",
    start: day,
    from: day,
    end: day,
    today: cal.today,
  };
  if (
    previous.constraints.residentMode === "pram" &&
    /^(?:what about |how about )?(?:today|tomorrow|saturday|sunday|this weekend)[?.! ]*$/i.test(
      q,
    )
  )
    return basic("pram", { dateRange });
  if (
    /pram|pushchair|buggy/i.test(q) &&
    /walk|stroll/i.test(q) &&
    /caf[eé]|coffee/i.test(q)
  )
    return basic("pram", {
      dateRange: /today|tomorrow|saturday|sunday|weekend/i.test(q)
        ? dateRange
        : null,
    });
  if (
    /kids|children|family/i.test(q) &&
    !/events?|shows?|parking|classes|cinema|club|next week|\d+ (?:jan|feb|dec)/i.test(
      q,
    )
  ) {
    const rain = /rainy day|wet weather/i.test(q),
      cheap = /not too pricey|affordable|low.cost|cheap|budget/i.test(q);
    if (
      rain ||
      (cheap && (saturday || /tomorrow|weekend|this week/i.test(q))) ||
      /free family ideas/i.test(q)
    ) {
      const target = /this week/i.test(q)
        ? eventWeekWindow("this week")!
        : dateRange;
      return basic(rain || /indoor/i.test(q) ? "rain" : "family", {
        topic: "events",
        family: true,
        freeOnly: /free/i.test(q),
        ages: childAges(q, true),
        dateRange: target,
        weekday: saturday ? "saturday" : null,
      });
    }
  }
}
export async function residentAnswer(mode: string, s: ConversationState) {
  const q = s.question,
    today = londonCalendar().today;
  switch (mode) {
    case "town": {
      const kind = /libraries/i.test(q)
        ? /Library/i
        : /parks/i.test(q)
          ? /Park|Playground|Recreation/i
          : /restaurants/i.test(q)
            ? /Restaurant|Pub/i
            : /caf[eé]s/i.test(q)
              ? /Café/i
              : /^(?!Parking|Recycling|Rail)/;
      const found = places
        .filter(
          (p) =>
            p.town.toLowerCase() === s.area?.toLowerCase() &&
            kind.test(p.category) &&
            !closedOn(p.name, today),
        )
        .slice(0, 4);
      if (!found.length)
        return answer(
          "I couldn’t confirm that type of place in " +
            s.area +
            ". Which nearby town would suit you?",
          [],
        );
      return {
        reply:
          "Some starting points in " +
          found[0].town +
          ". Check holiday changes before travelling.\n\n" +
          found
            .map(
              (p) =>
                "[" +
                p.name +
                "](" +
                p.url +
                ")\n" +
                [p.category, p.cost, p.note, p.hours, p.parking, p.booking]
                  .filter(Boolean)
                  .join(". "),
            )
            .join("\n\n"),
        sources: found.map((p) => ({ title: p.name, url: p.url })),
        choices: [],
      };
    }
    case "closed": {
      const source = /castleford museum/i.test(q)
        ? "cm"
        : /pontefract museum/i.test(q)
          ? "10"
          : /wakefield museum/i.test(q)
            ? "7"
            : /hepworth/i.test(q)
              ? "1"
              : /castle|keep caf/i.test(q)
                ? "9"
                : "xmas0";
      const detail = places.find((p) => p.url === urls[source]);
      return answer(
        "Closed on " +
          dateLabel(s.dateRange!.from) +
          ". " +
          (detail?.season || "Check the council holiday schedule.") +
          ". " +
          link("Opening details", source),
        [source],
      );
    }
    case "waste":
      return recycling(q, today);
    case "fixtures":
      return fixture(q, today);
    case "walk":
      return group(false, today);
    case "tots": {
      if (s.area === "Featherstone") return group(true, today);
      if (s.area === "Knottingley")
        return answer(
          "For toddler groups in Knottingley, " +
            link("The Addy at Old Quarry Adventure Playground", "addy") +
            " lists Wild Tots. Register your child first. I couldn’t confirm the next session or cost. Check " +
            link("upcoming sessions", "addyDates") +
            " or ring 01977 670953 before travelling.",
          ["addy", "addyDates"],
        );
      return answer(
        "I couldn’t verify a toddler session in " +
          s.area +
          ". " +
          link("Wakefield Families Together", "groups1") +
          " lists family hubs and their programmes. Check the age range and booking requirements.",
        ["groups1"],
      );
    }
    case "leisure": {
      const activity = [s.constraints.residentLeisureSwim ? "swimming" : "", s.constraints.residentLeisureGym ? "gym class" : ""].filter(Boolean).join(" ");
      return tonight(activity || q, s.dateRange?.from || today);
    }
    case "ideas":
      return freshIdeas(s);
    case "meal": {
      const size = q.match(/(?:for|party of|table of) (\d{1,2}|six)\b/i)?.[1];
      const k = /horbury/i.test(q) ? "hr2" : /ossett/i.test(q) ? "os0" : "tree";
      const p = places.find((p) => p.url === urls[k])!;
      return answer(
        link(p.name, k) +
          (k === "tree"
            ? " is in Whitwood, Castleford" +
              (/normanton/i.test(s.area || "") ? ", outside Normanton" : "") +
              "."
            : " in " + p.town + ".") +
          " " +
          p.booking +
          ". " +
          (k === "hr2" ? "Roasts run from noon to 6pm. " : "") +
          "Reserve a table" +
          (size ? " for " + size : "") +
          " and confirm the Sunday serving time and price. I haven’t checked table availability.",
        [k],
      );
    }
    case "dam-walk": {
      const day = s.dateRange?.from;
      const intro = day ? "For " + dateLabel(day) + ": " : "";
      const path = link("Newmillerdam Country Park", "newmillerdam");
      const cafe = link("The Boathouse Newmillerdam", "newmillerdamCafe");
      const pub = link("The Dam Inn", "newmillerdamPub");
      return answer(
        intro + "Start at " + path + " for the 1.5-mile surfaced lakeside walk. The council lists parking at WF2 6QQ (£1 for up to two hours, £2 up to four hours, charges 8am–6pm). Check longer-stay signs. " +
        "A " + link("visited family review", "newmillerdamWalk") + " describes the lakeside path as suitable for pushchairs and wheelchairs; woodland paths have steps.\n\n" +
        cafe + " is right by the lake. Its usual hours are 9:30am–4pm daily; walk-ins only. The patio is wheelchair accessible, but the indoor room has steps and the café toilet does not fit a wheelchair. " +
        (s.constraints.residentEvening ? "Those usual café hours don't extend into the evening. " : "") +
        "For a pub meal, " + pub + " is near the park entrance and publishes normal food service from noon. Check the venue for holiday hours and current availability before going.",
        ["newmillerdam", "newmillerdamWalk", "newmillerdamCafe", "newmillerdamPub"],
      );
    }
    case "work": {
      const day = s.dateRange?.from;
      const label = day ? dateLabel(day) + ". " : "";
      if (s.area === "Wakefield") {
        const weekday = day ? new Date(day + "T12:00:00Z").getUTCDay() : null;
        const clock = londonTime();
        const vinyl = (weekday === null || (weekday >= 1 && weekday <= 5)) &&
          (!s.constraints.residentNow || (clock >= "09:00" && clock < "15:00"));
        const coffee = (weekday === null || (weekday >= 2 && weekday <= 6)) &&
          (!s.constraints.residentNow || (clock >= "08:00" && clock < "17:00"));
        const picks = [];
        const keys = [];
        if (!s.constraints.residentEvening && vinyl) {
          picks.push(link("Vinyl Café North", "vinyl") + " at Tileyard North is my first pick: the " + link("operator’s own guide", "vinylWork") + " specifically suggests laptop mornings. Normal hours Mon–Fri 9am–3pm; an older listing gives 8am, so check before an early visit.");
          keys.push("vinyl", "vinylWork");
        }
        if (!s.constraints.residentEvening && coffee) {
          picks.push(link("CoffeeWrite", "coffeewrite") + " on Marygate is a city-centre independent. A " + link("visitor review", "coffeewriteReview") + " reports plug sockets and working there. Usual hours Tue–Sat 8am–5pm; a flat white is listed at £3.20.");
          keys.push("coffeewrite", "coffeewriteReview");
        }
        return answer(label + (picks.length
          ? picks.join("\n\n") + "\n\nWi-Fi and available power sockets or desks aren’t confirmed. Check the café’s current laptop policy and holiday opening before travelling."
          : "Neither of my checked work-friendly café options fits those usual opening hours. I couldn’t verify an alternative with suitable laptop facilities for that time. Would a weekday daytime visit work?"),
          keys.length ? keys : ["vinyl", "coffeewrite"]);
      }
      if (s.area !== "Pontefract")
        return answer(label + "I couldn’t verify a café with suitable laptop facilities in " + s.area + ". I can check Wakefield or Pontefract if either would suit you.", []);
      if (day || s.constraints.residentEvening)
        return answer(label + "The Broken Bridge in Pontefract offers free Wi-Fi and coffee; check its current opening hours with the operator. Laptop use guidance applies, and I can’t confirm available desks or sockets.", ["broken", "wifi", "laptops"]);
      return answer(
        "For coffee with a laptop in Pontefract, " +
          link("The Broken Bridge", "broken") +
          " on Horsefair is a pub with " +
          link("free Wi-Fi", "wifi") +
          " and " +
          link("coffee on the menu", "bridgeMenu") +
          ". The operator’s " +
          link("guidance on laptops", "laptops") +
          " asks customers to keep noise down. Use headphones. I can’t confirm power sockets or a guaranteed desk.\n\nFor an independent café, " +
          link("Cromwells", "crom") +
          " serves food from 8am Monday to Saturday. I couldn’t verify laptop use there. Ring 01977 702702 first.",
        ["broken", "wifi", "bridgeMenu", "laptops", "crom"],
      );
    }
    case "pram": {
      const day = s.dateRange?.from,
        hours = day && parkCafe(day);
      if (
        day &&
        (!hours ||
          hours === "closed" ||
          (day === today &&
            hours.startsWith("8:30") &&
            londonTime() >= "14:30"))
      )
        return answer(
          "For " +
            dateLabel(day) +
            ", " +
            (hours === "closed"
              ? "the park cafés are closed."
              : hours
                ? "the café has finished serving."
                : "I couldn’t confirm café opening for that date.") +
            " Would a different morning work?",
          hours ? ["xmas0"] : ["story"],
        );
      return answer(
        (day ? dateLabel(day) + ". " : "") +
          "At " +
          link("Pugneys Country Park", "29") +
          ", follow the circular " +
          link("Blown Away lake trail", "story") +
          ". The council lists the route as accessible by buggy and wheelchair. Finish back at the Boat House café. Parking is £1 for two hours or £2 for four. " +
          (day
            ? "The café opens " +
              hours +
              ". " +
              link("Holiday timetable", "xmas0")
            : "Usual café hours are 9am to 4pm, with holiday changes. Which day are you going?"),
        day ? ["29", "story", "xmas0"] : ["29", "story"],
      );
    }
    default: {
      const span = s.dateRange!,
        day =
          span.from === today && londonTime() >= "16:00" && span.end > today
            ? londonCalendar().tomorrow
            : span.from;
      if (day === today && londonTime() >= "16:00")
        return answer(
          "It’s late for a daytime visit. For a free activity at home, make a treasure map and take turns hiding clues. Would tomorrow morning work for a trip out?",
          [],
        );
      return datedFamily(day, mode === "rain", s.freeOnly);
    }
  }
}
