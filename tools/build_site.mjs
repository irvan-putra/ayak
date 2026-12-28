// Builds the static site and the two feeds from data/entries/ and site.config.json.
// No dependencies: run `node tools/build_site.mjs`, which writes _site/.
//
// Everything absolute comes from base_url in site.config.json, so a fork that
// edits that one file points the site, the permalinks and both feeds at its own
// domain. Links inside the page itself are relative, so it also works under
// github.io/<repo>/.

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

const inForce = entries.filter((e) => e.status !== "announced");
const upcoming = entries
  .filter((e) => e.status === "announced")
  .sort((a, b) => a.date.localeCompare(b.date));
const feedEntries = [...inForce, ...upcoming];

const categories = ["rate-limit", "pricing-tier", "model-feature", "policy-tos"];
const severities = ["major", "minor", "patch"];
const providers = [...new Set(entries.map((e) => e.provider_name))].sort((a, b) =>
  a.localeCompare(b),
);

const options = (values, current) =>
  values
    .map((v) => {
      const value = typeof v === "string" ? v : v.value;
      const text = typeof v === "string" ? v : v.text;
      const selected = value === current ? " selected" : "";
      return `<option value="${esc(value)}"${selected}>${esc(text)}</option>`;
    })
    .join("\n            ");

const itemTitle = (entry) =>
  entry.title.toLowerCase().startsWith(entry.provider_name.toLowerCase())
    ? entry.title
    : `${entry.provider_name}: ${entry.title}`;

const sourceLinks = (entry) =>
  entry.sources
    .map(
      (s) =>
        `<a href="${esc(s.url)}" rel="noreferrer">${esc(s.publisher)}</a>`,
    )
    .join(", ");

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
      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 12px 16px;
        align-items: end;
        margin: 24px 0 8px;
        padding: 14px;
        background: #fffdfa;
        border: 1px solid #e6e1db;
        border-radius: 12px;
      }
      .filters label { display: flex; flex-direction: column; gap: 4px; font-size: 0.8rem; color: #6b6562; }
      .filters select { font: inherit; padding: 7px 9px; border: 1px solid #d8d2cb; border-radius: 8px; background: #fff; min-height: 40px; }
      .filters .check { flex-direction: row; align-items: center; gap: 8px; font-size: 0.9rem; color: #23201f; min-height: 40px; }
      .filters .check input { width: 18px; height: 18px; }
      .filters .clear { margin-left: auto; font-size: 0.9rem; color: #176b60; }
      .count { color: #6b6562; font-size: 0.9rem; margin: 0 0 8px; }
      .group-title { font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.06em; color: #6b6562; margin: 28px 0 4px; }
      .group[hidden] { display: none; }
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
        .filters { flex-direction: column; align-items: stretch; }
        .filters .clear { margin-left: 0; }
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
        <label>Provider
          <select name="provider" id="provider">
            <option value="">All providers</option>
            ${options(providers.map((p) => ({ value: entries.find((e) => e.provider_name === p).provider, text: p })), "")}
          </select>
        </label>
        <label>Category
          <select name="category" id="category">
            <option value="">All categories</option>
            ${options(categories, "")}
          </select>
        </label>
        <label>Severity
          <select name="severity" id="severity">
            <option value="">All severities</option>
            ${options(severities, "")}
          </select>
        </label>
        <label class="check"><input type="checkbox" id="silent" name="silent" value="1" /> Silent changes only</label>
        <a class="clear" href="./" id="clear">Clear</a>
      </form>

      <p class="count" id="count" aria-live="polite">${entries.length} of ${entries.length} entries shown.</p>

      <section class="group" id="upcoming">
        <h2 class="group-title">Announced, not yet in effect</h2>
        <ol class="timeline">
${upcoming.map(entryHtml).join("\n")}
        </ol>
      </section>

      <section class="group" id="in-force">
        <h2 class="group-title">In force</h2>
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
        const form = document.getElementById("filters");
        const provider = document.getElementById("provider");
        const category = document.getElementById("category");
        const severity = document.getElementById("severity");
        const silent = document.getElementById("silent");
        const count = document.getElementById("count");
        const empty = document.getElementById("empty");
        const items = [...document.querySelectorAll(".entry")];
        const total = items.length;

        const read = () => {
          const params = new URLSearchParams(location.search);
          provider.value = params.get("provider") || "";
          category.value = params.get("category") || "";
          severity.value = params.get("severity") || "";
          silent.checked = params.get("silent") === "1";
        };

        const apply = () => {
          const p = provider.value;
          const c = category.value;
          const s = severity.value;
          const silentOnly = silent.checked;
          let shown = 0;
          for (const item of items) {
            const ok =
              (!p || item.dataset.provider === p) &&
              (!c || item.dataset.category === c) &&
              (!s || item.dataset.severity === s) &&
              (!silentOnly || item.dataset.silent === "yes");
            item.hidden = !ok;
            if (ok) shown += 1;
          }
          count.textContent = shown + " of " + total + " entries shown.";
          empty.classList.toggle("shown", shown === 0);
          for (const group of document.querySelectorAll(".group")) {
            const visible = [...group.querySelectorAll(".entry")].some((item) => !item.hidden);
            group.hidden = !visible;
          }

          const params = new URLSearchParams();
          if (p) params.set("provider", p);
          if (c) params.set("category", c);
          if (s) params.set("severity", s);
          if (silentOnly) params.set("silent", "1");
          const query = params.toString();
          try {
            history.replaceState(null, "", query ? "?" + query : location.pathname);
          } catch (err) {
            // file:// previews refuse replaceState; the filters still work.
          }
        };

        form.addEventListener("change", apply);
        form.addEventListener("submit", (event) => event.preventDefault());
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
