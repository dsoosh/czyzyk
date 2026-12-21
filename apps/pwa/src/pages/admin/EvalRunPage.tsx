import { Link, useParams } from "react-router";
import { useAuth } from "../../auth/AuthProvider";
import { LoadError, Loading } from "../../components/ui";
import { CRITERION_LABELS, fetchEvalRun, pct, range, RUN_STATUS_LABELS, type CaseReport, type StoredReport } from "../../lib/evals";
import { useLoader, useOnForeground } from "../../lib/useLoader";

const CLASS_LABELS: Record<CaseReport["class"], string> = { stable: "stabilny", flaky: "niestabilny", failing: "stale błędny" };
const CLASS_STYLES: Record<CaseReport["class"], string> = {
  stable: "bg-earth/30 text-ink",
  flaky: "bg-sun/40 text-ink",
  failing: "bg-red-100 text-red-800",
};

/** Report of one evaluation run (extraction-eval). */
export function EvalRunPage() {
  const { id = "" } = useParams();
  const { client } = useAuth();
  const { data, error, reload } = useLoader(() => fetchEvalRun(client, id), [client, id]);
  useOnForeground(reload);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (data === undefined) return <Loading />;
  if (!data) return <p className="text-slate-600">Nie ma takiego uruchomienia (przechowywane jest 20 ostatnich).</p>;

  return (
    <div className="space-y-4">
      <Link to="/admin/testy" className="text-sm text-brand-700 underline">
        ← Testy
      </Link>
      <h1 className="font-display text-3xl font-bold text-ink">Uruchomienie</h1>
      <p className="text-sm text-slate-600">
        {RUN_STATUS_LABELS[data.status]} · {data.case_count} przypadków × {data.runs} przebiegów{data.judge ? " · z sędzią" : ""}
        {data.model && ` · model ${data.model}`}
        {data.prompt_hash && ` · prompt ${data.prompt_hash}`}
      </p>
      {data.status === "running" && (
        <p role="status" className="text-sm text-slate-600">
          Postęp: {data.done_calls}/{data.total_calls} wywołań.{" "}
          <button type="button" onClick={reload} className="text-brand-700 underline">
            Odśwież
          </button>
        </p>
      )}
      {data.status === "failed" && <p className="text-sm text-red-800">{data.error}</p>}
      {data.report && <Report stored={data.report} />}
    </div>
  );
}

function Report({ stored }: { stored: StoredReport }) {
  const { report, names, previous, notes } = stored;
  const name = (id: string) => names[id] ?? "(usunięty przypadek)";
  const k = report.runsPerCase;
  const cases = [...report.cases].sort((a, b) => a.rate - b.rate || name(a.id).localeCompare(name(b.id)));
  return (
    <div className="space-y-4">
      <section aria-label="Podsumowanie" className="space-y-1 rounded-2xl bg-white p-4 text-sm shadow-sm">
        <p className="text-2xl font-bold text-ink">
          {pct(report.meanRate)} <span className="text-sm font-normal text-slate-600">zaliczonych przebiegów (95% {range(report.meanInterval)})</span>
        </p>
        <p>
          Stabilne {report.classes.stable}, niestabilne {report.classes.flaky}, stale błędne {report.classes.failing}.
        </p>
        {k > 1 && (
          <p title="pass^k: wszystkie przebiegi przypadku zaliczone – tak często rodzina zobaczy dobry wynik">
            Za każdym razem dobrze (pass^{k}): {pct(report.passHat.find((p) => p.k === k)?.value ?? 0)}; choć raz dobrze (pass@{k}):{" "}
            {pct(report.passAt.find((p) => p.k === k)?.value ?? 0)}.
          </p>
        )}
        <p>Powtarzalność odpowiedzi: {report.stability.toFixed(2)} (1 = zawsze te same operacje).</p>
        <p className="text-xs text-slate-500">
          Tokeny: wejście {report.tokens.input}, wyjście {report.tokens.output}.
        </p>
        {previous && (
          <p>
            Względem poprzedniego: {previous.comparison.diff >= 0 ? "+" : ""}
            {Math.round(100 * previous.comparison.diff)} p.p. (95% {Math.round(100 * previous.comparison.interval.low)}…
            {Math.round(100 * previous.comparison.interval.high)} p.p.) –{" "}
            <strong>{previous.comparison.significant ? "różnica istotna" : "w granicach szumu"}</strong>.
          </p>
        )}
        {notes.map((n) => (
          <p key={n} className="text-amber-800">
            {n}
          </p>
        ))}
      </section>
      {report.judge && (
        <section aria-label="Sędzia" className="space-y-1 rounded-2xl bg-white p-4 text-sm shadow-sm">
          <h2 className="font-semibold text-ink">Ocena sędziego (0–2)</h2>
          {report.judge.map((j) => (
            <p key={j.criterion}>
              {CRITERION_LABELS[j.criterion] ?? j.criterion}: {j.mean.toFixed(2)}{" "}
              <span className="text-xs text-slate-500">(0/1/2: {j.distribution.join("/")})</span>
            </p>
          ))}
        </section>
      )}
      {previous && previous.comparison.changed.length > 0 && (
        <section aria-label="Zmiany" className="space-y-1 rounded-2xl bg-white p-4 text-sm shadow-sm">
          <h2 className="font-semibold text-ink">Zmiany względem poprzedniego</h2>
          {previous.comparison.changed.map((c) => (
            <p key={c.id}>
              {c.after > c.before ? "↑" : "↓"} {name(c.id)}: {pct(c.before)} → {pct(c.after)}
              {c.clear ? "" : <span className="text-slate-500"> (w granicach szumu)</span>}
            </p>
          ))}
        </section>
      )}
      <ul aria-label="Wyniki przypadków" className="space-y-2">
        {cases.map((c) => (
          <li key={c.id} className="space-y-1 rounded-2xl bg-white p-3 text-sm shadow-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link to={`/admin/testy/${c.id}`} className="font-semibold text-ink underline">
                {name(c.id)}
              </Link>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${CLASS_STYLES[c.class]}`}>{CLASS_LABELS[c.class]}</span>
              <span>
                {c.passes}/{c.runs} <span className="text-xs text-slate-500">(95% {range(c.interval)})</span>
              </span>
            </div>
            {c.problems.length > 0 && (
              <ul className="space-y-0.5 text-xs text-slate-700">
                {c.problems.slice(0, 5).map(([problem, n]) => (
                  <li key={problem} className="break-words">
                    [{n}/{c.runs}] {problem}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
