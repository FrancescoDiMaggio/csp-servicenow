"""OAuth 2.0 authorization code + PKCE (RFC 7636) against a ServiceNow instance.

``login()`` runs the browser leg once (loopback redirect, ``state`` check, code exchange at
``/oauth_token.do`` without a client secret) and stores the tokens; ``OAuthPkceAuth`` is the
provider ``serve`` uses: Bearer access token, refreshed on expiry or after a 401.

Tokens live in the macOS keychain (service ``csp-servicenow``, account ``<host>:oauth``) or, on other
platforms, in a ``0600`` file (see ``FileTokenStore``). They are never logged: ``repr()`` redacts them.
"""

from __future__ import annotations

import base64
import hashlib
import http.server
import json
import os
import secrets
import subprocess
import sys
import threading
import time
import webbrowser
from collections.abc import Callable
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import parse_qs, urlencode, urlsplit

import httpx
from csp_sdk.errors import UnauthenticatedError

KEYCHAIN_SERVICE = "csp-servicenow"
#: Client registered by the app's ``src/fluent/oauth.now.ts`` (public client, no secret, PKCE S256).
DEFAULT_CLIENT_ID = "d30cd5232fc659a14f3da6a743610cb8"
DEFAULT_PORT = 8765
ENV_TOKEN_FILE = "CSP_SN_OAUTH_FILE"  # noqa: S105 - name of an environment variable
ENV_STORE = "CSP_SN_TOKEN_STORE"  # "keychain" | "file"
ENV_REFRESH_TOKEN = "CSP_SN_REFRESH_TOKEN"  # noqa: S105 - read-only fallback, see README
EXPIRY_SKEW = 60.0  # refresh this many seconds before the access token expires
LOGIN_TIMEOUT = 300.0


class OAuthError(Exception):
    """The login flow failed (message is safe to print: it never contains a token)."""


def login_hint(url: str) -> str:
    """The message shown when there is no usable token."""
    return f"run: csp-backend-servicenow login --instance {url}"


# -- PKCE ----------------------------------------------------------------------------------------


def make_verifier() -> str:
    """A 43-character high-entropy code verifier (RFC 7636 section 4.1)."""
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode("ascii")


def challenge_for(verifier: str) -> str:
    """``BASE64URL(SHA256(verifier))`` (method S256)."""
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode("ascii")


def authorize_url(base: str, client_id: str, redirect_uri: str, challenge: str, state: str) -> str:
    """The URL the browser is sent to."""
    query = urlencode(
        {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": state,
        }
    )
    return f"{base.rstrip('/')}/oauth_auth.do?{query}"


# -- token storage -------------------------------------------------------------------------------


@dataclass
class Tokens:
    """What is persisted. ``expires_at`` is epoch seconds; ``user`` is the user_name seen at login."""

    access_token: str
    refresh_token: str
    expires_at: float
    client_id: str = DEFAULT_CLIENT_ID
    user: str | None = None

    def __repr__(self) -> str:
        return f"Tokens(expires_at={self.expires_at}, user={self.user!r}, <redacted>)"


def _dump(tokens: Tokens) -> str:
    return json.dumps(asdict(tokens), separators=(",", ":"))


def _load(raw: str | None) -> Tokens | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
        return Tokens(
            access_token=str(data.get("access_token", "")),
            refresh_token=str(data["refresh_token"]),
            expires_at=float(data.get("expires_at", 0)),
            client_id=str(data.get("client_id", DEFAULT_CLIENT_ID)),
            user=data.get("user") if isinstance(data.get("user"), str) else None,
        )
    except (ValueError, KeyError, TypeError, AttributeError):
        return None


class TokenStore(Protocol):
    """Persists one instance's tokens."""

    def load(self) -> Tokens | None: ...
    def save(self, tokens: Tokens) -> None: ...
    def clear(self) -> None: ...


