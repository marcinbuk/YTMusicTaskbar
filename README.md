# YTMusicTaskbar

Zestaw narzędzi dla Windows łączący YouTube Music z paskiem zadań Rainmeter. Repozytorium zawiera też rozszerzenie WebNowPlaying z poprawkami, własne wtyczki Rainmeter oraz dodatki do Kodi.

## Zawartość

- `skin/` — skórka Rainmeter i jej podskórki: kolejka, Kodi, streamy, podpowiedzi i głośność.
- `bridge/` — mostek Node.js, skrypty PowerShell, launchery i narzędzia konfigurujące.
- `plugins/` — skompilowane wtyczki Rainmeter dla Windows.
- `extension/WebNowPlaying-poprawka/` — rozszerzenie Chromium w wersji do wczytania lokalnego.
- `kodi/` — dodatek Obraz w obrazie oraz player Elementum dla TMDb Helper.

## Wymagania

- Windows 10 lub 11.
- Rainmeter.
- Node.js dostępny w `PATH` albo w jednym ze standardowych katalogów wykrywanych przez `bridge/ytm_pear_bridge.vbs`.
- YouTube Music Desktop App. Skrypty zakładają domyślną instalację w `%LOCALAPPDATA%\Programs\youtube-music`.
- Kodi i TMDb Helper/Elementum są potrzebne tylko do funkcji Kodi.

## Instalacja

1. Skopiuj folder `skin/` jako `YTMusicTaskbar` do folderu skórek Rainmeter, zwykle `%USERPROFILE%\Documents\Rainmeter\Skins\YTMusicTaskbar`.
2. Skopiuj zawartość `bridge/` do `%APPDATA%\Rainmeter`.
3. Skopiuj pliki z `plugins/` do `%APPDATA%\Rainmeter\Plugins`, a następnie odśwież Rainmeter.
4. W `skin/@Resources/Settings.inc` ustaw własne opcje. Klucz `TmdbApiKey` jest pusty; wpisz własny klucz TMDb lokalnie, jeśli chcesz korzystać z metadanych. Nie commituj klucza API.
5. W Chrome lub Edge otwórz stronę rozszerzeń, włącz tryb deweloperski i wybierz **Wczytaj rozpakowane**. Wskaż `extension/WebNowPlaying-poprawka/`.
6. Opcjonalnie skopiuj `kodi/script.obrazwobrazie/` do folderu dodatków Kodi i plik `kodi/players/elementum.json` do folderu playerów TMDb Helper.
7. Wczytaj skórkę w Rainmeter. Mostek wygeneruje lokalny `@Resources/KodiData.inc` podczas pracy.

## Uwaga o skryptach Pear Desktop

`bridge/AktywujPlaylisty.cmd` oczekuje pliku `app.asar.patched` w zasobach YouTube Music Desktop App. Ta zmodyfikowana paczka aplikacji nie jest częścią repozytorium.

## Prywatność

Plik `Settings.inc` w repozytorium nie zawiera lokalnego klucza TMDb ani osobistej ścieżki do tapet. Logi, historia odtwarzania, pamięć podręczna, wygenerowane dane Kodi i kopie zapasowe są pomijane przez `.gitignore`.