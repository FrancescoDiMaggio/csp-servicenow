# CSP on ServiceNow: analysis, architecture and implementation plan

> Status: preliminary analysis, 2026-12-10. Reference specification: **CSP v0.19.0**.
> App: `ServiceNow CSP DataStore`, scope `x_snc_csp_store`, ServiceNow SDK 4.14.0.

## 1. Goal

Use one or more ServiceNow instances as a **CSP store** (Craft Sharing Protocol) instead of GitHub. The instances must store the crafts that agents generate and expose the protocol's CRUD operations.

The instances must be interchangeable: the same app, installed on several instances, must let you use each one as a separate store.

## 2. The protocol in brief

### 2.1 Entities

| Resource | File / object | Mutability |
|---|---|---|
| Craft revision | `CRAFT.md` (YAML frontmatter + Markdown), `craft_manifest.json`, assets in subfolders | **Immutable**, addressed by digest `sha256:<64 hex>` |
| Craft index | `craft_index.json`: `id`, `default_revision_digest`, `updated_at`, `deprecated`, `revisions{digest → published_at, by, source, revoked, deleted}` | Mutable. It is the store's source of truth |
| Tombstone | index of a deleted craft | Written once |
| Store metadata | `csp_store.json`: `uri`, `name`, `description`, `guidelines`, `tags`, `curator` | Mutable |
| Catalog | `crafts_catalog.json` | Rebuildable cache, not authoritative |

The identifiers are:
- **CraftId**: a TypeID with prefix `craft` and a **UUIDv4** suffix. The TypeID default (v7) does not apply.
- **StoreUri**: `csp+<scheme>://<location>`, for example `csp+https://acme.service-now.com/team-crafts`.
- **CraftUri**: `<StoreUri>#<craft_id>[@sha256:<hex>]`.

The computed integrity values are:
- index digest: SHA-256 of the RFC 8785 canonical JSON;
- store metadata digest: RFC 8785 without `csp_spec`;
- manifest digest: **ambiguous**, see §6.

The limits are:
- assets up to 16 MiB, a revision up to 32 MiB in total;
- manifest and frontmatter up to 64 KiB;
- a backend that exposes publish/update must declare a `max_message_bytes` of at least 48 MiB.

### 2.2 Transport and methods

- **Single transport: JSON-RPC 2.0 over stdio.** The client starts a registered local command. The specification says: *"CSP specifies stdio transport. The client starts the registered command."*
- **Required methods:** `rpc.discover`, `stores/resolve`, `crafts/list`, `crafts/search`, `crafts/fetch`, `crafts/assets/fetch`.
- **Optional methods**, needed for writes:
  - `auth/whoami`
  - `stores/create`, `stores/update`, `stores/search`
  - `crafts/publish`, `crafts/update`
  - `crafts/deprecate`, `crafts/undeprecate`
  - `crafts/revisions/revoke`, `crafts/revisions/unrevoke`
  - `crafts/delete`, `crafts/revisions/delete`
- **Write algorithm (§4.1):**
  1. authenticate and authorize;
  2. detect an idempotent retry (the requested result already exists);
  3. check preconditions and uniqueness;
  4. commit atomically.

  A final error means that nothing changed. Every change to an existing index carries `expected_index_digest` (compare-and-swap). `updated_at` must increase strictly monotonically.
- **Access:** the `read`, `write` and `admin` levels are cumulative. The audiences are `personal`, `shared`, `organization` and `public`. The backend must reject a scope that it cannot enforce. An inaccessible store must be indistinguishable from a nonexistent one.
- **Errors:** standard JSON-RPC codes plus the application codes 1001–1012 (`NotFound`, `AlreadyExists`, `PermissionDenied`, `PreconditionFailed`, `Unavailable`, `Unauthenticated`, `Deleted`, `Revoked`, …), with `error.data.reason`.

### 2.3 Client, CLI and backend registration

- `/csp:setup` is a Claude Code plugin command. It installs the CLI and the reference backends (GitHub and File) and initializes the `~/.csp` workspace. **It does not connect arbitrary remote stores.**
- Backends are registered in `~/.csp/vault/config/servers.yml`. The keys are:
  - `schema_version: 1`
  - `servers.<name>`, with `transport` (`stdio` only), `uri_prefixes`, `command` (argv), `user_uri`, `timeout`, `download_origins` and `download_roots`.
