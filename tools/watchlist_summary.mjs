#!/usr/bin/env node
// Prints the sweep's own freshness as a markdown block, for the weekly run's job
// summary: how long ago the full pass was, and how long ago each page was read.
// A number in the summary is what turns "someone should sweep this week" into
// something a person sees without opening the file.

import { readFileSync } from "node:fs";

const watchlist = JSON.parse(readFileSync(new URL("../data/watchlist.json", import.meta.url), "utf8"));
const today = Date.now();
const days = (date) => Math.floor((today - Date.parse(`${date}T00:00:00Z`)) / 86400000);

const pages = watchlist.pages ?? [];
const providers = new Set(pages.map((page) => page.provider));

console.log("## Watchlist sweep");
console.log("");
console.log(`- Pages watched: ${pages.length} across ${providers.size} providers`);
console.log(`- Last full sweep: ${watchlist.last_reviewed} (${days(watchlist.last_reviewed)} days ago)`);
console.log("");
console.log("| Page | Provider | Last read | Days ago |");
console.log("| --- | --- | --- | --- |");
for (const page of [...pages].sort((a, b) => String(a.last_read).localeCompare(String(b.last_read)))) {
  console.log(`| ${page.id} | ${page.provider_name} | ${page.last_read} | ${days(page.last_read)} |`);
}
