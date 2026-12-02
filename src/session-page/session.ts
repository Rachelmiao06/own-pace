// The "Build my session" page (public/session.html): name a session, paste links, set each video's pace,
// save it in chrome.storage.local, and start it in a new tab. Logic lives in src/features/session;
// this file only keeps the page's current session and draws it with createElement/textContent.
import { SPEEDS, type PaceMode, type Session, type Speed } from "../shared/types";
import {
  MODE_LABELS,
  REST_CHOICES,
  restLabel,
  sessionText,
  speedLabel,
} from "../features/session/content";
import {
  addVideos,
  createSession,
  itemLabel,
  moveItem,
  removeItem,
  renameSession,
  updateItem,
  type ItemChange,
} from "../features/session/model";
import { startUrl } from "../features/session/runner";
import { createSessionStore } from "../features/session/store";
import { fetchTitle } from "../features/session/titles";
import { parseLinks } from "../features/session/urls";
import { hasChanges, newSessionId, savedLabel } from "./view";

const store = createSessionStore();

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const nameInput = $<HTMLInputElement>("name");
const linksInput = $<HTMLTextAreaElement>("links");
const addButton = $<HTMLButtonElement>("add");
const errorList = $<HTMLUListElement>("errors");
const itemList = $<HTMLOListElement>("items");
const savedList = $<HTMLUListElement>("saved");
const newButton = $<HTMLButtonElement>("new");
const saveButton = $<HTMLButtonElement>("save");
const startButton = $<HTMLButtonElement>("start");
const deleteButton = $<HTMLButtonElement>("delete");
const status = $<HTMLElement>("status");

/** The session being edited, and the version last saved (null if never saved). */
let current: Session = createSession(newSessionId(), new Date());
let saved: Session | null = null;
let savedSessions: Session[] = [];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const node: HTMLElementTagNameMap[K] = document.createElement(tag);
  Object.assign(node, props);
  if (text !== undefined) node.textContent = text;
  return node;
}

function say(message: string): void {
  status.textContent = message;
}

/** Runs a storage action; a failure shows a plain message instead of nothing. */
async function guarded(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch {
    say(sessionText.failed);
  }
}

// ---- drawing ------------------------------------------------------------------------------------

function select<T extends string | number>(
  id: string,
  labelText: string,
  options: readonly T[],
  value: T,
  label: (v: T) => string,
  onChange: (v: T) => void,
): HTMLElement {
  const wrap = el("div");
  wrap.append(el("label", { htmlFor: id }, labelText));
  const box = el("select", { id });
  for (const option of options) {
    box.append(el("option", { value: String(option), selected: option === value }, label(option)));
  }
  box.addEventListener("change", () => {
    const picked = options.find((o) => String(o) === box.value);
    if (picked !== undefined) onChange(picked);
  });
  wrap.append(box);
  return wrap;
}

/** Draws the list. `focus` names a control to focus afterwards, so keyboard users keep their place. */
function renderItems(focus?: { index: number; control: string }): void {
  itemList.replaceChildren();
  if (current.items.length === 0) {
    itemList.append(el("li", { className: "empty" }, "No videos yet. Paste a link above."));
  }
  current.items.forEach((item, index) => {
    const label = itemLabel(item);
    const li = el("li", { className: "item" });
    const head = el("div", { className: "item-head" });
    head.append(el("span", { className: "item-number", ariaHidden: "true" }, String(index + 1)));
    const names = el("div");
    names.append(el("div", { className: "item-title" }, label));
    if (item.title) names.append(el("div", { className: "item-id muted" }, item.videoId));
    head.append(names);
    li.append(head);

    const change = (c: ItemChange): void => {
      current = updateItem(current, index, c);
      markDirty();
    };
    const settings = el("div", { className: "item-settings" });
    settings.append(
      select<PaceMode>(`mode-${index}`, "Pace", ["wait", "flow", "play"], item.settings.mode, (m) => MODE_LABELS[m], (mode) =>
        change({ mode }),
      ),
      select<Speed>(`speed-${index}`, "Speed", SPEEDS, item.settings.speed, speedLabel, (speed) => change({ speed })),
      select<number>(`rest-${index}`, "Rest after", REST_CHOICES, item.restAfter, restLabel, (restAfter) =>
        change({ restAfter }),
      ),
    );
    li.append(settings);

    const row = el("div", { className: "row" });
    const button = (control: string, text: string, aria: string, disabled: boolean, onClick: () => void) => {
      const b = el("button", { type: "button", className: "small", disabled }, text);
      b.dataset.control = control;
      b.setAttribute("aria-label", aria);
      b.addEventListener("click", onClick);
      row.append(b);
      return b;
    };
    const last = current.items.length - 1;
    button("up", "Up", `Move ${label} up`, index === 0, () => {
      current = moveItem(current, index, -1);
      markDirty();
      renderItems({ index: index - 1, control: index - 1 === 0 ? "down" : "up" });
    });
    button("down", "Down", `Move ${label} down`, index === last, () => {
      current = moveItem(current, index, 1);
      markDirty();
      renderItems({ index: index + 1, control: index + 1 === last ? "up" : "down" });
    });
    button("remove", "Remove", `Remove ${label}`, false, () => {
      current = removeItem(current, index);
      markDirty();
      if (current.items.length === 0) {
        renderItems();
        linksInput.focus();
      } else {
        renderItems({ index: Math.min(index, current.items.length - 1), control: "remove" });
      }
    });
    li.append(row);
    itemList.append(li);
  });
  if (focus) {
    const target = itemList.children[focus.index]?.querySelector<HTMLElement>(`[data-control="${focus.control}"]`);
    target?.focus();
  }
  startButton.disabled = current.items.length === 0;
}

