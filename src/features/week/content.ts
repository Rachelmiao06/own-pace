// Settings and words for My Week, kept as data so tuning does not touch logic.

export const weekSettings = {
  /** chrome.storage.local key holding all of My Week (sources, sessions, days). One key, one read. */
  storageKey: "unrush.week",
  /** chrome.storage.local key: the entry the card (or popup) just scheduled, so My Week says "Scheduled for …" only
   *  then, not each time the card's My Week link opens it (eval F11). `{ entry, at }`, used once. */
  justScheduledKey: "unrush.week.justScheduled",
  /** Bumped when the saved shape changes. */
  formatVersion: 1,
  /** Most sources kept. A guard against a runaway import, not a limit anyone should meet. */
  maxSources: 500,
  /** A new session's name when none is given (a playlist gives its own title). */
  defaultSessionName: "New routine",
  /** Names given before the rename to "routine" (2026-12-06): still read as FlowQ's own default names. */
  legacySessionNames: ["New workout"],
  /** A hand-picked routine's starting name: "Daily Stretch + 2 more" (issue 118). */
  moreName: (first: string, more: number): string => `${first} + ${more} more`,
  /** Longest session name kept, in characters. */
  maxSessionName: 80,
  /** Longest daily goal kept, in characters. */
  maxGoal: 120,
  /** Most video links read from one paste. */
  maxLinksPerPaste: 50,
  /** Most videos read from one playlist (YouTube gives about 100 per page). */
  maxPlaylistVideos: 300,
  /** Address fragment key that says "opened by My Week's Set up": `#unrush-setup`. YouTube never sees it. */
  setupKey: "unrush-setup",
  /** Watch page of a video; `?v=<id>` is added. */
  watchUrl: "https://www.youtube.com/watch",
  /** Playlist page; `?list=<id>` is added. */
  playlistUrl: "https://www.youtube.com/playlist",
  /** YouTube's own endpoint for the next page of a playlist, the one its page uses (same site, no key of ours). */
  browseUrl: "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
  /** The cover of a video, from YouTube's image server (320 × 180). */
  thumbnail: (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  /** Shorter than this is a Short (or a trailer), not a class to follow: refused on its own, not pickable in a list. */
  minVideoSeconds: 60,
  /** With no YouTube tab open, the home page opens this in a background tab to read through it, then closes it. */
  helperTabUrl: "https://www.youtube.com/",
  /** How long to wait for FlowQ to be ready in that background tab (ms). */
  helperTabWaitMs: 15000,
  /** How long one page read may take before we give up, in ms. */
  fetchTimeoutMs: 15000,
};

/** Messages between the My Week panel and the content script on a YouTube tab. */
export const weekMessages = {
  /** My Week page → YouTube tab: read a video or a playlist. Answer: `ReadAnswer`. */
  read: "unrush:week-read",
  /** Card → background: open (or bring forward) My Week on the extension's home page. */
  open: "unrush:week-open",
  /** Popup → YouTube tab: add the open video to My Week. Answer: `AddCurrentAnswer`. */
  addCurrent: "unrush:week-add-current",
};

export const weekText = {
  // Link parsing (links.ts).
  empty: "Paste a YouTube video or playlist link first.",
  notYouTube: "That is not a YouTube link. Paste a link like youtube.com/watch?v=… or a playlist link.",
  shorts: "Shorts aren't supported yet: they're too short to follow along with. Try a full-length video.",
  noVideo: "That YouTube link has no video or playlist in it.",
  // Reading (reader.ts and the panel).
  playlistUnreadable: "Couldn't read this playlist. Check the link, or make the playlist public or unlisted.",
  videoUnreadable: "Couldn't read this video. It may be private or removed. Check the link and try again.",
  noYouTubeTab: "FlowQ reads videos through a YouTube tab. Open youtube.com in a tab (or reload the one you have) and try again.",
  isShort: "That video is a Short. Shorts aren't supported yet: try a full-length video.",
  isLive: "That is a live stream. Live streams can't be imported yet.",
};
