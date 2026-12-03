// What the popup shows, from the active tab's answer (pure, unit tested in view.test.ts).
import type { PopupReply } from "../../shared/ids";
import { popupContent as c } from "./content";

export type PopupView =
  | { mode: "video"; on: boolean; title: string; switchLabel: string }
  | { mode: "elsewhere"; text: string; findVideo: string };

/** A watch page answers `{ on, title }`; anything else (null, undefined, no content script, junk) is "elsewhere". */
export function readReply(answer: unknown): PopupReply | null {
  if (typeof answer !== "object" || answer === null) return null;
  const { on, title } = answer as Record<string, unknown>;
  if (typeof on !== "boolean") return null;
  return { on, title: typeof title === "string" ? title : "" };
}

export function describePopup(answer: unknown): PopupView {
  const reply = readReply(answer);
  if (!reply) return { mode: "elsewhere", text: c.elsewhere, findVideo: c.findVideo };
  return { mode: "video", on: reply.on, title: reply.title, switchLabel: c.switchLabel };
}
