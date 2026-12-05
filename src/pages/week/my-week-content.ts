// All words of My Week on the home page (public/home.html, the "my-week" section). Labels say exactly what happens.

export const weekPageText = {
  title: "My Week",
  /** Under the title. */
  lead: "Bring in videos, put whole videos in a workout, and drag workouts onto days.",
  // The week strip and the selected day (step 2, issue #74).
  prevWeek: "Previous week",
  nextWeek: "Next week",
  thisWeek: "This week",
  /** "30 Nov – 6 Dec". */
  weekRange: (first: string, last: string): string => `${first} – ${last}`,
  today: "Today",
  /** A day button's label for screen readers: "Tuesday 1 December, 2 sessions, selected". */
  dayLabel: (long: string, n: number, today: boolean): string =>
    `${long}${today ? ", today" : ""}, ${n === 0 ? "nothing planned" : `${n} workout${n === 1 ? "" : "s"}`}`,
  goal: "Goal",
  /** An empty day's quiet invitation, and the label for changing a goal. */
  addGoal: "+ Add a goal",
  goalEditLabel: (goal: string, day: string): string => `Goal for ${day}: ${goal}. Click to change`,
  /** Under a stack of covers: "3 videos". */
  videoCount: (n: number): string => `${n} videos`,
  cardMenuLabel: (name: string): string => `More for ${name}`,
  openSession: "Open workout",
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
  dayEmpty: (weekday: string): string => `Nothing on ${weekday} yet. Drag a workout or a video here, or use Schedule… on it.`,
  /** The day card ⋯ time row. Not "Start": the card already has Start on YouTube (QA L13). */
  startTime: "Time",
  startTimeLabel: (name: string): string => `Start time for ${name}`,
  move: "Move…",
  moveLabel: (name: string): string => `Move ${name} to another day`,
  removeFromDay: "Remove from day",
  /** A calendar card's ⋯ (issue 118): takes off only that day's entry; the video or workout stays in the Library. */
  removeFromCalendar: "Remove from calendar",
  moreActions: "More",
  openDetailsLabel: (name: string): string => `${name}: open details`,
  /** Create workout's preview (issue 118): nothing is saved until Save workout or Schedule workout. */
  draftTitle: "New workout",
  draftNameLabel: "Name",
  draftLine: "Videos play in this order. After each video, tap Next video to continue.",
  draftMoveLabel: (title: string): string => `Move ${title}: arrow up or down`,
  saveWorkout: "Save workout",
  scheduleWorkout: "Schedule workout",
  scheduleWorkoutLabel: "Schedule workout: pick a day",
  removeFromDayLabel: (name: string, weekday: string): string => `Take ${name} off ${weekday}; the workout stays saved`,
  removedFrom: (name: string, weekday: string): string => `${name} taken off ${weekday}.`,
  undo: "Undo",
  deletedSession: (name: string): string => `Deleted the workout ${name}.`,
  removedVideo: (title: string): string => `Took ${title} out of My Week.`,
  schedule: "Schedule",
  scheduleLabel: (name: string): string => `Put ${name} on a day`,
  scheduleTitle: "Put it on",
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
  renameLabel: "Workout name (click to rename)",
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
  addToTrayLabel: (n: number): string => `Add the ${n} picked video${n === 1 ? "" : "s"} to the Library, in no workout`,
  /** Several links pasted at once: the picker's title. */
  linksTitle: (n: number): string => `${n} video${n === 1 ? "" : "s"} from your links`,
  /** Under it, when some of the pasted text was not a video link. */
  skipped: (n: number): string => ` · ${n} line${n === 1 ? "" : "s"} skipped (not a video link)`,
  readingLinks: (n: number): string => `Reading ${n} videos…`,
  sessionMade: (name: string, n: number): string => `Made the workout “${name}” with ${n} video${n === 1 ? "" : "s"}.`,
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
  versionsEmpty: "No saved versions yet. On YouTube, edit a video's moves on the FitQ card and choose Save as preference.",
  youtubeVideo: "YouTube video",
  startOnYouTubeLabel: (title: string): string => `Start ${title} on YouTube with your saved version`,
  /** The overlay after "View in My Week": "Gentle Yoga is on Saturday." */
  viewed: (name: string, weekday: string): string => `${name} is on ${weekday}.`,
  splitLabel: "Resize the Library (arrow keys)",
  // The Library's playlists and "+ Add workout" on a day (issue #93).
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
  addWorkout: "+ Add workout",
  addWorkoutLabel: (day: string): string => `Add a workout to ${day}`,
  addingTo: (day: string): string => `Add a workout to ${day}`,
  addingHint: "Tick videos in the order they should play, or Use all on a playlist. Or paste a YouTube link.",
  addingCancel: "Cancel",
  addingLinkPlaceholder: "Video or playlist link",
  addToDay: (day: string, n: number): string => `Add to ${day} (${n})`,
  reschedule: "Reschedule",
  rescheduleLabel: (name: string): string => `Reschedule ${name}: pick another day`,
  /** Under the Library heading while it has videos. */
  trayHint: "Schedule puts a video, playlist or workout on a day (or drag it there).",
  sessions: "Workouts",
  // First visit, Set up, ads (polish after the full QA).
  setUp: "Edit moves on YouTube",
  /** Card ⋯: the workout's phone link, to open and practise on the phone now (Rachel, 2026-12-05). */
  copyWorkoutLink: "Copy workout link",
  workoutLinkCopied: "Link copied. Send it to your phone to start this workout.",
  /** The details' "Open on phone" panel (2026-12-05): a QR code of the same workout link. */
  openOnPhone: "Open on phone",
  phoneScan: "Scan with your phone's camera to open this workout.",
  phoneQrLabel: (name: string): string => `QR code that opens ${name} on a phone`,
  phoneNone: "This workout can't open on a phone yet: its video isn't split into moves.",
  phoneSomeMissing: (titles: string): string => `Not in this link yet, because it isn't split into moves: ${titles}.`,
  phoneLeftOut: (titles: string): string => `Left out to keep the link short enough: ${titles}.`,
  phoneSetUp: "Set up this video on YouTube",
  phoneCopyFailed: "Couldn't copy. Select the link below and copy it.",
  phoneLinkLabel: "Workout link",
  closePanel: "Close",
  setUpLabel: (title: string): string => `Set up ${title}: opens it on YouTube with its moves ready to edit`,
  setUpHint: "Opens the video on YouTube with FitQ on and the moves open: edit them, then Save as preference",
  adsNote: "YouTube may play an ad before each video.",
  firstSteps: ["Import", "Plan your week", "Start"],
  firstStepsLabel: "Three steps",
  // Add to Google Calendar (issue #82).
  addToCalendar: "Add to Google Calendar",
  /** The week bar's button (2026-12-05): the subscribed FitQ calendar, or the shown week as a file. */
  /**
   * The week bar's one calendar entry and its panel (2026-12-05, Rachel's reference): two choices with what to expect,
   * then one screen per step. The subscription address is only shown under "Set up manually": it is for calendar
   * apps, never a link to open (the link to open on a phone is Open on phone's).
   */
  weekIcs: "Add to calendar",
  feedMenuLabel: "Add your workouts to a calendar",
  feedBack: "Back",
  feedChooseTitle: "Add to calendar",
  feedWeekOption: "This week only",
  feedWeekOptionNote: (range: string): string => `Download ${range} as a calendar file. Later changes in FitQ won't update this copy.`,
  feedWeekOptionNone: "No workouts left in this week to add.",
  feedSyncOption: "Keep my calendar in sync",
  feedSyncOptionNote: "Set up once. Future workouts and schedule changes appear as your calendar refreshes.",
  feedManage: "Manage calendar sync",
  feedWeekTitle: "Add this week to calendar",
  feedWorkouts: (n: number): string => `${n} ${n === 1 ? "workout" : "workouts"}`,
  feedWeekRow: (day: string, time: string, name: string): string => `${day} · ${time} · ${name}`,
  feedWeekFile: "Download this week (.ics)",
  feedHowImport: "How to import",
  feedImportTitle: "Import into your calendar",
  feedImportNote: "Import the downloaded file in your calendar app.",
  feedImportSteps: {
    google: ["On a computer, open Google Calendar.", "Settings (gear) → Import & export → Select file from your computer.", "Pick the FitQ file, then Import."],
    apple: ["On a Mac, double-click the FitQ file (or Calendar → File → Import).", "Choose a calendar, then OK."],
    outlook: ["In Outlook on the web: Calendar → Add calendar → Upload from file.", "Pick the FitQ file, choose a calendar, then Import."],
  } as Record<string, string[]>,
  feedConnectTitle: "Connect calendar",
  feedConnectNote: "Set up once to see future FitQ workouts in your calendar.",
  feedApps: { google: "Google Calendar", apple: "Apple Calendar", outlook: "Outlook" } as Record<string, string>,
  /** Each app's hand-off: one button, one line on what to click there, and manual steps behind "Set up manually". */
  feedConnect: {
    google: {
      title: "Connect Google Calendar",
      open: "Open Google Calendar",
      finish: "In Google Calendar, click Add to finish.",
      manual: ["On a computer, in Google Calendar: + next to Other calendars → From URL.", "Paste the subscription link, then Add calendar."],
    },
    apple: {
      title: "Connect Apple Calendar",
      open: "Open Apple Calendar",
      finish: "On this Mac, Calendar asks to subscribe: click Subscribe. Choose iCloud so your iPhone gets it too.",
      manual: [
        "On a Mac: Calendar → File → New Calendar Subscription, paste the link, Subscribe.",
        "On an iPhone: Settings → Calendar → Calendar Accounts → Add Account → Other → Add Subscribed Calendar, paste the link, Save.",
      ],
    },
    outlook: {
      title: "Connect Outlook",
      open: "Open Outlook",
      finish: "In Outlook, click Import to finish.",
      manual: ["In Outlook on the web: Calendar → Add calendar → Subscribe from web.", "Paste the subscription link, name it FitQ, then Import."],
    },
  } as Record<string, { title: string; open: string; finish: string; manual: string[] }>,
  feedManual: "Set up manually",
  feedCopy: "Copy subscription link",
  feedCopyNote: "This link is for your calendar app to read, not to open.",
  feedCopied: "Subscription link copied. Paste it where the steps say. Calendar sync is on.",
  /** Copy subscription link with the clipboard blocked: the link shows in a field to select (messy eval M08). */
  feedCopyFailed: "Couldn't copy. Select the link and copy it.",
  feedLinkLabel: "Subscription link",
  /** Said wherever turning sync on happens (Open <app>, Copy subscription link): it is never turned on silently. */
  feedSyncOn: "Calendar sync is on.",
  feedCheckTitle: "Check your calendar",
  feedCheck: (name: string, weekday: string): string => `Look for ${name} on ${weekday}.`,
  feedCheckNone: "Your next FitQ workout will show there once you schedule one.",
  feedDelay: "Your calendar may take a little time to show FitQ workouts.",
  feedDone: "Done",
  feedManageTitle: "Manage calendar sync",
  feedSetupAgain: "View setup instructions",
  /** Only what FitQ can know: the site saw a calendar app fetch the address. */
  feedFetched: (app: string, when: string): string => `${app} fetched the FitQ calendar address at ${when}.`,
  feedStop: "Turn off calendar sync",
  feedStopConfirm:
    "Stop updates to all subscribed calendars?\n\nFitQ will stop updating your calendar. To remove existing FitQ events, remove the subscribed FitQ calendar in your calendar app.",
  feedFailed: "Could not reach FitQ's calendar right now. Try again in a moment.",
  feedStopped: "Calendar sync is off. To clear its events, remove the FitQ calendar in your calendar app.",
  allDay: "All day",
  /** Details: the day and time, and the one place to change them. */
  changeDateTime: "Change date or time",
  /** Takes one day off in the details: on touch the card's ⋯ is hidden, so this is the way there (messy eval M03). */
  removeFromWeek: "Remove from My Week",
  scheduleDialogTitle: "Schedule workout",
  scheduleDate: "Date",
  scheduleTime: "Time",
  scheduleSave: "Save",
  savedTime: (name: string, when: string): string => `${name}: ${when}`,
  weekIcsHint: "Downloads one calendar file with this week's coming workouts. Apple Calendar adds them when you open it; Google Calendar: Settings → Import & export.",
  weekIcsNone: "No workouts left this week to add.",
  weekIcsDone: (n: number): string =>
    `Downloaded ${n} ${n === 1 ? "workout" : "workouts"} as a calendar file. Open it to add them (Google Calendar: Settings → Import & export).`,
  addToCalendarLabel: (name: string, weekday: string): string => `Add ${name} on ${weekday} to Google Calendar (opens a new tab)`,
  addToCalendarHint: "Opens Google Calendar with the event filled in; you save it there",
  /** A workout with no start time: Add to Google Calendar asks for one first, in place. */
  calendarWhen: "What time?",
  calendarTimeLabel: (name: string): string => `Start time of ${name} for the calendar event`,
  calendarOpen: "Open in Google Calendar",
  calendarAllDay: "All day",
  calendarAllDayLabel: "Make it an all-day event, with no time",
  /** A workout's details: its coming days, each with Add to Google Calendar (the only place for it, 2026-12-05). */
  scheduledHeading: "Scheduled",
  noTimeSet: "no time set",
  moreLater: (n: number): string => `+ ${n} more later`,
  moreBetween: (n: number): string => `+ ${n} more`,
  /** The card ⋯ menu's signpost, and the details of a workout with no coming day: where calendars went. Both still
   *  sent people to a per-day Google Calendar button after it moved to the week bar (messy eval M10, M12). */
  calendarWhere: "Calendar: Add to calendar, at the top of the week",
  noComingDay: "Not on a coming day. Schedule it, then use Add to calendar at the top of the week.",
  // The open session (step 3) and Start (step 4), issue #80.
  start: "Start",
  /** A day card's Start: plain about where it goes. */
  startOnYouTube: "Start on YouTube",
  startSession: "Start on YouTube",
  startSessionLabel: (name: string): string => `Start ${name}: opens its first video on YouTube with FitQ on`,
  closeEditor: "Close",
  editorHint: "Drag to change the order (or Alt+↑ / Alt+↓). Edit a video's moves on YouTube; here they are only shown.",
  orderLabel: (name: string): string => `Videos of ${name}, in play order`,
  moves: "Moves",
  movesLabel: (title: string): string => `Show the moves of ${title}`,
  reorderHint: "Alt+↑ / Alt+↓ moves this video",
  practiseVersion: (length: string): string => `Practise ${length} (my version)`,
  practiseFull: (length: string): string => `${length} (whole video)`,
  notSetUp: "Not set up yet: open it on YouTube to make your version.",
  openOnYouTube: "Open on YouTube",
  openOnYouTubeLabel: (title: string): string => `Open ${title} on YouTube to edit its moves`,
  copyTag: "copy",
  speedTag: (speed: number): string => `${Math.round(speed * 100) / 100}×`,
  removeFromSession: "Remove from workout",
  removeFromSessionLabel: (title: string): string => `Take ${title} out of this workout`,
  removedFromSession: (title: string): string => `Took ${title} out of the workout.`,
  addVideo: "+ Add a video",
  addFromTray: "From the Library",
  addFromTrayNone: "The Library is empty.",
  addFromLink: "Or paste a YouTube link",
  addLinkPlaceholder: "youtube.com/watch?v=…",
  add: "Add",
  oneVideoOnly: "Paste one video link here.",
  addedToSession: (title: string): string => `Added ${title} to the workout.`,
  sessionEmptyVideos: "No videos in this workout yet.",
  /** Ticks in the Library: pick loose videos and make a session of them. */
  pickForSession: (title: string): string => `Pick ${title} for a new workout`,
  /** A playlist's tick: all its videos, in playlist order. */
  pickPlaylist: (title: string): string => `Pick every video of ${title}, in playlist order`,
  trayPicked: (n: number): string => `${n} selected`,
  makeSession: "Create workout",
  clearPicks: "Clear",
  sessionsEmpty: "No workouts yet. To group videos, tick them in the Library and choose “Create workout”, or import a playlist and choose “Add as a new workout”.",
  /** "3 videos · 1:05:12 · on Tue, Sat". A length counted partly from unknown videos says "at least". */
  sessionMeta: (n: number, length: string, days: string): string => `${n} video${n === 1 ? "" : "s"}${length ? ` · ${length}` : ""} · ${days}`,
  atLeast: (length: string): string => `at least ${length}`,
  deleteSession: "Delete workout",
  deleteSessionLabel: (name: string): string => `Delete the workout ${name}; its videos stay in the Library`,
  myVersion: "My version",
  myVersionLabel: "You have saved changes to this video's moves",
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
  selectVideos: "Select videos",
  selectVideosTitle: "Select videos",
  // The full-page Library (2026-12-05 redesign): a quiet "Create workout" beside Import opens select mode, where
  // ticks become play-order numbers and the bottom bar says "2 videos selected · Continue".
  createWorkout: "Create workout",
  createWorkoutLabel: "Create a workout: choose videos to play in order",
  selectHint: "Choose 2 or more videos to play in order.",
  videosSelected: (n: number): string => `${n} video${n === 1 ? "" : "s"} selected`,
  continueToWorkout: "Continue",
  scheduledChip: (weekday: string): string => `✓ Scheduled for ${weekday}`,
  alreadyChip: (weekday: string): string => `Already on ${weekday}`,
  movedChip: (weekday: string): string => `✓ Moved to ${weekday}`,
  filterWorkouts: "Workouts",
  workoutsEmpty: "No workouts yet. Choose Create workout to put videos together in the order they play.",
  workoutTag: "Workout",
  /** Under a workout row's name: "3 videos · 25:00". */
  workoutMeta: (n: number, length: string): string => `${n} video${n === 1 ? "" : "s"}${length ? ` · ${length}` : ""}`,
  pickWorkout: (name: string): string => `Pick the workout ${name}`,
  createWorkoutTitle: "Create workout",
  workoutNameLabel: "Workout name",
  back: "Back",
  /** The page's two views (header tabs) and the panel beside the calendar. */
  navWeek: "My Week",
  navLibrary: "Library",
  /** Details pane: opens the video on YouTube with its moves ready to change. */
  customizeMoves: "Customize moves",
  /** A card's length in whole minutes: "30 min". */
  minutes: (n: number): string => `${n} min`,
  weekLabel: "Week",
  editorLabel: "Workout",
} as const;

