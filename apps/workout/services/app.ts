// The phone app's API (apps/workout/client/app). Trainees sign in with Google as Website Users and
// reach these `portal: true` POST methods; every read and write uses ignorePermissions and is scoped
// to the session user, who is never taken from the arguments.
import { _ } from "@ddcore/sdk";
import { traineeMethod, loadOwned } from "../lib/owned";
import { nextWorkout } from "../lib/rotation";
import { planSnapshot, sessionDTO } from "../lib/snapshot";
import { parseInstant, siteStamp, siteDate, mondayOf } from "../lib/dates";
import { profileDTO, writeProfile, PROFILE_CHOICES } from "../lib/profile";
import { muscleBalance } from "../lib/muscles";
import { weeklyFrequency } from "../lib/plan_tools";
import { cardioList, insertCardio } from "../lib/cardio";
import { exerciseNotes, writeNote } from "../lib/notes";

const SYSTEM = { ignorePermissions: true } as any;
const H = 3600 * 1000;
const me = () => ddcore.session.user;

function openSession(user: string): any | null {
  const rows = ddcore.db.getAll("Workout Session", {
    fields: ["id"], filters: [["user", "=", user], ["status", "=", "In Progress"]], orderBy: "started_at desc", limit: 1,
  } as any) as any[];
  return rows.length ? ddcore.getDoc("Workout Session", rows[0].id, SYSTEM) : null;
}

/** The caller's session named by `session` (its id) or, for one born offline on the phone, by `client_id`. */
function sessionRef(args: any): any {
  if (args.session) return loadOwned("Workout Session", args.session);
  const clientId = String(args.client_id || "").trim();
  const rows = clientId ? ddcore.db.getAll("Workout Session", {
    fields: ["id"], filters: [["user", "=", me()], ["client_id", "=", clientId]], limit: 1,
  } as any) as any[] : [];
  if (!rows.length) ddcore.throw(_("{0} not found", [_("Workout Session")]), { type: "DoesNotExistError" });
  return ddcore.getDoc("Workout Session", rows[0].id, SYSTEM);
}

function measurements(user: string, from?: string, to?: string) {
  const filters: any[] = [["user", "=", user]];
  if (from) filters.push(["date", ">=", from]);
  if (to) filters.push(["date", "<=", to]);
  return (ddcore.db.getAll("Body Measurement", {
    fields: ["date", "weight_kg", "waist_cm", "note", "front_photo", "side_photo"], filters, orderBy: "date asc",
  } as any) as any[]).map(measurementDTO);
}

/** A day's measurements for the phone. Photos say only whether they exist; measurementPhoto serves them. */
function measurementDTO(m: any) {
  return {
    date: String(m.date).slice(0, 10), weight_kg: m.weight_kg ?? null, waist_cm: m.waist_cm ?? null, note: m.note || null,
    front_photo: !!m.front_photo, side_photo: !!m.side_photo,
  };
}

const PHOTO_FIELDS: Record<string, string> = { front: "front_photo", side: "side_photo" };
const PHOTO_TYPES: Record<string, { ext: string; magic: string }> = {
  "image/jpeg": { ext: "jpg", magic: "/9j/" },
  "image/png": { ext: "png", magic: "iVBORw0KGgo" },
  "image/webp": { ext: "webp", magic: "UklGR" },
};
// The phone shrinks a photo to about 1600 px before sending, a few hundred KB; this is the ceiling.
const PHOTO_MAX_BYTES = 3 * 1024 * 1024;

function photoField(kind: any): string {
  const field = PHOTO_FIELDS[String(kind || "")];
  if (!field) ddcore.throw(_("The photo must be front or side"), { title: _("Body Measurement") });
  return field;
}

/** The caller's measurements on `date`, or an error: a photo goes with a day that has measurements. */
function ownMeasurement(date: any): any {
  const day = String(date || "").slice(0, 10);
  const found = day ? ddcore.db.getAll("Body Measurement", {
    fields: ["id"], filters: [["user", "=", me()], ["date", "=", day]], limit: 1,
  } as any) as any[] : [];
  if (!found.length) ddcore.throw(_("Save the weight or the waist of this day before the photo"), { type: "DoesNotExistError" });
  return ddcore.getDoc("Body Measurement", found[0].id, SYSTEM);
}

