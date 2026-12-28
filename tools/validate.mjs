// Checks every entry in data/entries/ against the rules in PLAN.md and
// data/entry.schema.json. No dependencies: run `node tools/validate.mjs`.

import { readdirSync, readFileSync } from "node:fs";
import { bodyLinks } from "./body.mjs";
import { sourceLabels } from "./source_label.mjs";

const DIR = new URL("../data/entries/", import.meta.url);

const CATEGORIES = ["rate-limit", "pricing-tier", "model-feature", "policy-tos"];
const SEVERITIES = ["major", "minor", "patch"];
const DIRECTIONS = ["up", "down"];
const STATUSES = ["announced", "done", "cancelled", "replaced", "reversed"];
const KINDS = [
  "official-blog",
  "official-changelog",
  "official-docs",
  "official-post",
  "journalist",
  "community",
];
const KEYS = [
  "id", "date", "announced", "status", "provider", "provider_name", "category", "direction", "found_on", "models", "estimated",
  "title", "summary", "severity", "silent", "sources",
  "reverses", "corrects", "reversed_by", "corrected_by", "replaced_by", "tags",
];

const problems = [];
const fail = (where, msg) => problems.push(`${where}: ${msg}`);

const isDate = (v) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isSlug = (v) => typeof v === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
const isTag = (v) => typeof v === "string" && /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(v);
const isId = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);

let files;
try {
  files = readdirSync(DIR).filter((f) => f.endsWith(".json")).sort();
} catch (err) {
  console.error(`data/entries/ cannot be read: ${err.message}`);
  process.exit(1);
}
if (files.length === 0) {
  console.error("data/entries/ holds no entries");
  process.exit(1);
}

const entries = [];
const providerNames = new Map();

