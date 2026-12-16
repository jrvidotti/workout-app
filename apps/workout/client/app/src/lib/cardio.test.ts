import { describe, expect, it } from 'vitest';
import { ACTIVITIES, activityLabel, cardioLine, cardioSummary, history, minutesText } from './cardio';
import type { Cardio, Session } from './types';

const c = (over: Partial<Cardio> = {}): Cardio => ({ id: 'C-1', date: '2026-12-15', activity: 'volleyball', minutes: 90, effort: 4, note: null, ...over });
const s = (over: Partial<Session> = {}): Session => ({
	id: 'S-1', workout: 'W-A', workout_code: 'A', workout_title: 'Força pernas', date: '2026-12-15', started_at: '2026-12-15T10:00:00Z',
	finished_at: null, duration_sec: 3000, status: 'Done', difficulty: 3, note: null, client_id: 'x', sets: [], ...over
});

describe('cardio', () => {
	it('lists the five activities in Portuguese', () => {
		expect(ACTIVITIES.map((a) => a.label)).toEqual(['Caminhada', 'Corrida', 'Bicicleta', 'Vôlei', 'Outro']);
		expect(activityLabel('run')).toBe('Corrida');
		expect(activityLabel('xyz')).toBe('xyz');
	});

	it('writes one line with minutes and effort', () => {
		expect(cardioLine(c())).toBe('Vôlei · 90 min · esforço 4');
		expect(cardioLine(c({ activity: 'walk', minutes: 30, effort: null }))).toBe('Caminhada · 30 min');
		expect(cardioLine(c({ minutes: 125 }))).toBe('Vôlei · 125 min · esforço 4');
		expect([45, 60, 125].map(minutesText)).toEqual(['45 min', '1 h', '2 h 5 min']);
	});

	it('sums minutes and counts per activity', () => {
		expect(cardioSummary([c(), c({ id: 'C-2', activity: 'walk', minutes: 30 }), c({ id: 'C-3', minutes: 60 })])).toEqual({
			count: 3,
			minutes: 180,
			top: 'Vôlei'
		});
		expect(cardioSummary([])).toEqual({ count: 0, minutes: 0, top: null });
	});

	it('merges workouts and cardio, newest day first, workouts before cardio on the same day', () => {
		const h = history(
			[s(), s({ id: 'S-2', date: '2026-12-10' })],
			[c(), c({ id: 'C-2', date: '2026-12-12' })]
		);
		expect(h.map((r) => `${r.kind}:${r.kind === 'session' ? r.session.id : r.cardio.id}`)).toEqual([
			'session:S-1',
			'cardio:C-1',
			'cardio:C-2',
			'session:S-2'
		]);
	});
});
