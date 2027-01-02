# Architecture & update plan

## Why this stack

| Need | Choice | Reason |
|---|---|---|
| Native window, low RAM | .NET 8 WinForms host + WebView2 | WebView2 ships with Windows 11, so nothing extra is bundled. WinForms loads far less than WPF or Electron. |
| UI | Svelte 5 + TypeScript + Vite | Compiles to small vanilla JS with no virtual DOM; runes give simple, explicit state. |
| AniList | Plain `fetch` GraphQL client | Apollo/urql would add weight for features we don't need. |
| Profile markdown | `marked` (+ AniList shortcuts in `lib/markdown.ts`) | AniList's `about(asHtml: true)` is only half converted (raw markdown left in centered blocks and spoilers), and the about editor needs a live preview. Rendering the raw markdown client-side, like anilist.co does, gives the profile and the preview the same output. Loaded only with the profile and editor pages. |
| Fonts | `@fontsource/mochiy-pop-one`, `nunito`, `patrick-hand`, `courier-prime` (latin subsets) | Titles, body text, handwritten notes and case numbers, all bundled for offline use. |
| Secrets | Windows DPAPI (`ProtectedData`) | The AniList token is encrypted per Windows user at rest. |
| Group watch relay | Public MQTT broker (`broker.emqx.io`) over secure WebSocket, a ~200-line MQTT 3.1.1 client in `api/watchRelay.ts` | Friends anywhere connect outward, so nobody opens a port and no Ruruka server has to run. MQTT gives retained messages (a late friend gets the current episode at once) and a last will (friends learn when the host drops). mqtt.js would add ~100 KB for the four packets used. |
| Playback | mpv + JSON IPC over a named pipe | mpv reports exact playback position, which watch tracking needs. Other players don't expose this reliably. |
| Ruruka player | The same mpv, shipped in `player/` with an isolated `--config-dir` and a Lua interface (`assets/player/scripts/ruruka-osc.lua`) | WebView2's `<video>` can't read what mpv reads (MKV, ASS…), and a web page can't be drawn over a native video surface in a normal WebView2 window. A script draws inside the video, so its bar really floats over it, and the IPC tracking stays the same. mpv is GPL: it stays a separate program, with its notice in `assets/player/licenses/`. `scripts/fetch-mpv.ps1` downloads a pinned, hash-checked build into `.tools/mpv`. |
| Discord activity | Discord's local RPC over its named pipe (`discord-ipc-0…9`), a ~150-line client in `Discord/DiscordIpcClient.cs` | The pipe is all Rich Presence needs, so the Discord SDK (a native DLL) would add weight for one command. |
| Link page (Discord button, shared links) | Static page in `site/open/`, published on GitHub Pages by `.github/workflows/pages.yml` | Discord buttons and chat apps only take http(s) links, so `ruruka://` can't be the link itself. A static page needs no server, and only `site/` is published. |
| Advanced clips (optional) | ffmpeg `essentials` build for Windows, pinned and SHA-256 checked, downloaded on request into `%LOCALAPPDATA%/Ruruka/ffmpeg` (`Capture/FfmpegService.cs`) | mpv's encoder only takes its own `--ovcopts`, so a person's own ffmpeg command (`-c:v libx265 -x265-params …`) can't run in it. ffmpeg is ~40 MB to download (7z, read by Windows 11's `tar`), so it is neither shipped nor required: clips use mpv until the person turns ffmpeg on in Settings or ticks the installer option. It stays a separate GPL program with its licence next to it. |
| Stream link | WebRTC data channel, set up through the sealed relay | Opens no port and encrypts end to end, with nothing to run online. WebView2 includes it, so there's no new dependency. STUN alone fails on some networks (see Stream below), and a TURN relay would add a server and its bandwidth bill. |

Runtime memory levers already in place: workstation non-concurrent GC in the host,
WebView2 `MemoryUsageTargetLevel.Low` while minimized, pages loaded on demand, lazy images,
`content-visibility` on long lists, and a size-capped in-memory API cache.

Measured on the setup screen (private bytes): host ≈ 13 MB, WebView2 ≈ 165 MB across its
6 processes. WebView2 sets that floor, and it's shared with other WebView2 apps on Windows 11.
Disabling SmartScreen and out-of-process UI saved only ~3 MB, so those flags aren't used.

## Scaling and visual language

**Scaling.** `MainForm.ApplyInterfaceScale` sets the WebView2 zoom from the window width in
DIPs (`Windowing/InterfaceScale.cs`). It's 0.9 below 1600, 1.0 at 1080p, 1.12–1.25 at 1440p and
1.6 at 4K. A user choice in Settings → Interface size overrides it. Zooming WebView2 itself, not
CSS `zoom`, keeps `vh` units and media queries correct. Layout widths use `clamp()` so
pages fill wide screens without stretching text lines.

**Look and feel** is « Le carnet magique de Ruruka »: the investigation notebook of a magical
girl in 1999 (see `docs/concept/`). Light by default, with a dark « carnet de nuit » (Settings →
Apparence). Every colour, font, spacing and radius lives in `web/src/styles/tokens.css` as a
camelCase custom property; the dark palette only redefines them under `prefers-color-scheme: dark`. Reuse these shared pieces rather
than inventing new ones:

| Piece | Where |
|---|---|
| Notebook backdrop (dot grid, flat pastel blobs, a few twinkling kira) | `components/Backdrop.svelte` |
| Kira star glyph | `components/Kira.svelte` |
| Kira burst on `.btn-primary` and `[data-sparkle]` | `lib/sparkle.ts` |
| Page title with yellow marker highlight + handwritten note | `components/PageHeader.svelte` |
| Section header with roman numeral star pill | `components/Section.svelte` |
| Sticker buttons, ink-outlined `.card`, ruled `.notebook-page`, washi `.tape`, `.chip` | `styles/base.css` |
| Collectible card for any media | `components/MediaCard.svelte` |
| Mashutan speech bubbles | `components/Toasts.svelte`, `components/EmptyState.svelte` |
| Illustration slot (user image or empty notebook frame) | `components/ArtSlot.svelte` |
| Decorative corner sticker from `public/art/autocollants/` | `components/Sticker.svelte` |
| Custom list washi-tape toggles + « Nouvelle liste » (lists filled by a rule are locked) | `components/CustomListPicker.svelte` |
| Progress bar of a bulk update, with the time left | `components/BulkProgressBar.svelte`, `components/bulkTime.ts` |
| Ice-cream switch for on/off settings | `components/Toggle.svelte` |
| Score picker (stars / drawn faces / slider by score format) | `components/ScoreInput.svelte` |
| Score sticker badge | `components/ScoreRing.svelte` |
| Magnifier loading | `components/LoadingState.svelte` |

Illustrations come from `Exemple/` and are resized into `web/public/art/` by
`scripts/prepare-art.ps1`; see `docs/concept/concept-art.md` for the mapping.

All motion uses `transform`/`opacity` only, and a global `prefers-reduced-motion` rule in
`base.css` turns it off.

## Layout

```
src/Ruruka.Desktop/          C# host
  Program.cs, MainForm.cs    window, WebView2 setup, navigation policy
  AppPaths.cs                %APPDATA%/%LOCALAPPDATA% locations
  Bridge/                    JSON message router between UI and host
    Modules/                 one file per area: Settings, Auth, Library, Calendar, Player, Shell
  Settings/                  settings.json persistence + token encryption
  Auth/                      AniList OAuth window
  Library/                   folder scanning, filename parsing, folder ↔ media links, change watching (LibraryWatcher)
  Calendar/                  calendar.json: personal events and anime hidden from the calendar (CalendarStore)
  Discord/                   Discord activity and session invitations: activity contents (DiscordActivity), pipe protocol (DiscordIpcClient), latest-state worker (DiscordPresence)
  Player/                    mpv discovery (MpvLocator), bundled player (PlayerChoice), process + IPC (MpvSession), watched-time maths (WatchTracker), host following (SyncCorrection), per-anime volume and subtitle (PlaybackMemory, SubtitleMemory, PlaybackPreferenceStore)
  Capture/                   capture workshop: frames and clip request (CaptureService), clip cut with mpv's encoder (ClipEncoder) or the user's ffmpeg command (FfmpegClipEncoder, presets in ClipPreset), optional ffmpeg download (FfmpegService)
  Streaming/                 group watch stream: shared file + local address (StreamService), mpv's HTTP side (LoopbackStreamServer), bytes to the UI (StreamResources)
  Windowing/                 Windows 11 title-bar theming (DWM), tray icon, Ruruka icon on the player window (WindowIcon), the player window's place (WindowGeometry), startup with Windows (StartupRegistration), ruruka:// links (RurukaLink)
  Updates/                   GitHub release check + installer download (UpdateService)
  Manga/                     read-only gateway to the manga site API chosen in Settings (MangaSiteClient): allow-listed paths, ≤ 4 requests/s
  Search/                    results of the search site chosen in Settings: pages (SearchSiteClient, ReleasePageReader), what a release name says (ReleaseDetailsReader), magnet links to the torrent program (TorrentClient, QBittorrent)

tests/Ruruka.Desktop.Tests/  xUnit: filename parsing, watch tracking
Directory.Build.targets      drops the WPF assembly the WebView2 package always references
site/                        static page behind the Discord button and shared links, published on GitHub Pages

web/src/
  main.ts, App.svelte        bootstrap, shell layout, router outlet
  styles/                    tokens.css (theme), base.css (reset + primitives)
  lib/                       helpers with no app state: bridge, router, routes, reorder, dateFields, format, html, markdown, aboutTemplate, spoilers, searchSite, folderName, titleMatch, watchCode, filterPicks, listRules, listRulePresets, releaseStatuses
  api/                       client.ts (fetch, throttle, errors), cache.ts, types.ts, anisongdb.ts (anime songs, not AniList), mangaSite.ts, searchSite.ts (every page of a search), watchRelay.ts (group watch relay)
    queries/                 GraphQL documents + typed fetchers, one file per domain
  state/                     .svelte.ts stores: session (viewer + settings), mediaList, library, playback, liveAbout, groupWatch (live sessions), sharedWatches (group watch tracking), listRules (custom list rules), listFiling (checks and fixes the list against them), siteSearch (search buttons and templates), updates, ffmpeg, toasts
  components/                UI used by 2+ features (MediaCard, Modal, ScoreBadge…); tabs/ holds the tab bar and the tab panes
  pages/<feature>/           a route's page and its private sections
```

