# Proposal

## Why

Czapkę Mikołaja dodano, podmieniając pliki logo, więc po świętach ktoś musi ją ręcznie cofnąć, a kolejna okazja wymagałaby następnej podmiany. Rodziny mają zobaczyć czyżyka świętującego Sylwestra, śpiącego 1 stycznia i w koronie 6 stycznia bez wdrożenia w danym dniu. Przy okazji ekran ładowania dostaje czyżyka zamiast samego napisu.

Zmiana należy do etapu 6 (szlify). Gotowe, gdy aplikacja sama pokazuje właściwego czyżyka w każdym dniu roku, a ikona aplikacji jest zwykła.

## What Changes

- PWA wybiera wersję czyżyka według daty w Polsce:
  - 6–30 grudnia: czapka Mikołaja,
  - 31 grudnia: czapeczka imprezowa, trąbka i konfetti,
  - 1 stycznia: śpiący w szlafmycy,
  - 6 stycznia: w koronie,
  - w pozostałe dni: bez przebrania.
- Wybrana wersja jest w nagłówku, na ekranie logowania, na ekranach oczekiwania i braku dostępu oraz na ekranie ładowania.
- Przy starcie aplikacji malują się cztery pasy logo „Cztery Żywioły”, a czyżyk nadlatuje i na nich ląduje (ok. 1,5 s). Jeśli ładowanie trwa dłużej, czyżyk siedzi, mruga i podskakuje co 10 s (1 stycznia śpi i oddycha).
- Pierwsze uruchomienie danego dnia czeka na koniec lądowania; kolejne pokazują animację tylko tak długo, jak trwa ładowanie.
- Ikona aplikacji i ikona karty przeglądarki wracają do wersji bez czapki.

Poza zakresem: ikona aplikacji zmieniana według daty, ikona aplikacji Android (Connect), inne okazje (np. Wielkanoc, Dzień Dziecka), ustawienie wyłączające przebrania oraz napisy „Wczytywanie…” wewnątrz poszczególnych stron.

## Capabilities

### New Capabilities

- `seasonal-mascot`: wygląd czyżyka w aplikacji zależnie od daty oraz na ekranie ładowania.

### Modified Capabilities

## Impact

- `apps/pwa`: komponent logo, ekran logowania, ekran ładowania, pliki graficzne w `public`, konfiguracja PWA.
- `docs/logo/okazje`: skrypt generujący grafiki z bazowego logo.
- Bez zmian w bazie, API, workerze i aplikacji Android.
