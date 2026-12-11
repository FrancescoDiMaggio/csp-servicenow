# REST contract: adapter ↔ instance (v1)

Base: `https://<instance>/api/x_snc_csp_store/csp/v1/...` (Scripted REST, serviceId `csp`, version 1).
All calls require authentication (Basic, a UI session with `X-UserToken`, or an OAuth Bearer token) and answer `application/json`. They use `POST` with a JSON body, except `GET /whoami`, `GET /limits` and `GET /graph`, which take no body.

## Division of responsibilities

| Adapter (Python, `csp_sdk`) | Instance (Scripted REST) |
|---|---|
| JSON-RPC parsing, path rules, YAML, TypeID, size limits | Per-store authentication and authorization (membership, roles, audience) |
| Building the manifest and the revision digest (`build_revision`) | SHA-256 and size check of **every** byte received (manifest, CRAFT.md, assets) |
| Idempotency, preconditions, planning of the new index (`PublicationChecks`, `plan_*`, `index_timestamp`) | Check that `sha256(index_json) == index_digest`, consistency between index and revisions |
| RFC 8785 canonical JSON of the index and store metadata | Atomic commit with CAS: insert into `index_ver` with a unique `(craft, seq)` |
| Pagination, search, cursors | An inaccessible store is treated as a nonexistent store (always 404 / 1001) |
| Mapping errors to CSP codes | Actual deletion of records and attachments |

The instance does **not** recompute the RFC 8785 canonical form. It receives `index_json` already canonical (the UTF-8 bytes of `rfc8785.dumps(index)`) and checks its hash. This way the hash of the stored bytes matches `CraftIndex.digest`.

## Encoding

- Binary bytes: standard base64 (`b64`). The instance stores them in `sys_attachment` with `GlideSysAttachment.writeBase64` and reads them back with `getContentBase64`. They are never stored in string fields.
- Digest: `sha256:<64 lowercase hex>`. Asset hash: `<64 hex>` without prefix (as in the manifest).
- `store_path`: the store path without leading or trailing slash, e.g. `team-crafts` or `eu/team`. StoreUri = `csp+https://<host>/<store_path>`. The adapter derives the host (it is not stored, risk R12).

## Errors

HTTP 4xx/5xx with body:
```json
{"error": {"code": 1007, "reason": "precondition_failed", "message": "…", "parameter": "/expected_index_digest"}}
```
Codes: 1001 not-found (HTTP 404), 1002 already-exists (409), 1003 permission-denied (403, only if the store is visible but the level is insufficient), 1006 invalid-submission (400), 1007 precondition-failed (409), 1008 invalid-stored-data (500), 1009 unavailable (503), 1010 unauthenticated (401). Malformed body: 400 with code -32602.
Note: the Scripted REST wrapper can nest the response in `{"result": …}`. The adapter accepts both forms.

## Access levels

The effective level on a store is the maximum of:
- `admin` if the user is the store `owner` or has the `x_snc_csp_store.admin` role;
- the `level` of the `member` rows for the user or for one of the user's groups;
- `read` if `audience = organization` and the user has the `x_snc_csp_store.reader` role.

No level → 404 (1001), for writes too. Insufficient level on a visible store → 403 (1003).
Operations: read = reading; write = publish/update/deprecate/undeprecate/revoke/unrevoke; admin = store metadata, delete craft, delete revision. `stores/create` requires the `x_snc_csp_store.writer` role. Audience `public` → 1006 reason `audience_unsupported`.

## Endpoints

### `GET /whoami`
→ `{"user_name": "<user>", "user_sys_id": "…", "roles": ["x_snc_csp_store.writer"]}`

### `POST /stores/get`
`{"store_path": "team-crafts"}`
→ `{"store": {"path": "team-crafts", "metadata_json": "<exact csp_store.json, as a string>", "metadata_digest": "sha256:…", "audience": "personal", "level": "admin", "browser_url": "https://…"}}`

### `POST /stores/create`
`{"store_path": "…", "metadata_json": "<full csp_store.json, canonical>", "metadata_digest": "sha256:…", "audience": "personal|shared|organization"}`
The instance checks that `store_path` does not exist (1002), that the JSON is valid and that `uri` ends with `/<store_path>`. The current user becomes the owner. The adapter computes `metadata_digest` (RFC 8785 without `csp_spec`).
→ same as `stores/get`.

### `POST /stores/update`
`{"store_path", "metadata_json", "metadata_digest", "expected_metadata_digest"}` → compare-and-swap on the current digest (1007, parameter `/expected_metadata_digest`). Admin level. → same as `stores/get`.

### `POST /stores/search`
`{"text": "…", "limit": 100}` → `{"stores": [{"path", "name", "description", "tags": [...], "browser_url"}]}` only stores with level ≥ read. Case-insensitive match on path, name, description, tags.

