// A move's short name for the small landscape timer chip: the link carries names of up to 40 characters ("Part the
// Wild Horse's Mane on Both Sides 野马分鬃"), the chip has room for about 20. Pure and generic: it only drops parts
// that add no meaning in a glance. The full name stays in the "My version" move list.

const CJK = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/;
const LATIN = /[A-Za-z]/;

export function shortName(name: string): string {
  let short = name
    .replace(/…$/, "")
    // "(Repulse Monkey)", "【mirror】", "[slow]"
    .replace(/\s*[(（[【][^)）\]】]*[)）\]】]?/g, " ")
    // "on both sides", "both sides", "left and right", "right, left"
    .replace(/\s*\b(on\s+)?both\s+sides?\b/gi, " ")
    .replace(/\s*\b(left\s+and\s+right|right\s+and\s+left|right,\s*left|left,\s*right)\b/gi, " ");
  // A bilingual name keeps its Latin half: "Wave Hands Like Clouds 雲手" → "Wave Hands Like Clouds".
  if (LATIN.test(short) && CJK.test(short)) short = short.split(/\s+/).filter((word) => !CJK.test(word)).join(" ");
  short = short.replace(/\s+/g, " ").replace(/[\s,;:·-]+$/, "").trim();
  return short || name.trim();
}
