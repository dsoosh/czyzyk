# Spec Delta

## MODIFIED Requirements

### Requirement: Czyżyk zależny od daty
PWA SHALL wybierać wersję czyżyka według bieżącego dnia w strefie Europe/Warsaw:

- 6–30 grudnia: w czapce Mikołaja,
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
