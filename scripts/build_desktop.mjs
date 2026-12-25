import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_BINARY_BYTES = 12 * 1024 * 1024;
const SKIP_WEB = process.argv.includes("--skip-web");
const RUN_SELF_TEST = process.argv.includes("--self-test");

function runCommand(cmd, args) {
  execFileSync(cmd, args, { cwd: ROOT, stdio: "inherit" });
}

if (!SKIP_WEB) {
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  runCommand(npmCmd, ["run", "build"]);
}

runCommand("cargo", ["build", "--release", "-p", "openrecipebook-desktop"]);

const binName = process.platform === "win32" ? "OpenRecipeBook.exe" : "OpenRecipeBook";
const builtPath = path.join(ROOT, "target", "release", binName);
const stat = fs.statSync(builtPath);
process.stdout.write(`Built ${builtPath} (${stat.size} bytes)\n`);

if (stat.size > MAX_BINARY_BYTES) {
  throw new Error(`Desktop binary exceeds 12 MB budget: ${stat.size} bytes`);
}

if (RUN_SELF_TEST) {
  const output = execFileSync(builtPath, ["--self-test"], { cwd: ROOT, encoding: "utf-8" });
  const parsed = JSON.parse(output.trim());
  if (!parsed.ok || parsed.app !== "OpenRecipeBook") {
    throw new Error(`Desktop self-test failed: ${output}`);
  }
  process.stdout.write(`Desktop self-test passed: ${output.trim()}\n`);
}
