# Spec delta: event-cleanup

## ADDED Requirements

### Requirement: Scalanie wydarzeń bez utraty danych
Scalenie SHALL zostawić jedno wydarzenie, przenieść na nie grupy, adresatów, wiadomości źródłowe, rzeczy i płatności drugiego, uzupełnić tylko jego puste pola i oznaczyć drugie jako połączone. MUST NOT trwale usuwać wydarzenia ani wysyłać powiadomień.

#### Scenario: Ta sama wycieczka w dwóch grupach
- **WHEN** Claude scali dwa wydarzenia tej samej wycieczki z grup Sowy i Wilki
- **THEN** w kalendarzu zostaje jedno, widoczne dla rodzin obu grup, z rzeczami i płatnościami obu

#### Scenario: Otwarcie połączonego wydarzenia
- **WHEN** użytkownik otworzy link do wydarzenia, które zostało dołączone do innego
- **THEN** widzi, że jest połączone, i link do pozostającego, a nie „Odwołane”

#### Scenario: Rodzina spoza grup
- **WHEN** rodzina nie ma dziecka w żadnej z grup scalonych wydarzeń
- **THEN** po scaleniu nadal nie widzi wydarzenia

### Requirement: Granice scalania
Baza MUST odrzucić scalenie, gdy wydarzenia są w różnych dniach, któreś jest nieaktywne albo prywatne dla rodziny, gdy tylko jedno jest cykliczne albo zajęcia cykliczne różnią się początkiem, dniami tygodnia, godziną lub końcem, gdy dołączane ocenił już admin, gdy scalenie zmieniłoby krąg rodzin (wydarzenie całej grupy z wydarzeniem wybranych dzieci innej grupy) albo gdy przekroczono dzienny limit zapisów.

#### Scenario: Różne dni
- **WHEN** Claude spróbuje scalić wydarzenia z różnych dni
- **THEN** operacja jest odrzucona, a dane się nie zmieniają

#### Scenario: Takie same zajęcia cykliczne
- **WHEN** Claude scali cotygodniowe zajęcia ogłoszone w dwóch grupach, z tym samym początkiem, dniem, godziną i końcem
- **THEN** w kalendarzu zostaje jedna seria, widoczna dla rodzin obu grup

#### Scenario: Zajęcia cykliczne w innych terminach
- **WHEN** serie różnią się dniami tygodnia, godziną, początkiem albo końcem
- **THEN** operacja jest odrzucona, a dane się nie zmieniają

#### Scenario: Wydarzenie poprawione przez admina
- **WHEN** wydarzeniem dołączanym byłoby to, które admin już ocenił
- **THEN** operacja jest odrzucona

### Requirement: Decyzje w przeglądzie
Claude SHALL móc zatwierdzić lub odrzucić sprawę, która czeka w „Przeglądzie” z powodu niskiej pewności. MUST NOT zmieniać jej treści ani rozstrzygać spraw, które ocenił już admin.

#### Scenario: Pewna sprawa
- **WHEN** wiadomości źródłowe jednoznacznie potwierdzają sprawę i Claude ją zatwierdzi
- **THEN** sprawa znika z „Przeglądu” i staje się aktywna

#### Scenario: Propozycja zmiany sprawy ocenionej przez admina
- **WHEN** w kolejce jest zmiana sprawy, którą admin już ocenił
- **THEN** Claude może ją odczytać, ale próba decyzji jest odrzucona

### Requirement: Cofanie porządków
Każda operacja zapisu SHALL trafić do dziennika z uzasadnieniem i dać się cofnąć przez admina w PWA oraz przez Claude. Cofnięcie MUST przywrócić stan sprzed operacji albo zostać odrzucone, gdy elementy zmieniły się później. Dziennik SHALL być widoczny tylko dla admina.

#### Scenario: Cofnięcie scalenia
- **WHEN** admin wybierze „Cofnij” przy scaleniu
- **THEN** oba wydarzenia wracają ze swoimi rzeczami, płatnościami, grupami i adresatami

#### Scenario: Późniejsza zmiana
- **WHEN** pozostające wydarzenie zmieniło się po scaleniu
- **THEN** cofnięcie jest odrzucone z wyjaśnieniem i niczego nie nadpisuje

#### Scenario: Użytkownik spoza rodziny
- **WHEN** osoba spoza rodziny albo członek rodziny bez roli admina próbuje odczytać dziennik
- **THEN** nie dostaje żadnych wpisów

### Requirement: Wyszukiwanie duplikatów
Lista wydarzeń SHALL zawierać także zajęcia cykliczne, które zaczęły się wcześniej, a trwają w podanym zakresie. Lista możliwych duplikatów SHALL obejmować pary zajęć cyklicznych w te same dni tygodnia o tej samej godzinie.

#### Scenario: Zajęcia trwające od jesieni
- **WHEN** Claude szuka duplikatów w grudniu, a dwie takie same serie zaczęły się w październiku
- **THEN** ta para jest na liście
