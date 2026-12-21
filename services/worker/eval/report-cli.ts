/**
 * Recomputes the report from a results file, without calling any model.
 *
 *   npm run eval:report -w @czyzyk/worker -- eval/results/x.jsonl [--cases file] [--baseline other.jsonl] [--verbose]
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { flag, option } from "./cli.js";
import { buildReport, compareReports, formatReport, parseResults } from "../src/eval/report.js";
import type { EvalCase } from "../src/eval/score.js";

// The results file comes first, before any option.
const file = process.argv[2]?.startsWith("--") ? undefined : process.argv[2];
if (!file) {
  console.error("Podaj plik wyników: npm run eval:report -w @czyzyk/worker -- eval/results/<plik>.jsonl");
  process.exit(2);
}
const results = parseResults(readFileSync(resolve(file), "utf8"));
const casesFile = option("cases") ?? results.meta?.casesFile;
if (!casesFile) {
  console.error("Plik wyników nie wskazuje pliku przypadków – podaj --cases.");
  process.exit(2);
}
const { cases } = JSON.parse(readFileSync(resolve(casesFile), "utf8")) as { cases: EvalCase[] };
const threshold = results.meta?.threshold ?? 0.7;
const report = buildReport(cases, results.runs, threshold, results.judgements);
const baselineFile = option("baseline");
const comparison = baselineFile
  ? (() => {
      const base = parseResults(readFileSync(resolve(baselineFile), "utf8"));
      return compareReports(buildReport(cases, base.runs, threshold, base.judgements), report);
    })()
  : undefined;
console.log(formatReport(report, { meta: results.meta, comparison, verbose: flag("verbose") }));
