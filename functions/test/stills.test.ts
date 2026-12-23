import { describe, expect, it } from "vitest";
import { pickStills, sharpness, signature, type Still } from "../src/core/stills";

const flat = (w: number, h: number, v: number) => new Array(w * h).fill(v);
const checker = (w: number, h: number) => Array.from({ length: w * h }, (_, i) => ((i % w) + Math.floor(i / w)) % 2 ? 255 : 0);
const sig = (v: number) => new Array(64).fill(v);
const still = (t: number, sharp: number, look: number): Still => ({ t, sharp, sig: sig(look) });

describe("sharpness", () => {
  it("is zero on a flat picture and high on fine detail", () => {
    expect(sharpness(flat(16, 12, 120), 16, 12)).toBe(0);
    expect(sharpness(checker(16, 12), 16, 12)).toBeGreaterThan(10_000);
  });
});

describe("signature", () => {
  it("averages a picture into an 8×8 grid", () => {
    const s = signature(flat(32, 24, 200), 32, 24);
    expect(s).toHaveLength(64);
    expect(s.every((v) => v === 200)).toBe(true);
  });
});

describe("pickStills", () => {
  it("drops blurred frames", () => {
    const c = [still(0, 100, 10), still(1, 5, 60), still(2, 90, 120), still(3, 110, 200)];
    expect(pickStills(c)).toEqual([0, 2, 3]);
  });
  it("keeps the sharper of two frames that look alike", () => {
    const c = [still(0, 80, 10), still(1, 120, 12), still(2, 100, 150)];
    expect(pickStills(c)).toEqual([1, 2]);
  });
  it("keeps the sharpest when there are too many, in time order", () => {
    const c = Array.from({ length: 6 }, (_, i) => still(i, [50, 90, 60, 100, 70, 80][i], i * 40));
    expect(pickStills(c, 3)).toEqual([1, 3, 5]);
  });
  it("keeps everything when every frame is equally soft", () => {
    const c = [still(0, 4, 10), still(1, 4, 100), still(2, 4, 200)];
    expect(pickStills(c)).toEqual([0, 1, 2]);
  });
  it("gives nothing for no frames", () => expect(pickStills([])).toEqual([]));
});
