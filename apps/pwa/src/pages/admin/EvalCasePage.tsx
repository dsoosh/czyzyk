import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useAuth } from "../../auth/AuthProvider";
import { LoadError, Loading } from "../../components/ui";
import { CASE_STATUS_LABELS, deleteEvalCase, fetchEvalCase, parseCaseJson, saveEvalCase, type EvalCaseRow } from "../../lib/evals";
import { useLoader } from "../../lib/useLoader";

/** One test case: its messages and the editable case JSON (extraction-eval). */
export function EvalCasePage() {
  const { id = "" } = useParams();
  const { client } = useAuth();
  const { data, error, reload } = useLoader(() => fetchEvalCase(client, id), [client, id]);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (data === undefined) return <Loading />;
  if (!data) return <p className="text-slate-600">Nie ma takiego przypadku.</p>;
  // A save remounts the editor with the stored version.
  return <CaseEditor key={data.updated_at} row={data} onSaved={reload} />;
}

function CaseEditor({ row, onSaved }: { row: EvalCaseRow; onSaved: () => void }) {
  const { client } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(row.name);
  const [text, setText] = useState(row.data ? JSON.stringify(row.data, null, 2) : "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const parsed = row.data ? parseCaseJson(text) : null;
  const messages = parsed?.ok ? (parsed.data.messages as { author: string; text: string }[]) : [];
  const note = typeof row.data?.note === "string" ? row.data.note : null;

  const save = async (status: "draft" | "gold") => {
    if (!parsed?.ok) return;
    setBusy(true);
    setMessage(null);
    try {
      await saveEvalCase(client, row.id, name, parsed.data, status);
      setMessage({ error: false, text: status === "gold" ? "Zatwierdzono – przypadek wejdzie do kolejnych uruchomień." : "Zapisano jako szkic." });
      onSaved();
    } catch (err) {
      setMessage({ error: true, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Usunąć przypadek „${row.name}”?`)) return;
    setBusy(true);
    try {
      await deleteEvalCase(client, row.id);
      navigate("/admin/testy");
    } catch (err) {
      setMessage({ error: true, text: (err as Error).message });
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Link to="/admin/testy" className="text-sm text-brand-700 underline">
        ← Testy
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-3xl font-bold text-ink">{row.name}</h1>
        <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold text-ink">{CASE_STATUS_LABELS[row.status]}</span>
      </div>
      {row.status === "building" && <p className="text-sm text-slate-600">Worker przygotowuje szkic z historii zmian – odśwież za minutę.</p>}
      {row.status === "failed" && <p className="text-sm text-red-800">{row.error ?? "Nie udało się przygotować przypadku."}</p>}
      {row.data && (
        <form
          aria-label="Przypadek"
          onSubmit={(e) => {
            e.preventDefault();
            void save("gold");
          }}
          className="space-y-3"
        >
          {messages.length > 0 && (
            <ul aria-label="Wiadomości" className="space-y-2">
              {messages.map((m, i) => (
                <li key={i} className="rounded-2xl bg-white p-3 text-sm shadow-sm">
                  <p className="text-xs font-semibold text-slate-700">{m.author}</p>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </li>
              ))}
            </ul>
          )}
          {note && <p className="text-sm text-slate-600">{note}</p>}
          <label className="block space-y-1 text-sm">
            <span className="font-semibold text-ink">Nazwa</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="w-full rounded-lg border border-slate-300 px-2 py-1" />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-semibold text-ink">Przypadek (JSON)</span>
            <span className="block text-xs text-slate-600">
              „expected” – operacje, których oczekujesz: create/update/cancel, typ, „fields” (dokładne wartości, np. daty), „contains” (fragmenty
              tekstu), „target” (E1… dla istniejących elementów z „items”). „maxExtra” – ile dodatkowych pewnych operacji wolno. Szczegóły:
              services/worker/eval/README.md.
            </span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={20}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-300 p-2 font-mono text-xs"
            />
          </label>
          {parsed && !parsed.ok && (
            <p role="alert" className="text-sm text-red-800">
              {parsed.error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !parsed?.ok} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              Zatwierdź
            </button>
            <button
              type="button"
              disabled={busy || !parsed?.ok}
              onClick={() => void save("draft")}
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-ink shadow-sm disabled:opacity-50"
            >
              Zapisz jako szkic
            </button>
          </div>
        </form>
      )}
      {message && (
        <p role={message.error ? "alert" : "status"} className={`text-sm ${message.error ? "text-red-800" : "text-slate-600"}`}>
          {message.text}
        </p>
      )}
      <button type="button" disabled={busy} onClick={() => void remove()} className="text-sm text-red-800 underline disabled:opacity-50">
        Usuń przypadek
      </button>
    </div>
  );
}
