# Worker

Przetwarzanie w tle (pg-boss na Postgresie Supabase). Na etapie 2: ekstrakcja elementów z wiadomości grup przez Claude.

## Jak działa ekstrakcja

1. Każda nowa nieprzetworzona wiadomość (powiadomienie z telefonu, import eksportu) wywołuje w bazie `pg_notify('message_ingested', group_id)` (migracja `0009`, bez treści). Worker słucha tego kanału na osobnym połączeniu i kolejkuje `extract-group` dla grupy z opóźnieniem `EXTRACTION_DELAY_SECONDS` – wiadomości z tego czasu trafiają do jednej ekstrakcji.
2. Kolejka `extract-group` ma politykę `stately` (`singletonKey` = grupa, plus blokada doradcza): najwyżej jedno zadanie oczekujące i jedno trwające na grupę. Wiadomość przyjęta w trakcie ekstrakcji uruchamia kolejną zaraz po bieżącej. Zabezpieczenie: co minutę `extraction-scan` kolejkuje grupy z wiadomościami starszymi niż `EXTRACTION_DELAY_SECONDS` (np. po restarcie, gdy powiadomienie przepadło).
3. Prompt dostaje nowe wiadomości, `EXTRACTION_CONTEXT_MESSAGES` wcześniejszych wiadomości i aktualne elementy z aliasami (`W1…`, `E1…`). Treść wiadomości jest oznaczona jako niezaufane dane.
4. Model odpowiada wywołaniem narzędzia `zapisz_operacje` (create / update / cancel). Odpowiedź jest walidowana schematem zod z `@czyzyk/shared`; operacje z nieznanymi aliasami lub niepoprawnymi danymi są odrzucane i trafiają do `sync_log`.
5. Operacje zapisywane są w jednej transakcji; pewność poniżej `EXTRACTION_CONFIDENCE_THRESHOLD` daje status `needs_review`. Wiadomości dostają `processed_at`.
6. Błąd modelu (np. 529) – SDK ponawia kilka razy, potem zadanie wraca do kolejki z rosnącym odstępem; wiadomości zostają nieprzetworzone.

Logi i `sync_log` zawierają tylko identyfikatory, liczby i kody błędów – nigdy treści wiadomości.

## Powiadomienia push

Worker wysyła też Web Push (dawniej osobna usługa `cron`; kod w `src/push/`): co 5 minut sprawdza, komu wysłać wieczorny skrót („Jutro: …”), a po ekstrakcji obsługuje zadania `push-alert` (dzień wolny, płatność, sprawa – każdy alert raz). W tym samym pięciominutowym sprawdzeniu admin dostaje powiadomienia o prośbach o dostęp, nowych elementach w kolejce przeglądu (jedno zbiorcze na sprawdzenie) i o telefonie-źródle, który nie łączy się dłużej niż `DEVICE_SILENT_HOURS` (`src/push/admin.ts`; każdy rodzaj można wyłączyć w ustawieniach). Kolejka alertów budzi się przez LISTEN/NOTIFY pg-boss, więc alert idzie od razu. Bez `VAPID_*` worker działa, a push jest wyłączony. Klucze: `npm run vapid:generate -w @czyzyk/worker`.

Odpytywanie kolejek (`src/polling.ts`): ekstrakcja co 10 s, pozostałe co 30 s – każde zapytanie to ruch do Supabase liczony przez Railway.

## Zmienne środowiskowe

Wszystkie w [`.env.example`](.env.example). Wymagane: `DATABASE_URL`, `ANTHROPIC_API_KEY`, `EXTRACTION_MODEL`.

| Zmienna | Domyślnie | Znaczenie |
| --- | --- | --- |
| `EXTRACTION_MODEL` | – (wymagana) | model Claude do ekstrakcji; nazwy modeli tylko w konfiguracji |
| `EXTRACTION_DELAY_SECONDS` | 15 | opóźnienie ekstrakcji po nowej wiadomości (zbiera serię) |
| `EXTRACTION_CONFIDENCE_THRESHOLD` | 0.7 | próg pewności, poniżej – `needs_review` |
| `EXTRACTION_CONTEXT_MESSAGES` | 50 | liczba wcześniejszych wiadomości w prompcie |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | – | Web Push; bez nich powiadomienia są wyłączone |
| `DIGEST_WINDOW_MINUTES` | 120 | jak długo po wybranej godzinie można jeszcze wysłać zaległy skrót |
| `DEVICE_SILENT_HOURS` | 12 | po ilu godzinach bez kontaktu telefonu-źródła admin dostaje powiadomienie (7–168; telefon łączy się najrzadziej co 6 godz.) |

## Ewaluacja promptu

Przy każdej zmianie promptu lub modelu. Zestaw 35 wymyślonych przypadków: [`eval/cases.json`](eval/cases.json); własny zestaw z prawdziwych (pseudonimizowanych) wiadomości buduje `eval:export`. Każdy przypadek uruchamiany jest kilka razy, raport podaje odsetek zaliczeń z przedziałami ufności; opcjonalnie sędzia LLM ocenia jakość. Szczegóły, pojęcia i ćwiczenia: [`eval/README.md`](eval/README.md).

```bash
ANTHROPIC_API_KEY=… EXTRACTION_MODEL=claude-haiku-5-5 npm run eval:extraction -w @czyzyk/worker -- --runs 5
npm run eval:extraction -w @czyzyk/worker -- --only bal-przebrania   # jeden przypadek
DATABASE_URL=… npm run eval:export -w @czyzyk/worker -- --since 2026-09-01   # kandydaci z bazy → eval/local/
npm run eval:report -w @czyzyk/worker -- eval/results/<plik>.jsonl --baseline eval/results/<wcześniejszy>.jsonl
```

### Testy w panelu admina

To samo bez terminala: w historii czatu admin klika **Do testów** przy wiadomości, worker (kolejka `eval-scan`, co minutę) buduje z niej szkic przypadku – oczekiwane operacje biorą się z tego, co system faktycznie zapisał. W **Admin → Testy** admin poprawia przypadek (JSON), zatwierdza go jako wzorzec i uruchamia N przebiegów; raport (odsetek zaliczeń z przedziałem, przypadki niestabilne, duplikaty, porównanie z poprzednim uruchomieniem) pojawia się po zakończeniu. Uruchomienie używa produkcyjnego promptu z zakładki **LLM** i modelu `EXTRACTION_MODEL`; limit 300 wywołań modelu na uruchomienie, jedno naraz. Sędzia działa, gdy ustawiono `JUDGE_MODEL` (tylko Anthropic) – najlepiej inny, mocniejszy model niż ekstrakcja.

W CI ewaluacja nie uruchamia się automatycznie (zużywa płatne API).
