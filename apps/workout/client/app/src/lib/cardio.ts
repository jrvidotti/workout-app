// Cardio logged by hand: the five activities, one line for a cardio and the history with workouts.
import type { Activity, Cardio, Session } from './types';

export const ACTIVITIES: { code: Activity; label: string }[] = [
	{ code: 'walk', label: 'Caminhada' },
	{ code: 'run', label: 'Corrida' },
	{ code: 'bike', label: 'Bicicleta' },
	{ code: 'volleyball', label: 'Vôlei' },
	{ code: 'other', label: 'Outro' }
];

export const EFFORT = ['Muito leve', 'Leve', 'Moderado', 'Forte', 'Muito forte'];

export const activityLabel = (code: string) => ACTIVITIES.find((a) => a.code === code)?.label ?? code;

export function minutesText(m: number): string {
	if (m < 60) return `${m} min`;
	const h = Math.floor(m / 60);
	return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** "Vôlei · 90 min · esforço 4", the same words the server writes in a change. */
export function cardioLine(c: Pick<Cardio, 'activity' | 'minutes' | 'effort'>): string {
	return [activityLabel(c.activity), `${c.minutes} min`, c.effort ? `esforço ${c.effort}` : null].filter(Boolean).join(' · ');
}

/** How many, how long and the activity done most (by minutes). */
export function cardioSummary(list: Cardio[]): { count: number; minutes: number; top: string | null } {
	const by = new Map<string, number>();
	for (const c of list) by.set(c.activity, (by.get(c.activity) ?? 0) + c.minutes);
	const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
	return { count: list.length, minutes: list.reduce((a, c) => a + c.minutes, 0), top: top ? activityLabel(top) : null };
}

export type HistoryRow = { kind: 'session'; date: string; session: Session } | { kind: 'cardio'; date: string; cardio: Cardio };

/** Workouts and cardio in one list, newest day first; on the same day the workout comes first. */
export function history(sessions: Session[], cardio: Cardio[]): HistoryRow[] {
	const rows: HistoryRow[] = [
		...sessions.map((s) => ({ kind: 'session' as const, date: s.date ?? '', session: s })),
		...cardio.map((c) => ({ kind: 'cardio' as const, date: c.date, cardio: c }))
	];
	// Array.sort is stable, so each list keeps its own order inside a day.
	return rows.sort((a, b) => (a.date === b.date ? (a.kind === b.kind ? 0 : a.kind === 'session' ? -1 : 1) : a.date < b.date ? 1 : -1));
}
