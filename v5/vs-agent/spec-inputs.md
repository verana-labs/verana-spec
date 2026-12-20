# VS Agent v5: inputs for the specification

**Status:** working document of 2026-12-10. It is not a specification. It gathers, in one place, what the author of the VS Agent v5 Specification needs: the sources, who calls the agent, the interfaces to specify, what other specifications already fix, the conventions proposed, what changes from v4, and the points still to settle. The features themselves are in the [feature list](feature-list.md), and are quoted here by their row (A4, F8).

## 1. What is to be written

- `v5/vs-agent/spec.md`, the **VS Agent v5 Specification**: the agent that implements a Verifiable Service of the Verifiable Trust v5 specification on a Verifiable Public Registry v5.
- The **binding** of the Verifiable Trust protocol to DIDComm Messaging v2, which the VT spec asks for as a separate document ([VT-BIND]). In v4 this was the [VT Flow Protocol](../../v4/vt-flow-protocol/spec.md). It is a stable interface of the generation (README, Versioning), so it is written with the agent or before it.

The [Verana Frontend v5 Specification](../verana-frontend/spec.md) was written before this one. It states what it needs from a Verifiable Service as requirements, without paths ([VFE-CON-API]), and expects the agent specification to satisfy them and to give them their final names: its sections are then bound to the identifiers of the agent specification "without any change of behavior". The agent specification is therefore free in its paths, its schemas and its names, and bound in what the operations do.

## 2. Sources

| # | Source | Where | What it fixes for the agent |
|---|---|---|---|
| 1 | Verifiable Trust v5 (the VT spec) | `verana-labs/verifiable-trust-spec`, pull request 70 | What a Verifiable Service is and does: section 5.3 |
| 2 | Verifiable Public Registry v5 (the VPR spec) | `verana-labs/verifiable-trust-vpr-spec` | The registry entries the agent reads, and the messages its VS account signs |
| 3 | Verifiable Service Hosting Provider v5 | [`../hosting-provider/spec.md`](../hosting-provider/spec.md) | What a hosted service is, its life at a provider, and the conventions of an interface of this generation: sections 5.2 and 6 |
| 4 | Verana Frontend v5 | [`../verana-frontend/spec.md`](../verana-frontend/spec.md): [VFE-CON], [VFE-OBS], [VFE-PROV-8], [VFE-SEC] | The flows, the tasks, the blocked states and the descriptor a person sees: section 5.1 |
| 5 | Release policy | [`README`](../../README.md), Versioning | `/v5` paths, release numbers, which methods stay compatible for the generation (A20) |
| 6 | VS Agent v4 and VT Flow Protocol v4 | [`../../v4/vs-agent/spec.md`](../../v4/vs-agent/spec.md), [`../../v4/vt-flow-protocol/spec.md`](../../v4/vt-flow-protocol/spec.md) | The starting point: section 7 |
| 7 | Verana Indexer v5 (draft) | [`../verana-indexer/spec.md`](../verana-indexer/spec.md) | What the agent reads from the registry: section 8 |
| 8 | Feature list | [`feature-list.md`](feature-list.md) | The features, with the decisions taken and their dates |
| 9 | Operations for a frontend | [`frontend-operations.md`](frontend-operations.md) | Every operation a frontend uses to manage a wallet: flows, tasks, documents, credentials, presentations, configuration; who may call each; the screens they serve |

**Direction of the references.** The VT spec and the VPR spec depend on nothing here. The hosting provider specification depends on those two only, and states that the specification of any software a provider is built with refers to it, never the reverse. The agent specification refers to the three. The frontend specification, and any other client, refers to the agent specification. The agent specification names no client.

**When two sources disagree.** A decision recorded in the feature list with its date is later than the frontend draft: the frontend is corrected, not the decision. The three were checked against each other on 2026-12-10 and aligned: no such case is known today.

## 3. Who calls the agent