## Dependency direction

```
pages ──▶ components ──▶ state ──▶ api ──▶ lib
   └──────────────┴────────┴──────▶ lib
```

`lib/bridge.ts` is the only file that touches `window.chrome.webview`. `lib/` may `import type`
from `api/types.ts` (pure shapes, no runtime code), but never imports runtime code from `api/`.

## Bridge contract

Request (UI → host): `{ id, method, params }`
Response (host → UI): `{ id, result }` or `{ id, error }`
Event (host → UI): `{ event, payload }`

Methods are typed in `web/src/lib/bridge.ts` (`BridgeApi`) and registered in
`src/Ruruka.Desktop/Bridge/Modules/*Module.cs`. Both sides use camelCase JSON.

| Method | Purpose |
|---|---|
| `settings.get` / `settings.update` | Public settings (no token), including interface scale and theme |
| `auth.login` / `auth.setToken` / `auth.getToken` / `auth.logout` | AniList OAuth + token storage |
| `library.scan` | Scan the library root, return folders + parsed episodes |
| `library.getLinks` / `library.setLink` / `library.removeLink` | Folder ↔ media links |
| `calendar.get` / `calendar.saveEvent` / `calendar.removeEvent` | Personal calendar events (`repeatCount` times, every `repeatEveryDays` days, optional anime and group watch `partners`). `saveEvent` adds, or replaces the event with the same id |
| `calendar.hideMedia` / `calendar.showMedia` | Anime hidden from the calendar. `showMedia` takes several ids, for the automatic cleanup |
| `player.detect` / `player.setPath` / `player.play` | Find or pick mpv, launch an episode with tracking |
| `player.screens` | The monitors (Windows device name, number, size, primary, the one Ruruka is on), for the player window setting |
| `player.followHost` / `player.releaseFromHost` | Keep this PC's player on the host's position, or stop |
| `player.applyControl` | Host: apply the pause or seek of a friend allowed to control playback, or the pause that waits for friends |
| `player.showMessage` | Write a short message over the picture |
| `capture.getFrame` | The frame the player's capture button froze, as PNG in base64 (`withSubtitles` picks the copy with the subtitles drawn). Null once the workshop closed |
| `capture.getFrameAt` | The picture at a given second, as JPEG in base64 (a one-frame mpv run, `FrameGrabber`; `withSubtitles` draws them). Shown over the workshop's frame while a clip bound is moved or typed. Null when a newer request replaced it |
| `capture.previewClip` | A small MP4 (360p, first minute at most) of the range with the chosen crop and subtitles, as base64. Null when a newer preview replaced it |
| `capture.saveClip` / `capture.cancelClip` | Asks where to save the clip (MP4 or WebM with mpv; the preset's extension with ffmpeg; the host shows the dialog), cuts it from the original file, null when cancelled. With `AppSettings.ClipEngine` = `ffmpeg` and ffmpeg downloaded, `presetId` picks the ffmpeg command, else `quality` and `format` drive mpv. Progress arrives as `capture.clipProgress` |
| `ffmpeg.status` / `ffmpeg.install` / `ffmpeg.cancelInstall` / `ffmpeg.remove` | The optional ffmpeg: is it on disk, download it (progress as `ffmpeg.progress`), stop, delete it |
| `ffmpeg.takeInstallRequest` | True once when the installer's « clips avancés » option was ticked (a flag file `install-ffmpeg.flag`); the UI then downloads ffmpeg and turns the engine on |
| `capture.discard` | Deletes the temporary frames when the workshop closes |
| `stream.share` / `stream.stopSharing` | Host: share the file its player opened. The UI never sends a path |
| `stream.play` / `stream.closeViewer` | Friend: open the local address fed by the UI and play it, or close it |
| `window.quit` | Quits for real, like the tray's « Quitter », even when the close button hides to the tray (Ctrl+click on the title bar's close button) |
| `window.takeLink` | The in-app path of a waiting `ruruka://media/{id}` or `ruruka://open/?path={path}` link, once; null otherwise. The UI asks at startup and on `window.linkOpened`, and opens it only if it matches one of its routes |
| `discord.setSession` | The session as Discord shows it: the host's code for invitations (null otherwise), the names of the others, and the episode a friend follows |
| `discord.setBrowsing` | `{ activity }`: the page or song to show on Discord (`BrowsingActivity`), null to clear. Sent only when it changes |
| `discord.takeJoinCode` | The code of an invitation accepted on this PC, once; null otherwise. The UI asks once logged in and on `discord.joinRequested` |
| `discord.acceptJoin` | Host: let in someone who asked to join from Discord |
| `shell.openUrl` | Open an http(s) link in the default browser |
| `shell.openPath` | Open a folder in Explorer or a video in its default app (nothing else, by design) |
| `shell.pickFolder` / `shell.pickFile` | Native dialogs |
| `shell.saveImage` | Save dialog for a PNG drawn by the UI (share cards). The host checks the PNG signature and a 20 MB cap. A `download` link would be a navigation, which the window sends to the browser |
| `update.check` | Latest GitHub release if newer than this build and it ships a `Ruruka-Setup-*.exe`, else null |
| `manga.get` | Read-only call to the manga site API (`/manga…`, `/manga/{id}/feed`, `/at-home/server/{id}`). That API sends no CORS headers, so the host fetches it |
| `search.getPage` | `{ url, titles }`: one results page of the search site from Settings, each release with what its name says (see Searches). Other sites are refused; `titles` keep the anime's own numbers from being read as episodes |
| `search.openMagnets` | `{ magnets, folderName }`: hands magnet links to the torrent program of this PC. True when they are saved in that folder of the library, which only qBittorrent allows (null: the program chooses) |
| `update.install` | Download that installer, quit, then run it silently once the instance mutex is released |

