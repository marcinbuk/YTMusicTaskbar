# YTMusicTaskbar

Kompaktowy widżet paska zadań Windows 10/11 dla **YouTube Music** oraz odtwarzaczy w przeglądarce (**YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix** i inne) — z pełną kolejką, playlistami, polubionymi, kontekstową wyszukiwarką, tapetą z okładki piosenki albo miniatury filmu, trybem Obraz w obrazie (PiP), automatycznymi aktualizacjami oraz opcjonalną integracją z **Kodi / Elementum**.

## Instalacja (1 plik)

1. Pobierz najnowszy instalator **`YTMusicTaskbar-Setup.exe`** z zakładki [**Releases**](https://github.com/marcinbuk/YTMusicTaskbar/releases).
2. Uruchom pobrany plik, wybierz styl tapety (oraz opcjonalnie **Kodi + PiP + Elementum**) i kliknij **Zainstaluj**.

Instalator zrobi wszystko automatycznie w jednej spójnej wersji komponentów:
- doinstaluje brakujące programy (Rainmeter x64, Node.js, YouTube Music),
- zainstaluje widżet, wszystkie własne wtyczki DLL (x64) oraz wymaganą wtyczkę **`WebNowPlaying.dll` (x64)** ([keifufu/WebNowPlaying-Rainmeter](https://github.com/keifufu/WebNowPlaying-Rainmeter), MIT — dopasowaną do 64-bitowego Rainmetera),
- skonfiguruje YouTube Music do pracy w tle i włączy autostart,
- po zaznaczeniu opcji **Kodi** doinstaluje Kodi (jeśli brak) i dodatek **Obraz w obrazie (PiP)**, włączy w Kodi sterowanie z tego komputera (port `9090`) i dodatki z nieznanych źródeł, a opcjonalnie zainstaluje **Elementum + Elementum Burst + TMDb Helper + player Elementum**,
- od razu uruchomi widżet na pasku zadań.

> **Pierwsze uruchomienie YouTube Music:** jeśli nie byłeś wcześniej zalogowany w aplikacji YouTube Music, po instalacji otworzy się okno logowania. Zaloguj się na swoje konto Google i zamknij okno przyciskiem **X** — od tego momentu aplikacja będzie działać w tle.

## Automatyczne aktualizacje

Skórka, mostek, wtyczki DLL i dodatek Kodi są wydawane razem jako jedna zsynchronizowana paczka (`version.json`).
- Aplikacja automatycznie sprawdza nowe wydania w GitHub Releases, **weryfikuje sumę kontrolną SHA-256** instalatora i aktualizuje wszystkie składniki naraz bez utraty Twoich plików `Settings.inc` i `Local.inc` (nie przerywa grającej muzyki ani filmu).
- Tryb aktualizacji możesz zmienić w `Settings.inc` (`AutoUpdate=Auto` / `Prompt` / `Off`) lub sprawdzić ręcznie przez **PPM na widżet → Check for Updates**.

## Tapeta z okładki lub miniatury

Gdy gra muzyka, widżet ustawia na pulpicie okładkę piosenki, a gdy oglądasz film albo stream, jego miniaturę. Po zapauzowaniu wraca Twoja tapeta Windows, zapamiętana przy pierwszym uruchomieniu widżetu. Filmy i streamy z przeglądarki wymagają [rozszerzenia](#rozszerzenie-przeglądarki-youtube-spotify-twitch-kick-pip).

Styl wybierasz w instalatorze, a później w `Settings.inc` (`WallpaperMode`):
- `Ambient` — rozmyte tło w kolorach okładki i ostra okładka na środku (domyślnie),
- `Center` — sama okładka na ciemnym tle,
- `Fill` — okładka na cały ekran,
- `Off` — tapeta z okładki wyłączona.

Żeby szybko ją włączyć lub wyłączyć, kliknij **prawym przyciskiem myszy na widżet → Cover Art Wallpaper: On / Off**.

## Kodi i obraz w obrazie (PiP)

Dodatek **Picture-in-Picture (PiP)** zmienia okno Kodi w małe okienko z samym filmem. Zostaje ono nad innymi programami, więc możesz oglądać i robić w tym czasie coś innego. Działa w Kodi na Windows.

**Włączanie:** naciśnij **Ctrl+Alt+P** (na polskiej klawiaturze też prawy Alt+P) albo kliknij przycisk PiP na widżecie. Tak samo wracasz do zwykłego okna Kodi.

- Po najechaniu myszą pojawiają się przyciski: pauza, 10 sekund do tyłu i do przodu, wyciszenie i pasek postępu, a w serialach także następny odcinek.
- Przeciągnij obraz, żeby przesunąć okienko, albo krawędź lub róg, żeby zmienić jego rozmiar.
- W menu widżetu (PPM) masz **Kodi: Continue Watching / Search (PiP)** z listą zaczętych filmów i seriali oraz **Kodi: Search Elementum (PiP)**, czyli wyszukiwarkę. To, co stamtąd włączysz, od razu gra w okienku.

**Instalacja razem z widżetem:** zaznacz w instalatorze **Kodi + dodatek Obraz w obrazie (PiP)**, a jeśli chcesz też wyszukiwarkę, **Elementum + Elementum Burst + TMDb Helper**. Możesz to zrobić także później z Menu Start: **YTMusicTaskbar → Zainstaluj lub napraw Kodi + PiP + Elementum**.

**Sam dodatek, bez widżetu:** pobierz plik `script.obrazwobrazie-….zip` z zakładki [**Releases**](https://github.com/marcinbuk/YTMusicTaskbar/releases) i w Kodi wybierz **Dodatki → Zainstaluj z pliku zip** (Kodi poprosi o zgodę na **Nieznane źródła**). Potem uruchom Kodi ponownie.

Róg ekranu, rozmiar okienka i skrót zmienisz w Kodi: **Dodatki → Moje dodatki → Programy → Picture-in-Picture (PiP) → Konfiguruj**.

## Rozszerzenie przeglądarki (YouTube, Spotify, Twitch, Kick, PiP)

Rozszerzenie **YTMusicTaskbar Bridge** jest opcjonalne — potrzebujesz go, jeśli chcesz sterować z paska zadań także kartami w przeglądarce, korzystać z kontekstowej wyszukiwarki w danym serwisie i używać przycisku PiP. Działa **wyłącznie** na 16 jawnie wskazanych serwisach multimedialnych (bez szerokiego dostępu `*://*/*`).

Dopóki rozszerzenie nie zostanie opublikowane w Chrome Web Store / Microsoft Edge Add-ons, możesz zainstalować je w **trybie deweloperskim** (ok. 15 sekund):

1. Na końcu instalacji otworzy się okno pomocnicze z przyciskiem **Kopiuj ścieżkę** (folder `%LOCALAPPDATA%\YTMusicTaskbar\extension`).
2. Otwórz `chrome://extensions` (Chrome / Brave / Opera) lub `edge://extensions` (Edge) i włącz **Tryb dewelopera**.
3. Kliknij **Załaduj rozpakowane** i wklej skopiowaną ścieżkę.

## Zgłaszanie błędów (Wyślij logi)

Jeśli coś nie działa poprawnie, kliknij **PPM na widżet → Report Bug / Send Logs...** (albo skrót w Menu Start **Zgłoś błąd (Wyślij logi)**):
- skrypt automatycznie zbiera logi i **usuwa z nich dane prywatne** (nazwę użytkownika Windows, klucz TMDb, ścieżki prywatne, tokeny),
- zapisuje paczkę `.zip` na Pulpicie i otwiera gotowy formularz zgłoszenia na [GitHub Issues](https://github.com/marcinbuk/YTMusicTaskbar/issues).

## Ustawienia i odinstalowanie

- **Ustawienia widżetu:** PPM na widżet → **Widget Settings** (po zapisaniu wybierz **Fit to Taskbar**).
- **Własne zmiany w skórce:** wpisz je w pliku `Local.inc` obok `Settings.inc`. Wczytuje się jako ostatni i aktualizacje go nie nadpisują.
- **Odinstalowanie:** Windows **Ustawienia → Aplikacje → Zainstalowane aplikacje → YTMusicTaskbar → Odinstaluj**.

## Prywatność i licencja

- Cała komunikacja odtwarzacza odbywa się lokalnie (`127.0.0.1`), bez telemetrii ([Polityka prywatności](PRIVACY.md)).
- Projekt udostępniany na licencji **MIT** ([LICENSE](LICENSE), zależności firm trzecich: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), kody źródłowe i kompilacja wtyczek DLL: [plugins/src/README.md](plugins/src/README.md)).
