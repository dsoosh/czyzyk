# Tasks

## 1. Baza

- [x] 1.1 Migracja `0043_admin_alerts.sql`: przełączniki, rodzaje `review` i `device_silent`, oznaczenie zaległej kolejki; weryfikacja: `admin.db.test.ts`.

## 2. Worker

- [x] 2.1 `runReviewAlerts`: zbiorcze powiadomienie o nowych elementach przeglądu, raz na element i treść propozycji; weryfikacja: `admin.db.test.ts`.
- [x] 2.2 `runSilentDevices` i `DEVICE_SILENT_HOURS`: raz na przerwę, bez odłączonych i nigdy niepołączonych; weryfikacja: `admin.db.test.ts`, `format.test.ts` (konfiguracja).
- [x] 2.3 Prośby o dostęp tylko do adminów z włączonym przełącznikiem; uruchamianie alertów admina w zadaniu co 5 minut; weryfikacja: `cron.db.test.ts`, `admin.db.test.ts`.

## 3. API i PWA

- [x] 3.1 Przełączniki w `PUT /push/settings`; weryfikacja: `push.db.test.ts`.
- [x] 3.2 Grupa „Dla admina” w ustawieniach powiadomień, tylko dla admina; weryfikacja: `Push.test.tsx`.
- [x] 3.3 README workera i `.env.example` z `DEVICE_SILENT_HOURS`; weryfikacja: przegląd pliku.

## 4. Sprawdzenie

- [x] 4.1 `npm run spec:validate`, typecheck, wszystkie testy.
- [ ] 4.2 Niepewny element z analizy daje adminowi powiadomienie na telefonie; weryfikacja: użytkownik.
