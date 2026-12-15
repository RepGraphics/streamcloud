# Self-host StreamCloud V3

The self-hosted bundle runs the V3 web client and its Xbox RPC backend on the same origin. A branded StreamCloud sign-in page protects every page, asset and RPC with the username and password you configure. Successful sign-in creates an HttpOnly, SameSite session that expires after 12 hours; sessions are kept in memory and end when the server restarts. Open `/logout` to end the current site session. Microsoft device-code sign-in is a separate step and uses your Xbox account.

## Start on the host

1. Install Node.js 24. Extract the **self-host** archive from the [StreamCloud releases](https://github.com/RepGraphics/streamcloud/releases). Keep `server.cjs` and `public/` together.
2. Pick a dedicated username and a long, unique password. Use your service manager or a secret manager to pass them in `STREAMCLOUD_USERNAME` and `STREAMCLOUD_PASSWORD`. The username cannot contain a colon. Keep these credentials separate from your Microsoft account.
3. Run `node server.cjs` and open `http://127.0.0.1:8787/` on the host. Enter the site credentials when prompted. Then select **Sign in with Microsoft** and complete the device-code flow on the official Microsoft site.

For an interactive test in Bash, enter the password without printing it:

```bash
export STREAMCLOUD_USERNAME=streamcloud
read -rs -p 'Site password: ' STREAMCLOUD_PASSWORD
printf '\n'
export STREAMCLOUD_PASSWORD
node server.cjs
```

Set `STREAMCLOUD_PORT` to change the port. The server listens on IPv4 loopback. Restart it after rotating the site password; restarting also invalidates existing sessions. The default cookie setting supports local HTTP on loopback.

## Open from another device

Run a trusted HTTPS reverse proxy on the **same host**. Keep the proxy reachable through your private network or VPN. Forward every path to the loopback server on the same origin and exempt authenticated responses from shared caching. Set `STREAMCLOUD_COOKIE_SECURE=true` for HTTPS deployments so browsers send the session cookie only over TLS. The host handles Xbox tokens while connecting to Xbox services, so give access only to people who trust the deployment.

In this Caddy example, replace the hostname with a name that resolves to your host. Configure TLS for that name and make sure the issuing certificate is trusted on your devices.

```caddyfile
streamcloud.example.net {
    reverse_proxy 127.0.0.1:8787
}
```

Open the HTTPS site in a fresh browser session. The StreamCloud sign-in page should appear before the V3 client; after entering the site credentials, select **Sign in with Microsoft** separately. Compatible browsers require a secure origin for features such as microphone access.

Use the standalone APK for the native Android app. Open the self-hosted site in an Android browser and enter the site username and password on its sign-in page. The companion’s Private V3 mode rejects HTTP Basic challenges; this self-hosted login uses a form and session cookie instead.

[Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) · [Caddy HTTPS configuration](https://caddyserver.com/docs/automatic-https)

## Build from source

With Node.js 24 and Yarn Classic 1.22.22, run from the root of a V3 release checkout:

```sh
yarn install --frozen-lockfile
yarn build:pages
yarn pages build:self-host
```

Deploy `packages/pages/dist/self-host/`. Keep each version’s `server.cjs` and `public/` together. To update, test the new version on a second loopback port before switching your proxy.

## Troubleshoot

| Symptom | Check |
| --- | --- |
| Startup exits immediately | Supply both credentials, keep `public/` alongside the server, and verify that the loopback port is free. |
| Login is rejected | Confirm the username and password. After five failed attempts from the same proxy connection, wait 15 minutes before trying again. |
| Login succeeds but the page returns to sign-in | Keep cookies enabled and verify that the proxy preserves `Host`, `Cookie`, and `Set-Cookie`. Set `STREAMCLOUD_COOKIE_SECURE=true` when the browser connects over HTTPS. |
| Dashboard opens but Xbox sign-in fails | Route `/trpc/` to the same server as the dashboard. Confirm that the host can reach Microsoft and Xbox. Generate a fresh device code if it expired. |
| Video never begins | Try the same account and Xbox in the desktop or Android app. Check the reported console power, WebRTC compatibility and first failed connection stage. |
