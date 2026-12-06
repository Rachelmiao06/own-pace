// Settings for the phone play page's link and stepping, kept as data so tuning does not touch logic.

export const playSettings = {
  /** Bumped when the link's shape changes. The page refuses any other number with a note. */
  linkFormat: 1,
  /** A workout of several videos (see workout.ts). An older page refuses it with "made by another version". */
  workoutFormat: 2,
  /**
   * A routine's video that was never cut (imported, never opened on YouTube with FlowQ) goes to the phone as one part
   * with this name, so the routine keeps every video (Rachel, 2026-12-06). It used to be left out without a word.
   */
  wholeVideoName: "Whole video",
  /** Most videos a workout link carries. */
  maxVideos: 12,
  /** Longest workout name kept in a link (characters). */
  maxWorkoutName: 60,
  /** Longest title kept in a link (characters). A longer one ends in "…". */
  maxTitle: 80,
  /** Longest move name kept in a link (characters). A longer one ends in "…". */
  maxName: 40,
  /** Most segments a link may hold. */
  maxSegments: 200,
  /** Longest fragment made or read (characters), so a link fits in a calendar event's details. */
  maxLength: 6000,
  /**
   * The skipped-moves list (`x=`) is added only while the whole fragment stays this short, so the link still fits a
   * calendar event's details. The segments themselves are never dropped.
   */
  linkBudget: 1500,
  /** Most skipped move names a link carries. */
  maxSkipped: 40,
  /**
   * A segment ends this many video seconds before its end time: the page checks the time about 4 times a second,
   * so without it the first frame of the next part would show before the jump.
   */
  endSlackSeconds: 0.15,
  /** The next segment starting within this many seconds of where this one ends plays on without a seek. */
  joinSeconds: 0.3,
  /**
   * The time this far before the segment's start (seconds) still counts as inside it. Further away means the user
   * moved the video with YouTube's own bar, and the page finds where they went.
   */
  scrubSeconds: 1.5,
};
