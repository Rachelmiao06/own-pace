import { describe, expect, it } from "vitest";
import { shorten } from "./link";
import { shortName, shortTitle } from "./names";

// The real chapter names of the two test videos: 24-form tai chi (n0ovhBPs_iM) and 20-minute yoga (vNyJuQuuMC8),
// with the short name the landscape timer should show for each.
const TAI_CHI: [string, string][] = [
  ["Intro", "Intro"],
  ["Part the Wild Horse's Mane on Both Sides 左右野馬分鬃", "Wild Horse's Mane"],
  ["White Crane Spreads Its Wings", "White Crane Spreads Its Wings"],
  ["Curve Back Arms on Both Sides (Repulse Monkey on Both Sides)", "Curve Back Arms"],
  ["Grasp the Bird's Tail", "Bird's Tail"],
  ["Wave Hands Like Clouds 雲手", "Wave Hands Like Clouds"],
  ["Single Whip 单鞭", "Single Whip"],
  ["Snake Creeps Down ET", "Snake Creeps Down ET"],
  ["Jade Lady Weaves Shuttles 左右穿梭", "Jade Lady Weaves Shuttles"],
  ["Turn, Deflect Downward, Parry and Punch", "Parry and Punch"],
  ["Apparent Close-up 如封似閉", "Apparent Close-up"],
  ["Commencing Form", "Commencing Form"],
  ["Brush Knee and Twist Step on Both Sides 左右接膝拗步", "Brush Knee"],
  ["Strum the lute (Play the Pipa) 手揮琵琶", "Strum the lute"],
  ["High Pat on House 高探馬", "High Pat on House"],
  ["Kick with Right Heel 右蹬脚", "Kick with Right Heel"],
  ["Strike Opponent's Ears with Both Fists 双峰買耳", "Strike Opponent's Ears"],
  ["Turn and Kick with Left Heel 身左蹬脚", "Kick with Left Heel"],
  ["Snake Creeps Down - 左下勢独立", "Snake Creeps Down"],
  ["Needle at Sea Bottom 海底針", "Needle at Sea Bottom"],
  ["Flash the Arm", "Flash the Arm"],
  ["Cross Hands 十字手", "Cross Hands"],
  ["竹內太極拳教室", "竹內太極拳教室"],
];
const YOGA = [
  "Introduction",
  "Standing posture awareness",
  "Volcano pose and fold",
  "Low lunge and stretches",
  "Cat-cow spinal movement",
  "Downward-facing dog",
  "Child's pose and flow",
  "Baby cobra pose",
  "Plank pose",
  "Seated forward fold",
  "Closing meditation",
];
const wordCount = (text: string): number => text.split(" ").length;

describe("shortName", () => {
  it("gives the recognisable core of each real tai chi move, as the link carries it (cut to 40 characters)", () => {
    for (const [name, short] of TAI_CHI) {
      expect(shortName(name)).toBe(short);
      expect(shortName(shorten(name, 40))).toBe(short);
    }
  });

  it("keeps the short yoga names as they are", () => {
    for (const name of YOGA) expect(shortName(name)).toBe(name);
  });

  it("keeps every move distinct and at most a few words", () => {
    for (const names of [TAI_CHI.map(([name]) => name), YOGA]) {
      const shorts = names.map(shortName);
      expect(new Set(shorts).size).toBe(new Set(names).size);
      for (const short of shorts) expect(wordCount(short)).toBeLessThanOrEqual(5);
    }
  });

  it("keeps a name that has nothing to drop, or would become empty", () => {
    expect(shortName("Squats")).toBe("Squats");
    expect(shortName("Tree pose, right, left")).toBe("Tree pose");
    expect(shortName("(warm-up)")).toBe("(warm-up)");
  });
});

describe("shortTitle", () => {
  it("gives a recognisable short form of real workout titles", () => {
    expect(shortTitle("24-forms Tai Chi Chuan  Back view right, left 【mirror】竹内太極拳　竹内健二")).toBe("24-forms Tai Chi Chuan");
    expect(shortTitle("20-Minute Yoga For Beginners | Start Yoga Here...")).toBe("20-Minute Yoga For Beginners");
    expect(shortTitle("30 Minute Full Body Workout (No Equipment)")).toBe("30 Minute Full Body Workout");
    expect(shortTitle("10 MIN STANDING ABS WORKOUT - no equipment, no jumping")).toBe("10 MIN STANDING ABS WORKOUT");
    expect(shortTitle("Yoga For Neck And Shoulder Relief  |  Yoga With Adriene")).toBe("Yoga For Neck And Shoulder");
    expect(shortTitle("八段锦 Ba Duan Jin Qigong Full Version")).toBe("Ba Duan Jin Qigong");
  });

  it("keeps a short or all-Chinese title", () => {
    expect(shortTitle("Squats")).toBe("Squats");
    expect(shortTitle("太极拳二十四式")).toBe("太极拳二十四式");
  });
});
