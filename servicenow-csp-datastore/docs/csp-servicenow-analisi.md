# CSP su ServiceNow: analisi, architettura e piano di implementazione

> Stato: analisi preliminare, 2026-12-10. Specifica di riferimento: **CSP v0.19.0**.
> App: `ServiceNow CSP DataStore`, scope `x_snc_csp_store`, ServiceNow SDK 4.14.0.

## 1. Obiettivo

Usare una o più istanze ServiceNow come **store CSP** (Craft Sharing Protocol) al posto di GitHub. Le istanze devono archiviare i craft generati dagli agenti ed esporre le operazioni CRUD del protocollo.

Le istanze devono essere intercambiabili: la stessa app, installata su più istanze, deve permettere di usare ciascuna come store distinto.

## 2. Il protocollo in sintesi

### 2.1 Entità

| Risorsa | File / oggetto | Mutabilità |
|---|---|---|
| Revisione di un craft | `CRAFT.md` (frontmatter YAML + Markdown), `craft_manifest.json`, asset in sottocartelle | **Immutabile**, indirizzata per digest `sha256:<64 hex>` |
| Indice del craft | `craft_index.json`: `id`, `default_revision_digest`, `updated_at`, `deprecated`, `revisions{digest → published_at, by, source, revoked, deleted}` | Mutabile. È la fonte autorevole dello store |
| Tombstone | indice di un craft cancellato | Scritto una volta |
| Metadati store | `csp_store.json`: `uri`, `name`, `description`, `guidelines`, `tags`, `curator` | Mutabile |
| Catalogo | `crafts_catalog.json` | Cache ricostruibile, non autorevole |

Gli identificatori sono:
- **CraftId**: TypeID con prefisso `craft` e suffisso **UUIDv4**. Non vale il default v7 di TypeID.
- **StoreUri**: `csp+<scheme>://<location>`, per esempio `csp+https://acme.service-now.com/team-crafts`.
- **CraftUri**: `<StoreUri>#<craft_id>[@sha256:<hex>]`.

Le integrità calcolate sono:
- digest dell'indice: SHA-256 del JSON canonico RFC 8785;
- digest dei metadati dello store: RFC 8785 senza `csp_spec`;
- digest del manifest: **ambiguo**, vedi §6.

I limiti sono:
- asset fino a 16 MiB, revisione fino a 32 MiB in totale;
- manifest e frontmatter fino a 64 KiB;
- un backend che espone publish/update deve dichiarare `max_message_bytes` di almeno 48 MiB.

### 2.2 Trasporto e metodi

- **Unico trasporto: JSON-RPC 2.0 su stdio.** Il client avvia un comando locale registrato. La specifica dice: *"CSP specifies stdio transport. The client starts the registered command."*
- **Metodi obbligatori:** `rpc.discover`, `stores/resolve`, `crafts/list`, `crafts/search`, `crafts/fetch`, `crafts/assets/fetch`.
- **Metodi opzionali**, necessari per scrivere:
  - `auth/whoami`
  - `stores/create`, `stores/update`, `stores/search`
  - `crafts/publish`, `crafts/update`
  - `crafts/deprecate`, `crafts/undeprecate`
  - `crafts/revisions/revoke`, `crafts/revisions/unrevoke`
  - `crafts/delete`, `crafts/revisions/delete`
- **Algoritmo di scrittura (§4.1):**
  1. autenticare e autorizzare;
  2. riconoscere un retry idempotente (il risultato richiesto esiste già);
  3. verificare precondizioni e unicità;
  4. fare il commit atomico.

  Un errore finale implica che non è cambiato nulla. Ogni modifica a un indice esistente porta `expected_index_digest` (compare-and-swap). `updated_at` deve crescere in modo strettamente monotono.
- **Accesso:** i livelli `read`, `write` e `admin` sono cumulativi. Le audience sono `personal`, `shared`, `organization` e `public`. Il backend deve rifiutare uno scope che non sa far rispettare. Uno store inaccessibile deve essere indistinguibile da uno inesistente.
- **Errori:** codici JSON-RPC standard più i codici applicativi 1001–1012 (`NotFound`, `AlreadyExists`, `PermissionDenied`, `PreconditionFailed`, `Unavailable`, `Unauthenticated`, `Deleted`, `Revoked`, …), con `error.data.reason`.

