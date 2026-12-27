# Design

## Context

Manifest i service worker już są (`vite-plugin-pwa`). `lib/push.ts` ma `isIos` i `isStandalone`, `lib/androidApp.ts` rozpoznaje Czyżyk Connect, a `IosInstructions` opisuje kroki na iPhonie, ale z nagłówkiem o powiadomieniach. Przeglądarki oparte na Chromium zgłaszają możliwość instalacji zdarzeniem `beforeinstallprompt`, zwykle raz i wcześnie.

## Goals / Non-Goals

**Goals:** jeden komponent dla logowania i Ustawień, bez nowej zależności.

**Non-Goals:** wykrywanie instalacji na innych urządzeniach rodziny.

## Decisions

- **Nasłuch `beforeinstallprompt` włączany w `main.tsx` przed startem Reacta; zdarzenie trzyma moduł `lib/install.ts`.** Alternatywa: nasłuch w komponencie – zdarzenie przepada, zanim rodzic wejdzie do Ustawień.
- **Komponent czyta stan przez `useSyncExternalStore`.** Alternatywa: kontekst Reacta – kolejny dostawca dla jednej wartości.
- **Zdarzenie jest zużywane po jednym stuknięciu, a przycisk znika do następnego zgłoszenia lub `appinstalled`.** Alternatywa: przycisk zostaje – drugie stuknięcie nic by nie robiło, bo przeglądarka pozwala użyć zdarzenia raz.
- **`preventDefault()` na zdarzeniu, żeby Chrome nie pokazywał własnego paska obok przycisku.** Alternatywa: zostawić oba – dwie zachęty naraz.
- **`IosInstructions` dostaje wariant bez zdań o powiadomieniach.** Alternatywa: druga kopia instrukcji – rozjadą się przy zmianach iOS.
- **Na logowaniu przycisk jest drugorzędny i przypięty do dołu ekranu, poza wyśrodkowaną kolumną.** Logo zostaje wtedy w tym samym miejscu co na ekranie startowym ze zmiany `czyzyk-na-okazje`. Alternatywa: przycisk w kolumnie – logo przeskakuje.
- **W Ustawieniach przycisk jest na górze.** Alternatywa: na dole – rodzice go nie znajdą.
- **Na stronie głównej baner obok banera powiadomień, w tym samym stylu i z „Nie teraz” na 30 dni.** Rodzic z aktywną sesją nie widzi ekranu logowania, a do Ustawień zagląda rzadko. Alternatywa: baner na każdej stronie – powtarza się przy każdym przejściu.
- **Baner instalacji stoi nad banerem powiadomień.** Alternatywa: pokazywać jeden naraz – powiadomienia czekałyby na decyzję o instalacji.
- **Na iPhonie bez banera instalacji.** Baner powiadomień prowadzi tam już do tej samej instrukcji. Alternatywa: oba – dwie prośby o to samo.

## Risks / Trade-offs

- [Przeglądarka zgłasza możliwość instalacji z opóźnieniem albo wcale] → przycisk pojawia się dopiero po zgłoszeniu; menu przeglądarki działa jak dotąd.
- [Czyżyk zainstalowany, ale otwarty w karcie] → Chromium zwykle nie zgłasza wtedy instalacji, więc przycisku nie ma; na iPhonie nie da się tego wykryć i przycisk zostaje.
- [Zmiana dotyka `LoginPage` tak jak `czyzyk-na-okazje`] → wdrożenie po scaleniu tamtej zmiany.
