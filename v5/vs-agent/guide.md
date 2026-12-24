# VS Agent v5 Guide

**Status:** companion of the [VS Agent v5 Specification](spec.md). This document is not normative. It explains the specification, gives examples, and maps it to the v4 specification and to the hosting platform that runs the agent as a cell. Where this document and the specification differ, the specification prevails.

## 1. One software, two shapes

The agent is one program. `TENANCY` selects the shape:

| Shape | `TENANCY` | Who creates tenants | Who reaches the administration interface |
|---|---|---|---|
| Standalone | `single` | The agent itself, at the first start | The people and systems of the one Corporation. Nobody, when the operator closes the interface ([VSA-ADM-CONV-9]). |
| Multi-tenant | `multi` | The software that manages tenants, through [VSA-TEN] | The people and systems of each owning Corporation. The software that manages tenants does not. |

Two kinds of software manage the tenants of a multi-tenant installation. The agent serves both in the same way:

| Who manages the tenants | Whose services | What applies outside the agent |
|---|---|---|
| The software of a hosting provider. The installation is then a cell of its platform. | The services of the customers of the provider: many Corporations | The hosting provider specification: a provider entry on the registry, a provider descriptor, the state of each hosted service |
| The tooling of an operator | The services of the operator: its own Corporation, or a few | Nothing more |

A tenant shows one difference. When its activation gives a `providerEntry`, it carries the `HostingProvider` entry in its DID Document ([VSA-TEN-OPS-5]).

What the agent does not do, in any shape: sign a provider descriptor, hold a delegate account, suspend a tenant, decide the state of a hosted service. The hosting provider specification binds the provider; the agent holds the keys and does what it is told.

## 2. A tenant from preparation to closing

1. **Prepare.** The provider calls `PUT /v5/tenants/{tenantId}` with the Corporation and the host label, or with a host of the customer. The agent creates `did:webvh:...:<name>.<domain>`, or `did:webvh:...:<host>`, its keys and, if the Corporation has none in this installation, a VS account. It answers `preparing`, then emits `tenant.prepared` with the DID and the account. Nothing is written on the registry.
2. **Register.** The Corporation registers the service entry itself, from the frontend, with the DID and the VS account the provider shows it. The agent plays no part.
3. **Activate.** The provider sees the entry on the registry and calls `/activate` with the `vsId` and its provider entry. The agent checks the entry against the registry, publishes the DID Document with the `HostingProvider` entry and starts serving. The tenant has no Service credential yet: `getService` says `blocked: CLAIMS`.
4. **Configure.** A member of the Corporation signs in at the address of the tenant and sets the claims of the Service credential. The agent issues the credential to itself, records the issuance with the VS account, publishes it and sends Trigger Resolver. If the Corporation has not accepted the governance framework of the Service schema, the record blocks with `EGF_ACCEPTANCE`; the frontend offers the acceptance; the agent retries when it reads it.
5. **Run.** Onboardings open from the registry, issuances and presentations from the administration interface, the application or a peer.
6. **Suspend.** Not the agent's business. The router of the platform shuts every path of the tenant except `openPaths`.
7. **Export, close.** The provider calls `/export` with an upload URL, then `/close`. Keys and data are destroyed. The VS account stays while another tenant of the Corporation uses it.

## 3. Example: the descriptor

```json
{
  "apiVersion": "5.0",
  "chainId": "vna-testnet-1",
  "vprId": "vna-testnet",
  "audience": "https://acme.svc.example",
  "services": [
    {
      "vsId": "812",
      "vid": "did:webvh:QmT...:acme.svc.example",
      "formerVids": [],
      "corporationId": "42",
      "signIn": { "wallet": true, "identityProvider": { "issuer": "https://login.acme.example", "audience": "acme-wallet" } }
    }
  ],
  "flowTypes": ["ONBOARDING", "ISSUANCE", "PRESENTATION"],
  "startable": ["ISSUANCE_HOLDER", "ISSUANCE_ISSUER", "PRESENTATION_VERIFIER"],
  "taskKinds": ["ONBOARDING_REQUEST", "ONBOARDING_INFORMATION", "ONBOARDING_REVIEW", "ONBOARDING_SIGN_VALIDATION", "ISSUANCE_INFORMATION", "ISSUANCE_OFFER", "ISSUANCE_REVIEW", "PRESENTATION_APPROVAL"],
  "documents": { "maxSize": 10485760, "mediaTypes": ["application/pdf", "image/png", "image/jpeg"] },
  "limits": { "requestsPerMinute": 600 },
  "eventStream": true,
  "containers": ["W3C", "ANONCREDS"]
}
```