/** Deletes the File row (and so the bytes) a photo field names, if it is attached to this measurement. */
function dropPhoto(doc: any, field: string) {
  const url = doc[field];
  if (!url) return;
  const rows = ddcore.db.getAll("File", {
    fields: ["id"], filters: [["file_url", "=", url], ["attached_to_doctype", "=", "Body Measurement"], ["attached_to_id", "=", doc.id]], limit: 1,
  } as any) as any[];
  if (rows.length) ddcore.deleteDoc("File", rows[0].id, SYSTEM);
}

/** The key that ties one exercise across workouts: its Free Exercise DB id, else its name. */
const exerciseKey = (r: { exercise_id?: string | null; name?: string | null }) =>
  r.exercise_id || "name:" + String(r.name || "").trim().toLowerCase();

/**
 * For each exercise, the loads of its newest finished session that recorded one, by set number
 * (index 0 is set 1). Only sets marked done count; a set without a load is null.
 */
function lastLoads(user: string): Record<string, (number | null)[]> {
  const out: Record<string, (number | null)[]> = {};
  const rows = ddcore.db.getAll("Workout Session", {
    fields: ["id"], filters: [["user", "=", user], ["status", "=", "Done"]], orderBy: "started_at desc, finished_at desc", limit: 40,
  } as any) as any[];
  for (const row of rows) {
    const found: Record<string, (number | null)[]> = {};
    for (const r of ddcore.getDoc("Workout Session", row.id, SYSTEM).sets || []) {
      if ((r.kind || "strength") === "time") continue;
      const key = exerciseKey(r);
      if (key in out) continue;
      const loads = found[key] || (found[key] = []);
      while (loads.length < r.set_no) loads.push(null);
      if (r.done && r.load_kg_done != null) loads[r.set_no - 1] = Number(r.load_kg_done);
    }
    for (const key of Object.keys(found)) if (found[key].some((l) => l != null)) out[key] = found[key];
  }
  return out;
}

export const overview = traineeMethod(() => {
  const user = me();
  const today = ddcore.utils.nowdate();
  const monday = mondayOf(today);
  const week = (ddcore.db.getAll("Workout Session", {
    fields: ["date", "workout_code"], filters: [["user", "=", user], ["status", "=", "Done"], ["date", ">=", monday]],
    orderBy: "date asc",
  } as any) as any[]).map((s) => ({ date: s.date, code: s.workout_code }));
  const changes = (ddcore.db.getAll("Plan Change", {
    fields: ["id", "at", "summary", "reason"], filters: [["user", "=", user], ["seen", "=", 0]], orderBy: "at desc", limit: 10,
  } as any) as any[]);
  const open = openSession(user);
  const u = ddcore.db.getAll("User", { fields: ["full_name", "email"], filters: [["id", "=", user]], limit: 1 } as any)[0] as any;
  const plan = planSnapshot(user);
  return {
    me: { name: u?.full_name || user, email: u?.email || user },
    plan,
    next: nextWorkout(user),
    open: open ? sessionDTO(open) : null,
    week,
    measurements: measurements(user, ddcore.utils.addDays(today, -84)),
    changes,
    last_loads: lastLoads(user),
    profile: profileDTO(user),
    muscles: muscleBalance(plan.workouts),
    cardio_week: cardioList(user, monday).reverse(),
    exercise_notes: exerciseNotes(user),
  };
});

