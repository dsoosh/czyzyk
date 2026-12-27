# Spec Delta

## Purpose

Określa, jak wygląda czyżyk w aplikacji w zwykłe dni i przy okazjach oraz co widać podczas uruchamiania aplikacji.

## ADDED Requirements

### Requirement: Czyżyk zależny od daty
PWA SHALL wybierać wersję czyżyka według bieżącego dnia w strefie Europe/Warsaw: 6–30 grudnia w czapce Mikołaja, 31 grudnia świętujący Sylwestra, 1 stycznia śpiący, 6 stycznia w koronie. W pozostałe dni MUST być pokazywany czyżyk bez przebrania. Wybór MUST działać co roku bez zmian w kodzie.

#### Scenario: Sylwester
- **WHEN** ktoś otwiera aplikację 31 grudnia
- **THEN** widzi czyżyka w czapeczce imprezowej z trąbką

#### Scenario: Nowy Rok o północy w Polsce
- **WHEN** ktoś otwiera aplikację 1 stycznia o 00:30 czasu polskiego, gdy w UTC jest jeszcze 31 grudnia
- **THEN** widzi śpiącego czyżyka

#### Scenario: Trzech Króli
- **WHEN** ktoś otwiera aplikację 6 stycznia
- **THEN** widzi czyżyka w koronie

#### Scenario: Dni między okazjami
- **WHEN** ktoś otwiera aplikację 3 stycznia albo 7 stycznia
- **THEN** widzi czyżyka bez przebrania

### Requirement: Ta sama wersja na wszystkich ekranach
Nagłówek, ekran logowania, ekran ładowania oraz ekrany oczekiwania i braku dostępu SHALL pokazywać tę samą wersję czyżyka, właściwą dla bieżącego dnia.

#### Scenario: Logowanie w święta
- **WHEN** niezalogowana osoba otwiera aplikację 24 grudnia
- **THEN** logo na ekranie logowania i znak w nagłówku po zalogowaniu mają czapkę Mikołaja

### Requirement: Czyżyk na ekranie ładowania
Podczas uruchamiania aplikacji PWA SHALL pokazywać czyżyka lądującego na logo „Cztery Żywioły” oraz napis „Wczytywanie…”. Napis MUST być dostępny dla czytników ekranu, a grafika MUST być dla nich pominięta.

#### Scenario: Start aplikacji
- **WHEN** aplikacja sprawdza sesję użytkownika
- **THEN** pojawiają się cztery pasy logo, czyżyk nadlatuje i na nich siada, a pod spodem jest napis „Wczytywanie…”

#### Scenario: Długie ładowanie
- **WHEN** ładowanie trwa dłużej niż lądowanie
- **THEN** czyżyk zostaje na logo, mruga i podskakuje co 10 s, a 1 stycznia śpi i oddycha; lądowanie się nie powtarza

#### Scenario: Ograniczenie ruchu
- **WHEN** użytkownik ma w systemie włączone ograniczenie ruchu
- **THEN** na ekranie ładowania jest od razu nieruchome logo, bez lądowania

### Requirement: Lądowanie nie spowalnia codziennego użycia
Przy pierwszym uruchomieniu danego dnia na urządzeniu PWA SHALL pokazać lądowanie do końca, nie dłużej niż 1,6 s od startu ekranu ładowania. Przy kolejnych uruchomieniach tego dnia oraz przy ograniczeniu ruchu aplikacja MUST przejść dalej od razu po załadowaniu.

#### Scenario: Pierwsze uruchomienie dnia
- **WHEN** aplikacja jest gotowa po 0,4 s przy pierwszym uruchomieniu danego dnia
- **THEN** czyżyk kończy lądowanie i dopiero wtedy pojawia się aplikacja

#### Scenario: Kolejne uruchomienie
- **WHEN** aplikacja jest gotowa po 0,4 s przy drugim uruchomieniu tego dnia
- **THEN** aplikacja pojawia się od razu

### Requirement: Stała ikona aplikacji
Ikona zainstalowanej aplikacji, ikona karty przeglądarki i ikona powiadomień SHALL przedstawiać czyżyka bez przebrania przez cały rok.

#### Scenario: Instalacja w grudniu
- **WHEN** ktoś instaluje aplikację 20 grudnia
- **THEN** na ekranie telefonu ma ikonę czyżyka bez czapki Mikołaja
