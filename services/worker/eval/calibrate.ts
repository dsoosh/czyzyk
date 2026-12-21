/**
 * Judge calibration.
 *
 * 1. Template for manual scoring (no judge scores in it):
 *    npm run eval:calibrate -w @czyzyk/worker -- --template eval/results/x.jsonl [--size 30] [--seed 1] [--out eval/local/labels.json]
 * 2. After filling in "scores" (0/1/2) in the template:
 *    npm run eval:calibrate -w @czyzyk/worker -- --labels eval/local/labels.json eval/results/x.jsonl
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { intOption, option } from "./cli.js";
import { agreement, formatAgreement, makeTemplate, type HumanLabel } from "../src/eval/calibration.js";
import { parseResults } from "../src/eval/report.js";
import type { EvalCase } from "../src/eval/score.js";

const here = dirname(fileURLToPath(import.meta.url));
const templateOf = option("template");
const labelsFile = option("labels");
const resultsFile = templateOf ?? process.argv.at(-1);
if ((!templateOf && !labelsFile) || !resultsFile || !existsSync(resolve(resultsFile))) {
  console.error("Użycie: --template <wyniki.jsonl> albo --labels <etykiety.json> <wyniki.jsonl> (patrz eval/README.md).");
  process.exit(2);
}
const results = parseResults(readFileSync(resolve(resultsFile), "utf8"));
if (results.judgements.length === 0) {
  console.error("W pliku wyników nie ma ocen sędziego – uruchom ewaluację z --judge.");
  process.exit(2);
}

if (templateOf) {
  const casesFile = option("cases") ?? results.meta?.casesFile;
  if (!casesFile) {
    console.error("Podaj --cases.");
    process.exit(2);
  }
  const { cases } = JSON.parse(readFileSync(resolve(casesFile), "utf8")) as { cases: EvalCase[] };
  const template = makeTemplate(cases, results.runs, results.judgements, { size: intOption("size", 30), seed: intOption("seed", 1) });
  const out = resolve(option("out") ?? `${here}/local/labels.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(template, null, 2)}\n`);
  console.log(`Szablon: ${template.labels.length} odpowiedzi → ${out}. Wpisz oceny 0–2 w "scores" według "rubric", nie patrząc na wyniki sędziego.`);
} else {
  const { labels } = JSON.parse(readFileSync(resolve(labelsFile!), "utf8")) as { labels: HumanLabel[] };
  console.log(formatAgreement(agreement(labels, results.judgements)));
}
