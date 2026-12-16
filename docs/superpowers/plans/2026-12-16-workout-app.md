# workout-app — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um app de treino pessoal em ddcore + SvelteKit, com login Google, sessão de treino no celular, medidas, e um MCP pelo qual o Claude lê os dados e edita o plano.

**Architecture:** um site ddcore com um app `apps/workout` (DocTypes, serviços `portal: true` para a tela, método `mcp.serve/<token>` para o Claude). A tela é uma SPA SvelteKit estática em `apps/workout/client/app`, servida pelo ddcore em `/treino`. Padrões copiados do treino-tech (`apps/training/lib/owned.ts`, `lib/mcp.ts`, `services/mcp.ts`, `client/athlete`).

**Tech Stack:** ddcore `>=0.33.0 <0.34.0` (TypeScript DocTypes, PostgreSQL 16), SvelteKit 2 + Svelte 5 + Tailwind v4 + adapter-static + `@lucide/svelte`, pnpm, vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-workout-app-design.md`

## Global Constraints

- Identificadores de código em inglês; textos da interface em pt-BR (`translations/pt-BR.csv` no servidor, strings em pt na SPA).
- Fuso `America/Cuiaba`; `lang: "pt-BR"`; moeda irrelevante.
- Nenhum serviço aceita `user` do cliente: o dono é `ddcore.session.user` (tela) ou o dono do token (MCP).
- Métodos da tela: `portal: true`, só POST, exigem papel `Trainee` (ou System Manager), leem e gravam com `ignorePermissions` e conferem o dono.
- Sem autoinscrição Google: `auth.sso.google` sem `provision`; `errorRedirect: "/treino/entrar"`. Trainees vêm de `DDCORE_APP_TRAINEE_EMAILS` (lida com `ddcore.env("trainee_emails")`).
- Medidas: peso 30–300 kg, cintura 40–200 cm, data não futura, uma por usuário e data.
- Dificuldade 1–5. Descanso com +15 s e Pular. `start` aceita `started_at` até 24 h no passado.
- MCP: Streamable HTTP stateless só JSON; token no caminho; desconhecido/revogado → 404; 300 chamadas/min por token; `reason` obrigatório em toda escrita.
- Imagens: URLs do jsDelivr vindas do Free Exercise DB, só referenciadas (nada é baixado).

## Review Focus

1. **Duas abas/celulares ou reenvio da fila:** o mesmo `client_id` em `start` e o mesmo estado em `save` não podem duplicar sessão nem séries (teste em Task 3).
2. **Plano mudado pelo Claude no meio de uma sessão aberta:** a sessão segue com a cópia do que foi planejado; `save` casa séries por `item_key`+`set_no`, não pela posição atual do plano (teste em Task 3).
3. **Treino arquivado ou rotação vazia:** `nextWorkout` sem treinos ativos devolve `null` e a tela mostra "Seu plano ainda não tem treinos" em vez de quebrar (testes em Tasks 3 e 7).
4. **Token de outra pessoa ou revogado:** nunca alcança dados de outro dono; revogar tem efeito imediato (teste em Task 5).
5. **Relógio do celular e fuso:** `started_at` vindo do celular em UTC é guardado e exibido em Cuiabá; descanso calculado pelo horário de término continua certo após a tela bloquear (testes em Tasks 3 e 6).

---

### Task 1: Site, app e acesso

**Files:**
- Create (via `ddcore init --name workout --db-port 5481`): `ddcore.json`, `.env.example`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `.mcp.json`, `.gitignore`, `Dockerfile`, `.dockerignore`, `docker-compose.yml`
- Create: `apps/workout/ddcore.app.ts`, `apps/workout/lib/owned.ts`, `apps/workout/lib/trainees.ts`, `apps/workout/translations/pt-BR.csv`, `Makefile`
- Test: `apps/workout/lib/trainees.test.ts`, `apps/workout/lib/owned.test.ts`

**Interfaces:**
- Produces: `requireTrainee(): void`; `traineeMethod(fn: (args: any, ctx?: any) => any)` (whitelisted, POST, portal); `mirrorUser(doc)`; `loadOwned(doctype: string, id: string): any` (PermissionError se não for do usuário nem System Manager); `syncTrainees(raw: string | null): string[]` (cria/ativa Website User com papel Trainee para cada e-mail; devolve os e-mails tratados).

- [ ] **Step 1:** `ddcore init` na raiz; ajustar `ddcore.json`: `apps: ["apps/workout"]`, `port: 8097`, `lang: "pt-BR"`, `timezone: "America/Cuiaba"`, `ddcore: ">=0.33.0 <0.34.0"`, `auth.sso.google: { errorRedirect: "/treino/entrar" }`. `ddcore new-app workout`; em `ddcore.app.ts`: `roles: ["Trainee"]`, `www: { "/treino": { dir: "client/app/build", root: true } }`, `afterMigrate() { syncTrainees(ddcore.env("trainee_emails")) }`, `desk.home: "Workout"`.
- [ ] **Step 2: Testes que falham** — `trainees.test.ts`: `syncTrainees("a@x.com, b@x.com")` cria dois `User` com `user_type === "Website User"`, papel `Trainee`, `enabled === 1`; chamar de novo não duplica e devolve os mesmos dois; `syncTrainees(null)` devolve `[]`; e-mail inválido é ignorado. `owned.test.ts`: um método `traineeMethod(() => "ok")` chamado como Website User sem papel lança `PermissionError`; com papel devolve `"ok"`; `loadOwned` de um doc de outro usuário lança `PermissionError`.
- [ ] **Step 3:** `make test` (`ddcore test --app workout`) → FAIL.
- [ ] **Step 4:** implementar `lib/trainees.ts` e `lib/owned.ts` (copiar a forma de `treino-tech/apps/training/lib/owned.ts`, trocando Athlete por Trainee e sem `paid`).
- [ ] **Step 5:** `make test` → PASS. `Makefile` com `up`, `down`, `dev`, `migrate`, `test`, `app-build`, `check` (test + `pnpm -C apps/workout/client/app test` + build).
- [ ] **Step 6: Commit** `git commit -m "site ddcore e app workout com acesso por convite"`.

### Task 2: DocTypes

**Files:**
- Create: `apps/workout/lib/meta.ts` (`userField`, `ownedPermissions` com papel Trainee), `apps/workout/doctypes/{workout,workout_item,workout_session,session_set,body_measurement,plan_change,mcp_token}/*.doctype.ts` e `*.controller.ts` onde houver regra
- Test: `apps/workout/doctypes/doctypes.test.ts`

**Interfaces:**
- Produces os DocTypes da seção 6.3 do spec, com estes nomes de campo:
  - `Workout`: `user, code, title, sequence (Int), active (Check, default 1), notes, items (Table Workout Item)`; único `(user, code)`.
  - `Workout Item` (filha): `item_key (Data, gerado se vazio: uuid curto), exercise_id, name (reqd), tips (Small Text), images (JSON), kind (Select strength|time, default strength), sets (Int), reps (Data), load_kg (Float), rest_sec (Int, default 90), minutes (Int), notes`.
  - `Workout Session`: `user, workout (Link), workout_code, workout_title, date, started_at, finished_at, duration_sec, status (Select In Progress|Done|Abandoned), difficulty (Int 1–5), note, client_id (Data, único por user), sets (Table Session Set)`.
  - `Session Set` (filha): `item_key, exercise_id, name, kind, set_no, planned_reps, planned_load_kg, reps_done (Int), load_kg_done (Float), minutes_done (Int), done (Check), done_at (Datetime)`.
  - `Body Measurement`: `user, date, weight_kg, waist_cm, note`; único `(user, date)`.
  - `Plan Change`: `user, at, source (Select Claude, default Claude), workout (Link), summary, reason, before (JSON), after (JSON), seen (Check)`.
  - `MCP Token`: `user, token_hash (Data, único), label, last_used_at, revoked (Check)`.

- [ ] **Step 1: Testes que falham** — inserir como Trainee `t1`: Workout com 2 itens gera `item_key` distintos; segundo Workout com o mesmo `code` para `t1` falha, para `t2` passa; Workout Item `kind: "strength"` sem `sets` falha; `kind: "time"` sem `minutes` falha; Body Measurement com `weight_kg: 25` falha, `waist_cm: 250` falha, data de amanhã falha, sem peso e sem cintura falha; segunda medida na mesma data falha; `user` diferente do usuário da sessão é recusado (`mirrorUser`).
- [ ] **Step 2:** `make test` → FAIL.
- [ ] **Step 3:** criar DocTypes e controllers (`beforeInsert: mirrorUser`, `validate` com as regras acima; mensagens com `_()` e entradas no `pt-BR.csv`).
- [ ] **Step 4:** `ddcore migrate --dry-run` sem erro; `make test` → PASS.
- [ ] **Step 5: Commit** `"DocTypes do plano, sessões, medidas, mudanças e tokens"`.

### Task 3: Rotação, sessões e medidas (serviços da tela)

**Files:**
- Create: `apps/workout/lib/rotation.ts`, `apps/workout/lib/snapshot.ts`, `apps/workout/services/app.ts`
- Test: `apps/workout/lib/rotation.test.ts`, `apps/workout/services/app.test.ts`

**Interfaces:**
- Consumes: Task 1 `traineeMethod`, `loadOwned`; Task 2 DocTypes.
- Produces (`lib`): `nextWorkout(user: string): string | null` (id do Workout); `planSnapshot(user): PlanDTO` onde `PlanDTO = { workouts: WorkoutDTO[] }` e `WorkoutDTO = { id, code, title, sequence, notes, items: ItemDTO[] }`, `ItemDTO = { item_key, exercise_id, name, tips, images: string[], kind, sets, reps, load_kg, rest_sec, minutes, notes }`.
- Produces (`workout.services.app.*`, todos `traineeMethod`):
  - `overview() → { me: {name, email}, plan: PlanDTO, next: string|null, open: SessionDTO|null, week: {date, code}[], measurements: {date, weight_kg, waist_cm}[] (últimas 12 semanas), changes: {id, at, summary, reason}[] (não vistas) }`
  - `startSession({ workout, client_id, started_at? }) → SessionDTO` (idempotente por `client_id`; se houver outra `In Progress`, lança `ValidationError` com `extra.code = "session_open"` e `extra.session`)
  - `saveSession({ session, sets: {item_key, set_no, reps_done?, load_kg_done?, minutes_done?, done, done_at?}[] }) → SessionDTO` (casa por `item_key`+`set_no`; ignora os desconhecidos; só `In Progress`)
  - `finishSession({ session, difficulty, note?, finished_at? }) → SessionDTO` (status Done, `duration_sec`; idempotente se já Done)
  - `abandonSession({ session }) → { ok: true }`
  - `listSessions({ limit? = 30 }) → SessionDTO[]`; `getSession({ session }) → SessionDTO`
  - `saveMeasurement({ date, weight_kg?, waist_cm?, note? })` (mesma data atualiza); `listMeasurements({ from?, to? })`
  - `markChangesSeen({ ids: string[] })`
  - `SessionDTO = { id, workout, workout_code, workout_title, date, started_at, finished_at, duration_sec, status, difficulty, note, client_id, sets: SetDTO[] }`

- [ ] **Step 1: Testes que falham (rotation)** — plano A(1) B(2) C(3): sem sessões → A; última Done B → C; última Done C → A; última Done D quando D está inativo → o próximo ativo depois do `sequence` de D; sem treinos ativos → `null`; sessões Abandoned não contam.
- [ ] **Step 2: Testes que falham (app)** — `startSession` copia `sets` × séries (`set_no` 1..n, `planned_*` do plano; item `time` vira uma linha com `planned_reps = null`); mesmo `client_id` devolve a mesma sessão; outra `In Progress` → erro `session_open`; `started_at` 2 h atrás é aceito, 30 h atrás é recusado; `saveSession` duas vezes com o mesmo payload não duplica; depois de `upsert` do plano (trocar a ordem dos itens), `saveSession` ainda casa por `item_key`; `finishSession` com `difficulty: 6` falha, com 4 grava Done e `duration_sec` > 0; `overview.next` avança depois do finish; `overview.week` traz o dia em Cuiabá para `started_at` `2026-12-16T02:30:00Z` (→ `2026-12-15`); trainee `t2` chamando `getSession` de `t1` → `PermissionError`; `saveMeasurement` duas vezes na mesma data atualiza.
- [ ] **Step 3:** `make test` → FAIL.
- [ ] **Step 4:** implementar `rotation.ts`, `snapshot.ts`, `app.ts`.
- [ ] **Step 5:** `make test` → PASS.
- [ ] **Step 6: Commit** `"serviços da tela: rotação, sessão e medidas"`.

### Task 4: Tokens do MCP

**Files:**
- Create: `apps/workout/lib/tokens.ts`, `apps/workout/services/tokens.ts`
- Test: `apps/workout/services/tokens.test.ts`

**Interfaces:**
- Produces: `hashToken(raw: string): string` (sha-256 hex via `ddcore.crypto`); `userForToken(raw: string): string | null` (não revogado; atualiza `last_used_at`); serviços `workout.services.tokens.create({ label }) → { id, token, url }` (`token` = 32 bytes base64url, `url = ${ddcore.siteUrl()}/api/method/workout.services.mcp.serve/${token}`), `list() → {id, label, created, last_used_at, revoked}[]` (sem token nem hash), `revoke({ id })`.

- [ ] **Step 1: Testes que falham** — `create` devolve token uma vez e o banco só tem o hash; `list` não expõe `token_hash`; `userForToken(token)` → dono; após `revoke`, `null`; `t2` revogando token de `t1` → `PermissionError`.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS.
- [ ] **Step 5: Commit** `"tokens de MCP por pessoa"`.

### Task 5: Servidor MCP

**Files:**
- Create: `apps/workout/lib/mcp.ts` (protocolo, adaptado de `treino-tech/apps/training/lib/mcp.ts`), `apps/workout/lib/plan_tools.ts` (validação e escrita do plano), `apps/workout/services/mcp.ts` (`serve`, como no treino-tech, mas resolvendo o token com `userForToken`; cada ferramenta recebe `owner: string` e lê e grava com `ignorePermissions` filtrando por `user = owner`, sem trocar o usuário da sessão)
- Test: `apps/workout/services/mcp.test.ts`, `apps/workout/lib/plan_tools.test.ts`

**Interfaces:**
- Consumes: Task 3 `planSnapshot`, `nextWorkout`, DTOs; Task 4 `userForToken`.
- Produces ferramentas MCP (nomes exatos): `get_overview`, `list_sessions {from?, to?}`, `list_measurements {from?, to?}`, `list_plan_changes {limit? = 20}`, `upsert_workout {code, title, sequence, active?, notes?, items: ItemInput[], reason}`, `set_rotation {codes: string[], reason}`, `archive_workout {code, reason}`. `ItemInput` = `ItemDTO` sem `item_key` obrigatório (mantém o `item_key` quando o `exercise_id` e a posição relativa batem com um item existente; senão novo).
- `instructions` do `initialize` (pt-BR): usar o MCP Free Exercise DB para escolher exercícios e copiar `id` e `imageUrls`; escrever `name` e `tips` em português; só gravar depois do sim do usuário na conversa; sempre passar `reason`.

- [ ] **Step 1: Testes que falham** — token errado/vazio/revogado → lança (404); `initialize` negocia versão e `instructions` contém "Free Exercise DB"; `tools/list` traz as 7 ferramentas; `upsert_workout` sem `reason` → `isError`; com `exercise_id: "../x"` → `isError`; cria Workout e um `Plan Change` com `before: null` e `after` igual ao snapshot; segundo `upsert` do mesmo `code` mantém `item_key` dos itens iguais e grava `before`; `set_rotation(["C","A"])` deixa C=1, A=2 e B inativo; `get_overview` com token de `t2` não mostra nada de `t1`; 301ª chamada no mesmo minuto → erro de limite.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS.
- [ ] **Step 5:** teste manual: `ddcore dev` e `npx @modelcontextprotocol/inspector --cli <url> --transport http --method tools/list` lista as 7.
- [ ] **Step 6: Commit** `"servidor MCP do app"`.

### Task 6: Base da SPA

**Files:**
- Create: `apps/workout/client/app/` (SvelteKit com adapter-static, `paths.base = "/treino"`, `fallback: "index.html"`, Tailwind v4, `@lucide/svelte`, vitest), `src/lib/api.ts`, `src/lib/queue.ts`, `src/lib/store.ts`, `src/lib/timer.ts`, `src/routes/entrar/+page.svelte`, `static/manifest.webmanifest`, ícones
- Test: `src/lib/queue.test.ts`, `src/lib/timer.test.ts`

**Interfaces:**
- Consumes: Task 3 serviços (`/api/method/workout.services.app.<nome>`, cookie `sid` + header CSRF como em `treino-tech/.../client/athlete/src/lib/api.ts`).
- Produces: `call<T>(method: string, args?: object): Promise<T>` (401/403 → redireciona para `/treino/entrar`); `queue.enqueue(op: {method, args, key})` e `queue.flush(): Promise<void>` (persistida em `localStorage["workout.queue"]`; `key` substitui op pendente igual; erro de rede mantém; erro 4xx descarta e registra); `store`: `overview` em cache (`localStorage["workout.overview"]`) e sessão local (`localStorage["workout.session"]`); `restRemaining(endsAt: number, now: number): number` e `elapsed(startedAt: number, now: number): number`.

- [ ] **Step 1: Testes que falham** — fila: duas ops com a mesma `key` viram uma; `flush` com `fetch` falhando (TypeError) mantém a fila; com 200 esvazia; com 400 descarta a op; recarregar o módulo lê do `localStorage`. Timer: `restRemaining(endsAt=1000+90000, now=1000+95000) === 0`; `+15 s` soma 15000 em `endsAt`; `elapsed` em 32 min 10 s formata `"32:10"`.
- [ ] **Step 2:** `pnpm test` → FAIL → **Step 3:** implementar → **Step 4:** PASS.
- [ ] **Step 5:** página `entrar` com "Entrar com Google" para `/api/auth/oidc/google/start?redirect=/treino/` e mensagem de `sso_error`; `pnpm build` gera `client/app/build`; `ddcore dev` serve `/treino/entrar`.
- [ ] **Step 6: Commit** `"base da tela: api, fila offline e cronômetros"`.

### Task 7: Telas

**Files:**
- Create: `src/routes/+layout.svelte` (barra inferior: Início, Histórico, Medidas, Perfil), `src/routes/+page.svelte` (início), `src/routes/sessao/+page.svelte`, `src/routes/exercicio/[pos]/+page.svelte`, `src/routes/historico/+page.svelte`, `src/routes/historico/[id]/+page.svelte`, `src/routes/medidas/+page.svelte`, `src/routes/perfil/+page.svelte`, `src/lib/components/{SetRow,RestBar,LineChart,DifficultyPicker,ChangeNotice}.svelte`, `src/lib/session.ts`
- Test: `src/lib/session.test.ts`

**Interfaces:**
- Consumes: Task 6 `call`, `queue`, `store`, `timer`; DTOs da Task 3; Task 4 `tokens.*`.
- Produces: `src/lib/session.ts` — `newLocalSession(workout: WorkoutDTO, now: number): LocalSession` (gera `client_id` com `crypto.randomUUID()`), `markSet(s, item_key, set_no, patch?)`, `completeAll(s)`, `toSaveArgs(s)`.

- [ ] **Step 1: Testes que falham** — `newLocalSession` cria linhas iguais às do servidor (mesmos `item_key`/`set_no`); `markSet` sem `patch` copia o planejado para `*_done` e `done=true`; com `patch {load_kg_done: 42.5}` guarda 42,5; `completeAll` marca só as pendentes e não mexe nas já editadas.
- [ ] **Step 2:** FAIL → **Step 3:** implementar `session.ts` → **Step 4:** PASS.
- [ ] **Step 5:** telas conforme spec 6.5 e o esboço da seção 5: início (próximo treino com "Começar" e "Trocar"; semana seg–dom; gráficos de peso e cintura com `LineChart` em SVG; `ChangeNotice` com resumo e motivo, "Ok" chama `markChangesSeen`; plano vazio mostra "Seu plano ainda não tem treinos. Peça ao Claude para montar."), sessão (tempo total, Concluir tudo, `SetRow` com toque para editar carga/reps, `RestBar` com +15 s e Pular, vibração e bipe ao fim, `navigator.wakeLock`, aviso "N alterações para enviar", Finalizar com `DifficultyPicker` 1–5 e observação; "Trocar treino" só antes da primeira série), exercício (alternar as imagens a cada 1 s, dicas), histórico e detalhe, medidas (lançar e listar), perfil (nome, sair, "Conectar ao Claude": gerar token e mostrar URL uma vez com botão Copiar, listar e revogar). Abrir com sessão local ou `open` do servidor reabre a sessão.
- [ ] **Step 6:** verificação manual em `ddcore dev` com o navegador em 390×844: entrar (usuário de teste com `ddcore user add` + papel, ou login Google se houver credencial de dev), iniciar treino, marcar séries, descansar, desligar a rede no DevTools, marcar mais, religar, finalizar, ver o histórico e a semana; lançar medidas; gerar token e listar ferramentas pelo inspector.
- [ ] **Step 7: Commit** `"telas do app"`.

### Task 8: Documentação e entrega

**Files:**
- Modify: `README.md` (o que é, como rodar, variáveis, conectar o Claude, produção no Coolify), `.env.example` (`DDCORE_OIDC_PROVIDERS`, `DDCORE_OIDC_GOOGLE_CLIENT_ID`, `DDCORE_OIDC_GOOGLE_CLIENT_SECRET`, `DDCORE_APP_TRAINEE_EMAILS`, `DDCORE_URL`, `DDCORE_ADMIN_PASSWORD`), `Dockerfile` (estágio Node que roda `pnpm -C apps/workout/client/app install --frozen-lockfile && pnpm build` antes da imagem do ddcore)
- Create: `docs/mcp.md`, `ATTRIBUTION.md` (Free Exercise DB: dados Unlicense; imagens sem licença comercial)

- [ ] **Step 1:** `make check` → tudo PASS; `docker build .` termina.
- [ ] **Step 2: Commit** `"documentação e imagem de produção"`, push da branch `feat/workout-app`, PR para `main`.