/** The page's layout settings (issue #97). Widths in CSS pixels. */
export const weekPageSettings = {
  /** Most coming days listed under "Scheduled" in a workout's details. */
  maxScheduledRows: 4,
  /** Start on YouTube (details or the card's ▶) again within this many ms is ignored: a double or triple click opened
   *  one YouTube tab per click (messy eval M01, 2026-12-05). */
  repeatClickGuardMs: 1500,
  /** How long the "Downloaded N workouts" line stays (it says where to import). */
  weekIcsToastMs: 9000,
  /** The subscribed FitQ calendar covers this many days back and ahead of today. */
  feedDaysBack: 7,
  feedDaysAhead: 56,
  /** The time for workouts with none, until changed in the calendar menu (2026-12-05). */
  feedDefaultTime: "08:00",
  /** How often My Week asks whether a calendar app has fetched the feed yet, while it waits and the page is shown. */
  feedStatusPollMs: 20000,
  /** The phone play page (built by scripts/build-web.mjs, hosted on Vercel); the calendar event's phone link. */
  phonePlayUrl: "https://unrush-play.vercel.app/play/",
  /** The Library's width the first time. */
  libraryWidth: 380,
  /** Narrowest Library: its rows and Import stay usable. */
  minLibraryWidth: 300,
  /** Narrowest calendar beside the Library: all seven days, 96 px each (Rachel 2026-12-04: a card cut in half or a
   *  hidden weekend is worse than a divider that stops). For more Library room, fold the calendar (full Library). */
  minCalendarWidth: 7 * 96,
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
  /** How long the "View in My Week" overlay stays (ms). */
  viewedToastMs: 4000,
} as const;
