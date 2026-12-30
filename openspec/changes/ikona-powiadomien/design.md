# Design

## Context

`push-handler.js` podaje `pwa-192.png` jako `icon` i `badge`. Android rysuje `badge` jednym kolorem według kanału alfa, więc ikona z pełnym tłem staje się kwadratem.

## Goals / Non-Goals

**Goals:** czytelna sylwetka czyżyka w pasku stanu i nagłówku powiadomienia.

**Non-Goals:** zmiana kolorowej ikony, wersje na okazje.

## Decisions

- **Osobna uproszczona sylwetka PNG 96 px z wyciętym okiem i skrzydłem.** Alternatywa: usunięcie tła z obecnego logo – paski i ptak zlałyby się w jedną plamę.
- **Skrót zawartości w adresie `push-handler.js` importowanym przez service worker.** Alternatywa: stały adres – przeglądarka może wziąć starą wersję z pamięci podręcznej HTTP.

## Risks / Trade-offs

- [Powiadomienia wyświetlone przed aktualizacją zachowują kwadrat] → nowe powiadomienia mają już sylwetkę.
