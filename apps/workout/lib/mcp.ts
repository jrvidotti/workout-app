// The app's MCP server: one person's plan, sessions and measurements, for Claude (claude.ai connector,
// Desktop, Code). Streamable HTTP in its stateless, JSON-only form: one JSON-RPC message (or a batch) in
// the body, the answer as the body, no SSE and no session. services/mcp.ts checks the token and runs
// everything as the token's owner. The protocol part follows treino-tech's apps/training/lib/mcp.ts.
import { MUSCLES } from "./muscles";
import { EXERCISE_DB_TOOLS } from "./exercise_db";
import { getOverview, listSessions, listMeasurements, listPlanChanges, upsertWorkout, setRotation, archiveWorkout, deleteSession, deleteMeasurement, logCardio, deleteCardio, getProfile, updateProfile } from "./plan_tools";

export const SERVER_NAME = "workout";
export const SERVER_VERSION = "0.1.0";
export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

/** Calls per minute per token; tests lower it. */
export const mcpLimits = { perMinute: 300 };

export const INSTRUCTIONS = [
  "This is one person's gym training plan, their sessions (with difficulty 1-5 and notes) and body measurements (weight, waist).",
  "Start with get_overview. To build or change workouts, pick exercises with this server's own search_exercises, get_exercises,",
  "list_filters and find_substitutes, which come from the Free Exercise DB (no other connector is needed), and copy the exact `id`",
  "into exercise_id and the imageUrls into images. Write name and tips in Brazilian Portuguese.",
  "Before any write (upsert_workout, set_rotation, archive_workout, delete_session, delete_measurement, log_cardio, delete_cardio, update_profile), show the person what will change and write only after they say yes",
  "in the conversation. Every write needs `reason`, in Portuguese: the app shows it to the person with the change.",
  "upsert_workout replaces the whole list of items of that workout code; send every exercise that stays.",
  "Copy each exercise's primaryMuscles and secondaryMuscles from the Free Exercise DB into primary_muscles and secondary_muscles:",
  "the app's Músculos page and muscle_balance in get_overview come from them.",
  "get_overview's profile (age, sex, height, fitness level, daily routine, training days per week, notes such as injuries or goal,",
  "BMI) is what the person typed about themselves (get_profile reads it alone); weigh it when you build or change workouts, and ask when",
  "something that matters is missing. When the person tells you their profile data, offer to save it with update_profile, which creates the",
  "profile when there is none and changes only the fields sent (null clears one).",
  "Each workout should have a short warm-up in upsert_workout's warmup: 3 to 6 movements (about 5 to 10 minutes in all) suited to",
  "the muscles that workout trains, done in one go before the exercises (light cardio, mobility and light activation sets). Pick them",
  "with search_exercises when you can (categories cardio or stretching) and copy the id and imageUrls; write name, amount and tips in",
  "Brazilian Portuguese. The warm-up does not count in muscle balance.",
  "Each plan item's person_note in get_overview is what the person wrote about that exercise in the app's exercise screen (a machine",
  "setting, a pain, a load to try); exercise_notes lists all of them, newest first, also for exercises no longer in the plan. Read them",
  "before you build or change a workout, weigh them, and say which ones you followed. Only the person writes or clears them, in the app.",
].join(" ");