## 4. Example: wallet login

```
POST /v5/auth/challenge
{ "account": "verana1q2w3...", "corporationId": "42" }

200 { "nonce": "k7Jd...", "expiresAt": "2026-12-16T10:10:00Z", "audience": "https://acme.svc.example" }
```

The wallet signs `vs-agent-auth:https://acme.svc.example:42:k7Jd...` with `signArbitrary`.

```
POST /v5/auth/token
{ "account": "verana1q2w3...", "pubKey": "A1b2...", "signature": "MEUC...", "nonce": "k7Jd..." }

200 {
  "token": "t9Hs...",
  "expiresAt": "2026-12-16T11:00:00Z",
  "access": { "corporationId": "42", "member": true, "delegate": null, "vsIds": ["812"], "configure": true }
}
```

A person who signs in at the identity provider of the tenant sends the token of that provider instead, with no exchange at the agent.

## 5. Example: an issuance started by the issuer, with a review

```
POST /v5/flows/issuances/offers
{ "vsId": "812", "peer": "did:webvh:Qm...:supplier.example", "schemaId": "vpr:verana:vna-testnet:cs:17", "reference": "PO-2026-118" }

201 { "flowId": "f_01J...", "type": "ISSUANCE", "role": "ISSUER", "status": "WAITING_INPUT", "step": "iss.review",
      "tasks": [ { "taskId": "t_01J...", "kind": "ISSUANCE_REVIEW", "actions": ["request-information", "offer", "refuse"], "canAct": true, "version": "1" } ], ... }
```

The person prepares the offer:

```
POST /v5/tasks/t_01J.../actions
{ "action": "offer", "version": "1", "data": { "claims": { "supplierCode": "S-4471", "tier": "gold" }, "validUntil": "2027-12-31T00:00:00Z" } }

200 { "flowId": "f_01J...", "status": "WAITING_PEER", "step": "iss.offered", ... }
```

When the holder accepts, the agent records the issuance with the VS account (`iss.recording`), then delivers the credential (`iss.delivered`), and the flow is `COMPLETED`. If the budget of the VS account does not cover the fees, the flow is `BLOCKED` with `BUDGET` and `nextCycleAt`; the person raises the spend limit in the frontend, reports nothing, and the agent retries when it reads the change.

## 6. Example: a blocked flow

```json
{
  "status": "BLOCKED",
  "block": {
    "reason": "EGF_ACCEPTANCE",
    "detail": "Corporation 42 has not accepted version 3 of the governance framework of did:webvh:...:ecosystem.example.",
    "retries": true,
    "nextRetryAt": "2026-12-16T10:20:00Z",
    "data": { "ecosystemDid": "did:webvh:...:ecosystem.example", "version": 3 }
  }
}
```

## 7. From v4 to v5

| v4 | v5 |
|---|---|
| One identifier per installation, `PUBLIC_API_BASE_URL` | One identifier per tenant, on its own host ([VSA-PUB-HOST]): a label under the domain of the installation, or a host of the customer ([VSA-TEN-OPS-10]) |
| `VERANA_CORPORATION_ID`, an account from a mnemonic, `vs_operator` | A Corporation per tenant read from the registry; a VS account per Corporation created by the agent ([VSA-OVR-TEN]) |
| `ADMIN_API_AUTH_MODE`, `AGENT_MODE` | Sign-in settings per tenant ([VSA-ADM-SET-2]); the policy of a tenant ([VSA-ADM-SET-4]) |
| Admin API `/v2`, scopes `auth`, `agent`, `didcomm`, `openid4vc`, `anoncreds`, `vt` | Administration interface `/v5` for people and systems ([VSA-ADM]); the application interface under `/v5/tenants/{tenantId}/` ([VSA-APP]), method by method in section 11; the `vt` scope replaced by flows and tasks |
| Flows keyed by `participantSessionId`; `sendOobLink`, `validateFlow`, `rejectFlow`, `editCredentialClaims` | Flows keyed by `flowId`, with tasks; `validate`, `refuse`, `request-information`, `offer` as actions ([VSA-ADM-TASK-6]) |
| Error envelope `error.code`, `error.message` | Problem details, `urn:verana:vsa:error:` ([VSA-ADM-CONV-4]) |
| Events webhook `{scope}.{module}.{event}` | Events read after a position, optional stream ([VSA-ADM-REC]); webhook per tenant ([VSA-APP-EVT-2]) |
| vt-flow 1.0 over DIDComm v1 and v2 | The DIDComm v2 binding only ([VSA-CHAN]) |
| Transactions sent as they come | One queue per VS account, pre-checks, blocked reasons ([VSA-VPR]) |
| Bootstrap creates the identifier | Tenants prepared and activated ([VSA-TEN], [VSA-LIFE]) |
| Version axes | Not carried over |

