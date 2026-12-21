# Self-host StreamCloud V3

The self-hosted bundle runs the V3 web client and its Xbox RPC backend on the same origin. A branded StreamCloud sign-in page protects every page, asset and RPC with the username and password you configure. Successful sign-in creates an HttpOnly, SameSite session that expires after 12 hours; sessions are kept in memory and end when the server restarts. Open `/logout` to end the current site session. Microsoft device-code sign-in is a separate step and uses your Xbox account.

## Deploy on Dokploy

Use one **Docker Compose** service with a dedicated HTTPS hostname. Keep access restricted to your private network or VPN. The server handles Xbox tokens. Only use a host and proxy you trust.

1. Create a **Docker Compose** resource in your Dokploy project. Select Git as the source and enter the following settings.

   | Setting | Value |
   | --- | --- |
   | Repository | `https://github.com/RepGraphics/streamcloud.git` |
   | Branch | `main` |
   | Compose path | `./docker-compose.yml` |

2. In **Environment**, set both site credentials and save. Generate a unique password in your password manager or with `openssl rand -hex 32`. Paste the generated value into Dokploy. An empty password stops deployment.

   ```dotenv
   STREAMCLOUD_USERNAME=streamcloud
   STREAMCLOUD_PASSWORD=
   ```

3. Point your hostname at the Dokploy proxy. In **Domains → Add Domain**, select **streamcloud**, set the host to your hostname, path to `/` and container port to **8787**. Enable HTTPS with a trusted certificate. Forward HTTP internally and preserve the original Host header. Route the entire hostname, including `/login` and `/trpc/`.
4. Deploy. The first build installs dependencies, compiles V3 and runs the server tests. Once healthy, open your HTTPS address, enter the site credentials and select **Sign in with Microsoft**. Use the same steps to check access after an update.

The [Compose file](https://github.com/RepGraphics/streamcloud/blob/main/docker-compose.yml) builds from the repository root. Choose Compose mode, since Docker Stack cannot build the image. Dokploy handles proxy routing through its [Domains tab](https://docs.dokploy.com/docs/core/docker-compose/domains). No host port, database or volume is needed. Keep one replica because sessions are stored in memory. A redeploy signs out site sessions. To rotate credentials, update **Environment** and redeploy.

## Run locally with Docker Compose

Install Docker with Compose v2 or later. From a source checkout, copy the example once and edit `.env` to set a unique site password. Keep the file private. Use single quotes around values containing a literal `$` or `#`.

```sh
git clone https://github.com/RepGraphics/streamcloud.git
cd streamcloud
cp .env.example .env
# Edit .env before continuing
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build --wait
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787). Only the local override publishes a port on loopback and allows the site cookie over HTTP. If the port is busy, set `STREAMCLOUD_PORT=8788` in `.env` and use that port in your browser. Leave the internal container port at 8787.

```sh
docker compose logs --tail=50 streamcloud
docker compose -f docker-compose.yml -f docker-compose.local.yml down
```

To update, pull the new source and repeat the same `up` command. To put the service behind a containerised HTTPS proxy, omit the local override and route to `http://streamcloud:8787` on a shared Docker network. The base file enables secure cookies. Use a dedicated hostname without a path prefix.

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

Set `STREAMCLOUD_PORT` to change the port. Direct Node.js installs listen on IPv4 loopback by default. The Docker image sets `STREAMCLOUD_HOST=0.0.0.0` inside its network namespace so the proxy can reach it. Leave this variable unset on a bare host. Restart after rotating the password to invalidate existing sessions.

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

Deploy `packages/pages/dist/self-host/`. Keep each version’s `server.cjs` and `public/` together, including the generated `.gz` files. To update, test the new version on a second loopback port before switching your proxy.

The server can send precompressed JavaScript and CSS. Browsers can keep a private copy and must revalidate it with the server on each use. Preserve `Accept-Encoding`, `Vary`, `ETag` and `If-None-Match` through the proxy. Keep shared caching disabled so every request still checks the session. HTML, sign-in and Xbox RPC responses use `no-store`.

## Troubleshoot

| Symptom | Check |
| --- | --- |
| Dokploy returns 502 | Confirm the service is healthy, the upstream uses HTTP on port 8787 and the domain points to `streamcloud`. Keep the local override out of Dokploy. |
| Compose reports a missing variable | Set both values in Dokploy Environment or the local `.env` alongside the Compose file. Save and redeploy. |
| Startup exits immediately | Supply both credentials, keep `public/` alongside the server, and verify that the loopback port is free. |
| Login is rejected | Confirm the username and password. After five failed attempts from the same proxy connection, wait 15 minutes before trying again. |
| Login succeeds but the page returns to sign-in | Keep cookies enabled and verify that the proxy preserves `Host`, `Cookie`, and `Set-Cookie`. Set `STREAMCLOUD_COOKIE_SECURE=true` when the browser connects over HTTPS. |
| Dashboard opens but Xbox sign-in fails | Route `/trpc/` to the same server as the dashboard. Confirm that the host can reach Microsoft and Xbox. Generate a fresh device code if it expired. |
| Video never begins | Try the same account and Xbox in the desktop or Android app. Check the reported console power, WebRTC compatibility and first failed connection stage. |
