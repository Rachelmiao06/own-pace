// What the rest of the extension may use from the edit feature. Not wired into src/content/index.ts yet.

export { editSettings } from "./content";
export {
  clampSpeed,
  createVersion,
  deleteCopy,
  duplicateStep,
  moveStep,
  playOrder,
  reconcile,
  removeMove,
  resetToOriginal,
  restoreMove,
  setSpeed,
  stepIndex,
} from "./engine";
export { decodeVersion, encodeVersion, readSharedVersion, shareUrl } from "./share";
export type { SharedResult, ShareOutcome } from "./share";
export { loadVersion, resetVersion, saveVersion } from "./storage";
export type { LoadResult, Reconciled, Segment, VersionStep, VideoVersion } from "./types";
