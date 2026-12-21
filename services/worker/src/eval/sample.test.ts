import { describe, expect, it } from "vitest";
import { buildCases, caseForMessage, itemStateAt, sampleMessages, stratumOf, type ChangeRow, type ExportRows, type ItemRow, type MessageRow } from "./sample.js";

const G = "group-1";
const at = (s: string) => new Date(s);
let n = 0;
const msg = (text: string, sentAt: string, extra: Partial<MessageRow> = {}): MessageRow => ({
  id: `m${String(++n).padStart(3, "0")}`,
  group_id: G,
  author: "Anna Kowalska",
  sent_at: at(sentAt),
  text,
  triage: null,
  ...extra,
});
const change = (o: Partial<ChangeRow> & Pick<ChangeRow, "item_id" | "op" | "source_message_ids" | "created_at">): ChangeRow => ({
  item_type: "event",
  changes: null,
  ...o,
});

// A trip announced, then moved, a payment, chit-chat and a cancelled closure.
const trip = msg("Wycieczka do ZOO 21.10, Zosia ma wziąć plecak. Tel. 535 111 213", "2026-10-07T08:00:00Z");
const tripCost = msg("Koszt 45 zł do 14.10", "2026-10-07T08:01:00Z");
const move = msg("ZOO przesunięte na 22.10", "2026-10-09T08:00:00Z");
const thanks = msg("Dziękujemy!", "2026-10-09T09:00:00Z", { author: "+48 600 700 800", triage: "rules" });
const closure = msg("Piątek wolne", "2026-10-10T08:00:00Z");
const closureOff = msg("Jednak piątek normalnie", "2026-10-10T10:00:00Z");

const items: ItemRow[] = [
  { id: "ev", type: "event", group_id: G, created_at: at("2026-10-07T08:02:00Z"), data: { title: "ZOO", start: "2026-10-22", all_day: true }, children: ["Zosia"] },
  { id: "pay", type: "payment", group_id: G, created_at: at("2026-10-07T08:02:00Z"), data: { description: "ZOO", amount_pln: 45, due_date: "2026-10-14", event: "ev" }, children: [] },
  { id: "cl", type: "closure", group_id: null, created_at: at("2026-10-10T08:01:00Z"), data: { date_from: "2026-10-16", date_to: "2026-10-16", reason: "wolne" }, children: [] },
  { id: "old", type: "fact", group_id: G, created_at: at("2026-09-01T08:00:00Z"), data: { category: "godziny", label: "Otwarcie", value: "6:30" }, children: [] },
];
const changes: ChangeRow[] = [
  change({ item_id: "ev", op: "create", source_message_ids: [trip.id, tripCost.id], created_at: at("2026-10-07T08:02:00Z"), changes: { title: "Wycieczka do ZOO – Zosia", start: "2026-10-21", end: null, all_day: true } }),
  change({ item_type: "payment", item_id: "pay", op: "create", source_message_ids: [tripCost.id, trip.id], created_at: at("2026-10-07T08:02:00Z"), changes: { description: "ZOO", amount_pln: 45, due_date: "2026-10-14", event: "ev" } }),
  change({ item_id: "ev", op: "update", source_message_ids: [move.id], created_at: at("2026-10-09T08:01:00Z"), changes: { start: { from: "2026-10-21", to: "2026-10-22" } } }),
  change({ item_type: "closure", item_id: "cl", op: "create", source_message_ids: [closure.id], created_at: at("2026-10-10T08:01:00Z"), changes: { date_from: "2026-10-16", date_to: "2026-10-16", reason: "wolne" } }),
  change({ item_type: "closure", item_id: "cl", op: "cancel", source_message_ids: [closureOff.id], created_at: at("2026-10-10T10:01:00Z") }),
];
const rows: ExportRows = {
  messages: [trip, tripCost, move, thanks, closure, closureOff],
  changes,
  items,
  children: [{ group_id: G, name: "Zosia", aliases: ["Zofia"] }],
  roles: [{ author_key: "anna kowalska", role: "ciocia" }],
};

describe("strata", () => {
  it("follow the strongest change of a message", () => {
    const of = (m: MessageRow) => stratumOf(m, changes.filter((c) => c.source_message_ids.includes(m.id)));
    expect([trip, move, thanks, closure, closureOff].map(of)).toEqual(["multi", "update", "none-triage", "closure", "cancel"]);
    expect(stratumOf({ ...thanks, triage: null }, [])).toBe("none-analyzed");
  });

  it("sample reproducibly, at most N per stratum, one case per batch", () => {
    const a = sampleMessages(rows, { perStratum: 1, seed: 5 });
    expect(a).toEqual(sampleMessages(rows, { perStratum: 1, seed: 5 }));
    expect([...a.values()].every((ms) => ms.length <= 1)).toBe(true);
    // trip and tripCost were analysed together: only one of them becomes a case.
    expect(a.get("multi")).toHaveLength(1);
    expect([...a.values()].flat().filter((m) => m === trip || m === tripCost)).toHaveLength(1);
  });
});

