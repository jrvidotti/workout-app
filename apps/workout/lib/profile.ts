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

export const PROFILE_CHOICES: Record<string, string[]> = {
  sex: ["male", "female"],
  fitness_level: ["sedentary", "beginner", "intermediate", "advanced"],
  daily_routine: ["seated", "on_feet", "physical"],
};

/** Writes fields already checked (null clears one), creating the profile when the person has none. */
export function writeProfile(user: string, fields: Record<string, any>) {
  const doc: any = profileDoc(user) || ddcore.newDoc("Trainee Profile", { user } as any);
  for (const [k, v] of Object.entries(fields)) doc[k] = v;
  if (doc.id) doc.save(SYSTEM); else doc.insert(SYSTEM);
}

const LABEL: Record<string, string> = {
  birth_date: "Nascimento", sex: "Sexo", height_cm: "Altura", fitness_level: "Condicionamento",
  daily_routine: "Rotina do dia a dia", training_days: "Dias de treino por semana", notes: "Observações",
};
const VALUE_PT: Record<string, Record<string, string>> = {
  sex: { male: "masculino", female: "feminino" },
  fitness_level: { sedentary: "sedentário", beginner: "iniciante", intermediate: "intermediário", advanced: "avançado" },
  daily_routine: { seated: "sentado a maior parte do dia", on_feet: "em pé ou andando boa parte do dia", physical: "trabalho físico pesado" },
};

/** The profile fields' names in Portuguese, in the screen's order. */
export const profileFieldNames = (fields: Record<string, any>) =>
  Object.keys(LABEL).filter((k) => k in fields).map((k) => LABEL[k].toLowerCase());

/** One Portuguese line per field, as the person reads it: "Altura: 178 cm", "Observações: apagado". */
export function profileLines(fields: Record<string, any>): string[] {
  return Object.keys(LABEL).filter((k) => k in fields).map((k) => {
    const v = fields[k];
    if (v === null || v === undefined || v === "") return `${LABEL[k]}: apagado`;
    if (k === "birth_date") return `${LABEL[k]}: ${String(v).slice(0, 10).split("-").reverse().join("/")}`;
    if (k === "height_cm") return `${LABEL[k]}: ${String(v).replace(".", ",")} cm`;
    if (VALUE_PT[k]) return `${LABEL[k]}: ${VALUE_PT[k][v] ?? v}`;
    return `${LABEL[k]}: ${v}`;
  });
}
