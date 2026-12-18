import "@ddcore/sdk/test";
import { trainee, workout, SYSTEM } from "../lib/test_fixtures";
import { state, send, confirm, retry, clear } from "./coach";
import { coachTransport, coachSecrets, coachLimits, runTurn, requestBody, chatDoc, JOB } from "../lib/coach";

const call = (fn: any, args: any = {}) => (fn.fn ?? fn.handler ?? fn)(args, {});
const as = (u: string, fn: () => any) => ddcore.test.asUser(u, fn);

// A fake Messages API: each call takes the next reply and keeps the request it was given.
let replies: any[] = [];
let requests: any[] = [];
const realPost = coachTransport.post;
const realKey = coachSecrets.key;
const msg = (content: any[], stop_reason = "end_turn") =>
  ({ status: 200, body: JSON.stringify({ content, stop_reason, usage: { input_tokens: 10, output_tokens: 5 } }) });
const text = (t: string) => ({ type: "text", text: t });
const use = (id: string, name: string, input: any = {}) => ({ type: "tool_use", id, name, input });

beforeEach(() => {
  replies = [];
  requests = [];
  coachSecrets.key = () => "test-key";
  coachTransport.post = (body: any, headers: any) => {
    requests.push({ body: JSON.parse(JSON.stringify(body)), headers });
    if (!replies.length) throw new Error("no fake reply left");
    return replies.shift();
  };
});
afterEach(() => {
  coachTransport.post = realPost;
  coachSecrets.key = realKey;
});

/** Sends a message and runs the job the way a worker would. */
function say(user: string, t: string) {
  const v = as(user, () => call(send, { text: t }));
  expect(v.status).toBe("Working");
  as(user, () => runTurn({ user }));
  return as(user, () => call(state));
}

const newItems = [
  { exercise_id: "Barbell_Squat", name: "Agachamento", kind: "strength", sets: 4, reps: "8", load_kg: 50, rest_sec: 90 },
  { exercise_id: "Lunge", name: "Avanço", kind: "strength", sets: 3, reps: "10", rest_sec: 60 },
];
const upsertA = { code: "A", title: "Treino A", items: newItems, reason: "Mais carga no agachamento" };

