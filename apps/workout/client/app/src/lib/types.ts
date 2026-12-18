// The shapes workout.services.app returns (apps/workout/lib/snapshot.ts on the server).

export type Kind = 'strength' | 'time';

export interface Item {
	item_key: string;
	exercise_id: string | null;
	name: string;
	tips: string | null;
	images: string[];
	kind: Kind;
	sets: number | null;
	reps: string | null;
	load_kg: number | null;
	rest_sec: number | null;
	minutes: number | null;
	notes: string | null;
	/** Free Exercise DB muscle names; missing on an older server or an exercise saved before them. */
	primary_muscles?: string[];
	secondary_muscles?: string[];
}

/** One movement of a workout's warm-up, done all at once before the exercises. */
export interface WarmupItem {
	name: string;
	amount: string | null;
	tips: string | null;
	exercise_id: string | null;
	images: string[];
}

export interface Workout {
	id: string;
	code: string;
	title: string;
	sequence: number;
	active: boolean;
	notes: string | null;
	/** Missing on an older server. */
	warmup?: WarmupItem[];
	items: Item[];
}

export interface SessionSet {
	item_key: string;
	exercise_id: string | null;
	name: string | null;
	kind: Kind;
	set_no: number;
	planned_reps: string | null;
	planned_load_kg: number | null;
	reps_done: number | null;
	load_kg_done: number | null;
	minutes_done: number | null;
	done: boolean;
	done_at: string | null;
	/** Phone only: the load came filled in from last time and nobody typed on it in this session. */
	load_from_last?: boolean;
}

export type SessionStatus = 'In Progress' | 'Done' | 'Abandoned';

export interface Session {
	id: string;
	workout: string | null;
	workout_code: string | null;
	workout_title: string | null;
	date: string | null;
	started_at: string | null;
	finished_at: string | null;
	duration_sec: number | null;
	status: SessionStatus;
	difficulty: number | null;
	note: string | null;
	client_id: string;
	/** When the warm-up was marked done; missing on an older server. */
	warmup_done_at?: string | null;
	sets: SessionSet[];
}

export interface Measurement {
	date: string;
	weight_kg: number | null;
	waist_cm: number | null;
	note: string | null;
	/** Whether the day has a front or side photo; missing on an older server. */
	front_photo?: boolean;
	side_photo?: boolean;
}

export interface PlanChange {
	id: string;
	at: string;
	summary: string;
	reason: string;
}

export interface Overview {
	me: { name: string; email: string };
	plan: { workouts: Workout[] };
	/** The id of the next workout in the rotation. */
	next: string | null;
	open: Session | null;
	week: { date: string; code: string }[];
	measurements: Measurement[];
	changes: PlanChange[];
	/** Loads by set number from each exercise's newest finished session; missing on an older server. */
	last_loads?: Record<string, (number | null)[]>;
	profile?: Profile;
	muscles?: MuscleBalance;
	/** Cardio since Monday, oldest first; missing on an older server. */
	cardio_week?: Cardio[];
	/** The person's notes on exercises, newest first; missing on an older server. */
	exercise_notes?: ExerciseNote[];
}

/** What the person wrote about one exercise, whatever workout holds it. */
export interface ExerciseNote {
	/** The Free Exercise DB id, or "name:" and the name in lower case. */
	exercise_key: string;
	exercise_id: string | null;
	exercise_name: string | null;
	note: string;
	updated: string;
}

export type Sex = 'male' | 'female';
export type FitnessLevel = 'sedentary' | 'beginner' | 'intermediate' | 'advanced';
export type DailyRoutine = 'seated' | 'on_feet' | 'physical';

export interface Profile {
	birth_date: string | null;
	age: number | null;
	sex: Sex | null;
	height_cm: number | null;
	fitness_level: FitnessLevel | null;
	daily_routine: DailyRoutine | null;
	training_days: number | null;
	notes: string | null;
	bmi: number | null;
	bmi_date: string | null;
}

export interface MuscleRow {
	muscle: string;
	/** Weighted sets: each set counts 1 for a primary muscle and 0.5 for a secondary one. */
	sets: number;
	/** Percent of the weighted sets, one decimal. */
	share: number;
}

export interface MuscleBalance {
	workouts: { code: string; title: string; muscles: MuscleRow[] }[];
	total: MuscleRow[];
	/** "A: Supino" for each exercise without muscles. */
	missing: string[];
}

export type Activity = 'walk' | 'run' | 'bike' | 'volleyball' | 'other';

export interface Cardio {
	id: string;
	date: string;
	activity: Activity;
	minutes: number;
	effort: number | null;
	note: string | null;
}

export interface Progress {
	measurements: Measurement[];
	/** cardio is missing on an older server. */
	weeks: { week: string; sessions: number; cardio?: number }[];
	profile: Profile;
}
