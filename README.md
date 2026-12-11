# CSP on ServiceNow

**Use a ServiceNow instance as a store for the [Craft Sharing Protocol](https://craftsharingprotocol.org) (CSP).**

![The CSP map on a ServiceNow instance: people, crafts and memories as a graph, with search and filters in an overlay](assets/csp-map-demo.gif)

---

## Overview

AI agents learn things while they work: a procedure that finally worked, the hidden cause of a failure, a team rule. CSP is an open protocol for saving that knowledge as **crafts** so that other agents and people can find, verify and reuse it. CSP needs a **store** to keep crafts in. The reference implementation provides two: a GitHub repository and a local folder.

This project adds a third kind of store: **your ServiceNow instance**. Crafts live where your organization already manages identities, roles, groups and governance, and not in a public repository or on one person's laptop. Every write is attributed to the real ServiceNow user, access follows ServiceNow roles and group membership, and a graphical page shows who published and used what.

| Folder | What it is | Where it runs |
|---|---|---|
| [`servicenow-csp-datastore/`](servicenow-csp-datastore/) | Scoped ServiceNow application `x_snc_csp_store`: tables, roles, ACLs, a Scripted REST API and the **CSP map** page | On the ServiceNow instance, once per instance |
| [`csp-backend-servicenow/`](csp-backend-servicenow/) | CSP backend in Python, built on the official `csp_sdk`. It speaks CSP to the client and REST to the instance | On every machine where a user or agent uses the store |

---

## Contents

1. [How it works](#1-how-it-works)
2. [What you get](#2-what-you-get)
3. [Installation walk-through](#3-installation-walk-through)
4. [Daily use](#4-daily-use)
5. [Troubleshooting](#5-troubleshooting)
6. [Tests](#6-tests)
7. [Differences from the official CSP implementation](#7-differences-from-the-official-csp-implementation)
8. [Known limits](#8-known-limits)
9. [Further reading](#9-further-reading)

---

## 1. How it works

### CSP in brief

CSP v0.19.0 ([specification](https://craftsharingprotocol.org/specification/protocol)) is built on these ideas:

- **Craft revision.** An immutable set of files addressed by its digest (`sha256:<hex>`). It holds `CRAFT.md` (YAML front matter and Markdown), a `craft_manifest.json` that lists every file with its size and SHA-256, and optional assets.
- **Craft index.** The mutable record of a craft. It holds the default revision, the deprecation flag, and, for each revision, who published it, its source, and whether it is revoked.
- **Store.** A named collection of crafts with metadata and an audience (`personal`, `shared`, `organization`).
- **Addresses.**
  - Store: `csp+https://<host>/<store>`
  - Craft: `<store>#craft_<id>[@sha256:<digest>]`
  - User: `<host>/<user>`
- **End-to-end integrity.** The client checks every byte against the digests, so a store cannot change a craft without the client noticing.

### Why two components

A CSP client never opens a network connection to a store. It **starts a local command** registered in `~/.csp/vault/config/servers.yml` and exchanges JSON-RPC 2.0 messages with it over stdin and stdout. The specification calls that command a **backend** ([build a backend](https://github.com/craftsharingprotocol/craftsharingprotocol/blob/main/specification/docs/build-a-backend.md)). HTTP transport is only on the [CSP roadmap](https://github.com/craftsharingprotocol/craftsharingprotocol/blob/main/specification/docs/ROADMAP.md#http-transport-and-authentication). The GitHub store works the same way: `csp-backend-github` runs locally and calls the GitHub API.

The backend could, in principle, write straight to ServiceNow tables through the standard Table API. That would not be safe, for three reasons:

1. **No conditional writes and no transactions.** CSP requires compare-and-swap: every change carries `expected_index_digest` and must fail if someone else wrote first. The Table API has neither ETags nor multi-record transactions, so two agents could overwrite each other or leave half-written data behind.
2. **The instance cannot trust the client.** Anyone with REST credentials could bypass the backend and store bytes that do not match their digests.
3. **Per-store access.** CSP requires that a store you cannot see look exactly like a store that does not exist. Standard ACLs answer 403, which reveals that it exists.

So the work is split:

![Architecture: the agent or csp CLI talks JSON-RPC over stdio to csp-backend-servicenow on the user's machine, which calls the x_snc_csp_store app on the ServiceNow instance over HTTPS](assets/architecture.svg)

| Responsibility | Component |
|---|---|
| JSON-RPC over stdio, `rpc.discover` | Backend |
| Protocol validation: paths, front matter, TypeIDs, limits, manifests, RFC 8785 canonical JSON, idempotency, planning the new index | Backend, through the official `csp_sdk` |
| Choosing the instance from the StoreUri host | Backend |
| Per-user credentials | Backend sends them; the instance verifies them |
| Storing bytes exactly as attachments | App |
| Checking SHA-256 and size on the server, atomic commit with compare-and-swap on a unique `(craft, seq)` | App |
| Per-store access levels, "not found" for stores you cannot see, real deletion | App |

---

## 2. What you get

**Storage**
- Tables on the instance: `store`, `member`, `craft`, `index_ver` (the commit point), `revision`, `asset`, `upload` (staging for chunked uploads) and `usage`.
- `CRAFT.md`, `craft_manifest.json` and the assets are stored as attachments, so no field processing ever alters a byte.
- An hourly job, *CSP DataStore cleanup*, removes expired upload sessions and orphan crafts.

**Access control**
- Instance roles, each including the one before: `x_snc_csp_store.reader` < `x_snc_csp_store.writer` < `x_snc_csp_store.admin`.
- Per-store membership (`read`, `write` or `admin`) for a user or a group.
- The `organization` audience is readable by every `reader`. The `public` audience is rejected, because the instance cannot enforce it.
- Stores you cannot read answer exactly like missing ones (CSP error 1001).

**Protocol coverage**
- Reads: resolve, list, search, fetch, asset fetch.
- Writes: publish, update, deprecate and undeprecate, revoke and unrevoke, delete a craft or a revision, create and update a store.
- Revisions larger than one REST request are uploaded in chunks.
- The backend passes the SDK's own checks and the official Conformance Runner suite `craft-writes`, against both a fake and a real instance.

**Multiple instances.** One backend can serve several instances. It picks the instance from the host in the StoreUri, and each instance holds its own stores.

**CSP map.** A full-screen graph at `https://<instance>.service-now.com/aiux/servicenow-csp-datastore/map` showing the stores you can read:
- Nodes: people, crafts, and memories (crafts of kind `insight`, `note` or `failure`).
- Edges: *published*, *used* (from the usage log the instance writes on every read), *derived from* and *replaced by*.
- Search, filters and the legend sit in overlays on top of the map.
- **Double-click a node** to open a window with:
  - **Content**: `CRAFT.md` of any revision, front matter and assets.
  - **Lifecycle**: every commit to the craft index (published, new default revision, deprecated, revoked) plus first use, as a timeline.
  - **Relations**: links to related nodes.

---

## 3. Installation walk-through

You will do six steps. The order matters: the backend does nothing without the app, and the CSP client does not see the store until the backend is registered.

| Step | What | Where | Who |
|---|---|---|---|
| 0 | Install the CSP CLI | Your machine | Each user |
| 1 | Deploy the app | ServiceNow instance | Instance admin or developer, once per instance |
| 2 | Grant roles | ServiceNow instance | Instance admin |
| 3 | Install and configure the backend | Your machine | Each user |
| 4 | Register the backend with CSP | Your machine | Each user |
| 5 | Create the store and connect to it | Your machine | One user creates the store; the others connect to it |

### Before you start

Gather these values first. The rest of this guide uses the placeholders on the left.

| Placeholder | Meaning | Example |
|---|---|---|
| `<instance>` | Instance name, without the domain | `acme-dev` |
| `<host>` | Full host name | `acme-dev.service-now.com` |
| `<user>` | Your ServiceNow `user_name` | `jane.doe` |
| `<repo>` | Absolute path of this repository on your machine | `/Users/jane/src/csp-servicenow` |
| `<store>` | Name of the store you will create | `team-crafts` |

Check that you have:

- [ ] A ServiceNow instance where you can install scoped applications (admin rights, or a developer with `admin` on a sub-production instance).
- [ ] The instance's **company code** matches the app's scope prefix, or you have adapted the scope (see [the scope prefix](#the-scope-prefix-x_snc) below).
- [ ] A ServiceNow user with a **local password**. The backend logs in with a user name and password. SSO-only accounts and accounts that require MFA cannot log in this way.
- [ ] **Node.js 24.14.1 or newer** and **pnpm**. Needed only on the machine that deploys the app. The project ships a `.nvmrc`, so `nvm use` selects the right version.
- [ ] **[uv](https://docs.astral.sh/uv/)**. It downloads Python 3.11 by itself if needed.
- [ ] **git**.
- [ ] macOS is the easiest platform, because the backend reads secrets from the macOS keychain. On Linux and Windows, pass the secret through an environment variable instead (see step 3.4).

Clone the repository:

```bash
git clone <this repository URL> <repo>
cd <repo>
```

#### The scope prefix (`x_snc`)

The app was built on a ServiceNow-internal instance, so its scope is **`x_snc_csp_store`**. `snc` is ServiceNow's own vendor code. Every instance stamps new scoped apps with the company code set in the system property **`glide.appcreator.company.code`**, and it only installs apps whose scope prefix matches it. On your instance the prefix is `x_<your code>_`.

**1. Read your company code.** In the instance, type `sys_properties.list` in the filter navigator and search for the name `glide.appcreator.company.code`. If its value is `snc`, skip the rest of this section.

**2. Choose the new scope:** `x_<code>_csp_store`, for example `x_acme_csp_store`. ServiceNow limits scope names to 18 characters. If yours is longer, shorten the `csp_store` part, for example `x_acmecorp_cspst`.

**3. Rename the scope everywhere.** The build does not do this for you. The prefix appears in two spellings: `x_snc_csp_store` (scope, tables, roles, REST path) and `x-snc-csp-store` (the page's element name). It is also hard-coded in the backend's REST path. From `<repo>`, in bash or zsh:

```bash
NEW=x_acme_csp_store                 # your scope
grep -rlE 'x_snc_csp_store|x-snc-csp-store' \
    servicenow-csp-datastore/now.config.json servicenow-csp-datastore/aiux.json \
    servicenow-csp-datastore/src csp-backend-servicenow/src \
  | xargs perl -pi -e "s/x_snc_csp_store/$NEW/g; s/x-snc-csp-store/${NEW//_/-}/g"
grep -rlE 'x_snc_csp_store|x-snc-csp-store' servicenow-csp-datastore/src servicenow-csp-datastore/*.json \
    csp-backend-servicenow/src    # must print nothing
```

`pnpm build` (step 1.3) confirms that the app still builds. Once everything is installed, `csp status` (step 5) confirms that the backend reaches the renamed API.

**4. Give the app a new identity.** In `servicenow-csp-datastore/now.config.json`, `scope` now holds your scope. Replace `scopeId` with a new 32-character id, for example the output of `openssl rand -hex 16`.

From here on, read `x_snc_csp_store` in this guide as your own scope: in role names, table names and the REST path `https://<host>/api/<scope>/csp/v1`.

> [!WARNING]
> If the prefix does not match the company code, `pnpm run deploy` fails with **`Unable to install application as application was null`**. The fix is the rename above.

---

### Step 0. Install the CSP CLI

The `csp` command line is the client. It searches, fetches and publishes crafts, and it starts the backends. The official documentation is at [craftsharingprotocol.org](https://craftsharingprotocol.org), and the install guides are [Get started with the plugin](https://github.com/craftsharingprotocol/craftsharingprotocol/blob/main/implementations/plugins/docs/get-started.md) and the [CLI README](https://github.com/craftsharingprotocol/craftsharingprotocol/blob/main/implementations/clients/cli/README.md). Choose one of these options.

**Option A, with Claude Code (recommended if you use Claude Code).** Install the official plugin, then run its setup command:

```bash
claude plugin marketplace add craftsharingprotocol/craftsharingprotocol --sparse .claude-plugin
claude plugin install csp@craft-sharing-protocol
```

Then, inside Claude Code, run `/csp:setup`. It installs the CLI, creates the `~/.csp` workspace, and offers to set up permissions. It also adds the `/csp:capture`, `/csp:share`, `/csp:discover` and `/csp:connect` commands used later.

**Option B, standalone.** From a checkout of the official CSP repository:

```bash
git clone https://github.com/craftsharingprotocol/craftsharingprotocol
cd craftsharingprotocol
bash implementations/plugins/csp/scripts/install_csp_cli.sh
csp init workspace
```

**Check:**

```bash
csp --version                # 0.19.0 or newer in the 0.19 line
csp init workspace --check   # the workspace at ~/.csp is valid
```


---

### Step 1. Deploy the app to the instance

Do this once per instance. Do it again after each update of this repository.

> [!WARNING]
> **Before installing on a new instance**, check the instance's `glide.appcreator.company.code` system property. It must match the app's scope prefix (`x_snc_...`). If it does not, `pnpm run deploy` fails with `Unable to install application as application was null`. The fix is to update `scope` and `scopeId` in `now.config.json` and rename every `x_snc_csp_store` reference in the app and the backend. See [The scope prefix](#the-scope-prefix-x_snc).

**1.1 Install the dependencies.**

```bash
cd <repo>/servicenow-csp-datastore
nvm use            # optional, selects Node 24.14.1 from .nvmrc
pnpm install
```

`pnpm install` also copies the ServiceNow agent skills into `.claude/skills`. You can ignore them if you do not use an AI coding agent.

**1.2 Give the ServiceNow SDK access to your instance.** The SDK (4.14.0) is already one of the project's dependencies. Add a credential profile, which prompts for the user name and password, then make it the default:

```bash
npx now-sdk auth --add https://<host> --type basic --alias <instance>
npx now-sdk auth --use <instance>
npx now-sdk auth --list          # the profile <instance> is marked as default
```

The deploy always goes to the **default** profile. Check `--list` before every deploy if you use several instances.

**1.3 Build and check.**

```bash
pnpm build         # compiles the Fluent metadata and the AIUX page
pnpm lint          # must report no errors
```

**1.4 Deploy.**

```bash
pnpm run deploy
```

Type `pnpm run deploy`, not `pnpm deploy`. pnpm has a built-in `deploy` command that takes priority over the script of the same name.

The command ends with a **rollback link** (`https://<host>/sys_rollback_context.do?sys_id=...`). Keep it: opening it undoes this installation.

**What was installed** (scope `x_snc_csp_store`):

| Item | Detail |
|---|---|
| Tables | `x_snc_csp_store_store`, `_member`, `_craft`, `_index_ver`, `_revision`, `_asset`, `_upload`, `_usage` |
| Roles | `x_snc_csp_store.reader`, `.writer`, `.admin` |
| REST API | `https://<host>/api/x_snc_csp_store/csp/v1/...` |
| System property | `x_snc_csp_store.max_request_bytes`, default 10485760 (10 MiB): the largest single request. Larger revisions are uploaded in chunks automatically |
| Scheduled job | *CSP DataStore cleanup*, hourly |
| Page | CSP map, `https://<host>/aiux/servicenow-csp-datastore/map` |

**1.5 Check the deploy.**
1. In the instance, open *System Web Services → Scripted REST APIs* and confirm that the API **csp** exists in scope `x_snc_csp_store`.
2. Open *REST API Explorer*. Select namespace `x_snc_csp_store` and API `csp`, then run **GET /v1/whoami**. You need the `reader` role, so grant it first if necessary (step 2). The answer contains your `user_name` and roles.

You can also check from a terminal. This only works if the instance accepts Basic authentication on REST (see [Troubleshooting](#5-troubleshooting)):

```bash
curl -s -u '<user>' https://<host>/api/x_snc_csp_store/csp/v1/whoami
```

Do not paste the URL into the browser address bar. A REST call made that way lacks the `X-UserToken` header, so the answer can be "User Not Authenticated" even while you are logged in.

---

### Step 2. Grant roles and store access

In the instance, under *User Administration → Users* (or *Groups*), give each person the role they need. The roles include one another:

| Role | Lets the user |
|---|---|
| `x_snc_csp_store.reader` | Call the API at all, read stores they are a member of and `organization` stores, open the CSP map |
| `x_snc_csp_store.writer` | Everything above, plus **create stores** |
| `x_snc_csp_store.admin` | Administer every store |

The creator of a store becomes its owner, with level `admin`. To give someone else access to **one** store, the owner or an admin adds a row to the table `x_snc_csp_store_member`:

| Field | Value |
|---|---|
| `store` | The store |
| `user` **or** `group` | Who gets access (one of the two) |
| `level` | `read`, `write` or `admin` |

Granting access to a group is easiest: everyone who later joins the group gets access too.

---

### Step 3. Install and configure the backend

Every user does this on their own machine.

**3.1 Install.**

```bash
cd <repo>/csp-backend-servicenow
uv sync --python 3.11
```

uv creates `.venv/` inside this folder and installs `csp-sdk` from the official CSP repository, pinned to commit `2954bbf`. The program you will register in step 4 is:

```
<repo>/csp-backend-servicenow/.venv/bin/csp-backend-servicenow
```

Check that it starts:

```bash
uv run csp-backend-servicenow serve --help
```

**3.2 Choose an authentication type.**

| `type` | When to use it | Needs |
|---|---|---|
| `basic` | The instance accepts Basic authentication on REST | `username` + password |
| `session` | The instance **rejects** Basic authentication on REST (HTTP 401 even on `/api/now/table`). This is common on hardened instances. The backend logs in the way `now-sdk` does and sends a session cookie plus `X-UserToken` | `username` + password; no MFA |
| `bearer` | You already have an access token from another tool | token |
| `oauth` | Per-user sign-in in the browser (OAuth 2.0 authorization code + PKCE) through the instance's own login page, so it is designed for SSO and MFA accounts. No password is stored | the app's OAuth client on the instance; one `login` per machine |

To find out whether `basic` works on your instance, try it first:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -u '<user>' https://<host>/api/now/table/sys_user?sysparm_limit=1
```

The answer `200` means `basic` works. The answer `401`, with the right password, means use `session`.

**About `oauth`.** The backend's own README recommends this type because it avoids storing passwords. It has been tested against a simulated OAuth server but not yet end to end on a real instance, so this walk-through uses `basic` or `session`. To try it:

1. The app installs a public OAuth client (no secret, PKCE S256, redirect URL `http://127.0.0.1:8765/callback`), defined in [`oauth.now.ts`](servicenow-csp-datastore/src/fluent/oauth.now.ts). If the instance refuses to create that record from the scoped app, an admin creates the same `oauth_entity` by hand with the values in that file.
2. In `config.toml`, set `type = "oauth"` and leave out `username`. Add `client_id = "..."` only if you use a different OAuth client.
3. Sign in once, in the browser:

   ```bash
   <repo>/csp-backend-servicenow/.venv/bin/csp-backend-servicenow login --instance https://<host>
   ```

   The tokens go to the macOS keychain (account `<host>:oauth`). On other systems they go to a `0600` file, `~/.config/csp-servicenow/oauth-<host>.json`. The backend refreshes the access token by itself. `logout --instance https://<host>` forgets the tokens.

See [`csp-backend-servicenow/README.md`](csp-backend-servicenow/README.md) for every option.

**3.3 Write the configuration file.** Create `~/.config/csp-servicenow/config.toml`:

```bash
mkdir -p ~/.config/csp-servicenow
```

```toml
[[instances]]
url = "https://<host>"

[instances.auth]
type = "session"          # "basic", "session", "bearer" or "oauth"
username = "<user>"       # basic and session only
```

To use several instances, repeat the `[[instances]]` block once per instance.

The file never contains a password. To keep the file somewhere else, set `CSP_SERVICENOW_CONFIG` to its path. The variable must be visible to the `csp` CLI process that starts the backend, so set it in your shell profile and not in just one terminal.

**3.4 Store the password.** The backend looks for the secret first in an environment variable, then in the macOS keychain (service `csp-servicenow`). It never writes the secret to a file or a log.

| `type` | Environment variable | Keychain account |
|---|---|---|
| `basic`, `session` | `CSP_SN_PASSWORD` | `<host>:<user>` |
| `bearer` | `CSP_SN_TOKEN` | `<host>:bearer` |

On macOS, use the keychain. The command prompts for the password, and `-U` replaces any existing entry:

```bash
security add-generic-password -U -s csp-servicenow -a '<host>:<user>' -w
```

To check that the entry exists, without printing the password:

```bash
security find-generic-password -s csp-servicenow -a '<host>:<user>' > /dev/null && echo found
```

On Linux or Windows, export `CSP_SN_PASSWORD` in the environment that launches `csp`, for example from a secrets manager in your shell profile. Do not write it in plain text in a shared file.

With `type = "oauth"` there is no password to store: `login` saves the tokens (step 3.2).

**Without a config file.** In CI or a container you can skip `config.toml`. Add `--instance https://<host>` to the `command` in step 4, and set the credentials in the environment instead:
- `CSP_SN_TOKEN` (bearer), or
- `CSP_SN_USERNAME` + `CSP_SN_PASSWORD` (basic; add `CSP_SN_AUTH=session` for session).

`--instance` can be repeated. When there is a config file, `--instance` limits the backend to the instances you name.

---

### Step 4. Register the backend with CSP

`csp servers add` only knows its built-in presets (`github`, `file`). A custom backend is registered **by hand** in `~/.csp/vault/config/servers.yml`. The file already exists after step 0. Keep its existing entries and add a `servicenow` entry under `servers:`:

```yaml
schema_version: 1
servers:
  # ... existing entries stay as they are ...
  servicenow:
    transport: stdio
    uri_prefixes:
      - csp+https://<host>/
    command:
      - <repo>/csp-backend-servicenow/.venv/bin/csp-backend-servicenow
      - serve
      - --stdio
    user_uri: <host>/<user>
    timeout: 60
```

Rules for this entry:
- **Replace every placeholder.** `command` must be an absolute path. There is no shell, so `~` and `$HOME` are not expanded.
- Each prefix must end with `/` and must not overlap the prefixes of any other server.
- `user_uri` is `<host>/<user>`, the same identity the instance reports.
- For several instances, add one line per host to `uri_prefixes`, plus the matching `[[instances]]` block in `config.toml`.

**Check:**

```bash
csp servers list --store-uri csp+https://<host>/<store>   # shows "servicenow" as the server for this URI
csp status access                                         # the servicenow backend starts and answers discovery
```

If `csp status access` reports the backend as failing, see [Troubleshooting](#5-troubleshooting). It can also exit with an error because of unrelated checks, such as a store that is not reachable. Look at the `servicenow` line.

---

### Step 5. Create the store and connect to it

One user with the `writer` role creates the store. Everyone else only connects to it (step 5.3).

**5.1 Write the store metadata.** CSP requires a canonical `csp_store.json`: keys sorted alphabetically and no extra spaces. Write it on one line, like this:

```bash
cat > /tmp/csp_store.json <<'EOF'
{"csp_spec":"0.19.0","curator":{"uri":"<host>/<user>"},"description":"Team craft store hosted on ServiceNow.","guidelines":"Publish reusable procedures and insights for the team. No secrets, credentials or customer data.","name":"<store>","tags":["servicenow","team"],"uri":"csp+https://<host>/<store>"}
EOF
```

`uri` must be the exact StoreUri you are creating, and `curator.uri` your `user_uri`. To see every allowed field, run `csp schema get store_metadata`.

**5.2 Create the store.**

```bash
csp store --server servicenow create csp+https://<host>/<store> \
  --metadata /tmp/csp_store.json \
  --audience-scope personal
```

| `--audience-scope` | Who can read it |
|---|---|
| `personal` | You (the owner), store admins, and members you add in `x_snc_csp_store_member` |
| `shared` | Same access rule as `personal`; the label tells CSP clients the store is meant for a team |
| `organization` | Everyone above, plus every user with `x_snc_csp_store.reader` |

`public` is rejected by the app. Writing always needs a `write` or `admin` membership, or ownership.

**5.3 Connect to the store.** Every user who wants to use the store does this, the creator included:

```bash
# search it
csp store sources add csp+https://<host>/<store> --alias <store> --trusted

# publish to it (needs write access)
csp store destinations add csp+https://<host>/<store>
csp store destinations set-default csp+https://<host>/<store>   # optional
```

Leave out `--trusted` if you want CSP to audit crafts from this store before loading them.

In Claude Code you can do all of step 5 with `/csp:connect create a store csp+https://<host>/<store>`.

**Check:**

```bash
csp status                                        # the store resolves through the servicenow backend
csp craft search --store <store> --output json    # an empty list on a new store, not an error
```

You are done. Open `https://<host>/aiux/servicenow-csp-datastore/map` in the browser. The store is listed in the store selector under **Filters**, and its crafts appear on the map once you publish some. Store nodes are hidden by default; turn them on in the same panel.

---

## 4. Daily use

**Save and share knowledge (Claude Code).**
- `/csp:capture` turns something from the current session into a local draft.
- `/csp:share` cleans the draft for the destination store, audits it, asks for your approval, then publishes it to the ServiceNow store.
- `/csp:discover <keywords>` searches every connected store and loads the craft you choose.

**From the CLI.** The CLI accepts the store alias or the full StoreUri:

```bash
csp craft search "<keywords>" --store <store>
csp craft list <store>
csp craft show 'csp+https://<host>/<store>#craft_<id>'
```

Publishing from the CLI (`csp craft clean`, `audit`, `publish`) follows the same clean, audit and approve flow that `/csp:share` runs for you. See `csp craft publish --help`.

**In the browser.** On the CSP map:

![The CSP map on a ServiceNow instance: people, crafts and memories as a graph, with search and filters in an overlay](assets/csp-map.png)

- Use the search box and the **Filters** button in the top-left corner to narrow the graph.
- Click a node to select it, then **Open** in the bottom bar, or simply **double-click** the node, to see its content, lifecycle and relations.
- Press **Escape** to close a panel.

---

## 5. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| HTTP 401 from every REST call with `type = "basic"`, although the password is right | The instance rejects Basic authentication on REST. Switch to `type = "session"` (step 3.2) |
| Error 1010 "authentication" with `session` | Wrong password, a locked account, or an account that requires MFA or SSO. Check that you can log in to the instance UI with a user name and password |
| Deploy fails with `Unable to install application as application was null` | The scope prefix does not match the instance's `glide.appcreator.company.code`. See [The scope prefix](#the-scope-prefix-x_snc) |
| Every backend call answers 404 after you changed the scope | The backend still calls `/api/x_snc_csp_store/...`. Run the rename in [The scope prefix](#the-scope-prefix-x_snc), including `csp-backend-servicenow/src` |
| Error 1010 with `oauth`, mentioning `login` | No tokens are stored yet, the grant was revoked, or another `login` switched account. Run `csp-backend-servicenow login --instance https://<host>` again |
| `csp status access` says the backend cannot start | A placeholder is left in `servers.yml`, or `command` is not an absolute path to `.venv/bin/csp-backend-servicenow`. Run that path with `serve --help` to confirm it exists |
| The backend starts but finds no instance for the store | The StoreUri host has no `[[instances]]` block in `config.toml`, or the file is not where the backend looks. `CSP_SERVICENOW_CONFIG` set in one terminal is not visible to a `csp` started elsewhere |
| A store answers "not found" (1001) but exists in the table | You have no access to it. Being unable to see a store looks exactly like the store not existing. Ask the owner for a row in `x_snc_csp_store_member`, or the `reader` role for `organization` stores |
| Creating a store fails with permission denied | You need `x_snc_csp_store.writer` |
| Creating a store fails with a metadata or invalid-data error | `csp_store.json` is not canonical (keys not sorted, extra whitespace) or `uri` does not match the StoreUri |
| `whoami` in the browser address bar says "not authenticated" | Expected; see step 1.5. Use REST API Explorer |
| `pnpm deploy` does something unexpected | Use `pnpm run deploy` |
| The deploy went to the wrong instance | `npx now-sdk auth --use <alias>` selects the default profile. Open the rollback link from the wrong deploy to undo it |

Run any `csp` command with `--debug` to write debug logs.

---

## 6. Tests

The project's own test suite is not part of this repository. Before release, the backend passed the SDK's checks and the official Conformance Runner suite `craft-writes`, against a simulated instance and a real one.

You can run the **official Conformance Runner** against your own installation. `uv sync` (step 3.1) installs it. Use a **disposable store** created for this purpose (step 5), because the suite publishes, changes and deletes crafts in it.

1. Write `registration.json`, using the same values as your `servers.yml` entry:

   ```json
   {"transport": "stdio",
    "uri_prefixes": ["csp+https://<host>/"],
    "command": ["<repo>/csp-backend-servicenow/.venv/bin/csp-backend-servicenow", "serve", "--stdio"]}
   ```

2. Run the suite:

   ```bash
   cd <repo>/csp-backend-servicenow
   uv run csp-conformance --registration registration.json --suite craft-writes \
     --store csp+https://<host>/<disposable-store>
   ```

The backend takes its credentials from `config.toml` and the keychain or environment, as in step 3.

For the app, `pnpm lint` and `pnpm build` in `servicenow-csp-datastore/` must pass before every deploy.

---

## 7. Differences from the official CSP implementation

- **Same protocol, different storage.** The backend uses the official `csp_sdk` for all protocol logic (validation, canonical JSON, digests, stdio serving, `rpc.discover`). It therefore speaks standard CSP 0.19.0 and works with the official CLI, the Claude Code plugin and the Conformance Runner.
- **The server does the authoritative work.** The official backends access their storage directly. Here the storage is a remote instance, so the backend is a thin client, and the ServiceNow app performs digest verification, atomic commit and access control, even for clients that bypass the backend.
- **Setup is manual.** `/csp:setup` and `csp servers add` do not know this backend. You install the app on the instance and write the `servers.yml` entry by hand (steps 1 and 4).
- **Identity comes from ServiceNow.** Users, roles and groups replace a `gh` login or file permissions.
- **Extras.** The usage log and the CSP map, which CSP itself does not provide.

---

## 8. Known limits

| Limit | Status |
|---|---|
| OAuth 2.0 + PKCE per user | Implemented and tested against a simulated server; not yet verified on a real instance |
| Store `metadata_digest` | The instance checks its format but does not recompute it |
| Deleted data | Records and attachments are really deleted, but instance backups and clones keep copies. Cover this with your own data policy |
| Instance clones | The StoreUri comes from the host, so a clone becomes a different store |
| MFA and SSO-only accounts | Not supported by `basic` and `session`; `oauth` is meant for them |
| Keychain | macOS only; use environment variables elsewhere |

---

## 9. Further reading

- Backend details (all options, OAuth, test tooling): [`csp-backend-servicenow/README.md`](csp-backend-servicenow/README.md)
- REST contract between the two components: [`servicenow-csp-datastore/docs/rest-contract.md`](servicenow-csp-datastore/docs/rest-contract.md) and [`rest-api.md`](servicenow-csp-datastore/docs/rest-api.md)
- Design analysis and risks R1–R15: [`servicenow-csp-datastore/docs/csp-servicenow-analysis.md`](servicenow-csp-datastore/docs/csp-servicenow-analysis.md)
- Project conventions for the app: [`servicenow-csp-datastore/AGENTS.md`](servicenow-csp-datastore/AGENTS.md)
- Craft Sharing Protocol: <https://craftsharingprotocol.org>, source at <https://github.com/craftsharingprotocol/craftsharingprotocol>
