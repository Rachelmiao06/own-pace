// Where the open video already is in My Week (L15): the card then says so quietly instead of offering
// Schedule and Save to Library again. Pure: the caller loads the week.

import { shortDayLabel, type WeekData } from "../week";
import { weekCardContent } from "./content";

/** What the card's My Week row shows for the open video. */
export interface WeekStatus {
  /** The quiet line ("In My Week · Sat, Dec 5", "In Library"); "" when the video is not in My Week. */
  text: string;
  /** The day it is next scheduled ("YYYY-MM-DD"), for "View in My Week"; undefined when not scheduled ahead. */
  date?: string;
  /** False once the video is on a day from today on: Schedule is not offered again. */
  offerSchedule: boolean;
  /** False once the video is in My Week at all: Save to Library is not offered again. */
  offerSave: boolean;
}

export const notInWeek: WeekStatus = { text: "", offerSchedule: true, offerSave: true };

/** The open video's place in My Week, as of `today` ("YYYY-MM-DD"). Past days do not count as scheduled. */
export function weekStatus(week: WeekData, videoId: string, today: string): WeekStatus {
  const sessions = new Set(Object.values(week.sessions).filter((s) => s.sourceIds.includes(videoId)).map((s) => s.id));
  const next = week.occurrences
    .filter((o) => sessions.has(o.sessionId) && o.date >= today)
    .map((o) => o.date)
    .sort()[0];
  if (next) return { text: weekCardContent.inWeek(next === today ? weekCardContent.today : shortDayLabel(next)), date: next, offerSchedule: false, offerSave: false };
  if (week.sources[videoId]) return { text: weekCardContent.inLibrary, offerSchedule: true, offerSave: false };
  return notInWeek;
}
