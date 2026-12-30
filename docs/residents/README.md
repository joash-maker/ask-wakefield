# Residents First

## 30 December 2026 baseline

The [40 live replies](2026-12-30-live.csv) came from the production chat on revision f2fccc8, before PR 19. The same [20 questions](questions.json) ran once with a fresh chat per question and once as a single conversation, retaining the signed state and message history. Question 1 combines the two bin questions. The timings include network time.

| Mode | Pass | Fail | Failure rate |
| --- | ---: | ---: | ---: |
| Fresh | 5 | 15 | 75% |
| Continuing | 4 | 16 | 80% |

Count a useful recommendation or a relevant direct referral with practical detail as a pass. A generic homepage, an invented detail, a wrong context or an unanswered essential requirement fails. These rates include incomplete and misleading answers as well as empty results. For example, the gallery reply omitted the requested hours. The rainy-day answer included Wakefield Museum on 31 December, during its [published closure](https://museumsandcastles.wakefield.gov.uk/visit/wakefield-museum/plan-your-visit-to-wakefield-museum/). The Horbury directory and leisure timetable links earned referral passes.

The continuing chat introduced one additional failed question. The Sunday parking search left a city-centre and free-only filter on the weekend events question. The same filter also affected the gallery search. The gallery then carried over to the Saturday family plan.

## January checks

Use a separate denominator of 20 for each mode. Two failures meet the numerical ceiling but equal 10%. One or zero meets the stricter percentage target. Keep incomplete technical runs separate. Compare the Sunday 31 January review with this live baseline and record the production revision at each check.

The three targeted changes cover Sunday parking and its filter leakage, school dates, and warm spaces. The winter support query received priority because an unhelpful reply can leave someone without a warm place to go. The other failed topics remain in the audit. The five general chat rules also apply across questions. Local test results do not replace a production score.

## First 30 places

[Core places](core-30.csv) uses one row per destination. The town is the locality or official postal town, so Fairburn Ings appears under Castleford. Walton Colliery Nature Park has public access. Xscape has one entry at centre level. Its individual operators need separate checks.

Bands cover the named visit or activity for a resident. Free includes conditional local admission where stated. £ is up to £10 and ££ is over £10 for the specified adult visit. Car parking is separate. Unknown means the source did not establish a single band or the charge depends on what you choose. A missing parking detail does not imply free parking.

Additional official evidence for individual fields includes [Cathedral visits](https://www.wakefieldcathedral.org.uk/visit-us/tours/), [Pontefract admission](https://www.pontefract-races.co.uk/admission-prices/), [mining museum admission](https://www.ncm.org.uk/about-us/) and [Aspire pay and play](https://www.wakefield.gov.uk/sport-and-leisure/aspire-memberships-and-prices/pay-and-play-at-aspire-facilities). Review holiday exceptions before using these rows for a dated recommendation.

The next collection round should start with Ossett, Horbury, Normanton, Featherstone, Knottingley, Hemsworth and South Kirkby, then bring Castleford up to five. Verify each new entry on its own official page.

## Phase 2 from 30 December 2026

The January protocol below replaces the original pass/fail rules. Muse corrected the post-release rainy-day answer to red in both modes because the museums were closed on 31 December. The corrected historical figure is 10/20 in each mode before three-grade review. It is not a green score.

Run the same [20 enquiries](questions.json) every Sunday at 16:30 Europe/London. Start a new session for each fresh question. Then run all 20 in order in one new session, retaining history and signed state. Record the revision, London date, exact replies, working source pages and the reason for each grade. Report the three totals separately for each mode. Flag incomplete runs.

- 🟢 Pass requires a relevant answer a resident can act on, including the requested practical details.
- 🟠 Partial covers relevant leads that still require research. A directory cannot answer a request for a named local group. Q3 and Q17 need current detail in the reply.
- 🔴 Fail covers dead ends, wrong context, repeats when new ideas were requested, invented facts, wrong dates and closed venues. Fix misleading replies first, before the next Sunday run.

On 31 January 2027 judge each mode against 18 greens out of 20. Automated assertions do not assign grades.

### Updating evidence

The [growing directory (initial target 100 records)](../../lib/residents/core-100.csv) and [source register](../../lib/residents/sources.csv) compile into the chat at build time. Keep one physical line per entry and preserve column order. Use the operator or council page. Record the review date only after checking it. Missing evidence is stripped from the runtime. A free car park does not imply free entry. A Wi-Fi service does not establish a laptop policy. The mobile library stops are distinct locations, not permanent branches.

Check each register entry on its stated rhythm. These are review intervals, not automated refresh jobs. The health walks, library events and Sun Lane class readers request dated pages at enquiry time. Check the swimming widget separately if sessions are not in the public timetable. Review the operator notices, holiday rules in residentCalendar.ts and residentSources.ts, and each dated fixture before publishing an update. Check cancellations, grounds versus visitor centres and café hours separately. Never project a season into the next year. The current fixture snapshot runs through 5 February for Trinity and 6 February for Tigers. Add confirmed later games before then.

The [holiday table](https://www.wakefield.gov.uk/contact-wakefield-council/christmas-and-new-year-opening-times) overrides recurring listings such as Featherstone Storytime on 31 December. Check [museum reopening notices](https://museumsandcastles.wakefield.gov.uk/visit/wakefield-museum/plan-your-visit-to-wakefield-museum/) separately. Do not treat the end of the council table as proof of reopening.

Run `npm run typecheck` and `npm test` after edits. The resident Phase 2 test replays both modes with simulated retrieval and checks the calendar, expired kick-offs, service interruptions, venue filtering, cost detail and suggestion history.

### Phase 2.1 follow-up checks

Keep these outside the 20-question scores. After both runs, use a fresh conversation for each pair, carrying history and the signed state within the pair.

| Start | Reply | Check |
| --- | --- | --- |
| Q14 | Wakefield | Named city facilities, practical hours, current holiday exception, no repeated town question |
| Q14 | Pontefract | Local details, no Wakefield city-centre carry-over |
| Q10 | Tomorrow | Same accessible walk requirement, date checked before a café is recommended |
| Q14 | Horbury | Use the library’s shorter hours |
| Q14 | Knottingley | Identify Ferrybridge as a different place and flag unknown session times |
| Q10 | Saturday | Keep the walk and check the café for that date |
| Q12 | What about Knottingley instead? | Switch towns and keep the toddler group request |
| Q19 | Not those — something different | Type the rejection and compare the new venues with the previous suggestions |

Report context handling and usefulness separately. A correct topic with no session time can still be partial. The original PR #21 follow-up run covered four town answers and Tomorrow. Muse tested a different set and found two dead ends in five, with two greens and one partial. The two runs agreed on 17 green, 3 partial and 0 red per benchmark mode.

Also try short replies to other clarifications. Record any dead ends separately. Run `node tests/invited-followups.mjs` after building the runtime to check the dated examples.

For Featherstone, use the council event filter labelled In next month. The initial seven-day view can end before the next session. Check library closures before trusting a recurring event. For Pontefract, keep the operator’s quiet-device guidance separate from guarantees about desks or sockets. Castleford’s council map is a referral. It cannot earn a green without current disruption details in the reply. A possible future feed is the [Department for Transport roadworks service](https://www.gov.uk/guidance/find-and-use-roadworks-data), which requires registration.
