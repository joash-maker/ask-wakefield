import {closedOn,datedFamily} from "./residentCalendar.ts";
import {freshIdeas} from "./residents.ts";
import { galleryInfo, hepworthVisit } from "./visitIdeas.ts";
import { districtCafeTown } from "./namedMenu.ts";
import { pontefractCoffeeEvidence } from "./reviewedCoffee.ts";
import { foodCentreForBranch, foodCentres } from "./foodLocation.ts";
import type { VerifiedPayload, CanonicalRecord, ConversationState } from "./types.ts";
import { dateLabel, formatWeekCards } from "../event-week-window.js";
import { londonCalendar } from "../event-request-policy.js";
import { timesForCard, cleanSessionTimes } from "../event-session-times.js";
import {
  programmeConversation,
  parkingConversation,
} from "../event-conversation-voice.js";
import { renderFoodOption, sourceKey } from "../outing-food.js";
import { clockLabel } from "../outing-places.js";
const link = (r: CanonicalRecord) =>
  r.sourceUrl ? `[${r.title}](${r.sourceUrl})` : r.title;
import { placeReasons } from "./entityIdentity.ts";
const mapAction = (name: string, address: string | null | undefined, postcode?: string | null) => {
  // A destination must include a reviewed address, never a fuzzy name alone.
  const code = postcode?.replace(/\s/g, "");
  if (!address || !code) return "";
  const withCode = address.replace(/\s/g, "").toUpperCase().includes(code.toUpperCase())
    ? address
    : address + ", " + code.replace(/(.{3})$/, " $1");
  return `[Show on map](https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + ", " + withCode).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16))})`;
};
const cafeReason = (r: CanonicalRecord) => {
  if (r.fields.centreReason) return r.fields.centreReason;
  const bothDrinks = r.services?.includes("hot_chocolate") && r.services?.includes("coffee");
  if (bothDrinks) return "Serves hot chocolate and coffee.";
  const reviewed = r.providerIds?.map(id => placeReasons[id]).find(Boolean);
  if (reviewed) return reviewed.source ? `${reviewed.text} [Venue guide](${reviewed.source})` : reviewed.text;
  const menus = [
    r.services?.includes("hot_chocolate") && "hot chocolate",
    r.fields.servesLunch === true && "lunch",
    r.fields.servesDinner === true && "dinner",
    r.fields.servesDessert === true && "dessert",
  ].filter(Boolean);
  return menus.length
    ? `${r.services?.includes("coffee") ? "Coffee plus " : "The branch lists "}${new Intl.ListFormat("en-GB").format(menus as string[])}.`
    : "";
};
const minute = (v: any) =>
  typeof v === "number"
    ? v
    : typeof v === "string" && /^\d{1,2}:\d{2}$/.test(v)
      ? +v.split(":")[0] * 60 + +v.split(":")[1]
      : NaN;
function clean(text: string) {
  return text
    .replace(
      /These are indoor ideas rather than confirmed sessions for your visit\.\s*/gi,
      "",
    )
    .replace(/These listings come from collected source pages[^\n]*/gi, "")
    .replace(/This is a partial district calendar\.?/gi, "")
    .replace(
      /a named coffee-shop record in the local directory/gi,
      "a coffee shop",
    )
    .replace(/local directory/gi, "local listings")
    .replace(/confirmed sessions/gi, "dated activities")
    .replace(/collected source pages/gi, "event pages")
    .replace(/partial district calendar/gi, "shortlist")
    .replace(/Here are some more checked listings/gi, "Some more options")
    .replace(/Here are some checked listings/gi, "A few options")
    .replace(/—/g, ",")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function guidanceText(r: CanonicalRecord) {
  const allowed = new Set(
    ((r.evidence.sourceList as any[]) || []).map((s) => s.url),
  );
  return String(r.fields.content || "").replace(
    /\[([^\]]+)\]\((https?:[^)]+)\)/g,
    (_, label, url) => (allowed.has(url) ? `[${label}](${url})` : label),
  );
}
// The same line twice looks like a mistake. Two branches get their street
// added, and a second listing for the same address is dropped.
function distinctSources(sources: any[], records: CanonicalRecord[]) {
  const unique = [
    ...new Map(
      sources.filter((s) => s.url).map((s) => [sourceKey(s.url), s]),
    ).values(),
  ];
  const street = (s: any) =>
    records
      .find((r) => r.sourceUrl && sourceKey(r.sourceUrl) === sourceKey(s.url))
      ?.address?.split(",")[0]
      ?.trim() || "";
  const seen = new Set<string>();
  return unique.flatMap((s) => {
    if (unique.filter((o) => o.title === s.title).length < 2) return [s];
    const at = street(s),
      key = s.title + "|" + at;
    if (seen.has(key)) return [];
    seen.add(key);
    return [at ? { ...s, title: `${s.title} (${at})` } : s];
  });
}
function familyPlaceGuide(state: ConversationState) {
      if(state.dateRange && closedOn("Wakefield Museum",state.dateRange.from)) return datedFamily(state.dateRange.from,false,true);
      const museumUrl = "https://museumsandcastles.wakefield.gov.uk/visit/wakefield-museum/for-families/";
      const parkUrl = "https://www.wakefield.gov.uk/parks-countryside-and-outdoor-spaces/parks/thornes-park";
      const who = state.ages.length ? " for ages " + new Intl.ListFormat("en-GB").format(state.ages.map(String)) : "";
      const reply = "**Free places to try" + who + "** (not scheduled events)\n" +
        `**Wakefield Museum:** indoor trails and hands-on displays. [Visiting with children](${museumUrl})\n` +
        (!state.area ? `**Thornes Park:** a playground with equipment for younger and older children. [Play area details](${parkUrl})\n` : "") +
        "\nCheck the venue information before you set off. I haven’t confirmed opening for a particular time.";
      const sources = [{title:"Wakefield Museum: visiting with children",url:museumUrl}];
      if (!state.area) sources.push({title:"Thornes Park: Wakefield Council",url:parkUrl});
      return {reply,sources};
}

