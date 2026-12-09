import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

describe("App version", (): void => {
  it("is injected at build time and is a semantic version", (): void => {
    expect(__APP_VERSION__).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("falls back to package.json when APP_VERSION is not set", (): void => {
    if (process.env.APP_VERSION) return;
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
    expect(__APP_VERSION__).toBe(pkg.version);
  });
});