| Caller | What it does | How it is authenticated | Rows |
|---|---|---|---|
| A person of the Corporation that owns the service, in the Verana Frontend | Follows the flows, answers the tasks, unblocks, configures the service | A signature of an account of the registry (ADR-036), for one Corporation | A3 to A8, B, C, G |
| A person who has no account of the registry, in a web application of the organization the service is held for | The same flows and tasks, the credentials and the records; no settings, nothing that needs a transaction | A token of an identity provider that the settings of the tenant name (OpenID Connect) | A12, A13, A17 to A19, A21, A22, H |
| A system of the owning Corporation | Configures many services after their creation; issues, revokes and verifies through a service of its own; reads and answers the requests that service received | An account of the registry, as a person, without a browser | A15, A16, C4, G1, H4, I1, I2 |
| The application the service was built for (a chatbot, a portal) | Runs the exchanges with user agents and with peers | None: it shares the network of the agent | I3 |
| The software of a hosting provider | Prepares, activates and closes tenants; follows what happens to them | None: reached from the network of the provider only | F2 to F16 |
| A peer: a Verifiable Service or a Verifiable User Agent | Opens a trusted channel, asks for or offers a credential, asks for a presentation | The trusted channel, then peer verification ([VT-CHAN], [VT-PROTO-VERIF]) | B, E1 |
| Anyone: a resolver, a verifier | Reads the DID Document, the published credentials, the status lists, the onboarding offer, the descriptor | None | A3, D1, F11 |

## 4. Interfaces to specify

| Interface | v4 | v5 | Rows |
|---|---|---|---|
| Public endpoints of a service | One identifier per installation, under `PUBLIC_API_BASE_URL` | One identifier per tenant, on its own host name; the agent finds the tenant from the host of the request. The protocol endpoints of [VS-SVC-8] (`CredentialStatusList`, `OID4VCI`, `OpenId4VpVerifier`) and the `HostingProvider` entry of [VSP-SVC-11] join the DID Document | F9, F11, F12 |
| Trusted channel | DIDComm v1 and v2 | DIDComm Messaging v2 only ([VT-CHAN-2], [VS-SVC-2]) | E1 |
| Verifiable Trust protocol | `vt-flow` 1.0: onboarding and direct issuance, with Issue Credential V2 underneath | Every message of [VT-PROTO]: onboarding, issuance, presentation in two phases, notifications, errors; per container | E1, B1, B2 |
| Administration interface, remote | `/v2`, optional (`corporation` mode), a static list of accounts, every method open to them | `/v5`; sign-in per Corporation and per address, admission read from the registry; an identity provider per tenant; a scope per kind of caller; flows, tasks, documents, settings, credentials, records | A, B, C, G, H, I |
| Descriptor | `getAgentInfo` | Public, read before any sign-in | A3, A17 |
| Onboarding offer | None | Public, per validator accreditation entry, declared as `EcosystemOnboardingService` | D1 |
| Administration interface, internal | The whole Admin API, unauthenticated on trusted networks | Kept for an installation that runs one service with its application. Its place in an installation with many tenants is to settle | I3 |
| Events | A webhook to one backend | A webhook for the application; for remote clients, events read after a position, and an optional stream | B8, I2, I3 |
| Tenant management | None: the identifier is created at the first start | Internal: prepare, activate, export, close, discard, facts, state of the installation | F8 |
| Registry, writing | No queue: each transaction is sent as it comes | One queue and one sender per VS account; the six messages a VS account may sign, with the `signer` field | E2, E4 |
| Registry, reading | One subscription to the indexer (`did` or `corporation` scope), queries | The same, for many identifiers and many Corporations at once | E3, section 8 |
| Configuration | Environment variables and one file, for one service | What belongs to the installation stays there; what belongs to a tenant is set through the administration interface and stored with the tenant | A15, C4, G1, J1 |

## 5. What other specifications already fix

### 5.1 The Verana Frontend ([VFE-CON], [VFE-OBS])

These rules state behavior the agent specification must provide. The names of fields and of values in them are the ones the frontend draft uses: the agent specification may keep them, which is the simplest, or change them, and the frontend follows.

