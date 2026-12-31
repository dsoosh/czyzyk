# Tasks

## 1. Baza

- [x] 1.1 Migracja: `events.merged_into`, dziennik porządków z RLS tylko dla admina; weryfikacja: test bazodanowy, w tym osoba spoza rodziny
- [x] 1.2 Funkcje scalania, decyzji w przeglądzie i cofania z granicami i limitem; weryfikacja: test bazodanowy każdego scenariusza `event-cleanup`
- [x] 1.3 Odcięcie tokenów z `client_id` od tabel i RPC; weryfikacja: test bazodanowy obejmujący wszystkie funkcje dostępne dla `authenticated` oraz zwykłą sesję
- [x] 1.4 Scalanie takich samych zajęć cyklicznych; weryfikacja: test bazodanowy scalenia, cofnięcia i odmów

## 2. API

- [x] 2.1 Weryfikacja tokenu MCP, metadane logowania i odmowa tokenów OAuth w pozostałych adresach; weryfikacja: testy scenariuszy `mcp-access`
- [x] 2.2 Narzędzia MCP do odczytu i zapisu; weryfikacja: test klientem MCP na testowej bazie
- [x] 2.3 Logi bez treści; weryfikacja: test przechwytujący logi
- [x] 2.4 Zajęcia cykliczne na liście wydarzeń i duplikatów; weryfikacja: testy jednostkowe i test narzędzia na testowej bazie

## 3. PWA

- [x] 3.1 Strona zgody z zatwierdzeniem i odmową; weryfikacja: test komponentu
- [x] 3.2 „Połączone z…” na stronie wydarzenia i lista porządków z „Cofnij”; weryfikacja: testy komponentów i zrzut w szerokości telefonu

## 4. Uruchomienie

- [x] 4.1 Zmienne w `.railway/railway.ts` i instrukcja w `docs/wdrozenie.md`; weryfikacja: `npm run typecheck`, przejście instrukcji
- [ ] 4.2 `npm run spec:validate`, typecheck i testy; weryfikacja: zielone CI
- [ ] 4.3 Połączenie konektora i przebieg tylko do odczytu na prawdziwych danych; weryfikacja: użytkownik potwierdza wskazane duplikaty
- [ ] 4.4 Zadanie cykliczne w Claude; weryfikacja: pierwszy zaplanowany przebieg i cofnięcie jednego scalenia
