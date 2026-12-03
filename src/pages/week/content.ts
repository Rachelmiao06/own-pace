// All words of the My Week panel (public/week.html). Labels say exactly what happens.

export const weekPageText = {
  title: "My Week",
  importButton: "Import from YouTube",
  importClose: "Close",
  importHeading: "Import from YouTube",
  importHint: "Paste a video or playlist link.",
  importPlaceholder: "youtube.com/watch?v=… or a playlist link",
  importRead: "Read",
  reading: "Reading…",
  readingPlaylist: "Reading the playlist…",
  selectAll: "Select all",
  inMyWeek: "In My Week",
  /** A video under a minute in a playlist: a Short or a trailer, not pickable. */
  tooShort: "Too short",
  /** The add button: "Add 3 videos", "Add 1 video", or a hint when nothing is picked. */
  addVideos: (n: number): string => (n === 0 ? "Pick videos to add" : `Add ${n} video${n === 1 ? "" : "s"}`),
  /** Under the playlist's title. */
  playlistCount: (n: number, truncated: boolean): string => `${n} video${n === 1 ? "" : "s"}${truncated ? " (the first ones only)" : ""}`,
  allInMyWeek: "Every video here is already in My Week.",
  added: (n: number): string => (n === 1 ? "Added 1 video to Unscheduled." : `Added ${n} videos to Unscheduled.`),
  addedOne: (title: string): string => `Added to Unscheduled: ${title}`,
  alreadyOne: (title: string): string => `Already in My Week: ${title}`,
  /** A video from a mix or an unreadable playlist, added on its own. */
  addedOnlyThis: (title: string): string => `The playlist couldn't be read, so just this video was added to Unscheduled: ${title}`,
  unscheduled: "Unscheduled",
  trayEmpty: "Nothing here yet. Import a video or playlist, or use Add to My Week on a YouTube video.",
  notCut: "Not cut yet",
  cut: "Cut",
  remove: "Remove",
  removeLabel: (title: string): string => `Remove ${title} from Unscheduled`,
  openVideo: (title: string): string => `Open ${title} on YouTube`,
  weekPlaceholder: "Your week (Monday to Sunday) comes here in the next step.",
  editorPlaceholder: "The session editor comes here in a later step.",
  weekLabel: "Week",
  editorLabel: "Session",
} as const;
