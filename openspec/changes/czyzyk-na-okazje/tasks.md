# Tasks

## 1. Grafiki

- [ ] 1.1 Skrypt `generate.mjs` zapisuje `mark-`, `logo-` i `start-` (bez prostszej wersji `ladowanie-`), jako grafiki w `apps/pwa/public/bird` pod angielskimi nazwami, kopie z `docs/logo/okazje` usunięte; weryfikacja: ponowne uruchomienie skryptu nie zmienia plików (`git status`)
- [ ] 1.2 `icon.svg` i ikony PNG przywrócone do wersji bez czapki; weryfikacja: `icon.svg` identyczny z `docs/logo/czyzyk-icon.svg`, podgląd PNG

## 2. PWA

- [ ] 2.1 `birdFor(day)` w `lib/bird.ts` z kalendarzem okazji; weryfikacja: testy jednostkowe dni granicznych (5, 6, 30, 31 grudnia, 1, 2, 5, 6, 7 stycznia) i północy w Polsce
- [ ] 2.2 `Logo` i `LoginPage` pokazują wersję na dziś, stare `mark.svg` i `logo.svg` usunięte; weryfikacja: testy komponentów ze sztuczną datą
- [ ] 2.3 Ekran startowy z lądującym czyżykiem i napisem „Wczytywanie…”, nieruchome logo przy ograniczeniu ruchu; weryfikacja: test komponentu, zrzut z ograniczeniem ruchu
- [ ] 2.4 Czekanie na koniec lądowania tylko przy pierwszym uruchomieniu dnia; weryfikacja: testy ze sztucznym zegarem (pierwsze, kolejne, brak `localStorage`, ograniczenie ruchu)
- [ ] 2.5 Grafiki w `includeAssets`; weryfikacja: po `npm run build -w @czyzyk/pwa` są na liście precache w `dist/sw.js`

## 3. Sprawdzenie całości

- [ ] 3.1 `npm run spec:validate`, `npm run typecheck`, `npm run test:unit`
- [ ] 3.2 Zrzuty logowania i ładowania w przeglądarce dla 24 i 31 grudnia oraz 1, 3 i 6 stycznia
