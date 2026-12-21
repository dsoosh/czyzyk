import { parseOperation, type ContactRole, type ItemType, type ParsedOperation } from "@czyzyk/shared";

export interface ExpectedOperation {
  op: "create" | "update" | "cancel";
  type: ItemType;
  /** Alias of the existing item (E…) for update/cancel. */
  target?: string;
  /** Exact values in data (dates, amounts, booleans, event alias). */
  fields?: Record<string, unknown>;
  /** Case-insensitive substrings in data text fields. */
  contains?: Record<string, string>;
  /** Exact set of children the operation is assigned to (main names). */
  children?: string[];
}

export interface EvalMessage {
  author: string;
  sent_at: string;
  text: string;
}

/** A full operation as a reference answer: what the judge compares free text against. */
export interface ReferenceOperation {
  op: "create" | "update" | "cancel";
  type: ItemType;
  target?: string;
  data?: Record<string, unknown>;
  children?: string[];
}

export interface EvalCase {
  id: string;
  /** The family's children (default: none); they form one family R1 in the prompt. */
  children?: { name: string; aliases: string[]; group: string | null }[];
  /** Existing items, aliased E1… in order. */
  items?: { type: ItemType; data: Record<string, unknown>; children?: string[]; status?: "active" | "needs_review" }[];
  /** Earlier, already analysed messages (prompt block <wiadomosci_wczesniejsze>). */
  context?: EvalMessage[];
  /** The new messages to analyse. */
  messages: EvalMessage[];
  /** Roles of authors as set by the family (contact-roles). */
  roles?: { author: string; role: ContactRole; label?: string | null }[];
  expected: ExpectedOperation[];
  /** Extra confident operations tolerated beyond the expected ones (default 0). */
  maxExtra?: number;
  /** Every operation must stay below the confidence threshold. */
  noConfidentOps?: boolean;
  /** "draft": labels taken from production, not yet checked by a person; skipped by default. */
  review?: "draft" | "gold";
  /** Sampling stratum of an exported case (e.g. "payment", "none-triage"). */
  stratum?: string;
  /** Reference answer for the judge (full data); optional. */
  reference?: ReferenceOperation[];
  /** Free-form note for the person labelling the case. */
  note?: string;
}

/** Fields that decide whether two operations are "the same" (dates, amounts, category). */
export const KEY_FIELDS: Record<ItemType, string[]> = {
  event: ["start", "all_day"],
  bring_item: ["due_date"],
  payment: ["amount_pln", "due_date"],
  action_required: ["due_date"],
  closure: ["date_from", "date_to"],
  fact: ["category"],
};

/**
 * A short, comparable form of an operation for run-to-run stability: op, type, target and key
 * fields, without free text (titles legitimately vary between runs).
 */
export function operationSignature(o: ParsedOperation): string {
  const target = o.op === "create" ? "" : `@${o.target}`;
  const data = ("data" in o ? o.data : {}) as Record<string, unknown>;
  const keys = KEY_FIELDS[o.type].filter((k) => data[k] !== undefined).map((k) => `${k}=${JSON.stringify(data[k])}`);
  return [`${o.op}:${o.type}${target}`, ...keys].join("|");
}

export interface CaseScore {
  id: string;
  pass: boolean;
  problems: string[];
  /** Operations that passed validation, for stability and the judge. */
  operations: ParsedOperation[];
}

function matches(expected: ExpectedOperation, actual: ParsedOperation): boolean {
  if (expected.op !== actual.op || expected.type !== actual.type) return false;
  if (expected.target && (actual.op === "create" || actual.target !== expected.target)) return false;
  const data = (actual.op === "cancel" ? {} : actual.data) as Record<string, unknown>;
  for (const [k, v] of Object.entries(expected.fields ?? {})) if (data[k] !== v) return false;
  for (const [k, v] of Object.entries(expected.contains ?? {})) {
    if (!String(data[k] ?? "").toLocaleLowerCase("pl-PL").includes(v.toLocaleLowerCase("pl-PL"))) return false;
  }
  if (expected.children) {
    const actualChildren = actual.op === "cancel" ? [] : ((actual as { children?: string[] }).children ?? []);
    if ([...actualChildren].sort().join("|") !== [...expected.children].sort().join("|")) return false;
  }
  return true;
}

function describe(o: ParsedOperation): string {
  const target = o.op === "create" ? "" : ` ${o.target}`;
  const data = "data" in o ? ` ${JSON.stringify(o.data)}` : "";
  return `${o.op} ${o.type}${target}${data} (${o.confidence})`;
}

const day = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : v);

/**
 * Alias (E…) of an existing item that a confident "create" repeats: an event on the same day,
 * a payment of the same amount and due date, a closure from the same day, a thing to bring on the
 * same day with the same first word. A heuristic for the duplicate events problem: the model
 * should update or join the existing item instead.
 */
export function duplicateOf(o: ParsedOperation, items: NonNullable<EvalCase["items"]>): string | null {
  if (o.op !== "create") return null;
  const d = o.data as Record<string, unknown>;
  const firstWord = (v: unknown) => String(v ?? "").trim().split(/\s+/)[0]!.toLocaleLowerCase("pl-PL");
  const i = items.findIndex((item) => {
    if (item.type !== o.type) return false;
    const e = item.data;
    switch (o.type) {
      case "event":
        return day(e.start) === day(d.start);
      case "payment":
        return e.amount_pln === d.amount_pln && e.due_date === d.due_date;
      case "closure":
        return e.date_from === d.date_from;
      case "bring_item":
        return e.due_date === d.due_date && firstWord(e.description) === firstWord(d.description);
      default:
        return false;
    }
  });
  return i === -1 ? null : `E${i + 1}`;
}

/** Scores the model's raw operations (model aliases, before id mapping) against a case. */
export function scoreCase(c: EvalCase, raw: unknown[], threshold: number): CaseScore {
  const problems: string[] = [];
  const ops: ParsedOperation[] = [];
  raw.forEach((r, i) => {
    const p = parseOperation(r);
    if (p.ok) ops.push(p.value);
    else problems.push(`niepoprawna operacja #${i}: ${p.error}`);
  });

  if (c.noConfidentOps) {
    for (const o of ops) if (o.confidence >= threshold) problems.push(`pewna operacja mimo niejasnej wiadomości: ${describe(o)}`);
  }

  const unmatched = [...ops];
  for (const e of c.expected) {
    const i = unmatched.findIndex((o) => matches(e, o));
    if (i === -1) {
      problems.push(`brak oczekiwanej operacji: ${e.op} ${e.type} ${JSON.stringify({ ...e.fields, ...e.contains, ...(e.children && { children: e.children }) })}`);
    }
    else unmatched.splice(i, 1);
  }

  const confident = unmatched.filter((o) => o.confidence >= threshold);
  // A new item that repeats an existing one always fails, even within maxExtra.
  const duplicates = confident.flatMap((o) => {
    const target = duplicateOf(o, c.items ?? []);
    return target ? [[o, target] as const] : [];
  });
  for (const [o, target] of duplicates) problems.push(`duplikat istniejącego elementu ${target}: ${describe(o)}`);
  const extra = confident.filter((o) => !duplicates.some(([d]) => d === o));
  if (!c.noConfidentOps && extra.length > (c.maxExtra ?? 0)) {
    problems.push(...extra.map((o) => `nadmiarowa operacja: ${describe(o)}`));
  }
  return { id: c.id, pass: problems.length === 0, problems, operations: ops };
}