| Event | Payload |
|---|---|
| `library.changed` | `{}`. Videos or folders appeared, vanished or were renamed under the library root; one per burst (see Live library) |
| `player.started` | `{ mediaId, episode }` |
| `player.watched` | `{ mediaId, episode }`. Fired once the episode counts as watched (see Watch tracking) |
| `player.progress` | `{ mediaId, episode, positionSeconds, durationSeconds }`. At most every 15 s while mpv plays, plus once as soon as the duration is known |
| `player.sync` | `{ mediaId, episode, positionSeconds, durationSeconds, isPaused }`. On pause, after a seek and every 2 s, driven by mpv's own position updates |
| `player.userControl` | `{ mediaId, episode, positionSeconds, isPaused }`. The person at this player paused or seeked; changes Ruruka asked for itself don't count. One value is null |
| `player.buffer` | `{ mediaId, episode, isReady }`. The episode is loaded (a stream: 8 s in advance), or its stream ran dry |
| `stream.chunkNeeded` | `{ requestId, offset, length }`. mpv reads these bytes of a stream; the UI answers on `stream.ruruka/chunk` |
| `capture.ready` | `{ mediaId, episode, title, positionSeconds, durationSeconds, hasSubtitles, canClip }`. The capture button of the Ruruka player was pressed and the frames are on disk |
| `capture.failed` | `{ message }`. The frame couldn't be taken |
| `capture.clipProgress` | `{ ratio }`. How far the clip is cut, 0 to 1 |
| `ffmpeg.progress` | `{ ratio }`. How far the ffmpeg download is, 0 to 1 |
| `player.episodeRequested` | `{ mediaId, episode, direction }`. The person pressed « précédent » or « suivant » in the Ruruka player (bar arrows or the `<` and `>` keys); `direction` is `previous` or `next` |
| `player.ended` | `{ mediaId, episode }`. The episode reached its end (mpv's `eof-reached`); with « garder mpv ouvert », mpv stays on the last frame instead of closing |
| `player.closed` | `{ mediaId, episode, watchedRatio }`. mpv quit; an episode replaced in the same window never gets one |
| `window.linkOpened` | `{}`. A `ruruka://` link reached the running app |
| `discord.joinRequested` | `{}`. An invitation was accepted on this PC |
| `discord.joinAsked` | `{ userId, name }`. Host: someone asked to join from Discord |
| `window.closing` | `{}`. The app is really quitting; the UI answers with `window.readyToQuit` (the host waits 5 s at most) |

The UI never navigates away from the app page. `MainForm` sends every outbound navigation
and every `target="_blank"` link to the default browser. `App.svelte` handles every in-app link itself: a click opens it in
the current tab, a middle click in a new tab (see Tabs), and Ctrl+click (or Shift+click) opens the matching anilist.co page
(`anilistUrlFor` in `lib/routes.ts`; media pages ask AniList for their `siteUrl`). The host never sends an app page to the browser.

## Key flows

**AniList rate limit.** AniList allows `X-RateLimit-Limit` requests a minute (30 at the end of 2026) and counts **each root field** of a document as one request, so ten aliases cost ten. `api/client.ts` keeps a sliding window of what it sent, weighted by `requestCost` (root fields counted from the query text), follows the `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers, and waits for room instead of being refused. Background work (`gqlBackground`, `gqlBatch`) goes one send at a time, spaced by its cost, and leaves six requests a minute for the person's own clicks. A wait longer than a moment is announced by `onRateLimitPause`, shown as a Mashutan bubble with a countdown (`state/rateLimit.svelte.ts`, `components/RateLimitNotice.svelte`). A network error is taken for a 429 without CORS headers: the client pauses a minute and retries once.

**Watch tracking.** `player.play` starts mpv with `--input-ipc-server=\\.\pipe\ruruka-mpv-<id>`.
`MpvSession` observes `time-pos` and `duration` and feeds them to `WatchTracker`. The tracker
keeps the played stretches of the episode, built from small forward steps (≤ 3 s) and merged, so
skipping ahead doesn't count and rewatching a scene counts once. Once playback reaches the
completion point (Settings, 85% by default) *and* the played stretches cover the minimum watched
share (50% by default), the session emits `player.watched`. Both values are percentages in
`AppSettings`, validated in `SettingsModule`. `state/playback.svelte.ts` then updates the AniList entry only if
`episode > progress`, using the same status rules as AniList: the first episode sets
Watching, the last episode sets Completed.
A completed entry whose episode 1 is watched becomes Rewatching with progress 1 (`rewatchStartChanges`); any other episode of it
changes nothing. During a rewatch the entry behaves as on a first viewing, and finishing the last episode sets Completed and counts one
more `repeat`, as AniList does.

**Same mpv window.** `PlayerService` keeps the last `MpvSession`. While that mpv is still open and its
pipe connected, `player.play` sends `loadfile … replace` (plus the window title and `pause=no`, since
mpv pauses at the end of a kept-open file) instead of starting a new process, so a Discord screen share
keeps the same window. The session swaps in a fresh `WatchTracker` and ignores property changes until
mpv reports `file-loaded`, then asks for `duration` once (mpv only notifies changed values). With
`AppSettings.IsPlayerKeptOpen` (default on), mpv gets `--keep-open=yes`, and the UI offers the next
episode on `player.ended` rather than waiting for `player.closed`.

**Volume and subtitle memory.** Bundled player only: the user's own mpv keeps what its config says. Each anime has one file,
`%APPDATA%/Ruruka/playback/<mediaId>.json`. Every launch or `loadfile` sets `volume` to the saved value, else
`AppSettings.PlayerVolumePercent` (Settings → Lecture, 100 by default, up to mpv's 130), and resets `sid` to `auto`,
because mpv would otherwise keep a track picked by number in the same window. `PlaybackMemory` puts the saved subtitle back at
the first position of an episode (`SubtitleMemory.Find`: same language and name, else the only track of that language, else the
same rank among as many; no sure match keeps mpv's own pick). Only later changes are saved, so an episode lacking the track doesn't
erase the choice. A changed volume is written at the next sync point (2 s at most, and on pause), at an episode switch and on close.
A closing file lists no track, which is never read as « subtitles off ».

**Capture workshop.** The camera button of the Ruruka player (or the `c` key) pauses and sends the script message
`ruruka-capture`, which mpv relays to IPC clients as a `client-message` event (`MpvSession.CaptureRequested`). The key
binding has its own name, `ruruka-capture-key`: mpv also registers a binding's name as a message handler, so sharing the
name made the button trigger itself in a loop. `CaptureService` reads the position and tracks, takes `screenshot-to-file`
twice at the video's own resolution (`video` = no subtitles, `subtitles` = with them, only when subtitles are shown),
keeps both in `%LOCALAPPDATA%/Ruruka/captures`, emits `capture.ready` and raises the window above the player.
`components/capture/CaptureDialog.svelte` shows the frame under `CropFrame` (a draggable crop kept as fractions of the frame,
`lib/cropRect.ts`). An image is cropped from the full-resolution PNG on a canvas, then copied or saved through `shell.saveImage`.
A clip needs a local file (not a stream): `ClipEncoder` runs a second mpv with `--o` (its own libx264/AAC encoder, so no ffmpeg
is shipped) on the original file, from `--start` to `--end`, with the same audio track and subtitles as the player (external
subtitle files are reloaded, since that mpv runs with `--no-config`). MP4 is H.264/AAC (« Qualité max » is CRF 14); WebM is VP9/Opus (CRF 18), both already in the bundled mpv. « Léger pour Discord » aims for
a bitrate that stays under 10 MB and shrinks frames taller than 720 px. The preview runs the same encoder at 360p, ultrafast,
so it shows the exact cut (range, crop, subtitles) in a few seconds, and is deleted with the other temporary files. Progress comes from `--term-status-msg`. The crop
is applied by mpv's `crop` filter, in even pixels (yuv420p), and subtitles are drawn on the cropped picture.

**Clip engine and presets.** `AppSettings.ClipEngine` is `mpv` (default, nothing to download) or `ffmpeg`. The ffmpeg engine runs a *preset*: a name, an extension and a command made of output options only
(`-c:v libx265 -crf 24 …`). `FfmpegClipEncoder` puts Ruruka's part around it: `-ss start -i file -t length`, `-map 0:v:0` and the player's audio track (`0:a:<id-1>`), then one `-vf` chain, then the preset, then the output.
The chain burns the player's subtitles first (`setpts` back to the file's time, since `-ss` before `-i` restarts at 0, the subtitle delay folded in, `subtitles=…:si=<id-1>` or the external file), then the crop in even pixels; a `-vf` written in the preset
is merged at the end of that chain, since a second `-vf` would replace it. `{videoKbps}`, `{maxrateKbps}` and `{bufsizeKbps}` in a command are filled from the clip's length to stay under 10 MB (the same maths as mpv's Discord mode).
« Qualité max » and « Léger pour Discord » are built-in presets (`ClipPresetCatalog`, read-only: duplicated to be edited); the user's are in `AppSettings.ClipPresets` and validated by `SettingsModule` (name, extension, balanced quotes, and none of the options
Ruruka sets itself: `-i -y -n -ss -t -to -filter_complex -progress`). The preview always runs mpv's fast 360p encoder, so it shows the cut (range, crop, subtitles) but not a preset's codec. In the workshop, the Clip tab swaps the quality and format chips for one chip per preset, the command under them,
and « Réglages avancés » (`ClipPresetDialog`). The range is one two-point slider (`RangeSlider`, the points never cross) with two editable time fields (`TimeField`, `lib/clock.ts` reads « 75 », « 1:15 » or « 1:15.5 »).

**ffmpeg download.** `FfmpegService` downloads the pinned 7z (URL, release and SHA-256 are constants at the top of the file; bump all three together), checks the hash before touching it, unpacks it with Windows 11's `tar.exe` in a work folder and keeps only `ffmpeg.exe` and `LICENSE`.
Three ways in, all through `state/ffmpeg.svelte.ts`: Settings → Capture et clips → « ffmpeg » (downloads if missing, then switches the engine), the installer's unchecked task (it writes `install-ffmpeg.flag`; the UI collects it at startup with `ffmpeg.takeInstallRequest`, so the progress and the toasts are the app's own),
and choosing « mpv » back at any time, which keeps ffmpeg on disk until « Supprimer ffmpeg ». Selecting the ffmpeg engine without the file is refused by the host.

**Explorer and the viewer's list.** When the « Ma liste » filter holds only list statuses (no « Pas dans ma liste »), `SearchPage` doesn't page through AniList: it filters the loaded list in `pages/search/localBrowse.ts`. Genres, tags and popularity aren't in a list entry, so `fetchListTraits` reads them for the whole list in one call (cached 10 minutes, keyed by the entry count). The grid reports its column count (`lib/gridColumns.ts`) and shows only full rows while more can be loaded, so the last row is never short on wide screens.

**Activity graph.** `pages/profile/ActivityGraph.svelte` draws the last six months from `User.stats.activityHistory`, which is all AniList returns (its oldest day was about 6 months back for every account tried; a longer grid would show false empty days) (`fetchActivityHistory`), as weeks of seven days, Monday first. AniList dates each day at local midnight of an unstated timezone, so `activityGrid.ts` reads the civil date 12 hours later. Hover bubbles are CSS (`data-tip`), no script.

**Settings page.** `SettingsPage` is a row of tabs, each one a component in `pages/settings/`: Général (account, theme, interface size, window and startup, updates), Lecture (player, episode arrows and next-episode card, player window place, watched thresholds), Capture et clips (capture and clip toggles, engine), Bibliothèque (anime folder, sites), Pages et profil (section order, tabs kept loaded, partners remembered from sessions, calendar, comparison, profile videos). The shared card pieces are the `settings-*` classes in `pages/settings/settings.css`.

**Episode arrows and the next-episode card.** Only the bundled player draws them (`ruruka-osc.lua`). The UI decides what is on offer, because it knows which files exist: `playback.navigationFor` builds an `EpisodeNavigation` (previous, next, prompt episode, each null when absent) that rides on `player.play`, and the host turns it into `--script-opts=ruruka-previous=…,ruruka-next=…,ruruka-prompt=…` (an episode number or `no`). The script reads them with `mp.get_opt`, which is dynamic, so an episode loaded into the open window sets them again (`set_property script-opts`) and the script re-reads at each `file-loaded`. The arrows are bar buttons (`AppSettings.AreEpisodeArrowsShown`) plus the `<` and `>` keys from `input.conf`; they send `script-message ruruka-episode previous|next`, which mpv relays to IPC clients like the capture message, and the host emits `player.episodeRequested`; the UI plays that episode and drops any chain. The card (`AppSettings.IsNextEpisodePromptShown`) appears when `time-remaining` is 10 s or less, with a « Regarder » button and a close cross, and has no prompt while a chain of episodes is running (the first episodes of 7 to 9 chain by themselves): the UI only gives a prompt episode for the last one of a chain. It draws even when the bar is hidden, with the refresh timer running only while it is on screen. Settings changes apply from the next episode launched.

**Player window place.** `AppSettings.PlayerScreenMode`: `app` (default: the monitor the Ruruka window is on), `fixed` (`PlayerScreenName`, a Windows device name; a monitor no longer plugged in falls back to Ruruka's) or `last` (where the window was last closed). Only a new window is placed: an episode loaded into an open window keeps its place. `PlayerWindowOptions.Resolve` gives mpv `--screen` and `--fs-screen` (the index in `Screen.AllScreens`, the same `EnumDisplayMonitors` order mpv uses) and, for `last`, `--geometry` relative to that monitor plus `--window-maximized`; with one monitor it gives nothing, so mpv behaves as before. For `last`, the host reads the video area of the mpv window (`WindowGeometry`, `GetClientRect` and `GetWindowPlacement`) at each sync point, with no timer, skipping minimized and full-screen states, and `PlayerService` saves it to `AppSettings.PlayerWindow` when mpv closes. A change moved less than one sync interval (2 s) before closing is lost. The user's own mpv is never placed.

**Player options.** Settings → Capture et clips holds `isCaptureEnabled` (the camera button and `c` key) and `isClipEnabled` (the Clip tab), both on by default.
The capture option reaches the Lua script as `--script-opts=ruruka-capture=yes|no` when the player starts, so it applies to the next window.

**Player window.** The bundled mpv gets the Ruruka icon through `WM_SETICON` once it reports `window-id` (`WindowIcon`), so the taskbar
shows Ruruka instead of mpv, and runs above normal priority. Its `mpv.conf` reads 40 s ahead into a 300 MiB memory cache: with the
default 1 s, a disk that stalls for a moment froze the picture. To leave the GPU and mpv's playback loop alone, the app's twinkling
backdrop stands still while an episode plays, and the Lua script uses the observed `time-remaining` instead of asking for it again at
each frame.

**Timer precision.** The bundled mpv starts with `MPV_HRT=always`: it raises the Windows timer resolution once instead of
twice around every short wait. Micro-freezes were captured with its threads blocked inside that call (`NtSetTimerResolution`).

**Discord activity.** The bundled player reports to `DiscordPresence`, through `IPlaybackListener`, and so does the user's own mpv when Ruruka launches it and `AppSettings.IsOwnMpvShownOnDiscord` is on (default on; the IPC pipe gives the same position). Ruruka can't turn off a Discord script of the user's own mpv config, so both activities may show. All of it only while `AppSettings.IsDiscordPresenceShown` is on (default on). The listener belongs to the mpv session, so an episode loaded into that window keeps it. Each `player.sync` point wakes one worker that keeps only the latest state: Discord being slow or closed never holds up tracking, and no timer runs. It skips an update when the bar's end stays within 4 s (a pause, a seek or a new speed moves it), waits 4 s after each send (Discord allows 5 per 20 s) and tries to connect at most every 30 s. The pipe stays open while the app runs, because accepted invitations arrive on it. The activity is type Watching with start and end times, which draw Discord's time bar. `status_display_type` puts the anime in the status of the member list, while the profile keeps « Ruruka » as its heading with the anime below; a pause removes them and writes the time in the text. The AniList cover is the large image and the icon from the repository its small badge. With nothing to show, the activity is cleared; turning the setting off closes the pipe, which also ends invitations in both directions.

**Browsing on Discord.** With `AppSettings.IsBrowsingShownOnDiscord` (off by default), `state/discordBrowsing.svelte.ts` sends the shown tab (`lib/discordBrowsing.ts`: the subject of a media, character, staff or studio page, else the page's name; another user's profile stays anonymous) or the song playing in « La bande-son » (Listening type, the anime's cover). The host shows it last, after an episode and a hosted session, and only while the window is used: `MainForm` reports whether it is shown (not minimized, not in the tray) and focused; after the focus is lost, the page stays 2 minutes (a glance at Discord shouldn't erase it) and one delayed refresh clears it, with no timer running.

**App audio in a Discord window share.** WebView2 starts with `--disable-features=AudioServiceOutOfProcess`, so sound plays in its browser process, a direct child of Ruruka.exe. Chromium's separate audio service is a grandchild, and Discord's window share didn't hear it.

**Discord invitations.** While a hosted session waits with nothing playing, the activity is Playing with a party and a join secret, which is what makes Discord offer invitations from the chat's **+** menu. `groupWatch` keeps it current with `discord.setSession`, including when the session ends. An episode always takes over with the plain Watching activity (`DiscordActivity.ForNow`), so invitations are only available between episodes. The host can name the session (`groupWatch.sessionName`, sent with `discord.setSession`); the name replaces « Séance Ruruka » on the invitation, and `DiscordActivity.CleanSessionName` strips control characters, collapses spaces and caps it at 40 characters, so it shows only in that waiting state. Discord refuses a join secret next to buttons, so « Ouvrir dans Ruruka » is gone while waiting. A Watching activity with a join secret is accepted and even announced above the text box, but the **+** menu only offers Playing ones. With the user's own mpv and its Discord setting off, Ruruka reports no position, so the session stays in its waiting activity during episodes. The secret is the session code: Discord sees it and gives it to whoever accepts an invitation, and the public party id is only a hash of it. On the friend's side, `SUBSCRIBE ACTIVITY_JOIN` delivers the secret. « Ask to join » reaches the host as `ACTIVITY_JOIN_REQUEST`: a toast, plus a tray notification when the window is in the background, offers to accept, which sends `SEND_ACTIVITY_JOIN_INVITE`. Anyone who can see the activity may ask, so nobody gets the code without that answer, and ignoring a request lets it expire. If Ruruka is closed, Discord opens the `discord-{applicationId}://` protocol that `MediaLink.Register` writes, and a second instance asks the running one to look for Discord at once.

**Links to a page.** The button opens `mxyuki.github.io/Ruruka/open/?media={id}`. A right click anywhere in the app (`components/PageLinkMenu.svelte`; text fields keep theirs) copies the link of the page shown, or of the in-app link under the pointer: `open/?to={path}&anilist={url}` (`rurukaShareUrl` in `lib/routes.ts`, through `components/pageLinks.ts`). The path is the tab's address, so Explorer's search and filters travel with it (its results page is dropped), and « Mes anime » becomes the account's public list. `anilist` is the matching anilist.co page (Explorer's filters become AniList's search parameters; a media page asks AniList once for its `siteUrl`). On media, people, studio, activity and profile pages the menu also copies that AniList link, for someone without Ruruka. The page navigates to `ruruka://media/{id}` for a media page, which older versions understand, and to `ruruka://open/?path={encoded path}` otherwise. A browser can't tell whether a protocol exists or whether its « open this app? » question was accepted, so the page reads the focus: without losing it within 2.5 s, it replaces itself with the AniList page. The browser's question takes the focus at once, while Ruruka must first start a program: a loss within 300 ms is the question, and once it is answered Ruruka must take the focus within 4 s or the page goes to AniList, which is also what a refusal gives. A later loss is Ruruka itself: the tab closes at once and never goes to AniList afterwards. A tab opened from a link has one history entry, which lets `window.close()` work; otherwise the page asks to close it. `RurukaLink.Register` writes the protocol under `HKCU\Software\Classes\ruruka` at each launch, except in development. Windows then starts a second Ruruka with the link: `Program` passes the path to the running instance through `pending-link.txt` and the show event. Any website can open such a link, so the host keeps only a path starting with one `/`, without control characters or backslashes, at most 2048 characters, and the UI opens it only if it matches one of its routes.

**Startup with Windows.** `AppSettings.IsLaunchedAtStartup` writes or removes the `Ruruka` value under
`HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (`Windowing/StartupRegistration.cs`, called by
`SettingsModule` before the setting is saved). Windows then passes `--startup`, and `MainForm` keeps
the window hidden in the notification area: WebView2 only loads when the window is first opened.
The uninstaller removes the value.

**Live profile.** An about that uses live tags (`[watching]…[/watching]`, `[idle]…[/idle]`,
`${anime}`, `${episode}`, `${time}`… see `lib/aboutTemplate.ts`) is a *template*: it is saved in
`AppSettings.AboutTemplate` on this PC and never sent to AniList as such. `state/liveAbout.svelte.ts`
fills it from the current playback (`player.progress` / `player.closed`) and
publishes the result with `UpdateUser(about)`, at most every 15 s (4 requests per minute, well under
AniList's 30–90 per minute), and only when the text changed. While idle, the tags describe the anime
most recently advanced in the list. Quitting the app publishes the idle version first. Editing the about on anilist.co is overwritten by the next update.

**Inherited banner.** A media page without a banner uses the closest earlier season that has one (`fetchInheritedBanner`). It follows `PREQUEL` relations of the same type: the page's own relations give the first step for free, each further step is one request, capped at 15, and the result is cached for an hour. With no banner on the way, the page keeps its usual empty band.

**Anime songs.** The media page's « La bande-son » menu calls AnisongDB (`api/anisongdb.ts`, plain
`fetch`, CORS allowed) only when it is first opened. It looks songs up by MyAnimeList id
(`mal_ids_request`, exact), then by romaji and English title (`search_request`), and keeps only songs
whose `linked_ids.anilist` is this media. AnisongDB only gives file names: `SongRow` puts
`AppSettings.SongFileHostUrl` in front of them, and shows no player while that setting is empty.
A player element is created only for the song the user clicks.
From two songs on, `pages/media/songFilters.ts` filters by kind, title, artist (a group member counts,
with a cap on how many other singers share the song; -1 = any), composer and arranger.

**Manga reading.** Only with a manga site in Settings (`AppSettings.MangaSiteUrl`, empty by default):
the host calls the `api.` subdomain of that site (`MangaSiteClient.ApiBaseFor`), and the UI uses its
`uploads.` subdomain as the image fallback and `<site>/title/<id>` for the manga page. Without it, the
« Chapitres » button and section stay hidden and manga get the search button instead.
On a manga page, the « Chapitres » button opens « Les chapitres ».
`api/mangaSite.ts` finds the site's entry whose `links.al` is this AniList id (then `links.mal`),
lists every version of every chapter in `AppSettings.MangaLanguage` (falling back to English).
`pages/media/chapterGroups.ts` groups them by chapter number with one chip per scanlation team;
turning to the next or previous chapter keeps the current team when it translated that chapter too. `MangaReader` shows one page at a time (right half / → forward, left half / ← back,
crossing into the next or previous chapter at the ends; images load straight from the image
servers the API names, two pages ahead); reaching a chapter's last page calls
`mediaList.recordRead`, which raises the chapter and volume progress only when they go forward.
Publisher-hosted chapters (`externalUrl`) open in the browser.
The site's image servers answer requests that carry another site as referrer with a « read this on
the site » placeholder, and it is tightening browser checks: when a page still fails from both servers,
the reader offers « Lire sur le site » (`<site>/chapter/<id>` in the browser) rather than working around it.

**Voice actors.** `fetchStaff` walks all `characterMedia` (25 per page, 5 pages per request through
aliases, oldest first) and keeps each character once, at its first dated appearance.

**People search.** `/people` (sidebar « Personnes ») searches characters and staff in one query;
« Seiyuu » are staff whose primary occupation is voice acting.

**Section order.** `lib/mediaSections.ts` lists the media page sections in their default order;
`AppSettings.MediaSectionOrder` holds the user's order (Settings → Page d'un anime ou d'un manga)
and `orderSections` appends any section added later.

**New downloads.** Opening a media page runs `library.refresh()`, so episodes downloaded since
the last scan show up. Clicking an episode that isn't on disk first runs `library.rescan()`
(disk only, no matching) and plays the file if it has appeared; otherwise it opens the releases page for that episode (or just says the file is missing when no search site is set).

**Theme.** `AppSettings.Theme` is `light` (default), `dark`, `system` or `schedule`. `MainForm.ApplyTheme`
resolves it (`Windowing/AppTheme.cs`; `system` reads the Windows app mode and re-applies on
`SystemEvents.UserPreferenceChanged`; `schedule` is light from `ThemeLightFromMinute` to `ThemeDarkFromMinute`
and arms one timer for the next switch, re-checked on wake from sleep), colours the native frame and sets WebView2's
`PreferredColorScheme`, so the UI's `prefers-color-scheme` media query matches from the first paint.

**Sites.** No site ships with the app: the episode search site, the manga site and the song file host
are typed by the user in Settings → Sites (`SearchSiteUrl`, `MangaSiteUrl`, `SongFileHostUrl`), all empty
by default. While one is empty, `session.searchSite` / `mangaSite` / `songFileHost` is null and the
feature behind it stays hidden. `lib/siteAddress.ts` (and `Settings/SiteAddress.cs` on the host) adds
`https://` when missing; the host only checks length and spaces, so a wrong address is saved and simply
finds nothing.

**Searches.** Search links are `<site>/?f=0&c=<category>&s=seeders&o=desc&q=<query>` (`lib/searchSite.ts`), built from two
templates the user edits in Settings → Bibliothèque: `AnimeSearchTemplate` and `EpisodeSearchTemplate` (empty keeps
`defaultSearchTemplates`, so an update can improve them). A template holds one search per line (French subtitles, multi-subs,
English releases), with tags (`<AnyName>`, `<AnyEpisode>`…) and the site's own address options at the end of a line
(`&c=1_3&f=1`). For an anime, `state/siteSearch.svelte.ts` opens `/releases/:id` (`?episode=5` for one episode) in its own tab;
a manga's search still opens the site in the browser.
Things learned from the usual site: a word also matches longer ones (« 10 » finds « 1080p »), so `<AnyEpisode>` quotes the number;
quotes break inside parentheses; Japanese characters are ignored, so `<AnyName>` leaves the native title out; French releases
sit in category `1_3`, hence the default `1_0`; a search shows 75 results a page and stops at 1000; its RSS feed has a single page,
hence the HTML. `SearchFilterGuide.svelte` explains the filters of one site only, recognised by a hash of its domain
(`hasExplainedFilters`) because the app never names a site.

**Releases page.** `pages/releases/` runs every search of the template in turn and shows what it has after each page
(`releaseSearch.svelte.ts`, `api/searchSite.ts`, results kept 10 minutes). The host fetches the pages (the site has no CORS), one at
a time with a 250 ms gap, and reads them: `ReleasePageReader` for the rows, `ReleaseDetailsReader` for what a name says (team,
quality, language, episodes, batch or not). The UI then decides, with pure functions:
- `releaseTopic.ts`: is the release about this anime? Seasons, release date, titles of the rest of the franchise (`fetchFranchise`,
  one AniList request) and a plausible size sort out other seasons, films and recaps. The rest stays readable under « Autres saisons
  et doutes », because a name can mislead. Teams that never reset their numbering (« - 25 » for season 2) are shifted by the length
  of the earlier seasons.
- `releasePacks.ts`: single episodes of the same team, quality, encoding and language become one pack, with one release per episode
  (corrected version, then most seeders). Batches are sorted complete first, then resolution, source, codec, seeders; packs by
  number of episodes that still have a seeder, then the same. Files without seeders go last, dubs without the original voices after subtitled ones.

The header's link opens the template line that aims at the language on screen (`searchUrlFor`: by its words or its category, else
the last line that aims at none).

