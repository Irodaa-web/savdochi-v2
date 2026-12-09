import { describe, expect, it } from "vitest";
import { isNativeApp, versionLess } from "@/lib/nativeApp";

describe("mobil ilova versiyasi", () => {
  it("semantik solishtirish", () => {
    expect(versionLess("1.0.0", "1.0.1")).toBe(true);
    expect(versionLess("1.2.9", "1.2.10")).toBe(true);
    expect(versionLess("1.2.10", "1.2.9")).toBe(false);
    expect(versionLess("2.0", "1.9.9")).toBe(false);
    expect(versionLess("1.0.0", "1.0.0")).toBe(false);
    expect(versionLess("1.0", "1.0.0")).toBe(false);
  });
  it("brauzerda (Capacitor yo'q) — ilova emas", () => {
    expect(isNativeApp()).toBe(false);
  });
});
