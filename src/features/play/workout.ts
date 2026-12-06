// A workout of several videos in one phone play link. Each video keeps its own plan ("my version"), written with
// the same fields as a one-video link but numbered: v0, t0, e0, s0, x0, then v1, t1… Pure: no DOM.
//
//   p=2              workout format (`playSettings.workoutFormat`); a one-video link stays p=1 and still reads here
//   n=<name>         the workout's name, encoded like a title
//   v<i>, t<i>, e<i>, s<i>, x<i>   video i's plan (see link.ts)
//   o=<title>,...    videos that did not fit the link (so the page can say which are left out)
//
// The link stays within `linkBudget` (so it fits a calendar event): whole videos are kept in order while they fit;
// a video that only fits without its skipped-moves list drops that list; the rest are named in `o=`. The first video
// is always kept when it fits `maxLength` on its own.

import type { VideoVersion } from "../edit";
import type { Move } from "../../shared/types";
import { playSettings } from "./content";
import { decodePlay, encodePlay, planFields, planFrom, planSeconds, readFields, readNames, readPlan, readText, shorten, writeNames, writeText } from "./link";
import type { PlayPlan } from "./link";

export interface Workout {
  name: string;
  videos: PlayPlan[];
  /** Titles of videos the link had no room for. */
  leftOut: string[];
}

export type WorkoutRead = { ok: true; workout: Workout } | { ok: false; problem: string };
export type WorkoutMade = { ok: true; text: string; leftOut: string[] } | { ok: false; problem: string };

/** What the extension knows about one video of a workout. */
export interface WorkoutVideo {
  videoId: string;
  title: string;
  moves: Move[];
  version: VideoVersion | null;
}

/** The workout as a URL fragment (no "#"), keeping whole videos within `budget` characters. */
export function encodeWorkout(name: string, plans: PlayPlan[], budget = playSettings.linkBudget): WorkoutMade {
  if (plans.length === 0) return { ok: false, problem: "the workout has no videos" };
  const head = [`p=${playSettings.workoutFormat}`, `n=${writeText(name, playSettings.maxWorkoutName)}`];
  const kept: string[][] = [];
  const keptTitles: string[] = [];
  const leftOut: string[] = [];
  const join = (parts: string[][], left: string[]): string =>
    [...head, ...parts.flat(), ...(left.length > 0 ? [`o=${writeNames(left, playSettings.maxTitle)}`] : [])].join("&");

  for (const [i, plan] of plans.slice(0, playSettings.maxVideos).entries()) {
    const suffix = String(kept.length);
    const full = planFields(plan, suffix);
    if (!full.ok) return { ok: false, problem: `video ${i + 1}: ${full.problem}` };
    const bare = planFields(plan, suffix, false);
    const tries = [full.fields, ...(bare.ok ? [bare.fields] : [])];
    const fits = tries.find((fields) => join([...kept, fields], leftOut).length <= budget);
    const first = kept.length === 0 ? tries[tries.length - 1] : undefined;
    const fields = fits ?? (first && join([first], []).length <= playSettings.maxLength ? first : undefined);
    if (fields) {
      kept.push(fields);
      keptTitles.push(plan.title);
    } else {
      leftOut.push(plan.title);
    }
  }
  leftOut.push(...plans.slice(playSettings.maxVideos).map((plan) => plan.title));
  // Naming the left-out videos takes room too: move the last kept video out until it all fits.
  let text = join(kept, leftOut);
  while (text.length > budget && kept.length > 1) {
    kept.pop();
    leftOut.unshift(keptTitles.pop() ?? "");
    text = join(kept, leftOut);
  }
  if (kept.length === 0) return { ok: false, problem: "the first video does not fit in a link" };
  return { ok: true, text, leftOut: leftOut.map((title) => shorten(title, playSettings.maxTitle)) };
}

/** A fragment read back into a workout. A one-video link (p=1) reads as a workout of that one video. */
export function decodeWorkout(hash: unknown): WorkoutRead {
  const fields = readFields(hash);
  if (typeof fields === "string") return { ok: false, problem: fields };
  const format = fields.get("p");
  if (format === String(playSettings.linkFormat)) {
    const read = decodePlay(hash);
    return read.ok ? { ok: true, workout: { name: read.plan.title, videos: [read.plan], leftOut: [] } } : read;
  }
  if (format === undefined) return { ok: false, problem: "the link has no video in it" };
  if (format !== String(playSettings.workoutFormat)) {
    return { ok: false, problem: `the link was made by another version of FlowQ (format ${format.slice(0, 8)})` };
  }
  const videos: PlayPlan[] = [];
  for (let i = 0; i < playSettings.maxVideos && fields.has(`v${i}`); i++) {
    const read = readPlan(fields, String(i));
    if (!read.ok) return { ok: false, problem: `video ${i + 1}: ${read.problem}` };
    videos.push(read.plan);
  }
  if (videos.length === 0) return { ok: false, problem: "the link has no video in it" };
  const name = shorten(readText(fields.get("n")) || videos[0].title, playSettings.maxWorkoutName);
  return { ok: true, workout: { name, videos, leftOut: readNames(fields.get("o"), playSettings.maxVideos * 4, playSettings.maxTitle) } };
}

/**
 * The play page's address for a workout, from the extension's own data: each video's cut and saved version (null
 * for the plain cut), in order, plus the workout's name. One video gives a plain one-video link. `leftOut` names the
 * videos that did not fit. For My Week's calendar events, e.g.
 * `workoutUrl("https://unrush-play.vercel.app/play/", "Weekend Mobility", videos)`.
 */
export function workoutUrl(pageUrl: string, name: string, videos: WorkoutVideo[], budget = playSettings.linkBudget): WorkoutMade {
  const plans = videos.map((v) => planFrom(v.videoId, v.title, v.moves, v.version));
  const base = pageUrl.replace(/#.*$/, "");
  if (plans.length === 1) {
    // One video: the plain one-video form, which every version of the page reads.
    const made = encodePlay(plans[0]);
    return made.ok ? { ok: true, text: `${base}#${made.text}`, leftOut: [] } : made;
  }
  const made = encodeWorkout(name, plans, budget);
  return made.ok ? { ...made, text: `${base}#${made.text}` } : made;
}

/**
 * A routine's video with no cut yet, as one part covering the whole video, or null when its length is unknown (then
 * it cannot be played as parts and stays out). For the phone link of a routine (2026-12-06).
 */
export function wholeVideo(videoId: string, title: string, durationSeconds: number): WorkoutVideo | null {
  if (!(durationSeconds > 0)) return null;
  return { videoId, title, moves: [{ name: playSettings.wholeVideoName, start: 0, end: durationSeconds }], version: null };
}

/** A routine kept on the server (2026-12-06): `#r=<id>` instead of the routine itself. */
export const shortLinkUrl = (pageUrl: string, id: string): string => `${pageUrl.replace(/#.*$/, "")}#r=${id}`;

/** The id of a short routine link (`#r=0123456789abcdef`), or null for any other link. */
export function shortLinkId(hash: unknown): string | null {
  if (typeof hash !== "string") return null;
  const match = /^#?r=([0-9a-f]{16})$/.exec(hash);
  return match ? match[1] : null;
}

/** Seconds the whole workout takes, each part at its own speed. */
export const workoutSeconds = (workout: Workout): number => workout.videos.reduce((sum, plan) => sum + planSeconds(plan), 0);
