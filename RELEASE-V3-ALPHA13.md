StreamCloud V3 **3.0.0-alpha.13** is a preview for desktop, standalone Android and private self-hosting.

### Changes since alpha.12

- StreamCloud now appears on Linux packages and launchers, Windows and macOS app metadata, captures, settings exports and diagnostics. Existing settings backups and capture names remain readable.
- Remote Play can request 1440p. Xbox and the connection determine the actual stream resolution. Dashboard themes now cover more controls and panels.
- Improved Remote Play startup and recovery on Android and self-hosted web. Added [Docker Compose setup](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.13/packages/pages/SELF-HOSTING.md) for private installations.
- Updated Electron and Next.js, restricted device permissions, tightened web security headers and reduced controller polling when idle.

### Downloads

| Platform | Package |
| --- | --- |
| Windows x64 | EXE installer or portable ZIP |
| Linux x86_64 | AppImage or DEB |
| macOS on Apple silicon | arm64 DMG |
| Android | Standalone APK |
| Private web server | Node.js 24 self-host archive |

Verify downloads with **SHA256SUMS.txt**. Desktop packages are unsigned previews.

### Upgrading

**Android** keeps the existing application ID. The preview uses a CI debug key. If Android rejects an update because the signature changed, export settings and back up captures before removing the earlier APK. Uninstalling clears local data, including binding profiles and assignments that settings exports omit.

**Linux** users installing the renamed DEB should remove the previous V3 package first if the package manager reports conflicting files. Keep your user profile. AppImage users can replace their existing file.

**Self-hosting** users can replace the web bundle and keep their private server configuration. The Cloudflare Worker project name is now streamcloud. Check the target Worker and route before deploying an existing installation.

[User guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.13/USER-GUIDE.md)
