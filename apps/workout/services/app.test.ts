import "@ddcore/sdk/test";
import { trainee, workout, SYSTEM } from "../lib/test_fixtures";
import {
  overview, startSession, saveSession, finishSession, abandonSession, getSession, listSessions,
  saveMeasurement, listMeasurements, markChangesSeen,
} from "./app";

const call = (fn: any, args: any = {}) => (fn.fn ?? fn.handler ?? fn)(args, {});
const as = (u: string, fn: () => any) => ddcore.test.asUser(u, fn);
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const H = 3600 * 1000;

function setup() {
  trainee("s@x.com");
  const a = workout("s@x.com", "A", 1);
  const b = workout("s@x.com", "B", 2, { items: [{ name: "Esteira", kind: "time", minutes: 15 }] });
  return { a, b };
}

describe("startSession", () => {
  it("copies the plan into sets and is idempotent by client_id", () => {
    const { a, b } = setup();
    as("s@x.com", () => {
      const s = call(startSession, { workout: a.id, client_id: "k1" });
      expect(s.status).toBe("In Progress");
      expect(s.workout_code).toBe("A");
      expect(s.sets.length).toBe(5);
      const squat = s.sets.filter((r: any) => r.item_key === a.items[0].item_key);
      expect(squat.map((r: any) => r.set_no)).toEqual([1, 2, 3]);
      expect(squat[0].planned_reps).toBe("10");
      expect(squat[0].planned_load_kg).toBe(40);
      expect(call(startSession, { workout: a.id, client_id: "k1" }).id).toBe(s.id);
      call(abandonSession, { session: s.id });
      const t = call(startSession, { workout: b.id, client_id: "k2" });
      expect(t.sets.length).toBe(1);
      expect(t.sets[0].kind).toBe("time");
      expect(t.sets[0].planned_reps == null).toBe(true);
    });
  });

  it("refuses a second open session", () => {
    const { a } = setup();
    as("s@x.com", () => {
      call(startSession, { workout: a.id, client_id: "k1" });
      let err: any = null;
      try { call(startSession, { workout: a.id, client_id: "k2" }); } catch (e) { err = e; }
      expect(err).toBeTruthy();
      expect(err.extra && err.extra.code).toBe("session_open");
    });
  });

  it("accepts a start up to 24 hours back and refuses older", () => {
    const { a } = setup();
    as("s@x.com", () => {
      expect(() => call(startSession, { workout: a.id, client_id: "old", started_at: iso(30 * H) })).toThrow();
      const s = call(startSession, { workout: a.id, client_id: "k1", started_at: iso(2 * H) });
      expect(Math.abs(Date.parse(s.started_at) - (Date.now() - 2 * H)) < 5000).toBe(true);
    });
  });

  it("takes a start from a phone whose clock runs ahead as starting now", () => {
    const { a } = setup();
    as("s@x.com", () => {
      const s = call(startSession, { workout: a.id, client_id: "ahead", started_at: iso(-20 * 60 * 1000) });
      expect(Math.abs(Date.parse(s.started_at) - Date.now()) < 5000).toBe(true);
    });
  });

  it("dates the session in the site's time zone", () => {
    const { a } = setup();
    const s = as("s@x.com", () => call(startSession, { workout: a.id, client_id: "tz" }));
    // started now: the date is the site's today
    expect(s.date).toBe(ddcore.utils.nowdate());
  });
});

describe("saveSession and finishSession", () => {
  it("saves by item_key and set_no, twice without duplicates, even after the plan is reordered", () => {
    const { a } = setup();
    as("s@x.com", () => {
      const s = call(startSession, { workout: a.id, client_id: "k1" });
      const key = a.items[0].item_key;
      const payload = { session: s.id, sets: [{ item_key: key, set_no: 2, reps_done: 9, load_kg_done: 42.5, done: true }, { item_key: "nope", set_no: 1, done: true }] };
      call(saveSession, payload);
      const w = ddcore.getDoc("Workout", a.id, SYSTEM) as any;
      w.items = [w.items[1], w.items[0]];
      w.save(SYSTEM);
      const r = call(saveSession, payload);
      expect(r.sets.length).toBe(5);
      const row = r.sets.find((x: any) => x.item_key === key && x.set_no === 2);
      expect(row.reps_done).toBe(9);
      expect(row.load_kg_done).toBe(42.5);
      expect(!!row.done).toBe(true);
      expect(row.done_at).toBeTruthy();
      expect(r.sets.filter((x: any) => x.done).length).toBe(1);
    });
  });

  it("finishes with a difficulty from 1 to 5 and moves the rotation on", () => {
    const { a, b } = setup();
    as("s@x.com", () => {
      expect(call(overview).next).toBe(a.id);
      const s = call(startSession, { workout: a.id, client_id: "k1", started_at: iso(H) });
      expect(call(overview).open.id).toBe(s.id);
      expect(() => call(finishSession, { session: s.id, difficulty: 6 })).toThrow();
      const f = call(finishSession, { session: s.id, difficulty: 4, note: "pesado" });
      expect(f.started_at).toBe(s.started_at);
      expect(f.status).toBe("Done");
      expect(f.difficulty).toBe(4);
      expect(f.duration_sec > 3000).toBe(true);
      expect(call(finishSession, { session: s.id, difficulty: 4 }).status).toBe("Done");
      const o = call(overview);
      expect(o.next).toBe(b.id);
      expect(o.open).toBe(null);
      expect(o.week.map((d: any) => d.code)).toEqual(["A"]);
      expect(call(listSessions).length).toBe(1);
    });
  });

  it("keeps another trainee out", () => {
    const { a } = setup();
    trainee("o@x.com");
    const s = as("s@x.com", () => call(startSession, { workout: a.id, client_id: "k1" }));
    expect(() => as("o@x.com", () => call(getSession, { session: s.id }))).toThrow();
    expect(() => as("o@x.com", () => call(startSession, { workout: a.id, client_id: "k9" }))).toThrow();
  });
});

