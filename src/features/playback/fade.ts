// Fades the <video>'s own volume down and back up around a jump, so a seek sounds like a soft cut,
// not a glitch. It remembers the user's exact level and always puts that back (on up(), restore(),
// a failure or a destroy). If someone else changes the volume mid-fade (the user, or YouTube), it
// stops and leaves their level alone. A fade lasts `fadeMs` of real time even when timers run slow.

/** The part of a <video> the fader touches. */
export interface Fadeable {
  volume: number;
}

export interface Fader {
  /** Fade to silence, then call `then` (at once if already silent). Remembers the user's level first. */
  down(then?: () => void): void;
  /** Fade back up to the remembered level, ending on it exactly. Does nothing if nothing is remembered. */
  up(): void;
  /** Put the remembered level back at once, cancelling any fade. Safe to call any time. */
  restore(): void;
  /** True while the volume is below the user's level because of us. */
  isLowered(): boolean;
}

/** Two volumes this close are the same (browsers round volume a little). */
const SAME = 0.002;

export function createFader(getVideo: () => Fadeable, fadeMs: number, steps: number): Fader {
  /** The user's level while we have it lowered; null when we are not touching the volume. */
  let saved: number | null = null;
  /** The last volume we set, to notice someone else changing it. */
  let lastSet: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pendingThen: (() => void) | undefined;

  function set(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    try {
      getVideo().volume = clamped;
      lastSet = clamped;
    } catch {
      // The element went away; nothing to fade.
    }
  }

  function cancel(): void {
    clearTimeout(timer);
    timer = undefined;
  }

  /** Someone else set the volume since our last step: stop and keep their level. */
  function takenOver(): boolean {
    if (lastSet === null) return false;
    let now: number;
    try {
      now = getVideo().volume;
    } catch {
      return true;
    }
    return Math.abs(now - lastSet) > SAME;
  }

  function letGo(): void {
    cancel();
    saved = null;
    lastSet = null;
    const then = pendingThen;
    pendingThen = undefined;
    then?.();
  }

  function ramp(to: number, done: () => void): void {
    cancel();
    let from: number;
    try {
      from = getVideo().volume;
    } catch {
      done();
      return;
    }
    const count = Math.max(1, Math.round(steps));
    if (fadeMs <= 0 || Math.abs(from - to) <= SAME) {
      set(to);
      done();
      return;
    }
    // By the clock, not by counting steps: when timers run late (a busy page, a throttled background tab), six
    // counted steps would each wait their turn and the quiet patch would grow with them. Going by the time that
    // has really passed, a late timer only makes the fade coarser, never longer than the delay itself.
    const startedAt = Date.now();
    const stepMs = fadeMs / count;
    const stepOnce = (): void => {
      if (takenOver()) return letGo();
      const progress = Math.min(1, (Date.now() - startedAt) / fadeMs);
      set(from + (to - from) * progress);
      if (progress >= 1) {
        timer = undefined;
        done();
      } else timer = setTimeout(stepOnce, stepMs);
    };
    timer = setTimeout(stepOnce, stepMs);
  }

  return {
    down(then) {
      if (saved === null) {
        try {
          saved = getVideo().volume;
        } catch {
          then?.();
          return;
        }
        lastSet = saved;
      } else if (takenOver()) {
        // Changed by someone else while we had it lowered: theirs now; go on without a fade.
        saved = null;
        lastSet = null;
        cancel();
        then?.();
        return;
      }
      pendingThen = then;
      ramp(0, () => {
        const done = pendingThen;
        pendingThen = undefined;
        done?.();
      });
    },
    up() {
      if (saved === null) return;
      if (takenOver()) return letGo();
      const target = saved;
      pendingThen = undefined;
      ramp(target, () => {
        set(target);
        saved = null;
        lastSet = null;
      });
    },
    restore() {
      cancel();
      pendingThen = undefined;
      if (saved !== null && !takenOver()) set(saved);
      saved = null;
      lastSet = null;
    },
    isLowered: () => saved !== null,
  };
}
