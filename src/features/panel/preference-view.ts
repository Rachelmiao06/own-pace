// The "saved preference" line on the card (Rachel's design, 2026-12-03): nothing is saved silently. Pure, no DOM.
// - No preference yet: "Set preference" (also with no edits: she may simply approve the cut). issue 128 renamed it.
// - Just saved: a small "My version" badge (issue 128; was the words "Saved for this video").
// - Opened with a preference and unchanged: the "My version" badge, with "Use original this time" (issue 128; was
//   "Using your preference").
// - Playing the plain cut this time: "Original this time", with "Use my preference".
// - Anything that differs from the saved preference: "Unsaved changes · Update preference" (#96, Rachel).
// - No preference and the list edited: "Unsaved changes · Set preference".
import { preferenceContent as c } from "./content";

/** What the controller knows about this video's preference. */
export interface PreferenceFacts {
  /** A preference is saved for this video. */
  saved: boolean;
  /** The version on the card plays exactly like the saved one (false when nothing is saved). */
  same: boolean;
  /** The plain cut was chosen for this practice ("Use original this time"). */
  original: boolean;
  /** "Save" was pressed and nothing has changed since. */
  justSaved: boolean;
  /** The version on the card differs from a fresh cut (only used when nothing is saved). */
  edited?: boolean;
}

/** One button or link on the line, and the action it sends. */
export interface PreferenceControl {
  what: PreferenceAction;
  label: string;
  /** Read out and shown as a tooltip: one plain sentence. */
  hint: string;
}

export type PreferenceAction = "save" | "original" | "mine";

/** The line: words, the "My version" badge, the main button (dark) and a quiet link, each optional. */
export interface PreferenceView {
  text: string;
  /** The card plays the saved preference as it is: show the small "My version" badge. */
  badge?: boolean;
  button?: PreferenceControl;
  link?: PreferenceControl;
}

const save = (label: string): PreferenceControl => ({ what: "save", label, hint: c.saveHint });
const original: PreferenceControl = { what: "original", label: c.useOriginal, hint: c.useOriginalHint };
const mine: PreferenceControl = { what: "mine", label: c.useMine, hint: c.useMineHint };

export function describePreference(facts: PreferenceFacts): PreferenceView {
  if (!facts.saved) return { text: facts.edited ? c.unsaved : "", button: save(c.saveAs) };
  if (!facts.same) return { text: c.unsaved, button: save(c.saveChanges), ...(facts.original ? { link: mine } : {}) };
  if (facts.justSaved) return { text: "", badge: true };
  return { text: "", badge: true, link: original };
}

/** The original this time, unchanged: say so and offer the way back. Pure. */
export function describeOriginal(): PreferenceView {
  return { text: c.originalThisTime, link: mine };
}

/** Which line to show: the original-this-time line wins while the plain cut is unchanged. Pure. */
export function preferenceLine(facts: PreferenceFacts, originalUnchanged: boolean): PreferenceView {
  if (facts.saved && facts.original && originalUnchanged) return describeOriginal();
  return describePreference(facts);
}
