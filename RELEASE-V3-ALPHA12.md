StreamCloud V3 3.0.0-alpha.12 is a preview for desktop, standalone Android and private self-hosting.

### What's new since alpha.11

- **Home** brings back your recent Xbox Cloud Gaming sessions. Browse recent Game Pass additions for your region in My Games. [PR #151](https://github.com/RepGraphics/streamcloud/pull/151)
- **Achievement tracker** lets you pin up to three locked achievements over the stream, follow objective progress and move the tracker to either side of the screen. [PR #150](https://github.com/RepGraphics/streamcloud/pull/150)
- **Keyboard and mouse profiles** load automatically for individual cloud games or Remote Play consoles. Switch layouts from Input while playing. [PR #149](https://github.com/RepGraphics/streamcloud/pull/149)
- **My Games and Profile** show achievement progress and time played when Xbox provides it. Switch between grid and list views in My Games. [PR #148](https://github.com/RepGraphics/streamcloud/pull/148)

### Downloads

| Platform | Download |
| --- | --- |
| Windows x64 | EXE installer or portable ZIP |
| Linux x86_64 | AppImage or DEB |
| Apple silicon | arm64 DMG |
| Android | Standalone APK |
| Private self-host | Node.js 24 archive |

Verify your download against `SHA256SUMS.txt`. Desktop packages are unsigned preview builds.

**Android upgrade** — The APK uses a CI debug key. If Android rejects the update because the signature differs, export your settings and back up any captures before uninstalling the previous preview. Uninstalling clears app data. Binding profiles and assignments are stored locally and are excluded from settings exports. Install alpha.12 and sign in again.

[User guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.12/USER-GUIDE.md) · [Self-hosting guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.12/packages/pages/SELF-HOSTING.md)
