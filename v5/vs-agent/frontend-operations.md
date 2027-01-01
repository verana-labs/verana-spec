# VS Agent v5: operations for a frontend (working list)

**Status:** working list of 2026-12-10. It is not a specification. It lists every operation of the administration interface that a frontend uses to manage a wallet, that is, a Verifiable Service that holds, presents, issues and verifies credentials: the Verana Frontend for an account of the owning Corporation, and a web application for people who sign in at an identity provider. The features behind the operations are in the [feature list](feature-list.md); the rest of what the specification needs is in the [inputs](spec-inputs.md).

**Two things it must cover at least.** The management of the Verifiable Trust flows (sections 2 to 4), and the view of a wallet as a business uses it (sections 5 and 6): its credentials, who checked them, and the checks it made itself. Section 10 maps the screens of such a wallet to the operations.

**How to read it.**

- An operation is named, not bound to a path: the names are proposals, and the VS Agent v5 specification gives them their final form.
- **Who** says which caller may use it: **A**, an account admitted for the owning Corporation, a member of its group or a usable delegate (A5); **G**, an account that may configure, a member or a delegate whose authorization lists `RegisterVerifiableService` (G2); **P**, a person signed in at an identity provider (A12, A18); **T**, as the task says (C3). A caller reaches only the services its session or its token opens (A8, A18).
- **From** names the rows of the feature list and, where the Verana Frontend specification already requires the operation, its rule.
- **Status**: **Frontend**, required by the frontend specification today; **List**, in the feature list and not yet in the frontend specification; **New**, first stated here; **Open**, a question to settle (section 11). Every operation of this list is now **Frontend**: the frontend specification states the screens of the service itself, of its credentials and of its settings ([VFE-CON-SVC] to [VFE-CON-REC]), and the [VS Agent v5 Specification](spec.md) gives each operation its path.

## 1. Descriptor and session

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `getDescriptor` | Describes the address before any sign-in | Nothing | The version, the chain, the audience; the services served at the address, each with its `vsId`, its identifier and the ways of signing in that are on (for an identity provider: its issuer and the audience of a token); the flow types, the flows that can be started, the task kinds; the limits of documents and of calls; whether a stream of events exists | Anyone | A3, A17, [VFE-CON-API-1] | Frontend |
| `createChallenge` | Starts a sign-in by an account | The account, the Corporation | A nonce, its expiry, the audience | Anyone | A4, [VFE-CON-API-2] | Frontend |
| `createToken` | Ends it | The account, its public key, the signature, the nonce | A token, its expiry, the access granted | Anyone | A4 to A6, [VFE-CON-API-2] | Frontend |
| `getSession` | Reads the session | Nothing | The expiry, the access as it is now, the services the session opens | A | A6, A8, [VFE-CON-AUTH-7] | Frontend |
| `deleteSession` | Signs out | Nothing | Nothing | A | A8, [VFE-CON-AUTH-7] | Frontend |

A person signed in at an identity provider has no session at the agent: the token of the identity provider is sent with each call, and checked each time (A21).

While wallet login is switched off for a service, an account that may configure still signs in: its session reaches the sign-in settings (section 8) and nothing else, and every other account is refused with the reason (A14, A22).

## 2. Flows

