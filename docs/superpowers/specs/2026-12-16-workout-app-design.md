# workout-app — desenho

Data: 16/12/2026. Autor do pedido: Junior. Repositório: `jrvidotti/workout-app` (novo, privado).

## 1. Intenção

Um app de treino de academia para o celular, enxuto e pessoal, em que **o planejamento fica com o Claude**,
fora do app. O app mostra o treino do dia, registra o que foi feito, o feedback e as medidas do corpo, e
expõe um servidor MCP pelo qual o Claude lê esses dados e cria ou ajusta os treinos. Hoje o uso é só do
Junior; o desenho não pode impedir que outras pessoas entrem depois.

Por que um app novo, e não o app do atleta do treino-tech nem o app-treino-jr: o Junior escolheu um app
novo e enxuto, só dele, com o Claude planejando por fora (sem IA embutida, sem assinatura, sem catálogo
próprio).

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Treinar pelo celular: abrir no próximo treino da sequência, ver fotos, marcar séries, cronômetro de
  descanso, tempo total, feedback ao finalizar.
- Acompanhar frequência e indicadores (peso em kg e circunferência abdominal em cm) lançados no app.
- O Claude gerencia o plano pelo MCP: lê plano, sessões, feedback e medidas; cria e edita treinos.
- Login só pelo Google.
- Funcionar para mais de uma pessoa sem refazer o modelo (cada registro tem dono).

**Não objetivos (agora)**
- Importar o histórico da planilha "Meus treinos" (decisão do Junior: começar do zero; a planilha fica
  como arquivo).
- IA dentro do app, assinatura, pagamentos, catálogo próprio de exercícios, traduções do catálogo inteiro.
- Planejador ou editor de treinos na tela do app: quem monta o plano é o Claude, pelo MCP. (O app só
  permite trocar o treino do dia por outro do plano.)
- Mudar a rotina "Revisão semanal do treino" para ler o app: passo seguinte, fora deste trabalho.
- Registrar o vôlei.

**Anti-objetivos (falha mesmo que funcione)**
- Perder séries marcadas porque o sinal caiu na academia.
- O Claude mudar o plano sem deixar rastro do que mudou e por quê.
- Uma pessoa ver ou alterar dados de outra.
- Tela lenta ou cheia de toques no meio da série.

## 3. Restrições

- **ddcore** (framework do Junior), apps em TypeScript com DocTypes, PostgreSQL. Seguir o `AGENTS.md`
  gerado pelo `ddcore init` e a mesma faixa de versão do treino-tech (`>=0.33.0 <0.34.0`), ou a atual na
  hora de criar.
- **Tela em SvelteKit** (Svelte 5, Tailwind v4, adapter-static, pnpm), servida pelo próprio ddcore em
  `www`, como `apps/training/client/athlete` do treino-tech.
- **Exercícios do Free Exercise DB** (MCP do Junior em `free-exercise-db.giro.tec.br/mcp`). O texto lá é
  só em inglês. As imagens vêm de `cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/<id>/<n>.jpg`
  e **não têm licença para uso comercial**: aceitável para uso pessoal; precisa ser revisto antes de abrir
  o app comercialmente.
- **Conector do claude.ai** só autentica com OAuth ou sem autenticação. O MCP embutido do ddcore só existe
  em `ddcore dev` e exige chave de Admin, então não serve. Usar o padrão do treino-tech: método do app com
  token no caminho (`apps/training/services/mcp.ts`, `lib/mcp.ts`, `docs/mcp.md`).
- **Deploy** no Coolify do Junior, só com o sim dele. Criar credencial OAuth do Google e mudar DNS também
  só com o sim dele.
- Fuso: `America/Cuiaba`. Idioma da interface: pt-BR.

## 4. Abordagens consideradas

| Decisão | Opções | Escolha (Junior) |
|---|---|---|
| Onde construir | app novo e enxuto; estender o app do atleta do treino-tech; evoluir o app-treino-jr | app novo |
| Base técnica | ddcore (login Google pronto, deploy igual ao treino-tech); stack leve (SvelteKit + Postgres + Auth.js, login e MCP do zero) | ddcore |
| Histórico | importar a planilha; começar do zero | do zero |
| Aprovar ajustes do Claude | na conversa, e o Claude grava direto; como proposta no app | na conversa |
| Tela | SvelteKit como o app do atleta; página única HTML+JS como o app-treino-jr | SvelteKit |

## 5. O que o Junior decidiu sobre o uso (aprovado em 16/12)