### 2.3 Client, CLI e registrazione dei backend

- `/csp:setup` è un comando del plugin Claude Code. Installa la CLI e i backend di riferimento (GitHub e File) e inizializza il workspace `~/.csp`. **Non collega store remoti arbitrari.**
- I backend si registrano in `~/.csp/vault/config/servers.yml`. Le chiavi sono:
  - `schema_version: 1`
  - `servers.<nome>`, con `transport` (solo `stdio`), `uri_prefixes`, `command` (argv), `user_uri`, `timeout`, `download_origins` e `download_roots`.
- I comandi documentati sono `csp servers add github|file`, `csp servers list|remove` e `csp store sources|destinations add`. Non è verificato che `servers add` accetti backend custom: potrebbe servire modificare `servers.yml` a mano.
- Il backend GitHub si autentica con il login `gh`. Per un backend custom la specifica dice che il backend *"owns storage, credentials, and access control"*.
- SDK: c'è un SDK Python, `csp_sdk`:
  - `csp_sdk.server.serve_stdio` avvia il server stdio;
  - `csp_sdk.backend.BackendOperations` raccoglie le operazioni da implementare: resolve, list_crafts, search, fetch, fetch_file, fetch_scope;
  - `csp_sdk.testing.check_rpc_reads` testa le letture;
  - `rpc.discover` lo genera l'SDK.

## 3. Architettura proposta

```
Macchina dell'agente                              Istanze ServiceNow (1..N)
┌──────────────────────────────────────┐          ┌──────────────────────────────┐
│ Agente / CSP CLI                     │          │ App scoped x_snc_csp_store   │
│   │ stdio JSON-RPC                   │  HTTPS   │  - tabelle, ruoli, ACL       │
│   ▼                                  │  OAuth   │  - Scripted REST API         │
│ csp-backend-servicenow (adattatore) ─┼─────────▶│    (integrità, CAS, commit)  │
│   instrada per host dello StoreUri   │          └──────────────────────────────┘
└──────────────────────────────────────┘
```

I componenti da costruire sono due.

1. **App ServiceNow**, cioè questo repository. Contiene il modello dati, la sicurezza e la Scripted REST API con le garanzie che richiedono l'istanza:
   - compare-and-swap;
   - commit atomico;
   - verifica di hash e dimensioni lato server;
   - controllo accessi;
   - tombstone e cursori.

   La stessa app installata su un'altra istanza fornisce un altro store.
2. **Adattatore** `csp-backend-servicenow`, un pacchetto Python basato su `csp_sdk`, installato sulla macchina dell'agente. Fa queste cose:
   - parla stdio JSON-RPC con il client;
   - sceglie l'istanza dall'host dello StoreUri;
   - gestisce OAuth per utente;
   - esegue le validazioni pesanti (path rules, YAML, TypeID) riusando l'SDK;
   - divide gli upload grandi in più parti;
   - traduce gli errori.

**Perché la logica critica va sull'istanza:**
- La Table API non ha scritture condizionali (niente ETag/If-Match) né transazioni su più record.
- Chiunque abbia credenziali REST potrebbe scavalcare l'adattatore, quindi l'istanza non può fidarsi ciecamente dei dati che riceve.
- Se in futuro CSP introdurrà un trasporto remoto, l'app resterà valida.

Esempio di registrazione:

```yaml
schema_version: 1
servers:
  servicenow:
    transport: stdio
    uri_prefixes:
      - csp+https://acme.service-now.com/
      - csp+https://acme-eu.service-now.com/
    command: [csp-backend-servicenow, serve, --stdio]
    timeout: 60
```

### 3.1 Modello dati (bozza)

