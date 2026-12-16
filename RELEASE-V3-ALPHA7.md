StreamCloud V3 3.0.0-alpha.7 is a preview release for desktop, Android and private self-hosting.

| Platform | Download |
| --- | --- |
| Windows x64 | EXE installer or portable ZIP |
| Linux x86_64 | AppImage or DEB |
| Apple silicon | arm64 DMG |
| Android | Standalone APK, signed with a temporary CI debug key |
| Self-host | Node.js 24 archive |

Verify downloads against `SHA256SUMS.txt`. Desktop packages are unsigned preview builds. Android requires APK signatures to install; this preview uses the CI debug key, not a maintained release key. If Android refuses to update an earlier preview, export settings, uninstall the previous APK, install alpha.7 and sign in again.

- The desktop app now has Xbox-inspired grouped navigation, a persistent friends rail, a global game search, and a redesigned Home experience with recently opened games.
- Android keeps its existing navigation and landscape layout.
- The Xbox-style profile highlights your avatar, presence, Gamerscore, friends, and recent achievement activity with game artwork and progress.
- The achievements overview summarizes Gamerscore and unlocked achievements across the automatically loaded game history.
- Mythic status is shown as unavailable rather than estimated because the Xbox data used by this client does not expose verifiable BaseGame achievement groups.
- Xbox presence, activity, and friend filters are available on Android as well as desktop.
- The self-hosted web bundle uses a branded site-password page and short-lived HttpOnly sessions. Microsoft device-code sign-in remains separate.
- Android stores the refresh token encrypted with Android Keystore and can restore sign-in after the app restarts.
- Stream provisioning retries bounded transient status failures. Remote Play recovery remains a new session and is limited to one automatic retry after interruption.
- Linux installation steps and the full package matrix are in the [user guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.7/USER-GUIDE.md). See the [self-hosting guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.7/packages/pages/SELF-HOSTING.md) for private-network setup.

V3 remains experimental. Emulator fixtures do not establish compatibility with every Xbox, controller, GPU, Android device or Linux distribution. Review diagnostics before sharing them; never publish credentials or unredacted logs.
