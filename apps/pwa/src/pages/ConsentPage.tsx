import { useState } from "react";
import { useAuth, useProfile } from "../auth/AuthProvider";
import { LoadError, Loading } from "../components/ui";
import { useLoader } from "../lib/useLoader";

export const CONSENT_PATH = "/oauth/zgoda";
const PENDING = "czyzyk.oauth-consent";

/**
 * The connection request waiting for consent: from the address Supabase redirects to, or, after
 * signing in with Google on the way, from this tab's memory.
 */
export function takePendingConsent(): string | null {
  const { pathname, search } = window.location;
  if (pathname === CONSENT_PATH) {
    const id = new URLSearchParams(search).get("authorization_id");
    if (id) sessionStorage.setItem(PENDING, id);
    return id;
  }
  return sessionStorage.getItem(PENDING);
}

/** Overridden in tests: jsdom cannot navigate. */
export const browser = { goTo: (url: string) => window.location.assign(url) };

function leave(url: string) {
  sessionStorage.removeItem(PENDING);
  browser.goTo(url);
}

/** Consent to connect Claude over MCP (mcp-access), shown before Supabase issues any token. */
export function ConsentPage({ authorizationId }: { authorizationId: string }) {
  const { client } = useAuth();
  const isAdmin = useProfile().role === "admin";
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, error, loading, reload } = useLoader(async () => {
    if (!isAdmin) return null;
    const { data, error } = await client.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error) throw new Error("Prośba o dostęp wygasła albo jest nieprawidłowa. Zacznij łączenie od nowa w Claude.");
    // Consent given earlier: Supabase answers with the way back at once.
    if ("redirect_url" in data) {
      leave(data.redirect_url);
      return null;
    }
    return data;
  }, [client, authorizationId, isAdmin]);

  const decide = async (approve: boolean) => {
    setBusy(true);
    setFailed(false);
    const { oauth } = client.auth;
    const { data, error } = await (approve ? oauth.approveAuthorization : oauth.denyAuthorization).call(oauth, authorizationId, {
      skipBrowserRedirect: true,
    });
    if (error || !data) {
      setFailed(true);
      setBusy(false);
      return;
    }
    leave(data.redirect_url);
  };

  const home = (
    <button type="button" onClick={() => leave("/")} className="text-brand-700 underline">
      Wróć do Czyżyka
    </button>
  );

  return (
    <main className="mx-auto max-w-md space-y-4 px-6 py-10">
      <h1 className="font-display text-4xl font-bold text-ink">Dostęp do Czyżyka</h1>
      {!isAdmin ? (
        <>
          <p>Taki dostęp może przyznać tylko administrator.</p>
          {home}
        </>
      ) : error ? (
        <>
          <LoadError message={error} onRetry={reload} />
          {home}
        </>
      ) : !data ? (
        loading && <Loading />
      ) : (
        <>
          <p>
            <strong>{data.client.name}</strong> prosi o dostęp do porządków w Czyżyku.
          </p>
          <div className="space-y-3 rounded-2xl bg-white p-4 text-sm shadow-sm">
            <p className="font-semibold">Po zatwierdzeniu może:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>czytać wydarzenia wszystkich grup, Przegląd i wiadomości, z których powstały sprawy</li>
              <li>łączyć zdublowane wydarzenia i rozstrzygać sprawy w Przeglądzie</li>
            </ul>
            <p>Nie może niczego trwale usunąć. Zmiany zobaczysz i cofniesz w Admin → Porządki.</p>
          </div>
          <p className="text-sm text-slate-600">
            Po decyzji wrócisz na adres <strong className="break-all">{new URL(data.redirect_uri).host}</strong>. Zatwierdź tylko wtedy, gdy łączenie
            właśnie zaczynasz w Claude.
          </p>
          {failed && (
            <p role="alert" className="text-sm text-red-700">
              Nie udało się zapisać decyzji. Spróbuj ponownie.
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide(true)}
              className="flex-1 rounded-xl bg-brand-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
            >
              Zatwierdź
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide(false)}
              className="flex-1 rounded-xl border border-slate-300 px-4 py-3 font-semibold disabled:opacity-50"
            >
              Odmów
            </button>
          </div>
        </>
      )}
    </main>
  );
}
