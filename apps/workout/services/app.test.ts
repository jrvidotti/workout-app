import "@ddcore/sdk/test";
import { trainee, workout, SYSTEM } from "../lib/test_fixtures";
import {
  overview, startSession, saveSession, finishSession, abandonSession, getSession, listSessions,
  saveMeasurement, listMeasurements, markChangesSeen, saveProfile, progress, deleteSession, deleteMeasurement, saveCardio, deleteCardio, listCardio,
  saveMeasurementPhoto, measurementPhoto, removeMeasurementPhoto, saveExerciseNote,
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

  it("records the warm-up as done in one go, and takes it back", () => {
    const { a } = setup();
    as("s@x.com", () => {
      const s = call(startSession, { workout: a.id, client_id: "w1" });
      expect(s.warmup_done_at).toBe(null);
      let r = call(saveSession, { session: s.id, sets: [], warmup_done_at: "2026-12-17T21:00:00Z" });
      expect(r.warmup_done_at).toBeTruthy();
      r = call(saveSession, { session: s.id, sets: [] });
      expect(r.warmup_done_at).toBeTruthy();
      r = call(saveSession, { session: s.id, sets: [], warmup_done_at: null });
      expect(r.warmup_done_at).toBe(null);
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

describe("profile", () => {
  it("saves, clears and shows age and BMI from the newest weight", () => {
    setup();
    as("s@x.com", () => {
      expect(call(overview).profile.bmi).toBe(null);
      call(saveMeasurement, { date: ddcore.utils.addDays(ddcore.utils.nowdate(), -10), weight_kg: 90 });
      call(saveMeasurement, { date: ddcore.utils.nowdate(), weight_kg: 82.5 });
      const p = call(saveProfile, { birth_date: "1980-01-15", sex: "male", height_cm: 178, fitness_level: "intermediate", daily_routine: "seated", training_days: 5, notes: "joelho" });
      expect(p.age >= 46).toBe(true);
      expect(p.bmi).toBe(26);
      expect(p.sex).toBe("male");
      const q = call(saveProfile, { notes: "", training_days: null });
      expect(q.notes).toBe(null);
      expect(q.training_days).toBe(null);
      expect(q.height_cm).toBe(178);
      expect(call(overview).profile.fitness_level).toBe("intermediate");
    });
  });

  it("refuses a value outside the choices and a too short height", () => {
    setup();
    as("s@x.com", () => {
      expect(() => call(saveProfile, { sex: "x" })).toThrow();
      expect(() => call(saveProfile, { height_cm: 50 })).toThrow();
      expect(() => call(saveProfile, { birth_date: ddcore.utils.nowdate() })).toThrow();
    });
  });

  it("keeps one profile per person", () => {
    setup(); trainee("o@x.com");
    as("s@x.com", () => call(saveProfile, { height_cm: 170 }));
    as("o@x.com", () => expect(call(overview).profile.height_cm).toBe(null));
    as("s@x.com", () => expect(call(saveProfile, { height_cm: 171 }).height_cm).toBe(171));
  });
});

describe("progress", () => {
  it("counts finished sessions per week, this week last", () => {
    const { a } = setup();
    as("s@x.com", () => {
      const s = call(startSession, { workout: a.id, client_id: "p1" });
      call(finishSession, { session: s.id, difficulty: 3 });
      const r = call(progress, { weeks: 8 });
      expect(r.weeks.length).toBe(8);
      expect(r.weeks[7].sessions).toBe(1);
      expect(r.weeks[0].sessions).toBe(0);
    });
  });
});

describe("overview muscles", () => {
  it("adds up the plan's muscles per workout and in total", () => {
    trainee("s@x.com");
    workout("s@x.com", "A", 1, { items: [{ exercise_id: "Pushups", name: "Flexão", kind: "strength", sets: 2, reps: "12", primary_muscles: ["chest"], secondary_muscles: ["triceps"] }] });
    as("s@x.com", () => {
      const m = call(overview).muscles;
      expect(m.workouts[0].muscles).toEqual([{ muscle: "chest", sets: 2, share: 66.7 }, { muscle: "triceps", sets: 1, share: 33.3 }]);
      expect(m.total.length).toBe(2);
    });
  });
});

describe("deleteSession", () => {
  it("removes a finished workout, its sets, and the rotation goes back to it", () => {
    const { a, b } = setup();
    as("s@x.com", () => {
      const sa = call(startSession, { workout: a.id, client_id: "d1", started_at: iso(2 * H) });
      call(finishSession, { session: sa.id, difficulty: 3 });
      const sb = call(startSession, { workout: b.id, client_id: "d2", started_at: iso(1 * H) });
      call(finishSession, { session: sb.id, difficulty: 3 });
      expect(call(overview).next).toBe(a.id);
      expect(call(deleteSession, { session: sb.id })).toEqual({ ok: true });
      expect(call(listSessions).map((x: any) => x.id)).toEqual([sa.id]);
      expect(ddcore.db.exists("Workout Session", sb.id)).toBeFalsy();
      expect(ddcore.db.getAll("Session Set" as any, { filters: [["parent", "=", sb.id]] } as any).length).toBe(0);
      expect(call(overview).next).toBe(b.id);
    });
  });

  it("refuses a workout still under way and another person's workout", () => {
    const { a } = setup();
    trainee("t@x.com");
    let id = "";
    as("s@x.com", () => {
      id = call(startSession, { workout: a.id, client_id: "d3" }).id;
      let err: any = null;
      try { call(deleteSession, { session: id }); } catch (e) { err = e; }
      expect(err && err.extra && err.extra.code).toBe("session_open");
      call(finishSession, { session: id, difficulty: 2 });
    });
    as("t@x.com", () => {
      expect(() => call(deleteSession, { session: id })).toThrow();
    });
    expect(ddcore.db.exists("Workout Session", id)).toBeTruthy();
  });
});

describe("deleteMeasurement", () => {
  it("removes one day's measurements and leaves the others", () => {
    setup();
    as("s@x.com", () => {
      call(saveMeasurement, { date: "2026-12-01", weight_kg: 90 });
      call(saveMeasurement, { date: "2026-12-02", weight_kg: 89, waist_cm: 99 });
      expect(call(deleteMeasurement, { date: "2026-12-01" })).toEqual({ ok: true });
      expect(call(listMeasurements, {}).map((m: any) => m.date)).toEqual(["2026-12-02"]);
    });
  });

  it("refuses a day without measurements and another person's day", () => {
    setup();
    trainee("t@x.com");
    as("s@x.com", () => { call(saveMeasurement, { date: "2026-12-03", weight_kg: 80 }); });
    as("t@x.com", () => {
      expect(() => call(deleteMeasurement, { date: "2026-12-03" })).toThrow();
      expect(() => call(deleteMeasurement, { date: "" })).toThrow();
    });
    as("s@x.com", () => { expect(call(listMeasurements, {}).length).toBe(1); });
  });
});

// A 2x2 JPEG, enough for the image check.
const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDgqKKK8M/VD//Z";
const filesOf = (id: string) => ddcore.db.getAll("File", {
  fields: ["id", "file_url", "is_private"], filters: [["attached_to_doctype", "=", "Body Measurement"], ["attached_to_id", "=", id]],
} as any) as any[];
const photos = (m: any) => [m.front_photo, m.side_photo];
const measurementId = (user: string, date: string) => (ddcore.db.getAll("Body Measurement", {
  fields: ["id"], filters: [["user", "=", user], ["date", "=", date]], limit: 1,
} as any) as any[])[0]?.id;

describe("measurement photos", () => {
  it("keeps a private front and side photo on the day, and gives them back only to their owner", () => {
    setup();
    trainee("t@x.com");
    as("s@x.com", () => {
      call(saveMeasurement, { date: "2026-12-01", weight_kg: 90 });
      expect(photos(call(listMeasurements, {})[0])).toEqual([false, false]);
      const saved = call(saveMeasurementPhoto, { date: "2026-12-01", kind: "front", content_base64: JPEG, content_type: "image/jpeg" });
      expect([saved.date, ...photos(saved)]).toEqual(["2026-12-01", true, false]);
      call(saveMeasurementPhoto, { date: "2026-12-01", kind: "side", content_base64: JPEG, content_type: "image/jpeg" });
      expect(photos(call(listMeasurements, {})[0])).toEqual([true, true]);
      const p = call(measurementPhoto, { date: "2026-12-01", kind: "front" });
      expect(p.content_type).toBe("image/jpeg");
      expect(p.base64).toBe(JPEG);
    });
    const files = filesOf(measurementId("s@x.com", "2026-12-01"));
    expect(files.length).toBe(2);
    expect(files.every((f) => !!f.is_private && String(f.file_url).startsWith("/private/files/"))).toBe(true);
    as("t@x.com", () => {
      expect(() => call(measurementPhoto, { date: "2026-12-01", kind: "front" })).toThrow();
    });
  });

  it("replaces a photo without leaving the old file, and removes one", () => {
    setup();
    as("s@x.com", () => {
      call(saveMeasurement, { date: "2026-12-01", waist_cm: 100 });
      call(saveMeasurementPhoto, { date: "2026-12-01", kind: "front", content_base64: JPEG, content_type: "image/jpeg" });
      call(saveMeasurementPhoto, { date: "2026-12-01", kind: "front", content_base64: JPEG, content_type: "image/jpeg" });
    });
    const id = measurementId("s@x.com", "2026-12-01");
    expect(filesOf(id).length).toBe(1);
    as("s@x.com", () => {
      expect(photos(call(removeMeasurementPhoto, { date: "2026-12-01", kind: "front" }))).toEqual([false, false]);
      expect(() => call(measurementPhoto, { date: "2026-12-01", kind: "front" })).toThrow();
    });
    expect(filesOf(id).length).toBe(0);
  });

  it("refuses a day without measurements, an unknown kind, a file that is not an image and a large one", () => {
    setup();
    as("s@x.com", () => {
      expect(() => call(saveMeasurementPhoto, { date: "2026-12-05", kind: "front", content_base64: JPEG, content_type: "image/jpeg" })).toThrow();
      call(saveMeasurement, { date: "2026-12-05", weight_kg: 90 });
      expect(() => call(saveMeasurementPhoto, { date: "2026-12-05", kind: "back", content_base64: JPEG, content_type: "image/jpeg" })).toThrow();
      expect(() => call(saveMeasurementPhoto, { date: "2026-12-05", kind: "front", content_base64: "aGVsbG8=", content_type: "text/plain" })).toThrow();
      expect(() => call(saveMeasurementPhoto, { date: "2026-12-05", kind: "front", content_base64: "A".repeat(4 * 1024 * 1024), content_type: "image/jpeg" })).toThrow();
      expect(photos(call(listMeasurements, {})[0])).toEqual([false, false]);
    });
  });

  it("deletes the photos with the day's measurements", () => {
    setup();
    as("s@x.com", () => {
      call(saveMeasurement, { date: "2026-12-01", weight_kg: 90 });
      call(saveMeasurementPhoto, { date: "2026-12-01", kind: "front", content_base64: JPEG, content_type: "image/jpeg" });
    });
    const id = measurementId("s@x.com", "2026-12-01");
    expect(filesOf(id).length).toBe(1);
    as("s@x.com", () => { call(deleteMeasurement, { date: "2026-12-01" }); });
    expect(filesOf(id).length).toBe(0);
  });
});

describe("cardio", () => {
  it("logs cardio, lists it newest first, and counts it in the week", () => {
    setup();
    const today = ddcore.utils.nowdate();
    as("s@x.com", () => {
      const v = call(saveCardio, { date: today, activity: "volleyball", minutes: 90, effort: 4, note: "jogo bom", client_id: "c1" });
      expect({ ...v, id: undefined }).toEqual({ id: undefined, date: today, activity: "volleyball", minutes: 90, effort: 4, note: "jogo bom" });
      // the same client_id again (a retry from the phone) does not log it twice
      expect(call(saveCardio, { date: today, activity: "volleyball", minutes: 90, effort: 4, client_id: "c1" }).id).toBe(v.id);
      call(saveCardio, { date: ddcore.utils.addDays(today, -1), activity: "walk", minutes: 30, client_id: "c2" });
      const list = call(listCardio, {});
      expect(list.map((c: any) => c.activity)).toEqual(["volleyball", "walk"]);
      const ov = call(overview);
      expect(ov.cardio_week.filter((c: any) => c.date === today).map((c: any) => c.activity)).toEqual(["volleyball"]);
      const p = call(progress, { weeks: 4 });
      expect(p.weeks[3].cardio).toBeGreaterThanOrEqual(1);
      expect(p.weeks[3].sessions).toBe(0);
    });
  });

  it("refuses a bad activity, and removes only the person's own cardio", () => {
    setup();
    trainee("t@x.com");
    let id = "";
    as("s@x.com", () => {
      expect(() => call(saveCardio, { activity: "swim", minutes: 30, client_id: "x" })).toThrow();
      id = call(saveCardio, { activity: "run", minutes: 25, effort: 3, client_id: "c3" }).id;
    });
    as("t@x.com", () => { expect(() => call(deleteCardio, { id })).toThrow(); });
    as("s@x.com", () => {
      expect(call(deleteCardio, { id })).toEqual({ ok: true });
      expect(call(listCardio, {}).length).toBe(0);
    });
  });
});

describe("exercise notes", () => {
  it("keeps one note per exercise, by id or by name, and an empty note removes it", () => {
    setup();
    as("s@x.com", () => {
      const n = call(saveExerciseNote, { exercise_id: "Barbell_Squat", name: "Agachamento", note: "  Banco na altura 4  " }).note;
      expect(n.note).toBe("Banco na altura 4");
      expect(n.exercise_key).toBe("Barbell_Squat");
      call(saveExerciseNote, { exercise_id: "Barbell_Squat", name: "Agachamento livre", note: "Joelho incomodou, subir só 2 kg" });
      call(saveExerciseNote, { exercise_id: null, name: "Prancha  Lateral", note: "30 s de cada lado" });
      const notes = call(overview).exercise_notes;
      expect(notes.length).toBe(2);
      const squat = notes.find((x: any) => x.exercise_key === "Barbell_Squat");
      expect(squat.note).toBe("Joelho incomodou, subir só 2 kg");
      expect(squat.exercise_name).toBe("Agachamento livre");
      expect(notes.some((x: any) => x.exercise_key === "name:prancha lateral")).toBe(true);
      expect(call(saveExerciseNote, { exercise_id: "Barbell_Squat", note: "" }).note).toBe(null);
      expect(call(overview).exercise_notes.length).toBe(1);
      expect(() => call(saveExerciseNote, { note: "sem exercício" })).toThrow();
    });
  });

  it("keeps each person's notes to themselves", () => {
    setup();
    trainee("t@x.com");
    as("s@x.com", () => call(saveExerciseNote, { exercise_id: "Pushups", name: "Flexão", note: "mãos mais abertas" }));
    as("t@x.com", () => {
      expect(call(overview).exercise_notes).toEqual([]);
      call(saveExerciseNote, { exercise_id: "Pushups", name: "Flexão", note: "minha" });
    });
    as("s@x.com", () => expect(call(overview).exercise_notes[0].note).toBe("mãos mais abertas"));
  });
});
