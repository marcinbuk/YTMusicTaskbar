# YTMusicTaskbar

Kompaktowy widżet paska zadań Windows 10/11 dla **YouTube Music** oraz odtwarzaczy w przeglądarce (**YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix** i inne) — z pełną kolejką, playlistami, polubionymi, wyszukiwarką, tapetą z okładki, trybem Obraz w obrazie (PiP) oraz opcjonalną integracją z **Kodi / Elementum**.

## Instalacja

1. Pobierz najnowszy instalator **`YTMusicTaskbar-Setup.exe`** z zakładki [**Releases**](https://github.com/marcinbuk/YTMusicTaskbar/releases).
2. Uruchom pobrany plik i kliknij **Zainstaluj**.

Instalator zrobi wszystko automatycznie:
- doinstaluje brakujące programy (Rainmeter, Node.js, YouTube Music),
- zainstaluje widżet, wtyczki i autostart oraz skonfiguruje YouTube Music do pracy w tle,
- jeśli masz zainstalowane **Kodi**, pozwoli jednym kliknięciem dodać obsługę Obraz w obrazie (PiP) i Elementum,
- od razu uruchomi widżet na pasku zadań.

> **Pierwsze uruchomienie YouTube Music:** jeśli nie byłeś wcześniej zalogowany w aplikacji YouTube Music, po instalacji otworzy się okno logowania. Zaloguj się na swoje konto Google i zamknij okno przyciskiem **X** — od tego momentu aplikacja będzie działać w tle.

## Rozszerzenie przeglądarki (YouTube, Spotify, Twitch, Kick, PiP)

Rozszerzenie **YTMusicTaskbar Bridge** jest opcjonalne — potrzebujesz go, jeśli chcesz sterować z paska zadań także kartami w przeglądarce (YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix) i używać przycisku PiP.

Dopóki rozszerzenie nie zostanie opublikowane w Chrome Web Store / Microsoft Edge Add-ons, możesz zainstalować je w **trybie deweloperskim** (zajmuje ok. 15 sekund):

1. Na końcu instalacji otworzy się okno pomocnicze z przyciskiem **Kopiuj ścieżkę** (folder `%LOCALAPPDATA%\YTMusicTaskbar\extension`).
2. Otwórz w przeglądarce `chrome://extensions` (Chrome / Brave / Opera) lub `edge://extensions` (Edge) i włącz **Tryb dewelopera**.
3. Kliknij **Załaduj rozpakowane** i wklej skopiowaną ścieżkę.

## Ustawienia i odinstalowanie

- **Ustawienia widżetu:** kliknij prawym przyciskiem myszy na widżet na pasku zadań i wybierz **Widget Settings** (po zapisaniu wybierz **Fit to Taskbar**).
- **Odinstalowanie:** otwórz w Windows **Ustawienia → Aplikacje → Zainstalowane aplikacje**, znajdź **YTMusicTaskbar** i kliknij **Odinstaluj**.

## Prywatność

Widżet i rozszerzenie nie zbierają ani nie wysyłają żadnych danych na zewnętrzne serwery — cała komunikacja odbywa się wyłącznie lokalnie na Twoim komputerze ([Polityka prywatności](PRIVACY.md)).
