// Builds the static site and the two feeds from data/entries/ and site.config.json.
// No dependencies: run `node tools/build_site.mjs`, which writes _site/.
//
// Everything absolute comes from base_url in site.config.json, so a fork that
// edits that one file points the site, the permalinks and both feeds at its own
// domain. Links inside the page itself are relative, so it also works under
// github.io/<repo>/.
//
// The filters follow the shape Irvan settled on in singgah: always-visible
// checkbox groups, a plain-words line saying what is active, and every choice
// written into the query string so a filtered view can be linked.

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { bodySegments, bodyText } from "./body.mjs";

const ROOT = new URL("../", import.meta.url);
const OUT = new URL("../_site/", import.meta.url);

const config = JSON.parse(readFileSync(new URL("site.config.json", ROOT), "utf8"));
const baseUrl = config.base_url.endsWith("/") ? config.base_url : `${config.base_url}/`;
const siteTitle = config.title || "ayak";
const description =
  "A timeline of changes across AI providers in both directions: rate limits and quotas cut or raised, prices and credits, models retired and models restored, and policy resets.";

// The day a change became public. Older entries predate the field, so an entry
// without one was announced the day it took effect.
const announcedOf = (entry) => entry.announced || entry.date;

const dir = new URL("data/entries/", ROOT);
const entries = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")))
  .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : b.date.localeCompare(a.date)));

const inForce = entries.filter((e) => e.status !== "announced");
const upcoming = entries
  .filter((e) => e.status === "announced")
  .sort((a, b) => a.date.localeCompare(b.date));
const feedEntries = [...entries].sort((a, b) =>
  announcedOf(b) === announcedOf(a) ? a.id.localeCompare(b.id) : announcedOf(b).localeCompare(announcedOf(a)),
);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// The page says how fresh it is: the build's own clock, in Irvan's timezone, so
// the line cannot go stale the way a hand-typed date would.
const builtAt = new Date();
const stampParts = Object.fromEntries(
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .formatToParts(builtAt)
    .map((part) => [part.type, part.value]),
);
const builtStamp = `${stampParts.day} ${stampParts.month} ${stampParts.year} ${stampParts.hour}:${stampParts.minute} WIB`;

// What a reader needs is when the log was last checked against the providers, not
// when the page was rebuilt: a push that carries no new entry would otherwise make
// the page look fresher than its sweep. The build time stays as a tooltip.
const watchlist = JSON.parse(readFileSync(new URL("data/watchlist.json", ROOT), "utf8"));
const swept = watchlist.last_reviewed;
const sweptLabel = label(swept);
const builtTitle = `Page built ${builtStamp}. Last full sweep of the ${watchlist.pages.length} watched pages: ${sweptLabel}.`;

const categories = [
  { value: "rate-limit", label: "rate limits" },
  { value: "pricing-tier", label: "pricing" },
  { value: "model-feature", label: "models" },
  { value: "policy-tos", label: "policy" },
];
const severities = ["major", "minor", "patch"];
const directions = [
  { value: "up", text: "upward" },
  { value: "down", text: "downward" },
];
const directionWord = { up: "upward", down: "downward" };
const providerMap = new Map();
for (const entry of entries) providerMap.set(entry.provider, entry.provider_name);
const providers = [...providerMap]
  .map(([value, text]) => ({ value, text }))
  .sort((a, b) => a.text.localeCompare(b.text));

const itemTitle = (entry) =>
  entry.title.toLowerCase().startsWith(entry.provider_name.toLowerCase())
    ? entry.title
    : `${entry.provider_name}: ${entry.title}`;

// The body links each claim to the page it rests on, on the claim's own words.
// The source's title rides along in the link's title attribute, so a reader who
// needs to know which page it is still has it.
const bodyHtml = (entry) =>
  bodySegments(entry.summary)
    .map((segment) => {
      if (!segment.url) return esc(segment.text);
      const source = (entry.sources ?? []).find((s) => s && s.url === segment.url);
      const title = source && source.title ? ` title="${esc(source.title)}"` : "";
      return `<a href="${esc(segment.url)}"${title} rel="noreferrer">${esc(segment.text)}</a>`;
    })
    .join("");

