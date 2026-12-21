import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { parseCaseJson } from "../../lib/evals";
import { renderAt } from "../../test/render";

const data = {
  messages: [{ author: "Pani Ania", sent_at: "2026-10-07T16:02:00.000Z", text: "W piątek bal, przebrania" }],
  items: [{ type: "event", data: { title: "Bal", start: "2026-10-09", all_day: true } }],
  expected: [{ op: "create", type: "event", fields: { start: "2026-10-09" } }],
  note: "Szkic z historii zmian w produkcji.",
};
const caseRow = (o: Record<string, unknown> = {}) => ({
  id: "c1",
  name: "W piątek bal",
  status: "draft",
  data,
  error: null,
  source_message_id: "m1",
  created_at: "2026-10-07T18:00:00.000Z",
  updated_at: "2026-10-07T18:00:00.000Z",
  ...o,
});
const report = {
  report: {
    cases: [
      { id: "c1", runs: 5, passes: 3, rate: 0.6, interval: { low: 0.23, high: 0.88 }, class: "flaky", stability: 0.4, errors: 0, problems: [["duplikat istniejącego elementu E1: create event", 2]] },
      { id: "gone", runs: 5, passes: 5, rate: 1, interval: { low: 0.57, high: 1 }, class: "stable", stability: 1, errors: 0, problems: [] },
    ],
    runsPerCase: 5,
    meanRate: 0.8,
    meanInterval: { low: 0.6, high: 1 },
    passAt: [{ k: 1, value: 0.8 }, { k: 5, value: 1 }],
    passHat: [{ k: 1, value: 0.8 }, { k: 5, value: 0.5 }],
    stability: 0.7,
    classes: { stable: 1, flaky: 1, failing: 0 },
    tokens: { input: 1000, output: 100 },
    judge: [{ criterion: "faithfulness", mean: 1.5, distribution: [1, 0, 3], meanSpread: 0 }],
  },
  names: { c1: "W piątek bal" },
  previous: { id: "r0", model: "m", promptHash: "abc", comparison: { common: 2, diff: 0.2, interval: { low: -0.1, high: 0.5 }, significant: false, changed: [{ id: "c1", before: 0.2, after: 0.6, clear: false }] } },
  notes: ["Od poprzedniego uruchomienia zmienił się prompt."],
};
const runRow = (o: Record<string, unknown> = {}) => ({
  id: "r1",
  status: "done",
  runs: 5,
  include_drafts: false,
  judge: true,
  case_count: 2,
  total_calls: 10,
  done_calls: 10,
  model: "model-x",
  prompt_hash: "def",
  report,
  error: null,
  created_at: "2026-10-08T10:00:00.000Z",
  finished_at: "2026-10-08T10:05:00.000Z",
  ...o,
});

