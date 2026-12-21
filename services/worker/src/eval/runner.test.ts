import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ExtractionModel } from "../extraction/model.js";
import { buildExtractionPrompt } from "../extraction/prompt.js";
import { batchFor, pool, runCases, selectCases, systemPromptHash } from "./runner.js";
import type { EvalCase } from "./score.js";

const { cases } = JSON.parse(readFileSync(new URL("../../eval/cases.json", import.meta.url), "utf8")) as { cases: EvalCase[] };

const exported: EvalCase = {
  id: "eksport",
  review: "draft",
  children: [{ name: "Zosia", aliases: ["Zofia"], group: "Motylki" }],
  roles: [
    { author: "Nauczycielka A", role: "ciocia" },
    { author: "Rodzic B", role: "rodzina" },
  ],
  items: [
    { type: "event", data: { title: "Wycieczka", start: "2026-10-21", end: null, all_day: true, location: null, whole_kindergarten: false } },
    { type: "payment", data: { description: "Wycieczka", amount_pln: 45, due_date: "2026-10-14", event: "E1" }, children: ["Zosia"] },
  ],
  context: [{ author: "Nauczycielka A", sent_at: "2026-10-06T10:00:00+02:00", text: "Wycieczka 21.10" }],
  messages: [{ author: "Rodzic B", sent_at: "2026-10-07T10:00:00+02:00", text: "Zapłacone za Zosię" }],
  expected: [],
};

describe("batchFor", () => {
  it("builds a prompt for every case of cases.json", () => {
    for (const c of cases) {
      const { batch, now } = batchFor(c);
      expect(buildExtractionPrompt(batch, now).user).toContain("<wiadomosci_nowe>");
    }
  });

  it("puts children in a family, roles on authors, context before new messages and links items", () => {
    const { batch, now } = batchFor(exported);
    const { user } = buildExtractionPrompt(batch, now);
    expect(user).toContain('R1: dzieci w tej grupie: "Zosia" (inne formy imienia: "Zofia")');
    expect(user).toContain('"Nauczycielka A" [ciocia]: "Wycieczka 21.10"');
    expect(user).toContain('"Rodzic B" [rodzina R1]: "Zapłacone za Zosię"');
    expect(user.indexOf("Wycieczka 21.10")).toBeLessThan(user.indexOf("<wiadomosci_nowe>"));
    expect(user).toMatch(/E2 \| payment .*"event":"item-1".*\| dzieci: \["Zosia"\]/);
    expect(now.toISOString()).toBe("2026-10-07T08:30:00.000Z");
  });
});

describe("selectCases", () => {
  it("skips drafts unless asked", () => {
    expect(selectCases([...cases, exported], {}).map((c) => c.id)).not.toContain("eksport");
    expect(selectCases([...cases, exported], { includeDrafts: true })).toHaveLength(cases.length + 1);
    expect(selectCases(cases, { only: "bal-przebrania" })).toHaveLength(1);
  });
});

describe("runCases", () => {
  it("runs each case N times, keeps going after an error and reports records", async () => {
    let calls = 0;
    const model: ExtractionModel = {
      async extract() {
        if (++calls === 2) throw new Error("529 overloaded");
        return { operations: [{ op: "create" }], usage: { input_tokens: 5, output_tokens: 1 } };
      },
    };
    const seen: string[] = [];
    const records = await runCases(cases.slice(0, 2), model, { runs: 3, concurrency: 2, onRecord: (r) => seen.push(`${r.case}#${r.run}`) });
    expect(records).toHaveLength(6);
    expect(seen).toHaveLength(6);
    expect(records.filter((r) => r.error)).toEqual([expect.objectContaining({ error: "529 overloaded", operations: [] })]);
    expect(records.map((r) => r.run)).toEqual([1, 2, 3, 1, 2, 3]);
    expect(records[0]!.usage).toEqual({ input_tokens: 5, output_tokens: 1 });
  });

  it("never has more than `limit` tasks in flight", async () => {
    let active = 0;
    let peak = 0;
    const task = async () => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
    };
    await pool(Array.from({ length: 10 }, () => task), 3);
    expect(peak).toBe(3);
  });

  it("hashes the system prompt so results of different prompts are told apart", () => {
    expect(systemPromptHash(cases)).toMatch(/^[0-9a-f]{12}$/);
    expect(systemPromptHash([])).toBe("");
  });
});

describe("prompt setup", () => {
  it("uses the admin's template and the kindergarten description", () => {
    const setup = { promptTemplate: "Własny prompt. {{przedszkole}}", kindergarten: "Przedszkole Słoneczko" };
    const { batch, now } = batchFor(cases[0]!, setup);
    const { system } = buildExtractionPrompt(batch, now);
    expect(system).toContain("Własny prompt. Przedszkole Słoneczko");
    expect(systemPromptHash(cases, setup)).not.toBe(systemPromptHash(cases));
  });
});
