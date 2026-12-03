// Settings for the mirror (flip the video left-right), kept as data so tuning does not touch logic.

export const mirrorSettings = {
  /** Off until the follower turns it on. */
  defaultOn: false,
  /** chrome.storage.local key for the one global on/off choice. */
  storageKey: "ownPace.mirror",
  /** id of the <style> element added to the page while the mirror is on. */
  styleElementId: "own-pace-mirror",
  /**
   * Which element is flipped: YouTube's video picture inside its player. Controls and captions are
   * siblings of the video inside #movie_player, so they are not flipped.
   */
  videoSelector: "#movie_player video",
};
