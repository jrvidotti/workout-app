import "@ddcore/sdk/test";
import { siteDate, siteStamp, parseInstant, mondayOf, siteOffsetMin } from "./dates";

describe("dates", () => {
  it("puts a UTC instant on Cuiabá's clock", () => {
    expect(siteOffsetMin()).toBe(-240);
    const ms = parseInstant("2026-12-16T02:30:00Z", "x");
    expect(siteDate(ms)).toBe("2026-12-15");
    expect(siteStamp(ms)).toBe("2026-12-15 22:30:00");
  });
  it("refuses a time without an offset", () => {
    expect(() => parseInstant("2026-12-16 02:30:00", "x")).toThrow();
  });
  it("finds the Monday of a week", () => {
    expect(mondayOf("2026-12-16")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
  });
});
