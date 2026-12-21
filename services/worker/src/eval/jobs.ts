import type pg from "pg";
import type { Logger } from "pino";
import { errorLabel } from "../extraction/llmLog.js";
import type { ExtractionModel } from "../extraction/model.js";
import { loadExportRows } from "./exportRows.js";
import { judgeAnswer, type JudgeClient, type JudgeRecord } from "./judge.js";
import { buildReport, compareReports, type Comparison, type Report } from "./report.js";
import { runCases, systemPromptHash, type PromptSetup, type RunRecord } from "./runner.js";
import { caseForMessage } from "./sample.js";
import type { EvalCase } from "./score.js";

/**
 * Evaluation from the admin panel (extraction-eval): drafts of cases added from the chat and
 * queued evaluation runs. Logs carry ids, counts and statuses only – never message content.
 */

export interface EvalJobDeps {
  db: pg.Pool;
  model: ExtractionModel;
  judge?: JudgeClient;
  logger: Logger;
  threshold: number;
  /** Model calls in flight (default 4). */
  concurrency?: number;
}

/** What the panel shows for a finished run (eval_runs.report). */
export interface StoredReport {
  report: Report;
  /** Case id → name at the time of the run (cases may be renamed or deleted later). */
  names: Record<string, string>;
  previous?: { id: string; model: string | null; promptHash: string | null; comparison: Comparison };
  notes: string[];
}

const RUN_TIMEOUT_HOURS = 2;
const KEEP_RUNS = 20;

/** Builds the drafts of cases the admin added from the chat. Returns how many were handled. */
export async function buildPendingCases(deps: Pick<EvalJobDeps, "db" | "logger">): Promise<number> {
  const { rows } = await deps.db.query<{ id: string; message_id: string | null; group_id: string | null; sent_at: Date | null }>(
    `select c.id, c.source_message_id as message_id, m.group_id, m.sent_at
       from public.eval_cases c left join public.messages m on m.id = c.source_message_id
      where c.status = 'building' order by c.created_at limit 10`,
  );
  for (const row of rows) {
    let failure: string | null = null;
    let data: EvalCase | null = null;
    if (!row.message_id || !row.group_id || !row.sent_at) failure = "Wiadomość została usunięta.";
    else {
      const client = await deps.db.connect();
      try {
        const rowsForCase = await loadExportRows(client, {
          groupId: row.group_id,
          since: row.sent_at,
          until: new Date(row.sent_at.getTime() + 86_400_000),
        });
        data = caseForMessage(rowsForCase, row.message_id);
        if (!data) failure = "Wiadomość nie została jeszcze przeanalizowana albo nie ma treści.";
      } catch (error) {
        failure = `Nie udało się zbudować przypadku (${errorLabel(error)}).`;
      } finally {
        client.release();
      }
    }
    if (data) {
      const { id: _id, ...stored } = data;
      await deps.db.query("update public.eval_cases set status = 'draft', data = $2, error = null, updated_at = now() where id = $1 and status = 'building'", [
        row.id,
        stored,
      ]);
    } else {
      await deps.db.query("update public.eval_cases set status = 'failed', error = $2, updated_at = now() where id = $1 and status = 'building'", [row.id, failure]);
    }
  }
  if (rows.length) deps.logger.info({ cases: rows.length }, "eval cases built");
  return rows.length;
}

/** The prompt setup production uses: the admin's template and the kindergarten description. */
async function promptSetup(db: pg.Pool): Promise<PromptSetup> {
  const { rows: prompt } = await db.query<{ template: string }>("select template from public.llm_prompts where key = 'extraction'");
  const { rows: profile } = await db.query<{ content: string }>("select content from public.kindergarten_profile");
  return { promptTemplate: prompt[0]?.template ?? null, kindergarten: profile[0]?.content ?? "" };
}

async function loadResults(db: pg.Pool, runId: string): Promise<{ runs: RunRecord[]; judgements: JudgeRecord[] }> {
  const { rows } = await db.query<{ case_id: string; run_no: number; operations: unknown[]; error: string | null; usage: RunRecord["usage"] | null; judge: JudgeRecord | null; duration_ms: number | null }>(
    "select case_id, run_no, operations, error, usage, judge, duration_ms from public.eval_results where run_id = $1 and case_id is not null",
    [runId],
  );
  return {
    runs: rows.map((r) => ({
      kind: "run",
      case: r.case_id,
      run: r.run_no,
      operations: r.operations,
      durationMs: r.duration_ms ?? 0,
      ...(r.error ? { error: r.error } : {}),
      ...(r.usage ? { usage: r.usage } : {}),
    })),
    judgements: rows.flatMap((r) => (r.judge ? [r.judge] : [])),
  };
}

/** A stored case is usable when it has new messages and a list of expectations. */
function isRunnable(data: unknown): data is Omit<EvalCase, "id"> {
  const d = data as Partial<EvalCase> | null;
  return !!d && Array.isArray(d.messages) && d.messages.length > 0 && Array.isArray(d.expected);
}

/**
 * Runs the oldest queued evaluation, if any: every case `runs` times on the production prompt
 * and model, answers into eval_results, the report (with the previous finished run) into the run.
 * Returns the id of the run it handled.
 */
