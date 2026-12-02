import tokens from "../../shared/tokens.css";
import styles from "./panel.css";
import { panelContent } from "./content";

const HOST_ID = "own-pace-panel";

/** Shows the panel on the page. Safe to call more than once. */
export function mountPanel(): void {
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement("div");
  host.id = HOST_ID;
  // Shadow root keeps YouTube's styles out of the panel and ours out of YouTube.
  const root = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = tokens + styles;

  const panel = document.createElement("div");
  panel.className = "panel";
  const title = document.createElement("div");
  title.className = "title";
  title.textContent = panelContent.title;
  const status = document.createElement("div");
  status.className = "status";
  status.textContent = panelContent.ready;
  panel.append(title, status);

  root.append(style, panel);
  document.body.append(host);
}

export function unmountPanel(): void {
  document.getElementById(HOST_ID)?.remove();
}