for (const file of files) {
  const where = `data/entries/${file}`;
  let entry;
  try {
    entry = JSON.parse(readFileSync(new URL(file, DIR), "utf8"));
  } catch (err) {
    fail(where, `does not parse: ${err.message}`);
    continue;
  }
  if (!entry || typeof entry !== "object") {
    fail(where, "not an object");
    continue;
  }
  entries.push({ entry, where });

  for (const key of Object.keys(entry)) {
    if (!KEYS.includes(key)) fail(where, `unknown field "${key}"`);
  }
  for (const key of KEYS) {
    if (!(key in entry)) fail(where, `missing field "${key}"`);
  }

  if (!isId(entry.id)) fail(where, "id must be <YYYY-MM-DD>-<slug>");
  else if (`${entry.id}.json` !== file) fail(where, `the file must be named ${entry.id}.json`);

  if (!isDate(entry.date)) fail(where, "date must be YYYY-MM-DD");
  else if (isId(entry.id) && !entry.id.startsWith(entry.date)) fail(where, "id must start with the effective date");

  if (entry.announced !== null && !isDate(entry.announced)) fail(where, "announced must be a date or null");
  if (entry.announced && isDate(entry.date) && entry.announced > entry.date) fail(where, "announced cannot be after date");

  if (!STATUSES.includes(entry.status)) fail(where, `status must be one of ${STATUSES.join(", ")}`);
  if (!isSlug(entry.provider)) fail(where, "provider must be a lowercase slug");
  if (typeof entry.provider_name !== "string" || entry.provider_name.length === 0) {
    fail(where, "provider_name is required");
  } else if (providerNames.has(entry.provider) && providerNames.get(entry.provider) !== entry.provider_name) {
    fail(where, `provider_name "${entry.provider_name}" disagrees with "${providerNames.get(entry.provider)}" for ${entry.provider}`);
  } else {
    providerNames.set(entry.provider, entry.provider_name);
  }

  if (!CATEGORIES.includes(entry.category)) fail(where, `category must be one of ${CATEGORIES.join(", ")}`);
  if (!SEVERITIES.includes(entry.severity)) fail(where, `severity must be one of ${SEVERITIES.join(", ")}`);
  if (!DIRECTIONS.includes(entry.direction)) fail(where, `direction must be one of ${DIRECTIONS.join(", ")}`);
  if (typeof entry.silent !== "boolean") fail(where, "silent must be true or false");
  if (typeof entry.title !== "string" || entry.title.length < 8 || entry.title.length > 120) {
    fail(where, "title must be 8-120 characters");
  }
  if (typeof entry.summary !== "string" || entry.summary.length < 40 || entry.summary.length > 900) {
    fail(where, "summary must be 40-900 characters");
  }

  // The card's header carries the dates, the publisher, the direction and the
  // tags, so the body starts at the substance instead of repeating them.
  if (typeof entry.summary === "string") {
    const lead = entry.summary.slice(0, 60);
    const dateLabel = /\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b/;
    const isoDate = /\b\d{4}-\d{2}-\d{2}\b/;
    if (dateLabel.test(lead) || isoDate.test(lead)) {
      fail(where, "summary opens with a date the header already shows");
    }
    if (typeof entry.provider_name === "string" && entry.provider_name) {
      if (entry.summary.slice(0, entry.provider_name.length).toLowerCase() === entry.provider_name.toLowerCase()) {
        fail(where, "summary opens with the publisher, which the header already shows");
      }
    }
  }

  if (!Array.isArray(entry.sources) || entry.sources.length === 0) fail(where, "at least one source is required");
  const kinds = [];
  (Array.isArray(entry.sources) ? entry.sources : []).forEach((source, sIndex) => {
    const sw = `${where} sources[${sIndex}]`;
    if (!source || typeof source !== "object") {
      fail(sw, "not an object");
      return;
    }
    if (typeof source.url !== "string" || !source.url.startsWith("https://")) fail(sw, "url must start with https://");
    if (!KINDS.includes(source.kind)) fail(sw, `kind must be one of ${KINDS.join(", ")}`);
    else kinds.push(source.kind);
    if (typeof source.publisher !== "string" || source.publisher.length === 0) fail(sw, "publisher is required");
    if (typeof source.title !== "string" || source.title.length === 0) fail(sw, "title is required");
    if (!isDate(source.retrieved)) fail(sw, "retrieved must be a YYYY-MM-DD date");
    for (const key of Object.keys(source)) {
      if (!["url", "kind", "publisher", "title", "retrieved"].includes(key)) fail(sw, `unknown field "${key}"`);
    }
  });

  // A source link reads as its page's own title, and the publisher is dropped
  // when every source on the entry shares one. Two links that read the same, or
  // one that reads as the publisher alone, cannot be told apart on the card.
  if (Array.isArray(entry.sources) && entry.sources.length > 0) {
    const labels = sourceLabels(entry.sources);
    const seen = new Set();
    for (const text of labels) {
      if (!text) fail(where, "a source link would have no text");
      if (seen.has(text)) fail(where, `two source links would read the same: "${text}"`);
      seen.add(text);
    }
    for (const [i, source] of entry.sources.entries()) {
      const publisher = String(source?.publisher ?? "").trim();
      if (publisher && labels[i] === publisher) fail(where, "a source link would read as its publisher alone");
    }
  }

  // The body carries its links. Every claim that rests on a source links it on
  // the words of the claim, and the card renders no separate sources line, so a
  // source the body never links would never be visible to a reader.
  if (typeof entry.summary === "string" && Array.isArray(entry.sources)) {
    if (/\bSources:\s/.test(entry.summary)) fail(where, "the body carries its links inline, not a Sources: line");
    const urls = new Set(entry.sources.map((source) => source?.url));
    const linked = new Set();
    for (const link of bodyLinks(entry.summary)) {
      const text = link.text.trim();
      if (!text) fail(where, "an inline link has no text");
      if (!urls.has(link.url)) fail(where, `the body links a page that is not in sources: ${link.url}`);
      const source = entry.sources.find((s) => s?.url === link.url);
      const publisher = String(source?.publisher ?? "").trim();
      if (publisher && text === publisher) fail(where, "an inline link reads as its publisher alone");
      linked.add(link.url);
    }
    for (const source of entry.sources) {
      if (source?.url && !linked.has(source.url)) {
        fail(where, `a source is never linked in the body: ${source.url}`);
      }
    }
  }

  // A silent change cannot rest on an official notice; one docs diff, report or
  // developer's own account is enough.
  if (entry.silent === true && kinds.length > 0) {
    const silentKinds = kinds.filter((k) => ["official-docs", "journalist", "community"].includes(k));
    if (silentKinds.length === 0) {
      fail(where, "a silent entry needs a docs diff, a journalist report or a developer's own report");
    }
  }

  // found_on and models are carried on every entry, and anything derived rather
  // than read is named in `estimated`, so a view can mark it.
  const KNOWN_FIELDS = new Set([
    "id", "date", "announced", "status", "provider", "provider_name", "category",
    "direction", "title", "summary", "severity", "silent", "sources", "tags",
    "reverses", "corrects", "replaced_by", "found_on", "models", "estimated",
  ]);
  if (!("found_on" in entry)) fail(where, "found_on is required: a date, or null");
  else if (entry.found_on !== null && !isDate(entry.found_on)) fail(where, "found_on must be a date or null");
  if (!Array.isArray(entry.models)) fail(where, "models must be an array, empty when the title names no model");
  else if (entry.models.some((m) => typeof m !== "string" || m.length === 0)) fail(where, "models must hold non-empty ids");
  if (!Array.isArray(entry.estimated)) fail(where, "estimated must be an array, empty when nothing is an estimate");
  else {
    for (const field of entry.estimated) {
      if (!KNOWN_FIELDS.has(field)) fail(where, `estimated names a field that does not exist: ${field}`);
      if (entry[field] === null || entry[field] === undefined) fail(where, `estimated names ${field} but the entry carries no value for it`);
    }
    if (entry.estimated.includes("found_on") && entry.found_on === null) fail(where, "found_on cannot be an estimate when it is null");
  }

  // An entry does not go stale in silence. Once its date has passed it has to say
  // what happened - done, cancelled or replaced - rather than sit on "announced"
  // and keep implying the change is still to come. The weekly workflow runs this
  // check too, so it fires on a quiet week.
  const today = new Date().toISOString().slice(0, 10);
  if (entry.status === "announced" && isDate(entry.date) && entry.date < today) {
    fail(where, `its date (${entry.date}) has passed and it still reads announced: resolve it to done, cancelled or replaced`);
  }

  if (!Array.isArray(entry.tags) || entry.tags.some((t) => !isTag(t))) fail(where, "tags must be lowercase ids, dots allowed");
  if (Array.isArray(entry.tags) && new Set(entry.tags).size !== entry.tags.length) fail(where, "tags must be unique");

  for (const key of ["reverses", "corrects", "replaced_by"]) {
    const target = entry[key];
    if (target === null) continue;
    if (!isId(target)) fail(where, `${key} must be an entry id or null`);
    else if (target === entry.id) fail(where, `${key} cannot point at itself`);
  }
}

