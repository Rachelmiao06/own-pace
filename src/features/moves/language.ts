// Tells which language a video's captions are in, from the text alone, so the caption cut can use that language's
// move words (content.ts, `languagePacks`). Pure. Chinese, Japanese and Korean are told apart by their scripts;
// English, Spanish, German and French by their most frequent short words.
import type { CaptionLine } from "../../shared/types";
import { englishCommonWords, languagePacks } from "./content";

export type CaptionLanguage = "en" | keyof typeof languagePacks;

/** Lower case, accents removed, only letters, digits and single spaces. Works for every script. Pure. */
export function plainText(text: string): string {
  return text
    .normalize("NFD")
    // Latin accents only: Japanese voicing marks (プ) and Korean letters must survive.
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** At most this many lines are read: enough to tell, cheap on a long class. */
const sampleLines = 400;

/**
 * The captions' language. "en" when they are English, when they are too few to tell, and when they are in a language
 * with no word list (Hindi, for example): the English cut then finds nothing, as before. Pure.
 */
export function captionLanguage(lines: CaptionLine[]): CaptionLanguage {
  const text = lines
    .slice(0, sampleLines)
    .map((line) => line.text.replace(/\[[^\]]*\]/g, " "))
    .join(" ");
  const count = (pattern: RegExp): number => text.match(pattern)?.length ?? 0;
  const hangul = count(/\p{Script=Hangul}/gu);
  const kana = count(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
  const han = count(/\p{Script=Han}/gu);
  const latin = count(/\p{Script=Latin}/gu);
  const letters = hangul + kana + han + latin;
  if (letters === 0) return "en";
  if (hangul / letters > 0.3) return "ko";
  // Japanese mixes kana and kanji; Chinese has no kana at all.
  if ((kana + han) / letters > 0.3) return kana / (kana + han) > 0.1 ? "ja" : "zh";

  const words = plainText(text).split(" ");
  const share = (common: readonly string[]): number => {
    const set = new Set(common);
    return words.filter((word) => set.has(word)).length / Math.max(1, words.length);
  };
  let best: CaptionLanguage = "en";
  let bestShare = share(englishCommonWords);
  for (const code of ["es", "de", "fr"] as const) {
    const s = share(languagePacks[code].common ?? []);
    if (s > bestShare) {
      best = code;
      bestShare = s;
    }
  }
  return best;
}

/**
 * False when most of the captions' letters are in a script with no word list (Devanagari, Thai, Cyrillic, Arabic…):
 * the card then says the captions are in a language Unrush can't read yet (issue 111). Latin, Chinese, Japanese and
 * Korean count as readable. Too few letters to tell: true. Pure.
 */
export function readableScript(lines: CaptionLine[]): boolean {
  const text = lines
    .slice(0, sampleLines)
    .map((line) => line.text.replace(/\[[^\]]*\]/g, " "))
    .join(" ");
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const readable = text.match(/[\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
  return letters < 20 || readable / letters >= 0.5;
}