*The Verifiable Trust flows of a service: onboarding processes, issuances, presentations, in both roles.*

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `listFlows` | Lists the flows | Filters: the service, the type, the role, the status, "needs attention", the schema, the peer, the accreditation or the exchange concerned, the reference of the caller, with or without the finished ones; a cursor | Flows, in the model of [VFE-CON-FLOW-1], most recently active first | A, P | B1 to B4, B9, [VFE-CON-API-3] | Frontend |
| `countFlows` | Counts them | The same filters | A count per status | A, P | B4, [VFE-CON-API-3] | Frontend |
| `getFlow` | Reads one | The flow | The flow: its steps, its open tasks, its block, its timeline, its data, the author of each act | A, P | B1, H3, [VFE-CON-API-3] | Frontend |
| `requestCredential` | Starts an issuance as holder | The service, the issuer, the schema; optional claims and documents; optional credentials that the service holds, given as proofs; for a re-issuance, the issuance it replaces; a reference | The flow | A, P | B5, B9, B10, B11, [VFE-CON-FLOW-7] | Frontend |
| `offerCredential` | Starts an issuance as issuer | The service, the peer, the schema; a reference; and, or not, the offer: the claims, the expiry where the schema requires one, an optional comment, the issuance it replaces | The flow. With the offer, it is sent at once. Without it, the flow opens at the review of the issuer, with an `ISSUANCE_REVIEW` task in which a person prepares the offer, and may add a summary | A, P | B5, B9, B10, A18, [VFE-CON-FLOW-7] | Frontend |
| `requestPresentation` | Starts a presentation as verifier | The service, the peer, the schemas, for each whether the presentation is anchored, optionally the claims to disclose and how many credentials are asked, an optional purpose; a reference | The flow | A, P | B5, B9, B10, [VFE-CON-FLOW-7] | Frontend |
| `retryFlow` | Asks the service to try a blocked flow again | The flow | The flow | A, P | B7, [VFE-CON-API-3] | Frontend |
| `abandonFlow` | Ends an issuance or a presentation that the service started | The flow | The flow, withdrawn. The service ends the open exchange with the peer | A, P | B5, A18, [VFE-CON-FLOW-7] | Frontend |
| `completeInformationStep` | Tells the service that the peer did the step on another site that the last information request asked for, when the peer sends no message | The flow | The flow. The service opens the review task again | T | C2, D2, [VFE-CON-TASK-7] | Frontend |
| `reportTransaction` | Tells the service that a transaction it waits for was sent | The flow, the hash | The flow. The service confirms the transaction against the indexer before it resumes | A | C8, [VFE-CON-API-6] | Frontend |

An onboarding is never started here: it starts on the registry, and the service opens the flow by itself (B6). A flow is ended by an action of one of its tasks (withdraw, abandon, decline, refuse), or by `abandonFlow` when the service started it. A transaction is reported by an account only: a person signed in at an identity provider signs none (A18). What a flow costs on the registry is paid by the Corporation that owns the service, whoever started it (B10).

## 3. Tasks

*What a flow waits for from a person.*

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `listTasks` | Lists the open tasks | A filter by service; a cursor | Tasks: the kind, the flow, the date, the deadline, whether the caller may act and why not | A, P | C1, C3, [VFE-CON-API-4] | Frontend |
| `countTasks` | Counts the open tasks the caller may act on | A filter by service | A count | A, P | [VFE-CON-API-4] | Frontend |
| `getTask` | Reads one | The task | The task, with the data needed to decide, the actions it accepts, and its version | A, P | C1, [VFE-CON-API-4] | Frontend |
| `submitTask` | Answers one | The task, the action, its data, the version read | The flow. A version that is no longer the current one is refused: someone else acted | T | C1 to C3, C6, [VFE-CON-TASK-8] | Frontend |

The eight kinds of task, the actions of each and the data sent with each action are those of [VFE-CON-TASK-2] and [VFE-CON-TASK-9]: `ONBOARDING_REQUEST`, `ONBOARDING_INFORMATION`, `ONBOARDING_REVIEW`, `ONBOARDING_SIGN_VALIDATION`, `ISSUANCE_INFORMATION`, `ISSUANCE_OFFER`, `ISSUANCE_REVIEW`, `PRESENTATION_APPROVAL`. A person signed in at an identity provider acts on the tasks bound to no message type of the registry (A18): the offers, the information requests of an issuance, the reviews of an issuance, the approvals.

## 4. Documents

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `uploadDocument` | Adds a document to a flow | The flow, the file | The document: its id, its name, its size, its digest, its date | A, P | C5, [VFE-CON-API-5] | Frontend |
| `uploadServiceDocument` | Adds a document for a flow that a later call starts | The service, the file | The document. The service deletes it when no flow takes it within a day | A, P | C5, [VFE-CON-API-5] | Frontend |
| `listDocuments` | Lists the documents of a flow | The flow | Documents, sent and received, round by round | A, P | C5 | Frontend |
| `downloadDocument` | Reads one | The document | The file, as an attachment | A, P | C5, [VFE-CON-TASK-4] | Frontend |
| `deleteDocument` | Removes one before its round is sent | The document | Nothing | A, P | C5 | Frontend |

