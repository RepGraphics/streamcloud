# StreamCloud — user and development guide

For a quick overview, screenshots and downloads, see the [project README](README.md).

## Start with the V3 preview

1. Choose your V3 build from [StreamCloud releases](https://github.com/RepGraphics/streamcloud/releases). On Windows, run the installer or extract the whole portable ZIP. On Android, open the standalone APK with the package installer.
2. Open StreamCloud, choose **Sign in with Microsoft**, and enter the displayed code on the official Microsoft sign-in page. Return to the app after Microsoft confirms the code.
3. Use **Consoles** for your Xbox or **Cloud Gaming** for games the signed-in account can stream. Choose **Check Remote Play** to see the console power, remote features and client compatibility.
4. Select **Controller connected directly to Xbox** only for a controller paired to the console. Android also offers **On-screen controller** in the stream controls.
5. Start with automatic bitrate and the default resolution. End the session from the playback toolbar so Xbox can acknowledge it.

With the V3 on-screen controller enabled, use **L3** and **R3** in the top row to click the left and right sticks. Drag the circular stick pads to move or aim.

Change **On-screen controller opacity** under **Settings → Controller**, or under **Stream controls → Input** while playing. StreamCloud saves the opacity on this device.

Choose **Picture framing → Fill landscape** in **Settings → Video & audio** or **Stream controls → Playback** to fill a wide screen. The picture keeps its proportions and may crop at the edges. Portrait playback fits the whole picture, and saved captures use the original video.

Fullscreen stays open during a brief network interruption while V3 waits for the current stream to recover. The fullscreen exit control remains available.

### Home and Game Pass discovery

**Jump back in** puts your last Xbox and recent cloud games within reach. Select a tile to open stream setup. **Played on cloud** comes from Xbox Cloud Gaming history. **Recently opened** comes from opening a game’s setup in StreamCloud. Clearing Recently opened on this device leaves your Xbox history unchanged.

Use the arrows or swipe to browse the row. In the **Recently added to Game Pass** showcase, choose a preview or use the arrows to change the featured game. Select **Play** for setup, **Game details** for more information and available console actions, or the star to save a favourite.

Select **Recently added** or **Cloud history** above the library to browse matching titles in Xbox order. Search, genre and availability filters still apply. **Refresh library** checks both Xbox lists again. If either service is unavailable, you can still browse the catalogue and local collections.

In **My Games**, choose **Recently added to Game Pass** in the title filter to find additions in the regional console catalogue. Combine it with **Not installed** to see which games you can request for your selected Xbox. The console and cloud catalogues can differ.

### Installed games and storage

Open **My Games** in the sidebar, Guide or **My Consoles**. Select the Xbox at the top of the page. Use **Installed** to find copies on that console, **Game Pass** for the regional console catalogue, or **Not installed** for games in this library you can request for that Xbox.

**Owned** looks up active digital game licences for the signed-in Microsoft account, including games outside Cloud Gaming. Subscriptions, trials, shared licences and discs alone do not count. PC-only titles appear without an Xbox install button. The Store may no longer list some games. If the licence check fails, StreamCloud labels any limited Cloud Gaming results. Select **Refresh** or sign back in to retry.

With multiple linked consoles, **Installed on** shows the selected Xbox’s name, including any custom name you set. Switch the Xbox at the top to check another console. Select **Install on Xbox** or **Uninstall** on a game card and confirm the game and console. The list refreshes when you dismiss the result. If the request is pending, check the console queue and refresh later.

In **My Consoles**, open the storage bar or **My games & apps** on an Xbox with remote management enabled. The card combines free and total space across all reported drives, including external storage. Browsing sends no power or launch commands.

* Select a drive to see only its titles. Select it again to see all drives.
* Search by name, switch between Games, Apps and Add-ons, or sort by size or last activity. Artwork, sizes and activity dates depend on what Xbox returns.
* Expand a game to open its achievements when a title ID is available or search Cloud Gaming when signed in to that service. A local installation doesn't guarantee cloud access. **Remote Play** opens setup for the selected Xbox.
* Use **Refresh titles** inside the library after installing a game. To update drive capacity, close the library and refresh **My Consoles**.

### Game details and progress

Choose **Cover grid** or **Compact list** in My Games. Home and My Games share the saved layout. Select a cover to see the game’s details, installation drive and available actions. For installed games on a powered-on Xbox, **Launch** opens a confirmation before changing the active game.

Use **Played**, **In progress** or **Completed** to filter by Xbox history within the current collection. Completed means every reported achievement is unlocked. **Recently played** sorts by your Xbox account’s play history, while **Last active** uses activity reported by the selected console. The PC-only and Xbox console filters use Store platform information and the console inventory.

Where Xbox provides them, game details show unlocked achievements, Gamerscore, time played and the last play date. Your profile’s **Recently played** row also shows total playtime. Xbox does not report playtime for every title. These figures are separate from local streaming session duration.

#### Console commands (preview)

* **Install** — Open a game’s details from Home. Select **Install on Xbox**, choose the destination console and confirm. This option requires a Store product ID. Xbox chooses the drive and checks availability. Installing a game doesn't purchase it.
* **Launch** — Expand an installed game on a powered-on console. Confirm before switching away from the current app. Remote Play is a separate action.
* **Uninstall** — Open **My Consoles → My games & apps → Games** and select **Uninstall** beside the drive on the game card. Check the console and drive, then confirm **Uninstall**. StreamCloud checks the current installation again before removal. If Xbox supplies neither an installation ID nor a valid drive and package ID pair, manage the game on the console.

A sent request doesn't guarantee completion. Check the queue or library on Xbox before repeating a command. If a power change cannot be confirmed, use **Check power** to read the latest state. Sleeping consoles offer **Wake Xbox** where supported.

### Xbox profile and game history

Open **Profile** from your gamerpic on desktop or the Android navigation bar. **Recently played** shows up to 12 games with visible play dates from Xbox, including games where you haven’t earned an achievement. Use the arrows, swipe, or move between tiles with your controller. **Achievement activity** below it has separate filters for unlocks and Gamerscore progress. If Xbox returns no visible play dates, only the achievement section appears.

Select a game to view its achievements. Controller **B** or Android **Back** returns to your profile. With Cloud Gaming access, **Search Cloud Gaming** looks up the name in your library. Editions and availability can vary, and you still choose whether to start a stream.

The profile uses the most recently played game’s wide artwork when available. Select **Personalize profile** to save a background for this account on this device. Choose **Restore default background** to return to game artwork.

**Achievements** shows total Gamerscore, known unlocks and the number of games where you earned the full Gamerscore. A **+** after an unlock count means more results are loading or Xbox omitted some counts. The full Gamerscore count uses the available game scores and includes any additional points Xbox lists for downloadable content.

### Friends and recent players

Select a player in **Friends** to see the Xbox activity they share. A friend’s card can also show their Gamerscore, bio, follower counts and preferred colour. When Xbox reports an active title and you have cloud access, select **Search Cloud Gaming** to look for it.

- **Recent players** requests up to 50 players from Xbox when you open the view. Search by gamertag or select a player to see their shared activity. Xbox determines who appears here. Select **Refresh** to request the list again.
- **Gamerscore** ranks you and your friends by lifetime Gamerscore. Players with the same score share a rank. Players without a shared score are omitted. Select your row to open Achievements or a friend’s row to see their activity.

Controller **B** or Android **Back** closes the player card. Press again from Recent players or Gamerscore to return to the friend list. Your friend filters stay in place.

[Android setup and controls](packages/android/README.md) · [Run the browser client on your own server](packages/pages/SELF-HOSTING.md)

### Desktop V3 GPU upscaling

Choose **AMD FSR 1 · 1440p** or **AMD FSR 1 · 4K** under **Settings → Video & audio → GPU upscaling**. You can also change it in stream setup or in the playback toolbar. FSR 1 upscales and sharpens decoded video locally using accelerated WebGL on supported AMD, NVIDIA, and Intel GPUs. The output is limited by the selected target and the GPU. Stream resolution and capture quality follow the video Xbox sends.

DLSS Super Resolution requires motion and depth data from the game engine. Xbox Remote Play and Cloud Gaming deliver decoded video to the player. NVIDIA offers a separate RTX Video Super Resolution feature for supported video players and browsers. [AMD FSR 1](https://gpuopen.com/fidelityfx-superresolution/) · [NVIDIA DLSS integration](https://developer.nvidia.com/rtx/streamline/get-started) · [NVIDIA RTX Video](https://www.nvidia.com/content/Control-Panel-Help/vLatest/en-us/mergedProjects/Display/Reference_Adjust_Video_Image_Settings.htm)

### Diagnose V3 playback

| Symptom | First check |
| --- | --- |
| Console missing | Use the Microsoft account associated with the Xbox, enable remote features, then refresh the console list. |
| Xbox stays asleep | Check its Sleep schedule and remote features. Test with the Xbox fully on, then try again from standby. |
| Failure before video | Open **Connection history and diagnostics**. Export the JSON and compare the last completed stage in awake and standby attempts. |
| Video stalls after playing | Check video, transport and keepalive events. Compare a lower bitrate and disable upscaling temporarily. With automatic Remote Play recovery enabled, V3 tries once after an interruption and makes another retry available after two minutes of stable video. |
| Buttons or mouse do not respond | Check which device the controller is paired to. Test bindings in **Settings → Controller** and press Escape to release mouse capture. |

Use **Settings → Backup** to export device preferences. Activity can reopen diagnostics and keep optional local session history. Review diagnostic files before sharing. Include the device, console power state and approximate time of the failure.

After a disconnect, open **Activity → Diagnostics reports → Latest connection failure** to review or export the latest report while signed in. The report includes Xbox keepalive outcomes when available. Closing the app or signing out clears the temporary report.

[![Desktop installers](https://github.com/RepGraphics/streamcloud/actions/workflows/fork-installers.yml/badge.svg?branch=main-v2)](https://github.com/RepGraphics/streamcloud/actions/workflows/fork-installers.yml)
[![CodeQL](https://github.com/RepGraphics/streamcloud/actions/workflows/codeql-analysis.yml/badge.svg?branch=main-v2)](https://github.com/RepGraphics/streamcloud/actions/workflows/codeql-analysis.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An independently maintained fork of [Greenlight](https://github.com/unknownskl/greenlight), an open-source desktop client for Xbox Remote Play and Xbox Cloud Gaming. StreamCloud develops a redesigned interface, additional streaming controls and an optional experimental V3 player.

**Windows · Linux · macOS · Linux handhelds**

[Downloads](#downloads) · [Features](#features) · [Getting started](#getting-started) · [Troubleshooting](#troubleshooting) · [Development](#development)

> The classic player remains the default and is recommended for reliability. V3 is experimental; compatibility with every console, controller and operating system is not yet established.

## Features

### Dashboard and library

- Xbox-inspired navigation, console search, favourites and quick reconnect.
- Cloud game library, favourites and recently played titles.
- Friends, social hub and achievement browsing.
- Handheld-friendly layout and controller-based dashboard navigation.

### Streaming

| Feature | Classic | V3 experimental |
| --- | --- | --- |
| Xbox Remote Play and Cloud Gaming | Yes | Yes |
| Bitrate presets and requested display resolution | Yes | Yes |
| Standard video playback | Yes | Yes |
| WebGPU rendering | — | Experimental |
| Controller profiles, remapping and calibration | Yes | Yes |
| Console-paired controller mode | Yes | Yes |
| On-screen touch gamepad | Experimental | Experimental |
| Direct touchscreen input | Experimental | Experimental (standard video, single contact) |
| Native mouse/keyboard | — | Experimental |
| Video filters and sharpening | Yes | Yes |
| Screenshots and picture-in-picture | Yes | Standard video only |
| Local clips | Yes | Standard video only |
| Live network graphs and diagnostic exports | Yes | Yes |
| Automatic Remote Play recovery | Opt-in | Opt-in |
| Local session history | Opt-in | Opt-in |

Some features depend on Xbox service capabilities and platform support. Requested resolution is a preference, not a guaranteed encoded resolution. Automatic recovery starts a new session, rather than seamlessly resuming the old one. Optional adaptive recovery lowers the next attempt's bitrate only when fresh metrics indicate sustained poor connection quality; saved preferences are unchanged. In either engine, open Connection quality to select a temporary bitrate (including unlimited / automatic). Confirm the restart to negotiate the new preference; this does not change bitrate live.

## Downloads

- [Fork releases](https://github.com/RepGraphics/streamcloud/releases): published releases, when available.
- [Fork desktop installers](https://github.com/RepGraphics/streamcloud/actions/workflows/fork-installers.yml): development builds from successful workflow runs on `main-v2`.

Open a successful workflow run and download the artifact for your platform. GitHub may require you to sign in. Extract the artifact archive before launching the installer.

| Platform | Packages currently produced |
| --- | --- |
| Windows x64 | NSIS installer (.exe) or ZIP |
| Linux x86_64 | AppImage or Debian package (.deb) |
| macOS | Classic universal DMG; V3 Apple silicon DMG |
| Android | Standalone V3 APK |
| Web | Self-host archive for a Node.js 24 server |

Not every release contains every package. Check that release's assets and notes for the exact build and architecture.

### Install by platform

- **Windows:** Run the downloaded `.exe` installer, or extract the ZIP and launch `StreamCloud.exe`.
- **Debian or Ubuntu (x86_64):** Install the downloaded package from a terminal with `sudo apt install ./<downloaded-file>.deb`.
- **Other supported x86_64 Linux distributions:** Make the AppImage executable and launch it:

  ```sh
  chmod +x ./<downloaded-file>.AppImage
  ./<downloaded-file>.AppImage
  ```

- **macOS:** Open the DMG and drag StreamCloud into Applications. Classic's universal DMG supports Intel and Apple silicon Macs; the current V3 DMG is for Apple silicon.
- **Android:** Install the standalone APK on Android 8.0 or later with an up-to-date Android System WebView. If prompted, allow APK installation for the browser or file manager that opened it. The Android preview uses a CI debug key. If Android rejects the update because the signature differs, export your settings, uninstall the earlier preview, install the new APK and sign in again.
- **Self-hosted web:** Extract the archive on a host with Node.js 24, configure `STREAMCLOUD_USERNAME` and `STREAMCLOUD_PASSWORD`, then run `node server.cjs`. Set `STREAMCLOUD_COOKIE_SECURE=true` behind an HTTPS proxy. Follow [Self-host StreamCloud V3](packages/pages/SELF-HOSTING.md) for private-network setup.

Maintainers can manually run the installer workflow with **draft_release** enabled to prepare an unpublished development prerelease containing all three platform artifacts, SHA-256 checksums and recent commit notes. Review the draft before publishing.

Development installers are not guaranteed to be signed or notarized. Verify the source before running them. Artifacts expire according to GitHub retention settings.

For published versioned releases, Settings → About → Update Checker offers an integrated download when exactly one compatible installer has a GitHub-published SHA-256 digest (Windows x64 NSIS, Linux x64 AppImage or universal macOS DMG). Choose a destination folder; the app validates size and digest before making the file available. Existing files are not overwritten. Other releases retain the release-page link. A matching digest detects corruption, not publisher identity; the application never automatically executes an unsigned installer. Before revealing the downloaded file, it rechecks its SHA-256 digest, size and regular-file identity. Modified or missing files must be downloaded again. This cannot prevent a later modification in the file manager.

The original [Flathub package](https://flathub.org/apps/details/io.github.unknownskl.greenlight) belongs to upstream Greenlight and does not include this fork's changes.

## Getting started

1. Sign in with your Microsoft/Xbox account.
2. For Remote Play, enable remote features on your Xbox and select your console.
3. For Cloud Gaming, select an entitled game in the cloud library. Availability depends on account, subscription, game and region.
4. Configure streaming quality in **Settings → Streaming**.

### Experimental V3 player

Select V3 under **Settings → Streaming → Streaming engine**. Begin with standard video rendering, automatic bitrate and automatic H.264 profile selection. Return to Classic if you encounter stability or compatibility issues.

If your controller is paired directly to the Xbox, enable **Controller connected to Xbox** under **Settings → Input** before opening the stream. This prevents either player from registering a virtual controller or forwarding local input during Remote Play. The setting is saved between sessions.

Both engines support live brightness, contrast, saturation, sharpening, presets and display scaling. Use the video filters button in the streaming toolbar; save defaults explicitly to apply them to future sessions. Capture files remain unfiltered.

Press **F8** (default) to pin the streaming toolbar. Configure additional streaming shortcuts under Settings → Input. Use it to access network graphs, video adjustments, screenshots, clips and recovery controls.

Recording is opt-in, local WebM capture (up to five minutes, with a 128 MiB stop threshold). Screenshots and clips do not include visual filters or interface overlays. Save recordings before leaving the session; temporary clips are held in memory. Explicitly save screenshots and clips to the local Capture library under Settings for preview, rename, download or deletion. The library is limited to 512 MiB or 200 items and does not automatically delete existing captures.

### Track achievements during play (V3)

Open **Stream controls → Tracker** during Cloud Gaming or Remote Play. Cloud Gaming selects the game when its Xbox title ID is available. Remote Play can suggest a foreground Xbox game from your account activity. That activity can come from another console. Choose the game from Xbox history if the suggestion is missing or incorrect.

Pin up to three locked achievements, then close the controls to see them over the video. Choose **Move to right** or **Move to left** to keep the tracker clear of the game’s HUD. **Load more achievements** retrieves the next page. Turn off **Locked only** to see earned achievements.

While you have pins, the app checks progress about once a minute in the foreground. You can also refresh manually. Xbox may delay updates. The tracker and the Achievements page show a numeric counter when Xbox supplies one unambiguous objective. Secret achievements stay hidden until unlocked.

Pins last for the current stream. Selecting a different game or choosing **Clear pins** removes them. The overlay is hidden while controls or picture-in-picture are open.

### Game binding profiles (V3)

1. Open **Settings → Controller → Game binding profiles**. Choose **New profile**, enter a name and select **Create profile**. This copies the currently selected layout. Select **Device defaults** to edit the original layout.
2. Expand **Keyboard & mouse bindings**. Choose **Use WASD + mouse preset** or select a controller action and a primary or alternate input. Select **Bind input** and press a key, click a mouse button or scroll in the capture area. Use **Test keyboard & mouse bindings** to try the profile without starting a stream.
3. In stream setup, enable **Keyboard & mouse controller emulation**, choose the profile and select **Always use for this game** or **Always use for this Xbox**. You can also create a profile here from the current session and opt into automatic loading.

Cloud Gaming matches the game ID. Remote Play connects to the Xbox dashboard, so automatic loading uses the console ID. When you change games on that Xbox, open **Input** during playback to switch profiles without reconnecting. A controller connected directly to the console takes precedence.

Settings edits save immediately. In a stream, edits last for that session unless you select **Update profile** to change every linked game or **New profile** to save a separate copy. **Remove automatic profile** leaves the current session unchanged. On the next launch, the ordinary saved setup or device defaults apply. Profiles override only keyboard emulation and mouse bindings. They leave video quality, audio and physical controller mappings alone.

Profiles and assignments stay on this device across restarts and are excluded from settings exports. You can store up to 50 profiles and 100 automatic assignments. Rename, unlink or delete profiles under **Settings → Controller**.

### Keyboard gamepad emulation

Enable keyboard emulation in input settings. Default mappings include:

| Control | Key |
| --- | --- |
| D-pad | Arrow keys |
| A / B | A or Enter / B or Backspace |
| X / Y | X / Y |
| Nexus | N |
| LB / RB | [ / ] |
| LT / RT | - / = |
| View / Menu | V / M |

Classic's experimental on-screen controller is available with **Enable Touch input**; toggle the overlay with the Touch controls button. It uses the existing virtual controller slot and preserves native touchscreen input outside the overlay. Console-paired mode takes precedence. Live Xbox testing is still required.

### Multiple controllers (V3 experimental)

Enable Multiple client controllers under Settings → Input before starting V3. Up to four locally connected physical controllers receive separate slots; actual multiplayer support depends on the Xbox service and game. Keyboard and touch emulation use slot zero. Console-paired controller mode takes precedence.

### Instant replay (experimental)

Enable Instant replay in the streaming toolbar to keep recent standalone WebM segments in memory. Save recent segment to download or add it to the capture library. Segments rotate every 15, 30 or 60 seconds (configurable in Settings → Streaming), with a 32 MiB cap per segment; a saved segment may be shorter and is not guaranteed to contain exactly the selected preceding duration. Replay is opt-in per session, standard-video only, mutually exclusive with manual recording, and stops on disconnect. Unsaved replay buffers are discarded. It can increase encoding load.

## Troubleshooting

- **Black screen or frozen stream:** compare Classic and V3 with the same console and quality settings. V3 has media and statistics stall detection and retries Remote Play once by default after interrupted playback. A recurring failure should still be reported.
- **Console controller stops responding:** enable console-connected controller mode before starting Classic or V3 and reconnect the stream.
- **WebGPU or capture problems:** use standard video rendering. Screenshot, picture-in-picture and recording support depends on the platform.
- **Handheld controls:** enable the handheld layout in settings and configure the device's controller mapping as needed.

For V3 issues, press F8, open the toolbar and select **Export diagnostics**. Current exports retain up to three preceding attempts and include connection states and stale-statistics detection. Open exported reports locally under Settings → Diagnostics viewer to inspect individual recovery attempts and network graphs. Review any attachments before sharing. Never post authentication tokens, passwords, account identifiers or unredacted network logs.

Report fork-specific bugs and requests in [Issues](https://github.com/RepGraphics/streamcloud/issues). Include the exact commit/build, OS, player engine, controller connection method and reproduction steps.

## Development

Use Node.js 24 (the installer CI version) and Yarn Classic 1.22.22. The repository also contains a Node 22 version pin in `.nvmrc`; match CI when diagnosing build issues.

```sh
git clone --branch main-v2 https://github.com/RepGraphics/streamcloud.git
cd streamcloud
git submodule update --init --recursive
npm install --global yarn@1.22.22
yarn install --frozen-lockfile
yarn desktop test
# Node 24: test coverage report
yarn desktop test:coverage
yarn desktop dev
```

Build installers:

```sh
yarn desktop build
```

Output: `packages/desktop/dist/`. To compile without packaging, use `yarn desktop build --no-pack`.

See [desktop development](packages/desktop/README.md), [player internals](packages/player/README.md), [contribution guidance](CONTRIBUTING.md) and the [fork changelog](CHANGELOG.md).

## Privacy and security

Microsoft authentication is required for Xbox services. Desktop token storage uses Electron secure storage where supported; protection depends on the OS. The optional WebUI is intended for localhost and uses authentication. Do not expose it directly to the public internet. Session history is disabled by default; diagnostic and gameplay exports are user-initiated.

See [security reporting](SECURITY.md).

## Credits and licence

Based on [Greenlight by UnknownSKL (Jim Kroon)](https://github.com/unknownskl/greenlight) and its contributors, including [xbox-xcloud-player](https://github.com/unknownskl/xbox-xcloud-player). Fork maintained in [RepGraphics/streamcloud](https://github.com/RepGraphics/streamcloud). Original copyright and [MIT licence](LICENSE) retained.

StreamCloud is unofficial and not affiliated with Microsoft or Xbox. All trademarks belong to their respective owners.
