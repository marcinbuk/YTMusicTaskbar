# YTMusicTaskbar

Kompaktowy widżet paska zadań Windows 10/11 dla **YouTube Music** oraz odtwarzaczy w przeglądarce (**YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix** i inne) — z pełną kolejką, playlistami, polubionymi, kontekstową wyszukiwarką, dynamiczną tapetą z okładki, **Studiem Tapet z Watchlisty**, trybem Obraz w obrazie (PiP) oraz opcjonalną integracją z **Kodi / Elementum**.

## Instalacja

1. Pobierz najnowszy instalator **`YTMusicTaskbar-Setup.exe`** z zakładki [**Releases**](https://github.com/marcinbuk/YTMusicTaskbar/releases).
2. Uruchom pobrany plik, wybierz ustawienia tapet i kliknij **Zainstaluj**.

Instalator zrobi wszystko automatycznie:
- doinstaluje brakujące programy (Rainmeter, Node.js, YouTube Music),
- zainstaluje widżet, wtyczki, **Studio Tapet** i autostart oraz skonfiguruje YouTube Music do pracy w tle,
- ustawi tryb tapety z okładki (`Ambient`, `Center`, `Fill` lub `Off`) oraz folder tapet rezerwowych,
- jeśli masz zainstalowane **Kodi**, pozwoli jednym kliknięciem dodać obsługę Obraz w obrazie (PiP) i Elementum,
- od razu uruchomi widżet na pasku zadań.

> **Pierwsze uruchomienie YouTube Music:** jeśli nie byłeś wcześniej zalogowany w aplikacji YouTube Music, po instalacji otworzy się okno logowania. Zaloguj się na swoje konto Google i zamknij okno przyciskiem **X** — od tego momentu aplikacja będzie działać w tle.

## Tapety z okładek i Studio Tapet (Watchlista IMDb / Filmy / Gry)

Widżet automatycznie zmienia tapetę pulpitu Windows:
- **Gdy gra muzyka:** wyświetla okładkę aktualnego utworu (domyślnie tryb **Ambient** — rozmyte tło dopasowane do kolorów okładki + ostra okładka na środku; dostępne są też tryby `Center`, `Fill` oraz `Off`).
- **Gdy muzyka jest zatrzymana / na starcie Windows:** wyświetla losową tapetę z Twojego folderu tapet rezerwowych (domyślnie zmienianą co 30 minut) albo wraca do zwykłej tapety Windows, jeśli folder jest pusty.

Kliknij **prawym przyciskiem myszy na widżet** na pasku zadań, aby:
- **Cover Art Wallpaper: On / Off** — szybko włączyć lub wyłączyć tapetę z okładki,
- **Next Fallback Wallpaper** — przełączyć od razu na kolejną losową tapetę z folderu,
- **Choose Fallback Wallpaper Folder...** — wskazać dowolny własny folder z tapetami na dysku,
- **Watchlist Wallpapers Studio** — otworzyć wbudowane **Studio Tapet** (działa lokalnie w przeglądarce bez kluczy API):
  - wgraj plik **`watchlist.csv`** wyeksportowany z IMDb albo wpisz dowolny film, serial lub grę,
  - przeglądaj tapety Full HD / 4K z 13 źródeł i zapisuj wybrane jednym przyciskiem (**Spacja**),
  - połącz folder z widżetem (i opcjonalnie z pokazem slajdów Windows) jednym kliknięciem.

## Rozszerzenie przeglądarki (YouTube, Spotify, Twitch, Kick, PiP)

Rozszerzenie **YTMusicTaskbar Bridge** jest opcjonalne — potrzebujesz go, jeśli chcesz sterować z paska zadań także kartami w przeglądarce (YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix), korzystać z wyszukiwarki w danym serwisie i używać przycisku PiP.

Dopóki rozszerzenie nie zostanie opublikowane w Chrome Web Store / Microsoft Edge Add-ons, możesz zainstalować je w **trybie deweloperskim** (zajmuje ok. 15 sekund):

1. Na końcu instalacji otworzy się okno pomocnicze z przyciskiem **Kopiuj ścieżkę** (folder `%LOCALAPPDATA%\YTMusicTaskbar\extension`).
2. Otwórz w przeglądarce `chrome://extensions` (Chrome / Brave / Opera) lub `edge://extensions` (Edge) i włącz **Tryb dewelopera**.
3. Kliknij **Załaduj rozpakowane** i wklej skopiowaną ścieżkę.

## Ustawienia i odinstalowanie

- **Ustawienia widżetu:** kliknij prawym przyciskiem myszy na widżet na pasku zadań i wybierz **Widget Settings** (po zapisaniu wybierz **Fit to Taskbar**).
- **Odinstalowanie:** otwórz w Windows **Ustawienia → Aplikacje → Zainstalowane aplikacje**, znajdź **YTMusicTaskbar** i kliknij **Odinstaluj**.

## Prywatność

Widżet i rozszerzenie nie zbierają ani nie wysyłają żadnych danych na zewnętrzne serwery — cała komunikacja odbywa się wyłącznie lokalnie na Twoim komputerze ([Polityka prywatności](PRIVACY.md)). Studio Tapet pobiera obrazy wyłącznie wtedy, gdy ręcznie wyszukujesz tapety dla wybranego tytułu.
