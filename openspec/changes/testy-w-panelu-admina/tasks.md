# Tasks

## 1. Rdzeń

- [ ] 1.1 Przeniesienie `score`, `stats`, `runner`, `report`, `judge`, `sample`, `pseudonymize`, `exportRows` do `services/worker/src/eval/`; `caseForMessage`; szablon promptu i opis przedszkola w `batchFor`; weryfikacja: testy eval, `npm run typecheck`

## 2. Baza

- [ ] 2.1 `0044_eval.sql`: tabele z RLS, RPC admina z walidacją, limitem i jednym uruchomieniem naraz; weryfikacja: `supabase/tests/eval.test.ts` (admin, rodzina, anon, limit, kształt przypadku)

## 3. Worker

- [ ] 3.1 `src/eval/jobs.ts`: budowa szkiców, wykonywanie uruchomień, raport, porównanie z poprzednim, przerwane uruchomienia, retencja; kolejka `eval-scan`; `JUDGE_MODEL` w konfiguracji; weryfikacja: `src/eval/jobs.db.test.ts` z atrapą modelu

## 4. PWA

- [ ] 4.1 „Do testów” w historii grupy; weryfikacja: test komponentu
- [ ] 4.2 Zakładka „Testy”: przypadki, edycja z walidacją, uruchomienie, lista uruchomień, raport; weryfikacja: `Tests.test.tsx`

## 5. Dokumentacja i sprawdzenie

- [ ] 5.1 README workera i `eval/README.md`, `.env.example`; weryfikacja: przegląd
- [ ] 5.2 `npm run spec:validate`, typecheck, testy unit, db i PWA, `npm run check:secrets`
- [ ] 5.3 Migracja na produkcji, `JUDGE_MODEL` na Railway (opcjonalnie), pierwsze uruchomienie z panelu; weryfikacja: użytkownik
