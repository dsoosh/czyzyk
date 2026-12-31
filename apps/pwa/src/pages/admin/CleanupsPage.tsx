import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../../auth/AuthProvider";
import { useLayoutContext } from "../../components/Layout";
import { LoadError, Loading } from "../../components/ui";
import { cleanupLabel, fetchCleanups, undoCleanup, type Cleanup } from "../../lib/cleanups";
import { shortDate, warsawDay, warsawTime } from "../../lib/dates";
import { KIND_LABELS } from "../../lib/review";
import { useLoader } from "../../lib/useLoader";

function CleanupCard({ cleanup: c, onUndone }: { cleanup: Cleanup; onUndone: () => void }) {
  const { client } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = cleanupLabel(c);

  const undo = async () => {
    setBusy(true);
    setError(null);
    try {
      await undoCleanup(client, c.id);
      onUndone();
    } catch (e) {
      // The database explains why, e.g. that the event has changed since.
      setError((e as Error).message || "Nie udało się cofnąć.");
      setBusy(false);
    }
  };

  return (
    <li aria-label={label} className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-xs text-slate-500">
        {KIND_LABELS[c.item_type]} · {shortDate(warsawDay(c.created_at))} {warsawTime(c.created_at)}
      </p>
      <p className="font-medium">{label}</p>
      <p className="text-sm text-slate-600">{c.rationale}</p>
      <div className="flex flex-wrap items-center gap-3">
        {c.undone_at ? (
          <span className="text-sm text-slate-500">Cofnięte</span>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void undo()}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {busy ? "Cofanie…" : "Cofnij"}
          </button>
        )}
        <Link
          to={c.item_type === "event" ? `/kalendarz/wydarzenie/${c.item_id}` : `/zrodlo/${c.item_type}/${c.item_id}`}
          className="text-sm text-brand-700 underline"
        >
          Zobacz
        </Link>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </li>
  );
}

/** What Claude tidied up over MCP, with a way back (event-cleanup). */
export function CleanupsPage() {
  const { client } = useAuth();
  const { refreshReviewCount } = useLayoutContext();
  const { data, error, loading, reload } = useLoader(() => fetchCleanups(client), [client]);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return loading ? <Loading /> : null;
  return (
    <div className="space-y-4">
      <h1 className="font-display text-4xl font-bold text-ink">Porządki</h1>
      <p className="text-sm text-slate-600">Tu widać, co Claude połączył lub rozstrzygnął w Przeglądzie. Każdą zmianę możesz cofnąć.</p>
      {data.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-slate-500 shadow-sm">Nie było jeszcze żadnych porządków</p>
      ) : (
        <ul className="space-y-3">
          {data.map((c) => (
            <CleanupCard
              key={`${c.id}:${c.undone_at}`}
              cleanup={c}
              onUndone={() => {
                reload();
                refreshReviewCount();
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
