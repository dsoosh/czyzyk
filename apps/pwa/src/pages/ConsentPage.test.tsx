import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminProfile, fakeSupabase, familyProfile } from "../test/fakeSupabase";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { App } from "../App";
import { AuthProvider } from "../auth/AuthProvider";
import { browser, CONSENT_PATH } from "./ConsentPage";

const goTo = vi.spyOn(browser, "goTo").mockImplementation(() => {});
const details = { authorization_id: "auth-1", redirect_uri: "https://claude.ai/api/mcp/auth_callback", client: { id: "c", name: "Claude" }, scope: "email" };
const oauth = {
  getAuthorizationDetails: vi.fn(async (): Promise<unknown> => ({ data: details, error: null })),
  approveAuthorization: vi.fn(async () => ({ data: { redirect_url: "https://claude.ai/ok" }, error: null })),
  denyAuthorization: vi.fn(async () => ({ data: { redirect_url: "https://claude.ai/denied" }, error: null })),
};

function open(profile: typeof adminProfile | null) {
  const { client } = fakeSupabase({ userId: profile?.id ?? null, profile });
  Object.assign(client.auth, { oauth });
  return render(<MemoryRouter><AuthProvider client={client}><App /></AuthProvider></MemoryRouter>);
}

beforeEach(() => window.history.replaceState(null, "", `${CONSENT_PATH}?authorization_id=auth-1`));
afterEach(() => {
  window.history.replaceState(null, "", "/");
  sessionStorage.clear();
  vi.clearAllMocks();
});

describe("zgoda na dostęp przez MCP", () => {
  it("pokazuje klienta, adres powrotu i zakres, a po zatwierdzeniu wraca do klienta", async () => {
    open(adminProfile);
    expect(await screen.findByText("Claude")).toBeInTheDocument();
    expect(screen.getByText("claude.ai")).toBeInTheDocument();
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Zatwierdź" }));
    expect(oauth.approveAuthorization).toHaveBeenCalledWith("auth-1", { skipBrowserRedirect: true });
    expect(goTo).toHaveBeenCalledWith("https://claude.ai/ok");
  });

  it("pozwala odmówić", async () => {
    open(adminProfile);
    await userEvent.click(await screen.findByRole("button", { name: "Odmów" }));
    expect(oauth.denyAuthorization).toHaveBeenCalled();
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
    expect(goTo).toHaveBeenCalledWith("https://claude.ai/denied");
  });

  it("pamięta prośbę przez logowanie, które wraca na stronę główną", async () => {
    const view = open(null);
    expect(await screen.findByRole("button", { name: "Zaloguj przez Google" })).toBeInTheDocument();
    view.unmount();
    window.history.replaceState(null, "", "/");
    open(adminProfile);
    expect(await screen.findByRole("button", { name: "Zatwierdź" })).toBeInTheDocument();
  });

  it("użytkownik bez roli admina nie może zatwierdzić", async () => {
    open(familyProfile);
    expect(await screen.findByText(/tylko administrator/)).toBeInTheDocument();
    expect(oauth.getAuthorizationDetails).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Zatwierdź" })).not.toBeInTheDocument();
  });
});
