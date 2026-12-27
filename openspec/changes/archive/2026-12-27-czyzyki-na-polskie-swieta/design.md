# Design

## Context

Kalendarz okazji w `lib/bird.ts` zna tylko stałe dni `MM-DD`. Grafiki tworzy `docs/logo/okazje/generate.mjs`.

## Goals / Non-Goals

**Goals:** nowe okazje w tym samym miejscu co dotychczasowe; święta ruchome bez corocznej aktualizacji.

**Non-Goals:** konfiguracja okazji w bazie lub panelu admina.

## Decisions

- **Wielkanoc wyliczana algorytmem gregoriańskim, inne dni jako odstęp od niej** (tłusty czwartek −52, sobota −1, poniedziałek +1). Alternatywa: tabela dat na kolejne lata – po jej końcu święta po cichu by zniknęły.
- **Najpierw stałe okazje, potem ruchome.** Zakresy się nie nakładają: tłusty czwartek wypada 29 stycznia – 4 marca, a Wielka Sobota – Poniedziałek Wielkanocny 21 marca – 26 kwietnia.
- **Jedna wersja `family` na cztery święta rodzinne i jedna `poland` na święta państwowe.** Alternatywa: osobna grafika na każdy dzień – więcej plików bez wyraźnej korzyści.
- **Święta państwowe bez nakrycia głowy**, żeby grafika była odświętna.

## Risks / Trade-offs

- [Pamięć podręczna PWA rośnie o ok. 530 KB przed kompresją] → pobierane raz, w tle.
