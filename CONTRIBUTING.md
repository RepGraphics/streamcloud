# Contributing

Contributions to this fork are welcome. Please use [fork issues](https://github.com/RepGraphics/streamcloud/issues) and [pull requests](https://github.com/RepGraphics/streamcloud/pulls) against `main`. Upstream Greenlight is a separate project.

1. Describe the problem and proposed change.
2. Branch from current `main`.
3. Install dependencies with Yarn Classic and the CI Node version.
4. Keep changes focused, add regression tests, and update documentation and translations where applicable.
5. Run `yarn desktop test` and `yarn desktop build --no-pack` before submitting.
6. For streaming changes, test Classic and V3 on real hardware where possible. Include console-connected and PC-connected controllers and sustained sessions beyond one minute. Clearly state tests you could not perform.

Do not commit credentials, authentication dumps, private diagnostic data or generated installers. Keep the MIT licence and upstream attribution intact. Report security issues privately as described in [SECURITY.md](SECURITY.md).

Documentation-only changes do not need to trigger a release or installer build.

## Testing V3

Run these commands from the repository root with Node 24 and Yarn Classic. Build the shared packages first with `yarn build:depsv3`.

| Target | Local checks |
| --- | --- |
| Shared platform | `yarn test:v3` |
| Desktop | `yarn desktopv3 build --no-pack` then `node packages/desktop/tests/smoke.cjs v3`. On headless Linux, prefix the smoke command with `xvfb-run -a`. |
| Cloudflare Worker | `yarn pages build` then `yarn pages test run`. This starts a temporary local Worker against the exported site. |
| Self-host | After the web build, run `yarn pages build:self-host` then `node --test packages/pages/scripts/*.test.cjs`. Check browser login and logout behind the intended HTTPS proxy. |
| Android | Run `yarn desktopv3 build:android` and follow the [Android build and emulator checks](.github/workflows/android-companion.yml). Test the standalone and companion variants separately. |

Record the device, OS, network and duration for live streaming tests. Check console wake, controller input, audio, recovery after a connection drop and session cleanup. Keep simulated and live Xbox results separate.
