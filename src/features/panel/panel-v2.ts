// The v2 card on the YouTube page. A pure view: render(view) draws it, clicks call the handlers.
// The skeleton is built once; render() (about once a second) only updates it in place.
// Words come from content.ts, decisions from view-v2.ts.
// The look follows Rachel's approved mockup (docs/BLUEPRINT.md, Look).
import tokens from "../../shared/tokens.css";
import styles from "./panel-v2.css";
import { PANEL_HOST_ID as HOST_ID } from "../../shared/ids";
import { featureFlags } from "../../shared/flags";
import type { Command, Move, PanelHandlersV2 } from "../../shared/types";
import { SPEEDS } from "../../shared/types";
import {
  cardContent,
  cardSettings,
  editContent,
  momentContent,
  paceModes,
  progressContent,
  speedLabel,
  sessionContent,
  weekCardContent,
  wiringContent,
  preferenceContent,
  hintContent,
  tooltipContent,
} from "./content";
import { createEditList, gripDots } from "./edit-list";
import { swapIn, swapText } from "./swap";
import { attachTooltips, setTip } from "./tooltip";
import type { WeekStatus } from "./week-status";
import { isoDay, shortDayLabel } from "../week";
import { scheduleDays } from "./schedule-days";
import { pressGuard } from "./press-guard";
import { autoFold, autoFoldWait, type AutoFoldInput } from "./auto-fold";
import type { CardOption, CardViewV2, EditAction } from "./edit-view";
import { countdown, cutStage, timelineGeometry } from "./timeline-view";
import { adLine, sessionAdLine, sessionButton, extraWords, type CardAction, type NoticeAnswer } from "./wiring-view";
import { momentSignature, visibleMoment } from "./moment-view";
import { describeProgress } from "./progress-view";
import { installFont } from "./font";
import { dragTo, formatTime, movesSignature, scaleFromCorner } from "./view";
import {
  NO_ACK,
  ackText,
  cardParts,
  describeCard,
  resolveDrawer,
  resolveFeatures,
  rowState,
  updateAck,
  upNextText,
  type CardFeatures,
} from "./view-v2";

/** The card's clicks. The edit list, the switches and the extras (share, classes, music mood) report through the optional last three. */
export interface CardHandlers extends PanelHandlersV2 {
  onEdit?(action: EditAction): void;
  onOption?(option: CardOption, on: boolean): void;
  onAction?(action: CardAction): void;
}

/** Returned by mountPanelV2. `render` also takes the edit list and the switches (CardViewV2). */
export interface CardHandle {
  render(view: CardViewV2): void;
  /** A short confirmation toast at the bottom of the card ("Added to My Week"); it goes by itself. */
  flash(text: string): void;
  /** The inline confirmation under Schedule / Save to Library ("Scheduled for Sat, Dec 5" + "View in My Week →"). */
  weekConfirm(text: string, view?: { date?: string; entry?: string; video?: string }): void;
  /** L15: where the open video already is in My Week; Schedule and Save are offered only when they would add something. */
  weekStatus(status: WeekStatus): void;
  /** Keep the off switch in the player shown even while YouTube hides its controls (pages opened by My Week). */
  keepVisible(on: boolean): void;
  /**
   * The toolbar icon on a video that is already on: hides the card when it shows, shows it (open) when hidden. In
   * fullscreen it opens or puts away the card over the picture. FlowQ keeps running either way.
   */
  toggleShown(): void;
  destroy(): void;
}

let mounted: CardHandle | null = null;

/** Small line icons for the Schedule row, drawn in the text colour. Decorative. */
function icon(name: "calendar" | "bookmark" | "check"): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("icon", `icon-${name}`);
  const paths = {
    calendar: ["M4 6.5h16v13H4z", "M4 10.5h16", "M8.5 3.5v4", "M15.5 3.5v4"],
    bookmark: ["M7 4h10v16l-5-4-5 4z"],
    check: ["M7 12.5l3.2 3L17 9"],
  }[name];
  for (const d of paths) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

/** The fold arrow: a chevron pointing up (fold); turned down by CSS while folded. Decorative. */
function chevronIcon(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("chevron-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M4 10l4-4 4 4");
  svg.append(path);
  return svg;
}

/** The settings gear (it replaced "⋯", which did not read as settings). Drawn in the text colour. Decorative. */
function gearIcon(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("gear-icon");
  const ring = document.createElementNS(ns, "circle");
  ring.setAttribute("cx", "12");
  ring.setAttribute("cy", "12");
  ring.setAttribute("r", "3");
  const teeth = document.createElementNS(ns, "path");
  teeth.setAttribute(
    "d",
    "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  );
  svg.append(ring, teeth);
  return svg;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  // textContent, never innerHTML: move names and titles come from the page and must stay plain text.
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, label?: string): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  return b;
}

/** Writes only what changed, so the once-a-second render touches almost nothing. */
function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
function show(node: HTMLElement | SVGElement, visible: boolean): void {
  if (node instanceof HTMLElement) {
    if (node.hidden === visible) node.hidden = !visible;
  } else node.style.display = visible ? "" : "none";
}
function setAttr(node: Element, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

export interface PanelV2Options {
  /**
   * Optional controls to draw. Each defaults to false: a control whose feature is not built yet is
   * not put on the card at all (see CardFeatures in view-v2.ts).
   */
  features?: Partial<CardFeatures>;
}


/** A small play triangle: the resume control while Wait for me holds. Decorative; the button carries the label. */
function playIcon(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "play-icon");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5z");
  svg.append(path);
  return svg;
}

