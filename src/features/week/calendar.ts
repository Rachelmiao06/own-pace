// "Add to Google Calendar" for a day's session (issue #82). Builds Google Calendar's prefilled event link
// (calendar.google.com/calendar/render?action=TEMPLATE…): no API, no sign-in from us, no permission; the user
// saves the event in Google Calendar themselves. Pure.
//
// Two ways back in (2026-12-05). On a phone: the phone play page's link (built by the page from the play feature's
// `workoutUrl`), which plays each video as the user's saved version; it goes first. On a laptop: the first video's
// YouTube link with the session in its fragment (`#unrush-class=<id>&i=0`, the run state Start session uses). A link to the
// extension's own home page cannot be used: Chrome blocks chrome-extension:// pages opened from a web page such as
// Google Calendar (ERR_BLOCKED_BY_CLIENT; tested 2026-12-03), and allowing it would need a manifest change.

import { classWatchUrl } from "../classes";
import { fromIsoDay, isoDay } from "./dates";
import type { SavedSession, Source } from "./types";

export const calendarSettings = {
  base: "https://calendar.google.com/calendar/render",
  /** Longest title kept (Google cuts very long ones anyway). */
  maxTitle: 100,
  /**
   * Longest details text, so the whole link stays well under the length browsers and Google accept. Room for the
   * phone link (its fragment is kept within the play feature's 1,500-character budget) plus the rest.
   */
  maxDetails: 3000,
  /** A phone link longer than this is left out rather than risk a link the calendar cuts. */
  maxPhoneLink: 2000,
  /** An event length when the session's length is not known (minutes). */
  defaultMinutes: 30,
};

export const calendarText = {
  /** After the workout's name in the event title, so it is recognisable in a busy calendar. */
  titleSuffix: " · FitQ",
  /** The same link as the card's ⋯ → Copy workout link; the phone page's button says Start workout. */
  phone: "📱 Start workout on your phone (your saved version):",
  /** When no video in the workout has been cut yet, so there is no phone link: say why, instead of nothing. */
  noPhone: "📱 A phone link appears here once you split the video into moves (open it on YouTube in Chrome with FitQ).",
  start: "▶ Start on your laptop (Chrome with FitQ):",
  /** "3 videos · 42 min · your saved versions". */
  summary: (videos: number, minutes: number, allSaved: boolean): string =>
    [`${videos} ${videos === 1 ? "video" : "videos"}`, minutes > 0 ? `${minutes} min` : "", allSaved ? "your saved versions" : ""]
      .filter(Boolean)
      .join(" · "),
  more: (n: number): string => `…and ${n} more`,
  /** A video line: "1. Hips · 18 min". No link: a plain YouTube link would play the whole video, not the version. */
  video: (n: number, title: string, minutes: number): string => `${n}. ${title}${minutes > 0 ? ` · ${minutes} min` : ""}`,
};

export interface CalendarEvent {
  title: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM", local time; none makes an all-day event. */
  startTime?: string;
  /** Length in minutes (timed events only); 0 or less uses `defaultMinutes`. */
  minutes: number;
  details: string;
  /** IANA time zone the times are in, e.g. "Europe/Berlin" (the browser's own by default). */
  timeZone?: string;
}

const compactDay = (day: string): string => day.replaceAll("-", "");
const two = (n: number): string => String(n).padStart(2, "0");

/** A title that fits: trimmed, cut with an ellipsis when too long. */
export function eventTitle(title: string): string {
  const t = title.trim().replace(/\s+/g, " ");
  return t.length <= calendarSettings.maxTitle ? t : `${t.slice(0, calendarSettings.maxTitle - 1).trimEnd()}…`;
}

/** A workout's event title: its name plus " · FitQ"; a long name is cut before the suffix, never the suffix. */
export function sessionEventTitle(name: string): string {
  const room = calendarSettings.maxTitle - calendarText.titleSuffix.length;
  const n = name.trim().replace(/\s+/g, " ");
  return `${n.length <= room ? n : `${n.slice(0, room - 1).trimEnd()}…`}${calendarText.titleSuffix}`;
}

/**
 * The `dates` value. All-day: "20261201/20261202" (Google's end day is exclusive). Timed: local wall-clock times
 * "20261201T073000/20261201T081500" (no "Z"; the `ctz` parameter says which zone), across midnight when needed.
 */
export function eventDates(date: string, startTime: string | undefined, minutes: number): string {
  if (!startTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    const next = fromIsoDay(date);
    next.setDate(next.getDate() + 1);
    return `${compactDay(date)}/${compactDay(isoDay(next))}`;
  }
  const [h, m] = startTime.split(":").map(Number);
  const start = fromIsoDay(date);
  start.setHours(h, m, 0, 0);
  // Wall-clock arithmetic on the calendar fields, so a daylight-saving change does not shift the end by an hour.
  const length = minutes > 0 ? Math.ceil(minutes) : calendarSettings.defaultMinutes;
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate(), h, m + length, 0);
  const stamp = (d: Date): string => `${compactDay(isoDay(d))}T${two(d.getHours())}${two(d.getMinutes())}00`;
  return `${stamp(start)}/${stamp(end)}`;
}

/** Google Calendar's prefilled "new event" page for this event. */
export function googleCalendarUrl(event: CalendarEvent): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: eventTitle(event.title),
    dates: eventDates(event.date, event.startTime, event.minutes),
    details: event.details.length > calendarSettings.maxDetails ? `${event.details.slice(0, calendarSettings.maxDetails - 1)}…` : event.details,
  });
  if (event.startTime) params.set("ctz", event.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  return `${calendarSettings.base}?${params.toString()}`;
}

/**
 * The event text for a session (2026-12-05): how to start it (on the phone first when `phoneUrl` is given), then what it is ("3 videos · 42 min · your saved
 * versions") and the videos in order with their lengths. `seconds` gives each video's saved-version length when
 * there is one; without it the whole video's length is used.
 */
export function sessionDetails(
  session: SavedSession,
  sources: Record<string, Source>,
  seconds: Record<string, number> = {},
  /** The phone play link; "" when the workout has none yet (says why); left out when not looked up. */
  phoneUrl?: string,
): string {
  const ids = session.sourceIds.filter((id) => id in sources);
  if (ids.length === 0) return "";
  const secs = ids.map((id) => seconds[id] || sources[id].durationSeconds);
  const total = Math.round(secs.reduce((a, b) => a + b, 0) / 60);
  const allSaved = ids.every((id) => seconds[id] > 0);
  const phone =
    phoneUrl === "" ? [calendarText.noPhone, ""] : phoneUrl && phoneUrl.length <= calendarSettings.maxPhoneLink ? [calendarText.phone, phoneUrl, ""] : [];
  const lines = [...phone, calendarText.start, classWatchUrl(ids[0], { classId: session.id, index: 0 }), "", calendarText.summary(ids.length, total, allSaved)];
  let room = calendarSettings.maxDetails - lines.join("\n").length;
  ids.forEach((id, i) => {
    if (room <= 0) return;
    const line = calendarText.video(i + 1, (sources[id].title || id).replace(/\s+/g, " ").trim(), Math.round(secs[i] / 60));
    const left = ids.length - i;
    if (line.length + 1 > room - 20 && left > 1) {
      lines.push(calendarText.more(left));
      room = 0;
      return;
    }
    lines.push(line);
    room -= line.length + 1;
  });
  return lines.join("\n");
}
