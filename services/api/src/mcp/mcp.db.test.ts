import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { FastifyInstance } from "fastify";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { Writable } from "node:stream";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allowEmail, createAuthUser, createTestDb, type TestDb } from "../../../../supabase/tests/db.js";
import { buildApp } from "../app.js";
import { createClientVerifier, createSessionVerifier } from "../push/session.js";

const SUPABASE_URL = "https://test-project.supabase.co";
const CLIENT = "claude-client";
const SECRET_TEXT = "Tajna treść wiadomości";

let db: TestDb;
let pool: pg.Pool;
let key: CryptoKey;
let app: FastifyInstance;
let url: URL;
let adminId: string;
let olaId: string;
const logs: string[] = [];

const config = {
  NODE_ENV: "test", LOG_LEVEL: "info", INGEST_RATE_LIMIT_PER_IP: 1000, INGEST_RATE_LIMIT_PER_TOKEN: 1000,
  SUPABASE_URL, RAILWAY_PUBLIC_DOMAIN: "api.czyzyk.example",
} as const;

const jwt = (sub: string, clientId: string | null = CLIENT, exp = "1h") =>
  new SignJWT({ role: "authenticated", ...(clientId ? { client_id: clientId } : {}) })
    .setProtectedHeader({ alg: "ES256", kid: "test" })
    .setSubject(sub).setIssuer(`${SUPABASE_URL}/auth/v1`).setAudience("authenticated").setIssuedAt().setExpirationTime(exp)
    .sign(key);

beforeAll(async () => {
  db = await createTestDb();
  pool = new pg.Pool({ connectionString: db.url, max: 3 });
  await allowEmail(db.client, "darek@example.com", "admin");
  adminId = await createAuthUser(db.client, "darek@example.com", "Darek");
  await allowEmail(db.client, "ola@example.com", "family");
  olaId = await createAuthUser(db.client, "ola@example.com", "Ola");

  const pair = await generateKeyPair("ES256");
  key = pair.privateKey;
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: "test", alg: "ES256" }] });
  app = buildApp(
    { ...config, MCP_OAUTH_CLIENT_ID: CLIENT },
    {
      db: pool,
      // Never called: the assistant only has to be configured to check the session.
      assistantModel: {} as never,
      verifySession: createSessionVerifier({ supabaseUrl: SUPABASE_URL, keys }),
      verifyMcpClient: createClientVerifier({ supabaseUrl: SUPABASE_URL, keys, clientId: CLIENT }),
      logStream: new Writable({ write: (chunk, _enc, done) => (logs.push(String(chunk)), done()) }),
    },
  );
  url = new URL("/mcp", await app.listen({ port: 0, host: "127.0.0.1" }));
});

afterAll(async () => {
  await app?.close();
  await pool?.end();
  await db?.drop();
});

