// Text and settings for splitting a video into moves, kept as data so tuning does not touch logic.

export const movesSettings = {
  /** A move shorter than this is merged into a neighbour: too short to follow along with. */
  minMoveSeconds: 15,
  /** Creators' chapters are used only when there are at least this many. */
  minChapters: 3,
  /**
   * Rough guess: two starts closer together than this count as one move. 20 s, because one stretch or one HIIT
   * interval is often 20 to 45 s (it was 30 s, which glued neighbours together).
   */
  heuristicMinMoveSeconds: 20,
  /** Rough guess: the opening part (often the welcome) is kept when it is at least this long. */
  openingMinSeconds: 15,
  /**
   * Rough guess: a part at 0:00 that names no move ("Flow", "开始") and ends before the first named move is the
   * opening, tagged Intro, when it is at most this long (eval mode B, 2026-12-03). Longer, it stays a move: a long
   * stretch nobody named may well be exercise.
   */
  openingTalkMaxSeconds: 120,
  /**
   * Chapters: a first chapter at 0:00 whose title names no move ("Bumper", or the video's own title as a title
   * card) is the opening when it is shorter than this. With a talk word ("Workout Structure", "Overview") the
   * longer `openingTalkMaxSeconds` applies.
   */
  openingChapterMaxSeconds: 60,
  /**
   * Rough guess: an opening part that greets ("welcome", "hi everyone") is called "Welcome" unless it goes
   * into a pose at least this firmly (see `PoseMention.weight`).
   */
  welcomeUnlessPoseWeight: 3,
  /** Rough guess: the closing goodbye becomes its own part only inside this last share of the video. */
  closingShare: 0.2,
  /**
   * Rough guess: a cut is moved back to the start of the sentence that leads into the move ("Then step the right
   * foot back…" before the line that names the lunge), when that line starts at most this long before.
   */
  leadInMaxSeconds: 10,
  /** Rough guess: a caption line is taken to last at most this long when placing a cue inside it. */
  maxLineSeconds: 12,
  /** Rough guess: a part that starts on a cue with no pose is named after the first pose said this soon after it. */
  nameWindowSeconds: 15,
  /** Rough guess: a part named from the teacher's own words keeps at most this many of them. */
  instructionNameWords: 6,
  /**
   * Rough guess: never far more parts than one per this many seconds on average (stretch and HIIT moves are
   * short, so this is much lower than the AI's 60 s; it is only a guard against a runaway list).
   */
  heuristicShortestAverageSeconds: 25,
  /** Chapters: a chapter longer than this is cut again inside, using the captions (2 minutes). */
  splitChapterSeconds: 120,
  /**
   * Rough guess: a list is good enough to show only when at least this many of its parts are named after a real
   * pose or exercise, and at least one per this many minutes of video. A film or a podcast names almost none, and
   * then no list is shown at all rather than a list of "Flow".
   */
  minPoseParts: 2,
  minutesPerPosePart: 6,
  /** Rough guess: videos longer than this are not cut (a 3-hour stream is not a follow-along class). */
  maxVideoSeconds: 3 * 60 * 60,
};

/** How each video's cut is remembered (cache.ts). */
export const cacheSettings = {
  /** One chrome.storage.local entry per video: this prefix plus the video id. */
  keyPrefix: "ownPace.cut.",
  /** Bump when the stored shape changes; entries in another format are ignored and cut again. */
  format: 1,
  /**
   * Bump when the cut itself gets better. A remembered cut from an older method is cut again on the next visit,
   * unless the user has saved changes to that video (their changes are matched against those moves) or the AI
   * made it. 2 = cuts inside long chapters, cuts on announcements, names from the first pose (2026-12-03).
   * 3 = the AI cut is made by Gemini watching the video (gemini-cut.ts); with a Gemini key saved, an AI cut from
   * before that is made again too (2026-12-03).
   * 4 = a break in which the teacher explains the next exercise starts that exercise's part (Gemini cut;
   * Rachel, 2026-12-03). Unedited videos are cut again; a video with saved changes keeps its version.
   */
  method: 4,
  /** A better cut that waits for the user's yes, because they have saved changes: this prefix plus the video id. */
  pendingPrefix: "ownPace.cutNew.",
};

/** Timing for showing moves step by step (moves.ts). */
export const cutSettings = {
  /** Same opt-in trace switch as the captions feature: localStorage "unrush.debug" = "1". */
  debugKey: "unrush.debug",
  /**
   * When the captions arrive before the chapters, wait at most this long for the chapters before showing the
   * caption-based moves, so the list is not swapped a moment after it appears. The chapters came 0.3 to 0.5 s
   * after the captions in every test on 2026-12-02 (1 s on a throttled connection).
   */
  chapterGraceMs: 800,
};

/**
 * Target number of moves for the AI, from the video length (see move-count.ts).
 * A single move is roughly 30 to 90 seconds, but the intro and the final rest are one move each and
 * often longer, so the AVERAGE move is taken as 60 to 100 seconds: a 20-minute class aims at 12 to 20 moves.
 */
export const moveCountSettings = {
  /** Fewer moves than this is never asked for: an intro and a final rest at least. */
  fewestMoves: 2,
  /** Average move length when moves are long; gives the fewest moves to aim for. */
  longAverageMoveSeconds: 100,
  /** Average move length when moves are short; gives the most moves to aim for (more are merged away). */
  shortAverageMoveSeconds: 60,
  /**
   * A reply is merged down only when it has MORE than this many times the top of the range: clear
   * over-splitting. Between the top and this, the reply is kept, so real short moves are not lost.
   */
  overSplitFactor: 1.5,
};

/** The sentence added to the AI prompt with the target number of moves. */
export const aiMoveCountLine = (min: number, max: number): string =>
  min === max ? `Aim for ${min} moves.` : `Aim for between ${min} and ${max} moves.`;

/**
 * Phrases teachers say when they change move. Longer phrases first, so "other side" wins over "now".
 * Lower case, plain apostrophes.
 */
export const cuePhrases = [
  "other side",
  "switch sides",
  "come into",
  "move into",
  "from here",
  "let's",
  "next",
  "now",
];

/** These cues mean "same move, other side", so the move is named this instead of the words that follow. */
export const otherSideCues = ["other side", "switch sides", "switch legs", "second side", "opposite side"];

/**
 * Words with which a teacher announces the next move. Matched on cleaned caption text (lower case, plain
 * apostrophes). A cut is placed where one is said, even when no pose from `poseWords` is named.
 */
