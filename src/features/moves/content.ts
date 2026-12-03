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
    "goodbye", "thanks", "thank you", "overview", "instructions",
  ],
  /** Kept as moves at the very start or end, whatever else the name says (a rest, or a named stretch or pose). */
  realRest: [
    "breath", "breathe", "breathing", "meditation", "meditate", "relaxation", "savasana", "shavasana", "nidra", "body scan",
    "stretch", "stretching", "pose", "flow",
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
  /**
   * A busy server (500, 503) gets this many more tries, each after this wait. A rate limit (429) gets none: it is
   * nearly always the free daily limit, and trying again only makes the user wait.
   */
  retries: 2,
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
