# Spec delta: mcp-access

## ADDED Requirements

### Requirement: Dostęp przez MCP tylko dla admina
Serwer MCP SHALL przyjmować wyłącznie ważny token OAuth wydany skonfigurowanemu klientowi dla użytkownika, który w chwili wywołania ma rolę admina. Bez konfiguracji klienta serwer MUST odmawiać wszystkich wywołań.

#### Scenario: Admin po zatwierdzeniu dostępu
- **WHEN** admin zatwierdzi dostęp, a Claude wywoła narzędzie z otrzymanym tokenem
- **THEN** narzędzie zwraca wynik

#### Scenario: Brak tokenu
- **WHEN** przychodzi wywołanie bez tokenu
- **THEN** odpowiedź to 401 ze wskazaniem metadanych logowania

#### Scenario: Użytkownik bez roli admina
- **WHEN** token należy do członka rodziny bez roli admina albo do osoby spoza rodziny
- **THEN** serwer odmawia i nie zwraca żadnych danych

#### Scenario: Odebrana rola
- **WHEN** użytkownik straci rolę admina, a jego token jeszcze nie wygasł
- **THEN** kolejne wywołanie jest odrzucone

### Requirement: Token MCP działa tylko w MCP
Token wydany klientowi OAuth MUST NOT dawać dostępu do danych ani funkcji bezpośrednio przez Supabase, ani do pozostałych adresów API.

#### Scenario: Próba usunięcia wydarzenia tokenem MCP
- **WHEN** ktoś wywoła `admin_delete_event` bezpośrednio w Supabase tokenem wydanym klientowi OAuth
- **THEN** wywołanie jest odrzucone, a wydarzenie zostaje

#### Scenario: Zwykła sesja
- **WHEN** admin korzysta z PWA po zwykłym zalogowaniu
- **THEN** jego uprawnienia są takie jak dotąd

### Requirement: Świadoma zgoda
PWA SHALL przed wydaniem dostępu pokazać nazwę klienta, adres, na który wróci użytkownik, i zakres możliwości, oraz pozwolić odmówić.

#### Scenario: Odmowa
- **WHEN** admin wybierze odmowę
- **THEN** klient nie dostaje tokenu

### Requirement: Logi bez treści
Logi MCP SHALL zawierać najwyżej nazwę narzędzia, identyfikatory, wynik i czas. MUST NOT zawierać treści wiadomości, argumentów tekstowych ani tokenów.

#### Scenario: Odczyt wiadomości źródłowych
- **WHEN** Claude pobierze wiadomości źródłowe sprawy
- **THEN** w logach nie ma ich treści
