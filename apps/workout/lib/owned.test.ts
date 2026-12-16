import "@ddcore/sdk/test";
import { traineeMethod } from "./owned";
import { syncTrainees } from "./trainees";

const call = (fn: any, args: any = {}) => (fn.fn ?? fn.handler ?? fn)(args, {});

describe("traineeMethod", () => {
  it("refuses a Website User without the Trainee role", () => {
    ddcore.newDoc("User", { email: "w@x.com", full_name: "w", user_type: "Website User" } as any).insert({ ignorePermissions: true } as any);
    const m = traineeMethod(() => "ok");
    expect(() => ddcore.test.asUser("w@x.com", () => call(m))).toThrow();
  });

  it("lets a Trainee in", () => {
    syncTrainees("t@x.com");
    const m = traineeMethod(() => "ok");
    expect(ddcore.test.asUser("t@x.com", () => call(m))).toBe("ok");
  });
});
