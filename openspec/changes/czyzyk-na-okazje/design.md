# Design

## Context

`Logo.tsx` pokazuje `/mark.svg`, `LoginPage` `/logo.svg`, a `App.tsx` w stanie `loading` sam napis. Czapka Mikołaja jest wrysowana w te pliki oraz w `icon.svg` i ikony PNG. Grafiki okazji powstają ze skryptu `docs/logo/okazje/generate.mjs` na podstawie bazowych logo.

## Goals / Non-Goals

**Goals:** jedno miejsce z kalendarzem okazji; dodanie okazji to jeden wpis i jeden komplet grafik.

**Non-Goals:** konfiguracja okazji w bazie lub panelu admina.

## Decisions

- **Wybór w przeglądarce, z dnia liczonego przez `warsawDay`.** Czysta funkcja `birdFor(day)` w `lib/bird.ts`. Alternatywa: podmiana plików przy wdrożeniu – wymaga wdrożenia dokładnie w danym dniu.
- **Osobne pliki SVG w `public/bird/` (`mark-`, `mark-moving-`, `logo-`, `start-` + wersja).** Alternatywa: SVG wbudowane w Reacta – ok. 250 KB w głównym pakiecie i kolizje identyfikatorów filtrów.
- **Skrypt zapisuje grafiki od razu do `apps/pwa/public/bird`; robocze kopie z `docs/logo/okazje` znikają.** Alternatywa: kopie w obu miejscach – łatwo się rozjadą.
- **Grafiki w pamięci podręcznej PWA (`includeAssets`).** Ekran ładowania działa wtedy od razu i bez sieci. Alternatywa: pobieranie na żądanie – grafika pojawiałaby się po zakończeniu ładowania.
- **Animacja w CSS wewnątrz SVG.** Alternatywa: biblioteka animacji lub Lottie – zbędna zależność.
- **Przy ograniczeniu ruchu aplikacja sama wybiera nieruchome `logo-*` i `mark-*`.** Alternatywa: samo `prefers-reduced-motion` w SVG – w teście w Chromium nie zadziałało dla SVG wstawionego jako `<img>`.
- **Płótno `start-*` jest 1,5 raza większe od logo i ma ten sam środek.** Ptak nadlatuje spoza logo. Alternatywa: płótno wielkości logo – ptak ucinany na krawędzi.
- **Podskok co 10 s, między nimi tylko mruganie.** Alternatywa: co 1,6 s – nerwowe przy dłuższym czekaniu.
- **Ekran startowy i logowanie to jeden komponent (`LoginPage`, `starting`).** Obrazek zostaje tym samym elementem, więc logo nie przeskakuje, a lądowanie nie zaczyna się od nowa. Alternatywa: dwa komponenty o tym samym układzie – lądowanie mogłoby się powtórzyć.
- **Logowanie nie czeka na lądowanie.** Czyżyk ląduje nad działającym już przyciskiem.
- **Ruch w nagłówku trwa cały czas** (decyzja Darka). Alternatywa: 5 s po otwarciu – mniej rozprasza, ale animacji łatwo nie zauważyć.
- **W nagłówku kilka dużych płatków zamiast wielu małych.** Znak ma tam ok. 36 px szerokości i małe płatki giną. Płatki na dużym logo też są większe i mają ciemniejszy obrys, bo na beżowym tle nie było ich widać.
- **Czekanie na koniec lądowania raz dziennie, z datą w `localStorage`.** Zainstalowana aplikacja ma własny klucz, bo na Androidzie dzieli `localStorage` ze stroną w Chrome. Bez dostępu do `localStorage` aplikacja nie czeka. Alternatywy: czekanie zawsze – ponad sekunda straty przy każdym otwarciu; nigdy – przy szybkim starcie nikt nie zobaczy lądowania.
- **Odświeżenie, gdy nowy service worker przejmie stronę, tylko do 15 s od otwarcia, przed pierwszym dotknięciem i nie przy powrocie z logowania Google.** Alternatywy: odświeżanie zawsze – przerwałoby pisanie; brak – pierwsze otwarcie po wdrożeniu pokazuje starą wersję.
- **Ikony aplikacji przywrócone z wersji sprzed czapki.** Alternatywa: ikona zależna od daty – system telefonu odświeża ikonę w nieprzewidywalnym czasie.

## Risks / Trade-offs

- [Pamięć podręczna PWA rośnie o ok. 350 KB] → pobierane raz, w tle.
- [Aplikacja otwarta przez północ pokazuje starą wersję] → zmieni się przy następnym odświeżeniu widoku; bez osobnego zegara.
- [Ikona na telefonach może wrócić do zwykłej z opóźnieniem] → zależy od systemu, bez wpływu na działanie.
- [Przy kolejnym, szybkim uruchomieniu animacja urywa się w locie] → pasy malują się od pierwszej klatki, więc wygląda to jak krótkie przejście.
