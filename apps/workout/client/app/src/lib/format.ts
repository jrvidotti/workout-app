// How numbers and dates read on the screen (pt-BR).
import type { Item } from './types.ts';

export const kg = (v: number | null | undefined) =>
	v === null || v === undefined ? 'carga a definir' : `${String(v).replace('.', ',')} kg`;

export const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','));

/** "4 × 8 · 40 kg · descanso 90 s" or "15 min". */
export function planLine(i: Item): string {
	if (i.kind === 'time') return `${i.minutes ?? '?'} min`;
	const parts = [`${i.sets ?? '?'} × ${i.reps ?? '?'}`];
	if (i.load_kg !== null) parts.push(kg(i.load_kg));
	if (i.rest_sec) parts.push(`descanso ${i.rest_sec} s`);
	return parts.join(' · ');
}

/** The caption under one set: "planejado 8 × 40 kg", or "planejado 12-15 · carga a definir" when the plan
 *  left the load empty (it may be dumbbells or a machine, so never say body weight); nothing for time. */
export function plannedSet(r: { kind: string; planned_reps: string | null; planned_load_kg: number | null }): string {
	if (r.kind === 'time') return '';
	const reps = r.planned_reps ?? '?';
	return r.planned_load_kg === null ? `planejado ${reps} · carga a definir` : `planejado ${reps} × ${kg(r.planned_load_kg)}`;
}

/** The positions of the exercises before and after `pos` in a list of `total`, or null at either end. */
export function exerciseNav(pos: number, total: number): { prev: number | null; next: number | null } {
	return { prev: pos > 0 ? pos - 1 : null, next: pos + 1 < total ? pos + 1 : null };
}

const WEEKDAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTH = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-12-16" → "qua, 16 dez". */
export function dayLabel(date: string): string {
	const [y, m, d] = date.split('-').map(Number);
	const dt = new Date(y, m - 1, d);
	return `${WEEKDAY[dt.getDay()]}, ${d} ${MONTH[m - 1]}`;
}

/** Today's date on this phone, "YYYY-MM-DD". */
export function localToday(now = new Date()): string {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Monday to Sunday of the week of `today`, as "YYYY-MM-DD". */
export function weekOf(today: string): string[] {
	const [y, m, d] = today.split('-').map(Number);
	const dt = new Date(y, m - 1, d);
	const back = (dt.getDay() + 6) % 7;
	return Array.from({ length: 7 }, (_, i) => localToday(new Date(y, m - 1, d - back + i)));
}

export function duration(sec: number | null): string {
	if (!sec) return '';
	const m = Math.round(sec / 60);
	return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

export const DIFFICULTY = ['Muito fácil', 'Fácil', 'Na medida', 'Difícil', 'Muito difícil'];

/** What fits in a day's circle: each workout code once, or a count when there are more than two. */
export function dayMark(codes: string[]): string {
	const unique = [...new Set(codes)];
	return unique.length > 2 ? String(unique.length) : unique.join('');
}
