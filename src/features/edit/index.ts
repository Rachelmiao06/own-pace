// What the rest of the extension may use from the edit feature. Not wired into src/content/index.ts yet.

export { editSettings } from "./content";
export {
  createVersion,
  moveStep,
  playOrder,
  reconcile,
  removeMove,
  resetToOriginal,
  restoreMove,
  setRepeat,
  setSpeed,
} from "./engine";
export { loadVersion, resetVersion, saveVersion } from "./storage";
export type { LoadResult, Reconciled, Segment, VersionStep, VideoVersion } from "./types";