| Tabella | Campi principali |
|---|---|
| `x_snc_csp_store_store` | `path` (univoco), `name`, `description`, `guidelines`, `tags`, `curator_*`, `audience`, `metadata_json`, `metadata_digest` |
| `x_snc_csp_store_member` | `store`, `user`/`group`, `level` (read/write/admin) |
| `x_snc_csp_store_craft` | `store`, `craft_id` (univoco per store), `name` (chiave di ordinamento in code point), `current_index_seq`, `index_json`, `index_digest`, `deleted` |
| `x_snc_csp_store_index_version` | `craft`, `seq` (**indice univoco (craft, seq)**: è il commit point del CAS), `index_json`, `index_digest`, `updated_at` (stringa con millisecondi) |
| `x_snc_csp_store_revision` | `craft`, `digest` (univoco per craft), `manifest` (attachment, byte esatti), `craft_md` (attachment), metadati del frontmatter estratti per la ricerca |
| `x_snc_csp_store_asset` | `revision`, `path`, `sha256`, `size`, `media_type`, `executable`, byte in `sys_attachment` |
| `x_snc_csp_store_upload` | sessione di staging per gli upload a pezzi, con scadenza |

## 4. Piano di implementazione

### Fase 0: chiarire la specifica (bloccante)

- [ ] Leggere `openrpc.json`: schemi esatti di parametri e risultati di ogni metodo.
- [ ] Leggere per intero il data model (§2 grammatiche, file representation, publication rules, digest del manifest).
- [ ] Leggere `build-a-backend`, `conformance`, `ROADMAP` (trasporti remoti previsti?) e i LIMITATIONS del backend GitHub.
- [ ] Clonare `github.com/craftsharingprotocol/craftsharingprotocol`, studiare `csp_sdk` e `implementations/backends/file` e far girare il Conformance Runner sul backend File come baseline.
- [ ] Risolvere l'ambiguità sul digest del manifest (byte esatti o RFC 8785) leggendo il codice dell'SDK.
- [ ] Verificare se `csp servers add` supporta comandi custom.

### Fase 1: app ServiceNow, modello dati e sicurezza

- [ ] Tabelle Fluent (§3.1) con indici univoci. Verificare che Fluent supporti gli indici univoci, altrimenti trovare un'alternativa.
- [ ] Ruoli `x_snc_csp_store.reader`, `.writer` e `.admin`, più le ACL per store tramite la tabella `member`.
- [ ] Audit disattivato sulle tabelle di contenuto (vedi rischio R11).
- [ ] Rimuovere o ignorare le pagine demo AIUX (`incidents`, `hello-world`). Una UI di amministrazione arriva solo dopo.

### Fase 2: API di lettura sull'istanza

- [ ] Scripted REST `/api/x_snc_csp_store/csp/v1/...` per `stores/resolve`, `crafts/list`, `crafts/search` (solo metadati), `crafts/fetch` e `crafts/assets/fetch` (solo inline: testo o base64).
- [ ] Ordinamento in code point su (`name`, `craft_id`) fatto in script, non tramite il DB.
- [ ] Cursori firmati con HMAC e legati a utente, store e operazione. La chiave va in una proprietà cifrata.
- [ ] Mappare 403 su `NotFound` per gli store inaccessibili.

### Fase 3: adattatore in sola lettura

- [ ] Pacchetto Python `csp-backend-servicenow` (uv), `serve --stdio`, basato su `csp_sdk`.
- [ ] OAuth 2.0 authorization code + PKCE per istanza e per utente. Token nel keychain dell'OS, mai nei log.
- [ ] `auth/whoami` → `UserUri = <host>/<user_name>`.
- [ ] Test con `csp_sdk.testing.check_rpc_reads` e con il Conformance Runner (letture).
- [ ] Registrazione in `servers.yml` e prova end-to-end con `csp store sources add` e `csp craft search`.

### Fase 4: scritture

- [ ] `crafts/publish` e `crafts/update`:
  1. staging degli asset a pezzi (Attachment API o endpoint dedicato);
  2. verifica di sha256 e size **lato server**;
  3. commit tramite l'inserimento in `index_version` con seq+1.
- [ ] Idempotenza: riconoscere una richiesta già applicata.
- [ ] `PreconditionFailed` su `expected_index_digest`.
- [ ] `updated_at` monotono con precisione al millisecondo.
- [ ] Pulizia dello staging orfano (scheduled job).

### Fase 5: ciclo di vita

- [ ] Deprecate/undeprecate, revoke/unrevoke, `crafts/delete` (tombstone, cancellazione reale di byte e attachment), `crafts/revisions/delete` (rifiutare la revisione di default, digest riservato).
- [ ] `stores/create`, `stores/update` (`expected_metadata_digest`) e `stores/search`.

