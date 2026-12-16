# VS Agent v5 Specification

**Latest Draft:** spec v5-draft1

## Abstract

The VS Agent is the software that runs a Verifiable Service of the [Verifiable Trust v5 specification](https://verana-labs.github.io/verifiable-trust-spec/) (the VT spec) on a Verifiable Public Registry of the [VPR v5 specification](https://verana-labs.github.io/verifiable-trust-vpr-spec/) (the VPR spec). One installation holds one or many services, called tenants. For each tenant the agent holds the identifier and its keys, publishes the DID Document, runs the trusted channel and the Verifiable Trust protocol, holds the credentials, and signs the registry messages of the service with a VS account.

The agent offers three interfaces to its callers: a public surface per tenant, an administration interface for the people and the systems of the Corporation that owns a tenant, and an internal tenant management interface for the software that hosts tenants. This document specifies the agent by these interfaces and by its observable behavior.

## About this Document

Readers need a basic knowledge of DIDs, DIDComm Messaging v2, the credential containers of the VT spec, and the VPR. Every term this document uses is defined in [Terminology](#terminology) or in the VT spec.

This document is normative. Examples, walkthroughs, the mapping from the v4 specification and the rationale of the design are in the [VS Agent v5 Guide](guide.md), which is not normative. A conformance suite tests this document only.

### Audience

- **Implementors**, human or automated, who build the agent in any language and on any stack. The document describes the agent by its interfaces and its observable behavior. It specifies an internal procedure only where a peer, a caller, the registry or a test observes its outcome.
- **Integrators**: the authors of a frontend, of a system of a Corporation, of a hosting platform, and the operators that deploy the agent.
- **Conformance test suites**, which take each requirement of [Appendix A](#appendix-a-requirement-index) and exercise it through one of the interfaces of the [Interface Inventory](#interface-inventory).

### Requirement identifiers

Each normative section carries an identifier in brackets in its heading, of the form `VSA-<AREA>-<SECTION>`. A statement numbered inside a section appends an ordinal: `[VSA-ADM-AUTH-3]` is the third statement of [VSA-ADM-AUTH]. An identifier is stable: a statement that a revision removes leaves its identifier unused, and a new statement takes a new identifier. A row of a normative table is addressed by the identifier of its section and the value of its key column.

Identifiers of other specifications are cited in brackets: `[VS-REQ-2]` and `[TR-6]` are rules of the VT spec, `[VTB-DC-CHAN-7]` is a rule of the [DIDComm v2 binding](https://github.com/verana-labs/verifiable-trust-spec/blob/main/bindings/didcomm-v2/spec.md) of the Verifiable Trust Protocol (the binding), `[MOD-AC-MSG-10]` is a message of the VPR spec, `[IDX-VT-QRY-1]` is a method of the [Indexer v5 specification](../verana-indexer/spec.md), and `[VSP-API-1]` is a rule of the [Verifiable Service Hosting Provider v5 specification](../hosting-provider/spec.md).

### Normative and non-normative content

Every section of this document is normative, except the paragraphs set in italics at the start of a section, which say what the section is about, and [Appendix B](#appendix-b-open-points). This document carries no example.

### Templates

Each operation of the [Administration Interface](#vsa-adm-administration-interface) and of the [Tenant Management Interface](#vsa-ten-tenant-management-interface) is described with: its call (HTTP method and path), who may call it, its inputs, its answer, and the error types it adds to the general ones. Each behavior of [Verifiable Trust Behaviors](#vsa-vti-verifiable-trust-behaviors) is described by the rules of the VT spec and of the binding it applies, and by what the agent adds.

### [VSA-OVR-DT] Datetime encoding

Every datetime the agent emits MUST be an [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) string in UTC, with the date, the time with its seconds and the trailing `Z`. Fractional seconds are OPTIONAL. Every duration MUST be a decimal number of seconds followed by `s`.

## Conformance

The key words MAY, MUST, MUST NOT, OPTIONAL, RECOMMENDED, REQUIRED, SHOULD, and SHOULD NOT in this document are to be interpreted as described in [BCP 14](https://datatracker.ietf.org/doc/html/bcp14) when, and only when, they appear in all capitals.

### Conformance targets

A conforming agent implements every requirement of this document that is not scoped to an optional feature. For an optional feature, it MUST implement every requirement of the feature when the feature is on, and MUST behave as the section of the feature states when it is off.

| Feature | On when | Sections |
|---|---|---|
| Tenant management interface | The installation runs with tenant management ([VSA-CFG-ENV] `TENANCY`) | [VSA-TEN], [VSA-LIFE-TEN] |
| OpenID Connect sign-in | The sign-in settings of a tenant switch it on | [VSA-ADM-OIDC] |
| Event stream | The descriptor announces it | [VSA-ADM-REC-4], [VSA-TEN-FACTS-3] |
| OpenID4VC | The OpenID4VC capability of a tenant is on | [VSA-PUB-OID], [VSA-VTI-OID] |
| SD-JWT VTCs over the trusted channel | Deployment choice, stated in the descriptor | [VSA-VTI-CONT-2] |
| Application interface | The installation runs with an application interface | [VSA-APP] |

Every other section applies to every conforming agent.

## Terminology

| Term | Meaning |
|---|---|
| **Installation** | One running instance of the agent, with its store and its keys. It holds one or many tenants. |
| **Tenant** | One Verifiable Service held by an installation: one identifier, one key set, one credential store, one trusted channel endpoint, one `VerifiableService` entry on the registry. A tenant belongs to one Corporation. |
| **Service entry**, `vsId` | The `VerifiableService` entry of a tenant on the registry ([MOD-VS-MSG-1]), and its id. The identifier of the entry is the `vid`. |
| **Corporation** | As the VPR spec defines it: the owner of service entries, with a group of members, delegates and a `policy_address`. |
| **VS account** | An account named by a service entry (`vs_account`) that signs the registry messages of the service ([MOD-VS-MSG-1]). It serves one Corporation and one or many of its entries. |
| **Delegate** | An account that holds a `DelegateAuthorization` of a Corporation, with message types. |
| **Address** | The `https` origin and base path at which the administration interface of one or several tenants of one Corporation is served. It is the `audience` of a session. |
| **Session** | The result of a wallet login: one account, one Corporation, one address, one token. |
| **Identity-provider token** | An access token issued by the OpenID Connect provider that the sign-in settings of a tenant name. |
| **Flow** | The record of one exchange of the Verifiable Trust Protocol ([VT-PROTO]) as one party sees it: an onboarding process, an issuance or a presentation. |
| **Task** | What a flow waits for from a person: a kind, actions and data. |
| **Fact** | What happened to a tenant or to the installation, read by the software that manages tenants. |
| **Event** | What changed in the tenants a session opens, read by a client of the administration interface. |
| **Act** | One write made through the administration interface, with its author. |
| **Peer** | A Verifiable Service or a Verifiable User Agent on the other side of a trusted channel. |
| **Binding** | The DIDComm v2 binding of the Verifiable Trust Protocol, vt-flow 2.0. |

The terms *Verifiable Service*, *Verifiable User Agent*, *trusted channel*, *credential schema*, *VTJSC*, *essential credential*, *Service credential*, *Organization or Persona credential*, *presentable credential*, *trust resolution*, *accreditation*, *onboarding process*, *exchange record*, *digest* and *Ecosystem DID* have the meaning the VT spec and the VPR spec give them.

## System Overview

### Purpose and deployment unit

The agent is one deployable software. It runs in one of three shapes, which change nothing in its interfaces:

- **standalone**: one tenant, created at the first start, no tenant management;
- **a cell of a hosting platform**: many tenants of many Corporations, managed through the tenant management interface by the software of a hosting provider, which decides the state of each hosted service ([VSP]);
- **multi-tenant without a platform**: many tenants, managed through the tenant management interface by the tooling of the operator.

An agent alone is not a hosting provider. It signs no provider descriptor or registration statement, holds no key of a provider entry, holds no delegate account of any Corporation, and decides the state of no hosted service.

### System context

| Caller | What it does | How the agent authenticates it | Interface |
|---|---|---|---|
| A person of the owning Corporation, in a frontend | Follows the flows, answers the tasks, unblocks and configures the service | A signature of an account of the registry (wallet login) | [VSA-ADM] |
| A person without an account of the registry, in a web application | The same flows, tasks, credentials and records; no settings, nothing that needs a registry signature | An identity-provider token | [VSA-ADM] |
| A system of the owning Corporation | Configures many services; issues, revokes and verifies through a service of its own | An account of the registry, without a browser | [VSA-ADM] |
| The software of a hosting provider, or the tooling of the operator | Prepares, activates, exports, closes and discards tenants; follows the facts | None: reached from the network of the installation only | [VSA-TEN] |
| The application a service was built for | Runs the exchanges of the service with user agents and peers | None: reached from the network of the installation only | [VSA-APP] |
| A peer | Opens a trusted channel; onboards, issues, presents | The trusted channel, then peer verification | [VSA-PUB-DIDCOMM], [VSA-VTI] |
| Anyone | Reads the DID Document, the published credentials, the status lists, the onboarding offers, the descriptor | None | [VSA-PUB], [VSA-ADM-DESC] |
| The registry and the indexer | Executes the messages the agent sends; answers its queries; delivers its subscriptions | The VS account; the indexer endpoints of the installation | [VSA-VPR] |

### Interface inventory

| Interface | Reach | Base | Section |
|---|---|---|---|
| Public surface of a tenant | Public, per tenant host | `https://<host of the tenant>` | [VSA-PUB] |
| Administration interface | Public, at the address of a tenant | `<address>/v5` | [VSA-ADM] |
| Tenant management interface | Internal | `<tenancy base>/v5` | [VSA-TEN] |
| Application interface | Internal | `<application base>/v5` | [VSA-APP] |
| Registry and indexer | Outbound | The endpoints of [VSA-CFG-ENV] | [VSA-VPR] |

### [VSA-OVR-TEN] Tenants, Corporations and accounts

- [VSA-OVR-TEN-1] An installation MUST hold tenants of one or several Corporations. A tenant belongs to one Corporation, named when the tenant is prepared or, for the standalone shape, at the first start.
- [VSA-OVR-TEN-2] An installation MUST hold one VS account per Corporation it holds tenants for, and MAY hold one more per tenant whose preparation asked for an account of its own. A VS account MUST NOT serve two Corporations.
- [VSA-OVR-TEN-3] An installation MUST NOT hold a delegate account of any Corporation. It signs the six messages of a VS account ([VSA-VPR-TX-1]) and no other message of the registry.
- [VSA-OVR-TEN-4] The agent MUST serve a tenant, and admit callers to it, only while the registry shows a service entry of the Corporation the tenant belongs to whose current identifier is the identifier of the tenant, or whose former identifier it is within the transition window. When the registry shows the identifier registered by an entry of another Corporation, or no entry after the end of the window, the agent MUST stop serving the tenant and MUST refuse every call for it with `not-found`.
- [VSA-OVR-TEN-5] Tenants are separate. A caller admitted for one Corporation MUST reach nothing of a tenant of another Corporation. A caller with an identity-provider token MUST reach the one tenant whose settings accept the token.
- [VSA-OVR-TEN-6] The agent MUST NOT be reached by the software that manages its tenants through the administration interface, and MUST NOT be reached by a person or a system of a Corporation through the tenant management interface.

## [VSA-CFG] Installation Configuration

*What belongs to the installation is set by its operator before it starts. What belongs to a tenant is set through the administration interface ([VSA-ADM-SET]) and stored with the tenant.*

### [VSA-CFG-ENV] Environment variables

- [VSA-CFG-ENV-1] The agent MUST read the variables of this table at start. It MUST fail to start, with a log line that names the variable, when a REQUIRED variable is missing or invalid.

| Variable | Required | Content |
|---|---|---|
| `VPR_CHAIN_ID` | Yes | The chain id of the registry. Used for transactions and reported as `chainId` in the descriptor. |
| `VPR_RPC_URL` | Yes | The RPC endpoint of a node, to broadcast transactions. The agent reads nothing from it. |
| `VPR_INDEXER_URLS` | Yes | One or several indexer base URLs, in order of preference. |
| `VPR_ECS_WHITELIST` | Yes | The Ecosystem DIDs the installation trusts for the essential credential schemas ([WL-ECS]). |
| `DID_METHOD` | No | `webvh` (default) or `web`. The method of every identifier the installation creates. |
| `TENANCY` | No | `single` (default) or `multi`. `multi` turns the tenant management interface on. |
| `TENANT_DOMAIN` | With `multi` | The domain under which each tenant gets its host name: `<name>.<TENANT_DOMAIN>`. |
| `TENANT_LIMIT` | With `multi` | How many tenants the installation accepts. Changeable without a release. |
| `PUBLIC_URL` | With `single` | The `https` origin of the one tenant. |
| `ADMIN_BASE_PATH` | No | The path at which the administration interface is served under the host of a tenant. Default `/`. |
| `TENANCY_LISTEN` | With `multi` | The listener of the tenant management interface. Internal. |
| `APP_LISTEN` | No | The listener of the application interface. Internal. Unset: the interface is off. |
| `KEY_VAULT_URL` | No | The vault that holds or encrypts every key of the installation. Unset: keys are encrypted at rest with a key the operator supplies in `KEY_ENCRYPTION_KEY`. |
| `KEY_ENCRYPTION_KEY` | Without a vault | The key that encrypts the key store. Never logged. |
| `DOCUMENT_MAX_SIZE` | No | The size limit of a document of a flow, in bytes. Default 10 MiB. |
| `DOCUMENT_MEDIA_TYPES` | No | The media types accepted for a document. Default: PDF, PNG, JPEG. |
| `EVENT_RETENTION` | No | How long events, facts and acts are kept. Default `2592000s` (30 days). Minimum `604800s`. |
| `CORPORATION_ID` | With `single` | The Corporation the one tenant belongs to. |
| `ALLOW_PRIVATE_URLS` | No | With `single` only: `true` lets the agent call private addresses ([VSA-SEC-6]). Default `false`. |
| `METRICS_LISTEN` | No | The listener of the metrics of [VSA-OBS-2]. Unset: no metrics. |
| `LOG_LEVEL` | No | `error`, `warn`, `info` (default) or `debug`. |

- [VSA-CFG-ENV-2] No key and no account phrase is given through a variable or a file, except `KEY_ENCRYPTION_KEY`. The agent creates every key it uses.
- [VSA-CFG-ENV-3] The agent MUST read the identifier of the registry, `vpr_id`, from the indexer at start ([IDX-INDEXER-QRY-2]) and MUST build every `vpr:` reference it writes from it: the whitelist entry `vpr:verana:<vpr id>` and the schema identifiers `vpr:verana:<vpr id>:cs:<id>` ([WL-VPR]). A restart of the chain under another chain id changes none of these references.
- [VSA-CFG-ENV-4] The ECS whitelist of the installation MUST agree with the `ecsWhitelist` the indexer returns. The agent MUST log a difference as a warning at start and at each change it observes.

## [VSA-PUB] Public Endpoints

*Everything a peer, a resolver or a wallet reads from a tenant without authentication. Every tenant is served on a host of its own.*

### [VSA-PUB-HOST] Host of a tenant

- [VSA-PUB-HOST-1] Each tenant has an `https` origin of its own. The agent MUST find the tenant of a request from the host of the request and MUST serve nothing of another tenant on that host. A host that names no tenant served by the installation is answered `404`.
- [VSA-PUB-HOST-2] The identifier of a tenant is created on its host ([VSA-LIFE-TEN-2]). It MUST say nothing of the installation that serves it.
- [VSA-PUB-HOST-3] The agent MUST compose every URL it publishes for a tenant, in its DID Document, in a credential, in metadata, from the origin of the tenant.
- [VSA-PUB-HOST-4] The agent MUST answer a public path this section does not define, or that belongs to a feature that is off, with `404`.

### [VSA-PUB-DID] DID Document and DID log

- [VSA-PUB-DID-1] The agent MUST serve the DID Document of a tenant at `/.well-known/did.json`. With `DID_METHOD` `webvh` it MUST also serve the DID log at `/.well-known/did.jsonl` and, at `did.json`, the parallel `did:web` document that [did:webvh](https://identity.foundation/didwebvh/) defines.
- [VSA-PUB-DID-2] The agent MUST publish a new DID Document each time a service entry or a verification method of the document changes. A resolver MUST NOT observe a partial document.
- [VSA-PUB-DID-3] When a tenant rotates the keys of its identifier, the agent MUST keep the former verification methods in the DID Document for as long as a credential signed with them is published or can be presented.
- [VSA-PUB-DID-4] After a rotation of the identifier of a tenant ([TR-10]), the agent MUST keep the former DID Document resolvable until the end of the transition window.
- [VSA-PUB-DID-5] The agent MUST send `Cache-Control: no-cache` with the DID Document and the DID log.

### [VSA-PUB-DIDDOC] Service entries

- [VSA-PUB-DIDDOC-1] The DID Document of a tenant carries the entries of this table and no other. The agent maintains every entry itself.

| `type` | When present | Value |
|---|---|---|
| `DIDCommMessaging` | Always | The trusted channel endpoint, with `accept` `["didcomm/v2"]` ([VS-SVC-2], [VTB-DC-CHAN-1]) |
| `LinkedVerifiablePresentation` | Per published credential and per VTJSC | As [VSA-VTI-VTJSC-2] and [VSA-VTI-VTJSC-1] state |
| `VsAgentAdminAPI` | While at least one way of signing in is on ([VSA-ADM-SET-2]) | The address of the administration interface, an `https` URL |
| `EcosystemOnboardingService` | Per onboarding offer, with the fragment `#obs-<validatorAccreditationId>` | The URL of the offer ([VSA-PUB-OBS]) |
| `CredentialStatusList` | While the tenant issues credentials that carry a status reference | The base of its status lists ([VS-SVC-8]) |
| `OID4VCI`, `OpenId4VpVerifier` | While the OpenID4VC capability is on | As [VSA-PUB-OID] states ([VS-SVC-8]) |
| `HostingProvider` | For an active tenant of a hosting platform | The DID URL of the provider entry given at activation ([VSP-SVC-11]) |
| `VerifiableServiceHostingProvider` | For the standalone tenant of a provider | The object the operator gives ([VSP-DISC-1]) |
| `AnonCredsRegistry` (`did:web`), `relativeRef` `#files` (`did:webvh`) | Per the DID method | As [VSA-PUB-AC] states |
| Entries declared by the owner | As declared through [VSA-APP] | Any type an ecosystem or the owner defines ([VS-SVC-3]) |

- [VSA-PUB-DIDDOC-2] The `VsAgentAdminAPI` entry is located by its type. The agent MUST NOT publish it for a tenant whose ways of signing in are all off, and MUST publish it as soon as one is on.
- [VSA-PUB-DIDDOC-3] The agent MUST NOT list among the verification methods of a tenant a key it does not hold.

### [VSA-PUB-OPEN] Open paths

- [VSA-PUB-OPEN-1] The agent MUST state, in the installation object of [VSA-TEN-INST] and in its documentation for the standalone shape, the paths of a tenant that serve its DID Document, its DID log, its Linked Verifiable Presentations, its VTJSCs, its AnonCreds objects and its status lists. A tenant whose other paths are shut by software in front of the agent stays resolvable, and the credentials it issued stay verifiable, through these paths.
- [VSA-PUB-OPEN-2] The agent itself suspends no tenant. It serves every tenant that is active until it is closed.

### [VSA-PUB-DIDCOMM] Trusted channel endpoint

- [VSA-PUB-DIDCOMM-1] The `serviceEndpoint` of the `DIDCommMessaging` entry of a tenant is an `https` URL on the host of the tenant, or a `wss` URL on it. The agent MUST accept a DIDComm v2 message as the body of a `POST` on the `https` endpoint, and as one WebSocket message on the `wss` endpoint.
- [VSA-PUB-DIDCOMM-2] The agent MUST deliver a message to the tenant whose endpoint received it, and to no other. A message encrypted for a DID the tenant does not hold is discarded.
- [VSA-PUB-DIDCOMM-3] The agent MUST implement the channel rules of the binding ([VTB-DC-CHAN-1] to [VTB-DC-CHAN-9]). It MUST NOT serve DIDComm v1 as a trusted channel ([VT-CHAN-2]).

### [VSA-PUB-VT] Verifiable Trust resources

- [VSA-PUB-VT-1] The agent MUST serve each Linked Verifiable Presentation of a tenant at the `serviceEndpoint` of its entry, as a JSON document per [VT-CRED-W3C-LINKED-VP].
- [VSA-PUB-VT-2] The agent MUST serve each VTJSC a tenant issues at the URL that is the `id` of the credential, on the host of the tenant. That URL MUST NOT change while the VTJSC is published.
- [VSA-PUB-VT-3] For each VTJSC a tenant issues, the agent MUST serve the SD-JWT VC Type Metadata of its credential schema at `/vt/vct/<credentialSchemaId>`, with `vct` equal to that URL and `name` set to the `title` of the JSON Schema, or to the schema identifier `vpr:verana:<vpr id>:cs:<id>` when the schema has no title.
- [VSA-PUB-VT-4] The agent MUST serve each status list a tenant created at `<CredentialStatusList base>/<listId>`, as a Status List Token signed by an `assertionMethod` key of the identifier of the tenant ([VS-SVC-9], [TR-11]). It MUST publish a new token after each change of the list before it answers the call that made the change.

### [VSA-PUB-AC] AnonCreds registry resources

- [VSA-PUB-AC-1] A tenant is the AnonCreds registry of the objects it creates: the AnonCreds schema of each VTJSC it issues as an ecosystem ([VT-CRED-ANON]), its credential definitions, its revocation registry definitions, its status lists and its tails files. The agent MUST serve each object at the location its identifier resolves to, in the layout of the DID method of the tenant: the `did:web` AnonCreds method under an `AnonCredsRegistry` entry, or attested resources at `/resources/<resourceId>` for `did:webvh`.
- [VSA-PUB-AC-2] A tenant that issues AnonCreds credentials MUST build its credential definitions on the AnonCreds schema the Ecosystem DID of the schema publishes, and MUST NOT publish an AnonCreds schema of its own for a credential schema it does not control.
- [VSA-PUB-AC-3] The agent MUST serve every object for as long as a credential that references it can be presented.

### [VSA-PUB-OID] OpenID4VC endpoints

- [VSA-PUB-OID-1] While the OpenID4VC capability of a tenant is on, the agent MUST serve on the host of the tenant: the issuer metadata at `/.well-known/openid-credential-issuer` with `signed_metadata` signed by an `assertionMethod` key of the identifier, the authorization server metadata, the credential issuance endpoints under `/oid4vci/`, and the verifier endpoints under `/oid4vp/`. The `client_id` of the verifier is the identifier of the tenant, and the `OID4VCI` and `OpenId4VpVerifier` entries of the DID Document carry the issuer URL and the verifier URL ([VS-SVC-8]).
- [VSA-PUB-OID-2] A wallet follows the URLs the metadata and the offers carry. The agent MUST NOT require a wallet to build a path.

### [VSA-PUB-OBS] Onboarding offer

- [VSA-PUB-OBS-1] For each validator accreditation entry a tenant publishes an offer for, the agent MUST serve the offer descriptor at the URL of the `EcosystemOnboardingService` entry whose fragment is `#obs-<validatorAccreditationId>`, without authentication, as JSON.
- [VSA-PUB-OBS-2] The descriptor carries: `apiVersion` (`5.<minor>`), `chainId`, `validatorAccreditationId`, `schemaId`, and per role onboarded: `fees` (validation, issuance, verification), `validityPeriod`, `prerequisites` (each with `label`, `url`), `requested` (each with `label`, `description`, `required`), `steps` (ordered, each with `label`, `onValidatorSite`), `instructions` (text or Markdown), and OPTIONAL `branding` (`name`, `logoUri`).
- [VSA-PUB-OBS-3] The offer is set through the administration interface ([VSA-ADM-SET-5]). The agent MUST send `Cache-Control: max-age=60` with it.

## [VSA-CHAN] Trusted Channel

*How a tenant talks to its peers. The binding states the protocol; this section states what the agent decides around it.*

- [VSA-CHAN-1] A tenant MUST implement the binding in full, in both roles of every exchange, for the containers of [VSA-VTI-CONT]. A rule of the binding is a requirement of this document.
- [VSA-CHAN-2] A tenant MUST open a channel with a peer by DID resolution of the identifier of the peer, and MUST accept a channel a peer opens on its `DIDCommMessaging` endpoint. The agent MUST verify every peer as [VT-PROTO-VERIF] states before it serves it, and MUST record the result of the verification in the flow it concerns.
- [VSA-CHAN-3] A tenant MUST keep one channel per peer and MUST reuse it for every exchange with that peer while it is established. A channel is `ESTABLISHED`, `NOT_CONNECTED` or `TERMINATED`, and the agent reports this state in every flow of the peer.
- [VSA-CHAN-4] After a rotation of the identifier of a tenant, the agent MUST resume every open exchange over a channel bound to the new identifier ([VT-PROTO-7], [VTB-DC-RES-1] to [VTB-DC-RES-4]), and MUST report the flow as `BLOCKED` with the reason `IDENTIFIER` until the resumption succeeds.
- [VSA-CHAN-5] The agent MUST answer a message it cannot process with the error message of the binding ([VTB-DC-ERR-1] to [VTB-DC-ERR-5]) and MUST record the error in the timeline of the flow. A message that names no flow and starts none is discarded and counted ([VSA-OBS-2]).
- [VSA-CHAN-6] The agent MUST bind each flow to the channel and the thread the binding defines for it ([VTB-DC-THREAD-1] to [VTB-DC-THREAD-6]), and MUST hold the `exchange_id` of each credential exchanged in the flow.

## [VSA-ADM] Administration Interface

*The interface through which the people and the systems of the owning Corporation manage a tenant. One address serves one or several tenants of one Corporation. A hosting provider does not reach it.*

### [VSA-ADM-CONV] Conventions

- [VSA-ADM-CONV-1] The interface follows the conventions of the hosting provider interface, with the agent in the role of the provider and this document in the role of that specification: base and versions ([VSP-API-1]), transport and bodies ([VSP-API-2]), bearer tokens and no cookie ([VSP-API-3]), fields ([VSP-API-4]), identifiers and numbers ([VSP-API-5]), dates ([VSP-API-6]), text for people ([VSP-API-7]), lists ([VSP-API-8]), cross-origin calls ([VSP-API-9]), limits ([VSP-API-10]).
- [VSA-ADM-CONV-2] `{base}` is the `serviceEndpoint` of the `VsAgentAdminAPI` entry, without a trailing slash. Every path of this section starts with `{base}/v5`. The address is `{base}`.
- [VSA-ADM-CONV-3] The body limit of [VSP-API-2] applies to every call except the upload of a document, whose limit is `DOCUMENT_MAX_SIZE`.
- [VSA-ADM-CONV-4] An error is a problem details object in the form of [VSP-ERR-1], with `type` `urn:verana:vsa:error:` followed by a code of this table. The list is closed for a version of this interface. A client treats a type it does not know by its status ([VSP-ERR-3]).

| Code | Status | When |
|---|---|---|
| `invalid-request` | `400` | A body that is not JSON, an unknown parameter, a parameter with a wrong form, a cursor that is not recognized |
| `unauthenticated` | `401` | No token, or a token the agent does not accept |
| `signature-invalid` | `401` | At sign-in: the signature does not verify, or the nonce is unknown, used or expired |
| `not-admitted` | `403` | The account is neither a member nor a usable delegate of the Corporation ([VSA-ADM-AUTH-4]), or ceased to be during the session; or the identity-provider token names a person the settings do not accept |
| `not-allowed` | `403` | The caller is admitted and may not perform this operation on this object; `reason` says why ([VSA-ADM-TASK-5], [VSA-ADM-SET-1]) |
| `not-found` | `404` | No such path, or no such object among the tenants the caller reaches |
| `state-conflict` | `409` | The flow, the task or the setting is not in a state that accepts the operation; `state` carries its state |
| `version-conflict` | `409` | The `version` sent is not the current version of the task |
| `too-large` | `413` | A body over the limit |
| `invalid-content` | `422` | A well-formed body whose content is refused; `violations` lists each failure with `path` and `message` |
| `unsupported-media-type` | `415` | A document whose media type is not accepted |
| `rate-limited` | `429` | A limit of [VSP-API-10]; `Retry-After` is set |
| `internal` | `500` | A failure of the agent |
| `unavailable` | `503` | The agent cannot answer now, for instance because it cannot reach an indexer; `Retry-After` is set when it knows |

- [VSA-ADM-CONV-5] Every object this section defines has a JSON Schema in `schemas/admin.schema.json`, which is normative for its shape. An object the agent returns MAY carry fields the schema does not define, which a client ignores. An object a client sends MUST NOT.
- [VSA-ADM-CONV-6] Each call has the name this section gives it in bold. The OpenAPI document `openapi.json` is built from the schemas and adds no rule.
- [VSA-ADM-CONV-7] The methods of [VSA-ADM-DESC], [VSA-ADM-AUTH], [VSA-ADM-FLOW], [VSA-ADM-TASK] and [VSA-ADM-DOC] are stable for the generation: a later release of the generation adds fields, parameters, values and types to them, and removes or changes none. The other methods MAY change in a minor release, and the descriptor states the `apiVersion` they belong to.

### [VSA-ADM-SCOPE] Callers and what they reach

- [VSA-ADM-SCOPE-1] A call carries one of two credentials in `Authorization: Bearer`: a session token ([VSA-ADM-AUTH]) or an identity-provider token ([VSA-ADM-OIDC]). The agent MUST tell them apart by its own record of the tokens it issued, and MUST treat a value it did not issue as an identity-provider token.
- [VSA-ADM-SCOPE-2] A session reaches every tenant of its Corporation served at its address. An identity-provider token reaches the one tenant whose sign-in settings name its issuer and audience. Every list of this section covers the tenants the caller reaches, and every object names its tenant by `vsId`.
- [VSA-ADM-SCOPE-3] Three kinds of caller are distinguished in this section: **A**, an account admitted for the Corporation; **G**, an account of kind A that is a member of the group, or a delegate whose authorization lists `RegisterVerifiableService`; **P**, a person with an identity-provider token. A call that names no kind is open to A and P.
- [VSA-ADM-SCOPE-4] A caller of kind P MUST NOT reach [VSA-ADM-SET], [VSA-ADM-ISSUED-3], a task bound to a message type ([VSA-ADM-TASK-5]), nor the acts of callers of kind A and G beyond their kind and date. The agent refuses such a call with `not-allowed`.
- [VSA-ADM-SCOPE-5] Every write of this section is an act. The agent MUST record, for each act, its date, its target, its action and its author: the account of the session, or the subject claim of the identity-provider token ([VSA-ADM-OIDC-3]).

### [VSA-ADM-DESC] Descriptor

- [VSA-ADM-DESC-1] **getDescriptor.** `GET {base}/v5/descriptor`, public. The answer is the descriptor of the address:

| Field | Content |
|---|---|
| `apiVersion` | `5.<minor>`; `5.0` for this document |
| `chainId` | `VPR_CHAIN_ID` |
| `vprId` | The identifier of the registry ([VSA-CFG-ENV-3]) |
| `audience` | `{base}` |
| `services[]` | Per tenant served at the address: `vsId`, `vid`, `formerVids[]` (identifiers within their transition window), `corporationId`, `signIn` (`wallet`: boolean; `identityProvider`: `null` or `{ issuer, audience }`) |
| `flowTypes[]` | The values of `type` of [VSA-ADM-FLOW-1] the tenants support |
| `startable[]` | The flows a caller starts here: among `ISSUANCE_HOLDER`, `ISSUANCE_ISSUER`, `PRESENTATION_VERIFIER` |
| `taskKinds[]` | The values of `kind` of [VSA-ADM-TASK-2] the agent emits |
| `documents` | `maxSize` (bytes), `mediaTypes[]` |
| `limits` | `requestsPerMinute`, per token |
| `eventStream` | Boolean: whether [VSA-ADM-REC-4] is served |
| `containers[]` | The containers of [VSA-VTI-CONT] the installation supports |

- [VSA-ADM-DESC-2] The agent MUST answer the descriptor from the host of any tenant of the address, with `Cache-Control: max-age=60`, and MUST allow cross-origin reads of it from any origin.

### [VSA-ADM-AUTH] Wallet login

- [VSA-ADM-AUTH-1] The exchange is that of [VSP-AUTH-1], [VSP-AUTH-4] to [VSP-AUTH-7], with the agent as the provider and the string `vs-agent-auth:<audience>:<corporationId>:<nonce>` as the signed string. The agent builds the string itself from its own `audience`.
- [VSA-ADM-AUTH-2] **createChallenge.** `POST {base}/v5/auth/challenge`, public. Body: `account`, `corporationId`. Answer `200`: `nonce`, `expiresAt`, `audience`. The agent MUST answer `not-found` when no tenant of `corporationId` is served at the address.
- [VSA-ADM-AUTH-3] **createToken.** `POST {base}/v5/auth/token`, public. Body: `account`, `pubKey` (`type`, `value`), `signature`, `nonce`. Answer `200`: `token`, `expiresAt`, `access`. Errors: `signature-invalid`, `not-admitted`, `unavailable`.
- [VSA-ADM-AUTH-4] The agent admits an account that is, for the Corporation named, a member of its group, or a delegate whose authorization is not expired and whose acceptance of the governance framework of the Corporation is current or within its grace period. It MUST read this from an indexer ([IDX-GR-QRY-2], [IDX-DE-QRY-1]) at sign-in and again at least every 60 seconds during the life of a token, and MUST end a token whose account is no longer admitted. When no indexer answers, the agent admits nobody and answers `unavailable`.
- [VSA-ADM-AUTH-5] `access` carries: `corporationId`; `member` (boolean); `delegate`: `null` or `{ msgTypes[], expiresAt, acceptanceStatus }`; `vsIds[]`, the tenants the session reaches; `configure` (boolean), true for a caller of kind G.
- [VSA-ADM-AUTH-6] A token lives at most 12 hours. 1 hour is RECOMMENDED. There is no renewal. The agent MUST NOT write a token in its logs.
- [VSA-ADM-AUTH-7] **getSession.** `GET {base}/v5/auth/session`, kind A. Answer `200`: `account`, `expiresAt`, `access` as it is now. **deleteSession.** `DELETE {base}/v5/auth/session`, kind A. Answer `204`; the token is ended.
- [VSA-ADM-AUTH-8] The agent MUST accept the calls of this section, and every call that carries a session token, from any origin ([VSP-API-9]).

### [VSA-ADM-OIDC] OpenID Connect sign-in

- [VSA-ADM-OIDC-1] A tenant whose sign-in settings name an identity provider accepts, as the bearer of a call, an access token or an ID token of that provider. The agent MUST verify the token on every call: its signature against the keys published at the `jwks_uri` of the discovery document of the `issuer`, its `iss`, its `aud` against the configured audience, its `exp`, and each `requiredClaims` entry of the settings against the claims of the token.
- [VSA-ADM-OIDC-2] A token that fails a check is refused with `unauthenticated`. A token that passes the checks of the issuer and whose claims do not match `requiredClaims` is refused with `not-admitted`.
- [VSA-ADM-OIDC-3] The claim named by `subjectClaim` in the settings identifies the person in the acts and in `canAct`. Default `sub`.
- [VSA-ADM-OIDC-4] The agent MUST accept a cross-origin call that carries an identity-provider token only from an origin listed in `allowedOrigins` of the settings, and MUST answer the preflight of such a call for those origins only.
- [VSA-ADM-OIDC-5] A person has no session at the agent. `getSession` and `deleteSession` answer `not-found` to an identity-provider token.

### [VSA-ADM-FLOW] Flows

- [VSA-ADM-FLOW-1] **Model.** A flow has the fields of this table. The agent MUST report every flow it runs, whichever interface started it.

| Field | Content |
|---|---|
| `flowId`, `vsId` | Opaque id of the flow; the tenant |
| `type`, `role` | `ONBOARDING` (`APPLICANT`, `VALIDATOR`), `ISSUANCE` (`HOLDER`, `ISSUER`), `PRESENTATION` (`HOLDER`, `VERIFIER`) |
| `peer` | `{ did }` for a service; `{ kind: "USER_AGENT", credential }` for a user agent, with the summary of its User Agent credential; `null` before the peer is known |
| `schemaId`, `schemaIds[]` | The credential schema; for a presentation, the schemas requested |
| `accreditationId`, `validatorAccreditationId` | For an onboarding: the entry of the applicant and the entry of the validator |
| `exchangeIds[]` | The `exchange_id` of each credential exchanged |
| `replaces` | For a re-issuance: the `exchange_id` replaced, else `null` |
| `parentFlowId` | The flow this one runs inside, else `null` |
| `reference` | The reference the caller gave at the start, else `null` |
| `status` | `RUNNING`, `WAITING_PEER`, `WAITING_CHAIN`, `WAITING_INPUT`, `BLOCKED`; final: `COMPLETED`, `REFUSED`, `DECLINED`, `WITHDRAWN`, `FAILED` |
| `steps[]`, `step` | Ordered steps for the role ([VSA-ADM-FLOW-3]), each `{ key, state, startedAt, endedAt }` with `state` in `DONE`, `CURRENT`, `UPCOMING`, `SKIPPED`, `FAILED`; the key of the current one |
| `channel` | `ESTABLISHED`, `NOT_CONNECTED`, `TERMINATED` |
| `tasks[]` | The open tasks of the flow ([VSA-ADM-TASK-1]) |
| `block` | When `BLOCKED`: `{ reason, detail, retries, nextRetryAt, data }` ([VSA-ADM-BLOCK]); else `null` |
| `timeline[]` | Messages and transactions, oldest first: `{ at, kind: "MESSAGE" \| "TRANSACTION", direction: "IN" \| "OUT", name, summary, txHash, outcome, actor }` |
| `data` | What was exchanged, as the role may see it: `claims`, `documents[]`, `offer`, `outcome[]` per schema (`{ schemaId, result: "PRESENTED" \| "NO_ANSWER", disclosed }`), `summaryDocumentId` |
| `startedAt`, `lastEventAt`, `expiresAt` | Dates; `expiresAt` when the current step has a deadline |
| `version` | Changes at every change of the flow |

- [VSA-ADM-FLOW-2] **Status.** `RUNNING` while the agent itself works; `WAITING_PEER` while the next step is the peer's; `WAITING_CHAIN` while the agent waits for a transaction of its own or of the peer to execute; `WAITING_INPUT` while a task is open; `BLOCKED` as [VSA-ADM-BLOCK] states. `COMPLETED`: the last step is done. `REFUSED`: the validator or the issuer refused. `DECLINED`: the holder declined an offer, or a presentation request was answered for none of its schemas. `WITHDRAWN`: the applicant withdrew its request, or the party that started an issuance or a presentation abandoned it. `FAILED`: a protocol error, a peer that failed verification, or an exchange the agent could not resume. A presentation flow in which at least one schema was presented ends `COMPLETED`. An onboarding flow that ended `REFUSED` or `WITHDRAWN` reopens when the registry shows the entry validated ([VT-PROTO-OP-3]).
- [VSA-ADM-FLOW-3] **Steps.** The steps of each type and role, in order. A step marked *input* opens a task when the agent cannot decide by itself.

| Type, role | Keys, in order |
|---|---|
| `ONBOARDING`, `APPLICANT` | `op.started` (the entry exists on the registry), `op.request` (*input* `ONBOARDING_REQUEST`), `op.validating`, `op.information` (*input* `ONBOARDING_INFORMATION`, repeats), `op.result`, `op.offer` (HOLDER entry only: the issuance flow that follows) |
| `ONBOARDING`, `VALIDATOR` | `op.received`, `op.review` (*input* `ONBOARDING_REVIEW`), `op.information` (repeats), `op.validation` (*input* `ONBOARDING_SIGN_VALIDATION` when the VS account cannot sign), `op.result` |
| `ISSUANCE`, `HOLDER` | `iss.request` (when the holder starts), `iss.information` (*input* `ISSUANCE_INFORMATION`, repeats), `iss.offer` (*input* `ISSUANCE_OFFER` unless the policy accepts), `iss.recorded`, `iss.received`, `iss.published` (`PUBLIC` schemas) |
| `ISSUANCE`, `ISSUER` | `iss.received`, `iss.review` (*input* `ISSUANCE_REVIEW`; skipped when the offer was given at the start or the policy decides), `iss.offered`, `iss.recording`, `iss.delivered` |
| `PRESENTATION`, `HOLDER` | `pres.received`, `pres.approval` (*input* `PRESENTATION_APPROVAL`; skipped for schemas declared on request), `pres.answered`, `pres.recorded`, `pres.presented` |
| `PRESENTATION`, `VERIFIER` | `pres.requested`, `pres.answer`, `pres.recording`, `pres.received` |

- [VSA-ADM-FLOW-4] **listFlows.** `GET {base}/v5/flows`. Query: `vsId`, `type`, `role`, `status` (repeatable), `attention` (boolean: `WAITING_INPUT` or `BLOCKED`), `schemaId`, `peer`, `accreditationId`, `exchangeId`, `reference`, `includeFinal` (boolean, default false), `limit`, `cursor`. Order: `lastEventAt` descending. The items carry the flow without `timeline`, `data` and `tasks[].data`.
- [VSA-ADM-FLOW-5] **countFlows.** `GET {base}/v5/flows/count`, the same filters without `limit` and `cursor`. Answer: `{ total, byStatus: { <status>: n } }`.
- [VSA-ADM-FLOW-6] **getFlow.** `GET {base}/v5/flows/{flowId}`. Answer: the flow in full.
- [VSA-ADM-FLOW-7] **requestCredential.** `POST {base}/v5/flows/issuances/requests`. Body: `vsId`, `issuer` (a DID), `schemaId`, OPTIONAL `claims`, `documentIds[]`, `reference`. Answer `201`: the flow, of type `ISSUANCE` and role `HOLDER`. The agent verifies the issuer ([VT-PROTO-VERIF]) before it sends the request.
- [VSA-ADM-FLOW-8] **offerCredential.** `POST {base}/v5/flows/issuances/offers`, kind A. Body: `vsId`, `peer` (a DID), `schemaId`, OPTIONAL `reference`, OPTIONAL `offer`: `{ claims, validUntil, comment, summaryDocumentId, replaces }` as [VSA-ADM-TASK-6] defines for the action `offer`. Answer `201`: the flow, of type `ISSUANCE` and role `ISSUER`. With `offer`, the agent validates the claims ([VSA-ADM-TASK-3]) and sends the offer; without it, the flow opens at `iss.review` with an `ISSUANCE_REVIEW` task.
- [VSA-ADM-FLOW-9] **requestPresentation.** `POST {base}/v5/flows/presentations/requests`. Body: `vsId`, `peer` (a DID), `requests[]` (`{ schemaId, anchored }`), OPTIONAL `purpose`, `reference`. Answer `201`: the flow, of type `PRESENTATION` and role `VERIFIER`. The agent MUST refuse with `invalid-content`: a schema declared `PUBLIC`; a mix of schemas declared on request with schemas declared on approval or for persons ([VT-PRES-VS-3]); `anchored` false for a schema whose presentation validity period is greater than 0 ([VT-PRES-VS-9]); `anchored` true for a User Agent schema.
- [VSA-ADM-FLOW-10] **retryFlow.** `POST {base}/v5/flows/{flowId}/retry`. Answer `200`: the flow. The agent tries the blocked step again at once. `state-conflict` when the flow is not `BLOCKED`.
- [VSA-ADM-FLOW-11] **reportTransaction.** `POST {base}/v5/flows/{flowId}/transactions`, kind A. Body: `txHash`. Answer `202`: the flow. The agent MUST confirm the transaction and its effect through an indexer before it acts on it, and MUST ignore a report it cannot confirm.
- [VSA-ADM-FLOW-12] An onboarding flow is opened by the agent, in the role `APPLICANT` when the registry shows a pending entry of the identifier of a tenant, and in the role `VALIDATOR` when it shows a pending entry under an accreditation of a tenant and the request of the applicant arrives ([VT-PROTO-OP-1]). No call starts one.
- [VSA-ADM-FLOW-13] A flow with a user agent is opened by the application interface ([VSA-APP]) or by the user agent. No call of this section starts one.

### [VSA-ADM-TASK] Tasks

- [VSA-ADM-TASK-1] **Model.** A task has: `taskId`, `flowId`, `vsId`, `kind`, `openedAt`, `deadline` (or `null`), `data` (what a person needs to decide, as [VSA-ADM-TASK-2] states), `actions[]` (the keys of [VSA-ADM-TASK-6] the task accepts now), `canAct` (boolean), `reason` (when `canAct` is false), `version`.
- [VSA-ADM-TASK-2] **Kinds.** The agent emits the kinds of this table and no other. `data` carries what the row names.

| Kind | Role | `data` |
|---|---|---|
| `ONBOARDING_REQUEST` | applicant | The entry (`role`, `schemaId`, `validatorDid`, `escrow`), the offer of the validator when it publishes one |
| `ONBOARDING_INFORMATION` | applicant | `text` of the request; `schemaIds[]` requested with, per schema, the state of the presentation that answers it (`PRESENTED`, `AWAITING_APPROVAL` with its `flowId`, `PUBLIC`, `NONE`); `url`, `urlExpiresAt`; what was already sent |
| `ONBOARDING_REVIEW` | validator | The applicant (`did`), the entry (`role`, `schemaId`, requested fees, escrowed amounts, date), the claims and documents received by round, the presentations obtained; for a renewal, the terms of the current entry |
| `ONBOARDING_SIGN_VALIDATION` | validator | The decision taken (`validate` data), and `reason` why a person signs: `NO_VS_ACCOUNT` or `NOT_AUTHORIZED` |
| `ISSUANCE_INFORMATION` | holder | As `ONBOARDING_INFORMATION`, for an issuance |
| `ISSUANCE_OFFER` | holder | `issuer`, `schemaId`, `claims`, `recorded` (boolean), `comment`, `replaces`, `summaryDocumentId` |
| `ISSUANCE_REVIEW` | issuer | `holder`, `schemaId`, the claims and documents submitted, `holderEntry` (the HOLDER entry when the schema requires one, else `null`), `fees` the Corporation will pay |
| `PRESENTATION_APPROVAL` | holder | `verifier`, `basis[]` per schema (`ACCREDITATION`, `CREDENTIAL`, `OPEN`), `purpose`, per schema `recorded`, `anchored` and `credentials[]` presentable (`credentialId`, `issuer`, `receivedAt`, `validUntil`, `claims`) |

- [VSA-ADM-TASK-3] **Claims.** Wherever an action carries `claims`, the agent MUST validate them against the JSON Schema of the credential schema (draft 2020-12), with the `id` of the subject set by the agent to the identifier of the holder, and MUST refuse a failure with `invalid-content` and one violation per failing path.
- [VSA-ADM-TASK-4] **listTasks.** `GET {base}/v5/tasks`. Query: `vsId`, `kind`, `limit`, `cursor`. Order: `openedAt` ascending. The items carry the task without `data`. **countTasks.** `GET {base}/v5/tasks/count`, query `vsId`. Answer: `{ total, actionable }`, the second counted for the caller. **getTask.** `GET {base}/v5/tasks/{taskId}`.
- [VSA-ADM-TASK-5] **Who may act.** A member of the group acts on every task. A delegate acts on a task bound to a message type when its authorization lists it, and on every task bound to none. A person with an identity-provider token acts on every task bound to none. The bindings: `ONBOARDING_REQUEST` and `ONBOARDING_INFORMATION` to `StartOnboarding`, `RenewOnboarding` for a renewal; `ONBOARDING_REVIEW` and `ONBOARDING_SIGN_VALIDATION` to `ValidateOnboarding`; the other kinds to none. `canAct` and `reason` state the result for the caller.
- [VSA-ADM-TASK-6] **submitTask.** `POST {base}/v5/tasks/{taskId}/actions`. Body: `action`, `version`, `data`. Answer `200`: the flow. Errors: `version-conflict`, `not-allowed`, `state-conflict` when the task is closed, `invalid-content`.

| Kind | `action` | `data` |
|---|---|---|
| `ONBOARDING_REQUEST` | `send` | `claims`, `documentIds[]` |
| `ONBOARDING_INFORMATION`, `ISSUANCE_INFORMATION` | `send` | `claims`, `documentIds[]` |
| | `withdraw` (onboarding), `abandon` (issuance) | none. For an onboarding, the agent acts once the registry shows the withdrawal |
| `ONBOARDING_REVIEW` | `request-information` | `text`; OPTIONAL `schemaIds[]`, `url` (`https`), `urlExpiresAt` |
| | `validate` | `validationFees`, `issuanceFees`, `verificationFees`, `issuanceFeeDiscount`, `verificationFeeDiscount`; OPTIONAL `effectiveUntil`, `summaryDocumentId` |
| | `refuse` | OPTIONAL `comment` |
| `ONBOARDING_SIGN_VALIDATION` | `report-transaction` | `txHash` |
| `ISSUANCE_OFFER` | `accept`, `decline` | none |
| `ISSUANCE_REVIEW` | `request-information` | as `ONBOARDING_REVIEW` |
| | `offer` | `claims`; `validUntil`, REQUIRED under a revocable-digest schema; OPTIONAL `comment`, `summaryDocumentId`, `replaces` |
| | `refuse` | `reason`: `invalid-schema`, `invalid-claims`, `silent`; OPTIONAL `comment` |
| `PRESENTATION_APPROVAL` | `approve` | `selection[]`: `{ schemaId, credentialIds[] }`, possibly empty |
| | `decline` | none |

- [VSA-ADM-TASK-7] An action closes the task. The agent MUST emit the message or the transaction the action leads to before it answers, or MUST answer with the flow `BLOCKED` when it cannot ([VSA-ADM-BLOCK]).
- [VSA-ADM-TASK-8] The agent MUST close a task whose flow ends, and MUST close an `ISSUANCE_OFFER` task when the offer expires.

### [VSA-ADM-DOC] Documents

- [VSA-ADM-DOC-1] A document belongs to a flow and to a round: the request, the answer or the offer it is sent with. Its fields: `documentId`, `flowId`, `name`, `mediaType`, `size`, `digestSri`, `direction` (`OUT`, `IN`), `round` (the message it was sent with, or `null` while not sent), `createdAt`.
- [VSA-ADM-DOC-2] **uploadDocument.** `POST {base}/v5/flows/{flowId}/documents`, body `multipart/form-data` with one part `file`. Answer `201`: the document. Errors: `too-large`, `unsupported-media-type`, `state-conflict` when the flow is final.
- [VSA-ADM-DOC-3] **listDocuments.** `GET {base}/v5/flows/{flowId}/documents`. Order: `createdAt` ascending. **downloadDocument.** `GET {base}/v5/documents/{documentId}`, answer: the bytes, with `Content-Disposition: attachment`, `Content-Type` as stored, and `X-Content-Type-Options: nosniff`. **deleteDocument.** `DELETE {base}/v5/documents/{documentId}`, answer `204`; `state-conflict` once the round is sent.
- [VSA-ADM-DOC-4] A document sent to a peer is carried as an attachment of the binding ([VTB-DC-MSG-3]), with its digest. A document received is stored with the digest the peer gave, verified.

### [VSA-ADM-BLOCK] Blocked flows

- [VSA-ADM-BLOCK-1] Before it sends a transaction or a message, the agent MUST check what the registry will check ([VSA-VPR-PRE]). A flow whose next step cannot proceed for a reason outside the exchange is `BLOCKED`, with one of the reasons of this table. `retries` says whether the agent tries again by itself, and `nextRetryAt` when.

| Reason | Meaning | Agent retries | `data` |
|---|---|---|---|
| `NGF_ACCEPTANCE` | The Corporation must accept the version in force of the network governance framework | Yes, on each change read | `version` |
| `EGF_ACCEPTANCE` | The Corporation has not accepted the governance framework of the ecosystem of the schema | Yes | `ecosystemDid`, `version` |
| `BARRED` | The Corporation or its participation is barred, on the network or in the ecosystem | Yes | `scope`, `kind` (`SLASH`, `EXCLUSION`) |
| `NO_ACCREDITATION` | The exchange needs an accreditation the tenant does not hold | Yes | `role`, `schemaId` |
| `VS_ACCOUNT` | The service entry names no VS account, or the account is not authorized for the message | Yes | `msgType` |
| `BUDGET` | The operation budget does not cover the amount | Yes | `required`, `available`, `nextCycleAt` |
| `FEES` | The network fee cannot be paid | Yes | `payer` |
| `FUNDS` | The funding account cannot cover the trust fees and the deposit | Yes | `required`, `available`, `account` |
| `EXCHANGE_RATE` | No valid exchange rate | Yes | none |
| `IDENTIFIER` | The identifier of the tenant or of the peer is being rotated | Yes | `did` |
| `UNAVAILABLE` | An indexer, the chain or the peer cannot be reached | Yes | `target` |
| `TRANSACTION` | A transaction failed for another reason | No | `txHash`, `code`, `log` |

- [VSA-ADM-BLOCK-2] The agent MUST retry a blocked step when it reads a change of the fact that blocked it, when a transaction is reported for the flow, and at least every 10 minutes, until the step proceeds or the flow ends. A retry that fails leaves the flow `BLOCKED` with the current reason.

### [VSA-ADM-WAL] The service and its credentials

- [VSA-ADM-WAL-1] **getService.** `GET {base}/v5/services/{vsId}`. Answer: `vsId`, `vid`, `corporationId`, `condition` ([VSA-LIFE-TEN-1]), `serviceCredential` (`{ exchangeId, issuedAt, validUntil }` or `{ blocked: reason }`), `identityCredential` (the Organization or Persona credential presented: `{ credentialId, schemaId, validUntil, replacementHeld }` or `null`), `published[]` (the `LinkedVerifiablePresentation` entries), `counts` (`credentials`, `openTasks`, `blockedFlows`).
- [VSA-ADM-WAL-2] **Credential model.** A credential the tenant holds has: `credentialId`, `vsId`, `schemaId`, `ecosystemDid`, `issuer`, `container` ([VSA-VTI-CONT]), `summary` (the claims the agent selects for a list), `validFrom`, `validUntil`, `state` (`NOT_YET_VALID`, `VALID`, `EXPIRED`, `REVOKED`, `ISSUER_NOT_RESOLVED`), `presentation` (`PUBLISHED`, `ON_REQUEST`, `ON_APPROVAL`, `PENDING_REPLACEMENT`), `exchangeId`, `receivedAt`, `replaces`, `replacedBy`, `replacesFrom`.
- [VSA-ADM-WAL-3] `state` is read at the time of the call: `ISSUER_NOT_RESOLVED` while trust resolution of the issuer through an indexer ([IDX-VT-QRY-1]) does not return it as a Verifiable Service ([TR-6]); `REVOKED` from the status of the credential or the digest ([TR-11]).
- [VSA-ADM-WAL-4] **listCredentials.** `GET {base}/v5/services/{vsId}/credentials`. Query: `schemaId`, `state`, `presentation`, `limit`, `cursor`. Order: `receivedAt` descending. **getCredential.** `GET {base}/v5/credentials/{credentialId}`. Answer: the credential with `claims` in full, `issuance` (`exchangeId`, `recordedAt`, `digest`), `requesters` (who may request it under its schema: the presentation mode and the holders of accreditations), and `presentedCount` over `period` (query, default 30 days).

### [VSA-ADM-PRES] Presentations

- [VSA-ADM-PRES-1] **Made.** One entry per presentation request a tenant received, with: `presentationId`, `vsId`, `at`, `verifier` (`did`, and `identity` as resolved then), `schemaIds[]`, `credentialId` presented or `null`, `outcome` (`PRESENTED`, `DECLINED`, `REFUSED` with `reason`, `NOTHING_TO_PRESENT`), `recorded` (boolean), `flowId`. A request the tenant refused before any disclosure, because the requester was not authorized, is an entry with `outcome` `REFUSED`.
- [VSA-ADM-PRES-2] **listPresentationsMade.** `GET {base}/v5/services/{vsId}/presentations/made`. Query: `credentialId`, `schemaId`, `peer`, `outcome`, `from`, `to`, `limit`, `cursor`. Order: `at` descending. **getPresentationMade.** `GET {base}/v5/presentations/made/{presentationId}`: the entry with `disclosed` and `purpose`.
- [VSA-ADM-PRES-3] **Received.** One entry per presentation request a tenant sent, with: `presentationId`, `vsId`, `at`, `holder` (`did`, `identity`), `schemaId`, `outcome` (`PRESENTED`, `NO_ANSWER`), `state` of the credential received as read at the call ([VSA-ADM-WAL-3], with `since` for `REVOKED` and `EXPIRED`), `flowId`.
- [VSA-ADM-PRES-4] **listPresentationsReceived.** `GET {base}/v5/services/{vsId}/presentations/received`, query `peer`, `schemaId`, `outcome`, `from`, `to`, `limit`, `cursor`, order `at` descending. **getPresentationReceived.** `GET {base}/v5/presentations/received/{presentationId}`: the entry with `claims` and `checks[]`, each `{ check, result, at }` with `check` in `SIGNATURE`, `ISSUER_AUTHORIZED_AT_ISSUANCE`, `ISSUER_VERIFIED`, `NOT_REVOKED`, `WITHIN_VALIDITY`, `HOLDER_BINDING`, `ANCHORED`.
- [VSA-ADM-PRES-5] **getPresentationEvidence.** `GET {base}/v5/presentations/{presentationId}/evidence`: `presentation` (as signed), `exchangeId`, `txHash` or `null`, `digest` or `null` ([VT-PRES-VS-7]).
- [VSA-ADM-PRES-6] The agent MUST keep a presentation received, with its evidence, for the retention period of the tenant ([VSA-ADM-SET-4]), and MUST keep the entry of [VSA-ADM-PRES-3] without the presentation after that period.

### [VSA-ADM-ISSUED] Credentials issued

- [VSA-ADM-ISSUED-1] An issued credential has: `credentialId`, `vsId`, `holder` (`did`), `schemaId`, `exchangeId`, `container`, `validFrom`, `validUntil`, `state` (`VALID`, `EXPIRED`, `REVOKED`), `revokedAt`, `replaces`, `replacedBy`, `flowId`.
- [VSA-ADM-ISSUED-2] **listIssuedCredentials.** `GET {base}/v5/services/{vsId}/issued`, kind A. Query: `holder`, `schemaId`, `state`, `from`, `to`, `limit`, `cursor`. Order: `validFrom` descending. **getIssuedCredential.** `GET {base}/v5/issued/{credentialId}`, kind A: with `claims`.
- [VSA-ADM-ISSUED-3] **revokeIssuedCredential.** `POST {base}/v5/issued/{credentialId}/revoke`, kind A. Body: OPTIONAL `reason`. Answer `200`: the credential, `REVOKED`. The agent MUST update the status list of the credential ([VSA-PUB-VT-4]), MUST send Revoke Digest when the schema anchors a revocable digest ([VSA-VPR-TX-1]), and MUST send `credential-state` to the holder ([VT-PROTO-NOTIF-1]). `state-conflict` when the credential is already `REVOKED`.

### [VSA-ADM-SET] Settings of a tenant

- [VSA-ADM-SET-1] Every call of this section is for kind G. The agent MUST refuse another caller with `not-allowed`. Every write is an act. Each settings object carries `updatedAt` and `updatedBy`.
- [VSA-ADM-SET-2] **Sign-in.** `GET`, `PUT {base}/v5/services/{vsId}/settings/sign-in`. Object: `wallet` (boolean), `identityProvider` (`null` or `{ issuer, audience, requiredClaims: { <claim>: <value> }, subjectClaim, allowedOrigins[] }`). The agent MUST refuse with `invalid-content` a `PUT` that switches off the last way that is on, and an `issuer` whose discovery document it cannot read. The `VsAgentAdminAPI` entry follows ([VSA-PUB-DIDDOC-2]).
- [VSA-ADM-SET-3] **Service credential claims.** `GET`, `PUT {base}/v5/services/{vsId}/settings/service-credential`. Object: `claims`, as the Service schema defines them ([ECS-SERVICE]), and `credential` (`{ exchangeId, issuedAt }` or `{ blocked: reason }`). A `PUT` makes the agent issue a new Service credential ([VSA-VTI-SELF]); the answer carries the result.
- [VSA-ADM-SET-4] **Policy.** `GET`, `PUT {base}/v5/services/{vsId}/settings/policy`. Object: `acceptOffersFrom[]` (`{ issuer, schemaIds[] }`: offers accepted without a task), `autoIssue[]` (`{ schemaId }`: requests from a holder with the HOLDER entry the schema requires, issued without a task when the claims validate), `presentationRetention` (a duration, default `31536000s`), `offerValidity` (a duration the offers of the tenant stay open, default `604800s`).
- [VSA-ADM-SET-5] **Onboarding offers.** `GET`, `PUT`, `DELETE {base}/v5/services/{vsId}/settings/offers/{validatorAccreditationId}`. Object: the descriptor of [VSA-PUB-OBS-2] without `apiVersion`, `chainId` and `validatorAccreditationId`, which the agent sets. The `EcosystemOnboardingService` entry follows.
- [VSA-ADM-SET-6] **Service entries.** `GET`, `POST {base}/v5/services/{vsId}/settings/entries`, `DELETE .../entries/{entryId}`. Object: `entryId`, `type`, `serviceEndpoint`, `createdAt`. The agent MUST refuse a `type` of [VSA-PUB-DIDDOC-1] that it maintains itself, with `invalid-content`. A caller of kind P MAY read.
- [VSA-ADM-SET-7] **Notifications.** `GET`, `PUT {base}/v5/services/{vsId}/settings/notifications`. Object: `webhook` (`null` or `{ url, secret }`), `events[]` (event types of [VSA-ADM-REC-3]), `expiryWarning` (a duration before the end of validity of the identity credential at which `credential.expiring` is emitted, default `2592000s`). The agent MUST deliver each selected event to `url` as [VSA-APP-4] states.

### [VSA-ADM-REC] Acts and events

- [VSA-ADM-REC-1] **listActs.** `GET {base}/v5/acts`. Query: `vsId`, `from`, `to`, `author`, `limit`, `cursor`. Order: `at` descending. An act: `actId`, `vsId`, `at`, `action` (the call name), `target` (`{ kind, id }`), `author` (`{ kind: "ACCOUNT" \| "PERSON" \| "AGENT", id }`). To a caller of kind P, `author.id` of an `ACCOUNT` is `null`.
- [VSA-ADM-REC-2] The agent records an event each time a flow, a task, a credential, a presentation or a setting of a tenant changes, and keeps events for `EVENT_RETENTION`. An event: `position` (increasing, opaque), `at`, `vsId`, `type`, `target` (`{ kind, id }`), `version` of the target.
- [VSA-ADM-REC-3] The event types: `flow.created`, `flow.changed`, `flow.ended`, `task.opened`, `task.closed`, `credential.received`, `credential.state`, `credential.expiring`, `credential.issued`, `credential.revoked`, `presentation.made`, `presentation.received`, `settings.changed`, `service.condition`.
- [VSA-ADM-REC-4] **listEvents.** `GET {base}/v5/events`. Query: `after` (a position), `limit`. Order: `position` ascending. Answer: `items`, `nextPosition`, `reset` (boolean: `after` is no longer kept). **stream.** The same path with `Accept: text/event-stream`, as [VSP-EVT-2] states, when the descriptor announces it. The events are those of the tenants the caller reaches.

## [VSA-TEN] Tenant Management Interface

*The internal interface through which the software that hosts tenants prepares, activates, exports, closes and discards them, and follows what happened. Every call can be repeated without harm. It is served only with `TENANCY` `multi`.*

### [VSA-TEN-CONV] Conventions

- [VSA-TEN-CONV-1] The interface is served on `TENANCY_LISTEN`, without authentication. Every path starts with `/v5`. Bodies and answers are JSON ([VSP-API-2], [VSP-API-4] to [VSP-API-6]). The agent MUST NOT serve it on the host of any tenant nor at any address.
- [VSA-TEN-CONV-2] A call that starts work answers at once with the tenant as it is; a fact announces the end ([VSA-TEN-FACTS]).
- [VSA-TEN-CONV-3] An error is a problem details object with `type` `urn:verana:vsa:tenancy:` followed by: `invalid-request` (`400`), `not-found` (`404`), `conflict` (`409`, the condition does not accept the operation, or a preparation contradicts an earlier one for the same id; `condition` is carried), `full` (`409`, the installation takes no new tenant), `internal` (`500`), `unavailable` (`503`).

### [VSA-TEN-INST] The installation

- [VSA-TEN-INST-1] **getInstallation.** `GET /v5/installation`. Answer: `contractVersion` (`5.0` for this document), `chainId`, `vprId`, `tenants` (not `closed`), `limit` (`TENANT_LIMIT`), `accepting` (boolean), `healthy` (boolean), `openPaths[]` ([VSA-PUB-OPEN-1]), `position` (of the last fact), `containers[]`.
- [VSA-TEN-INST-2] `accepting` is false while `tenants` is at `limit` or the installation cannot reach an indexer. `healthy` is false while the installation serves no tenant.

### [VSA-TEN-OPS] Operations on a tenant

- [VSA-TEN-OPS-1] **The tenant object**: `tenantId` (given by the caller), `corporationId`, `name` (the label of its host: `<name>.<TENANT_DOMAIN>`), `condition` (`preparing`, `prepared`, `active`, `closed`, `failed`), `did`, `vsAccount`, `vsId`, `providerEntry`, `failure`, `exportedAt`, `address` (the `{base}` of its administration interface), each `null` while unknown.
- [VSA-TEN-OPS-2] **prepareTenant.** `PUT /v5/tenants/{tenantId}`. Body: `corporationId`, `name`, `ownAccount` (boolean). Answer `200`: the tenant, `preparing` or further. The agent creates the identifier on the host of the tenant and its keys, and gives it the VS account it holds for the Corporation, or creates one when it has none or when `ownAccount` is true. It writes nothing on the registry. A repeat with the same body answers the tenant as it is; a repeat with another body answers `conflict`. Error `full`.
- [VSA-TEN-OPS-3] A preparation MUST end, as `prepared` or `failed`, within 60 seconds.
- [VSA-TEN-OPS-4] **getTenant.** `GET /v5/tenants/{tenantId}`. **listTenants.** `GET /v5/tenants`, query `condition`, `corporationId`, `limit`, `cursor`, order by `tenantId`.
- [VSA-TEN-OPS-5] **activateTenant.** `POST /v5/tenants/{tenantId}/activate`. Body: `vsId`, OPTIONAL `providerEntry` (a DID URL). Accepted when `prepared`. The agent MUST verify through an indexer ([IDX-VS-QRY-1]) that the entry `vsId` names `did` and `vsAccount` and is owned by `corporationId`, and MUST answer `conflict` otherwise. It then serves the tenant, publishes its DID Document with the `HostingProvider` entry when `providerEntry` is given, and starts [VSA-LIFE-TEN-4].
- [VSA-TEN-OPS-6] **exportTenant.** `POST /v5/tenants/{tenantId}/export`. Body: `destination`, a URL for one `PUT`. Accepted when `active`. The agent writes the data of the tenant without its keys to `destination` in the format of [VSA-DATA-3], and emits `tenant.exported`.
- [VSA-TEN-OPS-7] **closeTenant.** `POST /v5/tenants/{tenantId}/close`. Accepted when `active`. The agent stops serving the tenant, ends every flow of the tenant as `FAILED`, destroys its keys and its data, and emits `tenant.closed`. The VS account stays while another tenant of the Corporation uses it; its key is destroyed when none does. Closing is final.
- [VSA-TEN-OPS-8] **discardTenant.** `DELETE /v5/tenants/{tenantId}`. Accepted when `preparing`, `prepared` or `failed`. Answer `204`. Nothing of the tenant remains.
- [VSA-TEN-OPS-9] The agent is told nothing of a suspension. It serves an `active` tenant until it is closed ([VSA-PUB-OPEN-2]).

### [VSA-TEN-FACTS] Facts

- [VSA-TEN-FACTS-1] A fact: `position`, `occurredAt`, `type`, `tenantId` (or `null` for a fact of the installation), `data`. Types: `tenant.prepared` (`did`, `vsAccount`), `tenant.failed` (`failure`), `tenant.active`, `tenant.exported` (`ok`, `failure`), `tenant.closed`, `tenant.identifier-lost` (`vsId` of the entry that now holds the identifier, or `null`, [VSA-OVR-TEN-4]), `installation.health` (`healthy`), `installation.accepting` (`accepting`).
- [VSA-TEN-FACTS-2] **listFacts.** `GET /v5/facts`, query `after`, `limit` (1 to 1000, 200 when absent). Order: `position` ascending. Answer: `items`, `nextPosition`, `reset`. Facts are kept for `EVENT_RETENTION`.
- [VSA-TEN-FACTS-3] **stream.** The same path with `Accept: text/event-stream`, as [VSP-EVT-2] states, with `tenantId` as the `event` name prefix. OPTIONAL; announced by `eventStream` in the installation object.

## [VSA-APP] Application Interface

*The internal interface of the application a tenant was built for: a chatbot, a portal, a system that runs exchanges with user agents. Its scopes are those of the v4 Administration API, kept for the application, under tenant naming.*

- [VSA-APP-1] The interface is served on `APP_LISTEN`, without authentication, under `/v5/tenants/{tenantId}/`. Every method of the v4 scopes `agent`, `didcomm`, `openid4vc` and `anoncreds` of the v4 specification is served under that prefix, with the body and the answer it had, and with the conventions of [VSA-ADM-CONV-1] and the errors of [VSA-ADM-CONV-4] in the place of the v4 envelope. A method the v4 scope `vt` served is not carried over: a flow is run through [VSA-ADM-FLOW] and [VSA-ADM-TASK], which the interface serves under the same prefix for every tenant.
- [VSA-APP-2] The application MAY declare service entries of the DID Document of its tenant ([VS-SVC-3]) through the method of [VSA-ADM-SET-6], served here for every type the agent does not maintain itself.
- [VSA-APP-3] The application MAY run an exchange with a user agent over the trusted channel of the tenant. The agent verifies the user agent ([VS-CONN-VUA]) and reports the flow with a `peer` of kind `USER_AGENT`.
- [VSA-APP-4] **Webhook.** The agent delivers each event of [VSA-ADM-REC-3] of a tenant, and each DIDComm message it receives for the tenant that belongs to no exchange of the Verifiable Trust Protocol, to the `webhook` of the notification settings of the tenant, as a `POST` with the event as body, a `Verana-Signature` header (HMAC-SHA256 of the body with `secret`, hex), and a retry with exponential delay for 24 hours on a status other than `2xx`.
- [VSA-APP-5] With `TENANCY` `single`, `{tenantId}` is `default`.

## [VSA-VPR] Registry and Indexer

*What a tenant writes on the registry, through its VS account, and what the installation reads.*

### [VSA-VPR-TX] Transactions

- [VSA-VPR-TX-1] The agent signs, with the VS account of a tenant, these messages and no other: Record Credential Issuance ([MOD-AC-MSG-10]), Record Credential Presentation ([MOD-AC-MSG-16]), Validate Onboarding ([MOD-AC-MSG-3]), Trigger Resolver ([MOD-AC-MSG-15]), Store Digest ([MOD-DI-MSG-1]), Revoke Digest ([MOD-DI-MSG-2]). Each carries `signer` set to the VS account and the service entry it acts for.
- [VSA-VPR-TX-2] The agent MUST send a message only when the registry shows the VS account of the tenant authorized for its type, and MUST open an `ONBOARDING_SIGN_VALIDATION` task instead of Validate Onboarding when it is not. Every other message type it cannot send blocks the flow with `VS_ACCOUNT`.
- [VSA-VPR-TX-3] One queue and one sender per VS account. The agent MUST send the messages of an account in the order of the queue, MUST set `max_trust_fees` on each message from the fees read at the pre-check, and MUST put several messages in one transaction when the queue holds several.
- [VSA-VPR-TX-4] The agent MUST confirm each transaction by its hash through an indexer, and MUST read the record it created ([IDX-EX-QRY-1], [IDX-DI-QRY-1], [IDX-AC-QRY-1]), before it moves the flow on, and MUST record the hash and the outcome in the timeline.
- [VSA-VPR-TX-5] A transaction that fails blocks the flow with the reason the pre-check of [VSA-VPR-PRE] maps the error to, or `TRANSACTION`. A message of a flow that ended is dropped from the queue.
- [VSA-VPR-TX-6] Trigger Resolver is sent after each change of the DID Document of a tenant that adds or removes a published credential or a VTJSC, and after each new Service credential ([VS-REQ-8]).

### [VSA-VPR-PRE] Pre-checks

- [VSA-VPR-PRE-1] Before it queues a message, the agent MUST read through an indexer and MUST map a failure to a reason of [VSA-ADM-BLOCK-1]:

| Read | Method | Reason on failure |
|---|---|---|
| Acceptance of the network governance framework by the Corporation | [IDX-GF-QRY-6] | `NGF_ACCEPTANCE` |
| Acceptance of the ecosystem governance framework by the Corporation | [IDX-GF-QRY-6] | `EGF_ACCEPTANCE` |
| Bars on the Corporation, its participation and in the ecosystem | [IDX-TD-QRY-1], [IDX-AC-QRY-2] | `BARRED` |
| The accreditation the message needs | [IDX-AC-QRY-2] | `NO_ACCREDITATION` |
| The service entry, its VS account and its message types | [IDX-VS-QRY-1] | `VS_ACCOUNT` |
| The operation budget of the account | [IDX-VS-QRY-1] | `BUDGET` |
| The fee allowance of the account | [IDX-VS-QRY-1], [IDX-DE-QRY-3] | `FEES` |
| The spendable balance of the funding account, the sponsor's `remaining_spend` included | The indexer | `FUNDS` |
| The exchange rate | [IDX-XR-QRY-1] | `EXCHANGE_RATE` |

- [VSA-VPR-PRE-2] The agent MUST make every read of [VSA-VPR-PRE-1] through an indexer, and MUST NOT read the node for them.
- [VSA-VPR-PRE-3] The agent MUST compute the fees of an exchange from the accreditation entries of the parties, as the VPR spec states for each message, and MUST carry them in `fees` of the tasks and in `max_trust_fees`.

### [VSA-VPR-READ] Reads and subscriptions

- [VSA-VPR-READ-1] The agent MUST hold one subscription to an indexer ([IDX-VT-SUB-1]) for the identifiers of all its tenants and the Corporations they belong to, in groups of at most 10,000 identifiers, and MUST read from its changes: a service entry that appears, changes its VS account, its owner or its identifier; a group or a delegate that changes; an accreditation that is started, validated, renewed, revoked or withdrawn; an exchange record or a digest that concerns a tenant.
- [VSA-VPR-READ-2] The agent MUST act on a change within 60 seconds of the block that carries it, for admission ([VSA-ADM-AUTH-4]), ownership ([VSA-OVR-TEN-4]), onboarding flows ([VSA-ADM-FLOW-12]), blocked flows ([VSA-ADM-BLOCK-2]) and accreditation notifications ([VT-PROTO-NOTIF-2]).
- [VSA-VPR-READ-3] Every other read uses the methods of the Indexer v5 specification named in this document. The agent MUST try the indexers of `VPR_INDEXER_URLS` in order and MUST report `UNAVAILABLE` when none answers.
- [VSA-VPR-READ-4] The agent MUST run trust resolution through an indexer ([IDX-VT-QRY-1]), and MUST NOT run it itself. It MUST run it for each peer verification, for each `ISSUER_NOT_RESOLVED` state and for the identity of a peer in a presentation entry.

## [VSA-VTI] Verifiable Trust Behaviors

*What the agent does as a Verifiable Service, by the rules of the VT spec and the binding, and what it adds.*

### [VSA-VTI-CONT] Containers

- [VSA-VTI-CONT-1] The agent MUST support the W3C Verifiable Credentials container ([VT-CRED-W3C]) and the AnonCreds container ([VT-CRED-ANON]), for issuance, holding, presentation and verification, in the format each credential schema declares ([VT-DECL]).
- [VSA-VTI-CONT-2] The agent MAY support the SD-JWT VC container ([VT-CRED-SDJWT]) over the trusted channel ([VTB-DC-ISS-SDJWT-1] to -4, [VTB-DC-PRES-SDJWT-1] to -2). The descriptor and the installation object list the containers supported. A schema that declares a container the agent does not support blocks the flow with `TRANSACTION` and `code` `unsupported-container`.
- [VSA-VTI-CONT-3] The agent MUST issue each credential in the format its schema declares, and MUST refuse an offer, a request or a presentation in another format with the error of the binding.

### [VSA-VTI-SELF] Self-issued credentials and the essential credentials

- [VSA-VTI-SELF-1] When the Service credential claims of a tenant are set ([VSA-ADM-SET-3]), the agent MUST issue a Service credential ([ECS-SERVICE]) to the identifier of the tenant, record its issuance with an `exchange_id` the tenant chooses, publish it as a Linked Verifiable Presentation and send Trigger Resolver, in one change of the DID Document ([VS-REQ-2], [VSA-PUB-DID-2]). A failure of the record blocks with the mapped reason and leaves the former credential published.
- [VSA-VTI-SELF-2] A tenant presents exactly one Service credential and exactly one Organization or Persona credential at a time ([VS-REQ-3]). The agent MUST replace the former in the DID Document when the new one is recorded, in one change.
- [VSA-VTI-SELF-3] When a tenant receives a credential of a `PUBLIC` schema that replaces one it publishes, the agent MUST publish it in the place of the former one from `validFrom`, and MUST report it as `PENDING_REPLACEMENT` until then.
- [VSA-VTI-SELF-4] When the agent receives a credential of a `PUBLIC` schema, it MUST publish it and send Trigger Resolver ([VS-REQ-5], [VS-REQ-8]). The DID Document of a tenant MUST present none of the credentials of a schema that is not `PUBLIC` ([VS-REQ-4]).
- [VSA-VTI-SELF-5] The agent MUST emit `credential.expiring` for the identity credential of a tenant at `expiryWarning` before its end of validity, and MUST open no task for it.

### [VSA-VTI-OP] Onboarding

- [VSA-VTI-OP-1] As applicant, the agent MUST open the flow at `op.started` when the registry shows a pending entry of the identifier of a tenant, MUST open the channel with the service of the validator accreditation entry, MUST send the request ([VT-PROTO-OP-1], [VTB-DC-ISS-1]) with the claims and documents it holds or those of the `ONBOARDING_REQUEST` task, and MUST answer each information request as [VSA-ADM-TASK-2] states. A requested schema declared on request is presented by the agent itself; one declared on approval opens a `PRESENTATION_APPROVAL` task in a child flow; a `PUBLIC` one is left to the validator to read.
- [VSA-VTI-OP-2] As validator, the agent MUST accept a request only when the registry shows a pending entry under an accreditation of the tenant whose identifier is the peer of the channel ([VT-PROTO-OP-1]), MUST open `ONBOARDING_REVIEW`, and on `validate` MUST store the digest of the summary when one is given, send Validate Onboarding, wait for its execution, then send the outcome with the summary ([VT-PROTO-OP-3], [VT-PROTO-OP-4]).
- [VSA-VTI-OP-3] For a HOLDER entry, the agent MUST follow the outcome with an issuance flow whose `parentFlowId` is the onboarding flow, in the role the tenant has ([VT-PROTO-OP-5]).
- [VSA-VTI-OP-4] A `withdraw` action, or a withdrawal the registry shows, ends the flow `WITHDRAWN` and sends the notification of the binding to the validator.

### [VSA-VTI-ISS] Issuance

- [VSA-VTI-ISS-1] As issuer, the agent MUST verify the holder ([VT-PROTO-VERIF]), MUST check the HOLDER entry when the schema requires one, MUST send the offer, and on acceptance MUST record the issuance (Record Credential Issuance, with Store Digest when the schema anchors a digest) before it delivers the credential ([VT-PROTO-ISS-1] to [VT-PROTO-ISS-6], [CIB-1] to [CIB-5], [CIT-1] to [CIT-5]). The `exchange_id` of the record is the one the holder gave in its request, or one the agent chooses when the issuer started.
- [VSA-VTI-ISS-2] As holder, the agent MUST verify the issuer on each offer, MUST accept by itself when the policy of the tenant lists the issuer and the schema, and MUST open `ISSUANCE_OFFER` otherwise. On reception it MUST verify the credential against the record ([CIT-3]), MUST store it, MUST publish it when its schema is `PUBLIC` and MUST send `exchange-recorded` as the binding states.
- [VSA-VTI-ISS-3] A re-issuance carries `replaces` ([VT-PROTO-NOTIF-3]); the agent MUST mark the former credential `replacedBy` on reception, and MUST revoke the former issued credential when the schema has a revocable digest.
- [VSA-VTI-ISS-4] An offer stays open for `offerValidity`; the agent then ends the flow `DECLINED` and sends the notification of the binding.

### [VSA-VTI-PRES] Presentation

- [VSA-VTI-PRES-1] As verifier, the agent MUST send the request ([VT-PRES-VS-1], [VTB-DC-PRES-1]), MUST on each answer record the presentation (Record Credential Presentation, with Store Digest when `anchored`) before it asks for the presentation, MUST verify each presentation received as [VT-PRES-VS-6] states and MUST keep the evidence ([VT-PRES-VS-7]). A schema not answered within the time limit of the request is `NO_ANSWER`.
- [VSA-VTI-PRES-2] As holder, the agent MUST verify that the verifier may request each schema ([VT-PRES-VS-2], [PRB-1] to [PRB-5]) and MUST refuse a request from one that may not, before any disclosure. For a schema declared on request it MUST answer by itself with the presentable credentials; for one declared on approval it MUST open `PRESENTATION_APPROVAL`. It MUST present a credential only after it has verified the record of the presentation ([VT-PRES-VS-4]).
- [VSA-VTI-PRES-3] The agent MUST count each presentation made for `presentedCount` and MUST record each request received as an entry of [VSA-ADM-PRES-1].

### [VSA-VTI-NOTIF] Notifications

- [VSA-VTI-NOTIF-1] The agent MUST send `credential-state` on each revocation and each change of validity of a credential it issued, and MUST update `state` of a held credential on each one it receives ([VT-PROTO-NOTIF-1]).
- [VSA-VTI-NOTIF-2] The agent MUST react to an accreditation change it reads from the registry as [VT-PROTO-NOTIF-2] states, and MUST send `service-state` before it rotates or closes an identifier ([VT-PROTO-NOTIF-4]).

### [VSA-VTI-VTJSC] VTJSC and Linked Verifiable Presentations

- [VSA-VTI-VTJSC-1] A tenant that is an ecosystem issues a VTJSC for each credential schema it creates ([VT-JSON-SCHEMA-CRED-W3C]), publishes it as a Linked Verifiable Presentation with the fragment `#vtjsc-<credentialSchemaId>`, and publishes its AnonCreds schema when the schema declares the AnonCreds format. The agent MUST issue the VTJSC through the application interface on request, and MUST re-issue it when the JSON Schema of the credential schema changes on the registry.
- [VSA-VTI-VTJSC-2] **Linked Verifiable Presentations.** The agent MUST publish each presented credential of a tenant as [VT-CRED-W3C-LINKED-VP] states, with one `LinkedVerifiablePresentation` entry per credential, the fragment `#vp-<credentialId>` for a credential of an essential schema and `#vp-<schemaId>-<credentialId>` otherwise, signed by an `assertionMethod` key of the identifier, and MUST remove the entry and the presentation together when the credential is replaced, revoked or expired.

### [VSA-VTI-OID] OpenID4VC

- [VSA-VTI-OID-1] While the OpenID4VC capability of a tenant is on, the agent MUST issue over OpenID4VCI and MUST verify over OpenID4VP the credentials of the schemas its application names, with the same records on the registry as over the trusted channel ([VSA-VTI-ISS-1], [VSA-VTI-PRES-1]), and MUST report each exchange as a flow whose `peer` is `{ kind: "WALLET" }`.
- [VSA-VTI-OID-2] A revocation of a credential issued over OpenID4VCI is published in the status list of the credential ([VSA-PUB-VT-4]).

## [VSA-LIFE] Lifecycle

### [VSA-LIFE-INST] The installation

- [VSA-LIFE-INST-1] An installation starts without any identifier. It MUST serve the tenant management interface, or create the standalone tenant, within 60 seconds of its start, whatever the number of tenants it holds.
- [VSA-LIFE-INST-2] With `TENANCY` `single`, the agent creates the tenant `default` at the first start, on `PUBLIC_URL`, with the Corporation given in `CORPORATION_ID`, prepares it as [VSA-TEN-OPS-2] states, and activates it by itself when the registry shows a service entry that names its identifier and its VS account and is owned by that Corporation. It logs the identifier and the VS account at the end of the preparation.
- [VSA-LIFE-INST-3] At each start the agent MUST read the registry for every tenant it holds and MUST apply [VSA-OVR-TEN-4] before it serves it.

### [VSA-LIFE-TEN] A tenant

- [VSA-LIFE-TEN-1] A tenant is in one condition of [VSA-TEN-OPS-1]. The condition is what the agent does with the tenant, and not the state of a hosted service, which the software that manages tenants decides.
- [VSA-LIFE-TEN-2] A `prepared` tenant holds an identifier whose DID Document the agent has written and does not yet serve, and its keys. The agent serves nothing of a tenant that is not `active`.
- [VSA-LIFE-TEN-3] The identifier of a tenant is created with `DID_METHOD` on the host of the tenant. With `webvh`, the agent holds the update key and the next key of the DID log and publishes the log on activation.
- [VSA-LIFE-TEN-4] An `active` tenant without a Service credential reports `serviceCredential` as `{ blocked: "CLAIMS" }` until its claims are set; it serves its DID Document and its administration interface.
- [VSA-LIFE-TEN-5] A rotation of the identifier of a tenant, read from the registry, is applied by the agent: it serves the new identifier, keeps the former DID Document for the transition window ([VSA-PUB-DID-4]) and resumes its exchanges ([VSA-CHAN-4]). A rotation to an identifier the installation does not hold makes the agent stop serving the tenant at the end of the window, with the fact `tenant.identifier-lost`.

## [VSA-DATA] Data and State

- [VSA-DATA-1] Everything the agent holds belongs to one tenant or to the installation. The agent MUST keep, per tenant: its keys, its DID Document and DID log, its credentials held and issued, its flows with their tasks, documents, timeline and data, its presentations and their evidence, its settings, its acts and its events, its status lists and AnonCreds objects, its queue.
- [VSA-DATA-2] A flow and its records are kept for as long as the tenant exists. A document is kept until its flow ends plus `presentationRetention`. An event, a fact and an act are kept for `EVENT_RETENTION`.
- [VSA-DATA-3] The export of a tenant ([VSA-TEN-OPS-6]) is a ZIP archive with one JSON Lines file per kind of record of [VSA-DATA-1] except the keys and the queue, the documents as files under `documents/`, and a `manifest.json` with `tenantId`, `did`, `exportedAt`, `contractVersion` and the digest of each file.
- [VSA-DATA-4] A backup of the installation restores every tenant with its keys. The agent MUST refuse to start when the store and the key store it finds do not belong together, with a log line.

## [VSA-SEC] Security

- [VSA-SEC-1] Every key is created by the agent and held in `KEY_VAULT_URL` or encrypted at rest with `KEY_ENCRYPTION_KEY`. No call of any interface returns a private key.
- [VSA-SEC-2] A token, a nonce and a webhook secret carry at least 256 bits of secure randomness. None is logged.
- [VSA-SEC-3] The agent MUST compare every `audience` and every `allowedOrigins` entry as strings, a trailing slash aside, and MUST NOT accept a wildcard.
- [VSA-SEC-4] A document is served as an attachment with `nosniff`, and is scanned for its media type on upload. A text of a peer or of a caller is stored and returned as text.
- [VSA-SEC-5] The tenant management interface and the application interface MUST NOT be reachable from the public network of a tenant. The agent MUST refuse a request on either whose `Host` is the host of a tenant.
- [VSA-SEC-6] The agent MUST refuse a URL it is asked to fetch or to call (a `destination`, a `url` of an information request, a webhook, a discovery document) whose host resolves to a loopback, link-local or private address, unless `TENANCY` `single` and the operator allows it in `ALLOW_PRIVATE_URLS`.

## [VSA-OBS] Observability

- [VSA-OBS-1] The agent logs one line per request of each interface with the tenant, the call name, the status and the duration, and no body, no token and no claim.
- [VSA-OBS-2] The agent exposes on a listener of the operator (`METRICS_LISTEN`, OPTIONAL) counters per tenant: flows by type, role and final status; tasks opened and closed; messages received, sent and discarded; transactions sent, failed and confirmed; blocked flows by reason; admission checks; indexer calls by result.
- [VSA-OBS-3] `GET /healthz` on the tenant management listener answers `200` while `healthy`, and `503` otherwise.

## Appendix A: Requirement Index

<!-- generated from the headings and the numbered statements of this document: do not edit by hand -->

| Identifier | Section or statement |
|---|---|
| [VSA-ADM-AUTH-3] | createToken |
| [VSA-ADM-AUTH] | Wallet login |
| [VSA-OVR-DT] | Datetime encoding |
| [VSA-CFG-ENV] | Environment variables |
| [VSA-TEN] | Tenant Management Interface |
| [VSA-LIFE-TEN] | A tenant |
| [VSA-ADM-OIDC] | OpenID Connect sign-in |
| [VSA-ADM-REC-4] | listEvents |
| [VSA-TEN-FACTS-3] | stream |
| [VSA-PUB-OID] | OpenID4VC endpoints |
| [VSA-VTI-OID] | OpenID4VC |
| [VSA-VTI-CONT-2] | statement of [VSA-VTI-CONT] |
| [VSA-APP] | Application Interface |
| [VSA-ADM] | Administration Interface |
| [VSA-PUB-DIDCOMM] | Trusted channel endpoint |
| [VSA-VTI] | Verifiable Trust Behaviors |
| [VSA-PUB] | Public Endpoints |
| [VSA-ADM-DESC] | Descriptor |
| [VSA-VPR] | Registry and Indexer |
| [VSA-OVR-TEN] | Tenants, Corporations and accounts |
| [VSA-OVR-TEN-1] | statement of [VSA-OVR-TEN] |
| [VSA-OVR-TEN-2] | statement of [VSA-OVR-TEN] |
| [VSA-OVR-TEN-3] | statement of [VSA-OVR-TEN] |
| [VSA-VPR-TX-1] | statement of [VSA-VPR-TX] |
| [VSA-OVR-TEN-4] | statement of [VSA-OVR-TEN] |
| [VSA-OVR-TEN-5] | statement of [VSA-OVR-TEN] |
| [VSA-OVR-TEN-6] | statement of [VSA-OVR-TEN] |
| [VSA-CFG] | Installation Configuration |
| [VSA-ADM-SET] | Settings of a tenant |
| [VSA-CFG-ENV-1] | statement of [VSA-CFG-ENV] |
| [VSA-SEC-6] | statement of [VSA-SEC] |
| [VSA-OBS-2] | statement of [VSA-OBS] |
| [VSA-CFG-ENV-2] | statement of [VSA-CFG-ENV] |
| [VSA-CFG-ENV-3] | statement of [VSA-CFG-ENV] |
| [VSA-CFG-ENV-4] | statement of [VSA-CFG-ENV] |
| [VSA-PUB-HOST] | Host of a tenant |
| [VSA-PUB-HOST-1] | statement of [VSA-PUB-HOST] |
| [VSA-PUB-HOST-2] | statement of [VSA-PUB-HOST] |
| [VSA-LIFE-TEN-2] | statement of [VSA-LIFE-TEN] |
| [VSA-PUB-HOST-3] | statement of [VSA-PUB-HOST] |
| [VSA-PUB-HOST-4] | statement of [VSA-PUB-HOST] |
| [VSA-PUB-DID] | DID Document and DID log |
| [VSA-PUB-DID-1] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DID-2] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DID-3] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DID-4] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DID-5] | statement of [VSA-PUB-DID] |
| [VSA-PUB-DIDDOC] | Service entries |
| [VSA-PUB-DIDDOC-1] | statement of [VSA-PUB-DIDDOC] |
| [VSA-VTI-VTJSC-2] | Linked Verifiable Presentations |
| [VSA-VTI-VTJSC-1] | statement of [VSA-VTI-VTJSC] |
| [VSA-ADM-SET-2] | Sign-in |
| [VSA-PUB-OBS] | Onboarding offer |
| [VSA-PUB-AC] | AnonCreds registry resources |
| [VSA-PUB-DIDDOC-2] | statement of [VSA-PUB-DIDDOC] |
| [VSA-PUB-DIDDOC-3] | statement of [VSA-PUB-DIDDOC] |
| [VSA-PUB-OPEN] | Open paths |
| [VSA-PUB-OPEN-1] | statement of [VSA-PUB-OPEN] |
| [VSA-TEN-INST] | The installation |
| [VSA-PUB-OPEN-2] | statement of [VSA-PUB-OPEN] |
| [VSA-PUB-DIDCOMM-1] | statement of [VSA-PUB-DIDCOMM] |
| [VSA-PUB-DIDCOMM-2] | statement of [VSA-PUB-DIDCOMM] |
| [VSA-PUB-DIDCOMM-3] | statement of [VSA-PUB-DIDCOMM] |
| [VSA-PUB-VT] | Verifiable Trust resources |
| [VSA-PUB-VT-1] | statement of [VSA-PUB-VT] |
| [VSA-PUB-VT-2] | statement of [VSA-PUB-VT] |
| [VSA-PUB-VT-3] | statement of [VSA-PUB-VT] |
| [VSA-PUB-VT-4] | statement of [VSA-PUB-VT] |
| [VSA-PUB-AC-1] | statement of [VSA-PUB-AC] |
| [VSA-PUB-AC-2] | statement of [VSA-PUB-AC] |
| [VSA-PUB-AC-3] | statement of [VSA-PUB-AC] |
| [VSA-PUB-OID-1] | statement of [VSA-PUB-OID] |
| [VSA-PUB-OID-2] | statement of [VSA-PUB-OID] |
| [VSA-PUB-OBS-1] | statement of [VSA-PUB-OBS] |
| [VSA-PUB-OBS-2] | statement of [VSA-PUB-OBS] |
| [VSA-PUB-OBS-3] | statement of [VSA-PUB-OBS] |
| [VSA-ADM-SET-5] | Onboarding offers |
| [VSA-CHAN] | Trusted Channel |
| [VSA-CHAN-1] | statement of [VSA-CHAN] |
| [VSA-VTI-CONT] | Containers |
| [VSA-CHAN-2] | statement of [VSA-CHAN] |
| [VSA-CHAN-3] | statement of [VSA-CHAN] |
| [VSA-CHAN-4] | statement of [VSA-CHAN] |
| [VSA-CHAN-5] | statement of [VSA-CHAN] |
| [VSA-CHAN-6] | statement of [VSA-CHAN] |
| [VSA-ADM-CONV] | Conventions |
| [VSA-ADM-CONV-1] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-2] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-3] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-4] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-AUTH-4] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-TASK-5] | Who may act |
| [VSA-ADM-SET-1] | statement of [VSA-ADM-SET] |
| [VSA-ADM-CONV-5] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-6] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-CONV-7] | statement of [VSA-ADM-CONV] |
| [VSA-ADM-FLOW] | Flows |
| [VSA-ADM-TASK] | Tasks |
| [VSA-ADM-DOC] | Documents |
| [VSA-ADM-SCOPE] | Callers and what they reach |
| [VSA-ADM-SCOPE-1] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-SCOPE-2] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-SCOPE-3] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-SCOPE-4] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-ISSUED-3] | revokeIssuedCredential |
| [VSA-ADM-SCOPE-5] | statement of [VSA-ADM-SCOPE] |
| [VSA-ADM-OIDC-3] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-DESC-1] | getDescriptor |
| [VSA-ADM-FLOW-1] | Model |
| [VSA-ADM-TASK-2] | Kinds |
| [VSA-ADM-DESC-2] | statement of [VSA-ADM-DESC] |
| [VSA-ADM-AUTH-1] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-AUTH-2] | createChallenge |
| [VSA-ADM-AUTH-5] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-AUTH-6] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-AUTH-7] | getSession |
| [VSA-ADM-AUTH-8] | statement of [VSA-ADM-AUTH] |
| [VSA-ADM-OIDC-1] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-OIDC-2] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-OIDC-4] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-OIDC-5] | statement of [VSA-ADM-OIDC] |
| [VSA-ADM-FLOW-3] | Steps |
| [VSA-ADM-TASK-1] | Model |
| [VSA-ADM-BLOCK] | Blocked flows |
| [VSA-ADM-FLOW-2] | Status |
| [VSA-ADM-FLOW-4] | listFlows |
| [VSA-ADM-FLOW-5] | countFlows |
| [VSA-ADM-FLOW-6] | getFlow |
| [VSA-ADM-FLOW-7] | requestCredential |
| [VSA-ADM-FLOW-8] | offerCredential |
| [VSA-ADM-TASK-6] | submitTask |
| [VSA-ADM-TASK-3] | Claims |
| [VSA-ADM-FLOW-9] | requestPresentation |
| [VSA-ADM-FLOW-10] | retryFlow |
| [VSA-ADM-FLOW-11] | reportTransaction |
| [VSA-ADM-FLOW-12] | statement of [VSA-ADM-FLOW] |
| [VSA-ADM-FLOW-13] | statement of [VSA-ADM-FLOW] |
| [VSA-ADM-TASK-4] | listTasks |
| [VSA-ADM-TASK-7] | statement of [VSA-ADM-TASK] |
| [VSA-ADM-TASK-8] | statement of [VSA-ADM-TASK] |
| [VSA-ADM-DOC-1] | statement of [VSA-ADM-DOC] |
| [VSA-ADM-DOC-2] | uploadDocument |
| [VSA-ADM-DOC-3] | listDocuments |
| [VSA-ADM-DOC-4] | statement of [VSA-ADM-DOC] |
| [VSA-ADM-BLOCK-1] | statement of [VSA-ADM-BLOCK] |
| [VSA-VPR-PRE] | Pre-checks |
| [VSA-ADM-BLOCK-2] | statement of [VSA-ADM-BLOCK] |
| [VSA-ADM-WAL] | The service and its credentials |
| [VSA-ADM-WAL-1] | getService |
| [VSA-LIFE-TEN-1] | statement of [VSA-LIFE-TEN] |
| [VSA-ADM-WAL-2] | Credential model |
| [VSA-ADM-WAL-3] | statement of [VSA-ADM-WAL] |
| [VSA-ADM-WAL-4] | listCredentials |
| [VSA-ADM-PRES] | Presentations |
| [VSA-ADM-PRES-1] | Made |
| [VSA-ADM-PRES-2] | listPresentationsMade |
| [VSA-ADM-PRES-3] | Received |
| [VSA-ADM-PRES-4] | listPresentationsReceived |
| [VSA-ADM-PRES-5] | getPresentationEvidence |
| [VSA-ADM-PRES-6] | statement of [VSA-ADM-PRES] |
| [VSA-ADM-SET-4] | Policy |
| [VSA-ADM-ISSUED] | Credentials issued |
| [VSA-ADM-ISSUED-1] | statement of [VSA-ADM-ISSUED] |
| [VSA-ADM-ISSUED-2] | listIssuedCredentials |
| [VSA-ADM-SET-3] | Service credential claims |
| [VSA-VTI-SELF] | Self-issued credentials and the essential credentials |
| [VSA-ADM-SET-6] | Service entries |
| [VSA-ADM-SET-7] | Notifications |
| [VSA-ADM-REC-3] | statement of [VSA-ADM-REC] |
| [VSA-APP-4] | Webhook |
| [VSA-ADM-REC] | Acts and events |
| [VSA-ADM-REC-1] | listActs |
| [VSA-ADM-REC-2] | statement of [VSA-ADM-REC] |
| [VSA-TEN-CONV] | Conventions |
| [VSA-TEN-CONV-1] | statement of [VSA-TEN-CONV] |
| [VSA-TEN-CONV-2] | statement of [VSA-TEN-CONV] |
| [VSA-TEN-FACTS] | Facts |
| [VSA-TEN-CONV-3] | statement of [VSA-TEN-CONV] |
| [VSA-TEN-INST-1] | getInstallation |
| [VSA-TEN-INST-2] | statement of [VSA-TEN-INST] |
| [VSA-TEN-OPS] | Operations on a tenant |
| [VSA-TEN-OPS-1] | The tenant object |
| [VSA-TEN-OPS-2] | prepareTenant |
| [VSA-TEN-OPS-3] | statement of [VSA-TEN-OPS] |
| [VSA-TEN-OPS-4] | getTenant |
| [VSA-TEN-OPS-5] | activateTenant |
| [VSA-LIFE-TEN-4] | statement of [VSA-LIFE-TEN] |
| [VSA-TEN-OPS-6] | exportTenant |
| [VSA-DATA-3] | statement of [VSA-DATA] |
| [VSA-TEN-OPS-7] | closeTenant |
| [VSA-TEN-OPS-8] | discardTenant |
| [VSA-TEN-OPS-9] | statement of [VSA-TEN-OPS] |
| [VSA-TEN-FACTS-1] | statement of [VSA-TEN-FACTS] |
| [VSA-TEN-FACTS-2] | listFacts |
| [VSA-APP-1] | statement of [VSA-APP] |
| [VSA-APP-2] | statement of [VSA-APP] |
| [VSA-APP-3] | statement of [VSA-APP] |
| [VSA-APP-5] | statement of [VSA-APP] |
| [VSA-VPR-TX] | Transactions |
| [VSA-VPR-TX-2] | statement of [VSA-VPR-TX] |
| [VSA-VPR-TX-3] | statement of [VSA-VPR-TX] |
| [VSA-VPR-TX-4] | statement of [VSA-VPR-TX] |
| [VSA-VPR-TX-5] | statement of [VSA-VPR-TX] |
| [VSA-VPR-TX-6] | statement of [VSA-VPR-TX] |
| [VSA-VPR-PRE-1] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-PRE-2] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-PRE-3] | statement of [VSA-VPR-PRE] |
| [VSA-VPR-READ] | Reads and subscriptions |
| [VSA-VPR-READ-1] | statement of [VSA-VPR-READ] |
| [VSA-VPR-READ-2] | statement of [VSA-VPR-READ] |
| [VSA-VPR-READ-3] | statement of [VSA-VPR-READ] |
| [VSA-VPR-READ-4] | statement of [VSA-VPR-READ] |
| [VSA-VTI-CONT-1] | statement of [VSA-VTI-CONT] |
| [VSA-VTI-CONT-3] | statement of [VSA-VTI-CONT] |
| [VSA-VTI-SELF-1] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-SELF-2] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-SELF-3] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-SELF-4] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-SELF-5] | statement of [VSA-VTI-SELF] |
| [VSA-VTI-OP] | Onboarding |
| [VSA-VTI-OP-1] | statement of [VSA-VTI-OP] |
| [VSA-VTI-OP-2] | statement of [VSA-VTI-OP] |
| [VSA-VTI-OP-3] | statement of [VSA-VTI-OP] |
| [VSA-VTI-OP-4] | statement of [VSA-VTI-OP] |
| [VSA-VTI-ISS] | Issuance |
| [VSA-VTI-ISS-1] | statement of [VSA-VTI-ISS] |
| [VSA-VTI-ISS-2] | statement of [VSA-VTI-ISS] |
| [VSA-VTI-ISS-3] | statement of [VSA-VTI-ISS] |
| [VSA-VTI-ISS-4] | statement of [VSA-VTI-ISS] |
| [VSA-VTI-PRES] | Presentation |
| [VSA-VTI-PRES-1] | statement of [VSA-VTI-PRES] |
| [VSA-VTI-PRES-2] | statement of [VSA-VTI-PRES] |
| [VSA-VTI-PRES-3] | statement of [VSA-VTI-PRES] |
| [VSA-VTI-NOTIF] | Notifications |
| [VSA-VTI-NOTIF-1] | statement of [VSA-VTI-NOTIF] |
| [VSA-VTI-NOTIF-2] | statement of [VSA-VTI-NOTIF] |
| [VSA-VTI-VTJSC] | VTJSC and Linked Verifiable Presentations |
| [VSA-VTI-OID-1] | statement of [VSA-VTI-OID] |
| [VSA-VTI-OID-2] | statement of [VSA-VTI-OID] |
| [VSA-LIFE] | Lifecycle |
| [VSA-LIFE-INST] | The installation |
| [VSA-LIFE-INST-1] | statement of [VSA-LIFE-INST] |
| [VSA-LIFE-INST-2] | statement of [VSA-LIFE-INST] |
| [VSA-LIFE-INST-3] | statement of [VSA-LIFE-INST] |
| [VSA-LIFE-TEN-3] | statement of [VSA-LIFE-TEN] |
| [VSA-LIFE-TEN-5] | statement of [VSA-LIFE-TEN] |
| [VSA-DATA] | Data and State |
| [VSA-DATA-1] | statement of [VSA-DATA] |
| [VSA-DATA-2] | statement of [VSA-DATA] |
| [VSA-DATA-4] | statement of [VSA-DATA] |
| [VSA-SEC] | Security |
| [VSA-SEC-1] | statement of [VSA-SEC] |
| [VSA-SEC-2] | statement of [VSA-SEC] |
| [VSA-SEC-3] | statement of [VSA-SEC] |
| [VSA-SEC-4] | statement of [VSA-SEC] |
| [VSA-SEC-5] | statement of [VSA-SEC] |
| [VSA-OBS] | Observability |
| [VSA-OBS-1] | statement of [VSA-OBS] |
| [VSA-OBS-3] | statement of [VSA-OBS] |

