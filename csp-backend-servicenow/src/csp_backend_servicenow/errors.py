"""Map instance error bodies and HTTP failures onto SDK operation errors."""

from __future__ import annotations

import json
from typing import Any

from csp_sdk.errors import ErrorDetails, OperationError, Resource, ResourceKind
from csp_sdk.errors._codes import ERROR_NAMES

INVALID_PARAMS = -32602
_STATUS_CODES = {400: 1006, 401: 1010, 403: 1003, 404: 1001, 409: 1007, 429: 1009, 500: 1008, 502: 1009, 503: 1009}


def unwrap(body: Any) -> Any:
    """Accept both the bare body and the Scripted REST wrapper ``{"result": ...}``."""
    if isinstance(body, dict) and set(body) == {"result"}:
        return body["result"]
    return body


def parse_json(raw: bytes) -> Any:
    """Decode a response body, returning None when it is empty or not JSON."""
    if not raw:
        return None
    try:
        return json.loads(raw)
    except ValueError:
        return None


def error_from_response(status: int, body: Any, *, default_resource: str | None = None) -> OperationError:
    """Build the SDK error for a failed instance call.

    HTTP 401 always maps to 1010. Otherwise the body's ``error.code`` wins, falling
    back to a status-derived code. The instance does not report which resource a 404
    refers to, so callers pass ``default_resource`` unless the body carries one.
    """
    detail: dict[str, Any] = {}
    unwrapped = unwrap(body)
    if isinstance(unwrapped, dict) and isinstance(unwrapped.get("error"), dict):
        detail = unwrapped["error"]
    code = detail.get("code")
    if status == 401:
        code = 1010
    elif not isinstance(code, int) or isinstance(code, bool):
        code = _STATUS_CODES.get(status, 1009 if status >= 500 else 1006)
    message = detail.get("message") if isinstance(detail.get("message"), str) and detail.get("message") else None
    reason = detail.get("reason") if isinstance(detail.get("reason"), str) else None
    parameter = detail.get("parameter") if isinstance(detail.get("parameter"), str) else None
    resource = _resource(detail.get("resource"), default_resource if code == 1001 else None)
    message = message or f"instance returned HTTP {status}"
    if code == INVALID_PARAMS:
        name = "InvalidParameter"
    else:
        name = ERROR_NAMES.get(code, "Unavailable")
    if name == "PreconditionFailed" and parameter is None:
        parameter = "/expected_index_digest"
    # Only these errors carry a reason; for the others the contract allows no refinement.
    reasoned = name in {"InvalidParameter", "InvalidSubmission", "InvalidStoredData", "Unavailable", "Unauthenticated"}
    parametric = name in {"InvalidParameter", "PreconditionFailed"}
    details = ErrorDetails(
        reason=reason if reasoned else None,
        parameter=parameter if parametric else None,
        resource=resource,
    )
    return OperationError.from_code(name, message, details=details)


def _resource(value: Any, default: str | None) -> Resource | None:
    if isinstance(value, dict) and isinstance(value.get("kind"), str):
        path = value.get("path") if isinstance(value.get("path"), str) else None
        try:
            return Resource(kind=value["kind"], path=path)
        except ValueError:
            pass
    return Resource(kind=default) if default is not None else None


STORE = ResourceKind.STORE
CRAFT = ResourceKind.CRAFT
REVISION = ResourceKind.REVISION