const str = (description: string) => ({ type: "string", description });
const object = (properties: any, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const reasonProp = str("why this change, in Portuguese, shown to the person in the app");
const dateProp = (d: string) => ({ type: "string", format: "date", description: d });

const warmupSchema = object({
  name: str("movement name in Portuguese, e.g. Bicicleta leve"),
  amount: str("how much, e.g. 5 min or 2 × 15 (optional)"),
  tips: str("short tip in Portuguese (optional)"),
  exercise_id: str("Free Exercise DB id, exactly as it returned it (optional)"),
  images: { type: "array", maxItems: 3, items: { type: "string" }, description: "the exercise's imageUrls (optional)" },
}, ["name"]);

const itemSchema = object({
  item_key: str("keep the item_key get_overview returned for an exercise that stays (optional)"),
  exercise_id: str("Free Exercise DB id, exactly as it returned it"),
  name: str("exercise name in Portuguese"),
  tips: str("short execution tips in Portuguese"),
  images: { type: "array", items: { type: "string" }, maxItems: 6, description: "the Free Exercise DB imageUrls (https)" },
  primary_muscles: { type: "array", items: { type: "string", enum: MUSCLES }, maxItems: 8, description: "the Free Exercise DB primaryMuscles, exactly" },
  secondary_muscles: { type: "array", items: { type: "string", enum: MUSCLES }, maxItems: 8, description: "the Free Exercise DB secondaryMuscles, exactly" },
  kind: { type: "string", enum: ["strength", "time"], description: "strength (sets x reps) or time (minutes, e.g. treadmill)" },
  sets: { type: "integer", minimum: 1, maximum: 20 },
  reps: str("reps per set, e.g. 10 or 8-12"),
  load_kg: { type: "number", minimum: 0 },
  rest_sec: { type: "integer", minimum: 0, maximum: 900 },
  minutes: { type: "integer", minimum: 1, maximum: 240, description: "for kind time" },
  notes: str("notes in Portuguese"),
}, ["name"]);

type McpTool = { name: string; title: string; description: string; inputSchema: any; write?: boolean; proxy?: boolean; handler: (owner: string, args: any) => any };

export const MCP_TOOLS: McpTool[] = [
  {
    name: "get_overview", title: "Overview",
    description: "The active plan (workouts in rotation order with their exercises), archived codes, the next workout, a session under way, the last 10 finished sessions (id, difficulty, notes, sets done), the last 10 cardio logged outside the plan (recent_cardio), the last 12 weeks of measurements, the finished sessions and cardio per week of the last 4 weeks, the person's profile (age, sex, height, fitness level, daily routine, training days, notes, BMI) and the muscle balance of the plan (weighted sets and % per muscle, per workout and in total; primary 1, secondary 0.5 per set; time exercises left out), and the person's own notes on exercises (person_note on each plan item, and exercise_notes with all of them, newest first).",
    inputSchema: object({}), handler: (o) => getOverview(o),
  },
  {
    name: "list_sessions", title: "Sessions",
    description: "Sessions between two dates (default: the last 30 days), with every set planned and done, and the cardio logged in those days.",
    inputSchema: object({ from: dateProp("first day, YYYY-MM-DD"), to: dateProp("last day, YYYY-MM-DD") }), handler: listSessions,
  },
  {
    name: "list_measurements", title: "Measurements",
    description: "Weight (kg) and waist (cm) between two dates (default: the last year).",
    inputSchema: object({ from: dateProp("first day, YYYY-MM-DD"), to: dateProp("last day, YYYY-MM-DD") }), handler: listMeasurements,
  },
  {
    name: "list_plan_changes", title: "Plan changes",
    description: "The changes made to the plan through this server, newest first, with the reason and the workout before and after.",
    inputSchema: object({ limit: { type: "integer", minimum: 1, maximum: 100, description: "default 20" } }), handler: listPlanChanges,
  },
  {
    name: "upsert_workout", title: "Create or update a workout", write: true,
    description: "Creates the workout with this code, or replaces its title, order, notes and whole list of exercises. warmup is the warm-up done in one go before the exercises: leave it out to keep the current one, send [] to remove it. Only after the person agreed in the conversation.",
    inputSchema: object({
      code: str("short code, e.g. A"), title: str("title in Portuguese, e.g. Pernas e glúteos"),
      sequence: { type: "integer", minimum: 1, maximum: 99, description: "place in the rotation" },
      active: { type: "boolean" }, notes: str("notes in Portuguese"),
      warmup: { type: ["array", "null"], maxItems: 8, items: warmupSchema, description: "warm-up done in one go before the exercises; leave out to keep, [] to remove" },
      items: { type: "array", minItems: 1, maxItems: 20, items: itemSchema }, reason: reasonProp,
    }, ["code", "title", "items", "reason"]),
    handler: upsertWorkout,
  },
  {
    name: "set_rotation", title: "Set the rotation", write: true,
    description: "Sets which workouts are in the rotation and their order (A, B, C...). Workouts left out are archived.",
    inputSchema: object({ codes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 20 }, reason: reasonProp }, ["codes", "reason"]),
    handler: setRotation,
  },
  {
    name: "archive_workout", title: "Archive a workout", write: true,
    description: "Takes a workout out of the rotation; its history stays.",
    inputSchema: object({ code: str("workout code"), reason: reasonProp }, ["code", "reason"]),
    handler: archiveWorkout,
  },
  {
    name: "delete_session", title: "Remove a session from the history", write: true,
    description: "Removes a finished workout session (one logged by mistake or twice) from the history, with its sets; it cannot be undone. Use the session id from list_sessions or get_overview's recent_sessions. A session under way cannot be removed. Only after the person agreed in the conversation.",
    inputSchema: object({ session: str("session id"), reason: reasonProp }, ["session", "reason"]),
    handler: deleteSession,
  },
  {
    name: "delete_measurement", title: "Remove one day's measurements", write: true,
    description: "Removes the body measurements (weight, waist, note) logged on one day, and that day's photos if any, for example a wrong weight; it cannot be undone. Use the date from list_measurements or get_overview. Only after the person agreed in the conversation.",
    inputSchema: object({ date: dateProp("the day of the measurements, YYYY-MM-DD"), reason: reasonProp }, ["date", "reason"]),
    handler: deleteMeasurement,
  },
  {
    name: "log_cardio", title: "Log cardio", write: true,
    description: "Logs cardio done outside the plan (walk, run, bike, volleyball or other) on a day: minutes and, if the person said it, effort from 1 (very easy) to 5 (very hard) and a short note. It counts in the weekly frequency. date defaults to today and cannot be in the future. Only after the person agreed in the conversation.",
    inputSchema: object({
      date: dateProp("the day, YYYY-MM-DD; today if left out"),
      activity: { type: "string", enum: ["walk", "run", "bike", "volleyball", "other"], description: "walk, run, bike, volleyball or other (say which in note)" },
      minutes: { type: "integer", minimum: 1, maximum: 600, description: "duration in minutes" },
      effort: { type: "integer", minimum: 1, maximum: 5, description: "1 very easy to 5 very hard" },
      note: str("optional, in Portuguese"),
      reason: reasonProp,
    }, ["activity", "minutes", "reason"]),
    handler: logCardio,
  },
  {
    name: "delete_cardio", title: "Remove a cardio", write: true,
    description: "Removes one logged cardio (for example logged twice or by mistake); it cannot be undone. Use the id from get_overview's recent_cardio or list_sessions' cardio. Only after the person agreed in the conversation.",
    inputSchema: object({ id: str("cardio id"), reason: reasonProp }, ["id", "reason"]),
    handler: deleteCardio,
  },
  {
    name: "get_profile", title: "Profile",
    description: "The person's profile as they or you saved it: birth date and age, sex, height, fitness level, daily routine, training days per week, notes (injuries, limits, goal) and the BMI from the newest weight. A field not filled in comes back null.",
    inputSchema: object({}), handler: (o) => getProfile(o),
  },
  {
    name: "update_profile", title: "Create or update the profile", write: true,
    description: "Saves what the person told you about themselves, creating the profile when there is none. Send only the fields that change; a field left out stays as it is, and null or \"\" clears it. Returns the whole profile. Only after the person agreed in the conversation.",
    inputSchema: object({
      birth_date: { ...dateProp("YYYY-MM-DD, 10 to 110 years ago"), type: ["string", "null"] },
      sex: { type: ["string", "null"], enum: ["male", "female", "", null] },
      height_cm: { type: ["number", "null"], minimum: 100, maximum: 250, description: "height in centimeters" },
      fitness_level: { type: ["string", "null"], enum: ["sedentary", "beginner", "intermediate", "advanced", "", null], description: "current conditioning" },
      daily_routine: { type: ["string", "null"], enum: ["seated", "on_feet", "physical", "", null], description: "seated most of the day, on feet or walking a good part of it, or heavy physical work" },
      training_days: { type: ["integer", "null"], minimum: 1, maximum: 7, description: "days of training per week the person aims for" },
      notes: { type: ["string", "null"], maxLength: 1000, description: "injuries, limits, goal, in Portuguese" },
      reason: reasonProp,
    }, ["reason"]),
    handler: updateProfile,
  },
  ...EXERCISE_DB_TOOLS,
];