describe("itemStateAt", () => {
  it("replays the history up to a moment", () => {
    expect(itemStateAt(items[0]!, changes, at("2026-10-07T08:00:00Z"))).toBeNull();
    expect(itemStateAt(items[0]!, changes, move.sent_at)?.start).toBe("2026-10-21");
    expect(itemStateAt(items[0]!, changes, at("2026-10-12T00:00:00Z"))?.start).toBe("2026-10-22");
    expect(itemStateAt(items[2]!, changes, at("2026-10-11T00:00:00Z"))).toBeNull();
    // Older than the history: current data, when created before.
    expect(itemStateAt(items[3]!, changes, trip.sent_at)).toEqual(items[3]!.data);
  });
});

describe("buildCases", () => {
  const cases = buildCases(rows, { perStratum: 5, seed: 1 });
  const byStratum = (s: string) => cases.find((c) => c.stratum === s)!;

  it("are drafts with a stratum", () => {
    expect(cases.map((c) => c.stratum).sort()).toEqual(["cancel", "closure", "multi", "none-triage", "update"]);
    expect(cases.every((c) => c.review === "draft")).toBe(true);
  });

  it("turn creates into expected key fields and keep messages of one batch together", () => {
    const c = byStratum("multi");
    expect(c.messages.map((m) => m.text)).toEqual([expect.stringContaining("Wycieczka do ZOO"), "Koszt 45 zł do 14.10"]);
    expect(c.expected).toEqual([
      { op: "create", type: "event", fields: { start: "2026-10-21", all_day: true }, children: ["Hania"] },
      { op: "create", type: "payment", fields: { amount_pln: 45, due_date: "2026-10-14" } },
    ]);
    // The trip did not exist yet; the old fact did.
    expect(c.items?.map((i) => i.type)).toEqual(["fact"]);
    expect(c.reference?.[1]?.data?.event).toBeNull();
  });

  it("turn later changes into update/cancel of the item as it was then", () => {
    const u = byStratum("update");
    const ev = u.items!.findIndex((i) => i.type === "event");
    expect(u.items![ev]!.data.start).toBe("2026-10-21");
    expect(u.expected).toEqual([{ op: "update", type: "event", target: `E${ev + 1}`, fields: { start: "2026-10-22" } }]);
    // The payment links to the trip by alias.
    expect(u.items!.find((i) => i.type === "payment")!.data.event).toBe(`E${ev + 1}`);
    expect(u.context?.map((m) => m.text)).toHaveLength(2);
    const x = byStratum("cancel");
    expect(x.items?.map((i) => i.type)).toEqual(["fact", "event", "payment", "closure"]);
    expect(x.expected).toEqual([{ op: "cancel", type: "closure", target: "E4" }]);
    expect(byStratum("none-triage").expected).toEqual([]);
  });

  it("pseudonymise authors, roles, children and texts", () => {
    const c = byStratum("multi");
    const all = JSON.stringify(cases);
    expect(all).not.toMatch(/Kowalska|Zosia|Zofia|535 111 213|600 700 800/);
    expect(c.messages[0]!.text).toBe("Wycieczka do ZOO 21.10, Hania ma wziąć plecak. Tel. [telefon]");
    expect(c.messages[0]!.author).toBe("Nauczycielka A");
    expect(c.roles).toEqual([{ author: "Nauczycielka A", role: "ciocia" }]);
    expect(c.children).toEqual([{ name: "Hania", aliases: ["Kasia"], group: null }]);
    expect(c.reference?.[0]?.data?.title).toBe("Wycieczka do ZOO – Hania");
    expect(byStratum("none-triage").messages[0]!.author).toBe("Osoba A");
  });

  it("can keep real names when asked (local debugging)", () => {
    const raw = buildCases(rows, { perStratum: 5, seed: 1, pseudonymize: false });
    expect(JSON.stringify(raw)).toContain("Zosia");
  });
});

describe("caseForMessage", () => {
  it("builds the case of one message, with real names", () => {
    const c = caseForMessage(rows, move.id)!;
    expect(c).toMatchObject({ id: "update", stratum: "update", review: "draft" });
    expect(c.messages.map((m) => m.text)).toEqual(["ZOO przesunięte na 22.10"]);
    expect(c.messages[0]!.author).toBe("Anna Kowalska");
    expect(c.expected[0]).toMatchObject({ op: "update", type: "event", fields: { start: "2026-10-22" } });
    expect(caseForMessage(rows, "missing")).toBeNull();
  });
});
