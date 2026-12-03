// Writes truth/-26AWTqKD0c.json: the hand-made ground truth for the Marie Steffen deep-stretch video.
import { writeFileSync } from "node:fs";

const names = [
  "Lunge arm circles, first side",
  "Lunge arm circles, second side",
  "Half split to lunge, first side",
  "Half split to lunge, second side",
  "Lizard stretch, first side",
  "Twisted lizard stretch, first side",
  "Lizard stretch, second side",
  "Twisted lizard stretch, second side",
  "Cossack shift",
  "Seated side lunge (cossack), first side",
  "Seated side lunge (cossack), second side",
  "Standing forward fold, knee bends",
  "Three-legged downward dog, first side",
  "Pigeon stretch, first side",
  "Pigeon quad stretch, first side",
  "Three-legged downward dog, second side",
  "Pigeon stretch, second side",
  "Pigeon quad stretch, second side",
  "Pancake good mornings",
  "Pancake stretch",
];

const parts = [{ start: 0, name: "Title card" }];
names.forEach((name, k) => parts.push({ start: 9 + 60 * k, name }));
parts.push({ start: 1205, name: "Closing card" });

const how =
  "Made by hand from YouTube's storyboard thumbnails (one frame per 10 s, enlarged). The video shows a " +
  "10-second changeover (dark frame, small NEXT preview, countdown) before each 50-second stretch; every " +
  "changeover was seen in the frames at 0:10, 1:10, 2:10 ... 19:10. Each start below is the middle of that " +
  "changeover, so a cut anywhere inside it counts as right at plus or minus 10 s. Names are my reading of the " +
  "pose in the frames (the on-screen titles are too small to read at 160x90), so they are a guide, not the " +
  "creator's exact words.";

writeFileSync(new URL("./-26AWTqKD0c.json", import.meta.url), JSON.stringify({ videoId: "-26AWTqKD0c", how, parts }, null, 1) + "\n");
