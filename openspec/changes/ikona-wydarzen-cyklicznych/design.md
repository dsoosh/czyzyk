# Design

## Context

Opis powtarzania liczy `repeatLabel` w `lib/recurrence.ts`; wydarzenia są wyświetlane w `CalendarPage` (`DayItems`, `RoutineClasses`), `TodayPage` (`EventRow`) i `EventPage`.

## Goals / Non-Goals

**Goals:** jedno, rozpoznawalne oznaczenie przy tytule w każdym miejscu z listą wydarzeń.

**Non-Goals:** zmiana kropki w siatce miesiąca (komórka jest za mała na drugi znak), grupowanie wystąpień.

## Decisions

- Emoji 🔁 jak 📍 przy miejscu – spójne z resztą interfejsu, bez nowej biblioteki ikon.
- `role="img"` z `aria-label="wydarzenie cykliczne"` i `title` z opisem powtarzania; komponent nic nie renderuje dla wydarzenia jednorazowego, więc strony wstawiają go bez warunku.

## Risks / Trade-offs

- Emoji wygląda nieco inaczej na Androidzie i iOS – akceptowalne, tak samo jak 📍.
