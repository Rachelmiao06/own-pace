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
  classesEmpty: "No classes yet. Use “Add to class” under ⋯ on the Unrush card of a YouTube video.",
  classesFailed: "Could not read your classes.",
  /** "2 videos". */
  videos: (n: number): string => `${n} ${n === 1 ? "video" : "videos"}`,
  /** "34 min", "1 h 5 min"; "at least" when a video's length is not known yet. */
  length: (minutes: number, incomplete: boolean): string => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const text = h > 0 ? `${h} h${m > 0 ? ` ${m} min` : ""}` : `${m} min`;
    return incomplete ? `at least ${text}` : text;
  },
  start: "Start class",
  startLabel: (name: string): string => `Start ${name}: opens its first video on YouTube`,
  open: "Open",
};


/** Words for the class builder (issue #31): a strip of videos on top, the selected video's moves below. */
export const builderText = {
  newClass: "+ New class",
  newClassLabel: "Make a new class",
  nameLabel: "Class name",
  deleteClass: "Delete class",
  deleteConfirm: "Click again to delete",
  deleteLabel: (name: string): string => `Delete ${name}`,
  /** "3 videos · 42 min with rests". */
  meta: (videos: string, length: string, withRests: boolean): string =>
    `${videos} · ${length}${withRests ? " with rests" : ""}`,
  stripLabel: "Videos in this class, in play order",
  blockLabel: (place: number, total: number, title: string, length: string): string =>
    `Video ${place} of ${total}: ${title}, ${length}. Arrow keys move it.`,
  movedTo: (title: string, place: number, total: number): string => `${title} moved to place ${place} of ${total}`,
  restChip: (clock: string): string => clock,
  restLabel: (clock: string): string => `Rest ${clock}`,
  unknownLength: "–:––",
  unknownLengthLabel: "length not known yet",
  untitled: "YouTube video",
  dropTitle: "Add a video",
  dropHint: "Drop or paste a YouTube link",
  dropActive: "Drop to add",
  dropLabel: "Add a video: drop a YouTube link here, or paste one anywhere on this page",
  added: (title: string): string => `Added ${title}`,
  /** Kind refusals: what was dropped or pasted is not a YouTube video. */
  noLink: "That did not look like a link. Drag the address of a YouTube video, or paste it.",
  scrubLabel: "Scrub through the whole class",
  scrubVideo: (place: number, title: string, clock: string): string => `${place} · ${title} · ${clock}`,
  scrubRest: (clock: string): string => `Rest · ${clock}`,
  emptyClass: "No videos yet. Drop a YouTube link above, paste one, or use “Add to class” on the Unrush card.",
  noClasses: "No classes yet. Make one, then drop or paste YouTube links into it.",
  movesTitle: "Moves in my version",
  notCut: "Open it once on YouTube to cut its moves",
  notCutHint: "Unrush cuts a video into moves the first time you edit it on its card. Then its moves show up here.",
  openOnYouTube: "Open on YouTube",
  removeVideo: "Remove from class",
  removeVideoLabel: (title: string): string => `Remove ${title} from this class`,
  saveFailed: "Could not save that change. Try again.",
};

export const builderSettings = {
  /** A video whose length is not known yet is drawn as if it were this long (seconds). */
  unknownBlockSeconds: 600,
  /** Short videos are drawn at least this long (seconds), so their block can still show a cover and a title. */
  minBlockSeconds: 240,
  /** How long a "Delete class" click waits for the confirming second click (ms). */
  deleteConfirmMs: 4000,
  /** How long a short message ("Added …", a refused link) stays (ms). */
  messageMs: 5000,
  /** Location hash that remembers the open class across reloads: `#class=<id>`. */
  hashKey: "class",
};
