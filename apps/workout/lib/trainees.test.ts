import "@ddcore/sdk/test";
import { syncTrainees } from "./trainees";

const user = (email: string): any => ddcore.getDoc("User", ddcore.db.exists("User", email) as string, { ignorePermissions: true });

describe("syncTrainees", () => {
  it("creates an enabled Website User with the Trainee role for each address", () => {
    expect(syncTrainees("a@x.com, B@x.com")).toEqual(["a@x.com", "b@x.com"]);
    for (const e of ["a@x.com", "b@x.com"]) {
      const u = user(e);
      expect(u.user_type).toBe("Website User");
      expect(!!u.enabled).toBe(true);
      expect(u.roles.map((r: any) => r.role)).toContain("Trainee");
    }
  });

  it("is idempotent", () => {
    syncTrainees("a@x.com b@x.com");
    expect(syncTrainees("a@x.com;b@x.com")).toEqual(["a@x.com", "b@x.com"]);
    expect(ddcore.db.count("User", [["email", "in", ["a@x.com", "b@x.com"]]] as any)).toBe(2);
  });

  it("returns nothing for an empty list and skips invalid addresses", () => {
    expect(syncTrainees(null)).toEqual([]);
    expect(syncTrainees("")).toEqual([]);
    expect(syncTrainees("not-an-email, c@x.com")).toEqual(["c@x.com"]);
  });

  it("re-enables a disabled trainee", () => {
    syncTrainees("d@x.com");
    ddcore.db.setValue("User", ddcore.db.exists("User", "d@x.com") as string, "enabled", 0);
    syncTrainees("d@x.com");
    expect(!!user("d@x.com").enabled).toBe(true);
  });
});
