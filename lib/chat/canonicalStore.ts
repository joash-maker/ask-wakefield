import { faithAnswer } from "./faithServices.ts";
import { officialHepworth, reviewedHepworth, hepworthCatalogueBlocks } from "../events/reviewed-hepworth.js";
import { essentialAnswer } from "./essentialServices.ts";
import {residentAnswer} from "./residents.ts";
import { identityText } from "./entityIdentity.ts";
import { activityMatch, christmasMarketMatch, generalMarketMatch, reviewedActivityCards } from "../events/activity-search.js";
import {nearPontefract, seasonalServiceTitles} from "../events/seasonal-services.js";
import { namedMenuAnswer } from "./namedMenu.ts";
import { bookingSignpost, contextualBooking } from "./bookingPolicy.ts";
import { localActivitiesAnswer } from "./localActivities.ts";
import { pontefractCoffeeEvidence } from "./reviewedCoffee.ts";
import { visitIdeas } from "./visitIdeas.ts";
import { eventVenue, atEventVenue } from "./venueScope.ts";
import { trustAnswer } from "./localTrust.ts";
import { foodAndCultureGuide, sportGuide } from "./districtGuide.ts";
import {
  canonicalise,
  mergeCanonicalRecords,
  normal,
  url,
} from "./canonicalRecords.ts";
export { canonicalise, mergeCanonicalRecords } from "./canonicalRecords.ts";
export { resolvePlace } from "./entityIdentity.ts";
import { createHash } from "node:crypto";
import { load } from "cheerio";
import type {
  ConversationState,
  TurnDelta,
  CanonicalRecord,
  Retrieval,
} from "./types.ts";
import * as readers from "./providers/sourceReaders.js";
import { asksStillOn } from "./openChat.ts";
import {isCityGuidePreview} from "../city-guide-preview.js";
import {readCityVenues,mergeCityVenueEvidence,readTheatreSession,respectCatalogueReview} from "../events/city-venues.js";
import { loadCatalogueWeek } from "../events/catalogue.js";
import {
  fetchCouncilSeasonalContext,
  COUNCIL_CHRISTMAS_URL,
} from "../events/council-seasonal.js";
import {
  selectWeekCards,
  selectCarolCards,
  marketCard,
  reconcileWeekCards,
  weekdayInWindow,
  eventInWakefieldCity,
  musicEventCard,
} from "../event-week-window.js";
import { timesForCard } from "../event-session-times.js";
import { londonCalendar } from "../event-request-policy.js";
import { PLACES } from "../askwakefield-places-data.js";
import { foodStreets, onFoodStreet, foodCentres, foodCentreAt, foodCentreForBranch, foodBranchName, reviewedCentreCafes } from "./foodLocation.ts";
import { calderParkCoffee, checkedCalderParkCoffee, coffeeShopCategory, cornerKitchenUnverifiedEvening, isCalderParkCoffee } from "./reviewedLateCoffee.ts";
import { placeReasons, selectedLocalPlace } from "./entityIdentity.ts";
import * as knowledge from "../askwakefield-places.js";
import { chatNavigation } from "../chat-navigation.js";
import { requirementAnswer } from "../chat-requirements.js";
import { activityDiscovery } from "../activity-discovery.js";
import { strictPlaceEvidence, reviewedHotChocolate } from "./place-evidence.js";
import { verifyHotChocolate } from "../coffee-discovery.js";
import {
  selectedOuting,
  outingParty,
  checkedOptions,
} from "../outing-companion.js";
import {
  checkMenus,
  preferCoffeeShops,
  optionFits,
  optionServices,
  compactFoodOption,
  sourceKey,
} from "../outing-food.js";
import { foodWindow } from "../outing-places.js";
import { outingTime } from "../outing-time.js";
import { contextualOutingPlan, fallbackOutingPlan } from "../outing-planner.js";
function base(
  records: CanonicalRecord[],
  mode: string,
  provenance: string,
  context: any = {},
): Retrieval {
  return {
    records,
    candidateIds: records.map((r) => r.id),
    mode,
    provenance,
    warnings: [],
    context,
  };
}
function oldState(s: ConversationState) {
  return {
    ...s,
    resultCards: s.resultCards.map((r: any) =>
      r.fields ? { ...r.fields, ...r } : r,
    ),
  };
}
function guidance(
  result: any,
  provenance = "local-navigation-v1",
): Retrieval | null {
  if (!result) return null;
  const sourceList = (result.sources || []).filter((s: any) => url(s.url));
  const id =
    "guidance:" +
    createHash("sha256").update(result.reply).digest("hex").slice(0, 20);
  // This field is compiled by a versioned local knowledge provider, never by
  // an LLM. URLs are registered separately and reconstructed in the verifier.
  const record: CanonicalRecord = {
    id,
    providerIds: [],
    entityType: "guidance",
    title: "Local guidance",
    sourceUrl: sourceList[0]?.url || null,
    categories: [],
    openingHours:
      result.reply.match(
        /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)|\b\d{1,2}:\d{2}/gi,
      ) || null,
    evidence: {
      sourceUrl: sourceList[0]?.url,
      sourceList,
      registeredKnowledge: true,
    },
    fields: { content: result.reply, sourceList },
  };
  const constraints = result.state?.constraints || result.constraints || {};
  return {
    ...base([record], "guidance", result.verification || provenance, {
      ...constraints,
      lastIntent: result.state?.lastIntent || result.kind || provenance,
      recordsReplace: false,
      ...(Array.isArray(result.choices)?{choiceChips:result.choices}:{}),
    }),
    guidanceId: id,
  };
}
const marketUrls: Record<string, string> = {
  "Light Up Wakefield":
    "https://experiencewakefield.co.uk/event/light-up-wakefield/",
  "Tileyard North Christmas Market":
    "https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/",
  "The Hepworth Wakefield Festive Market":
    "https://experiencewakefield.co.uk/event/the-hepworth-wakefield-festive-market/",
  "Wakefield Christmas Market": COUNCIL_CHRISTMAS_URL,
};
// Parking advice that the event listing itself does not carry: the organisers,
// a local residents' guide (updated 31 October 2026) and The Hepworth.
// Checked by hand on 28 November 2026 and expires with the market.
function reviewedParking(record: CanonicalRecord) {
  // Reviewed for the council's named Wood Street market, not reused for later editions.
  if (record.title === "Wakefield Christmas Market" &&
      record.startDate?.startsWith("2026-12-") &&
      londonCalendar().today <= "2026-12-13") {
    const sections = record.fields.sections || {};
    return {
      parking: [
        "Try Trinity Walk car park (WF1 1QQ). Use the main entrance from Marsh Way (A61). The operator lists it as open 24 hours; check charges before you go.",
        ...(sections.parking || []).map((line: string) => line.replace(/\s*I have not confirmed a suitable car park\./i, "")),
      ],
      parkingLinks: [
        {title:"Trinity Walk parking and charges",url:"https://trinitywalk.com/centre-information/parking/"},
        ...(sections.parkingLinks || []),
      ],
      hoursPublished: true,
    };
  }
  if (record.fields.sections?.parking?.length) return null;
  if (record.venue === "Theatre Royal Wakefield") return {
    parking: ["The theatre lists Merchant Gate Multi-Storey (WF1 2QN) and Unity House (WF1 1ED) among its closest car parks. Check the car park’s current charges and opening hours before you go."],
    parkingLinks: [
      {title:"Theatre Royal Wakefield getting here",url:"https://www.theatreroyalwakefield.co.uk/visiting/getting-here"},
      {title:"Council car parks in Wakefield",url:"https://www.wakefield.gov.uk/roads-and-travel/parking/car-parks-across-the-district/car-parks-in-wakefield"}
    ],
  };
  if (record.venue === "The Hepworth Wakefield") return {
    parking: ["The gallery’s car park is on Thornes Lane (WF1 5QJ). The gallery also lists Blue Badge spaces on Gallery Walk (WF1 5AW). Check the venue page for charges and restrictions."],
    parkingLinks: [{title:"The Hepworth Wakefield getting here",url:"https://hepworthwakefield.org/your-visit/getting-here/"}],
  };
  if (
    record.title !== "Tileyard North Christmas Market" ||
    record.fields.sections?.parking?.length ||
    londonCalendar().today > "2026-12-20"
  )
    return null;
  return {
    parking: [
      "The market organisers advise using the Tileyard North car park on Barnsley Road, also known as the Waterfront Car Park. It’s a small car park, so it may fill up.",
      "A local residents’ guide says it’s for permit holders only during the day on weekdays. Please check the car park signs for the parking terms before you leave your car.",
      "If it’s full, try The Hepworth’s pay and display car park on Thornes Lane.",
    ],
    parkingLinks: [
      {
        title: "Market organisers’ parking advice",
        url: "https://wakefieldchristmasmarkets.co.uk/",
      },
      {
        title: "Residents’ parking guide",
        url: "https://hebblewharfresidents.org/car-parking/",
      },
      {
        title: "The Hepworth’s parking information",
        url: "https://hepworthwakefield.org/your-visit/getting-here/",
      },
    ],
  };
}
const londonClock = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
async function eventDetail(s: ConversationState, messages: any[]) {
  const prior =
    s.resultCards.find((r: any) => r.id === s.selectedId) ||
    s.resultCards.find((r: any) => r.title === s.selectedName);
  let source =
    prior?.sourceUrl || prior?.url || marketUrls[s.selectedName || ""];
  let name = s.selectedName || prior?.title;
  if (!source && name) {
    const context = await readers.fetchExperienceWakefieldEventsContext();
    const link = [
      ...(context?.listingEventCards || []).map((c: any) => ({
        title: c.title,
        url: c.sourceUrl,
      })),
      ...(context?.eventLinks || []).map((l: any) => ({
        title: l.label,
        url: l.url,
      })),
    ].find((l: any) => normal(l.title) === normal(name));
    source = link?.url;
  }
  const theatre = prior?.fields?.parser === "theatre-session" || prior?.parser === "theatre-session";
  const session = theatre ? await readTheatreSession(prior) : null;
  const detail = theatre ? (session?.unavailable ? null : session) : source
    ? await readers.fetchEventDetailContextByUrl(source, name)
    : null;
  if (!detail?.eventDetailCard && !prior)
    return base([], "event-detail", "selected-event-unverified", {
      recordsReplace: false,
      failedEvent: name ? { name, url: source || null } : null,
    });
  let raw = {
    ...(prior ? { ...prior.fields, ...prior } : {}),
    ...(detail?.eventDetailCard || {}),
    sourceUrl: source || prior.sourceUrl,
  };
  if (s.family && s.operation !== "parking") raw = (await readers.verifyWeeklyFamilyCards([raw]))[0] || raw;
  let record = canonicalise(raw);
  record.id = prior?.id || record.id;
  record.fields.id = record.id;
  const dates: string[] = record.occurrenceDates?.length
    ? record.occurrenceDates
    : [record.startDate].filter((d): d is string => typeof d === "string");
  let selectedDates: string[] = dates
    .filter((d): d is string => typeof d === "string")
    .filter(
      (d) =>
        !prior ||
        !s.dateRange ||
        (d >= s.dateRange.from && d <= s.dateRange.end),
    );
  if (s.weekday) {
    const target = s.dateRange ? weekdayInWindow(s.weekday, s.dateRange) : null;
    selectedDates =
      target && dates.includes(target)
        ? [target]
        : selectedDates.filter(
            (d: any) =>
              new Intl.DateTimeFormat("en-GB", {
                weekday: "long",
                timeZone: "Europe/London",
              })
                .format(new Date(d + "T12:00:00Z"))
                .toLowerCase() === s.weekday,
          );
  }
  // "Tonight" at a named event means that date, even on first mention.
  const today = londonCalendar().today;
  const stillOn = asksStillOn(s.question);
  const asked =
    s.dateRange?.kind === "day" ? s.dateRange.start : stillOn ? today : null;
  if (asked && dates.includes(asked) && (stillOn || selectedDates.includes(asked)))
    selectedDates = [asked];
  const clockNow = londonClock();
  // Say so first when the published sessions do not include the day asked for.
  const sessions: any[] = record.sessionTimes || [];
  const listed: string[] = [
    ...new Set<string>(
      sessions.length ? sessions.map((x: any) => x.date) : dates,
    ),
  ].sort();
  // A visit cannot be planned after today's session has ended.
  const over = (date: string) =>
    date === today &&
    sessions.some((x: any) => x.date === date && x.end) &&
    sessions.every((x: any) => x.date !== date || x.end <= clockNow);
  const finished = !stillOn && !!detail && !!asked && over(asked);
  const closed =
    session?.unavailable === true || finished ||
    (!!detail && !!asked && asked >= today && listed.length > 1 &&
      !listed.includes(asked));
  // A parking question with no day means the next visit that can still happen.
  if (!asked && !s.dateRange && s.operation === "parking" && sessions.length) {
    const next = listed.find((d) => d >= today && !over(d));
    if (next) selectedDates = [next];
  }
  if (closed) selectedDates = [];
  const clocks = timesForCard({ ...record, dates: selectedDates });
  record = {
    ...record,
    dates: selectedDates,
    ...clocks,
    fields: {
      ...record.fields,
      dates: selectedDates,
      ...clocks,
      sections:
        (detail && "eventSections" in detail ? detail.eventSections : null) || s.constraints.eventFocus?.sections || null,
      refreshFailed: !detail,
      performanceStart: raw.performanceStart,
    },
  };
  const previous = oldState(s);
  previous.resultCards = [
    record,
    ...previous.resultCards.filter((c: any) => c.id !== record.id),
  ];
  previous.constraints = {
    ...previous.constraints,
    eventFocus: {
      id: record.id,
      sections: record.fields.sections,
      checkedAt: detail
        ? new Date().toISOString()
        : s.constraints.eventFocus?.checkedAt,
    },
  };
  const ctx = selectedOuting(previous);
  let outing = {
    ...(s.constraints.outing?.eventId === record.id
      ? s.constraints.outing
      : {}),
    eventId: record.id,
    party: outingParty(s.question, s.constraints.outing?.party),
    activeTopic: "event",
  };
  let picks: CanonicalRecord[] = [];
  if (
    ctx &&
    !outing.suggested &&
    !/family.friendly/i.test(s.question) &&
    s.operation === "detail" &&
    !s.freeOnly &&
    !s.constraints.accessPlan
  ) {
    const options = await checkedOptions(
      { ...ctx, party: outing.party },
      outing,
      readers.outingServices(),
      new Date(),
    );
    outing = { ...outing, ...options, suggested: true };
    const selected =
      options.options.find((p: any) => p.sourceKind !== "branch-listing") ||
      options.options[0];
    if (selected) {
      picks = [
        canonicalise(
          {
            ...selected,
            title: selected.name,
            services: selected.services || ["coffee"],
          },
          "place",
        ),
      ];
      outing.currentIds = [sourceKey(selected.sourceUrl)];
      outing.shownIds = [sourceKey(selected.sourceUrl)];
    }
  }
  const oldCards = s.resultCards.filter(
    (c: any) => c.entityType === "event" && c.id !== record.id,
  );
  if (closed) {
    const next = listed.find((d) => d > asked!);
    const session = sessions.find((x: any) => x.date === next);
    return {
      ...base([record], "event-closed", "named-market-v1", {
        // Remembered so that a plain "yes" can take up the offer below.
        eventFocus: { ...previous.constraints.eventFocus, offerDate: next },
        outing,
        selectedId: record.id,
        selectedName: record.title,
        allRecords: [record, ...oldCards],
        askedDate: asked || (session?.unavailable ? record.startDate : null),
        finished,
        sessionUnavailable: session?.unavailable === true,
        nextDate: next || null,
        nextStart: session?.start || null,
        nextEnd: session?.end || null,
        lastIntent: "events.filter_existing",
      }),
      candidateIds: [record.id],
    };
  }
  const reviewed = reviewedParking(record);
  if (reviewed) {
    record.fields.sections = {
      programme: [],
      ...(record.fields.sections || {}),
      ...reviewed,
    };
    previous.constraints.eventFocus.sections = record.fields.sections;
  }
  const context = {
    eventFocus: previous.constraints.eventFocus,
    outing,
    selectedId: record.id,
    selectedName: record.title,
    allRecords: [record, ...oldCards],
    suggestionIds: picks.map((r) => r.id),
    lastIntent: "events.filter_existing",
  };
  return {
    ...base(
      [record, ...picks],
      stillOn && detail && asked && listed.includes(asked)
        ? "event-still-on"
        : s.operation === "parking"
        ? "event-parking"
        : s.operation === "hours"
          ? "event-time"
          : "event-detail",
      s.operation !== "parking" &&
        name !== "Light Up Wakefield" &&
        Object.keys(marketUrls).includes(name || "")
        ? "named-market-v1"
        : prior
          ? "cards-first-v17"
          : "selected-event-discovery-v2",
      context,
    ),
    candidateIds: [record.id, ...picks.map((r) => r.id)],
  };
}
async function eveningRecords(
  s: ConversationState,
  messages: any[],
  detail: Retrieval,
): Promise<Retrieval> {
  const event = detail.records.find((r) => r.entityType === "event");
  if (!event?.start || !event.end) return detail;
  const parts = event.start.split(":").map(Number),
    before = Math.max(0, parts[0] * 60 + parts[1] - 60),
    after = event.end
      .split(":")
      .map(Number)
      .reduce((h, m) => h * 60 + m);
  const asClock = (m: number) =>
    String(Math.floor(m / 60)).padStart(2, "0") +
    ":" +
    String(m % 60).padStart(2, "0");
  const phases = [
    { needs: ["dinner"], timing: "before", time: before },
    { needs: ["coffee"], timing: "after", time: after },
  ];
  const outcomes = await Promise.all(
    phases.map(async (phase) => {
      const working = {
        ...s,
        question:
          (phase.timing === "before"
            ? "Dinner before the event at "
            : "Coffee after the event at ") + asClock(phase.time),
        resultCards: detail.context!.allRecords,
        constraints: {
          ...s.constraints,
          eventFocus: detail.context!.eventFocus,
          outing: {
            ...detail.context!.outing,
            plan: { intent: "food_drink", ...phase, maxOptions: 1 },
          },
        },
      };
      return outingFood(working, messages);
    }),
  );
  const places = outcomes.flatMap((r) => r?.records || []),
    phaseIds = outcomes.map((r) => r?.candidateIds || []);
  return {
    ...detail,
    records: [event, ...places],
    candidateIds: [event.id, ...places.map((r) => r.id)],
    mode: "event-plan",
    provenance: "outing-evening-plan-v1",
    context: {
      ...detail.context,
      phaseIds,
      phaseTimes: [before, after],
      suggestionIds: places.map((r) => r.id),
      outing: { ...detail.context!.outing, ...outcomes[1]?.context?.outing },
      allRecords: [
        event,
        ...s.resultCards.filter(
          (r) => r.entityType === "event" && r.id !== event.id,
        ),
      ],
    },
  };
}
// The event page's own programme text is the evidence for this note.
function withLiveMusic(context: any) {
  const text = (context.eventSections?.programme || []).join(" ");
  return /(?<!no )\blive music\b/i.test(text)
    ? { ...context.eventDetailCard, advertisesLiveMusic: true }
    : context.eventDetailCard;
}
async function events(
  s: ConversationState,
  messages: any[],
): Promise<Retrieval> {
  if (s.constraints.missingPriorList)
    return base([], "no-prior-list", "no-prior-list", {
      recordsReplace: false,
    });
  if (s.operation === "parking" && !s.selectedId && !s.selectedName &&
      s.constraints.venueScope === "theatre") {
    return guidance({
      reply:"For Theatre Royal Wakefield, the theatre lists Merchant Gate Multi-Storey (WF1 2QN) and Unity House (WF1 1ED) among its nearest car parks. Check the operator’s current charges and opening hours before you go. I can’t check live spaces.",
      sources:[
        {title:"Theatre Royal Wakefield getting here",url:"https://www.theatreroyalwakefield.co.uk/visiting/getting-here"},
        {title:"Merchant Gate charges and opening hours",url:"https://www.wakefield.gov.uk/roads-and-travel/parking/car-parks-across-the-district/merchant-gate-car-park/"},
      ],
    },"theatre-parking-from-venue")!;
  }
  if (s.operation === "parking" && !s.selectedId && !s.selectedName)
    return base([], "event-choice", "event-parking-choice", {
      pendingEventParking: true,
      recordsReplace: false,
    });
  if (s.selectedId || s.selectedName) {
    const detail = await eventDetail(s, messages);
    if (detail.mode === "event-closed") return detail;
    if (s.operation === "parking" && /\b(?:coffee|caf[eé]s?|hot chocolate|hot drinks?)\b/i.test(s.question)) {
      const event = detail.records.find((r) => r.entityType === "event");
      if (event && detail.context) {
        const needs = /hot chocolate/i.test(s.question) ? ["hot_chocolate"] : ["coffee"];
        const working = {
          ...s,
          question: needs.includes("hot_chocolate") ? "Hot chocolate nearby" : "Coffee nearby",
          resultCards: detail.context.allRecords,
          constraints: {
            ...s.constraints,
            eventFocus: detail.context.eventFocus,
            outing: {
              ...detail.context.outing,
              plan: { intent: "food_drink", needs, timing: "during" },
            },
          },
        };
        const food = await outingFood(working, messages).catch(() => null);
        return {
          ...detail,
          mode: "event-parking-food",
          records: [...detail.records, ...(food?.records || [])],
          candidateIds: [...detail.candidateIds, ...(food?.candidateIds || [])],
          context: {
            ...detail.context,
            foodContext: food?.context || null,
            outing: food?.context?.outing || detail.context.outing,
            allRecords: food?.context?.allRecords || detail.context.allRecords,
          },
        };
      }
    }
    return s.constraints.eveningPlan
      ? eveningRecords(s, messages, detail)
      : detail;
  }
  const familyVisitIdeas = s.family && !s.paidOnly &&
    s.constraints.familyVisitDiscovery !== false &&
    !s.includeCategories.length && !s.restrictions.length && !s.constraints.eventSetting &&
    (!s.area || s.area === "Wakefield city centre") &&
    !/\b(?:wheelchair|accessible|dogs?|live (?:music|events))\b/i.test(s.question);
  const window = s.dateRange;
  if (!window && familyVisitIdeas && s.constraints.familyVisitDiscovery)
    return base([], "family-places", "family-place-guide-v1", {familyVisitIdeas:true, recordsReplace:false});
  if (!window)
    return base(
      [],
      /half.term/i.test(s.question) ? "half-term" : "clarify-events",
      /half.term/i.test(s.question)
        ? "half-term-dates-needed"
        : "no-prior-list",
    );
  const activity = typeof s.constraints.eventActivity === "string" ? s.constraints.eventActivity : null;
  const marketRequested = s.includeCategories.includes("christmas-market");
  const generalMarkets = s.includeCategories.includes("market");
  const setting = s.constraints.eventSetting;
  const scopedDiscovery = Boolean(activity || marketRequested || generalMarkets || setting);
  const venue=eventVenue(s.constraints.venueScope);
  const carols=s.includeCategories.includes("carols");
  const serviceKind = s.includeCategories.find(c => c === "christingle" || c === "midnight-mass");
  const nearPontefractChristingle = serviceKind === "christingle" && s.area === "Pontefract" && nearPontefract(s.question);
  const serviceSources = serviceKind === "christingle"
    ? s.area === "Ossett" ? ["south-ossett-carols"]
      : s.area === "Knottingley" || nearPontefractChristingle ? ["knottingley-christingle"]
      : s.area === "Lupset" ? ["lupset-christingle"]
      : !s.area ? ["lupset-christingle","south-ossett-carols","knottingley-christingle"] : []
    : s.area === "Lupset" ? ["lupset-midnight"]
      : s.area === "Wakefield city centre" ? ["st-john-midnight"]
      : !s.area ? ["st-john-midnight","lupset-midnight"] : [];
  const namedSources = serviceKind ? venue ? venue.id==="cathedral" ? ["cathedral"] : [] : serviceSources
    : carols
    ? venue ? venue.id==="cathedral" ? ["cathedral"] : []
      : s.area === "Horbury" ? ["horbury-consort"]
      : s.area === "Ossett" ? ["trinity-ossett-carols","south-ossett-carols"]
      : s.area === "Wakefield city centre" ? ["cathedral"]
      : !s.area ? ["cathedral","horbury-consort","trinity-ossett-carols","south-ossett-carols"] : []
    : venue?.id==="cathedral" ? ["cathedral"] : [];
  // Start the gallery check alongside the catalogue. Apply catalogue
  // exclusions to the combined result exactly as for other venue searches.
  const gallery = venue?.id === "hepworth";
  const targeted=namedSources.length ? readCityVenues(window,{sourceIds:namedSources,reviewedSeasonalCathedral:!carols && !serviceKind && venue?.id==="cathedral" && window.kind==="seasonal"}) : Promise.resolve(null);
  const cityPreview = isCityGuidePreview();
  // A particular district day still includes city-centre venues. Only
  // explicitly selected outlying towns should skip these venue checks.
  const datedDistrict = !s.area && (window.kind === "day" || Boolean(s.weekday));
  const cityEnabled=(s.area==="Wakefield city centre" || datedDistrict)&&(cityPreview||process.env.AW_CITY_VENUES==="true"||
    (process.env.VERCEL_ENV==="production"&&process.env.AW_CITY_VENUES!=="false"));
  const specificCityDay=(cityEnabled||venue||scopedDiscovery)&&s.weekday?weekdayInWindow(s.weekday,window):null;
  const lookupWindow=specificCityDay?{...window,start:specificCityDay,end:specificCityDay,from:specificCityDay,kind:"day" as const}:window;
  // Recheck a newly requested day against the full venue listings, not the
  // earlier weekly shortlist. Otherwise its cap can hide a second showing.
  const follow =
    !specificCityDay && !gallery &&
    !carols && !serviceKind && !scopedDiscovery &&
    !(s.family && s.ages.length && !s.weekday) &&
    s.operation !== "discover" &&
    s.resultCards.some((c: any) => c.entityType === "event");
  let cityCoveragePartial = false;
  let gallerySnapshot = false;
  let blocked: any[] | null = null;
  let raw: any[] = [],
    provenance = follow ? "weekly-followup-v1" : "weekly-cards-v1";
  if (follow)
    raw = s.resultCards
      .filter((c: any) => c.entityType === "event")
      .map((r: any) => (r.fields ? { ...r.fields, ...r } : r));
  else {
    // This preview neither depends on nor touches the production spreadsheet.
    const galleryRead = gallery ? readCityVenues(lookupWindow,{sourceIds:["hepworth"]}) : null;
    const catalogueResult = cityPreview ? null : await loadCatalogueWeek(lookupWindow,{includeReview:scopedDiscovery || cityEnabled || s.family || Boolean(venue) || lookupWindow.from===londonCalendar().today});
    blocked = !Array.isArray(catalogueResult) ? catalogueResult?.blocked : null;
    const catalogue = Array.isArray(catalogueResult) ? catalogueResult : catalogueResult?.cards??null;
    if (galleryRead) {
      const result = await galleryRead;
      // A named gallery query must use the gallery's own current programme.
      // Never backfill it with third-party titles or stale catalogue entries.
      const official = result.events.filter(officialHepworth);
      const snapshot = result.partial && !official.length ? reviewedHepworth(lookupWindow) : [];
      const candidates = snapshot.length ? snapshot : official;
      raw = blocked ? candidates.filter(c=>respectCatalogueReview([c],hepworthCatalogueBlocks(c,blocked,lookupWindow)).length) : candidates;
      gallerySnapshot = raw.some(c=>c.reviewSnapshot===true);
      cityCoveragePartial = result.partial;
      if (catalogue !== null) provenance = "weekly-catalogue-v1";
    } else if (carols || serviceKind || venue?.id==="cathedral") {
      const organizer=await targeted;
      const review = !Array.isArray(catalogueResult) ? catalogueResult : null;
      raw=mergeCityVenueEvidence(organizer ? (review ? respectCatalogueReview(organizer.events,review.blocked) : organizer.events) : [],catalogue||[]);
      cityCoveragePartial=Boolean(organizer?.partial);
    } else if (catalogue !== null) {
      // The reviewed seasonal pages are not in the daily collection, so a
      // catalogue answer would otherwise leave out the Christmas markets. A
      // listing collected without its session dates counts as missing too,
      // because it cannot be placed on a day. Reviewed 2026 season only.
      const seasonal = window.from <= "2026-12-20" && window.end >= "2026-11-26";
      const wanted = (title: string) =>
        seasonal &&
        !catalogue.some(
          (c: any) =>
            normal(c.title) === normal(title) && c.occurrenceDates?.length,
        );
      const review = !Array.isArray(catalogueResult) ? catalogueResult : null;
      // A covered source may still omit a particular family session. Only
      // supplement where the exact venue's ordinary family session is absent.
      const museumGap = s.family && !cityEnabled && !s.area && !venue && review &&
        (!review.museumCoverage || s.ages.length > 0) &&
        !catalogue.some((c: any) => c.familyVerified &&
          (!s.ages.length || ((c.minAge != null || c.maxAge != null) &&
            s.ages.every(age=>(c.minAge==null || age>=c.minAge) && (c.maxAge==null || age<=c.maxAge)))) &&
          (!s.freeOnly || c.priceStatus === "free") &&
          (!s.paidOnly || ["paid", "variable"].includes(c.priceStatus)));
      const scopedLive = venue && ["hepworth","ysp","wx","theatre","nostell"].includes(venue.id) ? [venue.id] : [];
      const theatreToday = !venue && !s.family && !cityEnabled && lookupWindow.from===londonCalendar().today &&
        catalogue.some((c:any)=>c.parser==="theatre-session" && c.startDate===lookupWindow.today);
      const [council, tileyard, city] = await Promise.all([
        wanted("Wakefield Christmas Market")
          ? fetchCouncilSeasonalContext().catch(() => null)
          : null,
        wanted("Tileyard North Christmas Market")
          ? readers
              .fetchEventDetailContextByUrl(
                marketUrls["Tileyard North Christmas Market"],
                "Tileyard North Christmas Market",
              )
              .catch(() => null)
          : null,
        scopedLive.length ? readCityVenues(lookupWindow,{sourceIds:scopedLive}) :
          cityEnabled ? readCityVenues(lookupWindow, { includeMuseum: s.family }) :
          theatreToday ? readCityVenues(lookupWindow,{sourceIds:["theatre"]}) :
          s.family && setting === "indoor" ? readCityVenues(lookupWindow,{sourceIds:["museums","nostell"],districtFamily:true}) :
          museumGap ? readCityVenues(lookupWindow, {museumOnly:true}).catch(() => null) : null,
      ]);
      const reviewed = [
        ...(council?.eventCards || []),
        ...(tileyard?.eventDetailCard ? [withLiveMusic(tileyard)] : []),
      ].filter((c: any) => wanted(c.title));
      const replaced = new Set(reviewed.map((c: any) => normal(c.title)));
      raw = [
        ...catalogue.filter((c: any) => !replaced.has(normal(c.title))),
        ...reviewed,
      ];
      if(city&&review){
        const eligible=respectCatalogueReview(city.events,review.blocked);
        raw=mergeCityVenueEvidence(eligible,raw);
        cityCoveragePartial=city.partial;
      }
      provenance = "weekly-catalogue-v1";
    } else {
      // The protected preview deliberately skips the production catalogue. Read
      // the same public venues for a district family weekend, without touching Sheets.
      const districtFamilyWeekend=s.family && !s.area && !venue && lookupWindow.kind==="weekend";
      const [experience, wx, council, tileyard, supplement, city, museum] = await Promise.all(
        [
          readers.fetchExperienceWakefieldEventsContext(),
          readers.fetchWxWhatsOnContext(),
          fetchCouncilSeasonalContext(),
          readers.fetchEventDetailContextByUrl(
            marketUrls["Tileyard North Christmas Market"],
            "Tileyard North Christmas Market",
          ),
          readers.verifiedOctoberWeekendSupplementV16({
            saturday: new Intl.DateTimeFormat("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date(londonCalendar().saturday + "T12:00:00Z")),
            sunday: londonCalendar().sunday,
            today: londonCalendar().today,
          }),
          venue && ["hepworth","ysp","wx","theatre","nostell"].includes(venue.id)
            ? readCityVenues(lookupWindow,{sourceIds:[venue.id]})
            : cityEnabled && (cityPreview || process.env.AW_EVENT_CATALOGUE_ENABLED!=="true")
              ? readCityVenues(lookupWindow, { includeMuseum: s.family }) : null,
          s.family && setting === "indoor" ? readCityVenues(lookupWindow,{sourceIds:["museums","nostell"],districtFamily:true}).catch(()=>null) :
            districtFamilyWeekend ? readCityVenues(lookupWindow,{sourceIds:["museums","theatre","nostell"],districtFamily:true}).catch(()=>null) :
            s.family && !cityEnabled && !s.area && !venue ? readCityVenues(lookupWindow, {museumOnly:true}).catch(() => null) : null,
        ],
      );
      raw = [
        ...(experience?.listingEventCards || []),
        ...(wx?.eventCards || []),
        ...(council?.eventCards || []),
        ...(tileyard?.eventDetailCard ? [withLiveMusic(tileyard)] : []),
        ...(supplement || []),
      ];
      if(city){
        raw=mergeCityVenueEvidence(city.events,raw);
        cityCoveragePartial=city.partial||!wx||!experience;
      }
      if (museum?.events.length) raw = mergeCityVenueEvidence(museum.events,raw);
      if (museum?.partial) cityCoveragePartial = true;
    }
  }
  // Narrow to the city before the shortlist is capped, so district events
  // cannot crowd city ones out of it.
  if (carols) {
    raw=raw.filter(r=>/\bcarols?\b/i.test([r.title,r.description].filter(Boolean).join(" ")) && r.startDate && r.sourceUrl)
      .map(r=>({...r,categories:[...new Set([...(r.categories||[]),"carols"])]}));
  }
  if (serviceKind) {
    raw=raw.filter(r=>seasonalServiceTitles[serviceKind].test(r.title || "") && r.startDate && r.sourceUrl)
      .map(r=>({...r,categories:[...new Set([...(r.categories||[]),serviceKind])]}));
  }
  const reviewed = scopedDiscovery ? reviewedActivityCards(lookupWindow.today) : [];
  const eligibleReviewed: typeof reviewed = (blocked ? respectCatalogueReview(reviewed,blocked) : reviewed).filter((r: (typeof reviewed)[number])=>!raw.some(c=>normal(c.title)===normal(r.title) && (c.availability==="sold-out" || ["cancelled","postponed"].includes(c.status))));
  if (activity || marketRequested || generalMarkets) {
    const matchesTopic = (record: any) => marketRequested ? christmasMarketMatch(record) : generalMarkets ? generalMarketMatch(record) : activityMatch(record, activity);
    // Keep review exclusions and sold-out source records from being overwritten.
    const reviewedInWindow = eligibleReviewed.filter(r=>matchesTopic(r));
    // The dated, organiser-checked supplements beat less specific copies.
    const sameListing = (a: any, b: any) => normal(a.title)===normal(b.title) ||
      ((marketRequested || generalMarkets) && christmasMarketMatch(a) && /tileyard/i.test(a.venue || "") && /tileyard/i.test(b.venue || ""));
    raw = [...raw.filter(r=>matchesTopic(r)&&!reviewedInWindow.some(c=>sameListing(r,c))), ...reviewedInWindow];
    if (s.area) raw = raw.filter(r=>r.area===s.area || (s.area==="Wakefield city centre" ? eventInWakefieldCity(r) :
      normal([r.title,r.venue,r.address].join(" ")).includes(normal(s.area))));
  }
  if (setting) raw=raw.filter(r=>{
    const text = [r.title,r.description].filter(Boolean).join(" ");
    const indoors = /\bindoor(?:s)?\b|\binside the (?:museum|library|gallery|theatre)\b/i.test(text);
    const outdoors = /\b(?:outdoors?|open[- ]air|outside|walking trail)\b/i.test(text);
    let museumCraft = false, nostellBookFair = false;
    try {
      museumCraft = new URL(r.sourceUrl || r.url).hostname === "museumsandcastles.wakefield.gov.uk" &&
        /^family fun at (?:castleford|pontefract|wakefield) museum$/i.test(r.title || "");
      const source = new URL(r.sourceUrl || r.url);
      // National Trust lists the fair in the Riding School/Coach House. Its
      // own published dates, audience and price still have to pass separately.
      nostellBookFair = source.hostname === "www.nationaltrust.org.uk" &&
        source.pathname.replace(/\/$/,"") === "/visit/yorkshire/nostell/events/0a7e1e7b-28b5-4b99-a4a7-0bcc2ba8aa8d" &&
        /^pre-loved book fair$/i.test(r.title || "");
    } catch {}
    return setting==="indoor" ? !outdoors && (indoors || museumCraft || nostellBookFair) : outdoors && !indoors;
  });
  if (venue) raw=raw.filter(r=>atEventVenue(r,venue));
  const inCity = (r: any) => eventInWakefieldCity(r) || Boolean(serviceKind && r.sourceId === "st-john-midnight");
  if (s.area === "Wakefield city centre") raw = raw.filter(inCity);
  if (carols && s.area && s.area !== "Wakefield city centre") {
    const town = s.area.toLowerCase();
    raw = raw.filter(r=>[r.title,r.venue,r.address].join(" ").toLowerCase().includes(town));
  }
  // A timed performance that has already started isn't an upcoming pick.
  const todayLondon=londonCalendar().today, nowLondon=londonClock();
  raw=raw.filter(r=>!(r.parser==="theatre-session" && r.startDate===todayLondon &&
    (r.startTime || r.start) && (r.startTime || r.start)<=nowLondon));
  raw = (reconcileWeekCards as any)(raw, lookupWindow);
  // Keep what was asked for inside the ten-card limit. Markets are the
  // seasonal draw, so a general look at a day or week keeps them too.
  const prefer = gallery && !s.family && !scopedDiscovery && !s.includeCategories.length
    ? (r: any) => r.highlight === true
    : s.includeCategories.includes("music")
    ? musicEventCard
    : s.family
      ? (r: any) => r.familyVerified || /\b(?:family|children|kids)\b/i.test([r.title, r.description].join(" "))
      : marketCard;
  raw = carols ? selectCarolCards(raw, lookupWindow) : selectWeekCards(raw, lookupWindow, new Date(), prefer);
  raw = await readers.verifyWeeklySessionCards(raw, lookupWindow);
  if (s.family) raw = await readers.verifyWeeklyFamilyCards(raw);
  if (s.freeOnly || s.paidOnly || /price|cost|how much/i.test(s.question))
    // The gallery listing already publishes the conditional exhibition price.
    // Generic detail extraction can confuse collection dates and ticket prices.
    if (gallery) {
      const refresh = await readers.refreshEventCardsForPriceV16(raw.filter(c=>c.parser!=="hepworth-listing" || !c.priceRaw));
      raw = raw.map(c=>refresh.find((r: any)=>r.id===c.id) || c);
    } else raw = await readers.refreshEventCardsForPriceV16(raw);
  raw = carols ? selectCarolCards(raw, lookupWindow) : selectWeekCards(raw, lookupWindow, new Date(), prefer);
  const records = mergeCanonicalRecords(raw.map((r) => canonicalise(r)));
  let selected = records.filter(
    (r) =>
      r.fields.availability !== "sold-out" &&
      !["cancelled", "postponed"].includes(r.fields.status),
  );
  if (s.area === "Wakefield city centre")
    selected = selected.filter(r=>eventInWakefieldCity(r) || Boolean(serviceKind && r.sourceUrl === "https://www.achurchnearyou.com/church/7365/service-and-events/events/892256/"));
  // A town, a venue or "any markets?" narrows the list. A town with nothing
  // listed is said out loud rather than quietly widened.
  let otherArea: string | null = null;
  if (s.area && s.area !== "Wakefield city centre") {
    const town = s.area.toLowerCase();
    const there = selected.filter((r) =>
      [r.title, r.venue, r.address, r.fields.area].join(" ").toLowerCase().includes(town),
    );
    const nearby = nearPontefractChristingle ? selected.filter(r => /knottingley/i.test(r.venue || "")) : [];
    if (there.length || carols || serviceKind || scopedDiscovery) selected = [...there,...nearby.filter(r=>!there.includes(r))];
    else if (selected.length && !scopedDiscovery) otherArea = s.area;
  }
  if (!venue && /\bat\b/i.test(s.question)) {
    const asked = normal(s.question);
    const atVenue = selected.filter((r) => {
      const name = normal(r.venue || "")
        .replace(/\b(?:the|wakefield)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return name.length > 5 && (" " + asked + " ").includes(" " + name + " ");
    });
    if (atVenue.length) selected = atVenue;
  }
  if (
    /\b(?:any|which|what) (?:christmas |festive )?markets?\b/i.test(s.question) &&
    !/\bevents?\b/i.test(s.question)
  ) {
    const markets = selected.filter(marketCard);
    if (markets.length) selected = markets;
  }
  const day = s.weekday ? weekdayInWindow(s.weekday, window) : null;
  const pool = selected;
  if (s.weekday)
    selected = selected
      .filter(
        (r) =>
          day &&
          ((r.startDate === day && r.endDate === day) ||
            r.occurrenceDates?.includes(day)),
      )
      .map((r) => ({
        ...r,
        dates: [day!],
        ...timesForCard({ ...r, dates: [day] }),
      }));
  if (window.kind === "day")
    selected = selected
      .filter(
        (r) =>
          (r.startDate === window.start && r.endDate === window.start) ||
          r.occurrenceDates?.includes(window.start),
      )
      .map((r) => ({
        ...r,
        dates: [window.start],
        ...timesForCard({ ...r, dates: [window.start] }),
      }));
  // Today's list leaves out anything whose session has already finished.
  if (window.kind === "day" && window.start === londonCalendar().today) {
    const now = londonClock();
    selected = selected.filter(
      (r) =>
        !(r.end && r.start && r.end > r.start && r.end <= now),
    );
  }
  // "Live events" means something performed, not an exhibition or a trail.
  const live =
    /\blive (?:events?|shows?|performances?|acts?|entertainment)\b/i.test(
      s.question,
    );
  const performed = (r: CanonicalRecord) =>
    musicEventCard({ ...r.fields, ...r }) ||
    /\b(?:live|comedy|theatre|panto(?:mime)?|shows?|performances?|gigs?|concerts?|recitals?)\b/i.test(
      [r.title, ...r.categories].join(" "),
    );
  const matches = (r: CanonicalRecord) =>
    (!live || performed(r)) &&
    (!s.timeWindow || fitsTimeWindow(r, s.timeWindow)) &&
    (!s.freeOnly || r.priceStatus === "free") &&
    (!s.paidOnly || ["paid", "variable"].includes(r.priceStatus || "")) &&
    (!s.family || (Boolean(r.familyVerified) && s.ages.every(age =>
      (r.fields.minAge == null || age >= r.fields.minAge) &&
      (r.fields.maxAge == null || age <= r.fields.maxAge)))) &&
    s.includeCategories.every((c) => c==="market" ? generalMarketMatch(r) : r.categories.includes(c)) &&
    !s.excludeCategories.some((c) => r.categories.includes(c));
  selected = selected.filter(matches);
  // An empty day still deserves a way forward: name the next day in the same
  // period that meets every other requirement, without listing off-date events.
  let nextMatch: string | null = null;
  const chosen = day || (window.kind === "day" ? window.start : null);
  if (chosen && !selected.length) {
    const next = new Date(chosen + "T12:00:00Z");
    for (let i = 0; i < 7 && !nextMatch; i++) {
      next.setUTCDate(next.getUTCDate() + 1);
      const date = next.toISOString().slice(0, 10);
      if (date > window.end) break;
      const found = pool.some(
        (r) =>
          ((r.startDate === date && r.endDate === date) ||
            r.occurrenceDates?.includes(date)) &&
          matches({ ...r, dates: [date], ...timesForCard({ ...r, dates: [date] }) }),
      );
      if (found) nextMatch = date;
    }
  }
  // Not a gig listing, but worth saying when nothing else matches "live bands".
  const liveMusicToo =
    !selected.length && chosen && s.includeCategories.includes("music")
      ? pool
          .filter(
            (r) =>
              r.fields.advertisesLiveMusic &&
              r.sourceUrl &&
              r.occurrenceDates?.includes(chosen),
          )
          .map((r) => ({ ...r, dates: [chosen], ...timesForCard({ ...r, dates: [chosen] }) }))
          .filter(
            (r) =>
              (!s.timeWindow || (r.end != null && +r.end.slice(0, 2) > s.timeWindow.startHour)) &&
              (!s.freeOnly || r.priceStatus === "free") &&
              !s.family,
          )
          .slice(0, 2)
          .map((r) => ({ title: r.title, url: r.sourceUrl!, start: r.start, end: r.end }))
      : [];
  // A run with no published sessions cannot be confirmed for one day, but
  // leaving it out makes a quiet day look empty. List it with that warning.
  const alsoRunning = chosen
    ? pool
        .filter((r) => {
          const end = r.endDate || r.startDate;
          return (
            !selected.some((c) => c.id === r.id) &&
            !r.occurrenceDates?.length &&
            r.sourceUrl &&
            end != null &&
            end >= chosen &&
            (r.fields.ongoing === true ||
              // Only runs of two weeks or more. A short range is often a
              // single performance, which must not look like it is on.
              (r.startDate != null &&
                r.startDate <= chosen &&
                Date.parse(end) - Date.parse(r.startDate) >= 13 * 86400000)) &&
            matches(r)
          );
        })
        .map((r) => ({
          title: r.title,
          url: r.sourceUrl!,
          venue: r.venue || null,
          endDate: (r.endDate || r.startDate)!,
        }))
    : [];
  // Offer a confirmed later session separately, never as a match for the
  // requested day. Keep the same activity, place, cost and audience filters.
  const laterActivity = activity && !selected.length ? eligibleReviewed
    .filter(r=>activityMatch(r,activity) && (!venue || atEventVenue(r,venue)) &&
      (!s.area || r.area===s.area || (s.area==="Wakefield city centre" && inCity(r))))
    .flatMap(r=>r.sessionTimes.map(session=>({ record:canonicalise({...r,dates:[session.date],start:session.start,end:session.end}),session })))
    .filter(({record,session})=>session.date>(chosen || lookupWindow.end) && matches(record))
    .sort((a,b)=>a.session.date.localeCompare(b.session.date))[0] : null;
  const updated = records.map((r) => selected.find((c) => c.id === r.id) || r);
  return {
    ...base(
      updated,
      "event-list",
      window.kind === "weekend" ? "cards-first-v17" : provenance,
      {
        allRecords: updated,
        nextMatch,
        activity,
        setting,
        laterActivity,
        liveMusicToo,
        alsoRunning,
        cityCoveragePartial,
        gallerySnapshot,
        datedDistrictCards: datedDistrict && cityEnabled,
        familySourceUnavailable: raw.some(c => c.familyCheck === "unavailable"),
        familyVisitIdeas:familyVisitIdeas && !venue,
        carolProgramme: carols && namedSources.includes("cathedral") ? "https://www.wakefieldcathedral.org.uk/whats-happening/events/" : null,
        scopedVenue:venue ? {name:venue.name,url:venue.url} : null,
        live,
        otherArea,
        unsupported: /wheelchair|accessible|dogs? friendly|toddlers?|which (?:one|of (?:those|them)) (?:has|have|does|do|sells?)\b/i.test(
          s.question,
        ),
      },
    ),
    candidateIds: selected.map((r) => r.id),
  };
}
function fitsTimeWindow(
  r: CanonicalRecord,
  window: NonNullable<ConversationState["timeWindow"]>,
) {
  const clock = timesForCard({
    ...r,
    dates: r.dates?.length ? r.dates : r.occurrenceDates,
  });
  if (!clock.start) return false;
  const minutes = (value: string) => {
    const [hours, mins] = value.split(":").map(Number);
    return hours * 60 + mins;
  };
  const start = minutes(clock.start);
  // A drop-in market or fair can be visited after its published start.
  // Fixed-start performances stay on the start-time rule.
  const dropIn =
    r.fields.dropIn === true ||
    /\b(?:christmas market|festive market|craft fair|gift fair)\b/i.test(r.title) &&
    !r.fields.performanceStart;
  return (
    (start >= window.startHour * 60 && start < window.endHour * 60) ||
    Boolean(
      dropIn &&
        clock.end &&
        start < window.endHour * 60 &&
        minutes(clock.end) > window.startHour * 60,
    )
  );
}
async function namedPlace(s: ConversationState): Promise<Retrieval | null> {
  const p = selectedLocalPlace(s);
  if (!p) return null;
  const reason = placeReasons[p.id];
  const detailsUrl = reason?.source || p.source;
  const wantsParking = s.operation === "parking";
  const parking = wantsParking && /^(?:12|28) Wood Street, Wakefield$/i.test(p.address) && p.postcode === "WF1 2ED"
    ? {
        title: "Merchant Gate car park",
        address: "Mulberry Way, WF1 2QN",
        source: "https://www.wakefield.gov.uk/roads-and-travel/parking/car-parks-across-the-district/merchant-gate-car-park/",
      }
    : null;
  let openingHours = null;
  if (s.operation === "hours" && !/^AW-R01[3-5]$/.test(p.id)) {
    try {
      const r = await fetch(detailsUrl, { signal: AbortSignal.timeout(6000) });
      if (r.ok) {
        const $ = load(await r.text());
        $("nav,header,footer,script,style").remove();
        $("p,li,h2,h3,div").append(" ");
        const t = $("body").text().replace(/\s+/g, " ");
        const h = t
          .split(/Venue opening hours/i)[1]
          ?.split(/Venue Details|Access facilities/i)[0];
        if (h) openingHours = h;
      }
    } catch {}
  }
  const record = canonicalise(
    {
      ...p,
      title: p.name,
      sourceUrl: p.source,
      openingHours,
      address: p.address,
      weekdayDescriptions: null,
    },
    "place",
  );
  record.fields.day =
    (s.weekday && s.weekday[0].toUpperCase() + s.weekday.slice(1)) ||
    new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      timeZone: "Europe/London",
    }).format(new Date());
  return base(
    [record],
    wantsParking ? "place-parking" : s.operation === "hours" ? "place-hours" : "place-detail",
    "named-local-place-v1",
    {
      namedLocalPlace: p.id,
      parking,
      detailsUrl,
      coffeeDiscovery: {
        ...s.constraints.coffeeDiscovery,
        shownIds: [...new Set([...(s.constraints.coffeeDiscovery?.shownIds || []),record.id])].slice(-40),
      },
      selectedId: record.id,
      selectedName: record.title,
      lastIntent: "food.venue_reference",
    },
  );
}
function theatreDrinkContext(s: ConversationState) {
  const card=s.resultCards.find((r:any)=>r.id===s.constraints.eventFocus?.id&&r.entityType==="event"&&r.fields?.parser==="theatre-session");
  const age=Date.now()-Date.parse(s.constraints.eventFocus?.checkedAt||"");
  if(!card?.start || !card.venue || !card.startDate || card.startDate<londonCalendar().today || card.fields?.refreshFailed ||
    !Number.isFinite(age) || age<0 || age>=15*60*1000) return null;
  const exact=outingTime(s.question,+card.start.slice(0,2)>=12);
  const before=/\bbefore\b/i.test(s.question)||s.constraints.outing?.plan?.timing==="before";
  if(exact==null&&!before)return null;
  return {card, dates:[card.startDate], area:card.venue, start:card.start, end:null, anchorKind:"theatre", exact, before};
}
async function outingFood(
  s: ConversationState,
  messages: any[],
): Promise<Retrieval | null> {
  const legacy = oldState(s),
    context = selectedOuting(legacy) || theatreDrinkContext(s);
  if (!context) return null;
  if (s.restrictions.length)
    return base([], "outing-requirements", "outing-companion-unverified", {
      recordsReplace: false,
      anchor: context,
    });
  let previous = s.constraints.outing || {};
  const services: any = readers.outingServices();
  const age = Date.now() - Date.parse(previous.checkedAt);
  if (
    !("anchorKind" in context && ["station","theatre"].includes(context.anchorKind)) &&
    (!Number.isFinite(age) || age < 0 || age >= 15 * 60 * 1000)
  ) {
    previous = {
      ...previous,
      ...(await checkedOptions(context, previous, services, new Date())),
    };
  }
  let plan = s.constraints.outing?.plan ||
    fallbackOutingPlan(s.question, previous.plan || {}) || {
      intent: "food_drink",
      needs: s.needs.length ? s.needs : ["coffee"],
      timing: previous.plan?.timing || "during",
    };
  plan = contextualOutingPlan(s.question, plan, previous);
  if (plan?.intent !== "food_drink") return null;
  if("anchorKind" in context && context.anchorKind==="theatre" && "before" in context && context.before)
    plan={...plan,timing:"before"};
  let requested = outingTime(s.question, +context.start.split(":")[0] >= 12);
  if (
    requested == null &&
    plan.timing === (previous.plan?.timing || "during") &&
    previous.requestedTime
  ) {
    const [h, m] = previous.requestedTime.split(":").map(Number);
    requested = h * 60 + m;
  }
  plan.exactTime = requested != null;
  const window = (foodWindow as any)(context, plan, requested);
  // "Tonight" must not be answered with cafes that shut in the afternoon.
  if (requested == null && s.timeWindow && plan.timing === "during") {
    const clock = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date());
    const now = context.dates?.includes(londonCalendar().today)
      ? +clock.slice(0, 2) * 60 + +clock.slice(3)
      : 0;
    const from = Math.max(window.windowStart, s.timeWindow.startHour * 60, now);
    const until = Math.min(window.windowEnd, s.timeWindow.endHour * 60);
    if (from < until) Object.assign(window, { windowStart: from, windowEnd: until });
  }
  let options: any[] = previous.options || [];
  if (!options.length || (!plan.namedBrand && !plan.referencePrevious)) {
    const found = await services.discover?.(window, plan, new Date());
    options = [
      ...(found || []),
      ...options.filter(
        (p: any) =>
          !(found || []).some(
            (o: any) => sourceKey(o.sourceUrl) === sourceKey(p.sourceUrl),
          ),
      ),
    ];
  }
  // Don't spend the menu-check budget on stops the visitor asked to skip.
  // An explicit place name still wins over an inferred request for alternatives.
  const explicitlyNamed = (p: any) =>
    normal(p.name) === normal(s.selectedName) ||
    normal(s.question).includes(normal(p.name).replace(/ wakefield$/, "")) ||
    (plan.namedBrand && normal(p.name).includes(normal(plan.namedBrand)));
  const hasNamed = options.some(explicitlyNamed);
  const isNewStop = (p: any) =>
    !previous.shownIds?.includes(sourceKey(p.sourceUrl));
  if (plan.needs.includes("hot_chocolate")) {
    const menuCandidates = hasNamed
      ? options.filter(explicitlyNamed)
      : plan.alternatives
        ? options.filter(isNewStop)
        : options;
    const checked = await checkMenus(menuCandidates, services);
    const bySource = new Map(checked.map((p: any) => [sourceKey(p.sourceUrl), p]));
    options = options.map((p: any) => bySource.get(sourceKey(p.sourceUrl)) || p);
  }
  const named = options.filter(explicitlyNamed);
  let pool = named.length ? named : options;
  if (
    plan.referencePrevious &&
    !plan.alternatives &&
    !named.length &&
    previous.currentIds?.length
  )
    pool = pool.filter((p: any) =>
      previous.currentIds.includes(sourceKey(p.sourceUrl)),
    );
  if (plan.alternatives && !named.length) pool = pool.filter(isNewStop);
  const serviceMatch = (p: any) =>
    plan.needs.every((n: string) =>
      n === "hot_chocolate"
        ? p.hotChocolate || p.hotChocolateMenu
        : optionServices(p).includes(n) ||
          (n === "food" &&
            optionServices(p).some((v: string) =>
              ["snack", "dinner"].includes(v),
            )),
    );
  let suitable = pool.filter(
    (p: any) => serviceMatch(p) && optionFits(p, window, plan),
  );
  const strict = strictPlaceEvidence(s.question);
  // A menu claim and a dated opening interval are both required. A coffee
  // flag, a generic brand page or a nearby closed venue cannot fill the gap.
  if (strict) suitable = suitable.filter((p: any) =>
    Boolean(p.sourceUrl) && window.dates?.length &&
    window.dates.every((d: string) => p.dates?.includes(d)) &&
    (!plan.needs.includes("hot_chocolate") || (p.hotChocolateMenu && p.menuSourceUrl)));
  const chocolateUnknown =
    !strict && !suitable.length && plan.needs.includes("hot_chocolate");
  if (chocolateUnknown)
    suitable = pool.filter(
      (p: any) =>
        optionServices(p).includes("coffee") && optionFits(p, window, plan),
    );
  // A confirmed menu goes first, but must not hide places that stay open.
  if (!strict && !chocolateUnknown && plan.needs.every((n: string) => ["coffee", "hot_chocolate"].includes(n)) && plan.needs.includes("hot_chocolate"))
    suitable = [
      ...suitable,
      ...pool.filter(
        (p: any) =>
          !suitable.includes(p) &&
          optionServices(p).includes("coffee") &&
          optionFits(p, window, plan),
      ),
    ];
  const needsSeating =
    /sit(?:ting)? down|seating/i.test(s.question) || previous.seating;
  if (needsSeating) suitable = suitable.filter((p: any) => p.dineIn === true);
  const closed = strict ? [] : pool.filter(
    (p: any) =>
      (serviceMatch(p) ||
        (chocolateUnknown && optionServices(p).includes("coffee"))) &&
      !optionFits(p, window, plan),
  );
  const shown = preferCoffeeShops(suitable, plan.needs).slice(
      0,
      plan.maxOptions || 3,
    ),
    cited = shown.length
      ? shown
      : named.length || plan.referencePrevious
        ? closed.slice(0, 2)
        : [];
  const timedRecord = (p: any, disposition: string) =>
    canonicalise(
      {
        ...p,
        title: p.name,
        services: optionServices(p),
        disposition,
        openingHours: {
          start: p.start,
          end: p.end,
          startMinute: p.startMinute,
          endMinute: p.endMinute,
        },
        requestedWindow: window,
      },
      "place",
    );
  const records = cited.map((p: any) =>
    timedRecord(p, shown.length ? "suitable" : "closed"),
  );
  // An evening request needs evening options, not a list of afternoon closures.
  const closedNotes = shown.length && !s.timeWindow
    ? closed
        .filter((p: any) => {
          const end =
            p.endMinute ??
            (typeof p.end === "string"
              ? +p.end.split(":")[0] * 60 + +p.end.split(":")[1]
              : null);
          return end != null && end <= window.windowStart;
        })
        .slice(0, 2)
        .map((p: any) => timedRecord(p, "closed-note"))
    : [];
  records.push(...closedNotes);
  const party = outingParty(s.question, previous.party);
  const outing = {
    ...previous,
    party,
    plan,
    seating: needsSeating,
    options: [
      ...shown,
      ...options.filter(
        (p) => !shown.includes(p) && p.sourceKind !== "branch-listing",
      ),
      ...options.filter(
        (p) => !shown.includes(p) && p.sourceKind === "branch-listing",
      ),
    ]
      .slice(0, 6)
      .map(compactFoodOption),
    currentIds: cited.map((p: any) => sourceKey(p.sourceUrl)),
    shownIds: [
      ...new Set([
        ...(previous.shownIds || []),
        ...shown.map((p: any) => sourceKey(p.sourceUrl)),
      ]),
    ].slice(-10),
    requestedTime:
      requested == null
        ? null
        : `${String(Math.floor(requested / 60)).padStart(2, "0")}:${String(requested % 60).padStart(2, "0")}`,
    activeTopic: "warmup",
  };
  return base(
    records,
    "outing-food",
    s.constraints.outing?.anchor &&
      (/station/i.test(s.question) ||
        /^(?:westgate|kirkgate)[?.!\s]*$/i.test(s.question))
      ? "station-food-v1"
      : "outing-food-v2",
    {
      outing,
      window,
      plan,
      party,
      closed: !shown.length && cited.length > 0,
      anchor: context,
      chocolateUnknown,
      allRecords: [
        ...s.resultCards.filter((r: any) => r.entityType === "event"),
        ...records,
      ],
      selectedId: named.length && records[0] ? records[0].id : s.selectedId,
      selectedName:
        named.length && records[0] ? records[0].title : s.selectedName,
    },
  );
}
function publishedFood(
  s: ConversationState,
  messages: any[],
  provided: any = null,
): Retrieval | null {
  const query = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content)
    .join("\n");
  const constraint =
    s.constraints.time || readers.requestedPlaceTimeConstraint(messages);
  const result =
    provided ||
    knowledge.publishedFoodRecommendation(
      query,
      constraint,
      s.operation === "more" ||
        /other|more|another|alternatives/i.test(s.question)
        ? s.resultCards.flatMap((r) =>
            r.providerIds?.length ? r.providerIds : [r.id],
          )
        : [],
      s.constraints.coffeeRequired,
    );
  if (!result) return null;
  const g = guidance(result, "published-place-options")!;
  if (/nearby|near me|close by/i.test(s.question))
    g.records[0].fields.content +=
      "\n\nWhere are you starting from? I haven’t checked walking distances.";
  const places = result.places.map((p: any) =>
    canonicalise(
      { ...p, title: p.name, sourceUrl: p.source, openingHours: p.hours },
      "place",
    ),
  );
  g.context = {
    ...g.context,
    lastIntent: "food.open_at",
    time: constraint,
    coffeeRequired: s.constraints.coffeeRequired,
    allRecords: places.length ? places : s.resultCards,
    recordsReplace: places.length > 0,
  };
  return g;
}
function reviewedCityDrink(s: ConversationState): Retrieval | null {
  if (!strictPlaceEvidence(s.question) || s.restrictions.length ||
      /\b(?:away from|not near|instead of|anywhere else|another|other than|avoid|before|after)\b/i.test(s.question) ||
      s.needs.some(n => n !== "hot_chocolate")) return null;
  const known = s.resultCards.find(c => c.id === s.constraints.eventFocus?.id);
  const market = known?.title === "Wakefield Christmas Market" ||
    s.selectedName === "Wakefield Christmas Market";
  const central = !s.area || s.area === "Wakefield city centre";
  if (!central || (!market && s.area !== "Wakefield city centre")) return null;
  if (known && !market && known.venue !== "Theatre Royal Wakefield" && known.venue !== "Wakefield Museum") return null;
  const date = s.weekday && s.dateRange ? weekdayInWindow(s.weekday, s.dateRange) :
    s.dateRange?.kind === "day" ? s.dateRange.start : null;
  const minute = outingTime(s.question, false);
  const matches = reviewedHotChocolate({date, minute, today:londonCalendar().today});
  if (!matches.length) return null;
  const records = matches.map(p => canonicalise({
    title: p.name, address: p.address, sourceUrl: p.hoursUrl, menuSourceUrl: p.menuUrl,
    branchMenuEvidence: p.branchMenuEvidence, opens: p.opens, closes: p.closes, minute: p.minute,
    services: ["hot_chocolate"]
  }, "place"));
  return base(records, "strict-hot-chocolate", "reviewed-branch-menu-hours",
    { recordsReplace: false, allRecords: [...s.resultCards, ...records], date });
}
// Distinct trading names at one full address may be co-located or one may be
// stale. Keep unit numbers in the comparison and don't guess which is current.
function openFoodAddress(address: unknown) {
  const parts = String(address || "").split(",").map(identityText).filter(Boolean);
  const raw = parts.join(" ").replace(/\b(?:united kingdom|uk)$/, "").trim();
  if (!/\d/.test(parts[0] || "") || !/\b[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}$/.test(raw)) return "";
  return raw.replace(/\b(?:st|rd|ln|ave|ct|sq)\b/g, x =>
    ({st:"street", rd:"road", ln:"lane", ave:"avenue", ct:"court", sq:"square"})[x] || x);
}
const unresolvedWoodStreetTradingName = (p: any) =>
  /^16 wood street wakefield wf1\s*2ed$/.test(openFoodAddress(p.address)) &&
  /^(?:woodys|munchiz)(?: wakefield)?$/.test(identityText(p.name));
