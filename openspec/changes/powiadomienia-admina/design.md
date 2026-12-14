# Design

## Kontekst

Worker co 5 minut wykonuje zadanie `push-digest`: zaproszenia, prośby o dostęp, poranny i wieczorny skrót. Alerty dla rodzin idą osobną kolejką `push-alert` zaraz po analizie. Kolejka przeglądu to elementy ze `status = 'needs_review'` albo z `pending_patch` (widok `review_queue`, tylko dla admina). Telefon odświeża `devices.last_seen_at` przy każdym połączeniu, najrzadziej co 6 godzin (interwał synchronizacji).

## Decyzje

### Alerty admina w pięciominutowym sprawdzeniu, zbiorczo

Przegląd i milczący telefon sprawdza to samo zadanie co prośby o dostęp. Jedna analiza potrafi dać kilka niepewnych elementów naraz, więc admin dostaje jedno powiadomienie z listą (najwyżej trzy nazwy i „i N innych”), a nie serię.

*Alternatywa:* zadanie `push-alert` po każdej analizie, jak u rodzin. Szybciej o kilka minut, ale jedno powiadomienie na element i druga ścieżka wykrywania zmian w `pending_patch`. Admin nie musi reagować w sekundach.

### Jednorazowość przez `push_alerts_sent`

Rodzaj `review` z `ref = 'needs_review'` dla niepewnego elementu albo `ref = md5(pending_patch)` dla propozycji zmiany: nowa treść propozycji to nowe zgłoszenie, ponowna analiza z tą samą propozycją – nie. Rodzaj `device_silent` z `item_id` = id telefonu i `ref` = `last_seen_at`: gdy telefon się połączy i znów zamilknie, `last_seen_at` jest inne, więc przychodzi nowe powiadomienie. Zapis następuje przed wysyłką (`on conflict do nothing … returning`), jak w alertach rodzin.

*Alternatywa:* kolumny `review_notified_at` w sześciu tabelach elementów. Więcej migracji i trzeba je zerować przy każdej nowej propozycji.

### Zaległości przy wdrożeniu

Migracja wpisuje do `push_alerts_sent` elementy, które już są w kolejce. Bez tego pierwsze sprawdzenie zgłosiłoby wszystko naraz. Milczący telefon nie jest wpisywany: o nim admin powinien się dowiedzieć.

### Próg milczenia w konfiguracji

`DEVICE_SILENT_HOURS` (domyślnie 12, zakres 7–168). Najdłuższy interwał synchronizacji to 6 godzin, więc 12 nie alarmuje przy prawidłowo działającym telefonie. Telefon, który nigdy się nie połączył (`last_seen_at` puste), i telefon odłączony nie alarmują.

*Alternatywa:* próg w ustawieniach admina w PWA. Nikt o to nie prosił; zmienna środowiskowa wystarcza.

### Przełączniki tylko dla admina

Trzy kolumny w `push_settings`, domyślnie włączone; API przyjmuje je jako opcjonalne (starsza PWA działa dalej). Worker filtruje adminów po roli w `profiles` i po przełączniku; admin bez wiersza ustawień nie ma subskrypcji, więc nic nie traci. PWA pokazuje grupę „Dla admina” tylko przy `profile.role = 'admin'`. Zapis przełącznika przez rodzinę nic nie zmienia w działaniu – worker i tak wysyła tylko adminom.

*Alternatywa:* jeden wspólny przełącznik. Admin może chcieć np. wyłączyć przegląd, a zostawić milczący telefon.

## Prywatność

Treść powiadomienia zawiera nazwę elementu (jak alerty rodzin) i adres e-mail proszącego (jak dziś). Logi zawierają tylko liczby.