- The documented commands are `csp servers add github|file`, `csp servers list|remove` and `csp store sources|destinations add`. It is not verified that `servers add` accepts custom backends: you may need to edit `servers.yml` by hand.
- The GitHub backend authenticates with the `gh` login. For a custom backend the specification says that the backend *"owns storage, credentials, and access control"*.
- SDK: there is a Python SDK, `csp_sdk`:
  - `csp_sdk.server.serve_stdio` starts the stdio server;
  - `csp_sdk.backend.BackendOperations` groups the operations to implement: resolve, list_crafts, search, fetch, fetch_file, fetch_scope;
  - `csp_sdk.testing.check_rpc_reads` tests the reads;
  - the SDK generates `rpc.discover`.

## 3. Proposed architecture

```
Agent machine                                     ServiceNow instances (1..N)
┌──────────────────────────────────────┐          ┌──────────────────────────────┐
│ Agent / CSP CLI                      │          │ Scoped app x_snc_csp_store   │
│   │ stdio JSON-RPC                   │  HTTPS   │  - tables, roles, ACLs       │
│   ▼                                  │  OAuth   │  - Scripted REST API         │
│ csp-backend-servicenow (adapter)    ─┼─────────▶│    (integrity, CAS, commit)  │
│   routes by StoreUri host            │          └──────────────────────────────┘
└──────────────────────────────────────┘
```

There are two components to build.

1. **ServiceNow app**, that is, this repository. It contains the data model, the security and the Scripted REST API with the guarantees that must run on the instance:
   - compare-and-swap;
   - atomic commit;
   - server-side hash and size checks;
   - access control;
   - tombstones and cursors.

   The same app installed on another instance provides another store.
2. **Adapter** `csp-backend-servicenow`, a Python package based on `csp_sdk`, installed on the agent machine. It does the following:
   - speaks stdio JSON-RPC with the client;
   - selects the instance from the StoreUri host;
   - handles per-user OAuth;
   - runs the heavy validations (path rules, YAML, TypeID) by reusing the SDK;
   - splits large uploads into several parts;
   - translates errors.

**Why the critical logic belongs on the instance:**
- The Table API has no conditional writes (no ETag/If-Match) and no multi-record transactions.
- Anyone with REST credentials could bypass the adapter, so the instance cannot blindly trust the data it receives.
- If CSP introduces a remote transport in the future, the app will remain valid.

Registration example:

```yaml
schema_version: 1
servers:
  servicenow:
    transport: stdio
    uri_prefixes:
      - csp+https://acme.service-now.com/
      - csp+https://acme-eu.service-now.com/
    command: [csp-backend-servicenow, serve, --stdio]
    timeout: 60
```

### 3.1 Data model (draft)

| Table | Main fields |
|---|---|
| `x_snc_csp_store_store` | `path` (unique), `name`, `description`, `guidelines`, `tags`, `curator_*`, `audience`, `metadata_json`, `metadata_digest` |
| `x_snc_csp_store_member` | `store`, `user`/`group`, `level` (read/write/admin) |
| `x_snc_csp_store_craft` | `store`, `craft_id` (unique per store), `name` (code-point sort key), `current_index_seq`, `index_json`, `index_digest`, `deleted` |
| `x_snc_csp_store_index_version` | `craft`, `seq` (**unique index (craft, seq)**: this is the CAS commit point), `index_json`, `index_digest`, `updated_at` (string with milliseconds) |
| `x_snc_csp_store_revision` | `craft`, `digest` (unique per craft), `manifest` (attachment, exact bytes), `craft_md` (attachment), frontmatter metadata extracted for search |
| `x_snc_csp_store_asset` | `revision`, `path`, `sha256`, `size`, `media_type`, `executable`, bytes in `sys_attachment` |
| `x_snc_csp_store_upload` | staging session for chunked uploads, with an expiry |

## 4. Implementation plan

### Phase 0: clarify the specification (blocking)

- [ ] Read `openrpc.json`: exact parameter and result schemas for every method.
- [ ] Read the whole data model (§2 grammars, file representation, publication rules, manifest digest).
- [ ] Read `build-a-backend`, `conformance`, `ROADMAP` (are remote transports planned?) and the GitHub backend LIMITATIONS.
- [ ] Clone `github.com/craftsharingprotocol/craftsharingprotocol`, study `csp_sdk` and `implementations/backends/file`, and run the Conformance Runner against the File backend as a baseline.
- [ ] Resolve the manifest digest ambiguity (exact bytes or RFC 8785) by reading the SDK code.
- [ ] Check whether `csp servers add` supports custom commands.

### Phase 1: ServiceNow app, data model and security

- [ ] Fluent tables (§3.1) with unique indexes. Check that Fluent supports unique indexes; otherwise find an alternative.
- [ ] Roles `x_snc_csp_store.reader`, `.writer` and `.admin`, plus per-store ACLs through the `member` table.
- [ ] Auditing disabled on the content tables (see risk R11).
- [x] Remove or ignore the AIUX demo pages (`incidents`, `hello-world`). An admin UI comes only later.

