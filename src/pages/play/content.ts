// All words of the phone play page. Labels say exactly what happens.
export const playContent = {
  brand: "Unrush",
  /** Before Start: "About 14 min · 21 moves". */
  meta: (minutes: number, moves: number): string => `About ${minutes} min · ${moves} ${moves === 1 ? "move" : "moves"}`,
  myVersion: "My version",
  myVersionLabel: "My version: see what it changes in this video",
  start: "Start workout",
  /** The video's picture before Start; tapping it starts too. */
  coverLabel: "Start workout",
  /** Under the video after Start when the phone would not start it by itself (iPhone may ask for a tap). */
  tapVideo: "Tap the video to start",
  left: "left",
  /** The landscape timer's on/off pill. */
  showTimer: "Show timer",
  hideTimer: "Hide timer",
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
  /** The "My version" sheet. */
  sheet: {
    title: "My version",
    sub: "Changes to this video",
    close: "Close",
    skipped: "Skipped",
    speed: (speed: number): string => `${Number(speed.toFixed(2))}×`,
    repeat: (times: number): string => `Plays ${times} times`,
    order: "Move order",
    orderChanged: "Changed",
    /** When the link says it is my version but names no change it can show. */
    none: "Plays differently from the original video",
    showOrder: "View move order",
    hideOrder: "Hide move order",
  },
} as const;

/** Settings of the phone play page. */
export const playPageSettings = {
  /** How long the "Show timer" pill stays before it fades (ms). */
  pillMs: 4000,
  /** A press on the timer chip that moves less than this (px) is a tap, not a drag. */
  dragPx: 6,
  /** What this phone remembers (localStorage): whether the landscape timer is on, and where it was dragged. */
  timerKey: "unrush.play.timer",
  chipKey: "unrush.play.chip",
  /** The landscape timer starts off (Rachel's call, 2026-12-05); the pill turns it on. */
  timerOnAtFirst: false,
};
