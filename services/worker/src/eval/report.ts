import { CRITERIA, CRITERION_KEYS, type Criterion, type JudgeRecord } from "./judge.js";
import type { RunMeta, RunRecord } from "./runner.js";
import { operationSignature, scoreCase, type EvalCase } from "./score.js";
import { bootstrapMean, mean, meanPairwiseJaccard, pairedDifference, passAtK, passHatK, wilson, type Interval } from "./stats.js";

export type ResultLine = RunMeta | RunRecord | JudgeRecord;

export function parseResults(jsonl: string): { meta: RunMeta | null; runs: RunRecord[]; judgements: JudgeRecord[] } {
  const lines = jsonl.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as ResultLine);
  return {
    meta: (lines.find((l) => l.kind === "meta") as RunMeta | undefined) ?? null,
    runs: lines.filter((l): l is RunRecord => l.kind === "run"),
    judgements: lines.filter((l): l is JudgeRecord => l.kind === "judge"),
  };
}

export type CaseClass = "stable" | "flaky" | "failing";

export interface CaseReport {
  id: string;
  stratum?: string;
  runs: number;
  passes: number;
  rate: number;
  interval: Interval;
  class: CaseClass;
  /** Mean pairwise Jaccard of operation signatures between runs (1 = identical answers). */
  stability: number;
  errors: number;
  /** Problem → in how many runs it appeared, most frequent first. */
  problems: [string, number][];
  /** Mean judge score per criterion over judged runs. */
  judge?: Partial<Record<Criterion, number>>;
}

export interface Report {
  cases: CaseReport[];
  runsPerCase: number;
  meanRate: number;
  meanInterval: Interval;
  passAt: { k: number; value: number }[];
  passHat: { k: number; value: number }[];
  stability: number;
  classes: Record<CaseClass, number>;
  byStratum: { stratum: string; cases: number; meanRate: number }[];
  tokens: { input: number; output: number };
  judge?: { criterion: Criterion; mean: number; distribution: [number, number, number]; meanSpread: number }[];
}

/** Scores every recorded run against its case and aggregates. Cases without runs are left out. */
export function buildReport(cases: readonly EvalCase[], runs: readonly RunRecord[], threshold: number, judgements: readonly JudgeRecord[] = []): Report {
  const byCase = new Map<string, RunRecord[]>();
  for (const r of runs) byCase.set(r.case, [...(byCase.get(r.case) ?? []), r]);
  const tokens = { input: 0, output: 0 };
  for (const r of runs) {
    tokens.input += r.usage?.input_tokens ?? 0;
    tokens.output += r.usage?.output_tokens ?? 0;
  }

  const reports: CaseReport[] = [];
  for (const c of cases) {
    const own = (byCase.get(c.id) ?? []).sort((a, b) => a.run - b.run);
    if (own.length === 0) continue;
    const problems = new Map<string, number>();
    const signatures: Set<string>[] = [];
    let passes = 0;
    let errors = 0;
    for (const r of own) {
      if (r.error) {
        errors++;
        problems.set(`błąd modelu: ${r.error}`, (problems.get(`błąd modelu: ${r.error}`) ?? 0) + 1);
        signatures.push(new Set(["(błąd)"]));
        continue;
      }
      const s = scoreCase(c, r.operations, threshold);
      if (s.pass) passes++;
      for (const p of new Set(s.problems)) problems.set(p, (problems.get(p) ?? 0) + 1);
      signatures.push(new Set(s.operations.filter((o) => o.confidence >= threshold).map(operationSignature)));
    }
    const judged = judgements.filter((j) => j.case === c.id && j.scores);
    reports.push({
      id: c.id,
      ...(c.stratum ? { stratum: c.stratum } : {}),
      runs: own.length,
      passes,
      rate: passes / own.length,
      interval: wilson(passes, own.length),
      class: passes === own.length ? "stable" : passes === 0 ? "failing" : "flaky",
      stability: meanPairwiseJaccard(signatures),
      errors,
      problems: [...problems].sort((a, b) => b[1] - a[1]),
      ...(judged.length
        ? { judge: Object.fromEntries(CRITERION_KEYS.map((k) => [k, mean(judged.map((j) => j.scores![k]))])) }
        : {}),
    });
  }

  const runsPerCase = Math.min(...reports.map((r) => r.runs));
  const ks = [1, ...(runsPerCase > 1 ? [runsPerCase] : [])];
  const strata = new Map<string, CaseReport[]>();
  for (const r of reports) strata.set(r.stratum ?? "(bez warstwy)", [...(strata.get(r.stratum ?? "(bez warstwy)") ?? []), r]);
  const judgedAll = judgements.filter((j) => j.scores && reports.some((r) => r.id === j.case));

  return {
    cases: reports,
    runsPerCase,
    meanRate: mean(reports.map((r) => r.rate)),
    meanInterval: bootstrapMean(reports.map((r) => r.rate)),
    passAt: ks.map((k) => ({ k, value: mean(reports.map((r) => passAtK(r.runs, r.passes, k))) })),
    passHat: ks.map((k) => ({ k, value: mean(reports.map((r) => passHatK(r.runs, r.passes, k))) })),
    stability: mean(reports.map((r) => r.stability)),
    classes: {
      stable: reports.filter((r) => r.class === "stable").length,
      flaky: reports.filter((r) => r.class === "flaky").length,
      failing: reports.filter((r) => r.class === "failing").length,
    },
    byStratum: [...strata].map(([stratum, rs]) => ({ stratum, cases: rs.length, meanRate: mean(rs.map((r) => r.rate)) })),
    tokens,
    ...(judgedAll.length
      ? {
          judge: CRITERION_KEYS.map((criterion) => {
            const values = judgedAll.map((j) => j.scores![criterion]);
            return {
              criterion,
              mean: mean(values),
              distribution: [0, 1, 2].map((s) => values.filter((v) => v === s).length) as [number, number, number],
              meanSpread: mean(judgedAll.map((j) => j.spread?.[criterion] ?? 0)),
            };
          }),
        }
      : {}),
  };
}

