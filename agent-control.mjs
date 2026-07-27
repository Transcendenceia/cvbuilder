import { appendFile, mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import path from "node:path";

const AGENT_SCOPES = Object.freeze([
    "versions:read",
    "versions:write",
    "versions:create",
    "versions:delete",
    "audit:read"
]);

const DEFAULT_AGENT_SCOPES = Object.freeze([
    "versions:read",
    "versions:write",
    "versions:create"
]);

class AgentApiError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

function safeVersionId(id) {
    const value = String(id || "");
    return /^[a-zA-Z0-9._-]+$/.test(value) ? value : "";
}

function normalizeName(value) {
    return String(value || "CV sin nombre")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 96) || "CV sin nombre";
}

function normalizeKeyName(value) {
    return String(value || "Agente")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80) || "Agente";
}

function normalizeScopes(value) {
    const requested = Array.isArray(value) ? value : DEFAULT_AGENT_SCOPES;
    const scopes = [...new Set(requested.map(String))];
    if (!scopes.length || scopes.some(scope => !AGENT_SCOPES.includes(scope))) {
        throw new AgentApiError(400, "INVALID_SCOPES", `Permisos válidos: ${AGENT_SCOPES.join(", ")}`);
    }
    return scopes;
}

function normalizeVersionIds(value) {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
        throw new AgentApiError(400, "INVALID_VERSION_IDS", "versionIds debe ser una lista");
    }
    const ids = [...new Set(value.map(safeVersionId))];
    if (ids.some(id => !id) || ids.length !== value.length) {
        throw new AgentApiError(400, "INVALID_VERSION_IDS", "versionIds contiene identificadores inválidos o repetidos");
    }
    return ids;
}

function tokenHash(token) {
    return createHash("sha256").update(String(token)).digest("hex");
}

function safeTokenEqual(left, right) {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);
    return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function revisionFor(version) {
    return createHash("sha256").update(JSON.stringify(version)).digest("hex");
}

