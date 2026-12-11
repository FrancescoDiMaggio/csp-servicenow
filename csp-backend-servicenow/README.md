# csp-backend-servicenow

A [Craft Sharing Protocol](https://github.com/craftsharingprotocol/craftsharingprotocol) (v0.19.0) stdio backend
that stores crafts on ServiceNow instances through the `x_snc_csp_store` Scripted REST API
(contract: `servicenow-csp-datastore/docs/rest-contract.md`).

The adapter owns the CSP logic (revision digests, idempotency, preconditions, index planning with
`csp_sdk`, RFC 8785, pagination, search); the instance owns authentication, per-store authorization,
byte verification and the atomic compare-and-swap commit.

## Install

Requires [uv](https://docs.astral.sh/uv/); Python 3.11+ is downloaded by uv if missing.

```bash
cd csp-backend-servicenow
uv sync --python 3.11          # runtime + conformance tooling (csp-sdk pinned to commit 2954bbf)
uv run csp-backend-servicenow serve --help
```

## Configure

`~/.config/csp-servicenow/config.toml` (override the path with `CSP_SERVICENOW_CONFIG`):

```toml
[[instances]]
url = "https://<instance>.service-now.com"

[instances.auth]
type = "oauth"                  # recommended; or "basic", "bearer", "session" (fallback when REST rejects Basic)
# client_id = "d30cd5232fc659a14f3da6a743610cb8"   # oauth only; this is the default (the app's registered client)
# username = "<user>"                  # basic and session only

# [[instances]]
# url = "https://other.service-now.com"
# [instances.auth]
# type = "bearer"
```

A store lives on the instance named by its URI host: `csp+https://<instance>.service-now.com/team-crafts`
is store path `team-crafts` on that instance (the host is never stored on the instance). `UserUri` is
`<host>/<user_name>` from `GET /whoami`.

### Secrets (never in the config file, never logged)

Environment first, then the macOS keychain:

| Auth | Environment | Keychain (`service` = `csp-servicenow`) |
| --- | --- | --- |
| basic | `CSP_SN_PASSWORD` | account `<host>:<username>` |
| bearer | `CSP_SN_TOKEN` | account `<host>:bearer` |

```bash
security add-generic-password -s csp-servicenow -a <instance>.service-now.com:<user> -w
# bearer token:
security add-generic-password -s csp-servicenow -a <instance>.service-now.com:bearer -w
# what the adapter runs to read it:
security find-generic-password -s csp-servicenow -a <instance>.service-now.com:<user> -w
```

### OAuth 2.0 authorization code + PKCE (recommended)

The app registers a public OAuth client (`servicenow-csp-datastore/src/fluent/oauth.now.ts`): no secret,
PKCE S256 required, redirect URL `http://127.0.0.1:8765/callback`, refresh tokens, client_id
`d30cd5232fc659a14f3da6a743610cb8`. If the instance refuses the record from the scoped app, create the same
`oauth_entity` by hand with the values in that file.

```bash
csp-backend-servicenow login --instance https://<instance>.service-now.com   # opens the browser once
csp-backend-servicenow serve --stdio                                               # uses the stored tokens
csp-backend-servicenow logout --instance https://<instance>.service-now.com  # forget them
```

`login` listens on `127.0.0.1:8765` (`--port` must match the client's redirect URL; `--no-browser` only prints
the URL), checks `state`, and exchanges the code with the PKCE verifier. Tokens go to the macOS keychain
(service `csp-servicenow`, account `<host>:oauth`); on other systems (or with `CSP_SN_TOKEN_STORE=file`) to a
`0600` file, `~/.config/csp-servicenow/oauth-<host>.json` (override with `CSP_SN_OAUTH_FILE`). As a last
resort `CSP_SN_REFRESH_TOKEN` supplies a refresh token. `serve` sends the Bearer access token, refreshes it
shortly before expiry and once after a 401. With no token it fails with 1010 `run: csp-backend-servicenow login --instance <url>`;
if a refresh fails because the grant was revoked, or another login switched the account, it reports 1010
(`authentication_changed` for an account change). Tokens are never logged.

`type = "session"` (username in config, password like basic) is the fallback: it logs in lazily through `angular.do` (as now-sdk does), sends `Cookie` + `X-UserToken`, re-logs in once on a 401, keeps everything in memory; MFA is not supported (clear 1010).

`serve --stdio --instance https://host` (repeatable) restricts the served instances to the given URLs; a URL
that is not in the config file is accepted only with `CSP_SN_TOKEN` or `CSP_SN_USERNAME` + `CSP_SN_PASSWORD` set.

## Register with the CSP CLI

Custom stdio backends are registered by hand in `~/.csp/vault/config/servers.yml`:

```yaml
schema_version: 1
servers:
  servicenow:
    transport: stdio
    uri_prefixes: [csp+https://<instance>.service-now.com/]
    command:
      - /ABS/PATH/csp-backend-servicenow/.venv/bin/csp-backend-servicenow
      - serve
      - --stdio
    user_uri: <instance>.service-now.com/<user>
    timeout: 60
```

Use absolute paths (no shell). Prefixes must be disjoint across servers.

## Conformance

The test suite is not part of this repository. To check an installation, run the official Conformance Runner
(installed by `uv sync`) against a disposable store you created on the instance. The suite publishes, changes and deletes
crafts in it.

```bash
uv run csp-conformance --registration registration.json --suite craft-writes \
  --store csp+https://<instance>.service-now.com/<disposable-store>
# registration.json: {"transport":"stdio","uri_prefixes":["csp+https://<instance>.service-now.com/"],
#   "command":["/ABS/PATH/csp-backend-servicenow/.venv/bin/csp-backend-servicenow","serve","--stdio"]}
```

## Layout

```
src/csp_backend_servicenow/
  cli.py        serve --stdio [--instance URL ...]; login / logout --instance URL
  backend.py    SDK operations over REST; make_backend(config=None, *, transport=None, clock=None)
  client.py     HTTP client, request-size limit (/limits), response verification
  session.py    per-operation read-through virtual store tree for the SDK's FileStoreReader
  catalog.py    crafts/list rows -> sorted catalog (SDK CatalogPager cursors)
  errors.py     instance error body / HTTP status -> SDK error classes
  oauth.py      OAuth PKCE: login (loopback), token stores, OAuthPkceAuth (refresh, 1010)
  config.py, auth.py
```
