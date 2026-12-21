import { CRITERIA, CRITERION_KEYS, type Criterion, type JudgeRecord } from "./judge.js";
import type { RunRecord } from "./runner.js";
import type { EvalCase } from "./score.js";
import { confusionMatrix, seededRandom, shuffle, weightedKappa } from "./stats.js";

/**
 * Judge calibration: a person scores a sample of answers with the same rubric, then we measure
 * how well the judge agrees. The template deliberately leaves out the judge's scores – seeing
 * them first anchors the person (and inflates agreement).
 */

export interface HumanLabel {
  case: string;
  run: number;
  messages: { author: string; text: string }[];
  operations: unknown[];
  /** Filled in by the person: 0, 1 or 2 per criterion (null = not scored yet). */
  scores: Record<Criterion, number | null>;
  comment?: string;
}

export function makeTemplate(
  cases: readonly EvalCase[],
  runs: readonly RunRecord[],
  judgements: readonly JudgeRecord[],
  { size, seed }: { size: number; seed: number },
): { rubric: Record<Criterion, string[]>; labels: HumanLabel[] } {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const judged = new Set(judgements.filter((j) => j.scores).map((j) => `${j.case}#${j.run}`));
  const pool = runs.filter((r) => judged.has(`${r.case}#${r.run}`) && byId.has(r.case)).sort((a, b) => `${a.case}#${a.run}`.localeCompare(`${b.case}#${b.run}`));
  const labels = shuffle(pool, seededRandom(seed))
    .slice(0, size)
    .map((r) => {
      const c = byId.get(r.case)!;
      return {
        case: r.case,
        run: r.run,
        messages: c.messages.map((m) => ({ author: m.author, text: m.text })),
        operations: r.operations,
        scores: Object.fromEntries(CRITERION_KEYS.map((k) => [k, null])) as Record<Criterion, null>,
      };
    });
  return { rubric: Object.fromEntries(CRITERION_KEYS.map((k) => [k, [...CRITERIA[k].anchors]])) as Record<Criterion, string[]>, labels };
}

export interface CriterionAgreement {
  criterion: Criterion;
  pairs: number;
  exact: number;
  kappa: number | null;
  /** matrix[human][judge] */
  matrix: number[][];
  /** Mean judge − human: positive = the judge is more lenient. */
  bias: number;
}

export function agreement(labels: readonly HumanLabel[], judgements: readonly JudgeRecord[]): CriterionAgreement[] {
  const judge = new Map(judgements.filter((j) => j.scores).map((j) => [`${j.case}#${j.run}`, j.scores!]));
  return CRITERION_KEYS.map((criterion) => {
    const pairs: [number, number][] = labels.flatMap((l) => {
      const h = l.scores[criterion];
      const j = judge.get(`${l.case}#${l.run}`)?.[criterion];
      return h === null || h === undefined || j === undefined ? [] : [[h, j] as [number, number]];
    });
    return {
      criterion,
      pairs: pairs.length,
      exact: pairs.length ? pairs.filter(([h, j]) => h === j).length / pairs.length : Number.NaN,
      kappa: weightedKappa(pairs, 3),
      matrix: confusionMatrix(pairs, 3),
      bias: pairs.length ? pairs.reduce((s, [h, j]) => s + j - h, 0) / pairs.length : Number.NaN,
    };
  });
}

export function formatAgreement(rows: readonly CriterionAgreement[]): string {
  const out: string[] = [];
  for (const r of rows) {
    const kappa = r.kappa === null ? "n/d" : r.kappa.toFixed(2);
    const verdict = r.kappa === null ? "" : r.kappa >= 0.6 ? " – można ufać" : r.kappa >= 0.4 ? " – umiarkowanie" : " – nie ufać, popraw rubrykę lub prompt sędziego";
    out.push(
      `${CRITERIA[r.criterion].label}: ${r.pairs} par, zgodność ${Math.round(100 * r.exact)}%, kappa ${kappa}${verdict}, sędzia ${r.bias >= 0 ? "+" : ""}${r.bias.toFixed(2)} względem człowieka`,
      "    człowiek \\ sędzia   0   1   2",
      ...r.matrix.map((row, i) => `    ${i}                 ${row.map((v) => String(v).padStart(3)).join(" ")}`),
    );
  }
  return out.join("\n");
}
