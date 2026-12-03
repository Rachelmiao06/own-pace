// What the rest of the extension may use from the mirror feature. Not wired into src/content/index.ts yet.

export { mirrorSettings } from "./content";
export {
  applySavedMirror,
  isMirrored,
  loadMirror,
  mirrorCss,
  saveMirror,
  setAndSaveMirror,
  setMirror,
} from "./mirror";
export type { MirrorDocument } from "./mirror";
