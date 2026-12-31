import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { allowEmail, as, createAuthUser, createTestDb, user, type TestDb } from "./db.js";

let db: TestDb;
let adminId: string;
let olaId: string;
let outsiderId: string;
let sowy: string;
let wilki: string;

const one = async (sql: string, params: unknown[] = []) => (await db.client.query(sql, params)).rows[0];

beforeAll(async () => {
  db = await createTestDb();
  await allowEmail(db.client, "darek@example.com", "admin");
  adminId = await createAuthUser(db.client, "darek@example.com", "Darek");
  sowy = (await one("insert into wa_groups (wa_name) values ('Sowy') returning id")).id;
  wilki = (await one("insert into wa_groups (wa_name) values ('Wilki') returning id")).id;
  const member = async (email: string, group: string | null, child: string) => {
    const family = (await one("insert into families (name) values ($1) returning id", [child])).id;
    await db.client.query("insert into allowed_emails (email, role, family_id) values ($1, 'family', $2)", [email, family]);
    await db.client.query("insert into children (family_id, name, group_id) values ($1, $2, $3)", [family, child, group]);
    return createAuthUser(db.client, email, child);
  };
  olaId = await member("ola@example.com", wilki, "Zosia");
  outsiderId = await member("jan@example.com", null, "Antek");
});

afterAll(async () => {
  await db?.drop();
});

beforeEach(async () => {
  await db.client.query("delete from cleanup_actions; delete from item_changes; delete from bring_items; delete from payments; delete from events");
});