export function mountPanelV2(handlers: CardHandlers, options: PanelV2Options = {}): CardHandle {
  unmountPanelV2();
  const features = resolveFeatures(options.features);
  const removeFont = installFont();

  const host = document.createElement("div");
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = tokens + styles;

  // --- Skeleton, built once. ---
  const wrap = el("div", "wrap");
  const card = el("section", "card");
  card.setAttribute("aria-label", cardContent.name);

  // Header: the video's cover (with its length on a badge), the creator, "20 min · 12 moves", and the
  // switch on the right. Clicking the rest of the header folds the card. When off, only the switch shows.
  const head = el("header", "head");
  head.title = cardContent.headerTitle;
  const cover = el("span", "cover");
  const thumb = el("img", "thumb");
  thumb.alt = "";
  thumb.draggable = false;
  thumb.decoding = "async";
  thumb.referrerPolicy = "no-referrer";
  // A cover that fails to load leaves nothing behind; the text simply moves left.
  thumb.addEventListener("error", () => {
    cover.dataset.failed = thumb.getAttribute("src") ?? "";
    cover.hidden = true;
  });
  const badge = el("span", "badge");
  cover.append(thumb, badge);
  const headText = el("div", "head-text");
  const creator = el("div", "creator");
  const meta = el("div", "meta");
  // "Mirrored": shown under the title only while Mirror is on (a flipped picture is never a surprise); click = off.
  const mirroredTag = button("mode-tag", editContent.mirroredTag, editContent.mirroredTagLabel);
  mirroredTag.hidden = true;
  const metaRow = el("div", "meta-row");
  metaRow.append(meta, mirroredTag);
  headText.append(creator, metaRow);
  // While off, the switch sits in the player's corner with the name beside it, so it can be found.
  const offLabel = el("span", "off-label", cardContent.name);
  offLabel.setAttribute("aria-hidden", "true");
  const toggle = button("switch", "");
  toggle.setAttribute("role", "switch");
  const track = el("span", "track");
  const knob = el("span", "knob");
  track.append(knob);
  toggle.append(track);
  const voice = el("span", "voice");
  const voiceDot = el("span", "voice-dot");
  const voiceWord = el("span", "voice-word");
  voice.append(voiceDot, voiceWord);
  // "⋯" opens the two quiet switches (Wait for me, Mirror video); only shown while editing a version.
  const prefsBtn = button("prefs-btn", editContent.settingsButton, editContent.settingsLabel);
  prefsBtn.append(gearIcon());
  prefsBtn.setAttribute("aria-expanded", "false");
  setTip(prefsBtn, tooltipContent.settings);
  setTip(toggle, tooltipContent.power);
  // In fullscreen the card is only this small chip in the player's corner, so it never lies on the teacher; a click
  // on its words opens the card, a click on the card's header puts it away again.
  const chipBtn = button("chip-btn", cardContent.chipOpen, cardContent.chipOpenLabel);
  // "Time left in fullscreen" (Rachel's reference): a frosted bar floating on the picture, made of the card's own
  // pieces: the grip dots, the move's name, the countdown digits with "left", and the timeline's played bar under them.
  // Drag it anywhere; drag its corner to make it bigger or smaller. A click does nothing (it never opens the card).
  const ringBox = el("div", "ftimer");
  ringBox.setAttribute("role", "timer");
  const ftGrip = el("span", "grip ftimer-grip");
  ftGrip.append(gripDots());
  const ringName = el("span", "ftimer-name");
  const ftCount = el("span", "count ftimer-count");
  const ringTime = el("span", "count-digits");
  ftCount.append(ringTime, el("span", "count-word", cardContent.left));
  const ftBar = el("span", "ftimer-bar");
  const ftPlayed = el("span", "played ftimer-played");
  ftBar.append(ftPlayed);
  const ftSize = el("span", "ftimer-size");
  ftSize.title = cardContent.fullTimerResize;
  ringBox.title = cardContent.fullTimerMove;
  // × closes only the timer, until this fullscreen ends (the card stays as it was).
  const ftClose = button("ftimer-close", "×", cardContent.fullTimerClose);
  setTip(ftClose, cardContent.fullTimerClose);
  ringBox.append(ftGrip, ringName, ftCount, ftClose, ftBar, ftSize);
  ringBox.hidden = true;
  head.append(cover, headText, offLabel, chipBtn, ringBox);
  if (features.voice) head.append(voice);
  // The fold arrow: folding is only on purpose now (a click anywhere on the header used to fold the whole card).
  const foldBtn = button("fold-btn", "", cardContent.foldLabel);
  foldBtn.append(chevronIcon());
  setTip(foldBtn, cardContent.foldLabel);
  // × hides the whole card; FlowQ keeps running (pauses, cues, edits, progress). The toolbar icon brings it back.
  const closeBtn = button("fold-btn close-btn", "×", cardContent.hideCardLabel);
  setTip(closeBtn, cardContent.hideCardLabel);
  head.append(foldBtn, prefsBtn, toggle, closeBtn);

  // Schedule and Save to Library (docs/design/schedule-card.png): two actions under the header, a compact date
  // picker inside the card, and an inline confirmation. Playback is never touched.
  const weekRow = el("div", "week-row");
  const weekBtns = el("div", "week-btns");
  const scheduleBtn = button("week-btn schedule-btn", "", weekCardContent.scheduleLabel);
  const scheduleWords = el("span", "", weekCardContent.schedule);
  scheduleBtn.append(icon("calendar"), scheduleWords);
  scheduleBtn.setAttribute("aria-expanded", "false");
  const saveBtn = button("week-btn save-btn", "", weekCardContent.saveLabel);
  saveBtn.append(icon("bookmark"), el("span", "", weekCardContent.save));
  // issue 128: "View My Week →" is always there, a plain link; when the video is on a day ahead that day sits beside it
  // ("View My Week → Fri, Dec 4") and the click opens My Week on that card. Replaces L15's quiet "In My Week · …".
  const viewWeekBtn = button("view-week", "", weekCardContent.viewWeekLabel);
  const viewWeekDay = el("span", "view-week-day");
  viewWeekDay.hidden = true;
  const viewWeekWords = el("span", "view-week-text", weekCardContent.viewWeek);
  const viewWeekArrow = el("span", "confirm-arrow", "→");
  viewWeekBtn.append(viewWeekWords, viewWeekArrow, viewWeekDay);
  weekBtns.append(scheduleBtn, saveBtn);
  const picker = el("div", "week-picker");
  picker.setAttribute("role", "group");
  picker.setAttribute("aria-label", weekCardContent.pickerLabel);
  picker.hidden = true;
  const pickerHead = el("div", "picker-head");
  const pickerPrev = button("picker-arrow", "‹", weekCardContent.prevWeek);
  const pickerRange = el("span", "picker-range");
  const pickerNext = button("picker-arrow", "›", weekCardContent.nextWeek);
  pickerHead.append(pickerPrev, pickerRange, pickerNext);
  const pickerDays = el("div", "picker-days");
  picker.append(pickerHead, pickerDays);
  const confirm = el("div", "week-confirm");
  confirm.setAttribute("role", "status");
  confirm.hidden = true;
  const confirmText = el("span", "confirm-text");
  const confirmView = button("confirm-view", "", weekCardContent.viewLabel);
  confirmView.append(el("span", "", weekCardContent.view), el("span", "confirm-arrow", "→"));
  confirm.append(icon("check"), confirmText, confirmView);
  weekRow.append(weekBtns, viewWeekBtn, picker, confirm);
  let pickerOffset = 0;
  let confirmTimer: number | undefined;
  let viewTarget: { date?: string; entry?: string; video?: string } = {};
  let statusAt: { date?: string; entry?: string; video?: string } = {};
  function drawPicker(): void {
    const { days, label } = scheduleDays(isoDay(new Date()), pickerOffset);
    pickerRange.textContent = label;
    pickerPrev.disabled = pickerOffset <= 0;
    pickerDays.replaceChildren(
      ...days.map((d) => {
        const b = button("picker-day", "", weekCardContent.dayLabel(shortDayLabel(d.day)));
        b.dataset.day = d.day;
        b.disabled = d.past;
        b.classList.toggle("is-today", d.isToday);
        b.append(el("span", "picker-weekday", d.weekday), el("span", "picker-date", d.date));
        return b;
      }),
    );
  }
  function openPicker(open: boolean): void {
    picker.hidden = !open;
    setAttr(scheduleBtn, "aria-expanded", String(open));
    if (open) {
      confirm.hidden = true;
      drawPicker();
      (pickerDays.querySelector<HTMLButtonElement>("button:not(:disabled)") ?? pickerNext).focus({ preventScroll: true });
    }
  }
  const body = el("div", "body");
  // Short lines for screen readers only ("Squats moved to place 3 of 12").
  const sayRegion = el("div", "sr-only");
  sayRegion.setAttribute("aria-live", "polite");
  const say = (text: string): void => {
    sayRegion.textContent = "";
    sayRegion.textContent = text;
  };
  // The gear switches the whole card to "Playback settings": Back on the left, × on the right, and under them only
  // the list scrolls, inside a card that keeps its height. Everyday switches live here; "All settings" opens the page.
  const settingsView = el("div", "settings-view");
  settingsView.setAttribute("role", "group");
  settingsView.setAttribute("aria-label", editContent.settingsTitle);
  settingsView.hidden = true;
  const settingsHead = el("div", "settings-head");
  const backBtn = button("settings-back", "", editContent.settingsBackLabel);
  backBtn.append(el("span", "settings-back-arrow", "‹"), el("span", "", editContent.settingsBack));
  setTip(backBtn, editContent.settingsBackLabel);
  const settingsTitle = el("h2", "settings-title", editContent.settingsTitle);
  const settingsClose = button("fold-btn close-btn", "×", cardContent.hideCardLabel);
  setTip(settingsClose, cardContent.hideCardLabel);
  settingsHead.append(backBtn, settingsTitle, settingsClose);
  const prefs = el("div", "prefs");
  const prefGroupMain = el("div", "pref-group");
  const cuesTitle = el("h3", "pref-group-title", editContent.cuesHeading);
  const prefGroupCues = el("div", "pref-group");
  prefGroupCues.setAttribute("role", "group");
  prefGroupCues.setAttribute("aria-label", editContent.cuesHeading);
  const prefDefs: [CardOption, string, string, HTMLElement][] = [
    ["waitForMe", editContent.waitForMe, editContent.waitForMeHint, prefGroupMain],
    ["mirror", editContent.mirror, editContent.mirrorHint, prefGroupMain],
    ["music", wiringContent.music, wiringContent.musicHint, prefGroupMain],
    ["fullTimer", editContent.fullTimer, editContent.fullTimerHint, prefGroupCues],
    ["cues", wiringContent.cues, wiringContent.cuesHint, prefGroupCues],
  ];
  let musicHint: HTMLSpanElement | null = null;
  let musicRow: HTMLElement | null = null;
  const prefSwitches = prefDefs.map(([option, label, hint, group]) => {
    const row = el("label", "pref");
    const words = el("span", "pref-words");
    const hintEl = el("span", "pref-hint", hint);
    if (option === "music") {
      musicHint = hintEl;
      musicRow = row;
    }
    // A switch whose label says it all has no hint line (an empty hint in content.ts).
    words.append(el("span", "pref-label", label));
    if (hint !== "" || option === "music") words.append(hintEl);
    const sw = button("switch small", "");
    sw.setAttribute("role", "switch");
    sw.setAttribute("aria-label", label);
    sw.dataset.option = option;
    const swTrack = el("span", "track");
    swTrack.append(el("span", "knob"));
    sw.append(swTrack);
    row.append(words, sw);
    group.append(row);
    return sw;
  });
  // The music mood, under the Music switch while the music is on: three small choices.
  const moodGroup = el("div", "seg mood");
  moodGroup.setAttribute("role", "group");
  moodGroup.setAttribute("aria-label", wiringContent.moodLabel);
  let moodSignature = "";
  prefGroupMain.append(moodGroup);
  prefs.append(prefGroupMain, cuesTitle, prefGroupCues);
  // Two quiet text links: Share my version, Add to class (which opens a short list of classes under it).
  const prefLinks = el("div", "pref-links");
  const shareBtn = button("text-btn", wiringContent.share, wiringContent.shareLabel);
  const classBtn = button("text-btn", wiringContent.addToClass, wiringContent.addToClassLabel);
  classBtn.setAttribute("aria-expanded", "false");
  // My Week is reached from "My Week →" under Schedule, so the settings view no longer repeats it.
  prefLinks.append(shareBtn, classBtn);
  const classPick = el("div", "class-pick");
  classPick.setAttribute("role", "group");
  classPick.setAttribute("aria-label", wiringContent.pickClass);
  let classSignature = "";
  prefs.append(prefLinks, classPick);
  // "Remove saved preference": only while a preference is saved for this video (acts at once, with Undo).
  // Like the switches, it has its one-line description under its name.
  const removePrefBtn = button("text-btn remove-pref", preferenceContent.remove, preferenceContent.removeHint);
  const removePrefRow = el("div", "pref-action");
  removePrefRow.append(removePrefBtn, el("span", "pref-hint", preferenceContent.removeHint));
  prefs.append(removePrefRow);
  const settingsScroll = el("div", "settings-scroll");
  settingsScroll.append(prefs);
  // "All settings": the options page (the Gemini key now; later the multi-step choices such as a custom chime).
  const settingsFoot = el("div", "settings-foot");
  const settingsBtn = button("text-btn", editContent.allSettings, editContent.allSettingsLabel);
  settingsBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onAction?.({ type: "openSettings" });
  });
  settingsFoot.append(settingsBtn);
  settingsView.append(settingsHead, settingsScroll, settingsFoot);
  // A quiet line ("Link copied", "Use the shared version?") with its answers as text buttons.
  const notice = el("div", "notice");
  notice.setAttribute("role", "status");
  const noticeText = el("span", "notice-text");
  const noticeAnswers = el("span", "notice-answers");
  notice.append(noticeText, noticeAnswers);
  let noticeSignature = "";
  const ack = el("div", "ack");
  ack.setAttribute("role", "status");
  const status = el("p", "status-msg");
  // The one line shown while an ad plays, in place of the move, its progress and its buttons.
  const adMsg = el("p", "status-msg ad-line");
  adMsg.setAttribute("role", "status");
  adMsg.hidden = true;
  // Reading and Cutting: a title and a small line in the move name's place; the timeline under them shows the state
  // (a sliding band, then ticks appearing).
  const loading = el("div", "loading");
  loading.setAttribute("role", "status");
  loading.hidden = true;
  const loadingTitle = el("p", "loading-title", cardContent.readingTitle);
  const loadingHint = el("p", "loading-hint", cardContent.readingHint);
  loading.append(loadingTitle, loadingHint);

  const stage = el("div", "stage");
  const timerRow = el("div", "timer-row");
  const timer = el("span", "timer");
  const extra = el("span", "extra");
  timerRow.append(timer, extra);
  const moveName = el("div", "move-name");
  // A new move is announced to screen readers; the ticking timer is not.
  moveName.setAttribute("aria-live", "polite");
  // "0:24 left": what is left of this move, the digits in the mono face, beside the name.
  const count = el("div", "count");
  const countDigits = el("span", "count-digits");
  count.append(countDigits, el("span", "count-word", cardContent.left));
  const titleRow = el("div", "title-row");
  titleRow.append(moveName, count);
  // The progress while playing: "Move 4 of 12 · about 18 min left" and one slim bar of how far through the practice.
  const progress = el("div", "progress");
  const progressWords = el("div", "progress-words");
  const progressPos = el("span", "progress-pos");
  const progressLeft = el("span", "progress-left");
  progressWords.append(progressPos, progressLeft);
  const progressBar = el("div", "progress-bar");
  progressBar.setAttribute("role", "progressbar");
  progressBar.setAttribute("aria-label", progressContent.barLabel);
  progressBar.setAttribute("aria-valuemin", "0");
  progressBar.setAttribute("aria-valuemax", "100");
  const progressFill = el("div", "progress-fill");
  progressBar.append(progressFill);
  progress.append(progressWords, progressBar);
  const paceLine = el("div", "pace-line");
  const nextLine = el("div", "next-line");
  // While a short removed stretch passes fast and quiet: one muted line in place of the progress ("Skipping Plank…").
  const skipLine = el("div", "skip-line");
  // The calm "Next" moment while the video jumps: "Next" and the move's name over the playing screen, faded in
  // and out (no fade with reduced motion). It keeps its words while fading out. The move name under it is already
  // read out when the move changes, so this layer is not read out again.
  const moment = el("div", "moment");
  moment.setAttribute("aria-hidden", "true");
  const momentWords = el("div", "moment-words");
  const momentLabel = el("div", "moment-label", momentContent.next);
  const momentName = el("div", "moment-name");
  momentWords.append(momentLabel, momentName);
  moment.append(momentWords);
  let momentSig = "";
  stage.append(titleRow, timerRow, progress, skipLine, nextLine, paceLine, moment);

  // The timeline: the whole of my version, a tick where each part starts, the played part in colour and a playhead.
  // At Ready every part is a button over the track (a click plays it); in Reading and Cutting they do nothing.
  const timeline = el("div", "timeline");
  timeline.setAttribute("role", "group");
  timeline.setAttribute("aria-label", cardContent.timelineLabel);
  const line = el("div", "track-line");
  const played = el("div", "played");
  const band = el("div", "band");
  const ticks = el("div", "ticks");
  const hits = el("div", "hits");
  const playhead = el("div", "playhead");
  line.append(played, band, ticks, playhead);
  timeline.append(line, hits);
  let tickSignature = "";
  let partButtons: HTMLButtonElement[] = [];

  // Repeat, the primary "Next: <move> →", and the list icon that shows the list of moves.
  const actions = el("div", "actions");
  const primaryBtn = button("action primary", "", cardContent.nextLabel);
  primaryBtn.dataset.command = "next";
  const primaryLabel = el("span", "primary-label", cardContent.next);
  const primaryArrow = el("span", "primary-arrow", cardContent.nextArrow);
  primaryArrow.setAttribute("aria-hidden", "true");
  primaryBtn.append(primaryLabel, primaryArrow);
  const againBtn = button("action again", cardContent.again, cardContent.againLabel);
  againBtn.dataset.command = "again";
  // "Hold longer +15 s": a quiet button beside Repeat move and Next move while a part plays (and in the countdown it
  // made). Each control's tooltip is the same plain sentence as its accessible label.
  const longerBtn = button("action again longer", wiringContent.longer, wiringContent.longerLabel);
  longerBtn.title = wiringContent.longerLabel;
  const longerHint = el("span", "action-hint", wiringContent.longerHint);
  longerHint.setAttribute("aria-hidden", "true");
  longerBtn.append(longerHint);
  longerBtn.dataset.command = "longer";
  const listBtn = button("list-btn", "", cardContent.listShow);
  listBtn.setAttribute("aria-expanded", "false");
  // "Moves ▾" (the reference card): a word, not an icon to guess; the arrow turns while the list is open.
  listBtn.append(el("span", "list-word", cardContent.movesPill), el("span", "list-caret", "▾"));
  // The small play control: shown only while Wait for me holds at the end of a move, to go on to the next one.
  // There are no big Repeat / Next buttons any more (Rachel, 2026-12-03, #96): a move name or a timeline part plays
  // that move, and the moves follow on by themselves.
  const resumeBtn = button("resume-btn", "", cardContent.nextLabel);
  resumeBtn.append(playIcon());
  resumeBtn.dataset.command = "next";
  actions.append(longerBtn, againBtn, primaryBtn, resumeBtn, listBtn);
  // The saved-preference line sits in the same row, left of the list icon ("Unsaved changes · Update preference").

  const tools = el("div", "tools");
  tools.setAttribute("role", "group");
  tools.setAttribute("aria-label", cardContent.toolsLabel);
  const toolDefs: [Command, string, string][] = [
    ["back", cardContent.back, cardContent.backLabel],
    ["wait", cardContent.wait, cardContent.waitLabel],
    ["longer", cardContent.longer, cardContent.longerLabel],
    ["skip", cardContent.skip, cardContent.skipLabel],
  ];
  const toolBtns = toolDefs.map(([command, text, label]) => {
    const b = button("tool", text, label);
    b.dataset.command = command;
    return b;
  });
  tools.append(...toolBtns);

  const session = el("div", "session");
  const sessionPos = el("span", "session-pos");
  const sessionNext = el("span", "session-next");
  session.append(sessionPos, sessionNext);

  // Pace mode and speed: two small segmented controls.
  const settings = el("div", "settings");
  const paceGroup = el("div", "seg");
  paceGroup.setAttribute("role", "group");
  paceGroup.setAttribute("aria-label", cardContent.paceLabel);
  const paceBtns = paceModes.map(({ mode, label }) => {
    const b = button("seg-btn", label);
    b.dataset.mode = mode;
    return b;
  });
  paceGroup.append(...paceBtns);
  const speedGroup = el("div", "seg");
  speedGroup.setAttribute("role", "group");
  speedGroup.setAttribute("aria-label", cardContent.speedLabel);
  const speedBtns = SPEEDS.map((speed) => {
    const b = button("seg-btn", speedLabel(speed));
    b.dataset.speed = String(speed);
    return b;
  });
  speedGroup.append(...speedBtns);
  if (features.paceModes) settings.append(paceGroup);
  if (features.speed) settings.append(speedGroup);

  const footer = el("div", "footer");
  const micBtn = button("mic-btn", cardContent.voiceToggleOff, cardContent.voiceToggleLabel);
  if (features.voice) footer.append(micBtn);

  // The move list sits on the card under a hairline: a few rows, scrolling inside the card. "All moves"
  // under it opens the whole list (the "drawer") and "Fewer moves" closes it again.
  const drawer = el("div", "drawer");
  const list = el("ol", "list");
  list.setAttribute("aria-label", cardContent.listLabel);
  // "All moves" sits under the list, never over a row.
  const movesBtn = button("moves-btn", cardContent.movesOpen, cardContent.movesOpenLabel);
  movesBtn.setAttribute("aria-expanded", "false");
  const editList = createEditList(
    (action) => handlers.onEdit?.(action),
    say,
    (event) => releaseFocus(event),
    () => {
      needsScroll = false;
      card.classList.toggle("is-row-open", editList.hasOpenRow());
    },
  );
  const listFoot = el("div", "list-foot");
  listFoot.append(movesBtn);
  // The one-time tip at the top of the list (hint-view.ts): one quiet line and ×, which puts it away for good.
  const hintLine = el("div", "hint-line");
  hintLine.setAttribute("role", "note");
  const hintClose = button("hint-close", hintContent.dismiss, hintContent.dismissLabel);
  hintLine.append(el("span", "hint-text", hintContent.text), hintClose);
  hintLine.hidden = true;
  hintClose.addEventListener("click", (event) => {
    releaseFocus(event);
    hintLine.hidden = true;
    handlers.onAction?.({ type: "dismissHint" });
  });
  // The reference card: the list reads clean (name, time, a speed only when changed) with "Edit moves" above it;
  // Edit moves shows the handles, "Speed" over "1× ▾", the copy icon and Skip, and "Done" takes them away again.
  let editingMoves = false;
  const listHead = el("div", "list-head");
  const speedHead = el("span", "speed-head", editContent.speedHead);
  speedHead.setAttribute("aria-hidden", "true");
  const editMovesBtn = button("text-btn edit-moves-btn", editContent.editMoves, editContent.editMovesLabel);
  // "Skip the talking": the one place for this setting (it depends on the video, so it sits on the list, not in the
  // settings view), shown whenever the video has intro, talk or outro, or while it is on.
  const talkChip = button("talk-chip", editContent.skipTalkChip, editContent.skipTalkChipLabel(false));
  const acceptTalkChip = pressGuard(cardSettings.repeatPressMs);
  talkChip.addEventListener("click", (event) => {
    releaseFocus(event);
    if (!acceptTalkChip(event)) return;
    handlers.onOption?.("skipTalk", !(lastView.options?.skipTalk ?? false));
  });
  // While editing, the head reads "Edit moves" (a title) … "Done", as on the reference.
  const editTitle = el("h3", "edit-title", editContent.editTitle);
  listHead.append(editTitle, talkChip, editMovesBtn);
  // Under the list while editing, on one line as the reference: Save as preference (what it does is its tooltip) and
  // Reset to original at the right.
  const editFoot = el("div", "edit-foot");
  // Secondary (the grey of Repeat move): Start is the one black button; saving is for next time.
  const savePrefBtn = button("action again edit-save", editContent.saveAsPreference, preferenceContent.saveHint);
  const savedNote = el("span", "edit-saved", editContent.savedPreference);
  const saveHint = el("span", "edit-save-hint", editContent.saveAsPreferenceHint);
  editFoot.append(savePrefBtn, savedNote, saveHint, editList.reset);
  savePrefBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onAction?.({ type: "preference", what: "save" });
  });
  const acceptEditMoves = pressGuard(cardSettings.repeatPressMs);
  editMovesBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    if (!acceptEditMoves(event)) return;
    editingMoves = !editingMoves;
    render(lastView);
  });
  drawer.append(listHead, hintLine, editList.note, list, editList.list, editFoot, listFoot, editList.layer);

  // Controls for features that do not exist yet are built but never put on the card.
  // The saved-preference line under the buttons: a few quiet words, a small dark button and a text link.
  const prefLine = el("div", "pref-line");
  const prefLineText = el("span", "pref-line-text");
  // issue 128: a small "My version" badge once the card plays the saved preference (was "Saved for this video").
  const prefBadge = el("span", "pref-badge", preferenceContent.badge);
  const prefLineBtn = button("pref-save", "");
  const prefLineLink = button("text-btn pref-link", "");
  prefLine.append(prefLineText, prefBadge, prefLineLink, prefLineBtn);
  actions.insertBefore(prefLine, listBtn);
  body.append(sayRegion, ack, notice, loading, status, adMsg, stage, timeline, actions);
  if (features.extraCommands) body.append(tools);
  if (features.session) body.append(session);
  if (features.paceModes || features.speed) body.append(settings);
  body.append(drawer, footer);
  card.append(head, weekRow, body, settingsView);
  const tips = attachTooltips(card);
  wrap.append(card);
  root.append(style, wrap);

  // --- Where the card lives. ---
  // Off: only the switch, pinned inside the video player's top-right corner (so it never covers the
  // page outside the player, and stays there in fullscreen), left of YouTube's own top-right buttons. It
  // fades with YouTube's own controls when the mouse rests (panel-v2.css), so nothing stays on the picture.
  // On: the card floats over the page. In fullscreen it would lie on the picture, so there it is a small chip
  // in the same corner as the off switch until it is opened (`fullOpen`); opened, it floats inside the
  // fullscreen element, the only thing the browser draws then.
  /** True when the card is the small fullscreen chip. */
  function isChip(): boolean {
    return on && document.fullscreenElement !== null && !fullOpen;
  }
  function playerElement(): HTMLElement | null {
    return document.querySelector<HTMLElement>(cardSettings.playerSelector);
  }
  /** Distance from the player's right edge that clears YouTube's own top-right buttons (px). */
  function playerRightInset(player: HTMLElement): number {
    // The buttons' row can span the whole player, so measure only the buttons that are showing.
    const shown = [...player.querySelectorAll(`${cardSettings.playerTopButtonsSelector} > *`)]
      .map((button) => button.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0);
    if (shown.length === 0) return cardSettings.playerInsetPx;
    const left = Math.min(...shown.map((box) => box.left));
    return Math.max(cardSettings.playerInsetPx, player.getBoundingClientRect().right - left + cardSettings.playerGapPx);
  }
  let placeRetry: ReturnType<typeof setTimeout> | undefined;
  let insetTimer: ReturnType<typeof setInterval> | undefined;
  let reservedInset = 0;
  /** The player's size or YouTube's buttons may have changed: measure the gap afresh. */
  function replace(): void {
    reservedInset = 0;
    place();
  }
  /** Fullscreen began or ended: the card starts as the chip again, and is drawn for its new place. */
  function onFullscreen(): void {
    fullOpen = false;
    timerClosed = false;
    reservedInset = 0;
    render(lastView);
  }
  function place(): void {
    if (timerHeld) return;
    const full = document.fullscreenElement;
    const pinned = !on || isChip() ? playerElement() : null;
    // Pinned in the player only when the player is what is drawn (in fullscreen: it, or something around it).
    const player = pinned && (!full || full.contains(pinned)) ? pinned : null;
    // YouTube may build the player after the card: look again shortly, instead of floating over the page.
    if (!on && !player && placeRetry === undefined) {
      placeRetry = setTimeout(() => {
        placeRetry = undefined;
        place();
      }, cardSettings.playerRetryMs);
    }
    const parent = player ?? (full && !(full instanceof HTMLVideoElement) ? full : document.body);
    wrap.classList.toggle("is-in-player", player !== null);
    // Off: nothing on the video at all (round 2, Rachel). FlowQ is opened from the toolbar icon, so there is no
    // corner switch to learn ("some videos have a switch, some don't"); it shows again once switched on.
    // Hidden by the card's × (or the toolbar icon): gone outside fullscreen; in fullscreen the timer and "Paused" still
    // show, and the card only when opened from the toolbar icon.
    wrap.hidden = !on || (hiddenByUser && document.fullscreenElement === null);
    // The widest gap seen so far is kept, so the switch does not jump when YouTube hides its buttons.
    if (player) {
      reservedInset = Math.max(reservedInset, playerRightInset(player));
      host.style.setProperty("--player-right", `${reservedInset}px`);
    }
    // YouTube shows and hides its top-right buttons (ads, hover, cards), so while the switch sits in the
    // player its place is checked again now and then.
    if (player && insetTimer === undefined) insetTimer = setInterval(place, cardSettings.playerRecheckMs);
    if (!player && insetTimer !== undefined) {
      clearInterval(insetTimer);
      insetTimer = undefined;
    }
    if (host.parentNode === parent) return;
    parent.append(host);
    needsScroll = true;
  }
  /** True when the card, where it stands now, would lie on the video player (narrow window, or dragged there). */
  function coversPlayer(): boolean {
    if (document.fullscreenElement !== null) return false;
    const player = playerElement();
    if (!player) return false;
    const p = player.getBoundingClientRect();
    const c = wrap.getBoundingClientRect();
    if (p.width === 0 || c.width === 0) return false;
    // The card grows downward from its top, so a card starting above the player's bottom covers it once open.
    return c.left < p.right - 1 && c.right > p.left + 1 && c.top < p.bottom - 1;
  }
  document.addEventListener("fullscreenchange", onFullscreen);
  window.addEventListener("resize", replace);
  // Inside the player, a click on the card must not also reach YouTube (play/pause, fullscreen).
  const mouseEvents = ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "wheel", "contextmenu"];
  for (const name of mouseEvents) host.addEventListener(name, (event) => event.stopPropagation());
  // Eval F6: while the mouse is on the card it never folds itself; once the mouse leaves, a playing move may fold it.
  wrap.addEventListener("pointerenter", () => (pointerOnCard = true));
  wrap.addEventListener("pointerleave", () => {
    pointerOnCard = false;
    if (movePlayingSince !== 0) render(lastView);
  });

  // --- State kept between renders. ---
  let on = false;
  /** The card's × (or the toolbar icon) hid it: FlowQ keeps running, nothing of the card shows outside fullscreen. */
  let hiddenByUser = false;
  /** The fullscreen timer's × closed it until this fullscreen ends. */
  let timerClosed = false;
  let collapsed = false;
  /**
   * Eval mode D: in a narrow window (YouTube's one-column layout) the open card would lie on the video. While a move
   * plays it folds itself to its header so the teacher stays visible, and opens again at a hold or Ready. A click on
   * the header opens it anyway, for the rest of that move.
   */
  let autoFolded = false;
  let openedOverVideo = false;
  /** Eval F6: the mouse is on the card (it never folds under the pointer), when the move began, the wait's timer. */
  let pointerOnCard = false;
  let movePlayingSince = 0;
  let autoFoldTimer: number | undefined;
  /** The fullscreen timer's size (dragged by its corner), 1 = as drawn; it starts at `timerScaleStart`. */
  let timerScale = cardSettings.timerScaleStart;
  /** True while the fullscreen timer is being dragged or resized: the periodic re-measure waits, so nothing jumps. */
  let timerHeld = false;
  /** In fullscreen, paused for you: what a click on the chip does (Next / Go); null opens the card. */
  let chipPress: Command | null = null;
  /** In fullscreen: true once the chip was opened into the card. Every fullscreen starts with the chip. */
  let fullOpen = false;
  let drawerOwn = false;
  let drawerPassed: boolean | undefined;
  let listSignature = "";
  let rows: HTMLButtonElement[] = [];
  let rowStates: string[] = [];
  let shownIndex = -1;
  let needsScroll = false;
  /** The edit list's current step (by id), so a reorder does not count as a new current move. */
  let shownStep: string | null = null;
  let ackState = NO_ACK;
  let ackTimer: ReturnType<typeof setTimeout> | undefined;
  let thumbSrc = "";
  let lastView: CardViewV2 = { status: "off", moves: [], voice: "off" };
  /** True while the primary button is a session's own ("Next video: <title>", "Back to My Week"). */
  let lastSessionButton = false;
  /** The short confirmation toast (flash), and when it goes. */
  let flashText = "";
  let flashUntil = 0;
  let flashTimer: number | undefined;
  let prefsOpen = false;

  function buildList(moves: Move[]): void {
    rows = moves.map((move, i) => {
      const item = document.createElement("li");
      const row = button("row", "");
      row.dataset.index = String(i);
      const time = formatTime(move.start);
      row.setAttribute("aria-label", cardContent.jumpLabel(move.name, time));
      const check = el("span", "row-check", "✓");
      check.setAttribute("aria-hidden", "true");
      row.append(el("span", "row-name", move.name), el("span", "row-time", time), check);
      item.append(row);
      return row;
    });
    rowStates = rows.map(() => "");
    list.replaceChildren(...rows.map((row) => row.parentElement as HTMLElement));
    shownIndex = -1;
  }

  /** Centres the current move in the drawer. Sets scrollTop directly so the page itself never scrolls. */
  function scrollToCurrent(editing: boolean): void {
    const scroller = editing ? editList.list : list;
    const row = editing ? editList.currentRow() : rows[shownIndex];
    if (!row || drawer.hidden) return;
    const box = scroller.getBoundingClientRect();
    if (box.height === 0) return;
    const rowBox = row.getBoundingClientRect();
    scroller.scrollTop += rowBox.top - box.top - (box.height - rowBox.height) / 2;
    needsScroll = false;
  }

  /** The music mood, the "Add to class" list and the quiet notice. Rebuilt only when what they show changes. */
  function renderExtras(view: CardViewV2): void {
    // No Music switch while the controller gives none (the music is hidden: `featureFlags.music`).
    if (musicRow) show(musicRow, view.options?.music !== undefined);
    const musicOn = view.options?.music === true;
    if (musicHint) setText(musicHint, view.musicWaiting ? wiringContent.musicWaiting : wiringContent.musicHint);
    const moods = view.moods ?? [];
    const moodSig = moods.map((m) => `${m.id}:${m.label}`).join("|");
    if (moodSig !== moodSignature) {
      moodSignature = moodSig;
      moodGroup.replaceChildren(
        ...moods.map((m) => {
          const b = button("seg-btn", m.label);
          b.dataset.mood = m.id;
          return b;
        }),
      );
    }
    for (const b of moodGroup.querySelectorAll<HTMLButtonElement>("button")) {
      setAttr(b, "aria-pressed", String(b.dataset.mood === view.mood));
    }
    show(moodGroup, musicOn && moods.length > 0);
    const editing = view.options !== undefined;
    // Share and Add to class are drawn only while those extras are on (`featureFlags`).
    show(shareBtn, featureFlags.share);
    show(classBtn, featureFlags.classes);
    show(prefLinks, editing && (featureFlags.share || featureFlags.classes));
    const choices = view.classChoices;
    setAttr(classBtn, "aria-expanded", String(choices !== undefined));
    const classSig = choices ? choices.map((c) => `${c.id}:${c.name}`).join("|") : "-";
    if (classSig !== classSignature) {
      classSignature = classSig;
      const heading = el("span", "class-pick-title", wiringContent.pickClass);
      const items = (choices ?? []).map((c) => {
        const b = button("text-btn", c.name);
        b.dataset.classId = c.id;
        return b;
      });
      classPick.replaceChildren(heading, ...items, button("text-btn", wiringContent.newClass));
    }
    show(classPick, editing && choices !== undefined);
    // A flash ("Added to My Week") shows while no notice of the controller's own needs the place.
    const n = view.notice ?? (Date.now() < flashUntil ? { text: flashText, answers: [] } : undefined);
    const sig = n ? `${n.text}|${n.answers.map((a) => `${a.answer}:${a.label}`).join(",")}` : "";
    if (sig !== noticeSignature) {
      noticeSignature = sig;
      // A notice that changes its line while showing ("Better moves are ready") swaps through the soft blur.
      if (notice.hidden) setText(noticeText, n?.text ?? "");
      else swapText(noticeText, n?.text ?? "");
      noticeAnswers.replaceChildren(
        ...(n?.answers ?? []).map((a) => {
          const b = button("text-btn", a.label);
          b.dataset.answer = a.answer;
          return b;
        }),
      );
    }
    show(notice, on && n !== undefined);
  }

  function render(view: CardViewV2): void {
    lastView = view;
    const now = Date.now();
    const text = describeCard(view);
    const parts = cardParts(text, features);
    const wasOn = on;
    on = text.mode !== "off";
    // Switched on (the toolbar icon on a video): the card shows, whatever was hidden before.
    if (on && !wasOn) hiddenByUser = false;
    place();

    // Switch and header.
    setAttr(toggle, "aria-checked", String(on));
    setAttr(toggle, "aria-label", on ? cardContent.switchOn : cardContent.switchOff);
    // Rachel (2026-12-05, again 2026-12-06): on the open card the switch beside × read as a second close button, so ×
    // is the only one there. The switch stays in the small off pill, where it turns FlowQ on; the toolbar icon turns
    // it off.
    show(toggle, !on);
    const chip = isChip();
    // A move is playing (not Ready, not a hold, not reading): the moment the card must not hide the teacher.
    const movePlaying = on && !chip && text.mode === "playing" && view.ready !== true && cutStage(view.status) === "ready";
    if (!movePlaying) openedOverVideo = false;
    if (!movePlaying) movePlayingSince = 0;
    else if (movePlayingSince === 0) movePlayingSince = now;
    const foldInput: AutoFoldInput = {
      movePlaying,
      openedOverVideo,
      collapsed,
      coversPlayer: movePlaying && coversPlayer(),
      editing: editingMoves && view.status === "ready" && view.edit !== undefined,
      pointerOnCard,
      wasAutoFolded: autoFolded,
      playingForMs: movePlaying ? now - movePlayingSince : 0,
      delayMs: cardSettings.autoFoldDelayMs,
    };
    autoFolded = autoFold(foldInput);
    if (autoFoldTimer !== undefined) clearTimeout(autoFoldTimer);
    autoFoldTimer = undefined;
    const foldWait = autoFoldWait(foldInput);
    if (foldWait !== null) autoFoldTimer = window.setTimeout(() => render(lastView), foldWait + 50);
    // In fullscreen the card is either the chip or open; out of it, folded to its header or open.
    const folded = document.fullscreenElement !== null ? !fullOpen : collapsed || autoFolded;
    card.classList.toggle("is-off", !on);
    card.classList.toggle("is-chip", chip);
    card.classList.toggle("is-collapsed", on && folded && !chip);
    card.classList.toggle("is-auto-folded", autoFolded);
    show(offLabel, !on);
    // Fullscreen while on (Rachel, 2026-12-04): no FlowQ icon sitting on the picture. While a move plays, nothing,
    // unless "Time left in fullscreen" is on (for videos without their own timer). When FlowQ has paused the video
    // for you, one line says so and names what is next; a click on it goes on. A rest between videos shows its time.
    chipPress = null;
    let chipWords = "";
    if (chip) {
      if (text.mode === "hold" && text.primary) {
        chipWords = [cardContent.chipPaused, text.primary.label].join(cardContent.metaSeparator);
        chipPress = text.primary.command;
      } else if (text.mode === "rest") chipWords = text.timerText;
      setText(chipBtn, chipWords);
    }
    // "Time left in fullscreen" while a move plays: the ring instead of a line of words.
    const fullTl = view.timeline;
    const moveLength = fullTl && fullTl.index >= 0 ? (fullTl.lengths[fullTl.index] ?? 0) : 0;
    const ringOn = chip && chipWords === "" && text.mode === "playing" && view.options?.fullTimer === true && !timerClosed && text.moveName !== "" && moveLength > 0;
    if (ringOn && fullTl) {
      const leftSeconds = Math.max(0, moveLength - fullTl.into);
      setText(ringTime, countdown(leftSeconds));
      setText(ringName, text.moveName);
      ftPlayed.style.setProperty("--played", (1 - leftSeconds / moveLength).toFixed(4));
    }
    show(ringBox, ringOn);
    show(chipBtn, chip && !ringOn);
    card.classList.toggle("is-ring", ringOn);
    wrap.classList.toggle("is-timer", ringOn);
    wrap.classList.toggle("is-following", chip && (chipWords !== "" || ringOn));
    wrap.classList.toggle("is-chip-quiet", chip && chipWords === "" && !ringOn);
    const { header } = text;
    if (header.thumbUrl !== thumbSrc) {
      thumbSrc = header.thumbUrl;
      // A new cover gets a fresh chance; the error listener marks it failed and hides it.
      if (thumbSrc) thumb.src = thumbSrc;
      else thumb.removeAttribute("src");
    }
    // Folded by itself over the video: no cover picture, so the header is one slim strip.
    show(cover, on && !chip && !autoFolded && thumbSrc !== "" && cover.dataset.failed !== thumbSrc);
    // The reference card has no badge on the cover: the length is in the line under the title.
    show(badge, false);
    setText(creator, header.title);
    show(creator, header.title !== "");
    // Folded by itself while a move plays: the line under the title names the move, so a glance is enough.
    const metaNow = autoFolded && text.moveName !== "" ? [text.moveName, text.progressText].filter(Boolean).join(cardContent.metaSeparator) : header.meta;
    setText(meta, metaNow);
    show(meta, metaNow !== "");
    setAttr(head, "title", autoFolded ? cardContent.headerOpenTitle : collapsed ? cardContent.headerFoldedTitle : cardContent.headerTitle);
    // The arrow: up to fold, down to open; not shown while the card folds itself over the video or as the chip.
    show(foldBtn, on && !chip && !autoFolded && document.fullscreenElement === null);
    foldBtn.classList.toggle("is-folded", collapsed);
    setAttr(foldBtn, "aria-label", collapsed ? cardContent.unfoldLabel : cardContent.foldLabel);
    setAttr(foldBtn, "aria-expanded", String(!collapsed));
    setTip(foldBtn, collapsed ? cardContent.unfoldLabel : cardContent.foldLabel);
    // The settings view takes the whole card while it is open (never as the chip, folded, or off).
    const options = view.options;
    if (!options || !on || chip) prefsOpen = false;
    const settingsShown = prefsOpen && !folded;
    show(settingsView, settingsShown);
    show(head, !settingsShown);
    card.classList.toggle("is-settings", settingsShown);
    if (!settingsShown && card.style.height) card.style.height = "";
    show(headText, on && !chip);
    show(body, on && !folded && !settingsShown);
    show(weekRow, on && !folded && !chip && !settingsShown);
    show(voice, parts.voice);
    setText(voiceWord, text.voiceWord);
    voice.dataset.state = view.voice;
    show(prefsBtn, on && !chip && options !== undefined);
    show(mirroredTag, on && !chip && options?.mirror === true);
    setAttr(prefsBtn, "aria-expanded", String(settingsShown));
    for (const sw of prefSwitches) setAttr(sw, "aria-checked", String(options?.[sw.dataset.option as CardOption] ?? false));
    renderExtras(view);
    if (!on) {
      show(adMsg, false);
      tips.refresh(-1);
      return;
    }

    // Acknowledgement of the last command, hidden again after cardSettings.ackMs.
    ackState = updateAck(ackState, view.player?.lastCommand, text.speed, now);
    const ackNow = ackText(ackState, now);
    setText(ack, ackNow);
    ack.classList.toggle("is-shown", ackNow !== "");
    if (ackNow !== "" && ackTimer === undefined) {
      ackTimer = setTimeout(() => {
        ackTimer = undefined;
        render(lastView);
      }, ackState.until - now);
    }

    // Message-only states. Editing with every move removed still shows the list, so one can be put back.
    const edit = view.status === "ready" ? view.edit : undefined;
    const isStatus = text.mode === "status";
    // Reading, Cutting or Ready: the title and line of the first two take the move name's place.
    const stageNow = cutStage(view.status);
    const isLoading = stageNow !== "ready";
    card.dataset.cut = stageNow;
    show(loading, isLoading);
    setText(loadingTitle, stageNow === "cutting" ? cardContent.cuttingTitle : cardContent.readingTitle);
    // While Gemini watches a video nothing else could cut, the line says so (the entry point passes it as `message`).
    setText(loadingHint, stageNow === "cutting" ? cardContent.cuttingHint : view.status === "loading" && view.message ? view.message : cardContent.readingHint);
    show(status, isStatus && !isLoading);
    setText(status, edit && view.moves.length === 0 ? editContent.allRemoved : text.statusText);
    status.classList.toggle("is-error", view.status === "error");

    // The stage: one focal point per state.
    card.dataset.mode = text.mode;
    show(stage, !isStatus && !isLoading);
    const words = extraWords(text, view);
    // Ready (#96): nothing has started; the first move's name, "Ready", and Start below.
    const atReady = view.ready === true && !isLoading && !isStatus;
    card.classList.toggle("is-ready", atReady);
    show(timerRow, words.timerRow || atReady);
    setText(timer, atReady ? cardContent.readyText : words.timerText);
    show(extra, text.extraText !== "");
    setText(extra, text.extraText);
    // In the rest screen the timer already says "Rest", so the big name is not repeated.
    show(moveName, text.mode !== "rest");
    setText(moveName, text.moveName);
    show(paceLine, text.paceLine !== "");
    setText(paceLine, text.paceLine);
    // While a move plays: "Up next: <move>", what really plays after it in my order (after a reorder too). Also the
    // rest and finished lines. Not at Ready, not on a hold (the play control names the next move).
    const upNext = !atReady && text.mode === "playing" && text.currentIndex >= 0 ? upNextText(view.moves, text.currentIndex) : "";
    const nextShown = words.rest || upNext !== "" || ((text.mode === "rest" || text.mode === "finished") && text.nextText !== "");
    show(nextLine, nextShown);
    // Wait for me on: the line says so ("Up next: Neck rolls · waits for you"), so the pause is expected.
    const waits = upNext !== "" && view.options?.waitForMe === true ? `${cardContent.metaSeparator}${editContent.waitsForYou}` : "";
    setText(nextLine, words.rest ? words.restLine : upNext ? upNext + waits : text.nextText);
    nextLine.classList.toggle("is-rest", words.rest);
    // The calm moments while playing: the "Next" layer during a jump, the skipping line during a fast skip.
    const shownMoment = visibleMoment(text.mode, view.moment);
    const sig = momentSignature(shownMoment);
    if (sig !== momentSig) {
      momentSig = sig;
      if (shownMoment?.kind === "next") setText(momentName, shownMoment.name);
      if (shownMoment?.kind === "skipping") setText(skipLine, shownMoment.text);
    }
    moment.classList.toggle("is-on", shownMoment?.kind === "next");
    // The words under the layer step out at once, so the old name is never read through the new one.
    stage.classList.toggle("is-moment", shownMoment?.kind === "next");
    const skipping = shownMoment?.kind === "skipping";
    show(skipLine, skipping);
    // The timeline says where you are, so the "Move 4 of 12" line and its bar are not drawn.
    show(progress, false);
    if (text.progressText !== "") {
      const p = describeProgress(text.currentIndex, text.moveCount, view.timeLeft?.left, view.timeLeft?.total);
      setText(progressPos, p.position);
      setText(progressLeft, p.left);
      show(progressLeft, p.left !== "");
      const percent = Math.round(p.fraction * 100);
      setAttr(progressBar, "aria-valuenow", String(percent));
      setAttr(progressBar, "aria-valuetext", p.left ? `${p.position}, ${p.left}` : p.position);
      const fill = p.fraction.toFixed(3);
      if (progressFill.style.getPropertyValue("--fill") !== fill) progressFill.style.setProperty("--fill", fill);
    }

    // The timeline: Reading (a band slides along the empty track), Cutting (the first cut's ticks appear) and
    // Ready (each part is a button). The countdown beside the name is what is left of the current move.
    const geometry = timelineGeometry(view.timeline ?? { lengths: [], index: -1, into: 0 });
    const timelineShown = isLoading || (view.timeline !== undefined && geometry.parts.length > 0 && !isStatus);
    show(timeline, timelineShown);
    show(band, stageNow === "reading");
    const tickSig = `${stageNow}|${geometry.ticks.map((t) => t.toFixed(4)).join(",")}`;
    if (tickSig !== tickSignature) {
      tickSignature = tickSig;
      ticks.replaceChildren(
        ...geometry.ticks.map((at, i) => {
          const tick = el("span", "tick");
          tick.style.setProperty("--at", at.toFixed(4));
          tick.style.setProperty("--i", String(i));
          return tick;
        }),
      );
      partButtons = geometry.parts.map((part, i) => {
        const b = button("part", "", cardContent.jumpToPart(view.moves[i]?.name ?? ""));
        // issue 128: our tooltip, not the native title (which stayed over the move's title with a stale name).
        setTip(b, view.moves[i]?.name ?? "");
        b.dataset.index = String(i);
        b.style.setProperty("--left", part.left.toFixed(4));
        b.style.setProperty("--width", part.width.toFixed(4));
        return b;
      });
      hits.replaceChildren(...partButtons);
    }
    const ready = stageNow === "ready";
    for (const b of partButtons) {
      b.disabled = !ready;
      b.classList.toggle("is-current", ready && Number(b.dataset.index) === text.currentIndex);
    }
    // issue 128: a tooltip shown for an earlier move, or for a part just redrawn, goes away (never a stale name).
    tips.refresh(text.currentIndex);
    const playedNow = ready ? geometry.played.toFixed(4) : "0";
    if (played.style.getPropertyValue("--played") !== playedNow) {
      played.style.setProperty("--played", playedNow);
      playhead.style.setProperty("--played", playedNow);
    }
    show(playhead, ready && text.currentIndex >= 0 && view.ready !== true);
    const countShown = ready && text.mode === "playing" && text.currentIndex >= 0 && view.ready !== true;
    show(count, countShown);
    if (countShown) setText(countDigits, countdown(geometry.moveLeft));

    // In a class rest the two actions are Skip rest (pink) and Stop (quiet); otherwise Repeat and Next. In Reading
    // and Cutting they are drawn but greyed: nothing can be repeated before the moves are cut.
    const sessionDone = Boolean(view.session?.done);
    for (const b of [againBtn, primaryBtn]) b.disabled = isLoading;
    const upcoming = text.currentIndex >= 0 ? view.moves[text.currentIndex + 1] : undefined;
    const playingNext = text.mode === "playing" && !words.rest;
    // A My Week session: after the last kept move (or at the end) "Next video: <title>", while it opens
    // "Opening <title>…", and after the last video "Back to My Week".
    const sess = view.session;
    const atLastMove = text.currentIndex >= 0 && !upcoming && (text.mode === "playing" || text.mode === "hold");
    // YouTube can't play it, or the card could not start on it: the session still goes on from here.
    const stuck = Boolean(view.playerError) || view.status === "error" || view.status === "no-captions";
    const sessionPrimary = sessionButton(sess, text.mode === "finished" || atLastMove, stuck);
    // A My Week session's button ("Next video", "Back to My Week") shows also once the video has finished, when the
    // card otherwise drops its buttons.
    show(actions, parts.actions || words.rest || isLoading || sessionPrimary !== null);
    const primaryText = sessionPrimary
      ? sessionPrimary.text
      : words.rest
      ? wiringContent.skipRest
      : isLoading
        ? cardContent.nextShort
        : playingNext && upcoming
        ? `${cardContent.nextPrefix} ${upcoming.name}`
        : text.mode === "playing"
          ? cardContent.nextShort
          : text.primary.label;
    // The words the button showed before this render: when they end up different, they swap through a soft blur.
    const labelBefore = primaryBtn.hidden ? "" : (primaryLabel.textContent ?? "");
    setText(primaryLabel, primaryText);
    show(primaryArrow, true);
    setAttr(
      primaryBtn,
      "aria-label",
      sessionPrimary
        ? sessionPrimary.label
        : words.rest
        ? wiringContent.skipRestLabel
        : !isLoading && playingNext && upcoming
          ? cardContent.nextToLabel(upcoming.name)
          : text.primary.ariaLabel,
    );
    // At a hold the label may be cut with an ellipsis, so hovering shows the whole of it; while playing, the
    // tooltip says what the quiet button does.
    setAttr(primaryBtn, "title", primaryText);
    primaryBtn.dataset.command = words.rest || sessionPrimary ? "" : text.primary.command;
    primaryBtn.dataset.rest = sessionPrimary ? sessionPrimary.rest : words.rest ? "skip" : "";
    if (sessionPrimary) primaryBtn.disabled = Boolean(sess?.opening);
    primaryBtn.classList.toggle("is-session-next", sessionPrimary !== null);
    lastSessionButton = sessionPrimary !== null;
    // A video that can't play in a workout: nothing to repeat, so the quiet button is Retry (reloads the page).
    const retry = stuck && sessionPrimary?.rest === "skip";
    // The big Repeat / Next pair is gone: the primary shows only for a session's own button (Next video, Back to My
    // Week) or a class rest, the quiet one only as Retry or Stop. While Wait for me holds, a small play control.
    // At Ready the primary button is Start: it begins my version at its first move.
    const startShown = view.ready === true && !isLoading && sessionPrimary === null && !words.rest;
    show(primaryBtn, sessionPrimary !== null || words.rest || startShown);
    if (startShown) {
      setText(primaryLabel, cardContent.start);
      setAttr(primaryBtn, "aria-label", cardContent.startLabel);
      setAttr(primaryBtn, "title", cardContent.startLabel);
      primaryBtn.dataset.command = "next";
      primaryBtn.dataset.rest = "";
    }
    if (labelBefore !== "" && !primaryBtn.hidden && primaryLabel.textContent !== labelBefore) swapIn(primaryLabel);
    const resumeShown = text.mode === "hold" && sessionPrimary === null && !words.rest && !isLoading;
    show(resumeBtn, resumeShown);
    if (resumeShown) {
      const resumeLabel = upcoming ? cardContent.nextToLabel(upcoming.name) : text.primary.ariaLabel;
      setAttr(resumeBtn, "aria-label", resumeLabel);
      setAttr(resumeBtn, "title", resumeLabel);
      resumeBtn.dataset.command = text.primary.command;
    }
    show(againBtn, !sessionDone && (retry || words.rest));
    setText(againBtn, retry ? sessionContent.retry : words.rest ? wiringContent.stopClass : cardContent.again);
    const againLabel = retry ? sessionContent.retryLabel : words.rest ? wiringContent.stopClassLabel : cardContent.againLabel;
    setAttr(againBtn, "aria-label", againLabel);
    setAttr(againBtn, "title", againLabel);
    againBtn.dataset.rest = retry ? "retry" : words.rest ? "stop" : "";
    show(longerBtn, words.longer);
    show(tools, parts.tools);

    // An ad is playing: one plain line instead of the move and its buttons, which could do nothing now. The list
    // under it stays, so the ad is time to get my version ready.
    // The same when YouTube's player shows its own error screen: the card says so instead of a move that is not playing.
    // In a My Week session the line says the video can't play and the "Next video" button stays under it.
    const sessionCantPlay = Boolean(view.playerError) && sessionPrimary !== null;
    const adBase =
      view.status !== "ready" ? "" : sessionCantPlay ? sessionContent.cantPlay : view.playerError ? wiringContent.playerError : adLine(view.ad);
    // A My Week session's first video waiting on an ad: say once that this may happen before each video.
    const adText = sessionAdLine(adBase, view.ad, view.session, sessionContent.adsNote);
    setText(adMsg, adText);
    show(adMsg, adText !== "");
    if (adText !== "") {
      show(stage, false);
      show(timeline, false);
      show(actions, sessionCantPlay);
      show(tools, false);
    }

    // The saved-preference line: only at Ready, never during an ad or a message.
    // Not on a finished session's done screen: "Use original this time" means nothing once the session is over.
    const pref =
      view.status === "ready" && stageNow === "ready" && adText === "" && !isStatus && !view.session?.done ? view.preference : undefined;
    // Saving is for the whole video and for next time: it shows on the card once editing is done, never under the list
    // (where it read as "save this row", Rachel 2026-12-04). Edits themselves take effect at once.
    show(prefLine, pref !== undefined && !(editingMoves && edit !== undefined));
    prefLine.classList.toggle("is-prompt", pref !== undefined && pref.text !== "" && pref.button !== undefined);
    if (pref) show(actions, true);
    show(removePrefRow, view.status === "ready" && view.preferenceSaved === true);
    if (pref) {
      setText(prefLineText, pref.text);
      show(prefLineText, pref.text !== "");
      show(prefBadge, pref.badge === true);
      for (const [b, control] of [[prefLineBtn, pref.button], [prefLineLink, pref.link]] as const) {
        show(b, control !== undefined);
        if (!control) continue;
        setText(b, control.label);
        setAttr(b, "aria-label", control.hint);
        setAttr(b, "title", control.hint);
        b.dataset.what = control.what;
      }
    }

    // Session progress.
    show(session, parts.session);
    setText(sessionPos, text.sessionText);
    // No "Next: <title>" line while the button itself already names the next video (or the session is done).
    show(sessionNext, parts.sessionNext && !lastSessionButton);
    setText(sessionNext, text.sessionNextText);

    // Settings, voice toggle and the drawer.
    show(settings, parts.settings);
    show(paceGroup, parts.paceGroup);
    show(speedGroup, parts.speedGroup);
    for (const b of paceBtns) setAttr(b, "aria-pressed", String(b.dataset.mode === text.paceMode));
    for (const b of speedBtns) setAttr(b, "aria-pressed", String(Number(b.dataset.speed) === text.speed));
    show(footer, parts.footer);
    show(micBtn, parts.mic);
    setText(micBtn, text.voiceOn ? cardContent.voiceToggleOn : cardContent.voiceToggleOff);
    setAttr(micBtn, "aria-pressed", String(text.voiceOn));
    micBtn.disabled = !text.voiceAvailable;

    const drawerState = resolveDrawer(drawerOwn, drawerPassed, view.drawerOpen);
    drawerOwn = drawerState.open;
    drawerPassed = drawerState.lastPassed;
    // The list is always on the card once there are moves; "drawer open" means the whole list shows.
    // The list sits behind the list icon: hidden until it is opened, then the whole list.
    const hasList = parts.list || edit !== undefined;
    // The list is always on the card once there are moves (Rachel: a folded list is no use); no show/hide button.
    const listShown = hasList;
    const movesBtnShown = false;
    const drawerShown = listShown;
    show(listBtn, false);
    listBtn.disabled = isLoading;
    setAttr(listBtn, "aria-expanded", String(listShown));
    setAttr(listBtn, "aria-label", listShown ? cardContent.listHide : cardContent.listShow);
    setAttr(listBtn, "title", listShown ? cardContent.listHide : cardContent.listShow);
    if (drawer.hidden === listShown || card.classList.contains("is-drawer-open") !== drawerShown) needsScroll = true;
    show(drawer, listShown);
    show(movesBtn, movesBtnShown);
    show(list, !edit);
    show(editList.list, edit !== undefined);
    show(listHead, edit !== undefined);
    editList.list.classList.toggle("is-reading", !editingMoves);
    card.classList.toggle("is-editing-moves", edit !== undefined && editingMoves);
    // Eval F5: in Edit moves the notice ("Copy added · Undo") floats just above the list instead of on its bottom
    // rows, so the row just changed and its Restore / Skip stay clickable. It goes back to the card's foot after.
    const noticeHome = edit !== undefined && editingMoves ? drawer : body;
    if (notice.parentNode !== noticeHome) {
      if (noticeHome === drawer) drawer.prepend(notice);
      else body.insertBefore(notice, loading);
    }
    swapText(editMovesBtn, editingMoves ? editContent.done : editContent.editMoves);
    setAttr(editMovesBtn, "aria-label", editingMoves ? editContent.doneLabel : editContent.editMovesLabel);
    setAttr(editMovesBtn, "aria-pressed", String(editingMoves));
    show(speedHead, false);
    show(editTitle, editingMoves);
    // Under the list while editing: Reset to original only. Saving is on the card after editing (the next-time line).
    show(editFoot, edit !== undefined && editingMoves);
    show(savePrefBtn, false);
    setText(savePrefBtn, view.preferenceSaved ? editContent.updatePreference : editContent.saveAsPreference);
    show(saveHint, false);
    show(savedNote, false);
    const talkWords = Object.values(editContent.talkTags) as string[];
    const hasTalkRows = edit?.rows.some((r) => r.tags.some((tag) => talkWords.includes(tag))) ?? false;
    const talkOn = view.options?.skipTalk ?? false;
    show(talkChip, edit !== undefined && !editingMoves && view.options !== undefined && (hasTalkRows || talkOn));
    swapText(talkChip, talkOn ? editContent.skipTalkChipOn : editContent.skipTalkChip);
    setAttr(talkChip, "aria-pressed", String(talkOn));
    setAttr(talkChip, "aria-label", editContent.skipTalkChipLabel(talkOn));
    show(listFoot, edit !== undefined && editingMoves);
    show(editList.reset, edit !== undefined && editingMoves);
    show(hintLine, edit !== undefined && editingMoves && view.hint === true && edit.rows.length > 0);
    if (edit) editList.update(edit);
    else show(editList.note, false);
    card.classList.toggle("is-row-open", edit !== undefined && editList.hasOpenRow());
    card.classList.toggle("is-drawer-open", drawerShown);
    setAttr(movesBtn, "aria-expanded", String(drawerShown));
    setAttr(movesBtn, "aria-label", drawerShown ? cardContent.movesCloseLabel : cardContent.movesOpenLabel);
    setText(movesBtn, drawerShown ? cardContent.movesClose : cardContent.movesOpen);

    // Rebuild the list only when the moves really changed, never on the tick, so its scroll is kept.
    const signature = movesSignature(view.moves);
    if (signature !== listSignature) {
      listSignature = signature;
      buildList(view.moves);
      // The edit list keeps its scroll through a reorder (a drop must not make the list jump); see below.
      if (!edit) needsScroll = true;
    }
    const finished = text.mode === "finished";
    rows.forEach((row, i) => {
      const state = rowState(i, text.currentIndex, finished);
      if (rowStates[i] === state) return;
      rowStates[i] = state;
      row.dataset.state = state;
      if (state === "current") row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    });
    // Scroll only when the current move changed, so the user's own scrolling is left alone.
    if (text.currentIndex !== shownIndex) {
      shownIndex = text.currentIndex;
      if (!edit) needsScroll = true;
    }
    // In the edit list a reorder changes the current move's index but not the move: scroll only for a new move.
    const currentStep = edit ? (editList.currentRow()?.dataset.id ?? null) : null;
    if (edit && currentStep !== shownStep) {
      shownStep = currentStep;
      needsScroll = true;
    }
    if (needsScroll) scrollToCurrent(edit !== undefined);
  }

  /**
   * After a mouse click, give focus back to the page: a focused button would take the next Space,
   * and the user on the mat could never leave a hold. Keyboard users (detail 0) keep their focus.
   */
  function releaseFocus(event: MouseEvent): void {
    if (event.detail > 0 && event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
  }

  toggle.addEventListener("click", (event) => {
    releaseFocus(event);
    // Switching on always opens the full card, even if it was folded on the last video.
    if (!on) collapsed = false;
    handlers.onToggle(!on);
  });
  for (const b of [againBtn, primaryBtn, resumeBtn, longerBtn, ...toolBtns]) {
    b.addEventListener("click", (event) => {
      releaseFocus(event);
      const rest = b.dataset.rest;
      if (rest === "week") handlers.onAction?.({ type: "openWeek" });
      else if (rest === "retry") location.reload();
      else if (rest === "skip" || rest === "stop") handlers.onAction?.({ type: "rest", what: rest });
      else handlers.onCommand(b.dataset.command as Command);
    });
  }
  const acceptSchedule = pressGuard(cardSettings.repeatPressMs);
  scheduleBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    if (!acceptSchedule(event)) return;
    pickerOffset = 0;
    openPicker(scheduleBtn.getAttribute("aria-expanded") !== "true");
  });
  saveBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    openPicker(false);
    handlers.onAction?.({ type: "saveToLibrary" });
  });
  pickerPrev.addEventListener("click", () => {
    pickerOffset = Math.max(0, pickerOffset - 1);
    drawPicker();
  });
  pickerNext.addEventListener("click", () => {
    pickerOffset += 1;
    drawPicker();
  });
  pickerDays.addEventListener("click", (event) => {
    const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button") : null;
    if (!b || b.disabled || !b.dataset.day) return;
    openPicker(false);
    handlers.onAction?.({ type: "schedule", date: b.dataset.day });
  });
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      openPicker(false);
      scheduleBtn.focus({ preventScroll: true });
    }
  });
  viewWeekBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onAction?.({ type: "viewWeek", ...statusAt });
  });
  confirmView.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onAction?.({ type: "viewWeek", ...viewTarget });
  });
  shareBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onAction?.({ type: "share" });
  });
  classBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onAction?.({ type: "pickClass" });
  });
  classPick.addEventListener("click", (event) => {
    const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button") : null;
    if (!b) return;
    releaseFocus(event);
    handlers.onAction?.({ type: "addToClass", classId: b.dataset.classId || null });
  });
  moodGroup.addEventListener("click", (event) => {
    const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button") : null;
    if (!b?.dataset.mood) return;
    releaseFocus(event);
    handlers.onAction?.({ type: "mood", mood: b.dataset.mood });
  });
  for (const b of [prefLineBtn, prefLineLink]) {
    b.addEventListener("click", (event) => {
      const what = b.dataset.what;
      if (what !== "save" && what !== "original" && what !== "mine") return;
      releaseFocus(event);
      handlers.onAction?.({ type: "preference", what });
    });
  }
  removePrefBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    prefsOpen = false;
    handlers.onAction?.({ type: "preference", what: "remove" });
  });
  noticeAnswers.addEventListener("click", (event) => {
    const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button") : null;
    if (!b?.dataset.answer) return;
    releaseFocus(event);
    handlers.onAction?.({ type: "answer", answer: b.dataset.answer as NoticeAnswer });
  });
  for (const b of paceBtns) {
    b.addEventListener("click", (event) => {
      releaseFocus(event);
      handlers.onSettings({ mode: b.dataset.mode as (typeof paceModes)[number]["mode"] });
    });
  }
  for (const b of speedBtns) {
    b.addEventListener("click", (event) => {
      releaseFocus(event);
      handlers.onSettings({ speed: Number(b.dataset.speed) as (typeof SPEEDS)[number] });
    });
  }
  listBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    drawerOwn = !drawerOwn;
    // The controller remembers the choice: the list opens (or not) the same way on the next video.
    handlers.onAction?.({ type: "list", open: drawerOwn });
    render(lastView);
  });
  hits.addEventListener("click", (event) => {
    const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.part") : null;
    if (!b || b.disabled) return;
    releaseFocus(event);
    handlers.onJump(Number(b.dataset.index));
  });
  movesBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    drawerOwn = !drawerOwn;
    render(lastView);
  });
  micBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onVoice(!describeCard(lastView).voiceOn);
  });
  ftClose.addEventListener("click", (event) => {
    event.stopPropagation();
    releaseFocus(event);
    timerClosed = true;
    render(lastView);
  });
  // The fullscreen timer: dragged by any part of it (inside the player), resized by its corner. Never opens the card.
  // Where it stands and its size stay for as long as the page is open.
  // Smooth (Rachel: "拖动特别不丝滑"): a press never means anything else, so it follows from the first pixel (no
  // dead zone and catch-up jump); the pointer is captured (fast moves and the video under it never lose it); while it
  // moves only a transform changes, once per frame, with no transition and no layout; YouTube does not see the moves
  // (it would redraw its controls on each one); and the place is written once, on release.
  ringBox.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target === ftClose) return;
    event.preventDefault();
    event.stopPropagation();
    const sizing = event.target === ftSize;
    const player = wrap.offsetParent?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const box = wrap.getBoundingClientRect();
    const from = { x: event.clientX, y: event.clientY, top: box.top - player.top, right: player.right - box.right, scale: timerScale };
    // Resizing keeps the top-left corner where it is; at the player's right or bottom edge it moves in instead, so it
    // can grow to the player's size wherever it stands.
    const room = { width: player.width, height: player.height };
    let last = { dx: 0, dy: 0 };
    let frame = 0;
    timerHeld = true;
    ringBox.classList.add("is-dragging");
    const sizeTo = (): void => {
      timerScale = scaleFromCorner(from.scale, last, box, room, cardSettings.timerScaleMin, cardSettings.timerScaleMax);
      host.style.setProperty("--timer-scale", timerScale.toFixed(3));
      // Pinned by its right edge: move that edge by what the timer grew, so the left edge stays.
      const k = timerScale / from.scale;
      host.style.setProperty("--timer-right", `${Math.max(0, from.right - box.width * (k - 1)).toFixed(1)}px`);
      host.style.setProperty("--timer-top", `${Math.max(0, Math.min(from.top, player.height - box.height * k)).toFixed(1)}px`);
    };
    const placeAt = (): { top: number; right: number } => ({
      top: dragTo(from.top, last.dy, player.height - box.height),
      right: dragTo(from.right, -last.dx, player.width - box.width),
    });
    const paint = (): void => {
      frame = 0;
      if (sizing) return sizeTo();
      const at = placeAt();
      wrap.style.transform = `translate3d(${from.right - at.right}px, ${at.top - from.top}px, 0)`;
    };
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== event.pointerId) return;
      e.stopPropagation();
      last = { dx: e.clientX - from.x, dy: e.clientY - from.y };
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const drop = (e: PointerEvent): void => {
      if (e.pointerId !== event.pointerId) return;
      e.stopPropagation();
      ringBox.removeEventListener("pointermove", move);
      ringBox.removeEventListener("pointerup", drop);
      ringBox.removeEventListener("pointercancel", drop);
      ringBox.removeEventListener("lostpointercapture", drop);
      ringBox.classList.remove("is-dragging");
      timerHeld = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (last.dx === 0 && last.dy === 0) return;
      if (sizing) return sizeTo();
      // The release writes the place once; the transform goes in the same frame, so nothing jumps.
      const at = placeAt();
      host.style.setProperty("--timer-top", `${at.top.toFixed(1)}px`);
      host.style.setProperty("--timer-right", `${at.right.toFixed(1)}px`);
      wrap.style.transform = "";
    };
    ringBox.addEventListener("pointermove", move);
    ringBox.addEventListener("pointerup", drop);
    ringBox.addEventListener("pointercancel", drop);
    ringBox.addEventListener("lostpointercapture", drop);
    ringBox.setPointerCapture(event.pointerId);
  });

  chipBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    // Paused for you: the click goes on (Next / Go). Otherwise it opens the card.
    if (chipPress) return handlers.onCommand(chipPress);
    fullOpen = true;
    render(lastView);
  });
  function onClose(event: MouseEvent): void {
    event.stopPropagation();
    releaseFocus(event);
    if (document.fullscreenElement !== null) fullOpen = false;
    else hiddenByUser = true;
    // Brought back later, the card opens on the workout, not on its settings.
    prefsOpen = false;
    card.style.height = "";
    place();
    render(lastView);
  }
  closeBtn.addEventListener("click", onClose);
  settingsClose.addEventListener("click", onClose);
  foldBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    releaseFocus(event);
    collapsed = !collapsed;
    render(lastView);
  });
  mirroredTag.addEventListener("click", (event) => {
    event.stopPropagation();
    releaseFocus(event);
    handlers.onOption?.("mirror", false);
  });
  /** Opens or closes the settings view. Opening keeps the card's height from the follow-along view (never under
   *  cardSettings.settingsMinHeightPx; the CSS max-height still caps it to the window), so the card does not jump. */
  function openSettingsView(open: boolean, byKey: boolean): void {
    if (open === prefsOpen) return;
    if (open) {
      const h = Math.max(card.getBoundingClientRect().height, cardSettings.settingsMinHeightPx);
      card.style.height = `${Math.round(h)}px`;
    }
    prefsOpen = open;
    render(lastView);
    settingsScroll.scrollTop = 0;
    // From the keyboard, focus follows the view; a mouse click leaves no focus ring.
    if (byKey) (open ? backBtn : prefsBtn).focus({ preventScroll: true });
  }
  prefsBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    openSettingsView(!prefsOpen, event.detail === 0);
  });
  backBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    openSettingsView(false, event.detail === 0);
  });
  settingsView.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    openSettingsView(false, true);
  });
  for (const sw of prefSwitches) {
    sw.addEventListener("click", (event) => {
      event.preventDefault();
      releaseFocus(event);
      const option = sw.dataset.option as CardOption;
      handlers.onOption?.(option, !(lastView.options?.[option] ?? false));
    });
  }
  // One listener for the whole list instead of one per row.
  list.addEventListener("click", (event) => {
    const row = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.row") : null;
    if (!row) return;
    if (event.detail > 0) row.blur();
    handlers.onJump(Number(row.dataset.index));
  });

  // Header: a short press folds or unfolds the card, a longer move drags it. The position is two
  // CSS variables on the host.
  head.addEventListener("pointerdown", (event) => {
    if (!on || isChip() || event.button !== 0 || (event.target instanceof Element && event.target.closest("button"))) return;
    const box = card.getBoundingClientRect();
    const from = { x: event.clientX, y: event.clientY, top: box.top, right: window.innerWidth - box.right };
    let dragged = false;
    const drag = (e: PointerEvent): void => {
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (!dragged && Math.hypot(dx, dy) < cardSettings.dragThresholdPx) return;
      dragged = true;
      const top = dragTo(from.top, dy, window.innerHeight - cardSettings.dragKeepVisiblePx);
      const right = dragTo(from.right, -dx, window.innerWidth - box.width);
      host.style.setProperty("--card-top", `${top}px`);
      host.style.setProperty("--card-right", `${right}px`);
    };
    const drop = (): void => {
      head.removeEventListener("pointermove", drag);
      head.removeEventListener("pointerup", drop);
      head.removeEventListener("pointercancel", drop);
      if (!dragged) {
        // In fullscreen a click puts the card away as the chip; elsewhere it folds to its header.
        if (document.fullscreenElement !== null) fullOpen = !fullOpen;
        // Folded by itself over the video: open it for this move; a second click lets it fold again.
        else if (autoFolded) openedOverVideo = true;
        else if (openedOverVideo) openedOverVideo = false;
        // Folded by hand: the header opens it again. Open: a click does nothing (the fold arrow folds it).
        else if (collapsed) collapsed = false;
        render(lastView);
      }
    };
    head.addEventListener("pointermove", drag);
    head.addEventListener("pointerup", drop);
    head.addEventListener("pointercancel", drop);
    head.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  const handle: CardHandle = {
    render,
    weekConfirm(text: string, view?: { date?: string; entry?: string; video?: string }): void {
      viewTarget = view ?? {};
      setText(confirmText, text);
      show(confirmView, view !== undefined);
      picker.hidden = true;
      setAttr(scheduleBtn, "aria-expanded", "false");
      confirm.hidden = false;
      if (confirmTimer !== undefined) clearTimeout(confirmTimer);
      // It stays long enough to read and to click "View in My Week", then goes.
      confirmTimer = window.setTimeout(() => (confirm.hidden = true), cardSettings.weekConfirmMs);
    },
    weekStatus(status: WeekStatus): void {
      statusAt = status.date ? { date: status.date, ...(status.entry ? { entry: status.entry } : {}) } : status.video ? { video: status.video } : {};
      // On a day: one grey bar, "Scheduled for today" (still opens the day picker) … "My Week ↗" (the reference).
      const scheduled = status.day !== "";
      weekRow.classList.toggle("is-scheduled", scheduled);
      setText(scheduleWords, scheduled ? weekCardContent.scheduledOn(status.day) : weekCardContent.schedule);
      setAttr(scheduleBtn, "aria-label", scheduled ? weekCardContent.scheduledOnLabel(status.day) : weekCardContent.scheduleLabel);
      setText(viewWeekWords, scheduled ? weekCardContent.myWeek : weekCardContent.viewWeek);
      setText(viewWeekArrow, scheduled ? "↗" : "→");
      setText(viewWeekDay, status.day);
      show(viewWeekDay, false);
      setAttr(viewWeekBtn, "aria-label", status.day ? weekCardContent.viewWeekOnLabel(status.day) : weekCardContent.viewWeekLabel);
      show(saveBtn, status.offerSave);
    },
    toggleShown(): void {
      if (document.fullscreenElement !== null) fullOpen = !fullOpen;
      else if (hiddenByUser) {
        hiddenByUser = false;
        collapsed = false;
        openedOverVideo = true;
      } else hiddenByUser = true;
      place();
      render(lastView);
    },
    keepVisible(on: boolean): void {
      wrap.classList.toggle("keep-shown", on);
    },
    flash(text: string): void {
      flashText = text;
      flashUntil = Date.now() + cardSettings.flashMs;
      render(lastView);
      if (flashTimer !== undefined) clearTimeout(flashTimer);
      // Drawn away even when nothing else redraws the card (a paused video).
      flashTimer = window.setTimeout(() => render(lastView), cardSettings.flashMs + 50);
    },
    destroy(): void {
      if (flashTimer !== undefined) clearTimeout(flashTimer);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("resize", replace);
      if (placeRetry !== undefined) clearTimeout(placeRetry);
      if (insetTimer !== undefined) clearInterval(insetTimer);
      if (ackTimer !== undefined) clearTimeout(ackTimer);
      editList.destroy();
      tips.destroy();
      removeFont();
      host.remove();
      if (mounted === handle) mounted = null;
    },
  };
  mounted = handle;
  render(lastView);
  return handle;
}

/** Removes the card. Safe to call when there is none. */
export function unmountPanelV2(): void {
  mounted?.destroy();
  mounted = null;
  // Also clears a v1 panel or one left by an older copy of the script (they share the host id).
  document.getElementById(HOST_ID)?.remove();
}
