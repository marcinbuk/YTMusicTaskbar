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
See what's playing in your browser on the Windows taskbar, and control it from there.

YTMusicTaskbar Bridge connects the media playing in your browser to the free YTMusicTaskbar widget for Windows 10 and 11, so you don't have to look for the right tab.

What you get
• Title, artist and progress on your taskbar, from YouTube Music, YouTube, Spotify and other music and video sites.
• Play, pause, skip, seek and volume without leaving your game, document or call.
• Picture-in-Picture from the taskbar: keep a video or stream in a small window while you work.
• Music that waits: the YouTube Music app pauses when a video or stream starts and comes back when it ends.
• Queues and playlists in a popup above the taskbar, with search.
• Live lyrics for YouTube Music songs: hover over the title to see the line being sung.
• Album art as your wallpaper while music plays. You can turn it off.

New in 1.2
• The popup has the same look as the widget, in dark and light mode.
• It shows how far the current song or video has played.
• All supported sites are in one list, each with its own switch.
• Search from the widget works again on Twitch, and in tabs that are open but not playing.

Get started
1. Add this extension.
2. Click its icon and press Download installer.
3. Run the installer. The widget appears on your taskbar and the extension connects by itself.

Privacy
• What you play stays on your PC. The extension passes it only to the widget, on 127.0.0.1.
• No account, no ads, no tracking, no analytics.
• It runs only on the media sites it supports and can't read other pages.
• Free and open source under the MIT license: github.com/marcinbuk/YTMusicTaskbar

Requires Windows 10 or 11 (64-bit) and the free YTMusicTaskbar app. Works in Google Chrome and Microsoft Edge.

Found a problem? Use "Report a bug" in the extension's popup. If you like it, a rating here helps other people find it.
```

## Opis szczegółowy (polski)

```text
Zobacz na pasku zadań Windows, co gra w przeglądarce, i steruj tym stamtąd.

YTMusicTaskbar Bridge łączy to, co gra w przeglądarce, z darmowym widżetem YTMusicTaskbar dla Windows 10 i 11, więc nie musisz szukać właściwej karty.

Co dostajesz
• Tytuł, wykonawca i postęp na pasku zadań: z YouTube Music, YouTube, Spotify i innych serwisów z muzyką i filmami.
• Pauza, następny, przewijanie i głośność bez wychodzenia z gry, dokumentu czy rozmowy.
• Obraz w obrazie z paska zadań: film albo stream w małym okienku, gdy pracujesz.
• Muzyka, która czeka: aplikacja YouTube Music pauzuje, gdy startuje film lub stream, i wraca, gdy się skończy.
• Kolejki i playlisty w okienku nad paskiem zadań, z wyszukiwarką.
• Tekst piosenki na żywo w YouTube Music: najedź na tytuł i zobacz śpiewany wers.
• Okładka jako tapeta, gdy gra muzyka. Można ją wyłączyć.

Nowości w 1.2
• Okienko rozszerzenia wygląda jak widżet, w trybie ciemnym i jasnym.
• Pokazuje, ile bieżącej piosenki lub filmu już minęło.
• Wszystkie obsługiwane serwisy są na jednej liście, każdy z własnym przełącznikiem.
• Wyszukiwanie z widżetu znów działa na Twitchu i w kartach, które są otwarte, ale nic nie grają.

Jak zacząć
1. Dodaj to rozszerzenie.
2. Kliknij jego ikonę i wybierz Pobierz instalator.
3. Uruchom instalator. Widżet pojawi się na pasku zadań, a rozszerzenie połączy się samo.

Prywatność
• To, czego słuchasz, zostaje na Twoim komputerze. Rozszerzenie przekazuje to tylko widżetowi, pod adresem 127.0.0.1.
• Bez konta, reklam, śledzenia i analityki.
• Działa tylko w obsługiwanych serwisach i nie czyta innych stron.
• Darmowe i otwarte, na licencji MIT: github.com/marcinbuk/YTMusicTaskbar

Wymaga Windows 10 lub 11 (64-bit) i darmowej aplikacji YTMusicTaskbar. Działa w Google Chrome i Microsoft Edge.

Coś nie działa? Użyj „Zgłoś błąd” w okienku rozszerzenia. Jeśli Ci się podoba, ocena tutaj pomoże innym je znaleźć.
```
