// What the My Week panel shows, from plain data. Pure, unit tested in view.test.ts.
import { weekSettings, type VideoFacts } from "../../features/week";
import { weekPageText as t } from "./content";

/** "21:04", "1:02:03"; "" when unknown. */
export function formatLength(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export interface PickerRow {
  video: VideoFacts;
  length: string;
  /** Already in My Week: shown, marked, not pickable. */
  inWeek: boolean;
  /** Under a minute (a Short, a trailer): shown, marked, not pickable. */
  tooShort: boolean;
  /** Not pickable, for either reason. */
  locked: boolean;
  checked: boolean;
}

export interface PickerView {
  rows: PickerRow[];
  /** How many are picked, and the add button's words. */
  picked: number;
  addLabel: string;
  /** Select all: checked when every pickable video is picked; mixed when some are. */
  selectAll: "on" | "off" | "mixed";
  /** False when every video is already in My Week. */
  anyPickable: boolean;
}

/** A video too short to be a class (its length is known and under the minimum). */
const isTooShort = (v: VideoFacts): boolean => v.durationSeconds > 0 && v.durationSeconds < weekSettings.minVideoSeconds;

export function describePicker(videos: VideoFacts[], inWeek: ReadonlySet<string>, checked: ReadonlySet<string>): PickerView {
  const rows = videos.map((video) => {
    const isIn = inWeek.has(video.videoId);
    const tooShort = !isIn && isTooShort(video);
    const locked = isIn || tooShort;
    return { video, length: formatLength(video.durationSeconds), inWeek: isIn, tooShort, locked, checked: !locked && checked.has(video.videoId) };
  });
  const pickable = rows.filter((r) => !r.locked).length;
  const picked = rows.filter((r) => r.checked).length;
  return {
    rows,
    picked,
    addLabel: t.addVideos(picked),
    selectAll: picked === 0 ? "off" : picked === pickable ? "on" : "mixed",
    anyPickable: pickable > 0,
  };
}

/** Select all flips: everything pickable when not all are picked, nothing when all are. */
export function toggleAll(videos: VideoFacts[], inWeek: ReadonlySet<string>, checked: ReadonlySet<string>): Set<string> {
  const pickable = videos.filter((v) => !inWeek.has(v.videoId) && !isTooShort(v)).map((v) => v.videoId);
  const all = pickable.every((id) => checked.has(id));
  return all ? new Set() : new Set(pickable);
}

/** The line after adding: how many were added. */
export function addedLine(added: number, already: number): string {
  if (added === 0 && already > 0) return t.allInMyWeek;
  return t.added(added);
}