## 8. Mapping to the runtime contract of a hosting platform

| Runtime contract | Agent |
|---|---|
| `GET /v5/cell` | `GET /v5/installation` ([VSA-TEN-INST-1]); `components` is `tenants` |
| `PUT /v5/components/{id}` | `PUT /v5/tenants/{tenantId}` ([VSA-TEN-OPS-2]) |
| `POST .../activate`, `/export`, `/close`, `DELETE` | The same verbs on `/v5/tenants/{tenantId}` ([VSA-TEN-OPS-5] to -8) |
| No equivalent | `PUT` and `DELETE /v5/tenants/{tenantId}/next-identifier`, `POST .../import` ([VSA-TEN-OPS-12] to -14) |
| `GET /v5/facts` | `GET /v5/facts` ([VSA-TEN-FACTS]); `component.*` facts are `tenant.*` |
| Error `cell-full` | `full` |
| Conditions | The same five, with the same meaning |

A platform that speaks the runtime contract to its cells adapts the names in its control plane, or runs the agent behind a thin adapter. The semantics are the same by design.

## 9. Why the specification is shaped this way

- **Interfaces first.** A conformance suite tests through an interface. Each behavior of the Verifiable Trust Protocol is observable through a flow, a task, a DID Document or a registry message.
- **Separate normative text.** The specification carries no example and no rationale. This document carries both, so the specification stays short.
- **Conventions by reference.** The administration interface reuses the conventions of the hosting provider interface, so one client library serves both and an implementer learns one set of rules.
- **The frontend binds to the agent.** The frontend specification states operations without paths. The agent specification gives them names and paths; the frontend adopts them without a change of behavior.
- **Two interfaces for two kinds of caller.** A remote caller is a person or a system of the owning Corporation. It reaches the flows, the tasks, the documents, the credentials, the records and the settings, through the administration interface. The application that a service was built for also needs the channels, the invitations and the application protocols. These stay on an internal interface, on the network of the agent. One set of operations for the flows and the tasks is behind both interfaces, so a system uses the interface that a person uses.

## 10. How the agent reads the registry

- **One call before each message.** The agent asks the indexer with Check VS Account Message ([VSA-VPR-PRE-1]). The answer gives the reason of a block, the fees and the debit. The agent computes no fee.
- **An exchange without a record.** When the check answers `transaction_required` `false`, the agent sends no message, and the flow shows the record step as `SKIPPED` ([VSA-VPR-PRE-5]).
- **Two streams.** The change stream gives the identifiers, the terms of the service entry, the bars and the accreditations. The events give the groups, the delegates, the acceptances of an ecosystem framework and the exchange records ([VSA-VPR-READ-1]).
- **Selection by VS account.** A new tenant on a VS account that the installation already holds needs no new subscription. The agent selects by its identifier a tenant whose service entry names none of its VS accounts.
- **No notice for a date.** The indexer does not report an accreditation that ends, or a transition window that closes. The agent holds each date and compares it with its clock ([VSA-VPR-READ-5]).
- **No notice for a balance.** No stream reports the balance of an account. A flow blocked with `FUNDS` or `FEES` proceeds at a retry, at most 10 minutes later ([VSA-ADM-BLOCK-2]).
- **A transaction that the indexer does not know.** The agent sets a timeout height on each transaction. The answer `UNKNOWN` at or above that height means that the transaction is lost, and the agent sends its messages again ([VSA-VPR-TX-4]). Before it sends again an issuance record that carries a digest, it changes the credential, because the first digest is public ([VSA-VPR-TX-9]).
- **Several messages in one transaction.** The check answers for one message. The agent adds the debits of the messages itself. After a failure, it sends each message alone, so that one message blocks only its own flow ([VSA-VPR-TX-8]).
- **The node.** The agent reads the account number, the sequence and the gas estimate from the node, because the indexer does not serve them ([VSA-VPR-TX-7]).

