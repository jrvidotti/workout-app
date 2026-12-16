# workout

A [ddcore](https://ddcore.dev) site: apps written as TypeScript DocTypes, run by the
`ddcore` binary on PostgreSQL.

## Requirements

- The ddcore CLI:

  ```bash
  curl -fsSL https://raw.githubusercontent.com/jrvidotti/ddcore/main/install.sh | sh
  ddcore version
  ```

- [Docker](https://docs.docker.com/get-docker/) with Compose, for the database.

## Setup

```bash
docker compose up -d                              # PostgreSQL, see docker-compose.yml
cp .env.example .env                              # optional: per-machine settings and secrets
ddcore migrate                                    # creates the tables and prints the Admin password
ddcore dev                                        # hot reload
```

Open <http://localhost:8097> and sign in as `Admin` with the password `ddcore migrate` printed.
Change it with `ddcore user passwd Admin <password>`.

The site connects to `postgres://workout:workout@localhost:5432/workout?sslmode=disable` (`dsn` in `ddcore.json`). To use another database on one machine, set `DDCORE_DSN` in `.env` instead of editing `ddcore.json`.
`docker compose down` stops the database, and `docker compose down -v` also deletes its data.

## Development

| Command | What it does |
| --- | --- |
| `ddcore new-app <name>` | scaffolds `apps/<name>` and registers it in `ddcore.json` |
| `ddcore dev` | server with hot reload; applies schema changes as files are saved |
| `ddcore migrate [--dry-run]` | applies (or shows) the schema the DocTypes declare |
| `ddcore test [--app name]` | runs the `*.test.ts` files, each test rolled back |
| `ddcore i18n extract --all` | updates `translations/<lang>.csv` from the code |
| `ddcore doctor` | checks the database, pending migrations, queue and binary version |
| `ddcore docs [name]` | the framework reference, offline |

## Coding agents and MCP

`ddcore mcp` is an [MCP](https://modelcontextprotocol.io) server with this site's metadata, the
framework reference (`ddcore://docs/*`) and tools to scaffold DocTypes, migrate, query and run
tests. `.mcp.json` already registers it, so Claude Code offers it when this folder is opened;
other clients take the same command:

```json
{ "mcpServers": { "ddcore": { "command": "ddcore", "args": ["mcp"] } } }
```

While `ddcore dev` runs, the same server answers over HTTP at `http://localhost:8097/mcp`, for
an Admin API key (`ddcore apikey Admin`) sent as `Authorization: token key:secret`.

The conventions an agent must follow are in [`AGENTS.md`](AGENTS.md) (`CLAUDE.md` points at it).

## Layout

```
ddcore.json          the site: database, port, apps, language, currency (committed)
.env.example         the environment variables a deployment can set (copy to .env)
docker-compose.yml   PostgreSQL for development
apps/<name>/         one directory per app: doctypes, services, reports, translations
Dockerfile           the production image: the official ddcore image plus this site
AGENTS.md            guidelines for coding agents
```

## Deployment

`Dockerfile` builds the image: the official `ghcr.io/jrvidotti/ddcore` at the release this site pins,
with `ddcore.json` and `apps/` on top. It migrates on boot, answers `/api/ready` for a health
check, and keeps uploads in `/data` (mount a volume, or use S3). Settings and secrets come from
the environment — see `.env.example`; `DDCORE_ADMIN_PASSWORD` gives Admin its first password.
`ddcore deploy railway` adds `.railway/railway.ts`, the Railway project as code. More in the
[deployment guide](https://ddcore.dev/guide/deployment).
