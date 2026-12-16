# workout-app

App de treino de academia de uso pessoal, montado e mantido pelo Claude. O celular mostra o treino do dia,
com fotos dos exercícios, séries para marcar, descanso e tempo total, e registra o que foi feito, a
dificuldade (1 a 5) e uma observação. Também guarda peso e circunferência abdominal, com gráficos. O Claude
lê tudo isso e ajusta o plano por um MCP do próprio app, sempre com o motivo, que aparece no celular.

- **Servidor:** um site [ddcore](https://ddcore.dev) com o app `apps/workout` (DocTypes, serviços da tela,
  MCP).
- **Tela:** SvelteKit estático em `apps/workout/client/app`, servido pelo ddcore em `/treino` (a raiz `/`
  leva para lá; o desk do Admin fica em `/app`).
- **Login:** só Google. Só entram os e-mails de `DDCORE_APP_TRAINEE_EMAILS` (sem autoinscrição).
- **Exercícios:** escolhidos pelo Claude no [Free Exercise DB](ATTRIBUTION.md). As imagens não têm licença
  para uso comercial: leia o `ATTRIBUTION.md` antes de abrir o app para outras pessoas.
- **MCP:** como conectar e as ferramentas em [`docs/mcp.md`](docs/mcp.md).
- **Desenho e plano:** `docs/superpowers/specs/` e `docs/superpowers/plans/`.

## Rodar no computador

Requisitos: ddcore CLI (0.33.x), PostgreSQL 16 (o `docker-compose.yml` sobe um), Node 22 e pnpm 10.

```bash
docker compose up -d                 # PostgreSQL
cp .env.example .env                 # e preencha a seção "workout app" (veja abaixo)
make app-install app-build           # instala e gera a tela em apps/workout/client/app/build
ddcore migrate                       # tabelas, papel Trainee e os e-mails de DDCORE_APP_TRAINEE_EMAILS
ddcore dev                           # http://localhost:8097/treino/
```

Para mexer na tela com recarga automática, rode também `pnpm -C apps/workout/client/app dev`
(http://localhost:5186/treino/, chamando o `ddcore dev` pela mesma origem).

Sem uma credencial do Google não dá para entrar na tela localmente; os serviços podem ser testados com uma
chave de API de um Trainee (`ddcore apikey <email>`, enviada como `Authorization: token chave:segredo`).

| Comando | Faz |
| --- | --- |
| `make test` | testes do servidor (`ddcore test --app workout`) |
| `make app-test` | testes da tela (vitest: fila offline, cronômetros, sessão) |
| `make check` | os dois, mais o build da tela |
| `ddcore i18n extract --all --lang pt-BR --check` | confere as traduções do servidor |

## Variáveis

| Variável | Para quê |
| --- | --- |
| `DDCORE_DSN` | banco PostgreSQL (`DATABASE_URL` também serve) |
| `DDCORE_URL` | endereço público; o retorno do Google é `<DDCORE_URL>/api/auth/oidc/google/callback` |
| `DDCORE_OIDC_PROVIDERS` | `google` (obrigatória: o `ddcore.json` liga o Google, e sem ela os comandos do ddcore param com erro) |
| `DDCORE_OIDC_GOOGLE_CLIENT_ID`, `DDCORE_OIDC_GOOGLE_CLIENT_SECRET` | a credencial OAuth do Google |
| `DDCORE_APP_TRAINEE_EMAILS` | quem pode entrar, separados por vírgula; cada `migrate` (e cada boot) cria ou reativa a conta |
| `DDCORE_ADMIN_PASSWORD` | primeira senha do Admin, para o desk em `/app` |

## Produção (Coolify)

1. Uma aplicação Dockerfile apontando para este repositório; o `Dockerfile` gera a tela num estágio Node e
   põe o site na imagem oficial do ddcore, que migra ao subir e responde `/api/ready`.
2. Um PostgreSQL 16 e um volume em `/data`.
3. As variáveis acima, com o domínio escolhido em `DDCORE_URL`.
4. No Google Cloud, uma credencial OAuth (aplicativo da Web) com o URI de redirecionamento
   `<DDCORE_URL>/api/auth/oidc/google/callback`.
5. Abrir `<DDCORE_URL>/treino/`, entrar com o Google e, em Perfil → Conectar ao Claude, gerar o endereço do
   MCP.

## ddcore (referência gerada pelo `ddcore init`)

A [ddcore](https://ddcore.dev) site: apps written as TypeScript DocTypes, run by the
`ddcore` binary on PostgreSQL.

### Requirements

- The ddcore CLI:

  ```bash
  curl -fsSL https://raw.githubusercontent.com/jrvidotti/ddcore/main/install.sh | sh
  ddcore version
  ```

- [Docker](https://docs.docker.com/get-docker/) with Compose, for the database.

### Setup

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

### Development

| Command | What it does |
| --- | --- |
| `ddcore new-app <name>` | scaffolds `apps/<name>` and registers it in `ddcore.json` |
| `ddcore dev` | server with hot reload; applies schema changes as files are saved |
| `ddcore migrate [--dry-run]` | applies (or shows) the schema the DocTypes declare |
| `ddcore test [--app name]` | runs the `*.test.ts` files, each test rolled back |
| `ddcore i18n extract --all` | updates `translations/<lang>.csv` from the code |
| `ddcore doctor` | checks the database, pending migrations, queue and binary version |
| `ddcore docs [name]` | the framework reference, offline |

### Coding agents and MCP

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

### Layout

```
ddcore.json          the site: database, port, apps, language, currency (committed)
.env.example         the environment variables a deployment can set (copy to .env)
docker-compose.yml   PostgreSQL for development
apps/<name>/         one directory per app: doctypes, services, reports, translations
Dockerfile           the production image: the official ddcore image plus this site
AGENTS.md            guidelines for coding agents
```

### Deployment

`Dockerfile` builds the image: the official `ghcr.io/jrvidotti/ddcore` at the release this site pins,
with `ddcore.json` and `apps/` on top. It migrates on boot, answers `/api/ready` for a health
check, and keeps uploads in `/data` (mount a volume, or use S3). Settings and secrets come from
the environment — see `.env.example`; `DDCORE_ADMIN_PASSWORD` gives Admin its first password.
`ddcore deploy railway` adds `.railway/railway.ts`, the Railway project as code. More in the
[deployment guide](https://ddcore.dev/guide/deployment).
