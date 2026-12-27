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
Podczas uruchamiania aplikacji PWA SHALL pokazywać animowanego czyżyka i napis „Wczytywanie…”. Napis MUST być dostępny dla czytników ekranu, a grafika MUST być dla nich pominięta.

#### Scenario: Start aplikacji
- **WHEN** aplikacja sprawdza sesję użytkownika
- **THEN** widać animowanego czyżyka nad napisem „Wczytywanie…”

#### Scenario: Ograniczenie ruchu
- **WHEN** użytkownik ma w systemie włączone ograniczenie ruchu
- **THEN** czyżyk na ekranie ładowania jest nieruchomy

### Requirement: Stała ikona aplikacji
Ikona zainstalowanej aplikacji, ikona karty przeglądarki i ikona powiadomień SHALL przedstawiać czyżyka bez przebrania przez cały rok.

#### Scenario: Instalacja w grudniu
- **WHEN** ktoś instaluje aplikację 20 grudnia
- **THEN** na ekranie telefonu ma ikonę czyżyka bez czapki Mikołaja
