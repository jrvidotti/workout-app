// How the plan spreads over the muscle groups, from the Free Exercise DB muscles stored on each item.
// Weight: every set of an exercise counts 1 for each primary muscle and 0.5 for each secondary one.
// Exercises by time (cardio) are left out.

export const MUSCLES = [
  "abdominals", "abductors", "adductors", "biceps", "calves", "chest", "forearms", "glutes", "hamstrings",
  "lats", "lower back", "middle back", "neck", "quadriceps", "shoulders", "traps", "triceps",
];

type Row = { muscle: string; sets: number; share: number };

const list = (v: any): string[] => (Array.isArray(v) ? v.filter((m) => MUSCLES.includes(m)) : []);

function rows(acc: Map<string, number>): Row[] {
  const total = Array.from(acc.values()).reduce((a, b) => a + b, 0);
  return Array.from(acc.entries())
    .map(([muscle, sets]) => ({ muscle, sets, share: total ? Math.round((sets / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle));
}

function add(acc: Map<string, number>, item: any): boolean {
  const primary = list(item.primary_muscles);
  const secondary = list(item.secondary_muscles).filter((m) => !primary.includes(m));
  if (!primary.length && !secondary.length) return false;
  const sets = Number(item.sets) || 0;
  for (const m of primary) acc.set(m, (acc.get(m) || 0) + sets);
  for (const m of secondary) acc.set(m, (acc.get(m) || 0) + sets * 0.5);
  return true;
}

/** Per workout and for the whole plan: weighted sets and share (%) per muscle, and the exercises without muscles. */
export function muscleBalance(workouts: { code: string; title: string; items: any[] }[]) {
  const all = new Map<string, number>();
  const missing: string[] = [];
  const per = workouts.map((w) => {
    const acc = new Map<string, number>();
    for (const i of w.items || []) {
      if ((i.kind || "strength") === "time") continue;
      add(all, i);
      if (!add(acc, i)) missing.push(`${w.code}: ${i.name}`);
    }
    return { code: w.code, title: w.title, muscles: rows(acc) };
  });
  return { workouts: per, total: rows(all), missing };
}
