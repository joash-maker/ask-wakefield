# Ask Wakefield city guide pilot

A narrow city-centre reliability pilot, built on the date and outing regressions in draft PR #15. The release branch and production flags are unchanged.

- First-party event sources: WX and existing district sources, plus the theatre's published sessions, the Hepworth's dated listing fields and Rutland Mills' event cards. Open-ended exhibits are not claimed to be open on individual dates. Theatre sessions come from explicit date and start-time values; the show is displayed once per day. Cancelled and sold-out sessions are excluded. The known listing aliases are deduped; conflicting hours are withheld rather than settled by the model.
- This preview uses bounded, robots-aware public reads. It won't call the production event spreadsheet; submission, listing and administration routes are read-only. Untested generic or unsupported requirements stay unconfirmed.
- Existing event identity remains attached to parking and drinks questions. The Hepworth and Theatre Royal answers link to their venue parking information. A verified minimum: date, venue and primary source, then separate checks for availability, charges or café hours.
- The registered collector can stage Rutland Mills alongside existing sources, but its cron configuration won't run in a Vercel Preview. No production collection, flags, records or permissions were changed.
- After user review, compare city-centre results against the four calendars over at least two weekends, inspect source failures and freshness, and check a real phone conversation. City-wide completeness and parity with Lokki are not claimed.

Local checks: `npm run typecheck`, `npm test`. For a production-shaped local chat probe without Sheets, enable `AW_CITY_VENUES=true` and do not set the catalogue flag. In the named Vercel Preview branch, the pilot enables itself. The live public site is unchanged.
