# Proposal

## Why

Czyżyk przebiera się dziś tylko od Mikołajek do Trzech Króli. Darek chce, żeby świętował z rodzinami także Wielkanoc, Dzień Dziecka i inne większe święta w Polsce.

Zmiana należy do etapu 6 (szlify). Gotowe, gdy aplikacja sama pokazuje właściwego czyżyka w każdym z tych dni, co roku, bez zmian w kodzie.

## What Changes

- Siedem nowych wersji czyżyka, zaakceptowanych przez Darka na podglądzie:
  - 21–22 stycznia, 26 maja i 23 czerwca (Dzień Babci, Dziadka, Matki i Ojca): tulipany i serca,
  - tłusty czwartek: czapka cukiernika i pączki,
  - Wielka Sobota i Niedziela Wielkanocna: królicze uszy i koszyczek z pisankami,
  - Poniedziałek Wielkanocny: kapelusz od deszczu, wiadro i krople wody,
  - 2–3 maja i 11 listopada: flaga i kotylion,
  - 1 czerwca: czapka ze śmigiełkiem i balony,
  - 20 września (Dzień Przedszkolaka): papierowa czapka, kredki i słońce.
- Data Wielkanocy i zależnych od niej dni jest wyliczana dla każdego roku.

Poza zakresem: przebrania w dni poważne lub ściśle religijne (Wielki Piątek, Boże Ciało, 15 sierpnia, Wszystkich Świętych, Zaduszki), ikona aplikacji, ustawienie wyłączające przebrania.

## Capabilities

### New Capabilities

### Modified Capabilities

- `seasonal-mascot`: więcej okazji w kalendarzu czyżyka, w tym ruchome.

## Impact

- `apps/pwa`: `lib/bird.ts` i grafiki w `public/bird`.
- `docs/logo/okazje/generate.mjs`: rysunki nowych okazji.
- Bez zmian w bazie, API, workerze i aplikacji Android.