## 5. The wallet: the service and the credentials it holds

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `getService` | The service at a glance | The service | Its `vsId`, its identifier, its Corporation; its next identifier, when it holds one; its Service credential, issued or blocked with the reason; the Organization or Persona credential it presents, with the end of its validity, and whether it holds the credential that will replace it; what its DID Document publishes; why it could not ask resolvers to read it again, when it could not (`resolver`); counts: credentials held, open tasks, blocked flows | A, P | H8, G6, G7, F17, [VFE-CON-SVC-1] | Frontend |
| `listCredentials` | Lists the credentials the service holds | Filters: the schema, the state, how the credential is presented; a cursor | Credentials: the schema and its ecosystem, the issuer, a summary of the claims, the validity, the state (not yet valid, valid, expired, revoked, or not valid while its issuer does not resolve as a Verifiable Service), and how it is presented: published, on request, on approval, or not published yet, when it waits to replace the Organization or Persona credential the service publishes, or when it is not yet valid | A, P | H1, G6, G7, [VFE-CON-CRED-1] | Frontend |
| `getCredential` | Reads one | The credential | The claims in full; the issuer; the issuance (its exchange, its date, its digest); the validity; the state, read at that moment; how it is presented and who may request it under its schema; the credential it replaced, or that replaced it, or the one it will replace and from when; how many times it was presented over a period | A, P | H1, B11, G6, [VFE-CON-CRED-3] | Frontend |

How the service looks to others (its trust state, the identity resolved for it) is not read here: a frontend reads it from trust resolution (section 9).

## 6. Presentations: who checked, and what the service checked

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `listPresentationsMade` | "Who checked my credentials" | Filters: the credential, the schema, the peer, the outcome, a period; a cursor | One entry per request received, newest first: the date; the service that asked, with its identity as resolved at that moment; the schemas asked; the credential presented; the outcome (presented, declined, refused with the reason, nothing to present); whether the presentation was recorded on the registry | A, P | H2, [VFE-CON-PRES-1] | Frontend |
| `getPresentationMade` | Reads one | The entry | The same, with the claims disclosed and the purpose the verifier stated | A, P | H2, [VFE-CON-PRES-2] | Frontend |
| `listPresentationsReceived` | "The services I checked" | Filters: the peer, the schema, the outcome, a period; a cursor | One entry per credential that a holder answered, and one per schema that got no answer, newest first: the date; the peer, with its identity as resolved at that moment; the schema; the outcome (presented; invalid, when the presentation failed a check; no longer available; no answer); the state today of the credential received (valid, expired, revoked and since when, or not valid while its issuer does not resolve as a Verifiable Service) | A, P | H6, [VFE-CON-PRES-3] | Frontend |
| `getPresentationReceived` | Reads one, with what was verified | The entry | The claims received; the checks, each with its result: the signature, the issuer authorized when it issued, the issuer a Verifiable Service when the presentation was received, not revoked, within its validity, presented by its holder, anchored, the VTJSC of its schema, its conformance to the schema, the HOLDER entry of its holder; the state of the credential read again at that moment, without a new presentation. An invalid presentation carries its checks, and no claims | A, P | H6, [VFE-CON-PRES-4] | Frontend |
| `getPresentationEvidence` | The evidence of one presentation, for either party | The entry | The presentation as it was signed, its exchange, and the transaction that recorded it when there is one | A, P | H7, [VFE-CON-PRES-5] | Frontend |

A request the service refused because the requester was not authorized is an entry of `listPresentationsMade`, with that outcome: the holder sees who asked, also when nothing was disclosed.

Two things in sections 5 and 6 follow the rule that every issuer is verified as a Verifiable Service at the time of the evaluation ([TR-6]): the check that the issuer is a Verifiable Service when a presentation is received (`getPresentationReceived`), and the state "not valid while its issuer does not resolve as a Verifiable Service" (`listCredentials`, `listPresentationsReceived`). A credential in that state is valid again when its issuer resolves as a Verifiable Service, and nothing is issued again. One case differs: a credential that names a former identifier of its issuer, once the transition window of that identifier has ended, matches nothing any more and has to be issued again ([TR-10]).

## 7. The credentials the service issued

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `listIssuedCredentials` | Lists what the service issued | Filters: the holder, the schema, the state, a period; a cursor | Credentials: the holder, the schema, the exchange, the validity, the state, and whether a revocation waits for its transaction, with the reason (`revocation`) | A, P | H4, A18, [VFE-CON-ISSUED-1] | Frontend |
| `getIssuedCredential` | Reads one | The credential | The same, with the claims issued and the credential it replaced | A, P | H4, A18, [VFE-CON-ISSUED-2] | Frontend |
| `revokeIssuedCredential` | Revokes one | The credential | The credential, revoked. The service records the revocation where the schema has a revocable digest, and tells the holder. A repeat tries again a revocation that waits. Refused when no mechanism applies: a W3C credential under a schema without a revocable digest | A, P | H4, B10, A18, [VFE-CON-ISSUED-3] | Frontend |

