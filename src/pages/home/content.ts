// Words and settings for the Unrush home page, kept as data so copy changes do not touch logic.

export const homeText = {
  /** "3 practices" / "1 practice". */
  practices: (n: number): string => `${n} ${n === 1 ? "practice" : "practices"}`,
  minutesTotal: (n: number): string => `${n} ${n === 1 ? "minute" : "minutes"} on the mat`,
  noneThisWeek: "Nothing yet this week. Whenever you are ready.",
  today: "Today",
  yesterday: "Yesterday",
  minutes: (n: number): string => `${n} min`,
  moves: (done: number, total: number): string => `${done} of ${total} moves`,
  noAuthor: "YouTube",
  failed: "Could not read your practice log. Try reloading this page.",
};

export const homeSettings = {
  /** The cover YouTube serves for every video (320×180). Extension pages may show outside images; no permission needed. */
  coverUrl: (videoId: string): string => `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`,
  watchUrl: (videoId: string): string => `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
  /** Where "Find a yoga video" in the empty state goes. */
  findVideoUrl: "https://www.youtube.com/results?search_query=follow+along+yoga",
  /** 1 = the week starts on Monday (0 would be Sunday). */
  weekStartsOn: 1,
  /** How many recent practices the list shows. */
  recentCount: 30,
  /** Locale for dates such as "Mon 30 Nov". */
  dateLocale: "en-GB",
};

/** Words for "My versions" and "Classes" (issue #27). */
export const libraryText = {
  /** "3 changed moves" on a saved version; "Original" when nothing differs from the cut. */
  changed: (n: number): string => (n === 0 ? "Original" : `${n} changed ${n === 1 ? "move" : "moves"}`),
  versionsEmpty: "Nothing yet. Edit the moves on a video's Unrush card and it shows up here.",
  versionsFailed: "Could not read your versions.",
  classesEmpty: "No classes yet. Make one here, or use “Add to class” under ⋯ on the Unrush card.",
  classesFailed: "Could not read your classes.",
  newClass: "+ New class",
  /** "2 videos". */
  videos: (n: number): string => `${n} ${n === 1 ? "video" : "videos"}`,
  /** "34 min", "1 h 5 min"; "at least" when a video's length is not known yet. */
  length: (minutes: number, incomplete: boolean): string => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const text = h > 0 ? `${h} h${m > 0 ? ` ${m} min` : ""}` : `${m} min`;
    return incomplete ? `at least ${text}` : text;
  },
  /** "8 min" on a class video; "" when not known. */
  itemLength: (seconds: number): string => (seconds > 0 ? `${Math.max(1, Math.round(seconds / 60))} min` : ""),
  /** "my version" next to a class video's length when it plays as an edited version. */
  asVersion: "my version",
  start: "Start class",
  startLabel: (name: string): string => `Start ${name}: opens its first video on YouTube`,
  open: "Open",
  rename: "Name",
  moveUp: "↑",
  moveDown: "↓",
  moveUpLabel: (title: string): string => `Move ${title} up`,
  moveDownLabel: (title: string): string => `Move ${title} down`,
  remove: "Remove",
  removeLabel: (title: string): string => `Remove ${title} from this class`,
  addPlaceholder: "Paste a YouTube video link",
  add: "Add",
  rest: (seconds: number): string => (seconds > 0 ? `${seconds} s rest between videos` : "No rest between videos"),
  noVideos: "No videos yet. Paste a link below.",
  deleteClass: "Delete class",
  deleteConfirm: "Click again to delete",
};

export const librarySettings = {
  /** The second click on "Delete class" must come within this long (ms). */
  deleteConfirmMs: 3000,
};
