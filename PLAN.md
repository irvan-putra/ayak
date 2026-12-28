# How ayak gets filled

The log lives in one file, `data/events.json`, checked by `data/events.schema.json` and
`tools/validate.mjs`. This page is the plan for keeping it filled: what goes in, who
writes it, how often, and how a wrong or reversed entry is handled.

## What is logged

A breaking change that a provider made, or has announced, to its AI service:

- **rate-limit**: RPM, TPM or RPD cuts, rolling windows, request caps, throttling.
- **pricing-tier**: free tier removals, credit expirations, price hikes, billing model
  changes, introductory prices ending.
- **model-feature**: deprecations, silent downgrades, auto-routing to another model,
  context and feature caps, removed parameters.
- **policy-tos**: regional blocks, data and retention policy changes, data residency
  requirements.

Not logged: new model launches, price cuts, higher limits, and anything a provider
only previewed without a date. A log of every release is noise; this is a log of what
broke.

## Sources

Every entry links at least one accepted source:

- an official provider blog, changelog or docs diff;
- an official post by a provider employee;
- a report from a trusted tech journalist;
- for a change with no official notice, verified community confirmations.

A **silent** change is one where the provider published no notice: the entry sets
`"silent": true` and rests on one accepted source, either a docs diff, a journalist
report, or a verified community confirmation. One report is enough (Irvan's call, 28
December 2026). The entry still records the sentence it rests on, and a single
developer saying a limit feels lower does not count as a confirmation.

The source must show the claim. Open the page, find the sentence or the table row,
and record the day you did it in `retrieved`. A link that only shows the current state
can support "this is the price now", not "it changed on this date".

## How an entry is written

1. Pick the effective date. `date` is the day the change took effect, or the day it is
   announced to take effect. `announced` is the day the provider gave notice, when it
   differs.
2. Set `status`: `effective` for a change in force, `announced` for a dated future one,
   `reversed` for an entry a later one reversed.
3. Set the category and `severity`:
   - `high`: a working integration stops working or its cost rises, and fixing it
     changes code or spend.
   - `medium`: an allowance shrinks, or the model changes under a working integration,
     but the API keeps working.
   - `low`: narrow scope, or a long runway before it bites.
4. Write the summary as old state, new state, who it affects. State the numbers the
   source gives. No advice, no "you should migrate"; the reader decides.
5. Set `provider` (lowercase slug) and `provider_name`, and tags for the model IDs
   involved.
6. Run `node tools/validate.mjs`.

The `id` is `<date>-<provider or model>-<what changed>`, for example
`2026-12-01-google-gemini-2-5-shutdown`. It never changes, because it is the anchor a
feed item and a future page link point at.

## Corrections and reversals

Nothing is deleted, and a logged fact is not quietly rewritten.

- **Correction of a detail** (a typo, a dead link, a missing source): fix it in place
  and say what changed in the commit message.
- **Correction of a fact** (wrong date, wrong number, wrong provider): add a new entry
  with `corrects` set to the old id, and set the old entry's `corrected_by`. The old
  entry keeps its text.
- **Reversal** (the provider restored what it took away): add a new entry with
  `reverses` set to the old id, set the old entry's `reversed_by`, and set the old
  entry's `status` to `reversed`. The new entry is dated the day the reversal took
  effect.

`tools/validate.mjs` fails when the two sides of a pointer disagree.

## Who fills it, and how often

Any of these routes ends in the same file:

- an **issue** from one of the three templates (new reset, silent change, correction or
  reversal), which a maintainer turns into an entry;
- a **pull request** that adds the entry directly, using the PR template;
- the **weekly sweep**, run by whoever maintains the repo, which opens entries for what
  the providers published that week.

The weekly sweep checks these pages, one pass, newest first:

| Provider | Pages |
| --- | --- |
| OpenAI | Deprecations, Updates (API changelog), pricing |
| Anthropic | Model deprecations, Claude Platform release notes, pricing |
| Google | Gemini API deprecations, Gemini API release notes, Gemini pricing, Vertex AI deprecations |
| GitHub | Changelog (Copilot, Models), Copilot billing docs |
| Microsoft | Foundry model retirement schedule |
| AWS | Bedrock model lifecycle |
| Mistral | Release notes, usage limits |
| DeepSeek | Pricing |
| Cerebras | Change log, deprecations |
| Hugging Face | Inference Providers pricing, docs commits |
| xAI | Models and pricing |

The sweep is a checklist, not a crawler: the point is to read the dated entries and
copy the numbers, not to detect a diff. A page that needs a login (OpenAI's dashboard,
a provider's console) is read in a browser session; the public docs pages above cover
most of it.

Each entry takes a few minutes. A quiet week produces nothing, and that is a normal
result.

## The site and the feeds

Not built yet. The plan when it is:

- a static page reads `data/events.json` at build time and renders the timeline newest
  first, with client-side filters for provider, category, severity and silent;
- `rss.xml` and a JSON feed are generated in the same build from the same file, sorted
  by `date`;
- each entry's permalink is its `id` as an anchor;
- no backend, no database: the repo is the store, and a push to main deploys.

The base URL, the data licence and the exact feed shape are open questions on the
review page that came with the backfill.