Ruruka downloads nothing: `search.openMagnets` hands the links to the program Windows opens magnets with, one window per link (50 at
most), and the copy button covers PCs where none is registered. A magnet can't carry a folder, but qBittorrent's command line can
(`Search/QBittorrent.cs`: `--save-path`, plus `--skip-dialog=true` for several links), and a second process passes its arguments on to
the open window. So with qBittorrent and a library folder, single episodes go into the anime's folder
(`pages/releases/releaseDownload.ts`): the linked one whose files count the same way, else a new one named after the anime, linked
ahead with the right episode offset (`library.folderForDownloads`, `linkAhead`). Episodes under « Autres saisons et doutes » go to a
folder named after the release, left for the library to match. Batches keep the program's own window: they bring their folder.

**Group watch.** `/group-watch` (sidebar « Séance »). The host opens a session and gets a code
(`lib/watchCode.ts`, 10 unambiguous characters, ~50 bits). `state/groupWatch.svelte.ts` follows the host's
own `player.started` / `progress` / `watched` / `closed` events and publishes one retained `state` message
per change. Each friend's Ruruka feeds that state into `playback.followRemote` and `liveAbout.trackPosition`,
so the sidebar, title bar, live about and list progress behave as if the episode played in their own mpv;
`playback.recordRemoteWatched` applies the usual rules (only forward, status changes as AniList does).
Only a « vu » change seen live counts, so joining after the host's threshold doesn't tick the episode.
The friend's own mpv keeps priority while it plays. Friends announce themselves on a `friends` channel
(their last will says goodbye). The host's last will is a retained `lost` state: friends wait for the host
to reconnect, and only a closed session (`ended`, also sent when the app quits) ends theirs. A dropped
connection is retried with the same code for about ten minutes. The MQTT client id stays the same across reconnections, so
the broker closes the old connection at once; with a new id it only noticed three minutes later, and its last will then
announced the departure of someone long back. Goodbyes also carry the connection they belong to, and a late one is ignored.
A friend whose connection dropped keeps their place and rights for 90 s, and « lost » keeps the known episode and stream,
since the direct link doesn't depend on the relay. The topic is an HKDF hash of the code and every
message is AES-GCM sealed with a key derived from it, so the public broker (where anyone can list topics)
can neither read nor forge session messages.

