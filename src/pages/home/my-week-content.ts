// All words of My Week on the home page (public/home.html, the "my-week" section). Labels say exactly what happens.

export const weekPageText = {
  title: "My Week",
  /** Under the title. */
  lead: "Bring in videos, put whole videos in a session, and drag sessions onto days.",
  // The week strip and the selected day (step 2, issue #74).
  prevWeek: "Previous week",
  nextWeek: "Next week",
  thisWeek: "This week",
  /** "30 Nov – 6 Dec". */
  weekRange: (first: string, last: string): string => `${first} – ${last}`,
  today: "Today",
  /** A day button's label for screen readers: "Tuesday 1 December, 2 sessions, selected". */
  dayLabel: (long: string, n: number, today: boolean): string =>
    `${long}${today ? ", today" : ""}, ${n === 0 ? "nothing planned" : `${n} session${n === 1 ? "" : "s"}`}`,
  goal: "Goal",
  goalPlaceholder: "Loosen up after class · 20 min",
  goalLabel: (long: string): string => `Goal for ${long}`,
  /** Suggestion chips that fill the goal. */
  goalChips: ["Mobility", "Balance", "Heat"],
  dayEmpty: (weekday: string): string => `Nothing on ${weekday} yet. Drag a session or a video here, or use Schedule… on it.`,
  startTime: "Start",
  startTimeLabel: (name: string): string => `Start time for ${name}`,
  move: "Move…",
  moveLabel: (name: string): string => `Move ${name} to another day`,
  removeFromDay: "Remove from day",
  removeFromDayLabel: (name: string, weekday: string): string => `Take ${name} off ${weekday}; the session stays saved`,
  removedFrom: (name: string, weekday: string): string => `${name} taken off ${weekday}.`,
  undo: "Undo",
  deletedSession: (name: string): string => `Deleted the session ${name}.`,
  removedVideo: (title: string): string => `Took ${title} out of My Week.`,
  schedule: "Schedule…",
  scheduleLabel: (name: string): string => `Put ${name} on a day`,
  scheduleTitle: "Put it on",
  scheduled: (name: string, weekday: string): string => `${name} is on ${weekday}.`,
  moved: (name: string, weekday: string): string => `${name} moved to ${weekday}.`,
  renameLabel: "Session name (click to rename)",
  dragHint: "Drag onto a day",
  /** "on Tue, Sat" after a session's length; "" when on no day. */
  onDays: (days: string[]): string => (days.length ? `on ${days.join(", ")}` : "not on a day yet"),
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
  /** Under the Unscheduled heading while it has videos. */
  trayHint: "Tick videos to make a session of them, or drag one onto a day.",
  sessions: "Sessions",
  /** Ticks in Unscheduled: pick loose videos and make a session of them. */
  pickForSession: (title: string): string => `Pick ${title} for a new session`,
  trayPicked: (n: number): string => `${n} picked`,
  makeSession: (n: number): string => `Make a session of ${n}`,
  clearPicks: "Clear",
  sessionsEmpty: "No sessions yet. Tick videos in Unscheduled and choose “Make a session”, or import a playlist and choose “Add as a new session”.",
  /** "3 videos · 1:05:12 · on Tue, Sat". A length counted partly from unknown videos says "at least". */
  sessionMeta: (n: number, length: string, days: string): string => `${n} video${n === 1 ? "" : "s"}${length ? ` · ${length}` : ""} · ${days}`,
  atLeast: (length: string): string => `at least ${length}`,
  deleteSession: "Delete session",
  deleteSessionLabel: (name: string): string => `Delete the session ${name}; its videos go back to Unscheduled`,
  myVersion: "My version",
  myVersionLabel: "You have saved changes to this video's moves",
  remove: "Remove",
  removeLabel: (title: string): string => `Remove ${title} from Unscheduled`,
  openVideo: (title: string): string => `Open ${title} on YouTube`,

  weekLabel: "Week",
  editorLabel: "Session",
} as const;
