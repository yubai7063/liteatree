# Production image for apps/server plus the three front-end builds (docs/ARCHITECTURE.md §3, deploy/README.md).
# Built on the server itself by deploy/deploy.sh, so the native modules match its platform.

FROM node:26-bookworm-slim AS build
RUN npm i -g pnpm@9.15.9
WORKDIR /src
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build
# Server with production deps only; workspace packages are consumed as source, tsx runs them.
RUN pnpm --filter @tree/server deploy --prod /out
# Dev-only files the viewer ships in public/: the postMessage harness and the theme fixtures.
RUN rm -rf apps/viewer/dist/dev apps/viewer/dist/fixtures

FROM node:26-bookworm-slim
LABEL project=liteatree
ENV NODE_ENV=production \
    PORT=8787 \
    TRUST_PROXY=1 \
    MEDIA_DIR=/data/media \
    BACKUP_DIR=/data/backup \
    VIEWER_DIST=/app/web/viewer \
    CONSOLE_DIST=/app/web/console \
    LANDING_DIST=/app/web/landing \
    PATH=/app/server/node_modules/.bin:$PATH
WORKDIR /app/server
COPY --from=build /out ./
COPY --from=build /src/apps/viewer/dist /app/web/viewer
COPY --from=build /src/apps/console/dist /app/web/console
COPY --from=build /src/apps/landing/dist /app/web/landing
RUN mkdir -p /data/media /data/backup && chown -R node:node /data/media
USER node
EXPOSE 8787
CMD ["tsx", "src/main.ts"]