function pointerSegments(pointer) {
    if (pointer === "") return [];
    if (typeof pointer !== "string" || !pointer.startsWith("/")) {
        throw new AgentApiError(400, "INVALID_PATH", "La ruta debe ser un JSON Pointer, por ejemplo /cv/profile");
    }
    return pointer
        .slice(1)
        .split("/")
        .map(segment => segment.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function assertWritablePointer(pointer) {
    const segments = pointerSegments(pointer);
    if (!segments.length || !["name", "cv", "design"].includes(segments[0])) {
        throw new AgentApiError(400, "READ_ONLY_PATH", "Solo se pueden modificar rutas bajo /name, /cv o /design");
    }
    return segments;
}

function arrayIndex(segment, length, { allowEnd = false } = {}) {
    if (!/^(0|[1-9]\d*)$/.test(segment)) {
        throw new AgentApiError(400, "INVALID_ARRAY_INDEX", `Índice de lista inválido: ${segment}`);
    }
    const index = Number(segment);
    const limit = allowEnd ? length : length - 1;
    if (index > limit) {
        throw new AgentApiError(400, "ARRAY_INDEX_OUT_OF_RANGE", `Índice fuera de rango: ${segment}`);
    }
    return index;
}

function getAtPointer(root, pointer) {
    const segments = pointerSegments(pointer);
    let current = root;
    for (const segment of segments) {
        if (Array.isArray(current)) {
            current = current[arrayIndex(segment, current.length)];
            continue;
        }
        if (!current || typeof current !== "object" || !(segment in current)) {
            throw new AgentApiError(404, "PATH_NOT_FOUND", `No existe la ruta ${pointer}`);
        }
        current = current[segment];
    }
    return current;
}

function parentAtPointer(root, segments, { create = false } = {}) {
    let current = root;
    for (let index = 0; index < segments.length - 1; index += 1) {
        const segment = segments[index];
        const nextSegment = segments[index + 1];
        if (Array.isArray(current)) {
            current = current[arrayIndex(segment, current.length)];
            continue;
        }
        if (!current || typeof current !== "object") {
            throw new AgentApiError(400, "INVALID_PATH", "La ruta atraviesa un valor que no es un objeto");
        }
        if (!(segment in current)) {
            if (!create) throw new AgentApiError(404, "PATH_NOT_FOUND", `No existe el segmento ${segment}`);
            current[segment] = /^(0|[1-9]\d*)$/.test(nextSegment) ? [] : {};
        }
        current = current[segment];
    }
    return { parent: current, key: segments.at(-1) };
}

function setAtPointer(root, pointer, value) {
    const segments = assertWritablePointer(pointer);
    const { parent, key } = parentAtPointer(root, segments, { create: true });
    if (Array.isArray(parent)) {
        if (key === "-") {
            parent.push(structuredClone(value));
            return;
        }
        const index = arrayIndex(key, parent.length, { allowEnd: true });
        if (index === parent.length) parent.push(structuredClone(value));
        else parent[index] = structuredClone(value);
        return;
    }
    if (!parent || typeof parent !== "object") {
        throw new AgentApiError(400, "INVALID_PATH", "La ruta de destino no es un objeto");
    }
    parent[key] = structuredClone(value);
}

function removeAtPointer(root, pointer) {
    const segments = assertWritablePointer(pointer);
    const { parent, key } = parentAtPointer(root, segments);
    if (Array.isArray(parent)) {
        parent.splice(arrayIndex(key, parent.length), 1);
        return;
    }
    if (!parent || typeof parent !== "object" || !(key in parent)) {
        throw new AgentApiError(404, "PATH_NOT_FOUND", `No existe la ruta ${pointer}`);
    }
    delete parent[key];
}

function applyOperations(version, operations) {
    if (!Array.isArray(operations) || !operations.length || operations.length > 50) {
        throw new AgentApiError(400, "INVALID_OPERATIONS", "Incluye entre 1 y 50 operaciones");
    }
    const next = structuredClone(version);

    for (const operation of operations) {
        if (!operation || typeof operation !== "object") {
            throw new AgentApiError(400, "INVALID_OPERATION", "Cada operación debe ser un objeto");
        }
        const op = String(operation.op || "");
        const pointer = String(operation.path || "");

        if (op === "set" || op === "replace") {
            setAtPointer(next, pointer, operation.value);
            continue;
        }
        if (op === "append") {
            assertWritablePointer(pointer);
            const target = getAtPointer(next, pointer);
            if (!Array.isArray(target)) {
                throw new AgentApiError(400, "NOT_AN_ARRAY", `${pointer} no es una lista`);
            }
            target.push(structuredClone(operation.value));
            continue;
        }
        if (op === "merge") {
            assertWritablePointer(pointer);
            const target = getAtPointer(next, pointer);
            if (!target || typeof target !== "object" || Array.isArray(target)
                || !operation.value || typeof operation.value !== "object" || Array.isArray(operation.value)) {
                throw new AgentApiError(400, "NOT_AN_OBJECT", "merge requiere un objeto de destino y un valor objeto");
            }
            Object.assign(target, structuredClone(operation.value));
            continue;
        }
        if (op === "remove") {
            removeAtPointer(next, pointer);
            continue;
        }
        throw new AgentApiError(400, "UNSUPPORTED_OPERATION", `Operación no soportada: ${op}`);
    }

    if (!next.cv || typeof next.cv !== "object" || Array.isArray(next.cv)) {
        throw new AgentApiError(400, "INVALID_CV", "El bloque /cv debe seguir siendo un objeto");
    }
    if (!next.design || typeof next.design !== "object" || Array.isArray(next.design)) {
        throw new AgentApiError(400, "INVALID_DESIGN", "El bloque /design debe seguir siendo un objeto");
    }
    next.name = normalizeName(next.name || next.cv?.personal?.role);
    next.updatedAt = new Date().toISOString();
    return next;
}

function validateVersion(version) {
    const issues = [];
    const add = (severity, pathName, message) => issues.push({ severity, path: pathName, message });
    const cv = version?.cv;

    if (!cv || typeof cv !== "object") {
        add("error", "/cv", "Falta el bloque principal del currículum");
        return { valid: false, atsReady: false, issues };
    }
    if (!cv.personal?.name?.trim()) add("error", "/cv/personal/name", "Falta el nombre");
    if (!cv.personal?.role?.trim()) add("warning", "/cv/personal/role", "Falta el título profesional");
    if (!cv.personal?.email?.trim() && !cv.personal?.phone?.trim()) {
        add("warning", "/cv/personal", "Conviene incluir correo o teléfono");
    }
    if (String(cv.profile || "").trim().length < 80) {
        add("warning", "/cv/profile", "El perfil profesional debería tener al menos 80 caracteres");
    }
    if (!Array.isArray(cv.experience) || !cv.experience.length) {
        add("warning", "/cv/experience", "No hay experiencias");
    } else {
        cv.experience.forEach((item, index) => {
            const jobTitle = String(item?.jobTitle || item?.title || item?.role || "").trim();
            if (!jobTitle) add("error", `/cv/experience/${index}/jobTitle`, "Falta el puesto");
            if (!item?.company?.trim()) add("warning", `/cv/experience/${index}/company`, "Falta la empresa");
            if (String(item?.description || "").trim().length < 40) {
                add("warning", `/cv/experience/${index}/description`, "La descripción es demasiado breve");
            }
        });
    }
    if (!Array.isArray(cv.skills) || cv.skills.length < 3) {
        add("warning", "/cv/skills", "Incluye al menos tres habilidades explícitas");
    }
    if (!version?.design || typeof version.design !== "object") {
        add("error", "/design", "Falta la configuración de diseño");
    }

    const valid = !issues.some(issue => issue.severity === "error");
    const atsReady = valid && Boolean(version?.design?.atsMode)
        && !issues.some(issue => issue.severity === "warning");
    return { valid, atsReady, issues };
}

function publicKey(key) {
    return {
        id: key.id,
        name: key.name,
        scopes: key.scopes,
        versionIds: key.versionIds,
        createdAt: key.createdAt,
        expiresAt: key.expiresAt,
        lastUsedAt: key.lastUsedAt || null,
        revokedAt: key.revokedAt || null
    };
}

export function createAgentControl({ dataDir, maxBodyBytes = 12 * 1024 * 1024 }) {
    const keysFile = path.join(dataDir, "agent-keys.json");

    function versionsDir(userId) {
        return path.join(dataDir, "users", userId, "versions");
    }

    function versionPath(userId, id) {
        return path.join(versionsDir(userId), `${safeVersionId(id)}.json`);
    }

    function auditPath(userId) {
        return path.join(dataDir, "users", userId, "agent-audit.jsonl");
    }

    async function readJsonRequest(req) {
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
            size += chunk.length;
            if (size > maxBodyBytes) {
                throw new AgentApiError(413, "BODY_TOO_LARGE", "La solicitud supera el tamaño máximo permitido");
            }
            chunks.push(chunk);
        }
        if (!chunks.length) return {};
        try {
            return JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
            throw new AgentApiError(400, "INVALID_JSON", "El cuerpo no contiene JSON válido");
        }
    }

    async function writeJsonAtomic(filePath, payload) {
        await mkdir(path.dirname(filePath), { recursive: true });
        const tmpPath = `${filePath}.tmp-${process.pid}-${randomUUID()}`;
        await writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
        await rename(tmpPath, filePath);
    }

    async function readKeys() {
        try {
            const payload = JSON.parse(await readFile(keysFile, "utf8"));
            return Array.isArray(payload.keys) ? payload.keys : [];
        } catch (error) {
            if (error.code === "ENOENT") return [];
            throw error;
        }
    }

    async function writeKeys(keys) {
        await writeJsonAtomic(keysFile, { keys });
    }

    async function appendAudit(agent, action, details = {}) {
        const record = {
            at: new Date().toISOString(),
            agentKeyId: agent.key.id,
            agentName: agent.key.name,
            action,
            ...details
        };
        await mkdir(path.dirname(auditPath(agent.userId)), { recursive: true });
        await appendFile(auditPath(agent.userId), `${JSON.stringify(record)}\n`, { encoding: "utf8", mode: 0o600 });
    }

    async function authenticate(req) {
        const authorization = String(req.headers.authorization || "");
        if (!authorization.toLowerCase().startsWith("bearer ")) return null;
        const token = authorization.slice(7).trim();
        if (!token.startsWith("cvb_agent_")) return null;
        const receivedHash = tokenHash(token);
        const keys = await readKeys();
        const key = keys.find(candidate => safeTokenEqual(candidate.tokenHash, receivedHash));
        if (!key || key.revokedAt || (key.expiresAt && Date.parse(key.expiresAt) <= Date.now())) return null;
        return { userId: key.userId, key };
    }

    function requireScope(agent, scope) {
        if (!agent.key.scopes.includes(scope)) {
            throw new AgentApiError(403, "INSUFFICIENT_SCOPE", `La clave no tiene el permiso ${scope}`);
        }
    }

    function requireVersionAccess(agent, id) {
        if (agent.key.versionIds.length && !agent.key.versionIds.includes(id)) {
            throw new AgentApiError(403, "VERSION_NOT_ALLOWED", "La clave no puede acceder a esta versión");
        }
    }

    async function readVersion(agent, id) {
        const cleanId = safeVersionId(id);
        if (!cleanId) throw new AgentApiError(400, "INVALID_VERSION_ID", "ID de versión inválido");
        requireVersionAccess(agent, cleanId);
        try {
            return JSON.parse(await readFile(versionPath(agent.userId, cleanId), "utf8"));
        } catch (error) {
            if (error.code === "ENOENT") throw new AgentApiError(404, "VERSION_NOT_FOUND", "Versión no encontrada");
            throw error;
        }
    }

    async function listVersions(agent) {
        await mkdir(versionsDir(agent.userId), { recursive: true });
        const entries = await readdir(versionsDir(agent.userId), { withFileTypes: true });
        const versions = [];
        for (const entry of entries) {
            if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
            const id = entry.name.slice(0, -5);
            if (agent.key.versionIds.length && !agent.key.versionIds.includes(id)) continue;
            try {
                const version = JSON.parse(await readFile(path.join(versionsDir(agent.userId), entry.name), "utf8"));
                versions.push({
                    id: version.id,
                    name: version.name,
                    createdAt: version.createdAt,
                    updatedAt: version.updatedAt,
                    personalName: version.cv?.personal?.name || "",
                    role: version.cv?.personal?.role || "",
                    revision: revisionFor(version)
                });
            } catch {
                // Ignore damaged snapshots; the regular host API follows the same behavior.
            }
        }
        return versions.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)));
    }

    async function manageKeys(req, url, user) {
        const match = url.pathname.match(/^\/api\/agent\/keys(?:\/([^/]+))?$/);
        if (!match) return null;
        const keys = await readKeys();

        if (req.method === "GET" && !match[1]) {
            return { status: 200, body: { keys: keys.filter(key => key.userId === user.id).map(publicKey) } };
        }

        if (req.method === "POST" && !match[1]) {
            const payload = await readJsonRequest(req);
            const now = new Date().toISOString();
            const expiresAtDate = payload.expiresAt ? new Date(payload.expiresAt) : null;
            if (expiresAtDate && Number.isNaN(expiresAtDate.getTime())) {
                throw new AgentApiError(400, "INVALID_EXPIRATION", "La caducidad no es una fecha válida");
            }
            const expiresAt = expiresAtDate ? expiresAtDate.toISOString() : null;
            if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
                throw new AgentApiError(400, "INVALID_EXPIRATION", "La caducidad debe estar en el futuro");
            }
            const token = `cvb_agent_${randomBytes(32).toString("base64url")}`;
            const key = {
                id: randomUUID(),
                userId: user.id,
                name: normalizeKeyName(payload.name),
                tokenHash: tokenHash(token),
                scopes: normalizeScopes(payload.scopes),
                versionIds: normalizeVersionIds(payload.versionIds),
                createdAt: now,
                expiresAt,
                lastUsedAt: null,
                revokedAt: null
            };
            keys.push(key);
            await writeKeys(keys);
            return {
                status: 201,
                body: {
                    key: publicKey(key),
                    token,
                    warning: "Guarda el token ahora: no volverá a mostrarse"
                }
            };
        }

        if (req.method === "DELETE" && match[1]) {
            const key = keys.find(candidate => candidate.id === match[1] && candidate.userId === user.id);
            if (!key) throw new AgentApiError(404, "KEY_NOT_FOUND", "Clave de agente no encontrada");
            if (!key.revokedAt) {
                key.revokedAt = new Date().toISOString();
                await writeKeys(keys);
            }
            return { status: 200, body: { ok: true, key: publicKey(key) } };
        }

        throw new AgentApiError(405, "METHOD_NOT_ALLOWED", "Método no permitido");
    }

    async function handleAgentRequest(req, url) {
        if (!url.pathname.startsWith("/api/agent/") || url.pathname.startsWith("/api/agent/keys")) return null;
        const agent = await authenticate(req);
        if (!agent) throw new AgentApiError(401, "AGENT_AUTH_REQUIRED", "Clave de agente ausente, inválida, caducada o revocada");

        if (url.pathname === "/api/agent/capabilities" && req.method === "GET") {
            return {
                status: 200,
                body: {
                    apiVersion: "1.0",
                    agent: { id: agent.key.id, name: agent.key.name },
                    scopes: agent.key.scopes,
                    versionIds: agent.key.versionIds,
                    operations: ["set", "replace", "merge", "append", "remove"],
                    writableRoots: ["/name", "/cv", "/design"],
                    concurrency: "Las mutaciones requieren expectedRevision",
                    mcp: "Ejecuta pnpm mcp con CVBUILDER_URL y CVBUILDER_AGENT_TOKEN"
                }
            };
        }

        if (url.pathname === "/api/agent/versions" && req.method === "GET") {
            requireScope(agent, "versions:read");
            return { status: 200, body: { versions: await listVersions(agent) } };
        }

        if (url.pathname === "/api/agent/versions" && req.method === "POST") {
            requireScope(agent, "versions:create");
            if (agent.key.versionIds.length) {
                throw new AgentApiError(403, "VERSION_RESTRICTION", "Una clave limitada a versiones concretas no puede crear nuevas");
            }
            const payload = await readJsonRequest(req);
            if (!payload.cv || typeof payload.cv !== "object" || !payload.design || typeof payload.design !== "object") {
                throw new AgentApiError(400, "INVALID_VERSION", "La versión necesita los bloques cv y design");
            }
            const now = new Date().toISOString();
            const version = {
                id: randomUUID(),
                name: normalizeName(payload.name || payload.cv?.personal?.role),
                createdAt: now,
                updatedAt: now,
                cv: payload.cv,
                design: payload.design
            };
            await writeJsonAtomic(versionPath(agent.userId, version.id), version);
            await appendAudit(agent, "version.create", { versionId: version.id });
            return { status: 201, body: { version, revision: revisionFor(version) } };
        }

        if (url.pathname === "/api/agent/audit" && req.method === "GET") {
            requireScope(agent, "audit:read");
            const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get("limit") || "100", 10), 1), 500);
            try {
                const lines = (await readFile(auditPath(agent.userId), "utf8")).trim().split("\n").filter(Boolean);
                return { status: 200, body: { events: lines.slice(-limit).map(line => JSON.parse(line)).reverse() } };
            } catch (error) {
                if (error.code === "ENOENT") return { status: 200, body: { events: [] } };
                throw error;
            }
        }

        const match = url.pathname.match(/^\/api\/agent\/versions\/([^/]+)(?:\/(fragment|operations|validate))?$/);
        if (!match) throw new AgentApiError(404, "AGENT_API_NOT_FOUND", "Ruta de agente no encontrada");
        const id = decodeURIComponent(match[1]);
        const action = match[2] || "";

        if (!action && req.method === "GET") {
            requireScope(agent, "versions:read");
            const version = await readVersion(agent, id);
            return { status: 200, body: { version, revision: revisionFor(version) } };
        }

        if (action === "fragment" && req.method === "GET") {
            requireScope(agent, "versions:read");
            const version = await readVersion(agent, id);
            const pointer = url.searchParams.get("path") || "";
            return {
                status: 200,
                body: { path: pointer, value: getAtPointer(version, pointer), revision: revisionFor(version) }
            };
        }

        if (action === "validate" && req.method === "GET") {
            requireScope(agent, "versions:read");
            const version = await readVersion(agent, id);
            return { status: 200, body: { ...validateVersion(version), revision: revisionFor(version) } };
        }

        if (action === "operations" && req.method === "POST") {
            requireScope(agent, "versions:write");
            const version = await readVersion(agent, id);
            const payload = await readJsonRequest(req);
            const currentRevision = revisionFor(version);
            if (!payload.expectedRevision) {
                throw new AgentApiError(428, "REVISION_REQUIRED", "Incluye expectedRevision obtenido al leer la versión");
            }
            if (payload.expectedRevision !== currentRevision) {
                throw new AgentApiError(409, "REVISION_CONFLICT", "La versión cambió; vuelve a leerla antes de modificarla");
            }
            const next = applyOperations(version, payload.operations);
            await writeJsonAtomic(versionPath(agent.userId, safeVersionId(id)), next);
            await appendAudit(agent, "version.operations", {
                versionId: id,
                operations: payload.operations.map(operation => ({ op: operation.op, path: operation.path }))
            });
            return {
                status: 200,
                body: { version: next, revision: revisionFor(next), validation: validateVersion(next) }
            };
        }

        if (!action && req.method === "DELETE") {
            requireScope(agent, "versions:delete");
            const version = await readVersion(agent, id);
            const expectedRevision = url.searchParams.get("expectedRevision");
            if (!expectedRevision) {
                throw new AgentApiError(428, "REVISION_REQUIRED", "Incluye expectedRevision en la URL");
            }
            if (expectedRevision !== revisionFor(version)) {
                throw new AgentApiError(409, "REVISION_CONFLICT", "La versión cambió; vuelve a leerla antes de borrarla");
            }
            await unlink(versionPath(agent.userId, safeVersionId(id)));
            await appendAudit(agent, "version.delete", { versionId: id });
            return { status: 200, body: { ok: true } };
        }

        throw new AgentApiError(405, "METHOD_NOT_ALLOWED", "Método no permitido");
    }

    return {
        allowedScopes: AGENT_SCOPES,
        handleAgentRequest,
        manageKeys
    };
}

export const agentControlInternals = {
    applyOperations,
    getAtPointer,
    revisionFor,
    validateVersion
};

export { AgentApiError };
