// The coming plan as one calendar file for the subscribe link (2026-12-05), and the step that sends it. Used by My
// Week (when the calendar is turned on) and by the service worker (after any change to the plan, wherever it was
// made: My Week, the YouTube card, the popup). Each event has the same title and text as a single Add: the phone
// play link first.

import { versionSeconds } from "../../features/classes";
import { loadSaved, type VideoVersion } from "../../features/edit";
import { loadCut } from "../../features/moves/cache";
import { workoutUrl, type WorkoutVideo } from "../../features/play";
import { isoDay, loadWeek, sessionDetails, sessionEventTitle, sessionLength, weekIcs, type IcsEvent, type SavedSession, type Source } from "../../features/week";
import { feedFingerprint, feedSettings, loadFeed, pushFeed, saveFeed } from "../../lib/feed";
import { weekPageSettings } from "./my-week-content";
import { cardTitle } from "./my-week-view";

/** The phone play link for a workout: each video that has a cut, as its saved version (or the plain cut). */
export async function phoneLinkFor(
  session: SavedSession,
  sources: Record<string, Source>,
  saved: Record<string, VideoVersion | null>,
  name: string,
): Promise<string> {
  const ids = session.sourceIds.filter((id) => id in sources);
  const cuts = await Promise.all(ids.map((id) => loadCut(id).catch(() => null)));
  const videos: WorkoutVideo[] = [];
  ids.forEach((id, i) => {
    const version = saved[id] ?? null;
    const fromVersion = (version?.steps ?? []).filter((step) => !step.copyOf).map((step) => step.move);
    const moves = cuts[i]?.list.moves.length ? cuts[i]!.list.moves : [...fromVersion].sort((a, b) => a.start - b.start);
    if (moves.length > 0) videos.push({ videoId: id, title: sources[id].title || id, moves, version });
  });
  if (videos.length === 0) return "";
  const made = workoutUrl(weekPageSettings.phonePlayUrl, name, videos);
  return made.ok ? made.text : "";
}

/** Days the feed covers, from `today`: a week back (so a just-missed day does not vanish) and eight weeks ahead. */
export function feedWindow(today: string): { from: string; to: string } {
  const d = (n: number): string => {
    const [y, m, day] = today.split("-").map(Number);
    return isoDay(new Date(y, m - 1, day + n));
  };
  return { from: d(-weekPageSettings.feedDaysBack), to: d(weekPageSettings.feedDaysAhead) };
}

/** The whole plan in the feed's window as a subscribed-calendar file. */
export async function buildPlanIcs(now = new Date()): Promise<string> {
  const week = await loadWeek();
  const { from, to } = feedWindow(isoDay(now));
  const occs = week.occurrences
    .filter((o) => o.date >= from && o.date <= to && (week.sessions[o.sessionId]?.sourceIds.length ?? 0) > 0)
    .sort((a, b) => (a.date + (a.startTime ?? "")).localeCompare(b.date + (b.startTime ?? "")));
  const ids = [...new Set(occs.flatMap((o) => week.sessions[o.sessionId].sourceIds))];
  const found = await Promise.all(ids.map((id) => loadSaved(id).catch(() => null)));
  const saved: Record<string, VideoVersion | null> = {};
  const secs: Record<string, number> = {};
  ids.forEach((id, i) => {
    saved[id] = found[i];
    const s = found[i] ? versionSeconds(found[i]!) : null;
    if (s) secs[id] = s;
  });
  const links = new Map<string, string>();
  const events: IcsEvent[] = [];
  for (const occ of occs) {
    const session = week.sessions[occ.sessionId];
    const name = cardTitle(session, week.sources);
    if (!links.has(session.id)) links.set(session.id, await phoneLinkFor(session, week.sources, saved, name));
    events.push({
      id: occ.id,
      title: sessionEventTitle(name),
      date: occ.date,
      startTime: occ.startTime,
      minutes: sessionLength(session, week.sources, secs).seconds / 60,
      details: sessionDetails(session, week.sources, secs, links.get(session.id) ?? ""),
    });
  }
  return weekIcs(events, now, { name: feedSettings.name, description: feedSettings.description });
}

/** Sends the plan when the calendar is on and the plan changed since the last send. True when it is up to date. */
export async function syncFeed(force = false): Promise<boolean> {
  const state = await loadFeed();
  if (!state?.on) return false;
  const ics = await buildPlanIcs();
  const print = await feedFingerprint(ics);
  if (!force && print === state.last) return true;
  const ok = await pushFeed(state.key, ics);
  if (ok) await saveFeed({ ...state, last: print });
  return ok;
}
