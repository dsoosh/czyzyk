# Proposal

## Why

Na Androidzie w powiadomieniach Czyżyka zamiast ptaka widać biały kwadrat. System bierze z małej ikony tylko przezroczystość, a aplikacja podaje tam kolorową ikonę z pełnym tłem.

Zmiana należy do etapu 6 (szlify). Gotowe, gdy mała ikona powiadomienia pokazuje sylwetkę czyżyka.

## What Changes

- Osobna mała ikona powiadomień: jednokolorowa sylwetka czyżyka na przezroczystym tle.
- Nowa obsługa powiadomień działa od razu po aktualizacji aplikacji, bez czekania na wygaśnięcie pamięci podręcznej.

Poza zakresem: kolorowa ikona w treści powiadomienia, ikona aplikacji, wersje świąteczne ikony, ikona usługi czytnika w Czyżyk Connect.

## Capabilities

### New Capabilities

- `notification-icon`: wygląd ikony czyżyka w powiadomieniach push.

### Modified Capabilities

## Impact

- `apps/pwa`: `public/push-handler.js`, `public/notification-badge.png`, `vite.config.ts` i testy.
- `docs/logo/czyzyk-powiadomienia.svg`: źródło grafiki.
