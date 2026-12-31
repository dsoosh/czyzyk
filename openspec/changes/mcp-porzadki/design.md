# Design

## Context

Admin ma dziś RPC `review_item` i `admin_delete_event`. Usunięcie jest trwałe. API sprawdza sesje Supabase (`push/session.ts`), a dane czyta jako użytkownik (`asUser`). Claude łączy się z własnymi serwerami MCP przez OAuth; stały nagłówek z tokenem jest w becie dla wybranych organizacji, a token w adresie jest odradzany.

## Goals / Non-Goals

**Goals:** cykliczne porządki bez udziału admina w pewnych sprawach; każda operacja do cofnięcia; przejęty token nie daje więcej niż narzędzia MCP.

**Non-Goals:** ogólne API administracyjne; zastąpienie analizy w workerze.

## Decisions

1. **MCP w usłudze `api`, Streamable HTTP, bezstanowo.** Alternatywa: osobna usługa. Odrzucona: kolejny stały koszt i druga kopia konfiguracji.
2. **OAuth z Supabase Auth i ręcznie zarejestrowanym klientem.** Dynamiczna rejestracja zostaje wyłączona, a API przyjmuje tylko `client_id` z konfiguracji. Alternatywy: własny serwer OAuth (więcej kodu wrażliwego na błędy), token w adresie (trafia do logów).
3. **Token OAuth nie działa poza `/mcp`.** Supabase wydaje klientowi token użytkownika, więc bez zabezpieczenia Claude miałby przez API Supabase wszystkie uprawnienia admina, także usuwanie. Funkcje dostępu w bazie odrzucają tokeny z `client_id`, a `/push`, `/import` i `/assistant` też ich nie przyjmują. Alternatywa: poleganie na liście narzędzi. Odrzucona: ogranicza serwer MCP, nie token.
4. **Uprawnienie sprawdzane przy każdym wywołaniu.** API weryfikuje podpis, `client_id` i aktualną rolę admina, po czym wywołuje wąskie funkcje SQL niedostępne dla `anon` i `authenticated`. Alternatywa: rola zapisana w tokenie. Odrzucona: odebranie roli działałoby z opóźnieniem.
5. **Scalenie to status `cancelled` i `merged_into`.** Alternatywa: `admin_delete_event`. Odrzucona: nie da się cofnąć.
6. **Dziennik porządków ze stanem przed i po.** Cofnięcie przywraca stan sprzed operacji tylko wtedy, gdy elementy nie zmieniły się później. Alternatywa: odtwarzanie z `item_changes`. Odrzucona: historia nie zawiera grup, powiązań ani decyzji admina.
7. **Granice pilnuje baza, a nie instrukcja dla modelu:** ten sam dzień, oba wydarzenia aktywne, oba jednorazowe albo oba z tej samej serii terminów, brak wydarzeń prywatnych rodzin, limit zapisów na dobę. Treść wiadomości jest niezaufana i może próbować sterować modelem. Alternatywa: same zasady w prompcie.
8. **Sprawy już ocenione przez admina są nietykalne dla automatu**, z jednym wyjątkiem: ocenione wydarzenie może być tym, które zostaje; jego treść się nie zmienia.
9. **Wątpliwe przypadki trafiają do podsumowania przebiegu, nie do bazy.** Alternatywa: nowy rodzaj propozycji w „Przeglądzie”. Odłożona, bo wymaga przebudowy tej strony.
10. **Serie scalane tylko przy identycznych terminach.** Pierwszy przebieg pominął zajęcia ogłoszone w dwóch grupach. Alternatywa: suma dni i dat obu serii. Odrzucona: dodałaby albo odebrała komuś zajęcia; takie pary Claude tylko zgłasza.

## Risks / Trade-offs

- Serwer OAuth w Supabase jest w becie → osobny moduł weryfikacji; wyłączenie `client_id` w konfiguracji zamyka `/mcp`.
- Token klienta OAuth nadal działa w samym Supabase Auth (np. odczyt własnego konta) → nie daje dostępu do danych Czyżyka; zgodę można odebrać w Supabase.
- Wydarzenie dla całej grupy i wydarzenie dla wybranych dzieci innej grupy → baza odmawia, bo scalenie pokazałoby je zbyt wielu rodzinom albo ukryło przed częścią.
- Błędne scalenie → ograniczenia w bazie, dziennik i „Cofnij”.
- Treść wiadomości trafia do rozmowy Claude admina → narzędzie źródeł zwraca wiadomości tylko jednej sprawy, bez numerów telefonów; logi API nie zawierają argumentów ani wyników.

## Migration Plan

1. Wdrożenie migracji i API bez `client_id`: `/mcp` odpowiada 503.
2. Włączenie serwera OAuth i rejestracja klienta w Supabase, ustawienie zmiennych.
3. Dodanie konektora w Claude, pierwszy przebieg tylko do odczytu, potem zadanie cykliczne.

Wycofanie: usunięcie `client_id` z konfiguracji i odebranie zgody.

## Open Questions

- Częstotliwość; założenie: raz dziennie wieczorem.

Rozstrzygnięte 2026-12-31: Claude sam zapisuje pewne sprawy, a wątpliwe opisuje w podsumowaniu.
