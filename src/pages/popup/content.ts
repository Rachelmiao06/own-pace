// All words and links of the toolbar popup. Labels say exactly what happens.
export const popupContent = {
  switchLabel: "Unrush on this video",
  elsewhere: "Open a follow-along video on YouTube to start",
  findVideo: "Find a follow-along video",
  findVideoUrl: "https://www.youtube.com/results?search_query=follow+along+workout",
  openHome: "Open my practice page",
  homePage: "home.html",
  /** Opens the My Week side panel beside the page. */
  openWeek: "Open My Week",
  /** On a video: puts it in My Week's Unscheduled tray. */
  addToWeek: "Add this video to My Week",
  added: "Added to My Week",
  already: "Already in My Week",
  addFailed: "Couldn't add this video. Reload the YouTube tab and try again.",
  /** Opens the options page, where a Gemini key is added (the card's no-moves line points here). */
  settings: "Settings",
  /** Shown only if the YouTube tab stops answering after the popup opened (for example it was reloaded). */
  lost: "This video stopped answering. Reload the YouTube tab and try again.",
} as const;
