// All words of My Week on the home page (public/home.html, the "my-week" section). Labels say exactly what happens.

export const weekPageText = {
  title: "My Week",
  /** Under the title. */
  lead: "Plan your week here: bring in videos, put whole videos in a session, then (next) put sessions on days.",
  importButton: "Import from YouTube",
  importClose: "Close",
  importHeading: "Import from YouTube",
  importHint: "Paste a video link, several video links (one per line), or a playlist link. Tick videos in the order a session should play them.",
  importPlaceholder: "youtube.com/watch?v=… or a playlist link",
  importRead: "Read",
  reading: "Reading…",
  readingPlaylist: "Reading the playlist…",
  selectAll: "Select all",
  inMyWeek: "In My Week",
  /** A video under a minute in a playlist: a Short or a trailer, not pickable. */
  tooShort: "Too short",
  /** The picker's two ways to add. */
  addAsSession: (n: number): string => (n === 0 ? "Pick videos to add" : `Add ${n} as a new session`),
  addToTray: "Add to Unscheduled",
  addToTrayLabel: (n: number): string => `Add the ${n} picked video${n === 1 ? "" : "s"} to Unscheduled, in no session`,
  /** Several links pasted at once: the picker's title. */
  linksTitle: (n: number): string => `${n} video${n === 1 ? "" : "s"} from your links`,
  /** Under it, when some of the pasted text was not a video link. */
  skipped: (n: number): string => ` · ${n} line${n === 1 ? "" : "s"} skipped (not a video link)`,
  readingLinks: (n: number): string => `Reading ${n} videos…`,
  sessionMade: (name: string, n: number): string => `Made the session “${name}” with ${n} video${n === 1 ? "" : "s"}.`,
  /** Under the playlist's title. */
  playlistCount: (n: number, truncated: boolean): string => `${n} video${n === 1 ? "" : "s"}${truncated ? " (the first ones only)" : ""}`,
  added: (n: number): string => (n === 1 ? "Added 1 video to Unscheduled." : `Added ${n} videos to Unscheduled.`),
  allInMyWeek: "Those videos are already in My Week.",
  addedOne: (title: string): string => `Added to Unscheduled: ${title}`,
  alreadyOne: (title: string): string => `Already in My Week: ${title}`,
  /** A video from a mix or an unreadable playlist, added on its own. */
  addedOnlyThis: (title: string): string => `The playlist couldn't be read, so just this video was added to Unscheduled: ${title}`,
  unscheduled: "Unscheduled",
  trayEmpty: "No loose videos. Import a video or playlist, or use Add to My Week under ⋯ on a YouTube video.",
  sessions: "Sessions",
  sessionsEmpty: "No sessions yet. Import a playlist or a few links and choose “Add as a new session”.",
  /** "3 videos · 1:05:12 · not on a day yet". */
  sessionMeta: (n: number, length: string): string => `${n} video${n === 1 ? "" : "s"}${length ? ` · ${length}` : ""} · not on a day yet`,
  deleteSession: "Delete session",
  deleteSessionLabel: (name: string): string => `Delete the session ${name}; its videos go back to Unscheduled`,
  myVersion: "My version",
  myVersionLabel: "You have saved changes to this video's moves",
  notCut: "Not cut yet",
  cut: "Cut",
  remove: "Remove",
  removeLabel: (title: string): string => `Remove ${title} from Unscheduled`,
  openVideo: (title: string): string => `Open ${title} on YouTube`,
  weekPlaceholder: "Putting sessions on days comes in the next step.",
  editorPlaceholder: "The session editor (order its videos, Start session) comes in a later step.",
  weekLabel: "Week",
  editorLabel: "Session",
} as const;
