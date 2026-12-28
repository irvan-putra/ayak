// The body carries its own links.
//
// Each claim that rests on a source links that page on the words of the claim,
// written as [claim words](url), so a reader sees which sentence depends on
// which page without matching a list up. The card renders no separate sources
// line. The entry's sources array stays the machine-readable record, and the
// validator holds the two together: every source is linked at least once, and
// every link points at a page the entry lists.

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export const bodySegments = (summary) => {
  const text = String(summary ?? "");
  const out = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index > last) out.push({ text: text.slice(last, match.index) });
    out.push({ text: match[1], url: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
};

export const bodyLinks = (summary) => bodySegments(summary).filter((segment) => segment.url);

export const bodyText = (summary) =>
  bodySegments(summary)
    .map((segment) => segment.text)
    .join("");
