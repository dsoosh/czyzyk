import pg from "pg";
import { pino } from "pino";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../../supabase/tests/db.js";
import type { ExtractionModel } from "../extraction/model.js";
import type { ExtractionPrompt } from "../extraction/prompt.js";
import { buildPendingCases, runQueuedEval, type EvalJobDeps, type StoredReport } from "./jobs.js";
import { CRITERION_KEYS, type JudgeClient } from "./judge.js";

let db: TestDb;
let pool: pg.Pool;
let groupId: string;
let messageId: string;
const logger = pino({ level: "silent" });

beforeAll(async () => {
  db = await createTestDb();
  pool = new pg.Pool({ connectionString: db.url, max: 3 });
  const { rows: g } = await db.client.query("insert into wa_groups (wa_name, display_name, tracked) values ('Motylki 2026/27', 'Motylki', true) returning id");
  groupId = g[0].id;
  const { rows: m } = await db.client.query(
    `insert into messages (group_id, author, sent_at, text, source, dedupe_key, processed_at)
     values ($1, 'Pani Ania', '2026-10-07T16:02:00Z', 'W piątek bal, przebrania', 'notification', 'k1', '2026-10-07T16:03:00Z') returning id`,
    [groupId],
  );
  messageId = m[0].id;
  const { rows: ev } = await db.client.query(
    `insert into events (group_id, title, starts_at, all_day, source_message_ids, created_at)
     values ($1, 'Bal', '2026-10-08T22:00:00Z', true, $2::uuid[], '2026-10-07T16:03:00Z') returning id`,
    [groupId, [messageId]],
  );
  await db.client.query(
    `insert into item_changes (item_type, item_id, op, changes, source_message_ids, created_at)
     values ('event', $1, 'create', $2, $3::uuid[], '2026-10-07T16:03:00Z')`,
    [ev[0].id, { title: "Bal przebierańców", start: "2026-10-09", end: null, all_day: true, location: null, whole_kindergarten: false }, [messageId]],
  );
});

afterAll(async () => {
  await pool?.end();
  await db?.drop();
});

beforeEach(async () => {
  await db.client.query("delete from eval_runs");
  await db.client.query("delete from eval_cases");
  await db.client.query("delete from llm_prompts");
});

const event = (start: string) => ({
  op: "create",
  type: "event",
  data: { title: "Bal", start, end: null, all_day: true, location: null, whole_kindergarten: false },
  source_messages: ["W1"],
  confidence: 0.9,
  rationale: "r",
});

/** Model double: answers from a list in turn and records prompts. */
function scripted(answers: (unknown[] | Error)[], name = "model-test") {
  const prompts: ExtractionPrompt[] = [];
  let i = 0;
  const model: ExtractionModel = {
    name,
    async extract(prompt) {
      prompts.push(prompt as ExtractionPrompt);
      const a = answers[i++ % answers.length]!;
      if (a instanceof Error) throw a;
      return { operations: a, usage: { input_tokens: 10, output_tokens: 2 } };
    },
  };
  return { model, prompts };
}

const deps = (model: ExtractionModel, judge?: JudgeClient): EvalJobDeps => ({ db: pool, model, judge, logger, threshold: 0.7, concurrency: 1 });

async function addCase(status: "building" | "gold" = "building") {
  const { rows } = await db.client.query("insert into eval_cases (name, source_message_id) values ('Bal', $1) returning id", [messageId]);
  if (status === "gold") {
    await buildPendingCases({ db: pool, logger });
    await db.client.query("update eval_cases set status = 'gold' where id = $1", [rows[0].id]);
  }
  return rows[0].id as string;
}

const queue = async (runs: number, judge = false) =>
  (await db.client.query("insert into eval_runs (runs, judge, case_count, total_calls) values ($1, $2, 1, $1) returning id", [runs, judge])).rows[0].id as string;

const runRow = async (id: string) => (await db.client.query("select * from eval_runs where id = $1", [id])).rows[0];

