import { describe, expect, it } from 'vitest';
import { bmi, bmiBand, bmiPoints, constancy, muscleName } from './body';

describe('body', () => {
	it('works out the BMI and its band', () => {
		expect(bmi(82.5, 178)).toBe(26);
		expect(bmi(null, 178)).toBe(null);
		expect(bmi(70, null)).toBe(null);
		expect(bmiBand(18.4)).toBe('abaixo do peso');
		expect(bmiBand(24.9)).toBe('peso normal');
		expect(bmiBand(26)).toBe('sobrepeso');
		expect(bmiBand(30)).toBe('obesidade');
	});

	it('gives a BMI point only for measurements with a weight', () => {
		const list = [
			{ date: '2026-12-01', weight_kg: 84, waist_cm: null, note: null },
			{ date: '2026-12-08', weight_kg: null, waist_cm: 95, note: null },
			{ date: '2026-12-15', weight_kg: 82.5, waist_cm: 94, note: null }
		];
		expect(bmiPoints(list, 178)).toEqual([
			{ date: '2026-12-01', value: 26.5 },
			{ date: '2026-12-15', value: 26 }
		]);
		expect(bmiPoints(list, null)).toEqual([]);
	});

	it('sums the weeks and counts those on target', () => {
		const w = [
			{ week: '2026-11-30', sessions: 4 },
			{ week: '2026-12-07', sessions: 2 },
			{ week: '2026-12-14', sessions: 3 }
		];
		expect(constancy(w, 3)).toEqual({ weeks: 3, total: 9, avg: 3, hit: 2, sessions: 9, cardio: 0 });
		expect(constancy(w, null).hit).toBe(null);
		expect(constancy([], 3)).toEqual({ weeks: 0, total: 0, avg: 0, hit: 0, sessions: 0, cardio: 0 });
	});

	it('counts cardio in the constancy, and weeks on target with both', () => {
		const w = [
			{ week: '2026-11-30', sessions: 2, cardio: 1 },
			{ week: '2026-12-07', sessions: 3 },
			{ week: '2026-12-14', sessions: 0, cardio: 2 }
		];
		expect(constancy(w, 3)).toEqual({ weeks: 3, total: 8, avg: 2.7, hit: 2, sessions: 5, cardio: 3 });
	});

	it('names the muscles in Portuguese and keeps an unknown one', () => {
		expect(muscleName('middle back')).toBe('Meio das costas');
		expect(muscleName('xyz')).toBe('xyz');
	});
});
