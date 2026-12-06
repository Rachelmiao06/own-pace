import { describe, expect, it, vi } from "vitest";
import { createMusicInstead } from "./instead";
import type { MusicSource, SourceState } from "./source";

/** A fake source and a fake mute that only record what they are asked. Nothing plays. */
function rig(savedOn = false, ad = false, active = true, paused = false) {
  let state: SourceState = "off";
  const listeners = new Set<(s: SourceState) => void>();
  const set = (next: SourceState) => {
    state = next;
    listeners.forEach((l) => l(next));
  };
  const source: MusicSource = {
    play: vi.fn(() => set(active ? "playing" : "waiting")),
    stop: vi.fn(() => set("off")),
    stopNow: vi.fn(),
    setVolume: vi.fn(),
    duck: vi.fn(),
    state: () => state,
    onState: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  let hand: () => void = () => {};
  const mute = { mute: vi.fn(), restore: vi.fn(), holding: vi.fn(), pause: vi.fn(), destroy: vi.fn() };
  const save = vi.fn();
  const onChange = vi.fn();
  const instead = createMusicInstead(
    {
      source,
      mute: (onHand) => {
        hand = onHand;
        return mute;
      },
      save,
      volume: 0.6,
      onChange,
    },
    savedOn,
    ad,
    paused,
  );
  return { instead, source, mute, save, onChange, unmuteByHand: () => hand(), click: () => set("playing") };
}

describe("calm music instead of the video's sound: the plumbing", () => {
  it("off by default: nothing plays and the video is not touched", () => {
    const r = rig();
    expect(r.instead.isOn()).toBe(false);
    expect(r.source.play).not.toHaveBeenCalled();
    expect(r.mute.mute).not.toHaveBeenCalled();
  });

  it("on: plays at its volume and mutes the video; saved", () => {
    const r = rig();
    r.instead.set(true);
    expect(r.source.setVolume).toHaveBeenCalledWith(0.6);
    expect(r.source.play).toHaveBeenCalled();
    expect(r.mute.mute).toHaveBeenCalled();
    expect(r.save).toHaveBeenLastCalledWith(true);
    expect(r.instead.playing()).toBe(true);
  });

  it("off: the music fades and the sound comes back; saved", () => {
    const r = rig(true);
    r.instead.set(false);
    expect(r.source.stop).toHaveBeenCalled();
    expect(r.mute.restore).toHaveBeenCalled();
    expect(r.save).toHaveBeenLastCalledWith(false);
  });

  it("a saved on starts by itself on the next video, without saving again", () => {
    const r = rig(true);
    expect(r.source.play).toHaveBeenCalled();
    expect(r.mute.mute).toHaveBeenCalled();
    expect(r.save).not.toHaveBeenCalled();
  });

  it("while the browser waits for a click, the video is not muted; the click mutes it", () => {
    const r = rig(true, false, false);
    expect(r.instead.waiting()).toBe(true);
    expect(r.mute.mute).not.toHaveBeenCalled();
    r.click();
    expect(r.instead.waiting()).toBe(false);
    expect(r.mute.mute).toHaveBeenCalled();
    expect(r.onChange).toHaveBeenCalled();
  });

  it("an ad stops the music and leaves the mute alone; the end of the ad brings it back", () => {
    const r = rig(true);
    r.mute.mute.mockClear();
    r.instead.ad(true);
    expect(r.source.stop).toHaveBeenCalled();
    expect(r.mute.pause).toHaveBeenLastCalledWith(true);
    expect(r.mute.restore).not.toHaveBeenCalled();
    expect(r.mute.mute).not.toHaveBeenCalled();
    r.instead.ad(false);
    expect(r.mute.pause).toHaveBeenLastCalledWith(false);
    expect(r.source.play).toHaveBeenCalledTimes(2);
    expect(r.mute.mute).toHaveBeenCalled();
  });

  it("switched on during an ad: saved, but nothing plays until the ad ends", () => {
    const r = rig(false, true);
    r.instead.set(true);
    expect(r.save).toHaveBeenLastCalledWith(true);
    expect(r.source.play).not.toHaveBeenCalled();
    r.instead.ad(false);
    expect(r.source.play).toHaveBeenCalled();
  });

  it("a saved on with an ad already playing waits for the ad", () => {
    const r = rig(true, true);
    expect(r.source.play).not.toHaveBeenCalled();
    expect(r.mute.pause).toHaveBeenCalledWith(true);
  });

  it("an unmute by hand turns the switch off, stops the music and saves off", () => {
    const r = rig(true);
    r.unmuteByHand();
    expect(r.instead.isOn()).toBe(false);
    expect(r.source.stop).toHaveBeenCalled();
    expect(r.save).toHaveBeenLastCalledWith(false);
    expect(r.onChange).toHaveBeenCalled();
  });

  it("destroy (FlowQ off, another video): music off, sound back, nothing more happens", () => {
    const r = rig(true);
    r.instead.destroy();
    expect(r.source.stop).toHaveBeenCalled();
    expect(r.mute.destroy).toHaveBeenCalled();
    r.instead.set(true);
    r.instead.ad(false);
    expect(r.source.play).toHaveBeenCalledTimes(1);
  });

  it("the music plays only while the video plays: a pause stops it and keeps the mute, play brings it back", () => {
    const r = rig(true);
    r.instead.videoPaused(true);
    expect(r.source.stop).toHaveBeenCalled();
    expect(r.mute.restore).not.toHaveBeenCalled();
    expect(r.instead.isOn()).toBe(true);
    r.instead.videoPaused(false);
    expect(r.source.play).toHaveBeenCalledTimes(2);
  });

  it("a saved on with the video still paused (Ready, waiting for Start) plays nothing until the video plays", () => {
    const r = rig(true, false, true, true);
    expect(r.source.play).not.toHaveBeenCalled();
    r.instead.videoPaused(false);
    expect(r.source.play).toHaveBeenCalledTimes(1);
  });

  it("switched on while the video is paused: saved, the music waits for play", () => {
    const r = rig(false, false, true, true);
    r.instead.set(true);
    expect(r.save).toHaveBeenLastCalledWith(true);
    expect(r.source.play).not.toHaveBeenCalled();
    r.instead.videoPaused(false);
    expect(r.source.play).toHaveBeenCalledTimes(1);
  });
});

