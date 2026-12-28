import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { birdFor, birdSrc } from "./bird";

const pictures = readdirSync("apps/pwa/public/bird");

afterEach(() => vi.useRealTimers());

describe("czyżyk na okazje", () => {
  it.each([
    ["2026-12-05", "everyday"],
    ["2026-12-06", "santa"],
    ["2026-12-26", "santa"],
    ["2026-12-27", "everyday"],
    ["2026-12-30", "everyday"],
    ["2026-12-31", "new-years-eve"],
    ["2027-01-01", "sleeping"],
    ["2027-01-02", "everyday"],
    ["2027-01-05", "everyday"],
    ["2027-01-06", "crown"],
    ["2027-01-07", "everyday"],
    ["2030-12-31", "new-years-eve"],
    ["2027-01-20", "everyday"],
    ["2027-01-21", "family"],
    ["2027-01-22", "family"],
    ["2027-01-23", "everyday"],
    ["2027-05-01", "everyday"],
    ["2027-05-02", "poland"],
    ["2027-05-03", "poland"],
    ["2027-05-04", "everyday"],
    ["2027-05-26", "family"],
    ["2027-06-01", "childrens-day"],
    ["2027-06-23", "family"],
    ["2027-09-20", "preschool"],
    ["2027-11-01", "everyday"],
    ["2027-11-11", "poland"],
  ])("%s: %s", (day, variant) => {
    expect(birdFor(day)).toBe(variant);
  });

  it.each([
    ["2027", "02-04", "03-28", "03-29"],
    ["2028", "02-24", "04-16", "04-17"],
    ["2029", "02-08", "04-01", "04-02"],
    ["2030", "02-28", "04-21", "04-22"],
    ["2038", "03-04", "04-25", "04-26"],
  ])("święta ruchome w %s", (year, fatThursday, easter, wetMonday) => {
    const shifted = (day: string, by: number) =>
      new Date(Date.parse(`${year}-${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
    expect(birdFor(`${year}-${fatThursday}`)).toBe("fat-thursday");
    expect(birdFor(shifted(fatThursday, -1))).toBe("everyday");
    expect(birdFor(shifted(fatThursday, 1))).toBe("everyday");
    expect(birdFor(shifted(easter, -2))).toBe("everyday"); // Good Friday
    expect(birdFor(shifted(easter, -1))).toBe("easter");
    expect(birdFor(`${year}-${easter}`)).toBe("easter");
    expect(birdFor(`${year}-${wetMonday}`)).toBe("wet-monday");
    expect(birdFor(shifted(wetMonday, 1))).toBe("everyday");
  });

  it("ma komplet grafik na każdy dzień roku", () => {
    for (let i = 0; i < 366; i++) {
      const variant = birdFor(new Date(Date.UTC(2028, 0, 1 + i)).toISOString().slice(0, 10));
      for (const picture of ["mark", "mark-moving", "logo", "start"]) {
        expect(pictures).toContain(`${picture}-${variant}.svg`);
      }
    }
  });

  it("zmienia się o północy w Polsce, nie w UTC", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T22:30:00Z"));
    expect(birdSrc("logo")).toBe("/bird/logo-new-years-eve.svg");
    vi.setSystemTime(new Date("2026-12-31T23:30:00Z"));
    expect(birdSrc("logo")).toBe("/bird/logo-sleeping.svg");
  });
});