- O app abre no **próximo treino da sequência** (A a E), com opção de trocar por outro do plano.
- Cada exercício mostra **foto**, séries × repetições, carga e descanso. No topo, **tempo total** e
  **Concluir tudo**.
- **Marcar uma série** confirma o planejado; **tocar na carga ou nas repetições** registra o que foi feito
  de fato.
- **Descanso** começa sozinho ao marcar a série, com o tempo definido para aquele exercício, e tem
  **+15 s** e **Pular**.
- **Português:** o Claude escreve nome e dicas em português ao colocar o exercício no plano.
- **Feedback** ao finalizar: dificuldade de 1 a 5 e observação opcional.
- **Tela inicial:** treinos da semana e evolução do peso e da cintura.
- **Ajustes do Claude** são aprovados na conversa; o Claude grava direto pelo MCP, e cada mudança fica
  registrada no app com o motivo.

```
Treino B · Superiores Força        ⏱ 32:10
                          [Concluir tudo]
[foto] Supino reto com barra
       4 × 8 · 40 kg · descanso 90 s
       ✓1  ✓2  ○3  ○4
[foto] Remada curvada
       ...
Descanso 01:12        [+15 s]  [Pular]
```

## 6. Desenho

### 6.1 Site e apps

- Repositório `workout-app` criado com `ddcore init`: `ddcore.json`, `Dockerfile`, `docker-compose.yml`,
  `.env.example`, `AGENTS.md`/`CLAUDE.md`, `.mcp.json`.
- Um app ddcore, `apps/workout`, com `www: { "/treino": { dir: "client/app/build", root: true } }`
  (a raiz `/` leva ao app; o desk continua em `/app` para o Admin).
- Papel `Trainee`. Toda chamada da tela é um método `portal: true`, POST, que exige o papel e confere o
  dono (padrão `athleteMethod` / `loadOwned*` de `apps/training/lib/owned.ts`). Leituras e gravações
  dentro dos métodos usam `ignorePermissions` com checagem de dono.

### 6.2 Login e acesso

- O app só tem login pelo Google (`DDCORE_OIDC_PROVIDERS=google` e as credenciais). O Junior entra com a
  conta Google dele como **Website User com o papel `Trainee`**, dono dos próprios registros.
- O `Admin` do ddcore é outra conta, só para o desk (`/app`), com senha (`passwordLogin` no padrão; Website
  Users não têm senha). Não há `DDCORE_APP_ADMIN_EMAIL`: um mesmo e-mail não pode ser Admin e Trainee no
  ddcore, porque o Google liga a conta pelo e-mail. *(Decisão de quem desenhou.)*
- **Sem autoinscrição.** Quem entra é quem foi convidado: o `afterMigrate` garante um Website User com o
  papel `Trainee` para cada e-mail em `DDCORE_APP_TRAINEE_EMAILS` (hoje só o do Junior). Para abrir a
  outra pessoa, basta acrescentar o e-mail (ou convidar pelo desk com o papel `Trainee`). Um e-mail fora
  da lista recebe `no_account` e volta para a tela de entrada com a mensagem.

### 6.3 Modelo de dados (todos com `user`, o dono)

**Workout** (um treino do plano: A, B, …)
- `user`, `code` (A, B, … texto curto, único por usuário), `title` ("Superiores Força"), `sequence`
  (inteiro, ordem na rotação), `active` (check), `notes` (texto).
- Tabela filha **Workout Item** (ordem pela posição):
  - `exercise_id` (id do Free Exercise DB, ex.: `Barbell_Squat`; vazio para item livre)
  - `name` (pt-BR), `tips` (pt-BR, texto curto, linhas), `images` (JSON: lista de URLs)
  - `kind`: `strength` (séries × repetições × carga) ou `time` (minutos, para cardio/aquecimento)
  - `sets` (int), `reps` (texto: "8", "8-10", "30 s"), `load_kg` (decimal, vazio = peso corporal),
    `rest_sec` (int), `minutes` (int, para `time`), `notes`.

**Workout Session** (um treino feito)
- `user`, `workout` (Link), `workout_code` e `workout_title` (cópia na hora), `date`, `started_at`,
  `finished_at`, `duration_sec`, `status` (`In Progress`, `Done`, `Abandoned`), `difficulty` (1–5),
  `note`, `client_id` (uuid gerado no celular, para idempotência).
