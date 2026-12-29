# How ayak gets filled

Every entry is its own small file in `data/entries/`, checked by
`data/entry.schema.json` and `tools/validate.mjs`. This page is the plan for
keeping them coming: what goes in, how a file is written, who writes it, how
often, and how a wrong, cancelled or reversed entry is handled.

## What is logged

A change that a provider made, or has announced, to its AI service or product,
in either direction. A reset downward is the usual case; a reset upward counts
the same, because the thing people plan around moved just as much.

- **rate-limit**: RPM, TPM or RPD cuts, rolling windows, request caps,
  throttling, and limits raised or a tier's ceiling lifted.
- **pricing-tier**: free tier removals, credit expirations, price hikes, billing
  model changes, introductory prices ending, and price cuts, credits granted or
  included usage raised.
- **model-feature**: deprecations, silent downgrades, auto-routing to another
  model, context and feature caps, removed parameters, and a feature or model
  brought back.
- **policy-tos**: regional blocks, data and retention policy changes, data
  residency requirements, and a restriction lifted.

Every entry carries a `direction`, `up` or `down`, stored in the file rather than
worked out when the page renders. It is the user's direction, not the number's:
a quota raised is up, a price cut is up, a model retired is down.

Products are in scope, not only APIs. A change to a plan, a quota or a data term
counts when people build on it or pay for it, and the entry says which.

Not logged: a launch that changes nothing for anyone already using the product,
and anything a provider only previewed without a date. A log of every release is
noise.

## One entry, one file

`data/entries/<id>.json` holds one entry and nothing else. The file name is the
id, so the directory lists the log in order and a diff touches one change.

The `id` is `<date>-<provider or model>-<what changed>`, for example
`2026-12-01-google-gemini-2-5-shutdown`. It never changes, because it is the
anchor a feed item and a page link point at.

## Dates and status

- `date` is the day the change took effect, or the day it is set to take effect.
- `announced` is the day the change became known: the day the provider gave
  notice, when that differs from the effect date. The card reads it as "Known
  from 11 Dec 2026", on its own line, so a reader can see how much runway the
  notice gave.
- `status` says where the entry stands:
  - `announced`: dated in the future.
  - `done`: it happened.
  - `cancelled`: the announced date passed and the change did not happen.
  - `replaced`: something else took its place, named in `replaced_by`.
  - `reversed`: a later entry reversed it.

A future-dated entry keeps `announced` until its date arrives, then resolves to
`done`, `cancelled` or `replaced`. A resolution is a dated change in the log, not
a silent edit.

## The card, and what the body does not say

An entry renders as a card with a header and a body. The header carries the
date the change became known, the effective date, the provider, the direction and
the tags, so
the body starts at the substance and never opens by repeating any of them: no
"Google said on 5 December" and no "From 12 January 2027, ...". `tools/validate.mjs`
fails an entry whose summary opens with its own date or with the publisher.

A source link lives in the body, on the words of the claim it backs, written
`[claim words](url)`. There is no separate sources line: a reader sees which
sentence depends on which page without matching a list up. Where one source
backs a whole sentence the link sits on the clause that depends on it, not on the
sentence's first word. An entry whose body does not say what a source added is
rewritten to say it, or the source does not belong to the entry.

The machine-readable `sources` array stays as it is: it is the record the
validator checks, and the source's own title travels in the link's `title`
attribute. `tools/body.mjs` parses the body, `tools/build_site.mjs` renders it,
and the validator fails an entry that carries a source the body never links, a
link to a page that is not in `sources`, an inline link with no text, or one that
reads as its publisher alone. `tools/source_label.mjs` still derives the
machine-level labels the validator compares, so two sources that would read the
same are caught before either reaches a reader.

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

For an upward change the same question decides the level, asked the other way
round: how much does what people already rely on move?

- **major**: the terms move for most people. A price cut of 20% or more across a
  model line, limits raised at every tier, a retired model or feature brought
  back for everyone.
- **minor**: real but bounded. One model's limits raised, one model's price cut,
  a plan's included usage raised, a restriction lifted for one kind of customer.
- **patch**: it arrives with a new model, a preview or a narrow feature, so a
  project that changes nothing keeps paying what it paid before.

So a big raise and a big cut both read `major`: severity measures how far the
ground moved, not which way.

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

## Two fields that can only be estimated

`found_on` is the day a change was found, and `models` is the model ids it
touches. Neither was carried by the first 32 entries, so both were backfilled,
and anything derived rather than read is named in the entry's `estimated` array:

