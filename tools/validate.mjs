#!/usr/bin/env node
// Checks data/events.json against the rules in PLAN.md and data/events.schema.json.
// No dependencies: run `node tools/validate.mjs`.

import { readFileSync } from "node:fs";

const CATEGORIES = ["rate-limit", "pricing-tier", "model-feature", "policy-tos"];
const SEVERITIES = ["high", "medium", "low"];
const STATUSES = ["effective", "announced", "reversed"];
const KINDS = [
  "official-blog",
  "official-changelog",
  "official-docs",
  "official-post",
  "journalist",
  "community",
];
const KEYS = [
  "id", "date", "announced", "status", "provider", "provider_name", "category",
  "title", "summary", "severity", "silent", "sources",
  "reverses", "corrects", "reversed_by", "corrected_by", "tags",
];

const problems = [];
const fail = (where, msg) => problems.push(`${where}: ${msg}`);

const isDate = (v) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isSlug = (v) => typeof v === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
// Tags carry model ids, so a dot is allowed inside a tag.
const isTag = (v) => typeof v === "string" && /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(v);
const isId = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);

let doc;
try {
  doc = JSON.parse(readFileSync(new URL("../data/events.json", import.meta.url), "utf8"));
} catch (err) {
  console.error(`data/events.json does not parse: ${err.message}`);
  process.exit(1);
}

if (doc.version !== 1) fail("file", "version must be 1");
if (!isDate(doc.updated)) fail("file", "updated must be a YYYY-MM-DD date");
if (!Array.isArray(doc.entries) || doc.entries.length === 0) fail("file", "entries must be a non-empty array");

const entries = Array.isArray(doc.entries) ? doc.entries : [];
const byId = new Map();
const providerNames = new Map();
let previousDate = "";

entries.forEach((entry, index) => {
  const where = `entries[${index}] (${entry && entry.id ? entry.id : "no id"})`;

  if (!entry || typeof entry !== "object") {
    fail(where, "not an object");
    return;
  }

  for (const key of Object.keys(entry)) {
    if (!KEYS.includes(key)) fail(where, `unknown field "${key}"`);
  }
  for (const key of KEYS) {
    if (!(key in entry)) fail(where, `missing field "${key}"`);
  }

  if (!isId(entry.id)) fail(where, "id must be <YYYY-MM-DD>-<slug>");
  if (byId.has(entry.id)) fail(where, `duplicate id, also at entries[${byId.get(entry.id)}]`);
  byId.set(entry.id, index);

  if (!isDate(entry.date)) fail(where, "date must be YYYY-MM-DD");
  else {
    if (isId(entry.id) && !entry.id.startsWith(entry.date)) fail(where, "id must start with the effective date");
    if (previousDate && entry.date < previousDate) fail(where, "entries must be sorted by date, oldest first");
    previousDate = entry.date;
  }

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
  if (typeof entry.silent !== "boolean") fail(where, "silent must be true or false");
  if (typeof entry.title !== "string" || entry.title.length < 8 || entry.title.length > 120) {
    fail(where, "title must be 8-120 characters");
  }
  if (typeof entry.summary !== "string" || entry.summary.length < 40 || entry.summary.length > 900) {
    fail(where, "summary must be 40-900 characters");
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

  // A silent change cannot rest on an official notice; it needs a docs diff, a report or a confirmation.
  if (entry.silent === true && kinds.length > 0) {
    const silentKinds = kinds.filter((k) => ["official-docs", "journalist", "community"].includes(k));
    if (silentKinds.length === 0) {
      fail(where, "a silent entry needs a docs diff, a journalist report or a community confirmation");
    }
  }

  if (!Array.isArray(entry.tags) || entry.tags.some((t) => !isTag(t))) fail(where, "tags must be lowercase ids, dots allowed");
  if (Array.isArray(entry.tags) && new Set(entry.tags).size !== entry.tags.length) fail(where, "tags must be unique");

  for (const key of ["reverses", "corrects"]) {
    const target = entry[key];
    if (target === null) continue;
    if (!isId(target)) fail(where, `${key} must be an entry id or null`);
    else if (target === entry.id) fail(where, `${key} cannot point at itself`);
  }
});

// Pointers must resolve, and both sides must agree.
for (const entry of entries) {
  if (!entry || !entry.id) continue;
  for (const [key, mirror] of [["reverses", "reversed_by"], ["corrects", "corrected_by"]]) {
    const target = entry[key];
    if (target) {
      const other = entries.find((e) => e && e.id === target);
      if (!other) fail(entry.id, `${key} points at "${target}", which is not in the file`);
      else if (other[mirror] !== entry.id) {
        fail(entry.id, `${key} points at "${target}" but its ${mirror} is ${JSON.stringify(other[mirror])}`);
      }
    }
    if (entry[mirror]) {
      const source = entries.find((e) => e && e.id === entry[mirror]);
      if (!source) fail(entry.id, `${mirror} points at "${entry[mirror]}", which is not in the file`);
    }
  }
  if (entry.status === "reversed" && !entry.reversed_by) fail(entry.id, "status reversed needs reversed_by");
  if (entry.status !== "reversed" && entry.reversed_by) fail(entry.id, "reversed_by is set but status is not reversed");
}

if (problems.length > 0) {
  console.error(`data/events.json has ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const count = (key) => {
  const tally = {};
  for (const entry of entries) tally[entry[key]] = (tally[entry[key]] || 0) + 1;
  return tally;
};

console.log(`data/events.json: ${entries.length} entries, all checks pass.`);
console.log(`  categories: ${JSON.stringify(count("category"))}`);
console.log(`  providers:  ${JSON.stringify(count("provider"))}`);
console.log(`  status:     ${JSON.stringify(count("status"))}`);
console.log(`  silent:     ${entries.filter((e) => e.silent).length}`);
