import { afterEach, describe, expect, it, vi } from "vitest";
import { mirrorSettings } from "./content";
import {
  applySavedMirror,
  isMirrored,
  loadMirror,
  mirrorCss,
  saveMirror,
  setAndSaveMirror,
  setMirror,
  type MirrorDocument,
} from "./mirror";

afterEach(() => vi.unstubAllGlobals());

// ---- A small fake page: a tree of elements, a head, and the one CSS rule shape this feature writes. ----

interface FakeElement {
  tag: string;
  id: string;
  textContent: string | null;
  style: Record<string, string>;
  parent: FakeElement | null;
  children: FakeElement[];
  remove(): void;
}

function el(tag: string, id = "", children: FakeElement[] = []): FakeElement {
  const node: FakeElement = {
    tag,
    id,
    textContent: null,
    style: {},
    parent: null,
    children: [],
    remove() {
      if (node.parent) node.parent.children = node.parent.children.filter((c) => c !== node);
      node.parent = null;
    },
  };
  children.forEach((c) => append(node, c));
  return node;
}

function append(parent: FakeElement, child: FakeElement): void {
  child.remove();
  child.parent = parent;
  parent.children.push(child);
}

const all = (root: FakeElement): FakeElement[] => [root, ...root.children.flatMap(all)];

/** A YouTube-like page: #movie_player holds the video, captions and controls. Our card sits outside it. */
function fakePage() {
  const video = el("video");
  const captions = el("div", "ytp-caption-window-container");
  const controls = el("div", "ytp-chrome-bottom");
  const player = el("div", "movie_player", [el("div", "", [video]), captions, controls]);
  const card = el("div", "own-pace-card");
  const head = el("head");
  const body = el("body", "", [player, card]);
  const root = el("html", "", [head, body]);
  const doc: MirrorDocument & { root: FakeElement } = {
    root,
    head: { appendChild: (node) => append(head, node as FakeElement) },
    createElement: (tag) => el(tag),
    getElementById: (id) => all(root).find((n) => n.id === id) ?? null,
  };
  return { doc, head, player, video, captions, controls, card };
}

/** Whether `node` matches a descendant selector like "#movie_player video" (only #id and tag parts). */
function matches(node: FakeElement, selector: string): boolean {
  const parts = selector.trim().split(/\s+/);
  const fits = (n: FakeElement, part: string) => (part.startsWith("#") ? n.id === part.slice(1) : n.tag === part);
  if (!fits(node, parts[parts.length - 1])) return false;
  let i = parts.length - 2;
  for (let n = node.parent; n && i >= 0; n = n.parent) if (fits(n, parts[i])) i--;
  return i < 0;
}

/** The transform a node ends up with: its inline style, unless a <style> in head sets one with !important. */
function transformOf(doc: { root: FakeElement }, node: FakeElement): string {
  let result = node.style.transform ?? "none";
  for (const style of all(doc.root).filter((n) => n.tag === "style")) {
    const rule = /^(.+?)\s*\{\s*transform:\s*([^;!]+?)\s*!important;\s*\}$/.exec(style.textContent ?? "");
    if (rule && matches(node, rule[1])) result = rule[2];
  }
  return result;
}

// ---- Tests ----

describe("on and off", () => {
  it("on flips the video picture and nothing else", () => {
    const page = fakePage();
    setMirror(true, page.doc);
    expect(isMirrored(page.doc)).toBe(true);
    expect(transformOf(page.doc, page.video)).toBe("scaleX(-1)");
    for (const other of [page.player, page.captions, page.controls, page.card]) {
      expect(transformOf(page.doc, other)).toBe("none");
    }
  });

  it("adds one style element to the head and never writes on the video itself", () => {
    const page = fakePage();
    setMirror(true, page.doc);
    setMirror(true, page.doc);
    expect(page.head.children).toHaveLength(1);
    expect(page.head.children[0].id).toBe(mirrorSettings.styleElementId);
    expect(page.head.children[0].textContent).toBe(mirrorCss);
    expect(page.video.style).toEqual({});
  });

  it("off puts the page back exactly as it was", () => {
    const page = fakePage();
    const before = JSON.stringify(page.doc.root, (k, v) => (k === "parent" ? undefined : v));
    setMirror(true, page.doc);
    setMirror(false, page.doc);
    expect(isMirrored(page.doc)).toBe(false);
    expect(transformOf(page.doc, page.video)).toBe("none");
    expect(JSON.stringify(page.doc.root, (k, v) => (k === "parent" ? undefined : v))).toBe(before);
  });

  it("off when it was never on touches nothing", () => {
    const page = fakePage();
    const spy = vi.spyOn(page.doc.head!, "appendChild");
    setMirror(false, page.doc);
    expect(spy).not.toHaveBeenCalled();
    expect(page.head.children).toHaveLength(0);
  });

  it("does nothing when the page has no head yet", () => {
    const page = fakePage();
    expect(() => setMirror(true, { ...page.doc, head: null })).not.toThrow();
    expect(isMirrored(page.doc)).toBe(false);
  });
});