export interface Comparison {
  common: number;
  diff: number;
  interval: Interval;
  significant: boolean;
  /** Cases whose pass rate changed, with whether the change is beyond per-case noise (Wilson intervals do not overlap). */
  changed: { id: string; before: number; after: number; clear: boolean }[];
}

export function compareReports(baseline: Report, candidate: Report): Comparison {
  const before = new Map(baseline.cases.map((c) => [c.id, c]));
  const pairs = candidate.cases.filter((c) => before.has(c.id)).map((c) => [before.get(c.id)!, c] as const);
  const { diff, interval, significant } = pairedDifference(
    pairs.map(([b]) => b.rate),
    pairs.map(([, a]) => a.rate),
  );
  return {
    common: pairs.length,
    diff,
    interval,
    significant,
    changed: pairs
      .filter(([b, a]) => b.rate !== a.rate)
      .map(([b, a]) => ({ id: a.id, before: b.rate, after: a.rate, clear: a.interval.low > b.interval.high || a.interval.high < b.interval.low }))
      .sort((x, y) => y.after - y.before - (x.after - x.before)),
  };
}

const pct = (x: number) => `${Math.round(100 * x)}%`;
const range = (i: Interval) => `${pct(i.low)}–${pct(i.high)}`;
const CLASS_LABELS: Record<CaseClass, string> = { stable: "stabilny", flaky: "niestabilny", failing: "stale błędny" };
const MARK: Record<CaseClass, string> = { stable: "✓", flaky: "~", failing: "✗" };

export function formatReport(report: Report, { meta, comparison, verbose }: { meta?: RunMeta | null; comparison?: Comparison; verbose?: boolean } = {}): string {
  const out: string[] = [];
  if (meta) out.push(`Model ${meta.model}, prompt ${meta.promptHash}, przypadki ${meta.casesHash}, ${meta.runs} przebieg(ów) na przypadek, ${meta.startedAt}`, "");

  for (const c of [...report.cases].sort((a, b) => a.rate - b.rate || a.id.localeCompare(b.id))) {
    const judge = c.judge ? `  sędzia: ${CRITERION_KEYS.map((k) => `${CRITERIA[k].label} ${c.judge![k]?.toFixed(1)}`).join(", ")}` : "";
    out.push(`${MARK[c.class]} ${c.id}  ${c.passes}/${c.runs} (${pct(c.rate)}, 95% ${range(c.interval)})  stabilność ${c.stability.toFixed(2)}${judge}`);
    if (c.class !== "stable" || verbose) for (const [p, n] of c.problems.slice(0, verbose ? undefined : 4)) out.push(`    [${n}/${c.runs}] ${p}`);
  }

  out.push(
    "",
    `Przypadki: ${report.cases.length} – ${(Object.keys(CLASS_LABELS) as CaseClass[]).map((k) => `${CLASS_LABELS[k]} ${report.classes[k]}`).join(", ")}`,
    `Średni odsetek zaliczeń: ${pct(report.meanRate)} (95% bootstrap ${range(report.meanInterval)})`,
    `pass@k (choć raz): ${report.passAt.map((p) => `k=${p.k} ${pct(p.value)}`).join(", ")}`,
    `pass^k (za każdym razem): ${report.passHat.map((p) => `k=${p.k} ${pct(p.value)}`).join(", ")}`,
    `Stabilność odpowiedzi (Jaccard): ${report.stability.toFixed(2)}`,
  );
  if (report.byStratum.length > 1) {
    out.push("Warstwy:", ...report.byStratum.map((s) => `  ${s.stratum}: ${s.cases} przyp., ${pct(s.meanRate)}`));
  }
  if (report.judge) {
    out.push(
      "Sędzia (średnia 0–2, rozkład 0/1/2, rozrzut głosów):",
      ...report.judge.map((j) => `  ${CRITERIA[j.criterion].label}: ${j.mean.toFixed(2)}  [${j.distribution.join("/")}]  rozrzut ${j.meanSpread.toFixed(2)}`),
    );
  }
  out.push(`Tokeny: wejście ${report.tokens.input}, wyjście ${report.tokens.output}`);

  if (comparison) {
    out.push(
      "",
      `Porównanie z bazowym (${comparison.common} wspólnych przypadków): ${comparison.diff >= 0 ? "+" : ""}${Math.round(100 * comparison.diff)} p.p. (95% ${Math.round(100 * comparison.interval.low)}…${Math.round(100 * comparison.interval.high)} p.p.) – ${comparison.significant ? "różnica istotna" : "w granicach szumu"}`,
      ...comparison.changed.map((c) => `  ${c.after > c.before ? "↑" : "↓"} ${c.id}: ${pct(c.before)} → ${pct(c.after)}${c.clear ? "" : " (w granicach szumu)"}`),
    );
  }
  return out.join("\n");
}
