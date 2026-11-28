# AI answer composer

The deterministic pipeline finds and checks the facts. The composer only rewords the verified answer. If a rewrite adds a link, time, number, price, name or claim that the draft lacks, drops a caveat, or moves a time between listings, the verified answer is sent instead.

| Variable | Default | Purpose |
|---|---|---|
| `AI_COMPOSER_ENABLED` | on for Vercel previews, off elsewhere | `true` enables it in production, `false` turns it off |
| `AI_PRIMARY_PROVIDER` | `anthropic` | `openai` swaps the order |
| `AI_FALLBACK_ENABLED` | `true` | `false` stops use of the second provider |
| `AI_COMPOSER_TIMEOUT_MS` | `9000` | Per provider |
| `CLAUDE_COMPOSER_MODEL` | `CLAUDE_MODEL` | Anthropic wording model |
| `OPENAI_MODEL` | `OPENAI_VERIFY_MODEL` | OpenAI wording model. OpenAI is skipped if neither is set |

The response field `composedBy` shows `anthropic`, `openai` or `rules`.

Not composed: dietary, allergy and access answers, "too late" closing notices, guidance, clarifications and empty results.

Limit: the checks compare wording against the draft. They cannot prove that a rewrite keeps every meaning (for example a reversed "not"). Review live preview answers before enabling production.
