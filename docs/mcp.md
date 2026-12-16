# MCP do workout-app

O Claude lê os treinos, as sessões e as medidas, e ajusta o plano, por um servidor MCP do próprio app.

## Endereço

```
POST <DDCORE_URL>/api/method/workout.services.mcp.serve/<token>
```

- Cada pessoa gera o seu token no app, em **Perfil → Conectar ao Claude**. O endereço completo aparece uma
  vez, com o botão Copiar; o servidor guarda só o hash do token.
- No Claude, adicione o endereço como conector personalizado (sem OAuth: o token já está no caminho).
  O Claude sugere um nome a partir do domínio (ex.: "Giro MCP"); troque por **Treino**.
- Token desconhecido ou desconectado: **404**. Desconectar no app vale na hora.
- Limite: **300 chamadas por minuto** por token.
- Protocolo: Streamable HTTP sem estado, respostas só em JSON (versões 2025-11-25, 2025-06-18, 2025-03-26
  e 2024-11-05).
- Tudo roda como o dono do token: o Claude nunca vê dados de outra pessoa.

## Ferramentas

| Ferramenta | Faz |
| --- | --- |
| `get_overview` | plano ativo com itens, próximo treino, últimas sessões com séries e feedback, medidas das últimas 12 semanas, sessões finalizadas por semana nas últimas 4 semanas |
| `list_sessions(from?, to?)` | sessões finalizadas do período (padrão: 30 dias), com séries, cargas, dificuldade e observação |
| `list_measurements(from?, to?)` | peso e cintura do período (padrão: 1 ano) |
| `list_plan_changes(limit?)` | as últimas mudanças no plano, com o motivo |
| `upsert_workout(code, title, sequence?, active?, notes?, items[], reason)` | cria ou substitui um treino inteiro, itens na ordem dada |
| `set_rotation(codes[], reason)` | redefine a ordem dos treinos; os que ficarem de fora são arquivados |
| `archive_workout(code, reason)` | arquiva um treino |

Toda escrita exige `reason`, em português: o app mostra a mudança e o motivo na tela inicial até a pessoa
tocar em Ok, e cada uma fica registrada (Plan Change) com o antes e o depois.

### Itens de um treino

- `name` (obrigatório, em português) e `tips` (dicas em português).
- `exercise_id`: o id exato do Free Exercise DB, quando o exercício vem de lá (letras, números, `_` e `-`).
- `images`: até 6 endereços `https` (os `imageUrls` do Free Exercise DB).
- `kind: "strength"` com `sets` (1 a 20), `reps` (texto: `"8"`, `"8-10"`, `"30 s"`), `load_kg` (vazio = peso
  corporal) e `rest_sec` (0 a 900); ou `kind: "time"` com `minutes` (1 a 240).
- Mande `item_key` de um item que continua, para a sessão aberta seguir casando as séries; sem ele, o app
  reaproveita a chave pelo `exercise_id` ou pelo nome.

## Fluxo combinado

1. O Claude lê com `get_overview` e escolhe exercícios no MCP do Free Exercise DB.
2. Mostra a mudança na conversa e espera o sim.
3. Grava com `upsert_workout` / `set_rotation` / `archive_workout`, sempre com o motivo.

## Testar

```bash
T=<token>
curl -s -X POST "http://localhost:8097/api/method/workout.services.mcp.serve/$T" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```
