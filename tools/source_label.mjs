// The visible text of a source link.
//
// A link reads as the page's own title, never as the publisher: two links to the
// same provider would otherwise read the same and a reader could not tell them
// apart. When the title does not already name the publisher, the publisher goes
// after it in brackets; when it does, the publisher is dropped.

export const sourceLabel = (source) => {
  const title = String(source?.title ?? "").trim();
  const publisher = String(source?.publisher ?? "").trim();
  if (!publisher) return title;
  if (title.toLowerCase().includes(publisher.toLowerCase())) return title;
  return `${title} (${publisher})`;
};
