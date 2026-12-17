// The Free Exercise DB, reached through this app's own MCP server, so a person needs only the Workout
// connector to build a plan. search_exercises, get_exercises, list_filters and find_substitutes are
// passed on to the Free Exercise DB's MCP server (exercise_mcp_url, default free-exercise-db.giro.tec.br),
// as an MCP client over Streamable HTTP. A stateless server answers the call at once; one that wants a
// session gets initialize first, and the session id is kept in the cache for the next calls.
// What comes back is data from that server: it goes to the caller as it came, never run or stored here.

export const EXERCISE_DB_DEFAULT_URL = "https://free-exercise-db.giro.tec.br/mcp";
const PROTOCOL = "2025-06-18";
const SESSION_KEY = "workout:exercise-db:session";

const toolError = (message: string) => Object.assign(new Error(message), { toolError: true });

/** The HTTP call, replaced in tests (ddcore.http has no fake). */
export const exerciseDbTransport = {
  post(url: string, body: any, headers: Record<string, string>): { status: number; body: string; headers: Record<string, string> } {
    return ddcore.http.post(url, body, { headers, timeout: 20 }) as any;
  },
};

const url = () => ddcore.env("exercise_mcp_url") || EXERCISE_DB_DEFAULT_URL;

function headersFor(session: string | null): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": PROTOCOL,
  };
  const token = ddcore.secret("EXERCISE_MCP_TOKEN");
  if (token) h.Authorization = "Bearer " + token;
  if (session) h["Mcp-Session-Id"] = session;
  return h;
}

/** The JSON-RPC answer with this id, from a JSON body or an SSE stream. */
export function readAnswer(body: string, id: number): any {
  const text = String(body || "").trim();
  if (!text) return null;
  if (text.startsWith("{") || text.startsWith("[")) {
    const j = JSON.parse(text);
    return Array.isArray(j) ? j.find((m) => m?.id === id) ?? null : j;
  }
  // text/event-stream: events separated by a blank line, each with one or more data: lines.
  for (const event of text.split(/\r?\n\r?\n/)) {
    const data = event.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).replace(/^ /, "")).join("\n");
    if (!data) continue;
    try {
      const m = JSON.parse(data);
      if (m?.id === id && ("result" in m || "error" in m)) return m;
    } catch (e) { /* not a JSON event */ }
  }
  return null;
}

const header = (h: Record<string, string> | undefined, name: string) => {
  if (!h) return null;
  const k = Object.keys(h).find((x) => x.toLowerCase() === name.toLowerCase());
  return k ? h[k] : null;
};

let nextId = 1;

function send(method: string, params: any, session: string | null, notification = false) {
  const id = nextId++;
  const msg: any = { jsonrpc: "2.0", method, params };
  if (!notification) msg.id = id;
  const res = exerciseDbTransport.post(url(), msg, headersFor(session));
  return { res, id };
}

function openSession(): string | null {
  const { res, id } = send("initialize", {
    protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: "workout-app", version: "0.1.0" },
  }, null);
  if (res.status !== 200) throw new Error("initialize answered " + res.status);
  const answer = readAnswer(res.body, id);
  if (!answer || answer.error) throw new Error("initialize failed");
  const session = header(res.headers, "Mcp-Session-Id");
  send("notifications/initialized", {}, session, true);
  if (session) ddcore.cache.set(SESSION_KEY, session, 30 * 60);
  return session;
}

/** Calls one tool of the Free Exercise DB and returns its result (structuredContent, else the JSON in its text). */
export function callExerciseDb(name: string, args: any): any {
  let session = (ddcore.cache.get(SESSION_KEY) as string) || null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: any, id: number;
    try {
      ({ res, id } = send("tools/call", { name, arguments: args }, session));
    } catch (e: any) {
      ddcore.log.warn("exercise db unreachable", { tool: name, error: String(e?.message || e) });
      throw toolError("The exercise database did not answer; try again in a moment.");
    }
    // No session, or an expired one: start one and try once more.
    if (attempt === 0 && (res.status === 400 || res.status === 404)) {
      const answer = (() => { try { return readAnswer(res.body, id); } catch (e) { return null; } })();
      const looksLikeSession = res.status === 404 || /session|initiali[sz]/i.test(String(answer?.error?.message ?? res.body ?? ""));
      if (looksLikeSession) {
        ddcore.cache.del(SESSION_KEY);
        try { session = openSession(); } catch (e: any) {
          ddcore.log.warn("exercise db initialize failed", { error: String(e?.message || e) });
          throw toolError("The exercise database did not answer; try again in a moment.");
        }
        continue;
      }
    }
    if (res.status !== 200) {
      ddcore.log.warn("exercise db error", { tool: name, status: res.status });
      throw toolError("The exercise database answered with an error (" + res.status + "); try again in a moment.");
    }
    let answer: any;
    try { answer = readAnswer(res.body, id); } catch (e) { answer = null; }
    if (!answer) throw toolError("The exercise database gave no answer; try again in a moment.");
    if (answer.error) throw toolError(String(answer.error.message || "the exercise database refused the call"));
    const r = answer.result || {};
    const text = Array.isArray(r.content) ? r.content.filter((c: any) => c?.type === "text").map((c: any) => c.text).join("\n") : "";
    if (r.isError) throw toolError(text || "the exercise database refused the call");
    if (r.structuredContent && typeof r.structuredContent === "object") return r.structuredContent;
    try { return JSON.parse(text); } catch (e) { return { text }; }
  }
  throw toolError("The exercise database did not answer; try again in a moment.");
}

