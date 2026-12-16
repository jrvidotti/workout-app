import "@ddcore/sdk/test";
import { muscleBalance } from "./muscles";
import { ageOn, bmi } from "./profile";

describe("muscleBalance", () => {
  it("weighs sets: 1 per primary muscle, 0.5 per secondary, leaves time out", () => {
    const r = muscleBalance([
      { code: "A", title: "Peito", items: [
        { name: "Supino", kind: "strength", sets: 4, primary_muscles: ["chest"], secondary_muscles: ["triceps", "shoulders"] },
        { name: "Esteira", kind: "time", minutes: 12 },
      ] },
      { code: "B", title: "Costas", items: [
        { name: "Remada", kind: "strength", sets: 3, primary_muscles: ["middle back"], secondary_muscles: ["biceps", "lats"] },
        { name: "Sem músculo", kind: "strength", sets: 3 },
      ] },
    ]);
    expect(r.workouts[0].muscles).toEqual([
      { muscle: "chest", sets: 4, share: 50 },
      { muscle: "shoulders", sets: 2, share: 25 },
      { muscle: "triceps", sets: 2, share: 25 },
    ]);
    expect(r.total.map((m: any) => m.muscle)).toEqual(["chest", "middle back", "shoulders", "triceps", "biceps", "lats"]);
    expect(r.total[0]).toEqual({ muscle: "chest", sets: 4, share: 28.6 });
    expect(r.missing).toEqual(["B: Sem músculo"]);
  });

  it("ignores unknown names and a muscle repeated as secondary", () => {
    const r = muscleBalance([{ code: "A", title: "x", items: [{ kind: "strength", sets: 2, primary_muscles: ["chest", "peito"], secondary_muscles: ["chest"] }] }]);
    expect(r.total).toEqual([{ muscle: "chest", sets: 2, share: 100 }]);
  });
});

describe("profile math", () => {
  it("counts whole years and rounds the BMI to one decimal", () => {
    expect(ageOn("1980-12-17", "2026-12-16")).toBe(45);
    expect(ageOn("1980-12-16", "2026-12-16")).toBe(46);
    expect(bmi(82.5, 178)).toBe(26);
    expect(bmi(70, 175)).toBe(22.9);
  });
});
