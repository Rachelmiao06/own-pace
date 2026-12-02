/** One move in a video: the unit the player controls. */
export interface Move {
  name: string;
  /** Seconds from the start of the video. */
  start: number;
  end: number;
}