// ---------------------------------------------------------------- the tools, as the Free Exercise DB describes them

const MUSCLE_ENUM = ["abdominals", "abductors", "adductors", "biceps", "calves", "chest", "forearms", "glutes", "hamstrings", "lats", "lower back", "middle back", "neck", "quadriceps", "shoulders", "traps", "triceps"];
const EQUIPMENT_ENUM = ["medicine ball", "dumbbell", "body only", "bands", "kettlebells", "foam roll", "cable", "machine", "barbell", "exercise ball", "e-z curl bar", "other"];

/** Only the arguments the tool declares go on. */
function pick(args: any, schema: any) {
  const out: any = {};
  for (const k of Object.keys(schema.properties || {})) if (args && args[k] !== undefined) out[k] = args[k];
  return out;
}

const proxy = (name: string, schema: any) => (_owner: string, args: any) => callExerciseDb(name, pick(args, schema));

const searchSchema = {
  type: "object", additionalProperties: false,
  properties: {
    query: { type: "string", description: "Words from the exercise name, e.g. \"incline press\"" },
    muscle: { type: "string", enum: MUSCLE_ENUM, description: "Works this muscle as primary or secondary" },
    primaryMuscle: { type: "string", enum: MUSCLE_ENUM, description: "Works this muscle as primary" },
    equipment: { type: "array", items: { type: "string", enum: EQUIPMENT_ENUM }, description: "Any of these equipment types" },
    level: { type: "string", enum: ["beginner", "intermediate", "expert"] },
    category: { type: "string", enum: ["powerlifting", "strength", "stretching", "cardio", "olympic weightlifting", "strongman", "plyometrics"] },
    force: { type: "string", enum: ["static", "pull", "push"] },
    mechanic: { type: "string", enum: ["isolation", "compound"] },
    limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
    offset: { type: "integer", minimum: 0, default: 0 },
  },
};
const getSchema = {
  type: "object", additionalProperties: false, required: ["ids"],
  properties: { ids: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 20, description: "Exercise ids, e.g. \"Barbell_Curl\"" } },
};
const filtersSchema = { type: "object", additionalProperties: false, properties: {} };
const substitutesSchema = {
  type: "object", additionalProperties: false, required: ["id"],
  properties: {
    id: { type: "string", description: "Id of the exercise to replace" },
    equipment: { type: "array", items: { type: "string", enum: EQUIPMENT_ENUM }, description: "Only these equipment types" },
    limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
  },
};

/** Tools for lib/mcp.ts; `proxy` marks them as passed on to the Free Exercise DB. */
export const EXERCISE_DB_TOOLS = [
  {
    name: "search_exercises", title: "Search exercises", proxy: true,
    description: "From the Free Exercise DB: search exercises by name (fuzzy) and filter by muscle, equipment, level, category, force and mechanic. All filters are optional and combine with AND; equipment matches any of the listed values. With a query, results are ordered by relevance. Returns a total and compact summaries; use get_exercises for instructions, muscles and images.",
    inputSchema: searchSchema, handler: proxy("search_exercises", searchSchema),
  },
  {
    name: "get_exercises", title: "Exercise details", proxy: true,
    description: "From the Free Exercise DB: full details for up to 20 exercises by id: primaryMuscles, secondaryMuscles, equipment, level, category, force, mechanic, step-by-step instructions and absolute imageUrls. Unknown ids are listed in notFound.",
    inputSchema: getSchema, handler: proxy("get_exercises", getSchema),
  },
  {
    name: "list_filters", title: "Exercise filters", proxy: true,
    description: "From the Free Exercise DB: the valid values of every search filter (muscle, equipment, level, category, force, mechanic), each with how many exercises have it. Call this before filtering instead of guessing values.",
    inputSchema: filtersSchema, handler: proxy("list_filters", filtersSchema),
  },
  {
    name: "find_substitutes", title: "Substitute exercises", proxy: true,
    description: "From the Free Exercise DB: exercises that work the same primary muscles as the given one but with different equipment, best matches first. Pass equipment to keep only what the person has.",
    inputSchema: substitutesSchema, handler: proxy("find_substitutes", substitutesSchema),
  },
];
