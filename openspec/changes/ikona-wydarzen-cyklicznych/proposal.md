# Proposal

## Why

Wydarzenie cykliczne ma przy sobie opis powtarzania („co wt, pt”), ale w gęstej liście kalendarza i ekranu „Dziś” ginie wśród godziny, miejsca i grup. Rodzina chce na pierwszy rzut oka odróżnić stałe zajęcia od jednorazowych wydarzeń.

## What Changes

- PWA: ikona 🔁 przy tytule wydarzenia cyklicznego w kalendarzu (lista, wybrany dzień miesiąca, stałe zajęcia), na ekranie „Dziś” i w szczegółach wydarzenia. Ikona ma etykietę dla czytników ekranu i podpowiedź z opisem powtarzania.
- Opis powtarzania przy wydarzeniu zostaje bez zmian.

## Capabilities

### New Capabilities

### Modified Capabilities

- `recurring-events`: ikona wydarzenia cyklicznego przy tytule.

## Impact

- `apps/pwa`: nowy komponent `RepeatIcon`, strony kalendarza, „Dziś” i wydarzenia. Bez zmian w bazie, workerze i API.
