// Cardio done outside the plan: shared by the app's services (services/app.ts) and the MCP (lib/plan_tools.ts).
const SYSTEM = { ignorePermissions: true } as any;

export const ACTIVITY_PT: Record<string, string> = { walk: "caminhada", run: "corrida", bike: "bicicleta", volleyball: "vôlei", other: "outro" };

export function cardioDTO(c: any) {
  return {
    id: c.id, date: String(c.date || "").slice(0, 10), activity: c.activity, minutes: c.minutes ?? null,
    effort: c.effort ?? null, note: c.note || null,
  };
}

/** The person's cardio between two dates (either may be missing), newest first. */
export function cardioList(user: string, from?: string, to?: string, limit = 200) {
  const filters: any[] = [["user", "=", user]];
  if (from) filters.push(["date", ">=", from]);
  if (to) filters.push(["date", "<=", to]);
  return (ddcore.db.getAll("Cardio Session", {
    fields: ["id", "date", "activity", "minutes", "effort", "note"], filters, orderBy: "date desc, creation desc", limit,
  } as any) as any[]).map(cardioDTO);
}

/** Inserts one cardio for `user`; with a client_id already used, returns that one instead (a retry). */
export function insertCardio(user: string, f: { date?: string; activity?: string; minutes?: any; effort?: any; note?: any; client_id?: string }) {
  const clientId = String(f.client_id || "").trim();
  if (clientId) {
    const same = ddcore.db.getAll("Cardio Session", { fields: ["id"], filters: [["user", "=", user], ["client_id", "=", clientId]], limit: 1 } as any) as any[];
    if (same.length) return cardioDTO(ddcore.getDoc("Cardio Session", same[0].id, SYSTEM));
  }
  const num = (v: any) => (v === undefined || v === null || v === "" ? null : Number(v));
  const doc = ddcore.newDoc("Cardio Session", {
    user, client_id: clientId || null, date: String(f.date || ddcore.utils.nowdate()).slice(0, 10),
    activity: f.activity, minutes: num(f.minutes), effort: num(f.effort), note: f.note ? String(f.note).slice(0, 500) : null,
  } as any).insert(SYSTEM);
  return cardioDTO(doc);
}

/** "vôlei · 90 min · esforço 4" */
export function cardioLine(c: { activity: string; minutes: any; effort?: any }) {
  const name = ACTIVITY_PT[c.activity] || c.activity;
  return [name, `${c.minutes} min`, c.effort ? `esforço ${c.effort}` : ""].filter(Boolean).join(" · ");
}
