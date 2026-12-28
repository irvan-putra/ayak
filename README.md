# ayak

A zero-backend, GitHub Pages-hosted timeline tracking breaking changes across AI
providers: rate limits, pricing and credits, model deprecations, and policy resets.

## Categories

- **rate-limit** - RPM/TPM/RPD cuts, rolling windows, throttling.
- **pricing-tier** - free tier removals, credit expirations, price hikes.
- **model-feature** - deprecations, silent downgrades, context and feature caps.
- **policy-tos** - regional blocks, data and retention policy changes.

## Accepted sources

- Official provider blogs, changelogs and docs diffs.
- Official social media posts from provider employees.
- Reports from trusted tech journalists.
- Verified community confirmations, required for silent changes that had no
  official notice.

## Rules

- **Proof required.** Every entry links at least one accepted source.
- **No deletions.** A reversal is logged as a new event that references the
  previous one.

## Data

- `data/events.json` - the log, one entry per change, oldest first.
- `data/events.schema.json` - the fields and the values they take.
- `PLAN.md` - how entries get filled, checked, corrected and reversed.
- `node tools/validate.mjs` - the check every entry has to pass.

## Contributing

Open an issue with one of the templates:

- **Report a new reset** - a change with an official notice.
- **Flag a silent change** - a change nobody announced; needs community
  confirmation.
- **Correction or reversal** - a fix to an entry, or a provider restoring what it
  took away.

Or send a pull request that adds the entry directly.

---

Built with AI assistance (Instinct). Not everything has been reviewed by Irvan.
See [AI-DECLARATION.md](AI-DECLARATION.md).
