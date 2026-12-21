/**
 * Runs the extraction evaluation set against the real model, N times per case, and prints a
 * report. Every answer goes to a JSONL file first, so the report (and the judge) can be
 * recomputed without paying for the model again (npm run eval:report).
 * Costs real API tokens: requires ANTHROPIC_API_KEY and EXTRACTION_MODEL (and JUDGE_MODEL for --judge).
 *
 *   npm run eval:extraction -w @czyzyk/worker -- [--runs 5] [--cases eval/local/gold.json]
 *     [--only id] [--include-drafts] [--concurrency 4] [--judge] [--judge-votes 3]
 *     [--baseline eval/results/earlier.jsonl] [--out eval/results/x.jsonl] [--verbose]
 */
import Anthropic from "@anthropic-ai/sdk";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AnthropicExtractionModel } from "../src/extraction/model.js";
import { flag, intOption, option } from "./cli.js";
import { AnthropicJudge, judgeAnswer, type JudgeRecord } from "../src/eval/judge.js";
import { buildReport, compareReports, formatReport, parseResults } from "../src/eval/report.js";
import { pool, runCases, selectCases, sha256, systemPromptHash, type RunMeta } from "../src/eval/runner.js";
import type { EvalCase } from "../src/eval/score.js";

const here = dirname(fileURLToPath(import.meta.url));
const apiKey = process.env.ANTHROPIC_API_KEY;
const modelName = process.env.EXTRACTION_MODEL;
const judgeModel = process.env.JUDGE_MODEL;
const threshold = Number(process.env.EXTRACTION_CONFIDENCE_THRESHOLD ?? 0.7);
const withJudge = flag("judge");
if (!apiKey || !modelName || (withJudge && !judgeModel)) {
  console.error("Ustaw ANTHROPIC_API_KEY i EXTRACTION_MODEL, a dla --judge także JUDGE_MODEL (patrz services/worker/.env.example).");
  process.exit(2);
}
if (withJudge && judgeModel === modelName) {
  console.warn("Uwaga: sędzia to ten sam model co ekstrakcja – modele zwykle oceniają własne odpowiedzi łagodniej.");
}

const casesFile = resolve(option("cases") ?? `${here}/cases.json`);
const casesText = readFileSync(casesFile, "utf8");
const { cases: all } = JSON.parse(casesText) as { cases: EvalCase[] };
const cases = selectCases(all, { only: option("only"), includeDrafts: flag("include-drafts") });
const drafts = all.filter((c) => c.review === "draft").length;
if (cases.length === 0) {
  console.error(drafts ? `Brak przypadków do uruchomienia: ${drafts} to szkice – przejrzyj je albo dodaj --include-drafts.` : "Brak przypadków do uruchomienia.");
  process.exit(2);
}
const runs = intOption("runs", 5);
const concurrency = intOption("concurrency", 4);

const out = resolve(option("out") ?? `${here}/results/${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
mkdirSync(dirname(out), { recursive: true });
const meta: RunMeta = {
  kind: "meta",
  model: modelName,
  startedAt: new Date().toISOString(),
  runs,
  threshold,
  casesFile,
  casesHash: sha256(casesText),
  promptHash: systemPromptHash(cases),
  ...(withJudge ? { judgeModel } : {}),
};
writeFileSync(out, `${JSON.stringify(meta)}\n`);
const write = (line: object) => appendFileSync(out, `${JSON.stringify(line)}\n`);

const client = new Anthropic({ apiKey, maxRetries: 4 });
console.log(`${cases.length} przypadków × ${runs} przebiegów${drafts && !flag("include-drafts") ? ` (pominięto szkice: ${drafts})` : ""} → ${out}`);
let done = 0;
const records = await runCases(cases, new AnthropicExtractionModel(client, modelName), {
  runs,
  concurrency,
  onRecord: (r) => {
    write(r);
    process.stdout.write(`\r${++done}/${cases.length * runs}`);
  },
});
process.stdout.write("\n");

const judgements: JudgeRecord[] = [];
if (withJudge) {
  const judge = new AnthropicJudge(client, judgeModel!);
  const votes = intOption("judge-votes", 1);
  const byId = new Map(cases.map((c) => [c.id, c]));
  await pool(
    records.filter((r) => !r.error).map((r) => async () => {
      const j = await judgeAnswer(judge, byId.get(r.case)!, r.run, r.operations, votes);
      judgements.push(j);
      write(j);
    }),
    concurrency,
  );
}

const report = buildReport(cases, records, threshold, judgements);
const baselineFile = option("baseline");
const comparison = baselineFile
  ? (() => {
      const base = parseResults(readFileSync(resolve(baselineFile), "utf8"));
      if (base.meta && base.meta.casesHash !== meta.casesHash) console.warn("Uwaga: wynik bazowy powstał na innym pliku przypadków.");
      return compareReports(buildReport(cases, base.runs, threshold, base.judgements), report);
    })()
  : undefined;
console.log(`\n${formatReport(report, { meta, comparison, verbose: flag("verbose") })}`);
process.exit(report.classes.failing + report.classes.flaky === 0 ? 0 : 1);
