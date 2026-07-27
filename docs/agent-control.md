# Agent Control API and MCP

CVBuilder exposes the same safe agent contract through:

- a JSON HTTP API under `/api/agent`
- a local MCP stdio server in `mcp-server.mjs`

Both use revocable agent keys created by an authenticated CVBuilder user. A key is always bound to that user and can optionally be restricted to specific CV version IDs.

## Create an agent key

Open **Cuenta → Acceso para IA** in CVBuilder.

Choose:

- a descriptive agent name
- scopes
- expiration
- whether the key may access every version or only the currently loaded version

The token is displayed once. Treat it like a password.

Available scopes:

| Scope | Purpose |
| --- | --- |
| `versions:read` | List and read versions and fragments |
| `versions:write` | Apply granular operations |
| `versions:create` | Create versions |
| `versions:delete` | Delete versions |
| `audit:read` | Read the agent audit trail |

Keys can be revoked from the same screen. Revocation is immediate.

## MCP configuration

Run the MCP server from this project:

```bash
CVBUILDER_URL="https://cvbuilder.example.com" \
CVBUILDER_AGENT_TOKEN="cvb_agent_..." \
pnpm mcp
```

Generic MCP client configuration:

```json
{
  "mcpServers": {
    "cvbuilder": {
      "command": "pnpm",
      "args": ["--dir", "/absolute/path/to/cvbuilder", "mcp"],
      "env": {
        "CVBUILDER_URL": "https://cvbuilder.example.com",
        "CVBUILDER_AGENT_TOKEN": "cvb_agent_..."
      }
    }
  }
}
```

The MCP server exposes:

- `cvbuilder_capabilities`
- `cvbuilder_list_versions`
- `cvbuilder_get_version`
- `cvbuilder_get_fragment`
- `cvbuilder_validate_version`
- `cvbuilder_apply_operations`
- `cvbuilder_create_version`
- `cvbuilder_delete_version`
- `cvbuilder_read_audit`

## HTTP API

Send the token as a bearer credential:

```http
Authorization: Bearer cvb_agent_...
```

### Discover capabilities

```bash
curl -H "Authorization: Bearer $CVBUILDER_AGENT_TOKEN" \
  "$CVBUILDER_URL/api/agent/capabilities"
```

### List versions

```bash
curl -H "Authorization: Bearer $CVBUILDER_AGENT_TOKEN" \
  "$CVBUILDER_URL/api/agent/versions"
```

Each item includes a `revision`. Mutations require that revision so two agents cannot silently overwrite each other.

### Read a fragment

```bash
curl -H "Authorization: Bearer $CVBUILDER_AGENT_TOKEN" \
  "$CVBUILDER_URL/api/agent/versions/VERSION_ID/fragment?path=%2Fcv%2Fpersonal"
```

Paths use JSON Pointer syntax:

- `/cv/personal/role`
- `/cv/profile`
- `/cv/experience/0`
- `/cv/skills`
- `/design/atsMode`

### Apply granular operations

```bash
curl \
  -H "Authorization: Bearer $CVBUILDER_AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -X POST \
  "$CVBUILDER_URL/api/agent/versions/VERSION_ID/operations" \
  -d '{
    "expectedRevision": "REVISION_FROM_READ",
    "operations": [
      {
        "op": "set",
        "path": "/cv/personal/role",
        "value": "Administrador de sistemas Linux"
      },
      {
        "op": "append",
        "path": "/cv/skills",
        "value": "Ansible"
      },
      {
        "op": "set",
        "path": "/design/atsMode",
        "value": true
      }
    ]
  }'
```

Supported operations:

- `set` or `replace`: set a value, creating missing object paths when safe
- `merge`: shallow-merge object fields
- `append`: append one value to an existing array
- `remove`: remove an object field or array item

Only `/name`, `/cv` and `/design` are writable. IDs and timestamps are server controlled.

The mutation response includes:

- the updated version
- its new revision
- validation results

If the version changed since it was read, CVBuilder returns `409 REVISION_CONFLICT`.

### Validate without changing

```bash
curl -H "Authorization: Bearer $CVBUILDER_AGENT_TOKEN" \
  "$CVBUILDER_URL/api/agent/versions/VERSION_ID/validate"
```

Validation reports exact paths, severity and ATS readiness guidance.

## Audit and security

Agent mutations are appended to a per-user JSONL audit log. Logged records contain the key identity, version ID, operation type and paths, but not CV field values or token secrets.

Agent tokens are stored only as SHA-256 hashes. The clear token is returned only when created.

Recommended defaults:

- grant `versions:read` and `versions:write`
- restrict the key to one version when the agent only needs to tailor a CV
- omit `versions:delete`
- set an expiration
- revoke the key when the work is complete

