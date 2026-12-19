import { normalizeAuthor, type ContactRole } from "@czyzyk/shared";

/**
 * Deterministic, best-effort pseudonymisation of exported messages: the same real name always
 * gets the same pseudonym within one export, so conversations stay coherent. Polish inflection
 * is covered only for common endings – a person reads a case before it leaves eval/local/.
 */

const AUTHOR_PREFIX: Record<ContactRole | "unknown", string> = {
  ciocia: "Nauczycielka",
  dyrekcja: "Dyrekcja",
  rodzic: "Rodzic",
  rodzina: "Rodzic z rodziny",
  unknown: "Osoba",
};

/** Pseudonyms grouped by how the real name declines, so endings can be carried over. */
const NAME_POOLS = {
  ia: ["Hania", "Kasia", "Basia", "Gosia", "Asia", "Julia", "Natalia", "Emilia"],
  a: ["Ola", "Ula", "Ewa", "Ida", "Ala", "Iga", "Nela", "Lena"],
  ek: ["Bartek", "Franek", "Jacek", "Wojtek", "Maciek", "Tadek", "Leszek", "Józek"],
  other: ["Piotr", "Adam", "Igor", "Tymon", "Leon", "Szymon", "Oskar", "Gustaw"],
} as const;
type NameClass = keyof typeof NAME_POOLS;

/** Endings added to the stem in common cases (Zosi-ę, Ant-kowi, Jan-owi, Ew-y…). */
const ENDINGS = ["", "ek", "a", "y", "i", "ie", "ę", "ą", "u", "o", "owi", "em", "iem", "ka", "ki", "ku", "kowi", "kiem", "ce", "e"];

function classOf(name: string): NameClass {
  const lower = name.toLocaleLowerCase("pl-PL");
  if (lower.endsWith("ia")) return "ia";
  if (lower.endsWith("a")) return "a";
  if (lower.endsWith("ek")) return "ek";
  return "other";
}

/** "Zosia" → "Zosi", "Ewa" → "Ew", "Antek" → "Ant", "Jan" → "Jan". */
function stemOf(name: string): string {
  switch (classOf(name)) {
    case "ia":
      return name.slice(0, -1);
    case "a":
      return name.slice(0, -1);
    case "ek":
      return name.slice(0, -2);
    default:
      return name;
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function letters(i: number): string {
  let s = "";
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

const PII: [RegExp, string | ((m: string) => string)][] = [
  [/\bhttps?:\/\/([^\s/?#]+)[^\s]*/giu, "[link: $1]"],
  [/[\p{L}\d._%+-]+@[\p{L}\d.-]+\.\p{L}{2,}/gu, "[e-mail]"],
  // Bank accounts: 26 digits, usually in groups (PL61 1090 1014 …).
  [/\b(?:PL)?\d{2}(?:[ -]?\d{4}){6}\b/giu, "[konto]"],
  // Phone numbers: 9+ digits with optional spaces or dashes (a date like 2026-10-07 has 8).
  [/(?<!\d|\d[.,])\+?\d(?:[\d -]{7,14})\d(?!\d|[.,]\d)/gu, (m) => (m.replace(/\D/g, "").length >= 9 ? "[telefon]" : m)],
];

export class Pseudonymizer {
  private readonly authors = new Map<string, string>();
  private readonly names = new Map<string, string>();
  private readonly used: Record<NameClass, number> = { ia: 0, a: 0, ek: 0, other: 0 };
  private readonly counters = new Map<string, number>();
  private readonly roles: Map<string, ContactRole>;
  /** Real author names seen so far (to replace mentions of them in texts). */
  private readonly authorNames = new Set<string>();

  constructor(roles: readonly { author_key: string; role: ContactRole }[] = []) {
    this.roles = new Map(roles.map((r) => [r.author_key, r.role]));
  }

  /** "Anna Kowalska" → "Nauczycielka A" (by contact role), the same every time. */
  author(name: string): string {
    const key = normalizeAuthor(name);
    const known = this.authors.get(key);
    if (known) return known;
    const prefix = AUTHOR_PREFIX[this.roles.get(key) ?? "unknown"];
    const n = this.counters.get(prefix) ?? 0;
    this.counters.set(prefix, n + 1);
    const pseudonym = `${prefix} ${letters(n)}`;
    this.authors.set(key, pseudonym);
    return pseudonym;
  }

  /** Role of an author as the export knows it (for the case's roles). */
  roleOf(name: string): ContactRole | null {
    return this.roles.get(normalizeAuthor(name)) ?? null;
  }

  /** A child's name or alias → a pseudonym declining the same way ("Zosia" → "Hania"). */
  name(real: string): string {
    const key = real.trim().toLocaleLowerCase("pl-PL");
    const known = this.names.get(key);
    if (known) return known;
    const cls = classOf(real);
    const pool = NAME_POOLS[cls];
    const i = this.used[cls]++;
    const pseudonym = i < pool.length ? pool[i]! : `${pool[i % pool.length]}${Math.floor(i / pool.length) + 1}`;
    this.names.set(key, pseudonym);
    return pseudonym;
  }

  /** Message or item text: PII masked, known authors and children's names (with endings) replaced. */
  text(input: string): string {
    let out = input;
    for (const [pattern, replacement] of PII) out = typeof replacement === "string" ? out.replace(pattern, replacement) : out.replace(pattern, replacement);
    // Longer names first, so "Anna Kowalska" is replaced before "Anna".
    const authors = [...this.authorNames].sort((a, b) => b.length - a.length);
    for (const real of authors) {
      out = out.replace(new RegExp(`(?<!\\p{L})@?${escapeRegExp(real)}(?!\\p{L})`, "giu"), this.author(real));
    }
    const names = [...this.names.keys()].sort((a, b) => b.length - a.length);
    for (const real of names) {
      const stem = stemOf(real);
      const target = stemOf(this.names.get(real)!);
      const pattern = new RegExp(`(?<!\\p{L})(${escapeRegExp(stem)})(${ENDINGS.filter(Boolean).map(escapeRegExp).join("|")})?(?!\\p{L})`, "giu");
      out = out.replace(pattern, (_m, _s: string, ending: string | undefined) => `${target}${ending ?? ""}`);
    }
    return out;
  }

  /** Registers an author so later texts mentioning them are pseudonymised too. */
  registerAuthor(name: string): string {
    if (!/^[+\d\s().-]+$/.test(name)) this.authorNames.add(name.replace(/^[\s~]+/u, "").trim());
    return this.author(name);
  }
}
