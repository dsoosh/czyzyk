import { describe, expect, it } from "vitest";
import { agreement, formatAgreement, makeTemplate, type HumanLabel } from "./calibration.js";
import type { JudgeRecord } from "./judge.js";
import type { RunRecord } from "./runner.js";
import type { EvalCase } from "./score.js";

const c: EvalCase = { id: "a", messages: [{ author: "N", sent_at: "2026-10-07T08:00:00Z", text: "Bal w piątek" }], expected: [] };
const run = (n: number): RunRecord => ({ kind: "run", case: "a", run: n, operations: [{ op: "create", n }], durationMs: 1 });
const judged = (n: number, faithfulness: number | null): JudgeRecord => ({
  kind: "judge",
  case: "a",
  run: n,
  model: "j",
  votes: 1,
  scores: faithfulness === null ? null : { faithfulness, completeness: 2, concision: 1, typing: 2 },
});

describe("makeTemplate", () => {
  it("samples judged runs reproducibly and hides the judge's scores", () => {
    const runs = [1, 2, 3, 4].map(run);
    const judgements = [judged(1, 2), judged(2, 1), judged(3, 0), judged(4, null)];
    const t = makeTemplate([c], runs, judgements, { size: 2, seed: 3 });
    expect(t).toEqual(makeTemplate([c], runs, judgements, { size: 2, seed: 3 }));
    expect(t.labels).toHaveLength(2);
    expect(t.labels.every((l) => l.run !== 4)).toBe(true);
    expect(t.labels[0]!.scores).toEqual({ faithfulness: null, completeness: null, concision: null, typing: null });
    expect(JSON.stringify(t)).not.toContain('"votes"');
    expect(t.rubric.faithfulness).toHaveLength(3);
  });
});

describe("agreement", () => {
  const label = (n: number, faithfulness: number | null): HumanLabel => ({
    case: "a",
    run: n,
    messages: [],
    operations: [],
    scores: { faithfulness, completeness: 2, concision: 2, typing: 2 },
  });

  it("counts exact agreement, kappa, the matrix and the judge's leniency", () => {
    const rows = agreement([label(1, 2), label(2, 0), label(3, 0), label(4, 1)], [judged(1, 2), judged(2, 1), judged(3, 0), judged(4, 1)]);
    const f = rows.find((r) => r.criterion === "faithfulness")!;
    expect(f.pairs).toBe(4);
    expect(f.exact).toBe(0.75);
    expect(f.matrix).toEqual([
      [1, 1, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]);
    expect(f.bias).toBe(0.25);
    expect(f.kappa).toBeCloseTo(0.8);
    // Concision: the human always says 2, the judge always 1 → no agreement beyond chance.
    const k = rows.find((r) => r.criterion === "concision")!;
    expect(k.exact).toBe(0);
    expect(k.kappa).toBe(0);
    expect(formatAgreement(rows)).toContain("wierność: 4 pary".replace("pary", "par"));
  });

  it("skips unscored labels and unjudged runs", () => {
    const rows = agreement([label(1, null), label(2, 1)], [judged(1, 2)]);
    expect(rows[0]!.pairs).toBe(0);
  });
});
