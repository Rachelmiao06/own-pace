// Keyboard: Space = next (during a hold only), A or Shift+ArrowLeft = again, L = longer (segment player only).
import { PANEL_HOST_ID } from "../../shared/ids";
import type { PlayerController, PlayerState } from "../../shared/types";
import { adShowing } from "./player";

export type KeyCommand = "next" | "again" | "longer";

/** A controller that may also have "longer" (the segment player does; today's player does not). */
export type KeyController = PlayerController & { longer?: () => void };

/** The parts of a keyboard event the decision needs (a real KeyboardEvent fits). */
export interface KeyInfo {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** The parts of an element needed to tell whether the user is typing in it. */
export interface TargetInfo {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/** Which command a key press means, or null when the key is not ours. */
export function keyCommand(e: KeyInfo): KeyCommand | null {
  // Leave browser and system shortcuts alone (Cmd+A, Ctrl+Space, Alt+Left = back).
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if ((e.code === "Space" || e.key === " ") && !e.shiftKey) return "next";
  if (e.key === "a" || e.key === "A") return "again";
  // YouTube's own L (forward 10 s) gives way to this while Own Pace plays "my version".
  if (e.key === "l" || e.key === "L") return "longer";
  // Plain ArrowLeft stays YouTube's "back 5 seconds".
  if (e.key === "ArrowLeft" && e.shiftKey) return "again";
  return null;
}

/**
 * Whether Own Pace acts on the key, or leaves it to YouTube. Pure.
 * Space is YouTube's pause/play key and stays that while a move is playing; it means "next" only
 * while the video is waiting in a hold. During an ad nothing is ours: the player ignores commands then.
 */
export function takesKey(command: KeyCommand, phase: PlayerState["phase"], ad: boolean): boolean {
  if (ad) return false;
  return command === "again" || command === "longer" || phase === "holding";
}

/** True when the key press is going into a text field (search box, comments), so we must not take it. */
export function isTypingTarget(target: TargetInfo | null | undefined): boolean {
  if (!target) return false;
  const tag = (target.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  // Some editors mark themselves by role only.
  const role = target.getAttribute?.("role");
  return role === "textbox" || role === "combobox" || role === "searchbox";
}

/** The parts of a keyboard event that show an input method (IME) is at work. */
export interface CompositionInfo {
  key: string;
  isComposing?: boolean;
  keyCode?: number;
}

/**
 * True while an input method (Chinese, Japanese, Korean...) is turning key presses into text. Pure.
 * Space then picks a character and must never count as "next". Chrome reports such presses with
 * isComposing, key "Process" or the old keyCode 229.
 * The same guard as Video Speed Controller (https://github.com/igrigorik/videospeed, MIT); written here, not copied.
 */
export function isImeKey(e: CompositionInfo): boolean {
  return e.isComposing === true || e.key === "Process" || e.keyCode === 229;
}

/** True when the key press started inside the Own Pace panel. */
function isInPanel(e: Event): boolean {
  return (e.composedPath?.() ?? []).some((node) => (node as { id?: unknown }).id === PANEL_HOST_ID);
}

/** Listens for the keys. Returns a function that removes the listeners. */
export function attachKeys(controller: KeyController): () => void {
  // Decided when Space goes down and kept for its keypress and release, so one press is never
  // split between us and YouTube (the hold ends on key-down; YouTube toggles play on key-up).
  let spaceIsOurs = false;

  const handler = (e: KeyboardEvent): void => {
    if (isImeKey(e)) return;
    const command = keyCommand(e);
    if (!command) return;
    // Today's player has no "longer": L stays YouTube's.
    if (command === "longer" && !controller.longer) return;
    // composedPath sees the real element even inside a shadow root (YouTube and our panel use them).
    const target = (e.composedPath?.()[0] ?? e.target) as TargetInfo | null;
    if (isTypingTarget(target)) return;

    // Space on one of our own panel's buttons (reached with Tab) presses that button, as on any page.
    // Only hide the key from YouTube; acting here as well would run "next" on top of the button.
    if (command === "next" && isInPanel(e)) {
      e.stopImmediatePropagation();
      return;
    }

    let ours = takesKey(command, controller.getState().phase, adShowing());
    if (command === "next") {
      if (e.type === "keydown" && !e.repeat) spaceIsOurs = ours;
      ours = spaceIsOurs;
    }
    if (!ours) return;

    // Capture phase on window runs before YouTube's handlers; this stops them seeing the key at all.
    e.preventDefault();
    e.stopImmediatePropagation();

    // Act once, on the press. A held key (repeat) and the release are only swallowed, so that
    // YouTube does not toggle play on key-up and holding Space does not skip several moves.
    if (e.type !== "keydown" || e.repeat) return;
    if (command === "next") controller.next();
    else if (command === "longer") controller.longer?.();
    else controller.again();
  };

  const events = ["keydown", "keypress", "keyup"] as const;
  for (const name of events) window.addEventListener(name, handler, true);
  return () => {
    for (const name of events) window.removeEventListener(name, handler, true);
  };
}
