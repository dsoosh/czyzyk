import { describe, expect, it } from "vitest";
import { Pseudonymizer } from "./pseudonymize.js";

describe("Pseudonymizer", () => {
  const make = () => {
    const p = new Pseudonymizer([
      { author_key: "anna kowalska", role: "ciocia" },
      { author_key: "+48535111213", role: "rodzina" },
    ]);
    p.name("Zosia");
    p.name("Antek");
    return p;
  };

  it("names authors by role, consistently and without the real name", () => {
    const p = make();
    expect(p.registerAuthor("Anna Kowalska")).toBe("Nauczycielka A");
    expect(p.registerAuthor("~ Anna  Kowalska")).toBe("Nauczycielka A");
    expect(p.registerAuthor("+48 535 111 213")).toBe("Rodzic z rodziny A");
    expect(p.registerAuthor("Marek Nowak")).toBe("Osoba A");
    expect(p.registerAuthor("Ewa Zielińska")).toBe("Osoba B");
    expect(p.roleOf("Anna Kowalska")).toBe("ciocia");
  });

  it("replaces children's names with endings carried over", () => {
    const p = make();
    expect(p.name("Zosia")).toBe("Hania");
    expect(p.name("Antek")).toBe("Bartek");
    expect(p.text("Zosia i Antek idą. Proszę o kurtkę dla Zosi i Zosię odbierze babcia, Antkowi damy kanapkę, nie ma Antka"))
      .toBe("Hania i Bartek idą. Proszę o kurtkę dla Hani i Hanię odbierze babcia, Bartkowi damy kanapkę, nie ma Bartka");
    expect(p.text("antosia, zosiaczek")).toBe("antosia, zosiaczek");
  });

  it("masks phone numbers, e-mails, accounts and links but keeps dates, times and amounts", () => {
    const p = make();
    const text = p.text(
      "Dzwońcie 535 111 213 lub +48535111213, mail rada@przedszkole.pl, konto PL61 1090 1014 0000 0712 1981 2874, " +
        "ankieta https://forms.example.com/x?id=abc. Wycieczka 2026-10-21 o 10:00, 45 zł, 21.10.",
    );
    expect(text).toBe(
      "Dzwońcie [telefon] lub [telefon], mail [e-mail], konto [konto], ankieta [link: forms.example.com] " +
        "Wycieczka 2026-10-21 o 10:00, 45 zł, 21.10.",
    );
  });

  it("replaces mentions of registered authors in texts", () => {
    const p = make();
    p.registerAuthor("Anna Kowalska");
    expect(p.text("Jak pisała @Anna Kowalska, jutro wolne")).toBe("Jak pisała Nauczycielka A, jutro wolne");
  });
});
