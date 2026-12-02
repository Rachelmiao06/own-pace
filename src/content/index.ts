// Entry point of the content script. Keep it thin: it only assembles features.
import { mountPanel, unmountPanel } from "../features/panel/panel";

function onPage(): void {
  if (location.pathname === "/watch") mountPanel();
  else unmountPanel();
}

// YouTube changes pages without reloading; it fires this event after each navigation.
document.addEventListener("yt-navigate-finish", onPage);
onPage();
