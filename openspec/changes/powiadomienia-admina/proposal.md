# Proposal

## Why

Operator (admin) dowiaduje się o sprawach, które czekają na jego decyzję, dopiero po wejściu do panelu. Push dostaje dziś tylko o nowej prośbie o dostęp. O elementach, które analiza uznała za niepewne albo chce zmienić po poprawce admina (kolejka „Do przejrzenia”), i o telefonie-źródle, który przestał się łączyć, nie dowiaduje się wcale – a wtedy aplikacja po cichu przestaje dostawać wiadomości z grup.

Zmiana na prośbę użytkownika („powiadomienia, jeśli będzie jakieś zdarzenie dla admina: weryfikacja zdarzenia, prośba o dołączenie itd.”). **Gotowe, gdy:**
- nowy element w kolejce przeglądu (niepewny wynik analizy albo propozycja zmiany poprawionego elementu) daje adminowi powiadomienie, które otwiera „Do przejrzenia”;
- prośba o dołączenie nadal daje powiadomienie, jak dziś;
- telefon-źródło, który nie łączy się dłużej niż 12 godzin, daje jedno powiadomienie na każdą taką przerwę;
- każdy z trzech rodzajów admin może wyłączyć w ustawieniach powiadomień; członek rodziny tych przełączników nie widzi.

## What Changes

- **Baza:** `0043_admin_alerts.sql`:
  - `push_settings.alert_admin_review`, `alert_admin_access`, `alert_admin_device` (domyślnie włączone);
  - `push_alerts_sent` dostaje rodzaje `review` i `device_silent`;
  - elementy, które już czekają w kolejce w chwili wdrożenia, są oznaczone jako zgłoszone, żeby pierwsze uruchomienie nie wysłało zaległości.
- **Worker:** w pięciominutowym sprawdzeniu (obok próśb o dostęp i zaproszeń):
  - „Do przejrzenia” – jedno zbiorcze powiadomienie na sprawdzenie, np. „Do przejrzenia: Wycieczka do ZOO (15.10); zmiana: strój na bal”, adres `/admin/przeglad`; każdy element raz, propozycja zmiany raz na każdą nową treść propozycji;
  - „Telefon nie łączy się” – „Telefon „Pixel” nie łączy się od 14 godz. (ostatnio 14.12 6:10).”, adres `/admin/urzadzenia`; raz na przerwę; próg w `DEVICE_SILENT_HOURS` (domyślnie 12, dłużej niż najdłuższy interwał synchronizacji telefonu – 6 godz.);
  - prośby o dostęp jak dotąd, ale tylko do adminów z włączonym przełącznikiem.
- **API i PWA:** trzy przełączniki w sekcji „Powiadomienia”, widoczne tylko dla admina („Dla admina”).

**Poza zakresem:** powiadomienia e-mail, powiadomienie o powrocie telefonu, alerty o błędach analizy i wywołań LLM, centrum powiadomień w aplikacji, zmiana treści alertów dla rodzin.

## Capabilities

### New Capabilities

- `admin-alerts`: powiadomienia push dla operatora o kolejce przeglądu, prośbach o dostęp i milczącym telefonie-źródle.

## Impact

- `supabase/migrations/0043_admin_alerts.sql`
- `services/worker/src/push/` (`admin.ts`, `access.ts`, `cron.ts`, `config.ts`), konfiguracja workera
- `services/api/src/push/routes.ts`
- `apps/pwa/src/lib/push.ts`, `apps/pwa/src/pages/settings/PushSettingsSection.tsx`