describe("YouTube changing the page", () => {
  it("flips a new <video> element that replaced the old one", () => {
    const page = fakePage();
    setMirror(true, page.doc);
    const holder = page.video.parent!;
    page.video.remove();
    const newVideo = el("video");
    append(holder, newVideo);
    expect(transformOf(page.doc, newVideo)).toBe("scaleX(-1)");
  });

  it("stays on when moving to another video in the same page", () => {
    const page = fakePage();
    setMirror(true, page.doc);
    // YouTube is a single-page app: a new video replaces the player's insides; the head stays.
    page.player.children.forEach((c) => c.remove());
    const nextVideo = el("video");
    append(page.player, el("div", "", [nextVideo]));
    append(page.player, el("div", "ytp-caption-window-container"));
    expect(isMirrored(page.doc)).toBe(true);
    expect(transformOf(page.doc, nextVideo)).toBe("scaleX(-1)");
  });

  it("still wins over an inline transform YouTube writes on the video", () => {
    const page = fakePage();
    page.video.style.transform = "none";
    setMirror(true, page.doc);
    expect(transformOf(page.doc, page.video)).toBe("scaleX(-1)");
  });

  it("does not flip a video outside the player, such as a preview elsewhere on the page", () => {
    const page = fakePage();
    const preview = el("video");
    append(page.card, preview);
    setMirror(true, page.doc);
    expect(transformOf(page.doc, preview)).toBe("none");
  });
});

// ---- Saved setting ----

/** A stand-in for chrome.storage.local backed by a plain object. */
function stubStorage(initial: Record<string, unknown> = {}): Record<string, unknown> {
  const data: Record<string, unknown> = { ...initial };
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
        set: async (items: Record<string, unknown>) => void Object.assign(data, items),
        remove: async (key: string) => void delete data[key],
      },
    },
  });
  return data;
}

describe("saved setting", () => {
  it("is off by default", async () => {
    stubStorage();
    expect(await loadMirror()).toBe(false);
  });

  it("reads back what was saved, under one global key", async () => {
    const data = stubStorage();
    await saveMirror(true);
    expect(data).toEqual({ [mirrorSettings.storageKey]: true });
    expect(await loadMirror()).toBe(true);
    await saveMirror(false);
    expect(await loadMirror()).toBe(false);
  });

  it.each([["a string", "yes"], ["a number", 1], ["null", null], ["an object", { on: true }]])(
    "ignores %s and stays off",
    async (_label, value) => {
      stubStorage({ [mirrorSettings.storageKey]: value });
      expect(await loadMirror()).toBe(false);
    },
  );

  it("stays off when chrome.storage fails", async () => {
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("quota")) } } });
    expect(await loadMirror()).toBe(false);
  });

  it("applySavedMirror flips the page when the saved choice is on", async () => {
    stubStorage({ [mirrorSettings.storageKey]: true });
    const page = fakePage();
    expect(await applySavedMirror(page.doc)).toBe(true);
    expect(transformOf(page.doc, page.video)).toBe("scaleX(-1)");
  });

  it("applySavedMirror touches nothing when the saved choice is off", async () => {
    stubStorage();
    const page = fakePage();
    expect(await applySavedMirror(page.doc)).toBe(false);
    expect(page.head.children).toHaveLength(0);
  });

  it("setAndSaveMirror changes the page and remembers it", async () => {
    const data = stubStorage();
    const page = fakePage();
    await setAndSaveMirror(true, page.doc);
    expect(isMirrored(page.doc)).toBe(true);
    expect(data[mirrorSettings.storageKey]).toBe(true);
    await setAndSaveMirror(false, page.doc);
    expect(isMirrored(page.doc)).toBe(false);
    expect(data[mirrorSettings.storageKey]).toBe(false);
  });
});
