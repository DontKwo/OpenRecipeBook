const fs = require("fs");
const path = require("path");
const os = require("os");
const assert = require("assert");
const http = require("http");
const { spawn, execFileSync } = require("child_process");

const EXE_PATH = path.resolve(__dirname, "..", "build", "OpenRecipeBook.exe");

function httpRequest(url, method = "GET", bodyObj = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const bodyText = bodyObj !== null ? JSON.stringify(bodyObj) : null;
    const headers = bodyText
      ? {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyText),
          ...extraHeaders
        }
      : { ...extraHeaders };
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname,
        method,
        headers
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8")
          });
        });
      }
    );
    req.on("error", reject);
    if (bodyText) req.write(bodyText);
    req.end();
  });
}

async function waitForServer(child) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for desktop exe server. stdout=${stdout} stderr=${stderr}`));
    }, 10000);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      const match = /READY\s+(http:\/\/127\.0\.0\.1:\d+\/)/.exec(stdout);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Desktop exe exited early with code ${code}. stderr=${stderr}`));
    });
  });
}

async function run() {
  assert.ok(fs.existsSync(EXE_PATH), `Missing executable at ${EXE_PATH}`);

  const selfTestOut = execFileSync(EXE_PATH, ["--self-test"], { encoding: "utf8" });
  assert.ok(selfTestOut.includes("SELF_TEST_OK"), "Executable --self-test must pass");

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "orb-exe-test-"));
  const dataDir = path.join(tempRoot, "host-config");
  const storageDir = path.join(tempRoot, "recipes");

  const child = spawn(
    EXE_PATH,
    ["--headless-server", "0", `--data-dir=${dataDir}`, `--storage-dir=${storageDir}`],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  try {
    const baseUrl = await waitForServer(child);

    // 1. Verify embedded index.html serves with injected window.nativeApi
    const indexRes = await httpRequest(baseUrl);
    assert.strictEqual(indexRes.status, 200);
    assert.ok(indexRes.body.includes("window.nativeApi"), "index.html must inject window.nativeApi");
    assert.ok(indexRes.body.includes("isDesktop:true"), "nativeApi must mark isDesktop:true");

    // 2. Write a .recipe.json file directly to disk via native endpoint
    const sampleRecipe = {
      format: "openrecipebook-recipe",
      version: 1,
      exportedAt: "2026-11-17T00:00:00.000Z",
      recipe: {
        id: "rec-test-1",
        title: "Skillet Cornbread",
        servings: 8
      }
    };
    const writeRes = await httpRequest(`${baseUrl}api/native/write-file`, "POST", {
      filename: "skillet-cornbread__rec-test-1.recipe.json",
      content: JSON.stringify(sampleRecipe, null, 2)
    });
    const writeJson = JSON.parse(writeRes.body);
    assert.strictEqual(writeJson.ok, true);
    assert.ok(fs.existsSync(path.join(storageDir, "skillet-cornbread__rec-test-1.recipe.json")));

    // 3. Path traversal sanitization check
    await httpRequest(`${baseUrl}api/native/write-file`, "POST", {
      filename: "../../outside.recipe.json",
      content: "{}"
    });
    assert.strictEqual(fs.existsSync(path.join(tempRoot, "outside.recipe.json")), false);

    // 4. Inspect storage-info
    const infoRes = await httpRequest(`${baseUrl}api/native/storage-info`);
    const infoJson = JSON.parse(infoRes.body);
    assert.strictEqual(infoJson.ok, true);
    assert.strictEqual(infoJson.platform, "desktop");
    assert.strictEqual(infoJson.storagePath, storageDir);
    assert.strictEqual(infoJson.canOpenSystemFolder, true);
    assert.strictEqual(infoJson.canChooseFolder, true);
    const cornbread = infoJson.files.find((f) => f.recipeId === "rec-test-1");
    assert.ok(cornbread, "storage-info must list written recipe file with metadata");
    assert.strictEqual(cornbread.recipeTitle, "Skillet Cornbread");

    // 5. Read back file contents
    const readRes = await httpRequest(`${baseUrl}api/native/read-file`, "POST", {
      filename: "skillet-cornbread__rec-test-1.recipe.json"
    });
    const readJson = JSON.parse(readRes.body);
    assert.strictEqual(readJson.ok, true);
    assert.ok(readJson.content.includes("Skillet Cornbread"));

    // 6. Delete file
    const delRes = await httpRequest(`${baseUrl}api/native/delete-file`, "POST", {
      filename: "skillet-cornbread__rec-test-1.recipe.json"
    });
    assert.strictEqual(JSON.parse(delRes.body).ok, true);
    assert.strictEqual(fs.existsSync(path.join(storageDir, "skillet-cornbread__rec-test-1.recipe.json")), false);

    // 7. Transfer files from an external old folder into active storageDir
    const oldFolder = path.join(tempRoot, "old-recipes");
    fs.mkdirSync(oldFolder, { recursive: true });
    fs.writeFileSync(
      path.join(oldFolder, "transferred__rec-xfer-1.recipe.json"),
      JSON.stringify({ id: "rec-xfer-1", title: "Transferred Recipe" }),
      "utf8"
    );
    const xferRes = await httpRequest(`${baseUrl}api/native/transfer-storage-files`, "POST", {
      fromPath: oldFolder,
      removeSource: true
    });
    const xferJson = JSON.parse(xferRes.body);
    assert.strictEqual(xferJson.ok, true);
    assert.strictEqual(xferJson.transferredCount, 1);
    assert.ok(fs.existsSync(path.join(storageDir, "transferred__rec-xfer-1.recipe.json")));
    assert.strictEqual(fs.existsSync(path.join(oldFolder, "transferred__rec-xfer-1.recipe.json")), false);

    // 8. Reject foreign Origin and foreign Host (B3), accept normal loopback request
    const normalRes = await httpRequest(`${baseUrl}api/native/storage-info`);
    assert.strictEqual(normalRes.status, 200);
    const foreignOriginRes = await httpRequest(
      `${baseUrl}api/native/write-file`,
      "POST",
      { filename: "blocked.recipe.json", content: "{}" },
      { Origin: "https://evil.example" } // noqa: 26
    );
    assert.strictEqual(foreignOriginRes.status, 403);
    assert.strictEqual(fs.existsSync(path.join(storageDir, "blocked.recipe.json")), false);
    const foreignHostRes = await httpRequest(
      `${baseUrl}api/native/storage-info`,
      "GET",
      null,
      { Host: "evil.example" }
    );
    assert.strictEqual(foreignHostRes.status, 403);
  } finally {
    child.kill();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }

  // 9. Stable port across two launches without explicit port (B1)
  const stableRoot = fs.mkdtempSync(path.join(os.tmpdir(), "orb-stable-"));
  const stableData = path.join(stableRoot, "host-config");
  const stableStore = path.join(stableRoot, "orb test ñ 日本");
  try {
    const launchOnce = async () => {
      const proc = spawn(
        EXE_PATH,
        ["--headless-server", `--data-dir=${stableData}`, `--storage-dir=${stableStore}`],
        { stdio: ["ignore", "pipe", "pipe"] }
      );
      try {
        return await waitForServer(proc);
      } finally {
        proc.kill();
        await new Promise((resolve) => proc.once("exit", resolve));
      }
    };
    const firstUrl = await launchOnce();
    const secondUrl = await launchOnce();
    assert.strictEqual(firstUrl, secondUrl);

    // 10. Verify spaced and non-ASCII storage-dir works over HTTP
    const unicodeChild = spawn(
      EXE_PATH,
      ["--headless-server", "0", `--data-dir=${stableData}`, `--storage-dir=${stableStore}`],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    try {
      const unicodeBase = await waitForServer(unicodeChild);
      const unicodeInfo = await httpRequest(`${unicodeBase}api/native/storage-info`);
      assert.strictEqual(unicodeInfo.status, 200);
      assert.strictEqual(JSON.parse(unicodeInfo.body).ok, true);
      const unicodeWrite = await httpRequest(`${unicodeBase}api/native/write-file`, "POST", {
        filename: "unicode-test__rec-uni-1.recipe.json",
        content: JSON.stringify({ id: "rec-uni-1", title: "Unicode Test" })
      });
      assert.strictEqual(JSON.parse(unicodeWrite.body).ok, true);
      assert.ok(fs.existsSync(path.join(stableStore, "unicode-test__rec-uni-1.recipe.json")));
    } finally {
      unicodeChild.kill();
      await new Promise((resolve) => unicodeChild.once("exit", resolve));
    }
  } finally {
    fs.rmSync(stableRoot, { recursive: true, force: true });
  }

  console.log("Desktop executable verification passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
