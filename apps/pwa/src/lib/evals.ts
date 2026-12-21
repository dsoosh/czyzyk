import type { Db } from "./supabase";
import { run } from "./items";

/**
 * Extraction evaluation in the admin panel (extraction-eval). Shapes mirror the worker's
 * services/worker/src/eval (report.ts, jobs.ts); only the fields the panel shows.
 */

export type EvalCaseStatus = "building" | "draft" | "gold" | "failed";
export type EvalRunStatus = "queued" | "running" | "done" | "failed";

export interface EvalCaseRow {
  id: string;
  name: string;
  status: EvalCaseStatus;
  data: Record<string, unknown> | null;
  error: string | null;
  source_message_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Interval {
  low: number;
  high: number;
}

export interface CaseReport {
  id: string;
  runs: number;
  passes: number;
  rate: number;
  interval: Interval;
  class: "stable" | "flaky" | "failing";
  stability: number;
  errors: number;
  problems: [string, number][];
  judge?: Record<string, number>;
}

export interface StoredReport {
  report: {
    cases: CaseReport[];
    runsPerCase: number;
    meanRate: number;
    meanInterval: Interval;
    passAt: { k: number; value: number }[];
    passHat: { k: number; value: number }[];
    stability: number;
    classes: { stable: number; flaky: number; failing: number };
    tokens: { input: number; output: number };
    judge?: { criterion: string; mean: number; distribution: [number, number, number]; meanSpread: number }[];
  };
  names: Record<string, string>;
  previous?: {
    id: string;
    model: string | null;
    promptHash: string | null;
    comparison: { common: number; diff: number; interval: Interval; significant: boolean; changed: { id: string; before: number; after: number; clear: boolean }[] };
  };
  notes: string[];
}

export interface EvalRunRow {
  id: string;
  status: EvalRunStatus;
  runs: number;
  include_drafts: boolean;
  judge: boolean;
  case_count: number;
  total_calls: number;
  done_calls: number;
  model: string | null;
  prompt_hash: string | null;
  report: StoredReport | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}

export const CASE_STATUS_LABELS: Record<EvalCaseStatus, string> = {
  building: "w przygotowaniu",
  draft: "szkic",
  gold: "zatwierdzony",
  failed: "błąd",
};

export const RUN_STATUS_LABELS: Record<EvalRunStatus, string> = {
  queued: "w kolejce",
  running: "w toku",
  done: "gotowe",
  failed: "błąd",
};

export const CRITERION_LABELS: Record<string, string> = {
  faithfulness: "wierność",
  completeness: "kompletność",
  concision: "zwięzłość",
  typing: "trafność typu i adresatów",
};

/** Must match eval_max_calls() in the database. */
export const MAX_EVAL_CALLS = 300;

const CASE_COLUMNS = "id, name, status, data, error, source_message_id, created_at, updated_at";
const RUN_COLUMNS = "id, status, runs, include_drafts, judge, case_count, total_calls, done_calls, model, prompt_hash, report, error, created_at, finished_at";

export function fetchEvalCases(db: Db): Promise<EvalCaseRow[]> {
  return run<EvalCaseRow[]>(db.from("eval_cases").select(CASE_COLUMNS).order("created_at", { ascending: false }));
}

export async function fetchEvalCase(db: Db, id: string): Promise<EvalCaseRow | null> {
  return (await run<EvalCaseRow[]>(db.from("eval_cases").select(CASE_COLUMNS).eq("id", id)))[0] ?? null;
}

export function fetchEvalRuns(db: Db): Promise<EvalRunRow[]> {
  return run<EvalRunRow[]>(db.from("eval_runs").select(RUN_COLUMNS).order("created_at", { ascending: false }).limit(20));
}

export async function fetchEvalRun(db: Db, id: string): Promise<EvalRunRow | null> {
  return (await run<EvalRunRow[]>(db.from("eval_runs").select(RUN_COLUMNS).eq("id", id)))[0] ?? null;
}

async function rpc<T>(db: Db, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const addEvalCase = (db: Db, messageId: string) => rpc<EvalCaseRow>(db, "admin_add_eval_case", { p_message_id: messageId });
export const saveEvalCase = (db: Db, id: string, name: string, data: Record<string, unknown>, status: "draft" | "gold") =>
  rpc<EvalCaseRow>(db, "admin_save_eval_case", { p_id: id, p_name: name, p_data: data, p_status: status });
export const deleteEvalCase = (db: Db, id: string) => rpc<null>(db, "admin_delete_eval_case", { p_id: id });
export const startEvalRun = (db: Db, runs: number, includeDrafts: boolean, judge: boolean) =>
  rpc<EvalRunRow>(db, "admin_start_eval_run", { p_runs: runs, p_include_drafts: includeDrafts, p_judge: judge });

const OPS = ["create", "update", "cancel"];
const TYPES = ["event", "bring_item", "payment", "action_required", "closure", "fact"];

/**
 * Parses the case JSON typed by the admin. Returns the data, or the first problem in Polish.
 * The worker validates operations again; this catches typos before saving.
 */
export function parseCaseJson(text: string): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: `Niepoprawny JSON: ${(e as Error).message}` };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "Przypadek musi być obiektem JSON." };
  const data = value as Record<string, unknown>;
  const messages = data.messages;
  if (!Array.isArray(messages) || messages.length === 0) return { ok: false, error: "„messages” musi być niepustą listą wiadomości." };
  for (const [i, m] of messages.entries()) {
    const msg = m as Record<string, unknown> | null;
    if (!msg || typeof msg.text !== "string" || typeof msg.author !== "string" || typeof msg.sent_at !== "string") {
      return { ok: false, error: `messages[${i}]: potrzebne pola author, sent_at i text.` };
    }
  }
  if (!Array.isArray(data.expected)) return { ok: false, error: "„expected” musi być listą oczekiwanych operacji (może być pusta)." };
  for (const [i, e] of (data.expected as unknown[]).entries()) {
    const op = e as Record<string, unknown> | null;
    if (!op || !OPS.includes(String(op.op))) return { ok: false, error: `expected[${i}].op: jedno z ${OPS.join(", ")}.` };
    if (!TYPES.includes(String(op.type))) return { ok: false, error: `expected[${i}].type: jedno z ${TYPES.join(", ")}.` };
    if (op.op !== "create" && !/^E\d+$/.test(String(op.target ?? ""))) return { ok: false, error: `expected[${i}].target: alias istniejącego elementu (E1, E2…).` };
  }
  if (data.maxExtra !== undefined && (!Number.isInteger(data.maxExtra) || (data.maxExtra as number) < 0)) {
    return { ok: false, error: "„maxExtra” musi być liczbą całkowitą ≥ 0." };
  }
  return { ok: true, data };
}

export const pct = (x: number) => `${Math.round(100 * x)}%`;
export const range = (i: Interval) => `${pct(i.low)}–${pct(i.high)}`;
