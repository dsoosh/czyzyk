import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "../../auth/AuthProvider";
import { LoadError, Loading } from "../../components/ui";
import { shortDate, warsawDay, warsawTime } from "../../lib/dates";
import {
  CASE_STATUS_LABELS,
  fetchEvalCases,
  fetchEvalRuns,
  MAX_EVAL_CALLS,
  pct,
  range,
  RUN_STATUS_LABELS,
  startEvalRun,
  type EvalCaseRow,
  type EvalCaseStatus,
  type EvalRunRow,
} from "../../lib/evals";
import { useLoader, useOnForeground } from "../../lib/useLoader";

const STATUS_STYLES: Record<EvalCaseStatus, string> = {
  building: "bg-slate-100 text-slate-600",
  draft: "bg-sun/40 text-ink",
  gold: "bg-earth/30 text-ink",
  failed: "bg-red-100 text-red-800",
};

/** Seconds between refreshes while a case builds or a run waits or runs. */
const REFRESH_SECONDS = 10;

/** Extraction tests (extraction-eval): cases from the chat, runs and their reports. */
export function TestsPage() {
  const { client } = useAuth();
  const { data, error, reload } = useLoader(async () => {
    const [cases, runs] = await Promise.all([fetchEvalCases(client), fetchEvalRuns(client)]);
    return { cases, runs };
  }, [client]);
  useOnForeground(reload);
  const busy = !!data && (data.cases.some((c) => c.status === "building") || data.runs.some((r) => r.status === "queued" || r.status === "running"));
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(reload, REFRESH_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [busy, reload]);

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const lastDone = data.runs.find((r) => r.status === "done" && r.report);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-4xl font-bold text-ink">Testy</h1>
        <p className="text-sm text-muted">
          Sprawdzają, czy analiza wiadomości działa tak, jak trzeba – na prompcie z zakładki „Prompty” i aktualnym modelu. Przypadki dodajesz w
          czacie przyciskiem „Do testów” przy wiadomości. Model nie odpowiada zawsze tak samo, dlatego każdy przypadek uruchamia się kilka razy.
        </p>
      </div>
      <RunForm cases={data.cases} active={data.runs.some((r) => r.status === "queued" || r.status === "running")} onStarted={reload} />
      <section aria-label="Uruchomienia" className="space-y-2">
        <h2 className="font-display text-2xl font-bold text-ink">Uruchomienia</h2>
        {data.runs.length === 0 ? <p className="text-sm text-slate-600">Jeszcze nic nie uruchomiono.</p> : <RunList runs={data.runs} />}
      </section>
      <section aria-label="Przypadki" className="space-y-2">
        <h2 className="font-display text-2xl font-bold text-ink">Przypadki</h2>
        {data.cases.length === 0 ? (
          <p className="text-sm text-slate-600">Brak przypadków. Otwórz czat grupy i przy wiadomości wybierz „Do testów”.</p>
        ) : (
          <CaseList cases={data.cases} lastRun={lastDone ?? null} />
        )}
      </section>
    </div>
  );
}

function RunForm({ cases, active, onStarted }: { cases: EvalCaseRow[]; active: boolean; onStarted: () => void }) {
  const { client } = useAuth();
  const [runs, setRuns] = useState(3);
  const [drafts, setDrafts] = useState(false);
  const [judge, setJudge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const count = cases.filter((c) => c.status === "gold" || (drafts && c.status === "draft")).length;
  const calls = count * runs;
  const tooMany = calls > MAX_EVAL_CALLS;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await startEvalRun(client, runs, drafts, judge);
      setMessage({ error: false, text: "Uruchomienie czeka w kolejce – worker zacznie w ciągu minuty." });
      onStarted();
    } catch (err) {
      setMessage({ error: true, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form aria-label="Uruchom testy" onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-4 text-sm">
        <label className="space-y-1">
          <span className="block font-semibold text-ink">Przebiegi na przypadek</span>
          <select value={runs} onChange={(e) => setRuns(Number(e.target.value))} className="rounded-lg border border-slate-300 px-2 py-1">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} />
          także szkice
        </label>
        <label className="flex items-center gap-2" title="Model-sędzia ocenia jakość odpowiedzi (wymaga JUDGE_MODEL w workerze)">
          <input type="checkbox" checked={judge} onChange={(e) => setJudge(e.target.checked)} />z sędzią
        </label>
      </div>
      <p className={`text-sm ${tooMany ? "text-red-800" : "text-slate-600"}`}>
        {count === 0
          ? "Brak przypadków do uruchomienia – zatwierdź przynajmniej jeden."
          : `${count} przypadk${count === 1 ? "" : "ów"} × ${runs} = ${calls} wywołań modelu${judge ? " (i tyle samo ocen sędziego)" : ""}${tooMany ? ` – limit to ${MAX_EVAL_CALLS}` : ""}.`}
      </p>
      <button
        type="submit"
        disabled={busy || active || count === 0 || tooMany}
        className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {active ? "Trwa inne uruchomienie" : "Uruchom"}
      </button>
      {message && (
        <p role={message.error ? "alert" : "status"} className={`text-sm ${message.error ? "text-red-800" : "text-slate-600"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}

function when(iso: string): string {
  return `${shortDate(warsawDay(iso))} ${warsawTime(iso)}`;
}

function RunList({ runs }: { runs: EvalRunRow[] }) {
  return (
    <ul className="space-y-2">
      {runs.map((r) => (
        <li key={r.id}>
          <Link to={`/admin/testy/uruchomienia/${r.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white p-3 text-sm shadow-sm">
            <span className="font-semibold text-ink">{when(r.created_at)}</span>
            <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold text-ink">{RUN_STATUS_LABELS[r.status]}</span>
            <span className="text-slate-600">
              {r.case_count} przyp. × {r.runs}
              {r.judge ? ", z sędzią" : ""}
            </span>
            {r.status === "running" && (
              <span className="text-slate-600">
                {r.done_calls}/{r.total_calls}
              </span>
            )}
            {r.status === "done" && r.report && (
              <span className="font-semibold text-ink">
                {pct(r.report.report.meanRate)} <span className="font-normal text-slate-500">(95% {range(r.report.report.meanInterval)})</span>
              </span>
            )}
            {r.status === "failed" && r.error && <span className="text-red-800">{r.error}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CaseList({ cases, lastRun }: { cases: EvalCaseRow[]; lastRun: EvalRunRow | null }) {
  const results = new Map((lastRun?.report?.report.cases ?? []).map((c) => [c.id, c]));
  return (
    <ul className="space-y-2">
      {cases.map((c) => {
        const result = results.get(c.id);
        return (
          <li key={c.id}>
            <Link to={`/admin/testy/${c.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white p-3 text-sm shadow-sm">
              <span className="min-w-0 flex-1 truncate font-semibold text-ink">{c.name}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[c.status]}`}>{CASE_STATUS_LABELS[c.status]}</span>
              {result && (
                <span className="text-xs text-slate-600" title="Wynik ostatniego uruchomienia">
                  {result.passes}/{result.runs}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
