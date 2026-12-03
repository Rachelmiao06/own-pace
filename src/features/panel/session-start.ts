// Whether a YouTube page asks Unrush to switch on by itself: a class video opened by a running class, or a link
// that carries a shared version. Every other video starts off (DECISIONS.md). Uses the classes and edit features
// through their index.ts, like controller.ts.
import { featureFlags } from "../../shared/flags";
import { editSettings, readSharedVersion } from "../edit";
import { classSettings, loadClass, loadRun, resumeRun, type ClassRun, type WorkoutClass } from "../classes";
import { loadSessionClass } from "../week";

/** Why Unrush starts by itself on this page. */
export type AutoStart =
  /** `week`: a My Week session (shown to the run machinery as a class), not one of the hidden classes. */
  | { kind: "class"; cls: WorkoutClass; run: ClassRun; week?: boolean }
  | { kind: "shared"; code: string };

/**
 * The class or shared version this page asks for, or null. Never throws. With classes or sharing hidden
 * (`featureFlags`), such a link is ignored quietly: the video opens like any other, with Unrush off.
 */
export async function findAutoStart(href: string, videoId: string): Promise<AutoStart | null> {
  // A My Week session (issue #80) uses the same run state and fragment as classes, and is never hidden.
  try {
    const saved = await loadRun().catch(() => null);
    const session = await resumeRun(href, loadSessionClass, saved);
    if (session) return { kind: "class", cls: session.cls, run: session.run, week: true };
  } catch {
    // Unreadable My Week: not a session page.
  }
  if (featureFlags.classes) {
    try {
      const resumed = await resumeRun(href, loadClass, await loadRun().catch(() => null));
      if (resumed) return { kind: "class", cls: resumed.cls, run: resumed.run };
    } catch {
      // Unreadable classes: not a class page.
    }
  }
  if (!featureFlags.share) return null;
  const shared = readSharedVersion(href);
  if (shared && shared.videoId === videoId) return { kind: "shared", code: shared.code };
  return null;
}

/**
 * Takes our keys out of the address fragment without a reload (and without a new history entry), so a shared link
 * asks only once and a stopped class is not picked up again. YouTube's own history state is kept as it is.
 */
export function dropFromAddress(which: "shared" | "class"): void {
  try {
    const url = new URL(location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const keys = which === "shared" ? [editSettings.shareKey] : [classSettings.classKey, classSettings.indexKey];
    if (!keys.some((key) => fragment.has(key))) return;
    for (const key of keys) fragment.delete(key);
    const rest = fragment.toString();
    url.hash = rest ? `#${rest}` : "";
    history.replaceState(history.state, "", url.toString());
  } catch {
    // Leaving the address as it is only means the question may come again.
  }
}
