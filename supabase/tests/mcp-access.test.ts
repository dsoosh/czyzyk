import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allowEmail, as, createAuthUser, createTestDb, user, type TestDb } from "./db.js";

// Supabase gives an OAuth client (Claude) the admin's own token with a client_id claim. Such a
// token must reach nothing outside the MCP server (mcp-access).
let db: TestDb;
let adminId: string;

beforeAll(async () => {
  db = await createTestDb();
  await allowEmail(db.client, "darek@example.com", "admin");
  adminId = await createAuthUser(db.client, "darek@example.com", "Darek");
});

afterAll(async () => {
  await db?.drop();
});

type Q = Parameters<Parameters<typeof as>[2]>[0];
const asClaude = <T>(fn: (q: Q) => Promise<T>) =>
  as(db.client, user(adminId), async (q) => {
    await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: adminId, role: "authenticated", client_id: "claude" })]);
    return fn(q);
  });

/** Functions a signed-in user may call that hold no data and change nothing. */
const PURE = new Set(["child_colors", "child_name_forms", "normalize_group_name", "is_oauth_client", "name_form_pattern", "llm_prompt_placeholders", "eval_max_calls"]);
const GUARDS = /assert_admin\(\)|is_family\(\)|is_admin\(\)|my_family\(\)|is_oauth_client\(\)|visible_group\(|item_row_visible\(|mark_done\(/;

describe("token klienta OAuth poza MCP", () => {
  it("każda tabela ma blokadę dla klientów OAuth", async () => {
    const { rows } = await db.client.query(
      `select c.relname from pg_class c
        where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
          and has_table_privilege('authenticated', c.oid, 'select')
          and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'no_oauth_clients' and not p.polpermissive)`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("nie czyta danych, które admin widzi w zwykłej sesji", async () => {
    await db.client.query("insert into events (title, starts_at, status) values ('Bal', now(), 'needs_review')");
    for (const table of ["events", "profiles", "review_queue", "allowed_emails"]) {
      const count = async (q: Q) => (await q(`select count(*)::int as n from public.${table}`)).rows[0].n;
      expect(await as(db.client, user(adminId), count), table).toBeGreaterThan(0);
      expect(await asClaude(count), table).toBe(0);
    }
  });

  it("nie usunie wydarzenia ani nie utworzy linku kalendarza", async () => {
    const { rows } = await db.client.query("select id from events limit 1");
    await expect(asClaude((q) => q("select admin_delete_event($1)", [rows[0].id]))).rejects.toThrow(/Brak uprawnień/);
    await expect(asClaude((q) => q("select create_ical_token()"))).rejects.toThrow();
    await expect(asClaude((q) => q("select admin_undo_cleanup(gen_random_uuid())"))).rejects.toThrow(/Brak uprawnień/);
  });

  it("każda funkcja dostępna po zalogowaniu sprawdza dostęp", async () => {
    const { rows } = await db.client.query(
      `select p.proname, p.prosrc from pg_proc p
        where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
          and has_function_privilege('authenticated', p.oid, 'execute')
          and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`,
    );
    expect(rows.length).toBeGreaterThan(20);
    // Security invoker SQL functions read through RLS and are covered by the table policies.
    const unguarded = rows.filter((r) => !PURE.has(r.proname) && !GUARDS.test(r.prosrc)).map((r) => r.proname);
    const { rows: definer } = await db.client.query("select proname from pg_proc where prosecdef and proname = any($1)", [unguarded]);
    expect(definer.map((r) => r.proname)).toEqual([]);
  });
});
