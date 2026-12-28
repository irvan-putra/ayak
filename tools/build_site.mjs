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

const ROOT = new URL("../", import.meta.url);
const OUT = new URL("../_site/", import.meta.url);

const config = JSON.parse(readFileSync(new URL("site.config.json", ROOT), "utf8"));
const baseUrl = config.base_url.endsWith("/") ? config.base_url : `${config.base_url}/`;
const siteTitle = config.title || "ayak";
const description =
  "A timeline of breaking changes across AI providers: rate limits, pricing and credits, model deprecations, and policy resets.";

const dir = new URL("data/entries/", ROOT);
const entries = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")))
  .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : b.date.localeCompare(a.date)));

const inForce = entries.filter((e) => e.status !== "announced");
const upcoming = entries
  .filter((e) => e.status === "announced")
  .sort((a, b) => a.date.localeCompare(b.date));
const feedEntries = [...inForce, ...upcoming];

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

const categories = [
  { value: "rate-limit", label: "rate limits" },
  { value: "pricing-tier", label: "pricing" },
  { value: "model-feature", label: "models" },
  { value: "policy-tos", label: "policy" },
];
const severities = ["major", "minor", "patch"];
const providerMap = new Map();
for (const entry of entries) providerMap.set(entry.provider, entry.provider_name);
const providers = [...providerMap]
  .map(([value, text]) => ({ value, text }))
  .sort((a, b) => a.text.localeCompare(b.text));

const itemTitle = (entry) =>
  entry.title.toLowerCase().startsWith(entry.provider_name.toLowerCase())
    ? entry.title
    : `${entry.provider_name}: ${entry.title}`;

const sourceLinks = (entry) =>
  entry.sources.map((s) => `<a href="${esc(s.url)}" rel="noreferrer">${esc(s.publisher)}</a>`).join(", ");

const entryHtml = (entry) => {
  const due = entry.status === "announced" ? "due " : "";
  const noticeWord = entry.status === "announced" ? "notice" : "announced";
  const announced =
    entry.announced && entry.announced !== entry.date
      ? `<span class="note">${noticeWord} ${label(entry.announced)}</span>`
      : "";
  const status =
    entry.status === "cancelled" || entry.status === "replaced" || entry.status === "reversed"
      ? `<span class="status">${esc(entry.status)}</span>`
      : "";
  const silent = entry.silent ? `<span class="flag">silent</span>` : "";
  return `      <li class="entry" id="${esc(entry.id)}"
          data-date="${esc(entry.date)}"
          data-provider="${esc(entry.provider)}"
          data-category="${esc(entry.category)}"
          data-severity="${esc(entry.severity)}"
          data-silent="${entry.silent ? "yes" : "no"}">
        <p class="when">${due}<time datetime="${esc(entry.date)}">${label(entry.date)}</time> ${status}${silent} ${announced}</p>
        <h2><a href="#${esc(entry.id)}">${esc(entry.title)}</a></h2>
        <p class="tags"><span class="provider">${esc(entry.provider_name)}</span> <span class="category">${esc(entry.category)}</span> <span class="severity severity-${esc(entry.severity)}">${esc(entry.severity)}</span> ${announced}</p>
        <p class="summary">${esc(entry.summary)}</p>
        <p class="sources">Sources: ${sourceLinks(entry)}</p>
      </li>`;
};

// Short labels first, so each group fills its grid as a tidy block instead of a
// ragged one. Sorted once, at build time: re-sorting when a box is ticked would
// move the next box out from under the finger.
const byLength = (items) =>
  [...items].sort((a, b) => a.text.length - b.text.length || a.text.localeCompare(b.text));

