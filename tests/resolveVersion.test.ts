import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const requireCjs = createRequire(import.meta.url);
const { resolveVersion } = requireCjs("../scripts/resolve_version.cjs") as {
  resolveVersion: (ref: string | undefined, packageVersion: string, tagNames: string[]) => number[];
};

describe("resolveVersion", (): void => {
  const cases: Array<[string, string | undefined, string, string[], number[]]> = [
    ["tag push wins", "refs/tags/v1.2.3", "0.1.0", ["v0.9.0"], [1, 2, 3]],
    ["package ahead of tags is used as is", "refs/heads/main", "0.2.0", ["v0.1.20"], [0, 2, 0]],
    ["package equal to existing tag bumps patch", "refs/heads/main", "0.2.0", ["v0.2.0"], [0, 2, 1]],
    ["tags ahead of package bump patch", "refs/heads/main", "0.1.3", ["v0.1.19", "v0.1.20"], [0, 1, 21]],
    ["no tags uses package", undefined, "0.1.3", [], [0, 1, 3]],
    ["garbage tags are ignored", "refs/heads/main", "0.1.3", ["vNext", "v1", "latest"], [0, 1, 3]],
    ["bad package version falls back to 0.1.0", "refs/heads/main", "banana", [], [0, 1, 0]],
    ["numeric not lexical ordering", "refs/heads/main", "0.1.3", ["v0.1.9", "v0.1.10"], [0, 1, 11]]
  ];

  for (const [label, ref, pkg, tags, expected] of cases) {
    it(label, (): void => {
      expect(resolveVersion(ref, pkg, tags)).toEqual(expected);
    });
  }
});
