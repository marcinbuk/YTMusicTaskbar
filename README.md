# YTMusicTaskbar

Kompaktowy widżet paska zadań Windows 10/11 dla **YouTube Music** oraz odtwarzaczy w przeglądarce (**YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix** i inne) — z pełną kolejką, playlistami, polubionymi, kontekstową wyszukiwarką, dynamiczną tapetą z okładki, **Studiem Tapet z Watchlisty**, trybem Obraz w obrazie (PiP), automatycznymi aktualizacjami oraz opcjonalną integracją z **Kodi / Elementum**.

## Instalacja (1 plik)

1. Pobierz najnowszy instalator **`YTMusicTaskbar-Setup.exe`** z zakładki [**Releases**](https://github.com/marcinbuk/YTMusicTaskbar/releases).
2. Uruchom pobrany plik, wybierz ustawienia tapet (oraz opcjonalnie **Kodi + PiP + Elementum**) i kliknij **Zainstaluj**.

Instalator zrobi wszystko automatycznie w jednej spójnej wersji komponentów:
- doinstaluje brakujące programy (Rainmeter x64, Node.js, YouTube Music),
- zainstaluje widżet, wszystkie własne wtyczki DLL (x64) oraz wymaganą wtyczkę **`WebNowPlaying.dll` (x64)** ([keifufu/WebNowPlaying-Rainmeter](https://github.com/keifufu/WebNowPlaying-Rainmeter), MIT — dopasowaną do 64-bitowego Rainmetera),
- skonfiguruje YouTube Music do pracy w tle, włączy autostart oraz zainstaluje **Studio Tapet**,
- po zaznaczeniu opcji **Kodi** doinstaluje Kodi (jeśli brak), dodatek **Obraz w obrazie (PiP)**, włączy JSON-RPC TCP (`9090`) i opcjonalnie zainstaluje **Elementum + Elementum Burst + TMDb Helper + player Elementum**,
- od razu uruchomi widżet na pasku zadań.

> **Pierwsze uruchomienie YouTube Music:** jeśli nie byłeś wcześniej zalogowany w aplikacji YouTube Music, po instalacji otworzy się okno logowania. Zaloguj się na swoje konto Google i zamknij okno przyciskiem **X** — od tego momentu aplikacja będzie działać w tle.

## Automatyczne aktualizacje

Skórka, mostek, wtyczki DLL, Studio Tapet i dodatek Kodi są wydawane razem jako jedna zsynchronizowana paczka (`version.json`).
- Aplikacja automatycznie sprawdza nowe wydania w GitHub Releases, **weryfikuje sumę kontrolną SHA-256** instalatora i aktualizuje wszystkie składniki naraz bez utraty Twojego `Settings.inc` (nie przerywa grającej muzyki ani filmu).
- Tryb aktualizacji możesz zmienić w `Settings.inc` (`AutoUpdate=Auto` / `Prompt` / `Off`) lub sprawdzić ręcznie przez **PPM na widżet → Check for Updates**.

## Tapety z okładek i Studio Tapet (Watchlista IMDb / Filmy / Gry)

Widżet automatycznie zmienia tapetę pulpitu Windows:
- **Gdy gra muzyka:** wyświetla okładkę aktualnego utworu (domyślnie tryb **Ambient** — rozmyte tło dopasowane do kolorów okładki + ostra okładka na środku; dostępne też `Center`, `Fill`, `Off`).
- **Gdy muzyka jest zatrzymana / na starcie Windows:** wyświetla losową tapetę z Twojego folderu tapet rezerwowych (domyślnie co 30 min) albo wraca do zwykłej tapety Windows, jeśli folder jest pusty.

Kliknij **prawym przyciskiem myszy na widżet**, aby szybko zmienić ustawienia:
- **Cover Art Wallpaper: On / Off** — włącz / wyłącz tapetę z okładki,
- **Next Fallback Wallpaper** — kolejna losowa tapeta z folderu,
- **Choose Fallback Wallpaper Folder...** — wybór własnego folderu z tapetami,
- **Watchlist Wallpapers Studio** — otwiera lokalne **Studio Tapet** (bez kluczy API): wgraj `watchlist.csv` z IMDb albo wpisz dowolny film, serial lub grę, wybieraj tapety Full HD / 4K z 13 źródeł i połącz folder z widżetem jednym kliknięciem.

## Kodi + Obraz w obrazie (PiP) + Elementum

- Podczas instalacji zaznacz **Kodi + Obraz w obrazie (PiP)** (oraz opcjonalnie podkomponent **Elementum + Elementum Burst + TMDb Helper**).
- Możesz też uruchomić instalację lub naprawę pakietu Kodi w dowolnym momencie ze skrótu w Menu Start: **YTMusicTaskbar → Zainstaluj lub napraw Kodi + PiP + Elementum**.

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
- **Odinstalowanie:** Windows **Ustawienia → Aplikacje → Zainstalowane aplikacje → YTMusicTaskbar → Odinstaluj**.

## Prywatność i licencja

- Cała komunikacja odtwarzacza odbywa się lokalnie (`127.0.0.1`), bez telemetrii ([Polityka prywatności](PRIVACY.md)).
- Projekt udostępniany na licencji **MIT** ([LICENSE](LICENSE), zależności firm trzecich: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), kody źródłowe i kompilacja wtyczek DLL: [plugins/src/README.md](plugins/src/README.md)).