## 8. Configuration of the service

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `getServiceCredentialClaims` | Reads the claims of the Service credential | The service | The claims, and the state of the credential issued from them: issued, with its exchange, or blocked, with the reason | G | G1, G4, [VFE-CON-SET-2] | Frontend |
| `setServiceCredentialClaims` | Sets them | The claims, as the Service schema defines them | The same. The service issues a new Service credential, records it, and puts it in its DID Document in the place of the former one, in one change: it never presents two | G | G1, G2, [VFE-CON-SET-2] | Frontend |
| `getSignInSettings` | Reads how people sign in | The service | The ways that are on; for an identity provider: its issuer, the audience, the claims a token must carry with their values, the claim that identifies the person, the origins allowed | G | A13 to A15, A19, [VFE-CON-SET-3] | Frontend |
| `setSignInSettings` | Sets it | The same | The same. The last way that is on cannot be switched off | G | A14, A15, [VFE-CON-SET-3] | Frontend |
| `getPolicy` | Reads what the service decides by itself | The service | The policy: the issuers whose offers it accepts without a person, the schemas it issues on request without a person, how long it keeps the presentations it received, and how long its offers and its requests stay open | G | C4, H7, [VFE-CON-SET-4] | Frontend |
| `setPolicy` | Sets it | The policy | The policy | G | C4, [VFE-CON-SET-4] | Frontend |
| `listServiceEntries` | Lists the channels and the services the service declares in its DID Document: a website, an account on a social network, a messaging number, a shop | The service | Entries: the type, the address, the date. The service checks no control of an address | G | G5, [VFE-CON-SET-5] | Frontend |
| `addServiceEntry` | Declares one. The service refuses a type that it maintains itself | The type, the address | The entry | G | G5, [VFE-CON-SET-5] | Frontend |
| `removeServiceEntry` | Withdraws one | The entry | Nothing | G | G5, [VFE-CON-SET-5] | Frontend |
| `getOnboardingOffer`, `setOnboardingOffer`, `deleteOnboardingOffer` | The public offer of a validator accreditation entry: fees and validity per role, prerequisites, what will be asked, the steps, instructions | The service, the accreditation entry; the offer | The offer. The service declares it in its DID Document | G | D1, [VFE-CON-SET-6] | Frontend |
| `getOpenid4vcSettings`, `setOpenid4vcSettings` | Issuing to wallets and verifying them over OpenID4VC: on or off, the schemas concerned, whether the token endpoint requires a DPoP proof, the roots of the wallet and key attestations | The service; the settings | The settings | G | I5, [VFE-CON-SET-7] | Frontend |
| `listApplicationKeys`, `createApplicationKey`, `deleteApplicationKey`, `getApplicationAccess`, `setApplicationAccess` | The keys with which the application of the service calls it, two at most, so that one can be replaced; and whether that application reaches the service at its public address, which is off by default | The service; a label; the access | The keys, without their value: a key is shown one time, when it is created. The access | G | I3, [VFE-CON-SET-8] | Frontend |
| `listKeys`, `endKey` | The keys with which the service signs; ending one, for instance one that leaked | The service; the key | The keys, each with its type, its date, and the date it was ended. The service signs again what it signed with the key, replaces it in its DID Document, and offers again each credential issued with it | G | G15, [VFE-CON-SET-9] | Frontend |
| `getVsAccount`, `prepareNextVsAccount`, `discardNextVsAccount` | The VS account of the service; preparing a new one; discarding one that was prepared and that no service entry names | The service | The account that the service entry names, those the installation holds for the service, and the next one. The Corporation then names the next account in the service entry | G | F19, [VFE-CON-SET-10] | Frontend |
| `getImport`, `confirmImport`, `discardImport` | What the archive of another installation would bring, after a move of the service; applying it, or not | The service | The import: the identifier and the date of the archive, the number of credentials held and issued, the number to issue again, the settings it sets; nothing is applied before the confirmation | G | F18, [VFE-CON-SET-11] | Frontend |
| `getNotificationSettings`, `setNotificationSettings` | Where the service sends its events, and which ones: a webhook of the tenant, the events chosen, and how long ahead of its expiry the Organization or Persona credential the service publishes is reported. The service sends no notice to a person: the application that receives the events does | The service; the settings | The settings | G | H5, G6, [VFE-CON-SET-12] | Frontend |

## 9. Records and events

