"""Command line: ``serve --stdio [--instance URL ...]``, ``login --instance URL``, ``logout --instance URL``."""

from __future__ import annotations

import argparse
import sys
import webbrowser
from urllib.parse import urlsplit

from csp_sdk.server import serve_stdio

from csp_backend_servicenow.backend import make_backend
from csp_backend_servicenow.config import ConfigError, load_config
from csp_backend_servicenow.oauth import DEFAULT_CLIENT_ID, DEFAULT_PORT, OAuthError, OAuthPkceAuth, default_store
from csp_backend_servicenow.oauth import login as oauth_login


def main(argv: list[str] | None = None) -> int:
    """Entry point."""
    parser = argparse.ArgumentParser(prog="csp-backend-servicenow", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve", help="serve the CSP stdio protocol")
    serve.add_argument("--stdio", action="store_true", required=True, help="speak JSON-RPC on stdin/stdout")
    serve.add_argument(
        "--instance",
        action="append",
        default=[],
        metavar="URL",
        help="serve only this instance (repeatable); defaults to every instance in the config file",
    )
    login = commands.add_parser("login", help="sign in with OAuth (authorization code + PKCE) in the browser")
    login.add_argument("--instance", required=True, metavar="URL", help="https://host")
    login.add_argument("--client-id", help="OAuth client_id (default: the config file's, else the app's registered client)")
    login.add_argument("--port", type=int, default=DEFAULT_PORT, help=f"loopback port (default {DEFAULT_PORT}; must match the client's redirect URL)")
    login.add_argument("--no-browser", action="store_true", help="only print the URL instead of opening a browser")
    logout = commands.add_parser("logout", help="forget the stored OAuth tokens of an instance")
    logout.add_argument("--instance", required=True, metavar="URL", help="https://host")
    args = parser.parse_args(argv)
    if args.command in {"login", "logout"}:
        return _account(args)
    try:
        config = load_config(only=tuple(args.instance))
    except ConfigError as exc:
        print(f"csp-backend-servicenow: {exc}", file=sys.stderr)
        return 2
    prefixes = ", ".join(instance.uri_prefix for instance in config.instances)
    print(f"csp-backend-servicenow serving {prefixes}", file=sys.stderr)
    serve_stdio(make_backend(config))
    return 0


def _account(args: argparse.Namespace) -> int:
    url = args.instance.rstrip("/")
    try:
        instance = load_config(only=(url,)).instances[0]
    except ConfigError:
        instance = None
    host = instance.hostname if instance else (urlsplit(url).hostname or "").lower()
    if not host or urlsplit(url).scheme != "https":
        print(f"csp-backend-servicenow: instance url must look like https://host (got {url!r})", file=sys.stderr)
        return 2
    if args.command == "logout":
        default_store(host).clear()
        print(f"csp-backend-servicenow: stored OAuth tokens for {host} removed", file=sys.stderr)
        return 0
    client_id = args.client_id or (instance.auth.client_id if instance and isinstance(instance.auth, OAuthPkceAuth) else DEFAULT_CLIENT_ID)
    try:
        tokens = oauth_login(
            url,
            client_id=client_id,
            port=args.port,
            open_browser=(lambda _url: None) if args.no_browser else webbrowser.open,
        )
    except OAuthError as exc:
        print(f"csp-backend-servicenow: {exc}", file=sys.stderr)
        return 1
    who = f" as {tokens.user}" if tokens.user else ""
    print(f"csp-backend-servicenow: logged in to {host}{who}; tokens stored", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
