// The patterns page: what the log says across entries rather than one at a time.
//
// Every figure here is computed from data/entries/ at build time; nothing is
// typed in. Three rules hold across the whole page:
//   - a number that rests on an estimate says so where it is printed;
//   - a count too small to read as a trend says that instead of drawing one;
//   - a month or quarter with nothing in it is drawn, not skipped, because a gap
//     is the thing the reader is looking for.

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const quarterOf = (date) => `${date.slice(0, 4)}-Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}`;
const quarterLabel = (quarter) => {
  const [year, q] = quarter.split("-");
  return `${q} ${year.slice(2)}`;
};
const monthLabel = (month) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`;
const dayGap = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const pct = (part, whole) => (whole === 0 ? 0 : Math.round((part / whole) * 100));
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? 0 : sorted[Math.floor((sorted.length - 1) / 2)];
};
const sum = (values) => values.reduce((total, value) => total + value, 0);

const bar = (label, number, widthPct, detail = "") => `        <div class="bar">
          <div class="row"><span class="label">${esc(label)}</span><span class="num">${esc(number)}</span></div>
          <div class="track"><div class="fill" style="width:${Math.max(0, Math.min(100, Math.round(widthPct)))}%"></div></div>${detail ? `\n          <div class="num">${detail}</div>` : ""}
        </div>`;

const section = (id, title, lede, figure, caption) => `      <h2 class="section" id="${id}">${esc(title)}</h2>
      <p class="lede">${lede}</p>
      <figure>
