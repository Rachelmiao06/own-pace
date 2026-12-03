// The shape of one practice in the log.

/** One time you practised along with a video. */
export interface PracticeEntry {
  /** YouTube video id, for example "vNyJuQuuMC8". */
  videoId: string;
  /** The video's title. */
  title: string;
  /** The creator's channel name; "" when YouTube gave none. */
  author: string;
  /** When the practice started, in milliseconds since 1970 (Date.now()). */
  startedAt: number;
  /** Minutes practised, rounded by the caller as it likes; never negative. */
  minutes: number;
  /** Moves finished in this practice; never more than movesTotal. */
  movesDone: number;
  /** Moves in my version of the video at the time. */
  movesTotal: number;
}

/** What is saved under the log's storage key. */
export interface SavedLog {
  format: number;
  entries: PracticeEntry[];
}
