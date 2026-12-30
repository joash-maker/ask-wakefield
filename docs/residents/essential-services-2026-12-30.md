# Residents first: release 1, essential service signposts

Source review 30 December 2026. No claim of live availability, route departures, diagnosis, booking, completed council transactions or eligibility decisions. No personal details solicited. The reply for an actual emergency directs the person to 999 before the planning map.

| Benchmark | Scope | Evidence |
|---|---|---|
| E19 | Defibrillator planning; emergency call first | [Resuscitation Council UK](https://www.resus.org.uk/additional-guidance/guidance-defibrillators), [BHF map](https://www.defibfinder.uk/) |
| E8 | Pothole report and urgent hazard contact | [Council potholes](https://www.wakefield.gov.uk/roads-and-travel/roads/highway-maintenance/potholes-and-damaged-pavements) |
| E9 | Household bulky items, £35 up to three eligible items, confirm current charge | [Council bulky waste](https://www.wakefield.gov.uk/bins-recycling-and-environmental-health/bins/request-a-bulky-collection/) |
| E10 | £10 successful Blue Badge application, documents, expected process, official form | [Council application](https://www.wakefield.gov.uk/roads-and-travel/parking/apply-for-a-blue-badge/), [parking rules](https://www.wakefield.gov.uk/roads-and-travel/parking/parking-with-a-blue-badge) |
| E1 | Pharmacy finder, Sunday refinement, no invented hours | [NHS pharmacy](https://www.nhs.uk/service-search/pharmacy/find-a-pharmacy/), [NHS 111](https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-use-111/) |
| E2 | NHS dentist finder and confirm capacity | [NHS dentist finder](https://www.nhs.uk/service-search/find-a-dentist), [appointment advice](https://www.nhs.uk/nhs-services/dentists/how-to-find-an-nhs-dentist/) |
| E3 | Free GP registration, no ID/immigration/address proof requirement | [NHS GP registration](https://www.nhs.uk/nhs-services/gps/how-to-register-with-a-gp-surgery/) |
| E4 | Metro planner and published Wakefield–Leeds 110 route; return direction preserved | [Metro](https://www.wymetro.com/plan-a-journey/), [110 timetable](https://www.wymetro.com/buses/bus-timetables/timetable/?ServiceNumber=110) |
| E5 | National Rail departures from Normanton; no invented train time | [National Rail](https://www.nationalrail.co.uk/live-trains/departures/normanton/) |
| E6 | Hemsworth pantry direct contact, order process and council referral | [Pantry](https://hemsworthfoodpantry.org.uk/information/), [Council food help](https://www.wakefield.gov.uk/money-benefits-and-support/housing-and-bills/help-with-food) |
| E18 | Adviceline, local drop-in and closure through 3 January, operator/national hours conflict | [Local operator](https://wakefielddistrictcab.co.uk/contact-us/), [national office listing](https://www.citizensadvice.org.uk/about-us/contact-us/local-citizens-advice/0014K000009EMKOQA4/) |

Check sources at release review and at least monthly thereafter, especially fees, transport branding/timetables and support opening/contact details. The December holiday notice is date-limited, not reused next year. Hemsworth holiday hours and exact collection point are not confirmed.

Signed API regression `tests/essential-services.mjs` covers representative variants of the 11 questions in fresh and continuing chats, pharmacy Sunday, bus return, food bank referral and emergency priority. These assertions are not independent green grades. Market follow-up, market/nursery/school routing, remaining everyday discovery, and original benchmark accuracy items are separate releases. Swimming follow-up is independently staged; not included.
