import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { allowEmail, anon, as, createAuthUser, createTestDb, user, type TestDb } from "./db.js";

let db: TestDb;
let adminId: string;
let familyId: string;
let messageId: string;

beforeAll(async () => {
  db = await createTestDb();
  await allowEmail(db.client, "darek@example.com", "admin");
  await allowEmail(db.client, "ola@example.com", "family");
  adminId = await createAuthUser(db.client, "darek@example.com", "Darek");
  familyId = await createAuthUser(db.client, "ola@example.com", "Ola");
  const { rows: g } = await db.client.query("insert into wa_groups (wa_name, tracked) values ('Motylki', true) returning id");
  const { rows: m } = await db.client.query(
    `insert into messages (group_id, author, sent_at, text, source, dedupe_key, processed_at)
     values ($1, 'Pani Ania', '2026-10-07T16:02:00Z', '  W piątek   bal, przebrania  ', 'notification', 'k1', now()) returning id`,
    [g[0].id],
  );
  messageId = m[0].id;
});

afterAll(async () => {
  await db?.drop();
});

beforeEach(async () => {
  await db.client.query("delete from eval_runs");
  await db.client.query("delete from eval_cases");
});

const asAdmin = (sql: string, params: unknown[] = []) => as(db.client, user(adminId), async (q) => (await q(sql, params)).rows, { commit: true });
const asOla = (sql: string, params: unknown[] = []) => as(db.client, user(familyId), async (q) => (await q(sql, params)).rows);
const data = { messages: [{ author: "Pani Ania", sent_at: "2026-10-07T16:02:00Z", text: "W piątek bal" }], expected: [] };

async function goldCase(name = "bal") {
  const [c] = await asAdmin("select * from admin_add_eval_case($1)", [messageId]);
  // The worker builds the draft.
  await db.client.query("update eval_cases set status = 'draft', data = $2 where id = $1", [c.id, data]);
  await asAdmin("select admin_save_eval_case($1, $2, $3, 'gold')", [c.id, name, data]);
  return c.id as string;
}

describe("przypadki testowe", () => {
  it("admin dodaje wiadomość do testów raz; nazwa z treści", async () => {
    const [c] = await asAdmin("select * from admin_add_eval_case($1)", [messageId]);
    expect(c).toMatchObject({ name: "W piątek bal, przebrania", status: "building", source_message_id: messageId, created_by: adminId, data: null });
    const [again] = await asAdmin("select * from admin_add_eval_case($1)", [messageId]);
    expect(again.id).toBe(c.id);
    await expect(asAdmin("select admin_add_eval_case(gen_random_uuid())")).rejects.toThrow(/Nie ma takiej wiadomości/);
  });

  it("zapis sprawdza kształt, status i budowę", async () => {
    const [c] = await asAdmin("select * from admin_add_eval_case($1)", [messageId]);
    await expect(asAdmin("select admin_save_eval_case($1, 'x', $2, 'draft')", [c.id, data])).rejects.toThrow(/jeszcze się buduje/);
    await db.client.query("update eval_cases set status = 'draft', data = $2 where id = $1", [c.id, data]);
    await expect(asAdmin("select admin_save_eval_case($1, 'x', $2, 'draft')", [c.id, { messages: [], expected: [] }])).rejects.toThrow(/co najmniej jedną wiadomość/);
    await expect(asAdmin("select admin_save_eval_case($1, 'x', $2, 'draft')", [c.id, { messages: data.messages }])).rejects.toThrow(/listę oczekiwanych/);
    await expect(asAdmin("select admin_save_eval_case($1, 'x', $2, 'building')", [c.id, data])).rejects.toThrow(/Nieznany status/);
    await expect(asAdmin("select admin_save_eval_case($1, ' ', $2, 'gold')", [c.id, data])).rejects.toThrow(/Nazwa przypadku/);
    const [saved] = await asAdmin("select * from admin_save_eval_case($1, ' Bal ', $2, 'gold')", [c.id, { ...data, id: "obce" }]);
    expect(saved).toMatchObject({ name: "Bal", status: "gold", data });
    await asAdmin("select admin_delete_eval_case($1)", [c.id]);
    expect(await asAdmin("select * from eval_cases")).toEqual([]);
  });
});

describe("uruchomienia", () => {
  it("kolejkuje zatwierdzone przypadki; szkice na życzenie", async () => {
    await expect(asAdmin("select admin_start_eval_run(3, false, false)")).rejects.toThrow(/Brak przypadków/);
    const id = await goldCase();
    const [run] = await asAdmin("select * from admin_start_eval_run(5, false, true)");
    expect(run).toMatchObject({ status: "queued", runs: 5, judge: true, case_count: 1, total_calls: 5, requested_by: adminId });
    await expect(asAdmin("select admin_start_eval_run(1, false, false)")).rejects.toThrow(/Inne uruchomienie/);
    await db.client.query("update eval_runs set status = 'done'");
    await db.client.query("update eval_cases set status = 'draft' where id = $1", [id]);
    await expect(asAdmin("select admin_start_eval_run(1, false, false)")).rejects.toThrow(/Brak przypadków/);
    const [withDrafts] = await asAdmin("select * from admin_start_eval_run(1, true, false)");
    expect(withDrafts.case_count).toBe(1);
  });

  it("pilnuje liczby przebiegów i limitu wywołań", async () => {
    await goldCase();
    await expect(asAdmin("select admin_start_eval_run(0, false, false)")).rejects.toThrow(/od 1 do 10/);
    await expect(asAdmin("select admin_start_eval_run(11, false, false)")).rejects.toThrow(/od 1 do 10/);
    const { rows } = await db.client.query("select id from eval_cases");
    await db.client.query(
      "insert into eval_cases (name, status, data) select 'kopia ' || g, 'gold', data from eval_cases, generate_series(1, 30) g where id = $1",
      [rows[0].id],
    );
    await expect(asAdmin("select admin_start_eval_run(10, false, false)")).rejects.toThrow(/Za dużo wywołań modelu: 310 \(limit 300\)/);
  });
});

describe("dostęp", () => {
  it("członek rodziny nie widzi testów i nie woła funkcji; anonim też nie", async () => {
    await goldCase();
    await asAdmin("select admin_start_eval_run(1, false, false)");
    for (const t of ["eval_cases", "eval_runs", "eval_results"]) {
      expect(await asOla(`select * from ${t}`)).toEqual([]);
      await expect(as(db.client, anon, (q) => q(`select * from ${t}`))).rejects.toThrow(/permission denied/);
    }
    await expect(asOla("select admin_add_eval_case($1)", [messageId])).rejects.toThrow(/Brak uprawnień/);
    await expect(asOla("select admin_start_eval_run(1, false, false)")).rejects.toThrow(/Brak uprawnień/);
    await expect(asOla("update eval_cases set name = 'x'")).rejects.toThrow(/permission denied/);
    await expect(asAdmin("insert into eval_runs (runs, case_count, total_calls) values (1, 1, 1)")).rejects.toThrow(/permission denied/);
  });
});
