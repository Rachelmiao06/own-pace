// YouTube's own preview thumbnails (the little pictures shown when hovering over the progress bar), read without
// playing anything: one small frame about every 10 seconds for the whole video. Only used for the Gemini
// fallback (gemini-cut.ts) when Google refuses the video link.
//
// The "spec" string format is documented by yt-dlp (https://github.com/yt-dlp/yt-dlp, Unlicense):
// "baseUrl|level0|level1|..." with each level "width#height#count#cols#rows#intervalMs#name#sigh". Idea only.
// `parseStoryboardSpec` is pure; `storyboardFrames` needs a browser (it fetches and cuts pictures).

/** One thumbnail with its time in the video. */
export interface Frame {
  seconds: number;
  jpegBase64: string;
}

export interface Storyboard {
  width: number;
  height: number;
  cols: number;
  rows: number;
  /** How many thumbnails there are in all. */
  count: number;
  /** Seconds between thumbnails; 0 when YouTube spreads them evenly over the video. */
  intervalSeconds: number;
  /** One address per sheet of cols x rows thumbnails. */
  sheets: string[];
}

/** The finest level of a storyboard spec, or null when the spec is not readable. Pure. */
export function parseStoryboardSpec(spec: unknown): Storyboard | null {
  if (typeof spec !== "string") return null;
  const [base, ...levels] = spec.split("|");
  const index = levels.length - 1;
  if (!base || index < 0) return null;
  const [width, height, count, cols, rows, intervalMs, name, sigh] = levels[index].split("#");
  const n = [width, height, count, cols, rows, intervalMs].map(Number);
  if (n.some((value) => !Number.isFinite(value)) || n[0] <= 0 || n[1] <= 0 || n[2] <= 0 || n[3] <= 0 || n[4] <= 0 || !name || !sigh) return null;
  const sheetCount = Math.ceil(n[2] / (n[3] * n[4]));
  const sheets: string[] = [];
  for (let i = 0; i < sheetCount; i += 1) {
    sheets.push(`${base.replace("$L", String(index)).replace("$N", name.replace("$M", String(i)))}&sigh=${sigh}`);
  }
  return { width: n[0], height: n[1], count: n[2], cols: n[3], rows: n[4], intervalSeconds: n[5] / 1000, sheets };
}

/** Where thumbnail `k` sits: which sheet, and its left and top inside it. Pure. */
export function tilePlace(board: Storyboard, k: number): { sheet: number; x: number; y: number } {
  const perSheet = board.cols * board.rows;
  const inSheet = k % perSheet;
  return { sheet: Math.floor(k / perSheet), x: (inSheet % board.cols) * board.width, y: Math.floor(inSheet / board.cols) * board.height };
}

const PLAYER_ENDPOINT = "/youtubei/v1/player?prettyPrint=false";
const ANDROID_CLIENT = { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, hl: "en" };
const TIMEOUT_MS = 10_000;

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * Every thumbnail of the video with its time. [] when YouTube gives no storyboard or anything fails.
 * Asks YouTube the same way the captions feature's second route does (an ANDROID player request to the page's
 * own host), then downloads the sheets and cuts them apart. Never throws.
 */
export async function storyboardFrames(videoId: string): Promise<Frame[]> {
  try {
    const response = await fetchWithTimeout(PLAYER_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ context: { client: ANDROID_CLIENT }, videoId }),
    });
    if (!response.ok) return [];
    const player = (await response.json()) as {
      storyboards?: { playerStoryboardSpecRenderer?: { spec?: unknown } };
      videoDetails?: { lengthSeconds?: unknown };
    };
    const board = parseStoryboardSpec(player.storyboards?.playerStoryboardSpecRenderer?.spec);
    if (!board) return [];
    const length = Number(player.videoDetails?.lengthSeconds);
    const interval = board.intervalSeconds > 0 ? board.intervalSeconds : length > 0 ? length / board.count : 0;
    if (!(interval > 0)) return [];

    const sheets = await Promise.all(
      board.sheets.map(async (url) => createImageBitmap(await (await fetchWithTimeout(url)).blob())),
    );
    const canvas = new OffscreenCanvas(board.width, board.height);
    const context = canvas.getContext("2d");
    if (!context) return [];
    const frames: Frame[] = [];
    for (let k = 0; k < board.count; k += 1) {
      const place = tilePlace(board, k);
      context.drawImage(sheets[place.sheet], place.x, place.y, board.width, board.height, 0, 0, board.width, board.height);
      frames.push({ seconds: k * interval, jpegBase64: await toBase64(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 })) });
    }
    return frames;
  } catch {
    return [];
  }
}
