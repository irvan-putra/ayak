# How ayak gets filled

Every entry is its own small file in `data/entries/`, checked by
`data/entry.schema.json` and `tools/validate.mjs`. This page is the plan for
keeping them coming: what goes in, how a file is written, who writes it, how
often, and how a wrong, cancelled or reversed entry is handled.

## What is logged

A breaking change that a provider made, or has announced, to its AI service or
product:

- **rate-limit**: RPM, TPM or RPD cuts, rolling windows, request caps, throttling.
- **pricing-tier**: free tier removals, credit expirations, price hikes, billing
  model changes, introductory prices ending.
- **model-feature**: deprecations, silent downgrades, auto-routing to another
  model, context and feature caps, removed parameters.
- **policy-tos**: regional blocks, data and retention policy changes, data
  residency requirements.

Products are in scope, not only APIs. A change to a plan, a quota or a data term
counts when people build on it or pay for it, and the entry says which.

Not logged: new model launches, price cuts, higher limits, and anything a provider
only previewed without a date. A log of every release is noise; this is a log of
what broke.

## One entry, one file

`data/entries/<id>.json` holds one entry and nothing else. The file name is the
id, so the directory lists the log in order and a diff touches one change.

The `id` is `<date>-<provider or model>-<what changed>`, for example
`2026-12-01-google-gemini-2-5-shutdown`. It never changes, because it is the
anchor a feed item and a page link point at.

## Dates and status

- `date` is the day the change took effect, or the day it is announced to take
  effect.
- `announced` is the day the provider gave notice, when that differs. It is shown
  on its own, so a reader can see how much runway the notice gave.
- `status` says where the entry stands:
  - `announced`: dated in the future.
  - `done`: it happened.
  - `cancelled`: the announced date passed and the change did not happen.
  - `replaced`: something else took its place, named in `replaced_by`.
  - `reversed`: a later entry reversed it.

A future-dated entry keeps `announced` until its date arrives, then resolves to
`done`, `cancelled` or `replaced`. A resolution is a dated change in the log, not
a silent edit.

## Severity, in semver's shape

Three levels, borrowed from semver because they answer the same question: what
does a working integration have to do?

- **major**: it stops working until it changes code or config, or a term makes its
  current use invalid. A shutdown, retirement or removal of a model, endpoint,
  product or plan is major on its own, even when requests auto-route to a
  replacement: Irvan's call on 28 December 2026, "shutdown is major", because a
  house that wakes up to find the model gone is not a minor change and
  auto-routing is a consolation, not a substitute.
- **minor**: it keeps working, but the model, allowance, price or data handling
  changes under it.
- **patch**: the change lands on new projects, previews or a narrow feature, and a
  running integration sees nothing.

A price change is `minor` even when the number is large, because nothing stops
working. A shutdown is `major` however quiet the notice, and it stays major
whether or not a replacement catches the traffic.

## Sources

Every entry links at least one accepted source:

- an official provider blog, changelog or docs diff;
- an official post by a provider employee;
- a report from a trusted tech journalist;
- a developer's own report, or a community thread, of a change with no notice.

A **silent** change is one where the provider published no notice: the entry sets
`"silent": true` and rests on one accepted source. One report is enough, including
a single developer's own account; a single person noticing that a limit moved is
evidence, not noise.

The source must show the claim. Open the page, find the sentence or the table row,
and record the day you did it in `retrieved`. A link that only shows the current
state can support "this is the price now", not "it changed on this date".

## Providers and tags

`provider` is the company that announced the change. Platforms that carry another
company's models, such as Azure, Bedrock or Vertex, are tags on the entry, not
provider rows of their own, so one change does not split into three. `tags` also
carries the model IDs and features involved.

## Corrections, reversals and replacements

Nothing is deleted, and a logged fact is not quietly rewritten.

- **Correction of a detail** (a typo, a dead link, a missing source): fix it in
  place and say what changed in the commit message.
- **Correction of a fact** (wrong date, wrong number, wrong provider): add a new
  entry with `corrects` set to the old id, and set the old entry's `corrected_by`.
  The old entry keeps its text.
- **Reversal** (the provider restored what it took away): add a new entry with
  `reverses` set to the old id, set the old entry's `reversed_by`, and set the old
  entry's `status` to `reversed`.
- **Replacement** (an announced change was superseded): set the old entry's status
  to `replaced` and its `replaced_by` to the entry that took its place.

`tools/validate.mjs` fails when the two sides of a pointer disagree.

## Who fills it, and how often

Any of these routes ends in the same directory:

- an **issue** from one of the three templates (new reset, silent change,
  correction or reversal), which a maintainer turns into an entry;
- a **pull request** that adds the entry file directly, using the PR template;
- the **weekly sweep**, run by whoever maintains the repo, which opens entries for
  what the providers published that week.

The weekly sweep works from a file, not from this page: `data/watchlist.json`
holds one record per page with the URL, the provider, what kind of page it is
(deprecations, changelog, pricing, lifecycle, rate limits), what to look for on
it, and the day it was last read.

```
node tools/check_watchlist.mjs            # every URL answers, structure ok
node tools/check_watchlist.mjs --offline  # structure only
```

The check also fails when a provider has entries in `data/entries/` but no page
on the watchlist, so a new provider cannot slip into the log unwatched. It runs
weekly in `.github/workflows/watchlist.yml` rather than on push: it requests
eleven providers' sites, and a data change should not wait on someone else's
uptime.

The check only proves a URL resolves. `last_read` is the day a person opened the
page, and it moves when a sweep is done, not when a script passes.

The sweep is a checklist, not a crawler: the point is to read the dated entries
and copy the numbers, not to detect a diff. Each entry takes a few minutes, and a
quiet week produces nothing.

## The site, the feeds and the address

Built. `tools/build_site.mjs` reads `data/entries/` and `site.config.json` and
writes `_site/`: the timeline page, `rss.xml` and `feed.json`.
`.github/workflows/pages.yml` runs the validator and the build on every push to
`main` and deploys `_site` to GitHub Pages, so the repo is the store and a push is
the publish.

- Live: <https://vanipy.com/ayak/>
- Feeds: <https://vanipy.com/ayak/rss.xml> and <https://vanipy.com/ayak/feed.json>
- Filters for provider, category, severity and silent live in the query string
  (`?provider=openai&severity=major`), so a filtered view can be linked to.
- Announced entries are listed apart from what is in force, and each one resolves
  when its date arrives.

`site.config.json` holds the address. Every absolute link the site and the feeds
build comes from `base_url` there, so a fork edits that one file and points it at
its own domain without touching the data or the templates. The page's own links
are relative, so it also works at `<owner>.github.io/ayak/`.

## Licence

The code is MIT (`LICENSE`). The log is CC BY-NC-SA 4.0 (`LICENSE-DATA`), so a
reuse credits Irvan Putra, stays non-commercial, and carries the same terms
forward.
