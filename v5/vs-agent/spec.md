# VS Agent v5 Specification

**Latest Draft:** spec v5-draft1

## Abstract

The VS Agent is the software that runs a Verifiable Service of the [Verifiable Trust v5 specification](https://verana-labs.github.io/verifiable-trust-spec/) (the VT spec) on a Verifiable Public Registry of the [VPR v5 specification](https://verana-labs.github.io/verifiable-trust-vpr-spec/) (the VPR spec). One installation holds one or many services, called tenants. For each tenant the agent holds the identifier and its keys, publishes the DID Document, runs the trusted channel and the Verifiable Trust protocol, holds the credentials, and signs the registry messages of the service with a VS account.

The agent offers four interfaces to its callers: a public surface per tenant, an administration interface for the people and the systems of the Corporation that owns a tenant, an internal application interface for the application a tenant was built for, and an internal tenant management interface for the software that hosts tenants. This document specifies the agent by these interfaces and by its observable behavior.

## About this Document

Readers need a basic knowledge of DIDs, DIDComm Messaging v2, the credential containers of the VT spec, and the VPR. Every term this document uses is defined in [Terminology](#terminology) or in the VT spec.

This document is normative. Examples, walkthroughs and the rationale of the design are in the [VS Agent v5 Guide](guide.md), which is not normative. A conformance suite tests this document only.

### Audience

- **Implementors**, human or automated, who build the agent in any language and on any stack. The document describes the agent by its interfaces and its observable behavior. It specifies an internal procedure only where a peer, a caller, the registry or a test observes its outcome.
- **Integrators**: the authors of a frontend, of a system of a Corporation, of a hosting platform, and the operators that deploy the agent.
- **Conformance test suites**, which take each requirement of [Appendix A](#appendix-a-requirement-index) and exercise it through one of the interfaces of the [Interface Inventory](#interface-inventory).

### Requirement identifiers

Each normative section carries an identifier in brackets in its heading, of the form `VSA-<AREA>-<SECTION>`. A statement numbered inside a section appends an ordinal: `[VSA-ADM-AUTH-3]` is the third statement of [VSA-ADM-AUTH]. An identifier is stable: a statement that a revision removes leaves its identifier unused, and a new statement takes a new identifier. A row of a normative table is addressed by the identifier of its section and the value of its key column.

Identifiers of other specifications are cited in brackets: `[VS-REQ-2]` and `[TR-6]` are rules of the VT spec, `[VTB-DC-CHAN-7]` is a rule of the [DIDComm v2 binding](https://github.com/verana-labs/verifiable-trust-spec/blob/main/bindings/v5/didcomm-v2/spec.md) of the Verifiable Trust Protocol (the binding), `[MOD-AC-MSG-10]` is a message of the VPR spec, `[IDX-VT-QRY-1]` is a method of the [Indexer v5 specification](../verana-indexer/spec.md), and `[VSP-API-1]` is a rule of the [Verifiable Service Hosting Provider v5 specification](../hosting-provider/spec.md).

### Normative and non-normative content

Every section of this document is normative, except the paragraphs set in italics at the start of a section, which say what the section is about, and [Appendix B](#appendix-b-open-points). This document carries no example.

### Templates

Each operation of the [Administration Interface](#vsa-adm-administration-interface), of the [Tenant Management Interface](#vsa-ten-tenant-management-interface) and of the [Application Interface](#vsa-app-application-interface) is described with: its call (HTTP method and path), who may call it, its inputs, its answer, and the error types it adds to the general ones. Each behavior of [Verifiable Trust Behaviors](#vsa-vti-verifiable-trust-behaviors) is described by the rules of the VT spec and of the binding it applies, and by what the agent adds.

### [VSA-OVR-DT] Datetime encoding

Every datetime the agent emits MUST be an [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) string in UTC, with the date, the time with its seconds and the trailing `Z`. Fractional seconds are OPTIONAL. Every duration MUST be a decimal number of seconds followed by `s`.

## Conformance

The key words MAY, MUST, MUST NOT, OPTIONAL, RECOMMENDED, REQUIRED, SHOULD, and SHOULD NOT in this document are to be interpreted as described in [BCP 14](https://datatracker.ietf.org/doc/html/bcp14) when, and only when, they appear in all capitals.

### Conformance targets

A conforming agent implements every requirement of this document that is not scoped to an optional feature. For an optional feature, it MUST implement every requirement of the feature when the feature is on, and MUST behave as the section of the feature states when it is off.

| Feature | On when | Sections |
|---|---|---|
| Tenant management interface | The installation runs with tenant management ([VSA-CFG-ENV] `TENANCY`) | [VSA-TEN] |
| OpenID Connect sign-in | The sign-in settings of a tenant switch it on | [VSA-ADM-OIDC] |
| Event stream | The descriptor announces it | [VSA-ADM-REC-4], [VSA-TEN-FACTS-3] |
| OpenID4VC | The OpenID4VC capability of a tenant is on ([VSA-ADM-SET-9]), in an installation with an application interface | [VSA-PUB-OID], [VSA-VTI-OID] |
| SD-JWT VTCs over the trusted channel | Deployment choice, stated in the descriptor | [VSA-VTI-CONT-2] |
| Application interface | The installation runs with an application interface (`APP_LISTEN`) | [VSA-APP] |
| Optional application protocol modules | Per module, as **listProtocols** reports | [VSA-APP-MOD] |

Every other section applies to every conforming agent.

This document states the behavior of an installation, not the behavior of each of its processes. Every requirement holds when an installation runs several replicas, and when calls arrive at the same time.

This document specifies the agent in full: an implementor needs no specification of another generation of the agent. It does not state the interfaces of another generation, and does not forbid them.

## Terminology

| Term | Meaning |
|---|---|
| **Installation** | One running instance of the agent, with its store and its keys. It holds one or many tenants. |
| **Tenant** | One Verifiable Service held by an installation: one identifier with its keys, one credential store, one trusted channel endpoint, one `VerifiableService` entry on the registry. A tenant can also hold a next identifier and former identifiers ([VSA-LIFE-ROT-1]). A tenant belongs to one Corporation. |
| **Service entry**, `vsId` | The `VerifiableService` entry of a tenant on the registry ([MOD-VS-MSG-1]), and its id. The identifier of the entry is the `vid`. |
| **Corporation** | As the VPR spec defines it: the owner of service entries, with a group of members, delegates and a `policy_address`. |
| **VS account** | An account named by a service entry (`vs_account`) that signs the registry messages of the service ([MOD-VS-MSG-1]). It serves one Corporation and one or many of its entries. |
| **Delegate** | An account that holds a `DelegateAuthorization` of a Corporation, with message types. |
| **Address** | The `https` origin and base path at which the agent serves the administration interface of a tenant, on the host of that tenant. Each tenant has one address, and an address serves one tenant. It is the `audience` of a session. |
| **Session** | The result of a wallet login: one account, one Corporation, one address, one token. |
| **Identity-provider token** | A signed access token issued by the OpenID Connect provider that the sign-in settings of a tenant name. |
| **Flow** | The record of one exchange of the Verifiable Trust Protocol ([VT-PROTO]) as one party sees it: an onboarding process, an issuance or a presentation. |
| **Task** | What a flow waits for from a person: a kind, actions and data. |
| **Fact** | What happened to a tenant or to the installation, read by the software that manages tenants. |
| **Event** | What changed in the tenants a session opens, read by a client of the administration interface. |
| **Act** | One write made through the administration interface, with its author. |
| **Peer** | A Verifiable Service or a Verifiable User Agent on the other side of a trusted channel. |
| **Binding** | The DIDComm v2 binding of the Verifiable Trust Protocol, vt-flow 2.0. |
| **Identity credential** | The Organization or Persona credential that a tenant presents ([VS-REQ-3]). |
| **Declared on request**, **declared on approval** | Said of a credential schema whose presentation mode is `ON_REQUEST` or `ON_APPROVAL` ([VT-DECL-MODE-3], [VT-DECL-MODE-4]). |
| **Budget of a service entry** | The amount that the VS account can spend for a service entry in one cycle, which the Corporation sets with the VS account ([MOD-VS-MSG-2]). |

The terms *Verifiable Service*, *Verifiable User Agent*, *trusted channel*, *credential schema*, *VTJSC*, *essential credential*, *Service credential*, *Organization or Persona credential*, *presentable credential*, *trust resolution*, *accreditation*, *onboarding process*, *exchange record*, *digest* and *Ecosystem DID* have the meaning the VT spec and the VPR spec give them.

## System Overview

### Purpose and deployment unit

The agent is one deployable software. It runs in one of two shapes, which `TENANCY` selects ([VSA-CFG-ENV]). The interfaces of a tenant are the same in the two shapes.

- **standalone** (`single`): one tenant, which the agent creates at the first start. The installation serves no tenant management interface.
- **multi-tenant** (`multi`): many tenants, of one Corporation or of several, managed through the tenant management interface ([VSA-TEN]).

The caller of the tenant management interface is the software that manages tenants. It is one of two kinds:

- the software of a hosting provider, which holds the services of its customers and decides the state of each hosted service ([VSP]);
- the tooling of an operator that runs its own services, without a hosting provider.

The agent serves the two kinds in the same way. A tenant shows one difference: it carries the `HostingProvider` entry in its DID Document when its activation gives a provider entry ([VSA-TEN-OPS-5]).

An agent alone is not a hosting provider. It signs no provider descriptor or registration statement, holds no key of a provider entry, holds no delegate account of any Corporation, and decides the state of no hosted service.

### System context

| Caller | What it does | How the agent authenticates it | Interface |
|---|---|---|---|
| A person of the owning Corporation, in a frontend | Follows the flows, answers the tasks, unblocks and configures the service | A signature of an account of the registry (wallet login) | [VSA-ADM] |
| A person without an account of the registry, in a web application | The same flows, tasks, credentials and records; no settings, nothing that needs a signature of an account of the registry | An identity-provider token | [VSA-ADM] |
| A system of the owning Corporation | Configures many services; issues, revokes and verifies through a service of its own | An account of the registry, without a browser | [VSA-ADM] |
| The software that manages tenants: the software of a hosting provider, or the tooling of an operator | Prepares, activates, exports, imports, closes and discards tenants; prepares and discards their identifiers; follows the facts | None: reached from the network of the installation only | [VSA-TEN] |
| The application a service was built for | Runs the exchanges of the service with user agents, wallets and peers | The application key of the tenant, on a listener of the network of the installation | [VSA-APP] |
| A peer | Opens a trusted channel; onboards, issues, presents | The trusted channel, then peer verification | [VSA-PUB-DIDCOMM], [VSA-VTI] |
| Anyone | Reads the DID Document, the published credentials, the status lists, the onboarding offers, the descriptor | None | [VSA-PUB], [VSA-ADM-DESC] |
| The registry and the indexer | Executes the messages the agent sends; answers its queries; delivers its subscriptions | The VS account; the indexer endpoints of the installation | [VSA-VPR] |

### Interface inventory

| Interface | Reach | Base | What names the tenant | Section |
|---|---|---|---|---|
| Public surface of a tenant | Public, per tenant host | `https://<host of the tenant>` | The host of the request | [VSA-PUB] |
| Administration interface | Public, at the address of a tenant | `<address>/v5` | The host of the request; `vsId` names the same tenant | [VSA-ADM] |
| Tenant management interface | Internal | `<tenancy base>/v5` | `{tenantId}` in the path | [VSA-TEN] |
| Application interface | Internal | `<application base>/v5/tenants/{tenantId}` | `{tenantId}` in the path | [VSA-APP] |
| Registry and indexer | Outbound | The endpoints of [VSA-CFG-ENV] | Not applicable | [VSA-VPR] |

The administration interface and the application interface serve two kinds of caller.

The administration interface serves the people and the systems of the owning Corporation. It carries what Verifiable Trust requires of every service: the flows, the tasks, the documents, the credentials, the presentations and the records. It also carries the sign-in and the settings of a tenant. Every conforming agent serves it, unless the operator of a standalone installation closes it ([VSA-ADM-CONV-9]).

The application interface serves the application that a service was built for. It is an optional feature ([Conformance targets](#conformance-targets)). It serves the same flows and records for one tenant. It adds the channels, the invitations, the flows with user agents and wallets, and the application protocols.

### [VSA-OVR-TEN] Tenants, Corporations and accounts

- [VSA-OVR-TEN-1] An installation holds tenants of one or several Corporations. A tenant belongs to one Corporation, named when the tenant is prepared or, for the standalone shape, at the first start.
- [VSA-OVR-TEN-2] An installation MUST hold one VS account per Corporation it holds tenants for, and MAY hold one more per tenant whose preparation asked for an account of its own. A VS account MUST NOT serve two Corporations. A VS account can have a next VS account ([VSA-OVR-TEN-7]).
- [VSA-OVR-TEN-3] An installation MUST NOT hold a delegate account of any Corporation. It signs the five messages of a VS account ([VSA-VPR-TX-1]) and no other message of the registry. It signs one transfer of the chain, which empties a VS account that it ends, to the `policy_address` of the Corporation of the account and to no other address ([VSA-OVR-TEN-7]).
- [VSA-OVR-TEN-4] **Ownership.** The agent MUST admit callers to a tenant, and MUST answer its peers, only while the registry shows a service entry of the Corporation of the tenant that names the identifier of the tenant: as its current identifier, or as a former identifier within its transition window that no other entry holds ([VT-PROTO-8]). While the registry shows no such entry, the agent MUST refuse every call of the administration interface and of the application interface for the tenant with `not-found`, MUST answer no message on its trusted channel endpoint, and MUST answer `404` on each public path that is not an open path. The tenant stays `active`. The agent MUST keep its keys and its data, and MUST go on serving its open paths ([VSA-PUB-OPEN-1]): the identifier still resolves, and the credentials that the tenant issued stay verifiable. Each flow of the tenant that is not final is `BLOCKED` with the reason `IDENTIFIER`. The agent MUST serve the tenant in full again when the registry shows such an entry again. Only a call closes a tenant ([VSA-TEN-OPS-7]).
- [VSA-OVR-TEN-5] Tenants are separate. The agent MUST give a caller admitted for one Corporation nothing of a tenant of another Corporation. It MUST give a caller with an identity-provider token the one tenant whose settings accept the token, and no other.
- [VSA-OVR-TEN-6] The administration interface and the tenant management interface have separate callers. The agent MUST accept on the administration interface no credential that the tenant management interface gives, and that interface gives none. A session of the administration interface gives no access to the tenant management interface ([VSA-SEC-5]).
- [VSA-OVR-TEN-7] **A next VS account.** An account of the registry keeps its key, so a new key is a new account. On a call ([VSA-ADM-SET-12]), the agent creates a next VS account for the VS account of a tenant. Each tenant that uses that VS account has the same next account. The Corporation names the next account in the service entry of each tenant, with its message types and its budget ([MOD-VS-MSG-2]). The agent MUST sign for a tenant with the account that its service entry names, among the accounts that it holds for the tenant. A message that waits in the queue of the former account moves to the queue of the account that the entry names ([VSA-VPR-TX-3]). When no service entry of a tenant of the installation names the former account, the agent MUST end that account: it sends the balance of the account to the `policy_address` of the Corporation of the account, and to no other address, with one transfer of the bank module of the chain, and then destroys the key. A balance that does not cover the fee of the transfer stays on the account. The agent ends in the same way a VS account that no tenant uses after a close ([VSA-TEN-OPS-7]), and a next VS account that a call discards while no service entry names it ([VSA-ADM-SET-12]).

## [VSA-CFG] Installation Configuration

*What belongs to the installation is set by its operator before it starts. What belongs to a tenant is set through the administration interface ([VSA-ADM-SET]) and stored with the tenant.*

### [VSA-CFG-ENV] Environment variables

- [VSA-CFG-ENV-1] The agent MUST read the variables of this table at start. It MUST fail to start, with a log line that names the variable, when a REQUIRED variable is missing or invalid.

| Variable | Required | Content |
|---|---|---|
| `VPR_CHAIN_ID` | Yes | The chain id of the registry. Used for transactions and reported as `chainId` in the descriptor. |
| `VPR_RPC_URL` | Yes | The RPC endpoint of a node. The agent broadcasts its transactions through it, and reads from it what [VSA-VPR-TX-7] names. |
| `VPR_INDEXER_URLS` | Yes | One or several indexer base URLs, in order of preference. |
| `VPR_ECS_WHITELIST` | Yes | The Ecosystems that the installation trusts for the essential credential schemas, in the registry of `VPR_CHAIN_ID`. Each entry holds the id of an `Ecosystem` entry and `listed`, the time at which the operator listed it ([WL-ECS], [VSA-CFG-ENV-4]). |
| `DID_METHOD` | No | `webvh` (default) or `web`. The method of every identifier the installation creates ([VT-SIG-1]). |
| `DATA_INTEGRITY_CRYPTOSUITE` | No | `eddsa-jcs-2022` (default), `mldsa44-jcs-2024` or `mldsa65-jcs-2024`. The cryptosuite of each Data Integrity proof that the agent makes ([VSA-VTI-SIG-2]). |
| `TENANCY` | No | `single` (default) or `multi`. `multi` turns the tenant management interface on. |
| `TENANT_DOMAIN` | With `multi` | The domain under which a tenant prepared with a `name` gets its host name: `<name>.<TENANT_DOMAIN>`. A tenant prepared with a `host` has a host of its own ([VSA-TEN-OPS-10]). |
| `TENANT_LIMIT` | With `multi` | How many tenants the installation accepts. Changeable without a release. |
| `PUBLIC_URL` | With `single` | The `https` origin on which the agent creates the one tenant. |
| `IDENTIFIER_ORIGINS` | No | With `single` only: the other `https` origins on which the one tenant holds an identifier, separated by commas ([VSA-LIFE-ROT-8]). |
| `IMPORT_SOURCE` | No | With `single` only: the `https` URL of an archive that the agent reads for the one tenant ([VSA-LIFE-ROT-7], [VSA-LIFE-ROT-8]). |
| `EXPORT_DESTINATION` | No | With `single` only: an `https` URL for one `PUT`, as the `destination` of [VSA-TEN-OPS-6]. The agent writes the archive of the one tenant there one time, at the first start that names that URL ([VSA-LIFE-ROT-8]). |
| `ADMIN_BASE_PATH` | No | The path at which the administration interface is served under the host of a tenant. Default `/`. |
| `ADMIN_INTERFACE` | No | `open` (default) or `closed`. `closed` is valid with `TENANCY` `single` only, and needs `APP_LISTEN` ([VSA-ADM-CONV-9]). |
| `TENANCY_LISTEN` | With `multi` | The listener of the tenant management interface. Internal ([VSA-SEC-5]). |
| `APP_LISTEN` | No | The listener of the application interface. Internal. Unset: the interface is off. |
| `KEY_VAULT_URL` | With `multi` | The vault that holds or encrypts every key of the installation. With `single`, unset: keys are encrypted at rest with a key the operator supplies in `KEY_ENCRYPTION_KEY`. |
| `KEY_ENCRYPTION_KEY` | With `single`, without a vault | The key that encrypts the key store. Never logged. |
| `DOCUMENT_MAX_SIZE` | No | The size limit of a document of a flow, in bytes. Default 10 MiB. |
| `DOCUMENT_MEDIA_TYPES` | No | The media types accepted for a document. Default: PDF, PNG, JPEG. |
| `EVENT_RETENTION` | No | How long events, facts and acts are kept. Default `2592000s` (30 days). Minimum `604800s`. |
| `CORPORATION_ID` | With `single` | The Corporation the one tenant belongs to. |
| `ALLOW_PRIVATE_URLS` | No | With `single` only: `true` lets the agent call private addresses ([VSA-SEC-6]). Default `false`. |
| `MRTD_MASTER_LIST_CSCA_LOCATION` | No | The CSCA master list for the travel documents of [VSA-APP-MOD-7]: a file path or an `https` URL. |
| `METRICS_LISTEN` | No | The listener of the metrics of [VSA-OBS-2]. Unset: no metrics. |
| `LOG_LEVEL` | No | `error`, `warn`, `info` (default) or `debug`. |

- [VSA-CFG-ENV-2] No key and no account phrase is given through a variable or a file, except `KEY_ENCRYPTION_KEY` with `TENANCY` `single`. The agent creates every key it uses.
- [VSA-CFG-ENV-3] The agent MUST read the identifier of the registry, `vpr_id`, from the indexer at start ([IDX-INDEXER-QRY-2]) and MUST build every `vpr:` reference it writes from it: the whitelist entry `vpr:verana:<vpr id>` and the schema identifiers `vpr:verana:<vpr id>:cs:<id>` ([WL-VPR]). A restart of the chain under another chain id changes none of these references.
- [VSA-CFG-ENV-4] The list of `VPR_ECS_WHITELIST` decides which Ecosystems the installation trusts for the essential credential schemas ([WL-ECS], [TR-7]). Each entry names an Ecosystem by its id and carries `listed`, a time in the form that [WL-ECS] states. The agent MUST treat an entry as void in three cases: its id names no `Ecosystem` entry; the `created` time of that `Ecosystem` entry ([IDX-ES-QRY-1]) is later than `listed`; `listed` is absent or is not such a time. The agent makes this test from the list and the registry alone. A void entry stays void until the operator lists the Ecosystem again with a new time. The agent MUST write a log line for each void entry at start. The agent MUST use an indexer for trust resolution only while the list that the indexer applies (`ecs_whitelist`, [IDX-INDEXER-QRY-2]) names the same Ecosystems as the entries of the list of the installation that are not void. It MUST treat an indexer with another list as an indexer that does not answer ([VSA-VPR-READ-3]), with a log line at start and at each change that it reads.

## [VSA-PUB] Public Endpoints

*Everything a peer, a resolver or a wallet reads from a tenant without authentication. Every tenant is served on a host of its own.*

### [VSA-PUB-HOST] Host of a tenant

- [VSA-PUB-HOST-1] Each tenant has an `https` origin of its own. A tenant holds one more origin for its next identifier and for each former identifier ([VSA-LIFE-ROT-1]), and keeps the origins that carry the addresses of [VSA-PUB-VT-5]. The agent MUST find the tenant of a request from the host of the request and MUST serve nothing of another tenant on that host. A host that names no tenant served by the installation is answered `404`.
- [VSA-PUB-HOST-2] The identifier of a tenant is created on its host ([VSA-LIFE-TEN-3]). It MUST say nothing of the installation that serves it.
- [VSA-PUB-HOST-3] The agent MUST compose every URL it publishes for a tenant, in its DID Document, in a credential, in metadata, from the origin of the tenant. The addresses of [VSA-PUB-VT-5] keep the origin on which the agent first composed them.
- [VSA-PUB-HOST-4] The agent MUST answer a public path this section does not define, or that belongs to a feature that is off, with `404`.

### [VSA-PUB-DID] DID Document and DID log

- [VSA-PUB-DID-1] The agent MUST serve the DID Document of a tenant at `/.well-known/did.json`. With `DID_METHOD` `webvh` it MUST also serve the DID log at `/.well-known/did.jsonl` and, at `did.json`, the parallel `did:web` document that [did:webvh 1.0](https://identity.foundation/didwebvh/v1.0/) defines ([VT-SIG-1]).
- [VSA-PUB-DID-2] The agent MUST publish a new DID Document each time a service entry or a verification method of the document changes. It MUST replace the document in one step: a resolver reads the former document or the new one.
- [VSA-PUB-DID-3] The agent MUST NOT change a verification method of the DID Document of a tenant with which the tenant signed a credential, a VTJSC or a Linked Verifiable Presentation that is in use: neither its `id` nor any of its members, the encoding of its key included ([CIB-6]). The end of a key is the one exception: the agent adds `revoked` to the verification method, which ends what the key signed ([VT-SIG-11], [VSA-VTI-SIG-5]). To add a key to a tenant, the agent adds a new verification method. It MUST keep the former one under `assertionMethod`, unchanged, for as long as what the tenant signed with it is in use.
- [VSA-PUB-DID-4] **Identifiers that are not current.** From the creation of the next identifier of a tenant, the agent MUST serve the DID Document and the DID log of that identifier on its host, with its Linked Verifiable Presentations ([VSA-LIFE-ROT-2]). The agent MUST serve each former identifier of a tenant on its host until the end of its transition window, while no other service entry holds that identifier ([TR-10], [VT-PROTO-8]). It serves the DID Document and the DID log of the former identifier, its other open paths ([VSA-PUB-OPEN-1]) and its trusted channel endpoint ([VSA-CHAN-4]). The agent MUST keep the verification methods of a former DID Document unchanged during the window, except for the end of a key ([VSA-PUB-DID-3]). It MUST answer each other path of these hosts with `404`, except the addresses of [VSA-PUB-VT-5].
- [VSA-PUB-DID-5] The agent MUST send `Cache-Control: no-cache` with the DID Document and the DID log.

### [VSA-PUB-DIDDOC] Service entries

- [VSA-PUB-DIDDOC-1] The DID Document of a tenant carries the entries of this table and no other. The agent maintains every entry itself, except the entries that the owner declares.

| `type` | When present | Value |
|---|---|---|
| `DIDCommMessaging` | Always | The trusted channel endpoint, with `accept` `["didcomm/v2"]` ([VS-SVC-2], [VTB-DC-CHAN-1]) |
| `LinkedVerifiablePresentation` | Per published credential and per VTJSC | As [VSA-VTI-VTJSC-2] and [VSA-VTI-VTJSC-1] state |
| `VsAgentAdminAPI` | For every `active` tenant, unless the administration interface is closed ([VSA-ADM-CONV-9]) | The address of the administration interface, an `https` URL |
| `EcosystemOnboardingService` | Per onboarding offer, with the fragment `#obs-<validatorAccreditationId>` | The URL of the offer ([VSA-PUB-OBS]) |
| `CredentialStatusList` | While a credential that the tenant issued carries a status reference under the base, until each such credential is issued again or expires | The base of its status lists ([VS-SVC-8]) |
| `OID4VCI`, `OpenId4VpVerifier` | While the OpenID4VC capability is on | As [VSA-PUB-OID] states ([VS-SVC-8]) |
| `HostingProvider` | For an active tenant whose activation gave a provider entry ([VSA-TEN-OPS-5]) | The DID URL of the provider entry given at activation ([VSP-SVC-11]) |
| `VerifiableServiceHostingProvider` | When the owner declares it ([VSA-ADM-SET-6]) | The object of [VSP-DISC-1], with `uri` and `keys`. The agent holds none of these keys ([VSA-PUB-DIDDOC-3]) |
| `AnonCredsRegistry` (`did:web`), `relativeRef` `#files` (`did:webvh`) | Per the DID method | As [VSA-PUB-AC] states |
| Other entries declared by the owner | As declared ([VSA-ADM-SET-6]) | Any type an ecosystem or the owner defines ([VS-SVC-3]) |

- [VSA-PUB-DIDDOC-2] The `VsAgentAdminAPI` entry is located by its type. The agent MUST publish it for every `active` tenant, and MUST NOT publish it when the administration interface is closed ([VSA-ADM-CONV-9]). The entry does not say which ways of signing in are on: a client reads them in the descriptor ([VSA-ADM-DESC-1]).
- [VSA-PUB-DIDDOC-3] The agent MUST NOT list among the verification methods of a tenant a key it does not hold.

### [VSA-PUB-OPEN] Open paths

- [VSA-PUB-OPEN-1] The agent MUST state, in the installation object of [VSA-TEN-INST] and in its documentation for the standalone shape, the paths of a tenant that serve its DID Document, its DID log, its Linked Verifiable Presentations, its VTJSCs, its Type Metadata documents, its AnonCreds objects and its status lists. A tenant whose other paths are shut by software in front of the agent stays resolvable, and the credentials it issued stay verifiable, through these paths.
- [VSA-PUB-OPEN-2] The agent suspends no tenant on a decision of the software that manages tenants: it is told nothing of a suspension ([VSA-TEN-OPS-9]). It serves every `active` tenant in full until the tenant is closed, except as [VSA-OVR-TEN-4] states.

### [VSA-PUB-DIDCOMM] Trusted channel endpoint

- [VSA-PUB-DIDCOMM-1] The `serviceEndpoint` of the `DIDCommMessaging` entry of a tenant is an object with `uri` and `accept` ([VTB-DC-CHAN-1]). Its `uri` is an `https` URL on the host of the tenant, or a `wss` URL on it. The agent MUST accept a DIDComm v2 message as the body of a `POST` on the `https` endpoint, and as one WebSocket message on the `wss` endpoint.
- [VSA-PUB-DIDCOMM-2] The agent MUST deliver a message to the tenant whose endpoint received it, and to no other. A message encrypted for a DID the tenant does not hold is discarded.
- [VSA-PUB-DIDCOMM-3] The agent MUST implement the channel rules of the binding ([VTB-DC-CHAN-1] to [VTB-DC-CHAN-9]). A channel of another protocol is not a trusted channel ([VT-CHAN-2]), and this document states no rule for it.

### [VSA-PUB-INV] Invitations

- [VSA-PUB-INV-1] An invitation of a tenant is an Out-of-Band invitation of [DIDComm Messaging v2](https://identity.foundation/didcomm-messaging/spec/#out-of-band-messages) whose `from` is the identifier of the tenant and whose `id` is the id of the invitation. It carries the `goal` and the `goal_code` the application gave, `accept` `["didcomm/v2"]`, and no attachment. A peer that holds a channel with the tenant recognizes its identifier and accepts on that channel.
- [VSA-PUB-INV-2] The agent MUST serve each invitation, as its JSON object, at a short URL on the host of the tenant, for as long as a peer can accept the invitation, and MUST answer `404` after that.

### [VSA-PUB-VT] Verifiable Trust resources

- [VSA-PUB-VT-1] The agent MUST serve each Linked Verifiable Presentation of a tenant at the `serviceEndpoint` of its entry, as a JSON document per [VT-CRED-W3C-LINKED-VP].
- [VSA-PUB-VT-2] The agent MUST serve each VTJSC a tenant issues at the URL that is the `id` of the credential. The agent composes that URL on the host that the tenant has when it first issues a VTJSC for the credential schema. The URL stays the same afterwards ([VSA-PUB-VT-5]).
- [VSA-PUB-VT-3] For each VTJSC a tenant issues, the agent MUST serve the SD-JWT VC Type Metadata of its credential schema at `/vt/vct/<credentialSchemaId>`, on the host of the address of the VTJSC. The document carries three properties: `vct`, equal to its URL; `name`, set to the `title` of the JSON Schema, or to the schema identifier `vpr:verana:<vpr id>:cs:<id>` when the schema has no title; and `relatedJsonSchemaCredentialId`, the `id` of the VTJSC. It carries neither `schema` nor `schema_uri` ([VT-CRED-SDJWT-3]). The agent MUST keep the bytes of the document unchanged: the `vct#integrity` of each credential of the schema fixes them ([VT-CRED-SDJWT-4]).
- [VSA-PUB-VT-4] The agent MUST serve each status list a tenant created at `<CredentialStatusList base>/<listId>`, as a Status List Token in its JWT form, with the media type `application/statuslist+jwt` ([VT-SIG-8]). An `assertionMethod` key of the identifier of the tenant signs the token ([VSA-VTI-SIG-3], [VS-SVC-9], [TR-11]). It MUST publish a new token after each change of the list before it answers the call that made the change.
- [VSA-PUB-VT-5] **Addresses that stay.** The address of a VTJSC and the address of a Type Metadata document identify a credential schema in the credentials of every issuer of the ecosystem (`credentialSchema.id`, `vct`, [VT-CRED-SDJWT-1]). The agent MUST keep these addresses when the identifier of the tenant is rotated: a VTJSC that the agent issues again keeps its address ([VSA-VTI-VTJSC-1]). The agent MUST serve these addresses on their first host for as long as the tenant exists: during the transition window, after it, and after the discard of the identifier of that host ([VSA-TEN-OPS-15]). The tenant keeps that host for them (`schemaHosts[]`, [VSA-TEN-OPS-1]).

### [VSA-PUB-AC] AnonCreds registry resources

- [VSA-PUB-AC-1] A tenant is the AnonCreds registry of the objects it creates: the AnonCreds schema of each VTJSC it issues as an ecosystem ([VT-CRED-ANON]), its credential definitions, its revocation registry definitions, its status lists and its tails files. The agent MUST serve each object at the location its identifier resolves to, in the layout of the DID method of the tenant: the `did:web` AnonCreds method under an `AnonCredsRegistry` entry, or attested resources at `/resources/<resourceId>` for `did:webvh`.
- [VSA-PUB-AC-2] A tenant that issues AnonCreds credentials MUST build its credential definitions on the AnonCreds schema the Ecosystem DID of the schema publishes, and MUST NOT publish an AnonCreds schema of its own for a credential schema it does not control.
- [VSA-PUB-AC-3] The agent MUST serve every object for as long as the tenant exists and a credential that references the object can be presented.

### [VSA-PUB-OID] OpenID4VC endpoints

- [VSA-PUB-OID-1] While the OpenID4VC capability of a tenant is on, the agent MUST serve on the host of the tenant: the issuer metadata at `/.well-known/openid-credential-issuer` with `signed_metadata` signed by an `assertionMethod` key of the identifier, the authorization server metadata, the credential issuance endpoints under `/oid4vci/`, and the verifier endpoints under `/oid4vp/`. The `client_id` of the verifier is `decentralized_identifier:` followed by the identifier of the tenant ([VSA-VTI-OID-4]), and the `OID4VCI` and `OpenId4VpVerifier` entries of the DID Document carry the issuer URL and the request endpoint of the verifier ([VS-SVC-8]).
- [VSA-PUB-OID-2] A wallet follows the URLs the metadata and the offers carry. The agent MUST NOT require a wallet to build a path.
- [VSA-PUB-OID-3] **DPoP.** The token endpoint of a tenant requires a DPoP proof ([RFC 9449](https://www.rfc-editor.org/rfc/rfc9449)) while `dpopRequired` of its settings is `true` ([VSA-ADM-SET-9]). While the requirement holds, the agent MUST refuse a token request that carries no DPoP proof, with HTTP `400` and the error `invalid_dpop_proof`. While `dpopRequired` is `false`, the agent MUST accept such a request, and MUST issue an access token with the `token_type` `Bearer`, which the credential endpoint accepts with no proof. Whatever the setting, the agent MUST verify a DPoP proof that a token request carries, and MUST refuse the request when the proof is invalid. It MUST bind the access token to the key of a valid proof and return it with the `token_type` `DPoP`, and MUST refuse a bound token at the credential endpoint without a DPoP proof of the same key. The authorization server metadata lists the algorithms that the agent accepts in `dpop_signing_alg_values_supported`, whatever the setting. The agent MUST accept `ES256`.
- [VSA-PUB-OID-4] **Attestations.** The settings of a tenant hold the X.509 root certificates that the tenant trusts for wallet attestations and for key attestations ([VSA-ADM-SET-9]), as OpenID4VCI 1.0 defines the two ([VSA-VTI-OID-1]). While `walletAttestationCertificates` holds a certificate, the agent MUST require a wallet attestation at the token endpoint, and MUST refuse a token request without one. While `keyAttestationCertificates` holds a certificate, the issuer metadata lists the `attestation` proof type, and the credential endpoint accepts a key attestation. While that list is empty, the agent neither lists nor accepts the `attestation` proof type. The agent MUST accept an attestation only when the certificate chain of its `x5c` header ends at a root of the list for its kind, and its signature verifies with the first certificate of that chain.

### [VSA-PUB-OBS] Onboarding offer

- [VSA-PUB-OBS-1] For each validator accreditation entry a tenant publishes an offer for, the agent MUST serve the offer descriptor at the URL of the `EcosystemOnboardingService` entry whose fragment is `#obs-<validatorAccreditationId>`, without authentication, as JSON.
- [VSA-PUB-OBS-2] The descriptor carries: `apiVersion` (`5.<minor>`), `chainId`, `validatorAccreditationId`, `schemaId`, OPTIONAL `branding` (`name`, `logoUri`), and `roles[]`, with one item per role onboarded. An item carries: `role` (`ISSUER`, `VERIFIER`, `ISSUER_GRANTOR`, `VERIFIER_GRANTOR` or `HOLDER`), `fees` (`validation`, `issuance`, `verification`), `validityPeriod`, `prerequisites[]` (each with `label`, `url`), `requested[]` (each with `label`, `description`, `required`), `steps[]` (ordered, each with `label`, `onValidatorSite`), and `instructions` (text or Markdown).
- [VSA-PUB-OBS-3] The offer is set through the administration interface ([VSA-ADM-SET-5]). The agent MUST send `Cache-Control: max-age=60` with it.

## [VSA-CHAN] Trusted Channel

*How a tenant talks to its peers. The binding states the protocol; this section states what the agent decides around it.*

- [VSA-CHAN-1] A tenant MUST implement the binding in full, in both roles of every exchange, for the containers of [VSA-VTI-CONT]. A rule of the binding is a requirement of this document.
- [VSA-CHAN-2] A tenant MUST open a channel with a peer by DID resolution of the identifier of the peer, and MUST accept a channel a peer opens on its `DIDCommMessaging` endpoint. The agent MUST verify every peer as [VT-PROTO-VERIF] states before it serves it, and MUST record the result of the verification in the flow it concerns.
- [VSA-CHAN-3] A tenant MUST keep one channel per peer and MUST reuse it for every exchange with that peer while it is established. A channel is `ESTABLISHED`, `NOT_CONNECTED` or `TERMINATED`, and the agent reports this state in every flow of the peer.
- [VSA-CHAN-4] **Rotation.** After a rotation to an identifier that the tenant holds ([VSA-LIFE-ROT-3]), the agent MUST open a channel from the identifier of the tenant for each new exchange ([VTB-DC-CHAN-5]). It MUST resume every open exchange over such a channel ([VT-PROTO-7], [VTB-DC-RES-1] to [VTB-DC-RES-4]), and MUST report the flow as `BLOCKED` with the reason `IDENTIFIER` until the resumption succeeds. The first message that the agent sends to a peer from the identifier carries the `from_prior` header, which names the former identifier ([VTB-DC-CHAN-5]). Until the end of the transition window, the agent MUST accept on a channel of the former identifier the completion of an exchange begun before the rotation and the notifications of [VT-PROTO-NOTIF], and no other message ([VT-CHAN-5]). The agent opens the channels of a tenant from its identifier only: on the trusted channel endpoint of a next identifier, it MUST answer each message with the error of the binding ([VT-PROTO-8], [VSA-CHAN-5]). The agent MUST apply [VT-CHAN-5] and [VT-PROTO-8] to a peer whose identifier is rotated.
- [VSA-CHAN-5] The agent MUST answer a message it cannot process with the error message of the binding ([VTB-DC-ERR-1] to [VTB-DC-ERR-5]) and MUST record the error in the timeline of the flow. A message that names no flow and starts none is discarded and counted ([VSA-OBS-2]).
- [VSA-CHAN-6] The agent MUST bind each flow to the channel and the thread the binding defines for it ([VTB-DC-THREAD-1] to [VTB-DC-THREAD-6]), and MUST hold the `exchange_id` of each credential exchanged in the flow.
- [VSA-CHAN-7] A peer accepts an invitation ([VSA-PUB-INV-1]) with an authenticated message whose parent thread (`pthid`) is the `id` of the invitation, on a new channel or on the channel it holds with the tenant. The agent MUST record the acceptance ([VSA-APP-INV-1]), MUST answer a `ping` of `https://didcomm.org/trust-ping/2.0` with `ping-response`, and MUST process a message of another type as its protocol states. It MUST accept a single-use invitation once, and a deleted invitation never. A message whose sender is not authenticated accepts no invitation.

## [VSA-ADM] Administration Interface

*The interface through which the people and the systems of the owning Corporation manage a tenant. Each tenant has an address on its own host, and a sign-in at an address opens that tenant only. A hosting provider does not reach it.*

### [VSA-ADM-CONV] Conventions

- [VSA-ADM-CONV-1] The interface follows the conventions of the hosting provider interface, with the agent in the role of the provider and this document in the role of that specification: base and versions ([VSP-API-1]), transport and bodies ([VSP-API-2]), bearer tokens and no cookie ([VSP-API-3]), fields ([VSP-API-4]), identifiers and numbers ([VSP-API-5]), dates ([VSP-API-6]), text for people ([VSP-API-7]), lists ([VSP-API-8]), cross-origin calls ([VSP-API-9]), limits ([VSP-API-10]).
- [VSA-ADM-CONV-2] `{base}` is the `serviceEndpoint` of the `VsAgentAdminAPI` entry of a tenant: the origin of the tenant followed by `ADMIN_BASE_PATH`, without a trailing slash. Every path of this section starts with `{base}/v5`. The address of the tenant is `{base}`.
- [VSA-ADM-CONV-3] The body limit of [VSP-API-2] applies to every call except the upload of a document, whose limit is `DOCUMENT_MAX_SIZE`.
- [VSA-ADM-CONV-4] An error is a problem details object in the form of [VSP-ERR-1], with `type` `urn:verana:vsa:error:` followed by a code of this table. The list is closed for a version of this interface. A client treats a type it does not know by its status ([VSP-ERR-3]).

| Code | Status | When |
|---|---|---|
| `invalid-request` | `400` | A body that is not JSON, an unknown parameter, a parameter with a wrong form, a cursor that is not recognized |
| `unauthenticated` | `401` | No token, or a token the agent does not accept |
| `signature-invalid` | `401` | At sign-in: the signature does not verify, or the nonce is unknown, used or expired |
| `not-admitted` | `403` | The account is neither a member nor a usable delegate of the Corporation ([VSA-ADM-AUTH-4]), or ceased to be during the session; or the identity-provider token names a person the settings do not accept |
| `not-allowed` | `403` | The caller is admitted and may not perform this operation on this object; `reason` says why ([VSA-ADM-TASK-5], [VSA-ADM-SET-1]) |
| `sign-in-off` | `403` | The way of signing in is switched off for this caller ([VSA-ADM-AUTH-9], [VSA-ADM-OIDC-2]) |
| `not-found` | `404` | No such path, or no such object among the tenants the caller reaches |
| `state-conflict` | `409` | The flow, the task or the setting is not in a state that accepts the operation; `state` carries its state |
| `version-conflict` | `409` | The `version` sent is not the current version of the task |
| `too-large` | `413` | A body over the limit |
| `invalid-content` | `422` | A well-formed body whose content is refused; `violations` lists each failure with `path` and `message` |
| `unsupported-media-type` | `415` | A document whose media type is not accepted |
| `rate-limited` | `429` | A limit of [VSP-API-10]; `Retry-After` is set |
| `internal` | `500` | A failure of the agent |
| `unavailable` | `503` | The agent cannot answer now, for instance because it cannot reach an indexer; `Retry-After` is set when it knows |

- [VSA-ADM-CONV-5] Every object this section defines has a JSON Schema in `schemas/admin.schema.json`. The schema is normative for the shape of an object once it is published with this document. Until then, the tables of this section are. An object the agent returns MAY carry fields the schema does not define, which a client ignores. An object a client sends MUST NOT. A schema lists the values of its release: an answer validates against the schema of the `apiVersion` that the descriptor states ([VSA-ADM-CONV-7]).
- [VSA-ADM-CONV-6] Each call has the name this section gives it in bold. The OpenAPI document `openapi.json` is built from the schemas, lists each call under its name, and adds no rule.
- [VSA-ADM-CONV-7] The methods of [VSA-ADM-DESC], [VSA-ADM-AUTH], [VSA-ADM-FLOW], [VSA-ADM-TASK] and [VSA-ADM-DOC] are stable for the generation: a later release of the generation adds fields, parameters, values and types to them, and removes or changes none. The other methods MAY change in a minor release, and the descriptor states the `apiVersion` they belong to.
- [VSA-ADM-CONV-8] **The tenant of an address.** The agent MUST find the tenant of a call from the host of the request ([VSA-PUB-HOST-1]). An address serves that tenant and no other. `vsId` names that tenant, in a path and in an object. The agent MUST answer `not-found` for another `vsId`. A system that manages several tenants signs in one time at the address of each tenant.
- [VSA-ADM-CONV-9] **A closed installation.** With `ADMIN_INTERFACE` `closed`, the agent serves no administration interface. It MUST answer every path of this section with `404`, and MUST publish no `VsAgentAdminAPI` entry. The application interface then carries the settings of the tenant ([VSA-APP-CONV-4]).
- [VSA-ADM-CONV-10] **A write sent again.** A caller can send a write again without harm. A `PUT` and a `DELETE` have the same effect each time. A call that starts a flow takes a `reference` ([VSA-ADM-FLOW-16]). The statement of each other `POST` gives the answer to a repeat: the agent MUST create no second object, and MUST answer with the object as it is ([VSA-ADM-DOC-2], [VSA-ADM-FLOW-14], [VSA-ADM-ISSUED-3], [VSA-ADM-SET-6]). **createApplicationKey** is the exception: each call creates a key, and a tenant holds at most two ([VSA-ADM-SET-8]). A repeat of an action on a closed task answers `state-conflict`: the caller then reads the flow ([VSA-ADM-TASK-7]).

### [VSA-ADM-SCOPE] Callers and what they reach

- [VSA-ADM-SCOPE-1] A call carries one of two credentials in `Authorization: Bearer`: a session token ([VSA-ADM-AUTH]) or an identity-provider token ([VSA-ADM-OIDC]). The agent MUST tell them apart by its own record of the tokens it issued, and MUST treat a value it did not issue as an identity-provider token.
- [VSA-ADM-SCOPE-2] A session reaches the tenant of its address ([VSA-ADM-CONV-8]). The agent MUST accept a nonce and a session token at the address where it issued them, and MUST refuse them at another address with `unauthenticated`. An identity-provider token reaches the tenant of the address of the call, when the sign-in settings of that tenant name the issuer and the audience of the token. Every list of this section covers the tenant that the caller reaches, and every object names that tenant by `vsId`.
- [VSA-ADM-SCOPE-3] Three kinds of caller are distinguished in this section: **A**, an account admitted for the Corporation; **G**, an account of kind A that is a member of the group, or a delegate whose authorization lists `RegisterVerifiableService`; **P**, a person with an identity-provider token. A call that names no kind is open to A and P. On the application interface, the application of a tenant is a caller of kind A ([VSA-APP-CONV-5]).
- [VSA-ADM-SCOPE-4] A caller of kind P MUST NOT reach a call that this section gives to kind A or to kind G, a task bound to a message type ([VSA-ADM-TASK-5]), nor the acts of callers of kind A and G beyond their kind and date. The agent refuses such a call with `not-allowed`.
- [VSA-ADM-SCOPE-5] Every write of this section is an act. The agent MUST record, for each act, its date, its target, its action and its author: the account of the session, or the subject claim of the identity-provider token ([VSA-ADM-OIDC-3]).

### [VSA-ADM-DESC] Descriptor

- [VSA-ADM-DESC-1] **getDescriptor.** `GET {base}/v5/descriptor`, public. The answer is the descriptor of the address:

| Field | Content |
|---|---|
| `apiVersion` | `5.<minor>`; `5.0` for this document |
| `chainId` | `VPR_CHAIN_ID` |
| `vprId` | The identifier of the registry ([VSA-CFG-ENV-3]) |
| `audience` | `{base}` |
| `services[]` | One item, for the tenant of the address ([VSA-ADM-CONV-8]): `vsId`, `vid`, `formerVids[]` (identifiers within their transition window), `corporationId`, `signIn` (`wallet`: boolean; `identityProvider`: `null` or `{ issuer, audience }`) |
| `flowTypes[]` | The values of `type` of [VSA-ADM-FLOW-1] the tenants support |
| `startable[]` | The flows a caller starts here: among `ISSUANCE_HOLDER`, `ISSUANCE_ISSUER`, `PRESENTATION_VERIFIER` |
| `taskKinds[]` | The values of `kind` of [VSA-ADM-TASK-2] the agent emits |
| `documents` | `maxSize` (bytes), `mediaTypes[]` |
| `limits` | `requestsPerMinute`, per token |
| `eventStream` | Boolean: whether [VSA-ADM-REC-4] is served |
| `containers[]` | The containers of [VSA-VTI-CONT] the installation supports |

- [VSA-ADM-DESC-2] The agent MUST answer the descriptor with `Cache-Control: max-age=60`, and MUST allow cross-origin reads of it from any origin.

### [VSA-ADM-AUTH] Wallet login

- [VSA-ADM-AUTH-1] The exchange is that of [VSP-AUTH-1], [VSP-AUTH-4] to [VSP-AUTH-7], with the agent as the provider and the string `vs-agent-auth:<audience>:<corporationId>:<nonce>` as the signed string. The agent builds the string itself from its own `audience`.
- [VSA-ADM-AUTH-2] **createChallenge.** `POST {base}/v5/auth/challenge`, public. Body: `account`, `corporationId`. Answer `200`: `nonce`, `expiresAt`, `audience`. The agent MUST answer `not-found` when `corporationId` is not the Corporation of the tenant of the address.
- [VSA-ADM-AUTH-3] **createToken.** `POST {base}/v5/auth/token`, public. Body: `account`, `pubKey`, `signature`, `nonce`. `pubKey` and `signature` are strings, in the form that [VSP-AUTH-5] states. Answer `200`: `token`, `expiresAt`, `access`. Errors: `signature-invalid`, `not-admitted`, `sign-in-off`, `unavailable`.
- [VSA-ADM-AUTH-4] The agent admits an account that is, for the Corporation named, a member of its group, or a delegate whose authorization is not expired and whose acceptance of the governance framework of the Corporation is current or within its grace period. It MUST read this from an indexer ([IDX-GR-QRY-2], [IDX-DE-QRY-1]) at sign-in and again at least every 60 seconds during the life of a token, and MUST end a token whose account is no longer admitted. When no indexer answers, the agent admits nobody and answers `unavailable`.
- [VSA-ADM-AUTH-5] `access` carries the fields that [VSP-AUTH-8] gives it: `account`, `corporationId`, `member` (boolean), `delegate` (boolean), `msgTypes[]`. The agent adds four fields. `delegation` is `null`, or `{ expiresAt, acceptanceStatus }` for a delegate, with `acceptanceStatus` `CURRENT` or `GRACE` ([VSA-ADM-AUTH-4]). `vsIds[]` holds the tenant that the session reaches. `configure` (boolean) is true for a caller of kind G. `scope` is `FULL` or `SIGN_IN` ([VSA-ADM-AUTH-9]).
- [VSA-ADM-AUTH-6] A token lives at most 12 hours. 1 hour is RECOMMENDED. There is no renewal. The agent MUST NOT write a token in its logs.
- [VSA-ADM-AUTH-7] **getSession.** `GET {base}/v5/auth/session`, kind A. Answer `200`: `expiresAt`, and `access` as it is now. **deleteSession.** `DELETE {base}/v5/auth/session`, kind A. Answer `204`; the token is ended.
- [VSA-ADM-AUTH-8] The agent MUST accept the calls of this section, and every call that carries a session token, from any origin ([VSP-API-9]).
- [VSA-ADM-AUTH-9] **Wallet login switched off.** While `wallet` of the sign-in settings of a tenant is `false` ([VSA-ADM-SET-2]), the wallet login is closed for the work of the tenant: its flows, its tasks, its credentials and its records. An account of kind G still signs in. Its session has the `scope` `SIGN_IN`, and reaches **getSession**, **deleteSession**, **getSignInSettings** and **setSignInSettings** only. The agent MUST refuse with `sign-in-off` each other call of such a session, and the sign-in of an account that is not of kind G. Within 60 seconds of the change, a session that was open takes the `scope` `SIGN_IN` when its account is of kind G, and ends otherwise.

### [VSA-ADM-OIDC] OpenID Connect sign-in

- [VSA-ADM-OIDC-1] A tenant whose sign-in settings name an identity provider accepts, as the bearer of a call, an access token of that provider that is a signed JWT. The agent MUST verify the token on every call: its signature against the keys published at the `jwks_uri` of the discovery document of the `issuer`, its `iss`, its `aud` against the configured audience, its `exp`, and each `requiredClaims` entry of the settings against the claims of the token.
- [VSA-ADM-OIDC-2] The agent MUST refuse with `unauthenticated` a token that fails a check. It MUST refuse with `not-admitted` a token that passes the checks of the issuer and whose claims do not match `requiredClaims`. It MUST refuse with `sign-in-off` a value that it did not issue while the sign-in settings of the tenant name no identity provider.
- [VSA-ADM-OIDC-3] The claim named by `subjectClaim` in the settings identifies the person in the acts and in `canAct`. Default `sub`.
- [VSA-ADM-OIDC-4] The agent MUST accept a cross-origin call that carries an identity-provider token only from an origin listed in `allowedOrigins` of the settings. A preflight request carries no token: the agent MUST answer it for every origin, and MUST refuse the call itself with `not-allowed` when its origin is not allowed for its token.
- [VSA-ADM-OIDC-5] A person has no session at the agent. `getSession` and `deleteSession` answer `not-found` to an identity-provider token.

### [VSA-ADM-FLOW] Flows

- [VSA-ADM-FLOW-1] **Model.** A flow has the fields of this table. The agent MUST report every flow it runs, whichever interface started it.

| Field | Content |
|---|---|
| `flowId`, `vsId` | Opaque id of the flow; the tenant |
| `type`, `role` | `ONBOARDING` (`APPLICANT`, `VALIDATOR`), `ISSUANCE` (`HOLDER`, `ISSUER`), `PRESENTATION` (`HOLDER`, `VERIFIER`) |
| `peer` | `{ did }` for a service; `{ kind: "USER_AGENT", credential }` for a user agent, with the summary of its User Agent credential; `{ kind: "WALLET" }` for a wallet of OpenID4VC; `null` before the peer is known |
| `schemaId`, `schemaIds[]` | The credential schema; for a presentation, the schemas requested |
| `accreditationId`, `validatorAccreditationId` | For an onboarding: the entry of the applicant and the entry of the validator |
| `exchangeIds[]` | The `exchange_id` of each credential exchanged |
| `replaces` | For a re-issuance: the `exchange_id` replaced, else `null` |
| `parentFlowId` | The flow this one runs inside, else `null` |
| `reference` | The reference the caller gave at the start, else `null` |
| `status` | `RUNNING`, `WAITING_PEER`, `WAITING_CHAIN`, `WAITING_INPUT`, `BLOCKED`; final: `COMPLETED`, `REFUSED`, `DECLINED`, `WITHDRAWN`, `FAILED` |
| `steps[]`, `step` | Ordered steps for the role, one item per key ([VSA-ADM-FLOW-3]), each `{ key, state, startedAt, endedAt }` with `state` in `DONE`, `CURRENT`, `UPCOMING`, `SKIPPED`, `FAILED`; the key of the current one |
| `channel`, `channelId` | `ESTABLISHED`, `NOT_CONNECTED`, `TERMINATED`; the channel of the flow ([VSA-APP-CHAN-1]), or `null` when it has none |
| `link` | For a flow started without a peer ([VSA-APP-FLOW-1]): `{ kind, invitationId, url, expiresAt }`, with `kind` in `INVITATION`, `OPENID4VCI`, `OPENID4VP`; else `null` |
| `tasks[]` | The open tasks of the flow ([VSA-ADM-TASK-1]) |
| `block` | When `BLOCKED`: `{ reason, detail, retries, nextRetryAt, data }` ([VSA-ADM-BLOCK]); else `null` |
| `timeline[]` | Messages and transactions, oldest first: `{ at, kind: "MESSAGE" \| "TRANSACTION", direction: "IN" \| "OUT", name, summary, txHash, outcome, actor }`. `outcome` is `SUCCESS`, `FAILED`, or `null` while it is not known |
| `data` | What was exchanged, as the role may see it: `claims`, `documents[]`, `presentations[]` (the presentations given as proofs, each `{ schemaId, issuer, claims }`), `offer`, `outcome[]` ([VSA-ADM-FLOW-15]), `summaryDocumentId` |
| `startedAt`, `lastEventAt`, `expiresAt` | Dates; `expiresAt` when the current step has a deadline |
| `version` | Changes at every change of the flow. An event carries it ([VSA-ADM-REC-2]) |

- [VSA-ADM-FLOW-2] **Status.** `RUNNING` while the agent itself works; `WAITING_PEER` while the next step is the peer's; `WAITING_CHAIN` while the agent waits for a transaction of its own, of the peer or of the Corporation to execute; `WAITING_INPUT` while a task is open; `BLOCKED` as [VSA-ADM-BLOCK] states. `COMPLETED`: the last step is done. `REFUSED`: the validator or the issuer refused. `DECLINED`: the holder declined an offer or let it expire ([VSA-VTI-ISS-4]), or a presentation request was answered for none of its schemas. `WITHDRAWN`: the applicant withdrew its request, or the party that started an issuance or a presentation abandoned it. `FAILED`: a protocol error, a peer that failed verification, or an exchange the agent could not resume. A presentation flow in which at least one credential was presented, and for a verifier passed the verification, ends `COMPLETED`. A flow of role `VERIFIER` in which no credential passed the verification and at least one failed it ends `FAILED` ([VSA-ADM-FLOW-15]). A final status stays, with one exception: an onboarding flow that ended `REFUSED` or `WITHDRAWN` becomes `COMPLETED` when the registry shows the entry validated ([VT-PROTO-OP-3]).
- [VSA-ADM-FLOW-3] **Steps.** The steps of each type and role, in order. A step marked *input* opens a task when the agent cannot decide by itself. `steps[]` has one item per key. A step that repeats is one item: it is `CURRENT` during each of its rounds, its `startedAt` is that of its first round, and its `endedAt` is that of its last round. The timeline shows each round.

| Type, role | Keys, in order |
|---|---|
| `ONBOARDING`, `APPLICANT` | `op.started` (the entry exists on the registry), `op.request` (*input* `ONBOARDING_REQUEST`), `op.validating`, `op.information` (*input* `ONBOARDING_INFORMATION`, repeats), `op.result`, `op.offer` (HOLDER entry only: the issuance flow that follows) |
| `ONBOARDING`, `VALIDATOR` | `op.received`, `op.review` (*input* `ONBOARDING_REVIEW`, repeats), `op.information` (repeats), `op.validation` (*input* `ONBOARDING_SIGN_VALIDATION` when the VS account cannot sign), `op.result` |
| `ISSUANCE`, `HOLDER` | `iss.request` (when the holder starts), `iss.information` (*input* `ISSUANCE_INFORMATION`, repeats), `iss.offer` (*input* `ISSUANCE_OFFER` unless the policy accepts), `iss.recorded`, `iss.received`, `iss.published` (`PUBLIC` schemas) |
| `ISSUANCE`, `ISSUER` | `iss.received`, `iss.review` (*input* `ISSUANCE_REVIEW`, repeats; skipped when the offer was given at the start or the policy decides), `iss.offered`, `iss.recording`, `iss.delivered` |
| `PRESENTATION`, `HOLDER` | `pres.received`, `pres.approval` (*input* `PRESENTATION_APPROVAL`; skipped for schemas declared on request), `pres.answered`, `pres.recorded`, `pres.presented` |
| `PRESENTATION`, `VERIFIER` | `pres.requested`, `pres.answer`, `pres.recording`, `pres.received` |

- [VSA-ADM-FLOW-4] **listFlows.** `GET {base}/v5/flows`. Query: `vsId`, `type`, `role`, `status` (repeatable), `attention` (boolean: `WAITING_INPUT` or `BLOCKED`), `schemaId`, `peer`, `accreditationId`, `exchangeId`, `reference`, `includeFinal` (boolean, default false), `limit`, `cursor`. Order: `lastEventAt` descending. The items carry the flow without `timeline`, `data` and `tasks[].data`.
- [VSA-ADM-FLOW-5] **countFlows.** `GET {base}/v5/flows/count`, the same filters without `limit` and `cursor`. Answer: `{ total, byStatus: { <status>: n } }`.
- [VSA-ADM-FLOW-6] **getFlow.** `GET {base}/v5/flows/{flowId}`. Answer: the flow in full.
- [VSA-ADM-FLOW-7] **requestCredential.** `POST {base}/v5/flows/issuances/requests`. Body: `vsId`, `issuer` (a DID), `schemaId`, OPTIONAL `claims`, `documentIds[]`, `credentialIds[]`, `replaces`, `reference`. `documentIds[]` names documents uploaded for the tenant before the call ([VSA-ADM-DOC-2]). `credentialIds[]` names credentials that the tenant holds: the agent attaches a presentation of each one as a proof ([VTB-DC-MSG-4]). `replaces` is the `exchangeId` of a credential that the tenant holds: the tenant asks its re-issuance ([VT-PROTO-NOTIF-3]). Answer `201`: the flow, of type `ISSUANCE` and role `HOLDER`. The agent verifies the issuer ([VT-PROTO-VERIF]) before it sends the request. It refuses with `invalid-content` a credential that the tenant does not hold, and a credential of a `PUBLIC` schema, which the issuer reads in the DID Document of the tenant ([VT-DECL-MODE-1]).
- [VSA-ADM-FLOW-8] **offerCredential.** `POST {base}/v5/flows/issuances/offers`. Body: `vsId`, `peer` (a DID), `schemaId`, OPTIONAL `reference`, OPTIONAL `offer`: `{ claims, validUntil, comment, summaryDocumentId, replaces }` as [VSA-ADM-TASK-6] defines for the action `offer`. Answer `201`: the flow, of type `ISSUANCE` and role `ISSUER`. With `offer`, the agent validates the claims ([VSA-ADM-TASK-3]) and sends the offer; without it, the flow opens at `iss.review` with an `ISSUANCE_REVIEW` task. When `peer` is the identifier of the tenant, the tenant issues the credential to itself ([VSA-VTI-ISS-6]).
- [VSA-ADM-FLOW-9] **requestPresentation.** `POST {base}/v5/flows/presentations/requests`. Body: `vsId`, `peer` (a DID), `requests[]` (`{ schemaId, anchored, claims[], max }`), OPTIONAL `purpose`, `reference`. `claims[]` is OPTIONAL: the names of the claims of the schema that the holder discloses. Without it, the agent requests every claim of the schema. A credential of the W3C container is presented whole, and `claims[]` has no effect on it ([VT-PRES-VS-7]). `max` is OPTIONAL, default `1`: how many credentials of a schema declared on request the agent asks for ([VSA-ADM-FLOW-15]). Answer `201`: the flow, of type `PRESENTATION` and role `VERIFIER`. The agent MUST refuse with `invalid-content`: a claim that the JSON Schema of the schema does not define, or a claim named twice; a schema declared `PUBLIC`; a mix of schemas declared on request with schemas declared on approval or for persons ([VT-PRES-VS-3]); `anchored` false for a schema whose presentation validity period is greater than 0 ([VT-PRES-VS-9]); `anchored` true for a User Agent schema. The request stays open for `requestValidity` of the policy of the tenant ([VSA-ADM-SET-4]).
- [VSA-ADM-FLOW-10] **retryFlow.** `POST {base}/v5/flows/{flowId}/retry`. Answer `200`: the flow. The agent tries the blocked step again at once. `state-conflict` when the flow is not `BLOCKED`.
- [VSA-ADM-FLOW-11] **reportTransaction.** `POST {base}/v5/flows/{flowId}/transactions`, kind A. Body: `txHash`. Answer `202`: the flow. The agent MUST confirm the transaction and its effect through an indexer ([IDX-INDEXER-QRY-9]) before it acts on it, and MUST ignore a report it cannot confirm. A transaction that executes a proposal of a group is confirmed only when its `proposal_executions` reports the success of that proposal.
- [VSA-ADM-FLOW-12] An onboarding flow is opened by the agent, in the role `APPLICANT` when the registry shows a pending entry of the identifier of a tenant, and in the role `VALIDATOR` when it shows a pending entry under an accreditation of a tenant and the request of the applicant arrives ([VT-PROTO-OP-1]). When the pending entry of a tenant is under an accreditation of the same tenant, the agent opens one flow, as [VSA-VTI-OP-5] states. No call starts one.
- [VSA-ADM-FLOW-13] A flow with a user agent is opened by the application interface ([VSA-APP]) or by the user agent. No call of this section starts one.
- [VSA-ADM-FLOW-14] **abandonFlow.** `POST {base}/v5/flows/{flowId}/abandon`. Answer `200`: the flow, `WITHDRAWN`. Accepted for an issuance or a presentation that a call of this section started and that is not final. The agent ends each open thread of Issue Credential 2.0 or of Present Proof 2.0 of the flow with the problem report of that protocol ([VTB-DC-ERR-4]). It sends no other message to the peer: the Verifiable Trust Protocol has no message for this event. The agent answers the `link` of the flow with `404`. A repeat for a flow that is `WITHDRAWN` answers `200` with the flow. `state-conflict` for another flow.
- [VSA-ADM-FLOW-15] **Outcome of a presentation.** `data.outcome[]` of a flow of role `VERIFIER` has one item per credential that the holder answered: `{ schemaId, exchangeId, result, disclosed }`. `result` is `PRESENTED` when the presentation passed every check of the verification ([VSA-VTI-PRES-1], [VSA-ADM-PRES-4]), `INVALID` when it failed a check, or `NO_LONGER_AVAILABLE` when the holder reports that the credential ceased to be presentable ([VT-PROTO-4]). The agent MUST NOT report `PRESENTED` for a presentation that failed a check, and gives no `disclosed` for it. It has one item `{ schemaId, result: "NO_ANSWER" }` per schema that got no answer. For a schema declared on request, the agent sends `next` while the last answer carries `more` and fewer than `max` credentials are answered ([VT-PRES-VS-6]).
- [VSA-ADM-FLOW-16] **A start sent again.** A caller can send **requestCredential**, **offerCredential** and **requestPresentation** again without harm when it gives a `reference`. A `reference` names at most one flow of a tenant. When a call carries a `reference` that a flow of the tenant holds, the agent MUST start no flow. It answers `200` with that flow as it is, when the call and its body are those that started the flow. It answers `invalid-content`, with a violation on `reference`, when they differ. A call without a `reference` always starts a flow.
- [VSA-ADM-FLOW-17] **completeInformationStep.** `POST {base}/v5/flows/{flowId}/information-step`. Answer `200`: the flow. The caller states that the peer completed the out-of-band step of the `url` of the last information request of the flow ([VSA-ADM-TASK-6]). Accepted for an onboarding flow of the role `VALIDATOR` and for an issuance flow of the role `ISSUER` whose last information request carries a `url` and has no answer. The call is open to a caller that may act on the task that it opens again ([VSA-ADM-TASK-5]); the agent answers `not-allowed` to another caller. The agent opens the review task again ([VSA-ADM-TASK-7]). A repeat, while that task is open, answers `200` with the flow. `state-conflict` for another flow.

### [VSA-ADM-TASK] Tasks

- [VSA-ADM-TASK-1] **Model.** A task has: `taskId`, `flowId`, `vsId`, `kind`, `openedAt`, `deadline` (or `null`), `data` (what a person needs to decide, as [VSA-ADM-TASK-2] states), `actions[]` (the keys of [VSA-ADM-TASK-6] the task accepts now), `canAct` (boolean), `reason` (`null`, or why `canAct` is false: `MESSAGE_TYPE` when the authorization of the delegate does not list the message type of the task, `PERSON` when the task is bound to a message type and the caller is of kind P), `version` (changes at each change of `data` or of `actions[]`).
- [VSA-ADM-TASK-2] **Kinds.** The agent emits the kinds of this table and no other. `data` carries what the row names.

| Kind | Role | `data` |
|---|---|---|
| `ONBOARDING_REQUEST` | applicant | The entry (`role`, `schemaId`, `validatorDid`, `escrow`), the offer of the validator when it publishes one |
| `ONBOARDING_INFORMATION` | applicant | `text` of the request; `schemaIds[]` requested with, per schema, the state of the presentation that answers it (`PRESENTED`, `AWAITING_APPROVAL` with its `flowId`, `PUBLIC`, `NONE`); `url`, `urlExpiresAt` (`url` is `null` from `urlExpiresAt` on, [VSA-VPR-READ-5]); what was already sent |
| `ONBOARDING_REVIEW` | validator | The applicant (`did`), the entry (`role`, `schemaId`, requested fees, escrowed amounts, date), the claims and documents received by round, the presentations obtained; for a renewal, the terms of the current entry |
| `ONBOARDING_SIGN_VALIDATION` | validator | The decision taken (`validate` data), and `reason` why a person signs: `NO_VS_ACCOUNT` or `NOT_AUTHORIZED` |
| `ISSUANCE_INFORMATION` | holder | As `ONBOARDING_INFORMATION`, for an issuance |
| `ISSUANCE_OFFER` | holder | `issuer`, `schemaId`, `claims`, `recorded` (boolean), `comment`, `replaces`, `summaryDocumentId` |
| `ISSUANCE_REVIEW` | issuer | `holder`, `schemaId`, the claims, the documents and the presentations submitted, `replaces` when the holder asks a re-issuance, `holderEntry` (the HOLDER entry when the schema requires one, else `null`), `fees` the Corporation will pay |
| `PRESENTATION_APPROVAL` | holder | `verifier`, `basis[]` per schema (`ACCREDITATION`, `CREDENTIAL`, `OPEN`), `purpose`, per schema `recorded`, `anchored` and `credentials[]` presentable (`credentialId`, `issuer`, `receivedAt`, `validUntil`, `claims`) |

- [VSA-ADM-TASK-3] **Claims.** Wherever an action carries `claims`, the agent MUST validate them against the JSON Schema of the credential schema, with the `id` of the subject set by the agent, and MUST refuse a failure with `invalid-content` and one violation per failing path. The `id` of the subject is the identifier of the holder. For a W3C credential of a `PERSON` schema, it is the `did:key` that the holder gives in its credential request ([VTB-DC-ISS-W3C-2]). The validation is that of [TR-3], so that the agent decides as a resolver does: JSON Schema 2020-12, nothing fetched, `format` not checked, and regular expressions within the limit of that rule. The agent MUST refuse every claim under a JSON Schema that validates no credential by [TR-3].
- [VSA-ADM-TASK-4] **listTasks.** `GET {base}/v5/tasks`. Query: `vsId`, `kind`, `limit`, `cursor`. Order: `openedAt` ascending. The items carry the task without `data`. **countTasks.** `GET {base}/v5/tasks/count`, query `vsId`. Answer: `{ total, actionable }`, the second counted for the caller. **getTask.** `GET {base}/v5/tasks/{taskId}`.
- [VSA-ADM-TASK-5] **Who may act.** A member of the group acts on every task. A delegate acts on a task bound to a message type when its authorization lists it, and on every task bound to none. A person with an identity-provider token acts on every task bound to none. The bindings: `ONBOARDING_REQUEST` and `ONBOARDING_INFORMATION` to `StartOnboarding`, `RenewOnboarding` for a renewal; `ONBOARDING_REVIEW` and `ONBOARDING_SIGN_VALIDATION` to `ValidateOnboarding`; the other kinds to none. `canAct` and `reason` state the result for the caller.
- [VSA-ADM-TASK-6] **submitTask.** `POST {base}/v5/tasks/{taskId}/actions`. Body: `action`, `version`, `data`. Answer `200`: the flow. Errors: `version-conflict`, `not-allowed`, `state-conflict` when the task is closed, `invalid-content`.

| Kind | `action` | `data` |
|---|---|---|
| `ONBOARDING_REQUEST` | `send` | `claims`, `documentIds[]`, `credentialIds[]` (held credentials presented as proofs, as in [VSA-ADM-FLOW-7]) |
| `ONBOARDING_INFORMATION`, `ISSUANCE_INFORMATION` | `send` | `claims`, `documentIds[]`, `credentialIds[]` |
| | `withdraw` (onboarding), `abandon` (issuance) | none. With `withdraw`, the caller states that the Corporation withdraws the request on the registry ([MOD-AC-MSG-6]): the flow is `WAITING_CHAIN` until the registry shows the withdrawal ([VSA-VTI-OP-4]) |
| `ONBOARDING_REVIEW` | `request-information` | `text`; OPTIONAL `schemaIds[]`, `url` (`https`), `urlExpiresAt`, sent as `url` and `expires` of the request ([VT-PROTO-OP-2]) |
| | `validate` | `validationFees`, `issuanceFees`, `verificationFees`, `issuanceFeeDiscount`, `verificationFeeDiscount`; OPTIONAL `effectiveUntil`, `summaryDocumentId` |
| | `refuse` | OPTIONAL `comment` |
| `ONBOARDING_SIGN_VALIDATION` | `report-transaction` | `txHash`. The action has the effect of **reportTransaction** for the flow of the task ([VSA-ADM-FLOW-11]) |
| `ISSUANCE_OFFER` | `accept`, `decline` | none |
| `ISSUANCE_REVIEW` | `request-information` | as `ONBOARDING_REVIEW` |
| | `offer` | `claims`; `validUntil`, REQUIRED under a revocable-digest schema; OPTIONAL `comment`, `summaryDocumentId`, `replaces` |
| | `refuse` | `reason`: `invalid-schema`, `invalid-claims`, `silent`; OPTIONAL `comment` |
| `PRESENTATION_APPROVAL` | `approve` | `selection[]`: `{ schemaId, credentialIds[] }`, possibly empty |
| | `decline` | none |

- [VSA-ADM-TASK-7] An action closes the task. Before it answers, the agent MUST send the message that the action leads to, and MUST put in the queue the transaction that the action leads to ([VSA-VPR-TX-3]). It MUST answer with the flow `BLOCKED` when it can do neither ([VSA-ADM-BLOCK]). The action `withdraw` leads to no message and to no transaction of the agent. After `request-information`, the agent MUST open the review task again, for a new round, when the `information` of the peer arrives ([VT-PROTO-OP-2], [VT-PROTO-ISS-1]) and when **completeInformationStep** reports the out-of-band step of its `url` as done ([VSA-ADM-FLOW-17]). The new task carries the rounds in its `data`. A repeat of an action on a closed task answers `state-conflict`.
- [VSA-ADM-TASK-8] The agent MUST close a task whose flow ends, and MUST close an `ISSUANCE_OFFER` task when the offer expires.

### [VSA-ADM-DOC] Documents

- [VSA-ADM-DOC-1] A document belongs to a tenant. It belongs to a flow and to a round once a call gives it to a flow: the request, the answer or the offer it is sent with. Its fields: `documentId`, `flowId` (or `null` while no flow holds it), `name`, `mediaType`, `size`, `digestSri`, `direction` (`OUT`, `IN`), `round` (the message it was sent with, or `null` while not sent), `createdAt`.
- [VSA-ADM-DOC-2] **uploadDocument.** `POST {base}/v5/flows/{flowId}/documents`, for a document of a flow. **uploadServiceDocument.** `POST {base}/v5/services/{vsId}/documents`, for a document of a flow that a later call starts ([VSA-ADM-FLOW-7], [VSA-ADM-FLOW-8]). Body of the two: `multipart/form-data` with one part `file`. Answer `201`: the document. Errors: `too-large`, `unsupported-media-type`, `state-conflict` when the flow is final. The agent deletes a document that no flow holds 24 hours after its upload. A repeat with the same name and the same bytes, for the same flow or tenant and before the document is sent, answers `200` with the document that exists.
- [VSA-ADM-DOC-3] **listDocuments.** `GET {base}/v5/flows/{flowId}/documents`. Order: `createdAt` ascending. **downloadDocument.** `GET {base}/v5/documents/{documentId}`, answer: the bytes, with `Content-Disposition: attachment`, `Content-Type` as stored, and `X-Content-Type-Options: nosniff`. **deleteDocument.** `DELETE {base}/v5/documents/{documentId}`, answer `204`; `state-conflict` once the round is sent.
- [VSA-ADM-DOC-4] A document sent to a peer is carried as an attachment of the binding ([VTB-DC-MSG-4]). The agent stores a document it receives with the digest it computes, and MUST verify the `data.hash` of an attachment that the peer gives as a link. A summary document is carried as the attachment that the `summary` of the message names.

### [VSA-ADM-BLOCK] Blocked flows

- [VSA-ADM-BLOCK-1] Before it sends a transaction or a message, the agent MUST check what the registry will check ([VSA-VPR-PRE]). A flow whose next step cannot proceed for a reason outside the exchange is `BLOCKED`, with one of the reasons of this table. `retries` says whether the agent tries again by itself, and `nextRetryAt` when.

| Reason | Meaning | Agent retries | `data` |
|---|---|---|---|
| `NGF_ACCEPTANCE` | The Corporation must accept the version in force of the network governance framework | Yes, on each change read | `version` |
| `EGF_ACCEPTANCE` | The Corporation has not accepted the governance framework of the ecosystem of the schema | Yes | `ecosystemDid`, `version` |
| `BARRED` | The Corporation or its participation is barred, or the applicant of a validation is | Yes | `scope` (`CORPORATION`, `ECOSYSTEM`, `PARTICIPATION`, `PEER`), `kind` (`SLASH`, `EXCLUSION`; `null` for the scopes `ECOSYSTEM` and `PEER`) |
| `NO_ACCREDITATION` | The exchange needs an accreditation the tenant does not hold | Yes | `role`, `schemaId` |
| `VS_ACCOUNT` | The service entry names no VS account, or the account is not authorized for the message | Yes | `msgType` |
| `BUDGET` | The budget of the service entry does not cover the amount | Yes | `required`, `available`, `nextCycleAt` |
| `FEES` | The network fee cannot be paid | Yes | `payer` |
| `FUNDS` | The funding account cannot cover the trust fees and the deposit | Yes | `required`, `available`, `account` |
| `EXCHANGE_RATE` | No valid exchange rate | Yes | none |
| `IDENTIFIER` | The identifier of the tenant or of the peer is being rotated | Yes | `did` |
| `VTJSC` | The VTJSC of the schema does not pass the verification of [TR-3] ([VSA-VTI-ISS-8]) | Yes | `schemaId`, `ecosystemDid`, `cause` (`NOT_FOUND`, `PROOF`, `ISSUER`, `SCHEMA`) |
| `UNAVAILABLE` | An indexer, the chain, the peer or the host of a VTJSC cannot be reached | Yes | `target` |
| `TRANSACTION` | A transaction failed for another reason, or the pre-check refuses the message with a code that gives no other reason | No | `txHash`, `codespace`, `code`, `log`; for a refusal of the pre-check, `code` is the code of the check and the three others are `null` |

- [VSA-ADM-BLOCK-2] The agent MUST retry a blocked step whose reason the table marks for a retry: when it reads a change of the fact that blocked it, at the date its `data` names (`nextCycleAt`), and at least every 10 minutes, until the step proceeds or the flow ends. For every reason, the agent MUST also retry on **retryFlow** and when a transaction is reported for the flow. A retry that fails leaves the flow `BLOCKED` with the current reason.

### [VSA-ADM-WAL] The service and its credentials

- [VSA-ADM-WAL-1] **getService.** `GET {base}/v5/services/{vsId}`. Answer: `vsId`, `vid`, `nextVid` (the next identifier of the tenant, or `null`, [VSA-LIFE-ROT-1]), `corporationId`, `condition` ([VSA-LIFE-TEN-1]), `serviceCredential` (`{ exchangeId, issuer, issuedAt, validUntil }` or `{ blocked: reason }`, where `reason` is `CLAIMS` while the claims are not set, or a reason of [VSA-ADM-BLOCK-1]), `identityCredential` (the identity credential presented: `{ credentialId, schemaId, validUntil, replacementHeld }` or `null`), `published[]` (the `LinkedVerifiablePresentation` entries), `resolver` (`null`, or the `block` of a Trigger Resolver that the agent cannot send, [VSA-VPR-TX-10]), `counts` (`credentials`, `openTasks`, `blockedFlows`).
- [VSA-ADM-WAL-2] **Credential model.** A credential the tenant holds has: `credentialId`, `vsId`, `schemaId`, `ecosystemDid`, `issuer`, `container` ([VSA-VTI-CONT]), `summary` (the claims the agent selects for a list), `validFrom`, `validUntil`, `state` (`NOT_YET_VALID`, `VALID`, `EXPIRED`, `REVOKED`, `ISSUER_NOT_RESOLVED`), `presentation` (`PUBLISHED`, `ON_REQUEST`, `ON_APPROVAL`, `PENDING_REPLACEMENT`, `PENDING_VALIDITY`), `exchangeId`, `receivedAt`, `replaces`, `replacedBy`.
- [VSA-ADM-WAL-3] `state` is read at the time of the call: `ISSUER_NOT_RESOLVED` while trust resolution of the issuer through an indexer ([IDX-VT-QRY-1]) does not return it as a Verifiable Service ([TR-6]); `REVOKED` from the status of the credential or the digest ([TR-11]).
- [VSA-ADM-WAL-4] **listCredentials.** `GET {base}/v5/services/{vsId}/credentials`. Query: `schemaId`, `state`, `presentation`, `limit`, `cursor`. Order: `receivedAt` descending. **getCredential.** `GET {base}/v5/credentials/{credentialId}`. Answer: the credential with `claims` in full, `issuance` (`exchangeId`, `recordedAt`, `digest`), `requesters` (who may request it under its schema: the presentation mode and the holders of accreditations), and `presentedCount` over `period` (query, default 30 days).

### [VSA-ADM-PRES] Presentations

- [VSA-ADM-PRES-1] **Made.** One entry per presentation request that a tenant received, with: `presentationId`, `vsId`, `at`, `verifier` (the peer in the form of [VSA-ADM-FLOW-1]: `did`, and `identity` as resolved then, for a service; `kind` with `credential` for a user agent, which has no identifier, [PRB-1]), `flowId`, and `items[]`, with one item per schema requested: `{ schemaId, outcome, credentialIds[], recorded }`. `outcome` is `PRESENTED`; `DECLINED`, when a person declined; `NOT_AUTHORIZED`, when the verifier may not request the schema; or `NOTHING_TO_PRESENT`. The verifier gets the same answer for the last three ([VSA-VTI-PRES-2]). The flow of the request ends `COMPLETED` when one item is `PRESENTED`, and `DECLINED` otherwise ([VSA-ADM-FLOW-2]).
- [VSA-ADM-PRES-2] **listPresentationsMade.** `GET {base}/v5/services/{vsId}/presentations/made`. Query: `credentialId`, `schemaId`, `peer`, `outcome`, `from`, `to`, `limit`, `cursor`. Order: `at` descending. A filter on `credentialId`, `schemaId` or `outcome` selects each entry that has an item with that value. **getPresentationMade.** `GET {base}/v5/presentations/made/{presentationId}`: the entry with `purpose` and, in each item, `disclosed`.
- [VSA-ADM-PRES-3] **Received.** One entry per item of the outcome of a request that a tenant sent ([VSA-ADM-FLOW-15]), with: `presentationId`, `vsId`, `at`, `holder` (the peer in the form of [VSA-ADM-FLOW-1]: `did` with `identity` for a service, `kind` with `credential` for a user agent, `kind` for a wallet), `schemaId`, `exchangeId`, `outcome` (`PRESENTED`, `INVALID`, `NO_LONGER_AVAILABLE`, `NO_ANSWER`), `state` of the credential received as read at the call ([VSA-ADM-WAL-3], with `since` for `REVOKED` and `EXPIRED`), `flowId`. `state` is `null` for an entry that has no credential to read, and for a credential that the agent cannot read again without a new presentation: of an AnonCreds credential it received a proof, never the credential ([VT-DECL-ANCHOR-3]).
- [VSA-ADM-PRES-4] **listPresentationsReceived.** `GET {base}/v5/services/{vsId}/presentations/received`, query `peer`, `schemaId`, `outcome`, `from`, `to`, `limit`, `cursor`, order `at` descending. **getPresentationReceived.** `GET {base}/v5/presentations/received/{presentationId}`: the entry with `claims` and `checks[]`, each `{ check, result, at }` with `check` in `SIGNATURE`, `ISSUER_AUTHORIZED_AT_ISSUANCE`, `ISSUER_VERIFIED`, `NOT_REVOKED`, `WITHIN_VALIDITY`, `HOLDER_BINDING`, `ANCHORED`, `VTJSC` and `SCHEMA_CONFORMANCE` ([TR-3]), `HOLDER_ENTRY` ([TR-9]). `result` is `PASSED`, `FAILED`, or `NOT_APPLICABLE` for a check that the schema of the credential does not call for: `ANCHORED` under a schema that anchors no digest, `HOLDER_ENTRY` under a schema that requires no HOLDER entry. Under a schema that anchors no digest, `ISSUER_AUTHORIZED_AT_ISSUANCE` is the authorization of the issuer at the time of the check ([TR-5]). An entry whose `outcome` is `INVALID` carries its `checks[]`, one of them `FAILED` at least, and no `claims`.
- [VSA-ADM-PRES-5] **getPresentationEvidence.** `GET {base}/v5/presentations/{presentationId}/evidence`: `presentation` (as signed), `exchangeId`, `txHash` or `null`, `digest` or `null` ([VT-PRES-VS-7]).
- [VSA-ADM-PRES-6] The agent MUST keep a presentation received, with its evidence, for the retention period of the tenant ([VSA-ADM-SET-4]). After that period it MUST remove the presentation, its evidence and the claims that the holder disclosed, in the entry and in the `data` of the flow. It MUST keep the rest of the entry of [VSA-ADM-PRES-3].

### [VSA-ADM-ISSUED] Credentials issued

- [VSA-ADM-ISSUED-1] An issued credential has: `credentialId`, `vsId`, `holder` (the peer in the form of [VSA-ADM-FLOW-1]: `did` for a service, `kind` with `credential` for a user agent, `kind` for a wallet of OpenID4VC), `schemaId`, `exchangeId`, `container`, `validFrom`, `validUntil`, `state` (`VALID`, `EXPIRED`, `REVOKED`), `revokedAt`, `replaces`, `replacedBy`, `flowId`, `revocation` (`null`, or `{ requestedAt, block }` while a revocation waits for its transaction, [VSA-VPR-TX-10]).
- [VSA-ADM-ISSUED-2] **listIssuedCredentials.** `GET {base}/v5/services/{vsId}/issued`. Query: `holder`, `schemaId`, `state`, `revocationWaiting`, `from`, `to`, `limit`, `cursor`. `revocationWaiting` `true` selects the credentials whose `revocation` is not `null`. Order: `validFrom` descending. **getIssuedCredential.** `GET {base}/v5/issued/{credentialId}`: with `claims`.
- [VSA-ADM-ISSUED-3] **revokeIssuedCredential.** `POST {base}/v5/issued/{credentialId}/revoke`. Body: OPTIONAL `reason`. Answer `200`: the credential. The agent revokes the credential by each mechanism that applies to it. It MUST send Revoke Digest when the schema anchors a revocable digest ([VSA-VPR-TX-1]). It MUST update the status list that the credential references: the Status List Token of an SD-JWT VC ([VSA-PUB-VT-4]), or the status list of the revocation registry of an AnonCreds credential ([VSA-PUB-AC-1]). The revocation of its digest is the one mechanism for a W3C credential ([TR-11]). The credential is `REVOKED` once each mechanism is applied. While Revoke Digest waits for its execution, the credential carries `revocation` ([VSA-ADM-ISSUED-1]). The agent MUST then send `credential-state` to the holder ([VT-PROTO-NOTIF-1]). A repeat, for a credential that is `REVOKED`, answers `200` with the credential as it is. A repeat, for a credential whose revocation waits, tries the Revoke Digest again before it answers ([VSA-VPR-TX-10]), and answers `200` with the credential as it then is. Error: `not-allowed` when no mechanism applies, which is the case of a W3C credential under a schema that anchors no revocable digest.

### [VSA-ADM-SET] Settings of a tenant

- [VSA-ADM-SET-1] Every call of this section is for kind G, except as [VSA-APP-CONV-4] states for the application. The agent MUST refuse another caller with `not-allowed`. Every write is an act. Each settings object that a `PUT` replaces carries `updatedAt` and `updatedBy`, the author of the last write in the form of [VSA-ADM-REC-1]. The declared entries, the application keys, the keys, the VS account and the import are not such objects: the acts give the author of each change to them ([VSA-ADM-REC-1]). A `PUT` replaces the whole object: a member that the body omits takes its default.
- [VSA-ADM-SET-2] **Sign-in.** **getSignInSettings** and **setSignInSettings**: `GET`, `PUT {base}/v5/services/{vsId}/settings/sign-in`. Object: `wallet` (boolean), `identityProvider` (`null` or `{ issuer, audience, requiredClaims: { <claim>: <value> }, subjectClaim, allowedOrigins[] }`). When a tenant is created, `wallet` is `true` and `identityProvider` is `null`. The agent MUST refuse with `invalid-content` a `PUT` that switches off the last way that is on, and an `issuer` whose discovery document it cannot read. [VSA-ADM-AUTH-9] states the effect of `wallet` `false`.
- [VSA-ADM-SET-3] **Service credential claims.** **getServiceCredentialClaims** and **setServiceCredentialClaims**: `GET`, `PUT {base}/v5/services/{vsId}/settings/service-credential`. Object: `claims`, as the Service schema defines them ([ECS-SERVICE]), and `credential` (`{ exchangeId, issuer, issuedAt }` or `{ blocked: reason }`). `issuer` is the identifier of the tenant, or that of the other service that issued the credential ([VSA-VTI-SELF-6]). A `PUT` makes the agent issue a new Service credential ([VSA-VTI-SELF]); the answer carries the result.
- [VSA-ADM-SET-4] **Policy.** **getPolicy** and **setPolicy**: `GET`, `PUT {base}/v5/services/{vsId}/settings/policy`. Object: `acceptOffersFrom[]` (`{ issuer, schemaIds[] }`: offers accepted without a task), `autoIssue[]` (`{ schemaId }`: requests from a holder with the HOLDER entry the schema requires, issued without a task when the claims validate), `presentationRetention` (a duration, default `31536000s`), `offerValidity` (a duration the offers of the tenant stay open, default `604800s`), `requestValidity` (a duration the presentation requests of the tenant stay open, default `604800s`). The agent MUST refuse with `invalid-content` an item of `autoIssue` whose schema is an Organization or a Persona schema: these schemas require no HOLDER entry, so the condition would keep nobody out, and their issuer validates the organization or the person before it issues ([VT-ECS-JSON-SCHEMA-VPR-CONFIG]).
- [VSA-ADM-SET-5] **Onboarding offers.** **getOnboardingOffer**, **setOnboardingOffer** and **deleteOnboardingOffer**: `GET`, `PUT`, `DELETE {base}/v5/services/{vsId}/settings/offers/{validatorAccreditationId}`. Object: the descriptor of [VSA-PUB-OBS-2] without `apiVersion`, `chainId` and `validatorAccreditationId`, which the agent sets. The `EcosystemOnboardingService` entry follows.
- [VSA-ADM-SET-6] **Service entries.** **listServiceEntries**, **addServiceEntry** and **removeServiceEntry**: `GET`, `POST {base}/v5/services/{vsId}/settings/entries`, `DELETE .../entries/{entryId}`. Object: `entryId`, `type`, `serviceEndpoint` (a URL or an object, as the type defines), `createdAt`. The agent MUST refuse a `type` of [VSA-PUB-DIDDOC-1] that it maintains itself, with `invalid-content`. A provider declares its `VerifiableServiceHostingProvider` entry here, with the object of [VSP-DISC-1]. A repeat of **addServiceEntry** with the `type` and the `serviceEndpoint` of an entry that exists answers `200` with that entry.
- [VSA-ADM-SET-7] **Notifications.** **getNotificationSettings** and **setNotificationSettings**: `GET`, `PUT {base}/v5/services/{vsId}/settings/notifications`. Object: `webhook` (`null` or `{ url, secret }`, with a `secret` of at least 32 characters), `events[]` (event types of [VSA-ADM-REC-3] and of [VSA-APP-EVT-1]), `expiryWarning` (a duration before the end of validity of the identity credential at which `credential.expiring` is emitted, default `2592000s`). The agent MUST deliver each selected event to `url` as [VSA-APP-EVT-2] states.
- [VSA-ADM-SET-8] **Application keys.** **listApplicationKeys**, **createApplicationKey** and **deleteApplicationKey**: `GET`, `POST {base}/v5/services/{vsId}/settings/application-keys`, and `DELETE .../application-keys/{keyId}`. Object: `keyId`, `label`, `createdAt`, `lastUsedAt`. The body of the `POST` carries an OPTIONAL `label`, and its answer `201` carries `key`, once: the agent keeps no readable copy of it. A tenant holds at most two keys: the agent answers `state-conflict` to a `POST` for a tenant with two. The agent refuses a deleted key at once ([VSA-APP-CONV-2]).
- [VSA-ADM-SET-9] **OpenID4VC.** **getOpenid4vcSettings** and **setOpenid4vcSettings**: `GET`, `PUT {base}/v5/services/{vsId}/settings/openid4vc`. Object: `enabled` (boolean, default `false`), `schemaIds[]` (the `PERSON` schemas that the tenant issues and verifies over OpenID4VC, empty by default, [VSA-VTI-OID-1]), `dpopRequired` (boolean, default `true`, [VSA-PUB-OID-3]), `walletAttestationCertificates[]` and `keyAttestationCertificates[]` (X.509 root certificates, each in PEM form, empty by default, [VSA-PUB-OID-4]). The agent MUST refuse with `invalid-content`: a `PUT` that sets `enabled` to `true` in an installation that does not support the SD-JWT VC container or that serves no application interface; a schema that [VSA-VTI-OID-1] does not allow; a value that is not a certificate. The entries and the endpoints of [VSA-PUB-OID] follow.
- [VSA-ADM-SET-10] **Import.** **getImport**, **confirmImport** and **discardImport**: `GET {base}/v5/services/{vsId}/import`, `POST .../import/confirm`, `DELETE .../import`. Object: `status` (`NONE`, `PENDING`, `APPLIED`), `did` (the identifier of the archive), `exportedAt`, `readAt`, `appliedAt`, and `content`: `credentialsHeld` and `credentialsIssued` (numbers), `toIssueAgain` (the number of credentials that the tenant will offer again), `settings[]` (the names of the settings that the import will set). Each is `null` or empty while `status` is `NONE`. **confirmImport** applies a `PENDING` import as [VSA-LIFE-ROT-7] states and answers the object. A repeat for an `APPLIED` import answers the object as it is. **discardImport** deletes a `PENDING` import and answers `204`. The agent answers `state-conflict` to a confirmation while `status` is `NONE`.
- [VSA-ADM-SET-11] **Keys.** **listKeys** and **endKey**: `GET {base}/v5/services/{vsId}/settings/keys`, `POST .../keys/{keyId}/end`. The list holds the keys that sign of each identifier of the tenant ([VSA-VTI-SIG-1], [VSA-LIFE-ROT-1]). A key: `keyId`, `verificationMethod` (its DID URL), `type` (`Ed25519`, `P-256`, `ML-DSA-44`, `ML-DSA-65`), `relationships[]`, `createdAt`, `revoked` (a date or `null`), `replacedBy` (a `keyId` or `null`). **endKey** ends a key as [VSA-VTI-SIG-5] states. Answer `200`: the list. A repeat for a key that is ended answers the list as it is.
- [VSA-ADM-SET-12] **VS account.** **getVsAccount**, **prepareNextVsAccount** and **discardNextVsAccount**: `GET {base}/v5/services/{vsId}/settings/vs-account`, `POST .../vs-account/next`, `DELETE .../vs-account/next`. Object: `vsAccount` (the account that the service entry names, or `null`), `held[]` (the accounts that the installation holds for the tenant), `nextVsAccount` (or `null`). **prepareNextVsAccount** creates the next VS account ([VSA-OVR-TEN-7]) and answers the object. A repeat answers the object as it is. **discardNextVsAccount** ends the next VS account as [VSA-OVR-TEN-7] states, and answers the object. The agent MUST answer `state-conflict` while a service entry of a tenant of the installation names that account. A repeat, when the tenant has no next VS account, answers the object as it is.
- [VSA-ADM-SET-13] **Application access.** **getApplicationAccess** and **setApplicationAccess**: `GET`, `PUT {base}/v5/services/{vsId}/settings/application-access`. Object: `public` (boolean, default `false`). While `public` is `true`, the agent serves the application interface at the public address of the tenant ([VSA-APP-CONV-7]). The agent MUST refuse with `state-conflict` a `PUT` that sets `public` to `true` for a tenant that holds no application key ([VSA-ADM-SET-8]), and MUST set `public` to `false` when the last key of the tenant is deleted.

### [VSA-ADM-REC] Acts and events

- [VSA-ADM-REC-1] **listActs.** `GET {base}/v5/acts`. Query: `vsId`, `from`, `to`, `author`, `limit`, `cursor`. Order: `at` descending. An act: `actId`, `vsId`, `at`, `action` (the call name), `target` (`{ kind, id }`), `author` (`{ kind: "ACCOUNT" \| "PERSON" \| "APPLICATION" \| "AGENT", id }`). To a caller of kind P, `author.id` of an `ACCOUNT` is `null`.
- [VSA-ADM-REC-2] The agent records an event each time a flow, a task, a credential, a presentation or a setting of a tenant changes, and keeps events for `EVENT_RETENTION`. An event: `position` (increasing, opaque), `at`, `vsId`, `type`, `target` (`{ kind, id }`), `version` of the target.
- [VSA-ADM-REC-3] The event types: `flow.created`, `flow.changed`, `flow.ended`, `task.opened`, `task.closed`, `credential.received`, `credential.state`, `credential.expiring`, `credential.issued`, `credential.revoked`, `credential.published` (a credential was published, replaced or removed in the DID Document), `presentation.made`, `presentation.received`, `settings.changed`, `service.condition` (the condition of the tenant or its `resolver` changed), `service.identifier` (the identifier, the next identifier or a former identifier of the tenant changed), `service.key` (a key was ended), `service.account` (the VS account or the next VS account of the tenant changed), `service.import` (an import was read, confirmed or discarded).
- [VSA-ADM-REC-4] **listEvents.** `GET {base}/v5/events`. Query: `after` (a position), `limit`. Order: `position` ascending. Answer: `items`, `position`, `reset`, as [VSP-EVT-3] states. `position` is the position to give as `after` at the next call. A call without `after` returns no event and gives the `position` to start from. `reset` is true when `after` is no longer kept. **stream.** The same path with `Accept: text/event-stream`, as [VSP-EVT-2] states, when the descriptor announces it. The events are those of the tenants the caller reaches.

## [VSA-TEN] Tenant Management Interface

*The internal interface through which the software that manages tenants prepares, activates, exports, imports, closes and discards them, prepares and discards their identifiers, and follows what happened. Every call can be repeated without harm. It is served only with `TENANCY` `multi`.*

### [VSA-TEN-CONV] Conventions

- [VSA-TEN-CONV-1] The interface is served on `TENANCY_LISTEN`, without authentication: a caller that reaches this listener manages every tenant of the installation ([VSA-SEC-5]). Every path starts with `/v5`. Bodies and answers are JSON ([VSP-API-2], [VSP-API-4] to [VSP-API-6]). The agent MUST NOT serve it on the host of any tenant nor at any address.
- [VSA-TEN-CONV-2] A call that starts work answers at once with the tenant as it is; a fact announces the end ([VSA-TEN-FACTS]).
- [VSA-TEN-CONV-3] An error is a problem details object in the form of [VSP-ERR-1], with `type` `urn:verana:vsa:error:` followed by: `invalid-request` (`400`), `not-found` (`404`), `conflict` (`409`, the condition does not accept the operation, or a preparation contradicts an earlier one for the same id; `condition` is carried), `full` (`409`, the installation takes no new tenant), `internal` (`500`), `unavailable` (`503`).
- [VSA-TEN-CONV-4] **A call sent again.** A caller can send every call of this section again without harm. When a tenant already has the condition that a call leads to, the agent MUST do nothing again and MUST answer with the tenant as it is. The statement of each call gives the cases.
- [VSA-TEN-CONV-5] Every object this section defines has a JSON Schema in `schemas/tenancy.schema.json`, with the rules of [VSA-ADM-CONV-5].

### [VSA-TEN-INST] The installation

- [VSA-TEN-INST-1] **getInstallation.** `GET /v5/installation`. Answer: `contractVersion` (`5.0` for this document), `chainId`, `vprId`, `tenants` (not `closed`), `limit` (`TENANT_LIMIT`), `accepting` (boolean), `healthy` (boolean), `openPaths[]` ([VSA-PUB-OPEN-1]), `position` (of the last fact), `eventStream` (boolean: whether [VSA-TEN-FACTS-3] is served), `containers[]`.
- [VSA-TEN-INST-2] `accepting` is false while `tenants` is at `limit` or the installation cannot reach an indexer. `healthy` is true while the installation reaches its store and its keys, and so can serve each tenant that it holds. An installation without a tenant can be `healthy`. The fact `installation.health` reports each change ([VSA-TEN-FACTS-1]).

### [VSA-TEN-OPS] Operations on a tenant

- [VSA-TEN-OPS-1] **The tenant object**: `tenantId` (given by the caller), `corporationId`, `host` (the host name of the tenant), `name` (its label under `TENANT_DOMAIN`, or `null` for a host of its own), `condition` (`preparing`, `prepared`, `active`, `closed`, `failed`), `did`, `vsAccount`, `nextVsAccount` ([VSA-OVR-TEN-7]), `vsId`, `providerEntry`, `failure`, `exportedAt`, `importedAt`, `address` (the `{base}` of its administration interface), `nextIdentifier` (`{ did, host, name }`, [VSA-LIFE-ROT-1]), each `null` while unknown. It also has two lists, empty by default. `formerIdentifiers[]` holds each former identifier that the tenant keeps: `{ did, host, name, transitionUntil }`, with the end of its transition window. `schemaHosts[]` holds each host that the tenant keeps for the addresses of [VSA-PUB-VT-5] after the discard of its identifier.
- [VSA-TEN-OPS-2] **prepareTenant.** `PUT /v5/tenants/{tenantId}`. Body: `corporationId`, `ownAccount` (boolean), and exactly one of `name` and `host`. With `name`, the host of the tenant is `<name>.<TENANT_DOMAIN>`. With `host`, it is that host name ([VSA-TEN-OPS-10]). Answer `200`: the tenant, `preparing` or further. The agent creates the identifier on the host of the tenant and its keys ([VSA-VTI-SIG-1]), and gives it the VS account it holds for the Corporation, or creates one when it has none or when `ownAccount` is true. It writes nothing on the registry. From the end of the preparation, it serves the DID Document of the tenant ([VSA-LIFE-TEN-2]). A repeat with the same body answers the tenant as it is; a repeat with another body answers `conflict`. Error `full`.
- [VSA-TEN-OPS-3] A preparation MUST end, as `prepared` or `failed`, within 60 seconds.
- [VSA-TEN-OPS-4] **getTenant.** `GET /v5/tenants/{tenantId}`. **listTenants.** `GET /v5/tenants`, query `condition`, `corporationId`, `host`, `limit`, `cursor`, order by `tenantId`. The answer is a page of a list ([VSP-API-8]).
- [VSA-TEN-OPS-5] **activateTenant.** `POST /v5/tenants/{tenantId}/activate`. Body: `vsId`, OPTIONAL `providerEntry` (a DID URL). Accepted when `prepared`. The agent MUST verify through an indexer ([IDX-VS-QRY-1]) that the entry `vsId` names `did` and `vsAccount` and is owned by `corporationId`, and MUST answer `conflict` otherwise. It then serves the tenant, publishes its DID Document with the `HostingProvider` entry when `providerEntry` is given, and starts [VSA-LIFE-TEN-4]. A repeat for an `active` tenant answers `200` with the tenant when `vsId` is the entry of the tenant, and `conflict` for another `vsId`.
- [VSA-TEN-OPS-6] **exportTenant.** `POST /v5/tenants/{tenantId}/export`. Body: `destination`, an `https` URL for one `PUT`. Accepted when `active`. The agent writes the data of the tenant without its keys to `destination` in the format of [VSA-DATA-3], and emits `tenant.exported`. The agent MUST answer `invalid-request` for another scheme, MUST follow no redirect, and MUST send nothing but the archive ([VSA-SEC-6]). A repeat writes the data again.
- [VSA-TEN-OPS-7] **closeTenant.** `POST /v5/tenants/{tenantId}/close`. Accepted when `active`. The agent stops serving the tenant on each host that it holds, ends every flow of the tenant as `FAILED`, destroys its keys and its data, and emits `tenant.closed`. From then on, the identifiers of the tenant do not resolve. The credentials that the tenant issued, its VTJSCs, its status lists and its AnonCreds objects cannot be verified. The registry keeps the service entry, with its identifier, its VS account, its budget and its fee allowance: the Corporation updates the entry ([MOD-VS-MSG-2]). The VS account stays while another tenant uses it. The agent ends an account that no tenant uses ([VSA-OVR-TEN-7]). Closing is final. A repeat for a `closed` tenant answers `200` with the tenant.
- [VSA-TEN-OPS-8] **discardTenant.** `DELETE /v5/tenants/{tenantId}`. Accepted when `preparing`, `prepared` or `failed`. Answer `204`. Nothing of the tenant remains. A repeat, for a `tenantId` that names no tenant, answers `204`.
- [VSA-TEN-OPS-9] The agent is told nothing of a suspension. It serves an `active` tenant until it is closed ([VSA-PUB-OPEN-2]).
- [VSA-TEN-OPS-10] **A host of its own.** `host` is a fully qualified domain name, in lower case and in its ASCII form, without a scheme, a port or a path. The agent MUST answer `invalid-request` for another form and for an IP address, and `conflict` for a host that a tenant that is not `closed` holds for an identifier or for the addresses of [VSA-PUB-VT-5]. The agent does not check who controls the host: the software that manages tenants does, before it prepares the tenant. The host of an identifier does not change: another host is another identifier. The host of a tenant changes when its identifier is rotated ([VSA-LIFE-ROT-3]).
- [VSA-TEN-OPS-11] **getHost.** `GET /v5/hosts/{host}`. Answer `200`: `{ host, tenantId, condition }` for each host that a tenant holds while it is `preparing`, `prepared` or `active`: the host of its identifier, of its next identifier, of a former identifier, and a host of `schemaHosts[]`. `not-found` otherwise. The software in front of the agent asks it before it obtains a certificate for a host.
- [VSA-TEN-OPS-12] **prepareNextIdentifier.** `PUT /v5/tenants/{tenantId}/next-identifier`. Body: exactly one of `name` and `host`, as in **prepareTenant** ([VSA-TEN-OPS-10]). Accepted when `active`, with or without a former identifier within its transition window. The agent creates the next identifier of the tenant on that host, with its keys, before it answers ([VSA-LIFE-ROT-1]). From then on, it serves the DID Document of that identifier ([VSA-LIFE-ROT-2]). Answer `200`: the tenant, with `nextIdentifier`. The agent emits `tenant.next-identifier`. A repeat with the same body answers the tenant as it is. The agent answers `conflict` when the tenant holds a next identifier on another host, and when a tenant that is not `closed` holds the host.
- [VSA-TEN-OPS-13] **discardNextIdentifier.** `DELETE /v5/tenants/{tenantId}/next-identifier`. Answer `204`. The agent destroys the next identifier, its keys and its DID Document, stops serving its host, and emits `tenant.identifier-discarded`. A rotation to a discarded identifier takes the service entry from the tenant ([VSA-LIFE-ROT-5]). The agent MUST therefore answer `conflict` while the service entry of the tenant holds that identifier as `reserved_vid` ([IDX-VS-QRY-1]): the Corporation first releases it on the registry ([MOD-VS-MSG-2]). A repeat, for a tenant without a next identifier, answers `204`.
- [VSA-TEN-OPS-14] **importTenant.** `POST /v5/tenants/{tenantId}/import`. Body: `source`, an `https` URL for one `GET`. Accepted when `active`. The agent reads at `source` an archive in the format of [VSA-DATA-3], verifies it and stores it as a `PENDING` import, as [VSA-LIFE-ROT-7] states. It applies nothing before a confirmation ([VSA-ADM-SET-10]). It emits `tenant.imported`. The agent MUST answer `invalid-request` for another scheme, and MUST follow no redirect ([VSA-SEC-6]). A tenant holds one import. A repeat with the archive of an `APPLIED` import, by its `did` and its `exportedAt`, changes nothing. Another archive replaces the import that the tenant holds, as `PENDING`.
- [VSA-TEN-OPS-15] **discardFormerIdentifier.** `DELETE /v5/tenants/{tenantId}/former-identifiers/{host}`. Answer `204`. The agent destroys the former identifier of that host, its keys and its DID Document, and emits `tenant.identifier-discarded`. The agent MUST answer `conflict` while the transition window of the identifier is open ([VSA-PUB-DID-4]), and while the service entry of the tenant holds the identifier as `reserved_vid` ([IDX-VS-QRY-1]). When the host carries addresses of [VSA-PUB-VT-5], the tenant keeps it in `schemaHosts[]`, and the agent goes on serving these addresses there. Otherwise the agent stops serving the host. A repeat, for a host that holds no former identifier of the tenant, answers `204`.

### [VSA-TEN-FACTS] Facts

- [VSA-TEN-FACTS-1] A fact: `position`, `occurredAt`, `type`, `tenantId` (or `null` for a fact of the installation), `data`. Types: `tenant.prepared` (`did`, `vsAccount`), `tenant.failed` (`failure`), `tenant.active`, `tenant.exported` (`ok`, `failure`), `tenant.imported` (`ok`, `failure`; the import is then `PENDING`, [VSA-TEN-OPS-14]), `tenant.closed`, `tenant.next-identifier` (`did` and `host` of the next identifier), `tenant.identifier-discarded` (`did` and `host` of a next or a former identifier that a call discarded), `tenant.rotated` (`did`, the identifier that the entry now names; `former`; `transitionUntil`; `held`, whether the tenant holds `did`; [VSA-LIFE-ROT-3], [VSA-LIFE-ROT-5]), `tenant.vs-account` (`vsAccount`, `nextVsAccount`: one of the two changed, [VSA-OVR-TEN-7]), `tenant.identifier-lost` (`vsId` of the entry that now holds the identifier, or `null`, [VSA-OVR-TEN-4]), `tenant.identifier-restored` (the registry shows an entry of the Corporation for the identifier again), `installation.health` (`healthy`), `installation.accepting` (`accepting`).
- [VSA-TEN-FACTS-2] **listFacts.** `GET /v5/facts`, query `after`, `limit` (1 to 1000, 200 when absent). Order: `position` ascending. Answer: `items`, `position`, `reset`, as [VSP-EVT-3] states. A call without `after` returns no fact and gives the `position` to start from. Facts are kept for `EVENT_RETENTION`.
- [VSA-TEN-FACTS-3] **stream.** The same path with `Accept: text/event-stream`, as [VSP-EVT-2] states, with `tenantId` as the `event` name prefix. OPTIONAL; announced by `eventStream` in the installation object.

## [VSA-APP] Application Interface

*The internal interface of the application a tenant was built for: a chatbot, a portal, a system that runs exchanges with user agents, wallets and peers. It serves the flows and the records of the administration interface, and adds the channels, the invitations and the application protocols. For an installation with many tenants, the access to this interface is an open point ([Appendix B](#appendix-b-open-points)).*

### [VSA-APP-CONV] Conventions and access

- [VSA-APP-CONV-1] The interface is served on `APP_LISTEN`. `{app}` is `/v5/tenants/{tenantId}`, and every path of this section starts with it. With `TENANCY` `single`, `{tenantId}` is `default`. The conventions are those of [VSA-ADM-CONV-1], and the errors those of [VSA-ADM-CONV-4]. The agent serves the interface on the host of a tenant only as [VSA-APP-CONV-7] states ([VSA-SEC-5]).
- [VSA-APP-CONV-2] **Application key.** A call carries an application key of the tenant ([VSA-ADM-SET-8]) in `Authorization: Bearer`. The agent MUST accept a key for the tenant it was created for and for no other, and MUST refuse every other value with `unauthenticated`. A tenant that has no key accepts a call without a key with `TENANCY` `single`, and accepts no call with `TENANCY` `multi`.
- [VSA-APP-CONV-3] The agent MUST answer `not-found` for a tenant that is not `active`.
- [VSA-APP-CONV-4] **Methods of the administration interface.** The agent MUST serve, with `{app}` in the place of `{base}/v5`, the methods of [VSA-ADM-FLOW], [VSA-ADM-TASK], [VSA-ADM-DOC], [VSA-ADM-WAL], [VSA-ADM-PRES], [VSA-ADM-ISSUED], [VSA-ADM-REC] and [VSA-ADM-SET-6], for the one tenant of the path. With `ADMIN_INTERFACE` `closed`, the agent MUST also serve here [VSA-ADM-SET-3] to [VSA-ADM-SET-13], with the application as their caller ([VSA-ADM-CONV-9]). In every other case it MUST NOT serve another method of [VSA-ADM-SET]. It MUST NOT serve [VSA-ADM-AUTH] nor [VSA-ADM-SET-2]. A `vsId` of a path or of a body names the tenant of the path: the agent MUST refuse another value with `not-found`.
- [VSA-APP-CONV-5] **What the application may do.** The application is a caller of kind A ([VSA-ADM-SCOPE-3]). It reaches each call that [VSA-APP-CONV-4] serves here and that is open to kind A, and acts on every task bound to no message type ([VSA-ADM-TASK-5]). The agent refuses another task with `not-allowed`. For the settings that [VSA-APP-CONV-4] serves here, the application has the access of kind G. The author of an act of the application is `{ kind: "APPLICATION", id }`, with the `keyId` of the key, or `null` for a call without a key.
- [VSA-APP-CONV-6] Every object of this section has a JSON Schema in `schemas/application.schema.json` ([VSA-ADM-CONV-5]). The methods that this section adds MAY change in a minor release. The methods of [VSA-APP-CONV-4] follow [VSA-ADM-CONV-7].
- [VSA-APP-CONV-7] **Public address.** While `public` of the application access settings of a tenant is `true` ([VSA-ADM-SET-13]), the agent MUST serve the interface of this section for that tenant at its public address as well: each path of this section, under the origin of the tenant followed by `/application`. The limits of [VSP-API-10] apply there. A call at the public address carries an application key of the tenant in `Authorization: Bearer` ([VSA-APP-CONV-2]), whatever `TENANCY`: the agent MUST refuse a call without a key with `unauthenticated`. This rule alone states what proves a call at the public address. While `public` is `false`, the agent MUST answer `404` on these paths.

### [VSA-APP-CHAN] Channels

- [VSA-APP-CHAN-1] **Model.** A channel is the trusted channel of a tenant with one peer ([VSA-CHAN-3]). Its fields: `channelId`, `peer` (as in [VSA-ADM-FLOW-1]), `state` (`ESTABLISHED`, `NOT_CONNECTED`, `TERMINATED`), `verification` (`{ result, at }`, with `result` in `PENDING`, `VERIFIED`, `FAILED`: the peer verification of [VSA-CHAN-2]), `invitationId` (the invitation whose acceptance opened the channel, else `null`), `createdAt`, `lastMessageAt`.
- [VSA-APP-CHAN-2] **listChannels.** `GET {app}/channels`. Query: `state`, `kind` (`SERVICE`, `USER_AGENT`), `peer` (a DID), `invitationId`, `limit`, `cursor`. Order: `lastMessageAt` descending. **getChannel.** `GET {app}/channels/{channelId}`.
- [VSA-APP-CHAN-3] **terminateChannel.** `POST {app}/channels/{channelId}/terminate`. Answer `200`: the channel, `TERMINATED`. The agent closes the channel as [VTB-DC-CHAN-9] states: it sends the problem report of that rule, and then rejects every message of the peer on the channel. A peer that cannot be reached does not fail the call. An exchange with that peer continues only over a new channel ([VT-PROTO-7]).
- [VSA-APP-CHAN-4] **deleteChannel.** `DELETE {app}/channels/{channelId}`. Query: `notify` (boolean, default `true`: the agent first sends the problem report of [VTB-DC-CHAN-9]). Answer `204`. `state-conflict` while a flow of the channel is not final. The flows of the channel keep its `channelId`.
- [VSA-APP-CHAN-5] The agent MUST send a message of an application protocol ([VSA-APP-MOD]) only on an `ESTABLISHED` channel whose peer is `VERIFIED`, and MUST refuse the call with `state-conflict` otherwise ([VT-PROTO-5]). It MUST discard and count ([VSA-OBS-2]) a message of an application protocol that it receives from a peer that is not `VERIFIED`.

### [VSA-APP-INV] Invitations

- [VSA-APP-INV-1] **Model.** An invitation: `invitationId`, `state` (`CREATED`, `ACCEPTED`), `reusable`, `invitation` (the object of [VSA-PUB-INV-1]), `shortUrl` ([VSA-PUB-INV-2]), `flowId` (the flow the invitation was created for, else `null`), `acceptances[]` (each `{ channelId, reused, acceptedAt }`, with `reused` true when the peer accepted on a channel it held), `createdAt`. A single-use invitation has at most one acceptance. A reusable invitation stays `ACCEPTED` and records each acceptance.
- [VSA-APP-INV-2] **createInvitation.** `POST {app}/invitations`. Body: OPTIONAL `reusable` (default `false`), `goal`, `goalCode`. Answer `201`: the invitation. The application puts `invitation` or `shortUrl` in a link or in a QR code.
- [VSA-APP-INV-3] **listInvitations.** `GET {app}/invitations`. Query: `state`, `reusable`, `channelId` (a channel of `acceptances`), `limit`, `cursor`. Order: `createdAt` descending. **getInvitation.** `GET {app}/invitations/{invitationId}`. **deleteInvitation.** `DELETE {app}/invitations/{invitationId}`, answer `204`: the agent accepts the invitation no more ([VSA-CHAN-7]), and a channel it opened keeps its `invitationId`. `state-conflict` for the invitation of a flow that is not final.
- [VSA-APP-INV-4] **referPeer.** `POST {app}/channels/{channelId}/referrals`. Body: `did`, OPTIONAL `label`, `imageUrl`, `goal`, `goalCode`. Answer `202`: `{ messageId }`. The agent sends to the peer an invitation whose `from` is `did`, as the one item of a `share-media` message of `https://didcomm.org/media-sharing/1.0`: the attachment has the media type `application/didcomm-plain+json` and holds the invitation in `data.json`; `label` is the `description` of the message and the `metadata.title` of the item, and `imageUrl` its `metadata.icon`. The agent keeps no record, does not resolve `did`, and MUST be able to send this message when it does not serve the Media Sharing module.

### [VSA-APP-FLOW] Flows with user agents and wallets

- [VSA-APP-FLOW-1] In **requestCredential**, **offerCredential** and **requestPresentation** served here, the peer (`issuer` or `peer`) takes one of the forms of this table. **requestCredential** accepts the first two only. A flow started in one of the last two forms has no peer yet: its `status` is `WAITING_PEER`, its `peer` is `null`, and its `link` says what a peer opens to join it ([VSA-ADM-FLOW-1]).

| Form | Peer of the flow | `link.kind` |
|---|---|---|
| A DID | A service, as in [VSA-ADM-FLOW] | None |
| `{ "channelId": … }` | The peer of that channel, a service or a user agent. `state-conflict` when the channel is not `ESTABLISHED` | None |
| `{ "invitation": { … } }`, with OPTIONAL `goal`, `goalCode` | The peer that accepts a single-use invitation that the agent creates for the flow ([VSA-APP-INV]) | `INVITATION` |
| `{ "wallet": { } }` | A wallet of OpenID4VC ([VSA-VTI-OID]) | `OPENID4VCI` for an issuance, `OPENID4VP` for a presentation |

- [VSA-APP-FLOW-2] `link.expiresAt` is the end of `offerValidity` for an issuance, and the end of `requestValidity` for a presentation ([VSA-ADM-SET-4]). A flow that no peer joins before that date ends as [VSA-VTI-ISS-4] and [VSA-VTI-PRES-1] state, and the agent answers its link with `404`.
- [VSA-APP-FLOW-3] The agent MUST verify a user agent by its User Agent credential before it sends it an offer, a request or a message of an application protocol, MUST report the flow with a `peer` of kind `USER_AGENT`, and MUST name the entry of the vendor of the user agent in each record it makes for the exchange ([VS-CONN-VUA]). The issuance of a User Agent credential is the exception ([VSA-VTI-ISS-5]): the user agent holds no such credential yet, and the record names the `ISSUER` entry of the tenant for the User Agent schema ([MOD-AC-MSG-10]).
- [VSA-APP-FLOW-4] With the form `wallet`, **offerCredential** requires `offer`, with `claims` and `validUntil`. The agent MUST refuse with `invalid-content` a schema that [VSA-VTI-OID-1] does not allow, and every call in this form while the OpenID4VC capability of the tenant is off ([VSA-ADM-SET-9]). `link.url` is the credential offer URI or the authorization request URI.

### [VSA-APP-MOD] Application protocol modules

- [VSA-APP-MOD-1] An application protocol ([VT-PROTO-5]) that the agent carries over the trusted channel is a module, with a path family under `{app}/didcomm`. The agent MUST serve the modules marked REQUIRED in this table, MAY serve the others, and MUST answer every path of a module it does not serve with `not-found`.

| Module | Path segment | Protocol | Requirement |
|---|---|---|---|
| Basic Messages | `basic-messages` | `https://didcomm.org/basicmessage/2.0` | REQUIRED |
| Discover Features | `discover-features` | `https://didcomm.org/discover-features/2.0` | REQUIRED |
| Receipts | `receipts` | `https://didcomm.org/receipts/1.0` | OPTIONAL |
| Reactions | `reactions` | `https://didcomm.org/reactions/1.0` | OPTIONAL |
| User Profile | `user-profile` | `https://didcomm.org/user-profile/1.0` | OPTIONAL |
| Media Sharing | `media-sharing` | `https://didcomm.org/media-sharing/1.0` | OPTIONAL |
| Calls | `calls` | `https://didcomm.org/calls/1.0` | OPTIONAL |
| Action Menu | `action-menu` | `https://didcomm.org/action-menu/1.0` | OPTIONAL |
| Question Answer | `question-answer` | `https://didcomm.org/questionanswer/1.0` | OPTIONAL |
| MRTD | `mrtd` | `https://didcomm.org/mrtd/1.0` | OPTIONAL |
| Extension modules | The segment each one reports | The protocol each one reports | OPTIONAL |

- [VSA-APP-MOD-2] **listProtocols.** `GET {app}/didcomm/protocols`. Answer: an array, not a page, of `{ module, protocols[] }`: the path segment and the protocol URIs of every module the installation serves.
- [VSA-APP-MOD-3] **Sending.** Each call of this table is a `POST` whose body carries `channelId` and the fields the table names. Answer `202`: `{ messageId }`, the identifier of the message sent. Errors: `not-found` when no channel has that id; `state-conflict` as [VSA-APP-CHAN-5] states. `parentThreadId`, where a call accepts it, is sent as the parent thread (`pthid`) of the message. `threadId` names the thread of the message that the call answers.

| Call | Path after `{app}/didcomm` | Fields, beside `channelId` |
|---|---|---|
| **sendBasicMessage** | `/basic-messages` | `content`; OPTIONAL `parentThreadId` |
| **sendReceipts** | `/receipts` | `receipts[]`: `{ messageId, state, timestamp }`, with `state` in `created`, `submitted`, `received`, `viewed`, `deleted` |
| **sendReactions** | `/reactions` | `reactions[]`: `{ messageId, emoji, action, timestamp }`, with `action` `react` or `unreact` |
| **sendProfile** | `/user-profile/send` | OPTIONAL `profile` (`displayName`, `displayPicture`, `displayIcon`, `description`, `preferredLanguage`), `sendBackYours`, `threadId`, `parentThreadId` |
| **requestProfile** | `/user-profile/request` | OPTIONAL `query[]`: the profile fields asked |
| **shareMedia** | `/media-sharing` | `items[]`: `{ id, uri, json, mimeType, fileName, description, byteCount, ciphering, metadata }`; OPTIONAL `description`, `parentThreadId` |
| **offerCall** | `/calls` | `callType` (`audio`, `video`, `service`), `parameters`; OPTIONAL `description`, `offerStartTime`, `offerExpirationTime` |
| **acceptCall** | `/calls/accept` | `threadId`, `parameters` |
| **rejectCall**, **endCall** | `/calls/reject`, `/calls/end` | `threadId` |
| **sendMenu** | `/action-menu` | `menu`: `title`, `description`, `options[]`, each `{ name, title, description, disabled, form }`, with `form` `{ description, submitLabel, params[] }` |
| **sendQuestion** | `/question-answer` | `question`, `validResponses[]` (each `{ text }`); OPTIONAL `detail` |
| **requestMrz** | `/mrtd/request-mrz` | OPTIONAL `parentThreadId` |
| **requestEmrtdData** | `/mrtd/request-emrtd` | OPTIONAL `parentThreadId`: the thread of the MRZ exchange that the request follows |
| **queryFeatures** | `/discover-features` | `queries[]`: `{ featureType, match }` |

- [VSA-APP-MOD-4] **listBasicMessages.** `GET {app}/didcomm/basic-messages`. Query: `channelId`, `role` (`SENDER`, `RECEIVER`), `limit`, `cursor`. Order: `createdAt` descending. A message: `messageId`, `channelId`, `role`, `content`, `threadId`, `parentThreadId`, `sentAt`, `createdAt`. The agent keeps one record per basic message sent and received. No other module keeps a record that this interface returns.
- [VSA-APP-MOD-5] **Media.** An item of **shareMedia** carries exactly one of `uri` and `json`: the agent sends `uri` as the `data.links` of the attachment of the item and `json` as its `data.json`, and refuses another item with `invalid-content`. An item with `json` MUST NOT carry `ciphering`. The agent delivers an item it receives in the same shape, does not interpret its `json`, and ignores an item whose attachment holds neither.
- [VSA-APP-MOD-6] **Profile.** The agent stores a profile per tenant. Its default values come from the claims of the Service credential of the tenant: `name` as `displayName`, `description` as `description`, `logoUri` as `displayPicture`. **sendProfile** without `profile` sends the stored profile, and answers `state-conflict` when the tenant has none.
- [VSA-APP-MOD-7] **Travel documents.** The agent parses and verifies each travel document it receives, the Document Security Object against the master list of `MRTD_MASTER_LIST_CSCA_LOCATION`, and delivers the result, not the message, in the events of [VSA-APP-EVT-1]. `mrzData.parsed` holds `format`, `fields` and `valid`. `dataGroups.parsed` holds the decoded fields and `valid`, and `dataGroups.verification` holds `authenticity`, `integrity` and `details`. A peer that can read the chip of a document discloses the capability `mrtd.emrtd-read-support` with the value `true` ([VSA-APP-MOD-8]). The agent does not check that capability before it sends a request.
- [VSA-APP-MOD-8] **Features.** The agent MUST answer a feature query of a peer with the features of the modules it serves. It sends a query only on a call of **queryFeatures**. A feature of `features[]` ([VSA-APP-EVT-1]) has `featureType`, `id`, and `roles` for a protocol or `value` for a capability.
- [VSA-APP-MOD-9] **Extension modules.** An installation MAY serve other application protocols. Each one is a module under `{app}/didcomm/{module}`, listed by **listProtocols**. A call that sends a message is `POST {app}/didcomm/{module}/{action}` and follows [VSA-APP-MOD-3]. Each message received is an event `didcomm.{module}.{message}-received` ([VSA-APP-EVT-1]). The specification that the protocol URI names defines the messages of such a module.

### [VSA-APP-AC] AnonCreds objects

- [VSA-APP-AC-1] The agent manages the AnonCreds objects of a tenant itself ([VSA-PUB-AC-1]). It creates the credential definition of a credential schema when the tenant first issues an AnonCreds credential under it, and creates and fills the revocation registries and their status lists as it issues. No call creates, fills or deletes a revocation registry or a status list, and no call deletes or exports a credential definition ([VSA-PUB-AC-3], [VSA-SEC-1]).
- [VSA-APP-AC-2] **listCredentialDefinitions.** `GET {app}/anoncreds/credential-definitions`. Query: `schemaId`, `limit`, `cursor`. Order: `createdAt` descending. A definition: `credentialDefinitionId`, `schemaId`, `revocable`, `createdAt`.
- [VSA-APP-AC-3] **createCredentialDefinition.** `POST {app}/anoncreds/credential-definitions`. Body: `schemaId`. Answer `200`: the credential definition of the tenant for that schema, which the agent creates when the tenant has none. The application calls it to prepare a definition before a first issuance. Errors: `invalid-content` when the schema does not declare the AnonCreds container; `state-conflict` when the ecosystem of the schema publishes no AnonCreds schema yet ([VSA-PUB-AC-2]); `unavailable` when the agent cannot read it.
- [VSA-APP-AC-4] Every credential definition the agent creates supports revocation. The application revokes an AnonCreds credential, as any other, with **revokeIssuedCredential** ([VSA-ADM-ISSUED-3]).

### [VSA-APP-EVT] Events and webhook

- [VSA-APP-EVT-1] Beside the events of [VSA-ADM-REC-3], the agent records for the application the events of this table. Each one carries `data`. The agent MUST return them in **listEvents** served here ([VSA-APP-CONV-4]), and MUST NOT return them through the administration interface.

| `type` | When | `data` |
|---|---|---|
| `channel.opened`, `channel.state` | A channel is created; its `state` or its `verification` changes | The channel ([VSA-APP-CHAN-1]) |
| `invitation.accepted` | A peer accepts an invitation | The invitation ([VSA-APP-INV-1]) |
| `didcomm.basic-messages.message-received` | A basic message arrives | The message ([VSA-APP-MOD-4]) |
| `didcomm.receipts.message-receipts-received` | A `message-receipts` message arrives | `channelId`, `receipts[]` |
| `didcomm.reactions.message-reactions-received` | A `message-reactions` message arrives | `channelId`, `reactions[]` |
| `didcomm.user-profile.profile-received` | A `profile` message arrives | `channelId`, `threadId`, `parentThreadId`, `profile`, `sendBackYours` |
| `didcomm.user-profile.request-profile-received` | A `request-profile` message arrives | `channelId`, `threadId`, `parentThreadId`, `query[]` |
| `didcomm.media-sharing.share-media-received` | A `share-media` message arrives | `channelId`, `threadId`, `parentThreadId`, `description`, `items[]` |
| `didcomm.media-sharing.request-media-received` | A `request-media` message arrives | `channelId`, `threadId`, `parentThreadId`, `description`, `itemIds[]` |
| `didcomm.calls.call-offer-received` | A `call-offer` message arrives | `channelId`, `threadId`, `callType`, `parameters`, `description`, `offerStartTime`, `offerExpirationTime` |
| `didcomm.calls.call-accept-received` | A `call-accept` message arrives | `channelId`, `threadId`, `parameters` |
| `didcomm.calls.call-reject-received`, `didcomm.calls.call-end-received` | A `call-reject` or a `call-end` message arrives | `channelId`, `threadId` |
| `didcomm.action-menu.menu-request-received` | A `menu-request` message arrives | `channelId`, `threadId` |
| `didcomm.action-menu.perform-received` | A `perform` message arrives | `channelId`, `threadId`, `name`, `params` |
| `didcomm.question-answer.answer-received` | An `answer` message arrives | `channelId`, `threadId`, `response` |
| `didcomm.mrtd.mrz-data-received` | An `mrz-data` message arrives | `channelId`, `threadId`, `mrzData` (`raw`, and `parsed`: `format`, `fields`, `valid`) |
| `didcomm.mrtd.emrtd-data-received` | An `emrtd-data` message arrives | `channelId`, `threadId`, `dataGroups` (`raw`, `parsed`, `verification`) |
| `didcomm.mrtd.problem-report-received` | A problem report of the MRTD protocol arrives | `channelId`, `threadId`, `parentThreadId`, `reason` (`e.p.mrz-refused`, `e.p.emrtd-refused`, `e.p.mrz-timeout`, `e.p.emrtd-timeout`) |
| `didcomm.discover-features.disclose-received` | A `disclose` message answers a query of the tenant | `channelId`, `threadId`, `features[]` |

- [VSA-APP-EVT-2] **Webhook.** The agent delivers each event of a tenant that its notification settings select ([VSA-ADM-SET-7]) to the `webhook` of those settings, as a `POST` with the event as JSON body and a `Verana-Signature` header: the HMAC-SHA256 of the body with `secret`, in hexadecimal. A status other than `2xx` is a failure: the agent tries again, with an exponential delay, for 24 hours. A consumer discards a repeated delivery by the `position` of the event.
- [VSA-APP-EVT-3] A delivery MUST NOT delay the processing of a message, of a flow or of a call. An event is a notice: the application reads the object it names for its content, except for the events of [VSA-APP-EVT-1], which carry their content.

## [VSA-VPR] Registry and Indexer

*What a tenant writes on the registry, through its VS account, and what the installation reads.*

### [VSA-VPR-TX] Transactions

- [VSA-VPR-TX-1] The agent signs, with the VS account of a tenant, these messages of the registry and no other: Record Credential Issuance ([MOD-AC-MSG-10]), Record Credential Presentation ([MOD-AC-MSG-16]), Validate Onboarding ([MOD-AC-MSG-3]), Trigger Resolver ([MOD-AC-MSG-15]), Revoke Digest ([MOD-DI-MSG-2]). Each carries `corporation`, set to the `policy_address` of the Corporation of the tenant ([IDX-CO-QRY-1]), and `signer`, set to the VS account. In a record of an exchange, the agent derives the issuer reference and the verifier reference through an indexer ([IDX-EX-QRY-3]). It sets `vua_issuer_accreditation_id` when the peer is a user agent ([VSA-APP-FLOW-3]). It sets `credential_valid_until` to the end of validity of the credential when the schema anchors a revocable digest. When the service entry of the tenant carries a `fee_spend_limit` that is not empty ([IDX-VS-QRY-1]), the agent names the `policy_address` of the Corporation as fee granter of the transaction, and gives `fee_granted` `true` to the check of the message ([VSA-VPR-PRE-1]); the VS account pays the network fee otherwise. The other parameters are those that the VPR spec gives for the message.
- [VSA-VPR-TX-2] The agent MUST send a message only when the registry shows the VS account of the tenant authorized for its type, and MUST open an `ONBOARDING_SIGN_VALIDATION` task instead of Validate Onboarding when it is not. Every other message type it cannot send blocks the flow with `VS_ACCOUNT`. [VSA-VPR-TX-10] states the case of a message that belongs to no flow.
- [VSA-VPR-TX-3] One queue and one sender per VS account. The agent MUST send the messages of an account in the order of the queue, and MUST set `max_trust_fees` on each Record Credential Issuance and each Record Credential Presentation to `fees.trust_fees` of the pre-check ([VSA-VPR-PRE-3]), rounded up to an integer.
- [VSA-VPR-TX-4] The agent MUST set a timeout height on each transaction. It MUST confirm each transaction by its hash through an indexer ([IDX-INDEXER-QRY-9]), and MUST read the record it created ([IDX-EX-QRY-1], [IDX-AC-QRY-1], and [IDX-DI-QRY-3] for the anchoring of a digest), before it moves the flow on, and MUST record the hash and the outcome in the timeline. A transaction is lost when an indexer whose `history_complete` is `true` ([IDX-INDEXER-QRY-2]) answers `UNKNOWN` for it, with a `block_height` at or above the timeout height. The agent MUST then send its messages again ([VSA-VPR-TX-9]).
- [VSA-VPR-TX-5] When a transaction fails, the agent MUST run the pre-check again for each of its messages. A message that the pre-check refuses blocks its flow with the reason of [VSA-VPR-PRE-1]. A message that the pre-check allows blocks its flow with `TRANSACTION` when it was the only message of the transaction, and is sent again as [VSA-VPR-TX-8] states when it was not. A message of a flow that ended is dropped from the queue.
- [VSA-VPR-TX-6] The agent MUST send Trigger Resolver for the service entry of a tenant after each change of the DID Document of the tenant: a verification method, a service entry, and a Linked Verifiable Presentation or a VTJSC that is added, replaced or removed ([VS-REQ-7], [VT-ECOSYSTEM-DIDDOC]). The agent MUST send it again when the trust resolution of the tenant through an indexer ([IDX-VT-QRY-1]) reports as not yet valid a credential that the tenant publishes and that is valid by the clock of the agent.
- [VSA-VPR-TX-7] The agent reads from the node the account number and the sequence of each VS account, and the gas estimate of a transaction it prepares. An indexer serves every other read of the registry that this document requires ([VSA-VPR-PRE-2], [VSA-VPR-READ-3]). This document does not forbid another read of the node.
- [VSA-VPR-TX-8] When the queue of an account holds several messages, the agent MUST put several of them in one transaction. The pre-check answers for one message alone: the agent MUST add the `fees.debit` of the messages of one transaction, and MUST put in it only messages whose sum the `budget` of their service entry and the spendable balance of the funding account cover. It MUST set a gas limit that the cap of the transaction allows: the sum, over its messages, of the cap of each message type ([NET-FEE-3]). It MUST put in one transaction only messages whose service entries agree on the fee grant ([VSA-VPR-TX-1], [AUTHZ-CHECK-4]): all with a `fee_spend_limit` that is not empty, and the Corporation as fee granter, or all without. When a transaction of several messages fails, the agent MUST send each message that the pre-check still allows in a transaction of its own, so that a message blocks only its own flow.
- [VSA-VPR-TX-9] **An issuance record sent again.** A Record Credential Issuance that carries a `credential_digest` makes that digest public when the agent sends it. Before the agent sends such a message again, after a transaction that failed or that is lost ([VSA-VPR-TX-4], [VSA-VPR-TX-5], [VSA-VPR-TX-8]), it MUST change the content of the credential, for instance its `id`, MUST sign the credential again, and MUST send the digest of the new credential ([VT-CRED-W3C], [MOD-DI-MSG-2]). The credential is not yet delivered: the holder receives only the credential whose digest the registry anchored.
- [VSA-VPR-TX-10] **A message outside a flow.** A Trigger Resolver ([VSA-VPR-TX-6]) and the Revoke Digest of a revocation ([VSA-ADM-ISSUED-3]) belong to no flow. The agent runs the pre-check for each one ([VSA-VPR-PRE-1]). When it cannot send a Trigger Resolver, it MUST report the reason in `resolver` of the service ([VSA-ADM-WAL-1]), with a `block` in the form of [VSA-ADM-BLOCK-1], and MUST record `service.condition`. When it cannot send a Revoke Digest, it MUST report the reason in `revocation` of the credential ([VSA-ADM-ISSUED-1]), and MUST record `credential.state`. It retries each one as [VSA-ADM-BLOCK-2] states, tries a Revoke Digest again at each repeat of **revokeIssuedCredential** ([VSA-ADM-ISSUED-3]), and clears the member when the transaction executes. The registry also accepts a Trigger Resolver from a member of the group or from a delegate of the Corporation ([MOD-AC-MSG-15]): the agent clears `resolver` when it reads that execution.

### [VSA-VPR-PRE] Pre-checks

- [VSA-VPR-PRE-1] Before it queues a message, the agent MUST ask an indexer whether the registry will accept it, with Check VS Account Message ([IDX-VS-QRY-6]) for the service entry of the tenant. It gives the check the parameters that the message will carry: its type, the schema, the references of the issuer and of the verifier ([VSA-VPR-TX-1]), `vua_issuer_accreditation_id`, `anchored` and the digest of the credential when the message carries one. It gives the `gas_limit` that it intends to set, and `fee_granted` as the transaction will carry it. When `allowed` is `false`, the flow is blocked with the reason this table gives for the first code of `reasons`, except as [VSA-VPR-TX-2] and [VSA-VPR-PRE-5] state. When `allowed` is `null`, the flow is blocked with `UNAVAILABLE`.

| Code of the check | Reason of [VSA-ADM-BLOCK-1] |
|---|---|
| `NGF_BLOCKED` | `NGF_ACCEPTANCE` |
| `EGF_REQUIRED` | `EGF_ACCEPTANCE` |
| `CORPORATION_BARRED`, `BARRED_IN_ECOSYSTEM`, `PARTICIPATION_BARRED`, `COUNTERPARTY_BARRED` | `BARRED`, with the `scope` `CORPORATION`, `ECOSYSTEM`, `PARTICIPATION`, `PEER` |
| `NO_ACCREDITATION`, `VALIDATOR_NOT_ACTIVE` | `NO_ACCREDITATION` |
| `VS_ACCOUNT_NOT_AUTHORIZED` | `VS_ACCOUNT` |
| `BUDGET_EXCEEDED` | `BUDGET` |
| `FEE_ALLOWANCE_EXHAUSTED`, `GAS_LIMIT_EXCEEDED`, `FEE_PAYER_INSUFFICIENT_FUNDS` | `FEES` |
| `INSUFFICIENT_FUNDS` | `FUNDS` |
| `NO_EXCHANGE_RATE` | `EXCHANGE_RATE` |
| Any other code | `TRANSACTION` |

- [VSA-VPR-PRE-2] The agent makes every read of [VSA-VPR-PRE-1] through an indexer.
- [VSA-VPR-PRE-3] The agent MUST take the fees of an exchange from the answer of the check, and MUST NOT compute them itself. `fees.debit` is what the `fees` of a task show, and `fees.trust_fees` gives `max_trust_fees` ([VSA-VPR-TX-3]).
- [VSA-VPR-PRE-4] The agent MUST fill the `data` of a reason ([VSA-ADM-BLOCK-1]) from the answer of the check: `required` from `fees.debit`; `available` and `nextCycleAt` of `BUDGET` from `budget`; `available` and `account` of `FUNDS` from `funding_account`; `payer` from `fee_payer`. It reads what the check does not carry with the methods of the indexer: the version of the network governance framework ([IDX-GF-QRY-5]), the version that an ecosystem requires ([IDX-GF-QRY-6]), and the `kind` of a bar from the trust deposit of the Corporation ([IDX-TD-QRY-1]) or of the participation ([IDX-AC-QRY-2], or [IDX-TD-QRY-4] for a participation without an entry).
- [VSA-VPR-PRE-5] The VT spec states when an exchange needs a record ([VT-PROTO-ISS-3], [VT-DECL-RECORD-1]), and `transaction_required` of the check gives the answer for the tenant. When it is `false` for a Record Credential Issuance or a Record Credential Presentation, the agent MUST NOT send the message, MUST NOT block the flow for a code of that answer, and reports the step that makes the record as `SKIPPED`. For a presentation, the reading of the holder prevails ([VT-DECL-RECORD-3]): when the answer of the holder requires a record or an anchored presentation, the agent MUST make that record, whatever the check answered. It does not end the exchange for that reason. A refusal of the pre-check for that record blocks the flow ([VSA-VPR-PRE-1]).

### [VSA-VPR-READ] Reads and subscriptions

- [VSA-VPR-READ-1] The agent MUST follow, for every tenant it holds, the change stream of an indexer ([IDX-VT-SUB-1]) and its events ([IDX-INDEXER-SUB-1]). It selects its tenants by the VS accounts of the installation (`vsAccounts`, `vs_accounts`), and selects by its identifier (`dids`, `vids`) each tenant whose service entry names none of these accounts, and by the current identifier of that entry each `prepared` tenant whose identifier a service entry reserves ([VSA-LIFE-ROT-6]). A subscription takes at most 10,000 identifiers and 10,000 accounts: the agent opens as many subscriptions as its tenants need. It MUST read the changes of this table. The events deliver no record of an exchange in which a tenant is only the holder: the agent reads that record by its `exchange_id` ([IDX-EX-QRY-1]).

| Change | Read from |
|---|---|
| A service entry of a tenant appears or changes its identifier, or another entry registers the identifier | The channels `identifiers` and `trust` |
| A service entry reserves the identifier of a `prepared` tenant, and the DID Document of that entry changes ([VSA-LIFE-ROT-6]) | The channels `service` and `trust` |
| The VS account of a service entry, its message types or its budget terms change | The channel `service` |
| The Corporation accepts the network governance framework or the governance framework of an ecosystem, or is slashed, repaid, excluded or lifted | The channel `corporation` |
| An accreditation of a tenant, or one under an accreditation of a tenant, is started, validated, renewed, revoked or withdrawn; a participation of a tenant is slashed, repaid, excluded or lifted | The channel `accreditations` |
| A credential schema of an ecosystem that a tenant identifies is created or changed | The channel `ecosystems` |
| A group or a delegate authorization of a Corporation changes | The events |
| An exchange record that a tenant pays for, issues under or verifies under; a digest of a tenant | The events |

- [VSA-VPR-READ-2] The agent MUST act on a change within 60 seconds of the block that carries it, for admission ([VSA-ADM-AUTH-4]), ownership ([VSA-OVR-TEN-4]), a rotation ([VSA-LIFE-ROT-2]), a change of the VS account ([VSA-OVR-TEN-7]), onboarding flows ([VSA-ADM-FLOW-12]), blocked flows ([VSA-ADM-BLOCK-2]) and accreditation notifications ([VT-PROTO-NOTIF-2]).
- [VSA-VPR-READ-3] Every other read uses the methods of the Indexer v5 specification named in this document. The agent MUST try the indexers of `VPR_INDEXER_URLS` in order and MUST report `UNAVAILABLE` when none answers. It MUST treat an indexer whose status carries `is_crawling` `false` ([IDX-INDEXER-QRY-2]) as an indexer that does not answer, with a log line at each change that it reads.
- [VSA-VPR-READ-4] The agent runs trust resolution through an indexer ([IDX-VT-QRY-1]). It MUST run it for each peer verification, for each `ISSUER_NOT_RESOLVED` state and for the identity of a peer in a presentation entry. Wherever the agent returns the names a resolution gave (`identity`), it MUST return the `trusted` value of that resolution with them.
- [VSA-VPR-READ-5] An indexer reports no change that the passing of a date alone causes. The agent MUST compare with its clock each date it relies on: the end of a transition window, the start and the end of an accreditation, the `expiresAtTime` of a trust resolution, the end of validity of a credential, the end of a budget cycle. It MUST act within 60 seconds of that date, as [VSA-VPR-READ-2] states for a change.
- [VSA-VPR-READ-6] After a subscription is interrupted, the agent MUST read the changes it missed ([IDX-VT-QRY-2], [IDX-INDEXER-QRY-6]) from the last block it applied, and MUST apply them in the order of their blocks.

## [VSA-VTI] Verifiable Trust Behaviors

*What the agent does as a Verifiable Service, by the rules of the VT spec and the binding, and what it adds.*

### [VSA-VTI-CONT] Containers

- [VSA-VTI-CONT-1] The agent MUST support the W3C Verifiable Credentials container ([VT-CRED-W3C]) and the AnonCreds container ([VT-CRED-ANON]), for issuance, holding, presentation and verification, in the format each credential schema declares ([VT-DECL]).
- [VSA-VTI-CONT-2] The agent MAY support the SD-JWT VC container ([VT-CRED-SDJWT]) over the trusted channel ([VTB-DC-ISS-SDJWT-1] to -4, [VTB-DC-PRES-SDJWT-1] to -2). The descriptor and the installation object list the containers supported. For a schema that declares a container the agent does not support, the agent refuses with `invalid-content` a call that starts a flow, and ends `FAILED` a flow that a peer starts.
- [VSA-VTI-CONT-3] The agent MUST issue each credential in the format its schema declares, and MUST refuse an offer, a request or a presentation in another format with the error of the binding.

### [VSA-VTI-SIG] Signatures and keys

- [VSA-VTI-SIG-1] **Keys of a tenant.** When the agent prepares a tenant ([VSA-TEN-OPS-2]), it MUST create the keys of this table. Each key is a `Multikey` verification method of the DID Document of the tenant ([VT-SIG-3], [VT-SIG-7]). A key that signs has the encoding of [VT-SIG-10].

| Key | Relationships | Use |
|---|---|---|
| Ed25519 | `assertionMethod`, `authentication` | Each Data Integrity proof with `eddsa-jcs-2022` ([VSA-VTI-SIG-2]), and each JWS of the binding, with `EdDSA` ([VTB-DC-MSG-5]), except the one of [VSA-VTI-SIG-3] |
| P-256 | `assertionMethod`, `authentication` | Each JWT, with `ES256`, and the proof of possession of a holder of an SD-JWT VC ([VSA-VTI-SIG-3]) |
| X25519 | `keyAgreement` | The encryption of the messages of the trusted channel ([VTB-DC-CHAN-3]) |
| ML-DSA-44 or ML-DSA-65 | `assertionMethod`, `authentication` | Each Data Integrity proof, while `DATA_INTEGRITY_CRYPTOSUITE` names the suite of the key ([VSA-VTI-SIG-2]) |

- [VSA-VTI-SIG-2] **Data Integrity proofs.** The agent MUST make each Data Integrity proof with the cryptosuite that `DATA_INTEGRITY_CRYPTOSUITE` names ([VT-SIG-2]): the proof of a credential, of a VTJSC, of a Linked Verifiable Presentation, and of a presentation that a tenant makes as holder. The default is `eddsa-jcs-2022`. An installation MAY name `mldsa44-jcs-2024` or `mldsa65-jcs-2024`. Each tenant then holds the ML-DSA key of that suite: the agent creates it when it prepares a tenant, and at start for a tenant that has none. The key is a new verification method of the DID Document ([VSA-VPR-TX-6]). A proof that the agent made with another suite stays valid, because the key of that suite stays in the DID Document ([VSA-PUB-DID-3]). The agent signs each document with one proof.
- [VSA-VTI-SIG-3] **JWTs.** The agent MUST sign each JWT of this list with `ES256` and the P-256 key of the tenant ([VT-SIG-6]): the Status List Token ([VSA-PUB-VT-4]), the `signed_metadata` ([VSA-PUB-OID-1]), an SD-JWT VC that the tenant issues ([VSA-VTI-OID-3], [VSA-VTI-CONT-2]), the request object of OpenID4VP ([VSA-VTI-OID-4]), and the Key Binding JWT of a presentation that the tenant makes. The `kid` of the JWT is the DID URL of the `Multikey` of that key ([VT-SIG-7]). The `_sd_alg` of an SD-JWT VC that the tenant issues is `sha-256`. When a tenant requests an SD-JWT VC over the trusted channel, the agent MUST make the proof of possession with the P-256 key and `ES256` ([VTB-DC-ISS-SDJWT-1], [VTB-DC-ISS-SDJWT-2]). The issuer binds that key as `cnf`, and the Key Binding JWT of the tenant uses it.
- [VSA-VTI-SIG-4] **Verification.** The agent MUST verify a Data Integrity proof of each cryptosuite of [VT-SIG-2] and a JWT of each algorithm of [VT-SIG-6], whatever the suite that the installation signs with. It MUST verify every proof of a proof set ([VT-SIG-4]). It MUST fail a DID, a proof, a signature or a key that is outside the lists of [VT-SIG], and a JWS of the binding that is outside the list of [VTB-DC-MSG-5]. It MUST fail a proof or a signature at or after the `expires` or the `revoked` of its verification method ([VT-SIG-11]). In the proof of a VTJSC, of a W3C credential and of a Linked Verifiable Presentation, it MUST decide as trust resolution does, without `created`, `expires`, `domain`, `challenge` and `nonce` of the proof ([VT-SIG-5]).
- [VSA-VTI-SIG-5] **End of a key.** On **endKey** ([VSA-ADM-SET-11]), the agent ends a key that signs. It MUST do these steps in order. First, it creates a key of the same type, and signs again with it what the tenant signed with the former key and still uses: its Linked Verifiable Presentations, its VTJSCs at their addresses ([VSA-PUB-VT-5]), its status lists and its `signed_metadata`. It issues again, and records, the Service credential that it issued with the former key ([VSA-VTI-SELF-1]). Second, in one change of the DID Document ([VSA-PUB-DID-2]), it adds the new key as a verification method, adds `revoked`, with the time of the call, to the verification method of the former key ([VT-SIG-11], [CIB-6]), and publishes what it signed again. One Trigger Resolver follows ([VSA-VPR-TX-6]). Third, it offers again each `VALID` credential that the tenant issued with the former key ([VSA-VTI-ISS-10]). It records `service.key`. From the time in `revoked`, what the former key signed does not verify. Between the call and the change of the second step, an issuance and a publication of the tenant wait for that change. When the record of the new Service credential is blocked ([VSA-VTI-SELF-1]), the agent does not wait for it: it makes the change of the second step without the new Service credential, and reports the block. A verification method takes its `expires`, when it has one, at its creation ([TR-2]). For a key of a next identifier, the agent does the first two steps, with the presentations of that identifier ([VSA-LIFE-ROT-2]). For a key of a former identifier, it creates no key: it adds `revoked` to the verification method, publishes the change and sends Trigger Resolver ([VSA-PUB-DID-4]).

### [VSA-VTI-SELF] Self-issued credentials and the essential credentials

- [VSA-VTI-SELF-1] When the Service credential claims of a tenant are set ([VSA-ADM-SET-3]), the agent MUST issue a Service credential ([ECS-SERVICE]) to the identifier of the tenant, record its issuance with an `exchange_id` the tenant chooses, publish it as a Linked Verifiable Presentation and send Trigger Resolver, in one change of the DID Document ([VS-REQ-2], [VSA-PUB-DID-2]). After the record, the agent MUST make on the credential the verifications of a holder at reception ([CIT-3] to [CIT-6]), and MUST store and publish it only when it passes them ([VT-PROTO-ISS-7]). A failure of the record blocks with the mapped reason and leaves the former credential published.
- [VSA-VTI-SELF-2] A tenant presents exactly one Service credential at a time ([VS-REQ-2]). A tenant that issued its Service credential also presents exactly one Organization or Persona credential ([VS-REQ-3]). A tenant whose Service credential comes from another service presents no Organization or Persona credential ([VS-REQ-4], [VSA-VTI-SELF-6]). The agent MUST replace the former one in the DID Document in one change, when the new one is recorded and valid. It MUST NOT publish the two together.
- [VSA-VTI-SELF-3] When a tenant receives a credential of a `PUBLIC` schema that replaces one it publishes, the agent MUST keep it unpublished until its `validFrom`. It MUST then publish it in the place of the former one, in one change, and before the former one expires when the dates allow. It reports the credential as `PENDING_REPLACEMENT` until then. This holds for a renewal by the same issuer and for the credential of another issuer.
- [VSA-VTI-SELF-4] When the agent receives a credential of a `PUBLIC` schema, it MUST publish it once the credential is valid: at reception, or at its `validFrom` when that date is later ([VS-REQ-5], [VT-CRED-W3C-LINKED-VP]). The agent MUST NOT publish a credential that is not yet valid: it reports it as `PENDING_VALIDITY` until then. Trigger Resolver follows each publication ([VSA-VPR-TX-6]). The DID Document of a tenant MUST present none of the credentials of a schema that is not `PUBLIC` ([VT-DECL-MODE-2]).
- [VSA-VTI-SELF-5] The agent MUST emit `credential.expiring` for the identity credential of a tenant at `expiryWarning` before its end of validity, and MUST open no task for it.
- [VSA-VTI-SELF-6] **A Service credential from another service of the Corporation.** A tenant receives it in an issuance flow, as holder ([VSA-VTI-ISS-2]). The agent MUST refuse an offer of a Service credential unless the Corporation of the tenant owns the service entry of the issuer ([CIT-3]). When the tenant stores the credential, the agent MUST publish it in the place of the Service credential that the tenant presents, and MUST remove the Organization or Persona credential of the tenant from the DID Document, in one change ([VS-REQ-4]). As issuer, the agent MUST refuse with `invalid-content` an offer of a Service credential to a service whose entry the Corporation of the tenant does not own. A later `PUT` of the claims ([VSA-ADM-SET-3]) makes the agent issue the Service credential itself, and publish again the Organization or Persona credential that the tenant holds.

### [VSA-VTI-OP] Onboarding

- [VSA-VTI-OP-1] As applicant, the agent MUST open the flow at `op.started` when the registry shows a pending entry of the identifier of a tenant, MUST open the channel with the service of the validator accreditation entry, MUST send the request ([VT-PROTO-OP-1], [VTB-DC-MSG-1]) with the claims and documents it holds or those of the `ONBOARDING_REQUEST` task, and MUST answer each information request as [VSA-ADM-TASK-2] states. A requested schema declared on request is presented by the agent itself; one declared on approval opens a `PRESENTATION_APPROVAL` task in a child flow; a `PUBLIC` one is left to the validator to read.
- [VSA-VTI-OP-2] As validator, the agent MUST accept a request only when the registry shows a pending entry under an accreditation of the tenant whose identifier is the peer of the channel ([VT-PROTO-OP-1]), MUST open `ONBOARDING_REVIEW`, MUST open it again at each `information` of the applicant and at each out-of-band step reported as done ([VSA-ADM-TASK-7]), and on `validate` MUST send Validate Onboarding ([MOD-AC-MSG-3]), wait for its execution, then send the outcome ([VT-PROTO-OP-3]). When a summary is given, the agent MUST give the digest of its bytes, computed with the `digest_algorithm` of the schema ([VTB-DC-MSG-4]), as `onboarding_summary_digest` of Validate Onboarding, and MUST send the summary with the outcome ([VT-PROTO-OP-4]).
- [VSA-VTI-OP-3] For a HOLDER entry, the agent MUST follow the outcome with an issuance flow whose `parentFlowId` is the onboarding flow, in the role the tenant has ([VT-PROTO-OP-5]).
- [VSA-VTI-OP-4] A withdrawal that the registry shows ([MOD-AC-MSG-6]) ends the flow `WITHDRAWN`. The agent then sends the notification of the binding to the validator. The action `withdraw` of a task states that the Corporation makes that withdrawal ([VSA-ADM-TASK-6]).
- [VSA-VTI-OP-5] **Onboarding of the tenant itself.** A pending entry of the identifier of a tenant can be under an accreditation of the same tenant: the tenant is the applicant and the validator. The Corporation starts that onboarding on the registry. For such an entry this rule applies in the place of [VSA-VTI-OP-1], and the agent runs the onboarding inside the tenant ([VT-PROTO-ISS-7]). The agent MUST open one flow, of the role `VALIDATOR`, when the registry shows the entry. The flow has the tenant as `peer`, and `null` as `channel` and `channelId`. Its step `op.received` is done when the flow opens, and its step `op.information` is `SKIPPED`. The agent MUST open an `ONBOARDING_REVIEW` task that accepts `validate` and `refuse`. On `validate` it MUST send Validate Onboarding ([MOD-AC-MSG-3]), and the flow ends `COMPLETED` when the registry shows the entry validated. On `refuse` the flow ends `REFUSED`. After the validation of a HOLDER entry, the issuance flow of [VSA-VTI-OP-3] is a flow of [VSA-VTI-ISS-6]: a flow that waits for the entry proceeds, and the agent opens one at `iss.review` when none waits.

### [VSA-VTI-ISS] Issuance

- [VSA-VTI-ISS-1] As issuer, the agent MUST verify the holder ([VT-PROTO-VERIF]) except as [VSA-VTI-ISS-5] states, MUST check the HOLDER entry when the schema requires one, MUST verify the VTJSC of the schema ([VSA-VTI-ISS-8]), MUST send the offer, and on acceptance MUST record the issuance with Record Credential Issuance ([MOD-AC-MSG-10]) before it delivers the credential, unless the exchange needs no record ([VSA-VPR-PRE-5]) ([VT-PROTO-ISS-1] to [VT-PROTO-ISS-6], [CIB-1] to [CIB-5], [CIB-7]). When the schema is anchored, the record carries the digest of the credential as `credential_digest`. The `exchange_id` of the record is the one the holder gave, in its `issuance-request` or in its `credential-request` ([VT-PROTO-ISS-2], [VTB-DC-ISS-3]). Before its offer, the agent sends the information requests of the `ISSUANCE_REVIEW` task ([VT-PROTO-ISS-1]), and opens that task again at each answer ([VSA-ADM-TASK-7]).
- [VSA-VTI-ISS-2] As holder, the agent MUST verify the issuer on each offer, MUST accept by itself when the policy of the tenant lists the issuer and the schema, and MUST open `ISSUANCE_OFFER` otherwise. It accepts with the `exchange_id` of its request, or with one that it generates when the issuer started ([VT-PROTO-ISS-2]). On reception it MUST verify the credential as [VT-PROTO-ISS-4] states ([CIT-3] to [CIT-6]), MUST store it, MUST publish it as [VSA-VTI-SELF-4] states when its schema is `PUBLIC`, and MUST send the `ack` of the binding ([VTB-DC-ISS-4]).
- [VSA-VTI-ISS-3] A re-issuance carries `replaces` ([VT-PROTO-NOTIF-3]); the agent MUST mark the former credential `replacedBy` on reception, and MUST revoke the former issued credential when the schema has a revocable digest.
- [VSA-VTI-ISS-4] An offer stays open for `offerValidity`; the agent then ends the flow `DECLINED`, and ends the thread of the offer with the problem report of Issue Credential 2.0 ([VTB-DC-ERR-4]). A holder that receives that problem report for an offer ends its flow `DECLINED` ([VSA-ADM-FLOW-2]).
- [VSA-VTI-ISS-5] **A holder that is not yet verified.** When the schema of the flow is an Organization, Persona, Service or User Agent schema, the agent MUST run the flow with a holder that does not yet pass the verification. With that holder it runs the information steps, the issuance request and the issuance of that credential, and nothing else ([VT-PROTO-VERIF-3], [VS-CONN-VS], [VS-CONN-VUA]).
- [VSA-VTI-ISS-6] **Issuance to the tenant itself.** A tenant issues a credential of a `SERVICE` schema to its own identifier when **offerCredential** names that identifier as `peer` ([VT-PROTO-ISS-7], [VSA-ADM-FLOW-8]). The tenant is the issuer and the holder, and the agent runs the issuance inside the tenant, in one flow of the role `ISSUER`. The flow has the tenant as `peer`, and `null` as `channel` and `channelId`. Its step `iss.received` is done at the call, its step `iss.offered` is `SKIPPED`, and its step `iss.delivered` is done when the tenant stores the credential. An `ISSUANCE_REVIEW` task of the flow accepts the action `offer`. The agent generates the `exchange_id`. When the schema requires a HOLDER entry and the tenant holds none that is validated, the flow is `BLOCKED` with `NO_ACCREDITATION` and the role `HOLDER` ([TR-9], [VSA-VTI-OP-5]). The agent MUST record the issuance before the tenant stores the credential, unless the exchange needs no record ([VSA-VPR-PRE-5]). After the record, it MUST make on the credential the verifications of a holder at reception ([CIT-3] to [CIT-6]). It MUST store the credential only when it passes them, and MUST then publish it as [VSA-VTI-SELF-4] states when its schema is `PUBLIC`. A credential that fails them ends the flow `FAILED`. The agent MUST refuse the call with `invalid-content` for a schema that is not a `SERVICE` schema ([VT-DECL-SUBJECT-1]), and for the Service schema, whose claims are set as [VSA-VTI-SELF-1] states.
- [VSA-VTI-ISS-7] **A credential that a tenant issued to itself.** The credential is one of the credentials issued ([VSA-ADM-ISSUED-1]) and one of the credentials held ([VSA-ADM-WAL-2]), under one `credentialId`. A tenant can hold several credentials of one schema that it issued to itself. The agent publishes, replaces and revokes each one alone. A change of state that the tenant makes as issuer applies at once to the credential that it holds, in the place of the `credential-state` message ([VSA-VTI-NOTIF-1]).
- [VSA-VTI-ISS-8] **Verification before issuance.** Before the agent issues a credential, it MUST make for it the verifications of [TR-3] ([CIB-7]). It MUST resolve and verify the VTJSC of the schema before it sends an offer, or before the record when it sends none. It verifies the proof of the VTJSC, the Ecosystem DID as its issuer, the schema entry that it names, and the digest of the JSON Schema. A VTJSC that fails blocks the issuance with the reason `VTJSC` ([VSA-ADM-BLOCK-1]). `cause` says what fails: `NOT_FOUND` when the Ecosystem publishes no VTJSC for the schema, `PROOF`, `ISSUER`, or `SCHEMA` for the entry and the digest. A VTJSC that the agent cannot fetch blocks the issuance with `UNAVAILABLE`. Before the signature, the agent MUST validate against the JSON Schema the credential that it signs, with the subject `id` of that credential ([VSA-ADM-TASK-3]). A credential that fails the validation ends its flow `FAILED`. The agent MUST issue a credential only when it passes these verifications. This rule holds for each issuance: over the trusted channel ([VSA-VTI-ISS-1]), to the tenant itself ([VSA-VTI-ISS-6], [VSA-VTI-SELF-1]), and over OpenID4VCI ([VSA-VTI-OID-3]).
- [VSA-VTI-ISS-9] **Current identifiers.** Before the agent signs a credential, and again before it queues the record of the issuance, it MUST read through an indexer the current identifier of the service entry of the tenant and, when the holder is a service, of the service entry of the holder ([IDX-VS-QRY-1]). The credential names the identifier of the tenant as its issuer, and that of the holder as its subject when the holder is a service. A rotation of one of the two between the offer and the signature voids the offer ([VT-PROTO-ISS-5]): the agent MUST send a new offer in the same exchange, for the current identifiers. A rotation that the agent reads after the signature and before the record makes the agent sign the credential again.
- [VSA-VTI-ISS-10] **Issuing again.** Four events make the agent issue again what a tenant issued: a rotation of its identifier ([VSA-LIFE-ROT-3]), the end of a key ([VSA-VTI-SIG-5]), a confirmed import ([VSA-LIFE-ROT-7]), and the activation of a tenant that a service moved to ([VSA-LIFE-ROT-6]). After a rotation, the steps of this list cover each credential that the tenant issued or received before the rotation, whatever the identifier that it names ([VSA-LIFE-ROT-4]). After the end of a key, they cover what the tenant signed with that key, without step 3. After an import, they cover the records of the archive. After the activation of a tenant that a service moved to, they cover the credentials that the tenant publishes, with steps 1 and 3.
  1. The agent issues again the Service credential of the tenant, when the tenant issued the one that it presents ([VSA-VTI-SELF-1]).
  2. It issues again the VTJSCs of the ecosystems of the tenant, each at its address ([VSA-VTI-VTJSC-1], [VSA-PUB-VT-5]).
  3. For each credential that the tenant holds as subject and that another service issued, it starts an issuance flow of the role `HOLDER` that asks the re-issuance, with `replaces` ([VT-PROTO-NOTIF-3], [VSA-ADM-FLOW-7]).
  4. For each `VALID` credential that the tenant issued over the trusted channel, it starts an issuance flow of the role `ISSUER`. It sends an offer with `replaces`, with the claims and the `validUntil` of that credential ([VT-PROTO-NOTIF-3], [VSA-VTI-ISS-3]). The credentials that the tenant issued to itself are among them ([VSA-VTI-ISS-6]). The application offers again a credential that the tenant issued over OpenID4VCI ([VSA-APP-FLOW-4]).

  The agent starts the flows of the steps 3 and 4 by itself. Each one can be `BLOCKED`, for instance with `BUDGET`, and the agent retries it ([VSA-ADM-BLOCK-2]).

### [VSA-VTI-PRES] Presentation

- [VSA-VTI-PRES-1] As verifier, the agent MUST send the request ([VT-PRES-VS-3], [VTB-DC-MSG-1]). For each credential that the holder answers, the agent MUST record the presentation with Record Credential Presentation ([MOD-AC-MSG-16]) before the holder presents, unless the exchange needs no record ([VSA-VPR-PRE-5]). For a presentation that is not anchored, the agent records it and then sends its presentation request ([VT-PRES-VS-6]). For an anchored presentation, the agent sends its presentation request before any transaction, waits for the digest of the holder, and records exactly that digest as `presentation_digest` ([VT-PRES-VS-9]). The agent MUST verify each presentation that it receives ([VT-PRES-VS-7]) and MUST keep the evidence ([VT-PRES-VS-8]). The presentation request names the claims of the call ([VSA-ADM-FLOW-9]), in the request format of the container of the schema ([VT-PRES-VS-7], [VTB-DC-PRES-FMT]). A schema not answered within `requestValidity` ([VSA-ADM-SET-4]) is `NO_ANSWER`.
- [VSA-VTI-PRES-2] As holder, the agent MUST decide for each schema of a request alone ([VT-PRES-VS-5]). It MUST verify that the verifier may request the schema ([VT-PRES-VS-3], [PRT-3]; for a verifier that is a user agent, [PRB-1]) before any disclosure. For a schema declared on request, it MUST answer by itself with the presentable credential that the tenant received most recently ([VT-PRES-VS-4]). For one declared on approval, it MUST open `PRESENTATION_APPROVAL`. For a `PUBLIC` schema it presents nothing over the channel: the verifier reads the credential in the DID Document of the tenant ([VT-DECL-MODE-1]). The agent MUST give the verifier the same answer for a schema that a person declined, for a schema of which the tenant holds no presentable credential, and for a schema that the verifier may not request ([VT-PRES-VS-5]). It MUST present a credential only after it has verified the record of the presentation ([VT-PRES-VS-6]).
- [VSA-VTI-PRES-3] The agent MUST count each credential that a tenant presents for the `presentedCount` of that credential, and MUST record each request received as an entry of [VSA-ADM-PRES-1].

### [VSA-VTI-NOTIF] Notifications

- [VSA-VTI-NOTIF-1] The agent MUST send `credential-state` on each revocation and each change of validity of a credential it issued. On each `credential-state` that it receives, it MUST verify the state of the held credential on the registry or on the status list, and MUST set `state` from that reading, whatever the message says ([VT-PROTO-NOTIF-1], [VSA-ADM-WAL-3]).
- [VSA-VTI-NOTIF-2] The agent MUST react to an accreditation change it reads from the registry as [VT-PROTO-NOTIF-2] states. When it reads a rotation of the identifier of a tenant ([VSA-LIFE-ROT-2]), it MUST send `service-state` to each peer of a channel of the former identifier, over that channel ([VT-PROTO-NOTIF-4]).

### [VSA-VTI-VTJSC] VTJSC and Linked Verifiable Presentations

- [VSA-VTI-VTJSC-1] A tenant that is an ecosystem issues a VTJSC for each credential schema it creates ([VT-JSON-SCHEMA-CRED-W3C]), publishes it as a Linked Verifiable Presentation ([VT-ECOSYSTEM-DIDDOC]), and publishes its AnonCreds schema when the schema declares the AnonCreds format. The fragment of the entry is the one that [VT-ECS-ECOSYSTEM-DIDDOC] fixes for an essential credential schema: `#vpr-schemas-service-vtjsc-vp`, and the same form with `org`, `persona`, `ua` and `badge`. For another schema it is `#vpr-schemas-<credentialSchemaId>-vtjsc-vp`. The agent MUST issue the VTJSC when it reads the creation of the credential schema on the registry ([VSA-VPR-READ-1]). The JSON Schema of a credential schema does not change on the registry. The agent MUST issue the VTJSCs of an ecosystem again, under the current identifier of the tenant and each at its address ([VSA-PUB-VT-5]), in three cases: after a rotation of the identifier of the tenant, after the end of the key that signed them ([VSA-VTI-SIG-5]), and after the ecosystem moves to the service entry of the tenant ([TR-10], [MOD-ES-MSG-2]).
- [VSA-VTI-VTJSC-2] **Linked Verifiable Presentations.** The agent MUST publish each presented credential of a tenant as [VT-CRED-W3C-LINKED-VP] states, with one `LinkedVerifiablePresentation` entry per credential, signed by an `assertionMethod` key of the identifier. The fragment of the entry is the one that [VT-ECS-CRED] fixes for an essential credential: `#vpr-schemas-service-vtc-vp`, `#vpr-schemas-org-vtc-vp` or `#vpr-schemas-persona-vtc-vp`. For another credential it is `#vpr-schemas-<credentialId>-vtc-vp`. The agent MUST remove the entry and the presentation together when the credential is replaced, revoked or expired. It records `credential.published` at each change of these entries ([VSA-ADM-REC-3]).
- [VSA-VTI-VTJSC-3] **Proofs.** Each Linked Verifiable Presentation that the agent publishes, each W3C credential that it issues and each VTJSC that it issues MUST carry a Data Integrity proof whose `proofPurpose` is `assertionMethod`. The agent MUST make the proof with a key that the DID Document of the tenant lists under `assertionMethod` ([VT-CRED-W3C-LINKED-VP], [VT-CRED-W3C], [VT-JSON-SCHEMA-CRED-W3C]). The cryptosuite of the proof is that of [VSA-VTI-SIG-2]. The proof of a Linked Verifiable Presentation carries no `challenge`. When the agent verifies such a proof, it MUST check the purpose and the relationship, and MUST reject a proof that fails one of the two.

### [VSA-VTI-OID] OpenID4VC

- [VSA-VTI-OID-1] While the OpenID4VC capability of a tenant is on, the agent MUST issue over OpenID4VCI and MUST verify over OpenID4VP, in the SD-JWT VC container ([VT-CRED-SDJWT]), the credentials of the `PERSON` schemas that its settings name (`schemaIds[]`, [VSA-ADM-SET-9]), and only in an exchange that needs no record ([CIB-5], [PRB-5], [VT-PROTO-6]). It MUST refuse another schema or exchange, and MUST report each exchange as a flow whose `peer` is `{ kind: "WALLET" }` ([VSA-APP-FLOW-1]). The protocols are [OpenID4VCI 1.0](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html) and [OpenID4VP 1.0](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html), and the one credential format is `dc+sd-jwt`.
- [VSA-VTI-OID-2] A revocation of a credential issued over OpenID4VCI is published in the status list of the credential ([VSA-PUB-VT-4]).
- [VSA-VTI-OID-3] **Issuance.** The issuer metadata lists one credential configuration per schema that the tenant issues over OpenID4VCI. Its `vct` is the Type Metadata URL of the schema ([VT-CRED-SDJWT-1], [VT-CRED-SDJWT-2]), and its claims are the `credentialSubject` properties of the JSON Schema without `id` ([VT-CRED-SDJWT-9]). A credential offer carries the pre-authorized code grant and the one configuration of the schema of the flow. The agent validates the `claims` of the offer as [VSA-ADM-TASK-3] states, without the `id` of the subject: the key of the wallet binds the holder (`cnf`). The credential carries the identifier of the tenant as `iss`, a `kid` that names an `assertionMethod` key of that identifier ([VT-CRED-SDJWT-6]), `vct#integrity` ([VT-CRED-SDJWT-4]), `exp` at the `validUntil` of the offer, and a `status` claim that names a status list of the tenant.
- [VSA-VTI-OID-4] **Request of the verifier.** The agent MUST send a request of OpenID4VP as a signed request object, which the wallet reads at the request URI. Its `client_id` is `decentralized_identifier:` followed by the identifier of the tenant, and the agent signs it with an `assertionMethod` key of that identifier ([VS-SVC-9]). The request MUST carry a `dcql_query`. The query holds one credential query per schema requested, in the form of [VT-PRES-VS-MSG-3]: its `id` is `cs-<credentialSchemaId>`, and its `claims` are those of the call ([VSA-ADM-FLOW-9]). The query names no issuer. The `nonce` follows [VT-PRES-VS-MSG-2], and the `response_mode` is `direct_post.jwt`.
- [VSA-VTI-OID-5] **Verification.** The agent MUST verify each presentation that it receives over OpenID4VP as [VT-CRED-SDJWT-3] to [VT-CRED-SDJWT-7] state. It MUST reject a presentation whose Key Binding JWT does not carry the `nonce` of the request, or does not carry its `client_id` as `aud`. It reports the result as a presentation received ([VSA-ADM-PRES-3]).
- [VSA-VTI-OID-6] A credential offer URI and an authorization request URI give access to an exchange. The agent MUST NOT write one to a log, and MUST return one only in the `link` of its flow ([VSA-APP-FLOW-4]).

## [VSA-LIFE] Lifecycle

### [VSA-LIFE-INST] The installation

- [VSA-LIFE-INST-1] An installation starts without any identifier. It MUST serve the tenant management interface, or create the standalone tenant, within 60 seconds of its start, whatever the number of tenants it holds.
- [VSA-LIFE-INST-2] With `TENANCY` `single`, the agent creates the tenant `default` at the first start, on `PUBLIC_URL`, with the Corporation given in `CORPORATION_ID`, prepares it as [VSA-TEN-OPS-2] states, and activates it by itself when the registry shows a service entry that names its identifier and its VS account and is owned by that Corporation. It logs the identifier and the VS account at the end of the preparation.
- [VSA-LIFE-INST-3] At each start the agent MUST read the registry for every tenant it holds and MUST apply [VSA-OVR-TEN-4] before it serves it.

### [VSA-LIFE-TEN] A tenant

- [VSA-LIFE-TEN-1] A tenant is in one condition of [VSA-TEN-OPS-1]. The condition is what the agent does with the tenant, and not the state of a hosted service, which the software that manages tenants decides.
- [VSA-LIFE-TEN-2] A `prepared` tenant holds an identifier and its keys. The agent serves the DID Document and the DID log of a `prepared` tenant on its host, and nothing else of that tenant. While a service entry of the Corporation of the tenant reserves its identifier, that document carries the credentials of that service as Linked Verifiable Presentations ([VSA-LIFE-ROT-6]): a resolver that reads the identifier in the block of a rotation to it finds them. The agent serves the other paths and the other interfaces of a tenant only while the tenant is `active`.
- [VSA-LIFE-TEN-3] The identifier of a tenant is created with `DID_METHOD` on the host of the tenant. With `webvh`, the agent holds the update key and the next key of the DID log and publishes the log on activation.
- [VSA-LIFE-TEN-4] An `active` tenant without a Service credential reports `serviceCredential` as `{ blocked: "CLAIMS" }` until its claims are set or until it receives one from another service ([VSA-VTI-SELF-6]); it serves its DID Document and its administration interface.
- [VSA-LIFE-TEN-5] The Corporation rotates the identifier of a tenant on the registry ([MOD-VS-MSG-3]). The agent reads the rotation and applies [VSA-LIFE-ROT].

### [VSA-LIFE-ROT] Rotation of the identifier

- [VSA-LIFE-ROT-1] **Identifiers of a tenant.** A tenant holds its identifier, at most one next identifier, and its former identifiers. Its identifier is the one that its service entry names as `vid`. A next identifier is one that the entry never named as `vid`: the Corporation can reserve it as `reserved_vid` and rotate to it ([MOD-VS-MSG-2], [MOD-VS-MSG-3]). A former identifier is one that the entry named before a rotation. It has a transition window ([TR-10]), and the tenant keeps it until a call discards it ([VSA-TEN-OPS-15]). Each identifier has a host of its own, keys of its own ([VSA-VTI-SIG-1]) and a DID Document. The agent creates a next identifier on a call ([VSA-TEN-OPS-12]) or, with `TENANCY` `single`, from `IDENTIFIER_ORIGINS` ([VSA-LIFE-ROT-8]). The VS account of the tenant is the same for all its identifiers.
- [VSA-LIFE-ROT-2] **Before a rotation.** From the creation of a next identifier, the agent MUST serve its DID Document and its DID log on its host ([VSA-PUB-DID-4]). That document carries the keys of the next identifier, the service entries of the tenant on that host, and each credential that the tenant publishes, as a Linked Verifiable Presentation that a key of the next identifier signs ([VSA-VTI-VTJSC-2]). The agent MUST keep these presentations in step with those of the identifier of the tenant. A resolver that reads the next identifier in the block of a rotation then finds the credentials of the service ([TR-10]). The tenant opens no channel and runs no exchange on a next identifier ([VSA-CHAN-4], [VT-PROTO-8]). The Corporation makes each step of a rotation on the registry. It reads the next identifier of the tenant (`nextVid`, [VSA-ADM-WAL-1]), reserves it on the service entry ([MOD-VS-MSG-2]) and rotates the entry to it ([MOD-VS-MSG-3]). The agent reads the rotation from the registry ([VSA-VPR-READ-1]) and MUST apply it within the time of [VSA-VPR-READ-2].
- [VSA-LIFE-ROT-3] **A rotation to the next identifier.** When the service entry of a tenant rotates to the next identifier of the tenant, that identifier becomes the identifier of the tenant. The identifier that the entry named before becomes a former identifier, with its transition window. The agent MUST then do the steps of this list.
  1. It serves the tenant on the host of its identifier: the public surface and the administration interface. `did`, `host`, `name` and `address` of the tenant object change, and `formerIdentifiers[]` takes the former identifier ([VSA-TEN-OPS-1]). On the host of the former identifier, it serves what [VSA-PUB-DID-4] names.
  2. It goes on publishing the DID Document of the identifier ([VSA-LIFE-ROT-2]), with each credential that the tenant publishes. A credential whose subject is a former identifier matches during the transition window of that identifier ([TR-10], [VT-CRED-W3C-LINKED-VP]). At the end of each window, the agent MUST remove each published credential that has the former identifier of that window as its subject. Trigger Resolver follows each change ([VSA-VPR-TX-6]).
  3. It issues again what the tenant issued, and asks again for what the tenant holds, as [VSA-VTI-ISS-10] states.
  4. It publishes again, under the identifier, the AnonCreds schema of each VTJSC of the tenant ([VSA-PUB-AC-1], [VSA-LIFE-ROT-9]).
  5. It sends `service-state` to its peers ([VSA-VTI-NOTIF-2]) and moves its exchanges to channels of the identifier ([VSA-CHAN-4]).
  6. It emits the fact `tenant.rotated` and records the event `service.identifier`.
- [VSA-LIFE-ROT-4] **A rotation to a former identifier.** The Corporation can reserve a former identifier that the tenant keeps, and rotate the entry to it ([MOD-VS-MSG-2], [MOD-VS-MSG-3]). [VSA-LIFE-ROT-3] applies: the former identifier becomes the identifier of the tenant again, and leaves `formerIdentifiers[]`. The transition window of its earlier holding still ends at its date. A credential that the tenant issued or received during that holding stops matching at that date, although it names the current identifier. The agent therefore issues again, and asks again for, each credential issued or received before the rotation, whatever the identifier that it names ([VSA-VTI-ISS-10]).
- [VSA-LIFE-ROT-5] **A rotation to an identifier that the tenant does not hold.** The identifier of the tenant is then a former identifier of its entry. Until the end of the transition window, and while no other service entry holds that identifier ([VT-PROTO-8]), the agent MUST go on serving the tenant, and MUST send `service-state` to its peers ([VT-CHAN-5], [VSA-VTI-NOTIF-2]). During the window the tenant MUST start no exchange and MUST issue no credential ([VT-PROTO-8], [VT-PROTO-ISS-5]): a flow that needs one is `BLOCKED` with the reason `IDENTIFIER`. The agent MUST complete, over their channels, the exchanges begun before the rotation that need no message of the VS account: a presentation as holder, an onboarding as applicant, the delivery of a credential that is recorded, and a validation that a person signs ([VSA-VPR-TX-2]). When the service entry names another VS account, the agent MUST end `FAILED` each flow that needs a message of the VS account. The agent emits the fact `tenant.rotated` with `held` `false`. At the end of the window it applies [VSA-OVR-TEN-4] and emits the fact `tenant.identifier-lost`. An export of the tenant stays possible ([VSA-TEN-OPS-6]).
- [VSA-LIFE-ROT-6] **A service that moves to another installation.** A service moves by a rotation to the identifier of a tenant prepared in the other installation ([VSA-TEN-OPS-2]), which serves the DID Document of that tenant ([VSA-LIFE-TEN-2]). The `prepared` tenant does across installations what a next identifier does inside one ([VSA-LIFE-ROT-2]). The steps of this list apply.
  1. The Corporation reserves the identifier of the `prepared` tenant on its service entry ([MOD-VS-MSG-2]). The agent finds that entry by its `reserved_vid` ([IDX-VS-QRY-1]).
  2. While the entry reserves the identifier, the agent MUST read the DID Document of the current identifier of the entry, and take each credential that the service publishes there as a Linked Verifiable Presentation ([VT-CRED-W3C-LINKED-VP]): its Service credential, its Organization or Persona credential, and its VTJSCs when it is an ecosystem. It MUST verify each one as a holder does at reception ([CIT-3] to [CIT-6]), and MUST publish each one that passes in the DID Document of the tenant, as a Linked Verifiable Presentation that an `assertionMethod` key of the tenant signs ([VSA-VTI-VTJSC-1], [VSA-VTI-VTJSC-2]). It MUST keep these presentations in step with those of the service until the rotation ([VSA-VPR-READ-1]).
  3. The Corporation puts two messages in one proposal of its group: the rotation of the entry to the identifier of the tenant ([MOD-VS-MSG-3]), and an update of the entry that names the VS account of the tenant, with its message types and its budget ([MOD-VS-MSG-2]). The registry executes the two together. A resolver that reads the identifier of the tenant in the block of the rotation finds the credentials of the service in its DID Document. They name the former identifier as issuer and as subject, and match during its transition window ([TR-10]).
  4. The software that manages tenants activates the tenant with that entry ([VSA-TEN-OPS-5]). The agent then issues the Service credential of the tenant from the claims of the one of step 2, when the service issued that one to itself and no call has set the claims of the tenant ([VSA-ADM-SET-3], [VSA-VTI-SELF-1]), and asks again, from its issuer, for each other credential of step 2 ([VSA-VTI-ISS-10]); it finds the `exchange_id` that `replaces` names by the digest of the credential ([IDX-EX-QRY-2], `credential_digest`). Each presentation of step 2 stays published until the credential that replaces it is published, and at the latest until the end of the window ([VSA-LIFE-ROT-3]).
  5. In the installation that the service leaves, [VSA-LIFE-ROT-5] applies, with another VS account in the entry. The export is made there after the rotation ([VSA-TEN-OPS-6]), and the tenant imports it ([VSA-LIFE-ROT-7]). The import brings the records: the agent then offers again what the service issued.

  Within one installation, a service moves to another host by a next identifier ([VSA-LIFE-ROT-3]).
- [VSA-LIFE-ROT-7] **Import.** A tenant takes the records of the installation that its service left from an archive of that installation ([VSA-DATA-3], [VSA-TEN-OPS-14]). When the agent reads an archive, it MUST verify three things. The `proof` of the manifest verifies with an `assertionMethod` key of the `did` of the manifest, which the agent resolves. The digests of the manifest match the files. The `did` of the manifest is, or was, an identifier of the service entry of the tenant ([IDX-VS-QRY-5]). The agent MUST refuse an archive that fails one of the three. It stores the archive as a `PENDING` import, applies nothing, and records `service.import`. An account that may configure reads what the import will do, and confirms it ([VSA-ADM-SET-10]). On the confirmation, the agent takes from the archive the credentials held, the credentials issued, and each setting of [VSA-ADM-SET-3] to [VSA-ADM-SET-7] and of [VSA-ADM-SET-9] that no call has set on the tenant. A setting that the import sets has the effect of the call that sets it: the agent issues the Service credential of the tenant from the imported claims ([VSA-VTI-SELF-1]). The agent MUST verify each credential held as at its reception ([CIT-3] to [CIT-6]), with [TR-10] for its subject, and MUST store only a credential that passes. A record that the tenant holds stays as it is. The agent then does the steps of [VSA-VTI-ISS-10] for the records of the archive. The flows that are not final stay in the installation that the service left ([VSA-LIFE-ROT-5]).
- [VSA-LIFE-ROT-8] **Standalone.** With `TENANCY` `single`, the one tenant holds an identifier on the origin of `PUBLIC_URL` and one on each origin of `IDENTIFIER_ORIGINS`. The agent creates each identifier at the first start that names its origin, and writes it to its log. The registry decides the role of each one ([VSA-LIFE-ROT-1]): the identifier that the service entry names is the identifier of the tenant, an identifier that the entry named before is a former identifier, and another one is the next identifier. Before a service entry exists, the identifier of `PUBLIC_URL` is the identifier of the tenant ([VSA-LIFE-INST-2]). When the agent starts without the origin of an identifier, it MUST discard that identifier as [VSA-TEN-OPS-13] and [VSA-TEN-OPS-15] state. The agent MUST fail to start, with a log line, in four cases: no variable names the origin of an identifier that the tenant holds and that the service entry names or reserves; no variable names the origin of a former identifier that the tenant holds, within its transition window; no variable names an origin that carries the addresses of [VSA-PUB-VT-5]; two origins hold an identifier that the entry never named. An identifier of the entry that the installation never created is one of another installation ([VSA-LIFE-ROT-5], [VSA-LIFE-ROT-6]), and is no case of this rule. The identifier of an origin that carries these addresses stays a former identifier of the tenant. With `IMPORT_SOURCE`, the agent reads the archive one time, after the preparation of the tenant, and writes the outcome to its log. The import then waits for its confirmation ([VSA-LIFE-ROT-7]). With `EXPORT_DESTINATION`, the agent writes the archive of the tenant to that URL one time, at the first start that names that URL, as **exportTenant** does ([VSA-TEN-OPS-6]), and writes the outcome to its log.
- [VSA-LIFE-ROT-9] **What a rotation changes for other parties.** This list states the consequences that the agent cannot prevent.
  - **Credentials that the tenant issued.** They name the former identifier as their issuer, and match until the end of its transition window ([TR-10]). The agent offers each one again ([VSA-VTI-ISS-10]). A holder that takes no new credential holds one that fails after the window.
  - **Schemas of an ecosystem, W3C and SD-JWT VC.** The addresses of the VTJSCs and of the Type Metadata stay ([VSA-PUB-VT-5]), and the agent issues each VTJSC again at its address. The credentials of the other issuers of the ecosystem keep their references.
  - **Schemas of an ecosystem, AnonCreds.** The identifier of an AnonCreds schema holds the identifier of its publisher. The agent publishes each schema again under the identifier of the tenant ([VSA-LIFE-ROT-3]). Each issuer of the ecosystem makes a credential definition on the new schema, and issues its AnonCreds credentials again within the window.
  - **A move to another installation.** The tenant of the new installation issues the VTJSCs at addresses of its own host ([VSA-PUB-VT-2]). The VTJSCs at the former addresses carry the former identifier, and match until the end of the window. Each issuer of the ecosystem issues its credentials again, with the new addresses, within the window.

## [VSA-DATA] Data and State

- [VSA-DATA-1] Everything the agent holds belongs to one tenant or to the installation. The agent MUST keep, per tenant: its keys, its DID Document and DID log, its credentials held and issued, its flows with their tasks, documents, timeline and data, its presentations and their evidence, its settings, its acts and its events, its status lists and AnonCreds objects, its queue.
- [VSA-DATA-2] A flow and its records are kept for as long as the tenant exists, except what [VSA-ADM-PRES-6] removes after `presentationRetention`: a presentation received, its evidence and the claims disclosed. A document is kept until its flow ends plus `presentationRetention`. An event, a fact and an act are kept for `EVENT_RETENTION`.
- [VSA-DATA-3] The export of a tenant ([VSA-TEN-OPS-6]) is a ZIP archive with one JSON Lines file per kind of record of [VSA-DATA-1] except the keys and the queue, the documents as files under `documents/`, and a `manifest.json`. The name of this format is `vs-agent-5`. The manifest carries `format`, with that name, `tenantId`, `vsId`, `did`, `exportedAt`, `contractVersion`, the digest of each file, and `proof`. `proof` is a Data Integrity proof of the manifest, which the agent makes with an `assertionMethod` key of the identifier `did` ([VSA-VTI-SIG-2]). An agent that imports the archive verifies it ([VSA-LIFE-ROT-7]).
- [VSA-DATA-4] A backup of the installation restores every tenant with its keys. The agent MUST refuse to start when the store and the key store it finds do not belong together, with a log line.

## [VSA-SEC] Security

- [VSA-SEC-1] The agent MUST create every key that it uses, and MUST hold it in `KEY_VAULT_URL` or, with `TENANCY` `single`, encrypted at rest with `KEY_ENCRYPTION_KEY`. It MUST NOT return a private key in any call of any interface.
- [VSA-SEC-2] A session token, a nonce of the wallet login ([VSA-ADM-AUTH-2]), an application key, and each code or secret that the agent creates for an OpenID4VC exchange MUST carry at least 256 bits of secure randomness. The nonce of a presentation request follows its own rule ([VT-PRES-VS-MSG-2]). The agent MUST NOT write one of these values, nor a webhook secret, to a log.
- [VSA-SEC-3] The agent MUST compare every `audience` and every `allowedOrigins` entry as strings, a trailing slash aside, and MUST NOT accept a wildcard.
- [VSA-SEC-4] The agent MUST serve a document as an attachment with `nosniff`, and MUST check on upload that its content has the media type that it declares. It MUST store and return as text a text of a peer or of a caller.
- [VSA-SEC-5] The tenant management interface MUST NOT be reachable from the public network of a tenant, and the application interface only as [VSA-APP-CONV-7] states. The agent MUST refuse a request on either listener whose `Host` is the host of a tenant. `TENANCY_LISTEN` and `APP_LISTEN` are two listeners: the agent MUST fail to start when they are the same. The operator puts `TENANCY_LISTEN` on a network that no application of a tenant reaches.
- [VSA-SEC-6] The agent MUST refuse a URL it is asked to fetch or to call (a `destination`, a `source`, a `url` of an information request, a link of an attachment, a webhook, a discovery document, a `jwks_uri`) whose host resolves to a loopback, link-local or private address, unless `TENANCY` `single` and the operator allows it in `ALLOW_PRIVATE_URLS`. The agent MUST check the address that it connects to, after name resolution ([IDX-VT-FETCH-3]). It MUST apply [IDX-VT-FETCH-2] and [IDX-VT-FETCH-4] to every fetch and every call: `https` only, at most 3 redirects, each one checked again under this rule. It MUST apply the limits of size and time of [IDX-VT-FETCH-5] to each fetch of a DID Document, of a Linked Verifiable Presentation and of a VTJSC. An export and an import follow no redirect ([VSA-TEN-OPS-6], [VSA-TEN-OPS-14]).

## [VSA-OBS] Observability

- [VSA-OBS-1] The agent logs one line per request of each interface with the tenant, the call name, the status and the duration, and no body, no token and no claim.
- [VSA-OBS-2] The agent exposes on a listener of the operator (`METRICS_LISTEN`, OPTIONAL) counters per tenant: flows by type, role and final status; tasks opened and closed; messages received, sent and discarded; transactions sent, failed and confirmed; blocked flows by reason; admission checks; indexer calls by result.
- [VSA-OBS-3] The installation object and the fact `installation.health` report whether the installation is `healthy` ([VSA-TEN-INST-2]). While it is not, `GET /v5/health/ready` answers `503` ([VSA-OBS-4]).
- [VSA-OBS-4] On each internal listener (`TENANCY_LISTEN`, `APP_LISTEN`, `METRICS_LISTEN`), without authentication, `GET /v5/health/live` answers `200` as soon as the listener accepts a connection, whatever the state of an indexer, of the node or of a peer. `GET /v5/health/ready` answers `200` once the installation serves its interfaces ([VSA-LIFE-INST-1]) and has applied the changes of the registry ([VSA-VPR-READ-6]) and is `healthy` ([VSA-TEN-INST-2]), and `503` otherwise. Neither answer carries a detail of a tenant.

## Appendix A: Requirement Index

<!-- generated from the headings and the numbered statements of this document: do not edit by hand -->

| Identifier | Section or statement |
|---|---|
| [VSA-ADM-AUTH-3] | createToken |
| [VSA-ADM-AUTH] | Wallet login |
| [VSA-OVR-DT] | Datetime encoding |
| [VSA-CFG-ENV] | Environment variables |
| [VSA-TEN] | Tenant Management Interface |
| [VSA-ADM-OIDC] | OpenID Connect sign-in |
| [VSA-ADM-REC-4] | listEvents |
| [VSA-TEN-FACTS-3] | stream |
| [VSA-ADM-SET-9] | OpenID4VC |
| [VSA-PUB-OID] | OpenID4VC endpoints |
| [VSA-VTI-OID] | OpenID4VC |
| [VSA-VTI-CONT-2] | statement of [VSA-VTI-CONT] |
| [VSA-APP] | Application Interface |
| [VSA-APP-MOD] | Application protocol modules |
| [VSA-LIFE-ROT-1] | Identifiers of a tenant |
| [VSA-TEN-OPS-5] | activateTenant |
| [VSA-ADM] | Administration Interface |
| [VSA-PUB-DIDCOMM] | Trusted channel endpoint |
| [VSA-VTI] | Verifiable Trust Behaviors |
| [VSA-PUB] | Public Endpoints |
| [VSA-ADM-DESC] | Descriptor |
| [VSA-VPR] | Registry and Indexer |
| [VSA-ADM-CONV-9] | A closed installation |
| [VSA-OVR-TEN] | Tenants, Corporations and accounts |
| [VSA-OVR-TEN-1] | statement of [VSA-OVR-TEN] |
| [VSA-OVR-TEN-2] | statement of [VSA-OVR-TEN] |
| [VSA-OVR-TEN-7] | A next VS account |
| [VSA-OVR-TEN-3] | statement of [VSA-OVR-TEN] |
| [VSA-VPR-TX-1] | statement of [VSA-VPR-TX] |
| [VSA-OVR-TEN-4] | Ownership |
| [VSA-PUB-OPEN-1] | statement of [VSA-PUB-OPEN] |
| [VSA-TEN-OPS-7] | closeTenant |
| [VSA-OVR-TEN-5] | statement of [VSA-OVR-TEN] |
| [VSA-OVR-TEN-6] | statement of [VSA-OVR-TEN] |
| [VSA-SEC-5] | statement of [VSA-SEC] |
| [VSA-ADM-SET-12] | VS account |
| [VSA-VPR-TX-3] | statement of [VSA-VPR-TX] |
| [VSA-CFG] | Installation Configuration |
| [VSA-ADM-SET] | Settings of a tenant |
| [VSA-CFG-ENV-1] | statement of [VSA-CFG-ENV] |
| [VSA-VPR-TX-7] | statement of [VSA-VPR-TX] |
| [VSA-CFG-ENV-4] | statement of [VSA-CFG-ENV] |
| [VSA-VTI-SIG-2] | Data Integrity proofs |
| [VSA-TEN-OPS-10] | A host of its own |
| [VSA-LIFE-ROT-8] | Standalone |
| [VSA-LIFE-ROT-7] | Import |
| [VSA-TEN-OPS-6] | exportTenant |
| [VSA-SEC-6] | statement of [VSA-SEC] |
| [VSA-APP-MOD-7] | Travel documents |
| [VSA-OBS-2] | statement of [VSA-OBS] |
| [VSA-CFG-ENV-2] | statement of [VSA-CFG-ENV] |
| [VSA-CFG-ENV-3] | statement of [VSA-CFG-ENV] |
| [VSA-VPR-READ-3] | statement of [VSA-VPR-READ] |
| [VSA-PUB-HOST] | Host of a tenant |
| [VSA-PUB-HOST-1] | statement of [VSA-PUB-HOST] |
| [VSA-PUB-VT-5] | Addresses that stay |
| [VSA-PUB-HOST-2] | statement of [VSA-PUB-HOST] |
| [VSA-LIFE-TEN-3] | statement of [VSA-LIFE-TEN] |
| [VSA-PUB-HOST-3] | statement of [VSA-PUB-HOST] |
| [VSA-PUB-HOST-4] | statement of [VSA-PUB-HOST] |
| [VSA-PUB-DID] | DID Document and DID log |
| [VSA-PUB-DID-1] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DID-2] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DID-3] | statement of [VSA-PUB-DID] |
| [VSA-VTI-SIG-5] | End of a key |
| [VSA-PUB-DID-4] | Identifiers that are not current |
| [VSA-LIFE-ROT-2] | Before a rotation |
| [VSA-CHAN-4] | Rotation |
| [VSA-PUB-DID-5] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DIDDOC] | Service entries |
| [VSA-PUB-DIDDOC-1] | statement of [VSA-PUB-DIDDOC] |
| [VSA-VTI-VTJSC-2] | Linked Verifiable Presentations |
| [VSA-VTI-VTJSC-1] | statement of [VSA-VTI-VTJSC] |
| [VSA-PUB-OBS] | Onboarding offer |
| [VSA-ADM-SET-6] | Service entries |
| [VSA-PUB-DIDDOC-3] | statement of [VSA-PUB-DIDDOC] |
| [VSA-PUB-AC] | AnonCreds registry resources |
| [VSA-PUB-DIDDOC-2] | statement of [VSA-PUB-DIDDOC] |
| [VSA-ADM-DESC-1] | getDescriptor |
| [VSA-PUB-OPEN] | Open paths |
| [VSA-TEN-INST] | The installation |
| [VSA-PUB-OPEN-2] | statement of [VSA-PUB-OPEN] |
| [VSA-TEN-OPS-9] | statement of [VSA-TEN-OPS] |
| [VSA-PUB-DIDCOMM-1] | statement of [VSA-PUB-DIDCOMM] |
| [VSA-PUB-DIDCOMM-2] | statement of [VSA-PUB-DIDCOMM] |
| [VSA-PUB-DIDCOMM-3] | statement of [VSA-PUB-DIDCOMM] |
| [VSA-PUB-INV] | Invitations |
| [VSA-PUB-INV-1] | statement of [VSA-PUB-INV] |
| [VSA-PUB-INV-2] | statement of [VSA-PUB-INV] |
| [VSA-PUB-VT] | Verifiable Trust resources |
| [VSA-PUB-VT-1] | statement of [VSA-PUB-VT] |
| [VSA-PUB-VT-2] | statement of [VSA-PUB-VT] |
| [VSA-PUB-VT-3] | statement of [VSA-PUB-VT] |
| [VSA-PUB-VT-4] | statement of [VSA-PUB-VT] |
| [VSA-VTI-SIG-3] | JWTs |
| [VSA-TEN-OPS-15] | discardFormerIdentifier |
| [VSA-TEN-OPS-1] | The tenant object |
| [VSA-PUB-AC-1] | statement of [VSA-PUB-AC] |
| [VSA-PUB-AC-2] | statement of [VSA-PUB-AC] |
| [VSA-PUB-AC-3] | statement of [VSA-PUB-AC] |
| [VSA-PUB-OID-1] | statement of [VSA-PUB-OID] |
| [VSA-VTI-OID-4] | Request of the verifier |
| [VSA-PUB-OID-2] | statement of [VSA-PUB-OID] |
| [VSA-PUB-OID-3] | DPoP |
| [VSA-PUB-OID-4] | Attestations |
| [VSA-VTI-OID-1] | statement of [VSA-VTI-OID] |
| [VSA-PUB-OBS-1] | statement of [VSA-PUB-OBS] |
| [VSA-PUB-OBS-2] | statement of [VSA-PUB-OBS] |
| [VSA-PUB-OBS-3] | statement of [VSA-PUB-OBS] |
| [VSA-ADM-SET-5] | Onboarding offers |
| [VSA-CHAN] | Trusted Channel |
| [VSA-CHAN-1] | statement of [VSA-CHAN] |
| [VSA-VTI-CONT] | Containers |
| [VSA-CHAN-2] | statement of [VSA-CHAN] |
| [VSA-CHAN-3] | statement of [VSA-CHAN] |
| [VSA-LIFE-ROT-3] | A rotation to the next identifier |
| [VSA-CHAN-5] | statement of [VSA-CHAN] |
| [VSA-CHAN-6] | statement of [VSA-CHAN] |
| [VSA-CHAN-7] | statement of [VSA-CHAN] |
| [VSA-APP-INV-1] | Model |
| [VSA-ADM-CONV] | Conventions |
| [VSA-ADM-CONV-1] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-2] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-3] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-4] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-AUTH-4] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-TASK-5] | Who may act |
| [VSA-ADM-SET-1] | statement of [VSA-ADM-SET] |
| [VSA-ADM-AUTH-9] | Wallet login switched off |
| [VSA-ADM-OIDC-2] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-CONV-5] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-7] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-6] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-FLOW] | Flows |
| [VSA-ADM-TASK] | Tasks |
| [VSA-ADM-DOC] | Documents |
| [VSA-ADM-CONV-8] | The tenant of an address |
| [VSA-APP-CONV-4] | Methods of the administration interface |
| [VSA-ADM-CONV-10] | A write sent again |
| [VSA-ADM-FLOW-16] | A start sent again |
| [VSA-ADM-DOC-2] | uploadDocument |
| [VSA-ADM-FLOW-14] | abandonFlow |
| [VSA-ADM-ISSUED-3] | revokeIssuedCredential |
| [VSA-ADM-SET-8] | Application keys |
| [VSA-ADM-TASK-7] | statement of [VSA-ADM-TASK] |
| [VSA-ADM-SCOPE] | Callers and what they reach |
| [VSA-ADM-SCOPE-1] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-SCOPE-2] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-SCOPE-3] | statement of [VSA-ADM-SCOPE] |
| [VSA-APP-CONV-5] | What the application may do |
| [VSA-ADM-SCOPE-4] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-SCOPE-5] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-OIDC-3] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-FLOW-1] | Model |
| [VSA-ADM-TASK-2] | Kinds |
| [VSA-ADM-DESC-2] | statement of [VSA-ADM-DESC] |
| [VSA-ADM-AUTH-1] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-AUTH-2] | createChallenge |
| [VSA-ADM-AUTH-5] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-AUTH-6] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-AUTH-7] | getSession |
| [VSA-ADM-AUTH-8] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-SET-2] | Sign-in |
| [VSA-ADM-OIDC-1] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-OIDC-4] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-OIDC-5] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-FLOW-3] | Steps |
| [VSA-APP-CHAN-1] | Model |
| [VSA-APP-FLOW-1] | statement of [VSA-APP-FLOW] |
| [VSA-ADM-TASK-1] | Model |
| [VSA-ADM-BLOCK] | Blocked flows |
| [VSA-ADM-FLOW-15] | Outcome of a presentation |
| [VSA-ADM-REC-2] | statement of [VSA-ADM-REC] |
| [VSA-ADM-FLOW-2] | Status |
| [VSA-VTI-ISS-4] | statement of [VSA-VTI-ISS] |
| [VSA-ADM-FLOW-4] | listFlows |
| [VSA-ADM-FLOW-5] | countFlows |
| [VSA-ADM-FLOW-6] | getFlow |
| [VSA-ADM-FLOW-7] | requestCredential |
| [VSA-ADM-FLOW-8] | offerCredential |
| [VSA-ADM-TASK-6] | submitTask |
| [VSA-ADM-TASK-3] | Claims |
| [VSA-VTI-ISS-6] | Issuance to the tenant itself |
| [VSA-ADM-FLOW-9] | requestPresentation |
| [VSA-ADM-SET-4] | Policy |
| [VSA-ADM-FLOW-10] | retryFlow |
| [VSA-ADM-FLOW-11] | reportTransaction |
| [VSA-ADM-FLOW-12] | statement of [VSA-ADM-FLOW] |
| [VSA-VTI-OP-5] | Onboarding of the tenant itself |
| [VSA-ADM-FLOW-13] | statement of [VSA-ADM-FLOW] |
| [VSA-VTI-PRES-1] | statement of [VSA-VTI-PRES] |
| [VSA-ADM-PRES-4] | listPresentationsReceived |
| [VSA-ADM-FLOW-17] | completeInformationStep |
| [VSA-VPR-READ-5] | statement of [VSA-VPR-READ] |
| [VSA-ADM-TASK-4] | listTasks |
| [VSA-VTI-OP-4] | statement of [VSA-VTI-OP] |
| [VSA-ADM-TASK-8] | statement of [VSA-ADM-TASK] |
| [VSA-ADM-DOC-1] | statement of [VSA-ADM-DOC] |
| [VSA-ADM-DOC-3] | listDocuments |
| [VSA-ADM-DOC-4] | statement of [VSA-ADM-DOC] |
| [VSA-ADM-BLOCK-1] | statement of [VSA-ADM-BLOCK] |
| [VSA-VPR-PRE] | Pre-checks |
| [VSA-VTI-ISS-8] | Verification before issuance |
| [VSA-ADM-BLOCK-2] | statement of [VSA-ADM-BLOCK] |
| [VSA-ADM-WAL] | The service and its credentials |
| [VSA-ADM-WAL-1] | getService |
| [VSA-LIFE-TEN-1] | statement of [VSA-LIFE-TEN] |
| [VSA-VPR-TX-10] | A message outside a flow |
| [VSA-ADM-WAL-2] | Credential model |
| [VSA-ADM-WAL-3] | statement of [VSA-ADM-WAL] |
| [VSA-ADM-WAL-4] | listCredentials |
| [VSA-ADM-PRES] | Presentations |
| [VSA-ADM-PRES-1] | Made |
| [VSA-VTI-PRES-2] | statement of [VSA-VTI-PRES] |
| [VSA-ADM-PRES-2] | listPresentationsMade |
| [VSA-ADM-PRES-3] | Received |
| [VSA-ADM-PRES-5] | getPresentationEvidence |
| [VSA-ADM-PRES-6] | statement of [VSA-ADM-PRES] |
| [VSA-ADM-ISSUED] | Credentials issued |
| [VSA-ADM-ISSUED-1] | statement of [VSA-ADM-ISSUED] |
| [VSA-ADM-ISSUED-2] | listIssuedCredentials |
| [VSA-ADM-REC-1] | listActs |
| [VSA-ADM-SET-3] | Service credential claims |
| [VSA-VTI-SELF-6] | A Service credential from another service of the Corporation |
| [VSA-VTI-SELF] | Self-issued credentials and the essential credentials |
| [VSA-ADM-SET-7] | Notifications |
| [VSA-ADM-REC-3] | statement of [VSA-ADM-REC] |
| [VSA-APP-EVT-1] | statement of [VSA-APP-EVT] |
| [VSA-APP-EVT-2] | Webhook |
| [VSA-APP-CONV-2] | Application key |
| [VSA-ADM-SET-10] | Import |
| [VSA-ADM-SET-11] | Keys |
| [VSA-VTI-SIG-1] | Keys of a tenant |
| [VSA-ADM-SET-13] | Application access |
| [VSA-APP-CONV-7] | Public address |
| [VSA-ADM-REC] | Acts and events |
| [VSA-TEN-CONV] | Conventions |
| [VSA-TEN-CONV-1] | statement of [VSA-TEN-CONV] |
| [VSA-TEN-CONV-2] | statement of [VSA-TEN-CONV] |
| [VSA-TEN-FACTS] | Facts |
| [VSA-TEN-CONV-3] | statement of [VSA-TEN-CONV] |
| [VSA-TEN-CONV-4] | A call sent again |
| [VSA-TEN-CONV-5] | statement of [VSA-TEN-CONV] |
| [VSA-TEN-INST-1] | getInstallation |
| [VSA-TEN-INST-2] | statement of [VSA-TEN-INST] |
| [VSA-TEN-FACTS-1] | statement of [VSA-TEN-FACTS] |
| [VSA-TEN-OPS] | Operations on a tenant |
| [VSA-TEN-OPS-2] | prepareTenant |
| [VSA-LIFE-TEN-2] | statement of [VSA-LIFE-TEN] |
| [VSA-TEN-OPS-3] | statement of [VSA-TEN-OPS] |
| [VSA-TEN-OPS-4] | getTenant |
| [VSA-LIFE-TEN-4] | statement of [VSA-LIFE-TEN] |
| [VSA-DATA-3] | statement of [VSA-DATA] |
| [VSA-TEN-OPS-8] | discardTenant |
| [VSA-TEN-OPS-11] | getHost |
| [VSA-TEN-OPS-12] | prepareNextIdentifier |
| [VSA-TEN-OPS-13] | discardNextIdentifier |
| [VSA-LIFE-ROT-5] | A rotation to an identifier that the tenant does not hold |
| [VSA-TEN-OPS-14] | importTenant |
| [VSA-TEN-FACTS-2] | listFacts |
| [VSA-APP-CONV] | Conventions and access |
| [VSA-APP-CONV-1] | statement of [VSA-APP-CONV] |
| [VSA-APP-CONV-3] | statement of [VSA-APP-CONV] |
| [VSA-APP-CONV-6] | statement of [VSA-APP-CONV] |
| [VSA-APP-CHAN] | Channels |
| [VSA-APP-CHAN-2] | listChannels |
| [VSA-APP-CHAN-3] | terminateChannel |
| [VSA-APP-CHAN-4] | deleteChannel |
| [VSA-APP-CHAN-5] | statement of [VSA-APP-CHAN] |
| [VSA-APP-INV] | Invitations |
| [VSA-APP-INV-2] | createInvitation |
| [VSA-APP-INV-3] | listInvitations |
| [VSA-APP-INV-4] | referPeer |
| [VSA-APP-FLOW] | Flows with user agents and wallets |
| [VSA-APP-FLOW-2] | statement of [VSA-APP-FLOW] |
| [VSA-APP-FLOW-3] | statement of [VSA-APP-FLOW] |
| [VSA-VTI-ISS-5] | A holder that is not yet verified |
| [VSA-APP-FLOW-4] | statement of [VSA-APP-FLOW] |
| [VSA-APP-MOD-1] | statement of [VSA-APP-MOD] |
| [VSA-APP-MOD-2] | listProtocols |
| [VSA-APP-MOD-3] | Sending |
| [VSA-APP-MOD-4] | listBasicMessages |
| [VSA-APP-MOD-5] | Media |
| [VSA-APP-MOD-6] | Profile |
| [VSA-APP-MOD-8] | Features |
| [VSA-APP-MOD-9] | Extension modules |
| [VSA-APP-AC] | AnonCreds objects |
| [VSA-APP-AC-1] | statement of [VSA-APP-AC] |
| [VSA-SEC-1] | statement of [VSA-SEC] |
| [VSA-APP-AC-2] | listCredentialDefinitions |
| [VSA-APP-AC-3] | createCredentialDefinition |
| [VSA-APP-AC-4] | statement of [VSA-APP-AC] |
| [VSA-APP-EVT] | Events and webhook |
| [VSA-APP-EVT-3] | statement of [VSA-APP-EVT] |
| [VSA-VPR-TX] | Transactions |
| [VSA-VPR-PRE-1] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-TX-2] | statement of [VSA-VPR-TX] |
| [VSA-VPR-PRE-3] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-TX-4] | statement of [VSA-VPR-TX] |
| [VSA-VPR-TX-9] | An issuance record sent again |
| [VSA-VPR-TX-5] | statement of [VSA-VPR-TX] |
| [VSA-VPR-TX-8] | statement of [VSA-VPR-TX] |
| [VSA-VPR-TX-6] | statement of [VSA-VPR-TX] |
| [VSA-VPR-PRE-2] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-PRE-5] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-PRE-4] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-READ] | Reads and subscriptions |
| [VSA-VPR-READ-1] | statement of [VSA-VPR-READ] |
| [VSA-LIFE-ROT-6] | A service that moves to another installation |
| [VSA-VPR-READ-2] | statement of [VSA-VPR-READ] |
| [VSA-VPR-READ-4] | statement of [VSA-VPR-READ] |
| [VSA-VPR-READ-6] | statement of [VSA-VPR-READ] |
| [VSA-VTI-CONT-1] | statement of [VSA-VTI-CONT] |
| [VSA-VTI-CONT-3] | statement of [VSA-VTI-CONT] |
| [VSA-VTI-SIG] | Signatures and keys |
| [VSA-VTI-OID-3] | Issuance |
| [VSA-VTI-SIG-4] | Verification |
| [VSA-VTI-SELF-1] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-ISS-10] | Issuing again |
| [VSA-VTI-SELF-2] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-SELF-3] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-SELF-4] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-SELF-5] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-ISS-2] | statement of [VSA-VTI-ISS] |
| [VSA-VTI-OP] | Onboarding |
| [VSA-VTI-OP-1] | statement of [VSA-VTI-OP] |
| [VSA-VTI-OP-2] | statement of [VSA-VTI-OP] |
| [VSA-VTI-OP-3] | statement of [VSA-VTI-OP] |
| [VSA-VTI-ISS] | Issuance |
| [VSA-VTI-ISS-1] | statement of [VSA-VTI-ISS] |
| [VSA-VTI-ISS-3] | statement of [VSA-VTI-ISS] |
| [VSA-VTI-ISS-7] | A credential that a tenant issued to itself |
| [VSA-VTI-NOTIF-1] | statement of [VSA-VTI-NOTIF] |
| [VSA-VTI-ISS-9] | Current identifiers |
| [VSA-LIFE-ROT-4] | A rotation to a former identifier |
| [VSA-VTI-PRES] | Presentation |
| [VSA-VTI-PRES-3] | statement of [VSA-VTI-PRES] |
| [VSA-VTI-NOTIF] | Notifications |
| [VSA-VTI-NOTIF-2] | statement of [VSA-VTI-NOTIF] |
| [VSA-VTI-VTJSC] | VTJSC and Linked Verifiable Presentations |
| [VSA-VTI-VTJSC-3] | Proofs |
| [VSA-VTI-OID-2] | statement of [VSA-VTI-OID] |
| [VSA-VTI-OID-5] | Verification |
| [VSA-VTI-OID-6] | statement of [VSA-VTI-OID] |
| [VSA-LIFE] | Lifecycle |
| [VSA-LIFE-INST] | The installation |
| [VSA-LIFE-INST-1] | statement of [VSA-LIFE-INST] |
| [VSA-LIFE-INST-2] | statement of [VSA-LIFE-INST] |
| [VSA-LIFE-INST-3] | statement of [VSA-LIFE-INST] |
| [VSA-LIFE-TEN] | A tenant |
| [VSA-LIFE-TEN-5] | statement of [VSA-LIFE-TEN] |
| [VSA-LIFE-ROT] | Rotation of the identifier |
| [VSA-LIFE-ROT-9] | What a rotation changes for other parties |
| [VSA-DATA] | Data and State |
| [VSA-DATA-1] | statement of [VSA-DATA] |
| [VSA-DATA-2] | statement of [VSA-DATA] |
| [VSA-DATA-4] | statement of [VSA-DATA] |
| [VSA-SEC] | Security |
| [VSA-SEC-2] | statement of [VSA-SEC] |
| [VSA-SEC-3] | statement of [VSA-SEC] |
| [VSA-SEC-4] | statement of [VSA-SEC] |
| [VSA-OBS] | Observability |
| [VSA-OBS-1] | statement of [VSA-OBS] |
| [VSA-OBS-3] | statement of [VSA-OBS] |
| [VSA-OBS-4] | statement of [VSA-OBS] |