export const startSession = traineeMethod((args: any) => {
  const user = me();
  const clientId = String(args.client_id || "").trim();
  if (!clientId) ddcore.throw(_("client_id is required"));
  const same = ddcore.db.getAll("Workout Session", {
    fields: ["id"], filters: [["user", "=", user], ["client_id", "=", clientId]], limit: 1,
  } as any) as any[];
  if (same.length) return sessionDTO(ddcore.getDoc("Workout Session", same[0].id, SYSTEM));
  const w = loadOwned("Workout", args.workout);
  const open = openSession(user);
  if (open) {
    ddcore.throw(_("Another workout is under way"), { extra: { code: "session_open", session: open.id } });
  }
  const now = Date.now();
  let started = now;
  if (args.started_at) {
    started = parseInstant(args.started_at, "started_at");
    if (started < now - 24 * H) ddcore.throw(_("The start time must be within the last 24 hours"));
    // A phone whose clock runs ahead started now: refusing it would lose the whole offline session.
    if (started > now) started = now;
  }
  const sets: any[] = [];
  for (const i of w.items || []) {
    const base = { item_key: i.item_key, exercise_id: i.exercise_id, name: i.name, kind: i.kind || "strength" };
    if ((i.kind || "strength") === "time") {
      sets.push({ ...base, set_no: 1, planned_reps: null, planned_load_kg: null });
    } else {
      for (let n = 1; n <= (i.sets || 0); n++) sets.push({ ...base, set_no: n, planned_reps: i.reps, planned_load_kg: i.load_kg });
    }
  }
  const s = ddcore.newDoc("Workout Session", {
    user, workout: w.id, workout_code: w.code, workout_title: w.title, client_id: clientId,
    started_at: siteStamp(started), date: siteDate(started), status: "In Progress", sets,
  } as any).insert(SYSTEM);
  return sessionDTO(ddcore.getDoc("Workout Session", s.id, SYSTEM));
});

export const saveSession = traineeMethod((args: any) => {
  const s = sessionRef(args);
  if (s.status !== "In Progress") ddcore.throw(_("This workout is already closed"), { extra: { code: "session_closed" } });
  const byKey = new Map<string, any>();
  for (const r of s.sets || []) byKey.set(r.item_key + "#" + r.set_no, r);
  for (const inc of Array.isArray(args.sets) ? args.sets : []) {
    const row = byKey.get(String(inc.item_key) + "#" + Number(inc.set_no));
    if (!row) continue;
    for (const f of ["reps_done", "load_kg_done", "minutes_done"]) {
      if (inc[f] !== undefined) row[f] = inc[f] === null || inc[f] === "" ? null : Number(inc[f]);
    }
    row.done = inc.done ? 1 : 0;
    if (row.done) row.done_at = inc.done_at ? siteStamp(parseInstant(inc.done_at, "done_at")) : (row.done_at || ddcore.utils.now());
    else row.done_at = null;
  }
  if (args.warmup_done_at !== undefined) {
    s.warmup_done_at = args.warmup_done_at ? siteStamp(parseInstant(args.warmup_done_at, "warmup_done_at")) : null;
  }
  s.save(SYSTEM);
  return sessionDTO(ddcore.getDoc("Workout Session", s.id, SYSTEM));
});

export const finishSession = traineeMethod((args: any) => {
  const s = sessionRef(args);
  if (s.status === "Done") return sessionDTO(s);
  if (s.status !== "In Progress") ddcore.throw(_("This workout is already closed"), { extra: { code: "session_closed" } });
  const d = Number(args.difficulty);
  if (!Number.isInteger(d) || d < 1 || d > 5) ddcore.throw(_("Difficulty must be from 1 to 5"));
  const startMs = Date.parse(s.started_at);
  let end = Date.now();
  if (args.finished_at) {
    end = parseInstant(args.finished_at, "finished_at");
    if (end > Date.now() + 5 * 60 * 1000) end = Date.now();
  }
  if (end < startMs) end = startMs;
  s.status = "Done";
  s.difficulty = d;
  s.note = args.note ? String(args.note).slice(0, 2000) : s.note;
  s.finished_at = siteStamp(end);
  s.duration_sec = Math.round((end - startMs) / 1000);
  s.save(SYSTEM);
  return sessionDTO(ddcore.getDoc("Workout Session", s.id, SYSTEM));
});

