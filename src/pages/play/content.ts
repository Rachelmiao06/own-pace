// All words of the phone play page. Labels say exactly what happens.
export const playContent = {
  brand: "FlowQ",
  /** Before Start: "About 14 min · 21 moves". */
  meta: (minutes: number, moves: number): string => `About ${minutes} min · ${moves} ${moves === 1 ? "move" : "moves"}`,
  myVersion: "My version",
  myVersionLabel: "My version: see what it changes in this video",
  start: "Start",
  /** The video's picture before Start; tapping it starts too. */
  coverLabel: "Start",
  /** Under the video after Start when the phone would not start it by itself (iPhone may ask for a tap). */
  tapVideo: "Tap the video to start",
  /** The small labels over the playing row. */
  currentMove: "Current move",
  timeLeft: "Time left",
  done: "Done",
  doneLine: "That was the whole video.",
  again: "Start again",
  /** When the video cannot play inside this page. */
  cantPlay: "This video can't play here.",
  /** The same, naming the video (a routine has several). */
  cantPlayNamed: (name: string): string => `${name} can't play here.`,
  openYouTube: "Open in YouTube",
  openYouTubeNote: "Opens the original video",
  /** Full screen and Fill (2026-12-06). */
  fullScreen: "Full screen",
  exitFullScreen: "Exit full screen",
  showWhole: "Show whole video",
  fillScreen: "Fill screen",
  /** iPhone, turned sideways while playing (2026-12-06): only YouTube's own ⛶ gives a real full screen there. */
  iphoneFullHint: "For full screen, tap the full-screen button on the video",
  /** fitq.app opened with no workout in the link (2026-12-05): one calm screen, not an error. */
  welcomeTitle: "Your workout opens here",
  welcomeText: "Scan the code from FlowQ on your computer.",
  welcomeFoot: "Or tap Start workout in your calendar event.",
  /** A link that is cut short or otherwise unreadable. The reason goes to the console, not the screen. */
  badLink: "This link is incomplete",
  badLinkNote: "Copy it again from FlowQ on your computer, or scan the code there.",
  /** A link made by a different FlowQ version. */
  badLinkOld: "This link is from another FlowQ version",
  badLinkOldNote: "Make a new one from FlowQ on your computer.",
  /** A short routine link (#r=…) whose routine could not be fetched from FlowQ's server. */
  shortLinkNote: "Check your connection and try again, or make a new link from FlowQ on your computer.",
  /** Before Start, a routine of several videos: "25 min · Starts with Warm-up". */
  workoutMeta: (minutes: number, first: string): string => `${minutes} min · Starts with ${first}`,
  /** A routine of several videos. */
  videos: {
    title: "Videos",
    count: (n: number): string => `${n} videos`,
    position: (i: number, n: number): string => `${i} of ${n}`,
    playing: "Playing",
    done: "✓",
    length: (minutes: number): string => `${minutes} min ›`,
    videoDone: (name: string): string => `${name} · done`,
    nextUp: (name: string): string => `Next video: ${name}`,
    videoOf: (i: number, n: number, minutes: number): string => `Video ${i} of ${n} · ${minutes} min`,
    /** The button between two videos; its accessible name says which. */
    nextButton: "Next video →",
    playNext: (name: string): string => `Next video: ${name}`,
    nextFloat: (name: string): string => `Next video · ${name} →`,
    workoutDone: (minutes: number): string => `Routine done · ${minutes} min`,
    leftOut: (names: string[]): string => `Not in this link (it would be too long): ${names.join(", ")}`,
  },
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
  /** How long "2 of 3 · Mobility Flow" stays in landscape before it fades (ms). */
  floatMs: 4000,
  /** How long the iPhone "Tap ⛶ for full screen" hint shows after turning sideways (ms). */
  fullHintMs: 4500,
  /** A press on the timer chip that moves less than this (px) is a tap (fold or open), not a drag. */
  dragPx: 6,
  /** What this phone remembers (localStorage): whether the landscape timer is folded into a dot ("dot"), and where
   * it was dragged. The timer shows as a chip unless folded. */
  timerKey: "unrush.play.timer",
  chipKey: "unrush.play.chip",
};