## 11. The v4 methods of the application, one by one

The v4 Administration API had 64 methods in the scopes `agent`, `didcomm`, `openid4vc` and `anoncreds`. This section gives the decision for each one: 20 are kept, 11 are changed, 33 are removed.

A method that is kept does the same work, with three differences. Its path starts with `/v5/tenants/{tenantId}`. It names a peer by `channelId`, not by `connectionId`. It follows the conventions and the errors of the administration interface.

The members of a body can differ too. The send calls, the invitations and the basic messages have new members ([VSA-APP-MOD-3], [VSA-APP-INV-1], [VSA-APP-MOD-4]).

Three reasons explain the decisions:

- **One channel for each peer, on DIDComm v2 only.** A connection of v4 becomes a channel. The sub-connection has no equivalent.
- **One protocol for each exchange.** The Verifiable Trust Protocol carries each issuance and each presentation, with a service or with a user agent. A flow and its tasks replace the methods that drove Issue Credential 2.0 and Present Proof 2.0 step by step.
- **The agent manages what it can manage.** It creates credential definitions, revocation registries and status lists, and it finds the credential to revoke from its id.

### Scope `agent`

| v4 method | Decision | In v5 |
|---|---|---|
| `getAgentInfo` | Changed | `getService` under the application prefix, and the public descriptor ([VSA-ADM-WAL-1], [VSA-ADM-DESC-1]) |
| `getLiveness` | Changed | `GET /v5/health/live` on each internal listener, for the installation ([VSA-OBS-4]) |
| `getReadiness` | Changed | `GET /v5/health/ready` ([VSA-OBS-4]) |

### Scope `didcomm`

| v4 method | Decision | In v5 |
|---|---|---|
| `listProtocols` | Kept | [VSA-APP-MOD-2] |
| `listConnections`, `getConnection` | Changed | `listChannels`, `getChannel`: one channel for each peer, with the result of the peer verification ([VSA-APP-CHAN-2]) |
| `terminateConnection` | Changed | `terminateChannel` ([VSA-APP-CHAN-3]) |
| `deleteConnection` | Changed | `deleteChannel`, refused while a flow of the channel is open ([VSA-APP-CHAN-4]) |
| `createInvitation` | Changed | `createInvitation` for a standalone invitation; `referPeer` for a referral; no sub-connection ([VSA-APP-INV-2], [VSA-APP-INV-4]) |
| `listInvitations`, `getInvitation`, `deleteInvitation` | Kept | [VSA-APP-INV-3] |
| `sendBasicMessage`, `listBasicMessages` | Kept | [VSA-APP-MOD-3], [VSA-APP-MOD-4] |
| `sendReceipts`, `sendReactions` | Kept | [VSA-APP-MOD-3] |
| `sendProfile`, `requestProfile` | Kept | [VSA-APP-MOD-3], [VSA-APP-MOD-6] |
| `shareMedia` | Kept | [VSA-APP-MOD-3], [VSA-APP-MOD-5] |
| `offerCall`, `acceptCall`, `rejectCall`, `endCall` | Kept | [VSA-APP-MOD-3] |
| `sendMenu`, `sendQuestion` | Kept | [VSA-APP-MOD-3] |
| `requestMrz`, `requestEmrtdData` | Kept | [VSA-APP-MOD-3], [VSA-APP-MOD-7] |
| `createPresentationRequest` | Removed | `requestPresentation`, with a channel, an invitation or a DID as the peer ([VSA-APP-FLOW-1]) |
| `acceptPresentationRequest` | Removed | The action `approve` of the task `PRESENTATION_APPROVAL` ([VSA-ADM-TASK-6]) |
| `acceptPresentation` | Removed | The agent verifies the presentation and ends the flow itself ([VSA-VTI-PRES-1]) |
| `declinePresentationExchange` | Removed | The action `decline` of the task, or `abandonFlow` ([VSA-ADM-FLOW-14]) |
| `listPresentations`, `getPresentation` | Removed | `listFlows`, `getFlow`, and the presentations made and received ([VSA-ADM-PRES]) |
| `deletePresentation` | Removed | None: the agent keeps a flow for the life of the tenant ([VSA-DATA-2]) |
| `createCredentialOffer` | Removed | `offerCredential`, with a channel, an invitation or a DID as the peer ([VSA-APP-FLOW-1]) |
| `acceptCredentialOffer` | Removed | The action `accept` of the task `ISSUANCE_OFFER`, or the policy of the tenant ([VSA-ADM-SET-4]) |
| `acceptCredentialRequest` | Removed | The agent records and delivers the credential itself after the offer ([VSA-VTI-ISS-1]) |
| `acceptCredential` | Removed | The agent checks and stores the credential itself ([VSA-VTI-ISS-2]) |
| `declineCredentialExchange` | Removed | The action `decline` of the task, or `abandonFlow` |
| `listCredentialExchanges`, `getCredentialExchange` | Removed | `listFlows`, `getFlow`, and the credentials held and issued ([VSA-ADM-WAL], [VSA-ADM-ISSUED]) |
| `deleteCredentialExchange` | Removed | None |

