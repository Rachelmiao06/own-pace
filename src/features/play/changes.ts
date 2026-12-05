// What "My version" changes about the video, read from the link alone, for the phone page's sheet: moves skipped,
// moves at another speed, moves played more than once, and whether the order changed. Pure: words live in the page.

import type { PlayPlan } from "./link";

export type Change =
  | { kind: "skipped"; name: string }
  | { kind: "speed"; name: string; speed: number }
  | { kind: "repeat"; name: string; times: number }
  | { kind: "order" };

const key = (seg: { start: number; end: number }): string => `${seg.start}-${seg.end}`;

/** The changes in a fixed reading order: skipped (cut order), then speed and repeats (play order), then order. */
export function changesOf(plan: PlayPlan): Change[] {
  const changes: Change[] = (plan.skipped ?? []).map((name) => ({ kind: "skipped", name }));
  const times = new Map<string, number>();
  for (const seg of plan.segments) times.set(key(seg), (times.get(key(seg)) ?? 0) + 1);

  const seen = new Set<string>();
  const firsts = plan.segments.filter((seg) => !seen.has(key(seg)) && seen.add(key(seg)));
  for (const seg of firsts) {
    const speeds = [...new Set(plan.segments.filter((s) => key(s) === key(seg)).map((s) => s.speed))];
    const other = speeds.find((speed) => Math.abs(speed - 1) > 0.001);
    if (other !== undefined) changes.push({ kind: "speed", name: seg.name, speed: other });
    const count = times.get(key(seg)) ?? 1;
    if (count > 1) changes.push({ kind: "repeat", name: seg.name, times: count });
  }
  if (firsts.some((seg, i) => i > 0 && seg.start < firsts[i - 1].start)) changes.push({ kind: "order" });
  return changes;
}
