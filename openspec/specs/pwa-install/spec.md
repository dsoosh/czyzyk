# pwa-install Specification

## Purpose
Rodzic może zainstalować Czyżyka na telefonie lub komputerze z poziomu aplikacji, bez szukania tej opcji w menu przeglądarki.

## Requirements

### Requirement: Przycisk instalacji
Gdy przeglądarka zgłasza, że Czyżyka można zainstalować, PWA SHALL pokazywać przycisk „Zainstaluj aplikację” na ekranie logowania i w Ustawieniach. Stuknięcie SHALL otworzyć systemowe okno instalacji. Okno MUST NOT otwierać się bez stuknięcia.

#### Scenario: Android w Chrome
- **WHEN** rodzic stuka „Zainstaluj aplikację” w Ustawieniach i potwierdza w oknie przeglądarki
- **THEN** Czyżyk jest zainstalowany, a przycisk znika

#### Scenario: Przed zalogowaniem
- **WHEN** niezalogowana osoba otwiera Czyżyka w przeglądarce, która pozwala na instalację
- **THEN** widzi przycisk na ekranie logowania i może zainstalować aplikację bez logowania

#### Scenario: Rezygnacja
- **WHEN** rodzic zamyka okno instalacji bez potwierdzenia
- **THEN** aplikacja działa dalej bez komunikatu o błędzie, a przycisk wraca, gdy przeglądarka ponownie pozwoli na instalację

### Requirement: Baner instalacji na stronie głównej
Gdy przeglądarka zgłasza, że Czyżyka można zainstalować, PWA SHALL pokazywać na stronie głównej („Dziś”) baner „Zainstaluj aplikację” z przyciskami „Zainstaluj” i „Nie teraz”. „Zainstaluj” SHALL otworzyć systemowe okno instalacji. „Nie teraz” SHALL ukryć baner na tym urządzeniu na 30 dni i MUST NOT ukrywać przycisku w Ustawieniach. Baner MUST NOT pojawiać się na innych stronach.

#### Scenario: Instalacja ze strony głównej
- **WHEN** zalogowany rodzic otwiera „Dziś” w Chrome na Androidzie i stuka „Zainstaluj”
- **THEN** otwiera się systemowe okno instalacji

#### Scenario: Nie teraz
- **WHEN** rodzic stuka „Nie teraz”
- **THEN** baner znika i nie wraca przez 30 dni, a przycisk w Ustawieniach zostaje

### Requirement: Instrukcja na iPhonie i iPadzie
Na iPhonie i iPadzie w przeglądarce przycisk SHALL rozwijać instrukcję „Udostępnij → Do ekranu początkowego”, ponieważ system nie pozwala stronie otworzyć okna instalacji.

#### Scenario: iPhone w Safari
- **WHEN** rodzic stuka „Zainstaluj aplikację” na iPhonie w Safari
- **THEN** widzi kroki dodania Czyżyka do ekranu początkowego

### Requirement: Brak przycisku, gdy instalacja nie ma sensu
PWA MUST NOT pokazywać przycisku ani banera instalacji, gdy działa jako zainstalowana aplikacja, gdy działa w aplikacji Czyżyk Connect oraz gdy przeglądarka inna niż na iPhonie i iPadzie nie zgłasza możliwości instalacji.

#### Scenario: Zainstalowana aplikacja
- **WHEN** rodzic otwiera Czyżyka z ikony na ekranie telefonu
- **THEN** ani na ekranie logowania, ani w Ustawieniach nie ma przycisku instalacji, a na stronie głównej nie ma banera

#### Scenario: Czyżyk Connect
- **WHEN** PWA działa w aplikacji Czyżyk Connect
- **THEN** przycisku instalacji nie ma

#### Scenario: Firefox na komputerze
- **WHEN** ktoś otwiera Czyżyka w przeglądarce bez obsługi instalacji
- **THEN** przycisku instalacji nie ma
