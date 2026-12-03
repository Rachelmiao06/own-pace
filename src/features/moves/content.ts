// Text and settings for splitting a video into moves, kept as data so tuning does not touch logic.

export const movesSettings = {
  /** A move shorter than this is merged into a neighbour: too short to follow along with. */
  minMoveSeconds: 15,
  /** Creators' chapters are used only when there are at least this many. */
  minChapters: 3,
  /** Rough guess: two cue phrases closer together than this count as one move. */
  heuristicMinMoveSeconds: 30,
  /** Rough guess: if cue phrases give moves longer than this on average, they are too rare to trust. */
  heuristicMaxAverageSeconds: 120,
  /** Rough guess: length of the even chunks used when cue phrases are too rare. */
  chunkSeconds: 60,
  /** Rough guess: how many words of the caption become the move's name. */
  nameWords: 4,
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
export const otherSideCues = ["other side", "switch sides"];

/** Words dropped from the start of a name: "now we're going to step back" becomes "Step back". */
export const fillerWords = [
  "we", "we're", "we'll", "you", "you're", "i", "i'm", "are", "is", "going", "gonna", "to", "can", "will",
  "just", "and", "so", "then", "want", "the", "let's", "now", "um", "uh",
];

/**
 * Telling talk (not exercise) from moves. Lower case, plain apostrophes. Matched as whole words or phrases;
 * a trailing "s" is allowed, so "sponsor" also matches "sponsors".
 * When unsure a part stays a move: wrongly skipping a real move is worse than keeping some chat.
 */
export const talkWords = {
  /** Chapter titles with any of these are talk ("Intro", "Sponsor", "Thanks for watching"). */
  chapterTalk: [
    "intro", "introduction", "welcome", "outro", "sponsor", "sponsored", "ad", "ad break", "advert",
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
  /** Name of an even chunk, and of a move whose caption gave no usable words. */
  part: (n: number): string => `Part ${n}`,
};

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
