# VS Agent v5: features to provide (working list)

**Status:** working list, updated as the analysis of the frontend v5 goes on. It is not a specification. It collects what the [Verana Frontend v5 Specification](../verana-frontend/spec.md) needs from a Verifiable Service, so that the VS Agent v5 specification can be written from it.

**How to read it.** "v4 today" says what the [VS Agent v4 Specification](../../v4/vs-agent/spec.md) already provides. "Status" is one of: **Decided** (a decision taken, with its date), **Proposed** (in the frontend draft, not confirmed), **Open** (a question to settle).

## A. Remote administration (wallet login)

*What lets a person of the Corporation reach the service from the frontend.*

| # | Feature | v4 today | Status |
|---|---|---|---|
| A1 | Three ways the administration interface of a service can be reached, chosen by its operator: **closed** (nobody outside its network: the frontend offers only what the registry gives, on-chain facts and the transactions a person signs); **wallet login** (a person of the Corporation logs in to the agent itself by a signature of the wallet, rows A4 to A6); **platform** (the interface is open, without authentication, only to the platform that hosts the agent, which authenticates people by its own means, for instance OpenID Connect, and decides who may act). | `ADMIN_API_AUTH_MODE`: `internal` (default) or `corporation`; the trusted-network rule already serves unauthenticated callers of the same network | Decided (2026-12-03): the frontend needs to know which applies; the platform case stated by Fabrice the same day |
| A2 | What the DID Document of a service declares tells how it is reached, and nothing is declared for a closed service. Wallet login: the `VsAgentAdminAPI` entry. Platform: not that entry (the agent's interface stays internal), but the entries of the platform (the API of the wallet and the service that holds its sign-in). A frontend never assumes that a declared interface accepts a wallet login: it reads how to sign in from what is declared. | `VsAgentAdminAPI` is published only in `corporation` mode | Proposed |
| A3 | A public descriptor, readable without logging in: API version, chain id, audience, the service entries the agent serves (`vs_id` and identifier), whether remote administration is enabled, the flow types, the flows that can be started, the task kinds, the limits of documents, whether an event stream exists. The frontend reads it before it offers a login, since a DID Document can be out of date. | `getAgentInfo` exists; not designed for this | Proposed |
| A4 | Login by a signature of the wallet (ADR-036): challenge, signed string `vs-agent-admin-auth:<audience>:<nonce>`, token. | Provided ([VSA-ADM-AUTH-PROTO]) | Proposed: unchanged |
| A5 | Access decided from the registry: the service admits an account that is, for the Corporation that owns the service entry, a member of its group, or a delegate whose authorization is usable. It checks through an indexer, and again at least every 60 seconds during a session. A local allow-list may narrow this, never widen it. | A static list of accounts (`ADMIN_API_CORPORATION_ALLOWED_ACCOUNTS`); no link to the registry | Decided (2026-12-02) |
| A6 | The login answer states the access granted: the Corporation, whether the account is a member, a delegate or both, and the message types of a delegate. | Not provided | Proposed |
| A7 | A scope for wallet-authenticated callers: flows, tasks, documents and the descriptor. The rest of the Admin API (connections, invitations, credential definitions, service endpoints, signing certificates) is not reachable this way. | Every method is open to an allow-listed account; methods declare no authorization | Open: which methods a person may reach |
| A8 | Session length and renewal: how long a token lasts, whether it can be renewed without a new signature, whether one signature can open several services. | Token lifetime recommended at 15 minutes; no renewal | Open (choice 3 of the frontend draft) |
| A9 | Cross-origin calls allowed from the frontend origins the operator configures; no cookies. | Not specified | Proposed |
| A10 | The agent is multi-tenant: one installation serves several service entries, and names the entry (`vs_id`) on every flow and task, and filters by it. | One agent, one identifier | Decided (2026-11-29): the agent becomes multi-tenant |
| A11 | One set of operations (sections B and C) behind every way of reaching the service: the internal interface a platform calls, and the wallet login, expose the same flows and tasks. A platform that names part of them differently has to align its names in one place. | Not applicable | Proposed |

## B. Flows

*What lets a person see what the service is doing.*

| # | Feature | v4 today | Status |
|---|---|---|---|
| B1 | One flow model for every exchange of the VT spec: type (onboarding, issuance, presentation), role, peer, references to the registry (accreditation, schema, exchange ids), status, ordered steps with stable keys, what the flow waits for (a person, the service, the peer, the chain), timeline, the data exchanged. | A vt-flow record with `flowState` and `pendingAction`, for onboarding and direct issuance only | Proposed |
| B2 | Presentations as flows, in both roles (holder and verifier), with an outcome per schema. | Present Proof records, outside vt-flow | Proposed |
| B3 | Flows seen from the applicant and holder side, not only from the validator and issuer side. | Flow actions are validator-side only | Decided (2026-12-02): each party follows the flow in its own service |
| B4 | List and read: filters by type, role, status, "needs attention", schema, peer; counts per status; finished flows on demand. | `listFlows`, `getFlow`; no filter on `pendingAction`, no counts | Proposed |
| B5 | Starting a flow on request: ask an issuer for a credential, offer a credential to a peer, ask a peer for a presentation. | Not provided through flows | Proposed |
| B6 | The onboarding flow opens by itself when the entry appears on the registry (Start or Renew Onboarding signed in the frontend). | The applicant flow waits in `AWAITING_OP` | Proposed |
| B7 | A blocked status with a reason the frontend can act on: governance framework not accepted, Corporation or participation barred, accreditation missing, service account not authorized, budget used up, fees unpayable, funds missing, no exchange rate, identifier being rotated, something unreachable, a failed transaction. Whether the service retries by itself. A manual retry. | Failure reasons on validation and issuance transactions (funds, fee grant, authorization); no general blocked state | Proposed |
| B8 | A stream of flow and task changes for a browser. | A webhook to one backend | Proposed, optional |

## C. Tasks

*What lets a person answer what a flow is waiting for.*

| # | Feature | v4 today | Status |
|---|---|---|---|
| C1 | A task: its kind, its flow, the data needed to decide, the actions it accepts with their payloads, a deadline when there is one, and a version to detect that someone else acted. | None; only `pendingAction` | Proposed |
| C2 | The task kinds: send an onboarding request; answer an information request (onboarding, issuance); review an onboarding (ask for information, validate, refuse); sign a validation; accept or decline an offer; review an issuance request (ask for information, prepare the offer, refuse); approve a presentation. | Validator actions exist as methods (`sendOobLink`, `validateFlow`, `rejectFlow`, `editCredentialClaims`); the others do not | Proposed |
| C3 | Who may act on a task, decided by the service from the registry: a member on every task; a delegate on a task bound to a message type it holds (`StartOnboarding` or `RenewOnboarding` for the applicant tasks, `ValidateOnboarding` for the review and the signature), and on every task bound to none. Each task says whether the caller may act. | Not provided | Decided (2026-12-02) |
| C4 | A policy per service for what it decides by itself and what it asks a person: accepting offers, issuing on request, answering requests. | `autoAccept` on some exchanges | Open |
| C5 | Documents: upload to a flow, list, download as an attachment, delete before sending; size and type limits. | `proofs~attach` in messages; no upload | Proposed |
| C6 | The validator's summary: uploaded with the decision, its digest computed with the algorithm of the schema, recorded with the validation, delivered to the applicant with the result. | `opSummaryDigest` given by the caller | Proposed |
| C7 | When the service account is not authorized for Validate Onboarding, the service keeps the decision and waits for a person to sign in the frontend. | Provided (`AWAITING_VALIDATION_TX`, operator path) | Proposed: keep |
| C8 | Transaction reports from the frontend (a validation it signed, a withdrawal, an acceptance or a repayment that unblocks a flow), which the service confirms against the indexer before it resumes. | Not provided | Proposed |

## D. Onboarding offer

| # | Feature | v4 today | Status |
|---|---|---|---|
| D1 | A public offer per validator accreditation entry, declared in the DID Document (`EcosystemOnboardingService`): the fees and the validity period per role, the prerequisites, what will be asked, the steps, instructions, whether a step takes place on the validator's own site, optional branding. | Only in the unmerged drafts of a separate onboarding service | Decided (2026-12-02) for the model; the content is proposed |
| D2 | A step on the validator's own site, given as a URL in an information request. | `oob-link` | Proposed: keep, as the fallback when the applicant's service has no remote administration |

## E. Needed underneath (from the VT and VPR v5 specifications)

*Not a full list: only what the features above rest on.*

| # | Feature | Status |
|---|---|---|
| E1 | The exchanges of [VT-PROTO]: information requests and answers in the channel, issuance on the holder's request, the two phases of a presentation with the approval of the service controller for schemas declared on approval, notifications. | Required by the VT spec |
| E2 | The VPR v5 messages a service account signs (Record Credential Issuance, Record Credential Presentation, Validate Onboarding, Store Digest, Revoke Digest, Trigger Resolver), with the `signer` field. | Required by the VPR spec |
| E3 | Reading the registry state that decides whether an exchange can go on: governance framework acceptances, bars, the operation budget of the service account and its fee allowance, the funding account. This is what feeds B7. | Proposed |

## F. Hosting services for several Corporations (provider)

*From the decisions of 2026-12-05 and 2026-12-06: every hosted service belongs to a customer Corporation; a platform that holds services under its own Corporation is its own customer.*

| # | Feature | v4 today | Status |
|---|---|---|---|
| F1 | A service account serves one Corporation only: the registry refuses one that serves two. Within a Corporation, an installation may share one account between several tenants or give a tenant its own (decided 2026-12-06). | One account per agent | Required by the VPR spec |
| F2 | Preparing a tenant for a named Corporation, before anything is on the registry: the agent creates the identifier and its keys, assigns the service account of that Corporation, and returns both with the settings it recommends for the account. The preparation is not instant: the request answers at once and the tenant is "preparing" until both are ready, within a stated time, or reports that it failed (decided 2026-12-06). The tenant then waits for its registration, for a limited time, and is deleted without trace if the registration never comes. | A tenant is created with its registration | Proposed |
| F3 | Activation from the registry: the tenant becomes active when a service entry appears with its identifier, its service account, and the expected Corporation as owner; a mismatch on any of the three leaves it inactive. | Not provided | Proposed |
| F4 | What the agent returns in F2 is signed, so that the frontend can check which identifier and which service account the provider asks it to register. Nothing is required about keeping the identifier undisclosed before its registration (dropped, 2026-12-06): a third party that registers it gains nothing, since the tenant becomes active only for the expected Corporation (F3). | Not provided | Proposed |
| F5 | Registration by the provider itself. | Not provided | Dropped (2026-12-06): the customer creates the service entry itself; a provider asks for no delegate authorization |
| F6 | Closing a tenant is final (decided 2026-12-06): the agent stops serving the identifier and destroys the keys of the tenant, which cannot be recovered; its data stays available for download during the retrieval period of the provider, when it has one, and is destroyed then; a tenant that must only stop for a time is suspended; the service entry stays on the registry, which has no message to delete one, and the customer clears its service account. | Not provided | Proposed |
| F7 | Following the registry after the activation: when the service entry no longer names the service account of the tenant (changed or cleared by the customer), the tenant is suspended, with the reason; it resumes when the entry names that account again. A tenant that failed its activation (F3) can be deleted. | Not provided | Decided (2026-12-06) |

## G. The service's own credentials

*From the decision of 2026-12-06: the claims of the Service credential of a service are set through the administration interface of the service itself, for every service, hosted by a provider or not. The interface of a hosting provider does not carry them. The matching screen of the Verana Frontend is to be specified with the VS Agent v5 and its flows, not before.*

| # | Feature | v4 today | Status |
|---|---|---|---|
| G1 | Setting the claims of the Service credential of a service entry, as the Service schema of the VT spec defines them (name, type, description and its format, logo, minimum age, terms and conditions, privacy policy, with their digests), by a person of the Corporation; the service then issues the credential, records the issuance with its VS account, publishes it in its DID Document and triggers the resolver. Changing the claims issues a new credential and withdraws the former one. Reading the current claims. | The agent issues its own Service credential ([VSA-VTI-ECS-SELF]) from claims set by its operator in its configuration; nothing a person of the Corporation can reach | Decided (2026-12-06) for the principle; the operations are proposed |
| G2 | Who may set them: a member of the group; which delegates. | Not applicable | Open |
| G3 | The case of a service whose Service credential is issued by the service of its controller ([VS-REQ-4]): the claims are then set on the issuing service, and delivered by an issuance flow (B5). | `AGENT_MODE` `delegated`, with a parent service set in the configuration | Proposed |
| G4 | The service reports, as a blocked state the frontend can act on (B7), why it cannot issue its Service credential: the governance framework of the ecosystem not accepted, the VS account not authorized to record issuances, the budget used up, no Organization or Persona credential to present with it ([VS-REQ-3]). | Not provided | Proposed |

