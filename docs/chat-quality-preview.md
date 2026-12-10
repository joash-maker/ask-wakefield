# Ask Wakefield answer quality

## Preview
Protected Preview deployments show Helpful and Something wrong? on eligible answers, with optional fixed reasons and clear confirmation that nothing is saved. Urgent safety guidance has no feedback controls. There is no change to search results, council signposting, chat history or third-party widgets. Preview never writes to Sheets even if production credentials are accidentally inherited.

## Enable after sign-off
Keep the feature off until a dedicated, private spreadsheet is ready. Add a tab named `Quality` with headers `Date | Reply ID | Topic | Outcome | Signal | Reason`. Share only this sheet with the existing AW service account and authorised operators. Configure production-only variables:
- `AW_QUALITY_SHEET_ID` (do not reuse the public listings or event sheet).
- `AW_QUALITY_SIGNING_SECRET`, strong and independently generated.
- `AW_QUALITY_ADMIN_TOKEN`, a different strong secret for reporting.
- `AW_QUALITY_ENABLED=true` only after checking scope and credentials.

Successful first-party chat page renders send a signed `shown` event in the background. User ratings send a second event, never the prompt, answer, location, session, provider, source URL or IP. Repeated sends contribute one displayed answer and the first saved rating to the report. The browser can retry failed feedback. Failed analytics calls do not interrupt chat. Platform security logs are separate.

With production enabled, authenticated `GET /api/chat-quality` returns the last seven London calendar days including today; use the bearer token server-side only. The report includes counts by topic, the two rating totals and grouped reasons. Fallback rate is unmatched questions plus no-verified-result answers, divided by measured answers. Real clarifications are separate. This measures the website chat only, not every widget interaction; network and storage failures can reduce sample coverage. Keep an eye on Sheets write quotas, and prune old input rows as part of the operator's review. Do not use this as a chat history or a source of user-level trails; it cannot tell you the exact wording visitors used.

After enabling on production, confirm one test display and one test vote reach the dedicated data store, verify the resulting totals, and remove the test rows. Do not schedule a weekly report until this one live check has passed.
