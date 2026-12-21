# Verifiable Trust Flow Protocol 1.0 (vt-flow)

- **Status:** DRAFT
- **Parent specification:** [VS Agent Specification](../vs-agent/spec.md) — this document specifies the DIDComm wire protocol for the credential acquisition flows defined there.
- **DIDComm Envelope Compatibility:** Envelope-agnostic — a single v1.0 protocol carried by either DIDComm v1 (Aries-style) or DIDComm v2 envelopes. See [DIDComm Envelope Compatibility](#didcomm-envelope-compatibility).

## Summary

This document is the **normative DIDComm protocol definition** for the Participant and credential acquisition flows specified in the [VS Agent Specification](../vs-agent/spec.md). It extracts the wire-level protocol detail into a self-contained reference so that implementers can focus on DIDComm message formats, state machines, and error semantics independently of agent-level behaviour.

The **Verifiable Trust Flow Protocol** (`vt-flow`) is a DIDComm superprotocol that orchestrates the acquisition of a Verifiable Trust Credential between an **Applicant** and a **Validator**. It carries VPR-specific state (`participant_id`, `participant_session_id`) across a multi-step flow and delegates credential delivery to the [Issue Credential V2 protocol (RFC 0453)][rfc0453] as a subprotocol, linked via the DIDComm thread / parent-thread mechanism (per [RFC 0008][rfc0008] in v1 envelopes, and equivalent `thid`/`pthid` fields in v2 envelopes).

`vt-flow` covers two flow variants defined in the [VS Agent Specification](../vs-agent/spec.md):

- **Onboarding Process** ([VSA-VTI-FLOW-OP](../vs-agent/spec.md#vsa-vti-flow-op-onboarding-processes)) — required when a Credential Schema's onboarding mode is `GRANTOR_ONBOARDING_PROCESS` or `ECOSYSTEM_ONBOARDING_PROCESS`. The Applicant first creates an on-chain Onboarding Process (`StartParticipantOP`) before DIDComm interaction. The Validator performs off-chain validation, transitions the on-chain `Participant` to `VALIDATED` (`SetParticipantOPtoValidated`), then issues a credential when the validated `Participant` role is `HOLDER`, and issues none for any other role (see [Issuance After Validation](../vs-agent/spec.md#vsa-vti-flow-op-issue-issuance-after-validation)). Validation-only outcomes are the terminal states of the other roles.
- **Credential Direct Issuance** ([VSA-VTI-FLOW-DI](../vs-agent/spec.md#vsa-vti-flow-di-credential-direct-issuance)) — used when the Applicant is a `HOLDER`, the Validator is an `ISSUER`, and the schema permits direct issuance (`holder_onboarding_mode` = `PERMISSIONLESS`). No on-chain Onboarding Process is required.

Both variants share the same state machine, message set, and error model. They differ only in the initial request message (`onboarding-request` vs `issuance-request`) and in whether an on-chain Onboarding Process precedes credential delivery.

## Motivation

Verana VS onboarding and credential issuance require coordination between DIDComm sessions and on-chain transactions. The `vt-flow` protocol addresses this by defining a DIDComm protocol that:

- Authenticates both sides as Verifiable Services (see [[VS-CONN-VS]][vt-spec-conn-vs]) before data exchange.
- Carries `participant_id` / `participant_session_id` in-band so both agents can coordinate on-chain transactions against a shared session.
- Delegates credential delivery to [Issue Credential V2][rfc0453], reusing its format negotiation, attachment machinery, and state handling without reimplementation.
- Adopts [Problem Report (RFC 0035)][rfc0035] for errors so existing DIDComm tooling handles them uniformly.
- Keeps the DIDComm connection open after `COMPLETED` so the Validator can push credential state changes (e.g., `CRED_REVOKED`) through the same authenticated channel.

## Protocol Definition

### Name and Version

- **Protocol Name:** `vt-flow`
- **Version:** 1.0
- **Protocol URI:** `https://didcomm.org/vt-flow/1.0`

Message type URIs follow the pattern:
```
https://didcomm.org/vt-flow/1.0/<message-name>
```

### Protocol Identification

The protocol is identified by the message type URI of the first vt-flow message received on the connection (`onboarding-request` or `issuance-request`).

### Key Concepts

| Concept | Description |
|---|---|
| **Verifiable Trust Credential (VTC)** | A W3C Verifiable Credential (JSON-LD) governed by a Verana Credential Schema. |
| **Credential Schema** | An on-chain resource in the VPR that defines the format and validation rules for a credential. Each schema has onboarding modes (`issuer_onboarding_mode`, `verifier_onboarding_mode`, `holder_onboarding_mode`) that determine whether an Onboarding Process is required. |
| **Participant** | An on-chain record granting a DID a specific role (`ISSUER`, `VERIFIER`, `HOLDER`, `ISSUER_GRANTOR`, `VERIFIER_GRANTOR`) for a schema. Obtained either directly (`OPEN` mode) or through an Onboarding Process. |
| **Onboarding Process (OP)** | An on-chain state transition used when a Credential Schema requires validator approval. Initiated with `StartParticipantOP`, transitioned to `VALIDATED` with `SetParticipantOPtoValidated`. |
| **Participant Session** | An on-chain record created by `CreateOrUpdateParticipantSession` that binds a specific credential issuance to a validator's Participant. Identified by `participant_session_id`. |
| **vt-flow session** | A DIDComm conversation between an Applicant and a Validator identified by the `thid` of the first vt-flow message. |
| **Superprotocol / Subprotocol** | Per [RFC 0003][rfc0003], `vt-flow` is the outer (super)protocol; Issue Credential V2 runs nested inside a vt-flow session and is linked via `~thread.pthid`. |

### Two Identifiers, Two Purposes

Two identifiers carry session semantics in vt-flow. They serve different layers and **MUST NOT** be conflated:

| Identifier | Layer | Purpose |
|---|---|---|
| `thid` (DIDComm `~thread.thid`) | DIDComm correlation | Links all vt-flow messages in one session, and carried as `pthid` on all Issue Credential V2 subprotocol messages. Equals the `@id` of the initial `onboarding-request` or `issuance-request`. |
| `participant_session_id` (vt-flow message body field) | On-chain / VPR | Identifier used for `CreateOrUpdateParticipantSession`. Also used by the Validator to re-attach an existing flow to a new DIDComm connection on reconnection (see [Reconnection](#reconnection)). |

### Roles

Two roles participate in `vt-flow`:

- **Applicant** — the party requesting a credential. Always initiates the DIDComm connection. The Applicant may be any of: `ISSUER_GRANTOR`, `VERIFIER_GRANTOR`, `ISSUER`, `VERIFIER`, or `HOLDER`, depending on the schema and target Participant role.
- **Validator** — the party authorized to validate and, when the Applicant is a `HOLDER`, issue the credential. The Validator may be an `ECOSYSTEM` controller, `ISSUER_GRANTOR`, `VERIFIER_GRANTOR`, or `ISSUER`.

The valid Applicant/Validator pairings are enumerated in the [VS Agent Specification](../vs-agent/spec.md#vsa-vti-flow-op-onboarding-processes).

### Verifiable Service Identity Check

Per [[VS-CONN-VS]][vt-spec-conn-vs], both parties **MUST** verify the peer is a Verifiable Service at the protocol level:

- The **Validator MUST** perform the check **on receipt of the first vt-flow message** (`onboarding-request` or `issuance-request`).
- The **Applicant MUST** perform the check **before sending** the first vt-flow message.

On check failure, the failing party **MUST** terminate the session with `problem-report` code `vt-flow.not-a-verifiable-service` (Flow State transitions to `ERROR`).

A check that a party cannot complete, because a read of the indexer or of its own storage fails or the resolution of the peer does not answer, is not a check failure. The Applicant **MUST NOT** send the first message until its check completes. The Validator **MUST NOT** act on the message, **MUST** answer with `problem-report` code `vt-flow.internal-error` and `who_retries` `you`, and **MUST NOT** move a flow to `ERROR`. The Applicant **SHOULD** send the same message again after an increasing delay.

Implementations MAY cache VS-CONN-VS results to avoid redundant trust resolution if the result was obtained recently. An implementation **MUST NOT** cache a check that it could not complete.

The DIDComm-version-specific binding mechanism (e.g., DID Exchange Request DID under v1, `from_prior` header under v2) is independent of vt-flow itself and is not normative for this protocol. Under DIDComm v1, a Validator MAY perform the VS-CONN-VS check earlier (before sending the DID Exchange response) as an optimisation to avoid establishing a connection that will be terminated immediately.

### States

Each vt-flow session has **two orthogonal state dimensions**:

1. **Connection State** — state of the underlying DIDComm connection.
2. **Flow State** — stage of the vt-flow credential acquisition flow.

#### Connection State

| Value | Description |
|---|---|
| `NOT_CONNECTED` | No DIDComm connection established, handshake in progress, or the existing connection is closed. |
| `ESTABLISHED` | DIDComm connection fully open; vt-flow messages can be exchanged. For the Validator, the VS-CONN-VS check has also passed. |
| `TERMINATED` | Connection closed (handshake abandoned, connection record deleted, or session ended by a fatal `problem-report`). The vt-flow session outlives the connection: the Applicant MAY re-attach it to a new connection per [Reconnection](#reconnection). |

#### Flow State

All states enumerated below are normative.

| Flow State | Applies to | Flow | Description |
|---|---|---|---|
| `AWAITING_OP` | Applicant | Onboarding Process | `NOT_CONNECTED`. Waiting for the Applicant to submit or renew a `StartParticipantOP` / `RenewParticipantOP`. |
| `OR_SENT` | Applicant | Onboarding Process | `ESTABLISHED`. `onboarding-request` sent to Validator. |
| `AWAITING_OR` | Validator | Onboarding Process | `ESTABLISHED`. `onboarding-request` expected but not yet received, or last request was rejected (Applicant may retry). |
| `IR_SENT` | Applicant | Direct Issuance | `ESTABLISHED`. `issuance-request` sent to Validator. |
| `AWAITING_IR` | Validator | Direct Issuance | `ESTABLISHED`. `issuance-request` expected but not yet received, or last request was rejected (Applicant may retry). |
| `OOB_PENDING` | Both | Both | `ESTABLISHED`. Validator sent an `oob-link`; the Applicant completes the out-of-band step. Left on `validating`. |
| `VALIDATING` | Both | Both | `ESTABLISHED`. Validator performing off-chain validation (Onboarding Process) or processing an accepted issuance request (Direct Issuance). Entered when the Validator accepts the request, and on `validating` after an out-of-band step; the Validator returns to `OOB_PENDING` with a further `oob-link` when it needs corrections or additions. |
| `VALIDATED` | Both | Onboarding Process | `ESTABLISHED`, or `TERMINATED` when the validation landed after a termination of the flow, until the Applicant re-attaches it (see [Reconnection](#reconnection)). Validator called `SetParticipantOPtoValidated` on-chain; `op_state` is now `VALIDATED`. Terminal state when the validated `Participant` role is not `HOLDER`, until a renewal re-enters the flow: no credential is issued. When the role is `HOLDER`, the Validator sends `offer-credential` (transition to `CRED_OFFERED`), or moves to `VALIDATED_PENDING_CLAIMS` when it holds no claim set that satisfies the schema (see [Issuance After Validation](../vs-agent/spec.md#vsa-vti-flow-op-issue-issuance-after-validation)). |
| `VALIDATED_PENDING_CLAIMS` | Validator | Onboarding Process | `ESTABLISHED`. `op_state` is `VALIDATED` and the role is `HOLDER`, but the Validator holds no claim set that satisfies the schema. The Validator obtains the claims out of band, then sends `offer-credential`. The Applicant stays in `VALIDATED`. |
| `CRED_OFFERED` | Both | Both | `ESTABLISHED`. Issue Credential V2 subprotocol in flight. Applicant verifies on-chain digest while in this state; acceptance transitions to `COMPLETED`. In the Onboarding Process variant, a renewal also re-enters the flow from here, as from `COMPLETED`, while the `op_state` of the `Participant` entry is `PENDING`: both parties abandon the run in flight. |
| `COMPLETED` | Both | Both | `ESTABLISHED`. Credential delivered, verified, and accepted (Issue Credential V2 Ack sent). Connection remains open for future updates. A renewal re-enters the flow from here: the Applicant resends `onboarding-request` with the same `participant_session_id` and moves to `OR_SENT`; the Validator moves to `AWAITING_OR` and accepts it as a new process. The same re-entry applies from `VALIDATED` for a role other than `HOLDER`. |
| `CRED_REVOKED` | Both | Both | `ESTABLISHED`. Validator sent `credential-state-change` with `state=REVOKED`. Applicant removed the linked VP, if any, and deleted the credential. Connection remains open. |
| `TERMINATED_BY_VALIDATOR` | Both | Both | `TERMINATED`. Validator explicitly terminated the flow (rejection, timeout, or policy decision). For an Onboarding Process, not final: when the `Participant` entry of the flow is validated on chain afterwards and is active, both parties move to `VALIDATED` (see [Reconnection](#reconnection)). |
| `TERMINATED_BY_APPLICANT` | Both | Both | `TERMINATED`. Applicant explicitly terminated the flow. For an Onboarding Process, not final: when the `Participant` entry of the flow is validated on chain afterwards and is active, both parties move to `VALIDATED` (see [Reconnection](#reconnection)); an entry the Applicant cancelled on chain cannot be validated. |
| `ERROR` | Both | Both | `TERMINATED`. Unrecoverable protocol error (subprotocol `abandoned`, VS-CONN-VS failure, unreachable peer). |
| `PARTICIPANT_REVOKED` | Both | Onboarding Process | `TERMINATED`. On-chain Participant revoked (notification via indexer); Validator closed the connection. |
| `PARTICIPANT_SLASHED` | Both | Onboarding Process | `TERMINATED`. On-chain Participant slashed; Validator closed the connection. |

#### Error Handling

All protocol errors are modelled with the adopted `problem-report` message (see [Problem Report (adopted)](#problem-report-adopted)). Errors that allow retry (e.g., `vt-flow.invalid-claims`) return the Validator to `AWAITING_OR` / `AWAITING_IR` and allow the Applicant to resend a corrected request. Fatal errors **MUST** transition both parties' Connection State to `TERMINATED`, and their Flow State to the state that the [Error Codes](#error-codes) table gives for the code: `TERMINATED_BY_VALIDATOR` or `TERMINATED_BY_APPLICANT` for an explicit termination, `ERROR` for every other fatal code. An explicit termination does not bind the chain: when the on-chain Onboarding Process of a `TERMINATED_BY_VALIDATOR` or `TERMINATED_BY_APPLICANT` flow is validated afterwards, both parties move to `VALIDATED` and the Applicant re-attaches the session (see [Reconnection](#reconnection)). `ERROR`, `PARTICIPANT_REVOKED`, and `PARTICIPANT_SLASHED` are final.

Errors during the Issue Credential V2 subprotocol use the subprotocol's own `problem-report` message. The vt-flow Flow State transitions to `ERROR` when the subprotocol exchange transitions to `abandoned`, with one exception: an Applicant that has sent its `request-credential` and has received no credential of the run repairs the issuance per step 8 of [Reconnection](#reconnection), and its Flow State stays `CRED_OFFERED`. A run that a party abandons by a rule of step 8 or by a renewal changes no Flow State.

### Flow Variants

#### Onboarding Process Flow

```text
Applicant                          VPR (Chain)                    Validator
    │                                  │                              │
    │ 1. StartParticipantOP            │                              │
    │ ────────────────────────────────>│                              │
    │ ← participant_id (op_state=PENDING) │                           │
    │                                  │                              │
    │ 2. DIDComm implicit invitation   │                              │
    │ ───────────────────────────────────────────────────────────────>│
    │                                  │                              │
    │ ─── vt-flow protocol begins ─────────────────────────────────── │
    │                                  │                              │
    │ 3. onboarding-request            │                              │
    │ ───────────────────────────────────────────────────────────────>│
    │    (Validator runs VS-CONN-VS check on receipt)                 │
    │                                  │                              │
    │   (optional) oob-link            │                              │
    │ <───────────────────────────────────────────────────────────────│
    │                                  │                              │
    │   validating                     │                              │
    │ <───────────────────────────────────────────────────────────────│
    │                                  │                              │
    │                                  │ 4. SetParticipantOPtoValidated │
    │                                  │<─────────────────────────────│
    │                                  │                              │
    │   Flow State: VALIDATED (terminal unless role is HOLDER)        │
    │                                  │                              │
    │ ────── steps 5-10: only when the validated role is HOLDER       │
    │                                  │                              │
    │                                  │ 5. Generate credential       │
    │                                  │                              │
    │ ┌────── Issue Credential V2 subprotocol (pthid = vt-flow thid) ─┐
    │ │ 6. offer-credential            │                              │ │
    │ │ <──────────────────────────────────────────────────────────── │ │
    │ │ 7. request-credential          │                              │ │
    │ │ ──────────────────────────────────────────────────────────────>│
    │ │                                  │                              │ │
    │ │                                  │ 8. CreateOrUpdate            │ │
    │ │                                  │    ParticipantSession        │ │
    │ │                                  │    MUST succeed BEFORE       │ │
    │ │                                  │    sending issue-credential  │ │
    │ │                                  │<─────────────────────────────│ │
    │ │                                  │                              │ │
    │ │ 9. issue-credential            │                              │ │
    │ │    (with ~please_ack)          │                              │ │
    │ │ <──────────────────────────────────────────────────────────── │ │
    │ │                                  │                              │ │
    │ │  Applicant MUST verify validator   │                              │ │
    │ │  authorization + recompute digest   │                              │ │
    │ │  against on-chain Digest entry      │                              │ │
    │ │                                  │                              │ │
    │ │ 10. ack                        │                              │ │
    │ │ ──────────────────────────────────────────────────────────────>│
    │ └───────────────────────────────────────────────────────────────┘
    │                                  │                              │
    │  Flow State: COMPLETED                                          │
    │  Connection remains OPEN for future credential-state-change     │
```

#### Direct Issuance Flow

```text
Applicant                          VPR (Chain)                    Validator
    │                                  │                              │
    │ 1. DIDComm implicit invitation   │                              │
    │ ───────────────────────────────────────────────────────────────>│
    │                                  │                              │
    │ ─── vt-flow protocol begins ─────────────────────────────────── │
    │                                  │                              │
    │ 2. issuance-request              │                              │
    │ ───────────────────────────────────────────────────────────────>│
    │    (Validator runs VS-CONN-VS check on receipt)                 │
    │                                  │                              │
    │   (optional) oob-link            │                              │
    │ <───────────────────────────────────────────────────────────────│
    │                                  │                              │
    │                                  │ 3. Generate credential       │
    │                                  │                              │
    │ ┌────── Issue Credential V2 subprotocol (pthid = vt-flow thid) ─┐
    │ │ 4. offer-credential            │                              │ │
    │ │ <──────────────────────────────────────────────────────────── │ │
    │ │ 5. request-credential          │                              │ │
    │ │ ──────────────────────────────────────────────────────────────>│
    │ │                                  │                              │ │
    │ │                                  │ 6. CreateOrUpdate            │ │
    │ │                                  │    ParticipantSession        │ │
    │ │                                  │    MUST succeed BEFORE       │ │
    │ │                                  │    sending issue-credential  │ │
    │ │                                  │<─────────────────────────────│ │
    │ │                                  │                              │ │
    │ │ 7. issue-credential            │                              │ │
    │ │ <──────────────────────────────────────────────────────────── │ │
    │ │ 8. ack                         │                              │ │
    │ │ ──────────────────────────────────────────────────────────────>│
    │ └───────────────────────────────────────────────────────────────┘
    │                                  │                              │
    │  Flow State: COMPLETED                                          │
```

Both variants converge on the Issue Credential V2 subprotocol when issuance occurs. The subprotocol runs on its own `thid` but every message carries `~thread.pthid` pointing to the vt-flow session's `thid`. Both agents use `pthid` to correlate subprotocol messages with the outer vt-flow state machine.

**Normative precondition for credential delivery:** The `issue-credential` subprotocol message **MUST NOT** be sent until the Validator's `CreateOrUpdateParticipantSession` transaction has succeeded on-chain. The preceding subprotocol messages (`offer-credential`, `request-credential`) MAY happen before the on-chain session is created — only the credential delivery itself is blocked on it.

## Messages

All vt-flow messages use DIDComm v1 envelope format with `@type`, `@id`, and `~thread` decorators. Message fields are top-level alongside these decorators (not nested in a `body` object). See [DIDComm Envelope Compatibility](#didcomm-envelope-compatibility) for the v2 mapping.

### onboarding-request

Sent by the Applicant to initiate an Onboarding Process flow. **MUST** be the first vt-flow message sent in this variant. The message's `@id` becomes the vt-flow session's `thid`.

```json
{
  "@type": "https://didcomm.org/vt-flow/1.0/onboarding-request",
  "@id": "<uuid>",
  "~thread": {
    "thid": "<same as @id>"
  },
  "participant_id": "<applicant Participant id, from StartParticipantOP>",
  "participant_session_id": "<applicant-generated uuid for the ParticipantSession>",
  "claims": {},
  "proofs~attach": [
    {
      "@id": "<attachment identifier>",
      "mime-type": "application/json",
      "format": "aries/ld-proof-vp@v1.0",
      "data": { "base64": "<bytes for base64>" }
    }
  ]
}
```

**Field descriptions:**

| Field | Type | Required | Description |
|---|---|---|---|
| `participant_id` | string | REQUIRED | The Applicant's on-chain `Participant.id` created via `StartParticipantOP`. The Validator validates this on-chain before transitioning to `VALIDATING`. |
| `participant_session_id` | string (UUIDv4) | REQUIRED | UUIDv4 generated by the Applicant for the eventual on-chain `ParticipantSession`. Used by the Validator to re-attach an existing flow on reconnection. |
| `claims` | object | OPTIONAL | Credential claims the Applicant proposes. Validator MAY override. |
| `proofs~attach` | array | OPTIONAL | Supporting proofs as DIDComm attachments ([RFC 0017][rfc0017]). See [`proofs~attach` Format Registry](#proofsattach-format-registry). |

Upon receipt, the Validator **MUST** either accept and transition Flow State to `VALIDATING`, or reject with `problem-report` using a code from the [Error Codes](#error-codes) registry.

### issuance-request

Sent by the Applicant to initiate a Direct Issuance flow. Same shape as `onboarding-request` but carries `schema_id` instead of `participant_id`.

```json
{
  "@type": "https://didcomm.org/vt-flow/1.0/issuance-request",
  "@id": "<uuid>",
  "~thread": { "thid": "<same as @id>" },
  "schema_id": "<VPR credential schema id>",
  "participant_session_id": "<applicant-generated uuid>",
  "claims": {},
  "proofs~attach": []
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `schema_id` | string | REQUIRED | The VPR Credential Schema ID of the desired credential. |
| *others* | | | As in `onboarding-request`. |

### oob-link

Sent by the Validator when additional information outside of DIDComm is required.

```json
{
  "@type": "https://didcomm.org/vt-flow/1.0/oob-link",
  "@id": "<uuid>",
  "~thread": { "thid": "<vt-flow thid>" },
  "url": "https://example.com/verify/abc123",
  "description": "Please upload a proof of residence (PDF or image).",
  "expires_time": "2026-04-26T12:00:00Z"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `url` | string | REQUIRED | Absolute HTTPS URL where the Applicant completes the OOB step. **MUST** be unique to this session (e.g. a per-session path). |
| `description` | string | REQUIRED | Human-readable explanation. Follows DIDComm l10n conventions ([RFC 0043][rfc0043]). |
| `expires_time` | string (ISO 8601) | OPTIONAL | Deadline after which the URL becomes invalid. |

`oob-link` moves the Flow State to `OOB_PENDING`. It **MAY** be sent multiple times during a session: from `VALIDATING`, to request corrections or additions after a first out-of-band step; from `OOB_PENDING`, to replace the outstanding link and its description without a state change. A revalidation after `COMPLETED` starts with a renewal, which re-enters the flow (see [States](#states)).

### validating

Sent by the Validator when it accepts an `onboarding-request` or an `issuance-request`, and when the Applicant has completed the out-of-band step of an `oob-link`. The Validator **MUST** send it in both cases. `comment` carries the Validator's text.

```json
{
  "@type": "https://didcomm.org/vt-flow/1.0/validating",
  "@id": "<uuid>",
  "~thread": { "thid": "<vt-flow thid>" },
  "comment": "Validating applicant documentation."
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `comment` | string | OPTIONAL | Human-readable status. |

`validating` moves the Flow State to `VALIDATING`.

### credential-state-change

Sent by the Validator to notify the Applicant of a post-issuance change to the credential's status. The connection remains open after `COMPLETED` specifically to carry these updates.

```json
{
  "@type": "https://didcomm.org/vt-flow/1.0/credential-state-change",
  "@id": "<uuid>",
  "~thread": { "thid": "<vt-flow thid>" },
  "subprotocol_thid": "<Issue Credential V2 thread id of the credential being updated>",
  "state": "REVOKED",
  "reason": "Participant revoked on-chain."
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `subprotocol_thid` | string | REQUIRED | The `thid` of the Issue Credential V2 subprotocol exchange that issued the affected credential. |
| `state` | string | REQUIRED | Credential status. Open enum; v1.0 defines one normative value. |
| `reason` | string | OPTIONAL | Human-readable explanation. |

**State values (v1.0):**

| Value | Applicant response |
|---|---|
| `REVOKED` | Applicant **MUST** remove the corresponding `LinkedVerifiablePresentation` from its DID Document, when the credential was presented as one, and delete the credential from its credential store. Flow State transitions to `CRED_REVOKED`. The DIDComm connection remains open. |

**Forward compatibility:** Receivers **MUST** accept messages with unknown `state` values without error and **MAY** ignore them. This allows future versions to extend the enum (e.g., `REACTIVATED`, `SUSPENDED`, `UNSUSPENDED`, `RENEWED`) without breaking v1.0 parsers.

### problem-report (adopted)

Adopted from [RFC 0035 Report Problem][rfc0035]. Used for all protocol errors. The `description.code` field **MUST** be one of the codes listed in the [Error Codes](#error-codes) registry. Conforms to RFC 0035 on-the-wire format:

```json
{
  "@type": "https://didcomm.org/report-problem/1.0/problem-report",
  "@id": "<uuid>",
  "~thread": { "thid": "<vt-flow thid>" },
  "description": {
    "code": "vt-flow.invalid-claims",
    "en": "Submitted claims do not satisfy the schema."
  },
  "who_retries": "you",
  "impact": "thread"
}
```

Values for `who_retries`, `impact`, and `where` follow RFC 0035 conventions (lowercase). Errors in the Issue Credential V2 subprotocol use the subprotocol's own problem-report message type (`https://didcomm.org/issue-credential/2.0/problem-report`), **not** this adopted message. The `pthid` on that subprotocol problem-report links it to the vt-flow session.

## Subprotocols

`vt-flow` invokes [Issue Credential V2 (RFC 0453)][rfc0453] on a **new thread** whose messages **MUST** carry `~thread.pthid` equal to the parent vt-flow session's `thid`.

**Initiation:** The Validator initiates the subprotocol by sending `offer-credential`. In an Onboarding Process, the subprotocol runs only when the validated `Participant` role is `HOLDER`, and MAY start at any time after Flow State `VALIDATED` once the Validator holds a claim set that satisfies the `json_schema` of the schema (see [Issuance After Validation](../vs-agent/spec.md#vsa-vti-flow-op-issue-issuance-after-validation)); in Direct Issuance, it MAY start after accepting the request. The only hard constraint is: **the `issue-credential` message MUST NOT be sent until `CreateOrUpdateParticipantSession` has succeeded on-chain.**

**Credential format:** the Issue Credential V2 subprotocol carries any attachment format that [RFC 0453][rfc0453] admits; this protocol selects none. A profile of this protocol selects the formats that its agents issue and accept, and what an Applicant does with an accepted credential. For the VS Agent, see [Credential Format over DIDComm](../vs-agent/spec.md#vsa-vti-flow-fmt-credential-format-over-didcomm).

**Verification before Ack:** The Applicant **MUST NOT** send the Issue Credential V2 `ack` until it has verified the received credential. Before sending the Ack, the Applicant **MUST**:
1. Query the VPR to confirm the Validator has an active `ISSUER` Participant for the schema.
2. Confirm that the `ParticipantSession` identified by `participant_session_id` exists on-chain and references the Validator's `ISSUER` Participant ([VPR MOD-PP-QRY-5][vpr-qry-5]).
3. Recompute the credential's `digestJCS` as specified in [W3C VTCs: Determining Credential Issuance Time][vt-spec-digest] and locate the corresponding `Digest` entry with [VPR Get Digest][vpr-di-qry-1]. The entry MUST exist: `CreateOrUpdateParticipantSession` anchors the digest in the VPR `Digest` store ([MOD-DI-MSG-1][vpr-di-msg-1]), and its `created` timestamp is the credential's effective issuance time.

If verification succeeds, the Applicant sends the Ack. If verification fails, the Applicant sends a subprotocol problem-report instead and the subprotocol transitions to `abandoned`; the vt-flow session transitions to `ERROR`.

### Superprotocol/Subprotocol Event Correlation

The vt-flow session correlates with its Issue Credential V2 subprotocol through `~thread.pthid` on every subprotocol message. Implementations observe subprotocol state transitions and map them to vt-flow Flow State transitions:

| Subprotocol state | Applicant vt-flow transition | Validator vt-flow transition |
|---|---|---|
| `offer-sent` | — | `CRED_OFFERED` |
| `offer-received` | `CRED_OFFERED` | — |
| `request-sent` / `request-received` | (no transition) | (no transition) |
| `credential-issued` | — | (no transition) |
| `credential-received` | *(perform on-chain digest verification, then either Ack or problem-report)* | — |
| `done` | `COMPLETED` | `COMPLETED` |
| `abandoned` | `ERROR` (Connection → `TERMINATED`), except for an Applicant that has sent its `request-credential` and has received no credential of the run, and for a run that the party abandons by a rule of step 8 or by a renewal: no transition, see [Reconnection](#reconnection) step 8 | `ERROR` (Connection → `TERMINATED`), except for a run that the party abandons by a rule of [Reconnection](#reconnection) step 8 or by a renewal: no transition |

Receiving `credential-received` on the Applicant side is the hook point for on-chain digest verification.

## Reconnection

If the Applicant reconnects after a connection closes:

1. The Applicant **MUST** establish a new DIDComm connection (via implicit invitation to the Validator's DID).
2. The Applicant **MUST** resend an `onboarding-request` or `issuance-request` matching the original, carrying the **same** `thid`, the **same** `participant_session_id` and (for Onboarding Process) `participant_id` or (for Direct Issuance) `schema_id`. In the Onboarding Process variant, the Validator **MUST** take a request with another `thid` for a `CRED_OFFERED` flow as a renewal only while the `op_state` of the `Participant` entry is `PENDING` (see [States](#states)); for any other `op_state` it **MUST** take the request as a reconnection, and **MUST NOT** abandon the issuance run on that ground.
3. The Validator **MUST** recognize the request as belonging to an existing session by matching on `participant_session_id` (plus `participant_id` or `schema_id` for defence-in-depth) and re-attach the existing flow to the new connection.
4. The reattached flow's Flow State resumes from whatever stage it was in when the connection dropped.

If the Validator cannot find a matching session, a new session is created normally.

The same re-attach serves a flow that a termination closed and that the chain re-opened. Steps 5 to 7 apply to the Onboarding Process variant only; a Credential Direct Issuance has no on-chain validation.

5. When the `SetParticipantOPtoValidated` of the `Participant` entry of a `TERMINATED_BY_VALIDATOR` or `TERMINATED_BY_APPLICANT` flow lands afterwards and the entry is active, both parties **MUST** move the flow to `VALIDATED` (see [States](#states)). The Applicant **MUST** then reconnect per steps 1 and 2 when the role of the entry is `HOLDER`; for any other role `VALIDATED` is terminal and no reconnection follows. `ERROR`, `PARTICIPANT_REVOKED`, and `PARTICIPANT_SLASHED` are not re-opened.
6. The Validator **MUST** re-attach a request that names a `VALIDATED` flow and resume at `offer-credential` (step 6 of the [Onboarding Process Flow](#onboarding-process-flow)). It **MUST NOT** run the validation again, **MUST NOT** send `validating`, and **MUST NOT** answer `vt-flow.invalid-participant-session-id` on the ground that the flow was terminated. The `problem-report` that closed the flow is superseded by the chain event, and the reconnection is not a retry of the request it refused.
7. A `participant_session_id` is not a secret. The Validator **MUST** re-attach a flow only to a connection from the same peer DID as the connection it replaces, and **MUST** refuse any other request that names it with `vt-flow.invalid-participant-session-id`.
8. A repair of the issuance run of a `CRED_OFFERED` flow follows these rules. They apply to both variants. A repair is not a renewal: it changes no on-chain state and has no on-chain cost. No rule of this step makes a party pay a second time for a credential.
   - An Applicant that has sent its `request-credential` and has received no credential of the run, because no answer arrived or because a problem report answered the request, **MUST** resend the request of step 2 on an established connection, with the same `thid`.
   - The Validator **MUST** re-attach the request per step 3. It **MUST NOT** submit `CreateOrUpdateParticipantSession` a second time for a run whose anchoring succeeded or is pending.
   - The Validator **MUST** then resume the run by the row of this table that applies. The connection of the run is the connection that carried its messages.

   | Connection of the run | `request-credential` received | Anchoring of the run | The Validator |
   | --- | --- | --- | --- |
   | Any | — | A transaction was sent, and it is pending or it failed | **MUST** send nothing. |
   | The connection of the flow | No | No transaction was sent | **MUST** abandon the run and send a new `offer-credential`. |
   | The connection of the flow | Yes | No transaction was sent | **MUST** start the anchoring. |
   | The connection of the flow | Yes | Succeeded | **MUST** send the stored `issue-credential` again. |
   | An earlier connection | Any | No transaction was sent | **MUST** abandon the run and send a new `offer-credential`. |
   | An earlier connection | Any | Succeeded | **MUST** abandon the run, send a new `offer-credential` on the connection of the flow, and issue in the new run the credential that it anchored. It **MUST NOT** anchor a second time. |

   - An Applicant that receives a new `offer-credential` for the flow **MUST** continue with it and abandon the earlier run.

## State Machine Diagrams

Diagrams show the **Flow State** dimension only. Connection State transitions (`NOT_CONNECTED → ESTABLISHED → TERMINATED`) are implicit and accompany the Flow State changes shown.

### Applicant — Onboarding Process Flow

```mermaid
stateDiagram-v2
    direction TB
    [*] --> AWAITING_OP: submit StartParticipantOP
    AWAITING_OP --> OR_SENT: send onboarding-request
    COMPLETED --> OR_SENT: send onboarding-request (renewal)
    VALIDATED --> OR_SENT: send onboarding-request (renewal)
    CRED_OFFERED --> OR_SENT: send onboarding-request (renewal, entry PENDING)
    OR_SENT --> VALIDATING: validating received
    OR_SENT --> OOB_PENDING: oob-link received
    VALIDATING --> OOB_PENDING: oob-link received
    OOB_PENDING --> VALIDATING: validating received
    VALIDATING --> VALIDATED: SetParticipantOPtoValidated on-chain
    OOB_PENDING --> VALIDATED: SetParticipantOPtoValidated on-chain
    OR_SENT --> VALIDATED: SetParticipantOPtoValidated on-chain
    TERMINATED_BY_VALIDATOR --> VALIDATED: SetParticipantOPtoValidated on-chain (termination overridden)
    TERMINATED_BY_APPLICANT --> VALIDATED: SetParticipantOPtoValidated on-chain (termination overridden)
    VALIDATED --> CRED_OFFERED: offer-credential received
    CRED_OFFERED --> COMPLETED: Ack sent after verification

    VALIDATED --> [*]: validation-only terminal
    COMPLETED --> CRED_REVOKED: credential-state-change REVOKED

    OR_SENT --> ERROR: problem-report
    VALIDATING --> ERROR: problem-report
    OOB_PENDING --> ERROR: problem-report
    CRED_OFFERED --> ERROR: subprotocol abandoned (not when no credential answered the request, Reconnection step 8)
    OR_SENT --> TERMINATED_BY_VALIDATOR: validator terminates
    VALIDATING --> TERMINATED_BY_VALIDATOR: validator terminates
    OOB_PENDING --> TERMINATED_BY_VALIDATOR: validator terminates
    VALIDATING --> PARTICIPANT_REVOKED: on-chain revocation
    VALIDATING --> PARTICIPANT_SLASHED: on-chain slash
    OOB_PENDING --> PARTICIPANT_REVOKED: on-chain revocation
    OOB_PENDING --> PARTICIPANT_SLASHED: on-chain slash
    OR_SENT --> TERMINATED_BY_APPLICANT: applicant terminates
    VALIDATING --> TERMINATED_BY_APPLICANT: applicant terminates
    OOB_PENDING --> TERMINATED_BY_APPLICANT: applicant terminates
    COMPLETED --> TERMINATED_BY_APPLICANT: applicant terminates
    ERROR --> [*]
    TERMINATED_BY_VALIDATOR --> [*]
    TERMINATED_BY_APPLICANT --> [*]
    PARTICIPANT_REVOKED --> [*]
    PARTICIPANT_SLASHED --> [*]
```

### Applicant — Direct Issuance Flow

```mermaid
stateDiagram-v2
    direction TB
    [*] --> IR_SENT: send issuance-request
    IR_SENT --> VALIDATING: validating received
    IR_SENT --> OOB_PENDING: oob-link received
    VALIDATING --> OOB_PENDING: oob-link received
    OOB_PENDING --> VALIDATING: validating received
    IR_SENT --> CRED_OFFERED: offer-credential received
    VALIDATING --> CRED_OFFERED: offer-credential received
    CRED_OFFERED --> COMPLETED: Ack sent after verification

    COMPLETED --> CRED_REVOKED: credential-state-change REVOKED

    IR_SENT --> ERROR: problem-report
    VALIDATING --> ERROR: problem-report
    OOB_PENDING --> ERROR: problem-report
    CRED_OFFERED --> ERROR: subprotocol abandoned (not when no credential answered the request, Reconnection step 8)
    IR_SENT --> TERMINATED_BY_VALIDATOR: validator terminates
    VALIDATING --> TERMINATED_BY_VALIDATOR: validator terminates
    OOB_PENDING --> TERMINATED_BY_VALIDATOR: validator terminates
    IR_SENT --> TERMINATED_BY_APPLICANT: applicant terminates
    VALIDATING --> TERMINATED_BY_APPLICANT: applicant terminates
    OOB_PENDING --> TERMINATED_BY_APPLICANT: applicant terminates
    COMPLETED --> TERMINATED_BY_APPLICANT: applicant terminates
    ERROR --> [*]
    TERMINATED_BY_VALIDATOR --> [*]
    TERMINATED_BY_APPLICANT --> [*]
```

### Validator — Unified State Machine

```mermaid
stateDiagram-v2
    direction TB
    [*] --> AWAITING_OR: OR request expected
    [*] --> AWAITING_IR: IR request expected
    AWAITING_OR --> VALIDATING: accept onboarding-request, send validating
    AWAITING_IR --> VALIDATING: accept issuance-request, send validating
    VALIDATING --> OOB_PENDING: send oob-link
    OOB_PENDING --> VALIDATING: send validating
    VALIDATING --> VALIDATED: validation complete
    TERMINATED_BY_VALIDATOR --> VALIDATED: SetParticipantOPtoValidated on-chain (termination overridden)
    TERMINATED_BY_APPLICANT --> VALIDATED: SetParticipantOPtoValidated on-chain (termination overridden)
    VALIDATING --> CRED_OFFERED: offer-credential sent (Direct Issuance)
    VALIDATED --> CRED_OFFERED: offer-credential sent
    VALIDATED --> VALIDATED_PENDING_CLAIMS: claims missing or invalid
    VALIDATED_PENDING_CLAIMS --> CRED_OFFERED: offer-credential sent
    CRED_OFFERED --> COMPLETED: Ack received
    COMPLETED --> AWAITING_OR: onboarding-request received (renewal)
    VALIDATED --> AWAITING_OR: onboarding-request received (renewal)
    CRED_OFFERED --> AWAITING_OR: onboarding-request received (renewal, entry PENDING)

    VALIDATED --> [*]: validation-only terminal
    COMPLETED --> CRED_REVOKED: send credential-state-change

    AWAITING_OR --> ERROR: problem-report
    AWAITING_IR --> ERROR: problem-report
    VALIDATING --> ERROR: problem-report
    OOB_PENDING --> ERROR: problem-report
    CRED_OFFERED --> ERROR: subprotocol abandoned
    VALIDATING --> PARTICIPANT_REVOKED: on-chain revocation
    VALIDATING --> PARTICIPANT_SLASHED: on-chain slash
    OOB_PENDING --> PARTICIPANT_REVOKED: on-chain revocation
    OOB_PENDING --> PARTICIPANT_SLASHED: on-chain slash
    AWAITING_OR --> TERMINATED_BY_VALIDATOR: reject
    AWAITING_IR --> TERMINATED_BY_VALIDATOR: reject
    VALIDATING --> TERMINATED_BY_VALIDATOR: reject
    OOB_PENDING --> TERMINATED_BY_VALIDATOR: reject
    COMPLETED --> TERMINATED_BY_VALIDATOR: close session
    ERROR --> [*]
    TERMINATED_BY_VALIDATOR --> [*]
    AWAITING_OR --> TERMINATED_BY_APPLICANT: applicant terminates
    AWAITING_IR --> TERMINATED_BY_APPLICANT: applicant terminates
    VALIDATING --> TERMINATED_BY_APPLICANT: applicant terminates
    OOB_PENDING --> TERMINATED_BY_APPLICANT: applicant terminates
    COMPLETED --> TERMINATED_BY_APPLICANT: applicant terminates
    TERMINATED_BY_APPLICANT --> [*]
    PARTICIPANT_REVOKED --> [*]
    PARTICIPANT_SLASHED --> [*]
```

### Post-Issuance Transitions from `COMPLETED`

While in the `COMPLETED` Flow State, the DIDComm connection remains open. A fresh `offer-credential` received from the Validator starts a **new Issue Credential V2 subprotocol run** with a new subprotocol `thid` but the same `pthid` equal to the vt-flow session's `thid`.

```mermaid
stateDiagram-v2
    direction LR
    COMPLETED --> CRED_OFFERED: new offer-credential starts<br/>new subprotocol run
    COMPLETED --> CRED_REVOKED: credential-state-change REVOKED
```

## Reference

### Message Type URIs

All vt-flow message types use the base URI `https://didcomm.org/vt-flow/1.0/`.

| Message | Type URI |
|---|---|
| onboarding-request | `https://didcomm.org/vt-flow/1.0/onboarding-request` |
| issuance-request | `https://didcomm.org/vt-flow/1.0/issuance-request` |
| oob-link | `https://didcomm.org/vt-flow/1.0/oob-link` |
| validating | `https://didcomm.org/vt-flow/1.0/validating` |
| credential-state-change | `https://didcomm.org/vt-flow/1.0/credential-state-change` |
| problem-report (adopted) | `https://didcomm.org/report-problem/1.0/problem-report` |

Issue Credential V2 subprotocol messages use their canonical URIs (`https://didcomm.org/issue-credential/2.0/<name>`).

### Error Codes

Error codes are carried in the adopted `problem-report`'s `description.code` field. The field `impact` drives state-machine response as defined by [RFC 0035][rfc0035]. The **Flow State** column gives the state that the receiving party moves to; "unchanged" means the party stays in its state and, when `who_retries` is `you`, resends a corrected request.

| Code | Sender | Meaning | `who_retries` | `impact` | Flow State |
|---|---|---|---|---|---|
| `vt-flow.or-required` | Validator | Expected `onboarding-request` but received a different vt-flow message. | `you` | `thread` | unchanged |
| `vt-flow.ir-required` | Validator | Expected `issuance-request` but received a different vt-flow message. | `you` | `thread` | unchanged |
| `vt-flow.unsupported-message` | Either | Received a message type not supported in the current state. Note: if this is the first message on the connection, senders **SHOULD** prefer `vt-flow.or-required` / `vt-flow.ir-required` over the generic code. | `none` | `connection` | `ERROR` |
| `vt-flow.invalid-participant-id` | Validator | `participant_id` does not exist, does not reference the Validator's Participant, or is in the wrong `op_state`. | `you` | `thread` | unchanged |
| `vt-flow.invalid-schema-id` | Validator | `schema_id` does not exist or is not supported by the Validator. | `you` | `thread` | unchanged |
| `vt-flow.invalid-claims` | Validator | Submitted `claims` do not satisfy the schema. | `you` | `thread` | unchanged |
| `vt-flow.invalid-participant-session-id` | Validator | `participant_session_id` is malformed, collides with the session of another `participant_id` or another peer, or names a flow that cannot be re-attached (`ERROR`, `PARTICIPANT_REVOKED`, `PARTICIPANT_SLASHED`). A terminated flow that the chain re-opened re-attaches instead (see [Reconnection](#reconnection)). | `you` | `thread` | unchanged |
| `vt-flow.not-a-verifiable-service` | Either | Peer's DID does not satisfy [[VS-CONN-VS]][vt-spec-conn-vs]. | `none` | `connection` | `ERROR` |
| `vt-flow.validation-failed` | Validator | Off-chain validation of submitted documentation failed. | `you` (OPTIONAL) | `thread` | unchanged when `who_retries` is `you`; `ERROR` otherwise |
| `vt-flow.validation-refused` | Validator | The Validator refused the request after its off-chain validation; the flow is terminated. Superseded when the `Participant` entry is validated on chain afterwards (see [Reconnection](#reconnection)). | `none` | `connection` | `TERMINATED_BY_VALIDATOR` |
| `vt-flow.oob-expired` | Validator | OOB link expired before Applicant completed the step, and the Validator ended the flow rather than sending a new link. Superseded when the `Participant` entry is validated on chain afterwards (see [Reconnection](#reconnection)). | `none` | `connection` | `TERMINATED_BY_VALIDATOR` |
| `vt-flow.session-terminated` | Either | Party explicitly terminated the session. For an Onboarding Process, superseded when the `Participant` entry is validated on chain afterwards (see [Reconnection](#reconnection)). | `none` | `connection` | `TERMINATED_BY_VALIDATOR` when the Validator sends it; `TERMINATED_BY_APPLICANT` when the Applicant sends it |
| `vt-flow.participant-revoked` | Either | The on-chain `Participant` entry of the session was revoked (`RevokeParticipant`); the sender ended the flow on the indexer notification. | `none` | `connection` | `PARTICIPANT_REVOKED` |
| `vt-flow.participant-slashed` | Either | The trust deposit of the on-chain `Participant` entry of the session was slashed (`SlashParticipantTrustDeposit`); the sender ended the flow on the indexer notification. | `none` | `connection` | `PARTICIPANT_SLASHED` |
| `vt-flow.internal-error` | Either | Unspecified error. | varies | `thread` | `ERROR` when fatal; unchanged otherwise |

Errors during the Issue Credential V2 subprotocol use that protocol's own problem-report with codes like `issuance-abandoned` per [RFC 0453][rfc0453].

### Thread Correlation (`thid` / `pthid`)

Every vt-flow message **MUST** be associated with two logical identifiers:

- `thid` — the vt-flow session's thread id (equals the message id of the initial `onboarding-request` or `issuance-request`).
- `pthid` — optional parent thread id. Set only if vt-flow itself was nested inside a larger parent protocol.

Every message inside the Issue Credential V2 subprotocol **MUST** carry:

- Its own `thid` (the subprotocol's thread id).
- `pthid` set to the parent vt-flow session's `thid`.

The wire encoding of these identifiers depends on the DIDComm envelope version; see [DIDComm Envelope Compatibility](#didcomm-envelope-compatibility) for the concrete shapes.

### DIDComm Envelope Compatibility

`vt-flow` 1.0 is **envelope-agnostic**. The same protocol definition is carried unchanged by either:

- **DIDComm v1** ([Aries RFC 0005][rfc0005], Aries-style envelope), using `@type` / `@id` / `~thread` decorators, or
- **DIDComm v2** ([DIF DIDComm Messaging][didcomm-v2]), using top-level `type` / `id` / `thid` / `pthid` and a `body` envelope.

Message type URIs, field names, state machine, error semantics, and subprotocol composition rules are identical across envelopes. Only the **outer wrapper** (decorator naming, field placement, attachment structure) differs.

#### Mapping

| Logical element | DIDComm v1 (Aries) encoding | DIDComm v2 encoding |
|---|---|---|
| Message type URI | `"@type": "https://didcomm.org/vt-flow/1.0/..."` | `"type": "https://didcomm.org/vt-flow/1.0/..."` |
| Message id | `"@id": "<uuid>"` | `"id": "<uuid>"` |
| Thread id | `"~thread": { "thid": "<uuid>" }` | top-level `"thid": "<uuid>"` |
| Parent thread id | `"~thread": { "pthid": "<uuid>" }` | top-level `"pthid": "<uuid>"` |
| Message body fields | Top-level alongside decorators | Nested in `body` object |
| Attachments | `<field>~attach` suffix ([RFC 0017][rfc0017]) | top-level `attachments` array ([DIDComm v2 Attachments][didcomm-v2-attachments]) |

#### Example: same `onboarding-request` in both envelopes

**DIDComm v1 (Aries):**
```json
{
  "@type": "https://didcomm.org/vt-flow/1.0/onboarding-request",
  "@id": "8a3f7c2b-9e4d-4b1a-8f6c-2e5a7d3b9c1f",
  "~thread": {
    "thid": "8a3f7c2b-9e4d-4b1a-8f6c-2e5a7d3b9c1f"
  },
  "participant_id": "12345",
  "participant_session_id": "f7e9c8a2-4b6d-4e1f-9a3c-5d8b2e7f1a4c",
  "claims": { "...": "..." }
}
```

**DIDComm v2 (equivalent):**
```json
{
  "type": "https://didcomm.org/vt-flow/1.0/onboarding-request",
  "id": "8a3f7c2b-9e4d-4b1a-8f6c-2e5a7d3b9c1f",
  "thid": "8a3f7c2b-9e4d-4b1a-8f6c-2e5a7d3b9c1f",
  "body": {
    "participant_id": "12345",
    "participant_session_id": "f7e9c8a2-4b6d-4e1f-9a3c-5d8b2e7f1a4c",
    "claims": { "...": "..." }
  }
}
```

#### Canonical examples in this specification

All JSON message examples in [Messages](#messages) use the DIDComm v1 (Aries) encoding as the canonical representation. The transformation to v2 is mechanical and unambiguous per the table above.

#### Negotiation

The DIDComm envelope version is negotiated at the connection / transport layer, not at the vt-flow layer. Implementations **MUST NOT** branch protocol logic on envelope version; the same vt-flow state machine runs over either envelope.

### `proofs~attach` Format Registry

Default format identifier for `proofs~attach` entries:

| Format | Format Identifier | Link | Comment |
|---|---|---|---|
| W3C JSON-LD Verifiable Presentation | `aries/ld-proof-vp@v1.0` | [RFC 0593][rfc0593] | Default for vt-flow v1.0 |

Additional format identifiers **MAY** be negotiated by mutual agreement.

## Drawbacks

1. **Cross-layer coupling.** The protocol couples DIDComm message flow with Verana on-chain transactions. Correct timing is implementation work and cannot be fully specified at the protocol layer.
2. **Session persistence.** Because the connection is kept open after `COMPLETED` to receive `credential-state-change`, implementations must persist vt-flow state across restarts and reconnections.
3. **Atomicity.** Credential delivery and `CreateOrUpdateParticipantSession` are not atomic. A malicious or faulty Validator could create the session and anchor the digest but never deliver the credential, or vice-versa. Applicants **MUST** verify the on-chain `ParticipantSession` and the anchored `Digest` entry before accepting (see [Subprotocols](#subprotocols)).
4. **The chain and the session can disagree.** A `SetParticipantOPtoValidated` submitted by an operator of the Validator Corporation can land after either party terminated the session. [Reconnection](#reconnection) steps 5 to 7 resolve it in favour of the chain: a Validator that terminated a flow can still have to issue, and stands by its refusal only by revoking the entry on chain.

## Prior Art

- [Aries RFC 0003 Protocols][rfc0003] — superprotocol/subprotocol concepts.
- [Aries RFC 0005 DIDComm][rfc0005] — DIDComm v1 envelope.
- [DIF DIDComm Messaging v2.1][didcomm-v2] — DIDComm v2 envelope.
- [Aries RFC 0008 Message ID and Threading][rfc0008] — `thid` / `pthid` mechanics.
- [Aries RFC 0015 ACKs][rfc0015] — adopted Ack semantics.
- [Aries RFC 0017 Attachments][rfc0017] — `~attach` decorator format.
- [Aries RFC 0035 Report Problem][rfc0035] — adopted error message.
- [Aries RFC 0043 l10n][rfc0043] — localization convention.
- [Aries RFC 0183 Revocation Notification][rfc0183] — credential revocation precedent (not adopted).
- [Aries RFC 0453 Issue Credential V2][rfc0453] — credential delivery, used as subprotocol.
- [Aries RFC 0593 JSON-LD Credential Attachment Format][rfc0593] — default `proofs~attach` format.
- [VS Agent Specification](../vs-agent/spec.md) — source of flow semantics and agent behaviour.
- [VPR Specification v4][vpr-v4] — on-chain transaction definitions.
- [Verifiable Trust Specification v4][vt-spec] — VS-CONN-VS, VT-CRED-W3C-LINKED-VP, VT-ECOSYSTEM-DIDDOC.

---

[rfc0003]: https://github.com/hyperledger/aries-rfcs/blob/main/concepts/0003-protocols/README.md
[rfc0008]: https://github.com/hyperledger/aries-rfcs/blob/main/concepts/0008-message-id-and-threading/README.md
[rfc0015]: https://github.com/hyperledger/aries-rfcs/blob/main/features/0015-acks/README.md
[rfc0017]: https://github.com/hyperledger/aries-rfcs/blob/main/concepts/0017-attachments/README.md
[rfc0035]: https://github.com/hyperledger/aries-rfcs/blob/main/features/0035-report-problem/README.md
[rfc0005]: https://github.com/hyperledger/aries-rfcs/blob/main/concepts/0005-didcomm/README.md
[didcomm-v2]: https://identity.foundation/didcomm-messaging/spec/v2.1/
[didcomm-v2-attachments]: https://identity.foundation/didcomm-messaging/spec/v2.1/#attachments
[rfc0043]: https://github.com/hyperledger/aries-rfcs/blob/main/features/0043-l10n/README.md
[rfc0183]: https://github.com/hyperledger/aries-rfcs/blob/main/features/0183-revocation-notification/README.md
[rfc0453]: https://github.com/hyperledger/aries-rfcs/blob/main/features/0453-issue-credential-v2/README.md
[rfc0593]: https://github.com/hyperledger/aries-rfcs/blob/main/features/0593-json-ld-cred-attach/README.md
[vpr-v4]: https://verana-labs.github.io/verifiable-trust-vpr-spec/
[vpr-qry-5]: https://verana-labs.github.io/verifiable-trust-vpr-spec/versions/v4/#mod-pp-qry-5-get-participantsession
[vpr-di-msg-1]: https://verana-labs.github.io/verifiable-trust-vpr-spec/versions/v4/#mod-di-msg-1-store-digest
[vpr-di-qry-1]: https://verana-labs.github.io/verifiable-trust-vpr-spec/versions/v4/#mod-di-qry-1-get-digest
[vt-spec]: https://verana-labs.github.io/verifiable-trust-spec/
[vt-spec-digest]: https://verana-labs.github.io/verifiable-trust-spec/versions/v4/#w3c-vtcs-determining-credential-issuance-time
[vt-spec-conn-vs]: https://verana-labs.github.io/verifiable-trust-spec/#vs-conn-vs
