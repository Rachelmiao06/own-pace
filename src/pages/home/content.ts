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