async function addEvent(o: Record<string, unknown> = {}): Promise<string> {
  const row = { title: "Zajezdnia", starts_at: "2026-10-14T07:00:00Z", group_id: sowy, ...o };
  const keys = Object.keys(row);
  return (await one(`insert into events (${keys.join(", ")}) values (${keys.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, Object.values(row))).id;
}
const merge = async (keep: string, other: string, actor = adminId): Promise<string> =>
  (await one("select cleanup_merge_events($1, $2, $3, 'ta sama wycieczka') as id", [actor, keep, other])).id;
const undo = (id: string) => as(db.client, user(adminId), (q) => q("select admin_undo_cleanup($1)", [id]), { commit: true });
const event = (id: string) => one("select * from events where id = $1", [id]);
const seenBy = async (userId: string, id: string) =>
  (await as(db.client, user(userId), (q) => q("select id from events where id = $1", [id]))).rows.length === 1;

describe("scalanie wydarzeń", () => {
  it("łączy grupy, rzeczy, płatności i wiadomości oraz uzupełnia tylko puste pola", async () => {
    const m1 = "00000000-0000-0000-0000-000000000001";
    const m2 = "00000000-0000-0000-0000-000000000002";
    const keep = await addEvent({ location: "Zajezdnia", source_message_ids: [m1] });
    const other = await addEvent({ group_id: wilki, location: "inna nazwa", meeting_point: "dworzec", source_message_ids: [m2] });
    await db.client.query("insert into bring_items (description, event_id, group_id) values ('kanapki', $1, $2)", [other, wilki]);
    await db.client.query("insert into payments (description, event_id, group_id) values ('bilet', $1, $2)", [other, wilki]);
    expect(await seenBy(olaId, keep)).toBe(false);

    await merge(keep, other);

    expect(await event(keep)).toMatchObject({ status: "active", location: "Zajezdnia", meeting_point: "dworzec", extra_group_ids: [wilki] });
    expect((await event(keep)).source_message_ids.sort()).toEqual([m1, m2]);
    expect(await event(other)).toMatchObject({ status: "cancelled", merged_into: keep });
    expect((await one("select event_id from bring_items")).event_id).toBe(keep);
    expect((await one("select event_id from payments")).event_id).toBe(keep);
    expect(await seenBy(olaId, keep)).toBe(true);
    expect(await seenBy(outsiderId, keep)).toBe(false);
  });

  it("łączy adresatów; dzieci wyliczane są od nowa", async () => {
    const keep = await addEvent({ audience: ["Ola"] });
    const other = await addEvent({ group_id: wilki, audience: ["Zosia", "ola"] });
    await merge(keep, other);
    const e = await event(keep);
    expect(e.audience.map((a: string) => a.toLowerCase())).toEqual(["ola", "zosia"]);
    expect(e.child_ids).toHaveLength(1);
  });

  it("nie zmienia treści wydarzenia ocenionego przez admina", async () => {
    const keep = await addEvent({ reviewed_at: "2026-10-01T10:00:00Z" });
    await merge(keep, await addEvent({ group_id: wilki, location: "Zajezdnia" }));
    expect((await event(keep)).location).toBeNull();
  });

  it.each([
    ["inny dzień", { starts_at: "2026-10-15T07:00:00Z" }, /różnych dniach/],
    // 23:30 UTC is already the next day in Warsaw.
    ["inny dzień w Warszawie", { starts_at: "2026-10-14T23:30:00Z" }, /różnych dniach/],
    ["odwołane", { status: "cancelled" }, /aktywne/],
    ["do przeglądu", { status: "needs_review" }, /aktywne/],
    ["cykliczne z jednorazowym", { repeat_weekdays: [3] }, /cyklicznego z jednorazowym/],
    ["ocenione przez admina", { reviewed_at: "2026-10-01T10:00:00Z" }, /ocenił już administrator/],
    ["całe przedszkole", { group_id: null }, /całego przedszkola/],
    ["zajęcia w godzinach", { in_hours: true }, /stałe zajęcia/],
    ["wybrane dzieci innej grupy", { audience: ["Zosia"], group_id: "wilki" }, /wybranych dzieci/],
  ])("odrzuca: %s", async (_name, fields, message) => {
    const keep = await addEvent();
    const other = await addEvent({ ...fields, ...("group_id" in fields && fields.group_id === "wilki" ? { group_id: wilki } : {}) });
    const before = await event(other);
    await expect(merge(keep, other)).rejects.toThrow(message);
    expect(await event(other)).toEqual(before);
    expect((await one("select count(*)::int as n from cleanup_actions")).n).toBe(0);
  });

  it("łączy takie same zajęcia cykliczne z dwóch grup i pozwala to cofnąć", async () => {
    const series = { repeat_weekdays: [3], repeat_until: "2027-06-23" };
    const keep = await addEvent({ ...series, ends_at: "2026-10-14T07:45:00Z" });
    const other = await addEvent({ ...series, group_id: wilki });
    await db.client.query("insert into payments (description, event_id, group_id) values ('zajęcia', $1, $2)", [other, wilki]);
    const before = await event(other);
    const action = await merge(keep, other);
    expect(await event(keep)).toMatchObject({ status: "active", repeat_weekdays: [3], extra_group_ids: [wilki] });
    expect(await event(other)).toMatchObject({ status: "cancelled", merged_into: keep });
    expect((await one("select event_id from payments")).event_id).toBe(keep);
    const days = async () =>
      (await as(db.client, user(olaId), (q) => q("select o.id from event_occurrences('2026-10-19', '2026-10-25') o join events e on e.id = o.id and e.status = 'active'"))).rows.map((r) => r.id);
    expect(await days()).toEqual([keep]);
    await undo(action);
    expect(await event(other)).toMatchObject({ status: "active", merged_into: null, repeat_weekdays: before.repeat_weekdays });
    expect(await days()).toEqual([other]);
  });

  it.each([
    ["inne dni", { repeat_weekdays: [3, 5] }],
    ["inny koniec", { repeat_until: "2027-01-31" }],
    ["inna godzina", { starts_at: "2026-10-14T08:00:00Z" }],
  ])("odrzuca zajęcia cykliczne: %s", async (_name, fields) => {
    const keep = await addEvent({ repeat_weekdays: [3] });
    const other = await addEvent({ repeat_weekdays: [3], group_id: wilki, ...fields });
    await expect(merge(keep, other)).rejects.toThrow(/inny początek, dni/);
    expect((await event(other)).status).toBe("active");
  });

  it("odrzuca prywatne wydarzenie rodziny i to samo wydarzenie", async () => {
    const keep = await addEvent();
    const family = (await one("select family_id from profiles where id = $1", [olaId])).family_id;
    await expect(merge(keep, await addEvent({ family_id: family }))).rejects.toThrow(/Prywatnych/);
    await expect(merge(keep, keep)).rejects.toThrow(/to samo/);
  });

  it("wymaga roli admina i pilnuje dziennego limitu", async () => {
    const keep = await addEvent();
    const other = await addEvent({ group_id: wilki });
    await expect(merge(keep, other, olaId)).rejects.toThrow(/Brak uprawnień/);
    await db.client.query(
      "insert into cleanup_actions (kind, item_type, item_id, rationale, before, after) select 'approve', 'event', $1::uuid, 'x', '{}', '{}' from generate_series(1, 30)",
      [keep],
    );
    await expect(merge(keep, other)).rejects.toThrow(/limit/);
  });

  it("zalogowany użytkownik nie wywoła funkcji wprost", async () => {
    const keep = await addEvent();
    await expect(
      as(db.client, user(adminId), (q) => q("select cleanup_merge_events($1, $2, $2, 'x')", [adminId, keep])),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("decyzje w przeglądzie", () => {
  const review = async (id: string, decision: string) =>
    (await one("select cleanup_review_item($1, 'event', $2, $3, 'potwierdzone') as id", [adminId, id, decision])).id;

  it("zatwierdza i odrzuca niepewną sprawę, a cofnięcie przywraca ją do przeglądu", async () => {
    for (const [decision, status] of [["approve", "active"], ["reject", "cancelled"]] as const) {
      const id = await addEvent({ status: "needs_review" });
      const action = await review(id, decision);
      expect(await event(id)).toMatchObject({ status, reviewed_at: null });
      await undo(action);
      expect((await event(id)).status).toBe("needs_review");
    }
  });

  it("nie rusza spraw ocenionych przez admina ani takich, które nie czekają", async () => {
    const reviewed = await addEvent({ reviewed_at: "2026-10-01T10:00:00Z", pending_patch: { op: "cancel" } });
    await expect(review(reviewed, "reject")).rejects.toThrow(/ocenił już administrator/);
    await expect(review(await addEvent(), "reject")).rejects.toThrow(/nie czeka/);
  });
});

describe("cofanie i dziennik", () => {
  it("cofnięcie scalenia przywraca oba wydarzenia z powiązaniami", async () => {
    const keep = await addEvent({ audience: ["Ola"], ends_at: null });
    const other = await addEvent({ group_id: wilki, audience: ["Zosia"], ends_at: "2026-10-14T12:00:00Z", schedule: '[{"time":"09:00","label":"start"}]' });
    await db.client.query("insert into bring_items (description, event_id) values ('kanapki', $1), ('woda', $2)", [other, keep]);
    await db.client.query("select refresh_item_children()");
    const strip = ({ updated_at: _u, ...row }: Record<string, unknown>) => row;
    const before = [strip(await event(keep)), strip(await event(other))];

    const action = await merge(keep, other);
    expect((await event(keep)).ends_at).not.toBeNull();
    await undo(action);

    expect([strip(await event(keep)), strip(await event(other))]).toEqual(before);
    const { rows } = await db.client.query("select description, event_id from bring_items order by description");
    expect(rows).toEqual([{ description: "kanapki", event_id: other }, { description: "woda", event_id: keep }]);
    await expect(undo(action)).rejects.toThrow(/już cofnięta/);
  });

  it("odmawia, gdy wydarzenie albo przeniesiona rzecz zmieniły się później", async () => {
    const keep = await addEvent();
    const other = await addEvent({ group_id: wilki });
    await db.client.query("insert into bring_items (description, event_id) values ('kanapki', $1)", [other]);
    const action = await merge(keep, other);
    await db.client.query("update events set title = 'Nowy tytuł' where id = $1", [keep]);
    await expect(undo(action)).rejects.toThrow(/zmieniło/);
    expect(await event(keep)).toMatchObject({ title: "Nowy tytuł" });
    await db.client.query("update events set title = 'Zajezdnia' where id = $1", [keep]);
    await db.client.query("update bring_items set event_id = null");
    await expect(undo(action)).rejects.toThrow(/zmieniło/);
  });

  it("dziennik widzi i cofa tylko admin", async () => {
    const action = await merge(await addEvent(), await addEvent({ group_id: wilki }));
    const count = async (id: string) => (await as(db.client, user(id), (q) => q("select id from cleanup_actions"))).rows.length;
    expect(await count(adminId)).toBe(1);
    expect(await count(olaId)).toBe(0);
    expect(await count(outsiderId)).toBe(0);
    await expect(as(db.client, user(olaId), (q) => q("select admin_undo_cleanup($1)", [action]))).rejects.toThrow(/Brak uprawnień/);
  });
});
