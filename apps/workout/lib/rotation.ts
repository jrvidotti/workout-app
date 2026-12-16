// Which workout comes next: the active workout after the last one done, wrapping to the first.


export function activeWorkouts(user: string): any[] {
  return ddcore.db.getAll("Workout", {
    fields: ["id", "code", "sequence"], filters: [["user", "=", user], ["active", "=", 1]],
    orderBy: "sequence asc, code asc",
  } as any) as any[];
}

/** The id of the workout to do next, or null when the plan has no active workout. */
export function nextWorkout(user: string): string | null {
  const active = activeWorkouts(user);
  if (!active.length) return null;
  const last = ddcore.db.getAll("Workout Session", {
    fields: ["workout"], filters: [["user", "=", user], ["status", "=", "Done"]],
    orderBy: "started_at desc, creation desc", limit: 1,
  } as any) as any[];
  if (!last.length || !last[0].workout || !ddcore.db.exists("Workout", last[0].workout)) return active[0].id;
  const lastSeq = Number(ddcore.db.getValue("Workout", last[0].workout, "sequence") || 0);
  const after = active.find((w) => Number(w.sequence) > lastSeq);
  return (after || active[0]).id;
}