## Appendix B: Open Points

*This appendix is not normative. It lists what this draft decided alone, for review, and what it needs from others.*

**Decided in this draft, open to review**

1. The agent specification defines the tenant management interface ([VSA-TEN]), with the error types of the administration interface (`urn:verana:vsa:error:`) and with the semantics of the runtime contract of a hosting platform. The platform maps it; the agent specification names no platform. Feature F8 decided the principle. The calls are of this draft.
2. Streams are Server-Sent Events, for the administration interface and for the facts, as the spec inputs state.
3. The tenant chooses the `exchange_id` of its self-issued Service credential ([VSA-VTI-SELF-1]).
4. A token of the wallet login lives at most 12 hours, 1 hour recommended, without renewal, as the hosting provider interface.
5. Stable for the generation: descriptor, wallet login, flows, tasks, documents ([VSA-ADM-CONV-7]).
6. Any admitted account starts a flow and revokes a credential; only kind G configures. A finer rule per delegate message type is not stated.
7. The policy of a tenant has five settings ([VSA-ADM-SET-4]). The retention of presentations received and the validity of a presentation request are two of them.
8. Service entries declared by the owner ([VSA-ADM-SET-6]) are written and read by kind G, and by the application. They are public in the DID Document. A check of the control of an address is not stated. The provider entry of [VSP-DISC-1] is one of them.
9. Notifications are a webhook per tenant ([VSA-ADM-SET-7]) and the event `credential.expiring`; no mail and no push from the agent.
10. The export format is a ZIP of JSON Lines files ([VSA-DATA-3]).
11. Containers: W3C and AnonCreds required, SD-JWT optional, mdoc not covered.
12. Each presentation request that a tenant receives is one entry of the presentations made, with one item per schema requested ([VSA-ADM-PRES-1]). A request that the tenant answers for no schema is an entry too.
13. The application interface ([VSA-APP]) has channels, invitations, flows with their tasks, and application protocol modules. The agent manages the AnonCreds objects and the status lists itself. No call drives an issuance or a presentation message by message.
14. A validation whose applicant is barred blocks with `BARRED` and the scope `PEER` ([VSA-VPR-PRE-1]).
15. The agent puts several messages of a queue in one transaction, adds their debits itself, and sends each message alone after a failure ([VSA-VPR-TX-8]).
16. The agent reads the account number, the sequence and the gas estimate from the node, and an indexer serves every other read. A direct read of the node is not forbidden ([VSA-VPR-TX-7]).
17. An exchange for which the check answers `transaction_required` `false` gets no record ([VSA-VPR-PRE-5]).
18. The agent follows two streams of the indexer, and compares dates with its own clock ([VSA-VPR-READ-1], [VSA-VPR-READ-5]).
19. An application key per tenant authenticates the application ([VSA-APP-CONV-2], [VSA-ADM-SET-8]). With `TENANCY` `multi` a tenant without a key has no application interface. A setting of the tenant, off by default, opens the same interface with the same key at the public address of the tenant, under `/application` ([VSA-ADM-SET-13], [VSA-APP-CONV-7]). One rule states what proves a call at that address.
20. The application is a caller of kind A: it starts every flow, revokes, and acts on the tasks bound to no message type ([VSA-APP-CONV-5]).
21. An invitation is an Out-of-Band invitation of DIDComm Messaging v2, accepted by a parent thread ([VSA-PUB-INV-1], [VSA-CHAN-7]). A tenant keeps one channel per peer, and no second channel with the same peer.
22. Every credential definition the agent creates supports revocation, and no call exports one ([VSA-APP-AC-1], [VSA-APP-AC-4]).
23. Over OpenID4VC the agent uses one credential format (`dc+sd-jwt`), the pre-authorized code grant, a signed request with the identifier of the tenant as client identifier, DCQL as the query language, and the response mode `direct_post.jwt` ([VSA-VTI-OID-1] to [VSA-VTI-OID-6]). This document states no X.509 certificate for a credential or for a request. A setting switches the capability on ([VSA-ADM-SET-9]).
24. A tenant can have a host of its own, given at the preparation ([VSA-TEN-OPS-10]). The agent does not check its control, and answers which hosts it serves ([VSA-TEN-OPS-11]).
25. A call abandons a flow that the tenant started ([VSA-ADM-FLOW-14]), and the installation answers liveness and readiness on its internal listeners ([VSA-OBS-4]).
26. A presentation request names the claims to disclose, over the trusted channel and over OpenID4VP ([VSA-ADM-FLOW-9]). Not stated: a predicate on a claim, which the binding allows for an AnonCreds VTC ([VTB-DC-PRES-ANON-1]).
27. This document specifies the agent in full. An agent that also serves the interfaces of another generation stays conforming ([Conformance targets](#conformance-targets)).
28. A holder can ask a re-issuance and can give held credentials as proofs ([VSA-ADM-FLOW-7]). A verifier asks at most `max` credentials of a schema, and the outcome has one item per credential ([VSA-ADM-FLOW-15]). An abandoned flow sends no message of the Verifiable Trust Protocol ([VSA-ADM-FLOW-14]).
29. The agent finds the tenant of a call of the administration interface from the host, and `vsId` names the same tenant ([VSA-ADM-CONV-8]). The agent refuses a nonce and a session token at an address that did not issue them ([VSA-ADM-SCOPE-2]). Features A8 and A16 decided the principle.
30. A tenant can receive its Service credential from another service of its Corporation, and then presents no Organization or Persona credential ([VSA-VTI-SELF-6]). A new `PUT` of the claims goes back to a self-issued credential.
31. While the registry shows no entry of the Corporation for the identifier of a tenant, the agent refuses its callers and its peers, and keeps its keys, its data and its open paths ([VSA-OVR-TEN-4]). The rule is the same when an entry of another Corporation holds the identifier. Two facts report the loss and the return.
32. The operator of a standalone installation can close the administration interface (`ADMIN_INTERFACE`). The application interface then carries the settings, except the sign-in ([VSA-ADM-CONV-9], [VSA-APP-CONV-4]).
33. A `reference` names at most one flow of a tenant, across the three calls that start a flow. A second call with another body is refused ([VSA-ADM-FLOW-16]).
34. A presentation that fails the verification has the result `INVALID`, and a flow without a valid presentation ends `FAILED` ([VSA-ADM-FLOW-15]). A `PUBLIC` credential that is not yet valid has the presentation value `PENDING_VALIDITY` ([VSA-VTI-SELF-4]).
35. The list of the installation decides which Ecosystems it trusts: the agent does not use an indexer that applies another list ([VSA-CFG-ENV-4]).
36. When the answer of the holder requires a record, the verifier makes it. It does not end the exchange ([VSA-VPR-PRE-5]).
37. Each call of the tenant management interface has a stated answer for a repeat ([VSA-TEN-CONV-4]). An export goes to an `https` URL only ([VSA-TEN-OPS-6]).
38. Before the agent sends again an issuance record that carries a digest, it changes the credential, so that the digest is a new one ([VSA-VPR-TX-9]). The VT spec states this as a SHOULD for a failed transaction; this document states a MUST.
39. The agent answers `not-allowed` to a revocation that no mechanism can make: a W3C credential under a schema that anchors no revocable digest ([VSA-ADM-ISSUED-3]).
40. A tenant issues a credential to itself with **offerCredential** and its own identifier as `peer`, in one flow of the role `ISSUER` ([VSA-VTI-ISS-6]). The credential has one `credentialId` among the credentials issued and the credentials held ([VSA-VTI-ISS-7]). The Service credential keeps its own path ([VSA-VTI-SELF-1]).
41. The onboarding of a tenant under its own accreditation is one flow of the role `VALIDATOR`, with a review task ([VSA-VTI-OP-5]). The rule holds for an entry of any role. The VT spec states the case for a `HOLDER` entry.
42. The agent verifies the VTJSC of the schema before an offer, and a VTJSC that fails blocks the issuance with the reason `VTJSC` ([VSA-VTI-ISS-8], [VSA-ADM-BLOCK-1]). The agent validates the credential again before the signature.
43. A tenant has an Ed25519 key, a P-256 key and an X25519 key from its preparation, each a `Multikey` ([VSA-VTI-SIG-1]). The agent signs each JWT with `ES256`, and makes with the P-256 key the proof of possession of an SD-JWT VC that a tenant requests ([VSA-VTI-SIG-3]).
44. ML-DSA is optional and applies to Data Integrity proofs. A variable of the installation names the suite, `eddsa-jcs-2022` by default, and the agent adds the ML-DSA key to each tenant ([VSA-VTI-SIG-2]). The agent verifies every suite and every algorithm of the VT spec in each case ([VSA-VTI-SIG-4]).
45. The token endpoint of OpenID4VCI requires a DPoP proof unless the settings of the tenant lift the requirement ([VSA-PUB-OID-3]). A tenant can require a wallet attestation and accept a key attestation, with X.509 roots in its settings ([VSA-PUB-OID-4], [VSA-ADM-SET-9]).
46. A tenant holds at most one next identifier, which its service entry never named, beside its former identifiers ([VSA-LIFE-ROT-1]). A call of the tenant management interface creates the next identifier, on another host, and the agent serves its DID Document from then on ([VSA-TEN-OPS-12], [VSA-LIFE-ROT-2]). The Corporation reads it in **getService**, reserves it and rotates to it.
47. At a rotation to the next identifier, the tenant moves to the host of that identifier at once, with the address of its administration interface ([VSA-LIFE-ROT-3]). The former host serves the former DID Document, the other open paths and the trusted channel endpoint until the end of the transition window ([VSA-PUB-DID-4]).
48. After a rotation the agent starts the re-issuances by itself: it asks each issuer of a credential that the tenant holds, and it offers again each `VALID` credential that the tenant issued over the trusted channel ([VSA-VTI-ISS-10]). The budget of the service entry bounds them, as it bounds each flow.
49. A tenant keeps each former identifier until a call discards it, and the Corporation can rotate back to it ([VSA-LIFE-ROT-4], [VSA-TEN-OPS-15]). The agent refuses a discard while the transition window is open, and while the service entry reserves the identifier ([VSA-TEN-OPS-13]).
50. A tenant whose entry rotates to an identifier that it does not hold starts no exchange during the transition window. It completes the exchanges that need no message of its VS account ([VSA-LIFE-ROT-5]). It serves the former identifier only while no other entry holds it ([VSA-OVR-TEN-4]).
51. A service moves to another installation by a rotation to the identifier of a tenant prepared there, which presents the credentials of the service from the reservation of its identifier, with the VS account of that tenant in the same proposal ([VSA-LIFE-ROT-6]). The tenant reads an archive that the former installation signed, and applies it after an account that may configure confirms ([VSA-LIFE-ROT-7], [VSA-TEN-OPS-14], [VSA-ADM-SET-10]). The import takes the credentials held, the credentials issued and the settings. The flows, the documents, the presentations, the acts and the events stay in the archive.
52. A standalone installation names the other origins of its identifiers in a list, the archive to import in a variable, and the destination of its export in a variable ([VSA-LIFE-ROT-8]).
53. The addresses of the VTJSCs and of the Type Metadata documents stay on their first host through each rotation inside an installation. The tenant keeps that host after the discard of its identifier ([VSA-PUB-VT-5]). [VSA-LIFE-ROT-9] states what a rotation changes for the other parties.
54. A call ends a key that signs. The agent signs again with a new key what the tenant signed with it, then adds the new key and `revoked` on the former one in one change of the DID Document, and offers again each credential issued with it ([VSA-ADM-SET-11], [VSA-VTI-SIG-5]). The key that encrypts the trusted channel is not covered.
55. A VS account can have a next VS account, one for all the tenants that use the account, and a call discards it while no entry names it ([VSA-OVR-TEN-7], [VSA-ADM-SET-12]). The agent signs with the account that the service entry names. It sends the balance of an account that it ends to the `policy_address` of the Corporation of the account, and to no other address: this transfer is a sixth message that the agent signs.
56. While `wallet` is off, an account that may configure still signs in, and its session reaches the sign-in settings only. The error `sign-in-off` answers each other caller ([VSA-ADM-AUTH-9]).
57. A document can be uploaded for a tenant before the call that starts its flow, and is kept 24 hours without a flow ([VSA-ADM-DOC-2]). Each write of the administration interface has a stated answer for a repeat ([VSA-ADM-CONV-10]).
58. A Trigger Resolver and a Revoke Digest belong to no flow. When the agent cannot send one, it reports the reason in `resolver` of the service or in `revocation` of the credential ([VSA-VPR-TX-10]).
59. The OpenID4VC settings of a tenant name the schemas of the capability ([VSA-ADM-SET-9]). The capability needs the application interface, which starts each of its flows ([Conformance targets](#conformance-targets)).
60. A close ends the verification of what the tenant issued and published. The service entry stays on the registry, for the Corporation to update ([VSA-TEN-OPS-7]).
61. The fragments of the essential credentials and of their VTJSCs are those that the VT spec fixes. Each other fragment carries an id ([VSA-VTI-VTJSC-1], [VSA-VTI-VTJSC-2]).
62. The action `withdraw` states a withdrawal that the Corporation makes on the registry. The flow ends `WITHDRAWN` when the registry shows it ([VSA-ADM-TASK-6], [VSA-VTI-OP-4]).
63. The tenant management interface reports the health of the installation in a fact, and `/v5/health/ready` answers it ([VSA-TEN-INST-2], [VSA-OBS-3]).
64. Every fetch and every call of the agent follows the scheme, address and redirect rules of the indexer, and the fetch of a DID Document, of a presentation and of a VTJSC its limits of size and time ([VSA-SEC-6]).
65. An indexer that answers but does not crawl is an indexer that does not answer ([VSA-VPR-READ-3]).
66. The agent names the `policy_address` of the Corporation as fee granter when the service entry carries a `fee_spend_limit`; the VS account pays otherwise. A transaction holds messages of entries on the same side only ([VSA-VPR-TX-1], [VSA-VPR-TX-8]).
67. A repeat of **revokeIssuedCredential** tries a waiting Revoke Digest again ([VSA-ADM-ISSUED-3], [VSA-VPR-TX-10]).
68. The review task opens again at each answer of the peer, and **completeInformationStep** reports an out-of-band step as done ([VSA-ADM-TASK-7], [VSA-ADM-FLOW-17]). The `url` of the applicant's task is `null` from `urlExpiresAt` on.
69. A standalone installation fails to start for an identifier that it holds and cannot serve, and not for an identifier of another installation ([VSA-LIFE-ROT-8]).
70. The format of the archive is named `vs-agent-5`, in its manifest and in the `archiveFormats` of a hosting provider ([VSA-DATA-3], [VSP-SVC-17]).

**Feature rows covered in part**

| Row | What this draft states |
|---|---|
| A5 | No local allow-list of accounts: the registry alone admits ([VSA-ADM-AUTH-4]). The row makes the list optional |
| F13 | An installation starts within 60 seconds whatever the number of its tenants ([VSA-LIFE-INST-1]). This draft states no number of tenants, and no rule on the processes of a tenant that is not in use |
| I4 | No target volume (Open, point 1) |

**Open**

1. **Volumes** (feature I4). Not decided: the volumes that an installation is built for, in tenants, in flows and in events.

**Needed from other specifications**

| From | Need | Used by |
|---|---|---|
| Binding | The nonce and the verifier identifier of a presentation given as a proof, which no request precedes | [VSA-ADM-FLOW-7] |
| Hosting provider spec | A host that the customer chooses when a service is prepared, and the check of its control (row F20 of the feature list, deferred) | [VSA-TEN-OPS-10] |
| Indexer v5 | The `reserved_vid` of a service entry, in the object of the entry. A frontend shows a reservation from it, the agent guards the discard of an identifier with it, and a `prepared` tenant finds by it the entry that reserves its identifier | [VSA-LIFE-ROT-2], [VSA-LIFE-ROT-6], [VSA-TEN-OPS-13], [VSA-TEN-OPS-15] |
| Indexer v5 | The change of the VS account of a service entry, in the channel `service` | [VSA-OVR-TEN-7], [VSA-VPR-READ-1] |
| VT spec | The rule for the credentials of the other issuers of an ecosystem after a rotation of the Ecosystem DID (issue 100 of the VT specification) | [VSA-LIFE-ROT-9] |
| VT spec | The limit on what a service publishes in its DID Document, and the check that its documents were read after a Trigger Resolver (issue 101 of the VT specification; rows G13 and G14 of the feature list) | [VSA-VTI-VTJSC-2], [VSA-VPR-TX-6] |
| Frontend v5 spec | The results `INVALID` and `NO_LONGER_AVAILABLE`, one item per credential in the outcome of a presentation, the block reason `VTJSC`, the value `PENDING_VALIDITY`, the errors `sign-in-off` and `version-conflict`, and `credentialIds[]` in the action `send` | [VSA-ADM-FLOW-15], [VSA-ADM-BLOCK-1], [VSA-ADM-WAL-2], [VSA-ADM-AUTH-9], [VSA-ADM-TASK-6] |
| Frontend v5 spec | **discardNextVsAccount**, **completeInformationStep**, the review step that repeats, and the members `resolver` and `revocation` | [VSA-ADM-SET-12], [VSA-ADM-FLOW-17], [VSA-ADM-FLOW-3], [VSA-ADM-WAL-1], [VSA-ADM-ISSUED-1] |

**Schemas.** `schemas/admin.schema.json`, `schemas/tenancy.schema.json` and `schemas/application.schema.json` are published with this document ([VSA-ADM-CONV-5], [VSA-TEN-CONV-5], [VSA-APP-CONV-6]), with `openapi.json` ([VSA-ADM-CONV-6]) and the files of `examples/`. The script `tools/generate.mjs` builds them. The script `tools/check.mjs` compares them with the tables of this document: the calls, the values, and the members of each object. The access to the application interface is the open point 1: the schema of that interface states its objects, and they do not depend on that point. The schemas leave open each value for which the tables give no closed form: the form of `schemaId`, the names of the containers, the fee values of the action `validate` and of an onboarding offer, the `data` of each task kind, `identity`, `requesters`, `published[]`, `updatedBy`, and the `failure` of a tenant. A schema does not see the kind of a task: the agent applies the table of [VSA-ADM-TASK-6] for the kind.
