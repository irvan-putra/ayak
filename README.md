# ayak

A zero-backend, GitHub Pages-hosted timeline of changes across AI providers, in
both directions: limits cut and limits raised, prices raised and prices cut,
models retired and models restored, credits pulled and credits granted.

The log used to carry only the breaking direction. It carries both now, and every
entry says which way it goes, because a quota doubled or a price halved moves what
people plan around just as much as a shutdown does.

Live: https://vanipy.com/ayak/ · [RSS](https://vanipy.com/ayak/rss.xml) · [JSON feed](https://vanipy.com/ayak/feed.json)

## Categories

- **rate-limit** - RPM/TPM/RPD cuts, rolling windows, throttling, and limits raised.
- **pricing-tier** - free tier removals, credit expirations, price hikes, and price
  cuts, credits granted or included usage raised.
- **model-feature** - deprecations, silent downgrades, context and feature caps,
  and a feature or model brought back.
- **policy-tos** - regional blocks, data and retention policy changes, and a
  restriction lifted.

## Direction and severity

Every entry carries a `direction`, `up` or `down`, stored in its file. It is the
reader's direction: a quota raised is up, a price cut is up, a model retired is
down.

Severity borrows semver's three levels and asks the same question in both
directions: how far did the ground move under a working integration?

- **major** - downward: it stops working until code or config changes, and a
  shutdown, retirement or removal is major on its own even when requests
  auto-route. Upward: the terms move for most people, such as a price cut of 20%
  or more across a model line, limits raised at every tier, or a retired model
  brought back.
- **minor** - it keeps working, but the model, allowance, price or data handling
  changes under it; upward, the gain is real but bounded, such as one model's
  limits raised or one plan's included usage increased.
- **patch** - it lands on new projects, previews or a narrow feature, so a running
  integration sees nothing; upward, it arrives with a new model or preview, and
  a project that changes nothing keeps paying what it paid before.

A big raise and a big cut both read **major**. Severity measures distance, not
sign.

## Accepted sources

- Official provider blogs, changelogs and docs diffs.
- Official social media posts from provider employees.
- Reports from trusted tech journalists.
- A developer's own report, or a community thread, for a silent change that had
  no official notice.

## Rules

- **Proof required.** Every entry links at least one accepted source. The link
  sits in the body, on the words of the claim it backs, so the sentence shows
  what it rests on; there is no separate sources list to match up.
- **No deletions.** A reversal is logged as a new event that references the
  previous one.

## Data

- `data/entries/` - the log, one small file per change, named by its id, with its
  `direction` stored in the file.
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

## Roadmap

Nothing open. The two items it had, the stale push-guard copies and the weekly sweep firing on the hour, are fixed; the issue list is empty.


---

Built with AI assistance (Instinct). Not everything has been reviewed by Irvan.
See [AI-DECLARATION.md](AI-DECLARATION.md).
