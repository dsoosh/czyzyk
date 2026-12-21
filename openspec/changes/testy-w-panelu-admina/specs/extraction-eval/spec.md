# Spec Delta

## Purpose

Ewaluacja ekstrakcji z panelu admina: przypadki w bazie, dodawane z czatu, uruchomienia i raport.

## ADDED Requirements

### Requirement: Przypadki testowe w bazie
System SHALL przechowywać przypadki testowe ekstrakcji w bazie, w formacie zestawu ewaluacyjnego, ze statusem szkic lub zatwierdzony. Przypadki MUST być widoczne tylko dla adminów, a zapis MUST odbywać się wyłącznie przez funkcje admina i usługi serwerowe.

#### Scenario: Edycja i zatwierdzenie
- **WHEN** admin poprawia oczekiwane operacje szkicu i zatwierdza go
- **THEN** przypadek ma status zatwierdzony i wchodzi do kolejnych uruchomień

#### Scenario: Niepoprawny przypadek
- **WHEN** admin zapisuje przypadek bez wiadomości
- **THEN** zapis jest odrzucony z komunikatem

#### Scenario: Członek rodziny
- **WHEN** zalogowany członek rodziny bez roli admina odczytuje przypadki, uruchomienia lub wyniki
- **THEN** nie dostaje żadnego wiersza, a wywołanie funkcji admina kończy się błędem

### Requirement: Przypadek z wiadomości w czacie
Admin SHALL móc dodać wiadomość z historii grupy do testów. System SHALL zbudować z niej szkic przypadku: wiadomość wraz z wiadomościami przeanalizowanymi w tym samym wywołaniu, wcześniejszy kontekst, elementy grupy w stanie sprzed wiadomości i oczekiwane operacje z historii zmian elementów.

#### Scenario: Zdublowane wydarzenie
- **WHEN** admin dodaje do testów wiadomość, z której powstał duplikat istniejącego wydarzenia
- **THEN** w zakładce „Testy” pojawia się szkic z tym wydarzeniem wśród istniejących elementów i oczekiwanym utworzeniem duplikatu, które admin zamienia na zmianę istniejącego wydarzenia i zatwierdza

#### Scenario: Wiadomość usunięta przed zbudowaniem
- **WHEN** wiadomości nie da się już wczytać
- **THEN** przypadek ma status błędu z powodem, a admin może go usunąć

### Requirement: Uruchomienie ewaluacji z panelu
Admin SHALL móc uruchomić ewaluację zatwierdzonych przypadków (opcjonalnie także szkiców) z wybraną liczbą przebiegów od 1 do 10, opcjonalnie z sędzią. Uruchomienie MUST używać promptu analizy z panelu „Prompty” i modelu analizy z konfiguracji. Naraz SHALL trwać najwyżej jedno uruchomienie, a liczba wywołań modelu w jednym uruchomieniu MUST NOT przekraczać 300. Raport SHALL zawierać odsetek zaliczeń z przedziałami ufności, podział na stabilne, niestabilne i stale błędne, rozbieżności (w tym duplikaty istniejących elementów) oraz porównanie z poprzednim zakończonym uruchomieniem.

#### Scenario: Uruchomienie i raport
- **WHEN** admin uruchamia ewaluację z 5 przebiegami
- **THEN** widzi uruchomienie „w kolejce”, potem „w toku” z postępem, a po zakończeniu raport z wynikiem każdego przypadku i różnicą względem poprzedniego uruchomienia

#### Scenario: Za drogie uruchomienie
- **WHEN** liczba przypadków razy przebiegi przekracza 300
- **THEN** uruchomienie jest odrzucone z komunikatem o limicie

#### Scenario: Drugie uruchomienie w trakcie
- **WHEN** admin uruchamia ewaluację, gdy inna czeka lub trwa
- **THEN** uruchomienie jest odrzucone z komunikatem
