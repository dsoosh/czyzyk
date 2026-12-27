# Tasks

## 1. Grafiki

- [x] 1.1 Skrypt `generate.mjs` zapisuje `mark-`, `logo-` i `start-` (bez prostszej wersji `ladowanie-`), jako grafiki w `apps/pwa/public/bird` pod angielskimi nazwami, kopie z `docs/logo/okazje` usunięte; weryfikacja: ponowne uruchomienie skryptu nie zmienia plików (`git status`)
- [x] 1.2 `icon.svg` i ikony PNG przywrócone do wersji bez czapki; weryfikacja: `icon.svg` identyczny z `docs/logo/czyzyk-icon.svg`, podgląd PNG

## 2. PWA

- [x] 2.1 `birdFor(day)` w `lib/bird.ts` z kalendarzem okazji; weryfikacja: testy jednostkowe dni granicznych (5, 6, 30, 31 grudnia, 1, 2, 5, 6, 7 stycznia) i północy w Polsce
- [x] 2.2 `Logo` i `LoginPage` pokazują wersję na dziś, stare `mark.svg` i `logo.svg` usunięte; weryfikacja: testy komponentów ze sztuczną datą
- [x] 2.3 Ekran startowy z lądującym czyżykiem i napisem „Wczytywanie…”, nieruchome logo przy ograniczeniu ruchu; weryfikacja: test komponentu, zrzut z ograniczeniem ruchu
- [x] 2.4 Czekanie na koniec lądowania tylko przy pierwszym uruchomieniu dnia; weryfikacja: testy ze sztucznym zegarem (pierwsze, kolejne, brak `localStorage`, ograniczenie ruchu)
- [x] 2.5 Grafiki w `includeAssets`; weryfikacja: po `npm run build -w @czyzyk/pwa` są na liście precache w `dist/sw.js`

## 3. Ruch na wszystkich logotypach

- [x] 3.1 Skrypt zapisuje ruchome `mark-moving-*`, płatki śniegu są większe; weryfikacja: ponowne uruchomienie nie zmienia plików, zrzuty wszystkich wersji
- [x] 3.2 `Logo` pokazuje ruchomy znak, a przy ograniczeniu ruchu nieruchomy; weryfikacja: testy komponentów
- [x] 3.3 Ekran startowy i logowanie w jednym komponencie, czyżyk ląduje na logowaniu przy każdym otwarciu bez blokowania przycisku; weryfikacja: test komponentu, zrzuty w przeglądarce
- [x] 3.4 Osobny klucz lądowania dla zainstalowanej aplikacji; weryfikacja: test jednostkowy
- [x] 3.5 Nowa wersja wczytuje się przy pierwszym otwarciu po wdrożeniu; weryfikacja: testy jednostkowe i podmiana wersji w Chromium

## 4. Sprawdzenie całości

- [x] 4.1 `npm run spec:validate`, `npm run typecheck`, `npm run test:unit`
- [x] 4.2 Zrzuty logowania i ładowania w przeglądarce dla 24 i 31 grudnia oraz 1, 3 i 6 stycznia