// One list, no section split: a change announced for next year sits among the
// ones already in force, and every entry says both dates the same way, whether
// the effect date is past or still to come.
const entryHtml = (entry) => {
  const announced = announcedOf(entry);
  const status =
    entry.status === "cancelled" || entry.status === "replaced" || entry.status === "reversed"
      ? `<span class="status">${esc(entry.status)}</span>`
      : "";
  const silent = entry.silent ? `<span class="flag">silent</span>` : "";
  return `      <li class="entry" id="${esc(entry.id)}"
          data-date="${esc(entry.date)}"
          data-announced="${esc(announced)}"
          data-direction="${esc(entry.direction)}"
          data-provider="${esc(entry.provider)}"
          data-category="${esc(entry.category)}"
          data-severity="${esc(entry.severity)}"
          data-silent="${entry.silent ? "yes" : "no"}">
        <p class="when">Known from <time datetime="${esc(announced)}">${label(announced)}</time> &middot; takes effect on <time datetime="${esc(entry.date)}">${label(entry.date)}</time> ${status}${silent}</p>
        <h2><a href="#${esc(entry.id)}">${esc(entry.title)}</a></h2>
        <p class="tags"><span class="direction direction-${esc(entry.direction)}">${entry.direction === "up" ? "\u2191" : "\u2193"} ${esc(directionWord[entry.direction])}</span> <span class="provider">${esc(entry.provider_name)}</span> <span class="category">${esc(entry.category)}</span> <span class="severity severity-${esc(entry.severity)}">${esc(entry.severity)}</span></p>
        <p class="summary">${bodyHtml(entry)}</p>
      </li>`;
};

// Short labels first, so each group fills its grid as a tidy block instead of a
// ragged one. Sorted once, at build time: re-sorting when a box is ticked would
// move the next box out from under the finger.
const byLength = (items) =>
  [...items].sort((a, b) => a.text.length - b.text.length || a.text.localeCompare(b.text));

