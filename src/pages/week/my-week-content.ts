// All words of My Week on the home page (public/home.html, the "my-week" section). Labels say exactly what happens.

export const weekPageText = {
  title: "My Week",
  /** Under the title. */
  lead: "Bring in videos, put several in a routine, and schedule videos and routines on days.",
  // The week strip and the selected day (step 2, issue #74).
  prevWeek: "Previous week",
  nextWeek: "Next week",
  thisWeek: "This week",
  /** "30 Nov – 6 Dec". */
  weekRange: (first: string, last: string): string => `${first} – ${last}`,
  today: "Today",
  /** A day button's label for screen readers: "Tuesday 1 December, 2 sessions, selected". */
  dayLabel: (long: string, n: number, today: boolean): string =>
    `${long}${today ? ", today" : ""}, ${n === 0 ? "nothing planned" : `${n} scheduled`}`,
  goal: "Goal",
  /** An empty day's quiet invitation, and the label for changing a goal. */
  addGoal: "+ Add a goal",
  goalEditLabel: (goal: string, day: string): string => `Goal for ${day}: ${goal}. Click to change`,
  /** Under a stack of covers: "3 videos". */
  videoCount: (n: number): string => `${n} videos`,
  cardMenuLabel: (name: string): string => `More for ${name}`,
  openSession: "Open details",
  showLibrary: "Library",
  /** The header buttons always show their view (round 2); pink while it is on screen. */
  libraryToggleLabel: (open: boolean): string => (open ? "Library is on; click to hide it" : "Show the Library"),
  calendar: "Calendar",
  /** While the divider is held at an edge: it folds that pane only on release (dragging back out cancels). */
  releaseToHide: (pane: "calendar" | "library"): string => (pane === "calendar" ? "Release to hide Calendar" : "Release to hide Library"),
  calendarToggleLabel: (open: boolean): string => (open ? "My Week is on; click to hide it" : "Show My Week"),
  settings: "Settings",
  home: "Home",
  goalPlaceholder: "Loosen up after class · 20 min",
  /** The day's header opens its details, where the goal is set (it no longer sits as a line in every column). */
  dayDetailsLabel: (long: string): string => `${long}: set a goal for the day`,
  dayDetailsHint: "Set a goal for this day",
  /** Beside the date while the header is hovered. */
  dayGoalHint: "+ Goal",
  saveGoal: "Save",
  clearGoal: "Clear",
  goalLabel: (long: string): string => `Goal for ${long}`,
  /** Suggestion chips under the goal field while it is open: a click fills the field, which stays editable. */
  goalChipsLabel: "Suggestions",
  goalChips: ["Mobility", "Balance", "Heat"],
  dayEmpty: (weekday: string): string => `Nothing on ${weekday} yet. Drag a video or routine here, or use Schedule on it.`,
  /** The day card ⋯ time row. Not "Start": the card already has Start on YouTube (QA L13). */
  startTime: "Time",
  startTimeLabel: (name: string): string => `Start time for ${name}`,
  move: "Move…",
  moveLabel: (name: string): string => `Move ${name} to another day`,
  removeFromDay: "Remove from day",
  /** A calendar card's ⋯ (issue 118): takes off only that day's entry; the video or routine stays in the Library. */
  removeFromCalendar: "Remove from My Week",
  moreActions: "More",
  openDetailsLabel: (name: string): string => `${name}: open details`,
  /** Create routine's preview (issue 118): nothing is saved until Save routine or Schedule. */
  draftTitle: "New routine",
  draftNameLabel: "Name",
  draftLine: "Videos play in this order. After each video, tap Next video to continue.",
  draftMoveLabel: (title: string): string => `Move ${title}: arrow up or down`,
  saveRoutine: "Save routine",
  scheduleRoutine: "Schedule",
  scheduleRoutineLabel: "Save this routine and schedule it: pick a date",
  removeFromDayLabel: (name: string, weekday: string): string => `Take ${name} off ${weekday}; it stays in the Library`,
  removedFrom: (name: string, weekday: string): string => `${name} taken off ${weekday}.`,
  undo: "Undo",
  deletedSession: (name: string): string => `Deleted the routine ${name}.`,
  removedVideo: (title: string): string => `Took ${title} out of My Week.`,
  schedule: "Schedule",
  scheduleLabel: (name: string): string => `Schedule ${name}: pick a date and an optional time`,
  /** The Schedule window (2026-12-06): its title says what is being scheduled; the date is required, the time is not. */
  scheduleTitle: { video: "Schedule video", routine: "Schedule routine", playlist: "Schedule playlist" } as Record<"video" | "routine" | "playlist", string>,
  scheduleConfirm: "Schedule",
  scheduleDateNeeded: "Pick a date.",
  /** A day in the Schedule picker: "Schedule for Sat, Dec 5". */
  scheduleOn: (day: string): string => `Schedule for ${day}`,
  scheduled: (name: string, weekday: string): string => `${name} is on ${weekday}. Open it to add it to Google Calendar.`,
  /** Scheduled where it already was: nothing new was added (QA L11). */
  alreadyOn: (name: string, weekday: string): string => `${name} is already on ${weekday}.`,
  /** Schedule on a long playlist asks first (QA L03): "Schedule all 27 videos (10 h 53 min)?" */
  longPlaylistAsk: (n: number, length: string): string => `Schedule all ${n} videos (${length})?`,
  scheduleAll: "Schedule all",
  pickVideos: "Pick videos",
  pickVideosLabel: (title: string): string => `Show the videos of ${title} to pick some`,
  /** "10 h 53 min", "45 min". */
  hoursMinutes: (h: number, m: number): string => (h > 0 ? `${h} h ${m} min` : `${m} min`),
  moved: (name: string, weekday: string): string => `${name} moved to ${weekday}.`,
  renameLabel: "Routine name (click to rename)",
  dragHint: "Drag onto a day",
  /** "on Tue, Sat" after a session's length; "" when on no day. */
  onDays: (days: string[]): string => (days.length ? `on ${days.join(", ")}` : "not on a day yet"),
  importButton: "Import from YouTube",
  importClose: "Close",
  importHeading: "Import from YouTube",
  importHint: "Paste a video or playlist link (or several video links, one per line) to preview it.",
  previewing: "Preview",
  retry: "Retry",
  cancel: "Cancel",
  /** A pasted video read alone: the preview's title. */
  oneVideoTitle: "Video from your link",
  onlyThisVideo: "The playlist couldn't be read, so here is just this video.",
  importPlaceholder: "youtube.com/watch?v=… or a playlist link",
  importRead: "Preview",
  reading: "Reading…",
  readingPlaylist: "Reading the playlist…",
  selectAll: "Select all",
  inMyWeek: "In Library",
  /** A video under a minute in a playlist: a Short or a trailer, not pickable. */
  tooShort: "Too short",
  /** The picker's two ways to add. */
  addToLibraryN: (n: number): string => (n === 0 ? "Pick videos to add" : `Add ${n} video${n === 1 ? "" : "s"} to Library`),
  addToTray: "Add to Library",
  addToTrayLabel: (n: number): string => `Add the ${n} picked video${n === 1 ? "" : "s"} to the Library, in no routine`,
  /** Several links pasted at once: the picker's title. */
  linksTitle: (n: number): string => `${n} video${n === 1 ? "" : "s"} from your links`,
  /** Under it, when some of the pasted text was not a video link. */
  skipped: (n: number): string => ` · ${n} line${n === 1 ? "" : "s"} skipped (not a video link)`,
  readingLinks: (n: number): string => `Reading ${n} videos…`,
  sessionMade: (name: string, n: number): string => `Made the routine “${name}” with ${n} video${n === 1 ? "" : "s"}.`,
  /** Under the playlist's title. */
  playlistCount: (n: number, truncated: boolean): string => `${n} video${n === 1 ? "" : "s"}${truncated ? " (the first ones only)" : ""}`,
  added: (n: number): string => (n === 1 ? "Added 1 video to the Library." : `Added ${n} videos to the Library.`),
  allInMyWeek: "Those videos are already in My Week.",
  addedOne: (title: string): string => `Added to the Library: ${title}`,
  alreadyOne: (title: string): string => `Already in My Week: ${title}`,
  /** A video from a mix or an unreadable playlist, added on its own. */
  addedOnlyThis: (title: string): string => `The playlist couldn't be read, so just this video was added to the Library: ${title}`,
  unscheduled: "Library",
  trayEmpty: "Nothing saved yet. Paste a YouTube link above, or use Save to Library on a YouTube video.",
  // Library filters and My versions (issue #97).
  filterAll: "All",
  filterPlaylists: "Playlists",
  filterVersions: "My versions",
  filtersLabel: "Show in the Library",
  playlistsEmpty: "No playlists yet. Import one with Import from YouTube.",
  versionsLoading: "Loading your saved versions…",
  versionsEmpty: "No saved versions yet. On YouTube, edit a video's moves on the FlowQ card and choose Save as preference.",
  youtubeVideo: "YouTube video",
  startOnYouTubeLabel: (title: string): string => `Start ${title} on YouTube with your saved version`,
  /** The overlay after "View in My Week": "Gentle Yoga is on Saturday." */
  viewed: (name: string, weekday: string): string => `${name} is on ${weekday}.`,
  splitLabel: "Resize the Library (arrow keys)",
  // The Library's playlists and "+ Add" on a day (issue #93).
  /** Under a playlist's title: "3 videos · 45:10". */
  playlistMeta: (n: number, length: string): string => `${n} video${n === 1 ? "" : "s"}${length ? ` · ${length}` : ""}`,
  showVideos: "Show videos",
  hideVideos: "Hide videos",
  showVideosLabel: (title: string): string => `Show the videos of ${title}`,
  useAll: "Use all",
  unpickAll: "Unpick all",
  useAllLabel: (title: string): string => `Pick every video of ${title}, in playlist order`,
  removePlaylistLabel: (title: string): string => `Remove the playlist ${title} from the Library`,
  removedPlaylist: (title: string): string => `Took the playlist ${title} out of My Week.`,
  addWorkout: "+ Add",
  addWorkoutLabel: (day: string): string => `Add a video or routine to ${day}`,
  addingTo: (day: string): string => `Add a video or routine to ${day}`,
  addingHint: "Tick videos in the order they should play, or Use all on a playlist. Or paste a YouTube link.",
  addingCancel: "Cancel",
  addingLinkPlaceholder: "Video or playlist link",
  addToDay: (day: string, n: number): string => `Add to ${day} (${n})`,
  reschedule: "Reschedule",
  rescheduleLabel: (name: string): string => `Reschedule ${name}: pick another day`,
  /** Under the Library heading while it has videos. */
  trayHint: "Schedule puts a video, playlist or routine on a day (or drag it there).",
  sessions: "Routines",
  // First visit, Set up, ads (polish after the full QA).
  setUp: "Edit moves on YouTube",
  setUpLabel: (title: string): string => `Set up ${title}: opens it on YouTube with its moves ready to edit`,
  setUpHint: "Opens the video on YouTube with FlowQ on and the moves open: edit them, then Save as preference",
  adsNote: "YouTube may play an ad before each video.",
  firstSteps: ["Import", "Plan your week", "Start"],
  firstStepsLabel: "Three steps",
  // Add to Google Calendar (issue #82).
  addToCalendar: "Add to calendar",
  /** Planning only (2026-12-05): the day, the time, and two ways out (calendar, phone). */
  changeDay: "Move to another day",
  setTime: "Set a time",
  changeTime: "Change time",
  saveTime: "Save",
  noTime: "No time",
  openOnPhone: "Open on phone",
  watchOnYouTube: "Watch on YouTube",
  phoneScan: "Scan with your phone's camera.",
  phoneQrLabel: (name: string): string => `QR code that opens ${name} on a phone`,
  phoneNotReady: "This video isn't split into moves yet. Open it on YouTube with FlowQ once, then it can open on your phone.",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  closePanel: "Close",
  /** Empty states (2026-12-05). */
  boardEmptyFirst: "Add your first video",
  boardEmptyWeek: "Nothing planned this week",
  scheduleAWorkout: "Schedule from Library",
  hideSidebar: "Hide sidebar",
  /** Arriving from the YouTube card after Save for later. */
  savedHere: "Saved to your Library",
  scheduledFor: (day: string): string => `Scheduled for ${day}`,
  /** The week bar's switch: the Library beside the calendar, or not (2026-12-06). */
  showLibrarySwitch: "Show Library",
  hideLibrarySwitch: "Hide Library",
  importShort: "Import",
  importPlaceholderShort: "YouTube video or playlist link",
  changeDateTime: "Change date or time",
  /** Takes one day off, in the details: on touch the card's ⋯ is hidden, so this is the way there (eval F9). */
  removeFromWeek: "Remove from My Week",
  dateLabel: "Date",
  timeLabel: "Time",
  allDay: "All day",
  /** The Add to calendar window (2026-12-05): which scheduled items first, then which calendar. */
  chooseCalendar: "Choose calendar",
  calSelected: (n: number): string => `${n} selected`,
  calPickOne: "Tick at least one.",
  calLaterNote: "Changes you make later in FlowQ won't update these events.",
  calApps: { google: "Google Calendar", apple: "Apple Calendar", outlook: "Outlook" } as Record<string, string>,
  calOpenNote: (app: string): string => `Opens ${app} with the event filled in`,
  calFileNote: "Downloads one calendar file to add",
  calOpenedTitle: (app: string): string => `${app} is open`,
  calOpenedNext: {
    google: "Check the details, then click Save in Google Calendar.",
    apple: "",
    outlook: "Check the details, then click Save in Outlook.",
  } as Record<string, string>,
  calFileTitle: "Calendar file downloaded",
  calFileNext: {
    google: "In Google Calendar on a computer: Settings → Import & export → choose the FlowQ file → Import.",
    apple: "Open the FlowQ file: Calendar asks which calendar to add it to.",
    outlook: "In Outlook on the web: Calendar → Add calendar → Upload from file → choose the FlowQ file.",
  } as Record<string, string>,
  calDone: "Done",
  addToCalendarLabel: (name: string, weekday: string): string => `Add ${name} on ${weekday} to Google Calendar (opens a new tab)`,
  addToCalendarHint: "Opens Google Calendar with the event filled in; you save it there",
  /** An item with no start time: Add to Google Calendar asks for one first, in place. */
  calendarWhen: "What time?",
  calendarTimeLabel: (name: string): string => `Start time of ${name} for the calendar event`,
  calendarOpen: "Open in Google Calendar",
  calendarAllDay: "All day",
  calendarAllDayLabel: "Make it an all-day event, with no time",
  /** A video's or routine's details: its coming days, each with Add to Google Calendar (the only place for it, 2026-12-05). */
  scheduledHeading: "Scheduled",
  noTimeSet: "no time set",
  moreLater: (n: number): string => `+ ${n} more later`,
  moreBetween: (n: number): string => `+ ${n} more`,
  /** Details of an item with no coming day: where Google Calendar went. */
  calendarWhere: "Google Calendar: click the card, then Scheduled",
  noComingDay: "Not on a coming day. Schedule it to add it to Google Calendar.",
  // The open session (step 3) and Start (step 4), issue #80.
  start: "Start",
  /** A day card's Start: plain about where it goes. */
  startOnYouTube: "Start on YouTube",
  startSession: "Start on YouTube",
  startSessionLabel: (name: string): string => `Start ${name}: opens its first video on YouTube with FlowQ on`,
  closeEditor: "Close",
  editorHint: "Drag to change the order (or Alt+↑ / Alt+↓).",
  orderLabel: (name: string): string => `Videos of ${name}, in play order`,
  moves: "Moves",
  movesLabel: (title: string): string => `Show the moves of ${title}`,
  reorderHint: "Alt+↑ / Alt+↓ moves this video",
  notSetUp: "Not set up yet: open it on YouTube to make your version.",
  openOnYouTube: "Open on YouTube",
  openOnYouTubeLabel: (title: string): string => `Open ${title} on YouTube to edit its moves`,
  copyTag: "copy",
  speedTag: (speed: number): string => `${Math.round(speed * 100) / 100}×`,
  removeFromSession: "Remove from routine",
  removeFromSessionLabel: (title: string): string => `Take ${title} out of this routine`,
  removedFromSession: (title: string): string => `Took ${title} out of the routine.`,
  addVideo: "+ Add a video",
  addFromTray: "From the Library",
  addFromTrayNone: "The Library is empty.",
  addFromLink: "Or paste a YouTube link",
  addLinkPlaceholder: "youtube.com/watch?v=…",
  add: "Add",
  oneVideoOnly: "Paste one video link here.",
  addedToSession: (title: string): string => `Added ${title} to the routine.`,
  sessionEmptyVideos: "No videos in this routine yet.",
  /** Ticks in the Library: pick loose videos and make a session of them. */
  pickForSession: (title: string): string => `Pick ${title} for a new routine`,
  /** A playlist's tick: all its videos, in playlist order. */
  pickPlaylist: (title: string): string => `Pick every video of ${title}, in playlist order`,
  trayPicked: (n: number): string => `${n} selected`,
  makeSession: "Create routine",
  clearPicks: "Clear",
  sessionsEmpty: "No routines yet. Choose Create routine to put 2 or more videos together in the order they play.",
  /** "3 videos · 1:05:12 · on Tue, Sat". A length counted partly from unknown videos says "at least". */
  sessionMeta: (n: number, length: string, days: string): string => `${n} video${n === 1 ? "" : "s"}${length ? ` · ${length}` : ""} · ${days}`,
  atLeast: (length: string): string => `at least ${length}`,
  deleteSession: "Delete routine",
  deleteSessionLabel: (name: string): string => `Delete the routine ${name}; its videos stay in the Library`,
  myVersion: "My version",
  myVersionLabel: "You have saved changes to this video's moves",
  // "My version ›" as its own pill (2026-12-06, Rachel's reference): on the day card and in the details, where it
  // opens a short list of what the version changes.
  myVersionPill: "My version",
  /** The day card's pill, for screen readers. */
  myVersionPillLabel: (title: string): string => `My version of ${title}: see what changed`,
  /** The details' pill and chevron, for screen readers. */
  versionToggleLabel: (open: boolean): string => (open ? "Hide what My version changed" : "Show what My version changed"),
  /** What changed, in short parts: the one-video summary joins them with " · ", a routine's "Saved edits" lists them. */
  summarySkippedOne: (name: string): string => `${name} skipped`,
  summarySkipped: (n: number): string => `${n} moves skipped`,
  summaryRepeated: (n: number): string => `${n} ${n === 1 ? "move" : "moves"} repeated`,
  summarySlowed: (n: number): string => `${n} ${n === 1 ? "move" : "moves"} slowed down`,
  summarySpedUp: (n: number): string => `${n} ${n === 1 ? "move" : "moves"} sped up`,
  summaryReordered: "Order changed",
  /** A routine's video card: the heading of its open change list. */
  savedEdits: "Saved edits",
  /** The routine's details (2026-12-06, Rachel's second reference). */
  videoOrder: "Video order",
  addRoutineToCalendar: "Add this routine to calendar",
  dayMenuLabel: (name: string, day: string): string => `More for ${name} on ${day}`,
  /** The list, one plain line per change. */
  changeSkipped: (name: string): string => `Skipped: ${name}`,
  changeRepeat: (name: string, times: number): string => `${name} ×${times}`,
  changeSpeed: (name: string, speed: number): string => `${name} at ${Number(speed.toFixed(2))}×`,
  changeOrder: "Order changed",
  /** A saved version that names no change the list can show. */
  changeNone: "Plays as the original video",
  /** Opens the video on YouTube with its moves ready to change. */
  editOnYouTube: "Edit on YouTube",
  editOnYouTubeLabel: (title: string): string => `Edit the moves of ${title} on YouTube`,
  remove: "Remove",
  removeLabel: (title: string): string => `Remove ${title} from the Library`,
  openVideo: (title: string): string => `Open ${title} on YouTube`,

  // Round 2 (docs/design/my-week-round-2.md): one clear "Add to <day>", the chip over a new card, Library rows.
  addToDayTitle: (weekday: string): string => `Add to ${weekday}`,
  /** The one button while adding: "Add to Sunday", "Add 2 to Sunday". */
  addToDayName: (weekday: string, n: number): string => (n > 1 ? `Add ${n} to ${weekday}` : `Add to ${weekday}`),
  addFromLabel: "Add from",
  fromLibrary: "From Library",
  pasteLink: "Paste a YouTube link",
  /** Beside the pasted link: reads it, saves it to the Library and ticks it (then Add to <day> puts it on the day). */
  findLink: "Find",
  /** The panel beside the calendar: the same entry as the full Library's Create routine (2026-12-06). */
  selectVideos: "Create routine",
  selectVideosTitle: "Create routine",
  // The full-page Library (2026-12-05 redesign): a quiet "Create routine" beside Import opens select mode, where
  // ticks become play-order numbers and the bottom bar says "2 videos selected · Continue".
  createRoutine: "Create routine",
  createRoutineLabel: "Create a routine: choose 2 or more videos to play in order",
  selectHint: "Choose 2 or more videos to play in order.",
  videosSelected: (n: number): string => `${n} video${n === 1 ? "" : "s"} selected`,
  continueToRoutine: "Continue",
  scheduledChip: (weekday: string): string => `✓ Scheduled for ${weekday}`,
  alreadyChip: (weekday: string): string => `Already on ${weekday}`,
  movedChip: (weekday: string): string => `✓ Moved to ${weekday}`,
  filterRoutines: "Routines",
  routinesEmpty: "No routines yet. Choose Create routine to put 2 or more videos together in the order they play.",
  routineTag: "Routine",
  /** Under a routine row's name: "2 videos · 25 min" (the row reads "Morning Strength · 2 videos · 25 min"). */
  routineMeta: (n: number, length: string): string => `${n} video${n === 1 ? "" : "s"}${length ? ` · ${length}` : ""}`,
  pickRoutine: (name: string): string => `Pick the routine ${name}`,
  createRoutineTitle: "Create routine",
  routineNameLabel: "Routine name",
  back: "Back",
  /** The page's two views (header tabs) and the panel beside the calendar. */
  navWeek: "My Week",
  navLibrary: "Library",
  /** Details pane: opens the video on YouTube with its moves ready to change. */
  customizeMoves: "Customize moves",
  /** A card's length in whole minutes: "30 min". */
  minutes: (n: number): string => `${n} min`,
  weekLabel: "Week",
  editorLabel: "Details",
} as const;

