StreamCloud V3 3.0.0-alpha.10 is a preview release for desktop, Android and private self-hosting.

| Platform | Download |
| --- | --- |
| Windows x64 | EXE installer or portable ZIP |
| Linux x86_64 | AppImage or DEB |
| Apple silicon | arm64 DMG |
| Android | Standalone APK, signed with a CI debug key |
| Self-host | Node.js 24 archive |

Verify downloads against `SHA256SUMS.txt`. Desktop packages are unsigned preview builds. Android requires an APK signature to install; this preview uses the CI debug key, not a maintained release key. If Android refuses to update an earlier preview, export settings, uninstall the previous APK, install alpha.10 and sign in again.

- Friends and achievements have refreshed Xbox-inspired layouts, with clearer online status and more prominent achievement artwork and unlock states.
- My Consoles now offers confirmed remote power-off for consoles with remote management enabled. Powering off ends any active Remote Play session.
- Android Remote Play adds picture-in-picture controls.
- Web Remote Play and Cloud Gaming can be started in a separate stream window. The stream can continue if you leave or close the original tab; keep the stream window open and end the session there when finished.
- The Xbox-style profile, achievement history, presence and friend features remain available across supported clients.
- The self-hosted web bundle uses a branded site-password page and short-lived HttpOnly sessions. Microsoft device-code sign-in remains separate.
- Android stores the refresh token encrypted with Android Keystore and can restore sign-in after the app restarts.
- Stream provisioning retries bounded transient status failures. Remote Play recovery remains a new session and is limited to one automatic retry after interruption.
- Linux installation steps and the full package matrix are in the [user guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.10/USER-GUIDE.md). See the [self-hosting guide](https://github.com/RepGraphics/streamcloud/blob/streamcloud-v3.0.0-alpha.10/packages/pages/SELF-HOSTING.md) for private-network setup.

V3 remains experimental. Emulator fixtures do not establish compatibility with every Xbox, controller, GPU, Android device or Linux distribution. Browser streaming depends on the separate player window remaining open. Review diagnostics before sharing them; never publish credentials or unredacted logs.
