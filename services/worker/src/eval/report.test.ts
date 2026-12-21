import { describe, expect, it } from "vitest";
import type { JudgeRecord } from "./judge.js";
import { buildReport, compareReports, formatReport, parseResults } from "./report.js";
import type { RunRecord } from "./runner.js";
import type { EvalCase } from "./score.js";

const payment: EvalCase = {
  id: "skladka",
  stratum: "payment",
  messages: [{ author: "Pani Ania", sent_at: "2026-10-07T09:00:00+02:00", text: "Składka 10 zł do piątku" }],
  expected: [{ op: "create", type: "payment", fields: { amount_pln: 10, due_date: "2026-10-09" } }],
};
const chat: EvalCase = {
  id: "podziekowania",
  stratum: "none-triage",
  messages: [{ author: "Rodzic", sent_at: "2026-10-07T09:00:00+02:00", text: "Dziękujemy!" }],
  expected: [],
};

const pay = (amount: number) => ({
  op: "create",
  type: "payment",
  data: { description: "Składka", amount_pln: amount, due_date: "2026-10-09" },
  source_messages: ["W1"],
  confidence: 0.9,
  rationale: "r",
});
const run = (c: string, n: number, operations: unknown[], extra: Partial<RunRecord> = {}): RunRecord => ({
  kind: "run",
  case: c,
  run: n,
  operations,
  durationMs: 1,
  usage: { input_tokens: 100, output_tokens: 10 },
  ...extra,
});

// skladka: 3/5 (two runs read 100 zł), podziekowania: 5/5.
const runs: RunRecord[] = [
  ...[10, 100, 10, 100, 10].map((a, i) => run("skladka", i + 1, [pay(a)])),
  ...[1, 2, 3, 4, 5].map((i) => run("podziekowania", i, [])),
];

describe("buildReport", () => {
  const report = buildReport([payment, chat], runs, 0.7);

  it("scores every run and classifies cases", () => {
    const s = report.cases.find((c) => c.id === "skladka")!;
    expect(s).toMatchObject({ runs: 5, passes: 3, rate: 0.6, class: "flaky" });
    expect(s.interval.low).toBeCloseTo(0.2307, 3);
    expect(s.problems[0]![1]).toBe(2);
    expect(s.problems.some(([p]) => p.startsWith("brak oczekiwanej operacji: create payment"))).toBe(true);
    expect(report.cases.find((c) => c.id === "podziekowania")).toMatchObject({ passes: 5, class: "stable", stability: 1 });
    expect(report.classes).toEqual({ stable: 1, flaky: 1, failing: 0 });
  });

  it("aggregates pass@k, pass^k, stability, strata and tokens", () => {
    expect(report.meanRate).toBeCloseTo(0.8);
    expect(report.passAt).toEqual([{ k: 1, value: 0.8 }, { k: 5, value: 1 }]);
    expect(report.passHat[1]).toEqual({ k: 5, value: 0.5 });
    // skladka: 3 runs "10", 2 runs "100" → 4 of 10 pairs identical.
    expect(report.cases[0]!.stability).toBeCloseTo(0.4);
    expect(report.byStratum.map((s) => s.stratum)).toEqual(["payment", "none-triage"]);
    expect(report.tokens).toEqual({ input: 1000, output: 100 });
  });

  it("counts model errors as failed runs", () => {
    const r = buildReport([payment], [run("skladka", 1, [pay(10)]), run("skladka", 2, [], { error: "529" })], 0.7);
    expect(r.cases[0]).toMatchObject({ passes: 1, errors: 1 });
    expect(r.cases[0]!.problems[0]).toEqual(["błąd modelu: 529", 1]);
  });

  it("averages judge scores and their spread", () => {
    const j = (n: number, faithfulness: number): JudgeRecord => ({
      kind: "judge",
      case: "skladka",
      run: n,
      model: "j",
      votes: 3,
      scores: { faithfulness, completeness: 2, concision: 2, typing: 2 },
      spread: { faithfulness: 1, completeness: 0, concision: 0, typing: 0 },
    });
    const r = buildReport([payment, chat], runs, 0.7, [j(1, 2), j(2, 0), { ...j(3, 0), scores: null }]);
    expect(r.cases[0]!.judge?.faithfulness).toBe(1);
    expect(r.judge?.[0]).toEqual({ criterion: "faithfulness", mean: 1, distribution: [1, 0, 1], meanSpread: 1 });
  });
});

describe("compareReports", () => {
  it("pairs cases and marks noise", () => {
    const baseline = buildReport([payment, chat], runs, 0.7);
    const better = buildReport([payment, chat], [...[1, 2, 3, 4, 5].map((i) => run("skladka", i, [pay(10)])), ...runs.slice(5)], 0.7);
    const c = compareReports(baseline, better);
    expect(c.common).toBe(2);
    expect(c.diff).toBeCloseTo(0.2);
    expect(c.changed).toEqual([{ id: "skladka", before: 0.6, after: 1, clear: false }]);
    expect(formatReport(better, { comparison: c })).toContain("skladka: 60% → 100% (w granicach szumu)");
  });
});

describe("results file", () => {
  it("round-trips meta, runs and judgements", () => {
    const meta = { kind: "meta", model: "m", startedAt: "t", runs: 5, threshold: 0.7, casesFile: "c", casesHash: "a", promptHash: "b" };
    const text = [meta, runs[0], { kind: "judge", case: "skladka", run: 1, model: "j", scores: null, votes: 0 }].map((l) => JSON.stringify(l)).join("\n");
    const parsed = parseResults(`${text}\n`);
    expect(parsed.meta?.model).toBe("m");
    expect(parsed.runs).toHaveLength(1);
    expect(parsed.judgements).toHaveLength(1);
  });

  it("prints flaky cases with their problems", () => {
    const text = formatReport(buildReport([payment, chat], runs, 0.7));
    expect(text).toMatch(/~ skladka {2}3\/5 \(60%, 95% 23%–88%\)/);
    expect(text).toContain("[2/5] brak oczekiwanej operacji");
    expect(text).toContain("pass^k (za każdym razem): k=1 80%, k=5 50%");
  });
});
