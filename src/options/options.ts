// The options page: paste a Gemini key and/or an Anthropic key, save it on this computer, test it, or remove it.
// A key goes to chrome.storage.local through src/lib/gemini.ts or src/lib/ai.ts and nowhere else; "Test key"
// sends it only to Google, with one tiny question.
import { getApiKey, removeApiKey, saveApiKey } from "../lib/ai";
import { getGeminiKey, removeGeminiKey, saveGeminiKey, testGeminiKey } from "../lib/gemini";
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

// --- Gemini ---------------------------------------------------------------------------------------------------
const geminiInput = document.getElementById("gemini-key") as HTMLInputElement;
const geminiSave = document.getElementById("gemini-save") as HTMLButtonElement;
const geminiTest = document.getElementById("gemini-test") as HTMLButtonElement;
const geminiRemove = document.getElementById("gemini-remove") as HTMLButtonElement;
const geminiState = document.getElementById("gemini-state") as HTMLElement;
const geminiNotice = document.getElementById("gemini-notice") as HTMLElement;

async function showGeminiState(): Promise<void> {
  const key = await getGeminiKey();
  geminiState.textContent = key ? describeKey(key) : optionsText.gemini.noKey;
  geminiRemove.hidden = key === null;
}

async function runGemini(action: () => Promise<string>): Promise<void> {
  try {
    geminiNotice.textContent = await action();
    await showGeminiState();
  } catch {
    geminiNotice.textContent = optionsText.failed;
  }
}

geminiSave.addEventListener("click", () =>
  runGemini(async () => {
    const value = geminiInput.value.trim();
    if (value === "") return optionsText.empty;
    await saveGeminiKey(value);
    geminiInput.value = "";
    return optionsText.saved;
  }),
);

geminiRemove.addEventListener("click", () =>
  runGemini(async () => {
    await removeGeminiKey();
    return optionsText.removed;
  }),
);

// Tests the key in the box if there is one (so it can be checked before saving), otherwise the saved key.
geminiTest.addEventListener("click", () =>
  runGemini(async () => {
    const key = geminiInput.value.trim() || (await getGeminiKey());
    if (!key) return optionsText.gemini.nothingToTest;
    geminiNotice.textContent = optionsText.gemini.testing;
    geminiTest.disabled = true;
    try {
      return optionsText.gemini.test[await testGeminiKey(key)];
    } finally {
      geminiTest.disabled = false;
    }
  }),
);

void runGemini(async () => "");
