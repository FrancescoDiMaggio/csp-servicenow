"""The ServiceNow CSP backend: SDK operations implemented over the instance REST contract."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote, unquote, urlsplit

import httpx
from csp_sdk.backend import (
    BackendOperations,
    CraftListPage,
    CraftListRequest,
    DeleteResult,
    DeletionChange,
    FetchResult,
    LifecycleChange,
    LifecycleClear,
    MutationResult,
    ResolveResult,
    RevisionDeleteResult,
    SearchFailure,
    SearchRequest,
    SearchResult,
    StaticBackend,
    StoreAudience,
    StoreCreateResult,
    StoreSearchHit,
    StoreSearchRequest,
    UriPrefixAddressing,
)
from csp_sdk.backend.addressing import scope_mismatch
from csp_sdk.backend.contracts import MAX_STORE_SEARCH_LIMIT
from csp_sdk.backend.model_errors import confirmed_rejection, stored_data
from csp_sdk.backend.search import SearchAccumulator
from csp_sdk.backend.store import reviewed_store, store_submission
from csp_sdk.errors import (
    AlreadyExistsError,
    ErrorReason,
    InvalidParameterError,
    NotFoundError,
    OperationError,
    Resource,
    ResourceKind,
    UnavailableError,
)
from csp_sdk.model import (
    CraftIndex,
    CraftTombstone,
    CraftUri,
    RevisionFiles,
    parse_index,
)
from csp_sdk.model.audience import Audience
from csp_sdk.model.craft_document import CRAFT_DOCUMENT_FILENAME
from csp_sdk.model.documents import canonical_json
from csp_sdk.model.errors import CspError
from csp_sdk.model.identity import StoreUri, UserUri
from csp_sdk.model.index import parse_tombstone
from csp_sdk.model.publication import index_timestamp, select_fetch_revision
from csp_sdk.model.revision import (
    CRAFT_MANIFEST_FILENAME,
    File,
    VerifiedRevision,
    check_publication,
    inspect_manifest,
)
from csp_sdk.model.store import store_metadata_digest
from csp_sdk.toolbox.file_store import check_file_request
from csp_sdk.toolbox.listing import CatalogPager
from csp_sdk.toolbox.literal_search import LiteralSearch, PreparedContent, store_match
from csp_sdk.toolbox.publication import (
    PublicationChecks,
    check_deletion_uri,
    check_lifecycle_uri,
    check_precondition,
    lifecycle_settled,
    plan_deletion,
    plan_lifecycle,
    plan_revision_deletion,
    publication_settled,
    revision_deletion_settled,
)

from csp_backend_servicenow.catalog import load_catalog
from csp_backend_servicenow.client import CraftRow, InstanceClient, b64
from csp_backend_servicenow.config import Config
from csp_backend_servicenow.session import StoreSession

Clock = Callable[[], datetime]


def _sha(raw: bytes) -> str:
    return "sha256:" + hashlib.sha256(raw).hexdigest()


class ServiceNowBackend:
    """Operations for every configured instance; the instance is chosen from the StoreUri host."""

    def __init__(self, clients: dict[str, InstanceClient], clock: Clock | None = None) -> None:
        if not clients:
            raise ValueError("at least one instance is required")
        self.clients = clients
        self.clock: Clock = clock or (lambda: datetime.now(UTC))
        self.addressing = UriPrefixAddressing(*(client.config.uri_prefix for client in clients.values()))
        self.pager = CatalogPager()
        self.checks = PublicationChecks(self.fetch_revision)

    # -- helpers -----------------------------------------------------------------------------

    def bind(self, store: StoreUri) -> tuple[InstanceClient, str]:
        """Pick the instance from the store host and derive the store path (no leading slash)."""
        self.addressing.validate_store(store)
        parts = urlsplit(str(store))
        client = self.clients.get(parts.netloc.lower())
        if client is None:
            raise scope_mismatch()
        path = unquote(parts.path).strip("/")
        if not path:
            raise InvalidParameterError("a store URI needs a path", reason=ErrorReason.INVALID_STORE_URI)
        return client, path

    def session(self, store: StoreUri) -> StoreSession:
        """A fresh single-operation view of one store."""
        client, path = self.bind(store)
        return StoreSession(client, store, path)

    @staticmethod
    def actor(client: InstanceClient) -> str:
        """The UserUri of the authenticated user: ``<host>/<user_name>``."""
        return str(UserUri(f"{client.config.hostname}/{client.whoami()}"))

    def _client_for_prefix(self, prefix: str) -> InstanceClient | None:
        for client in self.clients.values():
            if prefix.startswith(client.config.uri_prefix) or client.config.uri_prefix.startswith(prefix):
                return client
        return None

    @staticmethod
    def _store_uri(client: InstanceClient, path: str) -> StoreUri:
        return StoreUri(client.config.uri_prefix + quote(path, safe="/"))

    # -- reads -------------------------------------------------------------------------------

    def whoami(self, store_uri_prefix: str) -> str | None:
        """UserUri for the instance named by the prefix, or None when no instance matches."""
        client = self._client_for_prefix(store_uri_prefix)
        return self.actor(client) if client is not None else None

    def resolve(self, store: StoreUri) -> ResolveResult:
        """Check access and canonical store metadata (``stores/get``)."""
        session = self.session(store)
        metadata = session.reader.store_metadata()
        return ResolveResult(metadata, session.audience, session.store_row.browser_url)

    def fetch(self, uri: CraftUri) -> FetchResult:
        """Manifest and CRAFT.md of the selected revision, plus the current index."""
        session = self.session(uri.store)
        session.reader.store_metadata()
        index = self._index(session, uri)
        selected = select_fetch_revision(index, uri)
        content = session.reader.content(index, selected)
        return FetchResult(uri, index, content.files, session.browser_url(uri.id))

    def fetch_revision(self, uri: CraftUri) -> FetchResult:
        """Every file of a revision, for source verification during publication."""
        session = self.session(uri.store)
        session.reader.store_metadata()
        index = self._index(session, uri)
        selected = uri.digest or index.default_revision_digest
        if selected in index.revisions and index.revisions[selected].deleted is None:
            session.prefetch_revision(uri.id, selected)
        return FetchResult(uri, index, session.reader.revision(index, selected).files, session.browser_url(uri.id))

    def fetch_file(self, uri: CraftUri, path: str) -> File:
        """One verified file of a pinned revision."""
        selected = check_file_request(uri, path)
        session = self.session(uri.store)
        session.reader.store_metadata()
        return session.reader.revision_file(self._index(session, uri), selected, path)

    @staticmethod
    def _index(session: StoreSession, uri: CraftUri) -> CraftIndex:
        index = session.index(uri.id)
        if index is None:
            raise NotFoundError("Craft is not published", resource=Resource(kind=ResourceKind.CRAFT))
        return index

    def list_crafts(self, request: CraftListRequest) -> CraftListPage:
        """One page of the store catalog, ordered by (name, craft ID) in code-point order."""
        client, path = self.bind(request.store)
        return self.pager.page(request, lambda: load_catalog(client, request.store, path, self.pager))

    def search(self, request: SearchRequest) -> SearchResult:
        """Metadata search over listed default revisions (no content search)."""
        if request.query is not None and request.target != "metadata":
            raise InvalidParameterError("content search is not supported", reason=ErrorReason.INVALID_CHOICE)
        errors: list[SearchFailure] = []
        stores = request.stores
        if stores is None:
            stores = self._accessible_stores(errors)
        for store in stores:
            self.addressing.validate_store(store)
        identity = self.addressing.store_identity
        accumulated = SearchAccumulator(request.limit, query=request.query, store_identity=identity)
        search = LiteralSearch(request)
        urls: dict[str, str | None] = {}

        def no_content(_entry: object) -> PreparedContent:
            raise AssertionError("metadata search reads no revision content")

        for store in stores:
            try:
                client, path = self.bind(store)
                catalog = load_catalog(client, store, path, self.pager)
                for entry in catalog.entries:
                    urls[str(entry.uri)] = catalog.browser_url(entry) if catalog.browser_url else None
                accumulated.merge(search.scan_entries(catalog.entries, no_content, store_identity=identity))  # type: ignore[arg-type]
            except (CspError, OperationError) as exc:
                errors.append(SearchFailure.from_error(exc, store))
        result = accumulated.result(tuple(errors))
        return replace(
            result,
            hits=tuple(replace(hit, browser_url=urls.get(str(hit.craft.uri))) for hit in result.hits),
        )

    def _accessible_stores(self, errors: list[SearchFailure]) -> tuple[StoreUri, ...]:
        found: list[StoreUri] = []
        for client in self.clients.values():
            try:
                found.extend(
                    self._store_uri(client, item["path"]) for item in client.stores_search("", MAX_STORE_SEARCH_LIMIT)
                )
            except OperationError as exc:
                errors.append(SearchFailure.from_error(exc))
        return tuple(sorted(found, key=str)[:MAX_STORE_SEARCH_LIMIT])

    def search_stores(self, request: StoreSearchRequest) -> tuple[StoreSearchHit, ...]:
        """Browse or search stores visible to the caller on the instance(s) the prefix names."""
        prefix = request.store_uri_prefix
        if prefix is not None and not prefix.startswith("csp+https://"):
            raise InvalidParameterError(
                "store search requires an https URI prefix",
                reason=ErrorReason.INVALID_STORE_URI,
                parameter="/store_uri_prefix",
            )
        clients = (
            list(self.clients.values())
            if prefix is None
            else [
                c
                for c in self.clients.values()
                if c.config.uri_prefix.startswith(prefix) or prefix.startswith(c.config.uri_prefix)
            ]
        )
        terms = tuple(request.query.text.split()) if request.query is not None else ()
        # The instance matches one substring; send the longest term and apply every term here.
        probe = max(terms, key=len) if terms else ""
        hits: dict[str, StoreSearchHit] = {}
        for client in clients:
            for item in client.stores_search(probe, MAX_STORE_SEARCH_LIMIT):
                store = self._store_uri(client, item["path"])
                if prefix is not None and not str(store).startswith(prefix):
                    continue
                text = json.dumps(
                    {
                        "name": item.get("name") or "",
                        "description": item.get("description") or "",
                        "tags": list(item.get("tags") or []),
                    },
                    ensure_ascii=False,
                )
                haystack = (item["path"] + "\n" + text).casefold()
                if not all(term.casefold() in haystack for term in terms):
                    continue
                match = store_match(text, terms) if terms else None
                hits.setdefault(str(store), StoreSearchHit(store, match, item.get("browser_url")))
        return tuple(hits[key] for key in sorted(hits))[: request.limit]

    # -- store writes ------------------------------------------------------------------------

    def create_store(self, store: StoreUri, metadata: bytes, store_audience: StoreAudience) -> StoreCreateResult:
        """Create a store at the URI's path; an identical existing store is an idempotent success."""
        client, path = self.bind(store)
        with confirmed_rejection():
            store_submission(store, metadata)
        digest = store_metadata_digest(metadata)
        try:
            row = client.stores_create(path, metadata, digest, store_audience.scope)
        except AlreadyExistsError:
            try:
                row = client.stores_get(path)
            except OperationError:
                row = None
            if row is None or row.metadata_digest != digest or row.audience != store_audience.scope:
                raise
        if row.metadata_digest != digest:
            raise UnavailableError("store creation was not confirmed: the instance stored different metadata")
        return StoreCreateResult(
            store_uri=store,
            store_metadata_digest=digest,
            store_audience=Audience(scope=row.audience),  # type: ignore[arg-type]
            browser_url=row.browser_url,
        )

    def update_store(self, store: StoreUri, metadata: bytes, expected: str) -> str:
        """Replace store metadata under a compare-and-swap on the metadata digest."""
        client, path = self.bind(store)
        with confirmed_rejection():
            reviewed_store(expected)
            store_submission(store, metadata)
        digest = store_metadata_digest(metadata)
        row = client.stores_get(path)
        if row.metadata_digest == digest:
            return digest
        row = client.stores_update(path, metadata, digest, expected)
        if row.metadata_digest != digest:
            raise UnavailableError("store update was not confirmed: the instance stored different metadata")
        return digest

    # -- craft writes ------------------------------------------------------------------------

    def publish(self, uri: CraftUri, files: RevisionFiles, source: CraftUri | None = None) -> MutationResult:
        """Create a previously unpublished Craft."""
        return self._publish(uri, files, None, source)

    def update(
        self, uri: CraftUri, files: RevisionFiles, expected_index_digest: str, source: CraftUri | None = None
    ) -> MutationResult:
        """Select a revision only while the reviewed index is current."""
        return self._publish(uri, files, expected_index_digest, source)

    def _publish(
        self, uri: CraftUri, bundle: RevisionFiles, expected: str | None, source: CraftUri | None
    ) -> MutationResult:
        with confirmed_rejection():
            prepared = self.checks.prepare(uri, bundle, source)
        verified = prepared.revision
        session = self.session(uri.store)
        by = self.actor(session.client)
        with confirmed_rejection():
            session.reader.store_metadata()
            old = session.index(uri.id)
            if old is not None and publication_settled(old, verified, by, source, expected=expected):
                check_publication(verified, audience=session.audience)
                session.prefetch_revision(uri.id, verified.digest)
                session.reader.revision(old, verified.digest)
                return MutationResult(uri, verified.digest, old, session.browser_url(uri.id))
            check_precondition(old, expected)
            retained = (
                old is not None and verified.digest in old.revisions and old.revisions[verified.digest].deleted is None
            )
            if retained:
                session.prefetch_revision(uri.id, verified.digest)
            index = self.checks.plan(
                uri,
                prepared,
                by,
                old,
                index_timestamp(self.clock(), old.updated_at if old else None),
                read_metadata=session.reader.metadata,
                read_revision=session.reader.revision,
                retained=retained,
                audience=session.audience,
            )
        row = self._commit(
            session,
            uri,
            "publish" if expected is None else "update",
            expected=None if old is None else self._cas(session, uri.id),
            document=index.document(),
            updated_at=index.updated_at,
            revision=self._revision_payload(verified),
        )
        return MutationResult(
            uri, verified.digest, self._parse_index(session, uri, row), row.browser_url or session.browser_url(uri.id)
        )

    def deprecate(
        self, uri: CraftUri, state: LifecycleChange | LifecycleClear, expected_index_digest: str, /
    ) -> MutationResult:
        """Set or clear deprecation."""
        check_lifecycle_uri(uri, revision=False)
        return self._lifecycle(uri, state, expected_index_digest, "deprecate", "undeprecate")

    def revoke(
        self, uri: CraftUri, state: LifecycleChange | LifecycleClear, expected_index_digest: str, /
    ) -> MutationResult:
        """Set or clear revocation of a pinned revision."""
        check_lifecycle_uri(uri, revision=True)
        return self._lifecycle(uri, state, expected_index_digest, "revoke", "unrevoke")

    def _lifecycle(
        self, uri: CraftUri, state: LifecycleChange | LifecycleClear, expected: str, set_op: str, clear_op: str
    ) -> MutationResult:
        session = self.session(uri.store)
        by = self.actor(session.client)
        with confirmed_rejection():
            session.reader.store_metadata()
            existing = session.index(uri.id)
            if existing is not None and lifecycle_settled(uri, existing, state, actor=by):
                return MutationResult(uri, uri.digest or existing.default_revision_digest, existing)
            check_precondition(existing, expected)
            assert existing is not None  # noqa: S101 - check_precondition rejects a missing index
            index, selected = plan_lifecycle(
                uri, existing, state, index_timestamp(self.clock(), existing.updated_at), actor=by
            )
        row = self._commit(
            session,
            uri,
            set_op if isinstance(state, LifecycleChange) else clear_op,
            expected=self._cas(session, uri.id),
            document=index.document(),
            updated_at=index.updated_at,
        )
        return MutationResult(uri, selected, self._parse_index(session, uri, row))

    def delete(self, uri: CraftUri, deletion: DeletionChange, expected_index_digest: str, /) -> DeleteResult:
        """Replace the index with a tombstone and remove every revision."""
        check_deletion_uri(uri)
        session = self.session(uri.store)
        by = self.actor(session.client)
        with confirmed_rejection():
            session.reader.store_metadata()
            record = session.record(uri.id)
            if isinstance(record, CraftTombstone):
                return DeleteResult(uri, record)
            check_precondition(record, expected_index_digest)
            assert record is not None  # noqa: S101
            tombstone = plan_deletion(record, deletion, index_timestamp(self.clock(), record.updated_at), actor=by)
        row = self._commit(
            session,
            uri,
            "delete",
            expected=self._cas(session, uri.id),
            document=tombstone.document(),
            updated_at=tombstone.updated_at,
            delete_revisions=[digest for digest, item in record.revisions.items() if item.deleted is None],
        )
        with stored_data():
            return DeleteResult(uri, parse_tombstone(row.index_raw, uri.id))

    def delete_revision(
        self, uri: CraftUri, deletion: DeletionChange, expected_index_digest: str, /
    ) -> RevisionDeleteResult:
        """Mark one non-default revision deleted and remove its files."""
        session = self.session(uri.store)
        by = self.actor(session.client)
        with confirmed_rejection():
            session.reader.store_metadata()
            existing = session.index(uri.id)
            if existing is not None and revision_deletion_settled(uri, existing):
                return RevisionDeleteResult(uri, existing)
            check_precondition(existing, expected_index_digest)
            assert existing is not None  # noqa: S101
            index = plan_revision_deletion(
                uri, existing, deletion, index_timestamp(self.clock(), existing.updated_at), actor=by
            )
        row = self._commit(
            session,
            uri,
            "delete_revision",
            expected=self._cas(session, uri.id),
            document=index.document(),
            updated_at=index.updated_at,
            delete_revisions=[uri.digest],
        )
        return RevisionDeleteResult(uri, self._parse_index(session, uri, row))

    # -- commit plumbing ---------------------------------------------------------------------

    @staticmethod
    def _cas(session: StoreSession, craft_id: str) -> str:
        """The index digest as stored by the instance: the token its compare-and-swap expects."""
        row = session.row(craft_id)
        assert row is not None  # noqa: S101 - callers only commit changes to existing crafts
        return row.index_digest

    @staticmethod
    def _revision_payload(revision: VerifiedRevision) -> dict[str, Any]:
        manifest_file = revision.files.get(CRAFT_MANIFEST_FILENAME)
        manifest = inspect_manifest(manifest_file, revision.digest)
        assets = []
        for file in revision.files.files:
            if file.path in {CRAFT_MANIFEST_FILENAME, CRAFT_DOCUMENT_FILENAME}:
                continue
            record = manifest.files[file.path]
            assets.append(
                {
                    "path": file.path,
                    "b64": b64(file.content),
                    "sha256": record.sha256,
                    "size": record.size,
                    "media_type": record.media_type,
                    "executable": record.executable,
                }
            )
        return {
            "digest": revision.digest,
            "manifest_b64": b64(manifest_file.content),
            "craft_md_b64": b64(revision.files.get(CRAFT_DOCUMENT_FILENAME).content),
            "frontmatter_json": canonical_json(revision.metadata.document()).decode("utf-8"),
            "assets": assets,
        }

    def _commit(  # noqa: PLR0913
        self,
        session: StoreSession,
        uri: CraftUri,
        operation: str,
        *,
        expected: str | None,
        document: dict,
        updated_at: str,
        revision: dict[str, Any] | None = None,
        delete_revisions: list[str] | None = None,
    ) -> CraftRow:
        """POST ``crafts/commit`` with the canonical RFC 8785 index and confirm the acknowledgement."""
        index_json = canonical_json(document)
        body: dict[str, Any] = {
            "store_path": session.store_path,
            "craft_id": uri.id,
            "operation": operation,
            "expected_index_digest": expected,
            "index_json": index_json.decode("utf-8"),
            "index_digest": _sha(index_json),
            "updated_at": updated_at,
        }
        if revision is not None:
            body["revision"] = revision
        if delete_revisions:
            body["delete_revisions"] = delete_revisions
        row = session.client.crafts_commit(body)
        if row.craft_id != uri.id or row.index_digest != body["index_digest"]:
            raise UnavailableError("commit was not confirmed: the instance acknowledged a different index")
        return row

    @staticmethod
    def _parse_index(session: StoreSession, uri: CraftUri, row: CraftRow) -> CraftIndex:
        with stored_data():
            return parse_index(row.index_raw, uri.store, uri.id)

    def operations(self) -> BackendOperations:
        """The operations this backend supplies to the SDK."""
        return BackendOperations(
            fetch=self.fetch,
            fetch_file=self.fetch_file,
            resolve=self.resolve,
            whoami=self.whoami,
            list_crafts=self.list_crafts,
            publish=self.publish,
            update=self.update,
            deprecate=self.deprecate,
            revoke=self.revoke,
            delete=self.delete,
            delete_revision=self.delete_revision,
            search=self.search,
            content_search=False,
            search_stores=self.search_stores,
            create_store=self.create_store,
            update_store=self.update_store,
        )


def make_backend(
    config: Config | None = None,
    *,
    transport: httpx.BaseTransport | None = None,
    clock: Clock | None = None,
) -> StaticBackend:
    """Build the backend. ``transport`` and ``clock`` are injection points for in-process tests."""
    if config is None:
        from csp_backend_servicenow.config import load_config

        config = load_config()
    clients = {instance.authority: InstanceClient(instance, transport=transport) for instance in config.instances}
    backend = ServiceNowBackend(clients, clock)
    return StaticBackend(backend.operations(), backend.addressing)
