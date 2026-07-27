import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const rootDir = path.resolve(new URL("..", import.meta.url).pathname);
const dataDir = await mkdtemp(path.join(tmpdir(), "cvbuilder-smoke-"));
const port = String(19000 + Math.floor(Math.random() * 1000));
const baseUrl = `http://127.0.0.1:${port}`;
let cookie = "";

const server = spawn(process.execPath, ["server.mjs"], {
    cwd: rootDir,
    env: {
        ...process.env,
        CVBUILDER_DATA_DIR: dataDir,
        CVBUILDER_HOST: "127.0.0.1",
        CVBUILDER_PORT: port,
        CVBUILDER_ALLOW_REGISTRATION: "0"
    },
    stdio: ["ignore", "pipe", "pipe"]
});

let serverOutput = "";
server.stdout.on("data", chunk => {
    serverOutput += chunk.toString();
});
server.stderr.on("data", chunk => {
    serverOutput += chunk.toString();
});

async function cleanup() {
    server.kill("SIGTERM");
    await new Promise(resolve => server.once("exit", resolve));
    await rm(dataDir, { recursive: true, force: true });
}

async function request(pathname, options = {}) {
    const headers = {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(options.headers || {})
    };
    const response = await fetch(`${baseUrl}${pathname}`, {
        ...options,
        headers
    });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const contentType = response.headers.get("content-type") || "";
    const body = contentType.includes("application/json")
        ? await response.json()
        : await response.text();
    return { response, body };
}

try {
    for (let attempt = 0; attempt < 40; attempt += 1) {
        try {
            const { response } = await request("/api/health");
            if (response.ok) break;
        } catch {
            await new Promise(resolve => setTimeout(resolve, 100));
            continue;
        }
    }

    const appShell = await request("/");
    assert.equal(appShell.response.status, 200);
    assert.match(appShell.body, /id="toggle-ats-mode"/);
    assert.match(appShell.body, /id="ats-readiness-panel"/);

    const appScript = await request("/app.js");
    assert.equal(appScript.response.status, 200);
    assert.match(appScript.body, /function compileAtsLayout\(\)/);
    assert.match(appScript.body, /function createAtsPdfBlob\(\)/);
    assert.match(appScript.body, /function getAtsAvatarExportImage\(\)/);
    assert.match(appScript.body, /cv_ats/);

    const appStyles = await request("/styles.css");
    assert.equal(appStyles.response.status, 200);
    assert.match(appStyles.body, /\.paper-canvas\.ats-friendly/);

    const initialStatus = await request("/api/auth/status");
    assert.equal(initialStatus.response.status, 200);
    assert.equal(initialStatus.body.setupRequired, true);
    assert.equal(initialStatus.body.registrationAllowed, false);

    const setup = await request("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "supersecret", displayName: "Admin" })
    });
    assert.equal(setup.response.status, 201);
    assert.equal(setup.body.user.username, "admin");
    assert.match(cookie, /^cvbuilder_session=/);

    const blockedRegister = await request("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "user", password: "supersecret", displayName: "User" })
    });
    assert.equal(blockedRegister.response.status, 403);

    const badOrigin = await request("/api/versions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Origin: "https://example.invalid"
        },
        body: JSON.stringify({ name: "Bad", cv: {}, design: {} })
    });
    assert.equal(badOrigin.response.status, 403);

    const created = await request("/api/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Smoke",
            cv: { personal: { name: "Smoke User", role: "Tester" } },
            design: { template: "split-left", atsMode: true }
        })
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.body.name, "Smoke");

    const loaded = await request(`/api/versions/${encodeURIComponent(created.body.id)}`);
    assert.equal(loaded.response.status, 200);
    assert.equal(loaded.body.cv.personal.name, "Smoke User");
    assert.equal(loaded.body.design.atsMode, true);

    const logout = await request("/api/auth/logout", { method: "POST" });
    assert.equal(logout.response.status, 200);

    const afterLogout = await request("/api/versions");
    assert.equal(afterLogout.response.status, 401);
} catch (error) {
    console.error(serverOutput);
    throw error;
} finally {
    await cleanup();
}
