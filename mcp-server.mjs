#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import * as z from "zod/v4";

const baseUrl = String(process.env.CVBUILDER_URL || "http://127.0.0.1:8766").replace(/\/+$/, "");
const token = String(process.env.CVBUILDER_AGENT_TOKEN || "");

if (!token) {
    console.error("Falta CVBUILDER_AGENT_TOKEN");
    process.exit(1);
}

async function api(pathname, options = {}) {
    const response = await fetch(`${baseUrl}${pathname}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(options.headers || {})
        }
    });
    const text = await response.text();
    let payload;
    try {
        payload = text ? JSON.parse(text) : {};
    } catch {
        payload = { message: text };
    }
    if (!response.ok) {
        const error = new Error(payload.message || `CVBuilder respondió ${response.status}`);
        error.code = payload.error || "CVBUILDER_API_ERROR";
        error.status = response.status;
        throw error;
    }
    return payload;
}

function result(payload) {
    return {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }]
    };
}

function toolError(error) {
    return {
        isError: true,
        content: [{
            type: "text",
            text: JSON.stringify({
                error: error.code || "CVBUILDER_MCP_ERROR",
                message: error.message,
                status: error.status || null
            }, null, 2)
        }]
    };
}

function register(name, definition, handler) {
    server.registerTool(name, definition, async input => {
        try {
            return result(await handler(input));
        } catch (error) {
            return toolError(error);
        }
    });
}

const server = new McpServer({
    name: "cvbuilder",
    version: "1.0.0"
});

register("cvbuilder_capabilities", {
    description: "Describe los permisos de esta clave y las operaciones granulares disponibles.",
    inputSchema: {}
}, () => api("/api/agent/capabilities"));

register("cvbuilder_list_versions", {
    description: "Lista las versiones de CV visibles para este agente, incluyendo su revision actual.",
    inputSchema: {}
}, () => api("/api/agent/versions"));

register("cvbuilder_get_version", {
    description: "Lee una version completa del CV. Conserva revision para cualquier mutacion posterior.",
    inputSchema: {
        versionId: z.string().min(1).describe("ID exacto de la version")
    }
}, ({ versionId }) => api(`/api/agent/versions/${encodeURIComponent(versionId)}`));

register("cvbuilder_get_fragment", {
    description: "Lee solo una parte del CV mediante JSON Pointer, por ejemplo /cv/personal o /design/atsMode.",
    inputSchema: {
        versionId: z.string().min(1),
        path: z.string().describe("JSON Pointer; usa una cadena vacia para la version completa")
    }
}, ({ versionId, path }) => api(
    `/api/agent/versions/${encodeURIComponent(versionId)}/fragment?path=${encodeURIComponent(path)}`
));

register("cvbuilder_validate_version", {
    description: "Valida estructura, contenido basico y preparacion ATS sin modificar la version.",
    inputSchema: {
        versionId: z.string().min(1)
    }
}, ({ versionId }) => api(`/api/agent/versions/${encodeURIComponent(versionId)}/validate`));

const operationSchema = z.object({
    op: z.enum(["set", "replace", "merge", "append", "remove"]),
    path: z.string().describe("JSON Pointer bajo /name, /cv o /design"),
    value: z.unknown().optional()
});

register("cvbuilder_apply_operations", {
    description: "Aplica de 1 a 50 cambios atomicos y granulares. Requiere la revision obtenida al leer el CV para evitar sobrescribir cambios ajenos.",
    inputSchema: {
        versionId: z.string().min(1),
        expectedRevision: z.string().min(1),
        operations: z.array(operationSchema).min(1).max(50)
    }
}, ({ versionId, expectedRevision, operations }) => api(
    `/api/agent/versions/${encodeURIComponent(versionId)}/operations`,
    {
        method: "POST",
        body: JSON.stringify({ expectedRevision, operations })
    }
));

register("cvbuilder_create_version", {
    description: "Crea una version nueva. Requiere permiso versions:create y una clave no limitada a versiones concretas.",
    inputSchema: {
        name: z.string().min(1).max(96),
        cv: z.record(z.string(), z.unknown()),
        design: z.record(z.string(), z.unknown())
    }
}, payload => api("/api/agent/versions", {
    method: "POST",
    body: JSON.stringify(payload)
}));

register("cvbuilder_delete_version", {
    description: "Elimina una version. Requiere permiso versions:delete y su revision actual.",
    inputSchema: {
        versionId: z.string().min(1),
        expectedRevision: z.string().min(1)
    }
}, ({ versionId, expectedRevision }) => api(
    `/api/agent/versions/${encodeURIComponent(versionId)}?expectedRevision=${encodeURIComponent(expectedRevision)}`,
    { method: "DELETE" }
));

register("cvbuilder_read_audit", {
    description: "Lee los cambios recientes realizados por agentes. Requiere permiso audit:read.",
    inputSchema: {
        limit: z.number().int().min(1).max(500).default(100)
    }
}, ({ limit }) => api(`/api/agent/audit?limit=${limit}`));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`CVBuilder MCP conectado a ${baseUrl}`);
