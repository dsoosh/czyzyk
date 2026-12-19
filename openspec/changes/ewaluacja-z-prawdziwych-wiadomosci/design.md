# Design

## Context

Ekstrakcja dostaje partię wiadomości (nowe + kontekst + istniejące elementy) i zwraca operacje przez narzędzie `zapisz_operacje`. Obecna ewaluacja buduje partię z ręcznie napisanych przypadków i porównuje operacje z oczekiwanymi (`score.ts`). Prawdziwe wiadomości i elementy są w Postgresie; elementy wskazują wiadomości źródłowe (`source_message_ids`).

## Goals / Non-Goals

**Goals:** zestaw z prawdziwych danych bez wynoszenia ich do repozytorium; liczby, którym można ufać mimo losowości modelu; ocena jakości tekstu, nie tylko pól.

**Non-Goals:** automatyczne etykiety „złote” (człowiek zawsze zatwierdza), ewaluacja w CI, inne wywołania modelu niż ekstrakcja.

## Decisions

### 1. Etykiety: szkic z historii zmian + przegląd człowieka
Oczekiwany wynik powstaje z historii zmian elementów (`item_changes`): każda zmiana zna swoje wiadomości źródłowe, operację (create/update/cancel) i dane (przy utworzeniu – całe dane, przy zmianie – pola „z → na”). Lista `source_message_ids` w samych elementach nie wystarcza: jest scalana bez zachowania kolejności, więc nie wiadomo, która wiadomość element utworzyła. Taki szkic dziedziczy błędy produkcji, dlatego ma `review: "draft"` i runner domyślnie pomija szkice (`--include-drafts`, żeby je uwzględnić).
*Alternatywa:* etykiety z dziennika wywołań (`llm_calls`) – wierniejsze promptowi z chwili wywołania, ale dziennik trzyma tylko 14 dni i odzwierciedla odpowiedź modelu, a nie stan po poprawkach rodziców i admina.

### 2. Warstwowe losowanie z ziarnem
Wiadomości dzielone są na warstwy: typ elementu (event, bring_item, payment, action_required, closure, fact), „kilka typów”, „odwołanie lub zmiana”, „bez elementów – pominięta przez triaż” i „bez elementów – po analizie”. Z każdej warstwy losowane jest do `--per-stratum` wiadomości generatorem z ziarnem (`--seed`), więc eksport jest powtarzalny.
*Alternatywa:* losowanie proste – zestaw byłby zdominowany przez rozmowy bez treści organizacyjnej, a rzadkie typy (dni wolne, odwołania) prawie by nie występowały.

### 3. Stan elementów sprzed wiadomości z historii zmian
Przypadek dostaje elementy grupy istniejące przed wiadomością, w stanie z tamtej chwili (dane z utworzenia + wcześniejsze zmiany; odwołane wcześniej są pomijane), nadal aktualne w dniu wiadomości, maks. 30 (elementy, których dotyczy wiadomość, zawsze). Elementy starsze niż historia zmian mają obecne dane – to przybliżenie opisane w README.
*Alternatywa:* obecny stan wszystkich elementów – prostsze, ale przypadek „przesunięto na 22.10” widziałby wydarzenie już z datą 22.10.

### 3a. Duplikaty jako osobny błąd
Pewne `create` powtarzające istniejący element (wydarzenie tego samego dnia, płatność o tej samej kwocie i terminie, dzień wolny od tego samego dnia, rzecz na ten sam dzień z tym samym pierwszym słowem) jest błędem przypadku nawet w ramach `maxExtra`. To heurystyka do mierzenia zgłoszonego problemu duplikowania wydarzeń.
*Alternatywa:* porównanie tytułów (podobieństwo tekstu) – więcej fałszywych alarmów przy dwóch różnych wydarzeniach tego samego dnia i zależność od sformułowań.

### 4. Pseudonimizacja deterministyczna, ale „best effort”
Autorzy → „Nauczycielka A”, „Rodzic B” (wg ról kontaktów), imiona i aliasy dzieci → stałe pseudonimy (także w formach odmienionych dla prostych końcówek), telefony, e-maile, numery kont i linki z parametrami → znaczniki. Odmiany imion nie da się wychwycić w 100%, więc plik zostaje lokalnie, a przed przeniesieniem przypadku do `cases.json` człowiek go czyta.
*Alternatywa:* model językowy do anonimizacji – wysyłałby prawdziwe dane do kolejnego wywołania i sam byłby niedeterministyczny.

### 5. Generowanie oddzielone od oceny
Runner zapisuje każdą odpowiedź (przypadek, nr przebiegu, operacje, tokeny, czas) do JSONL; raport i sędzia czytają plik. Zmiana sposobu punktowania nie wymaga ponownego płacenia za model.
*Alternatywa:* liczenie wyniku w locie (jak dotąd) – każda poprawka punktacji to nowy, płatny przebieg z innym szumem.

### 6. Statystyka
- Na przypadek: k/N zaliczeń i przedział Wilsona 95% (dobry dla małych N i skrajnych proporcji).
- Klasy: stabilny (N/N), niestabilny (0 < k < N), stale błędny (0/N).
- pass@k (choć jeden przebieg zaliczony) i pass^k (wszystkie zaliczone) – druga liczba mówi, jak często rodzina zobaczy poprawny wynik.
- Całość: średni odsetek zaliczeń z przedziałem bootstrap po przypadkach (ziarno stałe).
- Porównanie z bazowym wynikiem: różnica sparowana po przypadkach z przedziałem bootstrap; „istotna”, gdy przedział nie obejmuje zera.
- Stabilność odpowiedzi: średnie podobieństwo Jaccarda zbiorów sygnatur operacji (op, typ, kluczowe pola) między parami przebiegów.
*Alternatywa:* temperatura 0 – nie usuwa niedeterminizmu w całości, nie wszystkie modele ją przyjmują, a produkcja i tak działa z domyślną.

### 7. Sędzia LLM z rubryką
Sędzia dostaje wiadomości (jako niezaufane dane w tagach, z ucieczką nawiasów), odpowiedź modelu i – gdy jest – wzorzec z przypadku. Ocenia cztery kryteria w skali 0/1/2 z opisanymi kotwicami, najpierw uzasadnienie, potem ocena, przez narzędzie z walidacją zod. Model z `JUDGE_MODEL`; runner ostrzega, gdy to ten sam model co ekstrakcja (preferencja własnych odpowiedzi). `--judge-votes N` – mediana z N ocen.
*Alternatywa:* skala 1–10 – mniejsza zgodność między oceniającymi i trudniejsza kalibracja.

### 8. Kalibracja
`eval:calibrate --template` losuje próbkę odpowiedzi do ręcznej oceny i zapisuje szablon bez ocen sędziego. `eval:calibrate --labels` liczy dla każdego kryterium zgodność dokładną, kappę Cohena ważoną kwadratowo i macierz pomyłek. Sędziemu ufamy dopiero przy kappie ≥ 0,6 (próg opisany w README, nie wymuszany).

## Risks / Trade-offs

- [Prawdziwe dane na dysku programisty] → katalog `eval/local/` w `.gitignore`, eksport bez zapisu do logów, pseudonimizacja domyślnie włączona.
- [Szkice etykiet utrwalają błędy produkcji] → szkice pomijane domyślnie; README opisuje przegląd.
- [Koszt N przebiegów i sędziego] → raport drukuje liczbę tokenów; `--only`, `--runs`, `--concurrency`.
- [Sędzia podatny na wstrzyknięcie z treści wiadomości] → te same zasady co w ekstrakcji: tagi, ucieczka, walidacja odpowiedzi schematem.
