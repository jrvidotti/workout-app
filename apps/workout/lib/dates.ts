// Instants from the phone come as ISO strings with an offset (UTC). Datetime fields are written on the
// site's clock (ddcore.json timezone) and read back as ISO UTC; the session's `date` is the site's day.

const MIN = 60 * 1000;

/** The site's offset from UTC, in minutes, now (Cuiabá: -240). */
export function siteOffsetMin(): number {
  const wall = Date.parse(ddcore.utils.now().replace(" ", "T") + "Z");
  return Math.round((wall - Date.now()) / MIN / 15) * 15;
}

/** Parses an instant that carries an offset; refuses anything else. */
export function parseInstant(s: any, label: string): number {
  const v = String(s || "");
  const ms = /[zZ]|[+-]\d\d:?\d\d$/.test(v) ? Date.parse(v) : NaN;
  if (isNaN(ms)) ddcore.throw("Invalid date and time: " + label);
  return ms;
}

/** "YYYY-MM-DD HH:MM:SS" on the site's clock. */
export function siteStamp(ms: number): string {
  return new Date(ms + siteOffsetMin() * MIN).toISOString().slice(0, 19).replace("T", " ");
}

/** The site's civil date of an instant. */
export function siteDate(ms: number): string {
  return siteStamp(ms).slice(0, 10);
}

/** Monday of the week that holds `date` (YYYY-MM-DD). */
export function mondayOf(date: string): string {
  const d = new Date(date + "T00:00:00Z");
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 24 * 60 * MIN).toISOString().slice(0, 10);
}
