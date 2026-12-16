import "@ddcore/sdk/test";
import { trainee, workout, SYSTEM } from "./test_fixtures";
import { nextWorkout } from "./rotation";

let n = 0;
function done(user: string, w: any, status = "Done", startedAt = "2026-01-01 10:00:00") {
  n++;
  return ddcore.newDoc("Workout Session", {
    user, workout: w.id, workout_code: w.code, status, client_id: "c" + n, started_at: startedAt, date: startedAt.slice(0, 10), sets: [],
  } as any).insert(SYSTEM);
}

describe("nextWorkout", () => {
  it("starts with the first workout and follows the last one done", () => {
    trainee("r@x.com");
    const a = workout("r@x.com", "A", 1), b = workout("r@x.com", "B", 2), c = workout("r@x.com", "C", 3);
    expect(nextWorkout("r@x.com")).toBe(a.id);
    done("r@x.com", b, "Done", "2026-01-02 10:00:00");
    expect(nextWorkout("r@x.com")).toBe(c.id);
    done("r@x.com", c, "Done", "2026-01-03 10:00:00");
    expect(nextWorkout("r@x.com")).toBe(a.id);
  });

  it("goes on from an inactive workout's place and ignores abandoned sessions", () => {
    trainee("r@x.com");
    const a = workout("r@x.com", "A", 1), b = workout("r@x.com", "B", 2), c = workout("r@x.com", "C", 3);
    const d = workout("r@x.com", "D", 4);
    done("r@x.com", b, "Done", "2026-01-02 10:00:00");
    done("r@x.com", a, "Abandoned", "2026-01-03 10:00:00");
    expect(nextWorkout("r@x.com")).toBe(c.id);
    ddcore.db.setValue("Workout", c.id, "active", 0);
    expect(nextWorkout("r@x.com")).toBe(d.id);
    done("r@x.com", d, "Done", "2026-01-04 10:00:00");
    ddcore.db.setValue("Workout", d.id, "active", 0);
    expect(nextWorkout("r@x.com")).toBe(a.id);
  });

  it("is null with no active workouts", () => {
    trainee("r@x.com");
    expect(nextWorkout("r@x.com")).toBe(null);
    const a = workout("r@x.com", "A", 1);
    ddcore.db.setValue("Workout", a.id, "active", 0);
    expect(nextWorkout("r@x.com")).toBe(null);
  });
});