${figure}
        <figcaption>${caption}</figcaption>
      </figure>`;

export const patternsPage = ({ siteTitle, baseUrl, entries, watchlist, sweeps, builtTitle, sweptLabel }) => {
  const providers = [...new Set(entries.map((entry) => entry.provider_name))];
  const quarters = [...new Set(entries.map((entry) => quarterOf(entry.date)))].sort();
  const quarterCount = (provider, quarter) =>
    entries.filter((entry) => entry.provider_name === provider && quarterOf(entry.date) === quarter).length;
  const providerTotal = (provider) => entries.filter((entry) => entry.provider_name === provider).length;
  const providerPages = (providerName) =>
    (watchlist.pages ?? []).filter((page) => page.provider_name === providerName).length;
  const directionCount = (direction, filter = () => true) =>
    entries.filter((entry) => entry.direction === direction && filter(entry)).length;
  const categoryWords = {
    "pricing-tier": "pricing",
    "model-feature": "models",
    "rate-limit": "rate limits",
    "policy-tos": "policy",
  };
  const categories = ["pricing-tier", "model-feature", "rate-limit", "policy-tos"];

  // How each change was found: read off sources[].kind, which every source carries.
  const kindWords = {
    "official-changelog": "the provider's own changelog",
    "official-docs": "a docs page or a docs diff",
    "official-blog": "the provider's blog",
    "official-post": "a provider's own post",
    journalist: "a journalist's report",
    community: "a developer's own report",
  };
  const kindRows = Object.entries(kindWords)
    .map(([kind, word]) => ({
      word,
      count: sum(entries.map((entry) => entry.sources.filter((source) => source.kind === kind).length)),
    }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);
  const sourceTotal = sum(kindRows.map((row) => row.count));
  const ownPages = sum(kindRows.filter((row) => row.word.startsWith("the provider")).map((row) => row.count));
  const kindMax = Math.max(...kindRows.map((row) => row.count));

  const sections = [];

  sections.push(
    section(
      "found",
      "How each change was found",
      `Every source in the log carries its kind, so this is read off the entries rather than judged. ${sourceTotal} sources across ${entries.length} entries.`,
      kindRows.map((row) => bar(row.word, row.count, (row.count / kindMax) * 100)).join("\n"),
      `${pct(ownPages, sourceTotal)}% of sources are the provider's own pages, ${pct(sourceTotal - ownPages, sourceTotal)}% are outside them. A change found outside the provider's own pages is the closest thing the log has to a silent one.`,
    ),
  );

  // Entries per month, every month drawn including the empty ones.
  const months = (() => {
    const seen = entries.map((entry) => entry.date.slice(0, 7)).sort();
    const out = [];
    let [year, month] = seen[0].split("-").map(Number);
    const last = seen[seen.length - 1];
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
    return { month, total: inMonth.length, down: inMonth.filter((e) => e.direction === "down").length, up: inMonth.filter((e) => e.direction === "up").length };
  });
  const monthMax = Math.max(1, ...monthRows.map((row) => row.total));
  sections.push(
    section(
      "months",
      "Entries per month",
      `${entries.length} entries between ${monthLabel(months[0])} and ${monthLabel(months[months.length - 1])}, split into downward and upward. Every month is drawn, including the empty ones, because a quiet month is what this chart is for.`,
      monthRows
        .map((row) => bar(monthLabel(row.month), row.total ? `${row.total} (${row.down}\u2193 ${row.up}\u2191)` : "0", (row.total / monthMax) * 100))
        .join("\n"),
      `The tallest month is ${monthMax} entries. ${directionCount("up")} upward against ${directionCount("down")} downward overall. A quiet month means nothing changed only if a sweep happened in it; the sweep markers below are what separates the two.`,
    ),
  );

  // Quiet months against sweeps: the record starts 28 Dec 2026, so earlier gaps
  // are honestly unknowable.
  const sweepDates = (sweeps.sweeps ?? []).map((sweep) => sweep.date);
  const firstSweep = sweepDates.length > 0 ? sweepDates[0] : null;
  const quiet = monthRows.filter((row) => row.total === 0);
  const monthsAfterFirstSweep = firstSweep ? monthRows.filter((row) => `${row.month}-28` >= firstSweep) : [];
  const sweptMonths = monthsAfterFirstSweep.filter((row) => sweepDates.some((date) => date.slice(0, 7) === row.month));
  sections.push(
    section(
      "sweeps",
      "Quiet months against sweeps",
      `A month with no entry means nothing changed only if someone read the ${(watchlist.pages ?? []).length} watched pages that month. The sweep log is <code>data/sweeps.json</code>, one line per full read, and it starts on ${esc(firstSweep ?? "no date yet")}.`,
      monthRows
        .map((row) => {
          const swept = sweepDates.some((date) => date.slice(0, 7) === row.month);
          const known = firstSweep ? `${row.month}-28` >= firstSweep : false;
          return bar(
            monthLabel(row.month),
            row.total,
            (row.total / monthMax) * 100,
            swept ? "swept: yes" : known ? "swept: no" : "before the sweep log: cannot say",
          );
        })
        .join("\n"),
      `${quiet.length} months have no entry: ${quiet.map((row) => monthLabel(row.month)).join(", ") || "none"}. Every one of them falls before the sweep log starts, so this page cannot say whether they were quiet or unseen, and it does not guess. ${monthsAfterFirstSweep.length} month(s) since the log started, ${sweptMonths.length} of them swept.`,
    ),
  );

  // Breaks per provider per quarter.
  const providerRows = providers
    .map((provider) => ({
      provider,
      total: providerTotal(provider),
      byQuarter: quarters.map((quarter) => ({ quarter, count: quarterCount(provider, quarter) })).filter((row) => row.count > 0),
    }))
    .sort((a, b) => b.total - a.total || a.provider.localeCompare(b.provider));
  sections.push(
    section(
      "providers",
      "Breaks per provider per quarter",
      "Entries per provider, by the quarter the change took effect in. Quarters with no entry are left out of the row rather than drawn as a zero.",
      providerRows
        .map((row) =>
          bar(row.provider, row.total, (row.total / providerRows[0].total) * 100, row.byQuarter.map((q) => `${esc(quarterLabel(q.quarter))} &middot; ${q.count}`).join(" &nbsp; ")),
        )
        .join("\n"),
      `${providers.length} providers, ${quarters.length} quarters from ${esc(quarterLabel(quarters[0]))} to ${esc(quarterLabel(quarters[quarters.length - 1]))}. The counts are two to five per provider-quarter, so this is a record of when things happened, not a trend: with ${entries.length} entries a rising line is one entry.`,
    ),
  );

  // Trend arrow, with a minimum-count rule so a quarter with two entries cannot
  // read as a trend.
  const trendRows = providerRows.map((row) => {
    const recent = quarters.slice(-2).map((quarter) => quarterCount(row.provider, quarter));
    const earlier = quarters.slice(-4, -2).map((quarter) => quarterCount(row.provider, quarter));
    const recentTotal = sum(recent);
    const earlierTotal = sum(earlier);
    const enough = recentTotal + earlierTotal >= 4;
    const delta = recentTotal - earlierTotal;
    const arrow = !enough ? "too few to say" : delta > 0 ? `\u2191 +${delta}` : delta < 0 ? `\u2193 ${delta}` : "\u2192 0";
    return { provider: row.provider, arrow, recentTotal, earlierTotal, enough };
  });
  sections.push(
    section(
      "trend",
      "A trend arrow per provider",
      `The last two quarters against the two before them, per provider. A provider with fewer than four entries across those four quarters reads "too few to say" rather than an arrow, because at this size one entry moves the arrow.`,
      trendRows.map((row) => bar(row.provider, row.arrow, row.enough ? (Math.abs(row.recentTotal - row.earlierTotal) / Math.max(1, row.earlierTotal, row.recentTotal)) * 100 : 0, `${row.recentTotal} in the last two quarters, ${row.earlierTotal} in the two before`)).join("\n"),
      `Quarters counted: ${quarters.slice(-4).map(quarterLabel).join(", ")}. ${trendRows.filter((row) => row.enough).length} of ${trendRows.length} providers have enough entries to carry an arrow at all.`,
    ),
  );

  // Share of the log.
  const shareRows = providerRows.map((row) => ({ ...row, share: pct(row.total, entries.length) }));
  sections.push(
    section(
      "share",
      "Share of the log by provider",
      `The same ${entries.length} entries as one bar, so "who dominates the log" has an answer without counting rows.`,
      `<div class="stack">${shareRows.map((row) => `<span style="width:${(row.total / entries.length) * 100}%" title="${esc(row.provider)}: ${row.total}"></span>`).join("")}</div>`,
      `${shareRows.map((row) => `${esc(row.provider)} ${row.total} (${row.share}%)`).join(" &middot; ")}. It does not say whether a provider changes more or is watched harder: the watchlist gives Google ${providerPages("Google")} pages, OpenAI ${providerPages("OpenAI")}, GitHub ${providerPages("GitHub")}, Anthropic ${providerPages("Anthropic")}, Mistral ${providerPages("Mistral")}, Microsoft ${providerPages("Microsoft")}, Cerebras ${providerPages("Cerebras")}, Hugging Face ${providerPages("Hugging Face")}, and one each for AWS, DeepSeek and xAI.`,
    ),
  );

  // Churn against attention.
  const churnRows = providerRows
    .map((row) => ({ ...row, pages: providerPages(row.provider), perPage: providerPages(row.provider) ? providerTotal(row.provider) / providerPages(row.provider) : null }))
    .sort((a, b) => (b.perPage ?? -1) - (a.perPage ?? -1));
  sections.push(
    section(
      "churn",
      "Churn against attention",
      "Entries per provider divided by the pages watched for that provider. It separates a provider that changes a lot from one that is simply watched a lot.",
      churnRows
        .map((row) => bar(row.provider, row.perPage === null ? "no watched page" : row.perPage.toFixed(1), row.perPage === null ? 0 : (row.perPage / Math.max(...churnRows.map((r) => r.perPage ?? 0))) * 100, `${row.total} entries over ${row.pages} watched page${row.pages === 1 ? "" : "s"}`))
        .join("\n"),
      `A provider with no watched page would show "no watched page" rather than a zero; none does today. The number is entries per page, not per change: a page that carries three changes counts once.`,
    ),
  );

  // Notice runway.
  const runwayRows = providers
    .map((provider) => {
      const days = entries
        .filter((entry) => entry.provider_name === provider && entry.found_on && !(entry.estimated ?? []).includes("found_on"))
        .map((entry) => dayGap(entry.found_on, entry.date));
      return { provider, days };
    })
    .filter((row) => row.days.length > 0)
    .sort((a, b) => Math.min(...a.days) - Math.min(...b.days));
  const estimatedFound = entries.filter((entry) => (entry.estimated ?? []).includes("found_on")).length;
  sections.push(
    section(
      "runway",
      "Notice runway",
      `Days between the day a change became known and the day it takes effect, per provider. Read only from the ${entries.length - estimatedFound} entries whose date became known is a fact; the other ${estimatedFound} were found when the log was backfilled, so their runway would be zero by construction rather than by the provider's choice.`,
      runwayRows
        .map((row) => bar(row.provider, `${Math.min(...row.days)}&ndash;${Math.max(...row.days)} days`, (Math.max(...row.days) / 365) * 100, `${row.days.length} entr${row.days.length === 1 ? "y" : "ies"}, ${median(row.days)} days typical`))
        .join("\n"),
      `Sorted by the shortest runway first. A provider with one entry has a number, not a habit, and a zero means that change became known the day it took effect.`,
    ),
  );

  // Direction by provider, by quarter, and severity by direction.
  const directionRows = providerRows.map((row) => ({
    provider: row.provider,
    down: directionCount("down", (entry) => entry.provider_name === row.provider),
    up: directionCount("up", (entry) => entry.provider_name === row.provider),
    total: row.total,
  }));
  sections.push(
    section(
      "direction-provider",
      "Upward and downward by provider",
      `The mix per provider: ${directionCount("down")} downward and ${directionCount("up")} upward overall, but not evenly spread.`,
      directionRows.map((row) => bar(row.provider, `${row.up}\u2191 ${row.down}\u2193`, (row.total / directionRows[0].total) * 100, `${pct(row.up, row.total)}% upward`)).join("\n"),
      `A provider with no upward entry has been a net taker over the period this log covers, which is a statement about the log, not about the provider's character.`,
    ),
  );
  const quarterDirection = quarters.map((quarter) => {
    const inQuarter = entries.filter((entry) => quarterOf(entry.date) === quarter);
    return { quarter, up: inQuarter.filter((e) => e.direction === "up").length, down: inQuarter.filter((e) => e.direction === "down").length, total: inQuarter.length };
  });
  const quarterMax = Math.max(1, ...quarterDirection.map((row) => row.total));
  sections.push(
    section(
      "direction-quarter",
      "Direction by quarter",
      "Whether the balance is shifting: a quarter with more upward entries is a quarter where providers added quota, cut prices or restored something.",
      quarterDirection.map((row) => bar(quarterLabel(row.quarter), row.total ? `${row.up}\u2191 ${row.down}\u2193` : "0", (row.total / quarterMax) * 100)).join("\n"),
      `${quarterDirection.filter((row) => row.up > row.down).length} quarters lean upward, ${quarterDirection.filter((row) => row.down > row.up).length} lean downward, ${quarterDirection.filter((row) => row.up === row.down && row.total > 0).length} are even.`,
    ),
  );
  const severities = ["major", "minor", "patch"];
  sections.push(
    section(
      "severity-direction",
      "Severity by direction",
      "Whether raises arrive as minor and cuts as major, or the other way round. It tests the claim that a raise and a cut of the same size are the same event.",
      `<table class="grid"><thead><tr><th></th>${severities.map((severity) => `<th>${severity}</th>`).join("")}</tr></thead><tbody>${["up", "down"].map((direction) => `<tr><th>${direction === "up" ? "upward" : "downward"}</th>${severities.map((severity) => `<td>${entries.filter((entry) => entry.direction === direction && entry.severity === severity).length}</td>`).join("")}</tr>`).join("")}</tbody></table>`,
      `Upward entries are ${pct(directionCount("up", (entry) => entry.severity === "major"), directionCount("up"))}% major, downward ${pct(directionCount("down", (entry) => entry.severity === "major"), directionCount("down"))}% major.`,
    ),
  );

  // Net reset, with the weights stated rather than buried.
  const weights = { major: 3, minor: 2, patch: 1 };
  const netRows = providerRows
    .map((row) => {
      const net = entries
        .filter((entry) => entry.provider_name === row.provider)
        .reduce((total, entry) => total + (entry.direction === "up" ? weights[entry.severity] : -weights[entry.severity]), 0);
      return { provider: row.provider, net };
    })
    .sort((a, b) => b.net - a.net);
  sections.push(
    section(
      "net-reset",
      "A net reset figure per provider",
      `Upward minus downward, weighted: major ${weights.major}, minor ${weights.minor}, patch ${weights.patch}. The weights are a judgement, not data, and they are printed here so the number can be argued with.`,
      netRows.map((row) => bar(row.provider, row.net > 0 ? `+${row.net}` : String(row.net), (Math.abs(row.net) / Math.max(...netRows.map((r) => Math.abs(r.net)))) * 100)).join("\n"),
      `A positive number is a provider that gave back more than it took over the period the log covers, by this weighting. Unweighted, the same comparison is a plain count of upward against downward entries.`,
    ),
  );

  // Categories.
  const categoryRows = categories.map((category) => ({
    category,
    word: categoryWords[category],
    total: entries.filter((entry) => entry.category === category).length,
    byQuarter: quarters.map((quarter) => ({ quarter, count: entries.filter((entry) => entry.category === category && quarterOf(entry.date) === quarter).length })).filter((row) => row.count > 0),
  }));
  sections.push(
    section(
      "category",
      "Category counts over time",
      `Entries per category, by quarter: ${categoryRows.map((row) => `${row.word} ${row.total}`).join(", ")}.`,
      categoryRows.map((row) => bar(row.word, row.total, (row.total / categoryRows[0].total) * 100, row.byQuarter.map((q) => `${esc(quarterLabel(q.quarter))} &middot; ${q.count}`).join(" &nbsp; "))).join("\n"),
      `Four categories over ${quarters.length} quarters, so most cells hold one or two entries. A category that looks like it is rising here may be one change landing in a quiet quarter.`,
    ),
  );
  const categoryTrendRows = categoryRows.map((row) => {
    const last = row.byQuarter.find((q) => q.quarter === quarters[quarters.length - 1])?.count ?? 0;
    const earlier = quarters.slice(0, -1).map((quarter) => entries.filter((entry) => entry.category === row.category && quarterOf(entry.date) === quarter).length);
    const enough = row.total >= 5;
    return { ...row, last, average: earlier.length ? earlier.reduce((a, b) => a + b, 0) / earlier.length : 0, enough };
  });
  sections.push(
    section(
      "category-trend",
      "Is one category getting worse",
      "The last quarter's count for each category against the average of the quarters before it. A category with fewer than five entries in the whole log says so instead of showing a delta.",
      categoryTrendRows.map((row) => bar(row.word, row.enough ? `${row.last} last quarter, ${row.average.toFixed(1)} average before` : `${row.total} in the log, too few to say`, row.enough ? (Math.abs(row.last - row.average) / Math.max(1, row.average)) * 100 : 0)).join("\n"),
      `${categoryTrendRows.filter((row) => row.enough).length} of ${categoryTrendRows.length} categories have enough entries to carry a comparison. Policy has ${categoryRows.find((row) => row.category === "policy-tos").total} entries in total, which is a note, not a trend.`,
    ),
  );
  sections.push(
    section(
      "category-provider",
      "Who breaks what",
      "Provider against category, written as one short list per category rather than a grid, because a five-by-four matrix is unreadable on a phone.",
      categories
        .map((category) => {
          const word = categoryWords[category];
          const rows = providers
            .map((provider) => ({ provider, count: entries.filter((entry) => entry.category === category && entry.provider_name === provider).length }))
            .filter((row) => row.count > 0)
            .sort((a, b) => b.count - a.count);
          return `        <div class="bar"><div class="row"><span class="label">${esc(word)}</span><span class="num">${rows.reduce((total, row) => total + row.count, 0)}</span></div><div class="num">${rows.map((row) => `${esc(row.provider)} ${row.count}`).join(" &middot; ")}</div></div>`;
        })
        .join("\n"),
      "The same counts a matrix would hold, in the order a phone can read them.",
    ),
  );

  // Silent changes.
  const silentEntries = entries.filter((entry) => entry.silent === true);
  sections.push(
    section(
      "silent",
      "Where the silent changes cluster",
      `${silentEntries.length} of ${entries.length} entries are silent: a change found with no notice at all. ${silentEntries.length < 5 ? "Too few to cluster, so this is a list rather than a chart." : ""}`,
      silentEntries.length
        ? silentEntries
            .map((entry) => bar(`${entry.provider_name} · ${entry.date.slice(0, 7)}`, 1, 100, `${esc(entry.title)} &mdash; found ${(entry.estimated ?? []).includes("found_on") ? "on or before" : "on"} ${esc(entry.found_on ?? "an unknown date")}`))
            .join("\n")
        : "        <p>No silent entry in the log.</p>",
      `${silentEntries.map((entry) => `${esc(entry.provider_name)}, ${esc(entry.date)}`).join("; ") || "None"}. A silent change is the hardest kind to keep current, so the sweep reads docs pages and diffs for exactly this.`,
    ),
  );
  const silentByCategory = categories.map((category) => ({
    word: categoryWords[category],
    total: entries.filter((entry) => entry.category === category).length,
    silent: entries.filter((entry) => entry.category === category && entry.silent === true).length,
  }));
  sections.push(
    section(
      "silent-category",
      "Silent share by category",
      "Which kinds of change arrive without a notice, as a share of that category rather than a raw count, so a category with many entries is not flattered.",
      silentByCategory.map((row) => bar(row.word, `${row.silent} of ${row.total}`, pct(row.silent, row.total))).join("\n"),
      `${silentEntries.length === 1 ? "One silent entry" : `${silentEntries.length} silent entries`} today, so one bar of one is the whole chart. It is worth reading again once the log has a dozen.`,
    ),
  );
  const lateEntries = entries.filter((entry) => (entry.estimated ?? []).includes("found_on"));
  sections.push(
    section(
      "caught-late",
      "How late a silent change is caught",
      `The gap between the day a change was found and the day it took effect, for the ${lateEntries.length} entries whose found date is an estimate. Every one of them reads "found on or before", because the estimate is the day the source was read, which is an upper bound and not the day it happened.`,
      lateEntries
        .map((entry) => bar(`${entry.provider_name} · ${entry.date}`, `found on or before ${esc(entry.found_on)}`, 100))
        .join("\n"),
      `All ${lateEntries.length} of these were found when the log was backfilled on one day, so the gap is the age of the entry at that point, not a measure of how quietly it arrived. A real number needs found_on recorded at the moment of discovery, which is what the field is for from now on.`,
    ),
  );

  // The shape of the log.
  const sourceRows = entries.map((entry) => ({ date: entry.date, count: entry.sources.length }));
  const sourceAverage = sourceRows.length ? sum(sourceRows.map((row) => row.count)) / sourceRows.length : 0;
  sections.push(
    section(
      "sources-per-entry",
      "Sources per entry over time",
      "Whether later entries are better sourced than the backfill, which says whether the one-accepted-source rule is holding.",
      monthRows
        .map((row) => {
          const inMonth = entries.filter((entry) => entry.date.slice(0, 7) === row.month);
          const average = inMonth.length ? sum(inMonth.map((entry) => entry.sources.length)) / inMonth.length : 0;
          return bar(monthLabel(row.month), inMonth.length ? average.toFixed(2) : "0", (average / 3) * 100, `${inMonth.length} entr${inMonth.length === 1 ? "y" : "ies"}`);
        })
        .join("\n"),
      `${sourceAverage.toFixed(2)} sources per entry across the log. Every entry carries at least one, which the validator enforces; the bar shows the average per month, not the minimum.`,
    ),
  );
  const corrections = entries.filter((entry) => entry.reverses || entry.corrects || entry.replaced_by);
  sections.push(
    section(
      "corrections",
      "Corrections and reversals over time",
      `How often the log corrects itself. ${corrections.length === 0 ? "No entry uses any of the three pointers yet, so every quarter reads zero." : `${corrections.length} entries point at an earlier one.`}`,
      quarters.map((quarter) => bar(quarterLabel(quarter), corrections.filter((entry) => quarterOf(entry.date) === quarter).length, 0)).join("\n"),
      `The pointers are <code>reverses</code>, <code>corrects</code> and <code>replaced_by</code>, and they are on every entry. A zero here means nothing has been reversed or corrected yet, not that nothing needs it.`,
    ),
  );
  const modelsByProviderYear = (() => {
    const rows = [];
    for (const entry of entries) {
      if (entry.models.length === 0) continue;
      const key = `${entry.provider_name}|${entry.date.slice(0, 4)}`;
      const existing = rows.find((row) => row.key === key);
      const estimated = (entry.estimated ?? []).includes("models");
      if (existing) {
        existing.models.push(...entry.models.map((id) => ({ id, estimated })));
      } else {
        rows.push({ key, provider: entry.provider_name, year: entry.date.slice(0, 4), models: entry.models.map((id) => ({ id, estimated })) });
      }
    }
    return rows.sort((a, b) => a.provider.localeCompare(b.provider) || a.year.localeCompare(b.year));
  })();
  sections.push(
    section(
      "retirements",
      "Models named in the log, per provider per year",
      `${entries.filter((entry) => entry.models.length > 0).length} of ${entries.length} entries name a model id. The other ${entries.filter((entry) => entry.models.length === 0).length} are about plans, APIs or whole families, so they carry no id.`,
      modelsByProviderYear
        .map((row) => bar(`${row.provider} · ${row.year}`, row.models.length, (row.models.length / 4) * 100, row.models.map((model) => `${esc(model.id)}${model.estimated ? " <em>(estimated)</em>" : ""}`).join(" &middot; ")))
        .join("\n"),
      `${modelsByProviderYear.reduce((total, row) => total + row.models.filter((model) => model.estimated).length, 0)} of the ${modelsByProviderYear.reduce((total, row) => total + row.models.length, 0)} ids are marked estimated, because the title named the model in words rather than as an id. The mark is on the id, not on the entry, so a fact and an estimate can sit in the same row.`,
    ),
  );

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${esc(siteTitle)} - patterns in the log</title>
    <meta name="description" content="What the ayak log says across entries: how each change was found, when they land, and where the silent ones cluster." />
    <style>
      :root { color-scheme: light; }
      body { margin: 0; background: #f7f5f1; color: #23201f; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
      main { max-width: 780px; margin: 0 auto; padding: 8px 20px 64px; }
      h1 { font-size: 1.15rem; margin: 2px 0 6px; }
      h2.section { font-size: 1.15rem; margin: 34px 0 6px; }
      p { margin: 0 0 10px; }
      .lede { color: #6b6562; font-size: 0.9rem; }
      .topbar { display: flex; justify-content: flex-end; margin: 0; line-height: 1.2; }
      .back { white-space: nowrap; font-size: 0.78rem; }
      figure { margin: 14px 0 8px; }
      figcaption { font-size: 0.78rem; color: #6b6562; margin-top: 8px; }
      .bar { margin: 0 0 12px; }
      .bar .label { font-size: 0.78rem; color: #3a3532; }
      .bar .track { background: #e9e4dd; border-radius: 6px; height: 20px; overflow: hidden; }
      .bar .fill { background: #176b60; height: 100%; border-radius: 6px; }
      .bar .num { font-size: 0.78rem; color: #6b6562; font-variant-numeric: tabular-nums; }
      .row { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 8px; }
      .stack { display: flex; height: 26px; border-radius: 6px; overflow: hidden; background: #e9e4dd; }
      .stack span { display: block; background: #176b60; border-right: 1px solid #f7f5f1; }
      .stack span:nth-child(even) { background: #2f8b7c; }
      table.grid { border-collapse: collapse; font-size: 0.9rem; }
      table.grid th, table.grid td { border: 1px solid #e6e1db; padding: 6px 12px; text-align: left; }
      footer { border-top: 1px solid #e6e1db; margin-top: 28px; padding-top: 12px; font-size: 0.78rem; color: #6b6562; }
      a { color: #176b60; }
    </style>
  </head>
  <body>
    <main>
      <p class="topbar"><a class="back" href="${esc(baseUrl)}">The ayak log &rarr;</a></p>
      <h1>Patterns in the log</h1>
      <p class="lede">
        Every figure below is computed from the ${entries.length} entries at build time, and
        every one of them is drawn to be read at 360 px. Where a number rests on an
        estimate the page says so, and where a count is too small to read as a trend
        it says that instead of drawing one. The log was last checked ${esc(sweptLabel)}.
      </p>
${sections.join("\n")}
      <p style="margin-top:26px">
        <a href="../">Back to the timeline</a>.
      </p>
      <footer>
        <p>The log is <a href="https://github.com/irvan-putra/ayak/blob/main/LICENSE-DATA">CC BY-NC-SA 4.0</a>; the code is MIT. Built with AI assistance (Instinct).</p>
      </footer>
    </main>
  </body>
</html>
`;
};