### `POST /crafts/list`
`{"store_path": "…", "offset": 0, "limit": 1000, "include_deleted": false}`
→ `{"crafts": [CraftRow…], "total": 42}`. Order is not guaranteed (the adapter sorts by code point).
CraftRow:
```json
{"craft_id": "craft_…", "seq": 3, "index_json": "<current index, canonical string>", "index_digest": "sha256:…",
 "deleted": false, "updated_at": "2026-12-10T10:00:00.000Z",
 "default_revision": {"digest": "sha256:…", "frontmatter_json": "<frontmatter as JSON>", "revoked": false},
 "browser_url": "https://…"}
```
For a deleted craft, `index_json` contains the tombstone and `default_revision` is `null`.

### `POST /crafts/get`
`{"store_path", "craft_id"}` → `{"craft": CraftRow}` or 404 (store or craft missing).

### `POST /crafts/inspect` (UI only, not used by the adapter)
`{"store_path", "craft_id", "digest"?}` → `{"craft": CraftRow, "history": [{"seq", "updated_at", "index_digest", "committed_by", "committed_on", "index"}], "usage": [{"user", "name", "digest", "use_count", "first_used", "last_used"}], "revision": {"digest", "revoked", "craft_md", "craft_md_size", "assets": [{"path", "size", "media_type"}]} | null}`.
Read level. `history` holds all the `index_ver` rows in `seq` order (the craft lifecycle). `revision` is the one given by `digest` or, if absent, the default revision. Unlike `revisions/files`, it does **not** record a use: opening a craft in the map does not count as a use.

### `POST /revisions/files`
`{"store_path", "craft_id", "digest": "sha256:…", "paths": ["CRAFT.md", "craft_manifest.json", "data/x.csv"]}`
`paths` is optional: if absent, all files are returned. → `{"files": [{"path", "b64", "size", "sha256", "media_type", "executable"}]}`.
The instance checks the sha256 of the bytes it reads before returning them (otherwise 1008). Deleted or missing revision → 404.
`max_inline_bytes` is optional (positive integer): the response budget in base64 characters, manifest and CRAFT.md included (always inline). An asset that does not fit in the remaining budget is listed with `"b64": null, "chunked": true` (plus `path`, `size`, `sha256`, `media_type`, `executable`) and must be read with `revisions/file_chunk`.

### `POST /revisions/file_chunk`
`{"store_path", "craft_id", "digest": "sha256:…", "path": "data/x.bin", "offset": 0, "length": 786432}`
→ `{"b64": "…", "size": <total file size>, "eof": false}`.
`offset` is a multiple of 3 (otherwise 400). `length` is capped at `chunk_bytes` and, if the range does not reach the end of the file, rounded down to a multiple of 3. The caller advances by `len(decode(b64))`. Because every non-final range is a multiple of 3 bytes, the concatenated `b64` values of the chunks are the base64 of the file. The instance recomputes the sha256 of the whole asset before serving it (1008 if it does not match). The adapter recomputes the sha256 and size of the whole file after the last chunk. Assets only (not manifest/CRAFT.md). Missing store/revision/file → 404.

### Chunked upload (`uploads/*`)
For assets that do not fit in the `crafts/commit` body. An upload session belongs to the user who creates it: any other user, an unknown id or an expired id → 404 (1001).
- `POST /uploads/create` `{"sha256": "<64 hex>", "size": 20971520}` → `{"upload_id": "up_…", "chunk_bytes": 393216, "expires_at": "…Z"}`. `upload_id` is random (CSPRNG). The session expires after 1 h. `chunk_bytes` is a multiple of 3 and is derived from `max_request_bytes` (base64 + JSON stay below the limit). Maximum `size` is 64 MiB (1006 `too_large`).
- `POST /uploads/append` `{"upload_id", "index": 0, "b64": "…"}` → `{"upload_id", "index", "size"}`. Every chunk except the last has exactly `chunk_bytes` bytes. The last one has the remainder (otherwise 1006 `file_mismatch`). Idempotent per `index` (it replaces). Each chunk is a `part-<index>` attachment without extension on the upload row.
- `POST /uploads/complete` `{"upload_id"}` → `{"upload_id", "state": "ready", "sha256", "size"}`. Concatenates the chunks in order into ONE attachment named after the sha256 (without extension), verifies its size and sha256 from the stored stream (1006 `file_mismatch` if they differ: the final attachment is discarded and the session stays `open`), then deletes the chunks. Missing chunk → 1006 `upload_incomplete`. Can be repeated on a `ready` session.
- States: `open` → `ready` → `consumed` (after the commit point of `crafts/commit`). A `consumed` session cannot be reused (1006 `upload_consumed`).
- In `crafts/commit`, an asset can have `"upload_id"` INSTEAD OF `b64` (with `sha256`, `size`, `path`, … as usual). The instance checks that the upload is `ready`, belongs to the caller and has the same sha256/size as declared (1006 `file_mismatch`), copies the attachment to the asset and, after the commit point, marks the upload `consumed`. Manifest and CRAFT.md stay inline.

