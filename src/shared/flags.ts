// Extras that are built but hidden. Rachel wants the simplest version first (2026-12-03): the cut, the edit list
// and playing my version. Everything here is off by default; the code and its tests stay, nothing is deleted.
// To bring one back, set it to true here. A test that needs one sets it on and puts it back afterwards.

export const featureFlags = {
  /** Background music: the Music switch and moods under "⋯"; never started when off. */
  music: false,
  /** "Share my version" under "⋯"; when off, a link that carries a shared version is ignored quietly. */
  share: false,
  /** Classes of several videos: "Add to class", the class builder on the home page, the next-video flow. */
  classes: false,
  /** The practice log: nothing is recorded, and the home page shows no history or "This week". */
  practiceLog: false,
  /** "Hold longer" (+15 s): no button on the card, the L key is left to YouTube, no badge. */
  holdLonger: false,
};

export type FeatureFlag = keyof typeof featureFlags;