### Scope `openid4vc`

| v4 method | Decision | In v5 |
|---|---|---|
| `createCredentialOffer` | Changed | `offerCredential` with the peer form `wallet`. The flow carries the offer URI in `link` ([VSA-APP-FLOW-4]) |
| `listCredentialExchanges`, `getCredentialExchange` | Removed | `listFlows`, `getFlow` |
| `deleteCredentialExchange` | Removed | None |
| `createPresentationRequest` | Changed | `requestPresentation` with the peer form `wallet`. The request is signed, has the identifier of the tenant as client identifier, and carries one DCQL query ([VSA-VTI-OID-4]). `claims[]` selects the claims ([VSA-ADM-FLOW-9]) |
| `listPresentations`, `getPresentation` | Removed | `listFlows`, `getFlow`, and `getPresentationReceived` with its `checks` ([VSA-ADM-PRES-4]) |
| `deletePresentation` | Removed | None |
| `listSigningCertificates` | Removed | None: the verifier is identified by its DID, not by a certificate |
| `listStatusLists`, `createStatusList`, `deleteStatusList` | Removed | None: the agent creates and fills the status lists ([VSA-PUB-VT-4]) |
| `revokeCredential` | Removed | `revokeIssuedCredential`, by the id of the credential ([VSA-ADM-ISSUED-3]) |

### Scope `anoncreds`

| v4 method | Decision | In v5 |
|---|---|---|
| `listCredentialDefinitions` | Kept | [VSA-APP-AC-2] |
| `createCredentialDefinition` | Changed | By `schemaId`. It returns the one definition of the tenant for the schema, and creates it if necessary ([VSA-APP-AC-3]) |
| `deleteCredentialDefinition` | Removed | None: the agent serves a definition while a credential refers to it ([VSA-PUB-AC-3]) |
| `exportCredentialDefinition`, `importCredentialDefinition` | Removed | None: no call returns a private key ([VSA-SEC-1]) |
| `listRevocationRegistries`, `createRevocationRegistry`, `deleteRevocationRegistry` | Removed | None: the agent manages the registries ([VSA-APP-AC-1]) |
| `revokeCredential` | Removed | `revokeIssuedCredential` ([VSA-ADM-ISSUED-3]) |

Two methods are new. `queryFeatures` replaces the feature queries that the configuration of v4 named. `abandonFlow` ends a flow that the tenant started.

The event `vpr.notification` of v4 is not carried over. An application that needs the transactions of the registry reads them from the indexer.

## 12. Deployment

This section shows one way to deploy an installation. It adds no rule to the specification.

### 12.1 The listeners

| Listener | Set by | Who reaches it | What it serves |
|---|---|---|---|
| Public | The platform | The internet, through the edge | The public surface and the administration interface of each tenant |
| Tenant management | `TENANCY_LISTEN` | The control plane only | [VSA-TEN], health |
| Application | `APP_LISTEN` | The applications of the tenants | [VSA-APP], health |
| Metrics | `METRICS_LISTEN` | The monitoring system | The counters of [VSA-OBS-2], health |

