// What Claude can read and change through the MCP, for one person (`owner`). Writes need a reason
// and leave a Plan Change the app shows until it is seen. Runs under ddcore.runAs(owner).
import { MUSCLES, muscleBalance } from "./muscles";
import { exerciseNotes, noteKey } from "./notes";
import { profileDTO, writeProfile, profileLines, profileFieldNames, PROFILE_CHOICES } from "./profile";
import { planSnapshot, workoutDTO, sessionDTO } from "./snapshot";
import { nextWorkout } from "./rotation";
import { mondayOf } from "./dates";
import { cardioDTO, cardioLine, cardioList, insertCardio } from "./cardio";
import { CARDIO_ACTIVITIES } from "../doctypes/cardio_session/cardio_session.controller";

const SYSTEM = { ignorePermissions: true } as any;

/** A refusal the model should read and correct; anything else is a bug. */
export const fail = (message: string): never => { throw Object.assign(new Error(message), { toolError: true }); };

const EXERCISE_ID = /^[A-Za-z0-9_\-]{1,80}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[A-Za-z0-9_\-]{1,20}$/;

function text(v: any, what: string, max: number, required = false): string | null {
  if (v === undefined || v === null || v === "") {
    if (required) fail(`${what} is required.`);
    return null;
  }
  if (typeof v !== "string") fail(`${what} must be text.`);
  const s = v.trim();
  if (s.length > max) fail(`${what} is longer than ${max} characters.`);
  if (required && !s) fail(`${what} is required.`);
  return s || null;
}

function num(v: any, what: string, min: number, max: number, int = false): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) {
    fail(`${what} must be ${int ? "a whole number" : "a number"} from ${min} to ${max}.`);
  }
  return n;
}

function reasonOf(args: any): string {
  return text(args.reason, "reason (why this change, in Portuguese, for the person to read)", 500, true) as string;
}

function dateArg(v: any, what: string, fallback: string): string {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v !== "string" || !DATE.test(v)) fail(`${what} must be a date YYYY-MM-DD.`);
  return v;
}

function cleanItem(raw: any, i: number) {
  const at = `items[${i}]`;
  if (!raw || typeof raw !== "object") fail(`${at} must be an object.`);
  const kind = raw.kind === undefined || raw.kind === null ? "strength" : raw.kind;
  if (kind !== "strength" && kind !== "time") fail(`${at}.kind must be strength or time.`);
  const exercise_id = text(raw.exercise_id, `${at}.exercise_id`, 80);
  if (exercise_id && !EXERCISE_ID.test(exercise_id)) fail(`${at}.exercise_id must be the exact id the Free Exercise DB returned.`);
  let images: string[] = [];
  if (raw.images !== undefined && raw.images !== null) {
    if (!Array.isArray(raw.images) || raw.images.length > 6) fail(`${at}.images must be a list of at most 6 addresses.`);
    images = raw.images.map((u: any) => {
      if (typeof u !== "string" || !/^https:\/\/[^\s"'<>]+$/.test(u) || u.length > 500) fail(`${at}.images must hold https addresses.`);
      return u;
    });
  }
  const muscles = (v: any, what: string): string[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v) || v.length > 8 || v.some((m: any) => !MUSCLES.includes(m))) {
      fail(`${at}.${what} must list the Free Exercise DB muscle names exactly (${MUSCLES.join(", ")}).`);
    }
    return Array.from(new Set(v as string[]));
  };
  const item = {
    item_key: text(raw.item_key, `${at}.item_key`, 40),
    exercise_id, images, kind,
    primary_muscles: muscles(raw.primary_muscles, "primary_muscles"),
    secondary_muscles: muscles(raw.secondary_muscles, "secondary_muscles"),
    name: text(raw.name, `${at}.name`, 140, true),
    tips: text(raw.tips, `${at}.tips`, 1500),
    sets: num(raw.sets, `${at}.sets`, 1, 20, true),
    reps: raw.reps === undefined || raw.reps === null ? null : text(String(raw.reps), `${at}.reps`, 20),
    load_kg: num(raw.load_kg, `${at}.load_kg`, 0, 1000),
    rest_sec: num(raw.rest_sec, `${at}.rest_sec`, 0, 900, true),
    minutes: num(raw.minutes, `${at}.minutes`, 1, 240, true),
    notes: text(raw.notes, `${at}.notes`, 500),
  };
  if (kind === "strength" && !item.sets) fail(`${at}: a strength exercise needs sets.`);
  if (kind === "time" && !item.minutes) fail(`${at}: a timed exercise needs minutes.`);
  if (item.rest_sec === null) item.rest_sec = kind === "time" ? 0 : 90;
  return item;
}

