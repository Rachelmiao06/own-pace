// The My Week data. Plain JSON, so a website can read and write the same shape later.

/** Whether Unrush has cut a source into moves yet. Cutting happens when its moves are opened, never on import. */
export type CutStatus = "not-cut" | "cut";

/** A YouTube video the user brought into My Week. Its id is the video id: one source per video. */
export interface Source {
  /** YouTube video id (11 characters). */
  videoId: string;
  title: string;
  /** Channel name; may be empty. */
  channel: string;
  /** Length of the whole video in seconds; 0 when not known. */
  durationSeconds: number;
  /** Cover image address. */
  thumbnailUrl: string;
  cutStatus: CutStatus;
  /** ISO date and time it was added. */
  addedAt: string;
}

/** One move of a saved session: a stretch of one source, played at a speed. */
export interface SessionMove {
  /** The source's video id. */
  sourceId: string;
  /** Seconds into the source. */
  start: number;
  end: number;
  /** 1 = normal. */
  speed: number;
}

/** A session the user built: moves from one or more sources, in play order. */
export interface SavedSession {
  id: string;
  name: string;
  moves: SessionMove[];
  /** ISO date of the last change. */
  updatedAt: string;
}

/** A session placed on a day. */
export interface Occurrence {
  id: string;
  sessionId: string;
  /** Day, "YYYY-MM-DD". */
  date: string;
  /** Optional start time, "HH:MM" (24 h). */
  startTime?: string;
}

/** Everything My Week keeps, under one storage key. */
export interface WeekData {
  format: number;
  /** Every source, keyed by video id. */
  sources: Record<string, Source>;
  /** Video ids in the Unscheduled tray, newest first. */
  unscheduled: string[];
  sessions: Record<string, SavedSession>;
  occurrences: Occurrence[];
}

/** What the YouTube tab knows about one video, read from its page. */
export interface VideoFacts {
  videoId: string;
  title: string;
  channel: string;
  durationSeconds: number;
  thumbnailUrl: string;
}
