# VS Agent v5 Guide

**Status:** companion of the [VS Agent v5 Specification](spec.md). This document is not normative. It explains the specification, gives examples, and maps it to the v4 specification and to the hosting platform that runs the agent as a cell. Where this document and the specification differ, the specification prevails.

## 1. One software, three shapes

The agent is one program. The shape is a matter of configuration:

| Shape | `TENANCY` | Who creates tenants | Who reaches the administration interface |
|---|---|---|---|
| Standalone | `single` | The agent itself, at the first start | The people and systems of the one Corporation |
| Cell of a hosting platform | `multi` | The software of the provider, through [VSA-TEN] | The people and systems of each owning Corporation. The provider does not. |
| Multi-tenant without a platform | `multi` | The tooling of the operator, through [VSA-TEN] | The same |

What the agent does not do, in any shape: sign a provider descriptor, hold a delegate account, suspend a tenant, decide the state of a hosted service. The hosting provider specification binds the provider; the agent holds the keys and does what it is told.

## 2. A tenant from preparation to closing

1. **Prepare.** The provider calls `PUT /v5/tenants/{tenantId}` with the Corporation and the host label. The agent creates `did:webvh:...:<name>.<domain>`, its keys and, if the Corporation has none in this installation, a VS account. It answers `preparing`, then emits `tenant.prepared` with the DID and the account. Nothing is written on the registry.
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
  "vprId": "1",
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
{ "account": "verana1q2w3...", "pubKey": { "type": "tendermint/PubKeySecp256k1", "value": "A1b2..." }, "signature": "MEUC...", "nonce": "k7Jd..." }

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
{ "vsId": "812", "peer": "did:webvh:Qm...:supplier.example", "schemaId": "vpr:verana:1:cs:17", "reference": "PO-2026-118" }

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
| One identifier per installation, `PUBLIC_API_BASE_URL` | One identifier per tenant, on its own host ([VSA-PUB-HOST]) |
| `VERANA_CORPORATION_ID`, an account from a mnemonic, `vs_operator` | A Corporation per tenant read from the registry; a VS account per Corporation created by the agent ([VSA-OVR-TEN]) |
| `ADMIN_API_AUTH_MODE`, `AGENT_MODE` | Sign-in settings per tenant ([VSA-ADM-SET-2]); the policy of a tenant ([VSA-ADM-SET-4]) |
| Admin API `/v2`, scopes `auth`, `agent`, `didcomm`, `openid4vc`, `anoncreds`, `vt` | Administration interface `/v5` for people and systems ([VSA-ADM]); the application scopes under `/v5/tenants/{tenantId}/` ([VSA-APP]); the `vt` scope replaced by flows and tasks |
| Flows keyed by `participantSessionId`; `sendOobLink`, `validateFlow`, `rejectFlow`, `editCredentialClaims` | Flows keyed by `flowId`, with tasks; `validate`, `refuse`, `request-information`, `offer` as actions ([VSA-ADM-TASK-6]) |
| Error envelope `error.code`, `error.message` | Problem details, `urn:verana:vsa:error:` ([VSA-ADM-CONV-4]) |
| Events webhook `{scope}.{module}.{event}` | Events read after a position, optional stream ([VSA-ADM-REC]); webhook per tenant ([VSA-APP-4]) |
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
| `GET /v5/facts` | `GET /v5/facts` ([VSA-TEN-FACTS]); `component.*` facts are `tenant.*` |
| Error `cell-full` | `full` |
| Conditions | The same five, with the same meaning |

A platform that speaks the runtime contract to its cells adapts the names in its control plane, or runs the agent behind a thin adapter. The semantics are the same by design.

## 9. Why the specification is shaped this way

- **Interfaces first.** A conformance suite tests through an interface. Each behavior of the Verifiable Trust Protocol is observable through a flow, a task, a DID Document or a registry message.
- **Separate normative text.** The specification carries no example and no rationale. This document carries both, so the specification stays short.
- **Conventions by reference.** The administration interface reuses the conventions of the hosting provider interface, so one client library serves both and an implementer learns one set of rules.
- **The frontend binds to the agent.** The frontend specification states operations without paths. The agent specification gives them names and paths; the frontend adopts them without a change of behavior.
