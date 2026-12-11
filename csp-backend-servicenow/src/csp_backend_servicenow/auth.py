"""Authentication providers for the instance's Scripted REST API.

Secrets are resolved lazily (at the first request), come from the environment or the
macOS keychain, and are never logged: ``repr()`` of every provider redacts them.
"""

from __future__ import annotations

import base64
import os
import threading
import subprocess
import sys
from typing import Any, Protocol

import httpx

from csp_sdk.errors import UnauthenticatedError

KEYCHAIN_SERVICE = "csp-servicenow"
ENV_PASSWORD = "CSP_SN_PASSWORD"  # noqa: S105 - name of an environment variable, not a secret
ENV_TOKEN = "CSP_SN_TOKEN"  # noqa: S105


class AuthProvider(Protocol):
    """Supplies the ``Authorization`` header value for one instance.

    Providers may additionally define ``headers() -> dict[str, str]`` (used instead of
    ``authorization()``), ``invalidate()`` (called on a 401 before one retry) and
    ``attach(transport)`` (receives the HTTP transport the client uses).
    """

    def authorization(self) -> str:
        """Return the full ``Authorization`` header value, or raise UnauthenticatedError."""
        ...


def request_headers(auth: AuthProvider) -> dict[str, str]:
    """The authentication headers of one request."""
    if hasattr(auth, "headers"):
        return auth.headers()
    return {"Authorization": auth.authorization()}


def keychain_secret(account: str, *, service: str = KEYCHAIN_SERVICE) -> str | None:
    """Read a generic password from the macOS keychain, or None when unavailable."""
    if sys.platform != "darwin":
        return None
    try:
        completed = subprocess.run(  # noqa: S603
            ["/usr/bin/security", "find-generic-password", "-s", service, "-a", account, "-w"],
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if completed.returncode != 0:
        return None
    return completed.stdout.rstrip("\n") or None


class BasicAuth:
    """HTTP Basic: username from the config, password from env ``CSP_SN_PASSWORD`` or the keychain.

    Keychain account name: ``<host>:<username>``.
    """

    def __init__(self, host: str, username: str) -> None:
        self.host, self.username = host, username

    def authorization(self) -> str:
        """Return ``Basic base64(user:password)``."""
        password = os.environ.get(ENV_PASSWORD) or keychain_secret(f"{self.host}:{self.username}")
        if not password:
            raise UnauthenticatedError(
                f"no password for {self.username}@{self.host}: set {ENV_PASSWORD} or add it to the keychain "
                f"(service {KEYCHAIN_SERVICE}, account {self.host}:{self.username})"
            )
        return "Basic " + base64.b64encode(f"{self.username}:{password}".encode()).decode()

    def __repr__(self) -> str:
        return f"BasicAuth(host={self.host!r}, username={self.username!r}, password=<redacted>)"


class BearerAuth:
    """Bearer token from env ``CSP_SN_TOKEN`` or the keychain (account ``<host>:bearer``)."""

    def __init__(self, host: str) -> None:
        self.host = host

    def authorization(self) -> str:
        """Return ``Bearer <token>``."""
        token = os.environ.get(ENV_TOKEN) or keychain_secret(f"{self.host}:bearer")
        if not token:
            raise UnauthenticatedError(
                f"no bearer token for {self.host}: set {ENV_TOKEN} or add it to the keychain "
                f"(service {KEYCHAIN_SERVICE}, account {self.host}:bearer)"
            )
        return "Bearer " + token

    def __repr__(self) -> str:
        return f"BearerAuth(host={self.host!r}, token=<redacted>)"


class SessionAuth:
    """UI-session login, for instances that reject Basic on REST (as ``now-sdk`` does).

    Lazily POSTs ``angular.do?sysparm_type=view_form.login``, then GETs ``sysparm_type=get_user`` and
    sends ``Cookie`` + ``X-UserToken`` on REST calls. Everything stays in memory. MFA is not supported.
    Password: env ``CSP_SN_PASSWORD`` or keychain account ``<host>:<username>``.
    """

    def __init__(self, host: str, url: str, username: str) -> None:
        self.host, self.url, self.username = host, url.rstrip("/"), username
        self._transport: httpx.BaseTransport | None = None
        self._headers: dict[str, str] | None = None
        self._lock = threading.Lock()

    def attach(self, transport: httpx.BaseTransport | None) -> None:
        """Use the client's transport for the login calls."""
        self._transport = transport

    def invalidate(self) -> None:
        """Drop the session so the next request logs in again."""
        with self._lock:
            self._headers = None

    def headers(self) -> dict[str, str]:
        """Cookie and user-token headers, logging in on first use."""
        with self._lock:
            if self._headers is None:
                self._headers = self._login()
            return dict(self._headers)

    def authorization(self) -> str:  # pragma: no cover - the header set above replaces it
        raise NotImplementedError

    def _login(self) -> dict[str, str]:
        password = os.environ.get(ENV_PASSWORD) or keychain_secret(f"{self.host}:{self.username}")
        if not password:
            raise UnauthenticatedError(
                f"no password for {self.username}@{self.host}: set {ENV_PASSWORD} or add it to the keychain "
                f"(service {KEYCHAIN_SERVICE}, account {self.host}:{self.username})"
            )
        form: dict[str, Any] = {
            "sysparm_type": "login",
            "ni.nolog.user_password": "true",
            "user_name": self.username,
            "user_password": password,
        }
        try:
            with httpx.Client(transport=self._transport, timeout=60.0, follow_redirects=False) as http:
                login = http.post(f"{self.url}/angular.do?sysparm_type=view_form.login", data=form)
                try:
                    status = str(login.json().get("status", ""))
                except (ValueError, AttributeError):
                    status = ""
                if status == "mfa_code_required":
                    raise UnauthenticatedError(
                        f"{self.username}@{self.host} requires MFA, which the session login does not support"
                    )
                user = http.get(f"{self.url}/angular.do?sysparm_type=get_user")  # a 401 here is fine
                token = user.headers.get("x-usertoken-response")
                if not token or token == "undefined":
                    raise UnauthenticatedError(
                        f"session login to {self.host} failed for {self.username} (login status: {status or 'unknown'})"
                    )
                cookie = "; ".join(f"{c.name}={c.value}" for c in http.cookies.jar)
        except httpx.HTTPError as exc:
            raise UnauthenticatedError(f"session login to {self.host} failed: {type(exc).__name__}") from exc
        return {"Cookie": cookie, "X-UserToken": token}

    def __repr__(self) -> str:
        return f"SessionAuth(host={self.host!r}, username={self.username!r}, session=<redacted>)"


class StaticAuth:
    """A fixed header value, for tests and in-process embedding."""

    def __init__(self, value: str) -> None:
        self._value = value

    def authorization(self) -> str:
        """Return the configured header value."""
        return self._value

    def __repr__(self) -> str:
        return "StaticAuth(<redacted>)"


# OAuth 2.0 authorization code + PKCE lives in ``csp_backend_servicenow.oauth`` (``OAuthPkceAuth``).
