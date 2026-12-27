# Tasks

## 1. Obsługa instalacji

- [ ] 1.1 `lib/install.ts`: przechwycenie `beforeinstallprompt`, `appinstalled`, wywołanie okna i stan dla komponentu, nasłuch włączony w `main.tsx`; weryfikacja: testy jednostkowe (zgłoszenie przed startem Reacta, potwierdzenie, rezygnacja, ponowne zgłoszenie)

## 2. Interfejs

- [ ] 2.1 `IosInstructions` w wariancie dla instalacji; weryfikacja: testy obu wariantów, istniejące testy powiadomień bez zmian
- [ ] 2.2 Komponent `InstallButton` ukryty w zainstalowanej aplikacji, w Czyżyk Connect i bez obsługi instalacji; weryfikacja: testy komponentu dla każdego przypadku i dla iPhone'a
- [ ] 2.3 Przycisk na ekranie logowania i w Ustawieniach, opis w `docs/wdrozenie.md` („Telefony rodziny”); weryfikacja: testy obu stron, zrzuty na szerokości telefonu, logo na logowaniu w tym samym miejscu co na ekranie startowym

## 3. Sprawdzenie całości

- [ ] 3.1 `npm run spec:validate`, `npm run typecheck`, `npm run test:unit`
- [ ] 3.2 Okno instalacji na telefonie z Androidem w Chrome i instrukcja na iPhonie po wdrożeniu
