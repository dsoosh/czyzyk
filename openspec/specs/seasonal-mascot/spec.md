# seasonal-mascot Specification

## Purpose
Określa, jak wygląda czyżyk w aplikacji w zwykłe dni i przy okazjach oraz co widać podczas uruchamiania aplikacji.

## Requirements

### Requirement: Czyżyk zależny od daty
PWA SHALL wybierać wersję czyżyka według bieżącego dnia w strefie Europe/Warsaw:

- 6–26 grudnia: w czapce Mikołaja,
- 31 grudnia: świętujący Sylwestra,
- 1 stycznia: śpiący,
- 6 stycznia: w koronie,
- 21–22 stycznia, 26 maja i 23 czerwca: z tulipanami i sercami,
- tłusty czwartek (52 dni przed Wielkanocą): w czapce cukiernika z pączkami,
- Wielka Sobota i Niedziela Wielkanocna: z króliczymi uszami i koszyczkiem,
- Poniedziałek Wielkanocny: w kapeluszu od deszczu z wiadrem wody,
- 2–3 maja i 11 listopada: z flagą Polski i kotylionem,
- 1 czerwca: w czapce ze śmigiełkiem z balonami,
- 20 września: w papierowej czapce z kredkami.

W pozostałe dni MUST być pokazywany czyżyk bez przebrania. Wybór, także w święta ruchome, MUST działać co roku bez zmian w kodzie.

#### Scenario: Sylwester
- **WHEN** ktoś otwiera aplikację 31 grudnia
- **THEN** widzi czyżyka w czapeczce imprezowej z trąbką

#### Scenario: Nowy Rok o północy w Polsce
- **WHEN** ktoś otwiera aplikację 1 stycznia o 00:30 czasu polskiego, gdy w UTC jest jeszcze 31 grudnia
- **THEN** widzi śpiącego czyżyka

#### Scenario: Trzech Króli
- **WHEN** ktoś otwiera aplikację 6 stycznia
- **THEN** widzi czyżyka w koronie

#### Scenario: Wielkanoc w różnych latach
- **WHEN** ktoś otwiera aplikację 28 marca 2027 albo 16 kwietnia 2028
- **THEN** widzi czyżyka z króliczymi uszami i koszyczkiem, a następnego dnia w kapeluszu od deszczu

#### Scenario: Dzień Dziecka
- **WHEN** ktoś otwiera aplikację 1 czerwca
- **THEN** widzi czyżyka w czapce ze śmigiełkiem i balony

#### Scenario: Dni poważne
- **WHEN** ktoś otwiera aplikację w Wielki Piątek albo 1 listopada
- **THEN** widzi czyżyka bez przebrania

#### Scenario: Dni między okazjami
- **WHEN** ktoś otwiera aplikację 3 stycznia albo 7 stycznia
- **THEN** widzi czyżyka bez przebrania

#### Scenario: Po świętach
- **WHEN** ktoś otwiera aplikację 26 grudnia, a potem 27 grudnia
- **THEN** pierwszego dnia widzi czyżyka w czapce Mikołaja, a drugiego bez przebrania

### Requirement: Ta sama wersja na wszystkich ekranach
Nagłówek, ekran logowania, ekran ładowania oraz ekrany oczekiwania i braku dostępu SHALL pokazywać tę samą wersję czyżyka, właściwą dla bieżącego dnia.

#### Scenario: Logowanie w święta
- **WHEN** niezalogowana osoba otwiera aplikację 24 grudnia
- **THEN** logo na ekranie logowania i znak w nagłówku po zalogowaniu mają czapkę Mikołaja

### Requirement: Ruchomy czyżyk na wszystkich ekranach
Logo w nagłówku, na ekranie logowania oraz na ekranach oczekiwania i braku dostępu SHALL poruszać się przez cały czas odpowiednio do okazji (np. padający śnieg, konfetti, „Zzz”, krople wody, unoszące się serca albo powiewająca flaga), a w pozostałe dni mruganie i podskok. Przy ograniczeniu ruchu w systemie logo MUST być nieruchome.