class KeychainTokenStore:
    """macOS keychain, service ``csp-servicenow``, account ``<host>:oauth``.

    Writes go through ``security -i`` (commands on stdin) so tokens never appear in a process listing.
    """

    def __init__(self, host: str) -> None:
        self.account = f"{host}:oauth"

    def load(self) -> Tokens | None:
        try:
            done = subprocess.run(  # noqa: S603
                ["/usr/bin/security", "find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", self.account, "-w"],
                capture_output=True, text=True, check=False, timeout=30,
            )
        except (OSError, subprocess.SubprocessError):
            return None
        return _load(done.stdout.strip()) if done.returncode == 0 else None

    def save(self, tokens: Tokens) -> None:
        payload = _dump(tokens)
        # JSON itself contains double quotes: use the hex form (-X) to avoid any quoting.
        command = (
            f'add-generic-password -U -s {KEYCHAIN_SERVICE} -a "{self.account}" '
            f'-X {payload.encode().hex()}\n'
        )
        try:
            done = subprocess.run(  # noqa: S603
                ["/usr/bin/security", "-i"], input=command, capture_output=True, text=True, check=False, timeout=30
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise OAuthError(f"cannot write the keychain: {type(exc).__name__}") from exc
        if done.returncode != 0 or "error" in done.stderr.lower():
            raise OAuthError("cannot write the keychain item (security exited with an error)")

    def clear(self) -> None:
        subprocess.run(  # noqa: S603
            ["/usr/bin/security", "delete-generic-password", "-s", KEYCHAIN_SERVICE, "-a", self.account],
            capture_output=True, check=False, timeout=30,
        )


class FileTokenStore:
    """A ``0600`` JSON file: ``$CSP_SN_OAUTH_FILE`` or ``~/.config/csp-servicenow/oauth-<host>.json``.

    This is the fallback for platforms without the macOS keychain; protect the directory accordingly.
    """

    def __init__(self, host: str, path: Path | None = None) -> None:
        env = os.environ.get(ENV_TOKEN_FILE)
        self.path = path or (Path(env) if env else Path(f"~/.config/csp-servicenow/oauth-{host}.json")).expanduser()

    def load(self) -> Tokens | None:
        try:
            return _load(self.path.read_text(encoding="utf-8"))
        except OSError:
            return None

    def save(self, tokens: Tokens) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        tmp = self.path.with_name(self.path.name + ".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(_dump(tokens))
        os.replace(tmp, self.path)

    def clear(self) -> None:
        self.path.unlink(missing_ok=True)


class EnvRefreshTokenStore:
    """Read-only fallback: ``CSP_SN_REFRESH_TOKEN`` (a refresh token obtained elsewhere); kept in memory."""

    def __init__(self, inner: TokenStore) -> None:
        self.inner, self._memory = inner, None

    def load(self) -> Tokens | None:
        return self.inner.load() or self._memory or self._from_env()

    @staticmethod
    def _from_env() -> Tokens | None:
        token = os.environ.get(ENV_REFRESH_TOKEN)
        return Tokens("", token, 0.0) if token else None

    def save(self, tokens: Tokens) -> None:
        self._memory = tokens
        try:
            self.inner.save(tokens)
        except (OAuthError, OSError):
            pass  # read-only environment: keep it in memory for this process

    def clear(self) -> None:
        self._memory = None
        self.inner.clear()


def default_store(host: str) -> TokenStore:
    """Keychain on macOS (unless ``CSP_SN_TOKEN_STORE=file``), the 0600 file elsewhere; env refresh token as a last resort."""
    choice = os.environ.get(ENV_STORE) or ("keychain" if sys.platform == "darwin" else "file")
    inner: TokenStore = KeychainTokenStore(host) if choice == "keychain" else FileTokenStore(host)
    return EnvRefreshTokenStore(inner)


# -- token endpoint ------------------------------------------------------------------------------


def token_request(
    url: str, form: dict[str, str], *, transport: httpx.BaseTransport | None = None, now: Callable[[], float] = time.time
) -> tuple[dict[str, Any] | None, str]:
    """POST ``/oauth_token.do``. Returns ``(token_response, "")`` or ``(None, error_code)``."""
    try:
        with httpx.Client(transport=transport, timeout=60.0, follow_redirects=False) as http:
            response = http.post(
                f"{url.rstrip('/')}/oauth_token.do", data=form, headers={"Accept": "application/json"}
            )
    except httpx.HTTPError as exc:
        return None, f"network:{type(exc).__name__}"
    try:
        body = response.json()
    except ValueError:
        body = None
    if response.status_code == 200 and isinstance(body, dict) and body.get("access_token"):
        return body, ""
    error = body.get("error") if isinstance(body, dict) and isinstance(body.get("error"), str) else ""
    return None, error or f"http_{response.status_code}"


def _tokens_from(body: dict[str, Any], client_id: str, now: float, previous: Tokens | None = None) -> Tokens:
    expires_in = body.get("expires_in")
    seconds = float(expires_in) if isinstance(expires_in, (int, float, str)) and str(expires_in).isdigit() else 1800.0
    refresh = body.get("refresh_token") or (previous.refresh_token if previous else None)
    if not refresh:
        raise OAuthError("the instance returned no refresh token (is the OAuth client allowed to issue them?)")
    return Tokens(str(body["access_token"]), str(refresh), now + seconds, client_id, previous.user if previous else None)


# -- the serve-time provider ---------------------------------------------------------------------


class OAuthPkceAuth:
    """Bearer auth from stored tokens; refreshes on expiry and (via ``invalidate``) after a 401.

    No token stored -> ``UnauthenticatedError`` (1010) telling the user to run ``login``.
    If a refresh fails because the refresh token is gone, the store is re-read once (another process may
    have logged in again). When the stored identity then differs from the one held in memory, the call
    fails with reason ``authentication_changed`` so the caller reviews the account before retrying.
    """

    def __init__(
        self,
        host: str,
        url: str,
        client_id: str = DEFAULT_CLIENT_ID,
        *,
        store: TokenStore | None = None,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self.host, self.url, self.client_id = host, url.rstrip("/"), client_id
        self.store = store or default_store(host)
        self._clock = clock
        self._transport: httpx.BaseTransport | None = None
        self._tokens: Tokens | None = None
        self._lock = threading.Lock()
        self._changed = False
        self.refreshes = 0

    @property
    def user(self) -> str | None:
        """The user_name recorded at login (None if unknown)."""
        return self._tokens.user if self._tokens else None

    def attach(self, transport: httpx.BaseTransport | None) -> None:
        """Use the client's transport for the token endpoint."""
        self._transport = transport

    def invalidate(self) -> None:
        """A request got 401: force a refresh on the next ``headers()``."""
        with self._lock:
            if self._tokens is not None:
                self._tokens.expires_at = 0.0

    def headers(self) -> dict[str, str]:
        """``Authorization: Bearer <access token>``, refreshed when needed."""
        with self._lock:
            if self._tokens is None:
                self._tokens = self.store.load()
                if self._tokens is None:
                    raise UnauthenticatedError(f"not logged in to {self.host}; {login_hint(self.url)}")
            if self._changed:
                self._changed = False
                raise UnauthenticatedError(
                    f"the authenticated account for {self.host} changed; review it and retry",
                    reason="authentication_changed",  # type: ignore[arg-type]
                )
            if self._clock() >= self._tokens.expires_at - EXPIRY_SKEW or not self._tokens.access_token:
                self._refresh()
            return {"Authorization": "Bearer " + self._tokens.access_token}

    def authorization(self) -> str:
        """The ``Authorization`` header value."""
        return self.headers()["Authorization"]

    def _refresh(self) -> None:
        current = self._tokens
        assert current is not None
        body, error = token_request(
            self.url,
            {"grant_type": "refresh_token", "refresh_token": current.refresh_token, "client_id": self.client_id},
            transport=self._transport,
        )
        if body is None and error == "invalid_grant":
            # Maybe another process refreshed (rotation) or the user logged in again: look at the store once.
            stored = self.store.load()
            if stored is not None and stored.refresh_token != current.refresh_token:
                changed = stored.user is not None and current.user is not None and stored.user != current.user
                self._tokens = stored
                if changed:
                    self._changed = True
                    raise UnauthenticatedError(
                        f"the authenticated account for {self.host} changed; review it and retry",
                        reason="authentication_changed",  # type: ignore[arg-type]
                    )
                if self._clock() < stored.expires_at - EXPIRY_SKEW and stored.access_token:
                    return
                body, error = token_request(
                    self.url,
                    {"grant_type": "refresh_token", "refresh_token": stored.refresh_token, "client_id": self.client_id},
                    transport=self._transport,
                )
                current = stored
        if body is None:
            if error.startswith("network:"):
                raise UnauthenticatedError(f"cannot reach {self.host} to refresh the token ({error[8:]})")
            raise UnauthenticatedError(f"the login for {self.host} expired or was revoked; {login_hint(self.url)}")
        self._tokens = _tokens_from(body, self.client_id, self._clock(), current)
        self.refreshes += 1
        try:
            self.store.save(self._tokens)
        except (OAuthError, OSError):
            pass  # keep working in memory; the next process will have to log in again

    def __repr__(self) -> str:
        return f"OAuthPkceAuth(host={self.host!r}, client_id={self.client_id!r}, tokens=<redacted>)"


# -- the interactive login -----------------------------------------------------------------------

PAGE = (
    "<!doctype html><meta charset=utf-8><title>csp-servicenow</title>"
    "<body style='font-family:sans-serif;margin:3em'><h2>{title}</h2><p>{text}</p>"
)


class _Callback(http.server.BaseHTTPRequestHandler):
    server: _LoopbackServer  # type: ignore[assignment]

    def do_GET(self) -> None:  # noqa: N802 - http.server API
        parts = urlsplit(self.path)
        if parts.path != "/callback":
            self._reply(404, "Not found", "")
            return
        query = {k: v[0] for k, v in parse_qs(parts.query).items()}
        self.server.result = query
        ok = "code" in query and "error" not in query
        self._reply(200 if ok else 400, "Signed in" if ok else "Sign-in failed", "You can close this tab.")
        self.server.done.set()

    def _reply(self, status: int, title: str, text: str) -> None:
        body = PAGE.format(title=title, text=text).encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002 - never log the query (it holds the code)
        return


class _LoopbackServer(http.server.HTTPServer):
    def __init__(self, port: int) -> None:
        super().__init__(("127.0.0.1", port), _Callback)
        self.result: dict[str, str] | None = None
        self.done = threading.Event()


def login(
    url: str,
    *,
    client_id: str = DEFAULT_CLIENT_ID,
    port: int = DEFAULT_PORT,
    store: TokenStore | None = None,
    open_browser: Callable[[str], object] = webbrowser.open,
    transport: httpx.BaseTransport | None = None,
    timeout: float = LOGIN_TIMEOUT,
    clock: Callable[[], float] = time.time,
    api_base: str | None = None,
    echo: Callable[[str], None] = lambda message: print(message, file=sys.stderr),
) -> Tokens:
    """Run the authorization-code + PKCE flow and store the tokens.

    ``open_browser`` receives the authorization URL; tests pass a callable that plays the browser.
    Raises OAuthError with a message that never contains a token.
    """
    url = url.rstrip("/")
    host = (urlsplit(url).hostname or "").lower()
    store = store or default_store(host)
    verifier, state = make_verifier(), secrets.token_urlsafe(24)
    try:
        server = _LoopbackServer(port)
    except OSError as exc:
        raise OAuthError(f"cannot listen on 127.0.0.1:{port} ({exc.strerror}); use --port or stop the other program") from exc
    redirect_uri = f"http://127.0.0.1:{server.server_address[1]}/callback"
    target = authorize_url(url, client_id, redirect_uri, challenge_for(verifier), state)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        echo(f"Opening the browser to sign in to {host} ...\nIf nothing opens, visit:\n{target}")
        try:
            open_browser(target)
        except Exception:  # noqa: BLE001 - the printed URL is the fallback
            pass
        if not server.done.wait(timeout):
            raise OAuthError("timed out waiting for the browser to return to the loopback address")
        result = server.result or {}
    finally:
        server.shutdown()
        server.server_close()
    if "error" in result:
        raise OAuthError(f"the instance refused the login: {result.get('error')} {result.get('error_description', '')}".strip())
    if not secrets.compare_digest(result.get("state", ""), state):
        raise OAuthError("the state returned by the browser does not match; login aborted")
    code = result.get("code")
    if not code:
        raise OAuthError("the browser returned no authorization code")
    body, error = token_request(
        url,
        {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirect_uri,
            "client_id": client_id,
            "code_verifier": verifier,
        },
        transport=transport,
    )
    if body is None:
        raise OAuthError(f"the token exchange failed ({error})")
    tokens = _tokens_from(body, client_id, clock())
    tokens.user = _whoami(api_base or f"{url}/api/x_snc_csp_store/csp/v1", tokens.access_token, transport)
    store.save(tokens)
    return tokens


def _whoami(api_base: str, access_token: str, transport: httpx.BaseTransport | None) -> str | None:
    """The user_name behind the token (None when the app is not reachable yet)."""
    try:
        with httpx.Client(transport=transport, timeout=30.0, follow_redirects=False) as http:
            response = http.get(
                f"{api_base}/whoami", headers={"Accept": "application/json", "Authorization": f"Bearer {access_token}"}
            )
        body = response.json()
    except (httpx.HTTPError, ValueError):
        return None
    if isinstance(body, dict) and set(body) == {"result"}:
        body = body["result"]
    name = body.get("user_name") if response.status_code == 200 and isinstance(body, dict) else None
    return name if isinstance(name, str) and name else None