Only the public listener is open to the internet. The agent refuses a request on an internal listener whose `Host` is the host of a tenant ([VSA-SEC-5]).

The tenant management listener has no authentication. Keep it on a network that the applications of tenants do not reach: a caller of that listener manages every tenant.

### 12.2 One ingress for all tenants

A tenant is not an ingress. It is a host name that the agent knows.

```
*.svc.example        one wildcard DNS record, one wildcard certificate
      |
    edge             one catch-all rule; it keeps the Host header
      |
    agent            finds the tenant from the Host header [VSA-PUB-HOST-1]
```

A new tenant under `TENANT_DOMAIN` needs no change of the infrastructure. The DNS record and the certificate already cover its host.

The administration interface uses the same rule. The agent finds the tenant from the Host header, and the address serves that tenant only ([VSA-ADM-CONV-8]). A sign-in at an address opens one tenant. A Corporation with three services signs in three times, one time at the host of each service. The agent refuses a token at an address that did not issue it ([VSA-ADM-SCOPE-2]).

The edge must permit two types of long connection. The trusted channel can use a `wss` endpoint ([VSA-PUB-DIDCOMM-1]). The event stream is a `GET` that stays open ([VSA-ADM-REC-4]): for it, the edge must not buffer the answer, and its idle limit must be longer than the interval of the comment lines.

### 12.3 A host of the customer

A customer can use its own domain, for example `agent.customer.example` ([VSA-TEN-OPS-10]). There is still one ingress. The additions are a DNS record of the customer and one certificate for each host.

1. The customer points the host to the edge. A subdomain uses a CNAME record. An apex domain needs an ALIAS record, or the addresses of the edge.
2. The platform makes sure that the customer controls the host, for example with a TXT record. The agent does not do this check.
3. The platform calls `prepareTenant` with `host`.
4. The edge gets a certificate for the host with ACME at the first connection. Before it asks for the certificate, it calls `GET /v5/hosts/{host}` on the agent ([VSA-TEN-OPS-11]). It continues only on the answer `200`. Thus nobody can make the edge ask for certificates of hosts that are not tenants.
5. The catch-all rule of the edge sends the request to the agent, as for each other tenant.

Software that issues certificates on demand has such a question to a backend. A hosted service for customer host names is an alternative. In Kubernetes, the control plane can also create one certificate object for each host.

The identifier contains the host. A later change of host is an identifier rotation ([VSA-LIFE-ROT]). A host of the customer does not make the identifier portable: the export of a tenant contains no key ([VSA-TEN-OPS-6]). Section 13 gives the steps.

### 12.4 Several installations

A hosting platform can operate several installations as cells. A router in front of the cells holds the map from a host to its cell. The cells can then share one `TENANT_DOMAIN`. Without such a map, each cell needs its own domain.

The same router suspends a hosted service. It closes each path of the tenant except the open paths that the installation states ([VSA-PUB-OPEN-1]). The agent is not told.

### 12.5 Several replicas

The specification states the behavior of an installation, not the behavior of each of its processes (Conformance). Each rule holds with several replicas and with calls at the same time. If several replicas of the agent share one store, the implementation must keep three things single:

- **The subscriptions to the indexer.** One replica holds them at a time ([VSA-VPR-READ-1]). The others get the changes from the store.
- **The sender of each VS account.** Two senders on one account use the same sequence, and one transaction fails ([VSA-VPR-TX-3]).
- **Each open connection.** A `wss` channel or an event stream is held by one replica. An event must go to the replica that holds the connection.

A leader election or a dedicated worker process gives these properties.

### 12.6 The application of a tenant

The application listener is never open to the internet.

For an installation with many tenants, the specification lists the access of an application as an open point (Appendix B, Open, point 1). The two cases with many tenants below describe the answer of the draft, not a decision.

- **One service.** The application is on the same private network as the agent. An application key is optional ([VSA-APP-CONV-2]).
- **Many tenants, application in the network of the installation.** The application calls the listener with the key of its tenant. A member of the Corporation creates the key in the settings ([VSA-ADM-SET-8]).
- **Many tenants, application of a customer outside.** The platform puts a gateway with TLS in front of the application listener, on a host that is not the host of a tenant. The gateway sends `/v5/tenants/{tenantId}/` to the agent. The key authenticates the application to the agent, so the gateway does not need its own accounts.