export const abandonSession = traineeMethod((args: any) => {
  const s = sessionRef(args);
  if (s.status === "In Progress") {
    s.status = "Abandoned";
    s.save(SYSTEM);
  }
  return { ok: true };
});

/** Removes one of the caller's finished (or abandoned) workouts with its sets, for a session logged by
 *  mistake. One still under way is closed with abandonSession instead. The next workout and the last loads
 *  are worked out from what remains. */
export const deleteSession = traineeMethod((args: any) => {
  const s = sessionRef(args);
  if (s.status === "In Progress") {
    ddcore.throw(_("Finish or discard this workout before removing it"), { extra: { code: "session_open" } });
  }
  ddcore.deleteDoc("Workout Session", s.id, SYSTEM);
  return { ok: true };
});

export const getSession = traineeMethod((args: any) => sessionDTO(sessionRef(args)));

export const listSessions = traineeMethod((args: any) => {
  const limit = Math.min(Math.max(Number(args.limit) || 30, 1), 200);
  const rows = ddcore.db.getAll("Workout Session", {
    fields: ["id"], filters: [["user", "=", me()], ["status", "=", "Done"]], orderBy: "started_at desc", limit,
  } as any) as any[];
  return rows.map((r) => sessionDTO(ddcore.getDoc("Workout Session", r.id, SYSTEM)));
});

export const saveMeasurement = traineeMethod((args: any) => {
  const user = me();
  const date = String(args.date || ddcore.utils.nowdate()).slice(0, 10);
  const num = (v: any) => (v === undefined || v === null || v === "" ? null : Number(v));
  const found = ddcore.db.getAll("Body Measurement", {
    fields: ["id"], filters: [["user", "=", user], ["date", "=", date]], limit: 1,
  } as any) as any[];
  const doc: any = found.length
    ? ddcore.getDoc("Body Measurement", found[0].id, SYSTEM)
    : ddcore.newDoc("Body Measurement", { user, date } as any);
  if (args.weight_kg !== undefined) doc.weight_kg = num(args.weight_kg);
  if (args.waist_cm !== undefined) doc.waist_cm = num(args.waist_cm);
  if (args.note !== undefined) doc.note = args.note || null;
  if (found.length) doc.save(SYSTEM); else doc.insert(SYSTEM);
  return measurementDTO(doc);
});

export const deleteMeasurement = traineeMethod((args: any) => {
  const user = me();
  const date = String(args.date || "").slice(0, 10);
  const found = date ? ddcore.db.getAll("Body Measurement", {
    fields: ["id"], filters: [["user", "=", user], ["date", "=", date]], limit: 1,
  } as any) as any[] : [];
  if (!found.length) ddcore.throw(_("{0} not found", [_("Body Measurement")]), { type: "DoesNotExistError" });
  ddcore.deleteDoc("Body Measurement", found[0].id, SYSTEM);
  return { ok: true };
});

/** Stores a front or side photo for a day that has measurements, replacing the one it had. Private to its owner. */
export const saveMeasurementPhoto = traineeMethod((args: any) => {
  const field = photoField(args.kind);
  const type = PHOTO_TYPES[String(args.content_type || "")];
  const data = String(args.content_base64 || "").replace(/^data:[^,]*,/, "");
  if (!type || !data.startsWith(type.magic)) ddcore.throw(_("The photo must be a JPEG, PNG or WebP image"), { title: _("Body Measurement") });
  if (data.length > Math.ceil(PHOTO_MAX_BYTES / 3) * 4) ddcore.throw(_("The photo is too large"), { title: _("Body Measurement") });
  const doc = ownMeasurement(args.date);
  // A Website User may upload only through a portal page's field, and this app has none: the file is
  // stored by the system, attached to the caller's own day (checked above), and stays private.
  const file: any = ddcore.runAs("Admin", () => ddcore.files.save({
    doctype: "Body Measurement", id: doc.id, fieldname: field, filename: `${args.kind}.${type.ext}`,
    contentBase64: data, contentType: args.content_type, isPrivate: true, maxBytes: PHOTO_MAX_BYTES, ignorePermissions: true,
  } as any));
  dropPhoto(doc, field);
  doc[field] = file.file_url;
  doc.save(SYSTEM);
  return measurementDTO(doc);
});

