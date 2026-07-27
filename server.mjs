import { createServer } from "node:http";
import { copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AgentApiError, createAgentControl } from "./agent-control.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultPublicDir = path.join(__dirname, "public");
const publicDir = path.resolve(
    process.env.CVBUILDER_PUBLIC_DIR
    || (await fileExists(path.join(defaultPublicDir, "index.html")) ? defaultPublicDir : __dirname)
);
const dataDir = path.resolve(process.env.CVBUILDER_DATA_DIR || path.join(__dirname, ".cvbuilder-data"));
const port = Number.parseInt(process.env.CVBUILDER_PORT || "8766", 10);
const host = process.env.CVBUILDER_HOST || "0.0.0.0";
const apiToken = process.env.CVBUILDER_API_TOKEN || "";
const allowRegistration = process.env.CVBUILDER_ALLOW_REGISTRATION === "1";
const cookieSecure = process.env.CVBUILDER_COOKIE_SECURE === "1";
const maxBodyBytes = Number.parseInt(process.env.CVBUILDER_MAX_BODY_BYTES || String(12 * 1024 * 1024), 10);
const sessionTtlMs = Number.parseInt(process.env.CVBUILDER_SESSION_TTL_MS || String(7 * 24 * 60 * 60 * 1000), 10);
const usersFile = path.join(dataDir, "users.json");
const sessionCookieName = "cvbuilder_session";
const sessions = new Map();
const rateLimits = new Map();
const securityHeaders = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN"
};
const agentControl = createAgentControl({ dataDir, maxBodyBytes });

const contentTypes = new Map([
    [".css", "text/css; charset=utf-8"],
    [".html", "text/html; charset=utf-8"],
    [".ico", "image/x-icon"],
    [".js", "text/javascript; charset=utf-8"],
    [".json", "application/json; charset=utf-8"],
    [".png", "image/png"],
    [".svg", "image/svg+xml"],
    [".txt", "text/plain; charset=utf-8"],
    [".woff2", "font/woff2"]
]);

async function fileExists(filePath) {
    try {
        const fileStat = await stat(filePath);
        return fileStat.isFile();
    } catch {
        return false;
    }
}

function sendJson(res, status, payload) {
    const body = JSON.stringify(payload, null, 2);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...securityHeaders
    });
    res.end(body);
}

function sendJsonWithHeaders(res, status, payload, headers = {}) {
    const body = JSON.stringify(payload, null, 2);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...securityHeaders,
        ...headers
    });
    res.end(body);
}

function sendText(res, status, body) {
    res.writeHead(status, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        ...securityHeaders
    });
    res.end(body);
}

function clientAddress(req) {
    const forwarded = req.headers["x-forwarded-for"];
    const firstForwarded = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    return (firstForwarded || req.socket.remoteAddress || "unknown").split(",")[0].trim();
}

function isRateLimited(req, scope, { limit = 10, windowMs = 60_000 } = {}) {
    const key = `${scope}:${clientAddress(req)}`;
    const now = Date.now();
    const bucket = rateLimits.get(key);

    if (!bucket || bucket.resetAt <= now) {
        rateLimits.set(key, { count: 1, resetAt: now + windowMs });
        return false;
    }

    bucket.count += 1;
    return bucket.count > limit;
}

function requestOrigin(req) {
    const protoHeader = req.headers["x-forwarded-proto"];
    const proto = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader || "http").split(",")[0].trim();
    const hostHeader = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
    const hostValue = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    return `${proto}://${hostValue}`;
}

function isTrustedMutation(req) {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method || "")) return true;
    if (apiToken && isAuthorized(req)) return true;

    const origin = req.headers.origin;
    if (!origin) return true;

    try {
        return new URL(origin).origin === new URL(requestOrigin(req)).origin;
    } catch {
        return false;
    }
}

function getBearerToken(req) {
    const auth = req.headers.authorization || "";
    if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
    const headerToken = req.headers["x-cvbuilder-token"];
    return Array.isArray(headerToken) ? headerToken[0] : headerToken || "";
}

function parseCookies(req) {
    const header = req.headers.cookie || "";
    const cookies = new Map();
    for (const part of header.split(";")) {
        const [rawName, ...rawValue] = part.trim().split("=");
        if (!rawName) continue;
        cookies.set(rawName, decodeURIComponent(rawValue.join("=") || ""));
    }
    return cookies;
}