- `found_on` where the change had a notice is the date it became known, a fact.
  Where the change was silent it is the day the source was read, which is an
  upper bound on when the change was found rather than the day it happened; it is
  marked estimated and a view that prints it says "found on or before". Null when
  neither is known.
- `models` is filled from the title only where the title names the model
  outright. Where a title names a family or a price tier it stays empty, because
  reading an id out of a display name is a guess. Four of the 32 entries name a
  model outright.

Every view that prints an estimated value prints the mark beside it. The
validator fails an entry whose `estimated` names a field the entry does not
carry, or carries a value the list does not mark.

## The patterns page

`tools/patterns.mjs` builds `patterns/index.html` from the entries, the watchlist
and `data/sweeps.json`: how each change was found, entries per month, quiet
months against sweeps, breaks per provider per quarter, the trend arrow, share
of the log, churn against attention, notice runway, direction by provider and by
quarter, severity by direction, net reset, the four categories over time, who
breaks what, the silent entries and their share, how late a silent change is
caught, sources per entry, corrections, and the model ids the log names.

Three rules hold across every figure: a number that rests on an estimate says so
where it is printed; a count too small to read as a trend says that instead of
drawing one; and an empty month or quarter is drawn rather than skipped, because
a gap is what the reader is looking for.

`data/sweeps.json` is the record the quiet-month idea needs: one line per full
read of the watched pages, starting 28 December 2026. Every month before that
reads "before the sweep log: cannot say" rather than being guessed.

## Whether the log is still current

A log that only grows when someone remembers is the thing this exists to avoid,
so freshness is checked rather than assumed:

- `tools/validate.mjs` fails an entry that still reads `announced` after its
  date has passed. A change that was due has to resolve to `done`, `cancelled`
  or `replaced`, so the log never implies a date that has already gone by.
- That check also runs in `.github/workflows/watchlist.yml`, weekly, so a quiet
  week still surfaces a stale entry without waiting for a push.
- `tools/check_watchlist.mjs` fails when a watched page has not been read in 21
  days, so a week without a sweep turns the weekly run red rather than yellow. A
  warning nobody is forced to read is the same as no check.
- `tools/watchlist_summary.mjs` prints days since the full pass and days since
  each page was read into the weekly run's job summary, so the number is visible
  without opening the file.

What no check settles, and no detector is invented for: whether a provider
changed its terms without an entry being added. That needs the weekly read of the
28 pages, and it is the one part of the log that depends on a person doing it.
The 21-day failure is what makes that read happen on time.

## The site, the feeds and the address

Built. `tools/build_site.mjs` reads `data/entries/` and `site.config.json` and
writes `_site/`: the timeline page, `rss.xml` and `feed.json`.
`.github/workflows/pages.yml` runs the validator and the build on every push to
`main` and deploys `_site` to GitHub Pages, so the repo is the store and a push is
the publish.

- Live: <https://vanipy.com/ayak/>
- Feeds: <https://vanipy.com/ayak/rss.xml> and <https://vanipy.com/ayak/feed.json>
- Filters for direction, provider, category, severity and silent live in the query
  string (`?direction=up&provider=openai&severity=major`), so a filtered view can
  be linked to. The sort order goes in the same place (`?sort=announced-desc`, which the page
  labels "Known").
- One list, no sections: a change announced for next year sits among the ones
  already in force, and every entry says both dates the same way, "Known from X"
  and "takes effect on Y".
- The line at the top of the page, above the filters, says when the log was last
  checked against the providers: "Log last checked 28 Dec 2026", read from
  `last_reviewed` in `data/watchlist.json`. It is the sweep's date, not the
  build's, because a push carrying no new entry would otherwise make the page look
  fresher than it is. The build time rides along as a tooltip, for anyone who
  wants to know when the page itself was rendered.
- The sort covers both dates in both directions, and severity in both directions.
  Its internal query values keep the older `announced-` prefix so links shared
  before the wording change still resolve.

`site.config.json` holds the address. Every absolute link the site and the feeds
build comes from `base_url` there, so a fork edits that one file and points it at
its own domain without touching the data or the templates. The page's own links
are relative, so it also works at `<owner>.github.io/ayak/`.

## Licence

The code is MIT (`LICENSE`). The log is CC BY-NC-SA 4.0 (`LICENSE-DATA`), so a
reuse credits Irvan Putra, stays non-commercial, and carries the same terms
forward.