/** One photo of the caller's day, as base64 for an <img>. */
export const measurementPhoto = traineeMethod((args: any) => {
  const field = photoField(args.kind);
  const doc = ownMeasurement(args.date);
  if (!doc[field]) ddcore.throw(_("{0} not found", [_("Photo")]), { type: "DoesNotExistError" });
  const f: any = ddcore.files.read(doc[field], { maxBytes: PHOTO_MAX_BYTES, ignorePermissions: true } as any);
  return { content_type: f.contentType, base64: f.base64 };
});

export const removeMeasurementPhoto = traineeMethod((args: any) => {
  const field = photoField(args.kind);
  const doc = ownMeasurement(args.date);
  dropPhoto(doc, field);
  doc[field] = null;
  doc.save(SYSTEM);
  return measurementDTO(doc);
});

export const saveCardio = traineeMethod((args: any) => insertCardio(me(), {
  date: args.date, activity: args.activity, minutes: args.minutes, effort: args.effort, note: args.note, client_id: args.client_id,
}));

export const listCardio = traineeMethod((args: any) => cardioList(me(), args.from || undefined, args.to || undefined, Math.min(Number(args.limit) || 200, 500)));

export const deleteCardio = traineeMethod((args: any) => {
  const c = loadOwned("Cardio Session", args.id);
  ddcore.deleteDoc("Cardio Session", c.id, SYSTEM);
  return { ok: true };
});

export const listMeasurements = traineeMethod((args: any) => measurements(me(), args.from, args.to));

export const markChangesSeen = traineeMethod((args: any) => {
  const user = me();
  for (const id of Array.isArray(args.ids) ? args.ids : []) {
    if (ddcore.db.getValue("Plan Change", id, "user") === user) ddcore.db.setValue("Plan Change", id, "seen", 1);
  }
  return { ok: true };
});

/** Saves the caller's note on an exercise (empty removes it). Returns the note, or null once removed. */
export const saveExerciseNote = traineeMethod((args: any) => ({ note: writeNote(me(), args.exercise_id, args.name, args.note) }));

/** Saves the fields given (null or "" clears one) and returns the whole profile. */
export const saveProfile = traineeMethod((args: any) => {
  const user = me();
  const doc: Record<string, any> = {};
  const blank = (v: any) => v === null || v === "";
  for (const f of ["sex", "fitness_level", "daily_routine"]) {
    if (args[f] === undefined) continue;
    if (!blank(args[f]) && !PROFILE_CHOICES[f].includes(args[f])) ddcore.throw(_("Invalid value for {0}", [f]));
    doc[f] = blank(args[f]) ? null : args[f];
  }
  if (args.birth_date !== undefined) {
    const d = blank(args.birth_date) ? null : String(args.birth_date).slice(0, 10);
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) ddcore.throw(_("Invalid date"));
    doc.birth_date = d;
  }
  for (const f of ["height_cm", "training_days"]) {
    if (args[f] === undefined) continue;
    const n = blank(args[f]) ? null : Number(args[f]);
    if (n !== null && !Number.isFinite(n)) ddcore.throw(_("Invalid value for {0}", [f]));
    doc[f] = n;
  }
  if (args.notes !== undefined) doc.notes = blank(args.notes) ? null : String(args.notes).slice(0, 1000);
  writeProfile(user, doc);
  return profileDTO(user);
});

/** For the Evolução page: measurements since `from` (default: all) and finished sessions per week. */
export const progress = traineeMethod((args: any) => {
  const user = me();
  const weeks = Math.min(Math.max(Number(args.weeks) || 26, 4), 104);
  return {
    measurements: measurements(user, args.from || undefined),
    weeks: weeklyFrequency(user, weeks),
    profile: profileDTO(user),
  };
});