| Operation | What it does | Gives | Returns | Who | From | Status |
|---|---|---|---|---|---|---|
| `listActs` | Who acted in the service | Filters: a period, the author; a cursor | Acts: the date, what was done, on which flow or setting, and the author: the account, or the claim that identifies the person | A, P | H3, [VFE-CON-REC-1] | Frontend |
| `listEvents` | What changed since a position | A position | Events of the services the caller reaches, oldest first, and the position to give next; a signal when the position is no longer kept | A, P | I2, [VFE-CON-REC-2] | Frontend |
| The stream of events | The same events, as they occur | A position | A stream | A, P | B8, [VFE-CON-API-7] | Frontend, optional |

**What a frontend reads elsewhere, and not from the agent:**

- the trust state and the resolved identity of the service and of its peers: trust resolution, through an indexer;
- finding a peer by its name, or by a value of a credential it publishes: a trust graph or an indexer;
- what an exchange will cost, and the facts of the registry (exchange records, the state of a digest, an accreditation): the indexer;
- every transaction: built by the frontend from its own forms, never supplied by the agent ([VFE-SEC-5]);
- an export of a list, a printable proof of a result: made by the frontend from what it read.

## 10. The screens of a business wallet, and the operations behind them

| Screen | What the person sees or does | Operations |
|---|---|---|
| The identity of the organization | That its service exists and is trusted, with the entries to the rest | `getService`; trust resolution |
| The wallet | Its credentials, in groups: those it publishes, those presented on request, those presented on approval; each with its state and its validity | `listCredentials` |
| A credential | Its claims, its issuer, its validity, how it is presented and to whom, that its issuer replaces it when the facts change, how many times it was checked | `getCredential` |
| Who checked my organization | One history for all the credentials: who, which credential, when, with which result, the refused requests included; the evidence of each | `listPresentationsMade`, `getPresentationMade`, `getPresentationEvidence` |
| Check another organization | Choosing the organization, and asking for its credential | A search of the trust graph; `requestPresentation`; `getFlow` |
| The result of a check | The credential received and the checks made on it | `getFlow`, `getPresentationReceived` |
| The organizations I checked | The history of the checks made, with the state today of each credential received, and the evidence | `listPresentationsReceived`, `getPresentationEvidence` |
| Offers, requests and approvals | Accepting an offer, asking an issuer for a credential and answering what it asks, approving a presentation | `listTasks`, `getTask`, `submitTask`, `requestCredential`, the documents |
| My channels and services | Declaring a website, an account, a number; withdrawing one | `listServiceEntries`, `addServiceEntry`, `removeServiceEntry` |
| Flows | Following what the service is doing, and what blocks it | `listFlows`, `countFlows`, `getFlow`, `retryFlow` |
| Configuration | The claims of the Service credential, how people sign in, what the service accepts by itself | Section 8 |
| Activity | Who acted, and when | `listActs` |

A public page for an organization, and a search of the organizations, are pages over a trust graph: they use no operation of the agent.

## 11. Points to settle

The eight points were settled on 2026-12-28: points 1 to 7 with the answers of the VS Agent v5 draft (verana-spec#161), point 8 by the decision on feature I3.

| # | Point | Answer |
|---|---|---|
| 1 | **Channels declared by people (G5).** Whether a person signed in at an identity provider may declare and withdraw entries of the DID Document, of which types, and who checks the control of a website | An account that may configure declares, reads and withdraws the entries. A person signed in at an identity provider does not. The service refuses the types that it maintains itself, and checks no control of an address |
| 2 | **Notifications (H5, G6).** Whether the agent sends a notice, or only gives the event to the application that sends it | The service sends no notice to a person. It gives its events to a webhook of the tenant, among them the coming expiry of the Organization or Persona credential, a set time ahead |
| 3 | **What a verifier keeps.** For how long the service keeps what it received, and whether the owner sets it | A setting of the policy, one year by default. After it the entry stays, without the presentation and the claims disclosed |
| 4 | **Refused requests.** That a request refused before any disclosure is recorded and listed with the service that asked | Yes: it is an entry of `listPresentationsMade` |
| 5 | **Who may start a flow and who may revoke (B10)**, for a delegate | Every admitted account. No finer rule for a delegate |
| 6 | **Ending a request the service started**: a presentation request that is not answered, an offer that is not accepted | `abandonFlow` (section 2) |
| 7 | **Which of these operations are stable for the generation (A20)** | The descriptor, the session, the flows, the tasks and the documents. The rest can change in a minor release |
| 8 | **The application of a service in an installation with many tenants (I3)**: whether such a service can have an application, and how the agent authenticates it. | Such a service can have an application. Each call carries an application key of the tenant: on the internal interface, and at the public address of the service when an account that may configure switches that access on. It is off by default. A token of an identity provider in the place of the key is for later |