| Rule | What it fixes | Rows |
|---|---|---|
| [VFE-CON-DISC-1] to [VFE-CON-DISC-3] | How a console is found (the `VsAgentAdminAPI` entry, by its type) and what a client checks in the descriptor before it signs in: the network, that the service is served, the generation, that the wallet login is on | A2, A3, A17 |
| [VFE-CON-AUTH-1] to [VFE-CON-AUTH-6] | The exchange (challenge, signed string, token), the check of the audience, who is admitted, the `access` returned, tokens as bearer values, one session for the services of a Corporation served at one address | A4 to A8 |
| [VFE-CON-FLOW-1] | The flow: its fields, the three types and their roles, the statuses (`RUNNING`, `WAITING_PEER`, `WAITING_CHAIN`, `WAITING_INPUT`, `BLOCKED`, then `COMPLETED`, `REFUSED`, `DECLINED`, `WITHDRAWN`, `FAILED`), the state of the channel, the timeline, the data | B1 to B3 |
| [VFE-CON-FLOW-2], [VFE-CON-API-3] | The list: its filters, its default order, the counts per status, paging by cursor | B4 |
| [VFE-CON-FLOW-4] | The steps of each type and role, by key (`op.started` … `pres.received`), and what each waits for. This table is the closest thing to a state machine of a flow that exists today | B1 |
| [VFE-CON-FLOW-5] | The final states and their meaning; a presentation decided schema by schema; "no answer" is never "not held" | B2 |
| [VFE-CON-FLOW-6], [VFE-CON-API-7] | How a client keeps a view current: a stream when there is one, reading again otherwise | B8 |
| [VFE-CON-FLOW-7] | The three flows a person starts, and their inputs. An onboarding is never started from the console, nor a flow with a user agent | B5, B6 |
| [VFE-CON-FLOW-8] | Ending an onboarding as applicant: the withdrawal on the registry, then the service is told | C8 |
| [VFE-CON-TASK-1], [VFE-CON-TASK-8] | The task, its `version`, and the conflict when someone else acted | C1 |
| [VFE-CON-TASK-2], [VFE-CON-TASK-9] | The eight kinds of task, the actions of each by key, and the data sent with each action | C2 |
| [VFE-CON-TASK-3] | Claims validated by the service against the JSON Schema of the Credential Schema, with violations by path | C2 |
| [VFE-CON-TASK-4], [VFE-CON-API-5] | Documents: limits announced in the descriptor, download as an attachment, deletion while the round is not sent | C5 |
| [VFE-CON-TASK-5] | Who may act on a task, and the message type each kind is bound to | C3 |
| [VFE-CON-TASK-7] | A step on another site: an `https` address and a deadline, carried by an information request | D2 |
| [VFE-CON-BLOCK-1], [VFE-CON-BLOCK-2] | The twelve reasons of a blocked flow, whether the service retries by itself, the manual retry | B7, E3 |
| [VFE-CON-API-9] | Cross-origin calls accepted from any origin for the wallet login and for the calls that carry its token; no cookie | A9 |
| [VFE-CON-API-6] | Transaction reports are hints: the service confirms each against the indexer | C8 |
| [VFE-CON-API-8] | Errors as problem details (RFC 9457), with the statuses `401`, `403` and `409`, and violations for a validation | Section 6 |
| [VFE-OBS-1] to [VFE-OBS-3] | The onboarding offer: where it is declared (`#obs-<validator_accreditation_id>`), what a client verifies, what it contains | D1 |
| [VFE-PAGE-SVC-7], [VFE-TX-CLASS-2] | A service that is authorized sends Trigger Resolver, Validate Onboarding, Store Digest and Revoke Digest by itself; the frontend then offers nothing | E2 |
| [VFE-SEC-2], [VFE-SEC-5] | Everything a service returns is data for the client: no answer makes a client sign a transaction | C2 |

The frontend has no screen yet for the claims of the Service credential (G1), the sign-in settings (A15), the policy of a service (C4), the credentials held and issued (H1, H4), the presentations made (H2) and the authors of the acts (H3): they are to be specified once the agent specification defines the operations.

### 5.2 The hosting provider specification ([VSP])

*That specification binds the provider, not the software it is built with. Decided on 2026-12-10: the software of the provider follows the registry and decides the state of each hosted service, and the agent does what it is told through the tenant management interface (F8). An agent alone is not a hosting provider.*

