# Single-container image for the standalone 3D Christmas tree (local branch).

FROM node:26-bookworm-slim AS build
RUN npm i -g pnpm@9.15.9
WORKDIR /src
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build
# Server with production deps only; workspace packages are consumed as source, tsx runs them.
RUN pnpm --filter @tree/server deploy --prod /out
# Remove dev-only fixtures and preview harness from the viewer build.
RUN rm -rf apps/viewer/dist/dev apps/viewer/dist/fixtures

FROM node:26-bookworm-slim
LABEL project=liteatree-local
ENV NODE_ENV=production \
    PORT=8787 \
    DATA_DIR=/data \
    TRUST_PROXY=true \
    VIEWER_DIST=/app/web/viewer \
    PATH=/app/server/node_modules/.bin:$PATH
WORKDIR /app/server
COPY --from=build /out ./
COPY --from=build /src/apps/viewer/dist /app/web/viewer
RUN mkdir -p /data/media && chown -R node:node /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:8787/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["tsx", "src/main.ts"]
