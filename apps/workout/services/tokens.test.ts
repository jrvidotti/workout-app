import "@ddcore/sdk/test";
import { trainee } from "../lib/test_fixtures";
import { create, list, revoke } from "./tokens";
import { userForToken, hashToken } from "../lib/tokens";

const call = (fn: any, args: any = {}) => (fn.fn ?? fn.handler ?? fn)(args, {});
const as = (u: string, fn: () => any) => ddcore.test.asUser(u, fn);

describe("MCP tokens", () => {
  it("shows the token once and keeps only its hash", () => {
    trainee("k@x.com");
    const t = as("k@x.com", () => call(create, { label: "Claude" }));
    expect(t.token.length >= 40).toBe(true);
    expect(t.url.endsWith("/api/method/workout.services.mcp.serve/" + t.token)).toBe(true);
    const stored = ddcore.db.getValue("MCP Token", t.id, "token_hash");
    expect(stored).toBe(hashToken(t.token));
    expect(stored !== t.token).toBe(true);
    const l = as("k@x.com", () => call(list));
    expect(l.length).toBe(1);
    expect(l[0].label).toBe("Claude");
    expect("token_hash" in l[0] || "token" in l[0]).toBe(false);
  });

  it("resolves the owner until it is revoked", () => {
    trainee("k@x.com");
    const t = as("k@x.com", () => call(create, { label: "Claude" }));
    expect(userForToken(t.token)).toBe("k@x.com");
    expect(userForToken("wrong")).toBe(null);
    expect(userForToken("")).toBe(null);
    as("k@x.com", () => call(revoke, { id: t.id }));
    expect(userForToken(t.token)).toBe(null);
  });

  it("keeps another trainee from revoking or listing it", () => {
    trainee("k@x.com"); trainee("o@x.com");
    const t = as("k@x.com", () => call(create, {}));
    expect(() => as("o@x.com", () => call(revoke, { id: t.id }))).toThrow();
    expect(as("o@x.com", () => call(list)).length).toBe(0);
  });
});
