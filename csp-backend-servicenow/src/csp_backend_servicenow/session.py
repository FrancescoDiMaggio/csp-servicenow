"""A per-operation, read-through view of one store, presented to the SDK as a virtual file tree.

The SDK's ``FileStoreReader`` validates stores, indexes and revisions from a listing plus
bounded reads. ``StoreSession`` serves those from the REST endpoints and caches every
response for the duration of one operation, so one operation sees one consistent state.
"""

from __future__ import annotations

import re
from dataclasses import replace
from typing import Literal

from csp_sdk.backend.model_errors import stored_data
from csp_sdk.errors import OperationError
from csp_sdk.model import CraftIndex, CraftTombstone
from csp_sdk.model.audience import Audience
from csp_sdk.model.craft_document import CRAFT_DOCUMENT_FILENAME
from csp_sdk.model.errors import InvalidDataError
from csp_sdk.model.identity import StoreUri
from csp_sdk.model.revision import CRAFT_MANIFEST_FILENAME, File, inspect_manifest
from csp_sdk.model.store import (
    CRAFTS_DIR,
    REVISIONS_DIR,
    ROOT,
    STORE_METADATA_FILENAME,
    store_metadata_digest,
)
from csp_sdk.toolbox.file_store import FileStoreReader

from csp_backend_servicenow.client import CraftRow, InstanceClient, StoreRow

Kind = Literal["file", "directory"]
_REVISION_FILE = re.compile(
    rf"^{re.escape(ROOT + CRAFTS_DIR)}/(craft_[0-9a-z]+)/{REVISIONS_DIR}/([0-9a-f]{{64}})/(.+)$"
)
_CRAFT_DIR = re.compile(rf"^{re.escape(ROOT + CRAFTS_DIR)}/(craft_[0-9a-z]+)/$")
_REVISION_DIR = re.compile(rf"^{re.escape(ROOT + CRAFTS_DIR)}/(craft_[0-9a-z]+)/{REVISIONS_DIR}/([0-9a-f]{{64}})/$")
_CONTROL = (CRAFT_DOCUMENT_FILENAME, CRAFT_MANIFEST_FILENAME)


class StoreSession:
    """Everything one operation reads from one store, fetched at most once."""

    def __init__(self, client: InstanceClient, store: StoreUri, store_path: str) -> None:
        self.client, self.store, self.store_path = client, store, store_path
        self._store_row: StoreRow | None = None
        self._rows: dict[str, CraftRow | None] = {}
        self._files: dict[tuple[str, str, str], File] = {}
        self.reader = FileStoreReader(store, self._unlisted, self._read, scoped_entries=self._entries)

    # -- store and craft rows ----------------------------------------------------------------

    @property
    def store_row(self) -> StoreRow:
        """The store as seen by this operation (404 when missing or inaccessible)."""
        if self._store_row is None:
            row = self.client.stores_get(self.store_path)
            with stored_data():
                if store_metadata_digest(row.metadata) != row.metadata_digest:
                    raise InvalidDataError(STORE_METADATA_FILENAME, "metadata does not match its digest")
            self._store_row = row
        return self._store_row

    @property
    def audience(self) -> Audience | None:
        """The store's audience scope, as reported by the instance."""
        try:
            return Audience(scope=self.store_row.audience)  # type: ignore[arg-type]
        except ValueError:
            return None

    def row(self, craft_id: str) -> CraftRow | None:
        """The current row of a craft (None when absent). Call after the store is known to exist."""
        if craft_id not in self._rows:
            self._rows[craft_id] = self.client.crafts_get(self.store_path, craft_id)
        return self._rows[craft_id]

    def index(self, craft_id: str) -> CraftIndex | None:
        """The craft's index; Deleted for a tombstone, None when never published."""
        self.store_row  # noqa: B018 - existence and access check, 404 resource is the store
        return self.reader.index(craft_id)

    def record(self, craft_id: str) -> CraftIndex | CraftTombstone | None:
        """The craft's index or tombstone, None when never published."""
        self.store_row  # noqa: B018
        return self.reader.record(craft_id)

    def browser_url(self, craft_id: str) -> str | None:
        """The instance's link for a craft, when known."""
        row = self._rows.get(craft_id)
        return row.browser_url if row is not None else None

    # -- virtual tree ------------------------------------------------------------------------

    def _unlisted(self) -> dict[str, Kind]:
        raise InvalidDataError("listing", "full store listings are not available over REST")

    def _entries(self, prefix: str) -> dict[str, Kind]:
        if match := _CRAFT_DIR.match(prefix):
            return {} if self.row(match[1]) is None else {prefix + "craft_index.json": "file"}
        if match := _REVISION_DIR.match(prefix):
            # The instance verifies manifest/asset membership at commit time (contract, step 2) and
            # re-verifies every byte it serves; the listing is therefore derived from the manifest.
            craft_id, hexdigest = match[1], match[2]
            self._fetch(craft_id, hexdigest, [CRAFT_DOCUMENT_FILENAME, CRAFT_MANIFEST_FILENAME])
            manifest = inspect_manifest(
                self._files[(craft_id, hexdigest, CRAFT_MANIFEST_FILENAME)], "sha256:" + hexdigest
            )
            return {prefix + path: "file" for path in (*manifest.files, CRAFT_MANIFEST_FILENAME)}
        return {}

    def _read(self, path: str, maximum: int, expected_size: int | None = None) -> File:
        file = self._load(path)
        if len(file.content) > maximum:
            raise InvalidDataError(path, "file exceeds size limit")
        if expected_size is not None and len(file.content) != expected_size:
            raise InvalidDataError(path, "file size differs from manifest")
        return replace(file, path=path)

    def _load(self, path: str) -> File:
        if path == ROOT + STORE_METADATA_FILENAME:
            return File(path, self.store_row.metadata)
        if match := _REVISION_FILE.match(path):
            craft_id, hexdigest, name = match.groups()
            if (craft_id, hexdigest, name) not in self._files:
                group = list(_CONTROL) if name in _CONTROL else [name]
                self._fetch(craft_id, hexdigest, group)
            try:
                return self._files[(craft_id, hexdigest, name)]
            except KeyError:
                raise InvalidDataError(path, "revision file is missing on the instance") from None
        row_match = re.match(rf"^{re.escape(ROOT + CRAFTS_DIR)}/(craft_[0-9a-z]+)/craft_index\.json$", path)
        if row_match:
            row = self.row(row_match[1])
            if row is None:
                raise InvalidDataError(path, "craft index is missing on the instance")
            return File(path, row.index_raw)
        raise InvalidDataError(path, "unexpected store path")

    def _fetch(self, craft_id: str, hexdigest: str, paths: list[str] | None) -> None:
        try:
            files = self.client.revision_files(self.store_path, craft_id, "sha256:" + hexdigest, paths)
        except OperationError as exc:
            if exc.code == "NotFound":
                raise InvalidDataError(
                    f"revisions/{hexdigest}", "a revision the index lists is missing on the instance"
                ) from exc
            raise
        for file in files:
            self._files[(craft_id, hexdigest, file.path)] = File(file.path, file.content, file.executable)

    def prefetch_revision(self, craft_id: str, digest: str) -> None:
        """Load every file of a revision in one call, ahead of a complete verification."""
        hexdigest = digest.removeprefix("sha256:")
        self._fetch(craft_id, hexdigest, None)