### Phase 2: read API on the instance

- [ ] Scripted REST `/api/x_snc_csp_store/csp/v1/...` for `stores/resolve`, `crafts/list`, `crafts/search` (metadata only), `crafts/fetch` and `crafts/assets/fetch` (inline only: text or base64).
- [ ] Code-point ordering on (`name`, `craft_id`) done in script, not by the DB.
- [ ] HMAC-signed cursors bound to user, store and operation. The key goes in an encrypted property.
- [ ] Map 403 to `NotFound` for inaccessible stores.

### Phase 3: read-only adapter

- [ ] Python package `csp-backend-servicenow` (uv), `serve --stdio`, based on `csp_sdk`.
- [ ] OAuth 2.0 authorization code + PKCE per instance and per user. Tokens in the OS keychain, never in logs.
- [ ] `auth/whoami` → `UserUri = <host>/<user_name>`.
- [ ] Tests with `csp_sdk.testing.check_rpc_reads` and with the Conformance Runner (reads).
- [ ] Registration in `servers.yml` and an end-to-end test with `csp store sources add` and `csp craft search`.

### Phase 4: writes

- [ ] `crafts/publish` and `crafts/update`:
  1. chunked staging of assets (Attachment API or a dedicated endpoint);
  2. **server-side** sha256 and size checks;
  3. commit by inserting into `index_version` with seq+1.
- [ ] Idempotency: detect a request that was already applied.
- [ ] `PreconditionFailed` on `expected_index_digest`.
- [ ] Monotonic `updated_at` with millisecond precision.
- [ ] Cleanup of orphaned staging data (scheduled job).

### Phase 5: lifecycle

- [ ] Deprecate/undeprecate, revoke/unrevoke, `crafts/delete` (tombstone, real deletion of bytes and attachments), `crafts/revisions/delete` (reject the default revision, reserved digest).
- [ ] `stores/create`, `stores/update` (`expected_metadata_digest`) and `stores/search`.

### Phase 6: multi-instance, distribution, hardening

- [ ] Installation on a second instance and registration of both prefixes.
- [ ] Distributable adapter package (git repo + uv, or an internal index).
- [ ] Full Conformance Runner, size limits, timeouts, concurrency tests (two simultaneous publish/update calls).

## 5. Risks: where the implementation can fail and why

| # | Risk | Why | Mitigation |
|---|---|---|---|
| R1 | **A local component is still required** | The client supports only stdio to a local command. The app on the instance alone is not reachable from the client. | A thin, generic adapter, distributed once per machine. Keep an eye on the CSP roadmap. |
| R2 | **Digests that do not match** | The client must re-verify bytes and hashes. ServiceNow can alter content stored in string fields: trimming, line-ending normalization, HTML sanitization, length limits, encoding. A single different byte means an invalid revision. | Store `CRAFT.md`, the manifest and the assets as binary attachments, never in text fields. Test with CRLF, BOM, non-NFC Unicode and binary files. |
| R3 | **RFC 8785 canonical JSON and server-side SHA-256** | The instance's JavaScript engine has no JCS library. Number serialization and UTF-16 key ordering must be exact. Glide's digest APIs for streams and strings need to be verified. | Implement JCS with the official test vectors, or compute the canonical form in the adapter and leave hash and byte verification to the instance. |
| R4 | **Specification ambiguity on the manifest digest** | The protocol refers to RFC 8785 and the data model to exact bytes. Choosing the wrong one makes every revision incompatible. | Phase 0: decide based on the SDK code and the conformance tests. |
| R5 | **Atomicity and concurrency** | GlideRecord offers no explicit multi-record transactions. Two concurrent writes can both pass the digest check. A failure halfway leaves partial data. | A single commit point: an insert on a unique index (craft, seq). Revisions and assets written first and idempotent by digest. Cleanup job. Real concurrency tests. |
| R6 | **Size and time limits** | Publish requires 48 MiB per message. REST and Scripted REST limit the request body size, base64 adds about 33%, and REST transactions have timeouts and quotas. | Chunked uploads in the adapter and a separate commit. Check the instance properties (max content length, attachment max size, quota rules). |
| R7 | **Identity and provenance** | The specification requires the identity to come from a trusted context. A shared technical account would make ACLs and `by`/`provenance` useless. SSO and MFA complicate CLI login. | Per-user OAuth with PKCE, OAuth app registration on every instance, `authentication_changed` when the user changes. |
| R8 | **Access control and disclosure** | ServiceNow responds with 403 or an ACL message, while CSP requires inaccessible stores to be indistinguishable from absent ones. The `public` audience cannot be enforced on a corporate instance. | Map everything to `NotFound`. Reject `public`. Negative tests with users who have no role. |
| R9 | **Ordering and pagination** | `crafts/list` sorts by code point on `name` and then on id. The DB sorts with the locale collation, often case-insensitive. Cursors must be unforgeable. | An explicit sort key or sorting in script. HMAC-signed cursors with an expiry (`cursor_expired`). |
| R10 | **Monotonic `updated_at` at millisecond precision** | `glide_date_time` has second precision. Two changes in the same second violate monotonicity. | Store it as an ISO string with ms and apply `max(now, prev + 1ms)`. |
| R11 | **Deletion does not really delete** | Instance audit, history, clones and backups keep copies of deleted content. By comparison, the GitHub backend rewrites git history. | No auditing on the content tables, explicit deletion of attachments, a documented policy for clones and backups. |
| R12 | **Instance clones and canonical URI** | A prod → sub-prod clone carries stores whose `uri` points to the prod host. `stores/resolve` would return an inconsistent URI. | Derive the host from the instance at runtime instead of storing it, or add a clone cleanup rule. |
| R13 | **Complex validations on the instance** | Path rules (NFC, Unicode default case folding, 255/1024 bytes), YAML 1.2 Core without aliases or anchors, TypeID UUIDv4: all costly to reimplement in JavaScript on ServiceNow. | Run them in the adapter with the SDK. On the instance keep only integrity, size and uniqueness checks. Accept that a client that bypasses the adapter can write malformed metadata that still passes integrity checks, or move the validations to the instance in a later phase. |
| R14 | **Pre-1.0 specification** | The version is 0.19.0 and clients reject a `csp_spec` they do not implement. A new version can break compatibility and schemas. | Pin the version and run conformance in CI (Conformance Runner) on every update. |
| R15 | **Custom backend registration** | It is not verified that `csp servers add` handles custom commands, and `servers.yml` may be validated strictly. | Phase 0: try it with a dummy backend. |

