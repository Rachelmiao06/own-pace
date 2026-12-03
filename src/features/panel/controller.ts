// The card's controller for one video: loads "my version", plays it with the segment player, applies the card's
// edits, saves them, and keeps the two switches (Wait for me, Mirror video). The only panel file that uses other
// features, and only through their index.ts. panel-v2.ts stays a pure view; src/content/index.ts only creates
// one of these per video and forwards the card's clicks to it.
import type { Command, Move, PanelViewV2, PlayerController, PlayerStateV2 } from "../../shared/types";
import { loadVersion, playOrder, saveVersion, type Segment, type VideoVersion } from "../edit";
import { loadMirror, setAndSaveMirror, setMirror } from "../mirror";
import {
  announce,
  attachKeys,
  createSegmentPlayer,
  findPlayerVideo,
  holdSpeech,
  type SegmentPlayerController,
  type SegmentPlayerState,
} from "../playback";
import { editCardSettings } from "./content";
import { describeEditList, loadNote, type CardOption, type CardViewV2, type EditAction } from "./edit-view";
import { applyEdit, freshVersion } from "./my-version";

/** What the card header shows about the video. */
export type HeaderInfo = Pick<PanelViewV2, "videoId" | "author" | "duration">;

export interface MyVersionArgs {
  video: HTMLVideoElement;
  videoId: string;
  /** The cutter's moves, in time order. */
  moves: Move[];
  render(view: CardViewV2): void;
  header: HeaderInfo;
  /** True once the user has left this video; loading then stops and nothing is started. */
  stale(): boolean;
}

/** One video's "my version" on the card. */
export interface MyVersion {
  command(command: Command): void;
  edit(action: EditAction): void;
  option(option: CardOption, on: boolean): void;
  destroy(): void;
}

/** The segment player's state in the shape the card reads. Pace and speed are fixed: speed is per move now. */
function toV2(state: SegmentPlayerState): PlayerStateV2 {
  return { ...state, mode: "wait", speed: 1, extraHoldLeft: 0 };
}

async function loadWaitForMe(): Promise<boolean | undefined> {
  try {
    const stored = await chrome.storage.local.get(editCardSettings.waitForMeKey);
    const value = stored?.[editCardSettings.waitForMeKey];
    return typeof value === "boolean" ? value : undefined;
  } catch {
    return undefined;
  }
}

const quietly = (promise: Promise<unknown>): void => {
  // Saving is best effort: the card already shows the change, and nothing is logged.
  promise.catch(() => {});
};

/** Loads my version of the video and starts playing it. null if the user left while it loaded. */
export async function startMyVersion(args: MyVersionArgs): Promise<MyVersion | null> {
  const { videoId, moves, header } = args;
  const [loaded, savedWait, savedMirror] = await Promise.all([
    loadVersion(videoId, moves),
    loadWaitForMe(),
    loadMirror(),
  ]);
  if (args.stale()) return null;

  // Nothing saved (or unreadable): a new version, with talk parts removed.
  let version: VideoVersion = loaded.fromSaved ? loaded.version : freshVersion(videoId, moves);
  let note = loadNote(loaded.dropped.length, loaded.problem);
  let mirror = savedMirror;
  // The mirror follows the saved choice only while Unrush is on for this video; destroy() takes it off again.
  setMirror(mirror);

  let segments: Segment[] = [];
  let segmentMoves: Move[] = [];
  let player: SegmentPlayerController;
  let holding = false;

  const render = (): void => {
    const state = player.getState();
    args.render({
      status: "ready",
      moves: segmentMoves,
      player: toV2(state),
      voice: "off",
      ...header,
      edit: describeEditList(version, segments, state.index, state.finished, note),
      options: { waitForMe: player.getWaitForMe(), mirror },
    });
  };

  const onChange = (state: SegmentPlayerState): void => {
    render();
    // A hold has started (Wait for me is on): chime and say so, once. The video is silent then.
    const nowHolding = state.phase === "holding";
    if (nowHolding && !holding) announce(holdSpeech(segmentMoves, state.index));
    holding = nowHolding;
  };

  /** Builds the play order and a player for it. `keepTime` leaves the video where it is (an edit while practising). */
  function build(waitForMe: boolean | undefined, keepTime: boolean, keepStep?: string): void {
    segments = playOrder(moves, version).segments;
    segmentMoves = segments.map(({ name, start, end }) => ({ name, start, end }));
    const video = findPlayerVideo() ?? args.video;
    const time = video.currentTime;
    const startIndex = Math.max(0, segments.findIndex((segment) => segment.stepId === keepStep));
    holding = false;
    player = createSegmentPlayer(video, segments, onChange, { waitForMe, findVideo: findPlayerVideo, startIndex });
    // A new player seeks to its first part. After an edit, put the video back where it was: the player follows a
    // seek like a scrub (into the part there, or on to the next kept part if that one was just removed).
    if (keepTime && segments.length > 0) {
      try {
        video.currentTime = time;
      } catch {
        // The video went away; the next page change replaces everything.
      }
    }
  }

  build(savedWait, false);

  // The keys always talk to whichever player is current.
  const keys: PlayerController = {
    next: () => player.next(),
    again: () => player.again(),
    jumpTo: (index) => player.jumpTo(index),
    getState: () => player.getState(),
    destroy: () => {},
  };
  const detachKeys = attachKeys(keys);
  render();

  return {
    command(command) {
      if (command === "next" || command === "go") player.next();
      else if (command === "again") player.again();
    },
    edit(action) {
      if (action.type === "play") {
        const index = segments.findIndex((segment) => segment.stepId === action.id);
        if (index >= 0) player.jumpTo(index);
        return;
      }
      const next = applyEdit(version, action);
      if (next === version) return;
      const current = segments[player.getState().index]?.stepId;
      const waitForMe = player.getWaitForMe();
      player.destroy();
      version = next;
      note = "";
      quietly(saveVersion(version));
      build(waitForMe, true, current);
      render();
    },
    option(option, on) {
      if (option === "waitForMe") {
        player.setWaitForMe(on);
        quietly(chrome.storage.local.set({ [editCardSettings.waitForMeKey]: on }));
      } else {
        mirror = on;
        quietly(setAndSaveMirror(on));
      }
      render();
    },
    destroy() {
      detachKeys();
      player.destroy();
      setMirror(false);
    },
  };
}