## Appendix B: Open Points

*This appendix is not normative. It lists what this draft decided alone, for review, and what it needs from others.*

**Decided in this draft, open to review**

1. The agent specification defines the tenant management interface ([VSA-TEN]), under `urn:verana:vsa:tenancy:` error types, with the semantics of the runtime contract of a hosting platform. The platform maps it; the agent specification names no platform.
2. Streams are Server-Sent Events, for the administration interface and for the facts.
3. The tenant chooses the `exchange_id` of its self-issued Service credential ([VSA-VTI-SELF-1]).
4. A token of the wallet login lives at most 12 hours, 1 hour recommended, without renewal, as the hosting provider interface.
5. Stable for the generation: descriptor, wallet login, flows, tasks, documents ([VSA-ADM-CONV-7]).
6. Any admitted account starts a flow and revokes a credential; only kind G configures. A finer rule per delegate message type is not stated.
7. The policy of a tenant has four settings ([VSA-ADM-SET-4]). The retention of presentations received is one of them.
8. Service entries declared by people ([VSA-ADM-SET-6]) are written by kind G and read by everyone; a check of the control of an address is not stated.
9. Notifications are a webhook per tenant ([VSA-ADM-SET-7]) and the event `credential.expiring`; no mail and no push from the agent.
10. The export format is a ZIP of JSON Lines files ([VSA-DATA-3]).
11. Containers: W3C and AnonCreds required, SD-JWT optional, mdoc not covered.
12. A request refused before any disclosure is an entry of the presentations made ([VSA-ADM-PRES-1]).
13. The application interface keeps the v4 scopes under a tenant prefix ([VSA-APP-1]); the optional DIDComm modules of v4 are kept as they were.

