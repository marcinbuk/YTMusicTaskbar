# YTMusicTaskbar

Kompaktowy widżet paska zadań Windows 10/11 (Rainmeter) dla **YouTube Music (Pear Desktop)** oraz odtwarzaczy w przeglądarce (**YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix** i inne) — z pełną kolejką, playlistami, polubionymi, wyszukiwarką, tapetą z okładki, trybem Obraz w obrazie (PiP) i opcjonalną integracją z **Kodi / Elementum**.

## Szybka instalacja (1 plik)

1. Pobierz najnowszy plik **`YTMusicTaskbar-Setup-v*.exe`** z zakładki [**Releases**](https://github.com/marcinbuk/YTMusicTaskbar/releases).
2. Uruchom instalator i kliknij **Zainstaluj**.

Instalator automatycznie:
- sprawdza i (za zgodą) doinstalowuje brakujące wymagania przez `winget` (**Rainmeter**, **Node.js LTS**, **YouTube Music / Pear Desktop**),
- instaluje skórkę Rainmeter (zachowując Twój `Settings.inc` przy aktualizacjach), mostek Node.js i wszystkie wymagane wtyczki 64-bitowe (w tym `WebNowPlaying.dll`),
- **automatycznie patchuje Pear Desktop (`app.asar`)** czystym skryptem `bridge/patch_pear_asar.mjs` (z kopią zapasową `app.asar.orig`), włącza lokalne API (`127.0.0.1:26538`) i uruchamia aplikację dyskretnie w tle,
- konfiguruje autostart mostka, uruchamia Rainmeter i od razu aktywuje widżet na pasku zadań,
- wykrywa obecność Kodi i opcjonalnie instaluje dodatek PiP (`script.obrazwobrazie`) oraz player Elementum dla TMDb Helper,
- dodaje wpis w **Zainstalowane aplikacje** z pełnym deinstalatorem (przywracającym oryginalny `app.asar.orig`).

> **Pierwsze uruchomienie YouTube Music:** jeśli instalujesz Pear Desktop po raz pierwszy i nie jesteś zalogowany, instalator jednorazowo otworzy okno YouTube Music, abyś mógł zalogować się na swoje konto Google. Po zamknięciu okna przyciskiem **X** aplikacja schowa się w tle.

## Rozszerzenie przeglądarki (**YTMusicTaskbar Bridge**)

Rozszerzenie w katalogu `extension/ytmusic-taskbar-bridge/` odpowiada za sterowanie odtwarzaczami w przeglądarce (YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix itd.), kolejki/playlisty/streamy na żywo, automatyczne pauzowanie muzyki oraz przycisk PiP na pasku zadań.

- **Wersja do Chrome Web Store / Microsoft Edge Add-ons:** gotowa paczka `YTMusicTaskbar-Bridge-v*.zip` jest dołączana do każdego wydania w [**Releases**](https://github.com/marcinbuk/YTMusicTaskbar/releases) (instrukcja publikacji w sklepie: [`extension/STORE_PUBLISHING.md`](extension/STORE_PUBLISHING.md)).
- **Szybkie wczytanie lokalne (przed publikacją w sklepie):** na końcu instalacji otwiera się strona pomocnicza z przyciskiem kopiowania ścieżki do folderu `%LOCALAPPDATA%\YTMusicTaskbar\extension` — wystarczy włączyć **Tryb dewelopera** w `chrome://extensions` lub `edge://extensions` i wybrać **Załaduj rozpakowane**.

## Zawartość repozytorium

- `installer/` — jednoplikowy instalator Windows (Inno Setup 6), skrypty konfiguracji i deinstalacji.
- `skin/` — skórka Rainmeter i podskórki (kolejka, Kodi, streamy, podpowiedzi, głośność).
- `bridge/` — mostek Node.js (`ytm_pear_bridge.mjs`, `ytm_extras.mjs`), automatyczny patcher Pear Desktop (`patch_pear_asar.mjs` + `pear_asar_patches.json`), skrypty PowerShell i launchery.
- `plugins/` — skompilowane 64-bitowe wtyczki Rainmeter (`YTMQueue21.dll`, `TaskbarTop6.dll`, `YTMWall7.dll`, `YTMKeySkip.dll`, `YTMSeek.dll`).
- `extension/ytmusic-taskbar-bridge/` — samodzielne rozszerzenie MV3 gotowe do publikacji w Chrome Web Store i Edge Add-ons.
- `kodi/` — dodatek Obraz w obrazie (`script.obrazwobrazie`) oraz player Elementum dla TMDb Helper.
- `.github/workflows/release.yml` — automatyczne budowanie `YTMusicTaskbar-Setup-v*.exe` oraz `YTMusicTaskbar-Bridge-v*.zip` w GitHub Actions.

## Budowanie instalatora i rozszerzenia

### Automatycznie na GitHubie (zalecane)
Wypchnij tag wersji (np. `git tag v2.1.0 && git push origin v2.1.0`) albo uruchom workflow **Build & Release Installer** ręcznie w zakładce **Actions** — GitHub Actions sam zbuduje `.exe`, `.zip` i sumy `SHA256SUMS.txt`.

### Lokalnie na Windows
```powershell
# Sama paczka rozszerzenia (.zip do Chrome Web Store / Edge Add-ons):
powershell -ExecutionPolicy Bypass -File .\extension\build_extension.ps1

# Kompletny instalator .exe (wymaga Inno Setup 6: winget install JRSoftware.InnoSetup):
powershell -ExecutionPolicy Bypass -File .\installer\build_installer.ps1 -Version 2.1.0
```

## Prywatność i licencja

- Polityka prywatności rozszerzenia: [`PRIVACY.md`](PRIVACY.md) — zero telemetrii, zero zewnętrznych serwerów, cała komunikacja odbywa się wyłącznie lokalnie po `127.0.0.1`.
- Plik `skin/@Resources/Settings.inc` w repozytorium nie zawiera klucza TMDb ani prywatnych ścieżek.
- Rozszerzenie `YTMusicTaskbar Bridge` oraz wtyczka `WebNowPlaying.dll` korzystają z komponentów na licencji **MIT** ([`keifufu/WebNowPlaying`](https://github.com/keifufu/WebNowPlaying), [`keifufu/WebNowPlaying-Rainmeter`](https://github.com/keifufu/WebNowPlaying-Rainmeter)).
