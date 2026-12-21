import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../../supabase/tests/db.js";
import { loadExportRows } from "./exportRows.js";
import { buildCases } from "./sample.js";

let db: TestDb;
let client: pg.Client;

beforeAll(async () => {
  db = await createTestDb();
  client = new pg.Client({ connectionString: db.url });
  await client.connect();
  const q = (sql: string, params: unknown[] = []) => db.client.query(sql, params);
  const { rows: g } = await q("insert into wa_groups (wa_name, display_name, tracked) values ('Motylki 2026/27', 'Motylki', true) returning id");
  const { rows: other } = await q("insert into wa_groups (wa_name, tracked) values ('Biedronki', true) returning id");
  const groupId = g[0].id;
  const add = async (text: string, sentAt: string, group = groupId, author = "Anna Kowalska") =>
    (
      await q(
        `insert into messages (group_id, author, sent_at, text, source, dedupe_key, processed_at)
         values ($1, $2, $3::timestamptz, $4, 'notification', md5($4 || $3::text), $3::timestamptz) returning id`,
        [group, author, sentAt, text],
      )
    ).rows[0].id as string;
  await add("Stara wiadomość", "2026-09-28T08:00:00Z");
  const trip = await add("Wycieczka 21.10, Zosia bierze plecak, tel. 535 111 213", "2026-10-07T08:00:00Z");
  await add("Dziękujemy!", "2026-10-07T09:00:00Z");
  await add("Inna grupa", "2026-10-07T09:00:00Z", other[0].id);
  await q(
    `insert into messages (group_id, author, sent_at, text, source, dedupe_key) values ($1, 'X', '2026-10-08T08:00:00Z', 'nieprzetworzona', 'notification', 'u1')`,
    [groupId],
  );
  await q("insert into children (name, group_id, aliases) values ('Zosia', $1, '{Zofia}')", [groupId]);
  await q("insert into contact_roles (author_key, role) values ('anna kowalska', 'ciocia')");
  const { rows: ev } = await q(
    `insert into events (group_id, title, starts_at, all_day, source_message_ids, audience, created_at)
     values ($1, 'Wycieczka', '2026-10-20T22:00:00Z', true, $2::uuid[], '{Zosia}', '2026-10-07T08:01:00Z') returning id`,
    [groupId, [trip]],
  );
  await q(
    `insert into item_changes (item_type, item_id, op, changes, source_message_ids, created_at)
     values ('event', $1, 'create', $2, $3::uuid[], '2026-10-07T08:01:00Z')`,
    [ev[0].id, { title: "Wycieczka – Zosia", start: "2026-10-21", end: null, all_day: true }, [trip]],
  );
});

afterAll(async () => {
  await client?.end();
  await db?.drop();
});

describe("loadExportRows", () => {
  it("reads processed messages of matching groups, with context before the period, items and history", async () => {
    const rows = await loadExportRows(client, { since: new Date("2026-10-01"), until: new Date("2026-11-01"), group: "motyl" });
    expect(rows.messages.map((m) => [m.text, m.candidate])).toEqual([
      ["Stara wiadomość", false],
      [expect.stringContaining("Wycieczka"), true],
      ["Dziękujemy!", true],
    ]);
    expect(rows.changes).toHaveLength(1);
    expect(rows.items).toEqual([
      expect.objectContaining({ type: "event", children: ["Zosia"], data: expect.objectContaining({ start: "2026-10-21", all_day: true }) }),
    ]);
    expect(rows.children).toEqual([{ group_id: expect.any(String), name: "Zosia", aliases: ["Zofia"] }]);
    expect(rows.roles).toEqual([{ author_key: "anna kowalska", role: "ciocia" }]);
  });

  it("runs read only and leaves no open transaction", async () => {
    await loadExportRows(client, { since: new Date("2026-10-01"), until: new Date("2026-11-01") });
    const { rows } = await client.query("select current_setting('transaction_read_only') as ro");
    expect(rows[0].ro).toBe("off");
    await client.query("begin transaction read only");
    await expect(client.query("delete from messages")).rejects.toThrow(/read-only/);
    await client.query("rollback");
  });

  it("feeds pseudonymised cases", async () => {
    const rows = await loadExportRows(client, { since: new Date("2026-10-01"), until: new Date("2026-11-01"), group: "Motylki" });
    const cases = buildCases(rows, { perStratum: 5, seed: 1 });
    expect(cases.map((c) => c.stratum).sort()).toEqual(["event", "none-analyzed"]);
    const trip = cases.find((c) => c.stratum === "event")!;
    expect(trip.expected).toEqual([{ op: "create", type: "event", fields: { start: "2026-10-21", all_day: true }, children: ["Hania"] }]);
    expect(trip.context?.map((m) => m.text)).toBeUndefined();
    expect(JSON.stringify(cases)).not.toMatch(/Kowalska|Zosia|535 111 213/);
  });
});
