/**
 * Exports candidate evaluation cases from the database into eval/local/ (not in the repository).
 * Prints only counts – never message content.
 *
 *   DATABASE_URL=… npm run eval:export -w @czyzyk/worker -- --since 2026-09-01 [--until 2026-12-01]
 *     [--group Motylki] [--per-stratum 8] [--seed 1] [--out eval/local/candidates.json] [--no-pseudonymize]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { flag, intOption, option } from "./cli.js";
import { loadExportRows } from "../src/eval/exportRows.js";
import { buildCases, STRATA } from "../src/eval/sample.js";

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.DATABASE_URL;
const since = option("since");
if (!url || !since) {
  console.error("Ustaw DATABASE_URL i podaj --since RRRR-MM-DD (patrz eval/README.md).");
  process.exit(2);
}
const until = option("until") ?? new Date().toISOString().slice(0, 10);
const perStratum = intOption("per-stratum", 8);
const seed = intOption("seed", 1);
const pseudonymize = !flag("no-pseudonymize");
const out = resolve(option("out") ?? `${here}/local/candidates.json`);

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const rows = await loadExportRows(client, { since: new Date(since), until: new Date(until), group: option("group") });
  const cases = buildCases(rows, { perStratum, seed, pseudonymize });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(
    out,
    `${JSON.stringify(
      {
        description: `Kandydaci z bazy ${since}…${until}${option("group") ? `, grupy „${option("group")}”` : ""}; ziarno ${seed}, do ${perStratum} na warstwę. Szkice – przejrzyj przed użyciem (eval/README.md).`,
        pseudonymized: pseudonymize,
        cases,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Wiadomości: ${rows.messages.filter((m) => m.candidate !== false).length}, zmiany elementów: ${rows.changes.length}, elementy: ${rows.items.length}`);
  for (const s of STRATA) console.log(`  ${s}: ${cases.filter((c) => c.stratum === s).length}`);
  console.log(`Zapisano ${cases.length} przypadków → ${out}${pseudonymize ? "" : "  (UWAGA: bez pseudonimizacji)"}`);
} finally {
  await client.end();
}
