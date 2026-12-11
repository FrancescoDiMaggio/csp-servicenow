"""Configuration: the list of instances and how to authenticate to each."""

from __future__ import annotations

import os
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from csp_backend_servicenow.auth import AuthProvider, BasicAuth, BearerAuth, SessionAuth
from csp_backend_servicenow.oauth import DEFAULT_CLIENT_ID, OAuthPkceAuth, default_store

CONFIG_ENV = "CSP_SERVICENOW_CONFIG"
DEFAULT_CONFIG = Path("~/.config/csp-servicenow/config.toml")
API_PATH = "/api/x_snc_csp_store/csp/v1"


class ConfigError(ValueError):
    """The configuration file or command line is unusable."""


@dataclass(frozen=True)
class InstanceConfig:
    """One ServiceNow instance: its URL and authentication."""

    url: str
    auth: AuthProvider = field(repr=False)

    def __post_init__(self) -> None:
        parts = urlsplit(self.url)
        if parts.scheme != "https" or not parts.hostname or parts.path not in {"", "/"}:
            raise ConfigError(f"instance url must look like https://host (got {self.url!r})")

    @property
    def hostname(self) -> str:
        """Lowercase host name, used for the keychain account and the UserUri host."""
        return (urlsplit(self.url).hostname or "").lower()

    @property
    def authority(self) -> str:
        """Host plus a non-default port, as it appears in a StoreUri."""
        port = urlsplit(self.url).port
        return self.hostname if port in {None, 443} else f"{self.hostname}:{port}"

    @property
    def uri_prefix(self) -> str:
        """The store URI prefix this instance serves."""
        return f"csp+https://{self.authority}/"

    @property
    def api_base(self) -> str:
        """Base URL of the Scripted REST API."""
        return f"https://{self.authority}{API_PATH}"


@dataclass(frozen=True)
class Config:
    """All configured instances."""

    instances: tuple[InstanceConfig, ...]


def config_path() -> Path:
    """Resolve the config file location."""
    return Path(os.environ.get(CONFIG_ENV) or DEFAULT_CONFIG).expanduser()


def _auth(entry: dict, host: str, url: str) -> AuthProvider:
    auth = entry.get("auth")
    if not isinstance(auth, dict) or "type" not in auth:
        raise ConfigError(f"instance {host}: missing [instances.auth] with a type")
    kind = auth["type"]
    if kind == "basic":
        username = auth.get("username")
        if not isinstance(username, str) or not username:
            raise ConfigError(f"instance {host}: basic auth needs a username")
        return BasicAuth(host, username)
    if kind == "bearer":
        return BearerAuth(host)
    if kind == "session":
        username = auth.get("username")
        if not isinstance(username, str) or not username:
            raise ConfigError(f"instance {host}: session auth needs a username")
        return SessionAuth(host, url, username)
    if kind in {"oauth", "oauth_pkce"}:
        client_id = auth.get("client_id", DEFAULT_CLIENT_ID)
        if not isinstance(client_id, str) or not client_id:
            raise ConfigError(f"instance {host}: oauth auth needs a client_id string")
        return OAuthPkceAuth(host, url, client_id)
    raise ConfigError(f"instance {host}: unknown auth type {kind!r}")


def load_config(path: Path | None = None, *, only: tuple[str, ...] = ()) -> Config:
    """Read the TOML config; ``only`` restricts it to the given instance URLs.

    A URL in ``only`` that is not in the file is accepted when environment credentials exist
    (``CSP_SN_TOKEN``, a stored OAuth login, or ``CSP_SN_USERNAME`` with ``CSP_SN_PASSWORD``).
    """
    path = path or config_path()
    entries: list[dict] = []
    if path.exists():
        try:
            data = tomllib.loads(path.read_text(encoding="utf-8"))
        except (OSError, tomllib.TOMLDecodeError) as exc:
            raise ConfigError(f"cannot read {path}: {exc}") from exc
        entries = data.get("instances", [])
        if not isinstance(entries, list):
            raise ConfigError("`instances` must be an array of tables")
    instances: dict[str, InstanceConfig] = {}
    for entry in entries:
        url = str(entry.get("url", "")).rstrip("/")
        host = (urlsplit(url).hostname or "").lower()
        instance = InstanceConfig(url, _auth(entry, host, url))
        instances[instance.authority] = instance
    for url in only:
        wanted = InstanceConfig(url.rstrip("/"), BearerAuth("placeholder"))
        if wanted.authority not in instances:
            instances[wanted.authority] = _from_env(wanted)
    if only:
        keep = {InstanceConfig(url.rstrip("/"), BearerAuth("x")).authority for url in only}
        instances = {key: value for key, value in instances.items() if key in keep}
    if not instances:
        raise ConfigError(f"no instances configured: create {path} (see README) or pass --instance")
    return Config(tuple(instances.values()))


def _from_env(wanted: InstanceConfig) -> InstanceConfig:
    host = wanted.hostname
    if os.environ.get("CSP_SN_TOKEN"):
        return InstanceConfig(wanted.url, BearerAuth(host))
    if default_store(host).load() is not None:  # a previous `login` for this host
        return InstanceConfig(wanted.url, OAuthPkceAuth(host, wanted.url))
    if os.environ.get("CSP_SN_USERNAME") and os.environ.get("CSP_SN_AUTH") == "session":
        return InstanceConfig(wanted.url, SessionAuth(host, wanted.url, os.environ["CSP_SN_USERNAME"]))
    if os.environ.get("CSP_SN_USERNAME"):
        return InstanceConfig(wanted.url, BasicAuth(host, os.environ["CSP_SN_USERNAME"]))
    raise ConfigError(f"instance {wanted.url} is not in the config file and no CSP_SN_* credentials are set")
