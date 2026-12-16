// Profile labels, the BMI and the muscle names as the screens show them (pt-BR).
import type { DailyRoutine, FitnessLevel, Measurement, Sex } from './types.ts';

export const SEX: Record<Sex, string> = { male: 'Masculino', female: 'Feminino' };

export const FITNESS: Record<FitnessLevel, string> = {
	sedentary: 'Sedentário',
	beginner: 'Iniciante',
	intermediate: 'Intermediário',
	advanced: 'Avançado'
};

export const ROUTINE: Record<DailyRoutine, string> = {
	seated: 'Sentado a maior parte do dia',
	on_feet: 'Em pé ou andando boa parte do dia',
	physical: 'Trabalho físico pesado'
};

export const MUSCLE: Record<string, string> = {
	abdominals: 'Abdômen',
	abductors: 'Abdutores',
	adductors: 'Adutores',
	biceps: 'Bíceps',
	calves: 'Panturrilhas',
	chest: 'Peito',
	forearms: 'Antebraços',
	glutes: 'Glúteos',
	hamstrings: 'Posteriores da coxa',
	lats: 'Dorsais',
	'lower back': 'Lombar',
	'middle back': 'Meio das costas',
	neck: 'Pescoço',
	quadriceps: 'Quadríceps',
	shoulders: 'Ombros',
	traps: 'Trapézio',
	triceps: 'Tríceps'
};

export const muscleName = (m: string) => MUSCLE[m] ?? m;

/** Body mass index, one decimal, or null without both numbers. */
export function bmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
	if (!weightKg || !heightCm) return null;
	return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
}

/** The WHO band of an adult BMI. */
export function bmiBand(v: number): string {
	if (v < 18.5) return 'abaixo do peso';
	if (v < 25) return 'peso normal';
	if (v < 30) return 'sobrepeso';
	return 'obesidade';
}

/** One point per measurement with a weight, for the BMI line. */
export function bmiPoints(list: Measurement[], heightCm: number | null | undefined): { date: string; value: number }[] {
	if (!heightCm) return [];
	return list.flatMap((m) => {
		const v = bmi(m.weight_kg, heightCm);
		return v === null ? [] : [{ date: m.date, value: v }];
	});
}

/** "2026-12-14" → "14/12". */
/** Finished workouts and cardio in one week (cardio is missing on an older server). */
export type Week = { week: string; sessions: number; cardio?: number };

export const shortDay = (date: string) => date.split('-').reverse().slice(0, 2).join('/');

/** Weeks counted, sessions, average per week and weeks that reached the target (when there is one). */
/** Workouts and cardio over the weeks: an activity is either one, and a week is on target when both add up to it. */
export function constancy(weeks: Week[], target: number | null) {
	const count = (w: Week) => w.sessions + (w.cardio ?? 0);
	const sessions = weeks.reduce((a, w) => a + w.sessions, 0);
	const cardio = weeks.reduce((a, w) => a + (w.cardio ?? 0), 0);
	const total = sessions + cardio;
	const avg = weeks.length ? Math.round((total / weeks.length) * 10) / 10 : 0;
	const hit = target ? weeks.filter((w) => count(w) >= target).length : null;
	return { weeks: weeks.length, total, avg, hit, sessions, cardio };
}