Hourly cleanup (scheduled job): expired sessions with their attachments, and `craft` rows with `current_index_seq = 0`, no `index_ver`, older than 1 h, with unreachable revisions/assets/attachments. Nothing reachable from the `index_ver` with the highest `seq` is ever touched.

### `POST /crafts/commit` (the only write endpoint for crafts)
```json
{
  "store_path": "team-crafts",
  "craft_id": "craft_…",
  "operation": "publish|update|deprecate|undeprecate|revoke|unrevoke|delete|delete_revision",
  "expected_index_digest": "sha256:…",        // null only for publish
  "index_json": "<new index or tombstone, RFC 8785 canonical>",
  "index_digest": "sha256:…",
  "updated_at": "2026-12-10T10:00:00.001Z",
  "revision": {                                // publish/update only
    "digest": "sha256:…",
    "manifest_b64": "…",
    "craft_md_b64": "…",
    "frontmatter_json": "{…}",
    "assets": [{"path": "data/x.csv", "b64": "…", "sha256": "<hex>", "size": 43, "media_type": "text/csv", "executable": false}]
  },
  "delete_revisions": ["sha256:…"]             // revisions to actually delete (delete, delete_revision)
}
```
The instance, in order:
1. **Access**: write level (admin for `delete`/`delete_revision`), otherwise 404/403.
2. **Integrity**: `sha256(index_json) == index_digest`. The index is JSON with `id == craft_id` and `updated_at` equal to the `updated_at` field. For the revision: `sha256(manifest bytes) == digest`. The manifest is JSON with `craft_document.sha256/size` matching CRAFT.md, and the set of `assets` in the manifest matches the submitted assets exactly (path, sha256, size, executable, media_type). Every hash is recomputed on the stored bytes. Otherwise 1006 `invalid_data` / `file_mismatch` / `manifest_digest_mismatch`.
3. **Consistency**: except for `delete`, `default_revision_digest` and every key of `revisions` in the index must exist (already stored, or the incoming revision). `updated_at` must be strictly greater than the current one (1006 `invalid_data`).
4. **CAS**: the current index is the `index_ver` row with the highest `seq`. `publish`: no current index (otherwise 1002), `expected_index_digest` null. Other operations: current digest == `expected_index_digest` (otherwise 1007, parameter `/expected_index_digest`; missing craft → 1001).
5. **Revision before the commit**: idempotent insert of the revision (unique per craft+digest) and of the assets with their attachments. If a revision with the same digest already exists, it is reused.
6. **Commit point**: insert of `index_ver(craft, seq = current+1, index_json, index_digest, updated_at)`. If the insert fails on the unique constraint → 1007 (concurrent write). Only after that: update the `craft` row (denormalized copy: `current_index_seq`, `index_json`, `index_digest`, `updated_at`, `deprecated`, `deleted`, `name`, `sort_key`) and the `revoked`/`deleted` flags of the revisions.
7. **Cleanup**: for `delete_revisions` and for `delete` (all revisions), delete assets, attachments and revision records. For `delete`, keep only the craft and the `index_ver` with the tombstone. The earlier `index_ver` rows of a deleted craft are removed.
→ `{"craft": CraftRow}` with the new state.

Reads always use the `index_ver` row with the highest `seq` (authoritative). The `craft` row is a cache updated after the commit.

## Limits

The body of a single call (request and response) is limited by the instance REST properties (`glide.rest.max_content_length`, `com.glide.attachment.max_size`). The instance exposes `GET /limits` → `{"max_request_bytes": …, "chunk_bytes": …}`, read from app properties (`x_snc_csp_store.max_request_bytes`, default 10485760). If the `crafts/commit` body exceeds the limit, the adapter uploads the largest assets with `uploads/*` (largest first) until the body fits, and references them with `upload_id`. If it still does not fit (CRAFT.md and manifest are always inline), the adapter rejects it before sending (1009 with an explicit message). On reads, it sends `max_inline_bytes` (90% of the limit) and reads `chunked` assets with `revisions/file_chunk`.

### Byte-exactness

`chunk_bytes` is a multiple of 3, so the base64 of the chunks, concatenated in order, is the base64 of the whole content. `uploads/complete` writes the joined content and verifies the sha256 and size of the stored bytes (stream), not of the input. The commit recomputes sha256/size again on the attachment copied to the asset. On reads, `file_chunk` serves aligned slices (offset a multiple of 3) of the verified attachment, and the adapter verifies the sha256 and size of the whole file.
