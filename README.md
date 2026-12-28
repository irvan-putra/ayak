# ayak

A zero-backend, GitHub Pages-hosted timeline tracking breaking changes across AI
providers: rate limits, pricing and credits, model deprecations, and policy resets.

Live: https://vanipy.com/ayak/ · [RSS](https://vanipy.com/ayak/rss.xml) · [JSON feed](https://vanipy.com/ayak/feed.json)

## Categories

- **rate-limit** - RPM/TPM/RPD cuts, rolling windows, throttling.
- **pricing-tier** - free tier removals, credit expirations, price hikes.
- **model-feature** - deprecations, silent downgrades, context and feature caps.
- **policy-tos** - regional blocks, data and retention policy changes.

## Accepted sources

- Official provider blogs, changelogs and docs diffs.
- Official social media posts from provider employees.
- Reports from trusted tech journalists.
- A developer's own report, or a community thread, for a silent change that had
  no official notice.

## Rules

- **Proof required.** Every entry links at least one accepted source.
- **No deletions.** A reversal is logged as a new event that references the
  previous one.

## Data

- `data/entries/` - the log, one small file per change, named by its id.
- `data/entry.schema.json` - the fields and the values they take.
- `data/watchlist.json` - the pages the weekly sweep reads, with their URLs and
  the day each was last read.
- `PLAN.md` - how entries get filled, checked, corrected and reversed.
- `node tools/validate.mjs` - the check every entry has to pass.
- `node tools/check_watchlist.mjs` - the check every watched page answers.
- `site.config.json` - the address the site and the feeds are built from.

## Licence

The code is MIT, see `LICENSE`. The log is CC BY-NC-SA 4.0, see `LICENSE-DATA`.

## Contributing

Open an issue with one of the templates:

- **Report a new reset** - a change with an official notice.
- **Flag a silent change** - a change nobody announced; one report is enough.
- **Correction or reversal** - a fix to an entry, or a provider restoring what it
  took away.

Or send a pull request that adds the entry directly.

---

Built with AI assistance (Instinct). Not everything has been reviewed by Irvan.
See [AI-DECLARATION.md](AI-DECLARATION.md).
