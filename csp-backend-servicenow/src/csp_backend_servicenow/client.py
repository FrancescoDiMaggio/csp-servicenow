"""HTTP client for the instance REST contract (docs/rest-contract.md)."""

from __future__ import annotations

import base64
import binascii
import hashlib
import json
from dataclasses import dataclass
from threading import Lock
from typing import Any

import httpx
from csp_sdk.errors import InvalidStoredDataError, OperationError, UnavailableError

from csp_backend_servicenow.auth import request_headers
from csp_backend_servicenow.config import InstanceConfig
from csp_backend_servicenow.errors import error_from_response, parse_json, unwrap

PAGE_SIZE = 1000
DEFAULT_CHUNK_BYTES = 3 * 1024 * 1024  # read-chunk size when the instance limit is unknown (multiple of 3)
APPEND_ATTEMPTS = 3


@dataclass(frozen=True)
class DefaultRevision:
    """The default revision summary of a craft row."""

    digest: str
    frontmatter_json: str
    revoked: bool


@dataclass(frozen=True)
class CraftRow:
    """A ``CraftRow`` of the contract, with the index bytes verified against their digest."""

    craft_id: str
    seq: int
    index_raw: bytes
    index_digest: str
    deleted: bool
    updated_at: str
    default_revision: DefaultRevision | None
    browser_url: str | None

    @classmethod
    def parse(cls, data: Any) -> CraftRow:
        """Validate the shape of a row and its ``sha256(index_json) == index_digest`` invariant."""
        try:
            raw = data["index_json"].encode("utf-8")
            digest = data["index_digest"]
            if digest != "sha256:" + hashlib.sha256(raw).hexdigest():
                raise ValueError("index_json does not match index_digest")
            default = data.get("default_revision")
            revision = (
                None
                if default is None
                else DefaultRevision(default["digest"], default["frontmatter_json"], bool(default.get("revoked")))
            )
            return cls(
                data["craft_id"],
                int(data["seq"]),
                raw,
                digest,
                bool(data.get("deleted")),
                data["updated_at"],
                revision,
                data.get("browser_url"),
            )
        except (KeyError, TypeError, ValueError, AttributeError) as exc:
            raise InvalidStoredDataError("instance returned an invalid craft row") from exc


@dataclass(frozen=True)
class StoreRow:
    """The ``store`` object of ``stores/get``."""

    path: str
    metadata: bytes
    metadata_digest: str
    audience: str
    level: str
    browser_url: str | None

    @classmethod
    def parse(cls, data: Any) -> StoreRow:
        """Validate the shape of a store row."""
        try:
            store = data["store"]
            return cls(
                store["path"],
                store["metadata_json"].encode("utf-8"),
                store["metadata_digest"],
                store["audience"],
                store.get("level", "read"),
                store.get("browser_url"),
            )
        except (KeyError, TypeError, AttributeError) as exc:
            raise InvalidStoredDataError("instance returned an invalid store") from exc


@dataclass(frozen=True)
class RemoteFile:
    """One file of a revision, with bytes verified against the instance's stated hash."""

    path: str
    content: bytes
    sha256: str
    media_type: str
    executable: bool


def b64(data: bytes) -> str:
    """Encode bytes as standard base64 text."""
    return base64.b64encode(data).decode("ascii")


