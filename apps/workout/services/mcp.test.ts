import "@ddcore/sdk/test";
import { serve } from "./mcp";
import { create, revoke } from "./tokens";
import { PROTOCOL_VERSIONS, mcpLimits } from "../lib/mcp";
import { exerciseDbTransport, readAnswer } from "../lib/exercise_db";
import { trainee, workout, SYSTEM } from "../lib/test_fixtures";
import { writeNote } from "../lib/notes";

// Claude's connector calls the endpoint as Guest, with the person's token in the path.

const call = (fn: any, args: any = {}) => (fn.fn ?? fn.handler ?? fn)(args, {});
const post = (body: any, token: string): string => ddcore.test.asUser("Guest", () =>
  ((serve as any).fn ?? (serve as any).handler ?? serve)({}, {
    request: { rawBody: typeof body === "string" ? body : JSON.stringify(body), pathTail: token, headers: {} },
  }));
let TOKEN = "";
const rpc = (method: string, params?: any, token = TOKEN): any => JSON.parse(post({ jsonrpc: "2.0", id: 1, method, params }, token));
const tool = (name: string, args: any = {}, token = TOKEN): any => rpc("tools/call", { name, arguments: args }, token).result;
const ok = (name: string, args: any = {}, token = TOKEN): any => {
  const r = tool(name, args, token);
  if (r.isError) throw new Error(r.content[0].text);
  return r.structuredContent;
};
const tokenFor = (email: string): any => ddcore.test.asUser(email, () => call(create, { label: "Claude" }));

const ITEM = {
  exercise_id: "Barbell_Squat", name: "Agachamento livre", tips: "Desça até a paralela.", kind: "strength",
  sets: 4, reps: "8-10", load_kg: 50, rest_sec: 120,
  images: ["https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Barbell_Squat/0.jpg"],
};