**Needed from other specifications**

| From | Need | Used by |
|---|---|---|
| Indexer v5 | A transaction by its hash: unknown, executed or failed, with its activity items (requested on PR 144) | [VSA-VPR-TX-4], [VSA-ADM-FLOW-11] |
| Indexer v5 | A pre-check of the six messages of a VS account with the signer checks, the fees and the spendable balance of the funding account (requested on PR 144) | [VSA-VPR-PRE-1], [VSA-VPR-PRE-3] |
| Indexer v5 | A selector by VS account, or limits above 64 Corporations and 10,000 identifiers, in the subscriptions (requested on PR 144) | [VSA-VPR-READ-1] |
| Indexer v5 | A `service` channel for changes of `vs_account`, `msg_types` and the budget terms (requested on PR 144) | [VSA-VPR-READ-1] |
| Indexer v5 | The `statistics` channel of Resolve and of the change stream, once PR 144 settles it | [VSA-ADM-WAL-4] `presentedCount` |
| VT spec | Who chooses the `exchange_id` of a self-issued credential | [VSA-VTI-SELF-1] |
| VPR spec, PR 213 | `max_trust_fees` and `signer` as final | [VSA-VPR-TX-1], [VSA-VPR-TX-3] |
| Binding (PR 89) | Attachments of documents and their digests | [VSA-ADM-DOC-4] |
| Hosting provider spec | None: this document depends on it as it is |

**Schemas.** `schemas/admin.schema.json`, `schemas/tenancy.schema.json` and `openapi.json` are to be written from the tables of this document.
