import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RELOAD_WINDOW_MS, reloadIntoNewVersion } from "./freshVersion";

let workers: EventTarget & { controller?: object };
const reload = vi.fn();
const newVersion = () => workers.dispatchEvent(new Event("controllerchange"));

beforeEach(() => {
  vi.useFakeTimers();
  reload.mockClear();
  workers = Object.assign(new EventTarget(), { controller: {} });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: workers });
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("nowa wersja po wdrożeniu", () => {
  it("wczytuje się od razu po otwarciu, tylko raz", () => {
    reloadIntoNewVersion(reload);
    newVersion();
    newVersion();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("nie przerywa, gdy ktoś już dotknął aplikacji", () => {
    reloadIntoNewVersion(reload);
    window.dispatchEvent(new Event("pointerdown"));
    newVersion();
    expect(reload).not.toHaveBeenCalled();
  });

  it("nie przerywa długo otwartej aplikacji", () => {
    reloadIntoNewVersion(reload);
    vi.advanceTimersByTime(RELOAD_WINDOW_MS);
    newVersion();
    expect(reload).not.toHaveBeenCalled();
  });

  it("nie odświeża przy pierwszej wizycie", () => {
    workers.controller = undefined;
    reloadIntoNewVersion(reload);
    newVersion();
    expect(reload).not.toHaveBeenCalled();
  });

  it("nie przerywa powrotu z logowania Google", () => {
    window.history.replaceState(null, "", "/?code=abc");
    reloadIntoNewVersion(reload);
    newVersion();
    expect(reload).not.toHaveBeenCalled();
  });
});
