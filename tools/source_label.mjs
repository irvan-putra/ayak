// The visible text of a source link.
//
// A link reads as the page's own title, never as the publisher: two links to the
// same provider would otherwise read the same and a reader could not tell them
// apart.
//
// When every source on an entry comes from one publisher, the publisher adds
// nothing to any of them - the card header already names it - so it is dropped
// from all of them. When the sources span publishers, the publisher goes after
// the title in brackets, unless the title already names it.

const titleOf = (source) => String(source?.title ?? "").trim();
const publisherOf = (source) => String(source?.publisher ?? "").trim();

export const sourceLabel = (source) => {
  const title = titleOf(source);
  const publisher = publisherOf(source);
  if (!publisher) return title;
  if (title.toLowerCase().includes(publisher.toLowerCase())) return title;
  return `${title} (${publisher})`;
};

export const sourceLabels = (sources) => {
  const list = (sources ?? []).filter((s) => s && typeof s === "object");
  const publishers = new Set(list.map(publisherOf));
  const onePublisher = publishers.size === 1 && [...publishers][0] !== "";
  return list.map((source) => (onePublisher ? titleOf(source) : sourceLabel(source)));
};