describe("Admin → Testy", () => {
  it("lista przypadków i uruchomień; liczy wywołania i uruchamia", async () => {
    const { rpc } = renderAt("/admin/testy", {
      admin: true,
      tables: { eval_cases: [caseRow(), caseRow({ id: "c2", name: "Zatwierdzony", status: "gold" })], eval_runs: [runRow()] },
      rpc: { admin_start_eval_run: () => runRow({ id: "r2", status: "queued", report: null }) },
    });
    const cases = await screen.findByRole("region", { name: "Przypadki" });
    expect(within(cases).getByRole("link", { name: /W piątek bal.*szkic.*3\/5/ })).toHaveAttribute("href", "/admin/testy/c1");
    expect(within(screen.getByRole("region", { name: "Uruchomienia" })).getByRole("link", { name: /gotowe.*80%/ })).toHaveAttribute(
      "href",
      "/admin/testy/uruchomienia/r1",
    );

    const form = screen.getByRole("form", { name: "Uruchom testy" });
    expect(form).toHaveTextContent("1 przypadk × 3 = 3 wywołań modelu");
    await userEvent.click(within(form).getByLabelText("także szkice"));
    fireEvent.change(within(form).getByRole("combobox", { name: "Przebiegi na przypadek" }), { target: { value: "5" } });
    expect(form).toHaveTextContent("2 przypadków × 5 = 10 wywołań modelu");
    await userEvent.click(within(form).getByLabelText("z sędzią"));
    await userEvent.click(within(form).getByRole("button", { name: "Uruchom" }));
    expect(rpc).toHaveBeenCalledWith("admin_start_eval_run", { p_runs: 5, p_include_drafts: true, p_judge: true });
    expect(await within(form).findByRole("status")).toHaveTextContent("czeka w kolejce");
  });

  it("nie pozwala uruchomić bez zatwierdzonych przypadków ani w trakcie innego uruchomienia; pokazuje błąd serwera", async () => {
    renderAt("/admin/testy", { admin: true, tables: { eval_cases: [caseRow()], eval_runs: [runRow({ status: "running", report: null, done_calls: 4 })] } });
    const form = await screen.findByRole("form", { name: "Uruchom testy" });
    expect(form).toHaveTextContent("Brak przypadków do uruchomienia");
    expect(within(form).getByRole("button", { name: "Trwa inne uruchomienie" })).toBeDisabled();
    expect(screen.getByRole("region", { name: "Uruchomienia" })).toHaveTextContent("w toku");
    expect(screen.getByRole("region", { name: "Uruchomienia" })).toHaveTextContent("4/10");
  });

  it("pokazuje komunikat bazy przy odrzuconym uruchomieniu", async () => {
    renderAt("/admin/testy", { admin: true, tables: { eval_cases: [caseRow({ status: "gold" })], eval_runs: [] }, rpcError: "Inne uruchomienie czeka lub trwa." });
    const form = await screen.findByRole("form", { name: "Uruchom testy" });
    await userEvent.click(within(form).getByRole("button", { name: "Uruchom" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Inne uruchomienie czeka lub trwa.");
  });

  it("edycja przypadku: walidacja JSON, zatwierdzenie i usunięcie", async () => {
    const { rpc } = renderAt("/admin/testy/c1", {
      admin: true,
      tables: { eval_cases: [caseRow()] },
      rpc: { admin_save_eval_case: () => caseRow({ status: "gold" }), admin_delete_eval_case: () => null },
    });
    const form = await screen.findByRole("form", { name: "Przypadek" });
    expect(within(form).getByRole("list", { name: "Wiadomości" })).toHaveTextContent("W piątek bal, przebrania");
    expect(form).toHaveTextContent("Szkic z historii zmian w produkcji.");
    const box = within(form).getByRole("textbox", { name: /Przypadek \(JSON\)/ });
    fireEvent.change(box, { target: { value: "{ zepsute" } });
    expect(within(form).getByRole("alert")).toHaveTextContent("Niepoprawny JSON");
    expect(within(form).getByRole("button", { name: "Zatwierdź" })).toBeDisabled();

    const fixed = { ...data, expected: [{ op: "update", type: "event", target: "E1", fields: { location: "sala" } }] };
    fireEvent.change(box, { target: { value: JSON.stringify(fixed) } });
    fireEvent.change(within(form).getByRole("textbox", { name: "Nazwa" }), { target: { value: "Bal – zmiana zamiast duplikatu" } });
    await userEvent.click(within(form).getByRole("button", { name: "Zatwierdź" }));
    expect(rpc).toHaveBeenCalledWith("admin_save_eval_case", { p_id: "c1", p_name: "Bal – zmiana zamiast duplikatu", p_data: fixed, p_status: "gold" });
    expect(await screen.findByRole("status")).toHaveTextContent("Zatwierdzono");

    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(await screen.findByRole("button", { name: "Usuń przypadek" }));
    expect(rpc).toHaveBeenCalledWith("admin_delete_eval_case", { p_id: "c1" });
  });

  it("przypadek w przygotowaniu i z błędem", async () => {
    renderAt("/admin/testy/c1", { admin: true, tables: { eval_cases: [caseRow({ status: "failed", data: null, error: "Wiadomość została usunięta." })] } });
    expect(await screen.findByText("Wiadomość została usunięta.")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Przypadek" })).not.toBeInTheDocument();
  });

  it("raport uruchomienia: wynik, szum, sędzia, rozbieżności i usunięte przypadki", async () => {
    renderAt("/admin/testy/uruchomienia/r1", { admin: true, tables: { eval_runs: [runRow()] } });
    const summary = await screen.findByRole("region", { name: "Podsumowanie" });
    expect(summary).toHaveTextContent("80% zaliczonych przebiegów (95% 60%–100%)");
    expect(summary).toHaveTextContent("Za każdym razem dobrze (pass^5): 50%");
    expect(summary).toHaveTextContent("+20 p.p. (95% -10…50 p.p.) – w granicach szumu");
    expect(summary).toHaveTextContent("Od poprzedniego uruchomienia zmienił się prompt.");
    expect(screen.getByRole("region", { name: "Sędzia" })).toHaveTextContent("wierność: 1.50");
    expect(screen.getByRole("region", { name: "Zmiany" })).toHaveTextContent("↑ W piątek bal: 20% → 60% (w granicach szumu)");
    const results = screen.getByRole("list", { name: "Wyniki przypadków" });
    expect(results).toHaveTextContent("[2/5] duplikat istniejącego elementu E1");
    expect(results).toHaveTextContent("(usunięty przypadek)");
    expect(within(results).getAllByRole("link")[0]).toHaveTextContent("W piątek bal");
  });

  it("zakładka jest w panelu admina", async () => {
    renderAt("/admin/testy", { admin: true, tables: { eval_cases: [], eval_runs: [] } });
    expect(await screen.findByRole("link", { name: "Testy" })).toHaveAttribute("href", "/admin/testy");
    expect(await screen.findByText(/Brak przypadków. Otwórz czat grupy/)).toBeInTheDocument();
  });
});

describe("parseCaseJson", () => {
  it("wskazuje pierwszy problem", () => {
    expect(parseCaseJson("[]")).toEqual({ ok: false, error: "Przypadek musi być obiektem JSON." });
    expect(parseCaseJson('{"messages": [], "expected": []}')).toMatchObject({ ok: false, error: expect.stringContaining("niepustą listą") });
    expect(parseCaseJson(JSON.stringify({ ...data, expected: [{ op: "move", type: "event" }] }))).toMatchObject({ error: expect.stringContaining("expected[0].op") });
    expect(parseCaseJson(JSON.stringify({ ...data, expected: [{ op: "cancel", type: "event" }] }))).toMatchObject({ error: expect.stringContaining("target") });
    expect(parseCaseJson(JSON.stringify({ ...data, maxExtra: -1 }))).toMatchObject({ error: expect.stringContaining("maxExtra") });
    expect(parseCaseJson(JSON.stringify(data))).toEqual({ ok: true, data });
  });
});