| Rule | What it means for the agent | Rows |
|---|---|---|
| [VSP-REQ-2] | A hosted service is administered as any other service: through the interface of the agent. The interface of a provider carries neither its flows nor the claims of its Service credential | A, G |
| [VSP-SVC-3] | A preparation creates the identifier and its keys and assigns a VS account, writes nothing on the registry, and ends within a stated time. A VS account never serves two Corporations; it may be shared by the services of one | F1, F2 |
| [VSP-SVC-4], [VSP-DISC-4] | The descriptor and the registration statement are signed by the provider, with a key that its provider entry carries in its DID Document and that is not a key of its identifier. Neither is signed by the agent, nor with a key of the service being prepared. The provider's own agent only publishes that entry | F4, F15 |
| [VSP-SVC-7], [VSP-SVC-13] | Activation when the entry has the identifier, the VS account and the owner expected; a failure when another owner holds the identifier; a wait while the entry does not name the VS account yet; a suspension when it no longer names it. The software of the provider sees all three on the registry and acts: the agent is told to activate, and is not told of a suspension | F3, F7, F11, F16 |
| [VSP-SVC-8] | Closing is final: the identifier stops resolving and the keys are destroyed. A copy of the data may be offered to the customer: the agent writes it out before the closing, and the provider keeps it | F6, F14 |
| [VSP-SVC-9] | A rotation of the identifier closes nothing: the service goes on until the end of the transition window, is suspended then, and resumes if the entry names its identifier again. Leaving a provider ends with an explicit closing | F10 |
| [VSP-SVC-10] | A hosted service publishes its Service credential by recording an issuance, which needs the acceptance of the governance framework of the ecosystem of the Service schema by the Corporation | G1, G4 |
| [VSP-SVC-11] | The DID Document of an active hosted service names the entry of its provider, with a service entry of type `HostingProvider` | F9 |
| [VSP-SVC-12], [VSP-SVC-14] | A suspended service is not available: nothing addressed to it is answered. Its DID Document and what it links to stay readable; its keys and its data are kept | F11 |
| [VSP-AUTH-1] to [VSP-AUTH-8] | The model for the sign-in of the agent: the exchange, the sign document, the nonce, the token, the `access` object, the session and the sign-out | A4 to A6, A8, section 6 |
| [VSP-API], [VSP-ERR], [VSP-EVT] | The conventions of an interface of this generation | Section 6 |

### 5.3 The VT spec and the VPR spec

The agent implements a Verifiable Service in full. This table only locates the rule families, with what is new against the v4 agent.

| Rules | Subject | New against the v4 agent |
|---|---|---|
| [VS-REQ] | Identifier, Service credential, Organization or Persona credential, published credentials, the resolver trigger | The controller of a service is the Corporation that owns its entry ([VS-REQ-4]); credentials of `PUBLIC` schemas are published ([VS-REQ-5]) |
| [VT-CHAN], [VS-SVC-2] | Trusted channels | DIDComm Messaging v2 only; a channel is bound to the current identifier, and to a former one only within its transition window ([VT-CHAN-5]) |
| [VS-SVC-8] to [VS-SVC-10] | Declared protocol endpoints, signed by a key of the identifier | `CredentialStatusList`, `OID4VCI`, `OpenId4VpVerifier` |
| [VT-DECL] | The declaration of a Credential Schema: format, anchoring, subject kind, presentation mode, exchange records, holder entries | All of it. It decides, per schema, the container, whether a digest is anchored, whether a credential is published, presented on request or on approval, and whether a presentation is recorded |
| [VT-CRED-W3C], [VT-CRED-ANON], [VT-CRED-SDJWT], [VT-CRED-MDOC] | Containers | SD-JWT over the trusted channel ([VT-PROTO-ISS-6], [VT-PRES-VS-MSG-3]); which containers the first release supports is to state |
| [VT-PROTO-1] to [VT-PROTO-8] | Messages, correlation, `exchange-recorded`, errors, resumption of an exchange over a new channel, current identifiers | Resumption by `accreditation_id` or `exchange_id` ([VT-PROTO-7]) |
| [VT-PROTO-VERIF], [VS-CONN-VS], [VS-CONN-VUA] | Peer verification before any service | A user agent is verified by its User Agent credential, over the channel |
| [VT-PROTO-OP] | Onboarding process: request, information requests, outcome, summary, the issuance that follows for a holder | Information requests in the channel, a step on the validator's site, the summary and its digest |
| [VT-PROTO-ISS], [CIB], [CIT] | Issuance: offer, request, record, reception | Issuance on the holder's request; the `exchange_id` chosen by the holder; the record before the delivery |
| [VT-PRES-VS], [PRB], [PRT] | Presentation: request, answer, consent, record, presentation, evidence, digest | All of it: two phases, the approval of the service controller, the anchoring of a presentation |
| [VT-PROTO-NOTIF] | `credential-state`, accreditation changes, re-issuance with `replaces`, `service-state` | All of it |
| [TR], [WL] | Trust resolution and whitelists | The v5 rules; issuance time from the anchoring |
| VPR: [MOD-VS-MSG-1] to [MOD-VS-MSG-3] | The service entry, its VS account, its message types, its budget, its fee contribution, the rotation of its identifier | Replaces the `vs_operator` and the operator authorization of v4 |
| VPR: the six messages of a VS account | Record Credential Issuance, Record Credential Presentation, Validate Onboarding, Store Digest, Revoke Digest, Trigger Resolver | Exchange records replace participant sessions; Revoke Digest |
| VPR: [GF-CHECK], [BAR-CHECK], [FUND-CHECK], [NET-FEE] | What the registry checks before it accepts a message of the service | The source of the blocked states (B7, E3) |

