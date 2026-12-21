# Proposal

## Why

Zestaw ewaluacyjny ekstrakcji (`services/worker/eval/`) ma 35 wymyślonych wiadomości, każdą uruchamia raz i ocenia tylko zdał/nie zdał. To za mało, żeby ufać zmianom promptu lub modelu:

- przypadki nie pochodzą z prawdziwych grup, więc nie widać, jak model radzi sobie z rzeczywistymi rozmowami (skróty, odpowiedzi rodziców, poprawki, emotki);
- model nie jest deterministyczny: jeden przebieg może dać „✓” albo „✗” dla tego samego promptu, a różnica 2 przypadków między wersjami promptu może być szumem;
- sprawdzane są tylko daty, kwoty i podciągi tekstu; nie wiadomo, czy tytuł jest zwięzły, czy model niczego nie zmyślił i czy pominął ważne szczegóły.

Użytkownik chce na tym poćwiczyć budowanie zestawów testowych, obsługę niedeterministycznych wyników i ocenę jakości odpowiedzi.

Zmiana na prośbę użytkownika. **Gotowe, gdy:** z bazy wiadomości powstaje lokalny zestaw kandydatów do oznaczenia, ewaluacja uruchamia każdy przypadek wiele razy i raportuje odsetek zaliczeń z przedziałem ufności, a opcjonalny sędzia LLM ocenia jakość według rubryki i daje się skalibrować względem ocen człowieka.

## What Changes

- **Eksport kandydatów z bazy** (`npm run eval:export`): wiadomości z wybranego okresu, warstwowo losowane (wg typu elementów, które z nich powstały, oraz wiadomości bez elementów), z kontekstem rozmowy i elementami istniejącymi przed wiadomością. Oczekiwany wynik jest szkicem z obecnych elementów (`review: "draft"`) do poprawienia przez człowieka. Pseudonimizacja autorów, imion dzieci, numerów telefonów, e-maili i numerów kont. Plik trafia do katalogu `eval/local/`, który nie jest w repozytorium. Etykiety i stan elementów sprzed wiadomości pochodzą z historii zmian (`item_changes`). Eksport działa w transakcji tylko do odczytu.
- **Wielokrotne przebiegi** (`--runs N`): każdy przypadek N razy; surowe odpowiedzi w pliku JSONL (`eval/results/`, poza repozytorium), raport liczony z pliku, bez ponownego wołania modelu.
- **Statystyka**: odsetek zaliczeń na przypadek z przedziałem Wilsona, podział na stabilne / niestabilne / stale błędne, pass@k i pass^k, stabilność odpowiedzi między przebiegami, przedział bootstrap dla całości, porównanie z poprzednim wynikiem (`--baseline`) z różnicą i jej przedziałem.
- **Sędzia LLM** (`--judge`): rubryka czterech kryteriów (wierność, kompletność, zwięzłość, trafność typu i adresatów) w skali 0–2, z uzasadnieniem przed oceną; model sędziego z `JUDGE_MODEL`; treść wiadomości dla sędziego też jest niezaufana; opcjonalnie kilka głosów i mediana.
- **Kalibracja sędziego** (`npm run eval:calibrate`): szablon do ręcznej oceny próbki (bez ocen sędziego, żeby nie sugerować), potem zgodność sędziego z człowiekiem (zgodność dokładna, kappa Cohena ważona kwadratowo, macierz pomyłek).
- **Duplikaty**: pewne utworzenie elementu, który już istnieje (np. wydarzenie tego samego dnia), jest osobnym błędem przypadku – miara zgłoszonego problemu duplikowania wydarzeń.
- Naprawa `eval/run.ts` po zmianie kształtu partii (rodziny zamiast listy dzieci) i sprawdzanie typów katalogu `eval/`.
- README ewaluacji: jak budować zestaw, czytać wyniki i ćwiczenia.

**Poza zakresem:** uruchamianie ewaluacji w CI (płatne API), ewaluacja triażu, dokumentów i asystenta, zapisywanie prawdziwych wiadomości w repozytorium, zmiany w działaniu ekstrakcji w produkcji.

## Capabilities

### New Capabilities

- `extraction-eval`: zestaw z prawdziwych wiadomości, wielokrotne przebiegi ze statystyką, sędzia LLM i jego kalibracja.

### Modified Capabilities

(brak)

## Impact

- Worker: `eval/` (nowe moduły i testy), `package.json` (skrypty), `tsconfig` dla `eval/`.
- `.gitignore`: `services/worker/eval/local/`, `services/worker/eval/results/`.
- Zmienne: `JUDGE_MODEL` (tylko dla ewaluacji), `DATABASE_URL` dla eksportu.