The webhook goes in the other direction: the agent calls the URL of the application. In an installation with many tenants, the agent refuses a URL that resolves to a private address ([VSA-SEC-6]).

## 13. Rotation of the identifier

A rotation gives a service entry another identifier. The Corporation makes it on the registry, through a proposal ([MOD-VS-MSG-3]). An entry rotates only to the identifier that it holds in reserve ([MOD-VS-MSG-2]).

A Corporation rotates for one of three reasons:

- **Another host.** The service moves to a domain of the customer, or to another provider.
- **A lost identifier.** The keys or the domain of the identifier are lost. The transition is then 0.
- **A wrong identifier.** The service was registered with the wrong string.

A change of the keys of a tenant is not a rotation ([VSA-PUB-DID-3]).

The identifier contains the host, so each rotation changes the host. Two cases follow: the new host is in the same installation, or it is in another one.

### 13.1 A rotation in the same installation

The tenant `acme` is on `acme.agents.example`. The customer wants `agent.acme.example`.

1. **Prepare the next identifier.** The provider calls `PUT /v5/tenants/acme/next-identifier` with `{ "host": "agent.acme.example" }`. The agent creates `did:webvh:...:agent.acme.example` and its keys. It serves that host from the rotation.
2. **Reserve.** A member of the Corporation reads `nextVid` in `getService`. The frontend builds Update Verifiable Service with that string as `reserved_vid`.
3. **Rotate.** The Corporation votes the rotation, with a transition window, for example 30 days.
4. **Apply.** The agent reads the rotation within 60 seconds. The tenant moves to `agent.acme.example`, with the address of its administration interface. The agent emits `tenant.rotated`.
5. **Publish.** The new DID Document presents the same credentials. They carry the former identifier as subject, and they match during the window ([TR-10]).
6. **Issue again.** The agent issues its Service credential and its VTJSCs again. It asks each issuer for a re-issuance. It offers again each credential that it issued. Each one is a flow, visible in the frontend.
7. **Tell the peers.** The agent sends `service-state` over the former channels and opens channels from the new identifier.
8. **During the window.** The former host serves the former DID Document, the status lists and the trusted channel endpoint. Credentials that name the former identifier still verify.
9. **After the window.** The former host answers `404`. The agent keeps the former identifier as the next identifier, so that the Corporation can rotate back.
10. **Clean up.** The Corporation releases the reserved identifier on the registry. The provider then calls `DELETE /v5/tenants/acme/next-identifier`.

A member of the Corporation signs in again after step 4, because a session token is valid at one address only ([VSA-ADM-SCOPE-2]).

### 13.2 A move to another installation

The service leaves provider A for provider B. Provider B creates a new identifier, with new keys.

1. **Prepare at B.** Provider B calls `prepareTenant`. The tenant is `prepared`, with a new identifier and a VS account.
2. **Export at A.** Provider A calls `exportTenant`. The archive holds the records of the tenant, without its keys ([VSA-DATA-3]).
3. **Import at B.** Provider B calls `POST /v5/tenants/{tenantId}/import` with the URL of the archive. The agent takes the credentials held, the credentials issued and the settings ([VSA-LIFE-ROT-7]).
4. **Reserve and rotate.** The Corporation reserves the identifier of the tenant at B, rotates the entry to it, and names the VS account of B in the entry.
5. **Activate at B.** Provider B sees the entry and calls `/activate`. The agent publishes the DID Document with the imported credentials, and issues a Service credential from the imported claims.
6. **Issue again.** The tenant at B asks each issuer for a re-issuance, and offers again each credential that the tenant at A issued.
7. **During the window at A.** The tenant at A completes its open exchanges and starts none. Its DID Document stays readable ([VSA-LIFE-ROT-5]).
8. **After the window at A.** The agent of A refuses the callers and the peers of the tenant, and emits `tenant.identifier-lost`. The customer closes the service at A ([VSP-SVC-9]).

The import can also follow the activation. The tenant at B then has an empty DID Document between the two calls.

A standalone installation does the same steps with two variables: `NEXT_PUBLIC_URL` for 13.1, and `IMPORT_SOURCE` for the arrival of 13.2 ([VSA-LIFE-ROT-8]). The export of a standalone tenant is an open point (Appendix B, Open, point 2).
