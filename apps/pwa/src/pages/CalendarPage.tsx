import { DropOffs } from "../components/PlaceTag";
import { RepeatIcon } from "../components/RepeatIcon";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import { LoadError, Loading, Meta, SourceLink } from "../components/ui";
import {
  addDays,
  addMonths,
  daysBetween,
  longDayLabel,
  monthGrid,
  monthTitle,
  warsawDay,
  warsawTime,
} from "../lib/dates";
import { fetchCalendar, groupLabel, itemGroupsLabel, type CalendarData, type Closure, type EventItem } from "../lib/items";
import { useLoader } from "../lib/useLoader";
import { eventKey, repeatLabel } from "../lib/recurrence";
import { closureSpans, eventSpans, rangeLabel, type Span } from "../lib/spans";

type View = "list" | "month";

interface DayEntries {
  events: Span<EventItem>[];
  closures: Span<Closure>[];
}

/**
 * Entries by day (school-calendar). In the list ("first") a span of several days gets its own
 * section keyed "shown|to|from": the day it is listed under (its first day in range), then its
 * real days; one-day entries are keyed "day|day|day". In the month view ("each") a span marks every day it covers, keyed by the day.
 */
function byDay(data: CalendarData, from: string, to: string, mode: "first" | "each"): Map<string, DayEntries> {
  const map = new Map<string, DayEntries>();
  const entry = (day: string) => {
    if (!map.has(day)) map.set(day, { events: [], closures: [] });
    return map.get(day)!;
  };
  const days = (s: Span<unknown>) => {
    const first = s.from > from ? s.from : from;
    const last = s.to < to ? s.to : to;
    if (first > last) return [];
    return mode === "first" ? [`${first}|${s.to}|${s.from}`] : daysBetween(first, last);
  };
  for (const s of eventSpans(data.events)) for (const day of days(s)) entry(day).events.push(s);
  for (const s of closureSpans(data.closures)) for (const day of days(s)) entry(day).closures.push(s);
  return new Map([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

/** "Środa 23.12" or, for several days, "Środa 23.12 – Czwartek 31.12". */
function sectionTitle(key: string): string {
  const [, last, first] = key.split("|") as [string, string, string];
  return first === last ? longDayLabel(first) : `${longDayLabel(first)} – ${longDayLabel(last)}`;
}

/** `ranges`: show each entry's date range (not needed under a heading that already has it). */
function DayItems({ entries, groups, ranges = true }: { entries: DayEntries; groups: Map<string, string>; ranges?: boolean }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm">
      {entries.closures.map((s) => {
        const c = s.item;
        const range = ranges ? rangeLabel(s) : null;
        return (
          <li key={c.id} className="flex flex-col gap-1 bg-amber-50 p-4">
            <span className="font-medium text-amber-900">Przedszkole nieczynne{c.reason ? ` – ${c.reason}` : ""}</span>
            <Meta>
              {range && <span>{range}</span>}
              <span>{groupLabel(groups, c.group_id)}</span>
              <SourceLink kind="closure" id={c.id} />
            </Meta>
          </li>
        );
      })}
      {entries.events.map((s) => {
        const e = s.item;
        const range = ranges ? rangeLabel(s) : null;
        return (
          <li key={eventKey(e)} className="flex flex-col gap-1 p-4">
            <span>
              <RepeatIcon event={e} />
              <Link to={`/kalendarz/wydarzenie/${e.id}`} className="font-medium hover:underline">
                {e.title}
              </Link>
            </span>
            <Meta>
              {range && <span>{range}</span>}
              {e.all_day ? s.from === s.to && <span>cały dzień</span> : <span>{warsawTime(e.starts_at)}</span>}
              {repeatLabel(e) && <span>{repeatLabel(e)}</span>}
              {e.location && <span>📍 {e.location}</span>}
              {e.drop_offs?.length ? (
                <DropOffs items={e.drop_offs} />
              ) : (
                e.meeting_point && <span>zbiórka: {e.meeting_point}</span>
              )}
              <span>{itemGroupsLabel(groups, e)}</span>
              <SourceLink kind="event" id={e.id} />
            </Meta>
          </li>
        );
      })}
    </ul>
  );
}

function ListView({ today }: { today: string }) {
  const { client } = useAuth();
  const [from, setFrom] = useState(today);
  const to = addDays(today, 180);
  const { data, error, loading, reload } = useLoader(() => fetchCalendar(client, from, to), [client, from, to]);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return loading ? <Loading /> : null;
  const days = byDay(data, from, to, "first");

  return (
    <div className="space-y-4">
      <button type="button" className="text-sm text-brand-700 underline" onClick={() => setFrom(addDays(from, -30))}>
        Pokaż wcześniejsze
      </button>
      {days.size === 0 && <p className="rounded-2xl bg-white p-4 text-slate-500 shadow-sm">Brak zaplanowanych wydarzeń</p>}
      {[...days].map(([key, entries]) => {
        const [, last, first] = key.split("|") as [string, string, string];
        const now = first <= today && today <= last;
        return (
          <section key={key} aria-label={sectionTitle(key)} className="space-y-2">
            <h2 className={`font-display text-2xl font-bold ${now ? "text-brand-700" : "text-ink"}`}>
              {sectionTitle(key)}
              {now && (first === last ? " · dziś" : " · trwa")}
            </h2>
            <DayItems entries={entries} groups={data.groups} ranges={false} />
          </section>
        );
      })}
      <RoutineClasses events={data.routine} groups={data.groups} />
    </div>
  );
}

/** Routine classes during kindergarten hours (English, Spanish): kept out of the days, listed apart. */
function RoutineClasses({ events, groups }: { events: EventItem[]; groups: Map<string, string> }) {
  if (events.length === 0) return null;
  return (
    <details className="rounded-2xl bg-white p-4 shadow-sm">
      <summary className="cursor-pointer font-semibold text-ink">Stałe zajęcia w przedszkolu ({events.length})</summary>
      <ul aria-label="Stałe zajęcia w przedszkolu" className="mt-2 space-y-1 text-sm">
        {events.map((e) => (
          <li key={e.id}>
            <RepeatIcon event={e} />
            <Link to={`/kalendarz/wydarzenie/${e.id}`} className="font-semibold hover:underline">
              {e.title}
            </Link>{" "}
            <span className="text-muted">
              {[repeatLabel(e), e.all_day ? null : warsawTime(e.starts_at), itemGroupsLabel(groups, e)].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The month view keeps its month in the URL (?miesiac=YYYY-MM), so the assistant knows what is on screen. */
export const MONTH_PARAM = "miesiac";
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function MonthView({ today }: { today: string }) {
  const { client } = useAuth();
  const [params, setParams] = useSearchParams();
  const param = params.get(MONTH_PARAM) ?? "";
  const month = MONTH_RE.test(param) ? param : today.slice(0, 7);
  const setMonth = (m: string) => setParams({ [MONTH_PARAM]: m }, { replace: true });
  const [selected, setSelected] = useState<string | null>(today);
  const grid = useMemo(() => monthGrid(month), [month]);
  const from = `${month}-01`;
  const to = addDays(addMonths(month, 1) + "-01", -1);
  const { data, error, loading, reload } = useLoader(() => fetchCalendar(client, from, to), [client, from, to]);
  const days = data ? byDay(data, from, to, "each") : new Map<string, DayEntries>();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Poprzedni miesiąc" className="rounded-lg px-3 py-1 hover:bg-white" onClick={() => setMonth(addMonths(month, -1))}>
          ‹
        </button>
        <h2 className="font-display text-2xl font-bold capitalize text-ink">{monthTitle(month)}</h2>
        <button type="button" aria-label="Następny miesiąc" className="rounded-lg px-3 py-1 hover:bg-white" onClick={() => setMonth(addMonths(month, 1))}>
          ›
        </button>
      </div>
      {error && <LoadError message={error} onRetry={reload} />}
      <table className="w-full table-fixed rounded-2xl bg-white text-center shadow-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            {["pn", "wt", "śr", "czw", "pt", "sob", "nd"].map((d) => (
              <th key={d} className="py-2 font-medium">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((week, i) => (
            <tr key={i}>
              {week.map((day, j) => {
                if (!day) return <td key={j} />;
                const entries = days.get(day);
                const closed = (entries?.closures.length ?? 0) > 0;
                return (
                  <td key={j} className="p-0.5">
                    <button
                      type="button"
                      aria-label={`${longDayLabel(day)}${entries ? `, ${entries.events.length + entries.closures.length} wpisy` : ""}`}
                      aria-pressed={selected === day}
                      onClick={() => setSelected(day)}
                      className={`flex h-11 w-full flex-col items-center justify-center rounded-lg text-sm ${
                        selected === day ? "bg-brand-700 text-white" : closed ? "bg-amber-100" : "hover:bg-brand-50"
                      } ${day === today && selected !== day ? "font-bold text-brand-700" : ""}`}
                    >
                      {Number(day.slice(8))}
                      {entries && entries.events.length > 0 && (
                        <span aria-hidden="true" className={`mt-0.5 h-1.5 w-1.5 rounded-full ${selected === day ? "bg-white" : "bg-brand-600"}`} />
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {loading && !data && <Loading />}
      {selected && data && (
        <section aria-label={`Wybrany dzień ${longDayLabel(selected)}`} className="space-y-2">
          <h2 className="font-display text-2xl font-bold text-ink">{longDayLabel(selected)}</h2>
          {days.get(selected) ? (
            <DayItems entries={days.get(selected)!} groups={data.groups} />
          ) : (
            <p className="rounded-2xl bg-white p-4 text-slate-500 shadow-sm">Brak wpisów tego dnia</p>
          )}
        </section>
      )}
    </div>
  );
}

export function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.has(MONTH_PARAM) ? "month" : "list";
  const today = warsawDay(new Date());
  const setView = (v: View) => setParams(v === "month" ? { [MONTH_PARAM]: today.slice(0, 7) } : {}, { replace: true });
  const tab = (v: View, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === v}
      onClick={() => setView(v)}
      className={`flex-1 rounded-lg py-2 text-sm font-medium ${view === v ? "bg-white text-brand-700 shadow-sm" : "text-slate-600"}`}
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-4">
      <h1 className="font-display text-4xl font-bold text-ink">Kalendarz</h1>
      <div role="tablist" className="flex gap-1 rounded-xl bg-brand-100 p-1">
        {tab("list", "Lista")}
        {tab("month", "Miesiąc")}
      </div>
      {view === "list" ? <ListView today={today} /> : <MonthView today={today} />}
    </div>
  );
}