describe("buildPendingCases", () => {
  it("builds the draft from the item history, with real names", async () => {
    const id = await addCase();
    expect(await buildPendingCases({ db: pool, logger })).toBe(1);
    const { rows } = await db.client.query("select status, data, error from eval_cases where id = $1", [id]);
    expect(rows[0].status).toBe("draft");
    expect(rows[0].data.messages).toEqual([{ author: "Pani Ania", sent_at: "2026-10-07T16:02:00.000Z", text: "W piątek bal, przebrania" }]);
    expect(rows[0].data.expected).toEqual([{ op: "create", type: "event", fields: { start: "2026-10-09", all_day: true } }]);
    expect(rows[0].data.id).toBeUndefined();
    expect(await buildPendingCases({ db: pool, logger })).toBe(0);
  });

  it("marks a case without its message as failed", async () => {
    const { rows } = await db.client.query("insert into eval_cases (name) values ('Sierota') returning id");
    await buildPendingCases({ db: pool, logger });
    const { rows: after } = await db.client.query("select status, error from eval_cases where id = $1", [rows[0].id]);
    expect(after[0]).toEqual({ status: "failed", error: "Wiadomość została usunięta." });
  });
});

describe("runQueuedEval", () => {
  it("does nothing without a queued run", async () => {
    expect(await runQueuedEval(deps(scripted([[]]).model))).toBeNull();
  });

  it("runs gold cases N times on the admin's prompt, stores answers and the report", async () => {
    const caseId = await addCase("gold");
    await db.client.query("insert into llm_prompts (key, template) values ('extraction', 'Prompt admina {{przedszkole}}')");
    const { model, prompts } = scripted([[event("2026-10-09")], [event("2026-10-16")], new Error("529")]);
    const runId = await queue(3);
    expect(await runQueuedEval(deps(model))).toBe(runId);

    expect(prompts).toHaveLength(3);
    expect(prompts[0]!.system).toContain("Prompt admina");
    const run = await runRow(runId);
    expect(run).toMatchObject({ status: "done", model: "model-test", done_calls: 3, total_calls: 3 });
    expect(run.prompt_hash).toMatch(/^[0-9a-f]{12}$/);
    const stored = run.report as StoredReport;
    expect(stored.names).toEqual({ [caseId]: "Bal" });
    expect(stored.report.cases[0]).toMatchObject({ id: caseId, runs: 3, passes: 1, class: "flaky", errors: 1 });
    expect(stored.previous).toBeUndefined();
    const { rows: results } = await db.client.query("select run_no, error from eval_results where run_id = $1 order by run_no", [runId]);
    expect(results).toEqual([
      { run_no: 1, error: null },
      { run_no: 2, error: null },
      { run_no: 3, error: "529" },
    ]);
  });

  it("compares with the previous finished run and notes a changed prompt; judges when asked", async () => {
    await addCase("gold");
    await queue(2);
    await runQueuedEval(deps(scripted([[event("2026-10-16")]]).model));
    await db.client.query("insert into llm_prompts (key, template) values ('extraction', 'Nowy prompt')");
    const judge: JudgeClient = {
      name: "judge-test",
      async judge() {
        return Object.fromEntries(CRITERION_KEYS.map((k) => [k, { reason: "ok", score: 2 }]));
      },
    };
    const runId = await queue(2, true);
    await runQueuedEval(deps(scripted([[event("2026-10-09")]]).model, judge));
    const stored = (await runRow(runId)).report as StoredReport;
    expect(stored.previous?.comparison).toMatchObject({ common: 1, diff: 1 });
    expect(stored.notes).toContain("Od poprzedniego uruchomienia zmienił się prompt.");
    expect(stored.report.judge?.[0]).toMatchObject({ criterion: "faithfulness", mean: 2 });
    const { rows } = await db.client.query("select count(*)::int as n from eval_results where run_id = $1 and judge is not null", [runId]);
    expect(rows[0].n).toBe(2);
  });

  it("notes a missing judge, fails runs without runnable cases and stale runs", async () => {
    await addCase("gold");
    const withJudge = await queue(1, true);
    await runQueuedEval(deps(scripted([[]]).model));
    expect(((await runRow(withJudge)).report as StoredReport).notes).toContain("Sędzia nie jest skonfigurowany (JUDGE_MODEL) – raport bez ocen jakości.");

    await db.client.query("update eval_cases set data = '{\"messages\": []}'");
    const empty = await queue(1);
    await runQueuedEval(deps(scripted([[]]).model));
    expect(await runRow(empty)).toMatchObject({ status: "failed", error: "Żaden przypadek nie nadaje się do uruchomienia." });

    const stale = await queue(1);
    await db.client.query("update eval_runs set status = 'running', started_at = now() - interval '3 hours' where id = $1", [stale]);
    await runQueuedEval(deps(scripted([[]]).model));
    expect(await runRow(stale)).toMatchObject({ status: "failed", error: "Przerwane – worker został zatrzymany w trakcie." });
  });
});
