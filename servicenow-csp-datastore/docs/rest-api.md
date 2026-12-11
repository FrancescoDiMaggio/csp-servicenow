# CSP DataStore REST API

Contract: `docs/rest-contract.md`. Base URL: `https://<instance>/api/x_snc_csp_store/csp/v1`.

## Routes

| Method | Path | Min. access |
|---|---|---|
| GET | `/whoami` | authenticated + role `reader` |
| GET | `/limits` | same |
| POST | `/stores/get` | store level `read` |
| POST | `/stores/create` | role `writer` |
| POST | `/stores/update` | store level `admin` |
| POST | `/stores/search` | returns only stores with level >= `read` |
| POST | `/crafts/list` | store level `read` |
| POST | `/crafts/get` | store level `read` |
| POST | `/revisions/files` | store level `read` |
| POST | `/revisions/file_chunk` | store level `read` |
| POST | `/uploads/create`, `/uploads/append`, `/uploads/complete` | role `reader`; an upload is visible only to its creator (others get 404) |
| GET | `/graph` | returns only stores with level >= `read` (used by the `/map` page) |
| POST | `/crafts/commit` | `write`; `admin` for `delete` and `delete_revision` |

The API-level ACL `csp` (REST endpoint, role `x_snc_csp_store.reader`) is enforced on every route, so any caller needs at least the `reader` role. Per-store access is then decided by the code in `src/server/access.js`.

## Granting access

Direct table access is admin-only. Access to a store is the maximum of:

1. `admin`: the store `owner` (set to the creator by `stores/create`) or a user with role `x_snc_csp_store.admin`.
2. The `level` (`read`, `write`, `admin`) of a row in `x_snc_csp_store_member` for the user, or for a group the user belongs to.
3. `read`: store `audience = organization` and the user has role `x_snc_csp_store.reader`.

Steps:

1. Assign roles to the integration or user account: `x_snc_csp_store.reader` (minimum, required by the REST ACL), `x_snc_csp_store.writer` (create stores; contains reader), `x_snc_csp_store.admin` (everything; contains writer).
2. For a `personal` or `shared` store, add a row to `x_snc_csp_store_member` (as admin): `store`, plus either `user` or `group`, and `level`. Do not fill both `user` and `group` in the same row.
3. For organization-wide read, set the store audience to `organization`; every user with role `reader` can then read it.

A user with no level on a store gets 404 / code 1001, as if the store did not exist. A visible store with insufficient level gives 403 / code 1003.

## Configuration

System property `x_snc_csp_store.max_request_bytes` (integer, default 10485760) is returned by `GET /limits`. It does not enforce anything by itself; the platform limits are `glide.rest.max_content_length` and `com.glide.attachment.max_size`.

## Large assets

Request and response bodies are capped by `x_snc_csp_store.max_request_bytes`. Larger assets use chunked transfer; the full contract is in `docs/rest-contract.md`.

- Write: `uploads/create` returns `upload_id` and `chunk_bytes` (a multiple of 3); `uploads/append` stores `part-<index>` attachments (no extension, because of `glide.security.file.mime_type.validation`); `uploads/complete` joins them in order into one attachment named by the sha256 and verifies sha256 and size from the stored bytes (mismatch: 1006 `file_mismatch`). `crafts/commit` then takes `"upload_id"` instead of `"b64"` for that asset. Uploads expire after 1 hour.
- Read: `revisions/files` accepts `max_inline_bytes`; assets over budget come back as `{"b64": null, "chunked": true, ...}` and are read with `revisions/file_chunk` (`offset` a multiple of 3, `length` clamped to `chunk_bytes`).
- Cleanup: the scheduled job "CSP DataStore cleanup" runs hourly and deletes expired upload sessions (with attachments) and orphan crafts (no `index_ver`, `current_index_seq = 0`, older than 1 hour) with their unreferenced revisions, assets and attachments. Anything reachable from a craft's max-seq `index_ver` is never deleted.

## Usage log

Table `x_snc_csp_store_usage` (admin-only ACLs, `audit: false`) records which user reads which craft revision. Columns: `user`, `craft`, `store`, `digest`, `use_count`, `first_used`, `last_used`; unique index on (`user`, `craft`, `digest`).

`POST /revisions/files` upserts the row of the current user after a successful read that includes `CRAFT.md` (that is, when `paths` is absent or lists `CRAFT.md`): a new row starts with `use_count = 1`, an existing one gets `use_count + 1` and a new `last_used`. Reads limited to other files (for example only `craft_manifest.json`) are not counted. Logging is best effort: any failure is caught and reported with `gs.warn`, and the read still succeeds.

## Graph endpoint

`GET /graph` (role `reader`) returns the data of the CSP map page, restricted to stores where the current user has at least `read` level. Deleted crafts are excluded. Response:

```json
{
  "stores":   [{"path": "...", "name": "...", "level": "read|write|admin"}],
  "people":   [{"id": "<user_name>", "name": "<display name>"}],
  "crafts":   [{"key": "<store_path>#<craft_id>", "store": "...", "craft_id": "...", "name": "...", "description": "...",
                "kinds": ["insight"], "type": "memory|craft", "status": "|deprecated|revoked",
                "updated_at": "...", "source": "<CraftUri or empty>", "replaced_by": ["<CraftUri>"], "browser_url": "..."}],
  "published": [{"person": "<user_name>", "craft": "<key>"}],
  "used":      [{"person": "<user_name>", "craft": "<key>", "count": 3, "last_used": "YYYY-MM-DD HH:mm:ss"}],
  "derived":   [{"from": "<key>", "to": "<key>"}],
  "replaced":  [{"from": "<key>", "to": "<key>"}],
  "truncated": false
}
```

`type` is `memory` when the default revision `kinds` include `insight`, `note` or `failure`, otherwise `craft`. People come from revision `by`, frontmatter `provenance[].by` (the part after the last `/`) and the usage log. `derived` and `replaced` only contain relations between crafts visible to the caller. At most 2000 crafts are returned (`truncated` is set when more exist).
