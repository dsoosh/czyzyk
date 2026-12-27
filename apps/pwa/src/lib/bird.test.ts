import { afterEach, describe, expect, it, vi } from "vitest";
import { birdFor, birdSrc } from "./bird";

afterEach(() => vi.useRealTimers());

describe("czyżyk na okazje", () => {
  it.each([
    ["2026-12-05", "everyday"],
    ["2026-12-06", "santa"],
    ["2026-12-30", "santa"],
    ["2026-12-31", "new-years-eve"],
    ["2027-01-01", "sleeping"],
    ["2027-01-02", "everyday"],
    ["2027-01-05", "everyday"],
    ["2027-01-06", "crown"],
    ["2027-01-07", "everyday"],
    ["2030-12-31", "new-years-eve"],
  ])("%s: %s", (day, variant) => {
    expect(birdFor(day)).toBe(variant);
  });

  it("zmienia się o północy w Polsce, nie w UTC", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T22:30:00Z"));
    expect(birdSrc("logo")).toBe("/bird/logo-new-years-eve.svg");
    vi.setSystemTime(new Date("2026-12-31T23:30:00Z"));
    expect(birdSrc("logo")).toBe("/bird/logo-sleeping.svg");
  });
});
