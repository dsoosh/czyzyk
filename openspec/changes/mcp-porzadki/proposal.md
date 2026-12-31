# Proposal

## Why

W kalendarzu zostają zdublowane wydarzenia, a w „Przeglądzie” niepewne sprawy. Analiza patrzy na jedną paczkę wiadomości, więc części duplikatów nie wyłapuje, a admin poprawia je ręcznie i może wydarzenie tylko usunąć, bez cofnięcia. Użytkownik chce, żeby Claude porządkował to cyklicznie przez MCP.

Zmiana na prośbę użytkownika, należy do etapu 6 (szlify). **Gotowe, gdy:** zaplanowane zadanie Claude łączy się z Czyżykiem, scala pewny duplikat, a admin może to scalenie cofnąć.

## What Changes

- **Serwer MCP** w `services/api` pod `/mcp`, tylko dla admina.
- **Logowanie OAuth** przez Supabase Auth: admin raz loguje się kontem Google i zatwierdza dostęp na nowej stronie zgody w PWA.
- **Narzędzia do odczytu:** wydarzenia z zakresu dat, kandydaci na duplikaty, kolejka „Przegląd”, wiadomości źródłowe jednej sprawy, lista wykonanych porządków.
- **Narzędzia do zapisu:** scalenie dwóch wydarzeń, decyzja w „Przeglądzie”, cofnięcie wykonanej operacji.
- **Zajęcia cykliczne:** takie same serie (początek, dni tygodnia, godzina, koniec) też można scalić; lista wydarzeń pokazuje serie trwające w podanym zakresie.
- **Scalanie bez utraty danych:** wydarzenie dołączane dostaje status odwołanego i wskazanie na to, które zostaje. Rzeczy, płatności, grupy i wiadomości źródłowe przechodzą na pozostające wydarzenie.
- **PWA:** strona scalonego wydarzenia pokazuje „Połączone z…” zamiast „Odwołane”; admin widzi listę porządków z przyciskiem „Cofnij”.
- **Zaplanowane zadanie** Claude powstaje po wdrożeniu, poza kodem aplikacji.

**Poza zakresem:**
- trwałe usuwanie, tworzenie wydarzeń i swobodna edycja ich treści;
- rodziny, dostęp, urządzenia, prompty i inne ustawienia admina;
- wysyłanie czegokolwiek na WhatsApp i powiadomienia push o porządkach;
- scalanie zajęć cyklicznych o różnych terminach, a także płatności, rzeczy i dni wolnych;
- dostęp przez MCP dla rodzin bez roli admina.

## Capabilities

### New Capabilities

- `mcp-access`: połączenie Claude z Czyżykiem przez MCP, logowanie i granice dostępu.
- `event-cleanup`: scalanie wydarzeń, decyzje w przeglądzie i cofanie porządków.

### Modified Capabilities

(brak)

## Impact

- Baza: nowa migracja (`events.merged_into`, dziennik porządków z RLS, funkcje scalania i cofania, odcięcie tokenów OAuth od bezpośredniego dostępu).
- API: `services/api/src/mcp/`, weryfikacja sesji, zależność `@modelcontextprotocol/sdk`.
- PWA: strona zgody OAuth, `EventPage`, lista porządków w panelu admina.
- Konfiguracja: serwer OAuth w Supabase (beta), zmienne w `.railway/railway.ts`, `docs/wdrozenie.md`.