class InstanceClient:
    """One authenticated connection to a ServiceNow instance."""

    def __init__(
        self,
        config: InstanceConfig,
        *,
        transport: httpx.BaseTransport | None = None,
        timeout: float = 60.0,
    ) -> None:
        self.config = config
        self._http = httpx.Client(transport=transport, timeout=timeout, follow_redirects=False)
        self._max_request_bytes: int | None | bool = False  # False = not fetched yet
        self._user: str | None = None
        self._lock = Lock()
        if hasattr(config.auth, "attach"):
            config.auth.attach(transport)

    # -- transport -------------------------------------------------------------------------

    def _send(self, method: str, path: str, body: Any, resource: str | None) -> Any:
        content = None
        if method == "POST":
            content = self._encode(body)
            self._check_size(len(content))
        for attempt in (1, 2):
            headers = {"Accept": "application/json", **request_headers(self.config.auth)}
            if content is not None:
                headers["Content-Type"] = "application/json"
            try:
                response = self._http.request(method, self.config.api_base + path, content=content, headers=headers)
            except httpx.HTTPError as exc:
                raise UnavailableError(f"instance {self.config.hostname} is unreachable: {type(exc).__name__}") from exc
            if response.status_code == 401 and attempt == 1 and hasattr(self.config.auth, "invalidate"):
                self.config.auth.invalidate()  # log in again, once
                continue
            break
        decoded = parse_json(response.content)
        if response.status_code >= 300 or (isinstance(unwrap(decoded), dict) and "error" in unwrap(decoded)):
            raise error_from_response(response.status_code, decoded, default_resource=resource)
        result = unwrap(decoded)
        if not isinstance(result, dict):
            raise UnavailableError(f"instance {self.config.hostname} returned an unexpected response for {path}")
        return result

    @staticmethod
    def _encode(body: Any) -> bytes:
        return json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

    def _check_size(self, size: int) -> None:
        limit = self.max_request_bytes()
        if limit is not None and size > limit:
            raise UnavailableError(
                f"request body of {size} bytes exceeds the instance limit of {limit} bytes "
                f"(x_snc_csp_store.max_request_bytes); reduce the bundle size or raise the limit on the instance"
            )

    def max_request_bytes(self) -> int | None:
        """The instance's request size limit from ``GET /limits`` (None when unknown)."""
        with self._lock:
            if self._max_request_bytes is False:
                try:
                    headers = {"Accept": "application/json", **request_headers(self.config.auth)}
                    response = self._http.get(self.config.api_base + "/limits", headers=headers)
                    body = unwrap(parse_json(response.content))
                    value = body.get("max_request_bytes") if isinstance(body, dict) else None
                    self._max_request_bytes = value if response.status_code == 200 and isinstance(value, int) else None
                except httpx.HTTPError:
                    self._max_request_bytes = None
            return self._max_request_bytes or None

    # -- endpoints -------------------------------------------------------------------------

    def whoami(self) -> str:
        """The authenticated user name (cached for the process)."""
        if self._user is None:
            body = self._send("GET", "/whoami", None, None)
            name = body.get("user_name")
            if not isinstance(name, str) or not name:
                raise InvalidStoredDataError("instance returned an invalid whoami")
            self._user = name
        return self._user

    def stores_get(self, store_path: str) -> StoreRow:
        """Fetch a store (404 when it does not exist or is not accessible)."""
        return StoreRow.parse(self._send("POST", "/stores/get", {"store_path": store_path}, "store"))

    def stores_create(self, store_path: str, metadata: bytes, digest: str, audience: str) -> StoreRow:
        """Create a store; the caller becomes its owner."""
        body = {
            "store_path": store_path,
            "metadata_json": metadata.decode("utf-8"),
            "metadata_digest": digest,
            "audience": audience,
        }
        return StoreRow.parse(self._send("POST", "/stores/create", body, "store"))

    def stores_update(self, store_path: str, metadata: bytes, digest: str, expected: str) -> StoreRow:
        """Replace store metadata under a CAS on the metadata digest."""
        body = {
            "store_path": store_path,
            "metadata_json": metadata.decode("utf-8"),
            "metadata_digest": digest,
            "expected_metadata_digest": expected,
        }
        return StoreRow.parse(self._send("POST", "/stores/update", body, "store"))

    def stores_search(self, text: str, limit: int) -> list[dict]:
        """Search the stores visible to the caller."""
        body = self._send("POST", "/stores/search", {"text": text, "limit": limit}, None)
        stores = body.get("stores")
        if not isinstance(stores, list) or not all(isinstance(item, dict) and "path" in item for item in stores):
            raise InvalidStoredDataError("instance returned an invalid store search result")
        return stores

    def crafts_list(self, store_path: str, offset: int, limit: int) -> tuple[list[CraftRow], int]:
        """One page of craft rows and the total count."""
        body = self._send(
            "POST",
            "/crafts/list",
            {"store_path": store_path, "offset": offset, "limit": limit, "include_deleted": False},
            "store",
        )
        rows = body.get("crafts")
        if not isinstance(rows, list) or not isinstance(body.get("total"), int):
            raise InvalidStoredDataError("instance returned an invalid craft list")
        return [CraftRow.parse(row) for row in rows], body["total"]

    def crafts_list_all(self, store_path: str) -> list[CraftRow]:
        """Every non-deleted craft of a store, paging through offset/limit."""
        result: list[CraftRow] = []
        offset = 0
        while True:
            rows, total = self.crafts_list(store_path, offset, PAGE_SIZE)
            result.extend(rows)
            offset += len(rows)
            if not rows or offset >= total:
                return result

    def crafts_get(self, store_path: str, craft_id: str) -> CraftRow | None:
        """The current row of a craft, or None when the craft is absent (store known to exist)."""
        try:
            body = self._send("POST", "/crafts/get", {"store_path": store_path, "craft_id": craft_id}, "craft")
        except OperationError as exc:
            if exc.code == "NotFound":
                return None
            raise
        return CraftRow.parse(body.get("craft"))

    def revision_files(self, store_path: str, craft_id: str, digest: str, paths: list[str] | None) -> list[RemoteFile]:
        """Fetch revision files, verifying each file's bytes against the stated hash and size.

        Assets that do not fit in one response come back without content (``chunked``) and are read
        in aligned ranges with ``revisions/file_chunk``; the sha256 and size of the whole file are
        verified after the last range.
        """
        request: dict[str, Any] = {"store_path": store_path, "craft_id": craft_id, "digest": digest}
        if paths is not None:
            request["paths"] = paths
        limit = self.max_request_bytes()
        if limit is not None:
            request["max_inline_bytes"] = max(1, int(limit * 0.9))
        body = self._send("POST", "/revisions/files", request, "revision")
        items = body.get("files")
        if not isinstance(items, list):
            raise InvalidStoredDataError("instance returned an invalid revision file list")
        files = []
        for item in items:
            try:
                if item.get("b64") is None:
                    content = self._read_chunks(store_path, craft_id, digest, item)
                else:
                    content = base64.b64decode(item["b64"], validate=True)
                digest_hex = hashlib.sha256(content).hexdigest()
                if digest_hex != item["sha256"] or len(content) != item["size"]:
                    raise ValueError("hash or size mismatch")
                files.append(
                    RemoteFile(
                        item["path"], content, digest_hex, item.get("media_type", ""), bool(item.get("executable"))
                    )
                )
            except (KeyError, TypeError, ValueError, AttributeError, binascii.Error) as exc:
                raise InvalidStoredDataError("instance returned a revision file that fails verification") from exc
        return files

    def _chunk_bytes(self) -> int:
        limit = self.max_request_bytes()
        if limit is None:
            return DEFAULT_CHUNK_BYTES
        return max(3, (limit * 3 // 8) // 3 * 3)

    def _read_chunks(self, store_path: str, craft_id: str, digest: str, item: dict[str, Any]) -> bytes:
        """Read a large asset range by range; the caller verifies the whole-file hash."""
        size = item["size"]
        if not isinstance(size, int) or size < 0:
            raise ValueError("invalid size")
        parts: list[bytes] = []
        offset = 0
        step = self._chunk_bytes()
        while True:
            request = {
                "store_path": store_path,
                "craft_id": craft_id,
                "digest": digest,
                "path": item["path"],
                "offset": offset,
                "length": step,
            }
            body = self._send("POST", "/revisions/file_chunk", request, "revision")
            piece = base64.b64decode(body["b64"], validate=True)
            if not piece or body.get("size") != size:
                raise ValueError("invalid chunk")
            parts.append(piece)
            offset += len(piece)
            if body.get("eof") is True:
                break
            if offset % 3 != 0 or offset >= size:
                raise ValueError("misaligned or overlong chunk sequence")
        if offset != size:
            raise ValueError("chunks do not add up to the file size")
        return b"".join(parts)

    def upload(self, content: bytes) -> str:
        """Upload bytes through ``uploads/create``, ``append`` and ``complete``; returns the upload id."""
        sha = hashlib.sha256(content).hexdigest()
        created = self._send("POST", "/uploads/create", {"sha256": sha, "size": len(content)}, "upload")
        upload_id, chunk = created.get("upload_id"), created.get("chunk_bytes")
        if not isinstance(upload_id, str) or not upload_id or not isinstance(chunk, int) or chunk < 1:
            raise InvalidStoredDataError("instance returned an invalid upload session")
        for index, start in enumerate(range(0, len(content), chunk)):
            body = {"upload_id": upload_id, "index": index, "b64": b64(content[start : start + chunk])}
            for attempt in range(1, APPEND_ATTEMPTS + 1):
                try:
                    self._send("POST", "/uploads/append", body, "upload")
                    break
                except UnavailableError:
                    if attempt == APPEND_ATTEMPTS:  # append is idempotent per index, so retrying is safe
                        raise
        done = self._send("POST", "/uploads/complete", {"upload_id": upload_id}, "upload")
        if done.get("state") != "ready" or done.get("sha256") != sha or done.get("size") != len(content):
            raise InvalidStoredDataError("instance did not confirm the upload")
        return upload_id

    def _offload_assets(self, body: dict[str, Any]) -> dict[str, Any]:
        """Replace the largest inline assets with upload references until the body fits the limit."""
        limit = self.max_request_bytes()
        revision = body.get("revision")
        if limit is None or not isinstance(revision, dict) or len(self._encode(body)) <= limit:
            return body
        assets = [dict(asset) for asset in revision.get("assets", [])]
        size = len(self._encode(body))
        for asset in sorted((a for a in assets if "b64" in a), key=lambda a: len(a["b64"]), reverse=True):
            if size <= limit:
                break
            inline = len(asset["b64"])
            asset["upload_id"] = self.upload(base64.b64decode(asset.pop("b64")))
            size -= inline - len(asset["upload_id"]) - len(',"upload_id":""')
        return {**body, "revision": {**revision, "assets": assets}}

    def crafts_commit(self, body: dict[str, Any]) -> CraftRow:
        """Commit one change atomically; returns the new craft row."""
        result = self._send("POST", "/crafts/commit", self._offload_assets(body), "craft")
        return CraftRow.parse(result.get("craft"))
