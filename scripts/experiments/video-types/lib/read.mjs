// Reads one public video the way the extension does (src/features/captions/index.ts), from Node:
// the WEB "player" and "next" requests, the transcript panel, and the Android caption-file backup.
// No key, no cookies. Raw answers are cached under .cache/<id>/ (git-ignored: captions are the creators' text).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE, product } from "./product.mjs";

const HOST = "https://www.youtube.com";

async function post(path, client, body, headers = {}) {
  try {
    const response = await fetch(HOST + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ context: { client }, ...body }),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function cachedJson(id, name, make) {
  const file = join(CACHE, id, name);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  return make().then((value) => {
    mkdirSync(join(CACHE, id), { recursive: true });
    if (value !== null && value !== undefined) writeFileSync(file, JSON.stringify(value));
    return value;
  });
}

/** Everything the catalogue needs about one video. `raw` keeps the bits other scripts look at. */
export async function readVideo(id) {
  const p = await product();
  const c = p.captionsContent;
  const web = { clientName: c.clientName, clientVersion: c.fallbackClientVersion, hl: c.language };
  const android = { clientName: c.timedTextClientName, clientVersion: c.timedTextClientVersion, androidSdkVersion: 34, hl: c.language };
  const androidHeaders = { "user-agent": `com.google.android.youtube/${c.timedTextClientVersion} (Linux; U; Android 14)` };

  const player = await cachedJson(id, "player-web.json", () => post(c.endpoints.player, web, { videoId: id }));
  const next = await cachedJson(id, "next.json", () => post(c.endpoints.next, web, { videoId: id }));
  const playerAndroid = await cachedJson(id, "player-android.json", () => post(c.endpoints.player, android, { videoId: id }, androidHeaders));

  const details = p.parseVideoDetails(player, id) ?? p.parseVideoDetails(playerAndroid, id);
  const vd = player?.videoDetails ?? playerAndroid?.videoDetails ?? {};
  const duration = details?.duration ?? 0;

  // Chapters, in the extension's order: creator, YouTube's automatic, then description timestamps.
  const opts = { creatorKey: c.creatorChaptersKey, autoKey: c.autoChaptersKey };
  const creator = p.parseChapters(next, { ...opts, useAuto: false });
  const withAuto = p.parseChapters(next, { ...opts, useAuto: true });
  const description = p.descriptionFromPlayer(player, id) || p.descriptionFromPlayer(playerAndroid, id) || "";
  const fromDescription = p.parseDescriptionChapters(description, duration);
  const chapters = withAuto.length ? withAuto : fromDescription;
  const chapterSource = creator.length ? "creator" : withAuto.length ? "youtube-auto" : fromDescription.length ? "description" : "none";

  // Captions: transcript panel first, then the caption track file (English only), as in readCaptions().
  const panel = await cachedJson(id, "panel.json", () => post(c.endpoints.transcriptPanel, web, { panelId: c.transcriptPanelId, params: p.buildTranscriptParams(id) }));
  let captions = p.parseTranscriptPanel(panel);
  let captionRoute = captions.length ? "panel" : "none";
  const tracks = p.captionTracks(playerAndroid);
  const picked = p.pickCaptionTrack(tracks, c.language);
  if (!captions.length && picked) {
    const xml = await cachedJson(id, "track-en.json", async () => {
      try { return await (await fetch(picked.baseUrl, { signal: AbortSignal.timeout(15000) })).text(); } catch { return null; }
    });
    captions = xml ? p.parseTimedText(xml) : [];
    if (captions.length) captionRoute = "track-file";
  }

  const status = player?.playabilityStatus ?? {};
  const statusAndroid = playerAndroid?.playabilityStatus ?? {};
  return {
    id,
    found: Boolean(details),
    title: details?.title ?? vd.title ?? "",
    channel: details?.author ?? vd.author ?? "",
    duration,
    description,
    chapters, chapterSource,
    creatorChapters: creator.length, autoChapters: creator.length ? 0 : withAuto.length, descriptionChapters: fromDescription.length,
    captions, captionRoute,
    tracks: tracks.map((t) => ({ lang: t.languageCode, auto: t.kind === "asr" })),
    pickedTrack: picked ? { lang: picked.languageCode, auto: picked.kind === "asr" } : null,
    isLive: Boolean(vd.isLive), isLiveContent: Boolean(vd.isLiveContent), isUpcoming: Boolean(vd.isUpcoming),
    playability: status.status ?? null, playabilityReason: status.reason ?? null,
    playabilityAndroid: statusAndroid.status ?? null,
    embeddable: status.playableInEmbed ?? null,
    storyboardSpec: (playerAndroid ?? player)?.storyboards?.playerStoryboardSpecRenderer?.spec ?? player?.storyboards?.playerStoryboardSpecRenderer?.spec ?? null,
    microformat: player?.microformat?.playerMicroformatRenderer ?? null,
  };
}
