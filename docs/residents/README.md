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
