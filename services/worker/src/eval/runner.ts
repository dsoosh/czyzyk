import { createHash } from "node:crypto";
import { normalizeAuthor, type ItemData, type ItemType } from "@czyzyk/shared";
import type { BatchMessage, ExtractionBatch } from "../extraction/batch.js";
import type { ExtractionModel } from "../extraction/model.js";
import { buildExtractionPrompt } from "../extraction/prompt.js";
import type { EvalCase, EvalMessage } from "./score.js";

const FAMILY_ID = "family-1";

/** What the production prompt adds to every batch (llm-prompts, kindergarten-profile); default: none. */
export interface PromptSetup {
  promptTemplate: string | null;
  kindergarten: string;
}

const DEFAULT_SETUP: PromptSetup = { promptTemplate: null, kindergarten: "" };

/** The extraction batch a case stands for; "now" is 30 minutes after its last new message. */
export function batchFor(c: EvalCase, setup: PromptSetup = DEFAULT_SETUP): { batch: ExtractionBatch; now: Date } {
  const itemId = (alias: string) => `item-${alias.slice(1)}`;
  const items = (c.items ?? []).map((item, i) => {
    const data = { ...item.data } as Record<string, unknown>;
    if ((item.type === "bring_item" || item.type === "payment") && typeof data.event === "string") data.event = itemId(data.event);
    return {
      id: `item-${i + 1}`,
      type: item.type as ItemType,
      status: item.status ?? ("active" as const),
      data: data as ItemData[ItemType],
      children: item.children ?? [],
    };
  });
  let n = 0;
  const toMessage = (m: EvalMessage): BatchMessage => ({
    id: `msg-${++n}`,
    author: m.author,
    sentAt: new Date(m.sent_at),
    text: m.text,
    hasAttachment: false,
  });
  const contextMessages = (c.context ?? []).map(toMessage);
  const newMessages = c.messages.map(toMessage);
  const last = Math.max(...newMessages.map((m) => m.sentAt.getTime()));
  const families = c.children?.length ? [{ id: FAMILY_ID, children: c.children.map((k) => ({ name: k.name, aliases: k.aliases })) }] : [];
  const contactRoles = (c.roles ?? []).map((r) => ({
    author_key: normalizeAuthor(r.author),
    role: r.role,
    label: r.label ?? null,
    family_id: r.role === "rodzina" ? FAMILY_ID : null,
  }));
  return {
    batch: {
      group: { id: "group", name: "Motylki" },
      newMessages,
      contextMessages,
      laterMessages: [],
      items,
      families,
      kindergarten: setup.kindergarten,
      promptTemplate: setup.promptTemplate,
      contactRoles,
    },
    now: new Date(last + 30 * 60_000),
  };
}

/** First line of a results file: what produced the runs below it. */
export interface RunMeta {
  kind: "meta";
  model: string;
  startedAt: string;
  runs: number;
  threshold: number;
  casesFile: string;
  /** sha256 of the cases file and of the system prompt: results are comparable only when equal. */
  casesHash: string;
  promptHash: string;
  judgeModel?: string;
}

/** One model answer for one case and run. Raw operations, so scoring can change later. */
export interface RunRecord {
  kind: "run";
  case: string;
  run: number;
  operations: unknown[];
  error?: string;
  usage?: { input_tokens: number; output_tokens: number };
  durationMs: number;
}

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 12);
}

/** Hash of the system prompt the cases are run with (same for every case). */
export function systemPromptHash(cases: readonly EvalCase[], setup: PromptSetup = DEFAULT_SETUP): string {
  const first = cases[0];
  if (!first) return "";
  const { batch, now } = batchFor(first, setup);
  return sha256(buildExtractionPrompt(batch, now).system);
}

/** Runs `tasks` with at most `limit` in flight. */
export async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results = new Array<T>(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]!();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, tasks.length)) }, worker));
  return results;
}

/**
 * Runs every case `runs` times. A failed call is a record with `error` (scored as a failed run),
 * so one 529 does not lose the whole evaluation. `onRecord` sees records as they finish.
 */
export async function runCases(
  cases: readonly EvalCase[],
  model: ExtractionModel,
  {
    runs,
    concurrency,
    onRecord,
    setup = DEFAULT_SETUP,
  }: { runs: number; concurrency: number; onRecord?: (r: RunRecord) => void | Promise<void>; setup?: PromptSetup },
): Promise<RunRecord[]> {
  const tasks = cases.flatMap((c) =>
    Array.from({ length: runs }, (_, run) => async (): Promise<RunRecord> => {
      const { batch, now } = batchFor(c, setup);
      const prompt = buildExtractionPrompt(batch, now);
      const started = Date.now();
      let record: RunRecord;
      try {
        const result = await model.extract(prompt);
        record = { kind: "run", case: c.id, run: run + 1, operations: result.operations, durationMs: Date.now() - started };
        if (result.usage) record.usage = result.usage;
      } catch (error) {
        record = { kind: "run", case: c.id, run: run + 1, operations: [], error: (error as Error).message, durationMs: Date.now() - started };
      }
      await onRecord?.(record);
      return record;
    }),
  );
  return pool(tasks, concurrency);
}

/** Cases to run: gold ones, drafts only on request, optionally a single id. */
export function selectCases(cases: readonly EvalCase[], { only, includeDrafts }: { only?: string; includeDrafts?: boolean }): EvalCase[] {
  return cases.filter((c) => (!only || c.id === only) && (includeDrafts || c.review !== "draft"));
}