**Starting together.** `state/startTogether.svelte.ts` pauses the host's player when an episode starts in « files » or « stream »
mode, until each friend who plays it too has sent `ready` on the `friends` channel (from `player.buffer`), then resumes for
everyone. A stream dry for more than 1.5 s (`stalled`) does the same mid-episode. Pressing play skips the wait for that
episode, as do 45 s of waiting. Friends on an older version don't announce `canReportBuffer` and are never waited for.

**Friends without a player.** A friend watching the host's screen share has no mpv here, so nothing reports playback. `groupWatch` sends the episode from the host's state in `discord.setSession`, and `DiscordPresence` uses it when no local player reports one. It follows the host's updates (every 15 s), and a host's pause doesn't reach it.

**Who is in the session.** The host alone hears friends arrive and leave, so its state carries `members`, and each Ruruka gives Discord the others' AniList names. They appear on hover: on the Ruruka badge, or on the large image when there is no cover. `DiscordActivity.DescribeCompanions` fits them in Discord's 128 characters.

**Profile videos.** The `sanitizeHtml` output keeps AniList's silent looping `<video>`, as a GIF, wherever rich text appears. Only the profile about and its editor preview swap each one for `ProfileVideo.svelte` (`use:profileVideos`). It plays while on screen, so a video in a closed spoiler stays silent, and pauses off screen. Only one video has sound at a time. The volume, autoplay and sound settings are in `AppSettings`. WebView2 can refuse sound before the first interaction with the page, and the video then starts muted.

**Group watch tracking.** `/shared-watches` (sidebar « Group watch »), distinct from the live sessions of « Séance ». The viewer picks one AniList custom list (`AppSettings.GroupWatchListName`, chosen on the page): every anime in it is a group watch (`state/sharedWatches.svelte.ts`). The people of a group watch live in the entry's AniList note, so they follow the account and others see them on the list: the note starts with `Vu avec : @Léa, Tom, Maman.`, `@` marking an AniList member, and the first period ends the line, so the viewer's own note follows it untouched (`lib/groupWatchNote.ts`; names can't hold `.`, `,` or `@`). Saving partners rewrites only that line through `mediaList.saveAsIs`, which skips the automatic status rules of `save`. `fetchPartnerLists` reads the AniList partners' entries for the group watches they share, with the profile nested in each entry (a separate `User` field would cost one more request) and scores in the viewer's format. People whose AniList id is known (kept per account in `localStorage` by `lib/partnerIds.ts`, learned from earlier loads, finder picks, checked names and cross-checks) are asked several at once with `userId_in` + `mediaId_in`, 50 entries a page. AniList returns every person × anime pair of such a request, so `lib/partnerGroups.ts` only groups people when the worst case takes no more pages than asking them apart; the extra pairs are dropped. The others are asked by name, one request per 50 anime, which also teaches their id; an unknown name comes back null and the row says so. Asking by id also finds a friend who changed their AniList name. Only people whose shared anime changed are asked again, and the page reloads nothing during a bulk rewrite. The page shows per group watch the statuses, progress, scores, start and end dates, the days taken (both days counted) or since the start, a warning when a partner's AniList progress differs from the viewer's on an ongoing one, and the last watched episode (durations, from `fetchEpisodeDurations`, only once a person's sheet opens), read from the viewer's list activities (`fetchLastWatchedTimes`: one activity list for all of them with `mediaId_in`, newest first, three pages at most). Filters by status, title and people (every chosen person must be on the group watch); with one person chosen, `PersonSheet` sums what was shared: counts, episodes, time (episodes × `duration` from `fetchEpisodeDurations`), first start, fastest and longest, mean scores, agreement and the biggest disagreement (`pages/sharedWatches/recap.ts`). The partner picker offers first the people already noted on the viewer's group watches (most frequent first), then the people the viewer follows; the AniList-wide user search only runs once « hors de mes suivis » is ticked, to spare the rate limit. A free name is added with « pas sur AniList ».

