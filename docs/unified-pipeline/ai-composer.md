# AI answer composer

The deterministic pipeline finds and checks the facts. The composer only rewords the verified answer. If a rewrite adds a link, time, number, price, name or claim that the draft lacks, drops a caveat, or moves a time between listings, the verified answer is sent instead.

| Variable | Default | Purpose |
|---|---|---|
| `AI_COMPOSER_ENABLED` | off everywhere | `true` turns rewriting on. Paused after most live preview rewrites failed the checks |
| `AI_PRIMARY_PROVIDER` | `anthropic` | `openai` swaps the order |
| `AI_FALLBACK_ENABLED` | `true` | `false` stops use of the second provider |
| `AI_COMPOSER_TIMEOUT_MS` | `7000` | One budget for the whole wording step |
| `CLAUDE_COMPOSER_MODEL` | `CLAUDE_FAST_MODEL`, then `CLAUDE_MODEL` | Anthropic wording model |
| `OPENAI_MODEL` | `OPENAI_VERIFY_MODEL` | OpenAI wording model. OpenAI is skipped if neither is set |

The response field `composedBy` shows `anthropic`, `openai` or `rules`.

Not composed: dietary, allergy and access answers, "too late" closing notices, guidance, clarifications and empty results.

Limit: the checks compare wording against the draft. They cannot prove that a rewrite keeps every meaning (for example a reversed "not"). Review live preview answers before enabling production.

## Open chat

Visitors can word things however they like, but the assistant stays local. Help around a visit gets a short AI answer labelled as unchecked. Unrelated requests get a fixed redirect. Messages suggesting danger are pointed to 999 and Samaritans. Local facts still come only from the verified pipeline. Which of these applies is the model’s judgement.

| Variable | Default | Effect |
| --- | --- | --- |
| `AI_OPEN_CHAT_ENABLED` | on for previews, off elsewhere | `true` enables it, `false` disables it |

It uses the same providers as the composer and adds one model call to most messages. The checks reject links and known local place names, but they cannot prove a general answer is correct. If no provider answers, the normal pipeline replies.

## Speed

Obvious local follow-ups skip the routing call. A rejected rewrite goes straight to the verified draft. Wording has one 7 second budget (`AI_COMPOSER_TIMEOUT_MS`) and routing 5 seconds. Both use `CLAUDE_FAST_MODEL` when set. Announcement research gets 4 seconds (`AW_ANNOUNCEMENT_BUDGET_MS`) and the hot chocolate menu check 7 seconds (`AW_MENU_BUDGET_MS`), so a slow search can miss a late opening or a menu confirmation. `AW timing` log lines show where time goes.
