# syntax=docker/dockerfile:1
# This site's production image: the official ddcore image, which brings the
# binary, pg_dump for backups and the timezone data, with the site on top.
# The tag is the ddcore minor series this site runs: each deploy takes its
# newest patch. Keep it inside the "ddcore" range of ddcore.json and move
# both in the same commit; `:0.33.N` pins one exact release instead.
# The phone app (apps/workout/client/app) is a static SvelteKit build that ddcore serves at /treino:
# built here, copied into the site below.
FROM node:22-slim AS app
WORKDIR /src
RUN corepack enable
COPY apps/workout/client/app/package.json apps/workout/client/app/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/workout/client/app/ ./
RUN pnpm build

FROM ghcr.io/jrvidotti/ddcore:0.33

COPY ddcore.json ./
COPY apps/ ./apps/
COPY --from=app /src/build ./apps/workout/client/app/build

# The base image does the rest: WORKDIR /app, uploads and local backups in
# /data (mount a volume there, or set DDCORE_STORAGE=s3), $PORT honoured, and
# CMD ["ddcore", "start"], which migrates before it serves.
