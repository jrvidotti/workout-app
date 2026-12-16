# Guidelines for coding agents

This is a **ddcore** site: apps written as TypeScript DocTypes, run by the `ddcore` binary
(Go) on PostgreSQL. `ddcore.json` lists the apps it loads, under `apps/`.

## Start here

- The reference ships inside the binary: read the MCP resource `ddcore://docs/index`
  (or run `ddcore docs`) before writing code. `ddcore://changelog` and the `whats_new` tool
  say what changed in the running version.
- Prefer the ddcore MCP tools (`.mcp.json` starts `ddcore mcp`) to touching the database:
  `get_doctype` / `scaffold_doctype` → `migrate` → `insert_doc` / `list_docs` → `run_tests`.
- The database must be running (`docker compose up -d`) for the CLI and MCP to work.

## Layout of an app (`apps/<app>/`)

- `ddcore.app.ts` — `defineApp`: name, title, version, roles, scheduler, docEvents. The `ddcore`
  range for every app is the site's, in `ddcore.json`.
- `doctypes/<snake>/<snake>.doctype.ts` — meta (`defineDoctype`). Fieldnames in snake_case ASCII.
  Every document's key is `id` (`doc.id`, `filters: { id: … }`); `idGeneration` decides how it is made.
- `doctypes/<snake>/<snake>.controller.ts` — rules (`defineController`): validate, onSubmit, methods.
- `doctypes/<snake>/<snake>.form.ts` — desk script (`defineForm`), runs in the browser.
- `doctypes/<snake>/<snake>.test.ts` — tests (`ddcore test`); each `it` runs in a rolled-back transaction.
- `services/*.ts` — business functions; export with `whitelisted()` to expose them at
  `/api/method/<app>.services.<file>.<fn>`.
- `reports/*.report.ts`, `workspaces/*.workspace.ts`, `patches/NNNN_*.ts`, `translations/<lang>.csv`.

## Commands

- `ddcore dev` — server with hot reload and auto-migrate; do not start a second one.
- `ddcore migrate --dry-run` / `ddcore migrate` — apply the schema the DocTypes declare.
- `ddcore test [--app name]` — run the `*.test.ts` files.
- `ddcore types` — regenerate the typings; `ddcore eval '<ts>'` — run loose TypeScript.
- `ddcore i18n extract --all --check` — every label must have its translation.
- `ddcore doctor` — what is wrong with the site, and whether the binary is out of date.

## Rules

1. **Server code is synchronous.** Controllers and services run in goja: no `await`, no
   Node APIs. Desk scripts (`@ddcore/desk-sdk`) run in the browser and may be async.
2. **Never edit `.ddcore/`.** `ddcore migrate` and `ddcore types` regenerate it.
3. **English strings are keys.** Write every label and Select value in English and translate
   it in `translations/<lang>.csv` with `ddcore i18n extract`.
4. **Never call commit.** A request, a job or a test is one transaction the framework owns.
5. `mandatoryDependsOn` and permissions are enforced on the server; the desk only mirrors them.
6. Validate a change with `ddcore test` before calling it done.
