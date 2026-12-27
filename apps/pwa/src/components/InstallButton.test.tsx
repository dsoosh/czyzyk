import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listenForInstallOffer } from "../lib/install";
import { renderAt } from "../test/render";
import { InstallButton } from "./InstallButton";

const button = () => screen.queryByRole("button", { name: "Zainstaluj aplikację" });

function makeOffer(prompt = vi.fn(async () => ({ outcome: "accepted" }))) {
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
  act(() => void window.dispatchEvent(event));
  return { event, prompt };
}

const iphone = () =>
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1");

beforeAll(() => listenForInstallOffer());
beforeEach(() => act(() => void window.dispatchEvent(new Event("appinstalled"))));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("przycisk instalacji", () => {
  it("bez zgłoszenia przeglądarki przycisku nie ma", () => {
    render(<InstallButton />);
    expect(button()).not.toBeInTheDocument();
  });

  it("zgłoszenie sprzed startu Reacta wystarcza; okno otwiera się dopiero po stuknięciu", async () => {
    const { event, prompt } = makeOffer();
    render(<InstallButton />);
    expect(event.defaultPrevented).toBe(true);
    expect(prompt).not.toHaveBeenCalled();
    await userEvent.click(button()!);
    expect(prompt).toHaveBeenCalledOnce();
    expect(button()).not.toBeInTheDocument();
  });

  it("po rezygnacji wraca z nowym zgłoszeniem", async () => {
    render(<InstallButton />);
    makeOffer(vi.fn(async () => ({ outcome: "dismissed" })));
    await userEvent.click(button()!);
    expect(button()).not.toBeInTheDocument();
    makeOffer();
    expect(button()).toBeInTheDocument();
  });

  it("wycofane zgłoszenie nie powoduje błędu", async () => {
    render(<InstallButton />);
    makeOffer(vi.fn(async () => Promise.reject(new Error("withdrawn"))));
    await userEvent.click(button()!);
    expect(button()).not.toBeInTheDocument();
  });

  it("znika po instalacji z menu przeglądarki", () => {
    render(<InstallButton />);
    makeOffer();
    act(() => void window.dispatchEvent(new Event("appinstalled")));
    expect(button()).not.toBeInTheDocument();
  });

  it("na iPhonie rozwija instrukcję bez wzmianki o powiadomieniach", async () => {
    iphone();
    render(<InstallButton />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    await userEvent.click(button()!);
    expect(screen.getByRole("note")).toHaveTextContent("Do ekranu początkowego");
    expect(screen.getByRole("note")).not.toHaveTextContent("powiadomienia");
  });

  it("w zainstalowanej aplikacji go nie ma", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("standalone") }));
    iphone();
    makeOffer();
    render(<InstallButton />);
    expect(button()).not.toBeInTheDocument();
  });

  it("w Czyżyk Connect go nie ma", () => {
    vi.stubGlobal("CzyzykAndroid", { openPhoneSettings: () => {} });
    makeOffer();
    render(<InstallButton />);
    expect(button()).not.toBeInTheDocument();
  });

  it("jest na ekranie logowania i w Ustawieniach", async () => {
    makeOffer();
    const login = renderAt("/", { userId: null });
    await screen.findByRole("button", { name: "Zaloguj przez Google" });
    expect(button()).toBeInTheDocument();
    login.unmount();
    renderAt("/ustawienia");
    await screen.findByRole("heading", { name: "Ustawienia" });
    expect(button()).toBeInTheDocument();
  });
});
