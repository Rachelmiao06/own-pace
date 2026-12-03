// Helper used once to pick the test set: searches YouTube and prints, per result, whether the creator typed
// chapters into the description and whether it has captions. Usage: node find-videos.mjs "query" ...
import { search, videoInfo } from "./lib/youtube.mjs";
import { descriptionChapters } from "./lib/chapters.mjs";

for (const query of process.argv.slice(2)) {
  console.log(`\n## ${query}`);
  for (const hit of (await search(query)).slice(0, 12)) {
    if (hit.seconds < 480 || hit.seconds > 2700) continue;
    try {
      const info = await videoInfo(hit.id);
      const chapters = descriptionChapters(info.description, info.duration);
      const caps = info.tracks.filter((t) => t.lang.startsWith("en")).map((t) => (t.auto ? "auto" : "manual")).join("+") || "none";
      console.log(`${hit.id} ${Math.round(hit.seconds / 60)}m ch=${chapters.length} caps=${caps} sb=${info.storyboardSpec ? "y" : "n"} | ${hit.author} | ${hit.title}`);
    } catch (error) {
      console.log(`${hit.id} failed: ${error.message}`);
    }
  }
}
