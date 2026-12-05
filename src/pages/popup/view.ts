// What the popup shows, from the active tab's answer (pure, unit tested in view.test.ts).
import type { PopupReply } from "../../shared/ids";
import { pickerWeek, shortDayLabel } from "../../features/week/dates";
import { popupContent as c } from "./content";

export type PopupView =
  | { mode: "video"; on: boolean; title: string; switchLabel: string }
  | { mode: "elsewhere"; text: string; findVideo: string }
  | { mode: "refresh"; text: string; button: string };

/** A YouTube video page (watch or Shorts), from the active tab's address (readable on an icon click via activeTab). */
export function isYouTubeVideo(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.hostname !== "www.youtube.com" && u.hostname !== "youtube.com" && u.hostname !== "m.youtube.com") return false;
    return (u.pathname === "/watch" && u.searchParams.has("v")) || u.pathname.startsWith("/shorts/");
  } catch {
    return false;
  }
}

/** A watch page answers `{ on, title }`; anything else (null, undefined, no content script, junk) is "elsewhere". */
export function readReply(answer: unknown): PopupReply | null {
  if (typeof answer !== "object" || answer === null) return null;
  const { on, title } = answer as Record<string, unknown>;
  if (typeof on !== "boolean") return null;
  return { on, title: typeof title === "string" ? title : "" };
}

/**
 * `url` is the active tab's address. A YouTube video that does not answer has no Unrush yet (it was open before
 * Unrush was installed or reloaded), so the popup offers to refresh it instead of "Find a workout".
 */
export function describePopup(answer: unknown, url?: string): PopupView {
  const reply = readReply(answer);
  if (!reply && isYouTubeVideo(url)) return { mode: "refresh", text: c.refreshText, button: c.refresh };
  if (!reply) return { mode: "elsewhere", text: c.elsewhere, findVideo: c.findVideo };
  return { mode: "video", on: reply.on, title: reply.title, switchLabel: c.switchLabel };
}

/** One day button in the popup's Schedule picker. */
export interface PopupDay {
  day: string;
  weekday: string;
  date: string;
  label: string;
  isToday: boolean;
  /** Before today: shown, not pickable. */
  past: boolean;
}

/** The popup's day picker: the week `offset` weeks from today's (0 = this week), Monday first, as the card's. */
export function popupPicker(today: string, offset: number): { label: string; days: PopupDay[]; canGoBack: boolean } {
  const { days, label } = pickerWeek(today, offset);
  return {
    label,
    canGoBack: offset > 0,
    days: days.map((d) => ({ day: d.day, weekday: d.weekday, date: d.date, label: c.dayLabel(shortDayLabel(d.day)), isToday: d.isToday, past: d.past })),
  };
}

/** The line after a day was picked: the content script's answer to the schedule message. */
export function scheduleNote(answer: unknown, day: string): string {
  const ok = typeof answer === "object" && answer !== null && (answer as { ok?: unknown }).ok === true;
  return ok ? c.scheduled(shortDayLabel(day)) : c.scheduleFailed;
}

/** After a successful Schedule: the day and the new entry, for "View My Week" to open at; null when it failed. */
export function scheduledAt(answer: unknown, day: string): { date: string; entry?: string } | null {
  if (typeof answer !== "object" || answer === null || (answer as { ok?: unknown }).ok !== true) return null;
  const entry = (answer as { occurrenceId?: unknown }).occurrenceId;
  return typeof entry === "string" && entry ? { date: day, entry } : { date: day };
}