function cleanWarmup(raw: any, i: number) {
  const at = `warmup[${i}]`;
  if (!raw || typeof raw !== "object") fail(`${at} must be an object.`);
  const exercise_id = text(raw.exercise_id, `${at}.exercise_id`, 80);
  if (exercise_id && !EXERCISE_ID.test(exercise_id)) fail(`${at}.exercise_id must be the exact id the Free Exercise DB returned.`);
  let images: string[] = [];
  if (raw.images !== undefined && raw.images !== null) {
    if (!Array.isArray(raw.images) || raw.images.length > 3) fail(`${at}.images must be a list of at most 3 addresses.`);
    images = raw.images.map((u: any) => {
      if (typeof u !== "string" || !/^https:\/\/[^\s"'<>]+$/.test(u) || u.length > 500) fail(`${at}.images must hold https addresses.`);
      return u;
    });
  }
  return {
    name: text(raw.name, `${at}.name`, 140, true),
    amount: raw.amount === undefined || raw.amount === null ? null : text(String(raw.amount), `${at}.amount`, 40),
    tips: text(raw.tips, `${at}.tips`, 500),
    exercise_id, images,
  };
}

function findByCode(owner: string, code: string): any | null {
  const rows = ddcore.db.getAll("Workout", { fields: ["id"], filters: [["user", "=", owner], ["code", "=", code]], limit: 1 } as any) as any[];
  return rows.length ? ddcore.getDoc("Workout", rows[0].id, SYSTEM) : null;
}

function record(owner: string, workout: string | null, summary: string, reason: string, before: any, after: any) {
  ddcore.newDoc("Plan Change", { user: owner, workout, summary: summary.slice(0, 140), reason, before, after } as any).insert(SYSTEM);
}

function rotationState(owner: string) {
  return (ddcore.db.getAll("Workout", { fields: ["code", "sequence", "active"], filters: [["user", "=", owner]], orderBy: "sequence asc, code asc" } as any) as any[])
    .map((w) => ({ code: w.code, sequence: w.sequence, active: !!w.active }));
}

// ---------------------------------------------------------------- reads

export function getOverview(owner: string) {
  const plan = planSnapshot(owner);
  const notes = exerciseNotes(owner);
  const noteOf = new Map(notes.map((n) => [n.exercise_key, n.note]));
  for (const w of plan.workouts) for (const i of w.items as any[]) i.person_note = noteOf.get(noteKey(i.exercise_id, i.name)) ?? null;
  const next = nextWorkout(owner);
  const open = ddcore.db.getAll("Workout Session", { fields: ["id"], filters: [["user", "=", owner], ["status", "=", "In Progress"]], limit: 1 } as any) as any[];
  const recent = (ddcore.db.getAll("Workout Session", {
    fields: ["id"], filters: [["user", "=", owner], ["status", "=", "Done"]], orderBy: "started_at desc", limit: 10,
  } as any) as any[]).map((r) => summary(ddcore.getDoc("Workout Session", r.id, SYSTEM)));
  const measurements = ddcore.db.getAll("Body Measurement", {
    fields: ["date", "weight_kg", "waist_cm"], filters: [["user", "=", owner], ["date", ">=", ddcore.utils.addDays(ddcore.utils.nowdate(), -84)]], orderBy: "date asc",
  } as any);
  return {
    today: ddcore.utils.nowdate(),
    plan,
    archived: rotationState(owner).filter((w) => !w.active).map((w) => w.code),
    next_workout: next ? plan.workouts.find((w) => w.id === next)?.code ?? null : null,
    open_session: open.length ? sessionDTO(ddcore.getDoc("Workout Session", open[0].id, SYSTEM)) : null,
    recent_sessions: recent,
    measurements,
    recent_cardio: cardioList(owner, undefined, undefined, 10),
    weekly_frequency: weeklyFrequency(owner, 4),
    profile: profileDTO(owner),
    muscle_balance: muscleBalance(plan.workouts),
    exercise_notes: notes,
  };
}

/** Finished sessions and cardio per week (Monday to Sunday) for the last `weeks` weeks, this week last. */
export function weeklyFrequency(owner: string, weeks: number) {
  const thisMonday = mondayOf(ddcore.utils.nowdate());
  const mondays = Array.from({ length: weeks }, (_, i) => ddcore.utils.addDays(thisMonday, -7 * (weeks - 1 - i)));
  const rows = ddcore.db.getAll("Workout Session", {
    fields: ["date"], filters: [["user", "=", owner], ["status", "=", "Done"], ["date", ">=", mondays[0]]],
  } as any) as any[];
  const cardio = ddcore.db.getAll("Cardio Session", {
    fields: ["date"], filters: [["user", "=", owner], ["date", ">=", mondays[0]]],
  } as any) as any[];
  const inWeek = (list: any[], week: string) => list.filter((r) => mondayOf(String(r.date).slice(0, 10)) === week).length;
  return mondays.map((week) => ({ week, sessions: inWeek(rows, week), cardio: inWeek(cardio, week) }));
}

function summary(s: any) {
  const sets = s.sets || [];
  return {
    id: s.id, date: s.date, workout_code: s.workout_code, workout_title: s.workout_title, status: s.status,
    duration_min: s.duration_sec ? Math.round(s.duration_sec / 60) : null, difficulty: s.difficulty ?? null, note: s.note || null,
    sets_done: sets.filter((r: any) => r.done).length, sets_planned: sets.length, warmup_done: !!s.warmup_done_at,
  };
}

export function listSessions(owner: string, args: any) {
  const to = dateArg(args.to, "to", ddcore.utils.nowdate());
  const from = dateArg(args.from, "from", ddcore.utils.addDays(to, -30));
  const rows = ddcore.db.getAll("Workout Session", {
    fields: ["id"], filters: [["user", "=", owner], ["date", ">=", from], ["date", "<=", to]], orderBy: "started_at asc", limit: 200,
  } as any) as any[];
  return { from, to, sessions: rows.map((r) => sessionDTO(ddcore.getDoc("Workout Session", r.id, SYSTEM))), cardio: cardioList(owner, from, to).reverse() };
}

export function listMeasurements(owner: string, args: any) {
  const to = dateArg(args.to, "to", ddcore.utils.nowdate());
  const from = dateArg(args.from, "from", ddcore.utils.addDays(to, -365));
  return {
    from, to,
    measurements: ddcore.db.getAll("Body Measurement", {
      fields: ["date", "weight_kg", "waist_cm", "note"], filters: [["user", "=", owner], ["date", ">=", from], ["date", "<=", to]], orderBy: "date asc",
    } as any),
  };
}

export function deleteMeasurement(owner: string, args: any) {
  const reason = reasonOf(args);
  const date = dateArg(args.date, "date", "");
  if (!date) fail("date is required (YYYY-MM-DD, from list_measurements).");
  const rows = ddcore.db.getAll("Body Measurement", {
    fields: ["id", "date", "weight_kg", "waist_cm", "note"], filters: [["user", "=", owner], ["date", "=", date]], limit: 1,
  } as any) as any[];
  if (!rows.length) fail(`no measurements on ${date}.`);
  const m = rows[0];
  ddcore.deleteDoc("Body Measurement", m.id, SYSTEM);
  const day = date.split("-").reverse().join("/");
  record(owner, null, `Medidas de ${day} removidas`, reason,
    { date, weight_kg: m.weight_kg ?? null, waist_cm: m.waist_cm ?? null, note: m.note || null }, null);
  return { deleted: date };
}

export function logCardio(owner: string, args: any) {
  const reason = reasonOf(args);
  const date = dateArg(args.date, "date", ddcore.utils.nowdate());
  if (date > ddcore.utils.nowdate()) fail("date cannot be in the future.");
  if (!CARDIO_ACTIVITIES.includes(args.activity)) fail(`activity must be one of: ${CARDIO_ACTIVITIES.join(", ")}.`);
  const minutes = num(args.minutes, "minutes", 1, 600, true);
  if (minutes === null) fail("minutes is required.");
  const effort = num(args.effort, "effort", 1, 5, true);
  const note = text(args.note, "note", 500, false);
  const c = insertCardio(owner, { date, activity: args.activity, minutes, effort, note });
  record(owner, null, `Cardio registrado: ${cardioLine(c)} (${date.split("-").reverse().join("/")})`, reason, null, c);
  return { cardio: c };
}

export function deleteCardio(owner: string, args: any) {
  const reason = reasonOf(args);
  const id = text(args.id, "id (from recent_cardio or list_sessions)", 40, true) as string;
  const rows = ddcore.db.getAll("Cardio Session", { fields: ["id"], filters: [["user", "=", owner], ["id", "=", id]], limit: 1 } as any) as any[];
  if (!rows.length) fail(`unknown cardio: ${id}.`);
  const c = cardioDTO(ddcore.getDoc("Cardio Session", id, SYSTEM));
  ddcore.deleteDoc("Cardio Session", id, SYSTEM);
  record(owner, null, `Cardio removido: ${cardioLine(c)} (${c.date.split("-").reverse().join("/")})`, reason, c, null);
  return { deleted: id };
}

export function listPlanChanges(owner: string, args: any) {
  const limit = num(args.limit, "limit", 1, 100, true) ?? 20;
  return {
    changes: ddcore.db.getAll("Plan Change", {
      fields: ["at", "summary", "reason", "before", "after", "seen"], filters: [["user", "=", owner]], orderBy: "at desc, creation desc", limit,
    } as any),
  };
}

// ---------------------------------------------------------------- writes

export function upsertWorkout(owner: string, args: any) {
  const reason = reasonOf(args);
  const code = text(args.code, "code", 20, true) as string;
  if (!CODE.test(code)) fail("code must be letters, digits, - or _ (for example A, B, C).");
  const title = text(args.title, "title", 140, true) as string;
  const sequence = num(args.sequence, "sequence", 1, 99, true);
  if (!Array.isArray(args.items) || !args.items.length || args.items.length > 20) fail("items must list 1 to 20 exercises.");
  const items = args.items.map(cleanItem);
  let warmup: any[] | undefined;
  if (typeof args.warmup === "string") {
    // A client that loaded the tool list before warmup existed sends it as JSON text.
    try { args.warmup = JSON.parse(args.warmup); } catch { fail("warmup must list at most 8 movements (or [] for none)."); }
  }
  if (args.warmup !== undefined) {
    if (args.warmup !== null && (!Array.isArray(args.warmup) || args.warmup.length > 8)) fail("warmup must list at most 8 movements (or [] for none).");
    warmup = (args.warmup || []).map(cleanWarmup);
  }
  const existing = findByCode(owner, code);
  const before = existing ? workoutDTO(existing) : null;

  // Keep the item_key of an exercise that stays, so sessions under way still match their sets.
  const old = existing ? [...(existing.items || [])] : [];
  const used = new Set<string>();
  for (const it of items) {
    let match = it.item_key ? old.find((o: any) => o.item_key === it.item_key && !used.has(o.item_key)) : null;
    if (!match) match = old.find((o: any) => !used.has(o.item_key) && (it.exercise_id ? o.exercise_id === it.exercise_id : o.name === it.name));
    it.item_key = match ? match.item_key : null;
    if (match) used.add(match.item_key);
  }

  const doc: any = existing || ddcore.newDoc("Workout", { user: owner, code } as any);
  doc.title = title;
  if (sequence !== null) doc.sequence = sequence;
  else if (!existing) doc.sequence = rotationState(owner).reduce((m, w) => Math.max(m, w.sequence || 0), 0) + 1;
  if (args.active !== undefined && args.active !== null) doc.active = args.active ? 1 : 0;
  else if (!existing) doc.active = 1;
  if (args.notes !== undefined) doc.notes = text(args.notes, "notes", 1000);
  doc.items = items;
  if (warmup !== undefined) doc.warmup = warmup;
  else if (!existing) doc.warmup = [];
  if (existing) doc.save(SYSTEM); else doc.insert(SYSTEM);
  const after = workoutDTO(ddcore.getDoc("Workout", doc.id, SYSTEM));
  record(owner, doc.id, `${existing ? "Treino atualizado" : "Treino criado"}: ${code} (${title})`, reason, before, after);
  return { workout: after };
}

export function setRotation(owner: string, args: any) {
  const reason = reasonOf(args);
  if (!Array.isArray(args.codes) || !args.codes.length || args.codes.length > 20) fail("codes must list 1 to 20 workout codes, in order.");
  const all = ddcore.db.getAll("Workout", { fields: ["id", "code"], filters: [["user", "=", owner]] } as any) as any[];
  const byCode = new Map(all.map((w) => [w.code, w.id]));
  const missing = args.codes.filter((c: any) => !byCode.has(c));
  if (missing.length) fail(`unknown workout code: ${missing.join(", ")}. Create it with upsert_workout first.`);
  if (new Set(args.codes).size !== args.codes.length) fail("codes must not repeat.");
  const before = rotationState(owner);
  args.codes.forEach((c: string, i: number) => {
    ddcore.db.setValue("Workout", byCode.get(c) as string, "sequence", i + 1);
    ddcore.db.setValue("Workout", byCode.get(c) as string, "active", 1);
  });
  for (const w of all) if (!args.codes.includes(w.code)) ddcore.db.setValue("Workout", w.id, "active", 0);
  const after = rotationState(owner);
  record(owner, null, `Nova ordem dos treinos: ${args.codes.join(", ")}`, reason, before, after);
  return { rotation: after.filter((w) => w.active) };
}

export function archiveWorkout(owner: string, args: any) {
  const reason = reasonOf(args);
  const code = text(args.code, "code", 20, true) as string;
  const w = findByCode(owner, code);
  if (!w) fail(`unknown workout code: ${code}.`);
  const before = workoutDTO(w);
  ddcore.db.setValue("Workout", w.id, "active", 0);
  record(owner, w.id, `Treino arquivado: ${code} (${w.title})`, reason, before, { ...before, active: false });
  return { archived: code };
}

/** Removes one finished (or abandoned) session of the owner, with its sets, recorded with the reason. */
export function deleteSession(owner: string, args: any) {
  const reason = reasonOf(args);
  const id = text(args.session, "session (the id from list_sessions or recent_sessions)", 40, true) as string;
  const rows = ddcore.db.getAll("Workout Session", { fields: ["id"], filters: [["user", "=", owner], ["id", "=", id]], limit: 1 } as any) as any[];
  if (!rows.length) fail(`unknown session: ${id}.`);
  const s = ddcore.getDoc("Workout Session", id, SYSTEM) as any;
  if (s.status === "In Progress") fail("this session is under way; the person finishes or discards it in the app.");
  const before = summary(s);
  ddcore.deleteDoc("Workout Session", id, SYSTEM);
  record(owner, null, `Treino ${s.workout_code || ""} removido do histórico (${s.date || ""})`, reason, before, null);
  return { deleted: id };
}

// ---------------------------------------------------------------- profile

export function getProfile(owner: string) {
  return { profile: profileDTO(owner) };
}

const PROFILE_KEYS = ["birth_date", "sex", "height_cm", "fitness_level", "daily_routine", "training_days", "notes"];

/** Creates or changes the person's profile: only the fields sent; null or "" clears one. */
export function updateProfile(owner: string, args: any) {
  const reason = reasonOf(args);
  const given = (k: string) => args[k] !== undefined;
  const blank = (v: any) => v === null || v === "";
  const clean: Record<string, any> = {};
  for (const f of ["sex", "fitness_level", "daily_routine"]) {
    if (!given(f)) continue;
    if (blank(args[f])) clean[f] = null;
    else if (!PROFILE_CHOICES[f].includes(args[f])) fail(`${f} must be one of: ${PROFILE_CHOICES[f].join(", ")} (or null to clear it).`);
    else clean[f] = args[f];
  }
  if (given("birth_date")) {
    const d = dateArg(args.birth_date, "birth_date", "") || null;
    const today = ddcore.utils.nowdate();
    if (d && (d > ddcore.utils.addDays(today, -365 * 10) || d < ddcore.utils.addDays(today, -365 * 110))) {
      fail("birth_date must be between 10 and 110 years ago.");
    }
    clean.birth_date = d;
  }
  if (given("height_cm")) {
    const h = num(args.height_cm, "height_cm", 100, 250);
    clean.height_cm = h === null ? null : Math.round(h * 10) / 10;
  }
  if (given("training_days")) clean.training_days = num(args.training_days, "training_days", 1, 7, true);
  if (given("notes")) clean.notes = text(args.notes, "notes", 1000);
  if (!Object.keys(clean).length) fail(`send at least one profile field to change: ${PROFILE_KEYS.join(", ")}.`);
  const now = profileDTO(owner) as any;
  const before: Record<string, any> = {};
  for (const k of Object.keys(clean)) before[k] = now[k] ?? null;
  writeProfile(owner, clean);
  record(owner, null, `Perfil atualizado: ${profileFieldNames(clean).join(", ")}`, reason, before, { ...clean, lines: profileLines(clean) });
  return { profile: profileDTO(owner) };
}