### Fase 6: multi-istanza, distribuzione, hardening

- [ ] Installazione su una seconda istanza e registrazione di entrambi i prefissi.
- [ ] Pacchetto dell'adattatore distribuibile (repo git + uv, o indice interno).
- [ ] Conformance Runner completo, limiti di dimensione, timeout, test di concorrenza (due publish/update simultanei).

## 5. Rischi: dove può fallire l'implementazione e perché

| # | Rischio | Perché | Mitigazione |
|---|---|---|---|
| R1 | **Serve comunque un componente locale** | Il client supporta solo stdio verso un comando locale. L'app sull'istanza da sola non è raggiungibile dal client. | Adattatore sottile e generico, distribuito una volta per macchina. Tenere d'occhio la roadmap CSP. |
| R2 | **Digest che non tornano** | Il client deve riverificare byte e hash. ServiceNow può alterare i contenuti salvati in campi stringa: trim, normalizzazione dei fine riga, sanitizzazione HTML, limiti di lunghezza, encoding. Un solo byte diverso significa revisione invalida. | Salvare `CRAFT.md`, il manifest e gli asset come attachment binari, mai in campi testo. Test con CRLF, BOM, Unicode non NFC e file binari. |
| R3 | **JSON canonico RFC 8785 e SHA-256 lato server** | Il motore JavaScript dell'istanza non ha una libreria JCS. La serializzazione dei numeri e l'ordinamento delle chiavi in UTF-16 devono essere esatti. Le API digest di Glide su stream e stringhe vanno verificate. | Implementare JCS con test vector ufficiali, oppure calcolare il canonico nell'adattatore e lasciare all'istanza la verifica di hash e byte. |
| R4 | **Ambiguità della specifica sul digest del manifest** | Il protocollo parla di RFC 8785 e il data model di byte esatti. Scegliere quello sbagliato rende incompatibile ogni revisione. | Fase 0: decidere sulla base del codice dell'SDK e dei test di conformità. |
| R5 | **Atomicità e concorrenza** | GlideRecord non offre transazioni esplicite su più record. Due scritture concorrenti possono superare entrambe il controllo sul digest. Un errore a metà lascia dati parziali. | Commit point unico: insert su un indice univoco (craft, seq). Revisioni e asset scritti prima e idempotenti per digest. Job di pulizia. Test di concorrenza reali. |
| R6 | **Limiti di dimensione e di tempo** | Publish richiede 48 MiB per messaggio. REST e Scripted REST hanno limiti sul corpo della richiesta, base64 aggiunge circa il 33%, e le transazioni REST hanno timeout e quote. | Upload a pezzi nell'adattatore e commit separato. Verificare le proprietà dell'istanza (max content length, attachment max size, quota rules). |
| R7 | **Identità e provenance** | La specifica vuole l'identità ricavata da un contesto fidato. Un account tecnico condiviso renderebbe inutili ACL e `by`/`provenance`. SSO e MFA complicano il login da CLI. | OAuth per utente con PKCE, registrazione dell'app OAuth su ogni istanza, `authentication_changed` quando cambia l'utente. |
| R8 | **Controllo accessi e disclosure** | ServiceNow risponde 403 o con un messaggio di ACL, mentre CSP vuole store inaccessibili indistinguibili da quelli assenti. L'audience `public` non è applicabile su un'istanza aziendale. | Mappare tutto su `NotFound`. Rifiutare `public`. Test negativi con utenti senza ruolo. |
| R9 | **Ordinamento e paginazione** | `crafts/list` ordina per code point su `name` e poi su id. Il DB ordina con la collation locale, spesso case-insensitive. I cursori devono essere non falsificabili. | Chiave di ordinamento esplicita o sort in script. Cursori firmati con HMAC e scadenza (`cursor_expired`). |
| R10 | **`updated_at` monotono al millisecondo** | `glide_date_time` ha precisione al secondo. Due modifiche nello stesso secondo violano la monotonia. | Salvare come stringa ISO con ms e applicare `max(now, prev + 1ms)`. |
| R11 | **La cancellazione non cancella davvero** | Audit, history, cloni e backup dell'istanza conservano copie dei contenuti cancellati. Il backend GitHub, per confronto, riscrive la storia git. | Niente audit sulle tabelle di contenuto, cancellazione esplicita degli attachment, policy documentata su cloni e backup. |
| R12 | **Cloni di istanza e URI canonico** | Un clone prod → sub-prod porta con sé store il cui `uri` punta all'host di prod. `stores/resolve` restituirebbe un URI incoerente. | Derivare l'host dall'istanza a runtime invece di salvarlo, oppure aggiungere una clone cleanup rule. |
| R13 | **Validazioni complesse lato istanza** | Path rules (NFC, Unicode default case folding, 255/1024 byte), YAML 1.2 Core senza alias o anchor, TypeID UUIDv4: tutte costose da reimplementare in JavaScript su ServiceNow. | Farle nell'adattatore con l'SDK. Sull'istanza tenere solo integrità, dimensioni e unicità. Accettare che un client che scavalca l'adattatore possa scrivere metadati malformati ma integri, oppure portare le validazioni sull'istanza in una fase successiva. |
| R14 | **Specifica pre-1.0** | La versione è 0.19.0 e i client rifiutano `csp_spec` che non implementano. Una nuova versione può rompere compatibilità e schemi. | Fissare la versione e mettere la conformità in CI (Conformance Runner) a ogni aggiornamento. |
| R15 | **Registrazione di backend custom** | Non è verificato che `csp servers add` gestisca comandi custom, e `servers.yml` potrebbe essere validato in modo restrittivo. | Fase 0: provare con un backend fittizio. |

