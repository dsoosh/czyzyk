# Tasks

## 1. Obsługa instalacji

- [x] 1.1 `lib/install.ts`: przechwycenie `beforeinstallprompt`, `appinstalled`, wywołanie okna i stan dla komponentu, nasłuch włączony w `main.tsx`; weryfikacja: testy jednostkowe (zgłoszenie przed startem Reacta, potwierdzenie, rezygnacja, ponowne zgłoszenie)

## 2. Interfejs

- [x] 2.1 `IosInstructions` w wariancie dla instalacji; weryfikacja: testy obu wariantów, istniejące testy powiadomień bez zmian
- [x] 2.2 Komponent `InstallButton` ukryty w zainstalowanej aplikacji, w Czyżyk Connect i bez obsługi instalacji; weryfikacja: testy komponentu dla każdego przypadku i dla iPhone'a
- [x] 2.3 Przycisk na ekranie logowania i w Ustawieniach, opis w `docs/wdrozenie.md` („Telefony rodziny”); weryfikacja: testy obu stron, zrzuty na szerokości telefonu, logo na logowaniu w tym samym miejscu co na ekranie startowym
- [x] 2.4 Baner `InstallBanner` na stronie głównej z „Nie teraz” na 30 dni; weryfikacja: testy komponentu (okno, odłożenie, inne strony, zainstalowana aplikacja, Czyżyk Connect), zrzut na szerokości telefonu

## 3. Sprawdzenie całości

- [x] 3.1 `npm run spec:validate`, `npm run typecheck`, `npm run test:unit`
- [x] 3.2 Okno instalacji na telefonie z Androidem w Chrome po wdrożeniu

Instrukcji na iPhonie nie sprawdzono na prawdziwym urządzeniu, bo żadne nie jest dostępne. Pokrywają ją tylko testy komponentu z zadań 2.1 i 2.2.
