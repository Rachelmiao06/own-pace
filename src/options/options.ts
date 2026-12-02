// The options page: paste an Anthropic API key, save it on this computer, or remove it.
// The key goes to chrome.storage.local through src/lib/ai.ts and nowhere else.
import { getApiKey, removeApiKey, saveApiKey } from "../lib/ai";
import { describeKey, optionsText } from "./content";

const input = document.getElementById("key") as HTMLInputElement;
const saveButton = document.getElementById("save") as HTMLButtonElement;
const removeButton = document.getElementById("remove") as HTMLButtonElement;
const state = document.getElementById("state") as HTMLElement;
const notice = document.getElementById("notice") as HTMLElement;

async function showState(): Promise<void> {
  const key = await getApiKey();
  state.textContent = describeKey(key);
  removeButton.hidden = key === null;
}

/** Runs one action and reports the result; a storage failure shows a plain message instead of nothing. */
async function run(action: () => Promise<string>): Promise<void> {
  try {
    notice.textContent = await action();
    await showState();
  } catch {
    notice.textContent = optionsText.failed;
  }
}

saveButton.addEventListener("click", () =>
  run(async () => {
    const value = input.value.trim();
    if (value === "") return optionsText.empty;
    await saveApiKey(value);
    // Clear the box so the key does not stay readable on screen.
    input.value = "";
    return optionsText.saved;
  }),
);

removeButton.addEventListener("click", () =>
  run(async () => {
    await removeApiKey();
    return optionsText.removed;
  }),
);

void run(async () => "");
