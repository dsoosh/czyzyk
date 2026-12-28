# Design

## Context

Zakresy okazji są w `apps/pwa/src/lib/bird.ts`; zmienia się jeden z nich.

## Goals / Non-Goals

**Goals:** czyżyk bez przebrania od 27 grudnia.

**Non-Goals:** ustawianie dat w panelu admina.

## Decisions

- **Ostatni dzień to 26 grudnia, drugi dzień świąt.** Alternatywa: 24 grudnia – czapka znikałaby w same święta.

## Risks / Trade-offs

- [Aplikacja w pamięci podręcznej ma stary zakres] → nowa wersja wczytuje się przy pierwszym otwarciu po wdrożeniu.