### 5.4 A hosting platform

*No public specification states these needs. They come from the design of a platform that hosts very large numbers of services with this agent, and are recorded in the feature list.*

- The platform decides the state of a hosted service; the agent holds the keys and does what it is told. The agent offers one internal interface for this, which every call can repeat without harm, and reports what happened as facts that the platform follows (F8).
- Each tenant has its own identifier on its own host name, and the identifier does not say where the tenant runs (F12).
- One installation holds at least 50,000 tenants and starts within a minute (F13).
- A suspended tenant is shut in front of the agent, which keeps running it: the agent states which paths must stay open for the credentials of the tenant to remain verifiable (F11).
- One VS account per Corporation in an installation, with one queue (F1, E4).
- The platform has no access to the administration interface of a tenant: the people and the systems of its owner sign in to the agent itself, at the address of each service (A1, A8).
- The same software runs alone for the provider's own service (F15).
- Keys are kept in a vault; an installation is backed up and restored with its keys (J1, J3).

## 6. Conventions proposed for the administration interface

*Proposed, except three points the frontend specification already relies on: errors as problem details ([VFE-CON-API-8]), a signed string that names the Corporation ([VFE-CON-AUTH-1]), and cross-origin calls ([VFE-CON-API-9]). The hosting provider specification fixed these conventions for its own interface; taking the same ones gives one client library for both, and the same reflexes to an implementer.*

| Topic | Proposal | Model |
|---|---|---|
| Paths and versions | `/v5`; `apiVersion` `5.0` in the descriptor; within the generation the stable methods only gain fields, parameters and types, and a client ignores what it does not know | [VSP-API-1], A20 |
| Bodies | JSON in UTF-8; a size limit; `Cache-Control: no-store` on authenticated answers; no cookie | [VSP-API-2], [VSP-API-3] |
| Fields | Camel case; every field present, `null` when it has no value | [VSP-API-4] |
| Values | Ids of the registry as strings of digits; accounts and identifiers as strings; opaque ids; amounts as `denom` and `amount` | [VSP-API-5] |
| Dates, durations | RFC 3339 in UTC; a number of seconds followed by `s` | [VSP-API-6] |
| Text for people | One language per answer, chosen from `Accept-Language`; a client decides nothing from it | [VSP-API-7] |
| Lists | `limit` and `cursor`, `items` and `nextCursor`, a fixed order stated per call | [VSP-API-8] |
| Errors | Problem details (RFC 9457) with a closed list of types, `violations` by JSON Pointer, the state on a conflict. The v4 envelope (`error.code`, `error.message`) is not carried over | [VSP-ERR], [VFE-CON-API-8] |
| Sign-in by an account | The sign document of ADR-036 as [VSP-AUTH-5] writes it; a nonce of 256 bits, bound to the account and the Corporation, used once; the string built by the agent, never taken from the client; the `access` object of [VSP-AUTH-8]; a session call and a sign-out | [VSP-AUTH] |
| Signed string | A prefix of its own, so that a signature given to a provider cannot pass for one given to an agent: `vs-agent-auth:<audience>:<corporationId>:<nonce>` in the frontend draft; the agent specification fixes it | [VSP-SEC-4], A4 |
| Events | Read after a position, kept for a stated time, with a `reset` when the position is no longer kept; the same events as an optional stream of Server-Sent Events | [VSP-EVT], B8, I2 |
| Cross-origin calls | Every origin for the wallet login and for a call that carries its token (decided, A9); the origins named in the sign-in settings of the tenant for a token of an identity provider (A19); preflight requests answered for every origin; no credentials | [VSP-API-9] |
| Limits | Stated in the descriptor; `429` with `Retry-After` | [VSP-API-10] |
| Machine-readable description | JSON Schemas that are normative for the shapes, an OpenAPI document built from them, examples and test vectors for the signatures | [VSP-SCH] |

## 7. From the v4 specification

