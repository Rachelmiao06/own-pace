import { describe, expect, it } from "vitest";
import { preferenceContent as c } from "./content";
import { describePreference, preferenceLine, type PreferenceFacts } from "./preference-view";

const facts = (extra: Partial<PreferenceFacts>): PreferenceFacts => ({ saved: false, same: false, original: false, justSaved: false, ...extra });
const words = (v: ReturnType<typeof describePreference>) => [v.text, v.badge ? c.badge : "", v.button?.label ?? "", v.link?.label ?? ""];

describe("the saved-preference line", () => {
  it("offers Set preference when nothing is saved, edited or not (approving the cut as it is)", () => {
    expect(c.saveAs).toBe("Save for next time");
    expect(words(describePreference(facts({})))).toEqual(["", "", "Save for next time", ""]);
    expect(describePreference(facts({})).button?.what).toBe("save");
  });

  it("shows the My version badge right after saving, and nothing to press", () => {
    expect(words(describePreference(facts({ saved: true, same: true, justSaved: true })))).toEqual(["", "My version", "", ""]);
  });

  it("shows the My version badge, with Use original this time, when opened with one", () => {
    const v = describePreference(facts({ saved: true, same: true }));
    expect(words(v)).toEqual(["", "My version", "", c.useOriginal]);
    expect(v.link?.what).toBe("original");
  });

  it("turns the button into Update preference (no badge) once anything differs from the preference", () => {
    expect(words(describePreference(facts({ saved: true, same: false })))).toEqual([c.unsaved, "", "Update saved version", ""]);
    // Even right after a save: a new edit makes it Update preference again.
    expect(words(describePreference(facts({ saved: true, same: false, justSaved: true })))).toEqual([c.unsaved, "", "Update saved version", ""]);
  });

  it("playing the original this time: says so and offers the way back; an edit to it can be saved", () => {
    const unchanged = preferenceLine(facts({ saved: true, original: true }), true);
    expect(words(unchanged)).toEqual([c.originalThisTime, "", "", c.useMine]);
    expect(unchanged.link?.what).toBe("mine");
    const edited = preferenceLine(facts({ saved: true, original: true }), false);
    expect(words(edited)).toEqual([c.unsaved, "", c.saveChanges, c.useMine]);
  });

  it("with no preference: Set preference, and Unsaved changes once the list is edited", () => {
    expect(words(describePreference(facts({})))).toEqual(["", "", c.saveAs, ""]);
    expect(words(describePreference(facts({ edited: true })))).toEqual([c.unsaved, "", c.saveAs, ""]);
  });

  it("gives every control a plain hint", () => {
    for (const v of [describePreference(facts({})), describePreference(facts({ saved: true, same: true }))]) {
      for (const control of [v.button, v.link]) if (control) expect(control.hint.length).toBeGreaterThan(10);
    }
  });
});
