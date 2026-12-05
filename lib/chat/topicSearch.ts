import * as readers from "./providers/sourceReaders.js";

// "Lantern making in Wakefield?" is a topic question. Look the topic up in the
// live listing first, and only fall back to "I can't confirm" when nothing fits.
const SKIP = new Set(
  "what whats which are there is any anything have has does where when besides other than apart from with that this about wakefield district winter summer festive christmas festival festivals event events workshop workshops making make making class classes feature features happening something good near around the for and you can how into some also local".split(
    " ",
  ),
);

export function topicWords(question: string): string[] {
  // Whatever follows "besides" or "other than" is what they don't want.
  const wanted = question.replace(/\b(?:besides|other than|apart from|aside from|except)\b.*$/i, "");
  return (wanted.toLowerCase().match(/[a-z]{4,}/g) || [])
    .filter((w) => !SKIP.has(w))
    .map((w) => w.replace(/(?:ing|s)$/, ""))
    .filter((w) => w.length >= 4);
}

const pretty = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "long",
    timeZone: "Europe/London",
  }).format(new Date(iso + "T12:00:00Z"));

const MONTHS = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const textLines = (html: string) =>
  html
    .replace(/<(?:script|style)[\s\S]*?<\/(?:script|style)>/gi, " ")
    .replace(/<\/(?:p|div|li|h\d|br|section)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

// The venue's own page is the more exact source, so read it when the listing
// links to it. Returns only what its text actually says.
async function venuePage(eventUrl: string) {
  try {
    const page = await fetch(eventUrl, { signal: AbortSignal.timeout(3000), headers: { "User-Agent": "AskWakefield/2.0 (+https://www.askwakefield.co.uk)" } });
    if (!page.ok) return null;
    const html = await page.text();
    const href = [...html.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]{0,200}?)<\/a>/gi)].find(
      (m) => /visit the website/i.test(m[2].replace(/<[^>]+>/g, " ")),
    )?.[1];
    if (!href || /experiencewakefield\.co\.uk/i.test(href)) return null;
    const venue = await fetch(href, { signal: AbortSignal.timeout(3500), headers: { "User-Agent": "AskWakefield/2.0 (+https://www.askwakefield.co.uk)" } });
    if (!venue.ok) return null;
    const lines = textLines(await venue.text());
    const dates = lines.find((l) => l.length < 200 && new RegExp(`(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \\d{1,2}(?:,| and| &)?\\s*){2,}${MONTHS}`, "i").test(l));
    const age = lines.join(" ").match(/children aged (\d{1,2}) ?(?:-|–|to) ?(\d{1,2})/i);
    const price = lines.find((l) => /^free with [^.]{3,50}$/i.test(l));
    const early = lines
      .join(" ")
      .match(new RegExp(`On ((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \\d{1,2} ${MONTHS})[^.]{0,80}?\\bstart at (\\d{1,2}(?:[.:]\\d{2})? ?(?:am|pm))`, "i"));
    if (!dates && !age && !price) return null;
    return {
      url: href,
      dates,
      age: age ? `${age[1]} to ${age[2]}` : null,
      price,
      early: early ? `On ${early[1]} it starts at ${early[2]}.` : null,
    };
  } catch {
    return null;
  }
}

export async function topicListingAnswer(question: string) {
  const words = topicWords(question);
  if (!words.length || words.length > 3) return null;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
  }).format(new Date());
  // The listing runs to many pages, so use the site's own keyword search.
  let found: any[] = [];
  try {
    const response = await fetch(
      "https://experiencewakefield.co.uk/?s=" + encodeURIComponent(words.join(" ")),
      {
        headers: { "User-Agent": "AskWakefield/2.0 (+https://www.askwakefield.co.uk)" },
        signal: AbortSignal.timeout(4500),
      },
    );
    if (response.ok) {
      const html = await response.text();
      found = (readers as any).extractExperienceListingEventCards(html, today) || [];
      if (!found.length) {
        // Markup differs from the listing page: read the event pages instead.
        const links = [
          ...html.matchAll(
            /<a[^>]+href="(https:\/\/(?:www\.)?experiencewakefield\.co\.uk\/event\/[^"#?]+)"[^>]*>([\s\S]{0,300}?)<\/a>/gi,
          ),
        ]
          .map((m) => ({ url: m[1], title: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }))
          .filter((l) => l.title && words.every((w) => l.title.toLowerCase().includes(w)))
          .slice(0, 3);
        for (const l of links) {
          const d = await (readers as any).fetchEventDetailContextByUrl(l.url, l.title);
          const c = d?.eventDetailCard;
          if (c?.startDate) found.push({ ...c, url: c.url || l.url, title: c.title || l.title });
        }
      }
    }
  } catch {}
  const hits = found
    .filter((c: any) => (c.endDate || c.startDate) >= today)
    .filter((c: any) => {
      const t = String(c.title || "").toLowerCase();
      return words.every((w) => t.includes(w));
    })
    .slice(0, 3);
  if (!hits.length) return null;
  const venue = await venuePage(hits[0].url);
  const tidy = (t: string) => t.replace(/\s+[-–]\s+/g, " to ");
  const when = (c: any) => {
    const range =
      c.endDate && c.endDate !== c.startDate
        ? `from ${pretty(c.startDate)} to ${pretty(c.endDate)}`
        : `on ${pretty(c.startDate)}`;
    const time = c.startTime
      ? `, ${c.startTime}${c.endTime ? " to " + c.endTime : ""}`
      : "";
    return range + time;
  };
  const long = (c: any) =>
    c.endDate &&
    (new Date(c.endDate).getTime() - new Date(c.startDate).getTime()) /
      86400000 >
      6;
  const first = hits[0];
  let reply: string;
  if (venue?.dates) {
    // Lead with the venue's own days, as a local would say them.
    const days = tidy(venue.dates).replace(
      /,\s*((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December))/i,
      " and $1",
    );
    reply = [
      `Yes, ${first.venue ? first.venue + " is running " : ""}${first.title} on ${days}.`,
      venue.early || "",
      venue.age ? `It’s for children aged ${venue.age}.` : "",
      venue.price
        ? `The venue says it’s ${venue.price.toLowerCase()}, so check that before you go.`
        : "I haven’t confirmed the price or booking, so check the venue’s page first.",
    ]
      .filter(Boolean)
      .join(" ");
  } else if (hits.length === 1) {
    reply =
      `Yes, ${first.title}${first.venue ? " at " + first.venue : ""} is on ${when(first)}.` +
      (long(first)
        ? " That’s the listing’s date range, so check the venue’s page for the exact days."
        : "") +
      " I haven’t confirmed the price or booking, so check the event page first.";
  } else {
    reply =
      "I found a few: " +
      hits
        .map((c: any) => `${c.title}${c.venue ? " at " + c.venue : ""}, ${when(c)}.`)
        .join(" ") +
      " I haven’t confirmed prices or booking, so check each event page first.";
  }
  return {
    reply,
    sources: [
      ...hits.map((c: any) => ({ title: c.title, url: c.url })),
      ...(venue ? [{ title: "Venue’s own page", url: venue.url }] : []),
    ],
    followups: [],
    live: true,
    verification: "topic-listing-v1",
    pipelineVersion: "unified-v1",
  };
}