function buildSessionCookie(req, sessionId, maxAgeSeconds = Math.floor(sessionTtlMs / 1000)) {
    const secure = cookieSecure || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
    const attributes = [
        `${sessionCookieName}=${encodeURIComponent(sessionId)}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        `Max-Age=${maxAgeSeconds}`
    ];
    if (secure) attributes.push("Secure");
    return attributes.join("; ");
}

function clearSessionCookie() {
    return `${sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function isAuthorized(req) {
    if (!apiToken) return true;

    const received = Buffer.from(getBearerToken(req));
    const expected = Buffer.from(apiToken);
    return received.length === expected.length && timingSafeEqual(received, expected);
}

async function readUsers() {
    try {
        const payload = JSON.parse(await readFile(usersFile, "utf8"));
        return Array.isArray(payload.users) ? payload.users : [];
    } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
    }
}

async function writeUsers(users) {
    await writeJsonAtomic(usersFile, { users });
}

async function writeJsonAtomic(filePath, payload) {
    await mkdir(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.tmp-${process.pid}-${randomUUID()}`;
    await writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    await rename(tmpPath, filePath);
}

function normalizeUsername(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "")
        .slice(0, 40);
}

function normalizeDisplayName(value, username) {
    return String(value || username || "Usuario")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80) || username || "Usuario";
}

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
    const hash = scryptSync(String(password), salt, 64).toString("hex");
    return { salt, hash };
}

function verifyPassword(password, user) {
    if (!user?.passwordHash || !user?.passwordSalt) return false;
    const expected = Buffer.from(user.passwordHash, "hex");
    const actual = Buffer.from(hashPassword(password, user.passwordSalt).hash, "hex");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function publicUser(user) {
    if (!user) return null;
    return {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        isAdmin: Boolean(user.isAdmin)
    };
}

async function createUser({ username, password, displayName, isAdmin = false }) {
    const cleanUsername = normalizeUsername(username);
    if (cleanUsername.length < 3) throw new Error("El usuario debe tener al menos 3 caracteres");
    if (String(password || "").length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres");

    const users = await readUsers();
    if (users.some(user => user.username === cleanUsername)) throw new Error("Ese usuario ya existe");

    const { salt, hash } = hashPassword(password);
    const now = new Date().toISOString();
    const user = {
        id: randomUUID(),
        username: cleanUsername,
        displayName: normalizeDisplayName(displayName, cleanUsername),
        passwordSalt: salt,
        passwordHash: hash,
        isAdmin: Boolean(isAdmin || users.length === 0),
        createdAt: now,
        updatedAt: now
    };
    users.push(user);
    await writeUsers(users);
    if (user.isAdmin) await copyLegacyVersionsToUser(user.id);
    return user;
}

async function bootstrapUserFromEnv() {
    const users = await readUsers();
    if (users.length) return users;

    const username = process.env.CVBUILDER_ADMIN_USER;
    const password = process.env.CVBUILDER_ADMIN_PASSWORD;
    if (!username || !password) return users;

    const user = await createUser({
        username,
        password,
        displayName: process.env.CVBUILDER_ADMIN_NAME || username,
        isAdmin: true
    });
    return [user];
}

function createSession(user) {
    const id = randomUUID();
    const expiresAt = Date.now() + sessionTtlMs;
    sessions.set(id, { userId: user.id, expiresAt });
    return { id, expiresAt };
}

async function getSessionUser(req) {
    const sessionId = parseCookies(req).get(sessionCookieName);
    if (!sessionId) return null;

    const session = sessions.get(sessionId);
    if (!session || session.expiresAt < Date.now()) {
        sessions.delete(sessionId);
        return null;
    }

    const users = await readUsers();
    return users.find(user => user.id === session.userId) || null;
}

async function requireUser(req, res) {
    const users = await bootstrapUserFromEnv();
    const user = await getSessionUser(req);
    if (user) return user;

    if (apiToken && isAuthorized(req) && users[0]) return users[0];

    sendJson(res, 401, { error: "AUTH_REQUIRED", setupRequired: users.length === 0 });
    return null;
}

function userVersionsDir(userId) {
    return path.join(dataDir, "users", userId, "versions");
}

function legacyImportMarkerPath(userId) {
    return path.join(dataDir, "users", userId, ".legacy-imported");
}

function safeVersionId(id) {
    if (!/^[a-zA-Z0-9._-]+$/.test(id)) return "";
    return id;
}

function versionPath(userId, id) {
    return path.join(userVersionsDir(userId), `${safeVersionId(id)}.json`);
}

async function copyLegacyVersionsToUser(userId) {
    try {
        if (await fileExists(legacyImportMarkerPath(userId))) return;
        await mkdir(userVersionsDir(userId), { recursive: true });
        const entries = await readdir(dataDir, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isFile() || !entry.name.endsWith(".json") || entry.name === "users.json") continue;
            await copyFile(path.join(dataDir, entry.name), path.join(userVersionsDir(userId), entry.name));
        }
        await writeFile(legacyImportMarkerPath(userId), `${new Date().toISOString()}\n`, { encoding: "utf8", mode: 0o600 });
    } catch (error) {
        console.error("Legacy version import skipped:", error.message);
    }
}

async function readRequestJson(req) {
    let size = 0;
    const chunks = [];

    for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBodyBytes) throw new Error("El respaldo supera el tamaño máximo permitido");
        chunks.push(chunk);
    }

    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function normalizeVersionName(value) {
    return String(value || "CV sin nombre")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 96) || "CV sin nombre";
}

function normalizeVersionPayload(payload, existing = {}) {
    if (!payload || typeof payload !== "object") throw new Error("JSON inválido");
    if (!payload.cv || typeof payload.cv !== "object") throw new Error("Falta el bloque cv");
    if (!payload.design || typeof payload.design !== "object") throw new Error("Falta el bloque design");

    const now = new Date().toISOString();
    const name = normalizeVersionName(payload.name || existing.name || payload.cv?.personal?.role);

    return {
        id: existing.id || randomUUID(),
        name,
        createdAt: existing.createdAt || now,
        updatedAt: now,
        cv: payload.cv,
        design: payload.design
    };
}

function toVersionSummary(version) {
    return {
        id: version.id,
        name: version.name,
        createdAt: version.createdAt,
        updatedAt: version.updatedAt,
        personalName: version.cv?.personal?.name || "",
        role: version.cv?.personal?.role || ""
    };
}

async function listVersions(userId) {
    const versionsDir = userVersionsDir(userId);
    await mkdir(versionsDir, { recursive: true });
    const entries = await readdir(versionsDir, { withFileTypes: true });
    const versions = [];

    for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith(".json")) continue;

        try {
            const raw = await readFile(path.join(versionsDir, entry.name), "utf8");
            versions.push(toVersionSummary(JSON.parse(raw)));
        } catch (error) {
            console.error(`Skipping unreadable version ${entry.name}:`, error.message);
        }
    }

    versions.sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)));
    return versions;
}

async function handleApi(req, res, url) {
    if (url.pathname === "/api/auth/status" && req.method === "GET") {
        const users = await bootstrapUserFromEnv();
        const user = await getSessionUser(req);
        sendJson(res, 200, {
            authenticated: Boolean(user),
            setupRequired: users.length === 0,
            registrationAllowed: allowRegistration,
            user: publicUser(user)
        });
        return;
    }

    if (url.pathname === "/api/auth/setup" && req.method === "POST") {
        if (isRateLimited(req, "setup", { limit: 5, windowMs: 10 * 60_000 })) {
            sendJson(res, 429, { error: "RATE_LIMITED", message: "Demasiados intentos. Espera antes de probar de nuevo." });
            return;
        }

        const users = await readUsers();
        if (users.length) {
            sendJson(res, 409, { error: "SETUP_DONE", message: "La configuración inicial ya existe" });
            return;
        }

        try {
            const payload = await readRequestJson(req);
            const user = await createUser({
                username: payload.username,
                password: payload.password,
                displayName: payload.displayName,
                isAdmin: true
            });
            const session = createSession(user);
            sendJsonWithHeaders(res, 201, { user: publicUser(user) }, {
                "Set-Cookie": buildSessionCookie(req, session.id)
            });
        } catch (error) {
            sendJson(res, 400, { error: "SETUP_FAILED", message: error.message });
        }
        return;
    }

    if (url.pathname === "/api/auth/login" && req.method === "POST") {
        if (isRateLimited(req, "login", { limit: 10, windowMs: 10 * 60_000 })) {
            sendJson(res, 429, { error: "RATE_LIMITED", message: "Demasiados intentos. Espera antes de probar de nuevo." });
            return;
        }

        try {
            await bootstrapUserFromEnv();
            const payload = await readRequestJson(req);
            const username = normalizeUsername(payload.username);
            const users = await readUsers();
            const user = users.find(candidate => candidate.username === username);
            if (!user || !verifyPassword(payload.password, user)) {
                sendJson(res, 401, { error: "LOGIN_FAILED", message: "Usuario o contraseña inválidos" });
                return;
            }

            const session = createSession(user);
            sendJsonWithHeaders(res, 200, { user: publicUser(user) }, {
                "Set-Cookie": buildSessionCookie(req, session.id)
            });
        } catch (error) {
            sendJson(res, 400, { error: "LOGIN_FAILED", message: error.message });
        }
        return;
    }

    if (url.pathname === "/api/auth/register" && req.method === "POST") {
        const users = await bootstrapUserFromEnv();
        if (!users.length) {
            sendJson(res, 409, { error: "FIRST_ADMIN_REQUIRED", message: "Primero crea el administrador del host" });
            return;
        }
        if (!allowRegistration) {
            sendJson(res, 403, { error: "REGISTRATION_DISABLED", message: "El registro publico esta desactivado en este host" });
            return;
        }
        if (isRateLimited(req, "register", { limit: 5, windowMs: 10 * 60_000 })) {
            sendJson(res, 429, { error: "RATE_LIMITED", message: "Demasiados intentos. Espera antes de probar de nuevo." });
            return;
        }

        try {
            const payload = await readRequestJson(req);
            const user = await createUser({
                username: payload.username,
                password: payload.password,
                displayName: payload.displayName,
                isAdmin: false
            });
            const session = createSession(user);
            sendJsonWithHeaders(res, 201, { user: publicUser(user) }, {
                "Set-Cookie": buildSessionCookie(req, session.id)
            });
        } catch (error) {
            sendJson(res, 400, { error: "REGISTER_FAILED", message: error.message });
        }
        return;
    }

    if (url.pathname === "/api/auth/logout" && req.method === "POST") {
        const sessionId = parseCookies(req).get(sessionCookieName);
        if (sessionId) sessions.delete(sessionId);
        sendJsonWithHeaders(res, 200, { ok: true }, { "Set-Cookie": clearSessionCookie() });
        return;
    }

    if (url.pathname === "/api/health" && req.method === "GET") {
        sendJson(res, 200, { ok: true });
        return;
    }

    if (url.pathname.startsWith("/api/agent/") && !url.pathname.startsWith("/api/agent/keys")) {
        try {
            const result = await agentControl.handleAgentRequest(req, url);
            if (result) {
                sendJson(res, result.status, result.body);
                return;
            }
        } catch (error) {
            if (error instanceof AgentApiError) {
                sendJson(res, error.status, { error: error.code, message: error.message });
                return;
            }
            throw error;
        }
    }

    const user = await requireUser(req, res);
    if (!user) return;

    if (url.pathname.startsWith("/api/agent/keys")) {
        try {
            const result = await agentControl.manageKeys(req, url, user);
            if (result) {
                sendJson(res, result.status, result.body);
                return;
            }
        } catch (error) {
            if (error instanceof AgentApiError) {
                sendJson(res, error.status, { error: error.code, message: error.message });
                return;
            }
            throw error;
        }
    }

    if (url.pathname === "/api/users" && req.method === "GET") {
        if (!user.isAdmin) {
            sendJson(res, 403, { error: "FORBIDDEN", message: "Solo un administrador puede listar usuarios" });
            return;
        }
        const users = await readUsers();
        sendJson(res, 200, { users: users.map(publicUser) });
        return;
    }

    if (url.pathname === "/api/users" && req.method === "POST") {
        if (isRateLimited(req, "users", { limit: 10, windowMs: 10 * 60_000 })) {
            sendJson(res, 429, { error: "RATE_LIMITED", message: "Demasiados intentos. Espera antes de probar de nuevo." });
            return;
        }

        if (!user.isAdmin) {
            sendJson(res, 403, { error: "FORBIDDEN", message: "Solo un administrador puede crear usuarios" });
            return;
        }
        try {
            const payload = await readRequestJson(req);
            const created = await createUser({
                username: payload.username,
                password: payload.password,
                displayName: payload.displayName,
                isAdmin: Boolean(payload.isAdmin)
            });
            sendJson(res, 201, { user: publicUser(created) });
        } catch (error) {
            sendJson(res, 400, { error: "USER_CREATE_FAILED", message: error.message });
        }
        return;
    }

    if (url.pathname === "/api/versions" && req.method === "GET") {
        sendJson(res, 200, { versions: await listVersions(user.id) });
        return;
    }

    if (url.pathname === "/api/versions" && req.method === "POST") {
        try {
            await mkdir(userVersionsDir(user.id), { recursive: true });
            const version = normalizeVersionPayload(await readRequestJson(req));
            await writeJsonAtomic(versionPath(user.id, version.id), version);
            sendJson(res, 201, toVersionSummary(version));
        } catch (error) {
            sendText(res, 400, error.message);
        }
        return;
    }

    const match = url.pathname.match(/^\/api\/versions\/([^/]+)$/);
    if (match && req.method === "GET") {
        const id = safeVersionId(decodeURIComponent(match[1]));
        if (!id) {
            sendText(res, 400, "ID inválido");
            return;
        }

        try {
            const version = JSON.parse(await readFile(versionPath(user.id, id), "utf8"));
            sendJson(res, 200, version);
        } catch {
            sendText(res, 404, "Versión no encontrada");
        }
        return;
    }

    if (match && req.method === "PUT") {
        const id = safeVersionId(decodeURIComponent(match[1]));
        if (!id) {
            sendText(res, 400, "ID inválido");
            return;
        }

        try {
            const existing = JSON.parse(await readFile(versionPath(user.id, id), "utf8"));
            const version = normalizeVersionPayload(await readRequestJson(req), existing);
            version.id = id;
            await writeJsonAtomic(versionPath(user.id, id), version);
            sendJson(res, 200, toVersionSummary(version));
        } catch (error) {
            sendText(res, error.code === "ENOENT" ? 404 : 400, error.code === "ENOENT" ? "Versión no encontrada" : error.message);
        }
        return;
    }

    if (match && req.method === "PATCH") {
        const id = safeVersionId(decodeURIComponent(match[1]));
        if (!id) {
            sendText(res, 400, "ID inválido");
            return;
        }

        try {
            const existing = JSON.parse(await readFile(versionPath(user.id, id), "utf8"));
            const payload = await readRequestJson(req);
            if (!payload || typeof payload !== "object") throw new Error("JSON inválido");
            existing.name = normalizeVersionName(payload.name || existing.name);
            existing.updatedAt = new Date().toISOString();
            await writeJsonAtomic(versionPath(user.id, id), existing);
            sendJson(res, 200, toVersionSummary(existing));
        } catch (error) {
            sendText(res, error.code === "ENOENT" ? 404 : 400, error.code === "ENOENT" ? "Versión no encontrada" : error.message);
        }
        return;
    }

    if (match && req.method === "DELETE") {
        const id = safeVersionId(decodeURIComponent(match[1]));
        if (!id) {
            sendText(res, 400, "ID inválido");
            return;
        }

        try {
            await unlink(versionPath(user.id, id));
            sendJson(res, 200, { ok: true });
        } catch {
            sendText(res, 404, "Versión no encontrada");
        }
        return;
    }

    sendText(res, 404, "API no encontrada");
}

async function serveStatic(req, res, url) {
    const rawPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const resolved = path.resolve(publicDir, `.${rawPath}`);

    if (!resolved.startsWith(`${publicDir}${path.sep}`) && resolved !== publicDir) {
        sendText(res, 403, "Ruta no permitida");
        return;
    }

    try {
        const fileStat = await stat(resolved);
        if (!fileStat.isFile()) {
            sendText(res, 404, "Archivo no encontrado");
            return;
        }

        const type = contentTypes.get(path.extname(resolved).toLowerCase()) || "application/octet-stream";
        res.writeHead(200, {
            "Content-Type": type,
            "Cache-Control": rawPath === "/index.html" ? "no-cache" : "public, max-age=3600",
            ...securityHeaders
        });
        createReadStream(resolved).pipe(res);
    } catch {
        sendText(res, 404, "Archivo no encontrado");
    }
}

const server = createServer(async (req, res) => {
    try {
        const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

        if (url.pathname.startsWith("/api/")) {
            if (!isTrustedMutation(req)) {
                sendJson(res, 403, { error: "BAD_ORIGIN", message: "Origen no permitido" });
                return;
            }
            await handleApi(req, res, url);
            return;
        }

        await serveStatic(req, res, url);
    } catch (error) {
        console.error("Request error:", error);
        sendText(res, 500, "Error interno");
    }
});

server.listen(port, host, () => {
    console.log(`CVBuilder host server listening on http://${host}:${port}`);
    console.log(`CVBuilder public directory: ${publicDir}`);
    console.log(`CVBuilder versions directory: ${dataDir}`);
});
