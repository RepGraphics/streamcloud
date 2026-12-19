StreamCloud V3 3.0.0-alpha.11 is a preview for desktop, standalone Android and private self-hosting.

- **My Games** shows owned titles from the signed-in Microsoft account independently of Cloud Gaming access. PC-only games appear without Xbox installation controls. [PR #146](https://github.com/RepGraphics/streamcloud/pull/146)
- **My Consoles** shows installed games, drive storage and the selected console. Uninstall controls require confirmation and recheck the selected game installation before sending the command. [PRs #142–145](https://github.com/RepGraphics/streamcloud/pull/142)
- **Home** brings Remote Play and recently opened Cloud Gaming titles together. The controller-friendly Guide and friend activity are accessible from the dashboard. [PRs #136–139](https://github.com/RepGraphics/streamcloud/pull/136)
- **Xbox profiles** show recently played titles, achievement progress and recent players. Friends views include lifetime Gamerscore standings. [PR #140](https://github.com/RepGraphics/streamcloud/pull/140) · [PR #141](https://github.com/RepGraphics/streamcloud/pull/141)

| Platform | Download |
| --- | --- |
| Windows x64 | EXE installer or portable ZIP |
| Linux x86_64 | AppImage or DEB |
| Apple silicon | arm64 DMG |
| Android | Standalone APK |
| Private self-host | Node.js 24 archive |

Verify your download against `SHA256SUMS.txt`. Desktop packages are unsigned preview builds. The Android APK uses a CI debug key. If Android rejects an update because the signature differs, export your settings, uninstall the earlier preview, install alpha.11 and sign in again.

Installation instructions cover the desktop packages and Android. The self-hosting guide covers the private web server setup. [User guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.11/USER-GUIDE.md) · [Self-hosting guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.11/packages/pages/SELF-HOSTING.md)