| v4 section | In v5 |
|---|---|
| Conformance, Terminology | Rewritten on the v5 vocabulary: verifiable service entry, VS account, accreditation, onboarding process, exchange record, tenant |
| Corporation and Account Model ([VSA-VTI-CORP]) | Rewritten. One `VERANA_CORPORATION_ID` and one account from a mnemonic become: a Corporation per tenant, read from the registry; a VS account per Corporation in the installation (F1) |
| Operating Modes | `ADMIN_API_AUTH_MODE` gives way to the ways of signing in, set per tenant (A14). `AGENT_MODE` `delegated` becomes G3. The indexer scope gives way to following many identifiers |
| Configuration ([VSA-VTI-CFG]) | Split: the installation (network, indexer, limits, vault) and the tenant (claims, sign-in, policy, origins), the second through the interface |
| Public Endpoints | Per tenant, by host name (F12); new declared entries ([VS-SVC-8], F9); the descriptor (A3) and the onboarding offer (D1) |
| DIDComm Interface | DIDComm v2 only. Which optional protocol modules of v4 remain (messages, media, calls, menus, travel documents) is to state: they serve the application of a service, not the Verifiable Trust protocol |
| Administration API: authentication | Rewritten: A4 to A8, A12 to A19, A21, A22 |
| Administration API: conventions | Replaced by section 6 |
| Administration API: DIDComm, OpenID4VC and AnonCreds scopes | Kept for the application of a service (I3), not reachable by a person or a remote system (A7). To align with the containers of v5 |
| Administration API: Verifiable Trust scope (flows keyed by `participantSessionId`) | Replaced by flows, tasks and documents (B, C). The validator methods (`sendOobLink`, `validateFlow`, `rejectFlow`, `editCredentialClaims`) become actions of tasks |
| Events API | Kept as the webhook of the application (I3); the events for remote clients are new (I2) |
| VPR and Indexer Interface | Rewritten: the messages of E2 with `signer`, the queue of E4, the readings of E3 |
| Agent Lifecycle (bootstrap) | Rewritten: an installation starts without any identifier; a tenant is prepared, registered by its owner, then activated (F2, F3); the self-issued Service credential comes after the claims are set (G1) |
| Verifiable Trust Behaviors | Rewritten from [VT-PROTO], with the steps of [VFE-CON-FLOW-4] |
| VTJSC and Linked VP Management | Kept, with the presentation modes of [VT-DECL-MODE] |
| Data and State | Per tenant; the copy of the data of a tenant (F14) |
| Security, Observability | Extended: section J of the feature list |
| "Version axes" | Not carried over (README, Versioning) |

## 8. Needed from other components

| Component | Need | For |
|---|---|---|
| A binding of [VT-PROTO] to DIDComm v2 | Section 1 | E1 |
| Indexer v5 | The members of the group of a Corporation and its delegates, with their message types, their expiration and the state of their acceptance of the governance framework | A5, C3, G2 |
| | The changes that concern a given, very large, set of identifiers and of Corporations, after a position: an entry that appears, changes its VS account or rotates its identifier; a change in a group or in the delegates | A5, F3, F7 |
| | An exchange record by its `exchange_id`; the state of a digest | E1, H1, H4 |
| | Governance framework acceptances, bars, the budget and the fee allowance of a VS account, the funding account, exchange rates | B7, E3 |
| | Find Beneficiaries; trust resolution under the v5 rules | E1 |
| VPR node | Several transactions of one account in one block | E4 |
| VT spec | Who chooses the `exchange_id` when a service issues its Service credential to itself | G1 |

Each need is to check against the Indexer v5 draft before the agent specification cites a method.

## 9. Points to settle

### 9.1 Open in the feature list

| Rows | Question |
|---|---|
| A8 | How long a token lasts, and whether it is renewed without a new signature. The hosting provider interface: 12 hours at most, 1 hour recommended, no renewal. The v4 agent: 15 minutes |
| A20 | Whether the descriptor, the tasks and the documents are among the stable methods |
| B10 | Which delegate may start a flow, and which may revoke. Who pays is settled: the Corporation that owns the service |
| C4 | The policy beyond the offers of a named issuer |
| F14 | The format of the copy of the data of a tenant |
| I3 | The application of a service in an installation with many tenants: its interface, its webhook, its authentication |
| I4 | The volumes a first release must hold |
| H5 | Telling a person that something waits for them while no application is open |
| Section 5.3 | The containers of the first release; the optional DIDComm modules that remain |

### 9.2 Before the specification can be final

- The binding (section 1), and the Indexer v5 (section 8).
- The operations of the tenant management interface (F8), which a hosting platform builds against.
- The frontend screens for G1, A15, C4 and H, which will test the operations.