- Tabela filha **Session Set**: `item_key` (posição + `exercise_id` do item na hora), `exercise_id`,
  `name`, `set_no`, `planned_reps`, `planned_load_kg`, `reps_done`, `load_kg_done`, `done` (check),
  `done_at`. Para itens `time`: `minutes_done`.
- A sessão guarda uma cópia do que estava planejado, então mudar o plano depois não altera o histórico.

**Body Measurement**
- `user`, `date`, `weight_kg`, `waist_cm` (um dos dois pode faltar), `note`. Único por usuário e data
  (lançar de novo no mesmo dia atualiza).

**Plan Change** (rastro das mudanças do Claude)
- `user`, `at`, `source` (`Claude`; reservado para outras fontes), `workout` (Link, opcional), `summary` (uma linha),
  `reason` (texto), `before` e `after` (JSON do treino inteiro).
- Toda escrita no plano feita pelo MCP cria um Plan Change; sem `reason` a ferramenta recusa.

**MCP Token**
- `user`, `token_hash` (sha-256), `label`, `created_at`, `last_used_at`, `revoked` (check).
- Gerado pela tela "Conectar ao Claude" no perfil: o token aparece **uma vez**, junto com a URL pronta;
  depois só o hash fica guardado. Pode revogar e gerar outro. Assim cada pessoa conecta o próprio Claude
  e o MCP age como o dono do token.

### 6.4 Regras do servidor

- **Próximo treino:** o que vem depois do **último treino feito** na ordem da rotação: o Workout ativo
  com o menor `sequence` maior que o do último Workout Session `Done`; depois do último, volta ao
  primeiro. Sem sessões, o primeiro. Trocar o treino do dia muda a rotação de propósito (fez D no lugar
  de B, o próximo é E). Uma sessão `In Progress` tem prioridade: o app reabre nela. *(Decisão de quem
  desenhou; simples de trocar depois.)*
- **Sessão:** `start(workout, client_id, started_at)` cria a sessão `In Progress` com as séries copiadas
  do plano (idempotente por `client_id`; aceita `started_at` no passado, de até 24 h, porque a sessão pode
  ter começado sem sinal). `save(session, sets)` grava o estado parcial. `finish(session, difficulty, note)`
  fecha com `Done` e calcula a duração. Só uma sessão `In Progress` por usuário; abrir outra pergunta se
  abandona a atual.
- **Medidas:** peso entre 30 e 300 kg, cintura entre 40 e 200 cm; data não pode ser futura.
- **Dono:** nenhum método aceita `user` vindo do cliente; tudo é do usuário da sessão (ou do dono do
  token, no MCP).

### 6.5 Tela (SvelteKit, `apps/workout/client/app`)

Rotas:
- `/treino/entrar` — botão "Entrar com Google" (`/api/auth/oidc/google/start?redirect=/treino/`) e a
  mensagem do `sso_error`, se houver.
- `/treino/` (início) — card do **próximo treino** com "Começar"; **semana** (seg–dom com os dias
  treinados e a letra); **peso e cintura** (dois gráficos de linha simples, últimas 12 semanas, em SVG
  próprio, sem biblioteca); botão "Lançar medidas".
- `/treino/sessao` — a sessão em andamento, como no esboço da seção 5. Trocar de treino antes de marcar
  a primeira série. Ao finalizar: dificuldade 1–5 (cinco botões) e observação.
- `/treino/exercicio/[pos]` — detalhe: fotos (alternando as duas imagens), dicas em português.
- `/treino/historico` — lista das sessões com data, treino, duração e dificuldade; tocar abre o resumo.
- `/treino/medidas` — lançar e listar medidas.
- `/treino/perfil` — nome, sair, "Conectar ao Claude" (gerar/revogar token).

Comportamento:
- **Sem sinal na academia:** o plano e o próximo treino ficam guardados no `localStorage` a cada
  abertura com sinal, então **dá para começar um treino sem sinal**: a sessão nasce no celular com o
  `client_id` e vai para o servidor no primeiro envio. *(Decisão de quem desenhou.)* O estado da sessão
  vive no `localStorage` e numa fila de envio; cada marcação
  grava local na hora e tenta enviar (`save`) em segundo plano; ao voltar o sinal, a fila esvazia. O
  `finish` também entra na fila. Um aviso discreto mostra "N alterações para enviar".
- **Cronômetro:** tempo total desde `started_at`; descanso por contagem regressiva calculada pelo
  horário de término (não por contagem de ticks), para continuar certo com a tela bloqueada. Ao fim do
  descanso: vibração (`navigator.vibrate`) e um bipe curto, se o navegador deixar.
