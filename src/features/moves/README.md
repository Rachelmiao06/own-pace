# moves
Turns a video's captions and chapters into the list of moves (name, start, end) that the player steps through.
It tries three ways, best first: AI (only if you saved an Anthropic key on the options page and the video has captions), then the creator's chapters (3 or more), then a rough guess from phrases like "next" or "other side", or plain 60-second parts when those are rare.
The AI is asked only for caption line numbers, never times; times are looked up in code, and moves under about 15 seconds are merged into a neighbour.
The rough guess really is rough: names are just the words after the phrase, and it cannot tell "now breathe" from a real change of move.
Unverified: the live AI call (no key was available; tests fake the network), whether Chrome lets the script on the YouTube page reach Anthropic directly, the options page in real Chrome (the "storage" permission, the manifest entry and the build entry are now added, but the page has not been opened in Chrome), and how good the lists are across real videos.
Checked on 2026-12-02 through the assembled content script injected into a real YouTube page (no key, so no AI): a 20-minute yoga video gave 12 moves from YouTube's chapters; a 75-second advert video with captions gave one move from the rough guess.
When a key is saved but the AI call fails, the list is marked `aiFailed` and the panel says the AI did not answer.
If the video has no captions and fewer than 3 chapters, the entry point shows "no captions" instead of plain 60-second parts.
If Chrome blocks the direct call to Anthropic from the YouTube page, the fix is a background worker plus a host permission for api.anthropic.com; it is not built, because it is not known to be needed.
