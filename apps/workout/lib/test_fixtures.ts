// Helpers for tests: a Trainee and a small plan.
import { syncTrainees } from "./trainees";

export const SYSTEM = { ignorePermissions: true } as any;

export function trainee(email: string): string {
  syncTrainees(email);
  return email;
}

/** Inserts a Workout for `user` (as the system). Items default to one strength exercise. */
export function workout(user: string, code: string, sequence: number, extra: Record<string, any> = {}): any {
  return ddcore.newDoc("Workout", {
    user, code, title: "Treino " + code, sequence, active: 1,
    items: [
      { exercise_id: "Barbell_Squat", name: "Agachamento", kind: "strength", sets: 3, reps: "10", load_kg: 40, rest_sec: 90, images: ["https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Barbell_Squat/0.jpg"] },
      { exercise_id: "Pushups", name: "Flexão", kind: "strength", sets: 2, reps: "12", rest_sec: 60 },
    ],
    ...extra,
  } as any).insert(SYSTEM);
}
