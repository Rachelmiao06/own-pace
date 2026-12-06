// All words and links of the toolbar popup. Labels say exactly what happens.
export const popupContent = {
  switchLabel: "FlowQ on this video",
  /** The popup's heading off a video. */
  brand: "FlowQ",
  elsewhere: "Open a YouTube workout video to get started.",
  findVideo: "Find a workout video",
  /** A YouTube video opened before FlowQ was installed or reloaded: Chrome gives it no FlowQ until it is refreshed. */
  refreshText: "Refresh this page to start FlowQ.",
  refresh: "Refresh page",
  findVideoUrl: "https://www.youtube.com/results?search_query=follow+along+workout",
  /** Opens the home page at My Week (brings it forward when it is open). */
  openWeek: "Open My Week",
  /** After Schedule, at the end of "Scheduled for Sat, Dec 5 · ": opens My Week on that day with the new card ringed. */
  viewInWeek: "View in My Week →",
  /** On a video: saves it to My Week's Library, with no date (Schedule, next to it, puts it on a day). */
  addToWeek: "Save to Library",
  /** On a video: puts it on a day in My Week, the same as the card's Schedule, without switching FlowQ on. */
  schedule: "Schedule",
  scheduleLabel: "Schedule this video on a day",
  pickerLabel: "Pick a day",
  prevWeek: "Previous week",
  nextWeek: "Next week",
  dayLabel: (day: string): string => `Schedule for ${day}`,
  scheduled: (day: string): string => `Scheduled for ${day}`,
  scheduleFailed: "Couldn't schedule this video. Reload the YouTube tab and try again.",
  added: "Saved to Library",
  already: "Already in My Week",
  addFailed: "Couldn't add this video. Reload the YouTube tab and try again.",
  /** Opens the options page, where a Gemini key is added (the card's no-moves line points here). */
  settings: "Settings",
  /** Shown only if the YouTube tab stops answering after the popup opened (for example it was reloaded). */
  lost: "This video stopped answering. Reload the YouTube tab and try again.",
} as const;
