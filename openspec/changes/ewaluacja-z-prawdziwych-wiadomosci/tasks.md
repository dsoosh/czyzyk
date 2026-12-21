# Tasks

## 1. Podstawy

- [x] 1.1 Naprawa `eval/run.ts` (rodziny w partii), `eval/tsconfig.json` i typecheck `eval/` w skrypcie workera, `.gitignore` dla `eval/local/` i `eval/results/`; weryfikacja: `npm run typecheck`
- [x] 1.2 `eval/stats.ts`: Wilson, bootstrap z ziarnem, pass@k/pass^k, Jaccard, kappa ważona; weryfikacja: `stats.test.ts` (wartości policzone ręcznie)

## 2. Zestaw z bazy

- [x] 2.1 `eval/pseudonymize.ts`: autorzy wg ról, imiona dzieci z prostą odmianą, telefony, e-maile, konta, linki; weryfikacja: `pseudonymize.test.ts`
- [x] 2.2 `eval/sample.ts`: warstwy, losowanie z ziarnem, budowa przypadku i szkicu oczekiwanego wyniku z wierszy; weryfikacja: `sample.test.ts` (powtarzalność, limit warstwy, create/update/cancel)
- [x] 2.3 `eval/exportRows.ts` + `eval/export.ts` (`npm run eval:export`): zapytania w transakcji tylko do odczytu; weryfikacja: `export.db.test.ts` na lokalnej bazie (przypadki, pseudonimy, transakcja read only)

## 3. Przebiegi i raport

- [x] 3.1 Runner z `--runs`, `--concurrency`, `--cases`, `--include-drafts`, zapis JSONL; weryfikacja: `runner.test.ts` z atrapą modelu
- [x] 3.2 `eval/report.ts` (`npm run eval:report`): raport z pliku, porównanie z `--baseline`; weryfikacja: `report.test.ts`
- [x] 3.3 Duplikat istniejącego elementu jako błąd przypadku (`score.ts`); weryfikacja: `score.test.ts`

## 4. Sędzia

- [x] 4.1 `eval/judge.ts`: rubryka, prompt z niezaufanymi danymi, narzędzie i walidacja, głosy i mediana; weryfikacja: `judge.test.ts` z atrapą klienta (ucieczka tagów, odrzucenie złej odpowiedzi, mediana)
- [x] 4.2 `eval/calibration.ts` + `eval/calibrate.ts` (`npm run eval:calibrate`): szablon bez ocen sędziego, zgodność, kappa, macierz; weryfikacja: `calibration.test.ts`

## 5. Dokumentacja i sprawdzenie

- [x] 5.1 `eval/README.md` (proces, pojęcia, ćwiczenia), odnośnik w README workera, `JUDGE_MODEL` w `.env.example`; weryfikacja: przegląd
- [x] 5.2 `npm run spec:validate`, typecheck, testy unit i db
- [ ] 5.3 Eksport z produkcyjnej bazy i przebieg na prawdziwym modelu; weryfikacja: użytkownik (wymaga `DATABASE_URL` i klucza Anthropic)