describe("coach chat", () => {
  it("answers a message and keeps the history", () => {
    trainee("c@x.com");
    replies.push(msg([text("Oi! Como posso ajudar?")]));
    const v = say("c@x.com", "oi");
    expect(v.status).toBe("Idle");
    expect(v.enabled).toBe(true);
    expect(v.entries).toEqual([{ kind: "user", text: "oi" }, { kind: "assistant", text: "Oi! Como posso ajudar?" }]);
    const req = requests[0];
    expect(req.headers["x-api-key"]).toBe("test-key");
    expect(req.headers["anthropic-version"]).toBe("2026-10-21");
    expect(req.body.model).toBe("claude-opus-5-5");
    expect(req.body.thinking).toBe(undefined);
    expect(req.body.fallbacks).toBe("default");
    expect(req.body.mcp_servers[0].name).toBe("exercicios");
    expect(req.body.tools.some((t: any) => t.type === "mcp_toolset")).toBe(true);
    expect(req.body.tools.some((t: any) => t.name === "upsert_workout")).toBe(true);
    expect(req.body.tools.some((t: any) => t.name === "search_exercises")).toBe(false);
    expect(req.body.messages).toEqual([{ role: "user", content: [{ type: "text", text: "oi" }] }]);
    const doc = as("c@x.com", () => chatDoc("c@x.com"));
    expect(doc.input_tokens).toBe(10);
    expect(doc.output_tokens).toBe(5);
  });

  it("runs a read tool as the person and sends every result back", () => {
    trainee("c@x.com");
    workout("c@x.com", "A", 1);
    replies.push(msg([text("Vou olhar."), use("t1", "get_overview"), use("t2", "list_sessions", {})], "tool_use"));
    replies.push(msg([text("Seu próximo treino é o A.")]));
    const v = say("c@x.com", "qual o próximo treino?");
    expect(v.status).toBe("Idle");
    expect(v.entries.map((e: any) => e.kind)).toEqual(["user", "assistant", "tool", "tool", "assistant"]);
    const second = requests[1].body.messages;
    expect(second.length).toBe(3);
    const results = second[2].content;
    expect(results.map((b: any) => b.tool_use_id)).toEqual(["t1", "t2"]);
    expect(JSON.parse(results[0].content).plan.workouts[0].code).toBe("A");
  });

  it("stops at a change to the plan until the person confirms it", () => {
    trainee("c@x.com");
    const a = workout("c@x.com", "A", 1);
    replies.push(msg([text("Vou aumentar."), use("w1", "upsert_workout", upsertA)], "tool_use"));
    let v = say("c@x.com", "aumenta o agachamento");
    expect(v.status).toBe("Waiting");
    const card = v.entries.find((e: any) => e.kind === "change");
    expect(card.status).toBe("pending");
    expect(card.title).toBe("Alterar treino A: Treino A");
    expect(card.reason).toBe("Mais carga no agachamento");
    expect(card.lines).toEqual(["Agachamento: 4 × 8, 50 kg (antes 3 × 10, 40 kg)", "Avanço: 3 × 10 (novo)", "Sai: Flexão"]);
    // Nothing was written yet.
    expect(ddcore.getDoc("Workout", a.id, SYSTEM).items.length).toBe(2);
    expect(ddcore.getDoc("Workout", a.id, SYSTEM).items[0].sets).toBe(3);

    v = as("c@x.com", () => call(confirm, { approve: true, id: "w1" }));
    expect(v.status).toBe("Working");
    const w = ddcore.getDoc("Workout", a.id, SYSTEM);
    expect(w.items.map((i: any) => i.name)).toEqual(["Agachamento", "Avanço"]);
    expect(w.items[0].sets).toBe(4);
    const changes = ddcore.db.getAll("Plan Change", { fields: ["reason"], filters: [["user", "=", "c@x.com"]] } as any) as any[];
    expect(changes.map((c) => c.reason)).toEqual(["Mais carga no agachamento"]);

    replies.push(msg([text("Pronto, gravado.")]));
    as("c@x.com", () => runTurn({ user: "c@x.com" }));
    v = as("c@x.com", () => call(state));
    expect(v.status).toBe("Idle");
    const done = v.entries.find((e: any) => e.kind === "change");
    expect(done.status).toBe("done");
    expect(done.title).toBe("Treino A: Treino A");
    const last = requests[1].body.messages;
    expect(last[last.length - 1].content[0].tool_use_id).toBe("w1");
    expect(last[last.length - 1].content[0].is_error).toBe(undefined);
  });

  it("shows the warm-up of a workout change in the card", () => {
    trainee("c@x.com");
    workout("c@x.com", "A", 1);
    const warmup = [{ name: "Bicicleta leve", amount: "5 min" }, { name: "Agachamento livre", amount: "2 × 15" }];
    replies.push(msg([use("w1", "upsert_workout", { ...upsertA, warmup })], "tool_use"));
    let v = say("c@x.com", "põe aquecimento");
    let card = v.entries.find((e: any) => e.kind === "change");
    expect(card.lines[card.lines.length - 1]).toBe("Aquecimento: Bicicleta leve (5 min), Agachamento livre (2 × 15)");
    replies.push(msg([use("w2", "upsert_workout", { ...upsertA, warmup: [] })], "tool_use"));
    v = say("c@x.com", "tira o aquecimento");
    card = v.entries.find((e: any) => e.kind === "change" && e.id === "w2");
    expect(card.lines[card.lines.length - 1]).toBe("Sem aquecimento");
  });

  it("declines a change on Recusar, and on a new message instead", () => {
    trainee("c@x.com");
    const a = workout("c@x.com", "A", 1);
    replies.push(msg([use("w1", "upsert_workout", upsertA)], "tool_use"));
    say("c@x.com", "muda o A");
    as("c@x.com", () => call(confirm, { approve: false }));
    expect(ddcore.getDoc("Workout", a.id, SYSTEM).items.length).toBe(2);
    replies.push(msg([text("Tudo bem."), use("w2", "set_rotation", { codes: ["A"], reason: "só A" })], "tool_use"));
    as("c@x.com", () => runTurn({ user: "c@x.com" }));
    let v = as("c@x.com", () => call(state));
    expect(v.entries.find((e: any) => e.id === "w1").status).toBe("declined");
    expect(v.entries.find((e: any) => e.id === "w2").status).toBe("pending");
    expect(v.entries.find((e: any) => e.id === "w2").lines).toEqual(["A"]);

    replies.push(msg([text("Entendi, deixo como está.")]));
    v = say("c@x.com", "não, deixa como está");
    expect(v.entries.find((e: any) => e.id === "w2").status).toBe("declined");
    const sent = requests[requests.length - 1].body.messages;
    const lastUser = sent[sent.length - 1];
    expect(lastUser.content.map((b: any) => b.type)).toEqual(["tool_result", "text"]);
    expect(lastUser.content[0].is_error).toBe(true);
  });

  it("shows a session removal as a change and removes it only on Confirmar", () => {
    trainee("c@x.com");
    const s = ddcore.newDoc("Workout Session", {
      user: "c@x.com", client_id: "r1", status: "Done", date: "2026-12-16", started_at: "2026-12-16 08:00:00", workout_code: "B", workout_title: "Superiores",
    } as any).insert(SYSTEM) as any;
    replies.push(msg([use("d1", "delete_session", { session: s.id, reason: "Registrado duas vezes" })], "tool_use"));
    let v = say("c@x.com", "apaga o B de hoje");
    let card = v.entries.find((e: any) => e.id === "d1");
    expect(card.status).toBe("pending");
    expect(card.title).toBe("Remover do histórico o treino B de 16/12/2026");
    expect(card.lines).toEqual(["Superiores. Não dá para desfazer."]);
    expect(ddcore.db.exists("Workout Session", s.id)).toBeTruthy();
    as("c@x.com", () => call(confirm, { approve: true, id: "d1" }));
    expect(ddcore.db.exists("Workout Session", s.id)).toBeFalsy();
    replies.push(msg([text("Removido.")]));
    as("c@x.com", () => runTurn({ user: "c@x.com" }));
    card = as("c@x.com", () => call(state)).entries.find((e: any) => e.id === "d1");
    expect(card.status).toBe("done");
    expect(card.title).toBe("Treino removido do histórico");
  });

  it("shows a measurement removal as a change and removes it only on Confirmar", () => {
    trainee("c@x.com");
    ddcore.newDoc("Body Measurement", { user: "c@x.com", date: "2026-12-10", weight_kg: 82.5, waist_cm: 94 } as any).insert(SYSTEM);
    replies.push(msg([use("m1", "delete_measurement", { date: "2026-12-10", reason: "Peso lançado errado" })], "tool_use"));
    let v = say("c@x.com", "apaga a medida do dia 10");
    let card = v.entries.find((e: any) => e.id === "m1");
    expect(card.status).toBe("pending");
    expect(card.title).toBe("Remover as medidas de 10/12/2026");
    expect(card.lines).toEqual(["82,5 kg · 94 cm. Não dá para desfazer."]);
    expect(ddcore.db.count("Body Measurement", [["user", "=", "c@x.com"]] as any)).toBe(1);
    as("c@x.com", () => call(confirm, { approve: true, id: "m1" }));
    expect(ddcore.db.count("Body Measurement", [["user", "=", "c@x.com"]] as any)).toBe(0);
    replies.push(msg([text("Removidas.")]));
    as("c@x.com", () => runTurn({ user: "c@x.com" }));
    card = as("c@x.com", () => call(state)).entries.find((e: any) => e.id === "m1");
    expect(card.status).toBe("done");
    expect(card.title).toBe("Medidas removidas");
  });

  it("says when a measurement removal also takes the day's photos", () => {
    trainee("c@x.com");
    ddcore.newDoc("Body Measurement", { user: "c@x.com", date: "2026-12-11", weight_kg: 82, front_photo: "/private/files/front.jpg" } as any).insert(SYSTEM);
    replies.push(msg([use("m2", "delete_measurement", { date: "2026-12-11", reason: "Dia errado" })], "tool_use"));
    const card = say("c@x.com", "apaga a medida do dia 11").entries.find((e: any) => e.id === "m2");
    expect(card.lines).toEqual(["82 kg. As fotos de frente deste dia também saem. Não dá para desfazer."]);
  });

  it("shows cardio logging as a change and logs it only on Confirmar", () => {
    trainee("c@x.com");
    replies.push(msg([use("k1", "log_cardio", { date: "2026-12-15", activity: "volleyball", minutes: 90, effort: 4, reason: "Vôlei de ontem" })], "tool_use"));
    let v = say("c@x.com", "joguei vôlei ontem 1h30, esforço 4");
    let card = v.entries.find((e: any) => e.id === "k1");
    expect(card.status).toBe("pending");
    expect(card.title).toBe("Registrar cardio de 15/12/2026");
    expect(card.lines).toEqual(["Vôlei · 90 min · esforço 4"]);
    expect(ddcore.db.count("Cardio Session", [["user", "=", "c@x.com"]] as any)).toBe(0);
    as("c@x.com", () => call(confirm, { approve: true, id: "k1" }));
    expect(ddcore.db.count("Cardio Session", [["user", "=", "c@x.com"]] as any)).toBe(1);
  });

  it("shows a profile update as a change and saves it only on Confirmar", () => {
    trainee("c@x.com");
    replies.push(msg([use("p1", "update_profile", { height_cm: 178.5, fitness_level: "intermediate", notes: "", reason: "Dados que você passou" })], "tool_use"));
    let v = say("c@x.com", "tenho 1,785 m e treino há 2 anos");
    let card = v.entries.find((e: any) => e.id === "p1");
    expect(card.status).toBe("pending");
    expect(card.title).toBe("Atualizar o seu perfil");
    expect(card.lines).toEqual(["Altura: 178,5 cm", "Condicionamento: intermediário", "Observações: apagado"]);
    expect(ddcore.db.count("Trainee Profile", [["user", "=", "c@x.com"]] as any)).toBe(0);
    as("c@x.com", () => call(confirm, { approve: true, id: "p1" }));
    expect(ddcore.db.getValue("Trainee Profile", { user: "c@x.com" } as any, "height_cm")).toBe(178.5);
  });

  it("allows one change at a time", () => {
    trainee("c@x.com");
    workout("c@x.com", "A", 1);
    replies.push(msg([use("w1", "upsert_workout", upsertA), use("w2", "archive_workout", { code: "A", reason: "x" })], "tool_use"));
    const v = say("c@x.com", "muda tudo");
    expect(v.entries.filter((e: any) => e.kind === "change").map((e: any) => e.id)).toEqual(["w1"]);
    as("c@x.com", () => call(confirm, { approve: true }));
    const doc = as("c@x.com", () => chatDoc("c@x.com"));
    const results = doc.messages[doc.messages.length - 1].content;
    expect(results.map((b: any) => b.tool_use_id)).toEqual(["w2", "w1"]);
    expect(results[0].is_error).toBe(true);
    const rows = ddcore.db.getAll("Workout", { fields: ["active"], filters: [["user", "=", "c@x.com"]] } as any) as any[];
    expect(rows.map((r) => !!r.active)).toEqual([true]);
  });

  it("continues after pause_turn without a new message", () => {
    trainee("c@x.com");
    replies.push(msg([{ type: "mcp_tool_use", id: "m1", name: "search_exercises", server_name: "exercicios", input: {} }], "pause_turn"));
    replies.push(msg([text("Achei três.")]));
    const v = say("c@x.com", "exercícios de glúteo");
    expect(v.status).toBe("Idle");
    expect(requests.length).toBe(2);
    expect(requests[1].body.messages.length).toBe(2);
    expect(v.entries.map((e: any) => e.kind)).toEqual(["user", "tool", "assistant"]);
  });

  it("keeps the message for a retry after an API error or a refusal", () => {
    trainee("c@x.com");
    replies.push({ status: 529, body: JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "x" } }) });
    let v = say("c@x.com", "oi");
    expect(v.status).toBe("Failed");
    expect(v.error).toContain("indisponível");
    replies.push(msg([], "refusal"));
    v = as("c@x.com", () => call(retry));
    as("c@x.com", () => runTurn({ user: "c@x.com" }));
    v = as("c@x.com", () => call(state));
    expect(v.status).toBe("Failed");
    expect(v.error).toContain("outro jeito");
    replies.push(msg([text("Oi!")]));
    as("c@x.com", () => call(retry));
    as("c@x.com", () => runTurn({ user: "c@x.com" }));
    v = as("c@x.com", () => call(state));
    expect(v.status).toBe("Idle");
    expect(v.entries.map((e: any) => e.text)).toEqual(["oi", "Oi!"]);
    expect(requests[2].body.messages.length).toBe(1);
  });

  it("names a refused key without its text", () => {
    trainee("c@x.com");
    replies.push({ status: 401, body: JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }) });
    const v = say("c@x.com", "oi");
    expect(v.error).toContain("chave");
  });

  it("stops after the round limit", () => {
    trainee("c@x.com");
    const rounds = coachLimits.roundsPerTurn;
    coachLimits.roundsPerTurn = 2;
    try {
      replies.push(msg([use("r1", "get_overview")], "tool_use"), msg([use("r2", "get_overview")], "tool_use"));
      const v = say("c@x.com", "oi");
      expect(v.status).toBe("Idle");
      expect(v.error).toContain("Parei");
      replies.push(msg([text("Continuando.")]));
      say("c@x.com", "continua");
      const last = requests[requests.length - 1].body.messages;
      expect(last[last.length - 1].content.map((b: any) => b.type)).toEqual(["tool_result", "text"]);
    } finally {
      coachLimits.roundsPerTurn = rounds;
    }
  });

  it("refuses a second message while answering, and starts over on clear", () => {
    trainee("c@x.com");
    as("c@x.com", () => call(send, { text: "oi" }));
    expect(() => as("c@x.com", () => call(send, { text: "de novo" }))).toThrow();
    expect(() => as("c@x.com", () => call(clear))).toThrow();
    replies.push(msg([text("Oi!")]));
    as("c@x.com", () => runTurn({ user: "c@x.com" }));
    const v = as("c@x.com", () => call(clear));
    expect(v.entries).toEqual([]);
    expect(v.status).toBe("Idle");
  });

  it("is off without a key", () => {
    trainee("c@x.com");
    coachSecrets.key = () => null;
    const v = as("c@x.com", () => call(state));
    expect(v.enabled).toBe(false);
    expect(() => as("c@x.com", () => call(send, { text: "oi" }))).toThrow();
  });

  it("keeps each person's chat to themselves", () => {
    trainee("c@x.com");
    trainee("d@x.com");
    workout("c@x.com", "A", 1);
    replies.push(msg([text("Oi C")]));
    say("c@x.com", "oi");
    replies.push(msg([use("t1", "get_overview")], "tool_use"), msg([text("Nenhum treino.")]));
    const v = say("d@x.com", "meus treinos?");
    expect(v.entries.map((e: any) => e.text).filter(Boolean)).toEqual(["meus treinos?", "Nenhum treino."]);
    const overview = JSON.parse(requests[2].body.messages[2].content[0].content);
    expect(overview.plan.workouts.length).toBe(0);
  });

  it("reaches the job by its path", () => {
    trainee("c@x.com");
    as("c@x.com", () => call(send, { text: "oi" }));
    replies.push(msg([text("Oi!")]));
    as("c@x.com", () => ddcore.callMethod(JOB, { user: "c@x.com" }));
    expect(as("c@x.com", () => call(state)).status).toBe("Idle");
  });

  it("builds the body without a forced tool choice or sampling settings", () => {
    const b: any = requestBody([{ role: "user", content: "oi" }]);
    expect(b.tool_choice).toBe(undefined);
    expect(b.temperature).toBe(undefined);
    expect(b.output_config.effort).toBe("medium");
    expect(b.cache_control).toEqual({ type: "ephemeral" });
  });
});
