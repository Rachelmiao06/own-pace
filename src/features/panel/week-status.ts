// Where the open video already is in My Week (issue 128, replacing L15's quiet "In My Week · Sat, Dec 5"): "Schedule this
// week" always stays, "View My Week →" always shows, with the next scheduled day beside it and a link to that card.
// Pure: the caller loads the week.

import { shortDayLabel, type WeekData } from "../week";
import { weekCardContent } from "./content";

/** What the card's My Week row shows for the open video. */
export interface WeekStatus {
  /** The next day the video is on, from today on ("Fri, Dec 4", "Today"); "" when it is on no day ahead. */
  day: string;
  /** That day ("YYYY-MM-DD") and its entry, for "View My Week →" to open on and ring; undefined when not scheduled. */
  date?: string;
  entry?: string;
  /** The video, when it is in the Library but on no day ahead: "View My Week →" opens the Library on it. */
  video?: string;
  /** False once the video is in My Week at all: Save to Library is not offered again. */
  offerSave: boolean;
}

export const notInWeek: WeekStatus = { day: "", offerSave: true };

/** The open video's place in My Week, as of `today` ("YYYY-MM-DD"). Past days do not count as scheduled. */
export function weekStatus(week: WeekData, videoId: string, today: string): WeekStatus {
  const sessions = new Set(Object.values(week.sessions).filter((s) => s.sourceIds.includes(videoId)).map((s) => s.id));
  const next = week.occurrences
    .filter((o) => sessions.has(o.sessionId) && o.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (next) {
    const day = next.date === today ? weekCardContent.today : shortDayLabel(next.date);
    return { day, date: next.date, entry: next.id, offerSave: false };
  }
  return week.sources[videoId] ? { day: "", video: videoId, offerSave: false } : { day: "", offerSave: true };
}