function renderSaved(): void {
  savedList.replaceChildren();
  if (savedSessions.length === 0) {
    savedList.append(el("li", { className: "muted" }, "Nothing saved yet."));
  }
  for (const session of savedSessions) {
    const li = el("li");
    const b = el("button", { type: "button" }, savedLabel(session));
    if (session.id === current.id) b.setAttribute("aria-current", "true");
    b.addEventListener("click", () => open(session));
    li.append(b);
    savedList.append(li);
  }
  deleteButton.disabled = saved === null;
}

function renderAll(): void {
  nameInput.value = current.name;
  errorList.replaceChildren();
  renderItems();
  renderSaved();
}

// ---- actions ------------------------------------------------------------------------------------

function markDirty(): void {
  if (hasChanges(saved, current)) say("Not saved yet.");
  else say("");
}

function confirmLeave(): boolean {
  return !hasChanges(saved, current) || window.confirm("This session has changes that are not saved. Leave them?");
}

function open(session: Session): void {
  if (session.id === current.id || !confirmLeave()) return;
  current = session;
  saved = session;
  history.replaceState(null, "", `?id=${encodeURIComponent(session.id)}`);
  renderAll();
  say("");
  void fillTitles();
}

/** Asks oEmbed for every title still missing; each one found is drawn as soon as it arrives. */
async function fillTitles(): Promise<void> {
  const missing = [...new Set(current.items.filter((i) => i.title === "").map((i) => i.videoId))];
  await Promise.all(
    missing.map(async (videoId) => {
      const title = await fetchTitle(videoId);
      if (!title) return;
      const wasClean = !hasChanges(saved, current);
      current.items.forEach((item, index) => {
        if (item.videoId === videoId && item.title === "") current = updateItem(current, index, { title });
      });
      // A title alone is not a user edit: if nothing else changed, store it quietly so the page stays "saved".
      if (wasClean && saved) await guarded(async () => void (saved = await store.save(current)));
      renderItems();
    }),
  );
}

function addFromBox(): void {
  const text = linksInput.value;
  if (text.trim() === "") {
    say(sessionText.empty);
    return;
  }
  const { videoIds, errors } = parseLinks(text);
  current = addVideos(current, videoIds);
  errorList.replaceChildren(
    ...errors.map((e) => {
      const li = el("li");
      li.append(el("code", {}, e.line), document.createTextNode(`: ${e.error}`));
      return li;
    }),
  );
  // Keep only the lines that failed in the box, so they can be fixed and added again.
  linksInput.value = errors.map((e) => e.line).join("\n");
  renderItems();
  if (videoIds.length > 0) {
    say(`${sessionText.added(videoIds.length)} ${hasChanges(saved, current) ? "Not saved yet." : ""}`.trim());
    void fillTitles();
  } else {
    say("");
  }
}

async function save(): Promise<boolean> {
  let ok = false;
  await guarded(async () => {
    current = await store.save(current);
    saved = current;
    savedSessions = await store.list();
    history.replaceState(null, "", `?id=${encodeURIComponent(current.id)}`);
    renderSaved();
    say(sessionText.saved);
    ok = true;
  });
  return ok;
}

nameInput.addEventListener("input", () => {
  current = renameSession(current, nameInput.value);
  markDirty();
});
addButton.addEventListener("click", addFromBox);
linksInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    addFromBox();
  }
});
saveButton.addEventListener("click", () => void save());

startButton.addEventListener("click", async () => {
  const url = startUrl(current);
  if (!url) {
    say(sessionText.noItems);
    return;
  }
  // The video page reads the session from storage, so it must be saved before the tab opens.
  if (!(await save())) return;
  const tab = window.open(url, "_blank");
  if (!tab) {
    say(sessionText.popupBlocked);
    return;
  }
  tab.opener = null; // YouTube gets no handle back to this page
  say("Started in a new tab.");
});

deleteButton.addEventListener("click", async () => {
  if (!saved || !window.confirm(`Delete "${savedLabel(saved)}"? This cannot be undone.`)) return;
  await guarded(async () => {
    await store.delete(saved!.id);
    savedSessions = await store.list();
    current = createSession(newSessionId(), new Date());
    saved = null;
    history.replaceState(null, "", location.pathname);
    renderAll();
    say(sessionText.removed);
    nameInput.focus();
  });
});

newButton.addEventListener("click", () => {
  if (!confirmLeave()) return;
  current = createSession(newSessionId(), new Date());
  saved = null;
  history.replaceState(null, "", location.pathname);
  renderAll();
  say("");
  nameInput.focus();
});

window.addEventListener("beforeunload", (event) => {
  if (hasChanges(saved, current)) event.preventDefault();
});

// ---- start --------------------------------------------------------------------------------------

void guarded(async () => {
  savedSessions = await store.list();
  // ?id=<sessionId> opens that session (the address is updated on save, so a reload keeps it).
  const wanted = new URLSearchParams(location.search).get("id");
  const found = wanted ? savedSessions.find((s) => s.id === wanted) : undefined;
  if (found) {
    current = found;
    saved = found;
  }
  renderAll();
  void fillTitles();
});
renderAll();
