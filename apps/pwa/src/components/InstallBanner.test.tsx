import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listenForInstallOffer } from "../lib/install";
import { renderAt } from "../test/render";
import { InstallBanner } from "./InstallBanner";

const BANNER = { name: "Zainstaluj aplikację" };
const banner = () => screen.queryByRole("region", BANNER);

function makeOffer(prompt = vi.fn(async () => ({ outcome: "accepted" }))) {
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
  act(() => void window.dispatchEvent(event));
  return { event, prompt };
}

async function settle() {
  await act(async () => {});
}

beforeAll(() => listenForInstallOffer());
beforeEach(() => {
  localStorage.clear();
  act(() => void window.dispatchEvent(new Event("appinstalled")));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("baner instalacji na stronie głównej", () => {
  it("pojawia się po zgłoszeniu przeglądarki, a „Zainstaluj” otwiera okno", async () => {
    renderAt("/");
    await settle();
    expect(banner()).not.toBeInTheDocument();
    const { prompt } = makeOffer();
    const shown = await screen.findByRole("region", BANNER);
    expect(prompt).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(shown).getByRole("button", { name: "Zainstaluj" })));
    expect(prompt).toHaveBeenCalledOnce();
    expect(banner()).not.toBeInTheDocument();
  });

  it("„Nie teraz” chowa baner na 30 dni, a przycisk w Ustawieniach zostaje", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-01T10:00:00Z"));
    makeOffer();
    const first = renderAt("/");
    fireEvent.click(within(await screen.findByRole("region", BANNER)).getByRole("button", { name: "Nie teraz" }));
    expect(banner()).not.toBeInTheDocument();
    first.unmount();

    vi.setSystemTime(new Date("2026-11-30T10:00:00Z"));
    const second = renderAt("/");
    await settle();
    expect(banner()).not.toBeInTheDocument();
    second.unmount();

    const settings = renderAt("/ustawienia");
    expect(await screen.findByRole("button", { name: "Zainstaluj aplikację" })).toBeInTheDocument();
    settings.unmount();

    vi.setSystemTime(new Date("2026-12-01T10:00:01Z"));
    renderAt("/");
    expect(await screen.findByRole("region", BANNER)).toBeInTheDocument();
  });

  it.each(["/listy", "/ustawienia"])("nie ma go na %s", async (path) => {
    makeOffer();
    renderAt(path);
    await screen.findByRole("navigation", { name: "Nawigacja" });
    await settle();
    expect(banner()).not.toBeInTheDocument();
  });

  it("nie ma go w zainstalowanej aplikacji", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("standalone") }));
    makeOffer();
    // Alone: the installed app would first play the bird's landing.
    render(
      <MemoryRouter>
        <InstallBanner />
      </MemoryRouter>,
    );
    expect(banner()).not.toBeInTheDocument();
  });

  it("nie ma go w Czyżyk Connect", async () => {
    vi.stubGlobal("CzyzykAndroid", { openPhoneSettings: () => {} });
    makeOffer();
    renderAt("/");
    await screen.findByRole("navigation", { name: "Nawigacja" });
    expect(banner()).not.toBeInTheDocument();
  });
});