export function renderResponse(payload: VerifiedPayload) {
  const { retrieval, state } = payload,
    ctx = retrieval.context || {};
  const { records } = payload;
  let reply = "",
    question = "";
  const mode = retrieval.mode;
  const priceAsked = /\b(?:prices?|costs?|how much)\b/i.test(state.question);
  const parking = mode === "event-parking" || mode === "event-parking-food";
  const sourceRecords = records;
  const sources = sourceRecords.flatMap((r) =>
    r.entityType === "guidance"
      ? (r.evidence.sourceList as any[]) || []
      : r.sourceUrl
        ? [
            {
              title:
                r.sourceTitle ||
                r.title +
                  ((r.entityType === "place" && !r.fields.reviewed) ||
                  r.fields.sourceKind === "branch-listing"
                    ? " - branch listing"
                    : r.fields.reviewed && !r.evidence.factSourceUrl
                      ? " - reviewed business announcement"
                      : r.entityType === "place"
                        ? " - venue listing"
                        : " - official event page"),
              url: r.sourceUrl,
            },
            ...(r.evidence.factSourceUrl
              ? [
                  {
                    title:
                      r.title +
                      (r.fields.reviewed
                        ? " - reviewed business announcement"
                        : " - branch listing"),
                    url: r.evidence.factSourceUrl,
                  },
                ]
              : []),
            ...(r.evidence.menuSourceUrl
              ? [
                  {
                    title: r.title + " - published drink menu",
                    url: r.evidence.menuSourceUrl,
                  },
                ]
              : []),
          ]
        : [],
  );
  if (mode === "ack") {
    reply = /thanks|thank you|cheers/i.test(state.question)
      ? "You’re welcome."
      : "Sounds good.";
    question = state.constraints.outing
      ? "Would you like help with another part of your outing?"
      : "Anything else you’d like to know?";
  } else if (mode === "station-choice") {
    reply = "Do you mean Wakefield Westgate or Wakefield Kirkgate?";
  } else if (mode === "event-choice") {
    const venue = state.question.match(
      /\b(?:for|near|at|by) (the (?:cathedral|hepworth|theatre|museum|art house|library|station|trinity walk|ridings))\b/i,
    )?.[1];
    reply =
      (venue
        ? `I haven’t checked parking for ${venue.toLowerCase()} yet. If you’re going to an event, tell me which one and I’ll look at its parking advice. `
        : "") + "Which event are you heading to?";
  } else if (mode === "destination") {
    reply = "Where are you heading?";
  } else if (mode === "no-prior-list") {
    reply =
      "I no longer have the verified event list from that chat. Please ask for the events again so I can filter the right list.";
    question = "What dates would you like me to check?";
  } else if (mode === "half-term") {
    reply =
      "Which dates would you like to plan for? School half-term dates vary. Tell me the dates and the children’s ages so I can check local events.";
  } else if (mode === "guidance" && records[0]) {
    reply = guidanceText(records[0]);
    question = (retrieval.provenance.startsWith("district-") || retrieval.provenance === "trusted-navigation-v1" || retrieval.provenance === "faith-signposts-v1") ? "" : "Would you like help with the next step?";
  } else if (mode === "event-list") {
    reply = state.dateRange
      ? formatWeekCards(
          records.map((r) => ({ ...r.fields, ...r })),
          state.weekday
            ? {
                ...state.dateRange,
                kind: "day",
                start: dayInRange(state),
                end: dayInRange(state),
                from: dayInRange(state),
              }
            : state.dateRange,
          {
            musicOnly: state.includeCategories.includes("music"),
            carols: state.includeCategories.includes("carols"),
            cityCards: (state.area === "Wakefield city centre" || ctx.datedDistrictCards) && !!(state.weekday || state.dateRange.kind === "day"),
            showPrice: priceAsked || (state.family && state.freeOnly),
            showFamilyAge: state.family,
            priceLabel: (r: any) => r.priceStatus === "free" ? "Free" : r.priceRaw || "Price not confirmed",
            limit: /\b(?:two|2) (?:options|ideas|suggestions|events)\b/i.test(state.question) ? 2 : null,
            brief:
              !(ctx.scopedVenue && state.dateRange.kind === "seasonal") &&
              !state.includeCategories.includes("carols") &&
              state.operation !== "more" &&
              !/\b(?:show all|full list|whole list|the rest|everything)\b/i.test(
                state.question,
              ),
          },
        )
      : "What day would you like to go?";
    const serviceLabel = state.includeCategories.includes("christingle") ? "Christingle services"
      : state.includeCategories.includes("midnight-mass") ? "Midnight Mass or Midnight Communion services" : null;
    if (serviceLabel) {
      const place = ctx.scopedVenue?.name || state.area;
      if (records.length) {
        reply = "Here are the " + serviceLabel + " I found in parish listings.\n\n" + reply;
      }
      else {
        const period=state.dateRange;
        const dates=period ? " for " + (period.start===period.end ? dateLabel(period.start) : dateLabel(period.from)+" to "+dateLabel(period.end)) : "";
        reply = "I couldn’t verify any " + serviceLabel + (place ? " in " + place : " in the Wakefield district") + dates +
          " in the listings I checked. [A Church Near You](https://www.achurchnearyou.com/) is a good place to check for parish updates.";
      }
    }
    if (state.includeCategories.includes("carols")) {
      if (!records.length) {
        const period=state.dateRange;
        const dates=period ? " for " + (state.weekday ? dateLabel(dayInRange(state)) : period.start===period.end ? dateLabel(period.start) : dateLabel(period.from)+" to "+dateLabel(period.end)) : "";
        reply="I couldn’t verify any matching carol services or concerts"+(state.area?" in "+state.area:"")+dates+" in the listings I checked.";
        if(ctx.carolProgramme) reply+=" [Wakefield Cathedral’s events programme]("+ctx.carolProgramme+") is a good place to check for updates.";
      } else reply="Here are the carol services and concerts I could verify.\n\n"+reply;
    }
    if (!records.length && (state.weekday || ctx.nextMatch) && !state.includeCategories.includes("carols") && !serviceLabel)
      reply = `I couldn’t find any ${state.includeCategories.includes("music") ? "music " : ""}events on ${state.dateRange ? dateLabel(state.weekday ? dayInRange(state) : state.dateRange.start) : state.weekday}${state.timeWindow ? " in the " + state.timeWindow.label : ""} in the listings I checked.`;
    if (state.area === "Wakefield city centre") {
      const day = state.weekday ? dateLabel(dayInRange(state)) : null;
      // One heading: fold the city into the date line when the list has one.
      reply =
        day && reply.startsWith("For " + day + ":")
          ? "For Wakefield city on " + reply.slice(4)
          : (day
              ? "For Wakefield city on " + day + ":"
              : "Here’s what I found in Wakefield city centre.") +
            "\n\n" +
            reply;
    }
    if (state.freeOnly && !state.constraints.lowCostPreference) reply = "Confirmed free entries only.\n\n" + reply;
    if (records.length && /what time|when.*start/i.test(state.question))
      reply = records
        .map(
          (r) =>
            r.title +
            " starts at " +
            (timesForCard({ ...r, dates: r.dates }).start ||
              "an unverified time") +
            (r.fields.performanceStart
              ? ", performance at " + r.fields.performanceStart
              : "") +
            (timesForCard({ ...r, dates: r.dates }).end
              ? " (" +
                timesForCard({ ...r, dates: r.dates }).start +
                "–" +
                timesForCard({ ...r, dates: r.dates }).end +
                ")"
              : "") +
            (r.sourceUrl ? " [Event details](" + r.sourceUrl + ")" : ""),
        )
        .join("\n\n");
    if (ctx.otherArea)
      reply = `I couldn’t find a listing that names ${ctx.otherArea}, so here’s what’s on across the district.\n\n` + reply;
    if (ctx.unsupported)
      reply =
        "I cannot verify that extra requirement from the event pages. I’ve kept your original dates and requirements.";
    if (!records.length && state.family) {
      const date = state.dateRange;
      const when = date ? state.weekday ? " for " + dateLabel(dayInRange(state))
        : date.start === date.end ? " for " + dateLabel(date.start)
        : " from " + dateLabel(date.from || date.start) + " to " + dateLabel(date.end) : "";
      reply = (state.freeOnly ? "I couldn’t verify any free " + (ctx.setting ? ctx.setting + " " : "") + "events suitable for children" : "I could not confirm children’s suitability for any " + (ctx.setting ? ctx.setting + " " : "") + "event") +
        when +
        (state.timeWindow ? " in the " + state.timeWindow.label : "") +
        (state.area ? " in " + state.area : "") + " from the listings I checked." +
        (ctx.familySourceUnavailable ? " Some event pages could not be read." : "");
    }
    if (state.family && state.ages.length && records.some(r =>
        r.fields.minAge == null && r.fields.maxAge == null))
      reply += "\n\nThese are advertised for families. I haven’t confirmed a specific age range for every event.";
    if (ctx.live && state.dateRange) {
      const when = dateLabel(
        state.weekday ? dayInRange(state) : state.dateRange.start,
      );
      if (!records.length)
        reply = `I haven’t found a live performance listed for ${when} in the listings I checked.`;
      else reply = "Here are the live performances I found.\n\n" + reply;
    }
    if (ctx.activity && !ctx.unsupported && state.dateRange) {
      const range = state.dateRange;
      const date = state.weekday ? dayInRange(state) : range.start === range.end ? range.start : null;
      const when = date ? dateLabel(date) : dateLabel(range.from) + " to " + dateLabel(range.end);
      if (!records.length) {
        reply = `I couldn’t verify any ${ctx.activity} sessions ${state.area ? "in " + state.area : "in the Wakefield district"} for ${when}.`;
        const later = ctx.laterActivity;
        if (later?.record.sourceUrl) {
          const {record:r,session:t}=later;
          reply += `\n\nNext confirmed date I found: [${r.title}](${r.sourceUrl}) at ${r.venue}, ${dateLabel(t.date)}, ${t.start}${t.end ? "–" + t.end : ""}. ${r.fields.activityNote || ""}`;
          sources.push({title:r.title+" - organiser",url:r.sourceUrl});
        }
      } else if (records.some(r=>r.fields.activityNote)) {
        reply += "\n\n" + [...new Set(records.map(r=>r.fields.activityNote).filter(Boolean))].join(" ");
      }
    }
    const running = ctx.unsupported ? [] : (ctx.alsoRunning || []).filter((item:any)=>!closedOn([item.venue,item.title,item.url?.replaceAll("-"," ")].join(" "),state.dateRange?.from||""));
    if (running.length && !state.family) {
      const block =
        "\n\nAlso running at the moment\nI haven’t confirmed today’s opening for these, so check before you go.\n\n" +
        running
          .map(
            (e: any) =>
              `${(state.area === "Wakefield city centre" || ctx.datedDistrictCards) ? "**" + e.title + "**" : e.title}\n${e.venue ? e.venue + " · " : ""}until ${dateLabel(e.endDate)}\n[Event details](${e.url})`,
          )
          .join("\n\n");
      const note = "\n\nThis is a shortlist";
      reply = reply.includes(note)
        ? reply.replace(note, () => block + note)
        : reply + block;
      if ((state.dateRange?.start || "") !== londonCalendar().today)
        reply = reply.replace("today’s opening", "that day’s opening");
      for (const e of running)
        sources.push({ title: e.title + " - official event page", url: e.url });
    }
    for (const m of ctx.unsupported ? [] : ctx.liveMusicToo || []) {
      reply += `\n\n[${m.title}](${m.url}) advertises live music${m.start && m.end ? " and is listed " + m.start + "–" + m.end : ""} that day. I haven’t confirmed which acts play or when.`;
      sources.push({ title: m.title + " - official event page", url: m.url });
    }
    if (!records.length && !running.length && !ctx.scopedVenue && !ctx.unsupported && !ctx.activity &&
        !state.family && !state.area && !state.freeOnly && !state.paidOnly && !state.timeWindow &&
        !state.restrictions.length && !state.includeCategories.length && !state.excludeCategories.length &&
        !state.constraints.eventSetting && /^what(?:['’]s| is) on(?: in (?:the )?wakefield(?: district)?)? (?:today|tomorrow|this weekend|this week|next week)[?.! ]*$/i.test(state.question)) {
      const guide = freshIdeas(state);
      reply += "\n\n"+guide.reply;
      sources.push(...guide.sources);
    }
    if (ctx.nextMatch && !ctx.activity && !ctx.unsupported && !state.family)
      reply += `\n\nThere is a match on ${dateLabel(ctx.nextMatch)}. Ask me about that day to see it.`;
    const visitIdeas = !records.length && !ctx.unsupported && ctx.familyVisitIdeas;
    if (visitIdeas) {
      const guide = familyPlaceGuide(state);
      reply += "\n\n" + guide.reply;
      sources.push(...guide.sources);
    }
    if (state.family && state.freeOnly && state.constraints.lowCostPreference)
      reply += (records.length || visitIdeas)
        ? "\n\nI’ve kept this to options I could check were free."
        : "\n\nI haven’t assumed a price limit for paid activities.";
    question = visitIdeas || (state.family && state.freeOnly && state.constraints.lowCostPreference) ? "" :
      state.weekday || state.timeWindow || ctx.datedDistrictCards
        ? records.length
          ? "Would you like a closer look at one of these events?"
          : "Would you like to try another date or type of activity?"
        : "Is there a particular day or type of event you’re after?";
    if (ctx.scopedVenue && !ctx.unsupported) {
      const {name,url}=ctx.scopedVenue;
      const day=state.weekday ? dayInRange(state) : state.dateRange?.kind==="day" ? state.dateRange.start : null;
      const when=day ? " on "+dateLabel(day) : " in that date range";
      reply=records.length || running.length
        ? "**"+name+"**\n\n"+reply
        : "I couldn’t verify any matching listings at "+name+when+".";
      reply+="\n\n[Official venue listings]("+url+")";
      sources.push({title:name+" official listings",url});
      if (state.constraints.venueScope === "hepworth" && state.dateRange) {
        if (ctx.gallerySnapshot) reply+="\n\nI couldn’t refresh the gallery’s site just now. My last check of its exhibition listings was 30 December 2026.";
        reply+="\n\n"+galleryInfo(state.dateRange.from,state.dateRange.end)+" [Gallery hours, tickets and parking]("+hepworthVisit.url+")";
        sources.push(hepworthVisit);
      }
      question=records.length || running.length ? "" : "Would you like to see what’s on across the district?";
    }
  } else if (mode === "family-places") {
    const guide = familyPlaceGuide(state);
    reply = guide.reply;
    sources.push(...guide.sources);
    question = "Which day are you thinking of going?";
  } else if (mode === "event-closed") {
    const r = records[0],
      session = ctx.nextStart
        ? ", " + ctx.nextStart + (ctx.nextEnd ? "–" + ctx.nextEnd : "")
        : "";
    reply = ctx.sessionUnavailable
      ? `I can’t confirm that showing of ${r.title} is still available.`
      : ctx.finished
      ? `${r.title} has finished for today.`
      : `${r.title} isn’t listed as open on ${dateLabel(ctx.askedDate)}.`;
    reply += ctx.sessionUnavailable ? " Check the theatre’s page for other showings." : ctx.nextDate
      ? ` The next listed opening is ${dateLabel(ctx.nextDate)}${session}.`
      : " I couldn’t find a later opening date on its event page.";
    if (r.sourceUrl) reply += `\n\n[Event details](${r.sourceUrl})`;
    question = ctx.nextDate
      ? `Would you like parking and coffee ideas for ${dateLabel(ctx.nextDate)}?`
      : "Would you like another idea for that day?";
  } else if (mode === "event-still-on") {
    const r = records.find((r) => r.entityType === "event")!,
      date = r.dates![0],
      time = timesForCard(r),
      clock = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date()),
      isToday = date === londonCalendar().today,
      hours = time.start
        ? `, ${time.start}${time.end ? "–" + time.end : ""}`
        : "";
    reply =
      isToday && time.end && clock >= time.end
        ? `${r.title} was listed until ${time.end} today, so it has finished.`
        : `Yes, ${r.title} is listed for ${isToday ? "today, " : ""}${dateLabel(date)}${hours}.`;
    reply += " I can’t confirm last-minute changes, so check the event page before you set off.";
    if (r.sourceUrl) reply += `\n\n[Event details](${r.sourceUrl})`;
    question = "Would you like help with parking or coffee?";
  } else if (/^event-(?:detail|time|parking|parking-food|plan)$/.test(mode)) {
    const r = records.find((r) => r.entityType === "event");
    if (!r) {
      const failed = ctx.failedEvent;
      reply = failed
        ? `I couldn’t load the event page for ${failed.name} just now, so I can’t confirm whether it’s open. Please ask me again in a moment.`
        : "I couldn’t refresh that event’s details just now.";
      if (failed?.url) {
        reply += `\n\n[Event details](${failed.url})`;
        sources.push({ title: "Event details", url: failed.url });
      }
    } else {
      const fields = r.fields,
        sections = fields.sections || {
          programme: [],
          parking: [],
          parkingLinks: [],
        },
        dates = r.dates?.length
          ? r.dates
          : r.occurrenceDates?.length
            ? r.occurrenceDates
            : [r.startDate].filter(Boolean),
        // A long run lists what is coming up, not every date it has had.
        upcoming = dates.filter((d: any) => d >= londonCalendar().today),
        dateText =
          dates.length > 4 && upcoming.length
            ? upcoming.slice(0, 4).map(dateLabel).join(", ") +
              (upcoming.length > 4 ? " and later listed dates" : "")
            : dates.map(dateLabel).join(" and "),
        time = timesForCard({ ...r, dates });
      if (mode === "event-parking" || mode === "event-parking-food")
        reply = sections.parking?.length
          ? parkingConversation(r.title, sections.parking, sections.hoursPublished === true)
          : `I still have ${r.title}${r.venue ? " at " + r.venue : ""}, but I couldn’t confirm a suitable car park from its event page.`;
      else if (mode === "event-time") {
        const sessions = cleanSessionTimes(r.sessionTimes).filter((s) =>
          dates.includes(s.date),
        );
        reply = time.end && /\b(?:close|closes|closing|finish|finishes|end|ends|shut|shuts)\b/i.test(state.question)
          ? `${r.title} is listed until ${time.end}${dateText ? " on " + dateText : ""}.${time.start ? " It opens at " + time.start + "." : ""}`
          : time.start
          ? `${r.title} starts at ${time.start}${dateText ? " on " + dateText : ""}${r.venue ? ", at " + r.venue : ""}.${time.end ? " It runs until " + time.end + "." : ""}`
          : sessions.length
            ? `${r.title}:\n` +
              sessions
                .map((s) => `${dateLabel(s.date)}: ${s.start}–${s.end}`)
                .join("\n")
            : `I couldn’t confirm the start time for ${r.title}.`;
        if (fields.performanceStart && fields.performanceStart !== time.start)
          reply += ` The performance starts at ${fields.performanceStart}.`;
      } else {
        reply = `${r.title} runs on ${dateText || "the published dates"}${time.start ? ", " + time.start + (time.end ? "–" + time.end : "") : ""}${r.venue ? ", at " + r.venue : ""}.${r.priceStatus === "free" ? " Free entry." : ""}`;
        const askedPrice =
          /\bhow much (?:is|does) (?:it|that|this|entry|admission)\b|\bis (?:it|entry|admission) free\b|\bdo (?:we|i|you) (?:need|have) to pay\b/i.test(
            state.question,
          );
        if (askedPrice && r.priceStatus === "free")
          reply = `${r.title} is listed as free to enter.`;
        else if (/how much|price|cost|\bfree\b|\bpay\b|ticket/i.test(state.question) && r.priceStatus !== "free")
          reply =
            (r.priceStatus === "paid" && r.priceRaw
              ? `The listed price is ${r.priceRaw}.`
              : "I couldn’t confirm the entry price on its event page, so check there before you go.") +
            "\n\n" + reply;
        if (sections.programme?.length && !askedPrice)
          reply +=
            "\n\n" +
            programmeConversation(sections.programme, {
              from:
                state.dateRange?.today || new Date().toISOString().slice(0, 10),
              year: r.endDate?.slice(0, 4),
            });
        const suggestions =
          mode === "event-plan"
            ? []
            : records.filter((p) => ctx.suggestionIds?.includes(p.id));
        if (suggestions[0]) {
          const p = suggestions[0];
          reply +=
            "\n\n" +
            (ctx.outing?.party?.children
              ? "If you fancy a break with the kids, "
              : Number(time.start?.slice(0, 2)) >= 17
              ? "If you fancy making an evening of it, "
              : "If you’d like a drink while you’re there, ") +
            renderFoodOption(
              {
                // Hours sit on the record itself for a freshly checked stop.
                ...(p as any),
                ...p.fields,
                name: p.title,
                sourceUrl: p.sourceUrl,
              },
              { needs: ["coffee", "snack"] },
            );
        }
      }
      if (mode === "event-parking-food") {
        const food = ctx.foodContext || {};
        const plan = food.plan || { needs: /hot chocolate/i.test(state.question) ? ["hot_chocolate"] : ["coffee"] };
        const picks = records.filter(p => p.entityType === "place" && p.fields.disposition === "suitable");
        const onNow = fields.sections?.programme?.find((t: string) =>
          /\b(?:street food|food|drinks?|coffee|hot chocolate)\b/i.test(t),
        );
        reply =
          "If you’re heading to " + r.title + ", here’s how I’d plan the visit." +
          (time.start && time.end && dates.length === 1
            ? " It’s listed for " + time.start + "–" + time.end + " on " + dateText + "."
            : "") +
          "\n\nParking\n" + reply;
        reply += "\n\nCoffee and hot drinks\n" + (picks.length
          ? picks.map(p => renderFoodOption({ ...p.fields, name: p.title, sourceUrl: p.sourceUrl }, plan)).join("\n\n")
          : "I haven’t confirmed a suitable drink stop for your visit yet.") +
          (onNow ? "\n\nAt the event: " + onNow : "");
        if (food.chocolateUnknown && picks.length)
          reply += "\n\nCoffee is listed, but I haven’t confirmed hot chocolate on the current menus.";
        if (picks.some(p => p.fields.sourceKind === "branch-listing"))
          reply += "\n\nListed branch hours do not guarantee drink service right up to closing.";
      }
      if (mode === "event-plan") {
        if (sections.parking?.length)
          reply += "\n\n" + parkingConversation(r.title, sections.parking, sections.hoursPublished === true);
        const phases = ctx.phaseIds || [];
        reply +=
          "\n\n" +
          phases
            .map((ids: string[], i: number) => {
              const picks = records.filter((p) => ids.includes(p.id));
              return (
                (i === 0
                  ? "Before the event (around " +
                    clockLabel(ctx.phaseTimes[0]) +
                    ")"
                  : "After " + clockLabel(ctx.phaseTimes[1])) +
                ":\n" +
                (i === 1 ? "At " + clockLabel(ctx.phaseTimes[1]) + ", " : "") +
                (picks.length
                  ? picks
                      .map((p) =>
                        renderFoodOption(
                          {
                            ...p.fields,
                            name: p.title,
                            sourceUrl: p.sourceUrl,
                          },
                          { needs: i === 0 ? ["dinner"] : ["coffee"] },
                        ),
                      )
                      .join("\n")
                  : "I couldn’t verify a suitable stop for that time.")
              );
            })
            .join("\n\n");
        if (phases.some((ids: string[]) => ids.length))
          reply +=
            "\n\nKitchen or food-counter closing times aren’t confirmed for every option. Drink-counter service until closing isn’t confirmed.";
      }
      if (!parking && state.family && !r.familyVerified)
        reply =
          "I couldn’t confirm children’s suitability for " +
          r.title +
          ".\n\n" +
          reply;
      if (!parking && state.family && r.familyVerified)
        reply =
          "Yes. " + r.title + " is listed as family-friendly.\n\n" + reply;
      if (fields.refreshFailed)
        reply +=
          "\n\nThese details were checked earlier in this chat. I couldn’t refresh the page just now.";
      if ((mode === "event-parking" || mode === "event-parking-food") && sections.parkingLinks?.length) {
        for (const p of sections.parkingLinks)
          reply += `\n[${p.title}](${p.url})`;
        sources.push(...sections.parkingLinks);
      }
      if (r.sourceUrl) reply += `\n\n[Event details](${r.sourceUrl})`;
    }
    question =
      mode === "event-parking-food" || !records.some((r) => r.entityType === "event") ? "" : mode === "event-parking"
        ? "Are you planning another stop nearby?"
        : "Would you like help with parking or booking?";
  } else if (mode === "place-parking" && records[0]) {
    const r = records[0], p = ctx.parking;
    if (p) {
      reply = `For ${r.title} on Wood Street, try **${p.title}** (${p.address}). Check charges and opening hours before you go. I can’t see live spaces.\n\n[Council parking details](${p.source}) · ${mapAction(p.title, p.address, "WF1 2QN")}`;
      sources.push({title:"Merchant Gate car park - Wakefield Council", url:p.source});
    } else {
      reply = `I haven’t verified a car park near ${r.title}${r.address ? " at " + r.address : ""}.`;
      const map = mapAction(r.title, r.address, r.postcode);
      if (map) reply += "\n\n" + map;
    }
  } else if (mode === "place-detail" || mode === "place-hours") {
    const r = records[0];
    if (r) {
      const code = r.postcode?.replace(/(.{3})$/, " $1");
      reply = `**${r.title}** is at ${r.address || "the linked address"}${code ? ", " + code : ""}.`;
      if (mode === "place-detail" && cafeReason(r)) reply += "\n" + cafeReason(r);
      if (mode === "place-hours") {
        const day =
          r.fields.day ||
          new Intl.DateTimeFormat("en-GB", {
            weekday: "long",
            timeZone: "Europe/London",
          }).format(new Date());
        const hours =
          typeof r.openingHours === "string"
            ? r.openingHours.match(
                new RegExp(
                  "\\b" +
                    day +
                    "\\s*:\\s*([^]*?)(?=\\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\\s*:|$)",
                  "i",
                ),
              )?.[1]
            : null;
        reply +=
          "\n\n" +
          (hours
            ? `${day}: ${hours.trim()}. These are listed branch hours, so counter service may finish earlier.`
            : "I couldn’t refresh its published hours for your visit.");
      }
      const evidenceLink = mode === "place-hours" ? ctx.detailsUrl || r.sourceUrl : r.sourceUrl;
      const links = [
        evidenceLink && `[${mode === "place-hours" && r.openingHours ? "Published hours" : "Venue details"}](${evidenceLink})`,
        mapAction(r.title, r.address, r.postcode),
      ].filter(Boolean);
      if (links.length) reply += "\n\n" + links.join(" · ");
    } else reply = "Which place did you have in mind?";
    question = mode === "place-hours" ? "" : "What day are you thinking of going?";
  } else if (mode === "strict-hot-chocolate" && records[0]) {
    const r = records[0];
    reply = `${r.title} at Trinity Walk is listed open at ${clockLabel(r.fields.minute)} on ${dateLabel(ctx.date)}. The branch lists ${clockLabel(r.fields.opens)} to ${clockLabel(r.fields.closes)}, and the published menu lists hot chocolate. I can’t confirm stock or any last-minute change to hours.` +
      `\n\n[Branch opening hours](${r.sourceUrl}) · [Hot chocolate menu](${r.fields.menuSourceUrl})`;
  } else if (mode === "place-list") {
    const streets = Array.isArray(ctx.coffeeStreets) ? ctx.coffeeStreets : [];
    const centres = foodCentres(ctx.scopedCentres);
    const scope = centres.length ? centres.join(" and ") :
      streets.length ? streets.join(" and ") : state.area || "the Wakefield district";
    const relation = streets.length ? "on" : / station$/i.test(scope) ? "near" : "in";
    const time = ctx.placeTime;
    const diningLabel = ctx.nowDining === "sit-down" ? "sit-down restaurants" : ctx.nowDining === "takeaway" ? "takeaway options" : "";
    const timeDay = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][time?.day];
    const requestedClock = Number.isInteger(time?.hour) && timeDay
      ? `${clockLabel(time.hour * 60 + (time.minute || 0))} on ${timeDay}`
      : "";
    const timeNote = requestedClock && (time.mode === "after" ? `, with hours extending past ${requestedClock}` : `, listed open at ${requestedClock}`);
    const top = ctx.pontefractShortlist && state.operation!=="more" && records.find(pontefractCoffeeEvidence);
    const renderCafe = (r: CanonicalRecord) => {
      const reviewed = ctx.pontefractShortlist ? pontefractCoffeeEvidence(r) : null;
      if (reviewed) sources.push({title:r.title+" venue information",url:reviewed.url});
      return [
        `**${r.id===top?.id ? "I’d start with " : ""}${r.title}**${r.address ? "\n" + r.address : ""}`,
        reviewed ? reviewed.reason+" [Venue information]("+reviewed.url+")" : cafeReason(r),
        state.operation === "hours" && !r.fields.publishedCoffeeHours ? hoursLine(r, state.weekday).trim() : "",
        [r.sourceUrl && `[Branch details](${r.sourceUrl})`,
          mapAction(r.title, r.address, r.postcode)].filter(Boolean).join(" · "),
      ].filter(Boolean).join("\n");
    };
    const districtGroups = new Map<string, CanonicalRecord[]>();
    if (!state.area && !streets.length && !centres.length && !requestedClock && !ctx.coffeeDiscovery?.nowOnly) {
      for (const record of records) {
        const key = districtCafeTown(record.address,record.postcode,record.fields.locality);
        districtGroups.set(key, [...(districtGroups.get(key) || []), record]);
      }
    }
    const cards = centres.length > 1
      ? centres.map(centre => {
          const here = records.filter(r => foodCentreForBranch(r.title,r.address || "") === centre);
          return `**${centre}**\n` +
            (here.length ? here.map(renderCafe).join("\n\n") : "I couldn’t verify a matching branch in this centre.");
        }).join("\n\n")
      : districtGroups.size > 1
        ? [...districtGroups].map(([label, picks]) => `**${label}**\n${picks.map(renderCafe).join("\n\n")}`).join("\n\n")
        : records.map(renderCafe).join("\n\n");
    reply = records.length
      ? `${diningLabel ? diningLabel[0].toUpperCase()+diningLabel.slice(1) : state.operation === "more" ? "Some more checked listings" : "A few options"} ${relation} ${scope}${ctx.coffeeDiscovery?.nowOnly || (time?.mode === "now" && records.some(r=>r.fields.publishedCoffeeHours)) ? ", listed open now" : timeNote || ""}:\n\n` + cards
      : time?.mode === "now"
        ? `I couldn’t verify any ${diningLabel || (state.needs.includes("food") ? "places to eat" : "coffee shops")} listed as open now ${relation} ${scope}.`
      : ctx.strict
        ? `I couldn’t verify both a hot chocolate menu and the opening hours for your visit in ${scope}. I haven’t included unverified alternatives.`
        : `I couldn’t verify suitable ${state.needs.includes("hot_chocolate") ? "places serving both coffee and hot chocolate" : state.needs.includes("food") ? "places to eat" : "coffee shops"} in ${scope} from this check. There may be others.`;
    if (!records.length && !ctx.strict && time?.mode !== "now" && (streets.length || requestedClock || state.operation === "more")) {
      const what = (state.operation === "more" ? "any more " : "") + (state.needs.includes("food") ? "places to eat" : "coffee shops");
      reply = `I couldn’t verify ${what} ${relation} ${scope}${requestedClock ? (time.mode === "after" ? " with hours extending past " : " open at ") + requestedClock : ""}. There may be others.`;
    }
    if (records.length && ((time?.mode === "now" && ctx.checkedCoffeeNow) || ctx.lateCoffee))
      reply += "\n\nOpening status and published hours can change. Check the branch before travelling.";
    else if (time?.mode === "now" && records.length) reply += "\n\nListed opening status can change. Check the branch before travelling; opening hours don’t confirm the kitchen is still serving.";
    if (ctx.strict && records.length)
      reply += "\n\n" + records.map(r => `[${r.title} menu](${r.fields.hotChocolateSource})`).join("\n") +
        "\n\nThose are published branch hours, not a guarantee of availability on the day.";
    if (/nearby|near me|close by/i.test(state.question))
      reply +=
        "\n\nI haven’t checked walking distances" +
        (state.constraints.indoorArea === "Wakefield city centre"
          ? " from Wakefield One or Merchant Gate."
          : ".");
    if ((ctx.streetFallback || ctx.centreFallback) && records.length)
      reply += "\n\nThese listings don’t confirm opening hours.";
    question = ctx.pontefractShortlist && records.length && state.operation !== "more"
      ? "Are you after coffee and cake or a sit-down meal?"
      : time?.mode === "now" && state.constraints.checkedOpenSearch === true
      ? (state.area ? "Would you like me to try a wider area?" : "")
      : !records.length && ctx.nowDining === "sit-down"
      ? "Would you like to check takeaway options or a wider area?"
      : !records.length && centres.length
      ? "Would you like me to check nearby streets?"
      : !records.length && streets.length
      ? "Would you like me to check nearby streets?"
      : time
        ? (state.area ? "Would you like me to try a wider area?" : "")
        : state.area
        ? state.needs.includes("food") ? "Would you like me to check a nearby town?" : "What time are you thinking of going?"
        : "Which part of the district would suit you?";
  } else if (mode === "outing-requirements") {
    reply =
      "I still have " +
      (ctx.anchor?.card?.title || "your outing") +
      " and your " +
      state.restrictions.join(", ") +
      " requirement. I haven’t verified a food or drink stop that meets it yet.";
    question =
      "Would you like me to look for an official menu or contact page?";
  } else if (mode === "outing-unavailable") {
    if (ctx.missingFinish) {
      reply = "I still have " + (records[0]?.title || "the show") +
        " as your outing. I can check before it starts, but I haven’t verified when it finishes.";
      question = "Shall I look before the show, or is there a specific time you’d like to stop?";
    } else {
      reply = "I still have " + (records[0]?.title || state.selectedName || "the event") +
        " as your outing, but I couldn’t refresh its dates and hours. I can’t confirm a drink stop for that time yet.";
      question = "Would you like me to try refreshing the event again?";
    }
  } else if (mode === "outing-food") {
    const anchor = ctx.anchor,
      plan = ctx.plan || { needs: ["coffee"], timing: "during" },
      title = anchor?.card?.title || "the outing";
    const moment = ctx.window?.exactTime
      ? "At " + clockLabel(ctx.window.windowStart)
      : plan.exactTime
        ? "At " + clockLabel(ctx.window?.windowStart)
        : plan.timing === "before"
          ? "Before " + title
          : plan.timing === "after"
            ? "After " + title
            : anchor?.anchorKind === "station"
              ? "Near " + anchor.area
              : "While you’re at " + title;
    if (ctx.closed)
      reply = records
        .map(
          (r) =>
            `${r.title} closes at ${clockLabel(minute(r.fields.endMinute ?? r.fields.end))}, so it would be too late${ctx.outing?.requestedTime ? " at " + clockLabel(minute(ctx.outing.requestedTime)) : ""} for that one.`,
        )
        .join(" ");
    else if (records.some((r) => r.fields.disposition !== "closed-note"))
      reply =
        (plan.namedBrand
          ? "Yes. "
          : `${moment}, you could stop for ${plan.needs.includes("dinner") ? "dinner" : plan.needs.includes("snack") ? "something to eat" : "a drink"}${ctx.party?.children ? " with the kids" : ""}.\n\n`) +
        records
          .filter((r) => r.fields.disposition !== "closed-note")
          .map((r) =>
            renderFoodOption(
              { ...r.fields, name: r.title, sourceUrl: r.sourceUrl },
              plan,
            ),
          )
          .join("\n\n") +
        "\n\nThose are branch opening hours. " +
        (plan.needs.some((n: string) => ["dinner", "snack"].includes(n))
          ? "Kitchen or food-counter closing times aren’t confirmed for every option."
          : "Drink-counter service until closing isn’t confirmed.");
    else {
      const area = anchor?.area || state.area || "the area";
      reply = plan.needs.includes("hot_chocolate")
        ? `${moment}, I haven’t found ${plan.alternatives ? "another" : "a"} place in ${area} that I can confirm serves hot chocolate and is open at that time.`
        : `${moment}, I haven’t verified ${plan.alternatives ? "another suitable" : "a suitable"} food or drink stop in ${area}.`;
    }
    const closedNotes = records.filter(
      (r) => r.fields.disposition === "closed-note",
    );
    if (closedNotes.length)
      reply +=
        "\n\n" +
        closedNotes
          .map(
            (r) =>
              r.title +
              " closes at " +
              clockLabel(minute(r.fields.endMinute ?? r.fields.end)) +
              ", so that would be too late for that one.",
          )
          .join(" ");
    if (ctx.chocolateUnknown && records.length)
      reply =
        "I’ve confirmed drink service, but not hot chocolate on their current menus.\n\n" +
        reply;
    const chosen = records.filter((r) => r.fields.disposition !== "closed-note");
    if (
      !ctx.chocolateUnknown &&
      plan.needs.includes("hot_chocolate") &&
      chosen.some((r) => r.fields.menuBasis) &&
      chosen.some((r) => !r.fields.hotChocolate && !r.fields.hotChocolateMenu)
    )
      reply += "\n\nI haven’t confirmed hot chocolate at the other places listed.";
    if (/sit(?:ting)? down|seating/i.test(state.question) && records.length)
      reply +=
        " These branches list dine-in service. I haven’t checked whether a table is free.";
    question = "Would you like to adjust the time or look for another option?";
  } else if (mode === "clarify") {
    const sportsDirectory = "https://www.askwakefield.co.uk/activities?category=sport";
    reply = retrieval.provenance === "unverified-local-sport"
      ? "I haven’t found a verified place to play that in the Wakefield district. You can [browse local sports and activities](" + sportsDirectory + "), or try another sport or town."
      : retrieval.provenance === "incomplete-local-question"
      ? "What would you like to find, and is there a part of the Wakefield district that suits you?"
      : "I couldn’t match that to a local answer. Try naming what you’re looking for, or add a venue or town.";
    if (retrieval.provenance === "unverified-local-sport")
      sources.push({title:"Ask Wakefield sports and activities",url:sportsDirectory});
  } else {
    reply =
      state.topic === "events"
        ? "What day and type of event are you interested in?"
        : "What would you like to know about Wakefield?";
  }
  if (mode === "event-list") {
    const sessionNote = reply.includes(
      "Check the event page for individual session dates and times.",
    );
    reply = reply
      .replace(
        /These published runs overlap the period\. Opening days and individual sessions are not confirmed, so check before planning a visit\.\s*/g,
        "",
      )
      .replace(
        / Check the event page for individual session dates and times\./g,
        "",
      );
    if (!ctx.unsupported && (ctx.laterActivity || records.some(r=>r.fields.parser === "reviewed-district-discovery")))
      reply += "\n\nSome listings were checked on 11 December. Confirm details on the organiser’s page before travelling.";
    if (!ctx.unsupported && records.some(r=>r.fields.parser === "reviewed-christmas-service"))
      reply += "\n\nI couldn’t recheck every organiser’s page just now. Some times were last checked on 10 December. Confirm on the organiser’s page before travelling.";
    else if (ctx.cityCoveragePartial && !ctx.unsupported) reply += "\n\nI couldn’t fully check every venue, so there may be other events.";
    if (sessionNote)
      reply +=
        "\n\nCheck the event page for individual session dates and times.";
  }
  if (ctx.unsupported) sources.length = 0;
  reply = clean(reply);
  // Treat links as atomic tokens so URL query strings cannot become
  // questions, then move the one useful follow-up to the end.
  const links: string[] = [];
  let text = reply.replace(/\[[^\]]*\]\([^)]*\)/g, (m) => {
    links.push(m);
    return "\uE000" + (links.length - 1) + "\uE001";
  });
  const existing = [...text.matchAll(/(?:^|(?<=[.!?\n]))\s*([^.!?\n]+\?)/g)];
  if (existing.length) {
    question = existing.at(-1)![1].trim();
    text = text.replace(/(?:^|(?<=[.!?\n]))\s*([^.!?\n]+\?)/g, " ");
  }
  text = text.trim();
  reply = text.replace(/\uE000(\d+)\uE001/g, (_, i) => links[+i]);
  if (question) reply += (reply ? "\n\n" : "") + question;
  const followups = retrieval.provenance === "unverified-local-sport" ? ["What sports are available?", "Where can I play pickleball?"]
    : Array.isArray(ctx.choiceChips) ? ctx.choiceChips
    : mode === "event-list" && ctx.scopedVenue ? ["What’s on across the whole district?"]
    : mode === "event-list" && question
      ? [...(state.dateRange && ["this-week","next-week","weekend"].includes(state.dateRange.kind) && !state.weekday ? ["What about Saturday?"] : []),
         ...(!state.freeOnly ? ["Free events only"] : []),
         ...(!state.family ? ["Family activities"] : [])].slice(0, 3)
    : mode === "place-list" && question === "Would you like me to try a wider area?" &&
      ctx.placeTime?.mode === "now" && state.constraints.checkedOpenSearch === true ? ["Try a wider area"]
    : mode === "place-list" && ctx.pontefractShortlist && records.length ? ["Coffee shops open now in Pontefract","Places to eat in Pontefract"]
    : mode === "place-list" && !records.length && state.needs.includes("coffee") && !state.restrictions.length && !ctx.strict
      ? ["Explore food and drink in Wakefield"]
    : mode === "place-list" && records.length && question && state.topic==="food" ? ["Any others?"]
    : mode === "clarify"
    ? ["What’s on this week in Wakefield?", "Where can I get coffee in Wakefield?", "When are my bins collected?"]
    : retrieval.provenance === "district-sport-guide-v1" && !state.constraints.sportGuide?.kind && !state.area
    ? ["Pilates in Pontefract", "Where can I play padel?", "Find a running club"]
    : retrieval.provenance === "district-food-guide-v1"
      ? ["Coffee in Wakefield city centre", "Coffee in Ossett"]
      : retrieval.provenance === "district-culture-guide-v1"
        ? ["What’s on this week in Wakefield?"]
        : [];
  return {
    reply,
    sources: distinctSources(sources, records).slice(0, 8),
    followups,
    live: retrieval.provenance === "district-sport-session-v1" || !["guidance", "ack", "clarify", "clarify-events"].includes(mode),
    verification: retrieval.provenance,
    pipelineVersion: "unified-v1",
  };
}
function dayInRange(s: any) {
  const i = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ].indexOf(s.weekday);
  const d = new Date(s.dateRange.start + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + ((i - ((d.getUTCDay() + 6) % 7) + 7) % 7));
  return d.toISOString().slice(0, 10);
}

function hoursLine(r: CanonicalRecord, day: string | null) {
  const label =
    day ||
    new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      timeZone: "Europe/London",
    }).format(new Date());
  const hours = Array.isArray(r.openingHours)
    ? r.openingHours.find((v) =>
        String(v)
          .toLowerCase()
          .startsWith(label.toLowerCase() + ":"),
      )
    : null;
  return hours
    ? " " + hours + "."
    : " I couldn’t confirm its " + label + " hours.";
}
