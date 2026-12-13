/**
 * The source line under an answer that used live data.
 *
 * The model used to close EVERY reply with "Not an official PAGASA product.
 * Follow PAGASA, NDRRMC, and your LGU…", including go-bag lists and replies
 * with no data in them. That suggested PAGASA was involved when the app has
 * no PAGASA feed at all. Now the model writes no footer; the server strips any
 * it adds anyway and appends one line naming the sources actually used, only
 * when live data was in play.
 */

export type SourceNoteInput = {
  /** An Open-Meteo forecast was fetched (or the forecast tools were offered). */
  forecast: boolean;
  /** The GDACS cyclone feed was fetched. */
  cyclones: boolean;
  /** Philippine news reporting was fetched. */
  news: boolean;
};

const MODEL_FOOTER_PATTERNS: RegExp[] = [
  // "Not an official PAGASA product." with optional quotes, emphasis or italics.
  /^[\s>*_"“'(]*not an official (?:pagasa|phivolcs)[^\n]*$/gim,
  // A standalone "Follow PAGASA, NDRRMC, and your LGU …" line.
  /^[\s>*_"“'(]*follow (?:pagasa|phivolcs)[^\n]*$/gim,
];

/** Remove any disclaimer footer the model wrote itself. */
export function stripModelFooter(text: string): string {
  let out = text;
  for (const pattern of MODEL_FOOTER_PATTERNS) out = out.replace(pattern, "");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/** The line to append, or null when no live data was used. */
export function buildSourceNote(input: SourceNoteInput): string | null {
  const sources: string[] = [];
  if (input.forecast) sources.push("Open-Meteo forecast");
  if (input.cyclones) sources.push("GDACS cyclone feed");
  if (input.news) sources.push("Philippine news reports");
  if (sources.length === 0) return null;

  const authorities = input.news
    ? "PAGASA, PHIVOLCS, NDRRMC and your LGU"
    : "PAGASA, NDRRMC and your LGU";
  const kind = input.news ? "official bulletins" : "official forecasts";

  return `_Sources: ${joinList(sources)}. These are not ${kind}; follow ${authorities} for warnings and evacuation orders._`;
}

/** Strip the model's own footer and append the server's source line. */
export function applySourceNote(text: string, input: SourceNoteInput): string {
  const body = stripModelFooter(text);
  const note = buildSourceNote(input);
  return note ? `${body}\n\n${note}` : body;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