export async function runQueuedEval(deps: EvalJobDeps): Promise<string | null> {
  const { db, logger } = deps;
  await db.query(
    `update public.eval_runs set status = 'failed', error = 'Przerwane – worker został zatrzymany w trakcie.', finished_at = now()
      where status = 'running' and started_at < now() - make_interval(hours => $1)`,
    [RUN_TIMEOUT_HOURS],
  );
  const { rows: claimed } = await db.query<{ id: string; runs: number; include_drafts: boolean; judge: boolean }>(
    `update public.eval_runs set status = 'running', started_at = now(), model = $1
      where id = (select id from public.eval_runs where status = 'queued' order by created_at limit 1 for update skip locked)
      returning id, runs, include_drafts, judge`,
    [deps.model.name ?? null],
  );
  const run = claimed[0];
  if (!run) return null;

  try {
    const { rows: stored } = await db.query<{ id: string; name: string; data: unknown }>(
      `select id, name, data from public.eval_cases
        where status = 'gold' or ($1 and status = 'draft') order by created_at, id`,
      [run.include_drafts],
    );
    const names = Object.fromEntries(stored.map((c) => [c.id, c.name]));
    const cases: EvalCase[] = stored.filter((c) => isRunnable(c.data)).map((c) => ({ ...(c.data as Omit<EvalCase, "id">), id: c.id }));
    const notes: string[] = [];
    const skipped = stored.length - cases.length;
    if (skipped) notes.push(`Pominięto ${skipped} przypadk(ów) bez wiadomości lub listy oczekiwanych operacji.`);
    if (cases.length === 0) throw new Error("no runnable cases");

    const setup = await promptSetup(db);
    const promptHash = systemPromptHash(cases, setup);
    await db.query("update public.eval_runs set prompt_hash = $2, total_calls = $3 where id = $1", [run.id, promptHash, cases.length * run.runs]);

    const records = await runCases(cases, deps.model, {
      runs: run.runs,
      concurrency: deps.concurrency ?? 4,
      setup,
      onRecord: async (r) => {
        await db.query(
          `insert into public.eval_results (run_id, case_id, run_no, operations, error, usage, duration_ms) values ($1, $2, $3, $4, $5, $6, $7)`,
          [run.id, r.case, r.run, JSON.stringify(r.operations), r.error ?? null, r.usage ?? null, r.durationMs],
        );
        await db.query("update public.eval_runs set done_calls = done_calls + 1 where id = $1", [run.id]);
      },
    });

    const judgements: JudgeRecord[] = [];
    if (run.judge && !deps.judge) notes.push("Sędzia nie jest skonfigurowany (JUDGE_MODEL) – raport bez ocen jakości.");
    if (run.judge && deps.judge) {
      const byId = new Map(cases.map((c) => [c.id, c]));
      for (const r of records.filter((x) => !x.error)) {
        const j = await judgeAnswer(deps.judge, byId.get(r.case)!, r.run, r.operations, 1);
        judgements.push(j);
        await db.query("update public.eval_results set judge = $4 where run_id = $1 and case_id = $2 and run_no = $3", [run.id, r.case, r.run, j]);
      }
      if (deps.judge.name === deps.model.name) notes.push("Sędzia to ten sam model co analiza – oceny mogą być zbyt łagodne.");
    }

    const report = buildReport(cases, records, deps.threshold, judgements);
    const result: StoredReport = { report, names, notes };
    const { rows: previous } = await db.query<{ id: string; model: string | null; prompt_hash: string | null }>(
      "select id, model, prompt_hash from public.eval_runs where status = 'done' and id <> $1 order by finished_at desc limit 1",
      [run.id],
    );
    if (previous[0]) {
      const before = await loadResults(db, previous[0].id);
      const comparison = compareReports(buildReport(cases, before.runs, deps.threshold, before.judgements), report);
      if (comparison.common > 0) {
        result.previous = { id: previous[0].id, model: previous[0].model, promptHash: previous[0].prompt_hash, comparison };
        if (previous[0].model !== (deps.model.name ?? null)) notes.push("Poprzednie uruchomienie używało innego modelu.");
        if (previous[0].prompt_hash !== promptHash) notes.push("Od poprzedniego uruchomienia zmienił się prompt.");
      }
    }
    await db.query("update public.eval_runs set status = 'done', report = $2, finished_at = now() where id = $1", [run.id, result]);
    logger.info({ runId: run.id, cases: cases.length, runs: run.runs, passRate: report.meanRate }, "eval run done");
  } catch (error) {
    await db.query("update public.eval_runs set status = 'failed', error = $2, finished_at = now() where id = $1", [
      run.id,
      error instanceof Error && error.message === "no runnable cases" ? "Żaden przypadek nie nadaje się do uruchomienia." : `Błąd: ${errorLabel(error)}`,
    ]);
    logger.warn({ runId: run.id, error: errorLabel(error) }, "eval run failed");
  }
  await db.query(
    `delete from public.eval_runs where status in ('done', 'failed')
       and id not in (select id from public.eval_runs order by created_at desc limit $1)`,
    [KEEP_RUNS],
  );
  return run.id;
}
