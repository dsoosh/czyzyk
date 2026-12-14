# Spec Delta

## Purpose

Operator dowiaduje się od razu, że coś czeka na jego decyzję albo że telefon-źródło przestał dostarczać wiadomości.

## ADDED Requirements

### Requirement: Powiadomienie o kolejce przeglądu
System SHALL wysyłać adminom powiadomienie push, gdy w kolejce przeglądu pojawia się element: niepewny wynik analizy (`needs_review`) albo nowa propozycja zmiany elementu poprawionego przez admina. Element MUST być zgłoszony najwyżej raz, a propozycja zmiany najwyżej raz na każdą nową treść propozycji. Nowe elementy z jednego sprawdzenia SHALL trafiać do jednego powiadomienia, które otwiera „Do przejrzenia”. Członek rodziny, który nie jest adminem, MUST NOT dostawać tego powiadomienia.

#### Scenario: Niepewne wydarzenie
- **WHEN** analiza zapisuje wydarzenie „Wycieczka do ZOO” 15.10 ze statusem do przejrzenia
- **THEN** admin dostaje „Do przejrzenia: Wycieczka do ZOO (15.10)”, a stuknięcie otwiera `/admin/przeglad`

#### Scenario: Kilka elementów naraz
- **WHEN** jedno sprawdzenie znajduje pięć nowych elementów w kolejce
- **THEN** admin dostaje jedno powiadomienie z trzema nazwami i dopiskiem „i 2 inne”

#### Scenario: Ta sama propozycja drugi raz
- **WHEN** kolejna analiza zapisuje dla poprawionego elementu tę samą propozycję zmiany
- **THEN** drugie powiadomienie nie przychodzi, a inna treść propozycji daje nowe powiadomienie

#### Scenario: Rodzina bez powiadomienia
- **WHEN** element trafia do kolejki przeglądu
- **THEN** członek rodziny bez roli admina nie dostaje powiadomienia

#### Scenario: Kolejka sprzed wdrożenia
- **WHEN** zmiana jest wdrażana, a w kolejce czekają już elementy
- **THEN** pierwsze sprawdzenie nie wysyła o nich powiadomienia

### Requirement: Powiadomienie o milczącym telefonie-źródle
System SHALL wysyłać adminom powiadomienie push, gdy aktywny telefon-źródło nie połączył się z serwerem dłużej niż ustawiony próg (domyślnie 12 godzin). Jedna przerwa MUST dać najwyżej jedno powiadomienie; po ponownym połączeniu i kolejnej przerwie SHALL przyjść nowe. Telefon odłączony i telefon, który nigdy się nie połączył, MUST NOT wywoływać powiadomienia.

#### Scenario: Telefon milczy od rana
- **WHEN** telefon „Pixel” połączył się ostatnio 14.12 o 6:10, a jest 20:30
- **THEN** admin dostaje „Telefon „Pixel” nie łączy się od 14 godz. (ostatnio 14.12 6:10).”, stuknięcie otwiera `/admin/urzadzenia`, a kolejne sprawdzenia nie powtarzają powiadomienia

#### Scenario: Krótka przerwa
- **WHEN** telefon nie łączył się od 6 godzin
- **THEN** powiadomienie nie jest wysyłane

#### Scenario: Odłączony telefon
- **WHEN** admin odłączył telefon, który od dawna milczy
- **THEN** powiadomienie nie jest wysyłane

### Requirement: Ustawienia powiadomień admina
Admin SHALL móc osobno wyłączyć powiadomienia o kolejce przeglądu, o prośbach o dostęp i o milczącym telefonie; wszystkie MUST być domyślnie włączone. Przełączniki SHALL być widoczne tylko dla admina. Prośba o dostęp SHALL nadal dawać jedno powiadomienie, ale tylko adminom z włączonym przełącznikiem.

#### Scenario: Wyłączony przegląd
- **WHEN** admin wyłącza „Nowe elementy do przejrzenia”
- **THEN** nie dostaje powiadomień o kolejce przeglądu, a o prośbach o dostęp i milczącym telefonie nadal dostaje

#### Scenario: Ustawienia członka rodziny
- **WHEN** członek rodziny bez roli admina otwiera ustawienia powiadomień
- **THEN** nie widzi grupy „Dla admina”
