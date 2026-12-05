// "Add week to calendar" (2026-12-05): every workout of a week in one calendar file (.ics, RFC 5545), because
// Google's prefilled event link makes one event per click. The file opens in Apple Calendar with one click, and
// Google Calendar takes it through Settings → Import. No API, no sign-in, no permission. Pure: no DOM.
//
// Timed events are written in UTC ("…Z"), from the computer's local wall-clock time, so no time-zone table is
// needed; all-day events are plain dates. Each event's UID is stable per day of the plan, so importing the same
// week twice updates those events in calendars that honour UIDs instead of doubling them (Google duplicates them
// on import anyway; unverified in Apple Calendar).

import { calendarSettings } from "./calendar";
import { fromIsoDay, isoDay } from "./dates";

export interface IcsEvent {
  /** Stable id of this day of the plan (the occurrence id). */
  id: string;
  title: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM", local time; none makes an all-day event. */
  startTime?: string;
  /** Length in minutes (timed events only); 0 or less uses `calendarSettings.defaultMinutes`. */
  minutes: number;
  details: string;
}

export const icsSettings = {
  prodId: "-//FlowQ//My Week//EN",
  uidDomain: "fitq.my-week",
  /** RFC 5545 folds lines longer than this many octets. */
  foldAt: 75,
  /** How often a subscribed calendar is asked to refresh (calendars may wait longer; Google often does). */
  refresh: "PT1H",
};

const two = (n: number): string => String(n).padStart(2, "0");
const utcStamp = (d: Date): string =>
  `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}T${two(d.getUTCHours())}${two(d.getUTCMinutes())}${two(d.getUTCSeconds())}Z`;
const compactDay = (day: string): string => day.replaceAll("-", "");

/** Text as an iCalendar TEXT value: backslash, semicolon, comma and line breaks escaped. */
export function icsText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** One content line folded to `foldAt` octets (UTF-8), never inside a character; continuation lines start with a space. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    const limit = parts.length === 0 ? icsSettings.foldAt : icsSettings.foldAt - 1;
    if (size + n > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** DTSTART and DTEND lines for an event: UTC times, or dates for all day (the end day is exclusive). */
export function icsTimes(date: string, startTime: string | undefined, minutes: number): [string, string] {
  if (!startTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    const next = fromIsoDay(date);
    next.setDate(next.getDate() + 1);
    return [`DTSTART;VALUE=DATE:${compactDay(date)}`, `DTEND;VALUE=DATE:${compactDay(isoDay(next))}`];
  }
  const [h, m] = startTime.split(":").map(Number);
  const day = fromIsoDay(date);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0);
  const length = minutes > 0 ? Math.ceil(minutes) : calendarSettings.defaultMinutes;
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m + length, 0);
  return [`DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(end)}`];
}

/**
 * The whole calendar file for these events (CRLF line ends, folded lines). `now` stamps DTSTAMP. With `feed`, it
 * is a subscribed calendar: named, with a hint to refresh it hourly (calendars may refresh less often).
 */
export function weekIcs(events: IcsEvent[], now = new Date(), feed?: { name: string; description: string }): string {
  const stamp = utcStamp(now);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:${icsSettings.prodId}`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  if (feed) {
    lines.push(
      `X-WR-CALNAME:${icsText(feed.name)}`,
      `X-WR-CALDESC:${icsText(feed.description)}`,
      `REFRESH-INTERVAL;VALUE=DURATION:${icsSettings.refresh}`,
      `X-PUBLISHED-TTL:${icsSettings.refresh}`,
    );
  }
  for (const e of events) {
    const [start, end] = icsTimes(e.date, e.startTime, e.minutes);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id.replace(/[^A-Za-z0-9._-]/g, "-")}-${compactDay(e.date)}@${icsSettings.uidDomain}`,
      `DTSTAMP:${stamp}`,
      start,
      end,
      `SUMMARY:${icsText(e.title)}`,
      `DESCRIPTION:${icsText(e.details)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/** A file name for the week: "FlowQ week Dec 7-13.ics". */
export function weekIcsName(firstDay: string, lastDay: string): string {
  const fmt = (day: string, withMonth: boolean): string =>
    fromIsoDay(day).toLocaleDateString("en-US", withMonth ? { month: "short", day: "numeric" } : { day: "numeric" });
  const sameMonth = firstDay.slice(0, 7) === lastDay.slice(0, 7);
  return `FlowQ week ${fmt(firstDay, true)}-${fmt(lastDay, !sameMonth)}.ics`;
}