**Bulk note rewrites.** Two actions rewrite many notes at once, ten aliased `SaveMediaListEntry` per send through the background queue (`mediaList.saveInBatches`; a refused send is retried entry by entry), with the estimate `estimateBackgroundMs` (one AniList request per note) shown before and a progress bar (`sharedWatches.rewriteProgress`) during the run. A failed note is reported and the others go on. Every rewritten anime joins the group watch list. From a person's sheet, « Nouveau pseudo » / « Relier à AniList » replaces that person everywhere, with the name picked among the people the viewer follows, or checked on AniList (`findUserByName`). « Croiser avec un ami » (page header, or a sheet) reads a friend's whole anime list in one light request (`fetchNotedList`: ids, status, progress and notes, no titles), then fetches titles only for the anime missing from the viewer's list, keeps the anime whose group watch line names the viewer and sorts them by what the viewer's list lacks: the anime itself (added with the friend's status, unticked by default), its place in the group watch list, the friend, or other people the friend noted. Those other people are then offered one by one before the summary (`pages/sharedWatches/crossCheck.ts`).

**Changing account.** The login window (`AniListAuthForm`) runs in a private WebView2 profile, so AniList never recognises the last account and always asks which one to use. `session.logout` forgets the token then reloads the page: every store starts empty, so nothing read from one account can be written to the next. `AccountConnect` first leaves the group watch session and sets the live about to idle, while the account is still signed in.

**Custom lists filled by rules.** Settings → Listes perso ties an AniList custom list to conditions: list status, release status, format, genres (`lib/listRules.ts`, pure). Any value is enough inside a condition, every condition must hold, and an entry goes in every list it matches. The rules are in `AppSettings.ListRules`, validated by `ListRuleCheck`, and apply while `AppSettings.AreListRulesApplied` is on for the signed-in account (`AppSettings.ListRulesViewerId`): on another account the rules are kept but file nothing until they are turned on there. `mediaList.save` adds what the rules want to the save it was about to send, so a watched episode and the change of list cost one request; it makes a second one only when AniList's answer shows a release status the loaded list didn't know (an anime that finished airing meanwhile). AniList takes the whole set of an entry's custom lists, so `save` loads the list first, and lists without a rule are sent back unchanged. The group watch list can't have a rule, and a rule whose list is gone from AniList files nothing and says so.

An AniList entry always has a status, which a custom list can't replace. `hiddenFromStatusLists` only hides the entry from the status lists, and `AppSettings.StatusListDisplay` decides what filing does with it: `keep` (default, left as is), `hide` (only the custom lists show, and « Mes anime » then puts them first) or `show` (both). An entry in no custom list is never left hidden, or it would vanish from AniList. Models (`lib/listRulePresets.ts`) create the usual lists, reusing those whose name matches even in decorated Unicode letters.

**Releases that start or end.** A rule on the release status stops matching without any action of the viewer, so `App.svelte` calls `listFiling.followReleases` after each read of the list. `lib/releaseStatuses.ts` keeps, per account in `localStorage`, the status of every release not over yet; an entry whose status differs from the kept one and that is misplaced moves on its own, with a toast. An entry that failed to move keeps its old status and is tried at the next read. Any other misplaced entry waits on the filing page, so a new or edited rule never starts a bulk update by itself. AniList may mark a release finished well after its last episode, which is why the list is also read again once it is a day old. The manga list is only followed once something has loaded it.

**Filing page.** `/list-filing` (sidebar « Rangement », shown with a count while the rules apply) compares the loaded list with the rules (`state/listFiling.svelte.ts`), which costs no request. Entries are grouped by the list they are wrongly in, then those missing from their list, then those only to hide or show. One entry, a group or everything can be fixed. Bulk fixes go through `mediaList.saveInBatches` (one AniList request per entry), except hiding or showing alone: `UpdateMediaListEntries` takes fifty entries for one request but refuses `customLists`. Each batch is computed when its turn comes (`backgroundTurn`), so an entry changed meanwhile isn't overwritten, and « Arrêter » ends the run before the next batch. The entries updated longest ago go first, to keep the order of « Derniers modifiés » if AniList dates the fixes.

**Partners met in sessions.** When an episode counts as watched in a live session (the host's `player.watched` while sharing, or a friend seeing the host's episode turn watched live), `groupWatch` hands the others' AniList names to `sharedWatches.rememberSessionPartners`, unless `AppSettings.AreSessionPartnersRemembered` is off (Settings → Pages). Names already in the note are skipped. The suggestions are kept per account in `localStorage` (`lib/sessionPartners.ts`) and shown on the group watch page, with a sidebar badge; nothing is written until the viewer keeps them, which adds the ticked names to the note and the anime to the group watch list when it isn't in it. On the media page, the friends' score ring opens a card of their scores on hover (`FriendScores.svelte`), and a yellow film badge (`GroupWatchMark`) marks the friends noted on that anime, there and in the dashboard's friends card.

**Group watch modes.** The host picks how friends watch (`HostState.mode`): `screen` (shared elsewhere, as above), `files` or `stream`.
In the last two, `player.sync` goes out on the non-retained `sync` channel, and a friend who follows the host passes each point to
`player.followHost`. `SyncCorrection` leaves a drift under 0.15 s alone, plays faster or slower in proportion to the drift (up to ±6 %) until 1.2 s, and seeks past that; the host
leads, so a friend's own pause or seek gets corrected, unless the host listed that friend in `HostState.controllerIds`. `MpvSession`
tells the person's actions from its own corrections (`player.userControl`), so they can't echo around the session: an allowed
friend's action goes to the host on the `control` channel, `player.applyControl` plays it there, and everyone follows the host's next
sync point. A friend who may not control gets re-synced at once instead: their pause or seek sends a `syncRequest` and the host answers with its position. Host points are ignored for 1.5 s after an allowed action, while older ones are still arriving. A point carries `sentAt` and `ageSeconds` (how old the position was when sent): `lib/syncClock.ts` adds that age plus the trip's time. Two PCs never agree on the time, so a friend who joins (and each time they start following) sends five `ping` notices 250 ms apart; the host answers each on the `clock` channel with its own clock, and the shortest round trip gives the gap between the two clocks. A host without this (older version) never answers, and the delay is then read against the fastest recent trip. `files` plays the friend's copy through `playback.playShared`, and
`syncOffsetSeconds` covers releases with another timing. When the file is open, the friend's own mpv does the watch tracking.

**Stream.** `state/watchStream.svelte.ts` asks the host's agreement on the `signal` channel, then `api/streamPeer.ts` opens one
WebRTC data channel per friend. The host can let a friend in ahead of time, even before anything plays (« Reçoit le flux sans demander »
in the friends list, or « Accepter » once): the friend's id goes into `HostState.streamAllowedIds`, the friend's Ruruka asks for the stream
by itself once per file the host announces (not when its own player plays, and not again for a file it left), and the host admits a listed
friend without a click. Taking a friend off the list cuts their stream. A friend on an older version still asks, and is let in at once.
The host's toasts for a friend arriving or asking link to the session page: a click opens it, a middle click opens it in a new tab. The offers travel sealed, so the relay can't get between the two PCs. The path of a byte:
mpv → `LoopbackStreamServer` (127.0.0.1, random port and 256-bit token, Host header checked) → `stream.chunkNeeded` → the data
channel → the host's UI → `stream.ruruka/read`, then back through `stream.ruruka/chunk`. That address is a WebView2 interception,
not a socket: base64 over the JSON bridge would be slower, and the host opens nothing. A request carries a `fileKey`, so it can't
read the next episode, and `lib/streamWindow.ts` refuses bytes more than about 3 minutes past the host's position, apart from the
index areas at both ends of the file. Friends allowed to control playback skip that limit, since their seek arrives before the host moves. Bytes stay in mpv's memory cache. The original file travels as is, so nothing is transcoded,
and each friend picks among the file's own subtitles. Subtitles in separate `.ass` files next to the video are not sent, and burned-in
ones can't be removed. Links fail on some networks (both sides behind strict NAT): the friend is told to use the screen share.

**A stream over a long distance.** One WebRTC connection at 220 ms of round trip gave about 5 Mbit/s when chunks were asked one by
one, less than many episodes need. The host offers up to 4 parallel connections (`laneCount` in `admit`, `lane` in each signal;
older versions use one), and `LoopbackStreamServer` keeps 2 to 16 chunks of 256 KiB in flight depending on how fast they arrive.
Measured with a simulated link, that at least doubles the rate. mpv takes a cut answer for the end of the episode, so the
server asks a refused or lost chunk again for as long as mpv waits, and a dropped link is asked for again for about two minutes.
`cache-secs` keeps mpv's read-ahead (90 s) under the limit of `streamWindow.ts`: without it, mpv filled 256 MiB during a pause,
was refused by the host, and ended the episode early.

**Calendar.** `/calendar` shows the current month and the months ahead; earlier months aren't offered. `pages/calendar/calendar.svelte.ts` keeps what's on screen; the dates come from `pages/calendar/airingForecast.ts`, a pure function. CURRENT and REPEATING entries show every episode, PLANNING entries only episode 1.
Dates come from two queries, cached 15 minutes: `fetchAiringPlans` (one request per 50 media, up to 25 upcoming episodes each, plus `startDate`) and `fetchAiredEpisodes`, for the episodes already aired since three weeks before the first visible day. `Media.airingSchedule` can't be filtered by date, hence the second, paged query (6 pages at most). Sending `episode: null` makes AniList answer with no rows, so the variable must be left out.
Past the last date AniList knows, the forecast adds one episode per cadence (the median gap between known episodes, 7 days by default) until the announced episode count. With no announced count it aims for the next likely size past the episodes already aired (12, 18, 50, then 100), and past 100 episodes it never stops, so long-running shows keep going while a seasonal anime doesn't fill the calendar for years. It counts in seconds, since Japanese broadcasts have no daylight saving time. A media with no schedule yet starts from an exact `startDate` at local noon, shown without an hour. Only RELEASING and NOT_YET_RELEASED media are forecast, so a hiatus shows nothing invented. Estimated dates are dashed and marked `~`. Day cells show the covers of the anime airing that day behind the labels, four at most (`AppSettings.CalendarCovers`: always, only with a single anime, or never). They use the `large` size, since `medium` blurs at the width of a cell. Labels stack from the bottom of the cell, the day's first one lowest. A new AniList date replaces the estimate on the next load, since nothing estimated is stored.
Events are stored as one first day plus `repeatCount` (the first time included) and `repeatEveryDays` (7 for a weekly event), and each occurrence is computed, so they're edited or deleted as a whole. Files written before day intervals existed call the count `repeatWeeks`; `CalendarStore` renames it on reading and the interval defaults to 7. An attached anime keeps its title, cover and episode count in the event, so a finished anime needs no request, and `episodesForOccurrence` turns `firstEpisode` + `episodesPerSession` into each session's episodes. The event dialog offers the ongoing and planned group watches first: picking one attaches the anime and copies its partners from the AniList note into `partners`, which stay editable and are shown in the day panel. Hidden anime leave the list on the next page load once AniList says they're finished or cancelled, or the viewer completed them.

**Airing countdowns** are computed from `airingAt` at render time (`formatCountdown`), not from
AniList's `timeUntilAiring` snapshot, and each visit to the home page reloads the anime list when an
episode it announces has aired since it was loaded, or once it is a day old (`mediaList.refreshIfOutdated`).

**For you.** `/for-you` (home → « Au hasard », also its « Pour toi » pool) lists up to 100 anime the viewer never started, planned ones included.
`state/forYou.svelte.ts` builds the taste profile of the comparison page (`lib/tasteProfile.ts`) from the viewer's list without dropped
titles, then searches AniList (`api/queries/recommendations.ts`) for the top-rated media of the 5 favourite tags and 3 favourite genres,
plus the popular ones of those genres, all `onList: false`. The 100 best-fitting planned titles are added by id. AniList counts each
aliased `Page` against its rate limit, so this stays at about 13 pages. `lib/recommendations.ts` ranks by taste fit plus public average
(65 % at least), ignores cast tags that fit nearly everything, and keeps a sequel only when every anime prequel is finished (completed
or rewatching; one still being watched doesn't count).

**Weekly picks.** The result is kept in the WebView's `localStorage` (`lib/savedPicks.ts`), per account, with its date. At launch
(`forYou.refreshWeekly`) and on each later load, picks from an earlier week (weeks start on Monday, local time) are drawn up again from
the current list; within the week they are reused with no search. A title started or dropped since leaves the grid at once. If the
renewal fails, last week's picks stay, with a toast. « Refaire l'enquête » renews them at any time.

**Random draw.** « N'importe lequel » draws from the 3,000 best-rated anime off the viewer's list (`onList: false`), under the same
sequel rule. Letting AniList leave the list out keeps the pool that size however much someone has watched, whereas widening a global
ranking would hit AniList's 5,000-result page depth. Planned titles have their own « À voir » pool.

**Home hero.** The « affaire du jour » is the newest AniList airing notification from the last 12 hours
whose episode the viewer hasn't watched yet (`fetchRecentAirings`, read with
`resetNotificationCount: false` so the unread badge stays). Without one, it falls back to the
most advanced ready-to-play anime. The hero is left out of the lists below, so the former one goes back there.

**Other users' lists.** `/user/:name/list/:type` reuses `ListPage` read-only (no +1, play or
editor). `fetchUserList` asks AniList for scores already in the viewer's format.

