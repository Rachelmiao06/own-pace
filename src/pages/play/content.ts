// All words of the phone play page. Labels say exactly what happens.
export const playContent = {
  brand: "Unrush",
  /** The dot between the move and its time left. */
  sep: "·",
  /** Ready screen: "About 14 min · 21 moves". */
  meta: (minutes: number, moves: number): string => `About ${minutes} min · ${moves} ${moves === 1 ? "move" : "moves"}`,
  myVersion: "My version",
  myVersionLabel: "Your saved version: it plays differently from the original video",
  start: "Start",
  /** Under the video after Start when the phone would not start it by itself (iPhone may ask for a tap). */
  tapVideo: "Tap the video to start",
  left: "left",
  next: (name: string): string => `Next · ${name}`,
  /** Ready: the move Start begins with. */
  first: (name: string): string => `First · ${name}`,
  lastMove: "Last move",
  done: "Done",
  doneLine: "That was the whole workout.",
  again: "Start again",
  /** When the video cannot play inside this page. */
  cantPlay: "This video can't play here.",
  openYouTube: "Open in YouTube",
  openYouTubeNote: "Opens the original video",
  /** When the link itself cannot be read. */
  badLink: "This link can't be opened.",
  badLinkNote: "Make a new link from Unrush on your computer.",
} as const;
