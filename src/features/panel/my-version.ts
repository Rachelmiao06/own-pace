// Applies the card's edit actions to "my version" with the edit feature's engine. Pure: no DOM, no chrome.*.
// The card only reports what was clicked (EditAction); this turns it into a new version.
import type { Move } from "../../shared/types";
import {
  createVersion,
  deleteCopy,
  duplicateStep,
  moveStep,
  removeMove,
  resetToOriginal,
  restoreMove,
  setSpeed,
  stepIndex,
  type VideoVersion,
} from "../edit";
import type { EditAction } from "./edit-view";

/** Removes every talk part (`kind: "talk"`), so a new version leaves the chat out by default. */
function removeTalk(version: VideoVersion): VideoVersion {
  return version.steps.reduce((v, step, i) => (step.move.kind === "talk" ? removeMove(v, i) : v), version);
}

/**
 * A new version of this video: the plain cut, every part playing, talk too (Rachel, 2026-12-03, issue 104: skipping is
 * the user's choice). With `skipTalk` ("Skip intro and talk" in ⋯) the talk parts start removed.
 */
export const freshVersion = (videoId: string, moves: Move[], skipTalk = false): VideoVersion => {
  const version = createVersion(videoId, moves);
  return skipTalk ? removeTalk(version) : version;
};

/** "Reset to original": no copies, every move in time order at normal speed, talk as in a new version. */
export const originalVersion = (version: VideoVersion, skipTalk = false): VideoVersion => {
  const plain = resetToOriginal(version);
  return skipTalk ? removeTalk(plain) : plain;
};

/** The version after the action. An unknown step id, or "play", returns the same version (nothing to save). */
export function applyEdit(version: VideoVersion, action: EditAction, skipTalk = false): VideoVersion {
  if (action.type === "reset") return originalVersion(version, skipTalk);
  if (action.type === "play") return version;
  const index = stepIndex(version, action.id);
  if (index < 0) return version;
  switch (action.type) {
    case "move":
      return moveStep(version, index, action.to);
    case "speed":
      return setSpeed(version, index, action.speed);
    case "copy":
      return duplicateStep(version, index);
    case "skip":
      // A copy is its own row: skipping it takes only that copy out, the move it came from stays.
      return version.steps[index].copyOf !== null ? deleteCopy(version, index) : removeMove(version, index);
    case "remove":
      return removeMove(version, index);
    case "restore":
      return restoreMove(version, index);
    case "deleteCopy":
      return deleteCopy(version, index);
  }
}