const byId = new Map(entries.map(({ entry }) => [entry.id, entry]));

// Pointers must resolve, and both sides must agree.
for (const { entry } of entries) {
  for (const [key, mirror] of [["reverses", "reversed_by"], ["corrects", "corrected_by"]]) {
    const target = entry[key];
    if (target) {
      const other = byId.get(target);
      if (!other) fail(entry.id, `${key} points at "${target}", which has no entry file`);
      else if (other[mirror] !== entry.id) {
        fail(entry.id, `${key} points at "${target}" but its ${mirror} is ${JSON.stringify(other[mirror])}`);
      }
    }
    if (entry[mirror]) {
      if (!byId.has(entry[mirror])) fail(entry.id, `${mirror} points at "${entry[mirror]}", which has no entry file`);
    }
  }
  if (entry.status === "reversed" && !entry.reversed_by) fail(entry.id, "status reversed needs reversed_by");
  if (entry.status !== "reversed" && entry.reversed_by) fail(entry.id, "reversed_by is set but status is not reversed");
  if (entry.status === "replaced" && !entry.replaced_by) fail(entry.id, "status replaced needs replaced_by");
  if (entry.status !== "replaced" && entry.replaced_by) fail(entry.id, "replaced_by is set but status is not replaced");
}

if (problems.length > 0) {
  console.error(`data/entries/ has ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const count = (key) => {
  const tally = {};
  for (const { entry } of entries) tally[entry[key]] = (tally[entry[key]] || 0) + 1;
  return tally;
};

console.log(`data/entries/: ${entries.length} entries, all checks pass.`);
console.log(`  categories: ${JSON.stringify(count("category"))}`);
console.log(`  providers:  ${JSON.stringify(count("provider"))}`);
console.log(`  severity:   ${JSON.stringify(count("severity"))}`);
console.log(`  status:     ${JSON.stringify(count("status"))}`);
console.log(`  silent:     ${entries.filter(({ entry }) => entry.silent).length}`);
