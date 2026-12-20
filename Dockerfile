FROM node:24-bookworm-slim AS build
WORKDIR /src
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json yarn.lock ./
COPY packages/logger/package.json packages/logger/
COPY packages/player/package.json packages/player/
COPY packages/platform/package.json packages/platform/
COPY packages/pages/package.json packages/pages/
COPY packages/desktop-v3/package.json packages/desktop-v3/
RUN --mount=type=cache,target=/usr/local/share/.cache/yarn \
    yarn install --frozen-lockfile --ignore-scripts --non-interactive

COPY LICENSE tsconfig.base.json ./
COPY packages/ packages/
RUN yarn build:pages && yarn pages build:self-host \
    && node --test packages/pages/scripts/self-host.test.cjs

FROM node:24-alpine
WORKDIR /app
COPY --from=build /src/packages/pages/dist/self-host/ ./
ENV NODE_ENV=production STREAMCLOUD_HOST=0.0.0.0 STREAMCLOUD_COOKIE_SECURE=true
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.STREAMCLOUD_PORT||8787)+'/login',{method:'HEAD',redirect:'manual'}).then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server.cjs"]