describe("workout MCP server", () => {
  beforeEach(() => { trainee("m@x.com"); TOKEN = tokenFor("m@x.com").token; mcpLimits.perMinute = 300; });

  it("answers only to a live token", () => {
    expect(() => post({ jsonrpc: "2.0", id: 1, method: "ping" }, "wrong-token-wrong-token-wrong")).toThrow();
    expect(() => post({ jsonrpc: "2.0", id: 1, method: "ping" }, "")).toThrow();
    const t = tokenFor("m@x.com");
    expect(rpc("ping", undefined, t.token).result).toEqual({});
    ddcore.test.asUser("m@x.com", () => call(revoke, { id: t.id }));
    expect(() => post({ jsonrpc: "2.0", id: 1, method: "ping" }, t.token)).toThrow();
  });

  it("negotiates the protocol, gives instructions and lists its tools and the exercise ones", () => {
    const init = rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }).result;
    expect(init.protocolVersion).toBe("2025-06-18");
    expect(init.instructions).toContain("Free Exercise DB");
    expect(rpc("initialize", { protocolVersion: "1999-01-01" }).result.protocolVersion).toBe(PROTOCOL_VERSIONS[0]);
    const names = rpc("tools/list").result.tools.map((t: any) => t.name).sort();
    expect(names).toEqual(["archive_workout", "delete_cardio", "delete_measurement", "delete_session", "find_substitutes", "get_exercises", "get_overview", "get_profile", "list_filters", "list_measurements", "list_plan_changes", "list_sessions", "log_cardio", "search_exercises", "set_rotation", "update_profile", "upsert_workout"]);
    expect(init.instructions).toContain("no other connector is needed");
  });

  it("refuses a write without a reason or with a bad exercise id", () => {
    expect(tool("upsert_workout", { code: "A", title: "Pernas", sequence: 1, items: [ITEM] }).isError).toBe(true);
    expect(tool("upsert_workout", { code: "A", title: "Pernas", sequence: 1, items: [{ ...ITEM, exercise_id: "../x" }], reason: "início" }).isError).toBe(true);
    expect(tool("upsert_workout", { code: "A", title: "Pernas", sequence: 1, items: [{ ...ITEM, images: ["http://evil/x.jpg"] }], reason: "início" }).isError).toBe(true);
    expect(ddcore.db.count("Workout", [["user", "=", "m@x.com"]] as any)).toBe(0);
  });

  it("creates and updates a workout, keeping item keys and recording each change", () => {
    const first = ok("upsert_workout", { code: "A", title: "Pernas", sequence: 1, items: [ITEM, { name: "Esteira", kind: "time", minutes: 10 }], reason: "plano inicial" });
    const w = ddcore.getDoc("Workout", first.workout.id, SYSTEM) as any;
    expect(w.user).toBe("m@x.com");
    expect(w.items.length).toBe(2);
    const squatKey = w.items[0].item_key;
    let changes = ok("list_plan_changes", {}).changes;
    expect(changes.length).toBe(1);
    expect(changes[0].reason).toBe("plano inicial");
    expect(changes[0].before).toBe(null);
    expect(changes[0].after.code).toBe("A");

    ok("upsert_workout", { code: "A", title: "Pernas", sequence: 1, items: [{ name: "Esteira", kind: "time", minutes: 12 }, { ...ITEM, load_kg: 55 }], reason: "subiu a carga" });
    const w2 = ddcore.getDoc("Workout", first.workout.id, SYSTEM) as any;
    expect(w2.items[1].item_key).toBe(squatKey);
    expect(w2.items[1].load_kg).toBe(55);
    changes = ok("list_plan_changes", {}).changes;
    expect(changes.length).toBe(2);
    expect(changes[0].before.items.length).toBe(2);
  });

  it("keeps the muscles of each exercise and shows the profile and the muscle balance", () => {
    expect(tool("upsert_workout", { code: "A", title: "Pernas", sequence: 1, items: [{ ...ITEM, primary_muscles: ["pernas"] }], reason: "x" }).isError).toBe(true);
    ok("upsert_workout", { code: "A", title: "Pernas", sequence: 1, reason: "músculos",
      items: [{ ...ITEM, primary_muscles: ["quadriceps", "quadriceps"], secondary_muscles: ["glutes", "hamstrings"] }] });
    const o = ok("get_overview");
    expect(o.plan.workouts[0].items[0].primary_muscles).toEqual(["quadriceps"]);
    expect(o.muscle_balance.total.map((m: any) => m.muscle)).toEqual(["quadriceps", "glutes", "hamstrings"]);
    expect(o.profile.height_cm).toBe(null);
  });

  it("shows the person's notes on each exercise and all of them in exercise_notes", () => {
    ok("upsert_workout", { code: "A", title: "Pernas", sequence: 1, reason: "notas", items: [ITEM, { name: "Prancha", kind: "time", minutes: 1 }] });
    ddcore.test.asUser("m@x.com", () => {
      writeNote("m@x.com", "Barbell_Squat", "Agachamento livre", "Joelho incomodou na última série");
      writeNote("m@x.com", "", "Prancha", "Fazer no colchonete");
      writeNote("m@x.com", "Old_One", "Leg press", "Máquina 2");
    });
    const o = ok("get_overview");
    expect(o.plan.workouts[0].items.map((i: any) => i.person_note)).toEqual(["Joelho incomodou na última série", "Fazer no colchonete"]);
    expect(o.exercise_notes.length).toBe(3);
    expect(o.exercise_notes.some((n: any) => n.exercise_name === "Leg press")).toBe(true);
    expect(rpc("initialize", { protocolVersion: "2025-06-18" }).result.instructions).toContain("person_note");
  });

  it("keeps a warm-up per workout, done in one go, and keeps it when an update leaves it out", () => {
    const WARM = [
      { name: "Bicicleta leve", amount: "5 min" },
      { name: "Agachamento sem peso", amount: "2 × 15", tips: "Devagar", exercise_id: "Bodyweight_Squat",
        images: ["https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Bodyweight_Squat/0.jpg"] },
    ];
    expect(tool("upsert_workout", { code: "A", title: "Pernas", items: [ITEM], warmup: [{ amount: "5 min" }], reason: "x" }).isError).toBe(true);
    expect(tool("upsert_workout", { code: "A", title: "Pernas", items: [ITEM], warmup: Array(9).fill(WARM[0]), reason: "x" }).isError).toBe(true);
    expect(tool("upsert_workout", { code: "A", title: "Pernas", items: [ITEM], warmup: [{ ...WARM[0], images: ["http://x/y.jpg"] }], reason: "x" }).isError).toBe(true);
    const w = ok("upsert_workout", { code: "A", title: "Pernas", items: [ITEM], warmup: WARM, reason: "aquecimento" }).workout;
    expect(w.warmup).toEqual([
      { name: "Bicicleta leve", amount: "5 min", tips: null, exercise_id: null, images: [] },
      { name: "Agachamento sem peso", amount: "2 × 15", tips: "Devagar", exercise_id: "Bodyweight_Squat", images: WARM[1].images },
    ]);
    expect(ok("upsert_workout", { code: "A", title: "Pernas", items: [{ ...ITEM, load_kg: 60 }], reason: "carga" }).workout.warmup.length).toBe(2);
    expect(ok("get_overview").plan.workouts[0].warmup[0].name).toBe("Bicicleta leve");
    expect(ok("upsert_workout", { code: "A", title: "Pernas", items: [ITEM], warmup: [], reason: "sem" }).workout.warmup).toEqual([]);
    // A client whose tool list predates warmup sends it as JSON text: read it the same way.
    expect(ok("upsert_workout", { code: "A", title: "Pernas", items: [ITEM], warmup: JSON.stringify(WARM), reason: "texto" }).workout.warmup.length).toBe(2);
    expect(tool("upsert_workout", { code: "A", title: "Pernas", items: [ITEM], warmup: "bicicleta", reason: "x" }).isError).toBe(true);
  });

  it("sets the rotation and archives", () => {
    ok("upsert_workout", { code: "A", title: "A", sequence: 1, items: [ITEM], reason: "r" });
    ok("upsert_workout", { code: "B", title: "B", sequence: 2, items: [ITEM], reason: "r" });
    ok("upsert_workout", { code: "C", title: "C", sequence: 3, items: [ITEM], reason: "r" });
    ok("set_rotation", { codes: ["C", "A"], reason: "foco" });
    const rows = ddcore.db.getAll("Workout", { fields: ["code", "sequence", "active"], filters: [["user", "=", "m@x.com"]], orderBy: "code asc" } as any) as any[];
    expect(rows.map((r) => [r.code, r.sequence, !!r.active])).toEqual([["A", 2, true], ["B", 2, false], ["C", 1, true]]);
    expect(tool("set_rotation", { codes: ["Z"], reason: "x" }).isError).toBe(true);
    ok("archive_workout", { code: "A", reason: "fim" });
    expect(ok("get_overview").plan.workouts.map((w: any) => w.code)).toEqual(["C"]);
  });

  it("removes a finished session with a reason, and nothing under way or of another person", () => {
    const today = ddcore.utils.nowdate();
    const mk = (user: string, cid: string, status: string) => ddcore.newDoc("Workout Session", {
      user, client_id: cid, status, date: today, started_at: today + " 08:00:00", workout_code: "A", workout_title: "Pernas",
    } as any).insert(SYSTEM) as any;
    const done = mk("m@x.com", "x1", "Done");
    const open = mk("m@x.com", "x2", "In Progress");
    trainee("o@x.com");
    const other = mk("o@x.com", "x3", "Done");
    expect(ok("get_overview").recent_sessions[0].id).toBe(done.id);
    expect(tool("delete_session", { session: done.id }).isError).toBe(true);
    expect(tool("delete_session", { session: open.id, reason: "x" }).isError).toBe(true);
    expect(tool("delete_session", { session: other.id, reason: "x" }).isError).toBe(true);
    expect(ok("delete_session", { session: done.id, reason: "registrado por engano" })).toEqual({ deleted: done.id });
    expect(ddcore.db.exists("Workout Session", done.id)).toBeFalsy();
    expect(ddcore.db.exists("Workout Session", open.id)).toBeTruthy();
    expect(ddcore.db.exists("Workout Session", other.id)).toBeTruthy();
    const c = ok("list_plan_changes", {}).changes[0];
    expect(c.reason).toBe("registrado por engano");
    expect(c.summary).toContain("Treino A removido do histórico");
  });

  it("removes one day's measurements only with a reason and records it", () => {
    const m = (user: string, date: string, w: number) => ddcore.newDoc("Body Measurement", { user, date, weight_kg: w } as any).insert(SYSTEM);
    m("m@x.com", "2026-12-01", 90);
    m("m@x.com", "2026-12-02", 89);
    trainee("o@x.com");
    m("o@x.com", "2026-12-05", 70);
    expect(tool("delete_measurement", { date: "2026-12-01" }).isError).toBe(true);
    expect(tool("delete_measurement", { date: "2026-12-04", reason: "x" }).isError).toBe(true);
    expect(tool("delete_measurement", { date: "2026-12-05", reason: "x" }).isError).toBe(true);
    expect(ok("delete_measurement", { date: "2026-12-01", reason: "peso errado" })).toEqual({ deleted: "2026-12-01" });
    expect(ok("list_measurements", { from: "2026-11-01", to: "2026-12-31" }).measurements.map((x: any) => x.date)).toEqual(["2026-12-02"]);
    expect(ddcore.db.count("Body Measurement", [["user", "=", "o@x.com"]] as any)).toBe(1);
    const c = ok("list_plan_changes", {}).changes[0];
    expect(c.reason).toBe("peso errado");
    expect(c.summary).toContain("Medidas de 01/12/2026 removidas");
  });

  it("logs and removes cardio with a reason, and shows it in the overview and the sessions", () => {
    const today = ddcore.utils.nowdate();
    expect(tool("log_cardio", { activity: "volleyball", minutes: 90 }).isError).toBe(true);
    expect(tool("log_cardio", { activity: "swim", minutes: 30, reason: "x" }).isError).toBe(true);
    expect(tool("log_cardio", { activity: "run", minutes: 30, date: ddcore.utils.addDays(today, 1), reason: "x" }).isError).toBe(true);
    const c = ok("log_cardio", { activity: "volleyball", minutes: 90, effort: 4, note: "jogo", reason: "vôlei de hoje" }).cardio;
    expect({ ...c, id: undefined }).toEqual({ id: undefined, date: today, activity: "volleyball", minutes: 90, effort: 4, note: "jogo" });
    const ov = ok("get_overview");
    expect(ov.recent_cardio[0].id).toBe(c.id);
    expect(ov.weekly_frequency[3].cardio).toBe(1);
    expect(ok("list_sessions", {}).cardio.map((x: any) => x.id)).toEqual([c.id]);
    let ch = ok("list_plan_changes", {}).changes[0];
    expect(ch.reason).toBe("vôlei de hoje");
    expect(ch.summary).toContain("Cardio registrado: vôlei · 90 min · esforço 4");
    trainee("o@x.com");
    const other = ddcore.newDoc("Cardio Session", { user: "o@x.com", date: today, activity: "run", minutes: 20 } as any).insert(SYSTEM) as any;
    expect(tool("delete_cardio", { id: c.id }).isError).toBe(true);
    expect(tool("delete_cardio", { id: other.id, reason: "x" }).isError).toBe(true);
    expect(ok("delete_cardio", { id: c.id, reason: "lancei em dobro" })).toEqual({ deleted: c.id });
    expect(ddcore.db.exists("Cardio Session", c.id)).toBeFalsy();
    expect(ddcore.db.exists("Cardio Session", other.id)).toBeTruthy();
    ch = ok("list_plan_changes", {}).changes[0];
    expect(ch.summary).toContain("Cardio removido: vôlei");
  });

  it("gives the frequency of the last 4 weeks, this week last", () => {
    const today = ddcore.utils.nowdate();
    const done = (date: string, cid: string, status = "Done") => ddcore.newDoc("Workout Session", {
      user: "m@x.com", client_id: cid, status, date, started_at: date + " 08:00:00",
    } as any).insert(SYSTEM);
    done(today, "f1");
    done(ddcore.utils.addDays(today, -7), "f2");
    done(ddcore.utils.addDays(today, -7), "f3");
    done(ddcore.utils.addDays(today, -7), "f4", "Abandoned");
    done(ddcore.utils.addDays(today, -60), "f5");
    const f = ok("get_overview").weekly_frequency;
    expect(f.length).toBe(4);
    expect(f.map((w: any) => w.sessions)).toEqual([0, 0, 2, 1]);
    expect(f[3].week <= today).toBe(true);
  });

  it("never shows another person's data", () => {
    trainee("o@x.com");
    workout("o@x.com", "X", 1);
    ddcore.newDoc("Body Measurement", { user: "o@x.com", date: "2026-01-01", weight_kg: 70 } as any).insert(SYSTEM);
    const o = ok("get_overview");
    expect(o.plan.workouts).toEqual([]);
    expect(ok("list_measurements", { from: "2020-01-01" }).measurements).toEqual([]);
  });

  it("limits the calls per minute", () => {
    mcpLimits.perMinute = 3;
    rpc("ping"); rpc("ping"); rpc("ping");
    expect(() => rpc("ping")).toThrow();
  });

  describe("profile", () => {
    const profile = () => ok("get_profile").profile;

    it("creates the profile when there is none and records the change", () => {
      expect(profile().height_cm).toBe(null);
      const r = ok("update_profile", {
        birth_date: "1980-01-15", sex: "male", height_cm: 178, fitness_level: "intermediate", daily_routine: "seated",
        training_days: 5, notes: "joelho direito sensível", reason: "Perfil passado na conversa",
      });
      expect(r.profile.sex).toBe("male");
      expect(r.profile.age >= 46).toBe(true);
      expect(profile().training_days).toBe(5);
      expect(ok("get_overview").profile.notes).toBe("joelho direito sensível");
      const change = ok("list_plan_changes").changes[0];
      expect(change.summary).toContain("Perfil atualizado");
      expect(change.reason).toBe("Perfil passado na conversa");
    });

    it("changes only the fields sent and clears one sent as null or empty", () => {
      ok("update_profile", { height_cm: 178, training_days: 5, notes: "joelho", reason: "início" });
      const r = ok("update_profile", { training_days: 4, notes: "", reason: "agora treina 4 dias" });
      expect(r.profile.training_days).toBe(4);
      expect(r.profile.notes).toBe(null);
      expect(r.profile.height_cm).toBe(178);
      expect(ok("update_profile", { training_days: null, reason: "não sabe" }).profile.training_days).toBe(null);
    });

    it("refuses a missing reason, no field, and values out of range, saving nothing", () => {
      expect(tool("update_profile", { height_cm: 178 }).isError).toBe(true);
      expect(tool("update_profile", { reason: "nada" }).content[0].text).toContain("at least one");
      expect(tool("update_profile", { sex: "x", reason: "r" }).content[0].text).toContain("sex");
      expect(tool("update_profile", { height_cm: 50, reason: "r" }).content[0].text).toContain("height_cm");
      expect(tool("update_profile", { training_days: 8, reason: "r" }).isError).toBe(true);
      expect(tool("update_profile", { birth_date: ddcore.utils.nowdate(), reason: "r" }).content[0].text).toContain("birth_date");
      expect(tool("update_profile", { birth_date: "15/01/1980", reason: "r" }).isError).toBe(true);
      expect(ddcore.db.count("Trainee Profile", [["user", "=", "m@x.com"]] as any)).toBe(0);
    });

    it("keeps each person's profile apart", () => {
      trainee("o@x.com");
      const other = tokenFor("o@x.com").token;
      ok("update_profile", { height_cm: 160, reason: "r" }, other);
      expect(profile().height_cm).toBe(null);
      expect(ok("get_profile", {}, other).profile.height_cm).toBe(160);
    });

    it("marks update_profile as a write and get_profile as a read", () => {
      const tools = rpc("tools/list").result.tools;
      expect(tools.find((t: any) => t.name === "update_profile").annotations.readOnlyHint).toBe(false);
      expect(tools.find((t: any) => t.name === "get_profile").annotations.readOnlyHint).toBe(true);
    });
  });

  describe("exercises from the Free Exercise DB", () => {
    const real = exerciseDbTransport.post;
    let calls: any[] = [];
    let answer: (msg: any, headers: any) => { status: number; body: string; headers?: any };
    beforeEach(() => {
      calls = [];
      ddcore.cache.del("workout:exercise-db:session");
      exerciseDbTransport.post = (url: string, body: any, headers: any) => {
        calls.push({ url, body, headers });
        const r = answer(body, headers);
        return { headers: {}, ...r } as any;
      };
    });
    afterEach(() => { exerciseDbTransport.post = real; });

    const found = { total: 1, exercises: [{ id: "Barbell_Squat", name: "Barbell Squat" }] };

    it("passes a search on to a stateless server and gives back its result", () => {
      answer = (m) => ({ status: 200, body: JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify(found) }], structuredContent: found } }) });
      expect(ok("search_exercises", { query: "squat", muscle: "quadriceps", extra: "dropped" })).toEqual(found);
      expect(calls.length).toBe(1);
      expect(calls[0].url).toBe("https://free-exercise-db.giro.tec.br/mcp");
      expect(calls[0].body.method).toBe("tools/call");
      expect(calls[0].body.params).toEqual({ name: "search_exercises", arguments: { query: "squat", muscle: "quadriceps" } });
      expect(calls[0].headers.Accept).toBe("application/json, text/event-stream");
    });

    it("reads an answer sent as an event stream, and the JSON in the text when there is no structuredContent", () => {
      answer = (m) => ({ status: 200, body: "event: message\ndata: " + JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify(found) }] } }) + "\n\n" });
      expect(ok("get_exercises", { ids: ["Barbell_Squat"] })).toEqual(found);
      expect(readAnswer("", 1)).toBe(null);
    });

    it("opens a session when the server asks for one, and keeps it for the next call", () => {
      answer = (m, h) => {
        if (m.method === "initialize") return { status: 200, body: JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }), headers: { "Mcp-Session-Id": "s-1" } };
        if (m.method === "notifications/initialized") return { status: 202, body: "" };
        if (h["Mcp-Session-Id"] !== "s-1") return { status: 400, body: JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Bad Request: No valid session ID provided" } }) };
        return { status: 200, body: JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: "{}" }], structuredContent: { filters: {} } } }) };
      };
      expect(ok("list_filters")).toEqual({ filters: {} });
      expect(calls.map((c) => c.body.method)).toEqual(["tools/call", "initialize", "notifications/initialized", "tools/call"]);
      calls = [];
      expect(ok("find_substitutes", { id: "Barbell_Squat" })).toEqual({ filters: {} });
      expect(calls.map((c) => c.body.method)).toEqual(["tools/call"]);
    });

    it("turns a failure into a message for the model, not an internal error", () => {
      answer = () => ({ status: 503, body: "down" });
      const r = tool("search_exercises", { query: "x" });
      expect(r.isError).toBe(true);
      expect(r.content[0].text).toContain("exercise database");
      answer = (m) => ({ status: 200, body: JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { isError: true, content: [{ type: "text", text: "unknown id" }] } }) });
      expect(tool("find_substitutes", { id: "Nope" }).content[0].text).toBe("unknown id");
      exerciseDbTransport.post = () => { throw new Error("dial tcp: timeout"); };
      expect(tool("list_filters").content[0].text).toContain("did not answer");
    });

    it("marks the exercise tools as read-only and reaching outside", () => {
      const t = rpc("tools/list").result.tools.find((x: any) => x.name === "search_exercises");
      expect(t.annotations.readOnlyHint).toBe(true);
      expect(t.annotations.openWorldHint).toBe(true);
    });
  });
});
