import { copyFileSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { pino } from "pino";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import { migrate } from "../../../../scripts/migrate.mjs";
import { allowEmail, createAuthUser, createEmptyDb, createTestDb, type TestDb } from "../../../../supabase/tests/db.js";
import { runAccessRequests } from "./access.js";
import { runReviewAlerts, runSilentDevices } from "./admin.js";
import type { DeliveryResult, PushPayload, PushSender, Subscription } from "./send.js";

let db: TestDb;
let pool: pg.Pool;
let olaId: string;
let darekId: string;
const logger = pino({ level: "silent" });

function fakeSender() {
  const sent: { endpoint: string; payload: PushPayload }[] = [];
  const sender: PushSender = {
    async send(subscription: Subscription, payload: PushPayload): Promise<DeliveryResult> {
      sent.push({ endpoint: subscription.endpoint, payload });
      return "sent";
    },
  };
  return { sender, sent };
}

const at = (local: string) => new Date(`${local}+01:00`); // December: CET
const review = (sender: PushSender) => runReviewAlerts({ db: pool, sender, logger });
const silent = (sender: PushSender, now: Date) => runSilentDevices({ db: pool, sender, logger, silentHours: 12 }, now);

beforeAll(async () => {
  db = await createTestDb();
  pool = new pg.Pool({ connectionString: db.url, max: 3 });
  await allowEmail(db.client, "ola@example.com", "family");
  await allowEmail(db.client, "darek@example.com", "admin");
  olaId = await createAuthUser(db.client, "ola@example.com", "Ola");
  darekId = await createAuthUser(db.client, "darek@example.com", "Darek");
});

afterAll(async () => {
  await pool?.end();
  await db?.drop();
});

beforeEach(async () => {
  await db.client.query(
    "delete from events; delete from bring_items; delete from payments; delete from action_required; delete from closures; delete from facts; delete from devices; delete from access_requests; delete from push_alerts_sent; delete from push_subscriptions; delete from push_settings",
  );
  for (const [uid, n] of [
    [olaId, 1],
    [darekId, 2],
  ] as const) {
    await db.client.query("insert into push_settings (user_id) values ($1)", [uid]);
    await db.client.query("insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, 'p', 'a')", [
      uid,
      `https://push.example/${n}`,
    ]);
  }
});

describe("Kolejka przeglądu", () => {
  it("niepewne wydarzenie: admin dostaje jedno powiadomienie, rodzina żadnego", async () => {
    await db.client.query(
      "insert into events (title, starts_at, status) values ('Wycieczka do ZOO', '2026-10-15T08:30:00+02:00', 'needs_review')",
    );
    await db.client.query("insert into events (title, starts_at) values ('Bal', '2026-10-20T10:00:00+02:00')");
    const { sender, sent } = fakeSender();
    expect(await review(sender)).toMatchObject({ items: 1, sent: 1 });
    expect(await review(sender)).toMatchObject({ items: 0, sent: 0 });
    expect(sent).toEqual([
      {
        endpoint: "https://push.example/2",
        payload: { title: "Czyżyk", body: "Do przejrzenia: Wycieczka do ZOO (15.10)", url: "/admin/przeglad", tag: "review" },
      },
    ]);
  });

  it("pięć elementów naraz: jedno powiadomienie z trzema nazwami i „i 2 inne”", async () => {
    await db.client.query(`
      insert into bring_items (description, due_date, status, updated_at) values ('strój na bal', '2026-10-10', 'needs_review', now() - interval '5 min');
      insert into payments (description, status, updated_at) values ('składka', 'needs_review', now() - interval '4 min');
      insert into action_required (question, status, updated_at) values ('Zgoda na basen?', 'needs_review', now() - interval '3 min');
      insert into closures (date_from, date_to, status, updated_at) values ('2026-12-23', '2026-12-31', 'needs_review', now() - interval '2 min');
      insert into facts (category, label, value, status, updated_at) values ('godziny', 'Godziny pracy', '6:30–17:00', 'needs_review', now() - interval '1 min');
    `);
    const { sender, sent } = fakeSender();
    expect(await review(sender)).toMatchObject({ items: 5, sent: 1 });
    expect(sent.map((s) => s.payload.body)).toEqual(["Do przejrzenia: strój na bal (na 10.10); składka; Zgoda na basen? i 2 inne"]);
  });

  it("propozycja zmiany: raz na treść, nowa treść to nowe powiadomienie", async () => {
    const { rows } = await db.client.query(
      `insert into bring_items (description, reviewed_by, reviewed_at, pending_patch)
       values ('kapcie', $1, now(), '{"description":"kapcie i worek"}') returning id`,
      [darekId],
    );
    const { sender, sent } = fakeSender();
    await review(sender);
    await db.client.query("update bring_items set pending_patch = '{\"description\":\"kapcie i worek\"}' where id = $1", [rows[0].id]);
    await review(sender);
    await db.client.query("update bring_items set pending_patch = '{\"description\":\"kapcie, worek\"}' where id = $1", [rows[0].id]);
    await review(sender);
    expect(sent.map((s) => s.payload.body)).toEqual(["Do przejrzenia: zmiana: kapcie", "Do przejrzenia: zmiana: kapcie"]);
  });

  it("wyłączony przełącznik: bez powiadomienia o przeglądzie", async () => {
    await db.client.query("update push_settings set alert_admin_review = false where user_id = $1", [darekId]);
    await db.client.query("insert into payments (description, status) values ('składka', 'needs_review')");
    const { sender, sent } = fakeSender();
    expect(await review(sender)).toMatchObject({ items: 1, sent: 0 });
    expect(sent).toEqual([]);
  });
});

describe("Milczący telefon", () => {
  it("raz na przerwę; po ponownym kontakcie i kolejnej przerwie nowe powiadomienie", async () => {
    const { rows } = await db.client.query(
      "insert into devices (name, token_hash, last_seen_at) values ('Pixel', 'h1', $1) returning id",
      [at("2026-12-14T06:10:00")],
    );
    const { sender, sent } = fakeSender();
    expect(await silent(sender, at("2026-12-14T12:10:00"))).toMatchObject({ devices: 0 });
    expect(await silent(sender, at("2026-12-14T20:30:00"))).toMatchObject({ devices: 1, sent: 1 });
    expect(await silent(sender, at("2026-12-14T20:35:00"))).toMatchObject({ devices: 0 });
    expect(sent).toEqual([
      {
        endpoint: "https://push.example/2",
        payload: { title: "Czyżyk", body: "Telefon „Pixel” nie łączy się od 14 godz. (ostatnio 14.12 6:10).", url: "/admin/urzadzenia", tag: `device-${rows[0].id}` },
      },
    ]);

    await db.client.query("update devices set last_seen_at = $1", [at("2026-12-15T07:00:00")]);
    expect(await silent(sender, at("2026-12-15T12:00:00"))).toMatchObject({ devices: 0 });
    expect(await silent(sender, at("2026-12-16T07:00:00"))).toMatchObject({ devices: 1 });
  });

  it("bez powiadomienia: odłączony, nigdy niepołączony, wyłączony przełącznik", async () => {
    const old = at("2026-12-01T06:00:00");
    await db.client.query("insert into devices (name, token_hash, last_seen_at, revoked_at) values ('Stary', 'h1', $1, $1)", [old]);
    await db.client.query("insert into devices (name, token_hash) values ('Nowy', 'h2')");
    const { sender, sent } = fakeSender();
    expect(await silent(sender, at("2026-12-14T20:00:00"))).toMatchObject({ devices: 0 });

    await db.client.query("update push_settings set alert_admin_device = false where user_id = $1", [darekId]);
    await db.client.query("insert into devices (name, token_hash, last_seen_at) values ('Pixel', 'h3', $1)", [old]);
    expect(await silent(sender, at("2026-12-14T20:00:00"))).toMatchObject({ devices: 1, sent: 0 });
    expect(sent).toEqual([]);
  });
});

describe("Prośby o dostęp z przełącznikiem", () => {
  it("wyłączony przełącznik: prośba zgłoszona, ale bez powiadomienia", async () => {
    await db.client.query("update push_settings set alert_admin_access = false where user_id = $1", [darekId]);
    await createAuthUser(db.client, "nowa@example.com", "Nowa Mama");
    const { sender, sent } = fakeSender();
    expect(await runAccessRequests({ db: pool, sender, logger })).toMatchObject({ requests: 1, sent: 0 });
    expect(sent).toEqual([]);
  });
});

describe("Migracja 0043", () => {
  it("kolejka sprzed wdrożenia jest oznaczona jako zgłoszona", async () => {
    const migrations = join(dirname(fileURLToPath(import.meta.url)), "../../../../supabase/migrations");
    const fresh = await createEmptyDb();
    try {
      // Everything up to 0042, a queued item, then 0043.
      const before = mkdtempSync(join(tmpdir(), "mig-"));
      for (const f of readdirSync(migrations).filter((f) => f.endsWith(".sql") && f < "0043")) copyFileSync(join(migrations, f), join(before, f));
      await migrate({ databaseUrl: fresh.url, dir: before, log: () => {} });
      await fresh.client.query("insert into payments (description, status) values ('składka', 'needs_review')");
      await migrate({ databaseUrl: fresh.url, dir: migrations, log: () => {} });
      const { rows } = await fresh.client.query("select kind, ref from push_alerts_sent");
      expect(rows).toEqual([{ kind: "review", ref: "needs_review" }]);
    } finally {
      await fresh.drop();
    }
  });
});
