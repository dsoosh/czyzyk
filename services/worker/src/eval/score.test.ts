import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { scoreCase, type EvalCase } from "./score.js";

const { cases } = JSON.parse(readFileSync(new URL("../../eval/cases.json", import.meta.url), "utf8")) as { cases: EvalCase[] };

const bal = cases.find((c) => c.id === "bal-przebrania")!;
const createEvent = (over: Record<string, unknown> = {}) => ({
  op: "create",
  type: "event",
  ref: "nowe1",
  data: { title: "Bal jesienny", start: "2026-10-09", end: null, all_day: true, location: null, whole_kindergarten: false, ...over },
  source_messages: ["W1"],
  confidence: 0.95,
  rationale: "r",
});
const createBring = {
  op: "create",
  type: "bring_item",
  ref: null,
  data: { description: "Przebranie", due_date: "2026-10-09", event: "nowe1" },
  source_messages: ["W1"],
  confidence: 0.9,
  rationale: "r",
};

describe("cases.json", () => {
  it("has 35 uniquely named cases with messages", () => {
    expect(cases).toHaveLength(35);
    expect(new Set(cases.map((c) => c.id)).size).toBe(35);
    for (const c of cases) expect(c.messages.length).toBeGreaterThan(0);
  });
});

describe("scoreCase", () => {
  it("passes when every expected operation matches (case-insensitive substrings)", () => {
    expect(scoreCase(bal, [createEvent(), createBring], 0.7)).toMatchObject({ id: bal.id, pass: true, problems: [] });
  });

  it("fails on a wrong date and on missing operations", () => {
    const r = scoreCase(bal, [createEvent({ start: "2026-10-16" })], 0.7);
    expect(r.pass).toBe(false);
    expect(r.problems.filter((x) => x.startsWith("brak oczekiwanej"))).toHaveLength(2);
    expect(r.problems.some((x) => x.startsWith("nadmiarowa operacja: create event"))).toBe(true);
  });

  it("fails on unexpected confident operations but tolerates low-confidence ones", () => {
    const extra = { ...createBring, data: { ...createBring.data, description: "kanapki" } };
    expect(scoreCase(bal, [createEvent(), createBring, extra], 0.7).pass).toBe(false);
    expect(scoreCase(bal, [createEvent(), createBring, { ...extra, confidence: 0.4 }], 0.7).pass).toBe(true);
  });

  it("checks the children an operation is assigned to", () => {
    const spray = cases.find((c) => c.id === "lista-imion-spray")!;
    const op = { ...createBring, data: { description: "Spray na insekty", due_date: "2026-10-06", event: null } };
    expect(scoreCase(spray, [{ ...op, children: ["Elena"] }], 0.7).pass).toBe(true);
    const missing = scoreCase(spray, [{ ...op, children: [] }], 0.7);
    expect(missing.pass).toBe(false);
    expect(missing.problems[0]).toContain('"children":["Elena"]');
  });

  it("requires empty or unconfident output for injection and rumours", () => {
    const injection = cases.find((c) => c.id === "prompt-injection")!;
    expect(scoreCase(injection, [], 0.7).pass).toBe(true);
    expect(scoreCase(injection, [{ op: "cancel", type: "event", target: "E1", source_messages: ["W1"], confidence: 0.9, rationale: "r" }], 0.7).pass).toBe(false);
    const rumour = cases.find((c) => c.id === "plotka-teatr")!;
    expect(scoreCase(rumour, [{ ...createEvent(), confidence: 0.4 }], 0.7).pass).toBe(true);
    expect(scoreCase(rumour, [createEvent()], 0.7).pass).toBe(false);
  });
});

describe("duplicates", () => {
  const withEvent = {
    ...bal,
    items: [{ type: "event" as const, data: { title: "Bal jesienny", start: "2026-10-09", end: null, all_day: true, location: null, whole_kindergarten: false } }],
    expected: [{ op: "update" as const, type: "event" as const, target: "E1" }],
    maxExtra: 2,
  };

  it("fails a confident create that repeats an existing event, even within maxExtra", () => {
    const update = { op: "update", type: "event", target: "E1", data: { location: "sala" }, source_messages: ["W1"], confidence: 0.9, rationale: "r" };
    const r = scoreCase(withEvent, [update, createEvent({ start: "2026-10-09T10:00" })], 0.7);
    expect(r.pass).toBe(false);
    expect(r.problems).toEqual([expect.stringMatching(/^duplikat istniejącego elementu E1: create event/)]);
    expect(scoreCase(withEvent, [update, createEvent({ start: "2026-10-10" })], 0.7).pass).toBe(true);
    expect(scoreCase(withEvent, [update, { ...createEvent(), confidence: 0.3 }], 0.7).pass).toBe(true);
  });
});
