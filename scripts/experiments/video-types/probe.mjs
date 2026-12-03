import { readVideo } from "./lib/read.mjs";
for (const id of process.argv.slice(2)) {
  const v = await readVideo(id);
  console.log(id, v.found, `${Math.round(v.duration / 60)}m`, v.channel, "|", v.title.slice(0, 50), "| ch", v.chapterSource, v.chapters.length, `(c${v.creatorChapters} a${v.autoChapters} d${v.descriptionChapters})`, "| caps", v.captionRoute, v.captions.length, "| tracks", v.tracks.map((t) => t.lang + (t.auto ? "*" : "")).join(","), "| play", v.playability, v.playabilityAndroid, "live", v.isLiveContent, "sb", Boolean(v.storyboardSpec));
}
