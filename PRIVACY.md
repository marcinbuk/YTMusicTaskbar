# Polityka prywatności / Privacy Policy — YTMusicTaskbar & YTMusicTaskbar Bridge

*Ostatnia aktualizacja / Last updated: 2026-12-16*

## 1. Zero telemetrii / Zero Telemetry
Widżet **YTMusicTaskbar** oraz rozszerzenie przeglądarki **YTMusicTaskbar Bridge** działają lokalnie na Twoim komputerze (`127.0.0.1`). Nie zbieramy, nie śledzimy ani nie sprzedajemy żadnych danych osobowych, historii przeglądania, haseł ani danych logowania.

## 2. Zakres uprawnień rozszerzenia przeglądarki
Rozszerzenie **YTMusicTaskbar Bridge** uruchamia się **wyłącznie** na 16 jawnie wskazanych domenach multimedialnych (YouTube, YouTube Music, Spotify, SoundCloud, Twitch, Kick, Netflix, Apple Music, Deezer, Tidal, Bandcamp, Pandora, Radio Addict, VK, Yandex Music) — **nie używa** szerokiego uprawnienia `<all_urls>` ani `*://*/*`. Komunikuje się wyłącznie z lokalnymi portami `127.0.0.1:8974` i `127.0.0.1:8975`.

## 3. Opcjonalne połączenia sieciowe aplikacji desktopowej
- **Automatyczne sprawdzanie aktualizacji (`AutoUpdate`):** raz na 12 godzin (lub ręcznie przez *Check for Updates*) aplikacja wykonuje publiczne żądanie `GET` do GitHub Releases (`api.github.com/repos/marcinbuk/YTMusicTaskbar/releases/latest`) i przed instalacją weryfikuje sumę kontrolną `SHA-256`. Można wyłączyć w `Settings.inc` (`AutoUpdate=Off`).
- **Studio Tapet:** pobiera obrazy z publicznych źródeł wyłącznie wtedy, gdy ręcznie wyszukujesz tapety dla wybranego tytułu.
- **Zgłaszanie błędów / wysyłanie logów (`Report Bug / Send Logs...`):** w pełni dobrowolne (uruchamiane wyłącznie na żądanie użytkownika). Skrypt automatycznie usuwa z logów nazwę użytkownika Windows (`C:\Users\<USER>`), klucz `TmdbApiKey`, ścieżkę folderu tapet oraz tokeny/hasła, po czym otwiera podgląd zgłoszenia na GitHubie — żadne dane nie są wysyłane bez Twojego kliknięcia **Create / Submit**.
- **Opcjonalne pobieranie dodatków Kodi:** pobierane bezpośrednio z oficjalnych repozytoriów GitHub (Elementum, Elementum Burst, TMDb Helper) wyłącznie po zaznaczeniu opcji Kodi w instalatorze.

## 4. Kontakt
Pytania dotyczące prywatności można zgłaszać w zakładce Issues: https://github.com/marcinbuk/YTMusicTaskbar/issues
