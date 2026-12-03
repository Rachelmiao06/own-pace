// Types for classes: several videos played one after another.

/** One video in a class. Title, creator and length are for display only; the video id is what plays. */
export interface ClassItem {
  /** YouTube video id (11 characters). */
  videoId: string;
  /** Video title; may be empty until the video has been opened once. */
  title: string;
  /** Channel name; may be empty. */
  creator: string;
  /** Length of the whole video in seconds; 0 when not known yet. */
  durationSeconds: number;
}

/** A class: a name and videos in play order. Each video plays as my saved version when there is one. */
export interface WorkoutClass {
  format: number;
  id: string;
  name: string;
  items: ClassItem[];
  /** Seconds of rest between two videos. 0 means straight on. */
  restSeconds: number;
  /** ISO date of the last change. */
  updatedAt: string;
}

/** Which class is playing and which of its videos is open (0-based). */
export interface ClassRun {
  classId: string;
  index: number;
}

/** What a change to a class gives back: the changed class, or why nothing changed. */
export type ClassResult = { ok: true; cls: WorkoutClass } | { ok: false; problem: string };

/** Display facts about a video, when the caller knows them (for example from the open YouTube page). */
export type VideoInfo = Partial<Pick<ClassItem, "title" | "creator" | "durationSeconds">>;
