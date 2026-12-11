"""Build the sorted craft catalog of one store from ``crafts/list`` rows."""

from __future__ import annotations

from csp_sdk.backend.model_errors import stored_data
from csp_sdk.model import parse_index
from csp_sdk.model.catalog import SearchEntry, summary_entry
from csp_sdk.model.identity import StoreUri
from csp_sdk.model.metadata import parse_metadata
from csp_sdk.model.revision import VerifiedCraftMetadata, catalog_summary
from csp_sdk.toolbox.listing import CatalogIndex, CatalogPager, catalog_version

from csp_backend_servicenow.client import CraftRow, InstanceClient


def _entry(store: StoreUri, row: CraftRow) -> SearchEntry:
    default = row.default_revision
    assert default is not None  # noqa: S101 - callers skip rows without a default revision
    with stored_data():
        index = parse_index(row.index_raw, store, row.craft_id)
        metadata = parse_metadata(default.frontmatter_json.encode("utf-8"), yaml_document=False)
        summary = catalog_summary(index, VerifiedCraftMetadata(default.digest, metadata))
        return summary_entry(store, row.craft_id, summary)


def load_catalog(client: InstanceClient, store: StoreUri, store_path: str, pager: CatalogPager) -> CatalogIndex:
    """Fetch every listed craft and return the catalog, reusing a retained one when nothing changed.

    The catalog is sorted in code-point order on (name, craft ID) by the SDK.
    """
    rows = [row for row in client.crafts_list_all(store_path) if not row.deleted and row.default_revision is not None]
    version = catalog_version(str(store), *sorted(f"{row.craft_id}={row.index_digest}" for row in rows))
    cached = pager.cached(store, version)
    if cached is not None:
        return cached
    urls = {row.craft_id: row.browser_url for row in rows}
    entries = [_entry(store, row) for row in rows]
    return pager.index(store, version, lambda: entries, browser_url=lambda entry: urls.get(entry.uri.id))  # type: ignore[arg-type,return-value]
