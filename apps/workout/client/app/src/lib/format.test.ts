import { describe, expect, it } from 'vitest';
import { exerciseNav, plannedSet } from './format.ts';

describe('plannedSet', () => {
	it('says the load when the plan has one', () => {
		expect(plannedSet({ kind: 'strength', planned_reps: '8', planned_load_kg: 42.5 })).toBe('planejado 8 × 42,5 kg');
	});
	it('does not claim body weight when the plan left the load empty (dumbbells, machines)', () => {
		expect(plannedSet({ kind: 'strength', planned_reps: '12-15', planned_load_kg: null })).toBe('planejado 12-15 · carga a definir');
	});
	it('says nothing for a timed item', () => {
		expect(plannedSet({ kind: 'time', planned_reps: null, planned_load_kg: null })).toBe('');
	});
});

describe('exerciseNav', () => {
	it('gives the previous and next positions inside the list', () => {
		expect(exerciseNav(0, 3)).toEqual({ prev: null, next: 1 });
		expect(exerciseNav(1, 3)).toEqual({ prev: 0, next: 2 });
		expect(exerciseNav(2, 3)).toEqual({ prev: 1, next: null });
		expect(exerciseNav(0, 1)).toEqual({ prev: null, next: null });
	});
});
