import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const rootDir = path.resolve(new URL("..", import.meta.url).pathname);
const dataDir = await mkdtemp(path.join(tmpdir(), "cvbuilder-agent-smoke-"));
const port = String(20000 + Math.floor(Math.random() * 1000));
const baseUrl = `http://127.0.0.1:${port}`;
let cookie = "";

const server = spawn(process.execPath, ["server.mjs"], {
    cwd: rootDir,
    env: {
        ...process.env,
        CVBUILDER_DATA_DIR: dataDir,
        CVBUILDER_HOST: "127.0.0.1",
        CVBUILDER_PORT: port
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
        ...(options.agentToken
            ? { Authorization: `Bearer ${options.agentToken}` }
            : cookie ? { Cookie: cookie } : {}),
        ...(options.headers || {})
    };
    const response = await fetch(`${baseUrl}${pathname}`, {
        ...options,
        headers
    });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie && !options.agentToken) cookie = setCookie.split(";")[0];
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
        }
    }

    const setup = await request("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "supersecret", displayName: "Admin" })
    });
    assert.equal(setup.response.status, 201);

    const created = await request("/api/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Agent smoke",
            cv: {
                personal: {
                    name: "Smoke User",
                    role: "Sysadmin",
                    email: "smoke@example.test"
                },
                profile: "Perfil inicial que el agente ampliará de forma controlada durante la prueba.",
                experience: [{
                    jobTitle: "Técnico de sistemas",
                    company: "Proyecto de prueba",
                    description: "Administración, soporte, diagnóstico y documentación de sistemas durante la prueba."
                }],
                skills: ["Linux", "Docker"]
            },
            design: { template: "split-left", atsMode: false }
        })
    });
    assert.equal(created.response.status, 201);

    const issued = await request("/api/agent/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Prueba MCP",
            scopes: ["versions:read", "versions:write", "audit:read"],
            versionIds: [created.body.id]
        })
    });
    assert.equal(issued.response.status, 201);
    assert.match(issued.body.token, /^cvb_agent_/);
    const agentToken = issued.body.token;

    const listedKeys = await request("/api/agent/keys");
    assert.equal(listedKeys.response.status, 200);
    assert.equal(listedKeys.body.keys.length, 1);
    assert.equal("token" in listedKeys.body.keys[0], false);

    const capabilities = await request("/api/agent/capabilities", { agentToken });
    assert.equal(capabilities.response.status, 200);
    assert.deepEqual(capabilities.body.versionIds, [created.body.id]);

    const versions = await request("/api/agent/versions", { agentToken });
    assert.equal(versions.response.status, 200);
    assert.equal(versions.body.versions.length, 1);

    const loaded = await request(`/api/agent/versions/${created.body.id}`, { agentToken });
    assert.equal(loaded.response.status, 200);
    assert.equal(loaded.body.version.cv.personal.role, "Sysadmin");
    assert.equal(typeof loaded.body.revision, "string");

    const protectedRoot = await request(`/api/agent/versions/${created.body.id}/operations`, {
        method: "POST",
        agentToken,
        body: JSON.stringify({
            expectedRevision: loaded.body.revision,
            operations: [{ op: "merge", path: "", value: { id: "replaced" } }]
        })
    });
    assert.equal(protectedRoot.response.status, 400);
    assert.equal(protectedRoot.body.error, "READ_ONLY_PATH");

    const fragment = await request(
        `/api/agent/versions/${created.body.id}/fragment?path=${encodeURIComponent("/cv/personal")}`,
        { agentToken }
    );
    assert.equal(fragment.response.status, 200);
    assert.equal(fragment.body.value.name, "Smoke User");

    const missingRevision = await request(`/api/agent/versions/${created.body.id}/operations`, {
        method: "POST",
        agentToken,
        body: JSON.stringify({
            operations: [{ op: "set", path: "/design/atsMode", value: true }]
        })
    });
    assert.equal(missingRevision.response.status, 428);
    assert.equal(missingRevision.body.error, "REVISION_REQUIRED");

    const updated = await request(`/api/agent/versions/${created.body.id}/operations`, {
        method: "POST",
        agentToken,
        body: JSON.stringify({
            expectedRevision: loaded.body.revision,
            operations: [
                { op: "set", path: "/design/atsMode", value: true },
                {
                    op: "set",
                    path: "/cv/profile",
                    value: "Sysadmin Linux con experiencia práctica en Docker, redes, automatización, soporte y operación de infraestructura."
                },
                { op: "append", path: "/cv/skills", value: "Automatización" }
            ]
        })
    });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.version.design.atsMode, true);
    assert.deepEqual(updated.body.version.cv.skills, ["Linux", "Docker", "Automatización"]);
    assert.notEqual(updated.body.revision, loaded.body.revision);

    const conflict = await request(`/api/agent/versions/${created.body.id}/operations`, {
        method: "POST",
        agentToken,
        body: JSON.stringify({
            expectedRevision: loaded.body.revision,
            operations: [{ op: "set", path: "/cv/personal/role", value: "Conflicto" }]
        })
    });
    assert.equal(conflict.response.status, 409);

    const blockedCreate = await request("/api/agent/versions", {
        method: "POST",
        agentToken,
        body: JSON.stringify({ name: "No", cv: {}, design: {} })
    });
    assert.equal(blockedCreate.response.status, 403);

    const validation = await request(`/api/agent/versions/${created.body.id}/validate`, { agentToken });
    assert.equal(validation.response.status, 200);
    assert.equal(validation.body.valid, true);

    const audit = await request("/api/agent/audit?limit=10", { agentToken });
    assert.equal(audit.response.status, 200);
    assert.equal(audit.body.events[0].action, "version.operations");
    assert.deepEqual(audit.body.events[0].operations, [
        { op: "set", path: "/design/atsMode" },
        { op: "set", path: "/cv/profile" },
        { op: "append", path: "/cv/skills" }
    ]);

    const revoked = await request(`/api/agent/keys/${issued.body.key.id}`, { method: "DELETE" });
    assert.equal(revoked.response.status, 200);

    const afterRevoke = await request("/api/agent/capabilities", { agentToken });
    assert.equal(afterRevoke.response.status, 401);
} catch (error) {
    console.error(serverOutput);
    throw error;
} finally {
    await cleanup();
}
