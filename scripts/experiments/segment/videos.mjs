// The test set. `truth: "chapters"` means the creator typed chapters into the description; they are the
// ground truth and are hidden from every method. `truth: "hand"` means there are no chapters, so cut points
// were checked by hand (see docs/experiments/segmentation.md for how).
export const videos = [
  { id: "Lbq2yEoI0pc", kind: "talky yoga, chapters", truth: "chapters", note: "Devi Daly, 20 min yin yoga, captions written by a person" },
  { id: "hY_JKb4tQmM", kind: "talky yoga, chapters", truth: "chapters", note: "Boho Beautiful, 20 min flow; chapters are sections (Sequence 1, 2), not single poses" },
  { id: "L_xrDAtykMI", kind: "talky stretch, chapters", truth: "chapters", note: "Tom Merrick, 15 min beginner stretch, 19 chapters, auto captions" },
  { id: "OMu6OKF5Z1k", kind: "talky yoga, no chapters", truth: "hand", note: "Yoga With Adriene, 36 min morning yoga" },
  { id: "vqD4rgKDMDc", kind: "no speech, names on screen, chapters", truth: "chapters", note: "Move With Mike, 20 min stretch, no captions" },
  { id: "-26AWTqKD0c", kind: "music only, names on screen", truth: "hand", note: "Marie Steffen, 20 min deep stretch; its auto captions are song lyrics" },
  { id: "r3MuTVcPElU", kind: "no text, little speech", truth: "hand", note: "Yoga with Kassandra, 27 min minimal-cues flow, no captions" },
  { id: "ZKG3fSS3688", kind: "HIIT, no speech, chapters", truth: "chapters", note: "TIFF x DAN, 15 min, 30 s per exercise, no captions" },
];
