# syntax=docker/dockerfile:1
# This site's production image: the official ddcore image, which brings the
# binary, pg_dump for backups and the timezone data, with the site on top.
# The tag is the ddcore minor series this site runs: each deploy takes its
# newest patch. Keep it inside the "ddcore" range of ddcore.json and move
# both in the same commit; `:0.33.N` pins one exact release instead.
FROM ghcr.io/jrvidotti/ddcore:0.33

COPY ddcore.json ./
COPY apps/ ./apps/

# The base image does the rest: WORKDIR /app, uploads and local backups in
# /data (mount a volume there, or set DDCORE_STORAGE=s3), $PORT honoured, and
# CMD ["ddcore", "start"], which migrates before it serves.
