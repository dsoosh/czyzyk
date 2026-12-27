import { existsSync } from "node:fs";
import { join } from "node:path";
import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANDING_MS } from "../lib/useLanding";
import { renderAt } from "../test/render";

const pictures = () => [...document.querySelectorAll("img")].map((img) => img.getAttribute("src"));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const stubMotion = (reduced: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("reduced-motion"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-31T09:00:00Z"));
  stubMotion(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ekran startowy", () => {
  it("pierwsze uruchomienie dnia czeka na koniec lądowania", async () => {
    renderAt("/");
    expect(screen.getByText("Wczytywanie…")).toBeInTheDocument();
    expect(pictures()).toEqual(["/bird/start-new-years-eve.svg"]);
    await wait(LANDING_MS - 100);
    expect(screen.getByText("Wczytywanie…")).toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    await wait(200);
    expect(screen.getByRole("heading", { name: "Dziś i jutro" })).toBeInTheDocument();
    expect(pictures()).toContain("/bird/mark-new-years-eve.svg");
  });

  it("kolejne uruchomienie tego dnia nie czeka, a następnego dnia znowu tak", async () => {
    renderAt("/").unmount();
    const first = renderAt("/");
    await wait(LANDING_MS);
    first.unmount();

    const second = renderAt("/");
    await wait(100);
    expect(screen.getByRole("heading", { name: "Dziś i jutro" })).toBeInTheDocument();
    second.unmount();

    vi.setSystemTime(new Date("2027-01-01T09:00:00Z"));
    renderAt("/");
    await wait(100);
    expect(pictures()).toEqual(["/bird/start-sleeping.svg"]);
  });

  it("przy ograniczeniu ruchu pokazuje nieruchome logo i nie czeka", async () => {
    stubMotion(true);
    renderAt("/");
    expect(pictures()).toEqual(["/bird/logo-new-years-eve.svg"]);
    await wait(100);
    expect(screen.getByRole("heading", { name: "Dziś i jutro" })).toBeInTheDocument();
  });

  it("bez dostępu do localStorage nie czeka", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderAt("/");
    await wait(100);
    expect(screen.getByRole("heading", { name: "Dziś i jutro" })).toBeInTheDocument();
  });

  it("logowanie pokazuje logo na dziś", async () => {
    stubMotion(true);
    renderAt("/", { userId: null });
    await wait(100);
    expect(screen.getByRole("img", { name: "Czyżyk" })).toHaveAttribute("src", "/bird/logo-new-years-eve.svg");
  });

  it("każda wersja ma komplet grafik", () => {
    for (const variant of ["everyday", "santa", "new-years-eve", "sleeping", "crown"]) {
      for (const picture of ["mark", "logo", "start"]) {
        expect(existsSync(join(import.meta.dirname, `../../public/bird/${picture}-${variant}.svg`))).toBe(true);
      }
    }
  });
});