describe("a session born offline", () => {
  it("is saved and finished by its client_id, never another trainee's", () => {
    const { a } = setup();
    trainee("o@x.com");
    as("s@x.com", () => {
      const s = call(startSession, { workout: a.id, client_id: "off-1", started_at: iso(H) });
      const key = s.sets[0].item_key;
      const saved = call(saveSession, { client_id: "off-1", sets: [{ item_key: key, set_no: 1, reps_done: 9, done: true }] });
      expect(saved.id).toBe(s.id);
      expect(saved.sets[0].reps_done).toBe(9);
      const done = call(finishSession, { client_id: "off-1", difficulty: 3 });
      expect(done.status).toBe("Done");
      expect(done.duration_sec > 3500).toBe(true);
    });
    as("o@x.com", () => {
      expect(() => call(saveSession, { client_id: "off-1", sets: [] })).toThrow();
      expect(() => call(finishSession, { client_id: "off-1", difficulty: 3 })).toThrow();
    });
  });
});

describe("overview last_loads", () => {
  it("gives each exercise the loads of its newest finished session, by set", () => {
    const { a } = setup();
    as("s@x.com", () => {
      const k = a.items[0].item_key;
      const s1 = call(startSession, { workout: a.id, client_id: "l1", started_at: iso(3 * H) });
      call(saveSession, { session: s1.id, sets: [
        { item_key: k, set_no: 1, reps_done: 10, load_kg_done: 40, done: true },
        { item_key: k, set_no: 2, reps_done: 10, load_kg_done: 42.5, done: true },
      ] });
      call(finishSession, { session: s1.id, difficulty: 3 });
      const s2 = call(startSession, { workout: a.id, client_id: "l2", started_at: iso(2 * H) });
      call(saveSession, { session: s2.id, sets: [
        { item_key: k, set_no: 1, reps_done: 10, load_kg_done: 45, done: true },
        { item_key: k, set_no: 2, reps_done: 8, load_kg_done: 50, done: false },
      ] });
      call(finishSession, { session: s2.id, difficulty: 3 });
      // An open session does not count yet.
      const s3 = call(startSession, { workout: a.id, client_id: "l3" });
      call(saveSession, { session: s3.id, sets: [{ item_key: k, set_no: 1, reps_done: 10, load_kg_done: 99, done: true }] });
      const o = call(overview);
      expect(o.last_loads["Barbell_Squat"]).toEqual([45, null, null]);
      expect(o.last_loads["Pushups"]).toBeUndefined();
    });
  });

  it("is empty with no finished session", () => {
    setup();
    as("s@x.com", () => expect(call(overview).last_loads).toEqual({}));
  });
});

describe("overview with an empty plan", () => {
  it("has no next workout", () => {
    trainee("e@x.com");
    const o = as("e@x.com", () => call(overview));
    expect(o.next).toBe(null);
    expect(o.plan.workouts).toEqual([]);
  });
});

describe("measurements and plan changes", () => {
  it("updates the same date and lists them", () => {
    setup();
    as("s@x.com", () => {
      call(saveMeasurement, { date: "2026-12-01", weight_kg: 90 });
      call(saveMeasurement, { date: "2026-12-01", weight_kg: 89.5, waist_cm: 100 });
      const l = call(listMeasurements, {});
      expect(l.length).toBe(1);
      expect(l[0].weight_kg).toBe(89.5);
      expect(l[0].waist_cm).toBe(100);
    });
  });

  it("shows unseen plan changes until they are marked seen", () => {
    const { a } = setup();
    const c = ddcore.newDoc("Plan Change", { user: "s@x.com", workout: a.id, summary: "Trocou supino", reason: "ombro" } as any).insert(SYSTEM);
    as("s@x.com", () => {
      expect(call(overview).changes.map((x: any) => x.id)).toEqual([c.id]);
      call(markChangesSeen, { ids: [c.id] });
      expect(call(overview).changes).toEqual([]);
    });
  });
});
