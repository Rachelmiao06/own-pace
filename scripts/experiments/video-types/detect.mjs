// A dry run of the detector design in docs/video-types/README.md ("Telling the type in the first second").
// It uses only what the extension already has within about a second of opening a video: the player and
// "next" answers (length, live flags, chapters, caption track list), the captions, the title and the URL.
// No thumbnails, no AI. Prints its guess next to the type given by hand, and what the product would do.
//   node detect.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/product.mjs";
import { samples, types } from "./samples.src.mjs";

const signals = JSON.parse(readFileSync(join(ROOT, "results/signals.json"), "utf8"));

const WORDS = {
  dance: /\b(dance|dancing|zumba|choreo|choreography|tutorial|cardio party|hip ?hop|k-?pop)\b/i,
  strength: /\b(dumbbells?|strength|weights?|muscle|sets?|reps|kettlebell|barbell)\b/i,
  walking: /\b(walk|walking|steps|mile)\b/i,
  pilates: /\b(pilates|barre)\b/i,
  quiet: /\b(no talking|silent|minimal cues|no cues|music only)\b/i,
  intervals: /\b(hiit|tabata|intervals?|abs|cardio|fat burn|no repeat)\b/i,
};

/** Returns { type, action } from first-second signals. Order matters: the first rule that fits wins. */
export function detect(s) {
  const c = s.captions, ch = s.chapters, f = s.special, title = s.title;
  if (f.short || (s.seconds > 0 && s.seconds <= 60)) return { type: "shorts", action: "say: Shorts are too short to pause between moves" };
  if (f.liveNow || f.upcoming || s.seconds === 0) return { type: "special", action: "say: come back when the live stream has finished" };
  if (s.seconds > 3 * 3600) return { type: "special", action: "say: too long to be one class" };
  const english = c.lines === 0 ? null : c.looksEnglish;
  const talky = c.lines > 0 && c.wordsPerMinute >= 40 && c.musicLineShare < 0.3;
  const fine = ch.fineEnough;
  let type;
  if (english === false) type = "not-english";
  else if (f.liveReplay && s.seconds > 3600) type = "special";
  else if (s.seconds > 3600) type = "long";
  else if (WORDS.dance.test(title)) type = "dance";
  else if (WORDS.walking.test(title)) type = "walking";
  else if (WORDS.pilates.test(title)) type = "pilates-barre";
  else if (WORDS.strength.test(title) && !/\bhiit\b/i.test(title)) type = "strength";
  else if (f.liveReplay) type = "special";
  else if (WORDS.intervals.test(title) && !fine) type = talky || c.lines > 0 ? "interval-talk" : "quiet-nothing-or-timer";
  else if (!talky) type = fine ? "quiet-names" : WORDS.quiet.test(title) || c.lines === 0 ? "quiet-nothing-or-timer" : "interval-talk";
  else if (fine) type = "talk-fine-chapters";
  else if (ch.count >= 3) type = "talk-coarse-chapters";
  else type = "talk-no-chapters";
  const action = fine ? "use the chapters, no AI" : talky && english !== false ? "caption cut now; AI improves it if a key is saved" : "needs the AI cut (or thumbnails); without a key say so plainly";
  return { type, action };
}

const near = { "quiet-nothing-or-timer": ["quiet-nothing", "quiet-timer", "quiet-names"] };
let right = 0;
const rows = [];
for (const sample of samples) {
  const s = signals[sample.id];
  const d = detect(s);
  const ok = d.type === sample.type || (near[d.type] ?? []).includes(sample.type);
  if (ok) right += 1;
  rows.push({ id: sample.id, given: sample.type, guess: d.type, ok, action: d.action });
  console.log(ok ? "✓" : "✗", sample.id, sample.type.padEnd(21), "→", d.type.padEnd(23), "|", d.action);
}
console.log(`\n${right} of ${samples.length} guessed the hand-given type (the three no-speech types count as one: telling them apart needs the thumbnails).`);
const byAction = {};
for (const r of rows) byAction[r.action] = (byAction[r.action] ?? 0) + 1;
console.log(byAction);
void types;
