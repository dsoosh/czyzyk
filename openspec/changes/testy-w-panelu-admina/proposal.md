# Proposal

## Why

Ewaluacja ekstrakcji (`ewaluacja-z-prawdziwych-wiadomosci`) działa tylko z wiersza poleceń, z kluczem API i dostępem do bazy na komputerze programisty. Admin, który w czacie widzi źle przeanalizowaną wiadomość (np. zdublowane wydarzenie), nie ma jak zamienić jej w test ani sprawdzić, czy zmiana promptu w zakładce „Prompty” pomogła. Użytkownik chce uruchamiać ewaluację z panelu admina, a przypadki zbierać prosto z czatu.

Zmiana na prośbę użytkownika. **Gotowe, gdy:** admin dodaje wiadomość z historii grupy do testów jednym przyciskiem, poprawia i zatwierdza przypadek w zakładce „Testy”, uruchamia ewaluację z wybraną liczbą przebiegów i widzi raport z przedziałami ufności, duplikatami i porównaniem z poprzednim uruchomieniem.

## What Changes

- **Baza (`0044_eval.sql`):**
  - `eval_cases` – przypadki testowe (dane przypadku w formacie z `eval/cases.json`, status szkic/zatwierdzony, wiadomość źródłowa);
  - `eval_runs` – uruchomienia (status, liczba przebiegów, model, skrót promptu, raport);
  - `eval_results` – odpowiedzi modelu z każdego przebiegu;
  - odczyt tylko dla admina (RLS), zapis wyłącznie przez RPC admina i worker;
  - RPC: `admin_add_eval_case` (z wiadomości), `admin_save_eval_case`, `admin_delete_eval_case`, `admin_start_eval_run`.
- **Worker:**
  - co minutę buduje szkice przypadków dodanych z czatu (historia zmian elementów i stan elementów sprzed wiadomości, jak w eksporcie);
  - wykonuje uruchomienia z kolejki po jednym naraz, na prompcie z zakładki „Prompty”, opisie przedszkola i modelu analizy z konfiguracji; zapisuje odpowiedzi i raport;
  - sędzia LLM, gdy jest ustawiony `JUDGE_MODEL`.
- **Rdzeń ewaluacji** (`score`, `stats`, `runner`, `report`, `judge`, `sample`) przechodzi do `services/worker/src/eval/`, a skrypty z `eval/` z niego korzystają.
- **PWA:**
  - w historii grupy (admin): „Do testów” przy wiadomości;
  - nowa zakładka „Testy”: lista przypadków z ostatnim wynikiem, edycja przypadku (oczekiwane operacje w JSON z walidacją, tolerancje, zatwierdzenie, usunięcie), uruchomienie (liczba przebiegów, szkice, sędzia), lista uruchomień i raport.

**Poza zakresem:** ponowna analiza wielu wiadomości naraz (użytkownik zrezygnował), test promptu przed zapisaniem go w „Promptach”, automatyczne uruchamianie po zmianie promptu, pseudonimizacja przypadków w bazie (te same dane i ten sam krąg odbiorców co dziennik wywołań LLM), import przypadków z plików.

## Capabilities

### New Capabilities

(brak)

### Modified Capabilities

- `extraction-eval`: przypadki w bazie, dodawanie z czatu, uruchamianie i raport w panelu admina.

## Impact

- Baza: `0044_eval.sql`, testy w `supabase/tests/`.
- Worker: `src/eval/` (przeniesione moduły), `src/eval/jobs.ts`, rejestracja w `worker.ts`, `JUDGE_MODEL` w konfiguracji.
- PWA: `pages/admin/TestsPage.tsx`, `pages/admin/EvalRunPage.tsx`, `lib/evals.ts`, przycisk w `GroupHistoryPage.tsx`, trasa i zakładka.
- Railway: opcjonalny `JUDGE_MODEL` w workerze.
