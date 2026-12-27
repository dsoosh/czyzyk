# Proposal

## Why

Instalacja PWA jest dziś ukryta w menu przeglądarki, a instrukcja istnieje tylko dla iPhone'a i tylko przy powiadomieniach. Rodzice otwierają Czyżyka w karcie przeglądarki, więc trudniej im do niego wrócić, a na iPhonie nie dostaną powiadomień.

Zmiana należy do etapu 6 (szlify). Gotowe, gdy rodzic instaluje Czyżyka z poziomu aplikacji: jednym przyciskiem i potwierdzeniem systemu na Androidzie i komputerze, a na iPhonie według instrukcji.

## What Changes

- Przycisk „Zainstaluj aplikację” na ekranie logowania i w Ustawieniach.
- Gdy przeglądarka pozwala na instalację, przycisk otwiera jej systemowe okno.
- Baner „Zainstaluj aplikację” na stronie głównej („Dziś”), gdy przeglądarka pozwala na instalację; „Nie teraz” chowa go na 30 dni.
- Na iPhonie i iPadzie przycisk rozwija instrukcję „Udostępnij → Do ekranu początkowego”.
- Przycisku nie ma, gdy Czyżyk działa jako zainstalowana aplikacja, w aplikacji Czyżyk Connect oraz w przeglądarce, która nie pozwala na instalację.

Poza zakresem: samoczynne okno instalacji, baner instalacji na iPhonie, instrukcje dla Firefoksa i Safari na Macu, sklepy z aplikacjami, instalacja aplikacji Czyżyk Connect, zbieranie statystyk instalacji.

## Capabilities

### New Capabilities

- `pwa-install`: instalowanie PWA z poziomu aplikacji.

### Modified Capabilities

## Impact

- `apps/pwa`: nowy przycisk i obsługa zdarzeń instalacji, ekran logowania, Ustawienia, strona główna, wspólna instrukcja dla iPhone'a.
- `docs/wdrozenie.md`: sekcja „Telefony rodziny”.
- Bez zmian w bazie, API, workerze i aplikacji Android.
