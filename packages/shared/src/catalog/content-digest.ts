// The content of the catalog's source as one text and its digest, by which release.ts tells an edit
// from a mere new order.

/** One text for equal content: no list of the source has an order that says anything, nor have keys. */
export const canonicalText = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalText).sort().join()}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, held]) => `"${key}":${canonicalText(held)}`);
  return `{${fields.sort().join()}}`;
};

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
/** FNV-1a, 64 bits, over UTF-16 units: it tells an edit from none and protects from no one. */
export const digestOf = (text: string): string => {
  let hash = FNV_OFFSET;
  for (let at = 0; at < text.length; at += 1) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(at))) * FNV_PRIME);
  }
  return hash.toString(16).padStart(16, '0');
};