## 6. Open questions

1. Manifest digest input: exact bytes or RFC 8785?
2. Are remote transports on the roadmap?
3. Does `csp servers add` accept custom backends?
4. What are the request/response and attachment limits on the target instances?
5. One or more reference instances (PDI or sub-prod) for development and testing?

## 7. Sources

Pages read (CSP v0.19.0, consulted on 2026-12-10). The data model sections beyond roughly the first 40k characters were read only in summarized form and **must be re-verified**.

- Protocol: https://craftsharingprotocol.org/specification/protocol
- Data model: https://craftsharingprotocol.org/specification/data-model
- Client requirements: https://craftsharingprotocol.org/specification/client-requirements
- Errors: https://craftsharingprotocol.org/specification/protocol-errors
- Build a backend: https://craftsharingprotocol.org/specification/build-a-backend
- SDK, build a backend: https://craftsharingprotocol.org/developer-tools/sdk/build-a-backend
- Backends (overview): https://craftsharingprotocol.org/implementations/backends
- GitHub backend: https://craftsharingprotocol.org/implementations/backends/github
- File backend: https://craftsharingprotocol.org/implementations/backends/file
- CLI, overview: https://craftsharingprotocol.org/implementations/cli/overview
- CLI, commands: https://craftsharingprotocol.org/implementations/cli/commands
- CLI, `servers.yml`: https://craftsharingprotocol.org/implementations/cli/workspace/servers.yml
- Agent Kit: https://craftsharingprotocol.org/implementations/agent-kit
- Agent Kit, connecting to a store: https://craftsharingprotocol.org/implementations/agent-kit/connect-to-a-store

To read (Phase 0):

- OpenRPC: https://craftsharingprotocol.org/specification/openrpc.json
- Conformance: https://craftsharingprotocol.org/specification/conformance and https://craftsharingprotocol.org/developer-tools/conformance
- SDK: https://craftsharingprotocol.org/developer-tools/sdk
- Inspector: https://craftsharingprotocol.org/developer-tools/inspector
- Roadmap: https://craftsharingprotocol.org/specification/ROADMAP
- GitHub backend limitations: https://craftsharingprotocol.org/implementations/backends/github/LIMITATIONS
- Source repository: https://github.com/craftsharingprotocol/craftsharingprotocol

Standards cited: JSON-RPC 2.0, OpenRPC 1.4.1, RFC 8785 (JCS), RFC 8089, RFC 9562 (UUID), TypeID 0.3.0, YAML 1.2.2.
