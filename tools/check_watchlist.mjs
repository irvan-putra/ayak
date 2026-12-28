#!/usr/bin/env node
// Checks data/watchlist.json: the file is well formed, every provider in the log
// is watched somewhere, and every URL answers.
//
//   node tools/check_watchlist.mjs            structure + one request per page
//   node tools/check_watchlist.mjs --offline  structure only, no network
//   node tools/check_watchlist.mjs --json     machine-readable result
//
// It proves the URLs resolve, and it fails when a page has not been read for
// longer than STALE_DAYS: a warning nobody is forced to read is the same as no
// check. `last_read` is only moved when a sweep is actually done.

import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const offline = args.has("--offline");
const asJson = args.has("--json");

const KINDS = new Set(["deprecations", "changelog", "pricing", "lifecycle", "rate-limit"]);
const STALE_DAYS = 21;
const CONCURRENCY = 6;
const TIMEOUT_MS = 20000;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const problems = [];
const warnings = [];
const fail = (msg) => problems.push(msg);
const warn = (msg) => warnings.push(msg);

const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const daysSince = (d) => Math.floor((Date.now() - Date.parse(`${d}T00:00:00Z`)) / 86400000);

async function main() {
  let watchlist;
  try {
    watchlist = JSON.parse(await readFile(path.join(root, "data/watchlist.json"), "utf8"));
  } catch (err) {
    console.error(`data/watchlist.json: ${err.message}`);
    process.exit(1);
  }

  const pages = watchlist.pages;
  if (!Array.isArray(pages) || pages.length === 0) {
    console.error("data/watchlist.json: pages must be a non-empty array");
    process.exit(1);
  }

  const ids = new Set();
  const urls = new Map();

  pages.forEach((p, i) => {
    const where = `page[${i}]${p.id ? ` (${p.id})` : ""}`;
    for (const field of ["id", "provider", "provider_name", "kind", "url", "look_for", "last_read"]) {
      if (typeof p[field] !== "string" || p[field].trim() === "") fail(`${where}: missing ${field}`);
    }
    if (p.id && ids.has(p.id)) fail(`${where}: duplicate id ${p.id}`);
    if (p.id) ids.add(p.id);
    if (p.kind && !KINDS.has(p.kind)) fail(`${where}: kind "${p.kind}" is not one of ${[...KINDS].join(", ")}`);
    if (p.url) {
      if (!/^https:\/\//.test(p.url)) fail(`${where}: url must be https`);
      if (urls.has(p.url)) fail(`${where}: ${p.url} is already watched as ${urls.get(p.url)}`);
      urls.set(p.url, p.id || where);
    }
    if (p.last_read && !isDate(p.last_read)) fail(`${where}: last_read must be YYYY-MM-DD`);
    if (isDate(p.last_read)) {
      const age = daysSince(p.last_read);
      if (age < 0) fail(`${where}: last_read ${p.last_read} is in the future`);
      else if (age > STALE_DAYS) fail(`${p.id}: last read ${age} days ago, past the ${STALE_DAYS}-day limit`);
    }
    if (typeof p.look_for === "string" && p.look_for.length < 20) warn(`${p.id}: look_for is too vague to act on`);
  });

  // Every provider with an entry should be watched somewhere, or the sweep
  // cannot keep that provider's log current.
  const entryDir = path.join(root, "data/entries");
  let entryProviders = [];
  try {
    const files = (await readdir(entryDir)).filter((f) => f.endsWith(".json"));
    const seen = new Set();
    for (const f of files) {
      const entry = JSON.parse(await readFile(path.join(entryDir, f), "utf8"));
      if (entry.provider) seen.add(entry.provider);
    }
    entryProviders = [...seen].sort();
  } catch (err) {
    fail(`could not read data/entries: ${err.message}`);
  }
  const watched = new Set(pages.map((p) => p.provider));
  for (const provider of entryProviders) {
    if (!watched.has(provider)) fail(`provider "${provider}" has entries but no page on the watchlist`);
  }

  const results = [];
  if (!offline) {
    await runPool(pages, CONCURRENCY, async (page) => {
      const r = await check(page.url);
      results.push({ id: page.id, url: page.url, ...r });
      if (!r.ok) fail(`${page.id}: ${r.detail} (${page.url})`);
    });
  }

  const failed = results.filter((r) => !r.ok);
  if (asJson) {
    console.log(
      JSON.stringify(
        {
          pages: pages.length,
          providers: watched.size,
          checked: results.length,
          failed: failed.length,
          problems,
          warnings,
          results: results.sort((a, b) => a.id.localeCompare(b.id)),
        },
        null,
        2,
      ),
    );
  } else {
    for (const w of warnings) console.warn(`warn  ${w}`);
    for (const p of problems) console.error(`FAIL  ${p}`);
    console.log(
      `${pages.length} pages across ${watched.size} providers` +
        (offline ? "; structure only, no URLs checked" : `; ${results.length - failed.length}/${results.length} answered`),
    );
    if (problems.length === 0) console.log("watchlist ok");
  }

  process.exit(problems.length === 0 ? 0 : 1);
}

async function check(url, attempt = 1) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const ms = Date.now() - started;
    const ok = res.status >= 200 && res.status < 400;
    if (!ok && res.status >= 500 && attempt === 1) return check(url, 2);
    return { status: res.status, ms, ok, detail: ok ? "ok" : `HTTP ${res.status}` };
  } catch (err) {
    if (attempt === 1) return check(url, 2);
    return { status: 0, ms: Date.now() - started, ok: false, detail: err.name === "TimeoutError" ? "timed out" : err.message };
  }
}

async function runPool(items, size, worker) {
  let next = 0;
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
