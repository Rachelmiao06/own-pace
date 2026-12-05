import { describe, expect, it, vi } from "vitest";
import { isCutOffError, retireWhenCutOff, type OrphanEnv } from "./orphan";

function fakeEnv(id: string | undefined) {
  const listeners: Record<string, ((e: Event) => void)[]> = {};
  let tick: (() => void) | null = null;
  const state = { id };
  const env: OrphanEnv = {
    runtimeId: () => state.id,
    addEventListener: (type, l) => (listeners[type] ??= []).push(l),
    setInterval: (run) => ((tick = run), 1),
    clearInterval: () => (tick = null),
  };
  return { env, state, fire: (type: string, e: Event) => listeners[type]?.forEach((l) => l(e)), tick: () => tick?.() };
}

describe("an old copy of the content script after Unrush is reloaded", () => {
  it("recognises the cut-off error and nothing else", () => {
    expect(isCutOffError(new Error("Extension context invalidated."))).toBe(true);
    expect(isCutOffError("Error: Extension context invalidated.")).toBe(true);
    expect(isCutOffError(new Error("Network error"))).toBe(false);
    expect(isCutOffError(undefined)).toBe(false);
  });

  it("retires once when the extension goes away, not before", () => {
    const f = fakeEnv("abc");
    const retire = vi.fn();
    retireWhenCutOff(retire, f.env);
    f.tick();
    expect(retire).not.toHaveBeenCalled();
    f.state.id = undefined;
    f.tick();
    f.tick();
    expect(retire).toHaveBeenCalledTimes(1);
  });

  it("keeps the cut-off failure out of the console and retires at once; other failures are left alone", () => {
    const f = fakeEnv("abc");
    const retire = vi.fn();
    retireWhenCutOff(retire, f.env);
    const other = { reason: new Error("boom"), preventDefault: vi.fn() } as unknown as Event;
    f.fire("unhandledrejection", other);
    expect((other as unknown as { preventDefault: () => void }).preventDefault).not.toHaveBeenCalled();
    const cut = { reason: new Error("Extension context invalidated."), preventDefault: vi.fn() } as unknown as Event;
    f.fire("unhandledrejection", cut);
    expect((cut as unknown as { preventDefault: () => void }).preventDefault).toHaveBeenCalled();
    expect(retire).toHaveBeenCalledTimes(1);
  });
});
