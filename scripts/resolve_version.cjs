const fs = require("fs");
const { execFileSync } = require("child_process");

function parseSemver(raw) {
  const match = String(raw).trim().replace(/^v/, "").match(/^(\d+)\.(\d+)\.(\d+)$/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function compareSemver(left, right) {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function formatSemver(parts) {
  return `${parts[0]}.${parts[1]}.${parts[2]}`;
}

function resolveVersion(ref, packageVersion, tagNames) {
  const tagMatch = String(ref || "").trim().match(/^refs\/tags\/v(\d+\.\d+\.\d+)$/);
  if (tagMatch) {
    return parseSemver(tagMatch[1]);
  }
  let highest = parseSemver(packageVersion) || [0, 1, 0];
  for (const name of tagNames) {
    const parsed = parseSemver(name);
    if (parsed && compareSemver(parsed, highest) > 0) {
      highest = parsed;
    }
  }
  const taken = tagNames.includes(`v${formatSemver(highest)}`);
  return taken ? [highest[0], highest[1], highest[2] + 1] : highest;
}

function main() {
  execFileSync("git", ["fetch", "--tags", "--force"], { stdio: "inherit" });
  const tagNames = execFileSync("git", ["tag", "--list", "v*"], { encoding: "utf8" }).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const packageVersion = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
  const parts = resolveVersion(process.env.GITHUB_REF, packageVersion, tagNames);
  const version = formatSemver(parts);
  const code = parts[0] * 10000 + parts[1] * 100 + parts[2];
  const lines = `version=${version}\ntag=v${version}\ncode=${code}\n`;
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, lines);
  }
  process.stdout.write(lines);
}

if (require.main === module) {
  main();
}

module.exports = { parseSemver, compareSemver, formatSemver, resolveVersion };
