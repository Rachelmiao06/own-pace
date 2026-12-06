# music
Optional background music, **off by default**. It plays quietly on top of the YouTube video. When "my version"
jumps between parts, the music keeps going, so the jumps are less noticeable and practice feels like one
continuous session. It plays only while the video plays (2026-12-06): pauses and holds are silent. We can't remove the video's own music
(it is mixed in with the teacher's voice), so this is our own music added on top.

## On the card: "Music instead of the video's sound" (2026-12-06)
The only music control is one switch in Playback settings (the gear), with a small "Calm · Upbeat" choice under it
while it is on. On: the video is muted with YouTube's own mute button (so YouTube's icon says muted) and FlowQ's
tracks play; off: the music fades out and the video's sound comes back exactly as it was (a video the person had
muted before stays muted).

- **The music** (`source.ts`): four CC0 tracks by HoliznaCC0 in `public/music/` (credits and links in
  `public/music/CREDITS.md`), two per kind. `MusicSource` is the small interface the switch uses (play, stop,
  volume, duck, state); the track source plays the kind's two tracks in a loop with `<audio>` elements, fades in and
  out over 1 s and crossfades over 2 s into the next track. Files load with `chrome.runtime.getURL`, which needs the
  `web_accessible_resources` entry for `music/*.ogg` on youtube.com (no new permission). YouTube's page allowed it.
- **Which kind** (`kind.ts`): Calm when the title or description names yoga, stretching, pilates, meditation,
  mobility, breathing or relaxing; Upbeat otherwise. The description is read from YouTube's page only when the page
  is on that video. The person's "Calm · Upbeat" choice is remembered per video (`ownPace.musicKind`, newest 200).
- **The plumbing** (`instead.ts`, `video-mute.ts`): the video is muted only once the music really plays, so while
  the browser still waits for a click the teacher is heard. If YouTube's button does not change the mute within
  200 ms the `<video>` element is muted instead. An unmute by hand turns the switch off; YouTube dropping the mute on
  its own is put back. During an ad the music stops and the mute is left alone. Switching FlowQ off, leaving the
  video and closing the tab give the sound back, so YouTube does not remember the video as muted.
- **Saved** as `ownPace.musicInstead` (true/false). The older `ownPace.music` choice is no longer read.
- **The generated engine** below (`engine.ts`, `music.ts`) is no longer used by the card or bundled into it; its
  code and tests stay.

Checked silently on a real video: `scripts/evals/walk-mute-music.mjs`, results in `docs/screenshots/mute-music/`.
**Unverified: how it sounds (nobody listened).**

## The generated engine (not used by the card since 2026-12-06)

## What it sounds like
The music is generated in the browser with the Web Audio API, so there are no audio files and no licence
questions. It plays soft sustained chords that change every 8 to 16 seconds and blend into each other. A low
filter keeps the sound dark and gentle, and a light echo gives it some space. It has no beat. Small random choices
keep it from repeating: usually the next chord in order but sometimes a different one, notes sometimes left out
or moved up an octave, chords of slightly different lengths, and now and then a soft high bell.

Three moods (`moods` in `content.ts`): **Calm** (D major, airy, the default), **Warm** (F major, lower and
rounder) and **Focus** (A minor, sparse and slow, no bells).

It is quiet on purpose: default volume 0.3 on a 0 to 1 slider, with a ceiling (`maxGain`) so the teacher stays
easy to hear. Both values were lowered on 2026-12-02 after Rachel's feedback.

**Unverified: how it sounds.** Nobody has listened to it. The test below measured it without playing it.
All sound settings are in `content.ts` and can be tuned there.

## What the card can use (`index.ts`)
- `startMusic(mood?)`: fades in over about 1 s. Changing the mood while playing blends into the new mood without
  stopping.
- `stopMusic()`: fades out over about 1 s, then stops all sound and puts the audio to sleep (no CPU use while off).
- `setMusicVolume(v)` (0 to 1) and `setMusicMood(mood)`.
- `duckMusic(holdMs?)`: lowers the music to 30% quickly, for example under the spoken "Next: ..." cue. Returns a
  function that brings it back. If `holdMs` is given, it also comes back on its own after that time. Ducks can
  overlap; the music comes back when the last one is released.
- `musicState()`: `off`, `waiting` (see below), `playing` or `stopping`. `onMusicState(listener)` reports
  changes, so the card can show "Music starts when you click".
- `applySavedMusic()`: call once on a video. It applies the saved mood and volume, and starts the music if the
  saved setting is on.
- `setAndSaveMusic({ on?, mood?, volume? })`: for the card's Music switch, mood picker and slider. It changes the
  sound right away and saves the choice.

Every start, stop, volume change and duck is a ramp from the current value. Nothing jumps, so there is never a
click.

## Clicks and keys (the browser's rule)
Chrome keeps a page silent until the person has clicked or pressed a key on it. Before starting, the music
checks `navigator.userActivation.hasBeenActive`. If the page has had a click or key press, it starts now. If not,
it goes to `waiting` and listens for the first `pointerdown` or `keydown` on the page, starts then, and stops
listening. Pressing the card's Music switch is itself a click, so normally the music starts right away. `waiting`
only appears when a saved "on" setting is applied as the page loads. `stopMusic()` during `waiting` cancels it.

## Seeks, speed, holds, leaving
- The music has its own audio context, separate from the `<video>`. Seeks, speed changes, pauses and holds in
  the video have no effect on it.
- When FlowQ is switched off, or the page moves to another video, **the wiring PR must call `stopMusic()`**
  (in the same place the panel resets) so the music fades out. The music feature doesn't watch YouTube's
  navigation itself, because that already lives in playback.
- When the tab closes (`pagehide`), the music stops right away and releases the audio. There is no time for a
  1 s fade as the page goes away, so it fades in 0.05 s, which is still too short to click.
- If chord timers run late (for example in a background tab), the current chord just plays longer. There is never
  a silent gap.

## Saved settings
`chrome.storage.local`, key `ownPace.music`: `{ on, mood, volume }`. This is one global choice, stored on this
computer only. Anything missing or invalid falls back to the defaults in `content.ts` (off, calm, 0.3). The
existing `storage` permission covers this, so `manifest.json` doesn't change.

## How it was checked
- 36 unit tests (`music.test.ts`) with a fake AudioContext that records every scheduled change, fake storage
  and fake timers. They cover: start and stop fades, turning around mid-fade, no clicks (no jump bigger than a
  1 s fade allows at 1 ms steps), volume, mood change, duck (including overlapping ducks), the click-or-key rule,
  closing the tab, and saved settings.
- **Checked on 2026-12-02 on a real YouTube video** (a 20-minute yoga video) in the built-in browser. The music
  bundle was injected into the page (not loaded as an extension). The video was muted, and our music went to a
  silent meter (an analyser) instead of the speakers, so nothing was heard. Results:
  - Before any click the state was `waiting`. One click on the page started it (`playing`, audio context
    `running`).
  - It kept a steady level (RMS 0.003 to 0.006, never dropping to silence) while the video was moved forward
    2 minutes, sped up to 1.5x, and moved back.
  - Duck lowered it to about a third, and releasing brought it back. `stopMusic()` fell to about 10% after
    0.5 s, then to silence, state `off`, audio context `suspended`.

**Unverified:** how it sounds (not listened to); as a loaded extension; whether the default volume is right next
to a real teacher's voice; a background tab over a long time; closing a real tab.
