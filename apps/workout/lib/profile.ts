// The person's profile as the app and the MCP read it, with the age and the BMI worked out.
const SYSTEM = { ignorePermissions: true } as any;

/** Whole years between `birth` and `today` (YYYY-MM-DD). */
export function ageOn(birth: string, today: string): number {
  const [by, bm, bd] = birth.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Body mass index, one decimal. */
export const bmi = (weightKg: number, heightCm: number) => Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;

export function profileDoc(user: string): any | null {
  const rows = ddcore.db.getAll("Trainee Profile", { fields: ["id"], filters: [["user", "=", user]], limit: 1 } as any) as any[];
  return rows.length ? ddcore.getDoc("Trainee Profile", rows[0].id, SYSTEM) : null;
}

export function profileDTO(user: string) {
  const p = profileDoc(user);
  const last = (ddcore.db.getAll("Body Measurement", {
    fields: ["date", "weight_kg"], filters: [["user", "=", user], ["weight_kg", ">", 0]], orderBy: "date desc", limit: 1,
  } as any) as any[])[0];
  const height = p?.height_cm ?? null;
  return {
    birth_date: p?.birth_date || null,
    age: p?.birth_date ? ageOn(String(p.birth_date), ddcore.utils.nowdate()) : null,
    sex: p?.sex || null,
    height_cm: height,
    fitness_level: p?.fitness_level || null,
    daily_routine: p?.daily_routine || null,
    training_days: p?.training_days ?? null,
    notes: p?.notes || null,
    bmi: height && last?.weight_kg ? bmi(Number(last.weight_kg), Number(height)) : null,
    bmi_date: height && last?.weight_kg ? last.date : null,
  };
}
