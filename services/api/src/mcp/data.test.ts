import { describe, expect, it } from "vitest";
import { duplicateCandidates, hideNumbers, type EventRow } from "./data.js";

const event = (o: Partial<EventRow>): EventRow => ({
  id: "a", title: "Bal", start: "2026-10-14", end: null, all_day: true, location: null, meeting_point: null, whole_kindergarten: false,
  groups: ["Sowy"], children: [], recurring: false, weekdays: null, repeat_until: null, routine: false, reviewed_by_admin: false, bring: [], payments: [], ...o,
});

describe("duplicateCandidates", () => {
  it("łączy w pary podobne tytuły i miejsca z tego samego dnia, także w odmianie", () => {
    const pairs = duplicateCandidates([
      event({ id: "a", title: "Wycieczka do Zajezdni" }),
      event({ id: "b", title: "Zajezdnia – wycieczki grupy" }),
      event({ id: "c", title: "Teatrzyk", location: "Sala gimnastyczna" }),
      event({ id: "d", title: "Występ aktorów", location: "sala gimnastyczna" }),
    ]);
    expect(pairs.map((p) => p.a.id + p.b.id)).toEqual(["ab", "cd"]);
  });

  it("pomija inne dni, parę cykliczne z jednorazowym i puste miejsca", () => {
    expect(
      duplicateCandidates([event({ id: "a" }), event({ id: "b", start: "2026-10-15" }), event({ id: "c", recurring: true, weekdays: [3] }), event({ id: "d", title: "Zebranie" })]),
    ).toEqual([]);
  });

  it("łączy w pary zajęcia cykliczne z tych samych dni tygodnia i godziny", () => {
    const series = (o: Partial<EventRow>) => event({ title: "J. angielski – dodatkowy", start: "2026-10-19T14:30", all_day: false, recurring: true, weekdays: [1], ...o });
    const pairs = duplicateCandidates([
      series({ id: "a" }),
      series({ id: "b", title: "Angielski dla dzieci w wieku szkolnym", start: "2026-10-26T14:30" }),
      series({ id: "c", weekdays: [1, 3] }),
      series({ id: "d", start: "2026-10-19T15:30" }),
    ]);
    expect(pairs.map((p) => p.a.id + p.b.id)).toEqual(["ab"]);
  });
});

describe("hideNumbers", () => {
  it("ukrywa numery telefonów, zostawia daty, godziny i kwoty", () => {
    expect(hideNumbers("+48 600 700 800 i 600700800")).toBe("[numer] i [numer]");
    expect(hideNumbers("2026-10-14, 8:30, 120 zł, 14.10.2026")).toBe("2026-10-14, 8:30, 120 zł, 14.10.2026");
  });
});
