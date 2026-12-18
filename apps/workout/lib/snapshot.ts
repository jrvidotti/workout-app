// The shapes the phone app and the MCP read.

const SYSTEM = { ignorePermissions: true } as any;

export function itemDTO(i: any) {
  return {
    item_key: i.item_key, exercise_id: i.exercise_id || null, name: i.name, tips: i.tips || null,
    images: Array.isArray(i.images) ? i.images : [], kind: i.kind || "strength",
    primary_muscles: Array.isArray(i.primary_muscles) ? i.primary_muscles : [],
    secondary_muscles: Array.isArray(i.secondary_muscles) ? i.secondary_muscles : [],
    sets: i.sets ?? null, reps: i.reps ?? null, load_kg: i.load_kg ?? null,
    rest_sec: i.rest_sec ?? null, minutes: i.minutes ?? null, notes: i.notes || null,
  };
}

export function workoutDTO(w: any) {
  return {
    id: w.id, code: w.code, title: w.title, sequence: w.sequence, active: !!w.active, notes: w.notes || null,
    warmup: Array.isArray(w.warmup) ? w.warmup : [],
    items: (w.items || []).map(itemDTO),
  };
}

/** The active workouts of `user`, in rotation order, with their items. */
export function planSnapshot(user: string, includeInactive = false) {
  const filters: any[] = [["user", "=", user]];
  if (!includeInactive) filters.push(["active", "=", 1]);
  const rows = ddcore.db.getAll("Workout", { fields: ["id"], filters, orderBy: "sequence asc, code asc" } as any) as any[];
  return { workouts: rows.map((r) => workoutDTO(ddcore.getDoc("Workout", r.id, SYSTEM))) };
}

export function setDTO(r: any) {
  return {
    item_key: r.item_key, exercise_id: r.exercise_id || null, name: r.name || null, kind: r.kind || "strength",
    set_no: r.set_no, planned_reps: r.planned_reps ?? null, planned_load_kg: r.planned_load_kg ?? null,
    reps_done: r.reps_done ?? null, load_kg_done: r.load_kg_done ?? null, minutes_done: r.minutes_done ?? null,
    done: !!r.done, done_at: r.done_at || null,
  };
}

export function sessionDTO(s: any) {
  return {
    id: s.id, workout: s.workout || null, workout_code: s.workout_code || null, workout_title: s.workout_title || null,
    date: s.date || null, started_at: s.started_at || null, finished_at: s.finished_at || null,
    duration_sec: s.duration_sec ?? null, warmup_done_at: s.warmup_done_at || null, status: s.status, difficulty: s.difficulty ?? null, note: s.note || null,
    client_id: s.client_id, sets: (s.sets || []).map(setDTO),
  };
}