## 6. Punti aperti

1. Input del digest del manifest: byte esatti o RFC 8785?
2. Esistono trasporti remoti in roadmap?
3. `csp servers add` accetta backend custom?
4. Quali sono i limiti di request/response e di attachment sulle istanze target?
5. Una o più istanze di riferimento (PDI o sub-prod) per sviluppo e test?

## 7. Fonti

Pagine lette (CSP v0.19.0, consultate il 2026-12-10). Le sezioni del data model oltre i primi 40k caratteri circa sono state lette solo in forma riassunta e **vanno riverificate**.

- Protocollo: https://craftsharingprotocol.org/specification/protocol
- Data model: https://craftsharingprotocol.org/specification/data-model
- Requisiti client: https://craftsharingprotocol.org/specification/client-requirements
- Errori: https://craftsharingprotocol.org/specification/protocol-errors
- Build a backend: https://craftsharingprotocol.org/specification/build-a-backend
- SDK, build a backend: https://craftsharingprotocol.org/developer-tools/sdk/build-a-backend
- Backend (panoramica): https://craftsharingprotocol.org/implementations/backends
- Backend GitHub: https://craftsharingprotocol.org/implementations/backends/github
- Backend File: https://craftsharingprotocol.org/implementations/backends/file
- CLI, panoramica: https://craftsharingprotocol.org/implementations/cli/overview
- CLI, comandi: https://craftsharingprotocol.org/implementations/cli/commands
- CLI, `servers.yml`: https://craftsharingprotocol.org/implementations/cli/workspace/servers.yml
- Agent Kit: https://craftsharingprotocol.org/implementations/agent-kit
- Agent Kit, connessione a uno store: https://craftsharingprotocol.org/implementations/agent-kit/connect-to-a-store

Da leggere (Fase 0):

- OpenRPC: https://craftsharingprotocol.org/specification/openrpc.json
- Conformance: https://craftsharingprotocol.org/specification/conformance e https://craftsharingprotocol.org/developer-tools/conformance
- SDK: https://craftsharingprotocol.org/developer-tools/sdk
- Inspector: https://craftsharingprotocol.org/developer-tools/inspector
- Roadmap: https://craftsharingprotocol.org/specification/ROADMAP
- Limitazioni del backend GitHub: https://craftsharingprotocol.org/implementations/backends/github/LIMITATIONS
- Repository sorgente: https://github.com/craftsharingprotocol/craftsharingprotocol

Standard citati: JSON-RPC 2.0, OpenRPC 1.4.1, RFC 8785 (JCS), RFC 8089, RFC 9562 (UUID), TypeID 0.3.0, YAML 1.2.2.