const ping = (token?: string) =>
  app.inject({
    method: "POST", url: "/mcp",
    headers: { accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    payload: { jsonrpc: "2.0", id: 1, method: "tools/list" },
  });

async function connect() {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${await jwt(adminId)}` } } }));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const res = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    const text = res.content[0]!.text;
    return { error: res.isError ? text : null, data: res.isError ? null : JSON.parse(text) };
  };
  return { client, call };
}

describe("dostęp do /mcp", () => {
  it("bez tokenu odsyła do logowania w Supabase", async () => {
    const res = await ping();
    expect(res.statusCode).toBe(401);
    expect(res.headers["www-authenticate"]).toContain('resource_metadata="https://api.czyzyk.example/.well-known/oauth-protected-resource/mcp"');
    const meta = await app.inject("/.well-known/oauth-protected-resource/mcp");
    expect(meta.json()).toMatchObject({ resource: "https://api.czyzyk.example/mcp", authorization_servers: [`${SUPABASE_URL}/auth/v1`] });
  });

  it("odrzuca sesję z PWA, innego klienta, wygasły token i użytkownika bez roli admina", async () => {
    expect((await ping(await jwt(adminId, null))).statusCode).toBe(401);
    expect((await ping(await jwt(adminId, "other"))).statusCode).toBe(401);
    expect((await ping(await jwt(adminId, CLIENT, "-1h"))).statusCode).toBe(401);
    expect((await ping(await jwt(olaId))).statusCode).toBe(403);
    expect((await ping(await jwt("00000000-0000-0000-0000-000000000000"))).statusCode).toBe(403);
    expect((await ping(await jwt(adminId))).statusCode).toBe(200);
  });

  it("odebrana rola działa od razu", async () => {
    const token = await jwt(adminId);
    await db.client.query("update profiles set role = 'family' where id = $1", [adminId]);
    expect((await ping(token)).statusCode).toBe(403);
    await db.client.query("update profiles set role = 'admin' where id = $1", [adminId]);
  });

  it("token MCP nie działa w pozostałych adresach API", async () => {
    const headers = { authorization: `Bearer ${await jwt(adminId)}` };
    for (const path of ["/push/subscribe", "/import/chat", "/import/message", "/assistant/ask"]) {
      expect((await app.inject({ method: "POST", url: path, headers, payload: {} })).statusCode, path).toBe(401);
    }
  });

  it("bez konfiguracji klienta odpowiada 503", async () => {
    const off = buildApp(config, { db: pool });
    expect((await off.inject({ method: "POST", url: "/mcp", payload: {} })).statusCode).toBe(503);
  });
});

describe("narzędzia", () => {
  it("znajduje duplikat, czyta źródła, scala i cofa; logi bez treści", async () => {
    const q = async (sql: string, p: unknown[] = []) => (await db.client.query(sql, p)).rows[0].id as string;
    const sowy = await q("insert into wa_groups (wa_name) values ('Sowy') returning id");
    const wilki = await q("insert into wa_groups (wa_name) values ('Wilki') returning id");
    const msg = await q(
      "insert into messages (group_id, author, sent_at, text, source, dedupe_key) values ($1, '+48 600 700 800', now(), $2, 'notification', 'k') returning id",
      [wilki, `${SECRET_TEXT}, tel. 600 700 800`],
    );
    const add = (group: string, title: string) =>
      q("insert into events (group_id, title, starts_at, source_message_ids) values ($1, $2, '2026-10-14T07:00:00Z', array[$3::uuid]) returning id", [group, title, msg]);
    const keep = await add(sowy, "Wycieczka do Zajezdni");
    const other = await add(wilki, "Wycieczka do Zajezdni (bez Ogórka)");
    const unsure = await q("insert into payments (description, status) values ('teatrzyk', 'needs_review') returning id");

    const { client, call } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "find_duplicates", "get_sources", "list_cleanups", "list_events", "list_review", "merge_events", "review_item", "undo_cleanup",
    ]);

    const range = { from: "2026-10-01", to: "2026-10-31" };
    expect((await call("find_duplicates", range)).data).toMatchObject([{ a: { id: keep }, b: { id: other } }]);
    const sources = await call("get_sources", { type: "event", id: other });
    expect(sources.data).toMatchObject([{ author: "[numer]", text: `${SECRET_TEXT}, tel. [numer]`, group: "Wilki" }]);

    const merged = await call("merge_events", { keep_id: keep, merge_id: other, rationale: "ta sama wycieczka" });
    expect((await call("list_events", range)).data).toMatchObject([{ id: keep, groups: ["Sowy", "Wilki"], start: "2026-10-14T09:00" }]);
    // An expected refusal explains itself.
    expect((await call("merge_events", { keep_id: keep, merge_id: other, rationale: "znowu" })).error).toMatch(/aktywne/);
    expect((await call("undo_cleanup", merged.data)).data).toEqual({ undone: true });
    expect((await call("list_events", range)).data).toHaveLength(2);

    expect((await call("list_review")).data).toMatchObject([{ type: "payment", id: unsure, can_decide: true, data: { description: "teatrzyk" } }]);
    await call("review_item", { type: "payment", id: unsure, decision: "approve", rationale: "potwierdzone" });
    expect((await call("list_review")).data).toEqual([]);
    expect((await call("list_cleanups")).data).toMatchObject([{ kind: "approve", title: "teatrzyk" }, { kind: "merge", merged_title: "Wycieczka do Zajezdni (bez Ogórka)" }]);
    await client.close();

    const log = logs.join("");
    expect(log).toContain("merge_events");
    for (const secret of [SECRET_TEXT, "Zajezdni", "ta sama wycieczka", "Bearer", "teatrzyk"]) expect(log).not.toContain(secret);
  });

  it("pokazuje zajęcia cykliczne, które trwają w podanych dniach", async () => {
    await db.client.query("delete from cleanup_actions; delete from events");
    const add = (title: string, until: string | null) =>
      db.client.query("insert into events (title, starts_at, repeat_weekdays, repeat_until) values ($1, '2026-10-19T12:30:00Z', '{1}', $2)", [title, until]);
    await add("J. angielski – dodatkowy", null);
    await add("Angielski dla dzieci", "2027-06-21");
    await add("Angielski na próbę", "2026-11-30");
    await db.client.query("insert into events (title, starts_at) values ('Bal', '2026-10-19T12:30:00Z')");

    const { client, call } = await connect();
    const range = { from: "2026-12-01", to: "2026-12-31" };
    const { data } = await call("list_events", range);
    expect(data.map((e: { title: string }) => e.title).sort()).toEqual(["Angielski dla dzieci", "J. angielski – dodatkowy"]);
    expect(data[0]).toMatchObject({ start: "2026-10-19T14:30", recurring: true, weekdays: [1] });
    expect((await call("find_duplicates", range)).data).toHaveLength(1);
    expect((await call("list_events", { from: "2026-09-01", to: "2026-09-30" })).data).toEqual([]);
    await client.close();
  });
});