/** The page's layout settings (issue #97). Widths in CSS pixels. */
export const weekPageSettings = {
  /** Most coming days listed under "Scheduled" in an item's details. */
  maxScheduledRows: 4,
  /** A second press on the same button within this many ms is the same press (a double click or tap; eval F3). */
  doubleClickMs: 400,
  /** A button that opens a YouTube tab (Start, Set up) ignores another press this soon: one tab, not two. */
  tabOpenGuardMs: 1500,
  /** A menu or dialog just opened under the pointer ignores pointer clicks for this long (the rest of that press). */
  settleMs: 400,
  /** "Scheduled for …" shows on arrival only when the card scheduled that entry this recently (eval F11). */
  justScheduledMs: 10 * 60 * 1000,
  /** The phone play page (built by scripts/build-web.mjs, hosted on Vercel); the calendar event's phone link. */
  phonePlayUrl: "https://fitq.app/play/",
  /** The Library's width the first time. */
  libraryWidth: 380,
  /** Narrowest Library: its rows and Import stay usable, with the pane's even inner padding (2026-12-06). */
  minLibraryWidth: 320,
  /** Widest Library beside the calendar (2026-12-06): wider only spreads the details thin. For more Library room,
   *  fold the calendar (full Library). */
  maxLibraryWidth: 720,
  /** Narrowest calendar the divider allows: all seven days, 120 px each plus the board's border (2026-12-06, Rachel:
   *  at narrower days the card text spilled; 2026-12-04: a card cut in half or a hidden weekend is worse than a
   *  divider that stops). A narrow window can still squeeze the days to 96 px (the board's own minimum). */
  minCalendarWidth: 7 * 120 + 2,
  /** One arrow-key press on the divider. */
  splitStep: 24,
  /** This browser remembers the Library's share of the row (0..1; an older save in px still reads) and whether it is open. */
  widthKey: "unrush.libraryWidth",
  openKey: "unrush.libraryOpen",
  /** This browser remembers whether the calendar is open (issue 116). */
  calendarOpenKey: "unrush.calendarOpen",
  /** Narrower than this (CSS px), the calendar and the Library show one at a time (My Week / Library switch): seven
   *  96 px days, the divider and a 300 px Library, with the page's margins, need about 1060. */
  onePaneBelow: 1060,
  /** A divider dropped this close (px) to the row's left edge folds the calendar; to its right edge, the Library. */
  splitSnap: 120,
  /** A playlist longer than this (seconds) asks before Schedule puts all of it on one day (QA L03). */
  longPlaylistSeconds: 90 * 60,
  /** How long a just-added item stays lit (ms); matches the mw-fresh fade in week.html. */
  freshMs: 2400,
  /** How long a Library row reached from YouTube stays lit (matches its 4.5 s animation). */
  locatedMs: 4500,
  /** How long the "View in My Week" overlay stays (ms). */
  viewedToastMs: 4000,
} as const;