// One row per group: the name at the start of the row, then the options as chips.
// A chip is a real checkbox under a pill, so the row stays a 40px tap target while
// the panel stays short.
const checkGroup = (id, legend, items, tail = "") => `        <div class="row" id="${id}">
          <span class="rowlabel">${esc(legend)}</span>
${byLength(items)
  .map(
    (item) =>
      `          <label class="chip"><input type="checkbox" value="${esc(item.value)}" /><span>${esc(item.text)}</span></label>`,
  )
  .join("\n")}${tail ? "\n" + tail : ""}
        </div>`;

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${esc(siteTitle)} - AI provider breaking changes</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="alternate" type="application/rss+xml" title="${esc(siteTitle)}" href="rss.xml" />
    <link rel="alternate" type="application/feed+json" title="${esc(siteTitle)}" href="feed.json" />
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        background: #f7f5f1;
        color: #23201f;
        font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      }
      main { max-width: 780px; margin: 0 auto; padding: 8px 20px 64px; }
      .sr-only {
        position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
        overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
      }

      .updated { margin: 0; font-size: 0.72rem; color: #6b6562; }
      .pagetop { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 12px 0 0; }
      .pagetop .back { flex: none; white-space: nowrap; font-size: 0.72rem; color: #176b60; }
      .filters { margin: 10px 0 4px; padding: 2px 8px 4px; background: #fffdfa; border: 1px solid #e6e1db; border-radius: 10px; }
      /* One row per group: the name at the row start, chips after it, wrapping
         only when they have to. The 40px height is the tap target. */
      .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0 4px; min-height: 40px; }
      .rowlabel { flex: none; margin-right: 2px; font-size: 0.58rem; text-transform: uppercase; letter-spacing: 0.07em; color: #6b6562; }
      .chip { display: inline-flex; align-items: center; min-height: 40px; padding: 0 2px; cursor: pointer; }
      .chip input { position: absolute; width: 1px; height: 1px; opacity: 0; margin: 0; }
      .chip span {
        display: inline-flex; align-items: center; padding: 5px 8px;
        font-size: 0.7rem; line-height: 1.1; color: #3a3532; white-space: nowrap;
        background: #fff; border: 1px solid #ddd6cf; border-radius: 999px;
      }
      .chip input:checked + span { background: #176b60; border-color: #176b60; color: #fff; }
      /* Two options share the direction row evenly, so it reads as one switch and
         leaves no slack beside them. */
      #direction-checks .chip { flex: 1 1 0; min-width: 0; }
      #direction-checks .chip span { flex: 1 1 auto; justify-content: center; }
      .chip input:focus-visible + span { outline: 2px solid #176b60; outline-offset: 2px; }
      .sort { flex: 1 1 0; min-width: 0; max-width: 210px; margin-left: 6px; font: inherit; font-size: 0.7rem; padding: 3px 4px; border: 1px solid #d8d2cb; border-radius: 7px; background: #fff; min-height: 28px; color: #3a3532; }
      .foot { display: flex; align-items: center; gap: 8px; min-height: 40px; }
      .foot .state { flex: 1 1 auto; margin: 0; font-size: 0.7rem; line-height: 1.3; color: #6b6562; }
      .foot .state a { color: #176b60; }
      #clear { flex: none; font-size: 0.74rem; color: #176b60; }
      .state a { color: #176b60; }

      ol.timeline { list-style: none; margin: 10px 0 0; padding: 0; }
      .entry { padding: 20px 0; border-top: 1px solid #e6e1db; }
      .entry .when { margin: 0 0 4px; font-size: 0.64rem; color: #6b6562; font-variant-numeric: tabular-nums; }
      .entry h2 { font-size: 1.15rem; margin: 0 0 6px; line-height: 1.35; }
      .entry h2 a { color: #23201f; text-decoration: none; }
      .entry h2 a:hover { text-decoration: underline; }
      .tags { margin: 0 0 8px; font-size: 0.8rem; color: #6b6562; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
      .tags .provider { font-weight: 600; color: #23201f; }
      .direction { font-weight: 600; }
      .direction-up { color: #176b60; }
      .direction-down { color: #8a4a3a; }
      .severity { font-weight: 600; }
      .severity-major { color: #a3271f; }
      .severity-minor { color: #7a5a12; }
      .severity-patch { color: #176b60; }
      .status, .flag {
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        padding: 1px 6px;
        border-radius: 999px;
        border: 1px solid #d8d2cb;
        color: #6b6562;
      }
      .flag { border-color: #c9b98e; color: #7a5a12; }
      .note { color: #6b6562; }
      .summary { margin: 0 0 8px; }
      .summary a { color: #176b60; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
      .empty { display: none; padding: 24px 0; color: #6b6562; }
      .empty.shown { display: block; }
      footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #e6e1db; font-size: 0.85rem; color: #6b6562; }
      footer a { color: #176b60; }
      @media (max-width: 560px) {
        .chip span { padding: 5px 7px; }
      }
    </style>
  </head>
  <body>
    <main>
      <h1 class="sr-only">${esc(siteTitle)} - ${esc(description)}</h1>
      <div class="pagetop">
        <p class="updated" title="${esc(builtTitle)}">Log last checked <time datetime="${esc(swept)}">${esc(sweptLabel)}</time></p>
        <a class="back" href="patterns/">Patterns &rarr;</a>
      </div>

      <form class="filters" id="filters">
${checkGroup("direction-checks", "Direction", directions)}
${checkGroup(
  "provider-checks",
  "Provider",
  providers,
)}
${checkGroup(
  "category-checks",
  "Category",
  categories.map((c) => ({ value: c.value, text: c.label })),
)}
${checkGroup(
  "severity-checks",
  "Severity",
  severities.map((s) => ({ value: s, text: s })),
  `          <select id="sort" class="sort" aria-label="Sort order" title="Sort: effect date, the date it became known, or severity; the arrow is the direction">
            <option value="effect-desc">Effect \u2193</option>
            <option value="effect-asc">Effect \u2191</option>
            <option value="announced-desc">Known \u2193</option>
            <option value="announced-asc">Known \u2191</option>
            <option value="severity">Severity \u2193</option>
            <option value="severity-asc">Severity \u2191</option>
          </select>`,
)}
        <div class="foot">
          <label class="chip"><input type="checkbox" id="silent" /><span>Silent only</span></label>
          <p class="state" id="state" aria-live="polite"></p>
          <a href="./" id="clear">Clear</a>
        </div>
      </form>

      <ol class="timeline" id="timeline">
${entries.map(entryHtml).join("\n")}
      </ol>
      <p class="empty" id="empty">No entry matches these filters.</p>

      <footer>
        <p>Feeds: <a href="rss.xml">RSS</a> &middot; <a href="feed.json">JSON</a> &middot; <a href="patterns/">Patterns</a>. The log is <a href="https://github.com/irvan-putra/ayak/blob/main/LICENSE-DATA">CC BY-NC-SA 4.0</a>; the code is MIT. Entries are never deleted: a correction or a reversal is a new entry that points at the old one.</p>
        <p>Built with AI assistance (Instinct). Not everything has been reviewed by Irvan.</p>
      </footer>
    </main>
    <script>
      (() => {
        const params = () => new URLSearchParams(location.search);
        const groups = {
          direction: document.getElementById("direction-checks"),
          provider: document.getElementById("provider-checks"),
          category: document.getElementById("category-checks"),
          severity: document.getElementById("severity-checks"),
        };
        const silent = document.getElementById("silent");
        const sort = document.getElementById("sort");
        const state = document.getElementById("state");
        const empty = document.getElementById("empty");
        const list = document.getElementById("timeline");
        const items = [...document.querySelectorAll(".entry")];
        const total = items.length;
        const categoryWords = {
          "rate-limit": "rate limits",
          "pricing-tier": "pricing",
          "model-feature": "models",
          "policy-tos": "policy",
        };
        const sortWords = {
          "effect-desc": "latest to take effect",
          "effect-asc": "soonest to take effect",
          "announced-desc": "newest known first",
          "announced-asc": "oldest known first",
          severity: "most severe",
          "severity-asc": "least severe",
        };
        // Links shared before the flat list used date / date-asc.
        const sortAliases = { date: "effect-desc", "date-asc": "effect-asc" };
        const severityRank = { major: 0, minor: 1, patch: 2 };

        const boxes = (group) => [...groups[group].querySelectorAll("input")];
        const ticked = (group) => boxes(group).filter((box) => box.checked).map((box) => box.value);
        const names = (group) =>
          boxes(group)
            .filter((box) => box.checked)
            .map((box) => (group === "category" ? categoryWords[box.value] : box.parentElement.textContent.trim()));

        const listWords = (words) => {
          if (words.length <= 1) return words.join("");
          return words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
        };

        const sortList = () => {
          const rows = [...list.children];
          const order = sort.value;
          const byEffectDesc = (a, b) => b.dataset.date.localeCompare(a.dataset.date);
          const byAnnouncedDesc = (a, b) => b.dataset.announced.localeCompare(a.dataset.announced);
          rows.sort((a, b) => {
            if (order === "severity" || order === "severity-asc") {
              const step = order === "severity" ? 1 : -1;
              const bySeverity = (severityRank[a.dataset.severity] - severityRank[b.dataset.severity]) * step;
              return bySeverity !== 0 ? bySeverity : byEffectDesc(a, b);
            }
            if (order === "announced-desc" || order === "announced-asc") {
              const step = order === "announced-desc" ? -1 : 1;
              const byAnnounced = a.dataset.announced.localeCompare(b.dataset.announced) * step;
              return byAnnounced !== 0 ? byAnnounced : byEffectDesc(a, b);
            }
            if (order === "effect-asc") {
              const byEffect = a.dataset.date.localeCompare(b.dataset.date);
              return byEffect !== 0 ? byEffect : byAnnouncedDesc(a, b);
            }
            return byEffectDesc(a, b);
          });
          for (const row of rows) list.append(row);
        };

        const writeUrl = () => {
          const next = new URLSearchParams();
          for (const group of ["direction", "provider", "category", "severity"]) {
            const values = ticked(group);
            if (values.length && values.length < boxes(group).length) next.set(group, values.join(","));
          }
          if (silent.checked) next.set("silent", "1");
          if (sort.value !== "effect-desc") next.set("sort", sort.value);
          const query = next.toString();
          try {
            history.replaceState(null, "", query ? "?" + query : location.pathname);
          } catch (err) {
            // file:// previews refuse replaceState; the filters still work.
          }
        };

        const apply = () => {
          const want = {
            direction: ticked("direction"),
            provider: ticked("provider"),
            category: ticked("category"),
            severity: ticked("severity"),
          };
          let shown = 0;
          for (const item of items) {
            const ok =
              (!want.direction.length || want.direction.includes(item.dataset.direction)) &&
              (!want.provider.length || want.provider.includes(item.dataset.provider)) &&
              (!want.category.length || want.category.includes(item.dataset.category)) &&
              (!want.severity.length || want.severity.includes(item.dataset.severity)) &&
              (!silent.checked || item.dataset.silent === "yes");
            item.hidden = !ok;
            if (ok) shown += 1;
          }
          empty.classList.toggle("shown", shown === 0);

          const parts = [];
          const dirs = names("direction");
          const providers = names("provider");
          const cats = names("category");
          const sevs = names("severity");
          if (dirs.length) parts.push(dirs.map((d) => d + " only").join(", "));
          if (providers.length) parts.push(providers.join(", "));
          if (cats.length) parts.push(cats.join(", "));
          if (sevs.length) parts.push(sevs.join(", "));
          if (silent.checked) parts.push("silent only");
          const count = shown === total ? total + " entries" : shown + "/" + total;
          // The header block is gone, so this line carries what it said: the count,
          // the order, the filters, and that every entry has a source. Short words,
          // because it shares the bottom row with the silent chip and Clear.
          const bits = [count, sortWords[sort.value]];
          if (parts.length) bits.push(parts.join(", "));
          bits.push("sources linked");
          // Break at the separators only, never inside a clause.
          state.textContent = bits.map((bit) => bit.replace(/ /g, "\u00a0")).join(" \u00b7 ");

          sortList();
          writeUrl();
        };

        const read = () => {
          const params = new URLSearchParams(location.search);
          for (const group of ["direction", "provider", "category", "severity"]) {
            const values = (params.get(group) || "").split(",").filter(Boolean);
            for (const box of boxes(group)) box.checked = values.includes(box.value);
          }
          silent.checked = params.get("silent") === "1";
          const wanted = sortAliases[params.get("sort")] || params.get("sort");
          sort.value = sortWords[wanted] ? wanted : "effect-desc";
        };

        document.getElementById("filters").addEventListener("change", apply);
        document.getElementById("filters").addEventListener("submit", (event) => event.preventDefault());
        read();
        apply();
      })();
    </script>
  </body>
</html>
`;

const rfc822 = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toUTCString();
};

const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(siteTitle)}</title>
    <link>${esc(baseUrl)}</link>
    <atom:link href="${esc(baseUrl)}rss.xml" rel="self" type="application/rss+xml" />
    <description>${esc(description)}</description>
    <language>en</language>
${feedEntries
  .map(
    (e) => `    <item>
      <title>${esc(itemTitle(e))}</title>
      <link>${esc(`${baseUrl}#${e.id}`)}</link>
      <guid isPermaLink="false">${esc(e.id)}</guid>
      <pubDate>${rfc822(announcedOf(e))}</pubDate>
      <category>${esc(e.category)}</category>
      <description>${esc(
        `Known from ${label(announcedOf(e))}, takes effect ${label(e.date)}. ${directionWord[e.direction].charAt(0).toUpperCase() + directionWord[e.direction].slice(1)} change. ${bodyText(e.summary)} (${e.severity}${e.silent ? ", silent" : ""}${e.status !== "done" ? `, ${e.status}` : ""}. Sources: ${e.sources.map((s) => s.url).join(" ")})`,
      )}</description>
    </item>`,
  )
  .join("\n")}
  </channel>
</rss>
`;

const feed = {
  version: "https://jsonfeed.org/version/1.1",
  title: siteTitle,
  home_page_url: baseUrl,
  feed_url: `${baseUrl}feed.json`,
  description,
  language: "en",
  items: feedEntries.map((e) => ({
    id: e.id,
    url: `${baseUrl}#${e.id}`,
    title: itemTitle(e),
    content_text: `Known from ${label(announcedOf(e))}, takes effect ${label(e.date)}. ${directionWord[e.direction].charAt(0).toUpperCase() + directionWord[e.direction].slice(1)} change. ${bodyText(e.summary)} (${e.severity}${e.silent ? ", silent" : ""}${
      e.status !== "done" ? `, ${e.status}` : ""
    }. Sources: ${e.sources.map((s) => s.url).join(" ")})`,
    date_published: `${announcedOf(e)}T00:00:00Z`,
    tags: [e.category, e.severity, e.provider, directionWord[e.direction], ...(e.silent ? ["silent"] : [])],
  })),
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// The patterns page: what the log says beyond one entry at a time. It starts
// with the one idea that needs nothing the entries do not carry - how each
// change was found, since every source already carries its kind - and grows as
// ayak#1-#6 land.
const kindWords = {
  "official-changelog": "the provider's own changelog",
  "official-docs": "a docs page or a docs diff",
  "official-blog": "the provider's blog",
  "official-post": "a provider's own post",
  journalist: "a journalist's report",
  community: "a developer's own report",
};
const kindCounts = Object.keys(kindWords)
  .map((kind) => ({
    kind,
    word: kindWords[kind],
    count: entries.reduce((n, entry) => n + entry.sources.filter((s) => s.kind === kind).length, 0),
  }))
  .filter((row) => row.count > 0);
const sourceTotal = kindCounts.reduce((n, row) => n + row.count, 0);
const kindMax = Math.max(...kindCounts.map((row) => row.count));

// Entries per month, split by direction: the pulse of the log. A quiet month is
// only readable as "nothing changed" beside the sweep history, which this page
// says next to the chart rather than pretending to know.
const months = (() => {
  const seen = entries.map((entry) => entry.date.slice(0, 7)).sort();
  const first = seen[0];
  const last = seen[seen.length - 1];
  const out = [];
  let [year, month] = first.split("-").map(Number);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    out.push(key);
    if (key === last) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
})();
const monthRows = months.map((month) => {
  const inMonth = entries.filter((entry) => entry.date.slice(0, 7) === month);
  return {
    month,
    down: inMonth.filter((entry) => entry.direction === "down").length,
    up: inMonth.filter((entry) => entry.direction === "up").length,
    total: inMonth.length,
  };
});
const monthMax = Math.max(1, ...monthRows.map((row) => row.total));
const monthLabel = (month) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`;

// Breaks per provider per quarter. Quarters with no entry are left out of each
// row rather than drawn as zero, and the row says so, because two to five
// entries in a quarter cannot carry a trend and a chart would imply one.
const quarters = (() => {
  const seen = entries.map((entry) => {
    const year = entry.date.slice(0, 4);
    return `${year}-Q${Math.floor((Number(entry.date.slice(5, 7)) - 1) / 3) + 1}`;
  });
  return [...new Set(seen)].sort();
})();
const quarterLabel = (quarter) => {
  const [year, q] = quarter.split("-");
  return `${q} ${year.slice(2)}`;
};
const providerRows = [...new Set(entries.map((entry) => entry.provider_name))]
  .map((provider) => {
    const mine = entries.filter((entry) => entry.provider_name === provider);
    const byQuarter = quarters
      .map((quarter) => ({
        quarter,
        count: mine.filter((entry) => {
          const year = entry.date.slice(0, 4);
          const q = `Q${Math.floor((Number(entry.date.slice(5, 7)) - 1) / 3) + 1}`;
          return `${year}-${q}` === quarter;
        }).length,
      }))
      .filter((row) => row.count > 0);
    return { provider, total: mine.length, byQuarter };
  })
  .sort((a, b) => b.total - a.total || a.provider.localeCompare(b.provider));

// Share of the log by provider, and the notice runway: how many days each
// provider gives between the day a change became known and the day it takes
// effect. The runway is computed only from entries whose found_on is a fact, not
// an estimate, and it says how many that leaves out.
const providerShares = providerRows.map((row) => ({
  ...row,
  share: Math.round((row.total / entries.length) * 100),
}));
const dayGap = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const runway = [...new Set(entries.map((entry) => entry.provider_name))]
  .map((provider) => {
    const days = entries
      .filter((entry) => entry.provider_name === provider)
      .filter((entry) => entry.found_on && !(entry.estimated ?? []).includes("found_on"))
      .map((entry) => dayGap(entry.found_on, entry.date))
      .sort((a, b) => a - b);
    return { provider, days };
  })
  .filter((row) => row.days.length > 0)
  .sort((a, b) => a.days[0] - b.days[0]);
const runwayMedian = (days) => days[Math.floor((days.length - 1) / 2)];
const estimatedCount = entries.filter((entry) => (entry.estimated ?? []).includes("found_on")).length;

const patternsHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${esc(siteTitle)} - patterns in the log</title>
    <meta name="description" content="What the ayak log says across entries: how each change was found." />
    <style>
      :root { color-scheme: light; }
      body {
        margin: 0;
        background: #f7f5f1;
        color: #23201f;
        font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      }
      main { max-width: 780px; margin: 0 auto; padding: 8px 20px 64px; }
      h1 { font-size: 1.15rem; margin: 2px 0 6px; }
      .topbar { display: flex; justify-content: flex-end; margin: 0; line-height: 1.2; }
      .back { white-space: nowrap; font-size: 0.78rem; }
      h2.section { font-size: 1.15rem; margin: 34px 0 6px; }
      p { margin: 0 0 10px; }
      .lede { color: #6b6562; font-size: 0.9rem; }
      figure { margin: 18px 0 8px; }
      figcaption { font-size: 0.78rem; color: #6b6562; margin-top: 8px; }
      .bar { display: grid; grid-template-columns: 1fr; gap: 2px; margin: 0 0 12px; }
      .bar .label { font-size: 0.78rem; color: #3a3532; }
      .bar .track { background: #e9e4dd; border-radius: 6px; height: 20px; overflow: hidden; }
      .bar .fill { background: #176b60; height: 100%; border-radius: 6px; }
      .bar .num { font-size: 0.78rem; color: #6b6562; font-variant-numeric: tabular-nums; }
      .row { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 8px; }
      footer { border-top: 1px solid #e6e1db; margin-top: 28px; padding-top: 12px; font-size: 0.78rem; color: #6b6562; }
      a { color: #176b60; }
      .stack { display: flex; height: 26px; border-radius: 6px; overflow: hidden; background: #e9e4dd; }
      .stack span { display: block; background: #176b60; border-right: 1px solid #f7f5f1; }
      .stack span:nth-child(even) { background: #2f8b7c; }
    </style>
  </head>
  <body>
    <main>
      <p class="topbar"><a class="back" href="${esc(baseUrl)}">The ayak log &rarr;</a></p>
      <h1>How each change was found</h1>
      <p class="lede">
        Every source in the log carries its kind, so this is read off the entries
        rather than judged. ${sourceTotal} sources across ${entries.length} entries.
      </p>
      <figure>
${kindCounts
  .sort((a, b) => b.count - a.count)
  .map(
    (row) => `        <div class="bar">
          <div class="row"><span class="label">${esc(row.word)}</span><span class="num">${row.count}</span></div>
          <div class="track"><div class="fill" style="width:${Math.round((row.count / kindMax) * 100)}%"></div></div>
        </div>`,
  )
  .join("\n")}
        <figcaption>
          ${Math.round((kindCounts.reduce((n, r) => n + (r.kind.startsWith("official") ? r.count : 0), 0) / sourceTotal) * 100)}% of sources are the provider's own pages, ${Math.round((kindCounts.filter((r) => !r.kind.startsWith("official")).reduce((n, r) => n + r.count, 0) / sourceTotal) * 100)}% are outside them. A change found outside the provider's own pages is the closest thing the log has to a silent one.
        </figcaption>
      </figure>
      <h2 class="section">Entries per month</h2>
      <p class="lede">
        ${entries.length} entries between ${monthLabel(monthRows[0].month)} and ${monthLabel(monthRows[monthRows.length - 1].month)}, split into downward and upward. A quiet month means nothing changed only if a sweep happened in it: the log says when the 28 pages were last read at the top of the timeline, and one quiet month without a sweep reads as nobody looked.
      </p>
      <figure>
${monthRows
  .map(
    (row) => `        <div class="bar">
          <div class="row"><span class="label">${esc(monthLabel(row.month))}</span><span class="num">${row.total}${row.total ? ` (${row.down}&darr; ${row.up}&uarr;)` : ""}</span></div>
          <div class="track"><div class="fill" style="width:${Math.round((row.total / monthMax) * 100)}%"></div></div>
        </div>`,
  )
  .join("\n")}
        <figcaption>
          The tallest month is ${monthMax} entries. Upward entries are counted in the same bar; the log has ${entries.filter((e) => e.direction === "up").length} upward against ${entries.filter((e) => e.direction === "down").length} downward overall.
        </figcaption>
      </figure>
      <h2 class="section">Breaks per provider per quarter</h2>
      <p class="lede">
        Entries per provider, by the quarter the change took effect in. Quarters with no entry are left out of the row rather than drawn as a zero, and the counts are two to five per provider-quarter, so this is a record of when things happened, not a trend: with 32 entries a rising line is one entry.
      </p>
      <figure>
${providerRows
  .map(
    (row) => `        <div class="bar">
          <div class="row"><span class="label">${esc(row.provider)}</span><span class="num">${row.total}</span></div>
          <div class="track"><div class="fill" style="width:${Math.round((row.total / providerRows[0].total) * 100)}%"></div></div>
          <div class="num">${row.byQuarter.map((q) => `${esc(quarterLabel(q.quarter))} &middot; ${q.count}`).join(" &nbsp; ")}</div>
        </div>`,
  )
  .join("\n")}
        <figcaption>
          ${providerRows.length} providers, ${quarters.length} quarters from ${esc(quarterLabel(quarters[0]))} to ${esc(quarterLabel(quarters[quarters.length - 1]))}. Google's ${providerRows[0].total} entries sit mostly in one quarter, which is what a backfill looks like rather than a habit.
        </figcaption>
      </figure>
      <h2 class="section">Share of the log by provider</h2>
      <p class="lede">
        The same ${entries.length} entries as one bar, so the question "who dominates the log" has an answer without counting rows. It does not say whether a provider changes more or is watched harder: the watchlist gives Google 5 pages, OpenAI 4, GitHub 4, Anthropic 3, Mistral 3, Microsoft 2, Cerebras 2, Hugging Face 2, and AWS, DeepSeek and xAI one each.
      </p>
      <figure>
        <div class="stack">
${providerShares
  .map(
    (row) => `          <span style="width:${(row.total / entries.length) * 100}%" title="${esc(row.provider)}: ${row.total}"></span>`,
  )
  .join("\n")}
        </div>
        <figcaption>
${providerShares.map((row) => `${esc(row.provider)} ${row.total} (${row.share}%)`).join(" &middot; ")}
        </figcaption>
      </figure>

      <h2 class="section">Notice runway</h2>
      <p class="lede">
        Days between the day a change became known and the day it takes effect, per provider: the warning a working integration gets. Read only from the ${entries.length - estimatedCount} entries whose date became known is a fact; the other ${estimatedCount} were found when they were backfilled, so their runway would be zero by construction rather than by the provider's choice.
      </p>
      <figure>
${runway
  .map(
    (row) => `        <div class="bar">
          <div class="row"><span class="label">${esc(row.provider)}</span><span class="num">${row.days[0]}&ndash;${row.days[row.days.length - 1]} days</span></div>
          <div class="num">${row.days.length} entr${row.days.length === 1 ? "y" : "ies"}, ${runwayMedian(row.days)} days typical${row.days[0] === 0 ? ", one became known the day it took effect" : ""}</div>
        </div>`,
  )
  .join("\n")}
        <figcaption>
          Sorted by the shortest runway first. A provider with one entry has a number, not a habit, and a zero means that change became known the day it took effect.
        </figcaption>
      </figure>
      <p>
        <a href="../">Back to the timeline</a>. More patterns land here as ayak#1-#6 complete.
      </p>
      <footer>
        <p>The log is <a href="https://github.com/irvan-putra/ayak/blob/main/LICENSE-DATA">CC BY-NC-SA 4.0</a>; the code is MIT. Built with AI assistance (Instinct).</p>
      </footer>
    </main>
  </body>
</html>
`;

writeFileSync(new URL("index.html", OUT), html);
writeFileSync(new URL("rss.xml", OUT), rss);
writeFileSync(new URL("feed.json", OUT), `${JSON.stringify(feed, null, 2)}\n`);
mkdirSync(new URL("patterns/", OUT), { recursive: true });
writeFileSync(new URL("patterns/index.html", OUT), patternsHtml);

console.log(`_site/: index.html with ${entries.length} entries, rss.xml, feed.json`);
console.log(`base_url: ${baseUrl}`);
