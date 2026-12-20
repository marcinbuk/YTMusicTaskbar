# Chrome Web Store listing

Copy these texts into the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) → **Store listing**. The short summary comes from `manifest.json` (`extDescription` in `_locales`), so it changes when a new package is uploaded.

- **Category:** Productivity → Tools
- **Language:** English only for now. The Polish name and summary come from the package. To add the Polish description and screenshots later, switch **Current editing language** to Polish.
- **Screenshots (1280×800):** `store-1` to `store-4` in this order: taskbar, lyrics, download, versions. Use the `-en` files for English and for **Screenshots for all languages**, and the Polish ones (`pasek`, `tekst`, `pobierz`, `wersje`) for the Polish listing. They are built around real screenshots; the lyrics in them are blurred for copyright.
- **Small promo tile (440×280)** and **marquee (1400×560):** `promo-tile-440x280.png` and `promo-marquee-1400x560.png`
- **Promo video:** a YouTube link (Public or Unlisted) to the demo recording
- **Homepage:** `https://marcinbuk.github.io/YTMusicTaskbar/`
- **Support:** `https://github.com/marcinbuk/YTMusicTaskbar/issues` (the store checks that this address opens without signing in, and the new-issue form asks for a GitHub sign-in)
- **Few brand names:** name at most a few services, inside a sentence. The store rejected 1.1.1 as keyword spam ("Yellow Argon") for a list of 11 supported sites in the description.

## Detailed description (English)

```text
Your music and videos, one click away, right on the Windows taskbar.

YTMusicTaskbar Bridge connects the media playing in your browser to the free YTMusicTaskbar widget for Windows 10 and 11. See what's playing and control it from the taskbar, without hunting for the right tab.

★ WHAT YOU GET
• Now playing on your taskbar: title, artist and progress from YouTube Music, YouTube, Spotify and other music and video sites.
• Play, pause, skip, seek and change the volume without leaving your game, document or call.
• Picture-in-Picture from the taskbar: keep a video or stream in a small window while you work.
• Smart pausing: the YouTube Music app pauses when a video or stream starts and comes back when it ends.
• Queues and playlists in a popup above the taskbar, with search.
• Live lyrics for YouTube Music songs: hover over the title to see the line being sung.
• Album art as your wallpaper while music plays (you can turn it off).

★ NEW IN 1.1
• Widget not installed yet? The popup shows a Download button that gets the newest installer in one click.
• Up to date at a glance: the popup checks the extension and the widget versions for you.
• Report a bug, suggest an idea or ask for help in two clicks. The form opens with your versions filled in.
• Available in English and Polish.

★ GET STARTED IN A MINUTE
1. Add this extension.
2. Click its icon and press Download.
3. Run the installer. The widget appears on your taskbar and the extension connects by itself.

★ PRIVATE BY DESIGN
• Playback data stays on your PC: the extension talks only to the widget on 127.0.0.1.
• No account, no ads, no tracking, no analytics.
• It runs only on the media sites it supports and can't read other pages.
• Free and open source (MIT license): github.com/marcinbuk/YTMusicTaskbar

Requires Windows 10 or 11 (64-bit) and the free YTMusicTaskbar app. Works in Google Chrome and Microsoft Edge.

Like it? A rating here helps other people find it. Found a problem? Use "Report a bug" in the extension's popup.
```

## Opis szczegółowy (polski)

```text
Twoja muzyka i filmy na wyciągnięcie ręki, prosto na pasku zadań Windows.

YTMusicTaskbar Bridge łączy to, co gra w przeglądarce, z darmowym widżetem YTMusicTaskbar dla Windows 10 i 11. Widzisz, co leci, i sterujesz tym z paska zadań, bez szukania właściwej karty.

★ CO DOSTAJESZ
• Co gra, prosto na pasku zadań: tytuł, wykonawca i postęp z YouTube Music, YouTube, Spotify i innych serwisów z muzyką i filmami.
• Pauza, następny, przewijanie i głośność bez wychodzenia z gry, dokumentu czy rozmowy.
• Obraz w obrazie (PiP) z paska zadań: film albo stream w małym okienku, gdy pracujesz.
• Sprytna pauza: aplikacja YouTube Music pauzuje, gdy startuje film lub stream, i wraca, gdy się skończy.
• Kolejka i playlisty w okienku nad paskiem zadań, z wyszukiwarką.
• Tekst piosenki na żywo dla YouTube Music: najedź na tytuł i zobacz śpiewany wers.
• Okładka jako tapeta, gdy gra muzyka (można wyłączyć).

★ NOWOŚCI W 1.1
• Nie masz jeszcze widżetu? Okienko rozszerzenia pokaże przycisk Pobierz, który jednym kliknięciem ściąga najnowszy instalator.
• Od razu widać, czy rozszerzenie i widżet są aktualne.
• Zgłoś błąd, zaproponuj pomysł albo poproś o pomoc w dwa kliknięcia. Formularz otwiera się z wpisanymi wersjami.
• Po polsku i po angielsku.

★ START W MINUTĘ
1. Dodaj to rozszerzenie.
2. Kliknij jego ikonę i naciśnij Pobierz.
3. Uruchom instalator. Widżet pojawi się na pasku zadań, a rozszerzenie połączy się samo.

★ PRYWATNOŚĆ OD POCZĄTKU
• Dane o odtwarzaniu zostają na Twoim komputerze: rozszerzenie rozmawia tylko z widżetem pod 127.0.0.1.
• Bez konta, reklam, śledzenia i analityki.
• Działa tylko na obsługiwanych serwisach i nie czyta innych stron.
• Darmowe i otwarte (licencja MIT): github.com/marcinbuk/YTMusicTaskbar

Wymaga Windows 10 lub 11 (64-bit) i darmowej aplikacji YTMusicTaskbar. Działa w Google Chrome i Microsoft Edge.

Podoba Ci się? Ocena tutaj pomaga innym je znaleźć. Coś nie działa? Użyj „Zgłoś błąd” w okienku rozszerzenia.
```
