import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const rootDir = path.resolve(new URL("..", import.meta.url).pathname);
const dataDir = await mkdtemp(path.join(tmpdir(), "cvbuilder-mcp-smoke-"));
const port = String(21000 + Math.floor(Math.random() * 1000));
const baseUrl = `http://127.0.0.1:${port}`;
let cookie = "";
let transport;

const hostServer = spawn(process.execPath, ["server.mjs"], {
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
hostServer.stdout.on("data", chunk => {
    serverOutput += chunk.toString();
});
hostServer.stderr.on("data", chunk => {
    serverOutput += chunk.toString();
});

async function request(pathname, options = {}) {
    const response = await fetch(`${baseUrl}${pathname}`, {
        ...options,
        headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(options.headers || {})
        }
    });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    return {
        response,
        body: await response.json()
    };
}

async function cleanup() {
    if (transport) await transport.close();
    hostServer.kill("SIGTERM");
    await new Promise(resolve => hostServer.once("exit", resolve));
    await rm(dataDir, { recursive: true, force: true });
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

    const issued = await request("/api/agent/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "MCP smoke",
            scopes: ["versions:read"]
        })
    });
    assert.equal(issued.response.status, 201);

    transport = new StdioClientTransport({
        command: process.execPath,
        args: ["mcp-server.mjs"],
        cwd: rootDir,
        env: {
            ...process.env,
            CVBUILDER_URL: baseUrl,
            CVBUILDER_AGENT_TOKEN: issued.body.token
        },
        stderr: "pipe"
    });
    const client = new Client({ name: "cvbuilder-smoke", version: "1.0.0" });
    await client.connect(transport);

    const tools = await client.listTools();
    assert.deepEqual(
        tools.tools.map(tool => tool.name).sort(),
        [
            "cvbuilder_apply_operations",
            "cvbuilder_capabilities",
            "cvbuilder_create_version",
            "cvbuilder_delete_version",
            "cvbuilder_get_fragment",
            "cvbuilder_get_version",
            "cvbuilder_list_versions",
            "cvbuilder_read_audit",
            "cvbuilder_validate_version"
        ]
    );

    const capabilities = await client.callTool({
        name: "cvbuilder_capabilities",
        arguments: {}
    });
    assert.equal(capabilities.isError, undefined);
    const payload = JSON.parse(capabilities.content[0].text);
    assert.equal(payload.apiVersion, "1.0");
    assert.deepEqual(payload.scopes, ["versions:read"]);
} catch (error) {
    console.error(serverOutput);
    throw error;
} finally {
    await cleanup();
}