// ---------------------------------------------------------------- JSON-RPC

const PARSE_ERROR = -32700, INVALID_REQUEST = -32600, METHOD_NOT_FOUND = -32601, INVALID_PARAMS = -32602, INTERNAL_ERROR = -32603;

const result = (id: any, value: any) => ({ jsonrpc: "2.0", id, result: value });
const error = (id: any, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

function callTool(params: any, owner: string) {
  const tool = MCP_TOOLS.find((t) => t.name === params?.name);
  if (!tool) return null;
  const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
  try {
    const out = tool.handler(owner, args);
    return { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out };
  } catch (e: any) {
    // A refusal is for the model to correct; anything else stays in the server log, the caller gets no internals.
    if (!e?.toolError) ddcore.log.error("mcp tool failed", { tool: tool.name, error: String(e?.message || e) });
    const message = e?.toolError ? e.message : "the tool failed with an internal error; try again or use another tool.";
    return { content: [{ type: "text", text: message }], isError: true };
  }
}

/** One JSON-RPC message: the answer, or null for a notification (no id). */
function dispatch(msg: any, owner: string): any {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return error(msg?.id ?? null, INVALID_REQUEST, "not a JSON-RPC 2.0 request");
  }
  const isNotification = !("id" in msg) || msg.id === null || msg.id === undefined;
  if (isNotification) return null; // notifications/initialized, notifications/cancelled: nothing to do
  const { id, method, params } = msg;
  switch (method) {
    case "initialize": {
      const asked = params?.protocolVersion;
      return result(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, title: "Workout — meu plano de treino", version: SERVER_VERSION },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return result(id, {});
    case "tools/list":
      return result(id, {
        tools: MCP_TOOLS.map((t) => ({
          name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema,
          annotations: { title: t.title, readOnlyHint: !t.write, destructiveHint: false, idempotentHint: !t.write, openWorldHint: !!t.proxy },
        })),
      });
    case "tools/call": {
      if (typeof params?.name !== "string") return error(id, INVALID_PARAMS, "tools/call needs params.name");
      const out = callTool(params, owner);
      return out ? result(id, out) : error(id, INVALID_PARAMS, `unknown tool ${params.name}`);
    }
    case "resources/list":
      return result(id, { resources: [] });
    case "prompts/list":
      return result(id, { prompts: [] });
    default:
      return error(id, METHOD_NOT_FOUND, `method not found: ${method}`);
  }
}

/** The body of a POST: a JSON-RPC message or a batch. Answers the response body ("" when there is nothing to answer). */
export function handleMcp(body: string, owner: string): string {
  let msg: any;
  try { msg = JSON.parse(body); } catch (e) { return JSON.stringify(error(null, PARSE_ERROR, "invalid JSON")); }
  const safe = (m: any) => {
    try { return dispatch(m, owner); } catch (e: any) {
      ddcore.log.error("mcp request failed", { method: String(m?.method ?? ""), error: String(e?.message || e) });
      return error(m?.id ?? null, INTERNAL_ERROR, "internal error");
    }
  };
  if (Array.isArray(msg)) {
    if (!msg.length) return JSON.stringify(error(null, INVALID_REQUEST, "empty batch"));
    const out = msg.map(safe).filter((r) => r !== null);
    return out.length ? JSON.stringify(out) : "";
  }
  const out = safe(msg);
  return out === null ? "" : JSON.stringify(out);
}