**Explorer filters.** Genres and tags are picked several at a time (`lib/filterPicks.ts`, shared with the comparison page);
each pick is required or excluded (`genre_in` / `genre_not_in`, `tag_in` / `tag_not_in`, all
ANDed by AniList). AniList takes one `minimumTagRank` for every tag, so `browseMedia` sends the
lowest chosen percentage and checks stricter tags on the returned `tags { rank }`, reading up to
three AniList pages to fill one page of results. Cards show the viewer's list status, and « Ma liste »
keeps chosen statuses and/or media not on the list: AniList filters `onList` itself, the statuses are
checked against `state/mediaList` through `browseMedia`'s `keep` test, with the same page filling.
The title and year fields search after 3 s without typing, or at once on Enter: each keystroke would otherwise cost a request.
« Séance entre amis » (`pages/search/friendLists.svelte.ts`) adds friends' AniList names; each list is read once as media id → status
(`fetchListStatuses`, one request, cached 10 minutes, private entries left out) and joins the same `keep` test: a media stays only if,
for every friend, its status (or « pas dans leur liste ») is among the ticked ones, À voir and absent by default. The names travel in Explorer's address.

**List period.** On « Mes anime », `pages/list/SeasonRangeFilter.svelte` keeps one season or a range of seasons (either end open, a season
left on « Toute l'année » covering the year), from the `season` and `seasonYear` already loaded with the list, so it costs no request
(`pages/list/seasonRange.ts`). The status counts follow the period.

**Date fields.** `components/DateField.svelte` replaces `<input type="date">` in the list editor: one box per day, month and year, in the
order of `AppSettings.DateFieldOrder` (day / month / year by default, rearranged by dragging in Settings → Général). The boxes keep what is
typed, so a half-written date is never wiped, and AniList's partial dates (a year alone) are allowed.

**Song volume.** The players of « La bande-son » start at `AppSettings.SongVolumePercent` (75 % by default, Settings → Pages), and the
sources are offered from the lightest up: MP3, video MQ, video HQ.

**Tabs.** `lib/router.svelte.ts` holds the tabs; each `Tab` keeps its own history (`entries`, `index`), so the
title bar's « Retour » button and the mouse back and forward buttons move inside the shown tab only. The address bar
follows the shown tab with `history.replaceState`, so the WebView's own history stays one entry long. A middle click
on a link opens a tab at the end of the bar, behind the current one, named after the link (its `title`, short text and
image) and loaded only once shown: a media page costs 3 or 4 requests, so ten tabs loading at once would pass AniList's
rate limit, whose 429 answers lack CORS headers and reach the UI as a network error; the bar (`components/tabs/TabBar.svelte`) appears
from two tabs, scrolls sideways past a readable width, lists every tab with a name filter from seven tabs on
(`TabList.svelte`), closes one with its cross or a middle click, and « Les autres » keeps only the leftmost one.
Tabs are reordered by dragging one onto another (`router.move`); the panes stay in opening order in the DOM, since moving a
scrolling box would lose its scroll. Ctrl+Tab, Ctrl+Shift+Tab and Ctrl+W work while no modal dialog is open. Tabs are forgotten when the app quits.
Each loaded tab is its own scrolling box (`TabPane.svelte`), kept mounted and hidden (`visibility: hidden`, `inert`)
behind the shown one, so switching keeps the page, its filters and its scroll. Only the leftmost tab, the shown one and
the `AppSettings.LoadedTabCount` most recently shown (5 by default, Settings → Pages) stay mounted; the others unmount
and load again when shown. A page reaches its own tab entry with `currentTabPage()` (never the global router, which
follows the shown tab): `query()`, `replaceQuery()`, `savedScroll()`, `scrollTo()`, `isShown` (a page that listens
to the keyboard ignores it while hidden, like the manga reader) and `describeWhenLoaded()`, which names the tab after
the anime, character, staff, studio or profile shown; other pages keep their route's `title`. Each entry remembers its
scroll offset when left. Explorer writes its filters and its last loaded page into its own entry with `replaceQuery`
(`pages/search/searchQuery.ts`); coming back reloads those pages from the API cache and restores the scroll offset.

**Live library.** `library.scan` starts `LibraryWatcher` on the root (again after a change of root or a watch error). Windows raises
the changes, so there is no polling. It listens to folder names and video file names only, never to writes, so a download in
progress stays quiet; a client that renames its finished file to a video is caught by the rename. A burst makes one
`library.changed`: after 2 s of quiet, or 10 s after its first change. `state/library.svelte.ts` then refreshes (scan and auto-matching),
once more if a change arrived while it was already working, and open pages follow through the store. A drive that can't be watched
still gets the rescan on page opening below.

**Skip warning.** Before playing, `playback.requestPlay` compares the episode to the list
progress. If it's more than one ahead, it shows a dialog suggesting `progress + 1`. The user
can still play the episode they picked, or chain from `progress + 1` to it: the store keeps a
playlist and, on `player.ended` (or on `player.closed` once the episode counted as watched, for
mpv without keep-open), plays the next file in the same mpv window until the picked episode.
Closing mpv earlier, a missing file or playing anything else ends the playlist.

**Folder matching.** `library.scan` (host) returns each series folder with a cleaned title guess
and parsed episode numbers. A direct sub-folder of the root is one series, unless it's a
*collection*: no videos of its own and two or more sub-folders that have some ("Nanoha/" holding
each season). Each of those sub-folders becomes its own series, named `Collection/Season`.
Generic season names ("Season 2", "S3") and short ones ("StrikerS") borrow the collection's title. `state/library.svelte.ts` matches guesses against the user's own
list first, with no network cost. It then falls back to throttled AniList searches. A match
counts only if it scores ≥ 0.86 *and* leads the runner-up by ≥ 0.05. `lib/titleMatch.ts`
halves the score when two titles name different seasons, so "Season 2" never links to season 1.
It also scores a multi-word suffix ("Nanoha StrikerS" vs "Mahou Shoujo Lyrical Nanoha StrikerS")
as 0.9.
Links are saved as `auto` or `manual`, and manual links are never overwritten. A manual link
with no media means "ignored". Folders without a confident match are saved as `unmatched`
and appear on the Library page for manual linking.

**Comparing two lists.** `/user/:name/compare` (« Comparer nos carnets » on someone else's profile) loads both
whole lists once with genres and tags (`fetchComparisonList`, scores both in POINT_100 for the maths and in the
viewer's format for display) and computes everything client-side in `pages/compare/`. Both lists stay in the in-memory cache for `AppSettings.CompareCacheMinutes` (10 by default,
0 = no cache, Settings → Comparer nos carnets); « Relever à nouveau » drops them (`forgetComparisonLists`) and reloads. The affinity is the Pearson
correlation of both scores on titles both have seen and scored (at least 5), like the usual AniList affinity tools.
A taste profile (`tastes.ts`) weighs each genre and strong tag (rank ≥ 80, no spoilers; tag filters use the same bar) by how far its mean score
sits above the user's own mean, plus a bonus for how often it comes up; shared tastes are the ones both weigh
positively. The leads (`leads.ts`) are one user's seen, non-dropped titles the other hasn't seen (their « À voir »
can be kept), filtered by required / excluded genres and tags, formats, an episode (or chapter) range and a minimum score, and sorted by how well they fit
the receiver's profile. « Nos coups de cœur communs » lists titles both saw, ranked by the lower of the two scores
(then their sum): 10 + 2 ranks below 5 + 5, so only what both loved comes first.

**Share card.** The « Partager » button of the media page draws a 1200×576 card (×1.5 pixels) on a canvas
(`pages/media/shareCard.ts`) from the current theme's tokens, the cover, the banner, the progress and the
viewer's score. AniList's image CDN answers CORS, but without an `Origin` it answers with no `Vary` and a month of
cache, so the copy the page already shows would be reused without CORS and taint the canvas: the card asks for
the images with an extra query parameter to get a separate, CORS-enabled copy.
The card is copied to the clipboard (`ClipboardItem`) or saved through `shell.saveImage`.

**Scores in the feed.** AniList's list activities don't carry a score. For each feed page, `fetchActivities`
asks `Page.mediaList(userId_in, mediaId_in)` for the pairs of completed, rewatched or dropped activities (never episode progress) (AniList returns every user × media
combination, so only the activities' own pairs are kept, up to 3 pages of 50) and shows the user's current score
next to the title. The feed query also brings `likes` so hovering a heart lists who liked, with no request per hover.

**Notification targets.** `fetchNotifications` asks each notification what it points at and turns it into a `target`, a label plus a link. A liked list activity names the media and opens it. A status, a message or a reply quotes a plain-text excerpt (`excerptHtml`, spoilers hidden) and opens `/activity/:id`, the one page showing an activity with its replies open. The `activity` field of a notification can come without its media, so the notifications only bring `activityId`, and a second query reads those activities with `activities(id_in:)`. AniList doesn't say which reply was liked either, so that query also brings the replies, and the viewer's latest one liked by that user is picked; `?reply=` brings it into view. The app has no forum, so forum targets open `siteUrl` in the browser. Liked forum comments quote the comment, the rest quote the thread title.

**Favourites.** Character, staff and studio pages carry a `FavouriteButton` (`ToggleFavourite`, the heart flips at once and goes back on an error; hidden when logged out), like media pages. On the viewer's own profile, « Réorganiser mes favoris » makes the images of the four favourite grids draggable (`FavouriteGrid`, HTML drag and drop): dropping one on another gives it that place, and each drop is saved with `UpdateFavouriteOrder` (`api/queries/favourites.ts`, orders 1…n for the 25 favourites shown). Only the first 25 of a kind are loaded, so with more than that, the later ones keep their old order numbers. Studios are names, not images, so they aren't reorderable.

**Even grids.** Profile favourites (25 per kind, like anilist.co) use `pages/profile/FavouriteGrid.svelte`: as many
columns as fit, then equal rows (25 → 9 + 9 + 7), the short row centered. The media page's characters show as many
full rows as fit around 12 (12 on 4 columns, 15 on 5), and balance the rows when expanded.

## Where does my change go? (recipes)

| I want to… | Touch |
|---|---|
| Add a section to the media page | Component in `pages/media/` → an entry in `lib/mediaSections.ts` → a branch in `MediaPage.svelte` |
| Show a new AniList field on the media page | Add the field to `api/queries/media.ts` → render it in the right `pages/media/*Section.svelte` |
| Add a new page | `pages/<feature>/<Feature>Page.svelte` → add route (with its tab `title`) in `lib/routes.ts` → sidebar link in `components/Sidebar.svelte` if top-level; a page about one thing names its tab with `currentTabPage().describeWhenLoaded` |
| Add a new host capability | Service class in the right host folder → method in a `Bridge/Modules/*Module.cs` → type in `BridgeApi` (`lib/bridge.ts`) → table above |
| Change list-editing behaviour | `state/mediaList.svelte.ts` (`statusChangesFor` holds the status rules) |
| Change how entries are filed in custom lists, or add a condition to the rules | `lib/listRules.ts` (`matchesRule`, `filingFor`) → `ListRule.cs` + `ListRuleTests.cs` → `pages/settings/ListRuleEditor.svelte`; ready-made rules are in `lib/listRulePresets.ts` |
| Change how episodes are detected in filenames | `Library/ReleaseNameParser.cs` + a test case in `ReleaseNameParserTests.cs` |
| Change auto-matching strictness | `state/library.svelte.ts` (`AUTO_LINK_THRESHOLD`, `AUTO_LINK_MARGIN`) and `lib/titleMatch.ts` |
| Change what counts as "watched" | `Player/WatchTracker.cs` + `WatchTrackerTests.cs` |
| Change colours, fonts, spacing | `styles/tokens.css` only |
| Change automatic interface sizes | `Windowing/InterfaceScale.cs` + `InterfaceScaleTests.cs` |
| Add a setting | `AppSettings.cs` (+ `PublicSettings`) → `Settings` type in `lib/bridge.ts` → `pages/settings/` |
| Support another AniList markdown shortcut (like `img220(…)`) | `lib/markdown.ts` (`expandAniListSyntax`) → an entry in `pages/profile/aboutSyntax.ts` for the editor guide |
| Change how search links are built, or add a search tag | `lib/searchSite.ts` (`defaultSearchTemplates`, `searchTags`; the site itself is `AppSettings.SearchSiteUrl`) → `state/siteSearch.svelte.ts` |
| Read a release name better (team, quality, language, episodes) | `Search/ReleaseDetailsReader.cs` + the real name in `ReleaseDetailsReaderTests.cs` |
| Change which releases count as this anime, or how they are grouped and sorted | `pages/releases/releaseTopic.ts`, `pages/releases/releasePacks.ts` |

## Feature map

| AniList area | Status |
|---|---|
| Login (OAuth implicit grant) | ✅ |
| Home: continue watching (ready-to-play first), random pick (watching / planning / any popular anime not completed), airing soon (watching, or planned when episode 1 airs), season trends linking to a filtered Explorer, friends' activity | ✅ |
| Anime / manga list with status tabs, filter, sort, inline +1, airing anime grouped first, episodes out so far on airing anime | ✅ |
| Media page (restructured header, relations, characters, staff, stats, friends, tags, trailer, recommendations) | ✅ |
| Calendar: airing dates of watched anime (announced, then forecast), first episodes of planned anime, hidden anime, personal events repeating every few days with an attached anime, episode pace and group watch partners | ✅ |
| List entry editor (status, progress, score, dates, repeat, notes, private) | ✅ |
| Browse / search with filters, several genres / tags (required or excluded), minimum % per tag, list status labels and filter | ✅ |
| Character, staff (every voiced character once, first appearance), studio pages | ✅ |
| People search (characters, seiyuu, staff) | ✅ |
| Releases page: every result of the search site by subtitle language, batches first, single episodes regrouped into packs, magnet links | ✅ |
| Notifications with search buttons, naming and linking what was liked or answered | ✅ |
| Profile overview, favourites, rich "about" (images, centered blocks, click-to-reveal spoilers, YouTube players), recent activity | ✅ |
| About editor (`/about/edit`): markdown/HTML draft, live preview, tag guide with insert buttons | ✅ |
| Live profile: about updated from mpv playback through local template tags | ✅ |
| Anime songs (openings, endings, inserts) from AnisongDB with audio / HQ / MQ players | ✅ |
| Manga chapters from the manga site chosen in Settings, in a chosen language, in-app reader that updates chapter / volume progress | ✅ |
| Media page section order (Settings) | ✅ |
| Social: following feed, following / followers with mutual badges, follow / unfollow, user search with suggestions (`users(search)`, 300 ms after typing stops) | ✅ |
| Activity likes, replies (read, write, like), posting a status | ✅ |
| Local library + mpv playback + auto-sync | ✅ |
| Group watch: a code shared with friends; their list and live about follow the host's mpv | ✅ |
| Group watch tracking: a custom list of group watches, partners in the AniList note, their scores and dates, days taken, per-person sheet, partners remembered from sessions | ✅ |
| Custom lists filled by rules (status, release status, format, genres), and a page that finds and fixes misplaced entries | ✅ |
| Tabs: middle click opens a page in a new tab, recent tabs stay loaded | ✅ |
| Editing your own statuses, deleting your own activity (« ⋯ » menu), who liked on heart hover, scores on completions | ✅ |
| Editing / deleting your own replies, activity subscriptions | 🔜 next: `api/queries/activity.ts` + `components/ActivityReplies.svelte` |
| Comparing lists with another user: affinity, shared tastes, filtered leads both ways | ✅ |
| For you: 100 unseen anime picked from the viewer's favourite genres and tags | ✅ |
| Share card for a media entry (copy or save as PNG) | ✅ |
| A user's reviews (`/user/:name/reviews`, read-only) | ✅ |
| Writing reviews, forum, recommendations voting | 🔜 |
| User stats deep-dive (`/user/:name/stats`: scores, years, formats, statuses, countries, genres, tags, studios, seiyuu, staff) | ✅ |
| A user's following / followers with the ones shared with the viewer (`/user/:name/social`) | ✅ |
| Account settings editing (score format, title language) | 🔜. Still done on anilist.co for now |