#### Scenario: Nagłówek w święta
- **WHEN** zalogowana osoba korzysta z aplikacji 24 grudnia
- **THEN** na znaku w nagłówku cały czas pada śnieg, a czyżyk nie przylatuje

#### Scenario: Nagłówek w Dzień Matki
- **WHEN** zalogowana osoba korzysta z aplikacji 26 maja
- **THEN** na znaku w nagłówku unoszą się serca

#### Scenario: Ograniczenie ruchu w nagłówku
- **WHEN** użytkownik ma w systemie włączone ograniczenie ruchu
- **THEN** znak w nagłówku jest nieruchomy

### Requirement: Lądowanie na ekranie logowania
Przy każdym otwarciu ekranu logowania PWA SHALL pokazać lądującego czyżyka, a po lądowaniu ruch właściwy dla okazji. Przycisk logowania MUST działać od razu, bez czekania na lądowanie.

#### Scenario: Kolejne otwarcie tego samego dnia
- **WHEN** niezalogowana osoba otwiera aplikację drugi raz tego samego dnia
- **THEN** widzi przycisk logowania od razu, a czyżyk przylatuje i siada na logo

#### Scenario: Przejście ze startu do logowania
- **WHEN** ekran startowy zmienia się w ekran logowania w trakcie lądowania
- **THEN** lądowanie trwa dalej i nie zaczyna się od nowa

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
Przy pierwszym uruchomieniu danego dnia na urządzeniu PWA SHALL pokazać lądowanie do końca, nie dłużej niż 1,6 s od startu ekranu ładowania. Dzień MUST być liczony osobno dla zainstalowanej aplikacji i dla strony w przeglądarce. Przy kolejnych uruchomieniach tego dnia oraz przy ograniczeniu ruchu aplikacja MUST przejść dalej od razu po załadowaniu.

#### Scenario: Pierwsze uruchomienie dnia
- **WHEN** aplikacja jest gotowa po 0,4 s przy pierwszym uruchomieniu danego dnia
- **THEN** czyżyk kończy lądowanie i dopiero wtedy pojawia się aplikacja

#### Scenario: Kolejne uruchomienie
- **WHEN** aplikacja jest gotowa po 0,4 s przy drugim uruchomieniu tego dnia
- **THEN** aplikacja pojawia się od razu

#### Scenario: Strona i zainstalowana aplikacja
- **WHEN** ktoś obejrzał dziś lądowanie na stronie w przeglądarce i pierwszy raz tego dnia otwiera zainstalowaną aplikację
- **THEN** aplikacja też pokazuje lądowanie do końca

### Requirement: Nowa wersja od pierwszego otwarcia
Gdy po wdrożeniu przeglądarka pobierze nową wersję w ciągu 15 s od otwarcia aplikacji, PWA SHALL wczytać ją od razu. Aplikacja MUST NOT odświeżyć się sama, jeśli użytkownik już jej dotknął lub coś napisał, ani przy powrocie z logowania Google.

#### Scenario: Pierwsze otwarcie po wdrożeniu
- **WHEN** ktoś otwiera aplikację pierwszy raz po wdrożeniu i jeszcze niczego nie dotknął
- **THEN** aplikacja sama przechodzi na nową wersję

#### Scenario: Ktoś już korzysta z aplikacji
- **WHEN** nowa wersja jest gotowa, ale użytkownik zdążył dotknąć ekranu
- **THEN** aplikacja się nie odświeża, a nowa wersja pojawia się przy następnym otwarciu

### Requirement: Stała ikona aplikacji
Ikona zainstalowanej aplikacji, ikona karty przeglądarki i ikona powiadomień SHALL przedstawiać czyżyka bez przebrania przez cały rok.

#### Scenario: Instalacja w grudniu
- **WHEN** ktoś instaluje aplikację 20 grudnia
- **THEN** na ekranie telefonu ma ikonę czyżyka bez czapki Mikołaja
