# Local discovery preview

- Exact “Ey up!” greeting, with a decorative SVG rhubarb stalk and empty alt text on both initial render and reset.
- Approved local entries and first-visit evidence live in the typed discovery catalogue for this preview; it does not read or write production Sheets. A first-visit note is displayed only with source and verified date. Knottingley’s club page supports the free indoor term-time taster, provided equipment, and swimwear and towel guidance. The enquiry link does not confirm a booking. Seasonal Pugneys prices and meeting instructions were not used; the Umbrella listing is link-only.
- Cricket, pickleball and paddlesports get distinct reviewed results, and the broad request spanning clubs, walking and community gets three sections. The signed follow-up keeps a relevant sport, town or named venue, but exits on a new topic. The guide never guarantees an available slot. “Padel” remains the separate racquet-sport route.
- Event and place chips are visitor choices rather than duplicate assistant questions. Established council signposts and published event sourcing stay intact.
- Regression coverage is in `tests/local-activities-discovery-checks.mjs`, alongside existing catalogue, continuity and browser entry-point tests.

- “Where can I play…?” defaults to district-wide discovery without a named town. Reviewed racquet and basketball venues, plus social pickleball at Minsthorpe, are included. Unknown sports get an honest local-directory fallback, not a guessed club.

## Booking follow-ups
A booking follow-up reuses the venues already in the signed conversation rather than rendering the discovery answer again. It names one official provider booking or timetable page per venue. Without a verified booking page it uses the provider's own venue page and asks the visitor to contact the venue. It does not use affiliate or aggregator booking URLs, fetch real-time availability, take bookings, or invite another identical reply.

## Named café questions
Menu and “only coffee?” questions take precedence over a location or shortlist refinement. Verified branch evidence is linked directly; unspecified items are not inferred from generic Places labels. Broad café lists group by postal locality, not by a town mentioned in a road name. District results come first, including local towns and outskirts; a named local area narrows them.