- **Tela ligada:** pedir `navigator.wakeLock` durante a sessão, quando houver.
- **Instalável:** manifest e ícones (PWA), sem service worker de cache além do necessário para abrir.
- **Concluir tudo:** marca todas as séries restantes com o planejado.

### 6.6 MCP do app

- `POST /api/method/workout.services.mcp.serve/<token>`: Streamable HTTP stateless, só JSON, como no
  treino-tech. Token desconhecido ou revogado → 404. Freio de 300 chamadas/min por token.
- Ferramentas (respostas em JSON, textos em pt-BR):
  - `get_overview` — plano completo (treinos ativos e itens), próximo treino, últimas 10 sessões com
    séries e feedback, últimas medidas, frequência das últimas 4 semanas.
  - `list_sessions(from, to)` — sessões do período com séries, cargas, dificuldade e observação.
  - `list_measurements(from, to)`.
  - `list_plan_changes(limit)`.
  - `upsert_workout(code, title, sequence, active, notes, items[], reason)` — cria ou substitui o treino
    inteiro (itens na ordem dada). Valida: `exercise_id` com formato de id do Free Exercise DB quando
    presente, `name` em pt obrigatório, `kind` coerente com os campos, números positivos. Grava Plan
    Change com antes e depois.
  - `set_rotation(codes[], reason)` — redefine a ordem (e desativa os que ficarem de fora).
  - `archive_workout(code, reason)`.
- As instruções do servidor dizem ao Claude: usar o MCP Free Exercise DB para escolher exercícios e copiar
  `id` e `imageUrls`; escrever `name` e `tips` em português; **só gravar depois do sim do usuário na
  conversa**; sempre passar `reason`.
- A tela mostra o rastro: no início, "Plano alterado pelo Claude em 20/12" com o resumo e o motivo,
  até ser visto.

### 6.7 Produção

- Coolify, como o treino-tech: imagem pelo `Dockerfile`, PostgreSQL gerenciado pelo Coolify, volume
  `/data`. Domínio a combinar com o Junior.
- Variáveis: `DDCORE_DSN`, `DDCORE_URL`, `DDCORE_OIDC_PROVIDERS=google`,
  `DDCORE_OIDC_GOOGLE_CLIENT_ID`/`_SECRET`, `DDCORE_APP_TRAINEE_EMAILS`, `DDCORE_ADMIN_PASSWORD`.
- **Escopo:** este trabalho termina com o app no ar no Coolify, depois do sim do Junior para o deploy, o
  DNS e a credencial do Google. Até lá, o PR é revisado com `ddcore dev`.
- Credencial OAuth do Google: o Junior cria (ou acrescenta a URI de retorno
  `<DDCORE_URL>/api/auth/oidc/google/callback` a uma que já tenha). Deploy, DNS e credencial só com o sim
  dele.

## 7. Testes

- `ddcore test`: regras de próximo treino, idempotência de `start`, uma sessão em andamento, dono em todo
  método (rodando como Website User de outro dono), validação de medidas, MCP (token válido, revogado,
  ausente; cada ferramenta; Plan Change gravado; `reason` obrigatório).
- `vitest` na tela: fila offline, cronômetro por horário de término, "Concluir tudo".
- Verificação manual com `ddcore dev` e o navegador no tamanho de celular antes do PR.

## 8. O que fica com quem constrói

- Nomes exatos de campos, métodos e componentes; layout fino e cores (seguir o estilo limpo do app do
  atleta, tema claro e escuro do sistema).
- Como exibir os gráficos (SVG simples), ícones (`@lucide/svelte`).
- Estrutura interna de `lib/` e do cliente.

## 9. Próximos passos depois deste trabalho

- Passar a "Revisão semanal do treino" (canal saude) a ler o app pelo MCP.
- Rever as imagens antes de qualquer uso comercial.

## 10. Decisões de quem desenhou (para o Junior conferir)

1. Admin do desk separado, com senha; o Junior usa o app como Trainee pelo Google.
2. Só entra quem está em `DDCORE_APP_TRAINEE_EMAILS` (sem autoinscrição).
3. Um token de MCP por pessoa, gerado na tela de perfil e guardado só como hash.
4. Próximo treino = o que vem depois do último feito; trocar o treino muda a rotação.
5. Começar e registrar treino funcionam sem sinal; o envio acontece quando o sinal volta.
6. Tela no caminho `/treino`, com a raiz do site levando a ela; o rastro de mudanças do Claude aparece no
   início até ser visto.
