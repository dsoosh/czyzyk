# Design

## Context

Ewaluacja z wiersza poleceń (zmiana `ewaluacja-z-prawdziwych-wiadomosci`) ma gotowe: budowę przypadku z wierszy bazy (`sample.ts`), uruchamianie N przebiegów (`runner.ts`), punktację z wykrywaniem duplikatów (`score.ts`), raport ze statystyką (`report.ts`) i sędziego (`judge.ts`). PWA zapisuje dane przez wąskie RPC admina; wszystko, co woła model, robi worker (pg-boss, cykliczne skany).

## Goals / Non-Goals

**Goals:** zbieranie przypadków z czatu bez kopiowania JSON-a; uruchomienie bez terminala; ten sam prompt i model co w produkcji; kontrola kosztów.

**Non-Goals:** porównywanie dwóch promptów w jednym uruchomieniu, harmonogram uruchomień, eksport przypadków do plików.

## Decisions

### 1. Przypadki w bazie, a nie w pliku
`eval_cases.data` przechowuje przypadek w tym samym formacie co `eval/cases.json` (bez `id`), więc rdzeń ewaluacji działa bez zmian. Zapis tylko przez RPC, które sprawdzają podstawowy kształt (obiekt z niepustą listą `messages` i listą `expected`); pełną walidację robi PWA przed zapisem i worker przed uruchomieniem (zły przypadek = przebieg z błędem, nie awaria).
*Alternatywa:* przypadki w repozytorium – wymagałyby commita dla każdej wiadomości i wynosiłyby prawdziwe treści do repozytorium.

### 2. Szkic z czatu buduje worker, nie RPC
`admin_add_eval_case(message)` zapisuje tylko wiersz `status = 'building'` ze wskazaniem wiadomości. Worker w skanie co minutę wczytuje grupę wokół wiadomości (`loadExportRows`) i buduje przypadek tą samą funkcją co eksport (`caseForMessage`), bez pseudonimizacji. Gdy się nie uda (np. wiadomość usunięta), przypadek ma `status = 'failed'` z powodem.
*Alternatywa:* budowa w SQL – powielenie logiki odtwarzania stanu elementów z historii zmian w drugim języku.

### 3. Uruchomienia przez tabelę i skan, po jednym
`admin_start_eval_run(runs, include_drafts, judge)` wstawia `queued`, gdy nie ma innego `queued`/`running`, i sprawdza limit kosztu: przypadki × przebiegi ≤ 300. Worker co minutę (`eval-scan`) bierze najstarsze `queued` (`for update skip locked`), ustawia `running`, zapisuje każdą odpowiedź do `eval_results`, na końcu raport (`buildReport`) do `eval_runs.report` i `done`. Uruchomienie `running` dłużej niż 2 godziny (restart workera) dostaje `failed`.
*Alternatywa:* zadanie pg-boss wysyłane z RPC – RPC musiałoby pisać do wewnętrznych tabel pg-boss; opóźnienie do minuty jest tu bez znaczenia.

### 4. Ten sam prompt co w produkcji
Przebieg używa szablonu z `llm_prompts` i opisu przedszkola (jak `loadBatch`) oraz `EXTRACTION_MODEL` workera. Uruchomienie zapisuje model i skrót promptu systemowego, raport porównuje z poprzednim zakończonym uruchomieniem (`compareReports`) i ostrzega, gdy prompt albo model się różnią.
*Alternatywa:* domyślny prompt z kodu (jak CLI) – nie sprawdzałby zmian zrobionych w zakładce „Prompty”.

### 5. Sędzia opcjonalny
Sędzia działa tylko, gdy worker ma `JUDGE_MODEL`; bez niego uruchomienie z zaznaczonym sędzią kończy się raportem bez ocen i notatką.

### 6. Dostęp i prywatność
Tabele `eval_*` mają RLS z odczytem tylko dla admina (jak `llm_calls`), bez zapisu dla `authenticated`. Treści przypadków nie trafiają do logów; logi workera zawierają identyfikatory i liczby. Raport w `eval_runs.report` zawiera rozbieżności (z danymi operacji modelu), więc też jest tylko dla admina. Wyniki starsze niż 20 ostatnich uruchomień są usuwane.

## Risks / Trade-offs

- [Koszt] → limit 300 wywołań na uruchomienie, jedno uruchomienie naraz, liczba wywołań widoczna przed startem.
- [Szkic powiela błąd produkcji] → przypadki z czatu są szkicami i domyślnie nie wchodzą do uruchomienia.
- [Uruchomienie przerwane restartem] → status `failed` po 2 godzinach; zapisane odpowiedzi zostają.
