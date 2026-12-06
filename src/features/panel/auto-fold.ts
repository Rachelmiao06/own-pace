// When the open card lies on the video (narrow window, 150% zoom), it folds to its header while a move plays, so the
// teacher stays visible (eval mode D). Eval F6 (2026-12-06): it folded on the render right after the click that
// started the move, under the pointer, so the second click of a double-click landed on YouTube's recommendations and
// opened another video. Now it never folds while Edit moves is open or the pointer is on the card, and otherwise only
// once the move has played for `delayMs`. Pure.

export interface AutoFoldInput {
  /** A move is playing (not Ready, not a hold, not reading). */
  movePlaying: boolean;
  /** The user opened the folded card for this move (a click on its header). */
  openedOverVideo: boolean;
  /** Folded by hand. */
  collapsed: boolean;
  /** The open card, where it stands, lies on the player. */
  coversPlayer: boolean;
  /** Edit moves is open. */
  editing: boolean;
  /** The mouse is on the card. */
  pointerOnCard: boolean;
  /** It is folded by itself already (it stays folded while the move plays, even when the pointer comes back). */
  wasAutoFolded: boolean;
  /** How long the move has been playing (ms). */
  playingForMs: number;
  delayMs: number;
}

/** Whether the card is folded by itself now. */
export function autoFold(s: AutoFoldInput): boolean {
  if (!s.movePlaying || s.openedOverVideo || s.collapsed || !s.coversPlayer || s.editing) return false;
  if (s.wasAutoFolded) return true;
  return !s.pointerOnCard && s.playingForMs >= s.delayMs;
}

/** How long to wait before looking again (ms), or null when nothing would change by waiting. */
export function autoFoldWait(s: AutoFoldInput): number | null {
  if (!s.movePlaying || s.openedOverVideo || s.collapsed || !s.coversPlayer || s.editing || s.wasAutoFolded || s.pointerOnCard) return null;
  return s.playingForMs >= s.delayMs ? null : s.delayMs - s.playingForMs;
}