export const transitionCues = {
  /** "we're going to …", "you're gonna …", "let's …", "I want you to …": who is about to do something. */
  announce: /\b(?:(?:we're|we are|you're|you are)(?: (?:first|now|just|all|both|then|also|actually))? (?:going to|gonna)|(?:we'll|you'll|let's|i want you to|i'd like you to)(?: (?:first|now|just|all|both|then|also|slowly|gently))?(?: go ahead and)?)(?![a-z'])/g,
  /** After an announcement these words mean it is not a new move ("we're going to feel…", "you're gonna love…"). */
  notAMove: [
    "be", "have", "feel", "need", "see", "notice", "think", "try", "want", "love", "hate", "use", "focus", "repeat",
    "keep", "stay", "hold", "really", "not", "still", "almost", "do", "doing", "done", "get", "make", "find", "know",
    "talk", "go", "going", "gonna", "just", "work", "breathe", "continue", "finish", "end", "say", "call", "look",
    "imagine", "remember", "listen", "enjoy", "explore", "play", "check", "let", "give", "learn", "practice",
  ],
  /** Plain announcements. */
  plain: /\bnext up\b|\b(?:first|second|third|fourth|fifth|last|final|next) (?:exercise|move|stretch|pose|one)\b|\bexercise (?:number )?(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b|\bmoving on\b|\bstart(?:ing)? (?:off )?with\b|\bfrom here\b|(?<!the )\bnext\b(?! (?:time|video|week|to|day|few|\d|thirty|twenty|ten))/g,
  /** The plain announcements that are followed by the move's name ("next up is…", "exercise two…"). */
  named: /\bnext up\b|\b(?:first|second|third|fourth|fifth|last|final|next) (?:exercise|move|stretch|pose|one)\b|\bexercise (?:number )?(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b|\bstart(?:ing)? (?:off )?with\b/g,
  /** Praise at the end of an interval: what follows is the rest or the next exercise. */
  praise: /\b(?:nice|good|great|awesome|amazing) (?:job|work)\b|\bwell done\b/g,
  /** A rest between intervals; the part is named "Rest". */
  rest: /\b(?:\d+|ten|fifteen|twenty|thirty|forty five|sixty)[ -]?(?:second|sec) (?:rest|break)\b|\btake a (?:quick |short |little |small )?(?:rest|break|breather)\b|\bwater break\b/g,
};

/** A caption line that starts with one of these leads into the move named on the next line. */
export const leadInStarts = [
  "then", "and then", "next", "now", "from here", "alright", "all right", "okay", "ok", "good", "great", "awesome",
  "nice", "beautiful", "sweet", "once", "when you", "after", "and this time", "this time", "finally", "lastly",
];

/** Filler taken off the front of a name made from the teacher's own words ("do some shoulder rolls"). */
export const instructionFiller = [
  "do", "doing", "be", "start", "starting", "begin", "off", "with", "by", "some", "a", "an", "little", "bit", "of",
  "just", "kind", "quick", "nice", "few", "couple", "to",
];

/** A name made from the teacher's words never starts with one of these: it would not say what to do. */
export const instructionBadStarts = [
  "at", "on", "in", "into", "from", "for", "the", "your", "this", "that", "it", "up", "down", "here", "there",
  "what", "how", "why", "about", "as", "like", "very", "more", "one", "two", "three",
];

/** Words such a name never ends on ("Hook your arms behind your" loses "behind your"). */
export const instructionDangling = [
  "your", "the", "a", "an", "to", "into", "in", "on", "of", "behind", "with", "at", "from", "towards", "toward",
  "and", "one", "this", "that", "our", "my", "little", "bit", "nice", "really", "just", "onto", "is", "are",
];

/** Words at which such a name stops ("reach side to side so reach those fingertips…" stops at "so"). */
export const instructionStops = [
  "and", "so", "but", "as", "then", "because", "if", "when", "while", "here", "again", "you", "we", "i", "which",
  "that", "this", "it's", "for", "until", "now", "okay", "ok", "all", "really", "is", "are", "we're", "you're",
  "i'm", "that's", "let's", "we'll", "you'll", "today", "guys", "everyone", "or", "either",
];

/**
 * Telling talk (not exercise) from moves. Lower case, plain apostrophes. Matched as whole words or phrases;
 * a trailing "s" is allowed, so "sponsor" also matches "sponsors".
 * When unsure a part stays a move: wrongly skipping a real move is worse than keeping some chat.
 */
export const talkWords = {
  /**
   * The AI route's opening and closing parts: a name with any of these is talk even when it also says "warm-up" or
   * "workout" ("Intro and warmup talk", "Explain circuits and workout", friction run 2026-12-03), unless it names a
   * real rest or relaxation (`realRest`).
   */
  introOutro: [
    "talk", "explain", "explaining", "explanation", "intro", "introduction", "welcome", "outro", "wrap up", "wrap-up",
    "goodbye", "thanks", "thank you", "overview", "instructions", "structure", "bumper",
  ],
  /** Kept as moves at the very start or end, whatever else the name says (a rest, or a named stretch or pose). */
  realRest: [
    "breath", "breathe", "breathing", "meditation", "meditate", "relaxation", "savasana", "shavasana", "nidra", "body scan",
    "stretch", "stretching", "pose", "flow",
  ],
  /**
   * A first chapter with any of these, or a known pose, is a move, however short ("Warm-up", "Breathing",
   * "Calentamiento", "热身"). Lower case, accents removed. Unlike `alwaysMove`, "workout", "exercise", "round" and
   * "set" are not here: "Killer HIIT Cardio Workout" at 0:00 is a title card.
   */
  openingMove: [
    "warm up", "warm-up", "warmup", "warming up", "cool down", "cool-down", "cooldown", "stretch", "stretching",
    "breath", "breathe", "breathing", "breathwork", "pranayama", "inhale", "exhale", "relax", "relaxation", "rest",
    "savasana", "shavasana", "meditation", "meditate", "pose", "flow", "body scan", "nidra", "mobility", "march",
    "jog", "calentamiento", "estiramiento", "respiracion", "aufwarmen", "dehnen", "dehnung", "atmung",
    "echauffement", "etirement", "respiration", "ウォームアップ", "ストレッチ", "準備運動", "体操", "呼吸", "热身", "熱身",
    "拉伸", "拉筋", "伸展", "准备活动", "準備活動", "放松", "放鬆", "워밍업", "스트레칭", "준비운동", "체조", "호흡",
  ],
  /** Chapter titles with any of these are talk ("Intro", "Sponsor", "Thanks for watching"). */
  chapterTalk: [
    "intro", "introduction", "welcome", "talk", "outro", "sponsor", "sponsored", "ad", "ad break", "advert",
    "advertisement", "promo", "thanks for watching", "thank you for watching", "subscribe", "like and subscribe",
  ],
  /**
   * A name or title with any of these is ALWAYS a move, even if it also has a talk word
   * ("Intro and warm-up", "Welcome breathing", "Final relaxation"). Used by every route.
   */
  alwaysMove: [
    "breath", "breathe", "breathing", "breathwork", "pranayama", "inhale", "exhale", "relax", "relaxation",
    "rest", "savasana", "shavasana", "meditation", "meditate", "warm up", "warm-up", "warmup", "cool down",
    "cool-down", "cooldown", "stretch", "stretching", "pose", "flow", "exercise", "workout", "round", "set",
    "body scan", "nidra",
  ],
  /**
   * Rough guess: a caption line with one of these guides exercise even without a body word ("take a deep
   * breath", "relax here"). Shorter than `alwaysMove` on purpose: "today's workout", "a quick stretch routine"
   * and "this flow" are how teachers chat about the class, not how they guide it.
   */
  captionMove: [
    "breath", "breathe", "breathing", "inhale", "exhale", "relax", "relaxation", "savasana", "shavasana",
    "meditation", "meditate", "body scan", "close your eyes",
  ],
  /** Rough guess: an opening part is talk only if its captions have one of these... */
  openingTalk: ["welcome", "hi everyone", "hello everyone", "hey everyone", "hi guys", "hey guys", "hello guys", "my name is", "i'm so glad", "glad you're here"],
  /** ...a closing part only if its captions have one of these... */
  closingTalk: [
    "thanks for watching", "thank you for watching", "thanks so much for watching", "subscribe",
    "see you next time", "see you in the next", "see you soon", "comment below", "hit the bell", "like this video",
  ],
  /**
   * ...and, either way, none of these, nor any `alwaysMove` word. Words a teacher uses while guiding a move.
   */
  instruction: [
    "arms", "arm", "hands", "hand", "feet", "foot", "legs", "leg", "knee", "hips", "hip", "shoulder", "spine",
    "chest", "toes", "step", "reach", "lift", "lower", "bend", "fold", "hold", "press", "squat",
    "plank", "lunge", "twist", "lie", "lying", "sit", "seated", "stand", "standing", "eyes", "close your eyes",
  ],
};

export const movesText = {
  firstMove: "Start",
  otherSide: "Other side",
  /** Added to a move's name when the same move is done on each side: "Low lunge, right side". */
  side: (name: string, side: "right" | "left"): string => `${name}, ${side} side`,
  /** A chapter with an empty title. */
  untitledChapter: "Flow",
};

/**
 * Names for a stretch of captions that names no pose, inferred from its words. Checked in this order;
 * the first that fits wins, and "flow" is the last resort. Never a number: "Part 3" helps nobody.
 */
export const inferredNames = {
  welcome: "Welcome",
  closing: "Closing",
  rest: "Rest",
  breathing: "Breathing",
  stretch: "Stretch",
  warmUp: "Warm-up",
  flow: "Flow",
};

/** Words that point to each inferred name. Lower case, whole words; a trailing "s" is allowed. */
export const inferredWords = {
  rest: ["rest", "relax", "relaxing", "relaxation", "savasana", "shavasana", "stillness", "lie down", "lying down", "melt"],
  breathing: ["breath", "breathe", "breathing", "inhale", "exhale", "pranayama"],
  stretch: ["stretch", "stretching"],
  warmUp: ["warm up", "warm-up", "warmup", "wake up"],
  closing: [
    "namaste", "thank you", "thanks", "subscribe", "see you", "that is it", "that's it", "hope you enjoyed",
    "hope you guys enjoyed", "you made it", "thanks for joining",
  ],
  /** Body and movement words: a stretch with many of these is a flow, not rest or breathing. */
  movement: [
    "step", "reach", "lift", "lower", "bend", "fold", "press", "knee", "arms", "arm", "hands", "feet", "foot",
    "leg", "legs", "hips", "hip", "shoulder", "spine", "toes", "twist", "squat", "circle", "roll",
  ],
};

/**
 * Poses and exercises the rough guess looks for in the captions, most specific first ("side plank" before
 * "plank", "mountain climbers" before "mountain pose"). `name` is what the card shows; `match` is matched
 * against cleaned caption text (lower case, plain apostrophes). Names are written so the card's stick figures
 * (panel/figures.ts) pick the right drawing. `base` marks a starting position (tabletop, a cross-legged seat):
 * it counts half, so "come onto all fours for cat-cow" is Cat-cow. `sided` marks a move done once per side; only
 * those get "right side" / "left side" in their name.
 */
export const poseWords: ReadonlyArray<{ name: string; match: RegExp; base?: boolean; sided?: boolean }> = [
  // Workout moves.
  { name: "Mountain climbers", match: /\bmountain climbers?\b/ },
  { name: "Jumping jacks", match: /\bjumping jacks?\b|\bstar jumps?\b/ },
  { name: "Plank jacks", match: /\bplank jacks?\b/ },
  { name: "High knees", match: /(?<!up )\bhigh knees\b/ },
  { name: "Butt kicks", match: /\bbutt kicks?\b/ },
  { name: "Burpees", match: /\bburpees?\b/ },
  { name: "Jump squats", match: /\b(jump squats?|squat jumps?)\b/ },
  { name: "Push-ups", match: /\bpush[\s-]?ups?\b/ },
  { name: "Crunches", match: /\bcrunches\b|\b(bicycle|ab|standing|oblique|reverse|side) crunch\b|\bsit[\s-]?ups\b/ },
  { name: "Russian twists", match: /\brussian twists?\b/ },
  { name: "Glute bridge", match: /\bglute bridges?\b|\bhip thrusts?\b/ },
  { name: "Side plank", match: /\bside plank\b/, sided: true },
  { name: "Leg raises", match: /\bleg raises?\b|\bleg lifts?\b/ },
  { name: "Flutter kicks", match: /\bflutter kicks?\b/ },
  { name: "Donkey kicks", match: /\bdonkey kicks?\b/, sided: true },
  { name: "Fire hydrants", match: /\bfire hydrants?\b/, sided: true },
  { name: "Calf raises", match: /\bcalf raises?\b/ },
  { name: "Wall sit", match: /\bwall sits?\b/ },
  { name: "Tricep dips", match: /\b(tricep|triceps) dips?\b/ },
  { name: "Arm circles", match: /\barm circles?\b/ },
  { name: "March in place", match: /\b(march|marching|jog|jogging) in place\b/ },
  { name: "Reverse lunges", match: /\breverse lunges?\b/ },
  { name: "Side lunges", match: /\b(side|lateral) lunges?\b/, sided: true },
  { name: "Squats", match: /\bsquats\b|\bair squats?\b/ },
  { name: "Fast feet", match: /\b(fast|quick) feet\b|\bfootwork\b/ },
  { name: "Side shuffle", match: /\bside shuffles?\b|\bshuffle to the side\b/ },
  { name: "Knee drives", match: /\bknee drives?\b/, sided: true },
  { name: "Elbow to knee", match: /\belbow to (the )?knee\b|\bknee to (the )?elbow\b/ },
  { name: "Skaters", match: /\bskaters?\b/ },
  { name: "Walkouts", match: /\bwalk ?outs?\b|\binchworms?\b/ },
  { name: "Pendulum swings", match: /\bpendulum( swings?)?\b/ },
  // Yoga poses.
  { name: "Sun salutation", match: /\bsun salutations?\b|\bsurya namaskar/ },
  { name: "Downward dog", match: /\bdown(ward)?[\s-]?(facing[\s-]?)?dog\b|\bdowndog\b|\badho mukha/ },
  { name: "Upward dog", match: /\bup(ward)?[\s-]?(facing[\s-]?)?dog\b|\bupdog\b|\burdhva mukha\b/ },
  { name: "Puppy pose", match: /\bpuppy( dog)? pose\b|\bpuppy\b/ },
  { name: "Child's pose", match: /\bchild'?s? pose\b|\bbalasana\b|\bchild's\b|\bchild\b/ },
  { name: "Cow face", match: /\bcow face\b|\bgomukhasana\b/ },
  { name: "Cat-cow", match: /\bcat\b[\s\w-]{0,12}\bcow\b|\bcow\b[\s\w-]{0,12}\bcat\b|\bcat[\s-]cow\b|\bmarjaryasana\b|\bbitilasana\b/ },
  { name: "Thread the needle", match: /\bthread the needle\b/, sided: true },
  { name: "Tabletop", match: /\btable ?top\b|\ball fours\b|\bhands and knees\b/, base: true },
  { name: "Baby cobra", match: /\bbaby cobra\b/ },
  { name: "Cobra", match: /\bcobra\b|\bbhujangasana\b/ },
  { name: "Sphinx", match: /\bsphinx\b/ },
  { name: "Locust", match: /\blocust\b|\bsuperman\b|\bsalabhasana\b|\bshalabhasana\b/ },
  { name: "Bow pose", match: /\bbow pose\b|\bdhanurasana\b/ },
  { name: "Plank", match: /\bplank\b|\bchaturanga\b|\bphalakasana\b/ },
  { name: "Low lunge", match: /\blow lunge\b|\banjaneyasana\b/, sided: true },
  { name: "High lunge", match: /\bhigh lunge\b|\bcrescent( lunge)?\b/, sided: true },
  { name: "Lizard", match: /\blizard\b/, sided: true },
  { name: "Half splits", match: /\bhalf splits?\b|\brunner'?s (stretch|lunge)\b|\bardha hanumanasana\b/, sided: true },
  { name: "Lunges", match: /\blunges\b/ },
  { name: "Lunge", match: /\blunge\b/, sided: true },
  { name: "Reverse warrior", match: /\b(reverse|peaceful) warrior\b/, sided: true },
  { name: "Warrior 1", match: /\bwarrior (one|1|i)\b/, sided: true },
  { name: "Warrior 2", match: /\bwarrior (two|2|ii)\b/, sided: true },
  { name: "Warrior 3", match: /\bwarrior (three|3|iii)\b/, sided: true },
  { name: "Warrior", match: /\bwarrior\b|\bvirabhadrasana\b/, sided: true },
  { name: "Triangle", match: /\btriangle\b|\btrikonasana\b/, sided: true },
  { name: "Side angle", match: /\bside angle\b|\bparsvakonasana\b/, sided: true },
  { name: "Half moon", match: /\bhalf moon\b|\bardha chandrasana\b/, sided: true },
  { name: "Goddess pose", match: /\bgoddess\b|\btemple pose\b/ },
  { name: "Wide-leg fold", match: /\bwide[\s-]?leg(ged)? (forward )?fold\b|\bprasarita\b/ },
  { name: "Chair pose", match: /\bchair pose\b|\butkatasana\b|\bfierce pose\b/ },
  { name: "Tree pose", match: /\btree pose\b|\bvrksasana\b/, sided: true },
  { name: "Eagle pose", match: /\beagle\b|\bgarudasana\b/, sided: true },
  { name: "Dancer pose", match: /\bdancer'?s?( pose)?\b|\bnatarajasana\b/, sided: true },
  { name: "Upward salute", match: /\bupward salute\b|\burdhva hastasana\b|\bvolcano( pose)?\b|\breach(es)? up overhead\b/ },
  { name: "Staff pose", match: /\bstaff pose\b|\bdandasana\b/ },
  { name: "Mountain pose", match: /\bmountain( pose)?\b|\btadasana\b|\bposture awareness\b/ },
  { name: "Seated forward fold", match: /\bseated (forward )?fold\b|\bpaschimottanasana\b/ },
  { name: "Head-to-knee fold", match: /\bhead[\s-]to[\s-]knee\b|\bjanu sirsasana\b/, sided: true },
  { name: "Forward fold", match: /\b(standing )?forward fold\b|\brag ?doll\b|\buttanasana\b|\bhalfway lift\b/ },
  { name: "Forward fold", match: /\b(into|in|to) (your |a |the )?fold\b/ },
  { name: "Squat", match: /\b(yogi|deep|garland) squat\b|\bmalasana\b/ },
  { name: "Pigeon", match: /\bpigeon\b|\bkapotasana\b/, sided: true },
  { name: "Butterfly", match: /\bbutterfly\b|\bbound angle\b|\bbaddha konasana\b/ },
  { name: "Camel", match: /\bcamel\b|\bustrasana\b/ },
  { name: "Boat pose", match: /\bboat pose\b|\bnavasana\b/ },
  { name: "Bridge", match: /\bbridge\b|\bsetu bandha\b/ },
  { name: "Happy baby", match: /\bhappy baby\b|\bananda balasana\b/ },
  { name: "Supine twist", match: /\b(supine|reclined|reclining|lying) (spinal )?twist\b|\bsupta matsyendrasana\b/, sided: true },
  { name: "Seated twist", match: /\bseated (spinal )?twist\b|\bardha matsyendrasana\b|\bmatsyendrasana\b/, sided: true },
  { name: "Twist", match: /\btwist\b/, sided: true },
  { name: "Side stretch", match: /\bside (body )?stretch\b|\bside bends?\b|\breach(ing)? side to side\b|\bside reach(es)?\b/, sided: true },
  { name: "Neck rolls", match: /\bneck (rolls?|circles|stretch(es)?)\b|\bhead and neck\b|\bnodding the head\b|\broll (your|our|the) head\b|\bhead (rolls?|circles)\b/ },
  { name: "Shoulder rolls", match: /\bshoulder (rolls?|circles|balls)\b/ },
  { name: "Hip circles", match: /\bhip (circles|swivels?|rolls)\b/ },
  { name: "Hamstring stretch", match: /\bhamstring stretch(es)?\b/, sided: true },
  { name: "Chest stretch", match: /\bchest (stretch|opener)\b/ },
  { name: "Frog pose", match: /\bfrog( pose)?\b/ },
  { name: "Shoulder shrugs", match: /\bshoulder shrugs?\b|\bshoulders? (up )?(to|towards) (your |the )?ears\b/ },
  { name: "Meditation", match: /\bmeditat(e|ion|ing)\b/ },
  { name: "Knees to chest", match: /\bknees (in)?to (your |the )?(chest|belly)\b|\bhug (both |your )?knees\b/ },
  { name: "Legs up the wall", match: /\blegs up the wall\b|\bviparita karani\b/ },
  { name: "Savasana", match: /\bsh?avasana\b|\bcorpse pose\b/ },
  { name: "Easy seat", match: /\bcross[\s-]?legged\b|\beasy (seat|pose)\b|\bsukhasana\b|\bsiddhasana\b/, base: true },
  { name: "Lotus", match: /\blotus\b/ },
];

/**
 * A pose named right after one of these is where the teacher is going, not a passing mention
 * ("come into downward dog", "make your way into tabletop"), so it counts more.
 */
export const intoPose = /(into|to|find|finding|onto|in|for) (a |an |the |your |our |my )?$/;

/** Standing instructions for the AI. It returns caption LINE NUMBERS, never times: models drift on times. */
export const aiSystemPrompt = `You split a follow-along yoga or workout video into moves, using its captions.
A person will do each move, the video will pause at the end of the move, and they say "next" to go on.

You get the captions as numbered lines, like "12: step your right foot forward".
Return the moves in order. For each move give:
- name: 2 to 4 words, the pose or action, in the teacher's own terms (for example "Downward dog", "Low lunge, right side").
- line: the number of the caption line where the teacher starts that move. Use only line numbers that appear in the captions.

Make fewer, bigger moves: on average about one move per 60 to 100 seconds of video. The message with the captions says how many moves to aim for.
- The introduction or welcome is ONE move, starting at the first line.
- The final rest or closing is ONE move.
- A pose and the small adjustments inside it (breathing cues, "lift a little higher") are ONE move, not several.
- Doing the same thing on the other side IS its own move, named with the side, for example "Low lunge, left side".
- When unsure whether to split, do not split.

Also give each move a kind:
- "talk" only for parts with no exercise at all: the welcome or chat before the first move, a sponsor or ad read, and the closing "thanks for watching, like and subscribe" part. A sponsor or ad read in the middle is its own part, so it can be skipped.
- "move" for everything else, including any pose, warm-up, breathing exercise, and the final rest, relaxation or meditation.
- When unsure, use "move". A talk part that also has exercise in it is "move".

Line numbers must go up from one move to the next. Do not give times.`;

/** The reply shape the AI must return. */
export const aiReplySchema = {
  type: "object",
  properties: {
    moves: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          line: { type: "integer" },
          kind: { type: "string", enum: ["move", "talk"] },
        },
        required: ["name", "line", "kind"],
        additionalProperties: false,
      },
    },
  },
  required: ["moves"],
  additionalProperties: false,
};

/**
 * The AI cut where Gemini watches the video itself (gemini-cut.ts). Numbers come from the experiment in
 * docs/experiments/segmentation.md (2026-12-03): 5-minute pieces found 93% of true cut points on 8 videos.
 */
export const geminiSettings = {
  /**
   * "Better moves must not be worse" (Rachel via coach, 2026-12-03): a Gemini cut with fewer than this share of the
   * shown cut's moves (talk not counted) is clearly coarser. It is offered ("Gemini found 6 moves · Use them"), not
   * swapped in. The 5-minute stretch went from 9 moves to 6 (0.67) in the friction run.
   */
  coarserRatio: 0.7,
  /** The rule above needs at least this many moves in the shown cut (fewer: too few to compare). */
  coarserMinShown: 4,
  /** The video is sent in pieces this long (seconds); watching a long video whole made the model skim. */
  pieceSeconds: 300,
  /** A last piece shorter than this is sent together with the piece before it. */
  shortLastPieceSeconds: 60,
  /** Give up on one piece after this long. Pieces took 5 to 20 s in the experiment. */
  pieceTimeoutMs: 45_000,
  /** The thumbnails + captions fallback is one bigger request. */
  framesTimeoutMs: 60_000,
  /**
   * The whole Gemini cut gives up after this long, whatever is still running (the card then says so). Real Chrome,
   * 2026-12-03: without a cap a refused key could keep the card waiting over 30 s with nothing to show.
   */
  totalTimeoutMs: 60_000,
  /** Wait before the one more try a piece gets (see `worthRetry` in gemini-cut.ts). */
  retryAfterMs: 4_000,
  /** A part shorter than this joins the part before it (the pieces over-split fast flows). */
  minPartSeconds: 20,
  /**
   * A break up to this long (seconds) before a part is that part's lead-in (the teacher explains what comes next)
   * and starts it. A longer one is a real rest and stays a part of its own.
   */
  leadInMaxSeconds: 30,
  /**
   * Creator or YouTube chapters are used as they are, with no model call, when they are about one per move:
   * on average no longer than this (seconds). In the experiment, chapters this fine (47 to 71 s on average) were
   * the ground truth; coarser ones (155 to 160 s: "Sequence 1", a pose with both sides) hid moves the model found.
   */
  fineChapterSeconds: 100,
  /** Test switch: localStorage "unrush.gemini" = "frames" skips the video link and uses the fallback. */
  routeKey: "unrush.gemini",
  /** Captions sent with the fallback are capped (characters), far above any real class. */
  maxCaptionChars: 60_000,
  /** The longest name kept from the model (characters). */
  maxNameLength: 60,
};

/** The standing instruction for Gemini. The same text scored in the experiment, so change it with care. */
export const geminiSystemPrompt = `You split a follow-along yoga, stretch or workout video into its parts, so a person can do one part, have the video pause, and go on when ready.

Return every part of the video in order, from 0:00 to the end, with no gaps. For each part give:
- start and end: times in the video as M:SS (for example "4:05"). A part starts when the teacher begins moving into it or first announces it.
- name: 2 to 5 plain words a newcomer understands: the pose or exercise ("Downward dog", "Low lunge, right side", "Jumping jacks"). If the video shows or says a name, use it.
- kind: "move" for any exercise, pose, warm-up, breathing exercise, and the final relaxation; "talk" for parts with no exercise (welcome, explaining, sponsor, goodbye); "rest" only for a short break or get-ready countdown between exercises (name it "Rest").

Rules:
- One pose or exercise and the small adjustments inside it are ONE part.
- The same thing on the other side is its own part, named with the side.
- Do not invent parts you have no evidence for. When unsure whether to split, do not split.
- Parts shorter than 15 seconds are almost never right, except a "rest" in an interval workout.`;

/** What is said to Gemini next to the video or the frames. Only the title, the channel name and the length. */
export const geminiText = {
  header: (title: string, author: string, length: string): string => `Video title: ${title}\nChannel: ${author}\nLength: ${length}`,
  wholeVideo: "Watch the whole video and list its parts.",
  piece: (from: string, to: string): string =>
    `This clip is only the part of the video from ${from} to ${to}. List the parts of this clip. Give every time on the FULL video's clock, so the first second of this clip is ${from}. The clip may begin or end in the middle of a part; list it anyway.`,
  frames: (everySeconds: number): string => `Below is one small frame of the video every ${everySeconds} seconds, each after its time.`,
  captions: "Captions, each line with its time:",
  noCaptions: "This video has no captions; use the frames only.",
};

/** The reply shape Gemini must return. */
export const geminiReplySchema = {
  type: "object",
  properties: {
    moves: {
      type: "array",
      items: {
        type: "object",
        properties: {
          start: { type: "string" },
          end: { type: "string" },
          name: { type: "string" },
          kind: { type: "string", enum: ["move", "talk", "rest"] },
        },
        required: ["start", "end", "name", "kind"],
      },
    },
  },
  required: ["moves"],
};

// ---------------------------------------------------------------------------------------------------------------
// Captions in other languages (issue 102). The English cut above stays as it is; a video whose captions are in
// one of these languages is cut by `foreign.ts` with that language's words. Names stay in the video's language.
// Patterns are plain text with regex alternatives. Latin-script patterns are written in lower case WITHOUT accents
// (captions are compared with accents removed, so "torsión" and "torsion" both match) and only match whole words;
// Chinese, Japanese and Korean patterns match anywhere in the line.

/** One move word list for one language. */
export interface LanguagePack {
  /** "latin": words separated by spaces, matched whole. "cjk": matched anywhere. */
  script: "latin" | "cjk";
  /** Short, frequent words that tell this language apart from the other Latin-script ones (detection only). */
  common?: readonly string[];
  /** Pose and exercise names. Earlier entries are more specific and win at the same place. `base`: a starting position, never a move of its own. */
  poses: ReadonlyArray<{ name: string; match: string; sided?: boolean; base?: boolean }>;
  /** The teacher announces the next move. */
  next: string;
  /** A rest. */
  rest: string;
  /** The same move on the other side. */
  side: string;
  /** Greeting at the start, goodbye at the end. */
  greet: string;
  goodbye: string;
  names: { start: string; welcome: string; closing: string; rest: string; side: (name: string) => string };
}

/** Sanskrit names that teachers use in every Latin-script language; added to each Latin pack. */
const sanskritPoses = [
  { name: "Savasana", match: "sh?a[vw]h?asana|sabasana" },
  { name: "Chaturanga", match: "chaturanga" },
  { name: "Malasana", match: "malasana" },
];

export const languagePacks: Record<"es" | "de" | "fr" | "ko" | "ja" | "zh", LanguagePack> = {
  es: {
    script: "latin",
    common: ["el", "los", "las", "que", "y", "con", "por", "para", "una", "del", "al", "muy", "ahora", "vamos", "aqui", "pies", "manos", "es", "lo", "tu"],
    poses: [
      { name: "Perro boca abajo", match: "perro (boca|hacia) abajo|perro bocabajo|bocabajo|adho mukha" },
      { name: "Perro boca arriba", match: "perro (boca|hacia) arriba|perro bocarriba" },
      { name: "Postura del niño", match: "(postura|posicion) (del|de) nino|balasana" },
      { name: "Gato-vaca", match: "gat[oa]s? y (la )?vaca|vaca y (el )?gato|gat[oa]s?" },
      { name: "Cuadrupedia", match: "cuadrupedia|cuatro patas|cuatro apoyos", base: true },
      { name: "Cobra", match: "cobra|bhujangasana" },
      { name: "Plancha lateral", match: "plancha lateral", sided: true },
      { name: "Plancha", match: "plancha" },
      { name: "Guerrero 1", match: "(guerrero|genero) (1|uno|i)", sided: true },
      { name: "Guerrero 2", match: "(guerrero|genero) (2|dos|ii)", sided: true },
      { name: "Guerrero 3", match: "(guerrero|genero) (3|tres|iii)", sided: true },
      { name: "Guerrero", match: "guerrero|virabhadrasana", sided: true },
      { name: "Triángulo", match: "triangulo|trikonasana", sided: true },
      { name: "Media luna", match: "media luna|ardha chandrasana", sided: true },
      { name: "Árbol", match: "(postura del )?arbol|vrksasana", sided: true },
      { name: "Silla", match: "postura de la silla|utkatasana" },
      { name: "Montaña", match: "(postura de la )?montana|tadasana" },
      { name: "Pinza", match: "pinza( sentada| de pie)?|paschimottanasana|uttanasana" },
      { name: "Puente de glúteos", match: "puente de gluteos|elevacion(es)? de (cadera|pelvis)|hip thrust" },
      { name: "Puente", match: "puente|setu bandha" },
      { name: "Bebé feliz", match: "bebe feliz" },
      { name: "Paloma", match: "paloma", sided: true },
      { name: "Mariposa", match: "mariposa|baddha konasana" },
      { name: "Torsión", match: "torsion(es)?", sided: true },
      { name: "Vela", match: "postura de la vela|la vela|sarvangasana" },
      { name: "Arado", match: "arado|halasana" },
      { name: "Camello", match: "camello|ustrasana" },
      { name: "Barco", match: "postura del barco|navasana" },
      { name: "Esfinge", match: "esfinge" },
      { name: "Lagarto", match: "lagarto", sided: true },
      { name: "Diosa", match: "diosa" },
      { name: "Bailarín", match: "bailarin", sided: true },
      { name: "Águila", match: "aguila|garudasana", sided: true },
      { name: "Zancada", match: "zancadas?|estocadas?|lunges?", sided: true },
      { name: "Sentadillas", match: "sentadillas?|squats?" },
      { name: "Flexiones", match: "flexiones de brazos|lagartijas|push ?ups?" },
      { name: "Abdominales", match: "abdominales|crunch(es)?" },
      { name: "Burpees", match: "burpees?" },
      { name: "Saltos de tijera", match: "saltos? de tijera|jumping jacks?" },
      { name: "Escaladores", match: "escaladores?|mountain climbers?" },
      { name: "Rodillas al pecho", match: "rodillas al pecho" },
      { name: "El cien", match: "el cien|hundred" },
      { name: "Círculos de cadera", match: "circulos de cadera" },
      { name: "Estiramiento lateral", match: "estiramiento lateral", sided: true },
      { name: "Saludo al sol", match: "saludos? al sol|surya namaskar" },
      { name: "Relajación final", match: "relajacion final" },
      ...sanskritPoses,
    ],
    next: "siguiente (ejercicio|postura|movimiento|serie)|(el )?proximo (ejercicio|movimiento)|(la )?proxima postura|vamos con (el|la) siguiente|pasamos (a|al)|cambiamos de ejercicio",
    rest: "descans(o|amos|a|ad|en)|pausa|recupera(cion|mos)",
    side: "(el |al |del |por el )?otro lado|cambi(o|amos|a) de (lado|pierna)|lado contrario|segundo lado",
    greet: "hola|bienvenid[oa]s?",
    goodbye: "gracias por|nos vemos|hasta (la proxima|pronto|manana)|namaste|suscrib",
    names: { start: "Inicio", welcome: "Bienvenida", closing: "Despedida", rest: "Descanso", side: (name) => `${name}, otro lado` },
  },
  de: {
    script: "latin",
    common: ["der", "die", "das", "und", "du", "dein", "deine", "deinen", "ist", "mit", "nicht", "ein", "eine", "den", "dem", "auf", "zu", "ich", "wir", "noch", "dich"],
    poses: [
      { name: "Herabschauender Hund", match: "herabschauende[nrms]? hund|nach unten schauende[nrms]? hund|hund nach unten|downward dog|adho mukha" },
      { name: "Heraufschauender Hund", match: "(her)?aufschauende[nrms]? hund|nach oben schauende[nrms]? hund|upward dog|updog" },
      { name: "Haltung des Kindes", match: "haltung des kindes|kindhaltung|stellung des kindes|position des kindes|balasana" },
      { name: "Katze-Kuh", match: "katze.{0,8}kuh|kuh.{0,8}katze|katzenbuckel" },
      { name: "Vierfüßlerstand", match: "vierfusslerstand|vierfussler", base: true },
      { name: "Kobra", match: "kobra|bhujangasana" },
      { name: "Seitstütz", match: "seitstutz|seitliche planke|side ?plank", sided: true },
      { name: "Planke", match: "planke|plank|unterarmstutz|schiefe(n)? ebene|brett|yoga liegestutz" },
      { name: "Krieger 1", match: "krieger (1|eins|i)", sided: true },
      { name: "Krieger 2", match: "krieger (2|zwei|ii)", sided: true },
      { name: "Krieger 3", match: "krieger (3|drei|iii)", sided: true },
      { name: "Krieger", match: "krieger|heldenhaltung|virabhadrasana", sided: true },
      { name: "Dreieck", match: "dreieck|trikonasana", sided: true },
      { name: "Halbmond", match: "halbmond|ardha chandrasana", sided: true },
      { name: "Baum", match: "baum(haltung)?|vrksasana", sided: true },
      { name: "Stuhl", match: "stuhl(haltung)?|utkatasana" },
      { name: "Berghaltung", match: "berghaltung|tadasana" },
      { name: "Einbeinige Vorbeuge", match: "einbeinige(n)? vorbeuge|janu ?sirsasana", sided: true },
      { name: "Vorbeuge", match: "vorbeuge|paschimottanasana|uttanasana" },
      { name: "Brücke", match: "(schulter)?brucke|setu bandha" },
      { name: "Glückliches Baby", match: "gluckliche[ns]? baby|happy baby" },
      { name: "Taube", match: "taube", sided: true },
      { name: "Schmetterling", match: "schmetterling|baddha konasana" },
      { name: "Drehsitz", match: "drehsitz|drehung|twist", sided: true },
      { name: "Kamel", match: "kamel|ustrasana" },
      { name: "Boot", match: "boot(haltung)?|navasana" },
      { name: "Heuschrecke", match: "heuschrecke" },
      { name: "Sphinx", match: "sphinx" },
      { name: "Frosch", match: "frosch" },
      { name: "Tänzer", match: "tanzer", sided: true },
      { name: "Adler", match: "adler|garudasana", sided: true },
      { name: "Krähe", match: "krahe" },
      { name: "Ausfallschritt", match: "ausfallschritte?|lunges?", sided: true },
      { name: "Kniebeugen", match: "kniebeugen?|squats?" },
      { name: "Liegestütze", match: "liegestutze?n?|push ?ups?" },
      { name: "Crunches", match: "crunch(es)?|sit ?ups?" },
      { name: "Hampelmann", match: "hampelmann|jumping jacks?" },
      { name: "Bergsteiger", match: "bergsteiger|mountain climbers?" },
      { name: "Burpees", match: "burpees?" },
      { name: "Sonnengruß", match: "sonn?engru(ss|ß)?|surya namaskar" },
      { name: "Endentspannung", match: "endentspannung|schlussentspannung|totenstellung" },
      ...sanskritPoses,
    ],
    next: "als nachstes|nachste(n|r|s)? (ubung|position|haltung)|es folgt|weiter mit|wir kommen (jetzt )?(in|zu)|wir wollen weiter",
    rest: "pause|ausruhen|erholungs?phase|verschnauf",
    side: "andere(n)? seite|seitenwechsel|seite wechseln|wir wechseln( die seite)?|zweite(n)? seite",
    greet: "hallo|willkommen|herzlich",
    goodbye: "danke (fur|furs)|vielen dank|bis (zum nachsten mal|bald|morgen)|namaste|abonnier",
    names: { start: "Start", welcome: "Willkommen", closing: "Abschluss", rest: "Pause", side: (name) => `${name}, andere Seite` },
  },
  fr: {
    script: "latin",
    common: ["le", "les", "et", "vous", "votre", "vos", "des", "du", "une", "est", "on", "nous", "sur", "pour", "avec", "dans", "au", "pieds", "mains", "va"],
    poses: [
      { name: "Chien tête en bas", match: "chien (la )?tete en bas|chien museau vers le bas|adho mukha" },
      { name: "Chien tête en haut", match: "chien (la )?tete en haut|chien museau vers le haut" },
      { name: "Posture de l'enfant", match: "(posture|position) de l enfant|balasana" },
      { name: "Chat-vache", match: "chat.{0,12}vache|vache.{0,12}chat|posture du chat" },
      { name: "Quatre pattes", match: "quatre pattes", base: true },
      { name: "Cobra", match: "cobra|bhujangasana" },
      { name: "Planche latérale", match: "planche laterale|gainage lateral", sided: true },
      { name: "Planche", match: "planche|gainage" },
      { name: "Guerrier 1", match: "guerrier (1|un|i)", sided: true },
      { name: "Guerrier 2", match: "guerrier (2|deux|ii)", sided: true },
      { name: "Guerrier 3", match: "guerrier (3|trois|iii)", sided: true },
      { name: "Guerrier", match: "guerrier|virabhadrasana", sided: true },
      { name: "Triangle", match: "triangle|trikonasana", sided: true },
      { name: "Demi-lune", match: "demi lune|ardha chandrasana", sided: true },
      { name: "Arbre", match: "(posture de l )?arbre|vrksasana", sided: true },
      { name: "Chaise", match: "posture de la chaise|utkatasana" },
      { name: "Montagne", match: "(posture de la )?montagne|tadasana" },
      { name: "Pince", match: "pince|flexion avant|paschimottanasana|uttanasana" },
      { name: "Pont", match: "(demi )?pont|setu bandha" },
      { name: "Bébé heureux", match: "bebe heureux|happy baby" },
      { name: "Pigeon", match: "pigeon", sided: true },
      { name: "Papillon", match: "papillon|baddha konasana" },
      { name: "Torsion", match: "torsion", sided: true },
      { name: "Chameau", match: "chameau|ustrasana" },
      { name: "Bateau", match: "bateau|navasana" },
      { name: "Sphinx", match: "sphinx" },
      { name: "Grenouille", match: "grenouille" },
      { name: "Lézard", match: "lezard", sided: true },
      { name: "Danseur", match: "danseur", sided: true },
      { name: "Aigle", match: "aigle|garudasana", sided: true },
      { name: "Déesse", match: "deesse" },
      { name: "Corbeau", match: "corbeau" },
      { name: "Fente", match: "fentes?|lunges?", sided: true },
      { name: "Squats", match: "squats?" },
      { name: "Pompes", match: "pompes" },
      { name: "Abdos", match: "crunch(es)?|abdos" },
      { name: "Jumping jacks", match: "jumping jacks?" },
      { name: "Montées de genoux", match: "montees de genoux" },
      { name: "Burpees", match: "burpees?" },
      { name: "Salutation au soleil", match: "salutations? au soleil|surya namaskar" },
      { name: "Relaxation finale", match: "relaxation finale" },
      ...sanskritPoses,
    ],
    next: "(exercice|posture|mouvement) suivant|prochain(e)? (exercice|posture|mouvement)|on passe (a|au)|on enchaine",
    rest: "repos|pause|recuperation|on recupere",
    side: "(de |sur )?l autre cote|changement de cote|on change de (cote|jambe)|deuxieme cote|cote oppose",
    greet: "bonjour|bienvenue|salut",
    goodbye: "merci (d avoir|pour|beaucoup)|a bientot|a demain|namaste|abonne",
    names: { start: "Début", welcome: "Bienvenue", closing: "Fin", rest: "Repos", side: (name) => `${name}, autre côté` },
  },
  ko: {
    script: "cjk",
    poses: [
      { name: "다운독", match: "다운\\s?독|다운\\s?도그|견상" },
      { name: "업독", match: "업\\s?독|업\\s?도그" },
      { name: "아기 자세", match: "아기\\s?자세|차일드\\s?포즈|찰드\\s?포즈" },
      { name: "고양이 소 자세", match: "고양이.{0,8}소|캣\\s?카우|고양이\\s?자세" },
      { name: "테이블 자세", match: "테이블\\s?(탑\\s?)?자세", base: true },
      { name: "코브라", match: "코브라" },
      { name: "사이드 플랭크", match: "사이드\\s?플랭크", sided: true },
      { name: "플랭크", match: "플랭크" },
      { name: "전사 자세", match: "전사\\s?자세|워리어", sided: true },
      { name: "삼각 자세", match: "삼각\\s?자세|트라이앵글", sided: true },
      { name: "나무 자세", match: "나무\\s?자세", sided: true },
      { name: "의자 자세", match: "의자\\s?자세" },
      { name: "산 자세", match: "산\\s?자세" },
      { name: "전굴", match: "전굴|포워드\\s?폴드" },
      { name: "브릿지", match: "브릿지|브리지" },
      { name: "해피 베이비", match: "해피\\s?베이비" },
      { name: "비둘기 자세", match: "비둘기", sided: true },
      { name: "나비 자세", match: "나비\\s?자세" },
      { name: "트위스트", match: "트위스트", sided: true },
      { name: "하프 스플릿", match: "하프\\s?스플[릿린]", sided: true },
      { name: "로우 런지", match: "로우\\s?런지", sided: true },
      { name: "런지", match: "런지", sided: true },
      { name: "스쿼트", match: "스쿼트" },
      { name: "푸시업", match: "푸[시쉬]\\s?업|팔굽혀" },
      { name: "크런치", match: "크런치" },
      { name: "버피", match: "버피" },
      { name: "점핑잭", match: "점핑\\s?잭" },
      { name: "마운틴 클라이머", match: "마운틴\\s?클라이머" },
      { name: "낙타 자세", match: "낙타\\s?자세" },
      { name: "보트 자세", match: "보트\\s?자세" },
      { name: "메뚜기 자세", match: "메뚜기" },
      { name: "개구리 자세", match: "개구리" },
      { name: "사바아사나", match: "사바\\s?아사나|사바사나|송장\\s?자세" },
    ],
    next: "다음\\s?(동작|자세|운동)|이어서 (다음|바로)",
    rest: "휴식|쉬어\\s?(갈게요|주세요)|쉬는\\s?시간",
    side: "반대쪽|반대편|반대\\s?방향|다리\\s?바꿔",
    greet: "안녕하세요|반갑습니다",
    goodbye: "수고하셨습니다|감사합니다|구독",
    names: { start: "시작", welcome: "인사", closing: "마무리", rest: "휴식", side: (name) => `${name} (반대쪽)` },
  },
  ja: {
    script: "cjk",
    poses: [
      { name: "ダウンドッグ", match: "ダウン\\s?ドッグ|下向きの犬|下を向いた犬" },
      { name: "アップドッグ", match: "アップ\\s?ドッグ|上向きの犬" },
      { name: "チャイルドポーズ", match: "チャイルド\\s?ポーズ|子供のポーズ|こどものポーズ|子どものポーズ" },
      { name: "キャット&カウ", match: "キャット.{0,6}カウ|猫.{0,6}牛|猫のポーズ" },
      { name: "四つ這い", match: "四つ這い|四つん這い|よつばい|四つ葉", base: true },
      { name: "コブラ", match: "コブラ" },
      { name: "サイドプランク", match: "サイドプランク", sided: true },
      { name: "プランク", match: "プランク|板のポーズ|チャトランガ" },
      { name: "戦士のポーズ", match: "戦士|ウォーリア", sided: true },
      { name: "三角のポーズ", match: "三角のポーズ|トリコーナ", sided: true },
      { name: "木のポーズ", match: "木のポーズ", sided: true },
      { name: "椅子のポーズ", match: "[椅イい][子す]のポーズ" },
      { name: "山のポーズ", match: "山のポーズ" },
      { name: "前屈", match: "前屈" },
      { name: "橋のポーズ", match: "橋のポーズ|ブリッジ" },
      { name: "ハッピーベイビー", match: "ハッピーベ[イ]?ビー" },
      { name: "鳩のポーズ", match: "[鳩ハはト]{1,2}のポーズ", sided: true },
      { name: "合せきのポーズ", match: "合せき|合蹠|バタフライ" },
      { name: "ねじり", match: "ねじり|ツイスト|捻り", sided: true },
      { name: "ランジ", match: "ランジ", sided: true },
      { name: "スクワット", match: "スクワット" },
      { name: "腕立て伏せ", match: "腕立て|プッシュアップ" },
      { name: "クランチ", match: "クランチ" },
      { name: "バーピー", match: "バーピー" },
      { name: "ラクダのポーズ", match: "ラクダ|らくだ" },
      { name: "舟のポーズ", match: "舟のポーズ|ボートのポーズ" },
      { name: "バッタのポーズ", match: "バッタ" },
      { name: "シャヴァーサナ", match: "シャ[ヴバ]ァ?ーサナ|しかばねのポーズ|屍のポーズ" },
    ],
    next: "次は|続いて|次の(動き|ポーズ|運動|動作)",
    rest: "休憩|お休み",
    side: "反対側|逆側|反対も|逆も|左右(を)?入れ替え",
    greet: "こんにちは|はじめまして|おはようございます",
    goodbye: "お疲れ様|おつかれさま|ありがとうございました|チャンネル登録",
    names: { start: "スタート", welcome: "あいさつ", closing: "おわり", rest: "休憩", side: (name) => `${name}（反対側）` },
  },
  zh: {
    script: "cjk",
    poses: [
      { name: "下犬式", match: "下犬|狗狗式" },
      { name: "上犬式", match: "上犬" },
      { name: "快乐婴儿式", match: "快乐婴儿|快樂嬰兒" },
      { name: "婴儿式", match: "婴儿式|嬰兒式|大拜式|孩童式|儿童式|兒童式" },
      { name: "猫牛式", match: "猫牛|貓牛|猫式|貓式" },
      { name: "四足跪姿", match: "四足跪|四点跪|四點跪|桌子式", base: true },
      { name: "眼镜蛇式", match: "眼镜蛇|眼鏡蛇" },
      { name: "侧板式", match: "侧板|側板", sided: true },
      { name: "平板支撑", match: "平板|板式" },
      { name: "战士式", match: "战士|戰士|勇士", sided: true },
      { name: "三角式", match: "三角式|三角伸展", sided: true },
      { name: "树式", match: "树式|樹式", sided: true },
      { name: "幻椅式", match: "幻椅|椅子式" },
      { name: "山式", match: "山式" },
      { name: "前屈", match: "前屈|前彎|前弯" },
      { name: "桥式", match: "桥式|橋式|臀桥|臀橋" },
      { name: "鸽子式", match: "鸽子|鴿子|鸽王|鴿王", sided: true },
      { name: "束角式", match: "束角|蝴蝶式" },
      { name: "扭转", match: "扭转|扭轉", sided: true },
      { name: "穿针式", match: "穿针|穿針", sided: true },
      { name: "半劈叉", match: "半劈叉|半神猴", sided: true },
      { name: "弓步", match: "弓步|弓箭步", sided: true },
      { name: "深蹲", match: "深蹲" },
      { name: "俯卧撑", match: "俯卧撑|伏地挺身" },
      { name: "卷腹", match: "卷腹|捲腹" },
      { name: "开合跳", match: "开合跳|開合跳" },
      { name: "波比跳", match: "波比" },
      { name: "登山跑", match: "登山跑|登山者" },
      { name: "高抬腿", match: "高抬腿" },
      { name: "骆驼式", match: "骆驼|駱駝" },
      { name: "船式", match: "船式" },
      { name: "蝗虫式", match: "蝗虫|蝗蟲" },
      { name: "摊尸式", match: "摊尸|攤屍|大休息" },
      // Baduanjin (八段锦): eight named forms, each said once at its start.
      { name: "预备式", match: "预备式|預備式" },
      { name: "两手托天理三焦", match: "[两兩]手托天" },
      { name: "左右开弓似射雕", match: "左右[开開]弓" },
      { name: "调理脾胃须单举", match: "[调調]理脾胃" },
      { name: "五劳七伤往后瞧", match: "五[劳勞]七[伤傷]" },
      { name: "摇头摆尾去心火", match: "[摇搖][头頭][摆擺]尾" },
      { name: "两手攀足固肾腰", match: "[两兩]手攀足" },
      { name: "攒拳怒目增气力", match: "[攒攢]拳怒目" },
      { name: "背后七颠百病消", match: "七[颠顛]" },
      { name: "收势", match: "收[势勢]" },
    ],
    next: "下一[个個]?(动作|動作|体式|體式)|接下[来來]",
    rest: "休息",
    side: "[换換][边邊]|另一[侧側边邊]|反方向",
    greet: "大家好|你好|[欢歡]迎",
    goodbye: "[谢謝][谢謝]|[订訂][阅閱]|下次[见見]",
    names: { start: "开始", welcome: "欢迎", closing: "结束", rest: "休息", side: (name) => `${name}（换边）` },
  },
};

/** English words for telling English apart from the other Latin-script languages (detection only). */
export const englishCommonWords = ["the", "and", "you", "your", "to", "we", "this", "it", "is", "of", "in", "on", "that", "just", "into", "with", "be", "feet", "hands", "now"];

/**
 * Chapter titles that say where in the class you are, not which move ("Intro", "Warm-up", "Main workout",
 * "Circuit one", "Cool down"), in every language above. A list of chapters that are nearly all like this is not
 * a list of moves (`chapters.ts`, `chapterDoubt`). Lower case, accents removed; numbers are ignored.
 */
export const genericChapterWords = [
  // English
  "intro", "introduction", "welcome", "warm up", "warmup", "warming up", "workout", "main workout", "main set", "main",
  "the workout", "exercise", "exercises", "training", "cool down", "cooldown", "cool", "down", "outro", "conclusion",
  "wrap up", "stretch", "stretching", "part", "round", "circuit", "block", "set", "section", "sequence", "intermission",
  "break", "flow", "routine", "and", "the", "full body", "daily", "morning", "evening", "yoga", "pilates", "total",
  "body", "lower", "upper", "core", "abs", "legs", "arms", "standing", "floor", "mat", "hiit", "cardio", "low impact",
  "one", "two", "three", "four", "five", "six", "first", "second", "third", "final", "last", "start", "end",
  // Spanish, German, French
  "introduccion", "calentamiento", "entrenamiento", "rutina", "enfriamiento", "estiramiento", "estiramientos", "parte",
  "ronda", "circuito", "bloque", "clase", "vuelta a la calma", "y", "einleitung", "einfuhrung", "aufwarmen", "training",
  "hauptteil", "abkuhlen", "dehnen", "dehnung", "teil", "runde", "und", "echauffement", "entrainement", "seance",
  "retour au calme", "etirements", "etirement", "partie", "circuit", "et",
  // Japanese, Chinese, Korean
  "動画紹介", "紹介", "イントロ", "レッスン", "解説", "告知", "ウォームアップ", "クールダウン", "本編", "まとめ",
  "介绍", "介紹", "热身", "熱身", "正式训练", "正式訓練", "训练", "訓練", "放松", "放鬆", "结束", "結束",
  "인트로", "워밍업", "본운동", "운동", "쿨다운", "마무리",
];

/** Chapter checks (`chapters.ts`). Numbers from the catalogue (docs/video-types/README.md, top fix #4). */
export const chapterTrust = {
  /** Two chapters that cover at least this share of the video, the longer one at least `bigChapterSeconds`, are not moves. */
  twoChaptersShare: 0.75,
  bigChapterSeconds: 6 * 60,
  /** Fewer than this many chapters that name something specific (not generic, not talk) are not moves. */
  minSpecificChapters: 3,
  /** Any title: one part this share of the video or more is not a move list, even when it names a pose. */
  mostOfVideoShare: 0.75,
  /** A part longer than this and `outlierFactor` times the median of the others is "much longer than the rest". */
  outlierSeconds: 8 * 60,
  outlierFactor: 3,
};