const qubanaContact = "https://www.qubana.co.uk/contact";
const reviewedQubana = (p: any) => identityText(p.name) === "qubana" &&
  /^1 3 wood street wakefield wf1\s*2el$/.test(openFoodAddress(p.address));

async function food(s: ConversationState, messages: any[]): Promise<Retrieval> {
  let working = s;
  if (s.constraints.eventFocus?.id && !selectedOuting(oldState(s)) && !theatreDrinkContext(s)) {
    const hydrated = await eventDetail(
      { ...s, operation: "hours", selectedId: s.constraints.eventFocus.id },
      messages,
    );
    const updated = {
      ...s,
      resultCards: hydrated.context?.allRecords || s.resultCards,
      constraints: {
        ...s.constraints,
        eventFocus: hydrated.context?.eventFocus || s.constraints.eventFocus,
        outing: hydrated.context?.outing || s.constraints.outing,
      },
    };
    if (hydrated.mode==="event-closed") return hydrated;
    if (!selectedOuting(oldState(updated)) && !theatreDrinkContext(updated))
      return base(
        hydrated.records.filter((r) => r.entityType === "event"),
        "outing-unavailable",
        "outing-context-unavailable",
        { recordsReplace: false,
          eventFocus: hydrated.context?.eventFocus,
          outing: hydrated.context?.outing,
          allRecords: hydrated.context?.allRecords || s.resultCards,
          missingFinish: hydrated.records.some((r:any)=>r.fields?.parser==="theatre-session"&&!r.fields?.refreshFailed&&r.start&&!r.end) },
      );
    working = updated;
  }
  const outing = await outingFood(working, messages);
  if (outing) return outing;
  const cuisine = s.constraints.cuisine;
  if (cuisine === "greek" && s.area === "Pontefract" && s.operation!=="more" && s.constraints.diningStyle !== "restaurant" &&
      !s.placeTime && !s.weekday && !s.timeWindow && !s.restrictions.length) {
    return guidance({
      reply:"In Pontefract, Gillygate Fisheries lists chicken gyros on its own takeaway menu. It’s a takeaway option, not a verified sit-down Greek restaurant. Check the venue’s menu before you go or order.",
      sources:[{title:"Gillygate Fisheries’ own menu",url:"https://gillygatefisheries.co.uk/delivery"}],
    },"reviewed-pontefract-gyros")!;
  }
  const strict = strictPlaceEvidence(s.question);
  if (!strict && !s.constraints.checkedOpenSearch && s.lastIntent === "food.open_at")
    return (
      publishedFood(s, messages) ||
      base([], "place-list", "published-place-options")
    );
  if (!strict && (s.selectedName || s.selectedId)) {
    const named = await namedPlace(s);
    if (named) return named;
  }
  const needs = s.needs.length ? s.needs : ["coffee"];
  const requested = s.placeTime;
  const restaurantOnly = s.constraints.restaurantSearch === true && needs.length === 1 && needs[0] === "food";
  const currentRestaurantSearch = restaurantOnly && requested?.mode === "now" && s.constraints.checkedOpenSearch === true;
  const nowDining = currentRestaurantSearch &&
    ["sit-down","takeaway"].includes(s.constraints.nowDining) ? s.constraints.nowDining : null;
  const coffeeStreets = foodStreets(s.constraints.coffeeStreets);
  const scopedCentres = s.area === "Wakefield city centre" ? foodCentres(s.constraints.coffeeCentres) : [];
  const coffeeLocation = s.area && s.area === s.constraints.coffeeLocation ? s.area : null;
  const checkedCoffeeNow = requested?.mode === "now" && s.constraints.checkedOpenSearch === true &&
    needs.length === 1 && needs[0] === "coffee";
  const lateCoffee = requested?.mode === "after" && Number(requested.hour) >= 17 &&
    needs.length === 1 && needs[0] === "coffee" && /\b(?:coffee shops?|caf[eé]s?)\b/i.test(s.question) &&
    !s.selectedId && !s.constraints.eventFocus && !s.constraints.outing?.anchor;
  const clock = new Date();
  const today = londonCalendar(clock).today;
  const weekdayIndex = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(
    new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",weekday:"short"}).format(clock)
  );
  const afterToday = lateCoffee && (!s.dateRange || (s.dateRange.kind === "day" && s.dateRange.start === today)) &&
    (requested?.day == null || requested.day === weekdayIndex) &&
    !/\b(?:tomorrow|next|weekend|week)\b/i.test(s.question);
  const checkedCoffee = checkedCoffeeNow || lateCoffee;
  const localHour = +new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",hour:"2-digit",hourCycle:"h23"}).format(clock);
  const eveningCoffee = lateCoffee || (checkedCoffeeNow && (localHour >= 17 || localHour < 6));
  const localCalder = s.area === "Calder Park and Durkar";
  const hasSubtype = /\b(?:independent|dog|accessible|step[- ]free|wheelchair|kids?|child|outdoor|cheap|quiet|vegan|halal|menu|allerg\w*|gluten|decaf|drive[- ]?(?:through|thru)|not|only)\b/i.test(s.question);
  const checkCalder = (checkedCoffeeNow || afterToday) && (!s.area || localCalder) && !coffeeStreets.length &&
    !scopedCentres.length && !s.restrictions.length && !hasSubtype &&
    (afterToday || localCalder || localHour >= 16);
  const operatorHours = checkCalder ? checkedCalderParkCoffee(clock, afterToday ? Number(requested?.hour)*60+Number(requested?.minute||0) : undefined) : Promise.resolve(null);
  const timing =
    requested?.mode === "now"
      ? " open now"
      : requested?.hour != null
        ? " " +
          (requested.mode === "after" ? "after" : "at") +
          " " +
          String(requested.hour).padStart(2, "0") +
          ":" +
          String(requested.minute || 0).padStart(2, "0")
        : "";
  const query = `Where can I get ${needs.map((n) => (n === "hot_chocolate" ? "hot chocolate" : n === "dessert" ? "dessert" : n === "snack" || n === "food" ? "food" : n)).join(" and ")}${s.area ? " in " + s.area : " in Wakefield"}${s.weekday ? " on " + s.weekday : ""}${timing}?`;
  let context: any = await (readers.fetchWakefieldDistrictPlacesContext as any)(
    [{ role: "user", content: query }],
    {
      ...s,
      constraints: { ...s.constraints, coffeeDiscovery: { area: s.area } },
    },
    { area: s.area, needs, restaurantOnly, cuisine, nowDining, checkedCoffee: afterToday || checkedCoffeeNow, timeConstraint: s.placeTime, coffeeStreets, coffeeLocation, coffeeCentres: scopedCentres },
  );
  if (needs.includes("hot_chocolate"))
    context = await verifyHotChocolate(context);
  const checkedPlaces = (context?.places || [])
    .filter(
      (p: any) =>
        p.businessStatus === "OPERATIONAL" &&
        p.serviceVerified === true &&
        (!strict || (
          Boolean(context.constraint) && p.timeMatch === true &&
          Boolean(p.weekdayDescriptions?.length) && Boolean(p.hotChocolateSource)
        )) &&
        (context.constraint ? p.timeMatch === true : p.timeMatch !== false),
    );
  const premises = new Map<string, Set<string>>();
  if (currentRestaurantSearch) for (const p of checkedPlaces) {
    const addr = openFoodAddress(p.address);
    if (!addr) continue;
    const names = premises.get(addr) || new Set<string>();
    names.add(identityText(p.name));
    premises.set(addr,names);
  }
  let records: CanonicalRecord[] = checkedPlaces
    .filter((p: any) => (!checkedCoffee || coffeeShopCategory(p)) && (!eveningCoffee || !cornerKitchenUnverifiedEvening(p)) && (!currentRestaurantSearch || ((premises.get(openFoodAddress(p.address))?.size ?? 0) < 2 && !unresolvedWoodStreetTradingName(p))) &&
      (nowDining === "sit-down" ? p.dineIn === true || p.dineIn == null && reviewedQubana(p) :
       nowDining === "takeaway" ? p.takeout === true : true))
    .map((p: any) =>
      canonicalise(
        {
          ...p,
          title: p.name,
          ...(currentRestaurantSearch && reviewedQubana(p) ? {centreReason:"Sit-down restaurant. Its own site lists restaurant booking hours separately from bar hours."} : {}),
          sourceUrl: currentRestaurantSearch && reviewedQubana(p) ? qubanaContact : p.googleMapsUri || p.websiteUri,
          openingHours: p.weekdayDescriptions,
          services: [
            ...(p.servesCoffee ? ["coffee"] : []),
            ...(p.servesLunch || p.servesDinner ? ["food", "snack"] : restaurantOnly ? ["food"] : []),
            ...(p.servesDessert ? ["dessert"] : []),
            ...(p.hotChocolateVerified ? ["hot_chocolate"] : []),
          ],
        },
        "place",
      ),
    );
  records = records.filter((r: any) =>
    needs.every((n) => r.services.includes(n)),
  );
  let streetFallback = false;
  if (!records.length && coffeeStreets.length && s.area && !strict &&
      !requested && !s.weekday && !s.timeWindow &&
      !/\b(?:open|closed|hours|today|tomorrow|tonight|weekend)\b/i.test(s.question) &&
      s.operation !== "hours" && s.restrictions.length === 0) {
    // If the street-specific provider search misses, reuse recent, already
    // checked cards in this chat. Never reuse them as opening-hours evidence.
    const now = Date.now();
    const sameStreet = (r: {address?: string | null; postcode?: string | null}) =>
      onFoodStreet([r.address, r.postcode].filter(Boolean).join(", "), coffeeStreets, s.area!);
    const closed = new Set<string>((context?.places || [])
      .filter((p: any) => /^CLOSED/.test(p.businessStatus || ""))
      .map((p: any) => canonicalise({...p,title:p.name},"place").id));
    const seen = new Map<string, CanonicalRecord>();
    for (const r of s.resultCards) {
      const age = now - Date.parse(r.checkedAt);
      if (r.entityType !== "place" || !r.sourceUrl || !sameStreet(r) ||
          !Number.isFinite(age) || age < 0 || age > 10 * 60 * 1000 ||
          closed.has(r.id) || !needs.every(n => r.services?.includes(n))) continue;
      seen.set(r.id, {...r, openingHours:null});
    }
    if (needs.length === 1 && needs[0] === "coffee") {
      // Small, reviewed catalogue of branch/service facts (not hours).
      // Review: 8 Dec 2026, operator's site or Experience Wakefield listing.
      const reviewedStreetCafes = new Set(["AW-001", "AW-031", "AW-032", "AW-035"]);
      for (const p of PLACES) {
        if (!reviewedStreetCafes.has(p.id) || !sameStreet(p)) continue;
        const r = canonicalise({...p, title:p.name, sourceUrl:p.source,
          openingHours:null, services:["coffee"], sourceTitle:p.name + " - published venue listing"}, "place");
        if (!seen.has(r.id) && !closed.has(r.id)) seen.set(r.id, r);
      }
    }
    records = [...seen.values()];
    streetFallback = records.length > 0;
  }
  let centreFallback = false;
  if (scopedCentres.length && !strict && !requested && !context?.constraint &&
      !s.timeWindow && !s.weekday && s.operation !== "hours" && !s.restrictions.length &&
      !/\b(?:open|closed|hours|today|tomorrow|tonight|weekend)\b/i.test(s.question)) {
    const identity = (v: any) =>
      foodCentreForBranch(v.name || v.title,v.address || "") + "|" + foodBranchName(v.name || v.title);
    const existing = new Set(records.map(identity));
    const closed = new Set((context?.closedPlaces || []).map(identity));
    for (const p of reviewedCentreCafes) {
      const centre = foodCentreAt(p.address);
      const available = p.servesFood ? ["coffee","food"] : ["coffee"];
      if (!centre || !scopedCentres.includes(centre) || !needs.every(n=>available.includes(n)) ||
          existing.has(identity(p)) || closed.has(identity(p))) continue;
      records.push(canonicalise({...p,title:p.name,sourceUrl:p.source,
        centreReason:p.reason,openingHours:null,services:available}, "place"));
      centreFallback = true;
    }
  }
  const calder = await operatorHours;
  const negativeCalder = [...(context?.closedPlaces || []),...(context?.places || [])].some((p: any) =>
    isCalderParkCoffee(p) && (checkedCoffeeNow && p.openNow === false || /^CLOSED/.test(p.businessStatus || "")));
  if (calder && !negativeCalder) {
    const branch = canonicalise({...calderParkCoffee,services:["coffee"],centreReason:calder.text,
      sourceTitle:"Starbucks published store hours",publishedCoffeeHours:true},"place");
    records = [branch,...records.filter(r=>!isCalderParkCoffee(r))];
  }
  if (checkedCoffee && !s.area) {
    // Lead with the city and its outskirts, then keep district choices.
    const city = (r: any) => /^WF[12]\d[A-Z]{2}$/.test(r.postcode || "");
    const branch = records.find(r=>r.fields.publishedCoffeeHours);
    const remainder = records.filter(r=>r!==branch);
    const cityPicks = remainder.filter(city).slice(0,branch ? 1 : 2);
    records = [...(branch ? [branch] : []),...cityPicks,...remainder.filter(r=>!cityPicks.includes(r))];
  }
  if (s.operation === "more")
    records = records.filter(
      (r: any) => !s.constraints.coffeeDiscovery?.shownIds?.includes(r.id),
    );
  if (s.operation === "hours" && s.viewIds.length)
    records = records.filter((r: any) => s.viewIds.includes(r.id));
  if (restaurantOnly && !cuisine && !records.length && !requested && !s.weekday && !s.timeWindow && !s.restrictions.length &&
      !coffeeStreets.length && !scopedCentres.length && (!s.area || s.area === "Wakefield city centre")) {
    const reviewed = new Set(["AW-R011","AW-R004","AW-R008","AW-R010"]);
    const shown = new Set(s.operation === "more" ? s.constraints.coffeeDiscovery?.shownIds || [] : []);
    const closed = new Set((context?.closedPlaces || []).map((p:any) => identityText(p.name)));
    records = PLACES.filter(p=>reviewed.has(p.id) && p.source && !closed.has(identityText(p.name)))
      .map(p=>canonicalise({...p,title:p.name, sourceUrl:p.source, centreReason:p.type, openingHours:null, services:["food"]},"place"))
      .filter(r=>!shown.has(r.id));
  }
  const isPontefractShortlist = s.area === "Pontefract" && (!coffeeLocation || coffeeLocation === "Pontefract") && !coffeeStreets.length &&
    !scopedCentres.length && !strict && !requested && !s.weekday && !s.timeWindow &&
    !s.restrictions.length && needs.length===1 && needs[0]==="coffee" && s.operation!=="hours";
  if (isPontefractShortlist && !records.length && !hasSubtype && !s.dateRange &&
      !s.freeOnly && !s.paidOnly && !s.family && s.operation !== "more" &&
      !/\b(?:now|open|later|tonight|work|laptop|prams?|wifi|wi-fi|parking|budget|under|near me)\b|£/i.test(s.question)) {
    const excluded = [...(context?.closedPlaces || []), ...(context?.places || [])
      .filter((p:any) => /^CLOSED/.test(p.businessStatus || ""))];
    const reviewed = [
      {name:"DJ’s Cafe/Patisserie", match:/^dj.?s\b/i,
        url:"https://www.google.com/maps/search/?api=1&query=DJ%27s%20Cafe%20Pontefract&query_place_id=ChIJRWdECEpqeUgRw6gZtpcuw4Y",
        reason:"for coffee and a pastry in Mauds Yard"},
      {name:"Cromwells", match:/^cromwell/i, url:"https://www.cromwellsofpontefract.com/menu",
        reason:"for a sit-down meal and a house coffee blend from local roaster RECENT"},
    ].filter(cafe => !excluded.some(p => cafe.match.test(p.name)));
    if (reviewed.length) return guidance({
      reply:"I’d start in Mauds Yard, Pontefract."+
        "\n\n"+reviewed.map(cafe=>"["+cafe.name+"]("+cafe.url+") "+cafe.reason+".").join("\n\n")+
        "\n\nI couldn’t confirm current hours or parking. Check before setting off.\n\nAre you after coffee and cake or a sit-down meal?",
      sources:reviewed.map(cafe=>({title:cafe.name,url:cafe.url})),
      choices:["Coffee shops open now in Pontefract","Places to eat in Pontefract"],
    },"district-coffee-guide-v1")!;
  }
  if (isPontefractShortlist && records.some(pontefractCoffeeEvidence)) {
    records = [...records].sort((a:CanonicalRecord,b:CanonicalRecord)=>
      (pontefractCoffeeEvidence(a)?.rank ?? 100)-(pontefractCoffeeEvidence(b)?.rank ?? 100)).slice(0,3);
  }
  if (scopedCentres.length) {
    const perCentre = scopedCentres.length === 1 ? 5 : 2;
    records = scopedCentres.flatMap(centre =>
      records.filter((r: CanonicalRecord) => foodCentreForBranch(r.title,r.address || "") === centre).slice(0, perCentre));
  } else records = records.slice(0, 5);
  if (
    !cuisine && !strict && !s.constraints.checkedOpenSearch && !records.length && !coffeeStreets.length && !scopedCentres.length && !coffeeLocation &&
    needs.some((n) => ["food", "dessert"].includes(n)) &&
    !needs.includes("hot_chocolate")
  ) {
    const result = knowledge.publishedFoodRecommendation(
      s.question,
      readers.requestedPlaceTimeConstraint(messages),
      s.operation === "more" ||
        /other|more|another|alternatives/i.test(s.question)
        ? s.resultCards.flatMap((r) =>
            r.providerIds?.length ? r.providerIds : [r.id],
          )
        : [],
      s.constraints.coffeeRequired,
    );
    const g = publishedFood(s, messages, result);
    if (g) return g;
  }
  if (cuisine && !records.length && !s.constraints.checkedOpenSearch) return guidance({
    reply:`I couldn’t verify a ${cuisine[0].toUpperCase()+cuisine.slice(1)} food option ${s.area?"in "+s.area:"in the Wakefield district"} from the listings I checked. That doesn’t mean there isn’t one. I can check another town if you’d like.`,
    sources:[],
  },"scoped-cuisine-no-match")!;
  return base(records, "place-list", "coffee-discovery-v1", {
    strict,
    coffeeStreets,
    scopedCentres,
    centreFallback,
    streetFallback,
    placeTime: requested,
    nowDining,
    checkedCoffeeNow,
    lateCoffee,
    pontefractShortlist: isPontefractShortlist,
    coffeeDiscovery: {
      area: s.area,
      hotChocolate: needs.includes("hot_chocolate"),
      nowOnly: context?.constraint?.mode === "now",
      shownIds: [
        ...new Set([
          ...(s.constraints.coffeeDiscovery?.shownIds || []),
          ...records.map((r: any) => r.id),
        ]),
      ].slice(-40),
    },
    lastIntent: "food.discovery",
  });
}
function registeredKnowledge(
  s: ConversationState,
  messages: any[],
): Retrieval | null {
  const legacy = oldState(s),
    q = s.question;
  const factories = [
    () => knowledge.foodSpecificFollowUp(q, legacy),
    () => knowledge.nightlifeRecommendation(q, legacy),
    () => knowledge.districtThaliDiscovery(q),
    () => knowledge.namedDiningThaliFollowUp(q, messages),
    () => knowledge.namedDiningServiceFollowUp(q, messages),
    () => knowledge.namedDiningFollowUp(q, messages),
    () => knowledge.familyDistrictStarter(q),
    () => knowledge.undatedCityCentreArtsPlan(q),
    () => knowledge.familyPlanFollowUp(q, legacy),
    () => knowledge.cityItineraryFollowUp(q, legacy),
  ];
  for (const factory of factories) {
    const result = factory();
    if (result) return guidance(result, "canonical-place-starter")!;
  }
  return null;
}
async function localGuidance(
  s: ConversationState,
  messages: any[],
): Promise<Retrieval> {
  const legacy = oldState(s),
    q = s.question;
  const safety = requirementAnswer(q, legacy);
  if (safety) return guidance(safety)!;
  const navigation = chatNavigation(q, legacy, messages);
  if (navigation) return guidance(navigation)!;
  if (/pharmac\w*/i.test(q)) {
    const asda = /asda/i.test(q),
      named = asda || /sainsbury/i.test(q);
    const u = named
      ? asda
        ? "https://storelocator.asda.com/yorkshire-%26-humber/wakefield/asdale-road"
        : "https://stores.sainsburys.co.uk/2258/wakefield-marsh-way"
      : "https://www.nhs.uk/service-search/pharmacy/find-a-pharmacy";
    return guidance(
      {
        reply: named
          ? `I haven’t verified the pharmacy-counter hours at ${asda ? "ASDA Wakefield Superstore" : "Sainsbury’s Wakefield Marsh Way"}. [Check its exact branch page](${u}). Store opening hours do not establish pharmacy service.`
          : `I couldn’t verify a pharmacy near Trinity Walk covering your requested time. [Use the NHS pharmacy finder](${u}) for current branch information. How far can you travel?`,
        sources: [
          {
            title: named ? "Official branch page" : "NHS pharmacy finder",
            url: u,
          },
        ],
      },
      named ? "named-pharmacy-v1" : "pharmacy-local-unverified-v1",
    )!;
  }
  if (
    /(?:cathedral|wakefield).*?(?:ysp|yorkshire sculpture park)|(?:ysp|yorkshire sculpture park).*?cathedral/i.test(
      q,
    )
  )
    return guidance(
      {
        reply:
          "Check [YSP’s getting-here guide](https://ysp.org.uk/visit-us/getting-here) and [West Yorkshire Metro](https://www.wymetro.com/) for your travel date, boarding stop and last return. I haven’t confirmed a current departure time or walking connection from the Cathedral.",
        sources: [
          {
            title: "YSP getting-here guide",
            url: "https://ysp.org.uk/visit-us/getting-here",
          },
          { title: "West Yorkshire Metro", url: "https://www.wymetro.com/" },
        ],
        constraints: {
          journey: {
            origin: "Wakefield Cathedral",
            destination: "Yorkshire Sculpture Park",
          },
        },
      },
      "ysp-route-v1",
    )!;
  const activity = await activityDiscovery(q, legacy);
  if (activity) return guidance(activity)!;
  const known = registeredKnowledge(s, messages);
  if (known) return known;
  if (/\bBSL\b/i.test(q))
    return guidance(
      { reply: "BSL stands for British Sign Language.", sources: [] },
      "glossary",
    )!;
  return base([], "clarify", "clarification");
}
export async function queryAndFilterCanonicalRecords(
  state: ConversationState,
  delta: TurnDelta,
  messages: any[],
): Promise<Retrieval> {
  if (typeof delta.requirements?.faithMode === "string") return guidance(faithAnswer(state),"faith-signposts-v1")!;
  if (typeof delta.requirements?.essentialMode === "string") return guidance(essentialAnswer(delta.requirements.essentialMode,state),"essential-services-v1")!;
  if (typeof delta.requirements?.residentMode==="string") return guidance(await residentAnswer(delta.requirements.residentMode,state),"district-resident-v2")!;
  if (delta.requirements?.unverifiedVenueLabel) return guidance({
    reply:"I couldn’t verify a listing for “"+delta.requirements.unverifiedVenueLabel+"” in the Wakefield district. If you know the street or have the venue’s own page, that can help identify it.",
    sources:[],
  },"unverified-named-venue")!;
  if (delta.requirements?.openKindClarification) return guidance({
    reply:"Are you looking for somewhere to eat, a café, or something else? Tell me which part of Wakefield if you have an area in mind.",
    sources:[],
  },"open-kind-clarification")!;
  if (delta.requirements?.alreadyDistrictFoodSearch) return guidance({
    reply:"I’ve already checked across the Wakefield district. If you want somewhere outside it, tell me which town or city you mean.",
    sources:[],
  },"food-district-scope")!;
  if (delta.requirements?.checkedOpenSearch) return food(state,messages);
  if (typeof delta.selectedId === "string" && /^AW-R01[2-5]$/.test(delta.selectedId)) {
    const result = await namedPlace(state);
    if (result) return result;
  }
  if (delta.requirements?.namedMenuRequest) return guidance(namedMenuAnswer(state.constraints.namedMenuRequest))!;
  if (delta.requirements?.contextualBooking)
    return guidance(bookingSignpost(contextualBooking(state),/\byou\b.*\b(?:book|reserve)\b/i.test(state.question)))!;
  if (delta.requirements?.incompleteWhere) return base([], "clarify", "incomplete-local-question",{recordsReplace:false});
  if (delta.requirements?.trustAside) {
    const trust = trustAnswer(state.question, state);
    if (trust) return guidance(trust)!;
  }
  if (state.operation === "clarify" && /heading to/i.test(state.question))
    return base([], "destination", "incomplete-destination", {
      recordsReplace: false,
    });
  if (state.operation === "ack")
    return base([], "ack", "outing-acknowledgement", { recordsReplace: false });
  // Registered local knowledge is data compiled from reviewed references. It
  // cannot call the prose model; it is still bound and rendered by stages 4.
  const safe = requirementAnswer(state.question, oldState(state));
  if (safe) return guidance(safe)!;
  if (state.selectedId === "AW-R011" && delta.selectedId === "AW-R011" && state.operation === "detail") {
    const named = await namedPlace(state);
    if (named) return named;
  }
  if (selectedLocalPlace(state) && ["hours", "parking"].includes(state.operation) &&
      !state.constraints.outing?.anchor && !state.constraints.eventFocus &&
      !strictPlaceEvidence(state.question)) {
    const place = await namedPlace(state);
    if (place) return place;
  }
  if (delta.requirements?.visitMode)
    return guidance(visitIdeas(state), "district-visit-guide-v1")!;
  if (delta.requirements?.localActivities)
    return guidance(localActivitiesAnswer(state.constraints.localActivities))!;
  const districtMode = delta.requirements?.districtGuideMode;
  if (districtMode === "sport" && state.constraints.sportGuide)
    return guidance(await sportGuide(state.constraints.sportGuide), "district-sport-guide-v1")!;
  if (districtMode === "food" || districtMode === "culture")
    return guidance(foodAndCultureGuide(districtMode), "district-guide-v1")!;
  if (state.constraints.pendingStation)
    return base([], "station-choice", "station-choice", {
      recordsReplace: false,
    });
  if (
    !strictPlaceEvidence(state.question) &&
    !state.constraints.cuisine &&
    !["events"].includes(state.topic) &&
    !state.constraints.outing?.eventId &&
    !state.constraints.outing?.anchor
  ) {
    const k = registeredKnowledge(state, messages);
    if (k) return k;
  }
  if (state.topic === "food" && !state.constraints.cuisine) {
    const checked = reviewedCityDrink(state);
    if (checked) return checked;
  }
  const providers: Record<
    string,
    (s: ConversationState, m: any[]) => Promise<Retrieval>
  > = {
    events,
    food,
    guide: localGuidance,
    activities: localGuidance,
    services: localGuidance,
    general: localGuidance,
  };
  return providers[state.topic](state, messages);
}
