// All words and links of the toolbar popup. Labels say exactly what happens.
export const popupContent = {
  switchLabel: "Unrush on this video",
  elsewhere: "Open a follow-along video on YouTube to start",
  findVideo: "Find a yoga video",
  findVideoUrl: "https://www.youtube.com/results?search_query=follow+along+yoga",
  openHome: "Open my practice page",
  homePage: "home.html",
  /** Shown only if the YouTube tab stops answering after the popup opened (for example it was reloaded). */
  lost: "This video stopped answering. Reload the YouTube tab and try again.",
} as const;