const checkGroup = (id, legend, items) => `        <fieldset class="group">
          <legend>${esc(legend)}</legend>
          <div class="checks" id="${id}">
${byLength(items)
  .map(
    (item) => `            <label><input type="checkbox" value="${esc(item.value)}" /> ${esc(item.text)}</label>`,
  )
  .join("\n")}
          </div>
        </fieldset>`;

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
      main { max-width: 780px; margin: 0 auto; padding: 32px 20px 64px; }
      header h1 { font-size: 2rem; margin: 0 0 8px; letter-spacing: -0.02em; }
      header p { margin: 0 0 8px; }
      .lede { font-size: 1.05rem; color: #4a4543; max-width: 60ch; }
      .meta { color: #6b6562; font-size: 0.9rem; }

      .filters { margin: 12px 0 6px; padding: 6px 8px 8px; background: #fffdfa; border: 1px solid #e6e1db; border-radius: 10px; }
      .group { margin: 0; padding: 0; border: 0; }
      .group + .group { margin-top: 0; }
      .group legend { padding: 0; font-size: 0.66rem; text-transform: uppercase; letter-spacing: 0.07em; color: #6b6562; }
      /* Equal tracks, so the three groups line up on the same edges and the last
         cell of an odd group sits in the first column instead of hanging. The row
         stays 40px tall however small the text gets: that is the tappable part. */
      .checks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 4px; }
      @media (min-width: 360px) { .checks { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
      @media (min-width: 700px) { .checks { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
      .checks label { display: flex; align-items: center; gap: 4px; font-size: 0.78rem; line-height: 1.2; min-height: 40px; }
      .checks input, .extras input { width: 14px; height: 14px; margin: 0; flex: none; }
      .extras { display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; margin-top: 4px; padding-top: 2px; border-top: 1px solid #eee8e1; }
      .extras label { display: flex; align-items: center; gap: 6px; font-size: 0.8rem; min-height: 40px; }
      .extras select { font: inherit; font-size: 0.8rem; padding: 4px 6px; border: 1px solid #d8d2cb; border-radius: 7px; background: #fff; min-height: 32px; }
      .state { margin: 4px 0 0; font-size: 0.8rem; color: #6b6562; }
      .state a { color: #176b60; }

      .group-title { font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.06em; color: #6b6562; margin: 28px 0 4px; }
      .group-title span { text-transform: none; letter-spacing: 0; font-weight: 400; }
      section[hidden] { display: none; }
      ol.timeline { list-style: none; margin: 0; padding: 0; }
      .entry { padding: 20px 0; border-top: 1px solid #e6e1db; }
      .entry .when { margin: 0 0 4px; font-size: 0.85rem; color: #6b6562; font-variant-numeric: tabular-nums; }
      .entry h2 { font-size: 1.15rem; margin: 0 0 6px; line-height: 1.35; }
      .entry h2 a { color: #23201f; text-decoration: none; }
      .entry h2 a:hover { text-decoration: underline; }
      .tags { margin: 0 0 8px; font-size: 0.8rem; color: #6b6562; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
      .tags .provider { font-weight: 600; color: #23201f; }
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
      .sources { margin: 0; font-size: 0.85rem; color: #6b6562; }
      .sources a { color: #176b60; }
      .empty { display: none; padding: 24px 0; color: #6b6562; }
      .empty.shown { display: block; }
      footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #e6e1db; font-size: 0.85rem; color: #6b6562; }
      footer a { color: #176b60; }
      @media (max-width: 560px) {
        .extras { gap: 0 10px; }
      }
    </style>
  </head>
  <body>
    <main>
      <header>
        <h1>${esc(siteTitle)}</h1>
        <p class="lede">${esc(description)}</p>
        <p class="meta">${entries.length} entries, newest first. Every entry links at least one source.</p>
      </header>

      <form class="filters" id="filters">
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
)}
        <div class="extras">
          <label><input type="checkbox" id="silent" /> Silent only</label>
          <label>Sort
            <select id="sort">
              <option value="date">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="severity">Most severe first</option>
              <option value="severity-asc">Least severe first</option>
            </select>
          </label>
          <a href="./" id="clear">Clear</a>
        </div>
        <p class="state" id="state" aria-live="polite"></p>
      </form>

      <section class="group-section" id="upcoming">
        <h2 class="group-title">Announced, not yet in effect <span>soonest first</span></h2>
        <ol class="timeline">
${upcoming.map(entryHtml).join("\n")}
        </ol>
      </section>

      <section class="group-section" id="in-force">
        <h2 class="group-title">In force <span id="sort-note">newest first</span></h2>
        <ol class="timeline">
${inForce.map(entryHtml).join("\n")}
        </ol>
      </section>
      <p class="empty" id="empty">No entry matches these filters.</p>

      <footer>
        <p>Feeds: <a href="rss.xml">RSS</a> &middot; <a href="feed.json">JSON</a>. The log is <a href="https://github.com/irvan-putra/ayak/blob/main/LICENSE-DATA">CC BY-NC-SA 4.0</a>; the code is MIT. Entries are never deleted: a correction or a reversal is a new entry that points at the old one.</p>
        <p>Built with AI assistance (Instinct). Not everything has been reviewed by Irvan.</p>
      </footer>
    </main>
    <script>
      (() => {
        const params = () => new URLSearchParams(location.search);
        const groups = {
          provider: document.getElementById("provider-checks"),
          category: document.getElementById("category-checks"),
          severity: document.getElementById("severity-checks"),
        };
        const silent = document.getElementById("silent");
        const sort = document.getElementById("sort");
        const state = document.getElementById("state");
        const empty = document.getElementById("empty");
        const sortNote = document.getElementById("sort-note");
        const items = [...document.querySelectorAll(".entry")];
        const total = items.length;
        const sections = {
          upcoming: document.getElementById("upcoming"),
          inForce: document.getElementById("in-force"),
        };
        const categoryWords = {
          "rate-limit": "rate limits",
          "pricing-tier": "pricing",
          "model-feature": "models",
          "policy-tos": "policy",
        };
        const sortWords = {
          date: "newest first",
          "date-asc": "oldest first",
          severity: "most severe first",
          "severity-asc": "least severe first",
        };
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

        const sortSection = (section) => {
          if (!section) return;
          const list = section.querySelector("ol");
          const rows = [...list.children];
          const byDate = (a, b) => b.dataset.date.localeCompare(a.dataset.date);
          const order = sort.value;
          rows.sort((a, b) => {
            if (order === "severity" || order === "severity-asc") {
              const step = order === "severity" ? 1 : -1;
              const bySeverity = (severityRank[a.dataset.severity] - severityRank[b.dataset.severity]) * step;
              if (bySeverity !== 0) return bySeverity;
              return byDate(a, b);
            }
            if (order === "date-asc") return a.dataset.date.localeCompare(b.dataset.date);
            return byDate(a, b);
          });
          for (const row of rows) list.append(row);
        };

        const writeUrl = () => {
          const next = new URLSearchParams();
          for (const group of ["provider", "category", "severity"]) {
            const values = ticked(group);
            if (values.length && values.length < boxes(group).length) next.set(group, values.join(","));
          }
          if (silent.checked) next.set("silent", "1");
          if (sort.value !== "date") next.set("sort", sort.value);
          const query = next.toString();
          try {
            history.replaceState(null, "", query ? "?" + query : location.pathname);
          } catch (err) {
            // file:// previews refuse replaceState; the filters still work.
          }
        };

        const apply = () => {
          const want = {
            provider: ticked("provider"),
            category: ticked("category"),
            severity: ticked("severity"),
          };
          let shown = 0;
          for (const item of items) {
            const ok =
              (!want.provider.length || want.provider.includes(item.dataset.provider)) &&
              (!want.category.length || want.category.includes(item.dataset.category)) &&
              (!want.severity.length || want.severity.includes(item.dataset.severity)) &&
              (!silent.checked || item.dataset.silent === "yes");
            item.hidden = !ok;
            if (ok) shown += 1;
          }
          for (const section of Object.values(sections)) {
            section.hidden = ![...section.querySelectorAll(".entry")].some((item) => !item.hidden);
          }
          empty.classList.toggle("shown", shown === 0);

          const parts = [];
          const providers = names("provider");
          const cats = names("category");
          const sevs = names("severity");
          if (providers.length) parts.push("from " + listWords(providers));
          if (cats.length) parts.push("showing " + listWords(cats));
          if (sevs.length) parts.push("at " + listWords(sevs));
          if (silent.checked) parts.push("silent only");
          const count = shown === total ? total + " entries" : shown + " of " + total + " entries";
          state.textContent = count + ", " + sortWords[sort.value] + (parts.length ? ", " + parts.join(", ") : "") + ".";
          sortNote.textContent = sortWords[sort.value];

          // The announced list keeps its own order: soonest deadline first.
          sortSection(sections.inForce);
          writeUrl();
        };

        const read = () => {
          const params = new URLSearchParams(location.search);
          for (const group of ["provider", "category", "severity"]) {
            const values = (params.get(group) || "").split(",").filter(Boolean);
            for (const box of boxes(group)) box.checked = values.includes(box.value);
          }
          silent.checked = params.get("silent") === "1";
          const wanted = params.get("sort");
          sort.value = sortWords[wanted] ? wanted : "date";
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
      <pubDate>${rfc822(e.date)}</pubDate>
      <category>${esc(e.category)}</category>
      <description>${esc(
        `${e.summary} (${e.severity}${e.silent ? ", silent" : ""}${e.status !== "done" ? `, ${e.status}` : ""}. Sources: ${e.sources.map((s) => s.url).join(" ")})`,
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
    content_text: `${e.summary} (${e.severity}${e.silent ? ", silent" : ""}${
      e.status !== "done" ? `, ${e.status}` : ""
    }. Sources: ${e.sources.map((s) => s.url).join(" ")})`,
    date_published: `${e.date}T00:00:00Z`,
    tags: [e.category, e.severity, e.provider, ...(e.silent ? ["silent"] : [])],
  })),
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
writeFileSync(new URL("index.html", OUT), html);
writeFileSync(new URL("rss.xml", OUT), rss);
writeFileSync(new URL("feed.json", OUT), `${JSON.stringify(feed, null, 2)}\n`);

console.log(`_site/: index.html with ${entries.length} entries, rss.xml, feed.json`);
console.log(`base_url: ${baseUrl}`);
