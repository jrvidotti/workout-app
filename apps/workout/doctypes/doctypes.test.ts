import "@ddcore/sdk/test";
import { trainee, workout, SYSTEM } from "../lib/test_fixtures";
import { loadOwned } from "../lib/owned";

const as = (u: string, fn: () => any) => ddcore.test.asUser(u, fn);
const measure = (user: string, fields: Record<string, any>) =>
  ddcore.newDoc("Body Measurement", { user, ...fields } as any).insert(SYSTEM);

describe("Workout", () => {
  it("gives each item its own item_key and keeps it on save", () => {
    trainee("t1@x.com");
    const w = workout("t1@x.com", "A", 1);
    const keys = w.items.map((i: any) => i.item_key);
    expect(keys.length).toBe(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[0] !== keys[1]).toBe(true);
    const again = ddcore.getDoc("Workout", w.id, SYSTEM) as any;
    again.title = "Outro";
    again.save(SYSTEM);
    expect((ddcore.getDoc("Workout", w.id, SYSTEM) as any).items.map((i: any) => i.item_key)).toEqual(keys);
  });

  it("refuses a second workout with the same code for the same user only", () => {
    trainee("t1@x.com"); trainee("t2@x.com");
    workout("t1@x.com", "A", 1);
    expect(() => workout("t1@x.com", "A", 2)).toThrow();
    expect(workout("t2@x.com", "A", 1).code).toBe("A");
  });

  it("needs sets for strength and minutes for time", () => {
    trainee("t1@x.com");
    expect(() => workout("t1@x.com", "A", 1, { items: [{ name: "X", kind: "strength" }] })).toThrow();
    expect(() => workout("t1@x.com", "B", 2, { items: [{ name: "Esteira", kind: "time" }] })).toThrow();
    expect(workout("t1@x.com", "C", 3, { items: [{ name: "Esteira", kind: "time", minutes: 10 }] }).items[0].minutes).toBe(10);
  });
});

describe("Body Measurement", () => {
  it("checks the ranges, the date and that something was typed", () => {
    trainee("t1@x.com");
    expect(() => measure("t1@x.com", { date: "2026-01-01", weight_kg: 25 })).toThrow();
    expect(() => measure("t1@x.com", { date: "2026-01-02", waist_cm: 250 })).toThrow();
    expect(() => measure("t1@x.com", { date: ddcore.utils.addDays(ddcore.utils.nowdate(), 1), weight_kg: 80 })).toThrow();
    expect(() => measure("t1@x.com", { date: "2026-01-03" })).toThrow();
    expect(measure("t1@x.com", { date: "2026-01-04", waist_cm: 90 }).waist_cm).toBe(90);
  });

  it("keeps one per user and date", () => {
    trainee("t1@x.com");
    measure("t1@x.com", { date: "2026-01-01", weight_kg: 80 });
    expect(() => measure("t1@x.com", { date: "2026-01-01", weight_kg: 81 })).toThrow();
  });
});

describe("Cardio Session", () => {
  const cardio = (user: string, f: Record<string, any>) => ddcore.newDoc("Cardio Session", { user, ...f } as any).insert(SYSTEM);
  it("checks the activity, the minutes, the effort and the date", () => {
    trainee("t1@x.com");
    expect(() => cardio("t1@x.com", { date: "2026-12-01", activity: "swim", minutes: 30 })).toThrow();
    expect(() => cardio("t1@x.com", { date: "2026-12-01", activity: "run", minutes: 0 })).toThrow();
    expect(() => cardio("t1@x.com", { date: "2026-12-01", activity: "run", minutes: 30, effort: 6 })).toThrow();
    expect(() => cardio("t1@x.com", { date: ddcore.utils.addDays(ddcore.utils.nowdate(), 1), activity: "run", minutes: 30 })).toThrow();
    const c = cardio("t1@x.com", { date: "2026-12-01", activity: "volleyball", minutes: 90, effort: 4 });
    expect(c.minutes).toBe(90);
    // more than one on the same day is fine (a walk and volleyball)
    expect(cardio("t1@x.com", { date: "2026-12-01", activity: "walk", minutes: 20 }).activity).toBe("walk");
  });
});

describe("ownership", () => {
  it("refuses a user other than the session's", () => {
    trainee("t1@x.com"); trainee("t2@x.com");
    expect(() => as("t1@x.com", () => mirrorAs("t2@x.com"))).toThrow();
  });

  it("loadOwned refuses another trainee's document", () => {
    trainee("t1@x.com"); trainee("t2@x.com");
    const w = workout("t1@x.com", "A", 1);
    expect(as("t1@x.com", () => loadOwned("Workout", w.id)).code).toBe("A");
    expect(() => as("t2@x.com", () => loadOwned("Workout", w.id))).toThrow();
  });
});

function mirrorAs(other: string) {
  return ddcore.newDoc("Body Measurement", { user: other, date: "2026-01-01", weight_kg: 80 } as any).insert(SYSTEM);
}
