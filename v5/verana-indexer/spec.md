# Indexer v5 Specification

**Latest Draft:** spec v5-draft1

## Abstract

A Verifiable Public Registry (VPR) keeps current state only. It deletes the accreditations, digests and participation deposits that end, lists entities by key only, and records exchanges, epoch closings and identifier rotations as events, not as state. Verifiable Services, Verifiable User Agents and the parties of an ecosystem need more than that: lists by any field, the history of every entry, the identifiers an entry held before, the state of the registry at a past block, and a trust resolution that can be judged at the time a credential was issued.

The **Verana Indexer** follows the blocks, transactions and events of a Verana VPR from genesis and serves that view through a public REST and WebSocket API: every VPR entity with its derived fields, its deleted entries, its history and its counters; the exchange records, epochs and payouts that exist only as events; a Verifiable Trust resolver; and a TRQP endpoint.

This specification defines that API, the conventions shared by its methods, and the rules by which the indexer builds its state from the chain.

## About this Document

In order to fully understand the concepts developed in this document, you should have some basic knowledge of DID, DIDComm, AnonCreds, verifiable identifiers (VIDs), the Verifiable Trust model, the [ToIP stack](https://www.trustoverip.org/toip-model/), the [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/) and the [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/), in particular [verifiable service entries](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-service-entry), accreditations, participations and trust units. All terms used in this specification are defined in the [Terminology](#terminology) section.

This document is written against:

| Reference | Version |
| --- | --- |
| [verana-node](https://github.com/verana-labs/verana-node) | `main` at commit `7f38c1e` |
| [VPR specification v5](https://github.com/verana-labs/verifiable-trust-vpr-spec) | commit `ddf7ad5` |
| [Verifiable Trust specification v5](https://github.com/verana-labs/verifiable-trust-spec) | commit `147484c` |

The event names, attributes, message names, field names and JSON renderings named in this document are those of that node commit. Where the node and the VPR specification disagree, this document follows the node. Where an open point of the VPR specification affects a method, the method follows the node and carries a one-line note naming the open point.

A v5 network starts from a new genesis. The indexer builds its state from the genesis `app_state` and the blocks that follow; it reads no state from an earlier network.

## Conformance

As well as sections marked as non-normative, all authoring guidelines, diagrams, examples, and notes in this specification are non-normative. Everything else in this specification is normative.

The key words MAY, MUST, MUST NOT, OPTIONAL, RECOMMENDED, REQUIRED, SHOULD, and SHOULD NOT in this document are to be interpreted as described in [BCP 14](https://datatracker.ietf.org/doc/html/bcp14) [RFC2119](https://w3c.github.io/vc-data-model/#bib-rfc2119) [RFC8174](https://w3c.github.io/vc-data-model/#bib-rfc8174) when, and only when, they appear in all capitals, as shown here.

### Encodings

The values the indexer returns follow the JSON rendering of the node's REST API, so that a value read from the indexer and the same value read from the node are byte-identical. The rules below apply to every method: the indexer methods, the Verifiable Trust resolver payloads and the TRQP payloads. Only field-name casing differs between them ([Casing](#casing)).

Node events carry some values in other forms (bare seconds, coin strings, bare integers). The indexer MUST convert them to the forms below before it serves them.

#### Datetime

Every datetime MUST be an RFC 3339 string in UTC with the `Z` designator, with the precision the chain stores:

- Values of modules that store whole seconds (ac, co, cs, di, ec, td, vs with its budgets, xr) have whole seconds.
- Values the chain stores with the sub-second part of the block time or of a message keep it, rendered as the node's REST API renders it: 0, 3, 6 or 9 fractional digits, trailing zero groups dropped. These are x/gf `created`, `active_since`, `accepted` and `ngf_acceptance_deadline`; x/de `expiration` (as signed, or as rolled to block time + `period`) and a sponsorship's `created`; x/feegrant `expiration` and `period_reset`. Events carry them truncated to the second, so the indexer takes them from the block header time and the decoded message.
- Block times (the `time` of an item, the evaluated time) are the block header time, with its sub-second part.

Local times, offsets other than `Z` and date-only values MUST NOT appear in a response. A nullable datetime is JSON `null` when absent. Datetimes reach year 9999. The normative regular expression for responses is:

```regex
^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{3}|\.[0-9]{6}|\.[0-9]{9})?Z$
```

Datetime inputs (query parameters, request bodies) MUST use UTC with `Z` and MAY carry fractional seconds. Comparisons use full precision, as the node does (GF-CHECK-1 grace, delegate and sponsorship expiry). The JSON Schemas published alongside this document express the response form as a reusable definition.

#### Duration

Every duration MUST be encoded as the [protobuf JSON mapping of `google.protobuf.Duration`](https://protobuf.dev/programming-guides/json/) with whole seconds, for example `"86400s"`. Events carry durations as a bare number of seconds (`86400`); the indexer converts them. A duration the ledger stores as a non-nullable zero is `"0s"` (for example `presentation_validity_period` of a schema that declares none, or `min_interval` of an exchange-rate authorization). A nullable duration that is absent is `null`. The normative regular expression is:

```regex
^[0-9]+s$
```

Validity periods that the node stores as a number of days (`issuer_accreditation_validity_period` and the other `*_accreditation_validity_period` fields of a schema, the `*_max_days` parameters) are `uint32` numbers, not durations.

A `period` changes what `expiration` means. On a `DelegateAuthorization`, a `FeeGrant` or a `Sponsorship` with a `period`, `expiration` is the end of the last cycle the node started, and a past `expiration` starts a new cycle at the next use: such an entry is not expired ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 5). On a `VerifiableService` entry, `period` is the length of the operation-budget cycle of its VS account, and `budget.expiration` is the end of the current cycle; neither says whether the VS account can act, which [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) decides.

Note: open point, verifiable-trust-vpr-spec#204 items 7 and 12.

#### Integers

- `uint64` and `int64` values (ids, amounts, heights, fees, `rate`) are decimal strings with no sign and no leading zero, for example `"4861"`.
- `uint32` and `int32` values (`active_version`, `version`, `accepted_ngf_version`, `slash_count`, `rate_scale`, `max_deviation_bps`, validity periods in days) are JSON numbers.
- Counters the indexer computes (accreditation and participation counts, `issued`, `verified`, slash event counts) are JSON numbers.
- An on-chain id that the node stores as `0` for "none" keeps the node rendering `"0"` (`validator_accreditation_id` of a root entry, `sponsor_corporation_id` with no sponsor). An optional reference that the indexer derives is `null` when absent.

Integer inputs are decimal strings in path and query parameters, and decimal strings in JSON request bodies.

Note: open point, verifiable-trust-vpr-spec#204 items 10, 14 and 22.

#### Coins

An amount the node stores with its denomination is a [Coin](#coin) object `{ "denom": "uvna", "amount": "5000000" }` with a decimal-string `amount`, and a list of amounts is a JSON array of them. An amount the node stores as a bare integer in a known unit (accreditation fees and escrow, in the pricing unit of the schema) stays a decimal string, as on the node. Amounts are integers in base units. The conversions from event attributes are listed under [Coin](#coin).

#### Decimals

Decimals (`LegacyDec` on the node: trust units, fiat values, `tu_peg_value`, decay rates, discounts, `vua_reward_rate`, `percent`, gas prices) are strings with exactly 18 fractional digits, for example `"0.050000000000000000"`. They are never JSON numbers and never the 18-digit scaled integer form that the node uses in CLI output and amino signing. Fiat values are in minor units of the `main_fiat_currency` (cents for `USD`). Decimal inputs MAY carry 0 to 18 fractional digits; the indexer compares them numerically. The normative regular expression for responses is:

```regex
^[0-9]+\.[0-9]{18}$
```

x/group values (`weight`, `total_weight`, tally counts, `threshold`, `percentage`) keep the x/group REST rendering (`"1"`, `"0.5"`) and are not subject to this rule.

Note: open point, verifiable-trust-vpr-spec#204 items 20 and 21.

#### Bytes and digests

Byte values (`Digest.digest`, `credential_digest`, `presentation_digest`) are standard base64 with padding, as on the node: a `sha384` digest is 64 characters, a `sha512` digest 88. In a path or a query parameter the value MUST be percent-encoded (`+` as `%2B`, `/` as `%2F`, `=` as `%3D`). Values the node renders as Subresource Integrity strings stay SRI strings (`digest_sri` of a governance framework document, `onboarding_summary_digest`, for example `sha384-…`).

Transaction hashes are upper-case hexadecimal (64 characters). The indexer accepts them in either case.

Accounts are bech32 strings in lower case (`verana1…`, `veranavaloper1…`); an absent account is `""` on on-chain fields, as on the node. Account inputs are compared on their decoded bytes, so any valid bech32 spelling of an account matches it.

Identifiers (`vid`, DIDs) are compared as exact, case-sensitive strings, as the chain compares them ([Identifier History and Matching](#identifier-history-and-matching)).

#### Enums

Enum values are the names the node's REST API returns, verbatim: the bare names of unprefixed enums (`ISSUER`, `ECOSYSTEM`, `PENDING`, `VALIDATED`, `COIN`, `FIAT`) and the full proto names of prefixed ones (`ISSUER_ONBOARDING_MODE_OPEN`, `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, `MSG_TYPE_START_ONBOARDING`, `STATE_FILTER_ACTIVE`). Enum inputs MUST be these names; numeric codes are not accepted (HTTP 400). Enums that the indexer defines (`accreditation_state`, `end_reason`, `origin`, `entity_type`, `creation_path`, `match`) use upper-case names as well. The `trust_data` keywords `summary` and `full` and the Verifiable Trust channel names are lower case.

#### Casing

| Payloads | Field names | Example |
| --- | --- | --- |
| Indexer methods (`IDX-<MOD>-…`), their query parameters and their WebSocket messages | snake_case, as the node REST API | `validator_accreditation_id`, `accreditation_state` |
| Verifiable Trust resolver payloads and query parameters (`IDX-VT-…`) and the `trust_data` object | camelCase | `vsId`, `holderAccreditationId`, `evaluatedAtTime` |
| TRQP payloads (`IDX-TRQP-…`) | The upstream ToIP TRQP schemas, verbatim | `entity_id`, `authority_id`, `time_evaluated` |

The value encodings of this section apply to all three: a camelCase id is still a decimal string, a camelCase amount still a `Coin`. Path segments are kebab-case (`/v5/credential-schema/…`). JSON key order carries no meaning.

## Terminology

- **accreditation, `Accreditation` entry** — A [credential schema accreditation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:credential-schema-accreditation): an entry granting a verifiable service entry a role (`ECOSYSTEM`, `ISSUER_GRANTOR`, `ISSUER`, `VERIFIER_GRANTOR`, `VERIFIER`, `HOLDER`) under a credential schema, within a window. See [Accreditation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#accreditation).
- **accreditation state** — The lifecycle state the indexer derives for an `Accreditation` entry (`accreditation_state`), with the flags `active`, `recognized`, `excluded_above` and `renewal_pending`. See [Accreditation State](#accreditation-state).
- **active accreditation** — An [effective accreditation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:effective-accreditation) that has not reached its `effective_until` and whose participation and corporation are not [barred](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:barred). See [active accreditation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:active-accreditation).
- **anchoring** — A `credential_issuance` exchange record carrying the digest of a credential of a schema whose [`credential_anchoring`](https://verana-labs.github.io/verifiable-trust-spec/#vt-decl-anchor-credential-anchoring) is `CREDENTIAL_ANCHORING_DIGEST` or `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`. The earliest anchoring of a digest under an issuer's entry and schema dates the credential; later ones are duplicates. See [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings).
- **AnonCreds** — Anonymous Credentials, a privacy-preserving verifiable credential format supporting selective disclosure and unlinkability.
- **archive node** — A node that keeps the state of every past block, so that it can answer a query at any height. See [Chain-Proxied Fields](#chain-proxied-fields).
- **barred** — The state of a participation or a corporation whose trust deposit carries a slash debt or is excluded. See [barred](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:barred).
- **corporation** — An organization acting in the VPR through the `policy_address` of its `x/group` group, owner of verifiable service entries. See [corporation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:corporation).
- **council** — The governance authority of the VPR: a group whose members are corporations, acting through the [council account](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:council-account). See [council](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:council).
- **creation path** — How an `Accreditation` entry was created: by its root creation, by self-creation, or by an onboarding process (`creation_path`, see [Available Actions Semantics](#available-actions-semantics)).
- **decentralized identifier (DID, DIDs)** — A decentralized identifier, as specified in [DID-CORE](https://www.w3.org/TR/did-core/). A DID is a VID; the resolver and TRQP methods take DIDs.
- **delegate** — An account that a corporation authorizes, through a `DelegateAuthorization` entry, to sign delegable messages on its behalf. See [delegate](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:delegate).
- **DIDComm** — A peer-to-peer messaging protocol built on DIDs, as specified by the [DIDComm Messaging Specification](https://identity.foundation/didcomm-messaging/spec/).
- **digest** — A `Digest` entry: the digest of a credential stored under a verifiable service entry, with its `revoked` and `expires` times. See [Digest](https://verana-labs.github.io/verifiable-trust-vpr-spec/#digest).
- **ecosystem** — An `Ecosystem` entry, controlled by the corporation that owns its verifiable service entry, that publishes credential schemas and an ecosystem governance framework. See [ecosystem](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:ecosystem).
- **ecosystem bar** — An `EcosystemBar` entry listing the barred participations of a corporation in an ecosystem; it refuses that corporation's acts in the ecosystem and does not change any entry's state. See [EcosystemBar](https://verana-labs.github.io/verifiable-trust-vpr-spec/#ecosystembar).
- **epoch** — The fixed period at whose boundary the trust unit peg value moves, the distribution pool is paid out and the network gas price is converted; epochs are numbered from `0`. See [epoch](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:epoch).
- **evaluated time** — The time at which a derived value is judged: the block time of the response block, unless a method takes an explicit time. See [evaluated time](https://verana-labs.github.io/verifiable-trust-spec/#term:evaluated-time).
- **exchange record** — The record of a credential exchange, a `CredentialIssuance` (`credential_issuance` event) or a `CredentialPresentation` (`credential_presentation` event), emitted by the transaction that records it and not stored by the VPR. The indexer stores it. See [exchange record](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:exchange-record).
- **governance framework (NGF, EGF, CGF)** — The rules binding the parties of the network (NGF), of an ecosystem (EGF) or of a corporation (CGF), anchored as `GovernanceFrameworkVersion` and `GovernanceFrameworkDocument` entries. See [governance framework](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:governance-framework).
- **governance framework acceptance** — The recorded act by which a party accepts a version of a governance framework, required before it acts under it. See [governance framework acceptance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:governance-framework-acceptance).
- **indexer** — A service that follows the transactions and the events of a VPR and serves its current state, its history and its exchange records. This document specifies the Verana Indexer. See [indexer](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:indexer).
- **onboarding process** — The process by which an applicant obtains or renews an `Accreditation` entry from a validator. See [onboarding process](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:onboarding-process).
- **participation** — A verifiable service entry taking part in a credential schema in a role: the triple (`vs_id`, `schema_id`, `role`) that keys its `ParticipationTrustDeposit` and groups its `Accreditation` entries. A participation can exist with no entry (an issuer or verifier of an `OPEN` or `CREDENTIAL` schema). See [participation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:participation).
- **recognized** — Of an `Accreditation` entry, for trust resolution: within its window, and neither its participation nor its corporation excluded; a slash debt does not matter. See [recognized](https://verana-labs.github.io/verifiable-trust-spec/#term:recognized).
- **response block** — The block a response describes: the block of the `At-Block-Height` header, else the last block the indexer has processed. See [`At-Block-Height` header](#at-block-height-header).
- **sponsor, sponsorship** — A corporation that pays the fund movements, and optionally the network fees, of another corporation under a `Sponsorship` entry. See [sponsor](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:sponsor).
- **tombstone** — The last state of an entry that the chain deleted, kept by the indexer with the [DeletedMarker](#deletedmarker) fields set. See [Deleted and Expired Entries](#deleted-and-expired-entries).
- **transition window** — The period during which a former identifier remains acceptable after its rotation, or after an ecosystem moved to another verifiable service entry; it ends at the `transition_until` of the event that replaced it. See [transition window](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:transition-window).
- **trust deposit** — The trust unit balance of a corporation (`TrustDeposit`), and of each of its participations (`ParticipationTrustDeposit`). See [trust deposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:trust-deposit).
- **trust unit (TU), trust unit peg value** — The non-transferable accounting unit a trust deposit holds, minted at the current [trust unit peg value](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:trust-unit-peg-value) (`tu_peg_value`), a fiat index that declines every epoch. See [trust unit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:trust-unit).
- **verifiable identifier (VID, VIDs)** — A digital identifier bound to key material; a DID is a VID. The VPR registers VIDs without resolving them. See [verifiable identifier](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-identifier).
- **Verifiable Public Registry (VPR, VPRs)** — A decentralized registry used to publish and resolve trust-related resources (ecosystems, credential schemas, accreditations, etc.), as specified by the [Verifiable Public Registry specification](https://verana-labs.github.io/verifiable-trust-vpr-spec/).
- **Verifiable Service (VS, Verifiable Services)** — A service that identifies its operator, purpose and governance context through verifiable credentials, as defined in the [Verifiable Trust specification](https://verana-labs.github.io/verifiable-trust-spec/).
- **verifiable service entry** — A `VerifiableService` entry: the registration of a VID in the VPR, owned by one corporation for its whole life, referenced by `vs_id` from every `Corporation`, `Ecosystem` and `Accreditation` entry that binds that identifier. Its `vid` is the current identifier only; the indexer keeps the former ones. See [verifiable service entry](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-service-entry).
- **Verifiable Trust** — The open, decentralized trust layer specified at [verana-labs/verifiable-trust-spec](https://github.com/verana-labs/verifiable-trust-spec).
- **Verifiable User Agent (VUA, VUAs)** — A user agent that accesses verifiable services and enforces the trust rules of the Verifiable Trust specification, such as a wallet. See [verifiable user agent](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-user-agent).
- **VS account** — The account a verifiable service signs VPR messages with, recorded as `vs_account` on its verifiable service entry, together with the message types it may sign and its budget. See [VS account](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:vs-account).
- **VTJSC, Verifiable Trust JSON Schema Credential** — A W3C `JsonSchemaCredential` issued by an Ecosystem DID that references a `CredentialSchema` entry in a Verifiable Public Registry, binding that schema to the ecosystem in which it is defined. Specified in [VT-JSON-SCHEMA-CRED-W3C](https://verana-labs.github.io/verifiable-trust-spec/#vt-json-schema-cred-w3c-verifiable-trust-json-schema-credential).
- **W3C Verifiable Credentials Data Model (W3C VC Data Model)** — The W3C Recommendation defining a standard data model for verifiable credentials, as specified in [W3C Verifiable Credentials Data Model v2.0](https://www.w3.org/TR/vc-data-model/).

## API

### Method List

The table lists every method of this specification. The `Tier` column says when a method is required: `v5.0` methods are required for the first v5 release of an indexer; `later` methods are specified now and required in a later release. Every method is public: no method requires authentication.

| Module | Method Name | Relative API path | Type | Requirements | Tier | Authz |
| --- | --- | --- | --- | --- | --- | --- |
| Verifiable Service | Get Verifiable Service | `/v5/verifiable-service/get/{id}`, `/v5/verifiable-service/get?vid=` | Query | [`IDX-VS-QRY-1`](#idx-vs-qry-1-get-verifiable-service) | v5.0 | PUBLIC |
| Verifiable Service | List Verifiable Services | `/v5/verifiable-service/list` | Query | [`IDX-VS-QRY-2`](#idx-vs-qry-2-list-verifiable-services) | v5.0 | PUBLIC |
| Verifiable Service | Get Verifiable Service History | `/v5/verifiable-service/history/{id}` | Query | [`IDX-VS-QRY-3`](#idx-vs-qry-3-get-verifiable-service-history) | v5.0 | PUBLIC |
| Verifiable Service | Get Verifiable Service Params | `/v5/verifiable-service/params` | Query | [`IDX-VS-QRY-4`](#idx-vs-qry-4-get-verifiable-service-params) | v5.0 | PUBLIC |
| Verifiable Service | Get Identifier History | `/v5/verifiable-service/identifier-history` | Query | [`IDX-VS-QRY-5`](#idx-vs-qry-5-get-identifier-history) | v5.0 | PUBLIC |
| Corporation | Get Corporation | `/v5/corporation/get/{id}` | Query | [`IDX-CO-QRY-1`](#idx-co-qry-1-get-corporation) | v5.0 | PUBLIC |
| Corporation | List Corporations | `/v5/corporation/list` | Query | [`IDX-CO-QRY-2`](#idx-co-qry-2-list-corporations) | v5.0 | PUBLIC |
| Corporation | Get Corporation History | `/v5/corporation/history/{id}` | Query | [`IDX-CO-QRY-3`](#idx-co-qry-3-get-corporation-history) | v5.0 | PUBLIC |
| Ecosystem | Get Ecosystem | `/v5/ecosystem/get/{id}` | Query | [`IDX-ES-QRY-1`](#idx-es-qry-1-get-ecosystem) | v5.0 | PUBLIC |
| Ecosystem | List Ecosystems | `/v5/ecosystem/list` | Query | [`IDX-ES-QRY-2`](#idx-es-qry-2-list-ecosystems) | v5.0 | PUBLIC |
| Ecosystem | Get Ecosystem History | `/v5/ecosystem/history/{id}` | Query | [`IDX-ES-QRY-3`](#idx-es-qry-3-get-ecosystem-history) | v5.0 | PUBLIC |
| Governance Framework | Get Governance Framework Version | `/v5/governance-framework/get/{id}` | Query | [`IDX-GF-QRY-1`](#idx-gf-qry-1-get-governance-framework-version) | v5.0 | PUBLIC |
| Governance Framework | List Governance Framework Versions | `/v5/governance-framework/list` | Query | [`IDX-GF-QRY-2`](#idx-gf-qry-2-list-governance-framework-versions) | v5.0 | PUBLIC |
| Governance Framework | Get Ecosystem Acceptance | `/v5/governance-framework/acceptance` | Query | [`IDX-GF-QRY-3`](#idx-gf-qry-3-get-ecosystem-acceptance) | v5.0 | PUBLIC |
| Governance Framework | List Acceptances | `/v5/governance-framework/acceptances` | Query | [`IDX-GF-QRY-4`](#idx-gf-qry-4-list-acceptances) | v5.0 | PUBLIC |
| Governance Framework | Get Governance Framework Params | `/v5/governance-framework/params` | Query | [`IDX-GF-QRY-5`](#idx-gf-qry-5-get-governance-framework-params) | v5.0 | PUBLIC |
| Governance Framework | Check Acceptance | `/v5/governance-framework/check-acceptance` | Query | [`IDX-GF-QRY-6`](#idx-gf-qry-6-check-acceptance) | v5.0 | PUBLIC |
| Credential Schema | Get Credential Schema | `/v5/credential-schema/get/{id}` | Query | [`IDX-CS-QRY-1`](#idx-cs-qry-1-get-credential-schema) | v5.0 | PUBLIC |
| Credential Schema | List Credential Schemas | `/v5/credential-schema/list` | Query | [`IDX-CS-QRY-2`](#idx-cs-qry-2-list-credential-schemas) | v5.0 | PUBLIC |
| Credential Schema | Get JSON Schema | `/v5/credential-schema/js/{id}` | Query | [`IDX-CS-QRY-3`](#idx-cs-qry-3-get-json-schema) | v5.0 | PUBLIC |
| Credential Schema | Get Credential Schema Params | `/v5/credential-schema/params` | Query | [`IDX-CS-QRY-4`](#idx-cs-qry-4-get-credential-schema-params) | v5.0 | PUBLIC |
| Credential Schema | Get Credential Schema History | `/v5/credential-schema/history/{id}` | Query | [`IDX-CS-QRY-5`](#idx-cs-qry-5-get-credential-schema-history) | v5.0 | PUBLIC |
| Accreditation | Get Accreditation | `/v5/accreditation/get/{id}` | Query | [`IDX-AC-QRY-1`](#idx-ac-qry-1-get-accreditation) | v5.0 | PUBLIC |
| Accreditation | List Accreditations | `/v5/accreditation/list` | Query | [`IDX-AC-QRY-2`](#idx-ac-qry-2-list-accreditations) | v5.0 | PUBLIC |
| Accreditation | Get Accreditation History | `/v5/accreditation/history/{id}` | Query | [`IDX-AC-QRY-3`](#idx-ac-qry-3-get-accreditation-history) | v5.0 | PUBLIC |
| Accreditation | Find Beneficiaries | `/v5/accreditation/beneficiaries` | Query | [`IDX-AC-QRY-4`](#idx-ac-qry-4-find-beneficiaries) | v5.0 | PUBLIC |
| Accreditation | Pending Flat | `/v5/accreditation/pending/flat` | Query | [`IDX-AC-QRY-5`](#idx-ac-qry-5-pending-flat) | v5.0 | PUBLIC |
| Accreditation | Get Accreditation Params | `/v5/accreditation/params` | Query | [`IDX-AC-QRY-6`](#idx-ac-qry-6-get-accreditation-params) | v5.0 | PUBLIC |
| Trust Deposit | Get Trust Deposit | `/v5/trust-deposit/get/{corporation_id}` | Query | [`IDX-TD-QRY-1`](#idx-td-qry-1-get-trust-deposit) | v5.0 | PUBLIC |
| Trust Deposit | Get Trust Deposit Params | `/v5/trust-deposit/params` | Query | [`IDX-TD-QRY-2`](#idx-td-qry-2-get-trust-deposit-params) | v5.0 | PUBLIC |
| Trust Deposit | Get Trust Deposit History | `/v5/trust-deposit/history/{corporation_id}` | Query | [`IDX-TD-QRY-3`](#idx-td-qry-3-get-trust-deposit-history) | v5.0 | PUBLIC |
| Trust Deposit | Get Participation Trust Deposit | `/v5/trust-deposit/participation` | Query | [`IDX-TD-QRY-4`](#idx-td-qry-4-get-participation-trust-deposit) | v5.0 | PUBLIC |
| Trust Deposit | List Participation Trust Deposits | `/v5/trust-deposit/participations` | Query | [`IDX-TD-QRY-5`](#idx-td-qry-5-list-participation-trust-deposits) | v5.0 | PUBLIC |
| Trust Deposit | Get Participation Trust Deposit History | `/v5/trust-deposit/participation-history` | Query | [`IDX-TD-QRY-6`](#idx-td-qry-6-get-participation-trust-deposit-history) | v5.0 | PUBLIC |
| Trust Deposit | Get Ecosystem Bar | `/v5/trust-deposit/bar` | Query | [`IDX-TD-QRY-7`](#idx-td-qry-7-get-ecosystem-bar) | v5.0 | PUBLIC |
| Trust Deposit | List Ecosystem Bars | `/v5/trust-deposit/bars` | Query | [`IDX-TD-QRY-8`](#idx-td-qry-8-list-ecosystem-bars) | later | PUBLIC |
| Trust Deposit | Get Network Gas Price | `/v5/trust-deposit/gas-price` | Query | [`IDX-TD-QRY-9`](#idx-td-qry-9-get-network-gas-price) | v5.0 | PUBLIC |
| Trust Deposit | List Epochs | `/v5/trust-deposit/epochs` | Query | [`IDX-TD-QRY-10`](#idx-td-qry-10-list-epochs) | v5.0 | PUBLIC |
| Trust Deposit | Get TU Peg Value | `/v5/trust-deposit/tu-peg-value` | Query | [`IDX-TD-QRY-11`](#idx-td-qry-11-get-tu-peg-value) | v5.0 | PUBLIC |
| Trust Deposit | List Mints | `/v5/trust-deposit/mints` | Query | [`IDX-TD-QRY-12`](#idx-td-qry-12-list-mints) | later | PUBLIC |
| Distribution | Get Distribution Params | `/v5/distribution/params` | Query | [`IDX-DS-QRY-1`](#idx-ds-qry-1-get-distribution-params) | later | PUBLIC |
| Distribution | List Epoch Payouts | `/v5/distribution/epochs` | Query | [`IDX-DS-QRY-2`](#idx-ds-qry-2-list-epoch-payouts) | later | PUBLIC |
| Distribution | List Validator Payouts | `/v5/distribution/validator-payouts` | Query | [`IDX-DS-QRY-3`](#idx-ds-qry-3-list-validator-payouts) | later | PUBLIC |
| Delegation | List Delegate Authorizations | `/v5/delegation/delegate-authorizations` | Query | [`IDX-DE-QRY-1`](#idx-de-qry-1-list-delegate-authorizations) | later | PUBLIC |
| Delegation | Get Delegate Authorization | `/v5/delegation/delegate-authorization` | Query | [`IDX-DE-QRY-2`](#idx-de-qry-2-get-delegate-authorization) | later | PUBLIC |
| Delegation | List Fee Grants | `/v5/delegation/fee-grants` | Query | [`IDX-DE-QRY-3`](#idx-de-qry-3-list-fee-grants) | later | PUBLIC |
| Delegation | Get Sponsorship | `/v5/delegation/sponsorship` | Query | [`IDX-DE-QRY-4`](#idx-de-qry-4-get-sponsorship) | later | PUBLIC |
| Delegation | List Sponsorships | `/v5/delegation/sponsorships` | Query | [`IDX-DE-QRY-5`](#idx-de-qry-5-list-sponsorships) | later | PUBLIC |
| Delegation | List Sponsor Failures | `/v5/delegation/sponsor-failures` | Query | [`IDX-DE-QRY-6`](#idx-de-qry-6-list-sponsor-failures) | later | PUBLIC |
| Digest | Get Digest | `/v5/digest/get` | Query | [`IDX-DI-QRY-1`](#idx-di-qry-1-get-digest) | v5.0 | PUBLIC |
| Digest | List Digests | `/v5/digest/list` | Query | [`IDX-DI-QRY-2`](#idx-di-qry-2-list-digests) | v5.0 | PUBLIC |
| Digest | List Digest Anchorings | `/v5/digest/anchorings` | Query | [`IDX-DI-QRY-3`](#idx-di-qry-3-list-digest-anchorings) | v5.0 | PUBLIC |
| Exchange Record | Get Exchange Record | `/v5/exchange-record/get/{exchange_id}` | Query | [`IDX-EX-QRY-1`](#idx-ex-qry-1-get-exchange-record) | v5.0 | PUBLIC |
| Exchange Record | List Exchange Records | `/v5/exchange-record/list` | Query | [`IDX-EX-QRY-2`](#idx-ex-qry-2-list-exchange-records) | v5.0 | PUBLIC |
| Exchange Record | Get Exchange References | `/v5/exchange-record/references` | Query | [`IDX-EX-QRY-3`](#idx-ex-qry-3-get-exchange-references) | v5.0 | PUBLIC |
| Group | Get Corporation Group | `/v5/group/get/{corporation_id}` | Query | [`IDX-GR-QRY-1`](#idx-gr-qry-1-get-corporation-group) | v5.0 | PUBLIC |
| Group | List Corporations By Member | `/v5/group/corporations-by-member` | Query | [`IDX-GR-QRY-2`](#idx-gr-qry-2-list-corporations-by-member) | v5.0 | PUBLIC |
| Group | List Proposals | `/v5/group/proposals` | Query | [`IDX-GR-QRY-3`](#idx-gr-qry-3-list-proposals) | v5.0 | PUBLIC |
| Group | Get Proposal | `/v5/group/proposal/{id}` | Query | [`IDX-GR-QRY-4`](#idx-gr-qry-4-get-proposal) | v5.0 | PUBLIC |
| Group | List Votes | `/v5/group/votes` | Query | [`IDX-GR-QRY-5`](#idx-gr-qry-5-list-votes) | v5.0 | PUBLIC |
| Council | Get Council | `/v5/council/get` | Query | [`IDX-COUNCIL-QRY-1`](#idx-council-qry-1-get-council) | v5.0 | PUBLIC |
| Council | List Validators | `/v5/council/validators` | Query | [`IDX-COUNCIL-QRY-2`](#idx-council-qry-2-list-validators) | later | PUBLIC |
| Exchange Rate | Get Exchange Rate | `/v5/exchange-rate/get` | Query | [`IDX-XR-QRY-1`](#idx-xr-qry-1-get-exchange-rate) | v5.0 | PUBLIC |
| Exchange Rate | List Exchange Rates | `/v5/exchange-rate/list` | Query | [`IDX-XR-QRY-2`](#idx-xr-qry-2-list-exchange-rates) | v5.0 | PUBLIC |
| Exchange Rate | Get Price | `/v5/exchange-rate/price` | Query | [`IDX-XR-QRY-3`](#idx-xr-qry-3-get-price) | v5.0 | PUBLIC |
| Exchange Rate | List Exchange Rate Authorizations | `/v5/exchange-rate/authorizations` | Query | [`IDX-XR-QRY-4`](#idx-xr-qry-4-list-exchange-rate-authorizations) | v5.0 | PUBLIC |
| Exchange Rate | Get Exchange Rate History | `/v5/exchange-rate/history/{id}` | Query | [`IDX-XR-QRY-5`](#idx-xr-qry-5-get-exchange-rate-history) | v5.0 | PUBLIC |
| Exchange Rate | Get Exchange Rate Params | `/v5/exchange-rate/params` | Query | [`IDX-XR-QRY-6`](#idx-xr-qry-6-get-exchange-rate-params) | v5.0 | PUBLIC |
| Statistics | Get Stats | `/v5/stats/get` | Query | [`IDX-STATS-QRY-1`](#idx-stats-qry-1-get-stats) | later | PUBLIC |
| Statistics | Get Stats Range | `/v5/stats/stats` | Query | [`IDX-STATS-QRY-2`](#idx-stats-qry-2-get-stats-range) | later | PUBLIC |
| Statistics | Count Accreditations | `/v5/stats/count-accreditations` | Query | [`IDX-STATS-QRY-3`](#idx-stats-qry-3-count-accreditations) | later | PUBLIC |
| Statistics | Get Stats Snapshot | `/v5/stats/snapshot` | Query | [`IDX-STATS-QRY-4`](#idx-stats-qry-4-get-stats-snapshot) | later | PUBLIC |
| Indexer | Get Block Height | `/v5/indexer/block-height` | Query | [`IDX-INDEXER-QRY-1`](#idx-indexer-qry-1-get-block-height) | v5.0 | PUBLIC |
| Indexer | Get Indexer Status | `/v5/indexer/status` | Query | [`IDX-INDEXER-QRY-2`](#idx-indexer-qry-2-get-indexer-status) | v5.0 | PUBLIC |
| Indexer | Get Version | `/v5/indexer/version` | Query | [`IDX-INDEXER-QRY-3`](#idx-indexer-qry-3-get-version) | v5.0 | PUBLIC |
| Indexer | Get Indexer Snapshot | `/v5/indexer/snapshot` | Query | [`IDX-INDEXER-QRY-4`](#idx-indexer-qry-4-get-indexer-snapshot) | later | PUBLIC |
| Indexer | List Changes | `/v5/indexer/changes` | Query | [`IDX-INDEXER-QRY-5`](#idx-indexer-qry-5-list-changes) | v5.0 | PUBLIC |
| Indexer | List Indexer Events | `/v5/indexer/events` | Query | [`IDX-INDEXER-QRY-6`](#idx-indexer-qry-6-list-indexer-events) | v5.0 | PUBLIC |
| Indexer | Subscribe Indexer Events | `/v5/indexer/subscribe` | Subscription (WebSocket) | [`IDX-INDEXER-SUB-1`](#idx-indexer-sub-1-subscribe-indexer-events) | v5.0 | PUBLIC |
| Verifiable Trust Resolver | Resolve | `/v5/verifiable-trust/resolve` | Query (POST) | [`IDX-VT-QRY-1`](#idx-vt-qry-1-resolve) | v5.0 | PUBLIC |
| Verifiable Trust Resolver | Subscribe Changes | `/v5/verifiable-trust/subscribe` | Subscription (WebSocket) | [`IDX-VT-SUB-1`](#idx-vt-sub-1-subscribe-changes) | later | PUBLIC |
| Verifiable Trust Resolver | List Changes | `/v5/verifiable-trust/changes` | Query | [`IDX-VT-QRY-2`](#idx-vt-qry-2-list-changes) | later | PUBLIC |
| Verifiable Trust Resolver | List Indexed DIDs | `/v5/verifiable-trust/dids` | Query | [`IDX-VT-QRY-3`](#idx-vt-qry-3-list-indexed-dids) | v5.0 | PUBLIC |
| TRQP | TRQP Authorize | `/v5/trqp/v2/authorization` | Query (POST) | [`IDX-TRQP-QRY-1`](#idx-trqp-qry-1-trqp-authorize) | later | PUBLIC |
| TRQP | TRQP Recognize | `/v5/trqp/v2/recognition` | Query (POST) | [`IDX-TRQP-QRY-2`](#idx-trqp-qry-2-trqp-recognize) | later | PUBLIC |
| TRQP | Get TRQP Profile | `/v5/trqp/v2/profile` | Query | [`IDX-TRQP-QRY-3`](#idx-trqp-qry-3-get-trqp-profile) | later | PUBLIC |

All methods are specified in [Method Specification](#method-specification) below, grouped by module.


### Method Specification

This section specifies the methods that expose the VPR entities (verifiable service entries, corporations, ecosystems, governance framework versions and acceptances, credential schemas, accreditations, trust deposits and participation deposits, ecosystem bars, epochs and distribution payouts, delegate authorizations, fee grants and sponsorships, digests, exchange records, exchange rates), the Cosmos SDK `x/group` state of corporation groups and of the council, the validator set, the statistics and operational state derived from them, the Verifiable Trust resolver and TRQP. They are pure query views; none of them changes chain state.

Each method section gives its purpose, its tier (`Tier: v5.0` or `Tier: later`), its request parameters, its response fields and its errors. Response fields are the node's field names for on-chain data; fields that the indexer derives are marked *(indexer-computed)* with their derivation. The request and response JSON Schemas of the resolver and of TRQP are published alongside this document under [`schemas/v5/vt/`](./schemas/v5/vt/) and [`schemas/v5/trqp/`](./schemas/v5/trqp/).

#### Conventions

These conventions apply to every method unless a method states otherwise.

##### `At-Block-Height` header

Every query method accepts an optional `At-Block-Height` HTTP request header (a block height, decimal integer). When it is provided, the method returns the indexer's view **as it was when the specified block finished processing**. When it is omitted, the method returns the view at the last block the indexer has processed. The header MUST be a positive integer not lower than the initial height of the earliest indexed segment and not greater than the indexer's last processed block; otherwise the response is HTTP 400. The state seeded from genesis is part of the view at the initial height. WebSocket subscriptions do not take the header; they have their own catch-up parameters.

The block of the header, or the last processed block, is the **response block**. Every derived value is evaluated at the block time of the response block, the evaluated time T: accreditation windows and [`accreditation_state`](#accreditation-state), `expired` flags, grace periods, [transition windows](#identifier-history-and-matching), the `tu_peg_value` in force and the counters. Methods that take an explicit time (`at`, `atTime`, TRQP `context.time`) state how it combines with the header.

Deleted and due entries follow the response block ([Deleted and Expired Entries](#deleted-and-expired-entries)):

- an entry deleted on chain is returned live at a height before its `deleted_height`, and as a tombstone from that height on;
- an accreditation whose `effective_until` (a digest whose `expires`) is at or before T is ended at that height even when the node's expiry sweep has not removed it yet, as the node itself treats it as absent;
- a pending renewal past its `effective_until` stays live until it is validated, withdrawn or revoked.

Fields served from the node ([Chain-Proxied Fields](#chain-proxied-fields)) are read at the response block.

Every JSON response of an indexer method (`IDX-<MOD>-…` other than `IDX-VT-…` and `IDX-TRQP-…`) echoes the response block as `block_height` (decimal string) at the top level of its JSON object: Get, list and history responses alike, so that a client that omitted the header can pin its next calls, and the pages of a list, to the same block. A method that returns a stored document verbatim ([Get JSON Schema](#idx-cs-qry-3-get-json-schema)) has no envelope, and the methods that describe the indexer itself ([Get Block Height](#idx-indexer-qry-1-get-block-height), [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status), [Get Version](#idx-indexer-qry-3-get-version)) ignore the header and report their own heights. The resolver payloads carry the block as `evaluatedAtBlock` ([Resolve](#idx-vt-qry-1-resolve)), `atBlock` ([List Indexed DIDs](#idx-vt-qry-3-list-indexed-dids)) or `currentBlock` ([List Changes](#idx-vt-qry-2-list-changes)); the TRQP payloads follow their upstream schemas.

##### `trust_data` query parameter

The methods that return objects bound to a verifiable service entry accept an optional `trust_data` query parameter that adds to each such object the resolver's trust evaluation of the entry's current identifier: [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service), [List Verifiable Services](#idx-vs-qry-2-list-verifiable-services), [Get Corporation](#idx-co-qry-1-get-corporation), [List Corporations](#idx-co-qry-2-list-corporations), [Get Ecosystem](#idx-es-qry-1-get-ecosystem), [List Ecosystems](#idx-es-qry-2-list-ecosystems), [Get Accreditation](#idx-ac-qry-1-get-accreditation), [List Accreditations](#idx-ac-qry-2-list-accreditations) and [Pending Flat](#idx-ac-qry-5-pending-flat). Values:

- omitted (default): no enrichment; the `trust_data` field is absent.
- `summary`: each object gets a `trust_data` field holding the [VT Summary Envelope](#vt-summary-envelope).
- `full`: as `summary`, plus `credentials`, the per-credential results of [Resolve](#idx-vt-qry-1-resolve).

Any other value is HTTP 400. The entry evaluated is `VerifiableService.id` for a verifiable service entry, `Corporation.vs_id` for a corporation, `Ecosystem.vs_id` for an ecosystem and `Accreditation.vs_id` for an accreditation, deleted ones included. The evaluation is the resolver's at the response block, with the identifier the entry holds at that block. The resolution of a service follows the issuer of its Service credential when that credential is not self-issued ([VS-REQ-4](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps)). For a full trust evaluation, use [Resolve](#idx-vt-qry-1-resolve).

##### Deleted Entries

The chain deletes entries that end; the indexer keeps their last state as tombstones. A Get on a deleted entry returns HTTP 200 with the [DeletedMarker](#deletedmarker) fields set, and list methods exclude deleted entries unless `include_deleted=true`. The rules, the `end_reason` of each entity, the treatment of due entries and the inference of emptied participation deposits are defined in [Deleted and Expired Entries](#deleted-and-expired-entries).

##### Pagination

Every list and history method paginates **in `id` order**. The cursor is a half-open range on the `id` of the returned items, and the default sort is `-id` (see [`sort` query parameter](#sort-query-parameter)). The `id` is unique and increasing by construction, so pagination is stable across writes in the same block.

Universal parameters:

- `limit` (integer, 1 to 1024, default 64, unless the method states its own range in its request table): the maximum number of items returned. A value outside the method's range is HTTP 400.
- `min_id` (inclusive) and `max_id` (exclusive): decimal strings bounding the `id` of the returned items. For history methods and [List Changes](#idx-indexer-qry-5-list-changes) the cursor is [`ActivityItem.id`](#activityitem).

Stable cursor recipe: read the first page with `limit=N` (the default `sort=-id` gives newest first) and note its `block_height`; on the next call pass `max_id=<id of the last item of the previous page>` and `At-Block-Height: <that block_height>`. For oldest first, pass `sort=id` and `min_id=<id of the last item + 1>`.

**Entities without a numeric on-chain id.** Entities keyed by a composite key or by bytes have no on-chain `id`: `ParticipationTrustDeposit`, `EcosystemAcceptance`, `EcosystemBar`, `DelegateAuthorization`, `FeeGrant`, `Sponsorship`, `ExchangeRateAuthorization`, `Digest`, exchange records, sponsor failures, validator payouts and every other record the indexer stores from events. For these, `id` is an indexer row id: a decimal string assigned when the indexer stores the row, unique and increasing in processing order. A key the chain reuses gets a new row, and so a new `id`: a grant that replaces a live grant ([Deleted and Expired Entries](#deleted-and-expired-entries), `REPLACED`), a participation deposit created again after it was emptied, a digest stored again after it expired. The list methods of these entities return `id` with each item, in addition to the fields of its shared object ([ParticipationSummary](#participationsummary) included), and paginate on it; their Get methods take the entity's key, not the row id. Epochs are keyed by `epoch` and paginate on it: `min_id` / `max_id` bound `epoch`.

##### `sort` query parameter

List and history methods accept a `sort` query parameter, unless the method states otherwise: `id` or `+id` (ascending) or `-id` (descending, the default). In a query string an unencoded `+` reads as a space, so `+id` is sent as `%2Bid`; `id` alone means ascending. Other values are HTTP 400 unless a method declares an additional sort column.

A method that declares a sort column `c` (for example `tu` on [List Corporations](#idx-co-qry-2-list-corporations), which serves trust deposit rankings) accepts `sort=c`, `sort=%2Bc` and `sort=-c`. Items are then ordered by `c`, ties by `id` in the same direction, and `min_id` / `max_id` MUST NOT be combined with that sort (HTTP 400). Pagination then uses a cursor: the response carries `next_cursor`, an opaque string, or `null` after the last page; the client passes it back as `cursor` with the same filters, sort and `At-Block-Height`. A cursor used with other parameters, or without that sort, is HTTP 400. A response sorted by `id` carries no `next_cursor`.

##### Standard List Filters

[List Ecosystems](#idx-es-qry-2-list-ecosystems), [List Credential Schemas](#idx-cs-qry-2-list-credential-schemas) and [List Accreditations](#idx-ac-qry-2-list-accreditations) accept a common set of bounded range filters on the counters of their objects (lower bound inclusive, upper bound exclusive). They are omitted from the individual method tables. The objects of these methods, and of the matching Get methods, carry the counter fields named in the table, evaluated at the response block.

| Filter pair | Counter | Ecosystem | Credential Schema | Accreditation |
| --- | --- | --- | --- | --- |
| `min_accreditations` / `max_accreditations` | `accreditations`: active accreditations | Entries of its schemas | Entries of the schema | Entries below it in its tree (not itself) |
| `min_accreditations_ecosystem` / `max_accreditations_ecosystem` | `accreditations_ecosystem`: active `ECOSYSTEM` entries | idem | idem | idem |
| `min_accreditations_issuer_grantor` / `max_accreditations_issuer_grantor` | `accreditations_issuer_grantor`: active `ISSUER_GRANTOR` entries | idem | idem | idem |
| `min_accreditations_issuer` / `max_accreditations_issuer` | `accreditations_issuer`: active `ISSUER` entries | idem | idem | idem |
| `min_accreditations_verifier_grantor` / `max_accreditations_verifier_grantor` | `accreditations_verifier_grantor`: active `VERIFIER_GRANTOR` entries | idem | idem | idem |
| `min_accreditations_verifier` / `max_accreditations_verifier` | `accreditations_verifier`: active `VERIFIER` entries | idem | idem | idem |
| `min_accreditations_holder` / `max_accreditations_holder` | `accreditations_holder`: active `HOLDER` entries | idem | idem | idem |
| `min_participations` / `max_participations` | `participations`: live participation deposits | Under its schemas | Under the schema | Not applicable (HTTP 400) |
| `min_tu` / `max_tu` (decimal strings) | `tu`: sum of `tu` of the live participation deposits | Under its schemas | Under the schema | Of the entry's own participation |
| `min_issued` / `max_issued` | `issued`: `credential_issuance` records | Of its schemas | Of the schema | Whose `issuer_accreditation_id` is the entry |
| `min_verified` / `max_verified` | `verified`: `credential_presentation` records | Of its schemas | Of the schema | Whose `verifier_accreditation_id` is the entry |
| `min_ecosystem_slash_events` / `max_ecosystem_slash_events` | `ecosystem_slash_events`: `slash_participation_trust_deposit` events | On participations under its schemas | On participations under the schema | On the entry's own participation |

The accreditation and participation counters are defined in [Active Accreditation Count Semantics](#active-accreditation-count-semantics). `issued`, `verified` and `ecosystem_slash_events` count every record or event at or before the response block. [List Ecosystems](#idx-es-qry-2-list-ecosystems) also accepts `min_active_schemas` / `max_active_schemas`, bounding the number of its schemas whose `archived` is false.

Counter fields carried by each object *(indexer-computed)*, under these names only:

| Object | Counter fields |
| --- | --- |
| `Ecosystem`, `CredentialSchema` | `accreditations` and its six per-role fields; `participations` and its six per-role fields ([Participation counts](#participation-counts)); `tu`; `issued`; `verified`; `ecosystem_slash_events` |
| `Accreditation` | `accreditations` and its six per-role fields (its sub-tree); `tu`; `issued`; `verified`; `ecosystem_slash_events` |
| `Corporation` | `accreditations` and its six per-role fields; `participations` and its six per-role fields |

`tu` is a decimal string; every other counter is a JSON number.

##### Available Actions Semantics

The indexer derives, for every `Accreditation` entry E it returns (deleted entries as in [Actions on deleted entries](#actions-on-deleted-entries)), the messages that each corporation related to E may execute on it next, at the evaluated time T. They are display hints for user interfaces: the node remains the authority on what it accepts, and the indexer mirrors its checks.

The related corporations:

- O, the **owner**: the corporation of E (`corporation_id` of the `VerifiableService` entry `E.vs_id`);
- V, the **validator**: the corporation of the validator entry W (`E.validator_accreditation_id`, when not `"0"` and W is live);
- C, the **controller**: the corporation controlling the ecosystem of E's schema (owner of `Ecosystem.vs_id`).

Response fields, each *(indexer-computed)*:

| Field | Type | Description |
| --- | --- | --- |
| `creation_path` | enum | `ROOT`, `SELF_CREATED` or `ONBOARDING` |
| `corporation_available_actions` | enum[] | Messages O may execute on E |
| `validator_available_actions` | enum[] | Messages V may execute on E; `[]` when E has no live validator entry |
| `controller_available_actions` | enum[] | Messages C may execute on E or on its participation |

The actions are [`MsgType`](https://verana-labs.github.io/verifiable-trust-vpr-spec/#msgtype) names, in `MsgType` order. One corporation may hold several of the three relations to E (the owner of a root entry usually controls the ecosystem); a client acting for a corporation takes the union of the arrays of the relations it holds.

**Creation path.** `creation_path` is taken from the event that created E: `create_root_accreditation` → `ROOT`, `self_create_accreditation` → `SELF_CREATED`, `start_onboarding` → `ONBOARDING`. For an entry seeded from genesis it is derived from its role and the schema's modes, which never change, as the node does: `ROOT` when `role` is `ECOSYSTEM` and `validator_accreditation_id` is `"0"`; `SELF_CREATED` when `role` is `ISSUER` and the schema's `issuer_onboarding_mode` is `ISSUER_ONBOARDING_MODE_OPEN`, or `role` is `VERIFIER` and its `verifier_onboarding_mode` is `VERIFIER_ONBOARDING_MODE_OPEN` or `VERIFIER_ONBOARDING_MODE_CREDENTIAL`; `ONBOARDING` otherwise. A self-created entry has a validator (the root entry it was created under), so the rows below are keyed on `creation_path`, never on whether `validator_accreditation_id` is set.

**Predicates**, evaluated at T on indexed state, for a corporation X and the ecosystem e of E's schema:

| Predicate | Holds when |
| --- | --- |
| `ngf_ok(X)` | [GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance) passes for X: `accepted_ngf_version` equals the NGF version in force, or T is before `ngf_acceptance_deadline` |
| `bar_ok(X)` | X is C, or no `EcosystemBar` (e, X) exists ([BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)) |
| `eco_ok(X)` | X is C, or [GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance) passes for (e, X) and `bar_ok(X)`, as [Check Acceptance](#idx-gf-qry-6-check-acceptance) evaluates them |
| `w_active` | W is live and `active` ([Accreditation State](#accreditation-state)) |
| `p_debt` | The participation of E has a `ParticipationTrustDeposit` with `unrepaid_slash` > 0 |
| `p_tu` | The participation of E has a `ParticipationTrustDeposit` with `tu` > 0 |
| `o_network_debt` | O's `TrustDeposit` has `unrepaid_slash` > 0 |
| `o_clear` | Neither the participation of E nor O is [barred](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:barred), and `bar_ok(O)` |
| `single_pending` | No other entry listed by E's participation has the same `validator_accreditation_id` and `onboarding_state` `PENDING` |

Every action of X also requires `ngf_ok(X)`: when it fails, the array of X is `[]`. Checks that depend on the signer (delegate authorization, [GF-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-2-corporation-governance-framework-acceptance-by-a-delegate), spend limits, fee grants), on the message parameters (overlaps, window bounds, discounts) and on funds are not evaluated.

Every cell defaults to "no"; "yes" cells may carry a condition. The `accreditation_state` column uses the states of [Accreditation State](#accreditation-state).

###### Corporation-owner action table

| `creation_path` | `accreditation_state` | `onboarding_state` | `MSG_TYPE_RENEW_ONBOARDING` | `MSG_TYPE_WITHDRAW_ONBOARDING_REQUEST` | `MSG_TYPE_SET_ACCREDITATION_EFFECTIVE_UNTIL` | `MSG_TYPE_REVOKE_ACCREDITATION` |
| --- | --- | --- | --- | --- | --- | --- |
| `ONBOARDING` | `PENDING` | `PENDING` | | yes | | |
| `ONBOARDING` | `ACTIVE` | `VALIDATED` | yes, iff `w_active`, `bar_ok(V)`, `single_pending` and `eco_ok(O)` | | | yes |
| `ONBOARDING` | `FUTURE`, `BARRED` | `VALIDATED` | | | | yes |
| `ONBOARDING` | `ACTIVE`, `FUTURE`, `BARRED`, `EXPIRED` | `PENDING` (renewal) | | yes | | yes |
| `ROOT`, `SELF_CREATED` | `ACTIVE`, `FUTURE`, `BARRED` | `VALIDATED` | | | yes, iff `eco_ok(O)` and, for `SELF_CREATED`, the schema has a root entry whose window contains the later of T and `effective_from`, or that starts after it | yes |

In addition, `MSG_TYPE_REPAY_SLASH` is in the array when `p_debt` holds: it repays the debt of E's participation ([MOD-TD-MSG-6](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-6-repay-slash)) and is not subject to any bar.

Renewal requires an entry within its window and not barred, a validator entry that is active, and no other process pending under the same validator. Withdrawal and the revocation of its own entry are exempt from GF-CHECK-3 and BAR-CHECK-1. Note: open point, verifiable-trust-vpr-spec#201 item 9. Note: open point, verifiable-trust-vpr-spec#200 item 6. Note: open point, verifiable-trust-vpr-spec#200 item 1. Note: open point, verifiable-trust-vpr-spec#201 item 20.

###### Validator action table

| `creation_path` | `accreditation_state` | `onboarding_state` | `MSG_TYPE_VALIDATE_ONBOARDING` | `MSG_TYPE_SET_ACCREDITATION_EFFECTIVE_UNTIL` | `MSG_TYPE_REVOKE_ACCREDITATION` | `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` |
| --- | --- | --- | --- | --- | --- | --- |
| `ONBOARDING` | `PENDING` | `PENDING` | yes, iff `w_active`, `o_clear` and `eco_ok(V)` | | | |
| `ONBOARDING` | `ACTIVE`, `FUTURE`, `BARRED`, `EXPIRED` | `PENDING` (renewal) | yes, iff `w_active`, `o_clear` and `eco_ok(V)` | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active`, `bar_ok(V)`, `p_tu` and not `o_network_debt` |
| `ONBOARDING` | `ACTIVE`, `FUTURE`, `BARRED` | `VALIDATED` | | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active`, `bar_ok(V)`, `p_tu` and not `o_network_debt` |
| `SELF_CREATED` | `ACTIVE`, `FUTURE`, `BARRED` | `VALIDATED` | | | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active`, `bar_ok(V)`, `p_tu` and not `o_network_debt` |
| `ROOT` | any | any | | | | |

A slash by the validator sets `exclude` to false; only the controller excludes. The table covers the direct validator. A corporation owning an active entry further up the tree holds the same `MSG_TYPE_REVOKE_ACCREDITATION` and `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` rights under the same conditions, with its own entry in place of W; a client finds those ancestors by walking `validator_accreditation_id`.

###### Controller actions

`controller_available_actions` holds, with `ngf_ok(C)`:

- `MSG_TYPE_REVOKE_ACCREDITATION` when `effective_from` is set;
- `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` when `p_tu` holds and not `o_network_debt`, with `exclude` true or false;
- `MSG_TYPE_SET_PARTICIPATION_EXCLUSION` always: it sets the exclusion of E's participation when `excluded` is false, and lifts it when true.

The controller is exempt from GF-CHECK-3 and BAR-CHECK-1, and the slash and exclusion messages run neither.

###### Actions on deleted entries

A deleted entry has no entry action. Its arrays carry only the participation actions, evaluated against the current deposit of its participation: `MSG_TYPE_REPAY_SLASH` for O when `p_debt`, and `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` and `MSG_TYPE_SET_PARTICIPATION_EXCLUSION` for C under the conditions above. `validator_available_actions` is `[]`.

##### Active Accreditation Count Semantics

Counts of [active accreditations](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:active-accreditation) surface on every entity that has related `Accreditation` entries:

- **Network-wide** ([Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot), global scope): every entry.
- **Ecosystem** ([Get Ecosystem](#idx-es-qry-1-get-ecosystem)): the entries of its credential schemas.
- **Credential schema** ([Get Credential Schema](#idx-cs-qry-1-get-credential-schema)): the entries of the schema.
- **Corporation** ([Get Corporation](#idx-co-qry-1-get-corporation)): the entries of every verifiable service entry the corporation owns.
- **Accreditation** ([Get Accreditation](#idx-ac-qry-1-get-accreditation)): the entries having this entry somewhere in their `validator_accreditation_id` ancestry.

Each carries the same seven-field breakdown, at the response block:

- `accreditations`: entries whose `active` flag is true ([Accreditation State](#accreditation-state)).
- `accreditations_ecosystem`, `accreditations_issuer_grantor`, `accreditations_issuer`, `accreditations_verifier_grantor`, `accreditations_verifier`, `accreditations_holder`: the same, for `role` `ECOSYSTEM`, `ISSUER_GRANTOR`, `ISSUER`, `VERIFIER_GRANTOR`, `VERIFIER`, `HOLDER`.

Participations are counted separately, since a participation can exist without any entry ([Participation counts](#participation-counts)). For the global, ecosystem, credential schema and accreditation scopes, the same counts are served by block height through [Count Accreditations](#idx-stats-qry-3-count-accreditations) (one role of one entity) and [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot) (the full breakdown of one entity).

###### The recomputation problem

`active` depends on the entry's window, on whether the entry still exists, and on the barred state of its participation and of its corporation. It changes without any transaction when `effective_from` or `effective_until` is reached, and it changes for many entries at once when a participation or a corporation becomes barred or clear: a slash, an exclusion or a repayment fans out to every entry of the participation, or to every entry of every verifiable service entry of the corporation. Recomputing every entry at read time is prohibitive for large trees.

The indexer therefore keeps an **append-only counter log** keyed by (`entity_kind`, `entity_id`, `role_type`, `height`), fed by two triggers:

- **Event-driven**: the batches of block H that change an input of `active` for one or more entries.
- **Time-driven**: at every block H, the entries whose `effective_from` or `effective_until` falls in the interval (time of block H−1, time of block H].

###### Indexer-internal data model

The tables below are a reference model; an implementation MAY store the same information differently as long as the counts it serves are the same.

```sql
-- role and role_type use the node's AccreditationRole numbers:
-- 1=ISSUER, 2=VERIFIER, 3=ISSUER_GRANTOR, 4=VERIFIER_GRANTOR, 5=ECOSYSTEM, 6=HOLDER
create table accreditation_counter_inputs (
  id                          bigint      primary key,  -- Accreditation.id

  -- placement, fixed at creation
  schema_id                   bigint      not null,
  ecosystem_id                bigint      not null,
  corporation_id              bigint      not null,     -- owner of vs_id, never changes
  vs_id                       bigint      not null,
  validator_accreditation_id  bigint      null,         -- null for "0"
  role                        smallint    not null check (role between 1 and 6),

  -- inputs of `active`
  effective_from              timestamptz null,
  effective_until             timestamptz null,
  deleted_height              bigint      null,
  participation_barred        boolean     not null default false,
  corporation_barred          boolean     not null default false,

  -- counter machinery
  counted                     boolean     not null default false,  -- contributes +1 after the last processed block
  modified_at_height          bigint      not null
);

-- times at which an entry must be evaluated again
create table accreditation_reevaluations (
  accreditation_id  bigint      not null references accreditation_counter_inputs(id),
  at_time           timestamptz not null,
  done_height       bigint      null,                    -- null while pending
  primary key (accreditation_id, at_time)
);

create index acr_pending_idx
  on accreditation_reevaluations(at_time, accreditation_id)
  where done_height is null;

-- entity_kind: 0=GLOBAL, 1=ECOSYSTEM, 2=CREDENTIAL_SCHEMA, 3=ACCREDITATION, 4=CORPORATION
-- entity_id:   0 for GLOBAL
-- role_type:   0=ANY, else the AccreditationRole number
create table entity_accreditation_changes (
  height        bigint      not null,
  block_time    timestamptz not null,
  entity_kind   smallint    not null check (entity_kind between 0 and 4),
  entity_id     bigint      not null,
  role_type     smallint    not null check (role_type between 0 and 6),
  value         bigint      not null,
  primary key (entity_kind, entity_id, role_type, height)
);

create index eac_lookup_idx
  on entity_accreditation_changes(entity_kind, entity_id, role_type, height desc);
```

An entry is counted at block H, with block time t, when:

```text
active(e, H) = e.deleted_height is null or e.deleted_height > H
           and e.effective_from is not null and e.effective_from <= t
           and (e.effective_until is null or e.effective_until > t)
           and not e.participation_barred
           and not e.corporation_barred
```

`counted` holds the value of `active` after the last processed block. A re-evaluation that finds `active` equal to `counted` changes nothing, so a re-evaluation point left behind by a later change (an `effective_until` moved by a new event) is harmless.

###### Inputs

The indexer updates `accreditation_counter_inputs` from the events of the [Event Map](#event-map) and the genesis state:

| Source | Change |
| --- | --- |
| Genesis `accreditations[]` | Insert the entry with its window; barred flags from the genesis td state |
| `start_onboarding` | Insert the entry (`effective_from` null) |
| `create_root_accreditation`, `self_create_accreditation` | Insert the entry with `effective_from` (attribute when defaulted, else the decoded message) and `effective_until` (decoded message) |
| `validate_onboarding` | Set `effective_from` and `effective_until` from the event |
| `set_accreditation_effective_until` | Set `effective_until` |
| `revoke_accreditation`, `withdraw_onboarding_request` with `outcome` = `deleted` | Set `deleted_height` = H |
| Restart from an exported genesis, entry absent from it (`GENESIS_REMOVED`) | Set `deleted_height` = the `initial_height` of the new segment |
| `slash_participation_trust_deposit`, `set_participation_exclusion`, `repay_slash` (participation form) | Recompute the participation's barred state after the batch; when it changed, set `participation_barred` on every live entry listed by the participation |
| `slash_trust_deposit`, `set_corporation_exclusion`, `repay_slash` (corporation form) | Recompute the corporation's barred state after the batch; when it changed, set `corporation_barred` on every live entry of every verifiable service entry of the corporation |

An inserted entry takes the barred flags of its participation and corporation at insertion. `renew_onboarding`, `withdraw_onboarding_request` with `outcome` = `validated`, `expire_accreditation` and `expire_accreditation_skipped` change no input: an entry ends at its `effective_until` whatever the sweep does, and the time-driven trigger handles it. Every changed row is marked touched for block H, and a re-evaluation point is inserted at its `effective_from` and at its `effective_until` when they are later than the time of block H.

###### Per-block evaluation

After every block H is fully ingested, even when no event touched any entry, the indexer:

1. Collects the entries touched by the batches of H, plus the entries of every pending re-evaluation point with `at_time` at or before the time of H (served by `acr_pending_idx`), and sets `done_height` = H on those points.
2. For each collected entry e, computes `active(e, H)`. When it differs from `e.counted`, it emits a counter update with `delta` = +1 (now active) or −1 (no longer active) and sets `e.counted` to the new value.

The entries seeded from genesis are touched at the initial height. Re-executing the evaluation of a block gives the same result.

###### Counter update (entity hierarchy walk)

A counter update on entry p produces one `entity_accreditation_changes` row per (`entity_kind`, `entity_id`, `role_type`) affected:

```text
let delta    = +1 or -1
let affected = []

# 1. Accreditation ancestors (sub-tree owners), live or deleted
let seen   = { p.id }
let cursor = p.validator_accreditation_id
while cursor is not null and cursor not in seen:
    affected.push((ACCREDITATION, cursor, p.role))
    seen.add(cursor)
    cursor = accreditation_counter_inputs[cursor].validator_accreditation_id

# 2. Credential schema, ecosystem, owner corporation, global
affected.push((CREDENTIAL_SCHEMA, p.schema_id,      p.role))
affected.push((ECOSYSTEM,         p.ecosystem_id,   p.role))
affected.push((CORPORATION,       p.corporation_id, p.role))
affected.push((GLOBAL,            0,                p.role))

# 3. Mirror every entry above to role_type = ANY (0)
for (kind, id, _) in snapshot(affected):
    affected.push((kind, id, ANY))

# 4. Persist each delta
for (kind, id, t) in affected:
    let prev = SELECT value
               FROM   entity_accreditation_changes
               WHERE  entity_kind = kind AND entity_id = id AND role_type = t
                 AND  height <= H - 1
               ORDER  BY height DESC
               LIMIT  1
               -- 0 if none
    INSERT (H, H.block_time, kind, id, t, prev + delta)
        INTO entity_accreditation_changes
```

The tree position, the schema, the ecosystem of a schema and the owner of a verifiable service entry never change, so the walk of an entry is the same at every block. Within one block, several updates on the same (`entity_kind`, `entity_id`, `role_type`) collapse into one row holding the final cumulative value; the primary key allows one row per key per block.

###### Read query

The `accreditations*` fields of the ecosystem, credential schema, corporation and accreditation objects, [Count Accreditations](#idx-stats-qry-3-count-accreditations) and the `accreditations*` fields of [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot) all resolve through the same one-row lookup:

```sql
SELECT value
FROM   entity_accreditation_changes
WHERE  entity_kind = :entity_kind
  AND  entity_id   = :entity_id     -- 0 for GLOBAL
  AND  role_type   = :role_type
  AND  height     <= :height        -- the response block
ORDER  BY height DESC
LIMIT  1;
```

An entity with no row up to `:height` counts `0`. The seven-field breakdown runs the query once per `role_type` in (`ANY`, `ECOSYSTEM`, `ISSUER_GRANTOR`, `ISSUER`, `VERIFIER_GRANTOR`, `VERIFIER`, `HOLDER`).

###### Participation counts

`participations` counts the live `ParticipationTrustDeposit` entries (not deleted, see [Deleted and Expired Entries](#deleted-and-expired-entries)) in a scope, with the same seven-field breakdown by `role` (`participations`, `participations_ecosystem`, `participations_issuer_grantor`, `participations_issuer`, `participations_verifier_grantor`, `participations_verifier`, `participations_holder`). Scopes: global, ecosystem (participations under its schemas), credential schema, and corporation (participations of its verifiable service entries). A participation counts whether or not it lists an entry and whether or not it is barred.

A participation count changes only at a block: +1 when a deposit is created (seeded from genesis, or by `start_onboarding`, `create_root_accreditation`, `self_create_accreditation`, the first `mint_trust_units` of the participation, or `set_participation_exclusion` on a participation with no deposit), and −1 when it ends (`end_reason` `EMPTIED` or `GENESIS_REMOVED`). The indexer keeps these in a table `entity_participation_changes` of the same shape as `entity_accreditation_changes` (entity kinds `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `CORPORATION`) and reads them with the same query.

##### History Model

The chain keeps current state only, so every history the indexer serves is built from events, decoded transaction messages and the genesis state, never from differences between ledger states ([Event Map](#event-map)). One record shape, the [ActivityItem](#activityitem), serves every history method, [List Changes](#idx-indexer-qry-5-list-changes) and the indexer event feed.

Every history method (`GET /v5/<module>/history/{id}` and the participation history keyed by query parameters) follows this contract:

- **Selection.** It returns the `ActivityItem`s whose (`entity_type`, `entity_key`) is the entity's, with `height` at or before the response block, plus the related entity types the method names. Each method lists the (`module`, `type`) pairs and the `msg` values that can appear, as emitted ([Event table](#event-table)); `msg` never names a message the node did not process.
- **Deleted entities.** The history of a deleted entity remains served, and ends with the item that deleted it, whose `changes` carry the [DeletedMarker](#deletedmarker) fields. An entry that ends by time (`effective_until`, `expires`) has no event at its `deleted_height`; its deletion item is the one produced by its sweep event (`expire_accreditation`, `expire_accreditation_skipped`, `expire_digest`, `expire_digest_skipped`) at the block of that event, with `deleted_at` and `deleted_height` set to the end. A deletion the indexer infers (a participation deposit `EMPTIED`) is an item of the event whose batch emptied it.
- **Genesis.** An entity seeded from genesis has one item with `origin` `GENESIS`, `height` the initial height of its segment and `time` the genesis time, ordered before the events of that block ([Genesis and restarts](#genesis-and-restarts)).
- **Order and paging.** Items are ordered by `id`, which follows processing order: block, then transaction and `msg_index`, then emission order, end-block events after the transactions of the block. Paging per [Pagination](#pagination) and [`sort` query parameter](#sort-query-parameter), cursor `ActivityItem.id`; the default `sort=-id` gives newest first.
- **Unknown entity.** HTTP 404 when no item for that key exists at or before the response block.

Every history method returns the same envelope:

| Field | Type | Description |
| --- | --- | --- |
| `block_height` | string | The response block |
| `entity_type` | enum | The `entity_type` of the entity the method is keyed on ([ActivityItem](#activityitem)) |
| `entity_key` | string | Its `entity_key`, in the format of [ActivityItem](#activityitem) |
| `activity` | ActivityItem[] | The page of items |

A method that also returns items of related entity types (the governance framework versions of an ecosystem, for example) keeps the envelope's `entity_type` and `entity_key` on the entity it is keyed on; each item keeps its own.

`changes` holds the response fields of the entity that the item sets, with their values after the item. Running balances that change with no event (budgets, remaining spend) never appear in `changes` ([Chain-Proxied Fields](#chain-proxied-fields)).

##### Error Responses

An error response has an HTTP status and a JSON body `{ "error": { "code": <HTTP status, number>, "message": <string> } }`.

| Status | When |
| --- | --- |
| 400 | A parameter is malformed or out of range: a non-numeric id, an unknown enum name or a numeric enum code, a datetime not in UTC, a digest that is not valid base64 or does not have the length the method requires, a `limit` outside the method's range, an unknown `sort` value, a cursor that does not match the request, mutually exclusive parameters given together, a required parameter missing, an unknown query parameter. An `At-Block-Height` that is not a positive integer, is lower than the initial height of the earliest indexed segment or is greater than the last processed block. A request that the node refuses as invalid when the indexer proxies it, with the node's message |
| 404 | A Get, a history, or a method on a keyed entity names a key for which no entry exists at or before the response block. A deleted entry is not a 404: it is returned as a tombstone with HTTP 200. A list method answers an empty array when nothing matches its filters; it answers 404 only when a parameter it requires names an entity that does not exist, and states so |
| 503 | The indexer cannot answer: it is not running (see [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status)), it has not yet processed the initial height, or its storage is unavailable. The response SHOULD carry a `Retry-After` header |

Methods state their own additional cases. A field served from the node ([Chain-Proxied Fields](#chain-proxied-fields)) never causes an error status: when the node cannot answer for the response block (state pruned on a node that is not an archive node, node unreachable), or holds no such entry at that block, the field is `null` and the response is HTTP 200. A method whose whole result is proxied ([Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries)) returns `null` for its result field with HTTP 200 when the node cannot answer; when the node answers NotFound for an entry the request names, the response is HTTP 404 with the node's message.

Note: open point, verifiable-trust-vpr-spec#204 item 2.

##### Shared Objects

The objects below are used by several methods. A method that returns one of them references it here and does not redefine it. Value encodings follow [Encodings](#encodings): 64-bit integers (ids, amounts, heights) are decimal strings, `uint32` values and indexer-computed counters are JSON numbers, decimals are strings with 18 fractional digits, timestamps are RFC 3339 UTC with whole seconds and `Z`, durations are `"<seconds>s"`, bytes are standard base64.

Absent ids. An on-chain field that the node stores as `0` for "none" keeps the node rendering `"0"` in the entity that carries it (`validator_accreditation_id`, `sponsor_corporation_id`). A record that the indexer builds from an event (exchange record, digest anchoring, mint, sponsor failure) renders an id that the event omits as `null`: the node omits optional id attributes equal to `0` (`issuer_accreditation_id`, `issuer_vs_id`, `verifier_accreditation_id`, `verifier_vs_id`, `vua_issuer_accreditation_id`). The `attributes` of an [ActivityItem](#activityitem) stay as emitted, without the omitted keys. Indexer-derived optional references are `null` when absent.

###### Coin

An amount of one denomination.

| Field | Type | Description |
| --- | --- | --- |
| `denom` | string | Denomination, e.g. `uvna` |
| `amount` | string | Integer amount in base units of `denom`, decimal string |

A list of coins is a JSON array of `Coin`, sorted by `denom`, with no zero entry. An empty list is `[]`.

Node events carry amounts in three forms. The indexer MUST convert each to `Coin`:

- a coins string (`100uvna,5uusdc`): one `Coin` per element;
- a single coin string (`0uvna` included): one `Coin`, a zero amount kept where the field is a single coin;
- a bare integer, always in the native denom: `deposit` (co, ec, vs), `amount` and `repay_amount` (td), `council_payout`, `foundation_payout`, `burned` and `validator_payout` (ds), `tokens` (poa). These become `{ "denom": "uvna", "amount": "<n>" }`.

The literal `0` of the de attributes `fee_allowance_total` and `former_fee_allowance_total` means an empty list.

Fiat values (`fiat_cost`, `unrepaid_fiat`, `minted_fiat`, `fiat_value`, budgets of ds params) are decimals in minor units of `main_fiat_currency`, never `Coin`.

###### VidRef

A reference to a verifiable service entry, with the identifier it held at a given block.

| Field | Type | Description |
| --- | --- | --- |
| `vs_id` | string | `VerifiableService.id` |
| `vid` | string | The entry's identifier at the block the enclosing object describes *(indexer-computed)* |
| `corporation_id` | string | `VerifiableService.corporation_id`, the owner of the entry |

For an object that describes current state, the block is the response block. For a record built from an event (exchange record, `ActivityItem`, anchoring), the block is the block of that event: `vid` is the identifier the entry held then, even if it has rotated since. Top-level entity objects that carry an on-chain `vs_id` (verifiable service, corporation, ecosystem, accreditation, digest, participation deposit, mint) carry the derived `vid` next to it, under the same rule; nested keys and references do not.

###### ValidatorRef

A validator of the council-run validator set.

| Field | Type | Description |
| --- | --- | --- |
| `account` | string | Operator account, bech32 `verana1…`, lower case |
| `valoper` | string | The same address bytes, bech32 `veranavaloper1…` |
| `corporation_id` | string \| null | The corporation whose `policy_address` equals `account`, or `null` |

The node names a validator in several forms. The indexer MUST normalise each to `ValidatorRef`:

- poa `add_validator.validator` and `remove_validator.validator`: the message's `validator_address`, an account address as the signer wrote it;
- ds `pay_validator.validator`: the operator bytes as an account address;
- staking `create_validator.validator`, `complete_unbonding.validator`, ds genesis `validator_blocks[].validator_address`: a `valoper` address;
- x/slashing `slash.jailed` and `slash.address`: a consensus address (`veranavalcons1…`), mapped to the operator through the consensus public key of the decoded `MsgAddValidator.pubkey` or of the genesis validator.

Filters that take a validator accept either form.

###### DeletedMarker

Fields added to every entity that the chain can delete or replace (see [Deleted and Expired Entries](#deleted-and-expired-entries)).

| Field | Type | Description |
| --- | --- | --- |
| `deleted` | boolean | `true` when the entry no longer exists at the response block |
| `deleted_at` | timestamp \| null | When the entry ended |
| `deleted_height` | string \| null | First block at which the node treats the entry as absent |
| `swept_height` | string \| null | Block of the expiry sweep event that removed the entry from state; `null` when no sweep applies, before the sweep runs, and after an `expire_*_skipped` |
| `end_reason` | enum \| null | How the entry ended (table in [Deleted and Expired Entries](#deleted-and-expired-entries)) |

All five are *(indexer-computed)*. On a live entry `deleted` is `false` and the other four are `null`.

Entities that expire by time without being deleted carry instead `expired` (boolean, *indexer-computed*), defined per entity in [Deleted and Expired Entries](#deleted-and-expired-entries).

###### TrustDepositSummary

The trust deposit of a corporation, as returned inside other objects (corporation, VT `corporation`).

| Field | Type | Description |
| --- | --- | --- |
| `corporation_id` | string | Key |
| `tu` | string (decimal) | Trust units, net of network debt |
| `fiat_cost` | string (decimal) | Cost basis, minor fiat units |
| `fiat_value` | string (decimal) | `tu` × `tu_peg_value` *(indexer-computed)* |
| `tu_peg_value` | string (decimal) | The trust unit peg value in force at the response block |
| `unrepaid_slash` | string (decimal) | Open network debt, in trust units |
| `unrepaid_fiat` | string (decimal) | Open network debt, minor fiat units |
| `slash_count` | number | Network slashes |
| `excluded` | boolean | Corporation exclusion |
| `barred` | boolean | `unrepaid_slash > 0` or `excluded` *(indexer-computed)* |

When the corporation has no `TrustDeposit` entry, the summary is `null`. `fiat_value` is the only value the indexer derives from trust units; it is rounded down to 18 fractional digits. The peg in force at a time T is the `tu_peg_value` of the last block whose time is at or before T.

###### ParticipationSummary

The `ParticipationTrustDeposit` of a participation (`vs_id`, `schema_id`, `role`), as returned inside other objects (accreditation, VT results).

| Field | Type | Description |
| --- | --- | --- |
| `vs_id` | string | Key |
| `schema_id` | string | Key |
| `role` | enum | Key, `AccreditationRole` name (`ISSUER`, `VERIFIER`, `ISSUER_GRANTOR`, `VERIFIER_GRANTOR`, `ECOSYSTEM`, `HOLDER`) |
| `corporation_id` | string | Owner of `vs_id` *(indexer-computed)* |
| `ecosystem_id` | string | Ecosystem of `schema_id` *(indexer-computed)* |
| `tu` | string (decimal) | Trust units |
| `fiat_cost` | string (decimal) | Cost basis, minor fiat units |
| `fiat_value` | string (decimal) | `tu` × `tu_peg_value` *(indexer-computed)* |
| `unrepaid_slash` | string (decimal) | Open ecosystem debt, in trust units |
| `unrepaid_fiat` | string (decimal) | Open ecosystem debt, minor fiat units |
| `slash_count` | number | Ecosystem slashes |
| `excluded` | boolean | Participation exclusion |
| `barred` | boolean | `unrepaid_slash > 0` or `excluded` *(indexer-computed)* |
| `accreditation_ids` | string[] | Entries listed by the participation, as stored on chain |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason` | | [DeletedMarker](#deletedmarker) |

When the participation has never had a deposit, the summary is `null`.

###### ActivityItem

One change to one entity, produced from one event (with the changes the indexer infers from it) or from genesis. Every history method, [List Changes](#idx-indexer-qry-5-list-changes) and the indexer event feed use it. An event that changes several entities produces one item per entity.

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer-assigned row id, unique and increasing in processing order; the pagination cursor |
| `origin` | enum | `TX`, `PROPOSAL`, `END_BLOCK` or `GENESIS` (see [Event Map](#event-map)) |
| `height` | string | Block height |
| `time` | timestamp | Block time |
| `tx_hash` | string \| null | Hex, upper case; `null` for `END_BLOCK` and `GENESIS` |
| `msg_index` | number \| null | Index of the top-level message in the transaction; `null` for `END_BLOCK` and `GENESIS`, and for transaction events outside any message (the x/feegrant events of the fee deduction) |
| `proposal_id` | string \| null | The executed group proposal, for `PROPOSAL` |
| `msg` | string \| null | Short name of the message that caused the change (`MsgSlashParticipationTrustDeposit`), the inner message for an authz or proposal execution; `null` for `END_BLOCK` and `GENESIS`, and for transaction events outside any message |
| `msg_type_url` | string \| null | Full type URL of the same message (`/verana.ac.v1.MsgSlashParticipationTrustDeposit`) |
| `message` | object \| null | The decoded message in proto JSON, from the transaction body, the unwrapped authz message, or the proposal's `msg` attribute |
| `signer` | string \| null | The message's signer: its `signer`, `authority` or `validator_address` field; the executing group policy for `PROPOSAL` |
| `corporation_id` | string \| null | The acting corporation: the one named by the message's `corporation` field, or whose `policy_address` signs or executes it; `null` for the council and for `END_BLOCK` and `GENESIS` items |
| `event` | object \| null | `{ "module": string, "type": string }` of the event that produced the item, as emitted; `null` for `GENESIS` |
| `attributes` | object | The event's attributes as emitted, key to string value, without `module`, `msg`, `msg_index` and `mode`; `{}` for `GENESIS` |
| `entity_type` | enum | Entity changed (list below) |
| `entity_key` | string | Key of the entity (formats below) |
| `changes` | object | The response fields of the entity that this item sets, with their values after the item, in the entity's response encoding. For a deletion, the [DeletedMarker](#deletedmarker) fields. For `GENESIS`, the full seeded state |

`event.module` is the event's `module` attribute. The poa events and the SDK events carry none: the indexer sets `poa`, `group`, `feegrant`, `bank`, `staking` or `slashing`. `msg` and `msg_type_url` never name a message that the node did not process: end-block and genesis changes have none, and the indexer MUST NOT invent one.

`entity_type` values and `entity_key` formats:

| `entity_type` | `entity_key` |
| --- | --- |
| `VERIFIABLE_SERVICE` | `<vs_id>` |
| `CORPORATION` | `<corporation_id>` |
| `ECOSYSTEM` | `<ecosystem_id>` |
| `GOVERNANCE_FRAMEWORK_VERSION` | `<gfv_id>` |
| `GOVERNANCE_FRAMEWORK_DOCUMENT` | `<gfd_id>` |
| `ECOSYSTEM_ACCEPTANCE` | `<ecosystem_id>/<corporation_id>` |
| `CREDENTIAL_SCHEMA` | `<schema_id>` |
| `ACCREDITATION` | `<accreditation_id>` |
| `PARTICIPATION_TRUST_DEPOSIT` | `<vs_id>/<schema_id>/<role>`, role as enum name, e.g. `7/3/HOLDER` |
| `TRUST_DEPOSIT` | `<corporation_id>` |
| `ECOSYSTEM_BAR` | `<ecosystem_id>/<corporation_id>` |
| `DIGEST` | `<digest>`, standard base64 |
| `EXCHANGE_RECORD` | `<row id>` of the record |
| `DELEGATE_AUTHORIZATION` | `<corporation_id>/<delegate>` |
| `FEE_GRANT` | `<grantor_corporation_id>/<grantee>` |
| `SPONSORSHIP` | `<sponsor_corporation_id>/<sponsored_corporation_id>` |
| `SPONSOR_FAILURE` | `<row id>` of the record |
| `EXCHANGE_RATE` | `<xr_id>` |
| `EXCHANGE_RATE_AUTHORIZATION` | `<xr_id>/<feeder>` |
| `EPOCH` | `<epoch>` |
| `MODULE_PARAMS` | `<module>` (`ac`, `cs`, `ds`, `gf`, `td`, `vs`, `xr`) |
| `NETWORK_GOVERNANCE` | `network` |
| `GROUP` | `<group_id>` |
| `GROUP_PROPOSAL` | `<proposal_id>` |
| `VALIDATOR` | `<account>` |

###### VT Summary Envelope

The `trust_data` field that some methods add to an object that carries a `vs_id` is a resolver result for the current identifier of that entry. Its field names are camelCase, as all resolver payloads; value encodings are those of this document. Its fields are the core fields of the [Resolve](#idx-vt-qry-1-resolve) response under the same names and types (schema [`response.schema.json`](./schemas/v5/vt/response.schema.json), `$defs/TrustData`).

| Field | Type | Description |
| --- | --- | --- |
| `did` | string | The DID evaluated: the entry's `vid` at the response block |
| `vsId` | string | The entry |
| `corporationId` | string | Owner of the entry |
| `match` | enum \| null | `CURRENT`, `FORMER`, or `null` when the DID matches no entry at the evaluated time (see [Identifier History and Matching](#identifier-history-and-matching)). Always `CURRENT` in `trust_data`, which evaluates the entry's current identifier |
| `transitionUntil` | timestamp \| null | End of the transition window when `match` is `FORMER` |
| `trusted` | boolean | Overall result of the resolution |
| `evaluatedAtTime` | timestamp | Evaluated time: the response block's time |
| `evaluatedAtBlock` | string | The response block |
| `expiresAtTime` | timestamp \| null | Earliest time at which the result can change without an event |
| `credentials` | array | `trust_data=full` only: the per-credential results, the `credentials` array of the Resolve response |

`trust_data=summary` returns every field except `credentials`. `trust_data=full` returns them all.

##### Deleted and Expired Entries

The chain keeps current state only: it deletes entries that end. The indexer keeps them. A Get on a deleted entry MUST return its last state with the [DeletedMarker](#deletedmarker) fields set and HTTP 200. A Get returns 404 only when no entry with that key exists at or before the requested block. With `At-Block-Height` H, an entry is live when it was created at or before H and its `deleted_height` is null or greater than H. List methods MUST exclude deleted entries unless `include_deleted=true`.

A Get by a key the chain can reuse (a digest, a participation key, a composite key) returns the live entry when one exists, else the latest deleted one.

`end_reason` per entity:

| Entity | `end_reason` | Signal | `deleted_at` |
| --- | --- | --- | --- |
| `Accreditation` | `REVOKED` | `revoke_accreditation` that is not part of a slash batch | Block time |
| | `SLASHED` | `revoke_accreditation` following `slash_participation_trust_deposit` in the same `(tx, msg_index)` batch, for an entry of the slashed participation | Block time |
| | `EXPIRED` | A `VALIDATED` entry reaching `effective_until`, whatever the sweep does; or `withdraw_onboarding_request` with `outcome` = `deleted` for an entry whose `effective_from` is set | `effective_until` |
| | `WITHDRAWN` | `withdraw_onboarding_request` with `outcome` = `deleted` for an entry whose `effective_from` is null | Block time |
| `Digest` | `EXPIRED` | Reaching `expires`, whatever the sweep does | `expires` |
| `ParticipationTrustDeposit` | `EMPTIED` | Inferred, see below | Block time |
| `EcosystemBar` | `CLEARED` | `bar_change` = `removed` for its last participation | Block time |
| `DelegateAuthorization` | `REVOKED` | `revoke_delegate_authorization` | Block time |
| | `REPLACED` | `grant_delegate_authorization` for a key that holds a live entry | Block time |
| `FeeGrant` (`DELEGATE`, `VS_ACCOUNT`) | `REVOKED` | `revoke_fee_allowance` | Block time |
| | `REPLACED` | `grant_fee_allowance` for a key that holds a live entry | Block time |
| `FeeGrant` (`SPONSORSHIP`) | `REVOKED` | `revoke_sponsorship` of a sponsorship with `covers_fees` | Block time |
| `Sponsorship` | `REVOKED` | `revoke_sponsorship` | Block time |
| `ExchangeRateAuthorization` | `REVOKED` | `revoke_exchange_rate_authorization` | Block time |
| | `REPLACED` | `grant_exchange_rate_authorization` for a key that holds a live entry | Block time |
| Any entity above | `GENESIS_REMOVED` | Live in the indexer's state after block `initial_height` − 1 and absent from the exported genesis that restarts the chain ([Genesis and restarts](#genesis-and-restarts)) | `genesis_time` |

A `REPLACED` entry is kept as a deleted row; the new grant is a new row under the same key. A sponsorship grant on an existing key raises it and is an update, not a replacement; the `SPONSORSHIP` fee grant of that key is updated in place with it. The x/feegrant events (`set_feegrant`, `revoke_feegrant`) change only `allowance_present`, never `end_reason`. `Corporation`, `VerifiableService`, `Ecosystem`, `GovernanceFrameworkVersion`, `GovernanceFrameworkDocument`, `EcosystemAcceptance`, `CredentialSchema`, `TrustDeposit`, `ExchangeRate`, exchange records and epochs are never deleted.

Rules:

1. **Due entries.** The node treats a `VALIDATED` accreditation whose `effective_until` is at or before the block time, and a digest whose `expires` is, as absent, before its end-block sweep deletes it. The sweep handles at most 1,000 entries per block, oldest first, and can fail for good (`expire_accreditation_skipped`, `expire_digest_skipped`), leaving the entry stored. The indexer MUST end the entry at `effective_until` (digest: `expires`) regardless: `deleted_height` is the first block whose time is at or after it, `swept_height` is the block of the `expire_*` event, `null` until then and `null` for good after a skipped sweep. Note: open point, verifiable-trust-vpr-spec#201 items 3 and 5.
2. **Ends set in the past.** When a message sets an `effective_until` already reached (`set_accreditation_effective_until`, `validate_onboarding` of a renewal), `deleted_at` is that `effective_until` and `deleted_height` is the block of that message. Note: open point, verifiable-trust-vpr-spec#201 items 4 and 8.
3. **Pending renewals.** A `PENDING` renewal (`onboarding_state` `PENDING`, `effective_from` set) is not swept: it stays listed past `effective_until` until it is validated, withdrawn or revoked.
4. **Participation deposits.** The node deletes a `ParticipationTrustDeposit` with no event whenever it is empty: `accreditation_ids` empty, `tu`, `fiat_cost` and `unrepaid_slash` zero, `slash_count` zero, and `excluded` false. After applying each batch that changes a participation (an accreditation deletion, `set_participation_exclusion` lifting an exclusion), the indexer MUST test that predicate and mark the deposit deleted with `end_reason` `EMPTIED`. `unrepaid_fiat` is not part of the test. An accreditation that ends by time leaves `accreditation_ids` when its `expire_accreditation` event is processed, as on chain, and never after a skipped sweep. Note: open point, verifiable-trust-vpr-spec#199 item 23.
5. **Time-expired entries that stay stored.** These carry `expired` *(indexer-computed)* and are never marked deleted by time:
   - `DelegateAuthorization`, `Sponsorship`, `FeeGrant`: `expiration` set, at or before the evaluated time, and `period` null (with a `period`, the next use starts a new cycle);
   - `ExchangeRateAuthorization`: `expiration` at or before the evaluated time;
   - `ExchangeRate`: `expires` at or before the evaluated time.

##### Accreditation State

The indexer derives `accreditation_state` for every `Accreditation` entry it returns, at the evaluated time T (the time of the response block). It is a response field and a list filter. It is *(indexer-computed)* and distinct from the on-chain `onboarding_state` (`PENDING`, `VALIDATED`).

Terms, as the VPR defines them:

- participation barred: its [ParticipationTrustDeposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#participationtrustdeposit) has `unrepaid_slash > 0` or `excluded`; no deposit means not barred;
- corporation barred: the [TrustDeposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#trustdeposit) of the owner of `vs_id` has `unrepaid_slash > 0` or `excluded`; no entry means not barred;
- [barred](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:barred): the participation or the corporation is barred;
- window open at T: `effective_from` set and at or before T, and `effective_until` null or after T (the window condition of an [active accreditation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:active-accreditation)).

An [EcosystemBar](https://verana-labs.github.io/verifiable-trust-vpr-spec/#ecosystembar) refuses acts only ([BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)). It MUST NOT feed `accreditation_state`, `active`, `recognized` or `excluded_above`.

`accreditation_state`, first matching row:

| Priority | State | Condition at T |
| --- | --- | --- |
| 1 | `REVOKED`, `SLASHED`, `WITHDRAWN`, `EXPIRED`, `GENESIS_REMOVED` | The entry is deleted: its `end_reason` |
| 2 | `PENDING` | `effective_from` is null |
| 3 | `EXPIRED` | `effective_until` set and at or before T (a stored pending renewal, rule 3 above) |
| 4 | `BARRED` | Barred |
| 5 | `FUTURE` | `effective_from` after T |
| 6 | `ACTIVE` | Otherwise: the window is open and nothing is barred |

The state is reversible: a repayment or a lifted exclusion returns a `BARRED` entry to `ACTIVE` or `FUTURE`.

Flags, each *(indexer-computed)* and evaluated at T:

| Flag | Definition |
| --- | --- |
| `renewal_pending` | `onboarding_state` is `PENDING` and `effective_from` is set |
| `active` | [Active accreditation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:active-accreditation): live, window open, not barred. Equal to `accreditation_state` = `ACTIVE` |
| `recognized` | [Recognized](https://verana-labs.github.io/verifiable-trust-spec/#term:recognized) for trust resolution: live, window open, and neither the participation nor the corporation `excluded`. A slash debt does not matter |
| `excluded_above` | Some validator up the entry's tree has an excluded participation or an excluded corporation ([TR-12](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)) |

The walk for `excluded_above` follows `validator_accreditation_id` from the entry's validator upward, through live and deleted entries (a deleted entry keeps its participation key and validator), and stops at an entry with no validator or at an id already visited. Each visited entry contributes its participation's `excluded` and its corporation's `excluded` at T. The entry's own flags are not part of `excluded_above`. Note: open point, verifiable-trust-vpr-spec#201 item 17.

##### Identifier History and Matching

The VPR stores only the current `vid` of a verifiable service entry. The indexer MUST keep the identifier history from events and genesis, because trust resolution matches a DID against it ([TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), [transition window](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:transition-window)).

###### Identifier history

`vid_history`, one row per (identifier, entry) holding:

| Field | Type | Description |
| --- | --- | --- |
| `vid` | string | The identifier, exact string |
| `vs_id` | string | The entry |
| `acquired_at` | timestamp | When the entry acquired it |
| `acquired_height` | string | Block where it acquired it |
| `replaced_at` | timestamp \| null | When a rotation replaced it; `null` while current |
| `replaced_height` | string \| null | Block of that rotation |
| `transition_until` | timestamp \| null | End of the transition window, from the rotation event |

Sources:

- genesis `verifiable_services[]`: a row with `acquired_at` = the entry's `created`;
- `create_corporation` (`vs_id`, `vid`) and `register_verifiable_service` (`vs_id`, `vid`): a row with `acquired_at` = `now`;
- `rotate_verifiable_identifier` (`vs_id`, `former`, `vid`, `transition_until`, `now`): closes the row of `former` (`replaced_at` = `now`, `transition_until`) and opens a row for `vid`.

`ecosystem_vs_history`, one row per (ecosystem, entry) period:

| Field | Type | Description |
| --- | --- | --- |
| `ecosystem_id` | string | The ecosystem |
| `vs_id` | string | The entry that identified it |
| `from` | timestamp | Start |
| `from_height` | string | Block of the start |
| `until` | timestamp \| null | When a move replaced it; `null` while current |
| `until_height` | string \| null | Block of that move |
| `transition_until` | timestamp \| null | End of the transition window, from the move event |

Sources: genesis `ecosystems[]` (`from` = `created`); `create_ecosystem` (the `vs_id` comes from the decoded message, the event has none); `update_ecosystem` (`former_vs_id`, `vs_id`, `transition_until`, `now`). An ecosystem move keeps the former entry's identifier *at the block of the move* acceptable for the ecosystem during the window.

A change of `Corporation.vs_id` (`update_corporation`) has no transition window; it is part of the corporation's history only.

Identifiers are compared as exact, case-sensitive strings, as the chain compares them. Any normalisation is for search only. Note: open point, verifiable-trust-vpr-spec#202 item 3.

###### DID lookup

A lookup of a DID d at the evaluated time T returns every entry that matches, each as a `VidMatch`:

| Field | Type | Description |
| --- | --- | --- |
| `vs_id` | string | The entry |
| `corporation_id` | string | Its owner |
| `vid` | string | d |
| `current_vid` | string | The entry's identifier at T |
| `match` | enum | `CURRENT` when d is the entry's identifier at T; `FORMER` when d was replaced at or before T and T is before its `transition_until` |
| `acquired_at`, `acquired_height`, `replaced_at`, `replaced_height`, `transition_until` | | From the `vid_history` row |

A former identifier whose window has closed matches nothing and is not returned by a lookup; the identifier history method returns it. During a window, one string can match a `FORMER` entry and a `CURRENT` entry at once: the lookup returns both.

###### Matching per credential

The resolver applies [TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) to each credential with the rows of the lookup:

- **Anchored schemas** (`DIGEST`, `REVOCABLE_DIGEST`), effective issuance time t: d matches entry X when d is X's current identifier with `acquired_at` at or before t; or d is a former identifier of X with `acquired_at` at or before t, t before `replaced_at`, and T before `transition_until`.
- **`NO_DIGEST` schemas**: d matches X when it is X's current identifier, except that an identifier X acquired while another entry's window for it is open matches X only once that window has closed; or d is a former identifier of X and T is before its `transition_until`.
- An ecosystem matches d when d matches its `vs_id` at T, or when its `ecosystem_vs_history` shows a move with T before `transition_until` and d was the former entry's identifier at the block of the move.

###### Channel rule

For starting an exchange and acting on its first message ([VT-PROTO-8](https://verana-labs.github.io/verifiable-trust-spec/#vt-proto-verifiable-trust-protocol)) and for a channel ([VT-CHAN-5](https://verana-labs.github.io/verifiable-trust-spec/#vt-chan-trusted-channels)), only the `CURRENT` match counts. The Verana TRQP profile applies the same rule to TRQP `entity_id` and `authority_id` ([TRQP identifier matching](#trqp-identifier-matching)). A `FORMER` match serves only to complete or resume an exchange begun before the replacement, and only while no `CURRENT` match exists for d.

##### Event Map

The indexer builds every entity, history and derived field from the node's events together with the decoded transaction messages and the genesis state. It never diffs ledger state. Event types repeat across modules (`close_epoch` in td and ds, `update_module_parameters` in six modules), so events are identified by (`module`, `type`). poa events carry no `module` attribute and are identified as (`poa`, type). SDK events are identified by type.

The names, attributes and formats in this section are those of verana-node main at the commit this specification is written against. Where an event lacks a key or a value, the map states where the indexer takes it from.

###### Event Origin

| `origin` | When |
| --- | --- |
| `GENESIS` | State seeded from the genesis `app_state`, before the first block, for the first genesis and an exported one alike. No VPR genesis emits events |
| `TX` | Events of a transaction message, including the module-call events it causes (`mint_trust_units`, `grant_fee_allowance`, …) and the messages of an `authz` `MsgExec` |
| `PROPOSAL` | Events of a message executed by a group proposal (corporation or council), re-emitted by x/group in the transaction that executes it, before `cosmos.group.v1.EventExec`; `proposal_id` from that `EventExec` |
| `END_BLOCK` | Events with `mode` = `EndBlock`: expiry sweeps, epoch boundaries |

No VPR module emits events at BeginBlock.

###### Event Batches

baseapp adds `msg_index` to every event of a transaction message. The indexer MUST process events per `(tx, msg_index)` batch, in emission order, and end-block events in emission order after the block's transactions. Inside a batch, child events come before the event that carries the entity id (group, bank and de events before `create_corporation`; `mint_trust_units` before `validate_onboarding`), except two trailing cases: the `revoke_accreditation` cascade after `slash_participation_trust_deposit`, and `expire_digest` after `credential_issuance`.

On the signed path an event carries keys and computed values only: the other parameters are in the transaction message (`message.action` gives its type URL). The exception is a message whose signer is the corporation's own policy address, executed through an `authz` `MsgExec`: its events carry `msg` as on the proposal path. Origin follows the transaction (`TX`), not the presence of `msg`. On the proposal path the proposal is pruned after it runs; the `msg` attribute (proto JSON) is then the only record of the parameters. The indexer MUST decode transaction messages and capture proposal messages from `MsgSubmitProposal` when `cosmos.group.v1.EventSubmitProposal` is emitted.

**Several messages in one batch.** An `authz` `MsgExec`, a `cosmos.group.v1.MsgExec`, and a `MsgSubmitProposal` or `MsgVote` with `exec` = `EXEC_TRY` that executes a proposal, run several inner messages under one `msg_index`, with no `message` event per inner message. The indexer MUST split the batch:

1. List the inner messages in order: the `msgs` of the authz `MsgExec`, or the captured messages of the proposal.
2. Walk the batch's events in order. Events before a closing event belong to the message that closing event closes. The closing event of a VPR message is the event whose Source in the [table](#event-table) is that message, with the same entity key as the decoded message.
3. A closing event closes the first remaining inner message with the same type URL and key. Inner messages skipped on the way emitted nothing (a no-op: `update_corporation`, `update_ecosystem`, `update_verifiable_service` to the same value, `store_digest` on a live digest, a second `revoke_digest`).
4. The trailing events of a message (the `revoke_accreditation` events of the slashed participation, `expire_digest` of the same digest) stay with it.
5. Inner messages outside the VPR modules close on their own SDK event when they emit one (`cosmos.group.v1.EventUpdateGroup` for `MsgUpdateGroupMembers`, …); other events left unassigned belong to the batch, with `msg` null.

An execution is all or nothing: a failed proposal or authz execution leaves no events of its messages.

###### Event table

Notation for the key source: *attr* = an attribute of the event; *msg* = the decoded message (transaction body, unwrapped authz message, or proposal `msg`); *state* = the indexer's state before the batch at that height. "Module call" events take the origin of the message that causes them.

**ac**: type URL prefix `/verana.ac.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `start_onboarding` | `MsgStartOnboarding` | TX, PROPOSAL | `ACCREDITATION` created (`PENDING`); `PARTICIPATION_TRUST_DEPOSIT` created or id added | attr `accreditation_id`, `vs_id`, `schema_id`, `role`, `validator_accreditation_id`, `onboarding_fees`, `onboarding_deposit`, `onboarding_funding_account` (when present), `now`. Validation, issuance and verification fees, `vua_reward_rate`: msg |
| `renew_onboarding` | `MsgRenewOnboarding` | TX, PROPOSAL | `ACCREDITATION` (`onboarding_state` → `PENDING`) | attr `accreditation_id`; participation: state |
| `validate_onboarding` | `MsgValidateOnboarding` | TX, PROPOSAL | `ACCREDITATION` (→ `VALIDATED`, window) | attr `accreditation_id`, `effective_from`, `effective_until`, `onboarding_exp`, `validator_fees`, `validator_funding_account` (when present), `validator_deposit`, `applicant_deposit`, `now`. Fees, discounts, `onboarding_summary_digest`: msg. Participation: state |
| `withdraw_onboarding_request` | `MsgWithdrawOnboardingRequest` | TX, PROPOSAL | `ACCREDITATION` deleted (`outcome` = `deleted`) or back to `VALIDATED` (`validated`); `PARTICIPATION_TRUST_DEPOSIT` (may be emptied) | attr `accreditation_id`, `vs_id`, `schema_id`, `role`, `outcome` |
| `create_root_accreditation` | `MsgCreateRootAccreditation` | TX, PROPOSAL | `ACCREDITATION` created (`ECOSYSTEM`, `VALIDATED`); `CREDENTIAL_SCHEMA` (`root_accreditation_ids`); `PARTICIPATION_TRUST_DEPOSIT` | attr `accreditation_id`, `schema_id`, `vs_id`, `now`. `effective_from`: attr when defaulted, else msg. `effective_until`, fees: msg |
| `self_create_accreditation` | `MsgSelfCreateAccreditation` | TX, PROPOSAL | `ACCREDITATION` created (`VALIDATED`); `PARTICIPATION_TRUST_DEPOSIT` | attr `accreditation_id`, `schema_id`, `role`, `validator_accreditation_id`, `vs_id`, `now`. `effective_from` as above. `effective_until`, fees: msg |
| `set_accreditation_effective_until` | `MsgSetAccreditationEffectiveUntil` | TX, PROPOSAL | `ACCREDITATION` (`effective_until`) | attr `accreditation_id`, `effective_until` |
| `revoke_accreditation` | `MsgRevokeAccreditation`; module call of `MsgSlashParticipationTrustDeposit` (trailing) | TX, PROPOSAL | `ACCREDITATION` deleted (`REVOKED` or `SLASHED`); `PARTICIPATION_TRUST_DEPOSIT` (id removed, may be emptied); `CREDENTIAL_SCHEMA` (root removed, for `ECOSYSTEM`) | attr `accreditation_id`, `schema_id`, `role`, `vs_id`. `onboarding_fees`, `onboarding_deposit` only when a pending renewal was refunded |
| `slash_participation_trust_deposit` | `MsgSlashParticipationTrustDeposit` | TX, PROPOSAL | `PARTICIPATION_TRUST_DEPOSIT`; `TRUST_DEPOSIT`; `ECOSYSTEM_BAR` when `bar_change` is present | attr `vs_id`, `schema_id`, `role`, `corporation_id`, `tu_amount`, `slashed_fiat`, `exclude`; `ecosystem_id` + `bar_change` when the bar list changed |
| `set_participation_exclusion` | `MsgSetParticipationExclusion` | TX, PROPOSAL | `PARTICIPATION_TRUST_DEPOSIT` (`excluded`; created on exclude, may be emptied on lift); `ECOSYSTEM_BAR` when `bar_change` is present | attr `vs_id`, `schema_id`, `role`, `excluded`. `corporation_id` only with a bar change, else state (owner of `vs_id`) |
| `trigger_resolver` | `MsgTriggerResolver` | TX, PROPOSAL | `VERIFIABLE_SERVICE` (no field change; resolver trigger) | attr `vs_id`, `vid`, `accreditation_id` (id form only); corporation: state |
| `credential_issuance` | `MsgRecordCredentialIssuance` | TX | `EXCHANGE_RECORD` created; `DIGEST` created under `REVOCABLE_DIGEST` when no live entry exists (`vs_id` = payer, `schema_id`, `expires` = `credential_valid_until`) | attr `exchange_id`, `schema_id`, `issuer_accreditation_id` or `issuer_vs_id`, `vua_issuer_accreditation_id`, `credential_digest`, `credential_valid_until`, `now`. Payer `vs_id`: `issuer_vs_id`, else state `vs_id` of `issuer_accreditation_id`. Signer: msg `signer` |
| `credential_presentation` | `MsgRecordCredentialPresentation` | TX | `EXCHANGE_RECORD` created | attr `exchange_id`, `schema_id`, `verifier_accreditation_id` or `verifier_vs_id`, `issuer_accreditation_id` or `issuer_vs_id`, `vua_issuer_accreditation_id`, `presentation_digest`, `now`. Payer `vs_id`: `verifier_vs_id`, else state `vs_id` of `verifier_accreditation_id`. Signer: msg `signer` |
| `expire_accreditation` | ac end-block sweep | END_BLOCK | `ACCREDITATION` (`swept_height`; already ended at `effective_until`); `PARTICIPATION_TRUST_DEPOSIT`; `CREDENTIAL_SCHEMA` for a root | attr `accreditation_id`, `vs_id`, `schema_id`, `role`, `effective_until` |
| `expire_accreditation_skipped` | ac end-block sweep, failed delete | END_BLOCK | `ACCREDITATION` (stays stored, ended at `effective_until`, `swept_height` null) | attr `accreditation_id`, `error` |
| `update_accreditation_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `ac` | msg |

The two exchange events never carry `msg`: the node refuses them on the group path, so they always come from a transaction signed by a VS account.

**co**: `/verana.co.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_corporation` | `MsgCreateCorporation` | TX, PROPOSAL | `CORPORATION` created; `VERIFIABLE_SERVICE` created (the corporation's own entry, no `register_verifiable_service`); `GOVERNANCE_FRAMEWORK_VERSION` 1 and `GOVERNANCE_FRAMEWORK_DOCUMENT` created (no gf event); `GROUP` | attr `corporation_id`, `policy_address`, `accepted_ngf_version`, `vs_id`, `vid`, `vs_account`, `gfv_id`, `gfd_id`, `deposit`, `now`. `language`, members, decision policy, `doc_url`, `doc_digest_sri`, VS account terms: msg. Group id: preceding `cosmos.group.v1.EventCreateGroup` |
| `update_corporation` | `MsgUpdateCorporation` | TX, PROPOSAL | `CORPORATION` (`vs_id`) | attr `corporation_id`, `former_vs_id`, `vs_id` |
| `set_sponsor` | `MsgSetSponsor` | PROPOSAL | `CORPORATION` (`sponsor_corporation_id`) | attr `corporation_id`; the sponsor id (0 = cleared): msg `sponsor_corporation_id` |

`MsgUpdateParams` of co is always refused and emits nothing.

**cs**: `/verana.cs.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_credential_schema` | `MsgCreateCredentialSchema` | TX, PROPOSAL | `CREDENTIAL_SCHEMA` created | attr `schema_id`, `json_schema`, `now`; `credential_anchoring` only when defaulted. `ecosystem_id` and every other field: msg |
| `update_credential_schema` | `MsgUpdateCredentialSchema` | TX, PROPOSAL | `CREDENTIAL_SCHEMA` | attr `schema_id` and the full post-update values: the five `*_accreditation_validity_period` (days), `presentation_validity_period` (seconds), `verifier_credential_schema_ids` (comma-joined; absent = empty list) |
| `archive_credential_schema` | `MsgArchiveCredentialSchema` | TX, PROPOSAL | `CREDENTIAL_SCHEMA` (`archived`) | attr `schema_id`; direction: msg `archive` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `cs` | msg |

**de**: `/verana.de.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `grant_delegate_authorization` | `MsgGrantDelegateAuthorization` | TX, PROPOSAL | `DELEGATE_AUTHORIZATION` created, or replaced (`accepted_cgf_version` carried over) | attr `corporation_id`, `delegate`. `msg_types`, `expiration`, `authz_spend_limit` (→ `spend_limit`), `authz_spend_limit_period` (→ `period`, only when `authz_spend_limit` is set): msg |
| `revoke_delegate_authorization` | `MsgRevokeDelegateAuthorization` | TX, PROPOSAL | `DELEGATE_AUTHORIZATION` deleted | attr `corporation_id`, `delegate` |
| `grant_fee_allowance` | module call of `MsgGrantDelegateAuthorization`, `MsgRegisterVerifiableService`, `MsgUpdateVerifiableService`, `MsgCreateCorporation` | of the message | `FEE_GRANT` created or replaced | attr `grantor_corporation_id`, `grantee`, `msg_types` (comma-joined `MsgType` names), `expiration`, `spend_limit`, `period` |
| `revoke_fee_allowance` | module call of the same messages and `MsgRevokeDelegateAuthorization` | of the message | `FEE_GRANT` deleted | attr `grantor_corporation_id`, `grantee` |
| `set_vs_account_authorization` | module call of `MsgRegisterVerifiableService`, `MsgUpdateVerifiableService`, `MsgCreateCorporation` | of the message | `VERIFIABLE_SERVICE` (budget terms; budget removed when `budget_deleted`) | attr `vs_id`, `vs_account`, and when present `spend_limit`, `remaining_spend`, `expiration`, `budget_deleted`, `fee_allowance_total`, `fee_allowance_period`, `former_vs_account`, `former_fee_allowance_total`; corporation: state. Emitted only when the fee allowance or the budget changes |
| `revoke_vs_account_authorization` | module call of `MsgUpdateVerifiableService` | of the message | `VERIFIABLE_SERVICE` (budget removed) | attr `vs_id`, `vs_account`, and when present `budget_deleted`, `fee_allowance_total`, `fee_allowance_period`; corporation: state |
| `grant_sponsorship` | `MsgGrantSponsorship` | PROPOSAL | `SPONSORSHIP` created (`now` present) or raised (`now` absent) | attr `sponsor_corporation_id`, `sponsored_corporation_id`; terms (`msg_types`, `spend_limit`, `expiration`, `period`, `covers_fees`, `fee_spend_limit`): msg |
| `revoke_sponsorship` | `MsgRevokeSponsorship` | TX, PROPOSAL | `SPONSORSHIP` deleted; `CORPORATION` (`sponsor_corporation_id` cleared) when `sponsor_cleared` | attr `sponsor_corporation_id`, `sponsored_corporation_id`, `sponsor_cleared` |
| `sponsor_could_not_pay` | module call of `MsgRegisterVerifiableService`, `MsgCreateEcosystem`, `MsgStartOnboarding`, `MsgRenewOnboarding`, `MsgRecordCredentialIssuance`, `MsgRecordCredentialPresentation`, `MsgRepaySlash` | of the message | `SPONSOR_FAILURE` created | attr `sponsor_corporation_id`, `sponsored_corporation_id`, `msg_type`, `totals` |

The `remaining_spend` carried by `set_vs_account_authorization` is a value at that block and MUST NOT be served later; see [Chain-Proxied Fields](#chain-proxied-fields).

**di**: `/verana.di.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `store_digest` | `MsgStoreDigest` | TX, PROPOSAL | `DIGEST` created (`schema_id` null) | attr `digest`, `vs_id`, `expires`, `now` |
| `revoke_digest` | `MsgRevokeDigest` | TX, PROPOSAL | `DIGEST` (`revoked` = `now`) | attr `digest`, `vs_id`, `schema_id`, `accreditation_id` (VS-account path), `now`; revoking corporation: msg `corporation` |
| `expire_digest` | di end-block sweep; module call of `MsgStoreDigest` or `MsgRecordCredentialIssuance` replacing a due entry (trailing after `credential_issuance`) | END_BLOCK, TX, PROPOSAL | `DIGEST` (`swept_height`; already ended at `expires`) | attr `digest`, `vs_id`, `schema_id`, `expires` |
| `expire_digest_skipped` | di end-block sweep, failed delete | END_BLOCK | `DIGEST` (stays stored, ended at `expires`, `swept_height` null) | attr `digest`, `error` |

**ds**: `/verana.ds.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `close_epoch` | td end block, epoch boundary | END_BLOCK | `EPOCH` (payout part) | attr `epoch`, `epoch_blocks`, `skipped`; when not skipped `council_payout`, `foundation_payout`, `burned` and the `*_error` attributes |
| `pay_validator` | td end block, epoch boundary, once per validator | END_BLOCK | `EPOCH`; `VALIDATOR` | attr `epoch`, `validator` (account form), `signed_blocks`, `member_blocks`, `validator_payout`, `payout_error` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `ds` | msg. The indexer is the only reader of ds params: genesis plus these events |

When the payout of an epoch fails as a whole, the ds events of that epoch are discarded and only td `close_epoch.payout_error` remains.

**ec**: `/verana.ec.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_ecosystem` | `MsgCreateEcosystem` | TX, PROPOSAL | `ECOSYSTEM` created; `GOVERNANCE_FRAMEWORK_VERSION` 1 and `GOVERNANCE_FRAMEWORK_DOCUMENT` created (no gf event) | attr `ecosystem_id`, `gfv_id`, `gfd_id`, `deposit`, `funding_account`, `now`. `vs_id`, `language`, `doc_url`, `doc_digest_sri`: msg. Controller: state owner of that `vs_id` |
| `update_ecosystem` | `MsgUpdateEcosystem` | TX, PROPOSAL | `ECOSYSTEM` (`vs_id`); `ecosystem_vs_history` | attr `ecosystem_id`, `former_vs_id`, `vs_id`, `transition_until`, `now` |
| `archive_ecosystem` | `MsgArchiveEcosystem` | TX, PROPOSAL | `ECOSYSTEM` (`archived`) | attr `ecosystem_id`; direction: msg `archive` |

`MsgUpdateParams` of ec is always refused and emits nothing.

**gf**: `/verana.gf.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `add_governance_framework_document` | `MsgAddGovernanceFrameworkDocument` | TX, PROPOSAL | `GOVERNANCE_FRAMEWORK_VERSION` created when new; `GOVERNANCE_FRAMEWORK_DOCUMENT` created, or updated for the same (version, language); `NETWORK_GOVERNANCE` on the network path | attr `gfv_id`, `gfd_id`, `corporation_id` (acting corporation; absent on the network path). Subject: state owner of `gfv_id` when indexed, else msg `ecosystem_id` / `network` (neither = the acting corporation). `version`, `doc_language`, `doc_url`, `doc_digest_sri`: msg |
| `increase_active_governance_framework_version` | `MsgIncreaseActiveGovernanceFrameworkVersion` (corporation or ecosystem subject) | TX, PROPOSAL | `GOVERNANCE_FRAMEWORK_VERSION` (`active_since`); `CORPORATION` or `ECOSYSTEM` (`active_version`, `acceptance_deadline`) | attr `corporation_id`, `ecosystem_id` (ecosystem subject), `gfv_id`, `version`, `active_since`, `acceptance_deadline`. The indexer keeps `acceptance_deadline` per version |
| same type, attr `network` = `true` | same message, network path | PROPOSAL | `GOVERNANCE_FRAMEWORK_VERSION` (`active_since`); `NETWORK_GOVERNANCE` (`ngf_acceptance_deadline`) | attr `network`, `gfv_id`, `version`, `active_since`, `acceptance_deadline` |
| `accept_governance_framework_version` | `MsgAcceptGovernanceFrameworkVersion` | TX, PROPOSAL | network: `CORPORATION` (`accepted_ngf_version`); ecosystem: `ECOSYSTEM_ACCEPTANCE` upserted (`accepted` = `now`) | attr `corporation_id`, `network` or `ecosystem_id`, `version`, `now` |
| `accept_corporation_governance_framework` | `MsgAcceptCorporationGovernanceFramework` | TX, PROPOSAL | `DELEGATE_AUTHORIZATION` (`accepted_cgf_version`) | attr `corporation_id`, `signer` (the delegate), `version`, `now`; key (`corporation_id`, `signer`). `signer` is emitted as signed (either bech32 case) and is matched to `delegate` by decoded address bytes |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `gf` | msg |

**poa**: `/verana.poa.v1.`, no `module` attribute

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `add_validator` | `MsgAddValidator` | PROPOSAL | `VALIDATOR` added | attr `validator` (account as written in the message), `tokens`. Preceded by the staking `create_validator` events (valoper) |
| `remove_validator` | `MsgRemoveValidator` (council); `MsgSelfRemoveValidator` (the validator corporation's own proposal, or an `authz` `MsgExec` of its grant) | PROPOSAL; TX for an `authz` execution | `VALIDATOR` removed (unbonding starts) | attr `validator`, `tokens`. The source is told apart by the decoded message |

**td**: `/verana.td.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `mint_trust_units` | module call of `MsgValidateOnboarding`, `MsgRecordCredentialIssuance`, `MsgRecordCredentialPresentation` | of the message | `TRUST_DEPOSIT` and `PARTICIPATION_TRUST_DEPOSIT` (`tu`, `fiat_cost` +; created when absent) | attr `corporation_id`, `vs_id`, `schema_id`, `role`, `amount`, `minted_tu`, `minted_fiat`, `tu_peg_value` |
| `slash_trust_deposit` | `MsgSlashTrustDeposit` | PROPOSAL | `TRUST_DEPOSIT` | attr `corporation_id`, `tu_amount`, `fiat_amount`, `exclude`, `now` |
| `repay_slash` | `MsgRepaySlash` | TX, PROPOSAL | `TRUST_DEPOSIT`; `PARTICIPATION_TRUST_DEPOSIT` (participation form); `ECOSYSTEM_BAR` when `bar_change` is present | attr `corporation_id`, `vs_id` + `schema_id` + `role` (participation form), `debt_tu`, `debt_fiat`, `repay_amount` + `funding_account` (amount > 0), `ecosystem_id` + `bar_change`, `now` |
| `set_corporation_exclusion` | `MsgSetCorporationExclusion` | PROPOSAL | `TRUST_DEPOSIT` (`excluded`; created when absent) | attr `corporation_id`, `excluded`, `now` |
| `close_epoch` | td end block, once per ended epoch (several per block when catching up) | END_BLOCK | `EPOCH`; `MODULE_PARAMS` `td` when `applied_tu_decay_rate` is present | attr `epoch`, `tu_peg_value`, `tu_decay_rate`, `applied_tu_decay_rate`, `payout_error`, `network_gas_price_native`, `network_gas_price_native_target`, `network_gas_price_error` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `td` | msg; attr `pending_tu_decay_rate` when a pending rate is stored |

Epochs are keyed by `epoch`, not by block. Peg value, applied decay rate, gas price and payouts are taken from these events and never recomputed.

**vs**: `/verana.vs.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `register_verifiable_service` | `MsgRegisterVerifiableService` | TX, PROPOSAL | `VERIFIABLE_SERVICE` created; `vid_history` | attr `vs_id`, `vid`, `corporation_id`, `vs_account`, `deposit`, `funding_account`, `now`. `vs_account_msg_types`, `vs_account_spend_limit`, `vs_account_fee_spend_limit`, `vs_account_period`: msg |
| `update_verifiable_service` | `MsgUpdateVerifiableService` | TX, PROPOSAL | `VERIFIABLE_SERVICE` (`vs_account`, terms) | attr `vs_id`, `vs_account` (absent = cleared), `now`; terms: msg; corporation: state |
| `rotate_verifiable_identifier` | `MsgRotateVerifiableIdentifier` | PROPOSAL | `VERIFIABLE_SERVICE` (`vid`); `vid_history` | attr `vs_id`, `former`, `vid`, `transition_until`, `now` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `vs` | msg |

**xr**: `/verana.xr.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_exchange_rate` | `MsgCreateExchangeRate` | PROPOSAL | `EXCHANGE_RATE` created (`state` false) | attr `xr_id`, `updated`, `expires`; pair, `rate`, `rate_scale`, `validity_duration`: msg |
| `update_exchange_rate` | `MsgUpdateExchangeRate` | TX; PROPOSAL (with `msg`) when the feeder is a group policy | `EXCHANGE_RATE` (`rate`, `updated`, `expires`) | attr `xr_id`, `updated`, `expires`; `rate` and the feeder (`signer`): msg |
| `set_exchange_rate_state` | `MsgSetExchangeRateState` | PROPOSAL | `EXCHANGE_RATE` (`state`) | attr `xr_id`; value: msg `state` |
| `grant_exchange_rate_authorization` | `MsgGrantExchangeRateAuthorization` | PROPOSAL | `EXCHANGE_RATE_AUTHORIZATION` created or replaced | attr `xr_id`, `feeder`; `expiration`, `min_interval`, `max_deviation_bps`: msg |
| `revoke_exchange_rate_authorization` | `MsgRevokeExchangeRateAuthorization` | PROPOSAL | `EXCHANGE_RATE_AUTHORIZATION` deleted | attr `xr_id`, `feeder` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `xr` | msg |

**SDK events the indexer consumes**

| Event | Use |
| --- | --- |
| `message` (`action`, `sender`, `module`) | Top-level message of a `msg_index`. Absent for inner messages |
| `cosmos.group.v1.EventCreateGroup`, `EventCreateGroupPolicy`, `EventUpdateGroup`, `EventUpdateGroupPolicy`, `EventSubmitProposal`, `EventVote`, `EventWithdrawProposal`, `EventExec`, `EventProposalPruned`, `EventTallyError`, `EventLeaveGroup` | Corporation and council groups, proposals, votes. Attribute values are JSON-encoded (quoted numbers and enums). Member lists and proposal messages are only in the transaction messages; votes are in `MsgVote`, plus the implicit `VOTE_OPTION_YES` votes of the proposers of a `MsgSubmitProposal` with `EXEC_TRY` (one per entry of `proposers`, each with its `EventVote`). Items: `EventCreateGroup`, `EventUpdateGroup`, `EventCreateGroupPolicy`, `EventUpdateGroupPolicy` and `EventLeaveGroup` produce `GROUP` items (key `group_id`); `EventSubmitProposal`, `EventVote`, `EventWithdrawProposal`, `EventExec`, `EventProposalPruned` and `EventTallyError` produce `GROUP_PROPOSAL` items (key `proposal_id`); corporation and council groups only. `create_corporation` is preceded by `EventCreateGroup`, `EventCreateGroupPolicy`, `EventUpdateGroup` and `EventUpdateGroupPolicy` |
| x/feegrant `set_feegrant`, `revoke_feegrant`, `use_feegrant`, `update_feegrant` (`granter`, `grantee`) | Presence of the x/feegrant allowance behind a `FeeGrant`, and the only signal of a sponsorship fee allowance (`covers_fees`: granter = sponsor policy, grantee = sponsored policy). `revoke_feegrant` followed by `use_feegrant` for the same pair in a transaction's fee events marks an exhausted allowance. A `revoke_feegrant` or `set_feegrant` with no de event can also come from a granter's own x/feegrant message, which the node does not refuse; such an event changes `allowance_present` only |
| `tx` (`fee`, `fee_payer`) | Network fee of a transaction and who paid it: signer, fee-granter corporation or sponsor policy. Fees go to the `ds` module account |
| x/bank `transfer`, `coin_spent`, `coin_received`, `burn` | Deposits, escrow and refunds, validator fees, exchange fee transfers to beneficiaries (no VPR event carries those amounts), ds payouts and burns |
| x/staking `create_validator`, `complete_unbonding` | Validator set changes after poa add and remove |
| x/slashing `slash` with a `jailed` attribute (a consensus address), and the decoded `/cosmos.slashing.v1beta1.MsgUnjail` | Jail state of a validator; the consensus address is matched through the public key of the decoded `MsgAddValidator` or the genesis validator |

###### Silent state changes

State that changes with no event, and how the indexer handles it:

| Change | Handling |
| --- | --- |
| `DelegateAuthorization` `remaining_spend` debits and period roll (`remaining_spend` reset, `expiration` moved) | Proxied, see [Chain-Proxied Fields](#chain-proxied-fields) |
| `Sponsorship` `remaining_spend` debits and cycle reset | Proxied |
| `VsAccountBudget` `remaining_spend` debits and cycle reset | Proxied |
| x/feegrant consumption | Proxied. Exhaustion is signalled by `revoke_feegrant` followed by `use_feegrant`; the x/feegrant end-block prune (at most 200 allowances per block) and `MsgPruneAllowances` (`prune_feegrant` names no pair) remove expired allowances silently; both are inferred from `expiration` |
| ds per-validator block counters of the open epoch | Not served; per-epoch values come from `pay_validator` |
| Bonded status and tokens of validators (council members without a bonded validator, validators holding tokens without a seat) | Proxied |
| Time expiry with no sweep: delegate authorizations, sponsorships, fee grants, exchange-rate authorizations, exchange rates, GF acceptance deadlines | Inferred from the stored time and the block time (`expired`, `in_grace`) |
| Due accreditations and digests before their sweep | Inferred, see [Deleted and Expired Entries](#deleted-and-expired-entries) |
| `ParticipationTrustDeposit` deletion | Inferred from the `Empty()` predicate |
| Creations carried by a parent event: the corporation's own `VerifiableService` entry, initial GF version and document of a corporation or ecosystem, `REVOCABLE_DIGEST` digest entries of `credential_issuance`, participation deposits (start onboarding, root and self create, first mint, exclusion), `TrustDeposit` entries (first mint, exclusion), schema `root_accreditation_ids`, `EcosystemBar` entries | Inferred from the parent event in the table. A `credential_issuance` creates a digest only when no live entry exists, which the indexer MUST check itself |
| Corporation `active_version`, `acceptance_deadline`, `accepted_ngf_version`, and the sponsor cleared by a revoked sponsorship | From the gf and de events listed above |
| Group membership | From the decoded `MsgUpdateGroupMembers` (transaction or captured proposal), the `MsgCreateCorporation` members and `EventLeaveGroup` (`address`); `EventUpdateGroup` carries no member list |
| Genesis state of every module | Seeded with origin `GENESIS` |

##### Membership by Verifiable Service Entry

Filters by `vs_ids` (and `vids`, resolved to entries at the event's block) select the events and entities linked to those entries. Membership is evaluated at the block of the event; ownership of an entry never changes.

| Entity or record | Linked `vs_id`s |
| --- | --- |
| `VerifiableService` | Its own id |
| `Corporation` | `Corporation.vs_id` and every entry it owns |
| `Ecosystem` | `Ecosystem.vs_id`; for `update_ecosystem` also `former_vs_id` |
| `GovernanceFrameworkVersion`, `GovernanceFrameworkDocument` | Those of the owning ecosystem or corporation; none for the network framework |
| `EcosystemAcceptance` | The ecosystem's `vs_id` and every entry of the accepting corporation |
| `CredentialSchema` | Its ecosystem's `vs_id` |
| `Accreditation` | Its `vs_id`, and the `vs_id` of its validator entry (one hop) |
| `ParticipationTrustDeposit`, mints | Its `vs_id` |
| `TrustDeposit` | Every entry of the corporation |
| `EcosystemBar` | The ecosystem's `vs_id` and every entry of the corporation |
| `Digest` | Its `vs_id` |
| Exchange record | The payer `vs_id`; the issuer (`issuer_vs_id`, or the `vs_id` of `issuer_accreditation_id`); the verifier (`verifier_vs_id`, or the `vs_id` of `verifier_accreditation_id`); the `vs_id` of `vua_issuer_accreditation_id` |
| `DelegateAuthorization`, `FeeGrant`, sponsor failures | Every entry of the corporation(s) named; for a `FeeGrant` also the entries whose `vs_account` is the grantee |
| `Sponsorship` | Every entry of the sponsor and of the sponsored corporation |
| `trigger_resolver` | Its `vs_id`, and the `vs_id` of `accreditation_id` when present |
| x/group events of a corporation group | Every entry of the corporation |
| Exchange rates, epochs, distribution, module params, network governance framework, council group, validators | None: network scope |

##### Chain-Proxied Fields

Running balances change with no event. The indexer MUST NOT historise them. It serves them by querying the node at the response block, on the routes below only, passing the height in the `x-cosmos-block-height` header.

| Field | Entity | Route |
| --- | --- | --- |
| `budget` (`spend_limit`, `remaining_spend`, `expiration`) | `VerifiableService` | `GET /vs/v1/get?id={vs_id}` (the node shows a finished cycle as reset) |
| `remaining_spend`, `expiration` | `DelegateAuthorization` | `GET /de/v1/authz/get?corporation_id={corporation_id}&delegate={delegate}` (stored values, a finished cycle not reset) |
| `remaining_spend`, `expiration` | `Sponsorship` | `GET /de/v1/sponsorship/get?sponsor_corporation_id={id}&sponsored_corporation_id={id}` (stored values, a finished cycle not reset) |
| `allowance` (the x/feegrant allowance object) | `FeeGrant` | `GET /cosmos/feegrant/v1beta1/allowance/{granter}/{grantee}`, granter = the grantor corporation's `policy_address` |
| beneficiaries | [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries) | `GET /ac/v1/beneficiaries` |
| `members_without_validator`, `validators_without_seat` | Council ([Get Council](#idx-council-qry-1-get-council)) | `GET /poa/v1/council` (the node reads each validator's bonded status and tokens) |

When the node cannot answer for that block (state pruned, node unreachable) or holds no such entry at that block, the field is `null` and the response is still HTTP 200; [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries) states its own NotFound case. Proxied datetimes keep the node's rendering, sub-second part included ([Datetime](#datetime)). The budget and sponsorship rows serve the values the node stores or shows, not a recomputed cycle. Note: open point, verifiable-trust-vpr-spec#200 item 24. The terms of a grant (`spend_limit`, `period`, `msg_types`) are indexed from events and are never proxied. ds has no query service: its counters are not served. Note: open point, verifiable-trust-vpr-spec#203 item 8.

Deployment requirement: an indexer that serves proxied fields or Find Beneficiaries for past blocks MUST query a node that keeps state for those blocks (an archive node). Without one, these fields are `null` for any block the node no longer holds.

### Verifiable Service methods

A [VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice) entry registers one identifier (`vid`) for one corporation, which never changes. `Corporation`, `Ecosystem` and `Accreditation` entries reference it by `vs_id`. The chain stores the current `vid` only; the indexer keeps every identifier an entry has held, with its transition window, as defined in [Identifier History and Matching](#identifier-history-and-matching). Verifiable service entries are never deleted.

The `VerifiableService` object returned by these methods carries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `corporation_id` | string | Owner, never changed |
| `vid` | string | Current identifier at the response block |
| `vs_account` | string | The VS account, `""` when none |
| `msg_types` | enum[] | `MsgType` names the VS account may execute (`MSG_TYPE_RECORD_CREDENTIAL_ISSUANCE`, …), `[]` when none |
| `period` | duration \| null | Cycle of the operation budget |
| `fee_spend_limit` | [Coin](#coin)[] | The entry's contribution to the fee allowance of `vs_account` |
| `created` | timestamp | Registration time |
| `modified` | timestamp | *(indexer-computed)* Block time of the latest [ActivityItem](#activityitem) of the entry (`entity_type` `VERIFIABLE_SERVICE`) at or before the response block; `created` when there is none |
| `deposit` | [Coin](#coin) \| null | *(indexer-computed)* Registration deposit paid, from the `deposit` attribute of `register_verifiable_service` or, for a corporation's own entry, of `create_corporation`; `null` for an entry seeded from genesis |
| `corporation_identifier` | boolean | *(indexer-computed)* `true` when the entry is the `vs_id` of its owner `Corporation` at the response block |
| `ecosystem_ids` | string[] | *(indexer-computed)* Ecosystems whose `vs_id` is this entry at the response block |
| `former_vids` | object[] | *(indexer-computed)* The entry's former identifiers whose transition window is open at the response block: the `vid_history` rows of the entry with `replaced_at` set and `transition_until` after the response block's time, each with `vid`, `acquired_at`, `acquired_height`, `replaced_at`, `replaced_height`, `transition_until`; newest first |
| `roles` | object[] | *(indexer-computed)* One item per live [ParticipationTrustDeposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#participationtrustdeposit) of the entry at the response block: `schema_id`, `ecosystem_id`, `role` (`AccreditationRole` name), `accreditation_ids` (as stored on chain); ordered by `schema_id`, then `role` |
| `budget` | object \| null | *(proxied)* The entry's [VsAccountBudget](https://verana-labs.github.io/verifiable-trust-vpr-spec/#vsaccountbudget) (`vs_id`, `spend_limit`, `remaining_spend`, `expiration`), see [Chain-Proxied Fields](#chain-proxied-fields); `null` when the entry has no budget or the node cannot answer for the response block |
| `trust_data` | object | Present only when requested, see [`trust_data` query parameter](#trust_data-query-parameter) and [VT Summary Envelope](#vt-summary-envelope) |

Sources of the on-chain fields:

- `register_verifiable_service`: `id` = `vs_id`, `corporation_id`, `vid`, `vs_account` (absent = `""`), `created` = `now`. When the decoded message's `vs_account_msg_types` is non-empty, `msg_types` = `vs_account_msg_types`, `fee_spend_limit` = `vs_account_fee_spend_limit`, `period` = `vs_account_period`; otherwise `[]`, `[]`, `null`.
- `create_corporation`: the corporation's own entry, which emits no `register_verifiable_service`. Same rules with `vs_id`, `corporation_id`, `vid`, `vs_account`, `now` from the event and the configuration from the decoded `MsgCreateCorporation` (`vs_account_msg_types`, `vs_account_fee_spend_limit`, `vs_account_period`). Note: open point, verifiable-trust-vpr-spec#204 item 17.
- `update_verifiable_service`: `vs_account` = the attribute (absent = cleared, `""`). When the new `vs_account` is empty or the decoded message's `vs_account_msg_types` is empty, the configuration is cleared (`[]`, `[]`, `null`); otherwise it is replaced by the message's. The event has no `corporation_id`: the owner is the indexed owner of `vs_id`.
- `rotate_verifiable_identifier`: `vid` = the attribute `vid`; the `vid_history` rows per [Identifier history](#identifier-history).
- Genesis `verifiable_services[]`: every field as exported, `created` included. Note: open point, verifiable-trust-vpr-spec#203 item 11.

The `remaining_spend` that `set_vs_account_authorization` carries is not served (see [Chain-Proxied Fields](#chain-proxied-fields)).

#### [IDX-VS-QRY-1] Get Verifiable Service

`GET /v5/verifiable-service/get/{id}`, `GET /v5/verifiable-service/get?vid=`

Retrieve one verifiable service entry by its id, or by an identifier string. By identifier, the method returns the entry whose current `vid` is the string and every entry for which the string is a former identifier still inside its transition window: during a window, one string can identify two entries. *Aligned with VPR [[MOD-VS-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-vs-qry-1-get-verifiable-service).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | conditional | The entry id. Exactly one of `id` and `vid` |
| `vid` (query) | string | conditional | An identifier string, URL-encoded, compared exactly as stored. Exactly one of `id` and `vid` |
| `trust_data` (query) | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |

**Response by id:** `{ verifiable_service: VerifiableService, block_height }`.

**Response by `vid`:** `{ verifiable_service: VerifiableService | null, former_holders: VidMatch[], block_height }`:

- `verifiable_service`: the entry whose current `vid` is the string at the response block (match `CURRENT` of the [DID lookup](#did-lookup)), or `null`;
- `former_holders`: every [VidMatch](#did-lookup) with `match` `FORMER` at the response block, newest `replaced_at` first.

A former identifier whose window has closed matches nothing here; [Get Identifier History](#idx-vs-qry-5-get-identifier-history) returns it.

**Errors:** 400 when both or neither of `id` and `vid` are given, or `id` is `0`. 404 when no entry has that id at the response block, or when the string has neither a current holder nor a former holder with an open window.

Note: open point, verifiable-trust-vpr-spec#202 item 3.
Note: open point, verifiable-trust-vpr-spec#204 item 14.
Note: open point, verifiable-trust-vpr-spec#200 item 24.

**Example.** `GET /v5/verifiable-service/get/7` with `At-Block-Height: 12001`:

```json
{
  "verifiable_service": {
    "id": "7",
    "corporation_id": "4",
    "vid": "did:web:zenith.demos.testnet.verana.network",
    "vs_account": "verana17kn24tgq6jqrq72tdzqmtudgf07vvfvkmfmmlk",
    "msg_types": ["MSG_TYPE_RECORD_CREDENTIAL_ISSUANCE"],
    "period": null,
    "fee_spend_limit": [],
    "created": "2026-12-01T06:40:00Z",
    "modified": "2026-12-01T13:53:20Z",
    "deposit": { "denom": "uvna", "amount": "0" },
    "corporation_identifier": true,
    "ecosystem_ids": [],
    "former_vids": [
      {
        "vid": "did:web:zenith-repairs.demos.testnet.verana.network",
        "acquired_at": "2026-12-01T06:40:00Z",
        "acquired_height": "4801",
        "replaced_at": "2026-12-01T13:53:20Z",
        "replaced_height": "10001",
        "transition_until": "2027-03-01T13:53:20Z"
      }
    ],
    "roles": [
      { "schema_id": "3", "ecosystem_id": "2", "role": "HOLDER", "accreditation_ids": ["7"] }
    ],
    "budget": null
  },
  "block_height": "12001"
}
```

`GET /v5/verifiable-service/get?vid=did%3Aweb%3Azenith-repairs.demos.testnet.verana.network` with `At-Block-Height: 12001`: the string has no current holder and one former holder inside its window.

```json
{
  "verifiable_service": null,
  "former_holders": [
    {
      "vs_id": "7",
      "corporation_id": "4",
      "vid": "did:web:zenith-repairs.demos.testnet.verana.network",
      "current_vid": "did:web:zenith.demos.testnet.verana.network",
      "match": "FORMER",
      "acquired_at": "2026-12-01T06:40:00Z",
      "acquired_height": "4801",
      "replaced_at": "2026-12-01T13:53:20Z",
      "replaced_height": "10001",
      "transition_until": "2027-03-01T13:53:20Z"
    }
  ],
  "block_height": "12001"
}
```

#### [IDX-VS-QRY-2] List Verifiable Services

`GET /v5/verifiable-service/list`

Retrieve a paginated, filtered list of verifiable service entries. The chain lists entries by `vs_account` only; every other listing is served by the indexer. *Aligned with VPR [[MOD-VS-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-vs-qry-2-list-verifiable-services).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | no | Owner |
| `vs_account` | string | no | Entries whose `vs_account` is this account |
| `vid` | string | no | Entry whose current `vid` is this exact string |
| `include_former` | boolean | no | With `vid`: also the entries for which `vid` is a former identifier inside its window (the full [DID lookup](#did-lookup)). Default `false` |
| `vid_prefix` | string | no | Entries whose current `vid` starts with this string (case-sensitive). Search only; not a match for trust resolution |
| `msg_type` | enum | no | Entries whose `msg_types` contains this `MsgType` name |
| `schema_id` | uint64 | no | Entries with a live participation or a live accreditation under this schema |
| `ecosystem_id` | uint64 | no | Entries with a live participation or a live accreditation under a schema of this ecosystem, or that are the ecosystem's `vs_id` |
| `has_accreditations` | boolean | no | `true`: entries with at least one live `Accreditation` entry; `false`: entries with none |
| `modified_after` | timestamp | no | Entries whose `modified` is strictly after this time |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** `{ verifiable_services: VerifiableService[], block_height }`, each as in [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service).

**Errors:** 400 on an unknown `msg_type`, or `include_former` without `vid`.

#### [IDX-VS-QRY-3] Get Verifiable Service History

`GET /v5/verifiable-service/history/{id}`

Retrieve the activity timeline of a verifiable service entry, newest first. Budget cycle resets and debits emit no event and are not part of the history. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The entry id |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** the [History Model](#history-model) envelope, `entity_type` `VERIFIABLE_SERVICE`.

Vocabulary, as emitted:

| `event` (`module`, `type`) | `msg` | `origin` |
| --- | --- | --- |
| none (seeded) | `null` | `GENESIS` |
| (`co`, `create_corporation`) | `MsgCreateCorporation` | `TX`, `PROPOSAL` |
| (`vs`, `register_verifiable_service`) | `MsgRegisterVerifiableService` | `TX`, `PROPOSAL` |
| (`vs`, `update_verifiable_service`) | `MsgUpdateVerifiableService` | `TX`, `PROPOSAL` |
| (`de`, `set_vs_account_authorization`) | `MsgRegisterVerifiableService`, `MsgUpdateVerifiableService`, `MsgCreateCorporation` | of the message |
| (`de`, `revoke_vs_account_authorization`) | `MsgUpdateVerifiableService` | of the message |
| (`vs`, `rotate_verifiable_identifier`) | `MsgRotateVerifiableIdentifier` | `PROPOSAL` |
| (`ac`, `trigger_resolver`) | `MsgTriggerResolver` | `TX`, `PROPOSAL` |

A `trigger_resolver` item has `changes` `{}`: it signals that the DID material of the entry changed off chain.

`changes` of a `set_vs_account_authorization` or `revoke_vs_account_authorization` item holds no budget value: the budget is proxied, and the item records the change of its terms through `attributes`. Fee allowances of the VS account are `FEE_GRANT` entities ([List Fee Grants](#idx-de-qry-3-list-fee-grants)).

**Errors:** 404 when no entry has that id at the response block.

**Example.** `GET /v5/verifiable-service/history/7?limit=1` with `At-Block-Height: 12001`:

```json
{
  "block_height": "12001",
  "entity_type": "VERIFIABLE_SERVICE",
  "entity_key": "7",
  "activity": [
    {
      "id": "1027",
      "origin": "PROPOSAL",
      "height": "10001",
      "time": "2026-12-01T13:53:20Z",
      "tx_hash": "D3A15120C94CBDA2F04D8702DDD7A186C65EFF75B5B5C444A900A1EC85F9587C",
      "msg_index": 0,
      "proposal_id": "2",
      "msg": "MsgRotateVerifiableIdentifier",
      "msg_type_url": "/verana.vs.v1.MsgRotateVerifiableIdentifier",
      "message": {
        "signer": "verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l",
        "vs_id": "7",
        "vid": "did:web:zenith.demos.testnet.verana.network",
        "transition": "7776000s"
      },
      "signer": "verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l",
      "corporation_id": "4",
      "event": { "module": "vs", "type": "rotate_verifiable_identifier" },
      "attributes": {
        "vs_id": "7",
        "former": "did:web:zenith-repairs.demos.testnet.verana.network",
        "vid": "did:web:zenith.demos.testnet.verana.network",
        "transition_until": "2027-03-01T13:53:20Z",
        "now": "2026-12-01T13:53:20Z"
      },
      "entity_type": "VERIFIABLE_SERVICE",
      "entity_key": "7",
      "changes": {
        "vid": "did:web:zenith.demos.testnet.verana.network",
        "modified": "2026-12-01T13:53:20Z"
      }
    }
  ]
}
```

#### [IDX-VS-QRY-4] Get Verifiable Service Params

`GET /v5/verifiable-service/params`

Retrieve the vs module parameters in force at the response block. *Aligned with VPR [[MOD-VS-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-vs-qry-3-list-module-parameters).*

Tier: v5.0

(No method-specific parameters.)

**Response:** `{ params: { vs_registration_deposit, ecosystem_creation_deposit, vid_rotation_max_transition, vs_account_fee_period }, block_height }`. `vs_registration_deposit` and `ecosystem_creation_deposit` are decimal strings in minor units of `main_fiat_currency`; the two durations are `"<seconds>s"`. Source: genesis, then the `params` of the decoded message of each (`vs`, `update_module_parameters`) event, which replace the whole set.

#### [IDX-VS-QRY-5] Get Identifier History

`GET /v5/verifiable-service/identifier-history`

Retrieve the `vid_history` rows of one identifier string (every entry that has held it) or of one entry (every string it has held), with acquisition, replacement and transition windows, closed windows included. This is the record trust resolution matches credentials against ([Matching per credential](#matching-per-credential)). *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vid` | string | conditional | An identifier string, compared exactly. Exactly one of `vid` and `vs_id` |
| `vs_id` | uint64 | conditional | An entry. Exactly one of `vid` and `vs_id` |

**Response:** `{ rows: IdentifierHistoryRow[], block_height }`, ordered by `acquired_height` ascending, then `vs_id`. Every row known at the response block is returned; the result is not paginated (a string or an entry has few rows). Each row carries the fields of [Identifier history](#identifier-history) (`vid`, `vs_id`, `acquired_at`, `acquired_height`, `replaced_at`, `replaced_height`, `transition_until`) plus:

| Field | Type | Description |
| --- | --- | --- |
| `corporation_id` | string | Owner of `vs_id` |
| `current` | boolean | *(indexer-computed)* `replaced_at` is null at the response block |
| `window_open` | boolean | *(indexer-computed)* `replaced_at` is set and the response block's time is before `transition_until` |

A row whose `transition_until` equals its `replaced_at` (rotation with `transition` `"0s"`) never has an open window.

**Errors:** 400 when both or neither of `vid` and `vs_id` are given. 404 when no row matches.

**Example.** `GET /v5/verifiable-service/identifier-history?vs_id=7` with `At-Block-Height: 12001`:

```json
{
  "rows": [
    {
      "vid": "did:web:zenith-repairs.demos.testnet.verana.network",
      "vs_id": "7",
      "corporation_id": "4",
      "acquired_at": "2026-12-01T06:40:00Z",
      "acquired_height": "4801",
      "replaced_at": "2026-12-01T13:53:20Z",
      "replaced_height": "10001",
      "transition_until": "2027-03-01T13:53:20Z",
      "current": false,
      "window_open": true
    },
    {
      "vid": "did:web:zenith.demos.testnet.verana.network",
      "vs_id": "7",
      "corporation_id": "4",
      "acquired_at": "2026-12-01T13:53:20Z",
      "acquired_height": "10001",
      "replaced_at": null,
      "replaced_height": null,
      "transition_until": null,
      "current": true,
      "window_open": false
    }
  ],
  "block_height": "12001"
}
```

### Corporation methods

A [Corporation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation) acts through the policy account of its x/group group. The chain has no list of corporations and no lookup by `policy_address`; the indexer serves both. Corporations are never deleted.

The `Corporation` object returned by these methods carries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `policy_address` | string | The group policy account that signs for the corporation |
| `created` | timestamp | Creation time |
| `language` | string | Primary language tag, immutable |
| `active_version` | number | Active CGF version |
| `sponsor_corporation_id` | string | Elected sponsor, `"0"` when none |
| `accepted_ngf_version` | number | NGF version the corporation accepted |
| `acceptance_deadline` | timestamp \| null | End of the grace period of the last CGF activation |
| `vs_id` | string | The corporation's own verifiable service entry |
| `vid` | string | *(indexer-computed)* Current identifier of `vs_id` at the response block |
| `modified` | timestamp | *(indexer-computed)* Block time of the latest [ActivityItem](#activityitem) with `entity_type` `CORPORATION` and this key; `created` when there is none |
| `group_id` | string | *(indexer-computed)* The x/group group whose policy is `policy_address`: from the `cosmos.group.v1.EventCreateGroup` that precedes `create_corporation` in its batch, or from the x/group genesis |
| `council_member` | boolean | *(indexer-computed)* `policy_address` is a member of the council group (the group whose policy is the `council_account`) at the response block, from the decoded `MsgUpdateGroupMembers` of that group and genesis |
| `ngf_pending` | boolean | *(indexer-computed)* `accepted_ngf_version` differs from the NGF version in force at the response block |
| `ngf_in_grace` | boolean | *(indexer-computed)* `ngf_pending`, and the response block's time is before the `ngf_acceptance_deadline` ([GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance) step 2) |
| `sponsorship_active` | boolean | *(indexer-computed)* `sponsor_corporation_id` is not `"0"` and the `Sponsorship` (`sponsor_corporation_id`, `id`) is `active` as [Get Sponsorship](#idx-de-qry-4-get-sponsorship) defines it |
| `verifiable_service_count` | number | *(indexer-computed)* Entries owned by the corporation |
| `controlled_ecosystem_ids` | string[] | *(indexer-computed)* Ecosystems whose `vs_id` entry the corporation owns |
| `accreditations`, `accreditations_ecosystem`, `accreditations_issuer_grantor`, `accreditations_issuer`, `accreditations_verifier_grantor`, `accreditations_verifier`, `accreditations_holder` | number | *(indexer-computed)* Active `Accreditation` entries of the corporation's entries, in total and per role, per [Active Accreditation Count Semantics](#active-accreditation-count-semantics) |
| `participations`, `participations_ecosystem`, `participations_issuer_grantor`, `participations_issuer`, `participations_verifier_grantor`, `participations_verifier`, `participations_holder` | number | *(indexer-computed)* Live `ParticipationTrustDeposit` entries of the corporation's entries, in total and per role, per [Participation counts](#participation-counts) |
| `trust_deposit` | [TrustDepositSummary](#trustdepositsummary) \| null | The corporation's trust deposit |
| `versions` | GovernanceFrameworkVersion[] | The CGF versions, as in [Get Governance Framework Version](#idx-gf-qry-1-get-governance-framework-version), per `gf_data` |
| `trust_data` | object | Present only when requested ([VT Summary Envelope](#vt-summary-envelope)), for the identifier of `vs_id` |

Sources of the on-chain fields:

- `create_corporation`: `id` = `corporation_id`, `policy_address`, `accepted_ngf_version`, `vs_id`, `created` = `now`; `language` from the decoded message; `active_version` 1, `sponsor_corporation_id` `"0"`, `acceptance_deadline` null. The same batch creates the corporation's own verifiable service entry ([Verifiable Service methods](#verifiable-service-methods)) and CGF version 1 with its document ([Governance Framework methods](#governance-framework-methods)), which have no event of their own.
- `update_corporation`: `vs_id`. A change of `vs_id` opens no transition window.
- `set_sponsor`: `sponsor_corporation_id` = the decoded message's `sponsor_corporation_id` (`0` clears it); the event carries no value.
- `revoke_sponsorship` with `sponsor_cleared` = `true`: `sponsor_corporation_id` of the `sponsored_corporation_id` becomes `"0"`.
- `increase_active_governance_framework_version` without `ecosystem_id` and without `network`: `active_version` = `version`, `acceptance_deadline` = `acceptance_deadline`.
- `accept_governance_framework_version` with `network` = `true`: `accepted_ngf_version` = `version`.
- Genesis `corporations[]`.

#### [IDX-CO-QRY-1] Get Corporation

`GET /v5/corporation/get/{id}`

Retrieve one corporation. *Aligned with VPR [[MOD-CO-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-co-qry-1-get-corporation).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The corporation id |
| `gf_data` | enum | no | `NONE` \| `ACTIVE_ONLY` \| `ALL`: CGF versions returned in `versions` (none, the active version only, all versions in version order). Default `ACTIVE_ONLY` |
| `preferred_language` | string | no | Return one document per version: the one in this language, else in the corporation's `language`, else the earliest. Without it, every document |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |

**Response:** `{ corporation: Corporation, block_height }`. With `gf_data` = `NONE`, `versions` is omitted.

**Errors:** 404 when no corporation has that id at the response block.

Note: open point, verifiable-trust-vpr-spec#204 item 2.

**Example.** `GET /v5/corporation/get/3?gf_data=NONE` with `At-Block-Height: 17281`:

```json
{
  "corporation": {
    "id": "3",
    "policy_address": "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4",
    "created": "2026-12-01T05:00:00Z",
    "language": "en",
    "active_version": 1,
    "sponsor_corporation_id": "0",
    "accepted_ngf_version": 1,
    "acceptance_deadline": null,
    "vs_id": "6",
    "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
    "modified": "2026-12-01T05:00:00Z",
    "group_id": "4",
    "council_member": false,
    "ngf_pending": false,
    "ngf_in_grace": false,
    "sponsorship_active": false,
    "verifiable_service_count": 1,
    "controlled_ecosystem_ids": [],
    "accreditations": 1,
    "accreditations_ecosystem": 0,
    "accreditations_issuer_grantor": 0,
    "accreditations_issuer": 1,
    "accreditations_verifier_grantor": 0,
    "accreditations_verifier": 0,
    "accreditations_holder": 0,
    "participations": 1,
    "participations_ecosystem": 0,
    "participations_issuer_grantor": 0,
    "participations_issuer": 1,
    "participations_verifier_grantor": 0,
    "participations_verifier": 0,
    "participations_holder": 0,
    "trust_deposit": {
      "corporation_id": "3",
      "tu": "0.050000000000000000",
      "fiat_cost": "5.000000000000000000",
      "fiat_value": "4.995000000000000000",
      "tu_peg_value": "99.900000000000000000",
      "unrepaid_slash": "0.000000000000000000",
      "unrepaid_fiat": "0.000000000000000000",
      "slash_count": 0,
      "excluded": false,
      "barred": false
    }
  },
  "block_height": "17281"
}
```

#### [IDX-CO-QRY-2] List Corporations

`GET /v5/corporation/list`

Retrieve a paginated, filtered list of corporations. The chain has no list query for corporations. *Indexer-specific ([[MOD-CO-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-co-qry-2-void) is void: listing is an indexer function).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `gf_data` | enum | no | As in [Get Corporation](#idx-co-qry-1-get-corporation). Default `NONE` |
| `preferred_language` | string | no | As in [Get Corporation](#idx-co-qry-1-get-corporation) |
| `vs_id` | uint64 | no | The owner of this entry |
| `vid` | string | no | The owner of the entry whose current `vid` is this exact string |
| `include_former` | boolean | no | With `vid`: also the owners of the entries for which `vid` is a former identifier inside its window (the full [DID lookup](#did-lookup)). Default `false` |
| `policy_address` | string | no | Comma-separated list of policy accounts, 1 to 64 entries. Each matches at most one corporation |
| `sponsor_corporation_id` | uint64 | no | Corporations that elected this sponsor |
| `council_member` | boolean | no | Filter on `council_member` |
| `barred` | boolean | no | Filter on `trust_deposit.barred`; a corporation with no `TrustDeposit` is not barred |
| `excluded` | boolean | no | Filter on `trust_deposit.excluded` |
| `ngf_pending` | boolean | no | `true`: corporations that have not accepted the NGF version in force (`ngf_pending`) |
| `modified_after` | timestamp | no | Corporations whose `modified` is strictly after this time |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `cursor` | string | no | With `sort` on `tu`: the `next_cursor` of the previous page |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination). In addition, `tu` is a declared sort column ([`sort` query parameter](#sort-query-parameter)): `sort=tu`, `sort=%2Btu` or `sort=-tu` orders corporations by `trust_deposit.tu` (no deposit counts as 0), ties by `id` in the same direction, and pages with `cursor` / `next_cursor`. This order serves trust-deposit rankings.

**Response:** `{ corporations: Corporation[], block_height }`, each as in [Get Corporation](#idx-co-qry-1-get-corporation); with `sort` on `tu`, also `next_cursor`.

**Errors:** 400 when `policy_address` has more than 64 entries or an invalid address, or when `cursor` is used without `sort` on `tu` or does not match the request.

> Use case for `policy_address`: a client that knows the x/group policy accounts an account can act for (from `GroupsByMember` and `GroupPoliciesByGroup`, or [List Corporations By Member](#idx-gr-qry-2-list-corporations-by-member)) resolves them to corporations in one call. The delegate-side counterpart is [List Delegate Authorizations](#idx-de-qry-1-list-delegate-authorizations) with `delegate`.

Note: open point, verifiable-trust-vpr-spec#204 item 18.

#### [IDX-CO-QRY-3] Get Corporation History

`GET /v5/corporation/history/{id}`

Retrieve the activity timeline of a corporation, newest first: the corporation itself, its CGF versions and documents, the ecosystem acceptances it records, and its group. Changes of its trust deposit are served by [Get Trust Deposit History](#idx-td-qry-3-get-trust-deposit-history). *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The corporation id |
| `entity_types` | enum[] | no | Comma-separated `entity_type` values to keep, among `CORPORATION`, `GOVERNANCE_FRAMEWORK_VERSION`, `GOVERNANCE_FRAMEWORK_DOCUMENT`, `ECOSYSTEM_ACCEPTANCE`, `GROUP`. Default: all |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** the [History Model](#history-model) envelope, `entity_type` `CORPORATION`. Each item keeps its own `entity_type` and `entity_key`.

Vocabulary, as emitted:

| `event` (`module`, `type`) | `msg` | `entity_type` |
| --- | --- | --- |
| none (seeded) | `null` | `CORPORATION`, `GOVERNANCE_FRAMEWORK_VERSION`, `GOVERNANCE_FRAMEWORK_DOCUMENT`, `ECOSYSTEM_ACCEPTANCE`, `GROUP` |
| (`co`, `create_corporation`) | `MsgCreateCorporation` | `CORPORATION`; `GOVERNANCE_FRAMEWORK_VERSION` (`gfv_id`, version 1); `GOVERNANCE_FRAMEWORK_DOCUMENT` (`gfd_id`) |
| (`co`, `update_corporation`) | `MsgUpdateCorporation` | `CORPORATION` |
| (`co`, `set_sponsor`) | `MsgSetSponsor` | `CORPORATION` |
| (`de`, `revoke_sponsorship`) with `sponsor_cleared` = `true` | `MsgRevokeSponsorship` | `CORPORATION` of `sponsored_corporation_id` |
| (`gf`, `add_governance_framework_document`) on a CGF | `MsgAddGovernanceFrameworkDocument` | `GOVERNANCE_FRAMEWORK_VERSION` when created; `GOVERNANCE_FRAMEWORK_DOCUMENT` |
| (`gf`, `increase_active_governance_framework_version`), corporation subject | `MsgIncreaseActiveGovernanceFrameworkVersion` | `CORPORATION`; `GOVERNANCE_FRAMEWORK_VERSION` |
| (`gf`, `accept_governance_framework_version`), `network` = `true` | `MsgAcceptGovernanceFrameworkVersion` | `CORPORATION` |
| (`gf`, `accept_governance_framework_version`), with `ecosystem_id` | `MsgAcceptGovernanceFrameworkVersion` | `ECOSYSTEM_ACCEPTANCE` |
| (`group`, `cosmos.group.v1.EventUpdateGroup`), (`group`, `cosmos.group.v1.EventUpdateGroupPolicy`) of its group | `MsgUpdateGroupMembers`, `MsgUpdateGroupMetadata`, `MsgUpdateGroupPolicyDecisionPolicy`, `MsgUpdateGroupPolicyMetadata`, … as decoded | `GROUP` |

`create_corporation` is preceded in its batch by the x/group creation events; the `GROUP` item takes its `group_id` from `cosmos.group.v1.EventCreateGroup`. Delegate acceptances of the CGF (`accept_corporation_governance_framework`) change `DELEGATE_AUTHORIZATION` entities and are listed by [List Acceptances](#idx-gf-qry-4-list-acceptances) with `kind` = `CORPORATION`.

**Errors:** 404 when no corporation has that id at the response block.

### Ecosystem methods

An [Ecosystem](https://verana-labs.github.io/verifiable-trust-vpr-spec/#ecosystem) is identified by the verifiable service entry `vs_id`. Its controller is not stored: it is the owner of that entry, and it never changes, since only the controller can move the ecosystem to another of its own entries. The chain has no list of ecosystems. Ecosystems are never deleted.

The `Ecosystem` object returned by these methods carries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `vs_id` | string | The entry of the ecosystem's identifier |
| `created` | timestamp | Creation time |
| `archived` | boolean | Archive flag |
| `language` | string | Primary language tag |
| `active_version` | number | Active EGF version |
| `acceptance_deadline` | timestamp \| null | End of the grace period of the last EGF activation |
| `vid` | string | *(indexer-computed)* Current identifier of `vs_id` at the response block |
| `corporation_id` | string | *(indexer-computed)* Controller: the owner of `vs_id` |
| `modified` | timestamp | *(indexer-computed)* Block time of the latest [ActivityItem](#activityitem) with `entity_type` `ECOSYSTEM` and this key; `created` when there is none |
| `archived_at` | timestamp \| null | *(indexer-computed)* Block time of the `archive_ecosystem` that set `archived` to `true`; `null` while not archived, and for an ecosystem archived in the genesis state |
| `deposit` | [Coin](#coin) \| null | *(indexer-computed)* Creation deposit, from the `deposit` attribute of `create_ecosystem`; `null` for a genesis ecosystem |
| `ecosystem_vs_history` | object[] | *(indexer-computed)* The `ecosystem_vs_history` rows of the ecosystem ([Identifier history](#identifier-history)), oldest first |
| `acceptances` | number | *(indexer-computed)* `EcosystemAcceptance` entries of the ecosystem |
| `acceptances_current` | number | *(indexer-computed)* Those whose `version` is `active_version` |
| `barred_corporations` | number | *(indexer-computed)* Live `EcosystemBar` entries of the ecosystem |
| `active_schemas`, `archived_schemas` | number | *(indexer-computed)* Credential schemas of the ecosystem, not archived and archived |
| counters | number, `tu` decimal | *(indexer-computed)* The `Ecosystem` counter fields of [Standard List Filters](#standard-list-filters), scoped to the schemas of the ecosystem: `accreditations` and its per-role fields ([Active Accreditation Count Semantics](#active-accreditation-count-semantics)), `participations` and its per-role fields ([Participation counts](#participation-counts)), `tu`, `issued`, `verified`, `ecosystem_slash_events` |
| `versions` | GovernanceFrameworkVersion[] | The EGF versions, as in [Get Governance Framework Version](#idx-gf-qry-1-get-governance-framework-version), per `gf_data` |
| `trust_data` | object | Present only when requested ([VT Summary Envelope](#vt-summary-envelope)), for the identifier of `vs_id` |

Sources of the on-chain fields:

- `create_ecosystem`: `id` = `ecosystem_id`, `created` = `now`; `vs_id` and `language` from the decoded message (the event carries neither); `archived` false, `active_version` 1, `acceptance_deadline` null. The same batch creates EGF version 1 (`gfv_id`) and its document (`gfd_id`) with no gf event. The controller is the indexed owner of the message's `vs_id`.
- `update_ecosystem`: `vs_id`; closes the open `ecosystem_vs_history` row (`until` = `now`, `transition_until`) and opens one for the new `vs_id`. Note: open point, verifiable-trust-vpr-spec#202 item 7.
- `archive_ecosystem`: `archived` = the decoded message's `archive`; the event carries no value.
- `increase_active_governance_framework_version` with `ecosystem_id`: `active_version` = `version`, `acceptance_deadline` = `acceptance_deadline`.
- Genesis `ecosystems[]`.

#### [IDX-ES-QRY-1] Get Ecosystem

`GET /v5/ecosystem/get/{id}`

Retrieve one ecosystem. *Aligned with VPR [[MOD-ES-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-es-qry-1-get-ecosystem).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The ecosystem id |
| `gf_data` | enum | no | `NONE` \| `ACTIVE_ONLY` \| `ALL`: EGF versions returned in `versions`. Default `ACTIVE_ONLY` |
| `preferred_language` | string | no | One document per version: this language, else the ecosystem's `language`, else the earliest. Without it, every document |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |

**Response:** `{ ecosystem: Ecosystem, block_height }`. With `gf_data` = `NONE`, `versions` is omitted.

**Errors:** 404 when no ecosystem has that id at the response block.

Note: open point, verifiable-trust-vpr-spec#204 item 2.

#### [IDX-ES-QRY-2] List Ecosystems

`GET /v5/ecosystem/list`

Retrieve a paginated, filtered list of ecosystems. *Indexer-specific ([[MOD-ES-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-es-qry-2-void) is void: listing is an indexer function).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `gf_data` | enum | no | As in [Get Ecosystem](#idx-es-qry-1-get-ecosystem). Default `NONE` |
| `preferred_language` | string | no | As in [Get Ecosystem](#idx-es-qry-1-get-ecosystem) |
| `archived` | boolean | no | `true`: archived only; `false`: not archived only. Default: both |
| `corporation_id` | uint64 | no | Controller |
| `participant_corporation_id` | uint64 | no | Ecosystems in one of whose schemas this corporation holds a live `Accreditation` entry or a live `ParticipationTrustDeposit` (an entry-less `OPEN` or `CREDENTIAL` party included). Control alone does not match: use `corporation_id` |
| `vs_id` | uint64 | no | Ecosystems whose current `vs_id` is this entry |
| `vid` | string | no | Ecosystems whose `vs_id` entry has this exact string as its current `vid` |
| `include_former` | boolean | no | With `vid`: also the ecosystems that the string identifies through a transition window at the response block: the [DID lookup](#did-lookup) returns their `vs_id` entry as a former holder, or their `ecosystem_vs_history` has a move whose transition window is open and whose former entry held the string at the block of the move ([Matching per credential](#matching-per-credential)). Default `false` |
| `modified_after` | timestamp | no | Ecosystems whose `modified` is strictly after this time |
| `min_active_schemas` / `max_active_schemas` | integer | no | Bounds on `active_schemas` (lower inclusive, upper exclusive) |
| *(standard list filters)* | | no | See [Standard List Filters](#standard-list-filters) |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** `{ ecosystems: Ecosystem[], block_height }`, each as in [Get Ecosystem](#idx-es-qry-1-get-ecosystem).

Note: open point, verifiable-trust-vpr-spec#204 items 15 and 16.

#### [IDX-ES-QRY-3] Get Ecosystem History

`GET /v5/ecosystem/history/{id}`

Retrieve the activity timeline of an ecosystem, newest first: the ecosystem itself and its EGF versions and documents. Acceptances of the EGF are served by [List Acceptances](#idx-gf-qry-4-list-acceptances). *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The ecosystem id |
| `entity_types` | enum[] | no | Comma-separated `entity_type` values to keep, among `ECOSYSTEM`, `GOVERNANCE_FRAMEWORK_VERSION`, `GOVERNANCE_FRAMEWORK_DOCUMENT`. Default: all |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** the [History Model](#history-model) envelope, `entity_type` `ECOSYSTEM`. Each item keeps its own `entity_type` and `entity_key`.

Vocabulary, as emitted:

| `event` (`module`, `type`) | `msg` | `entity_type` |
| --- | --- | --- |
| none (seeded) | `null` | `ECOSYSTEM`, `GOVERNANCE_FRAMEWORK_VERSION`, `GOVERNANCE_FRAMEWORK_DOCUMENT` |
| (`ec`, `create_ecosystem`) | `MsgCreateEcosystem` | `ECOSYSTEM`; `GOVERNANCE_FRAMEWORK_VERSION` (`gfv_id`, version 1); `GOVERNANCE_FRAMEWORK_DOCUMENT` (`gfd_id`) |
| (`ec`, `update_ecosystem`) | `MsgUpdateEcosystem` | `ECOSYSTEM` (`vs_id`, `ecosystem_vs_history`) |
| (`ec`, `archive_ecosystem`) | `MsgArchiveEcosystem` | `ECOSYSTEM` (`archived`, `archived_at`) |
| (`gf`, `add_governance_framework_document`) on an EGF | `MsgAddGovernanceFrameworkDocument` | `GOVERNANCE_FRAMEWORK_VERSION` when created; `GOVERNANCE_FRAMEWORK_DOCUMENT` |
| (`gf`, `increase_active_governance_framework_version`) with `ecosystem_id` | `MsgIncreaseActiveGovernanceFrameworkVersion` | `ECOSYSTEM`; `GOVERNANCE_FRAMEWORK_VERSION` |

**Errors:** 404 when no ecosystem has that id at the response block.

### Governance Framework methods

A [GovernanceFrameworkVersion](https://verana-labs.github.io/verifiable-trust-vpr-spec/#governanceframeworkversion) belongs to an ecosystem (EGF, `ecosystem_id` set), to a corporation (CGF, `corporation_id` set), or to neither: a version with no owner is a version of the network governance framework (NGF), listed in `network_governance_framework_versions`. As on the node, the absent owner is rendered `"0"`. Documents are returned nested in their version only. Versions and documents are never deleted.

The `GovernanceFrameworkVersion` object returned by these methods carries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `ecosystem_id` | string | Owning ecosystem, `"0"` for a CGF or NGF version |
| `corporation_id` | string | Owning corporation, `"0"` for an EGF or NGF version |
| `created` | timestamp | Creation time |
| `version` | number | Version number, from 1 |
| `active_since` | timestamp \| null | Activation time; `null` for a draft |
| `documents` | GovernanceFrameworkDocument[] | `id`, `gfv_id`, `created`, `language`, `url`, `digest_sri`, plus `modified` *(indexer-computed: block time of the last `add_governance_framework_document` that set its `url` and `digest_sri`; `created` when none)*; ordered by `language` |
| `subject` | enum | *(indexer-computed)* `ECOSYSTEM`, `CORPORATION` or `NETWORK` |
| `acceptance_deadline` | timestamp \| null | *(indexer-computed)* End of the grace period opened by the activation of this version, kept per version |
| `in_force` | boolean | *(indexer-computed)* This is the version in force of its subject at the response block |
| `in_force_until` | timestamp \| null | *(indexer-computed)* `active_since` of the next activated version of the same subject; `null` while in force and for a draft |

The version in force of an ecosystem or a corporation is its `active_version`. The version in force of the NGF is the last listed version whose `active_since` is set ([GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance)).

The subject stores only the deadline of its last activation, and a later activation replaces it. The indexer keeps the deadline of each version:

- `increase_active_governance_framework_version` (`gfv_id`, `active_since`, `acceptance_deadline`): sets `active_since` and `acceptance_deadline` of version `gfv_id`;
- version 1 created with an ecosystem or a corporation: active from creation, `acceptance_deadline` null;
- genesis: the version in force of each subject takes the subject's `acceptance_deadline` (`ngf_acceptance_deadline` for the NGF); earlier versions take `null`, since an exported genesis does not carry their deadlines.

Sources of versions and documents:

- `create_corporation` (`gfv_id`, `gfd_id`) and `create_ecosystem` (`gfv_id`, `gfd_id`), which emit no gf event: version 1 of the new subject, `created` and `active_since` = the block time; one document with `created` = the block time, `language`, `url` = `doc_url` and `digest_sri` = `doc_digest_sri` from the decoded message.
- `add_governance_framework_document` (`gfv_id`, `gfd_id`, `corporation_id` absent on the network path): when `gfv_id` is new, a version with `created` = the block time, `version` from the decoded message, `active_since` null, owned by the decoded message's `ecosystem_id`, or by the acting `corporation_id` when `ecosystem_id` is `0`, or by the network when `network` is `true` (then appended to `network_governance_framework_versions`). When `gfd_id` is new, a document with `created` = the block time and `language` = `doc_language`; otherwise the existing document of that (`gfv_id`, `language`) gets the new `url` and `digest_sri`. `url` and `digest_sri` come from `doc_url` and `doc_digest_sri`.
- `increase_active_governance_framework_version`: as above.
- Genesis `versions[]`, `documents[]`, `network_governance`.

#### [IDX-GF-QRY-1] Get Governance Framework Version

`GET /v5/governance-framework/get/{id}`

Retrieve one governance framework version with its documents. *Aligned with VPR [[MOD-GF-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-gf-qry-1-get-governance-framework-version).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The version id (`gfv_id`) |
| `preferred_language` | string | no | Return one document: the one in this language, else in the owner's `language`, else the earliest (for the NGF, which has no owner language: this language, else the earliest). Without it, every document |

Languages are compared case-insensitively, as the node does; the earliest document is the one with the lowest `created`, then the lowest `id`. The same selection applies wherever `preferred_language` refers to this method.

**Response:** `{ version: GovernanceFrameworkVersion, block_height }`.

**Errors:** 404 when no version has that id at the response block.

#### [IDX-GF-QRY-2] List Governance Framework Versions

`GET /v5/governance-framework/list`

Retrieve the versions of one subject: an ecosystem, a corporation, or the network. *Indexer-specific (the chain returns versions only nested in their owner).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | conditional | EGF versions of this ecosystem |
| `corporation_id` | uint64 | conditional | CGF versions of this corporation |
| `network` | boolean | conditional | `true`: NGF versions |
| `active_only` | boolean | no | `true`: only the version in force |
| `preferred_language` | string | no | As in [Get Governance Framework Version](#idx-gf-qry-1-get-governance-framework-version) |

Exactly one of `ecosystem_id`, `corporation_id` and `network=true` is required; anything else is HTTP 400.

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination). Within one subject, ascending `id` is ascending `version`.

**Response:** `{ versions: GovernanceFrameworkVersion[], block_height }`.

**Errors:** 400 unless exactly one subject is given. 404 when the ecosystem or corporation does not exist at the response block.

#### [IDX-GF-QRY-3] Get Ecosystem Acceptance

`GET /v5/governance-framework/acceptance`

Retrieve the [EcosystemAcceptance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#ecosystemacceptance) of a corporation for an ecosystem: the last EGF version it accepted. *Aligned with VPR [[MOD-GF-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-gf-qry-2-get-ecosystem-acceptance).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | yes | The ecosystem |
| `corporation_id` | uint64 | yes | The accepting corporation |

**Response:** `{ acceptance, block_height }`, where `acceptance` carries:

| Field | Type | Description |
| --- | --- | --- |
| `ecosystem_id`, `corporation_id` | string | Key |
| `version` | number | Last EGF version accepted |
| `accepted` | timestamp | Block time of the last acceptance |
| `version_in_force` | number | *(indexer-computed)* The ecosystem's `active_version` at the response block |
| `current` | boolean | *(indexer-computed)* `version` = `version_in_force` |
| `in_grace` | boolean | *(indexer-computed)* Not `current`, and the response block's time is before the ecosystem's `acceptance_deadline` ([GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance) step 2) |

Source: `accept_governance_framework_version` with `ecosystem_id` (`corporation_id`, `version`, `accepted` = `now`), which replaces the row; genesis `ecosystem_acceptances[]`.

**Errors:** 404 when no entry exists at the response block. The controller of an ecosystem has no entry and accepts nothing: use [Check Acceptance](#idx-gf-qry-6-check-acceptance).

#### [IDX-GF-QRY-4] List Acceptances

`GET /v5/governance-framework/acceptances`

List governance framework acceptances of one kind, as current state or as history, or list the parties that have not accepted the version in force. The VPR leaves the history of acceptances, and the list of parties that have not yet accepted, to indexers ([[MOD-GF-MSG-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-gf-msg-2-increase-active-governance-framework-version), [[MOD-GF-MSG-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-gf-msg-3-accept-governance-framework-version)). *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `kind` | enum | yes | `ECOSYSTEM` (EGF: `EcosystemAcceptance` entries), `NETWORK` (NGF: `Corporation.accepted_ngf_version`), `CORPORATION` (CGF: `DelegateAuthorization.accepted_cgf_version` of each delegate) |
| `ecosystem_id` | uint64 | conditional | `ECOSYSTEM`: the ecosystem. With `kind` = `ECOSYSTEM`, at least one of `ecosystem_id` and `corporation_id` |
| `corporation_id` | uint64 | conditional | `ECOSYSTEM`, `NETWORK`: the accepting corporation. `CORPORATION`: the corporation whose CGF is accepted; at least one of `corporation_id` and `delegate` |
| `delegate` | string | no | `CORPORATION`: the delegate account |
| `version` | integer | no | Rows of this accepted version |
| `pending` | boolean | no | `true`: the parties that have not accepted the version in force (below). Not combinable with `history` or `version` |
| `history` | boolean | no | `true`: one row per acceptance event instead of the current state |

**Rows.** Each row is an `Acceptance`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | *(indexer-computed)* The pagination cursor. Current state: the `EcosystemAcceptance` row id (`ECOSYSTEM`), the corporation id (`NETWORK`), the `DelegateAuthorization` row id (`CORPORATION`). Pending: the corporation id (`ECOSYSTEM`, `NETWORK`), the `DelegateAuthorization` row id (`CORPORATION`). History: `activity_id` |
| `kind` | enum | As requested |
| `ecosystem_id` | string \| null | `ECOSYSTEM` only |
| `corporation_id` | string | The accepting corporation (`ECOSYSTEM`, `NETWORK`), or the corporation whose CGF the delegate accepts (`CORPORATION`) |
| `delegate` | string \| null | `CORPORATION` only |
| `version` | number \| null | Accepted version; `null` when the party has accepted none (a pending row, or a delegate whose `accepted_cgf_version` is `0`) |
| `accepted` | timestamp \| null | Block time of the acceptance: `EcosystemAcceptance.accepted`; for `NETWORK` and `CORPORATION`, the `now` of the latest acceptance event (for `NETWORK`, the corporation's creation when it has accepted nothing since); `null` when unknown (genesis) or none |
| `version_in_force` | number \| null | *(indexer-computed)* Version in force of the subject at the response block; `null` on history rows |
| `current` | boolean \| null | *(indexer-computed)* `version` = `version_in_force`; `null` on history rows |
| `in_grace` | boolean \| null | *(indexer-computed)* Not `current`, the acceptance check still passes on the grace period at the response block ([GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance), [GF-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-2-corporation-governance-framework-acceptance-by-a-delegate), [GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance) step 2: an accepted version exists, except for `NETWORK`, and the time is before the subject's deadline); `null` on history rows |
| `height`, `tx_hash`, `activity_id` | string \| null | History rows: the block, the transaction (`null` for genesis) and the [ActivityItem](#activityitem) `id` of the acceptance |

**Current state** (default). `ECOSYSTEM`: the live `EcosystemAcceptance` entries. `NETWORK`: one row per corporation. `CORPORATION`: one row per live `DelegateAuthorization`.

**History** (`history=true`). One row per event: `ECOSYSTEM` and `NETWORK` from `accept_governance_framework_version` (`corporation_id`, `ecosystem_id` or `network`, `version`, `now`); `NETWORK` also from `create_corporation` (`accepted_ngf_version`, `now`); `CORPORATION` from `accept_corporation_governance_framework` (`corporation_id`, `signer` = the delegate, `version`, `now`); and the genesis rows.

**Pending** (`pending=true`). The parties that have not accepted the version in force at the response block, `current` false, `in_grace` showing whether they still act:

- `ECOSYSTEM` (requires `ecosystem_id`): the parties of the ecosystem, other than its controller. A party is a corporation that holds a live `Accreditation` entry or a live `ParticipationTrustDeposit` in one of the ecosystem's schemas. A party with no `EcosystemAcceptance` gets a row with `version` null;
- `NETWORK`: the corporations whose `accepted_ngf_version` is not the NGF version in force (as [List Corporations](#idx-co-qry-2-list-corporations) with `ngf_pending=true`);
- `CORPORATION` (requires `corporation_id`): the live delegate authorizations of the corporation whose `accepted_cgf_version` is not its `active_version`.

Every mode supports pagination on `id` through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** `{ acceptances: Acceptance[], block_height }`.

**Errors:** 400 when `kind` is missing, a required key for the kind is missing, or `pending` is combined with `history` or `version`.

#### [IDX-GF-QRY-5] Get Governance Framework Params

`GET /v5/governance-framework/params`

Retrieve the gf module parameters and the network governance variables in force at the response block. *Aligned with VPR [[MOD-GF-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-gf-qry-3-list-module-parameters).*

Tier: v5.0

(No method-specific parameters.)

**Response**, as the node:

| Field | Type | Description |
| --- | --- | --- |
| `params` | object | `{ gf_acceptance_grace_min }`, a duration: from genesis, then the `params` of the decoded message of each (`gf`, `update_module_parameters`) event |
| `council_account` | string | The council group policy account: the x/group policy derived from policy sequence 1, fixed for the chain and required in the x/group genesis (`GET /gf/v1/params` returns it) |
| `network_governance_framework_versions` | string[] | Ids of the NGF versions, in version order |
| `ngf_acceptance_deadline` | timestamp \| null | End of the grace period of the last NGF activation |
| `ngf_version` | number | The NGF version in force: the last listed version whose `active_since` is set |
| `block_height` | string | The response block |

Note: open point, verifiable-trust-vpr-spec#200 item 13.

#### [IDX-GF-QRY-6] Check Acceptance

`GET /v5/governance-framework/check-acceptance`

Answer, for a corporation, an ecosystem and a time t, whether the corporation could act in the ecosystem at t: whether it had accepted the EGF version in force, or a former one inside the grace period of the activation, and whether it was barred there. The VPR runs these checks on transactions only ([GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance), [BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)); for acts that reach no transaction, the counterparty enforces them through its indexer ([CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), [PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to), [TR-5](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)). The resolver and the TRQP methods use the same evaluation. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | yes | The ecosystem |
| `corporation_id` | uint64 | yes | The corporation that acts |
| `at` | timestamp | no | The time t, RFC 3339; fractional seconds are truncated. Default: the response block's time. MUST NOT be later than the response block's time |

**Evaluation.** Let H be the last block whose time is at or before t, e the ecosystem and c the corporation at H:

1. `controller_corporation_id` = the owner of `e.vs_id`; `is_controller` = it is c. The controller accepts nothing and is never barred in its own ecosystem.
2. The version in force at t is `e.active_version` at H; its `acceptance_deadline` is the one kept for that version ([Governance Framework methods](#governance-framework-methods)), which equals `e.acceptance_deadline` at H.
3. `acc` = `EcosystemAcceptance[(e, c)]` at H. `accepted` = `acc` exists and its `version` is the version in force.
4. `in_grace` = not `accepted`, `acc` exists, the deadline is set and t is before it.
5. `passes` = `is_controller` or `accepted` or `in_grace` (GF-CHECK-3 at t).
6. `barred_in_ecosystem` = an `EcosystemBar` for (e, c) is live at H ([Get Ecosystem Bar](#idx-td-qry-7-get-ecosystem-bar)); always `false` for the controller.
7. `may_act` = `is_controller`, or `passes` and not `barred_in_ecosystem`.

**Response:**

| Field | Type | Description |
| --- | --- | --- |
| `ecosystem_id`, `corporation_id` | string | As requested |
| `at` | timestamp | t |
| `evaluated_height` | string | H |
| `controller_corporation_id` | string | Controller of the ecosystem |
| `is_controller` | boolean | Step 1 |
| `version_in_force` | number | Step 2 |
| `version_in_force_gfv_id` | string | The `GovernanceFrameworkVersion` id of that version |
| `active_since` | timestamp | Its `active_since` |
| `acceptance_deadline` | timestamp \| null | Its deadline |
| `accepted_version` | number \| null | `acc.version` at H, `null` when no entry |
| `accepted_at` | timestamp \| null | `acc.accepted` at H |
| `accepted` | boolean | Step 3 |
| `in_grace` | boolean | Step 4 |
| `passes` | boolean | Step 5 |
| `barred_in_ecosystem` | boolean | Step 6 |
| `may_act` | boolean | Step 7 |
| `block_height` | string | The response block |

The method does not check the NGF ([GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance)), the participation and corporation bars of a given entry ([Accreditation State](#accreditation-state)), or any role-specific rule.

**Errors:** 400 when `at` is later than the response block's time or not a timestamp. 404 when the ecosystem or the corporation does not exist at H.

**Example.** Zenith Repairs (corporation 4) issued its Service credential under schema 1 of ecosystem 1 at block 4803, one block after accepting EGF version 1. `GET /v5/governance-framework/check-acceptance?ecosystem_id=1&corporation_id=4&at=2026-12-01T06:40:10Z` with `At-Block-Height: 12001`:

```json
{
  "ecosystem_id": "1",
  "corporation_id": "4",
  "at": "2026-12-01T06:40:10Z",
  "evaluated_height": "4803",
  "controller_corporation_id": "1",
  "is_controller": false,
  "version_in_force": 1,
  "version_in_force_gfv_id": "4",
  "active_since": "2026-12-01T00:10:00Z",
  "acceptance_deadline": null,
  "accepted_version": 1,
  "accepted_at": "2026-12-01T06:40:05Z",
  "accepted": true,
  "in_grace": false,
  "passes": true,
  "barred_in_ecosystem": false,
  "may_act": true,
  "block_height": "12001"
}
```

With `at=2026-12-01T06:40:00Z` (block 4801, before the acceptance), `accepted_version` and `accepted_at` are `null` and `passes` and `may_act` are `false`.

### Credential Schema methods

A [CredentialSchema](https://verana-labs.github.io/verifiable-trust-vpr-spec/#credentialschema) belongs to one ecosystem. Its declarations (`subject_kind`, `presentation_mode`, `credential_format`, `credential_anchoring`, `digest_algorithm`) are immutable; its validity periods, `presentation_validity_period` and `verifier_credential_schema_ids` change through updates, which apply to what follows them, so the history of those values is part of the record. Credential schemas are never deleted.

The `CredentialSchema` object returned by these methods carries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `ecosystem_id` | string | Owning ecosystem |
| `created` | timestamp | Creation time |
| `archived` | boolean | Archive flag |
| `json_schema` | string | The stored JSON Schema, canonical, with the chain `$id` |
| `issuer_grantor_accreditation_validity_period`, `verifier_grantor_accreditation_validity_period`, `issuer_accreditation_validity_period`, `verifier_accreditation_validity_period`, `holder_accreditation_validity_period` | number | Validity periods, in days |
| `issuer_onboarding_mode` | enum | `ISSUER_ONBOARDING_MODE_OPEN`, `ISSUER_ONBOARDING_MODE_ECOSYSTEM_ONBOARDING_PROCESS`, `ISSUER_ONBOARDING_MODE_GRANTOR_ONBOARDING_PROCESS` |
| `verifier_onboarding_mode` | enum | `VERIFIER_ONBOARDING_MODE_OPEN`, `VERIFIER_ONBOARDING_MODE_ECOSYSTEM_ONBOARDING_PROCESS`, `VERIFIER_ONBOARDING_MODE_GRANTOR_ONBOARDING_PROCESS`, `VERIFIER_ONBOARDING_MODE_CREDENTIAL` |
| `verifier_credential_schema_ids` | string[] | Schemas whose holders may verify under `VERIFIER_ONBOARDING_MODE_CREDENTIAL`, as stored |
| `holder_onboarding_mode` | enum | `HOLDER_ONBOARDING_MODE_ISSUER_ONBOARDING_PROCESS`, `HOLDER_ONBOARDING_MODE_NO_ONBOARDING_PROCESS` |
| `subject_kind` | enum | `SUBJECT_KIND_SERVICE`, `SUBJECT_KIND_PERSON` |
| `presentation_mode` | enum | `PRESENTATION_MODE_PUBLIC`, `PRESENTATION_MODE_ON_REQUEST`, `PRESENTATION_MODE_ON_APPROVAL`; `PRESENTATION_MODE_UNSPECIFIED` for a `SUBJECT_KIND_PERSON` schema |
| `credential_format` | enum | `CREDENTIAL_FORMAT_W3C_JSONLD`, `CREDENTIAL_FORMAT_ANONCREDS`, `CREDENTIAL_FORMAT_SD_JWT`, `CREDENTIAL_FORMAT_MDOC` |
| `credential_anchoring` | enum | `CREDENTIAL_ANCHORING_NO_DIGEST`, `CREDENTIAL_ANCHORING_DIGEST`, `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` |
| `presentation_validity_period` | duration | `"0s"` when none |
| `pricing_asset_type` | enum | `COIN`, `FIAT` |
| `pricing_asset` | string | Denom or ISO 4217 code |
| `digest_algorithm` | string | `sha384` or `sha512` |
| `root_accreditation_ids` | string[] | Root `ECOSYSTEM` entries, as stored on chain |
| `json_schema_id` | string | *(indexer-computed)* The schema's `vpr:` reference, `vpr:verana:<chain-id>:cs:<id>`, the `$id` of `json_schema` |
| `active_root_accreditation_id` | string \| null | *(indexer-computed)* The entry of `root_accreditation_ids` whose `accreditation_state` is `ACTIVE` at the response block (at most one), else `null` |
| `modified` | timestamp | *(indexer-computed)* Block time of the latest [ActivityItem](#activityitem) with `entity_type` `CREDENTIAL_SCHEMA` and this key; `created` when there is none |
| `archived_at` | timestamp \| null | *(indexer-computed)* Block time of the `archive_credential_schema` that set `archived` to `true`; `null` while not archived, and for a schema archived in the genesis state |
| counters | number, `tu` decimal | *(indexer-computed)* The `CredentialSchema` counter fields of [Standard List Filters](#standard-list-filters), scoped to the schema: `accreditations` and its per-role fields, `participations` and its per-role fields, `tu`, `issued`, `verified`, `ecosystem_slash_events` |

Sources:

- `create_credential_schema`: `id` = `schema_id`, `created` = `now`, `json_schema` = the attribute (already canonical with its `$id`); `credential_anchoring` = the attribute when present (defaulted to `CREDENTIAL_ANCHORING_NO_DIGEST`), else the decoded message's. Every other field, `ecosystem_id` included, from the decoded message: the five validity periods (`value` of each, `0` when absent), the enums (sent as numbers, mapped to their names), `verifier_credential_schema_ids`, `presentation_validity_period` (`"0s"` when absent), `pricing_asset_type`, `pricing_asset`, `digest_algorithm`. `archived` false, `root_accreditation_ids` `[]`.
- `update_credential_schema`: the attributes carry the full state after the update: the five validity periods (days), `presentation_validity_period` (bare seconds, rendered `"<seconds>s"`), `verifier_credential_schema_ids` (comma-joined ids; an absent attribute is the empty list).
- `archive_credential_schema`: `archived` = the decoded message's `archive`; the event carries no value.
- `create_root_accreditation`: appends `accreditation_id` to `root_accreditation_ids`. `revoke_accreditation` and `expire_accreditation` of an entry of role `ECOSYSTEM`: remove it. An `ECOSYSTEM` entry that ends by time leaves `root_accreditation_ids` when its `expire_accreditation` is processed, as on chain, and never after `expire_accreditation_skipped`. Note: open point, verifiable-trust-vpr-spec#201 item 12.
- Genesis `credential_schemas[]`: every field as given, except `json_schema`. The node stores it as it stores a created schema: `$id` set to `vpr:verana:<chain-id>:cs:<id>` with the chain-id of the chain being initialised, then JCS-canonicalized (RFC 8785, numbers as IEEE 754 doubles). The indexer MUST apply the same transformation. A restart from an export under a new chain-id therefore changes the `$id` (and `json_schema_id`) of every schema, with no event.

The value of `presentation_validity_period` or `verifier_credential_schema_ids` in force at a time t is read with `At-Block-Height` at the last block whose time is at or before t, or from [Get Credential Schema History](#idx-cs-qry-5-get-credential-schema-history). For a transaction, the value in force is the one when that transaction executed: an `update_credential_schema` later in the same block does not apply to it, and the history gives the order within the block.

Note: open point, verifiable-trust-vpr-spec#202 items 9 and 10.

#### [IDX-CS-QRY-1] Get Credential Schema

`GET /v5/credential-schema/get/{id}`

Retrieve one credential schema. *Aligned with VPR [[MOD-CS-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-2-get-credential-schema).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The schema id |

**Response:** `{ schema: CredentialSchema, block_height }`.

**Errors:** 404 when no schema has that id at the response block.

Note: open point, verifiable-trust-vpr-spec#204 item 2.

#### [IDX-CS-QRY-2] List Credential Schemas

`GET /v5/credential-schema/list`

Retrieve a paginated, filtered list of credential schemas. The chain lists schemas by ecosystem and archive flag only; filtering by declarations, participants or time is served by the indexer. *Aligned with VPR [[MOD-CS-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-1-list-credential-schemas).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | no | Owning ecosystem |
| `archived` | boolean | no | `true`: archived only; `false`: not archived only. Default: both |
| `issuer_onboarding_mode` | enum | no | `IssuerOnboardingMode` name |
| `verifier_onboarding_mode` | enum | no | `VerifierOnboardingMode` name |
| `holder_onboarding_mode` | enum | no | `HolderOnboardingMode` name |
| `subject_kind` | enum | no | `SubjectKind` name |
| `presentation_mode` | enum | no | `PresentationMode` name |
| `credential_format` | enum | no | `CredentialFormat` name |
| `credential_anchoring` | enum | no | `CredentialAnchoring` name |
| `verifier_credential_schema_id` | uint64 | no | Schemas whose `verifier_credential_schema_ids` contains this id |
| `participant_corporation_id` | uint64 | no | Schemas on which this corporation holds a live `Accreditation` entry or a live `ParticipationTrustDeposit` (an entry-less `OPEN` or `CREDENTIAL` party included) |
| `modified_after` | timestamp | no | Schemas whose `modified` is strictly after this time |
| *(standard list filters)* | | no | See [Standard List Filters](#standard-list-filters) |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** `{ schemas: CredentialSchema[], block_height }`, each as in [Get Credential Schema](#idx-cs-qry-1-get-credential-schema).

**Errors:** 400 on an unknown enum name.

#### [IDX-CS-QRY-3] Get JSON Schema

`GET /v5/credential-schema/js/{id}`

Retrieve the JSON Schema document of a credential schema: the stored canonical string, whose `$id` the chain set to `vpr:verana:<chain-id>:cs:<id>`. Clients dereferencing a `vpr:verana:…:cs:<id>` reference SHOULD use this method. *Aligned with VPR [[MOD-CS-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-3-render-json-schema).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The schema id |

**Response:** the `json_schema` string as stored, byte for byte, with `Content-Type: application/json`. The indexer MUST NOT re-canonicalize, reformat or rewrite it.

**Errors:** 404 when no schema has that id at the response block.

Note: open point, verifiable-trust-vpr-spec#202 item 2.
Note: open point, verifiable-trust-vpr-spec#204 item 2.

#### [IDX-CS-QRY-4] Get Credential Schema Params

`GET /v5/credential-schema/params`

Retrieve the cs module parameters in force at the response block. *Aligned with VPR [[MOD-CS-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-4-list-module-parameters).*

Tier: v5.0

(No method-specific parameters.)

**Response:** `{ params: { credential_schema_schema_max_size, credential_schema_issuer_grantor_accreditation_validity_period_max_days, credential_schema_verifier_grantor_accreditation_validity_period_max_days, credential_schema_issuer_accreditation_validity_period_max_days, credential_schema_verifier_accreditation_validity_period_max_days, credential_schema_holder_accreditation_validity_period_max_days, credential_schema_presentation_validity_period_max_days }, block_height }`. `credential_schema_schema_max_size` (bytes) is a decimal string; the six maximums (days) are numbers. Source: genesis, then the `params` of the decoded message of each (`cs`, `update_module_parameters`) event, which replace the whole set.

#### [IDX-CS-QRY-5] Get Credential Schema History

`GET /v5/credential-schema/history/{id}`

Retrieve the activity timeline of a credential schema, newest first: creation, updates of its validity periods, presentation validity period and verifier schema list, archiving, and changes of its root entries. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The schema id |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** the [History Model](#history-model) envelope, `entity_type` `CREDENTIAL_SCHEMA`.

Vocabulary, as emitted:

| `event` (`module`, `type`) | `msg` | `origin` | Change |
| --- | --- | --- | --- |
| none (seeded) | `null` | `GENESIS` | Full state |
| (`cs`, `create_credential_schema`) | `MsgCreateCredentialSchema` | `TX`, `PROPOSAL` | Full state |
| (`cs`, `update_credential_schema`) | `MsgUpdateCredentialSchema` | `TX`, `PROPOSAL` | Validity periods, `presentation_validity_period`, `verifier_credential_schema_ids` |
| (`cs`, `archive_credential_schema`) | `MsgArchiveCredentialSchema` | `TX`, `PROPOSAL` | `archived`, `archived_at` |
| (`ac`, `create_root_accreditation`) | `MsgCreateRootAccreditation` | `TX`, `PROPOSAL` | `root_accreditation_ids` |
| (`ac`, `revoke_accreditation`), role `ECOSYSTEM` | `MsgRevokeAccreditation`, `MsgSlashParticipationTrustDeposit` | `TX`, `PROPOSAL` | `root_accreditation_ids` |
| (`ac`, `expire_accreditation`), role `ECOSYSTEM` | `null` | `END_BLOCK` | `root_accreditation_ids` |

**Errors:** 404 when no schema has that id at the response block.

### Accreditation methods

An `Accreditation` entry binds a verifiable service entry (`vs_id`) to a credential schema in one role. The chain keeps an entry while it is pending, future or effective, and deletes it when it is revoked, slashed, withdrawn before its first validation, or when its window ends. The indexer keeps every entry it has seen, live or deleted ([Deleted and Expired Entries](#deleted-and-expired-entries)).

The response object of every method in this section except [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries) is the `Accreditation` object of [Get Accreditation](#idx-ac-qry-1-get-accreditation).

#### [IDX-AC-QRY-1] Get Accreditation

`GET /v5/accreditation/get/{id}`

Retrieve one `Accreditation` entry by id, live or deleted, with its derived state, its participation deposit and the actions its owner, its validator and the ecosystem controller can take next. *Aligned with VPR [[MOD-AC-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-2-get-accreditation)*, except that the node answers NotFound for a deleted or due entry and the indexer returns it with its [DeletedMarker](#deletedmarker).

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The accreditation id |
| `trust_data` | enum | no | `summary` \| `full`; see [`trust_data` query parameter](#trust_data-query-parameter) |

**Response:** `{ "block_height": string, "accreditation": Accreditation }`. The `Accreditation` object carries:

- **On-chain fields**, with the node's names and rendering ([`Accreditation`](https://verana-labs.github.io/verifiable-trust-vpr-spec/#accreditation)): `id`, `schema_id`, `role` (`ISSUER`, `VERIFIER`, `ISSUER_GRANTOR`, `VERIFIER_GRANTOR`, `ECOSYSTEM`, `HOLDER`), `vs_id`, `created`, `effective_from` (null until the first validation), `effective_until` (null = no end), `validation_fees`, `issuance_fees`, `verification_fees` (integer strings in the pricing unit of the schema), `validator_accreditation_id` (`"0"` for a root entry), `onboarding_state` (`PENDING`, `VALIDATED`), `onboarding_exp` (nullable), `onboarding_last_state_change`, `onboarding_fees`, `onboarding_deposit` (integer strings), `onboarding_funding_account` (`""` when nothing is escrowed), `onboarding_summary_digest` (SRI string, `""` when none), `issuance_fee_discount`, `verification_fee_discount` (decimals between `0` and `1`), `vua_reward_rate` (decimal, `null` = the td `vua_reward_rate` applies). For a deleted entry these are the values it had when it ended.
- **Identity** *(indexer-computed)*:
  - `vid`: the identifier of `vs_id` at the response block ([VidRef](#vidref));
  - `corporation_id`: the owner of `vs_id`;
  - `ecosystem_id`: the ecosystem of `schema_id`;
  - `validator_vs_id`, `validator_corporation_id`: the `vs_id` of the validator entry and its owner; `null` for a root entry. The validator entry may be deleted: its last state gives both values.
- **Activity** *(indexer-computed)*: `modified`, the block time of the latest [ActivityItem](#activityitem) of the entry (`entity_type` `ACCREDITATION`) at or before the response block; `adjusted`, the block time of the latest `set_accreditation_effective_until` of the entry, `null` when none.
- **State** *(indexer-computed, at the time of the response block)*: `accreditation_state`, `renewal_pending`, `active`, `recognized`, `excluded_above`, as defined in [Accreditation State](#accreditation-state); `barred` (boolean): the participation or the corporation is barred.
- **Deletion** *(indexer-computed)*: `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason` ([DeletedMarker](#deletedmarker)).
- `participation`: the [ParticipationSummary](#participationsummary) of (`vs_id`, `schema_id`, `role`) at the response block: the live deposit when one exists, else its latest deleted row.
- `creation_path`, `corporation_available_actions[]`, `validator_available_actions[]`, `controller_available_actions[]` *(indexer-computed)*: see [Available Actions Semantics](#available-actions-semantics). A deleted entry keeps its `creation_path` and carries only participation actions ([Actions on deleted entries](#actions-on-deleted-entries)).
- **Counters** *(indexer-computed)*: the `Accreditation` counter fields of [Standard List Filters](#standard-list-filters):
  - `accreditations` and its six per-role fields: active entries of the entry's sub-tree, per [Active Accreditation Count Semantics](#active-accreditation-count-semantics);
  - `tu`: the `tu` of the entry's own participation (`"0.000000000000000000"` when it has no deposit);
  - `issued`: `credential_issuance` records whose `issuer_accreditation_id` is `id`;
  - `verified`: `credential_presentation` records whose `verifier_accreditation_id` is `id`;
  - `ecosystem_slash_events`: `slash_participation_trust_deposit` events on the entry's own participation.
- `trust_data`: when requested, the [VT Summary Envelope](#vt-summary-envelope) for `vid`.

The indexer maintains the on-chain fields from the events of the [Event table](#event-table) and the decoded messages, never by reading `/ac/v1/get`:

| Event | Fields set |
| --- | --- |
| GENESIS `ac.accreditations[]` | Every field, as given (due entries included) |
| `start_onboarding` | Creates the entry: `id`, `schema_id`, `role`, `vs_id`, `validator_accreditation_id` from the event; `validation_fees`, `issuance_fees`, `verification_fees`, `vua_reward_rate` from the message; `created` and `onboarding_last_state_change` = `now`; `onboarding_state` `PENDING`; `onboarding_fees` and `onboarding_deposit` = the amounts of the event's coins; `onboarding_funding_account` from the event (`""` when absent); the discounts `0`; every other field null or empty |
| `renew_onboarding` | `onboarding_state` `PENDING`; `onboarding_last_state_change` = `now`; `onboarding_fees`, `onboarding_deposit`, `onboarding_funding_account` as for `start_onboarding` |
| `validate_onboarding` | `onboarding_state` `VALIDATED`; `onboarding_last_state_change` = `now`; `effective_from`, `effective_until`, `onboarding_exp` from the event (an absent attribute = null); `onboarding_fees`, `onboarding_deposit` `0`, `onboarding_funding_account` `""`; `onboarding_summary_digest` from the message when it is not empty. On a first validation (`effective_from` was null) also the three fees and the two discounts from the message |
| `withdraw_onboarding_request` | `outcome` = `validated`: `onboarding_state` `VALIDATED`, `onboarding_last_state_change` = `now`, escrow fields cleared as above. `outcome` = `deleted`: the entry ends |
| `create_root_accreditation` | Creates a `VALIDATED` `ECOSYSTEM` entry with `validator_accreditation_id` `"0"`; `effective_from` from the event when present, else from the message; `effective_until` and the three fees from the message; `created` and `onboarding_last_state_change` = `now` |
| `self_create_accreditation` | Creates a `VALIDATED` entry; `effective_from` as for a root; `effective_until` from the message; `validation_fees` and `verification_fees` from the message when `role` is `ISSUER`, else `0`; `issuance_fees` `0` |
| `set_accreditation_effective_until` | `effective_until` from the event |
| `revoke_accreditation`, `expire_accreditation`, `expire_accreditation_skipped` | The entry ends ([Deleted and Expired Entries](#deleted-and-expired-entries)) |

Errors: 400 when `id` is not a positive uint64 or `trust_data` is not a listed value; 404 when no entry with that id exists at or before the requested block.

Example (entry `"6"`, Helvetia Trust, at block 12001; `trust_data` omitted). Corporation 1 owns the validator entry `"1"` and controls ecosystem 1, so it holds both the validator and the controller actions:

```json
{
  "block_height": "12001",
  "accreditation": {
    "id": "6",
    "schema_id": "2",
    "role": "ISSUER",
    "vs_id": "6",
    "created": "2026-12-01T05:10:00Z",
    "effective_from": "2026-12-01T05:20:00Z",
    "effective_until": "2027-12-01T05:20:00Z",
    "validation_fees": "0",
    "issuance_fees": "0",
    "verification_fees": "0",
    "validator_accreditation_id": "1",
    "onboarding_state": "VALIDATED",
    "onboarding_exp": "2027-12-01T05:20:00Z",
    "onboarding_last_state_change": "2026-12-01T05:20:00Z",
    "onboarding_fees": "0",
    "onboarding_deposit": "0",
    "onboarding_funding_account": "",
    "onboarding_summary_digest": "",
    "issuance_fee_discount": "0.000000000000000000",
    "verification_fee_discount": "0.000000000000000000",
    "vua_reward_rate": null,
    "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
    "corporation_id": "3",
    "ecosystem_id": "1",
    "validator_vs_id": "1",
    "validator_corporation_id": "1",
    "modified": "2026-12-01T05:20:00Z",
    "adjusted": null,
    "accreditation_state": "ACTIVE",
    "renewal_pending": false,
    "active": true,
    "recognized": true,
    "excluded_above": false,
    "barred": false,
    "deleted": false,
    "deleted_at": null,
    "deleted_height": null,
    "swept_height": null,
    "end_reason": null,
    "creation_path": "ONBOARDING",
    "corporation_available_actions": ["MSG_TYPE_RENEW_ONBOARDING", "MSG_TYPE_REVOKE_ACCREDITATION"],
    "validator_available_actions": ["MSG_TYPE_SET_ACCREDITATION_EFFECTIVE_UNTIL", "MSG_TYPE_REVOKE_ACCREDITATION", "MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT"],
    "controller_available_actions": ["MSG_TYPE_REVOKE_ACCREDITATION", "MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT", "MSG_TYPE_SET_PARTICIPATION_EXCLUSION"],
    "accreditations": 0,
    "accreditations_ecosystem": 0,
    "accreditations_issuer_grantor": 0,
    "accreditations_issuer": 0,
    "accreditations_verifier_grantor": 0,
    "accreditations_verifier": 0,
    "accreditations_holder": 0,
    "tu": "0.050000000000000000",
    "issued": 1,
    "verified": 0,
    "ecosystem_slash_events": 0,
    "participation": {
      "vs_id": "6",
      "schema_id": "2",
      "role": "ISSUER",
      "corporation_id": "3",
      "ecosystem_id": "1",
      "tu": "0.050000000000000000",
      "fiat_cost": "5.000000000000000000",
      "fiat_value": "5.000000000000000000",
      "unrepaid_slash": "0.000000000000000000",
      "unrepaid_fiat": "0.000000000000000000",
      "slash_count": 0,
      "excluded": false,
      "barred": false,
      "accreditation_ids": ["6"],
      "deleted": false,
      "deleted_at": null,
      "deleted_height": null,
      "swept_height": null,
      "end_reason": null
    }
  }
}
```

#### [IDX-AC-QRY-2] List Accreditations

`GET /v5/accreditation/list`

Retrieve a paginated, filtered list of `Accreditation` entries across the network. The chain lists the entries of one `vs_id` only; every other listing is served here. *Aligned with VPR [[MOD-AC-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-1-list-accreditations)*, without its required `vs_id` and its 1,024 cap.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | no | Entries whose `vs_id` the corporation owns |
| `vs_id` | uint64 | no | Entries of this verifiable service entry |
| `vid` | string | no | Entries of the entry whose current identifier is `vid` at the response block (exact string). A former identifier selects nothing: resolve it first with [Get Identifier History](#idx-vs-qry-5-get-identifier-history) |
| `schema_id` | uint64 | no | Entries of this schema |
| `ecosystem_id` | uint64 | no | Entries of the schemas of this ecosystem |
| `role` | enum | no | `ISSUER` \| `VERIFIER` \| `ISSUER_GRANTOR` \| `VERIFIER_GRANTOR` \| `ECOSYSTEM` \| `HOLDER` |
| `accreditation_state` | enum | no | `PENDING` \| `FUTURE` \| `ACTIVE` \| `BARRED` \| `REVOKED` \| `SLASHED` \| `EXPIRED` \| `WITHDRAWN` \| `GENESIS_REMOVED` ([Accreditation State](#accreditation-state)). A deleted state implies `include_deleted=true` |
| `onboarding_state` | enum | no | `PENDING` \| `VALIDATED` |
| `renewal_pending` | boolean | no | Filter on `renewal_pending` |
| `validator_accreditation_id` | uint64 | no | Entries whose validator is this entry; `0` selects root entries |
| `only_valid` | boolean | no | `true` keeps only entries with `active` = `true`, as the node's `only_valid` |
| `barred` | boolean | no | Filter on `barred` |
| `when` | timestamp | no | Entries whose window contains this time: `effective_from` at or before it, `effective_until` null or after it |
| `modified_after` | timestamp | no | Entries whose `modified` is strictly after this time |
| `include_deleted` | boolean | no | Default `false`. `true` includes deleted entries |
| `trust_data` | enum | no | `summary` \| `full` |
| *(standard list filters)* | | no | See [Standard List Filters](#standard-list-filters) |

Filters combine with AND. State filters are evaluated at the time of the response block. Supports `limit`, `min_id`, `max_id` and `sort` on `id` ([Pagination](#pagination), [`sort` query parameter](#sort-query-parameter)).

**Response:** `{ "block_height": string, "accreditations": Accreditation[] }`, each entry as in [Get Accreditation](#idx-ac-qry-1-get-accreditation).

Errors: 400 for a malformed or unknown filter value.

#### [IDX-AC-QRY-3] Get Accreditation History

`GET /v5/accreditation/history/{id}`

Retrieve the activity timeline of one `Accreditation` entry. The history survives the deletion of the entry: it is the only record of a revoked, slashed, withdrawn or expired entry. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The accreditation id |

Supports `limit`, `min_id`, `max_id` and `sort` on `ActivityItem.id` ([Pagination](#pagination)); default newest first.

**Response:** the [History Model](#history-model) envelope, `entity_type` `ACCREDITATION`.

Items, as emitted (`event` = `{module, type}`; `msg` = the message that caused it, or null):

| `event` | `msg` | Origin | Change |
| --- | --- | --- | --- |
| (none) | null | `GENESIS` | Entry seeded from genesis, or ended by an exported genesis (`GENESIS_REMOVED`) |
| `ac` `start_onboarding` | `MsgStartOnboarding` | `TX`, `PROPOSAL` | Created `PENDING` |
| `ac` `renew_onboarding` | `MsgRenewOnboarding` | `TX`, `PROPOSAL` | Back to `PENDING` (renewal) |
| `ac` `validate_onboarding` | `MsgValidateOnboarding` | `TX`, `PROPOSAL` | `VALIDATED`; new window |
| `ac` `withdraw_onboarding_request` | `MsgWithdrawOnboardingRequest` | `TX`, `PROPOSAL` | Back to `VALIDATED` (`outcome` `validated`) or ended (`deleted`) |
| `ac` `create_root_accreditation` | `MsgCreateRootAccreditation` | `TX`, `PROPOSAL` | Created `VALIDATED` (root) |
| `ac` `self_create_accreditation` | `MsgSelfCreateAccreditation` | `TX`, `PROPOSAL` | Created `VALIDATED` |
| `ac` `set_accreditation_effective_until` | `MsgSetAccreditationEffectiveUntil` | `TX`, `PROPOSAL` | New `effective_until` |
| `ac` `revoke_accreditation` | `MsgRevokeAccreditation` | `TX`, `PROPOSAL` | Ended, `end_reason` `REVOKED` |
| `ac` `revoke_accreditation` | `MsgSlashParticipationTrustDeposit` | `TX`, `PROPOSAL` | Ended, `end_reason` `SLASHED` (the cascade that follows a slash of its participation) |
| `ac` `expire_accreditation` | null | `END_BLOCK` | Swept: `swept_height` set; `deleted_at` = `effective_until` |
| `ac` `expire_accreditation_skipped` | null | `END_BLOCK` | Sweep failed: the entry stays stored, ended at `effective_until`, `swept_height` null |

Each window change (`validate_onboarding`, `set_accreditation_effective_until`) is an item with the height and block time at which it was recorded, so that a client can tell an act done under the earlier window from one done after the change. An entry that reaches `effective_until` before the sweep runs is already deleted at `deleted_height` ([Deleted and Expired Entries](#deleted-and-expired-entries)); its item appears when the sweep event is processed. Changes of the participation (slash, exclusion, repayment, mints) change `accreditation_state` without an item here: they are in [Get Participation Trust Deposit History](#idx-td-qry-6-get-participation-trust-deposit-history). A `trigger_resolver` event is an item of the verifiable service entry ([Get Verifiable Service History](#idx-vs-qry-3-get-verifiable-service-history)), not of the accreditation.

Note: open point, verifiable-trust-vpr-spec#201 item 8.

Note: open point, verifiable-trust-vpr-spec#204 item 5.

Errors: 400 for a malformed `id`; 404 when no entry with that id was ever indexed at or before the requested block.

Example item (entry `"7"` validated at block 5041 by the VS account of `vs_id` `"5"`, the service of its validator entry `"4"`):

```json
{
  "id": "312",
  "origin": "TX",
  "height": "5041",
  "time": "2026-12-01T07:00:00Z",
  "tx_hash": "44DDCC8AC87BF3F47F26285EDDA220A63695FDF483800632CED9A45F8DDB7174",
  "msg_index": 0,
  "proposal_id": null,
  "msg": "MsgValidateOnboarding",
  "msg_type_url": "/verana.ac.v1.MsgValidateOnboarding",
  "message": {
    "corporation": "verana1c799jddmlz7segvg6jrw6w2k6svwafganjdznard3tc74n7td7rqn2lclw",
    "signer": "verana1m2676tfaccvw4tx5zz7f65u9y7v5gy23qznk37",
    "id": "7",
    "effective_until": null,
    "validation_fees": "0",
    "issuance_fees": "0",
    "verification_fees": "0",
    "onboarding_summary_digest": "",
    "issuance_fee_discount": "0.000000000000000000",
    "verification_fee_discount": "0.000000000000000000"
  },
  "signer": "verana1m2676tfaccvw4tx5zz7f65u9y7v5gy23qznk37",
  "corporation_id": "2",
  "event": { "module": "ac", "type": "validate_onboarding" },
  "attributes": {
    "accreditation_id": "7",
    "effective_from": "2026-12-01T07:00:00Z",
    "effective_until": "2027-05-30T07:00:00Z",
    "onboarding_exp": "2027-05-30T07:00:00Z",
    "validator_fees": "0uvna",
    "validator_deposit": "0uvna",
    "applicant_deposit": "0uvna",
    "now": "2026-12-01T07:00:00Z"
  },
  "entity_type": "ACCREDITATION",
  "entity_key": "7",
  "changes": {
    "onboarding_state": "VALIDATED",
    "onboarding_last_state_change": "2026-12-01T07:00:00Z",
    "effective_from": "2026-12-01T07:00:00Z",
    "effective_until": "2027-05-30T07:00:00Z",
    "onboarding_exp": "2027-05-30T07:00:00Z",
    "onboarding_fees": "0",
    "onboarding_deposit": "0",
    "onboarding_funding_account": ""
  }
}
```

#### [IDX-AC-QRY-4] Find Beneficiaries

`GET /v5/accreditation/beneficiaries`

Return the entries that an exchange pays: the issuer branch and, for a presentation, the issuer entry and the verifier branch, up to the active root of the schema, barred entries left out. Holders and verifiers use it to compute the fees of an exchange before they accept it. *Aligned with VPR [[MOD-AC-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-4-find-beneficiaries).*

The indexer MUST NOT compute the set itself. It proxies the node's `GET /ac/v1/beneficiaries` at the response block ([Chain-Proxied Fields](#chain-proxied-fields)), passing the request parameters unchanged and the height in the `x-cosmos-block-height` header.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `schema_id` | uint64 | yes | The schema of the exchange |
| `verification` | boolean | yes | `true` for a presentation, `false` for an issuance |
| `issuer_accreditation_id` | uint64 | conditional | The issuer's `ISSUER` entry. Exactly one of `issuer_accreditation_id` and `issuer_vs_id` |
| `issuer_vs_id` | uint64 | conditional | The issuer's service entry, when it holds no active entry |
| `verifier_accreditation_id` | uint64 | conditional | The verifier's `VERIFIER` entry, which MUST be active. Presentation only; at most one of the two verifier references |
| `verifier_vs_id` | uint64 | conditional | The verifier's service entry, when it holds no active entry. No verifier reference at all denotes a Verifiable User Agent |

**Response:** `{ "block_height": string, "accreditations": Accreditation[] | null }`: the node's entries, ordered by id, each completed with the identity fields of [Get Accreditation](#idx-ac-qry-1-get-accreditation) (`vid`, `corporation_id`, `ecosystem_id`, `validator_vs_id`, `validator_corporation_id`) from the indexer's state at that block. `accreditations` is `null` when the node cannot answer for that block (state pruned, node unreachable).

The set at block H reflects the state after H. The amounts an exchange actually paid are those of its record's settlement ([Get Exchange Record](#idx-ex-qry-1-get-exchange-record)), not a later call to this method.

Note: open point, verifiable-trust-vpr-spec#201 items 1, 2, 15 and 26.

Errors: 400 when the reference form is wrong (no or two issuer references, a verifier reference with `verification=false`, two verifier references) or when the node answers InvalidArgument (an inactive verifier entry, an entry of another schema or role, a service-entry reference for a party that holds an active entry); 404 with the node's message when the node answers NotFound (unknown schema, entry or service entry).

#### [IDX-AC-QRY-5] Pending Flat

`GET /v5/accreditation/pending/flat`

Return the open validation tasks of a corporation: every live `Accreditation` entry with `onboarding_state` `PENDING` (a new onboarding or a renewal) whose validator entry is live and owned by that corporation, grouped by ecosystem, then by schema. A validator uses it to check an `onboarding-request` ([VT-PROTO-OP-1](https://verana-labs.github.io/verifiable-trust-spec/#vt-proto-op-onboarding-process)): the entry exists, is pending, and its validator is one of the corporation's entries; the entry's `vid` is its current identifier. *Indexer-specific.*

Scoping is by corporation. Which accounts may act on a task is not part of the answer: a delegate holding `MSG_TYPE_VALIDATE_ONBOARDING` for the corporation ([List Delegate Authorizations](#idx-de-qry-1-list-delegate-authorizations)), the VS account of the validator entry's service when its `msg_types` include it ([Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service)), or the corporation's group.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | yes | The corporation that owns the validator entries |
| `trust_data` | enum | no | `summary` \| `full`, applied to each pending entry |
| `limit` | integer | no | 1..1024, default 64; caps the number of ecosystems returned. `min_id` / `max_id` bound the ecosystem id, so the next page starts at the last ecosystem id + 1 |

**Response:** `{ "block_height": string, "ecosystems": EcosystemPending[] }`, ordered by ecosystem id. Each `EcosystemPending` carries:

- `id`, `vs_id`, `vid`: the ecosystem, its service entry and that entry's identifier at the response block;
- `pending_tasks` (number) *(indexer-computed)*: the pending entries under this ecosystem;
- `schemas[]: CredentialSchemaPending[]`, ordered by schema id. Each carries `id`, `title` and `description` *(indexer-computed, from the JSON Schema `title` and `description`)*, `pending_tasks` (number), and `pending_accreditations[]`: the pending entries of the schema, ordered by id, each an `Accreditation` as in [Get Accreditation](#idx-ac-qry-1-get-accreditation).

A pending renewal past its `effective_until` stays a task until it is validated, withdrawn or revoked ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 3). An entry whose validator entry is deleted is not a task: it can no longer be validated, only withdrawn. One validator entry can hold several pending entries.

Note: open point, verifiable-trust-vpr-spec#201 item 9.

Errors: 400 when `corporation_id` is missing or malformed, or `limit` is out of range; 404 when no corporation with that id exists at the requested block.

#### [IDX-AC-QRY-6] Get Accreditation Params

`GET /v5/accreditation/params`

Retrieve the accreditation module parameters. *Aligned with VPR [[MOD-AC-QRY-6]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-6-list-accreditation-module-parameters).*

Tier: v5.0

No method-specific parameters.

**Response:** `{ "block_height": string, "params": { "accreditation_max_entries_per_participation": number } }`, as the node's `/ac/v1/params`. Source: the genesis `ac.params`, replaced by the `params` of the decoded message of each `ac` `update_accreditation_module_parameters` event (the event type of this module differs from the `update_module_parameters` of the others).

### Trust Deposit methods

A corporation has one `TrustDeposit`, which the chain never deletes, and one `ParticipationTrustDeposit` per participation (`vs_id`, `schema_id`, `role`), which it deletes with no event when it is empty. Trust units are decimals with 18 fractional digits. Fiat amounts are decimals in minor units of `main_fiat_currency`. The fiat value of a balance at a time T is `tu × tu_peg_value` at T ([Trust Unit Index](https://verana-labs.github.io/verifiable-trust-vpr-spec/#trust-unit-index)). Apart from `fiat_value` and the first-genesis gas price of [Get Network Gas Price](#idx-td-qry-9-get-network-gas-price), every amount is taken from the events as emitted, never recomputed. Note: open point, verifiable-trust-vpr-spec#200 item 19.

The indexer maintains the ledger from these events (no event of the trust deposit module records an ecosystem slash: [MOD-TD-MSG-7](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-7-record-ecosystem-slash) emits nothing, and the accreditation module's slash event carries its values):

| Event | `TrustDeposit` of `corporation_id` | `ParticipationTrustDeposit` (`vs_id`, `schema_id`, `role`) |
| --- | --- | --- |
| GENESIS `td.trust_deposits[]`, `td.participation_trust_deposits[]` | Seeded | Seeded |
| `td` `mint_trust_units` | `tu` += `minted_tu`, `fiat_cost` += `minted_fiat`; created when absent | Same; created when absent |
| `ac` `slash_participation_trust_deposit` | `tu` −= `tu_amount`, `fiat_cost` −= `slashed_fiat` | `tu` −= `tu_amount`, `fiat_cost` −= `slashed_fiat`, `unrepaid_slash` += `tu_amount`, `unrepaid_fiat` += `slashed_fiat`, `slash_count` += 1, `excluded` set when `exclude` is `true` |
| `td` `slash_trust_deposit` | `tu` −= `tu_amount`, `fiat_cost` −= `fiat_amount`, `unrepaid_slash` += `tu_amount`, `unrepaid_fiat` += `fiat_amount`, `slash_count` += 1, `excluded` set when `exclude` is `true` | Untouched |
| `td` `repay_slash`, participation form (`vs_id` present) | `tu` += `debt_tu`, `fiat_cost` += `debt_fiat` | `tu` += `debt_tu`, `fiat_cost` += `debt_fiat`, `unrepaid_slash` and `unrepaid_fiat` set to `0` |
| `td` `repay_slash`, network form (`vs_id` absent) | `tu` += `debt_tu`, `fiat_cost` += `debt_fiat`, `unrepaid_slash` and `unrepaid_fiat` set to `0` | Untouched |
| `td` `set_corporation_exclusion` | `excluded` = `excluded`; created when absent | Untouched |
| `ac` `set_participation_exclusion` | Untouched | `excluded` = `excluded`; created when absent; may become empty |
| `ac` `start_onboarding`, `create_root_accreditation`, `self_create_accreditation` | Untouched | `accreditation_id` appended to `accreditation_ids`; created when absent |
| `ac` `revoke_accreditation`, `expire_accreditation`, `withdraw_onboarding_request` with `outcome` `deleted` | Untouched | `accreditation_id` removed; may become empty |

`slash_participation_trust_deposit` names the owning corporation in `corporation_id`. `set_participation_exclusion` carries `corporation_id` only with a bar change; otherwise the corporation is the owner of `vs_id`. After each batch, the indexer tests every participation the batch touched for emptiness and marks an empty one deleted with `end_reason` `EMPTIED` ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 4). A mint whose units round to 0 leaves a cost basis and keeps the deposit. Note: open point, verifiable-trust-vpr-spec#199 item 23. Note: open point, verifiable-trust-vpr-spec#201 item 18.

`EcosystemBar` entries follow the `bar_change` attribute (`added` or `removed`) of `ac` `slash_participation_trust_deposit`, `ac` `set_participation_exclusion` and `td` `repay_slash`, with `ecosystem_id` and `corporation_id` from the same event: `added` appends the event's participation key, `removed` removes it, and the entry is deleted with its last key ([BAR-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-2-maintenance)). Genesis `td.ecosystem_bars[]` seeds them.

#### [IDX-TD-QRY-1] Get Trust Deposit

`GET /v5/trust-deposit/get/{corporation_id}`

Retrieve the trust deposit of a corporation, with its last network slash and repayment and a count of its participations. *Aligned with VPR [[MOD-TD-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-1-get-trust-deposit).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` (path) | uint64 | yes | The corporation |

**Response:** `{ "block_height": string, "trust_deposit": TrustDeposit }`. `TrustDeposit` is the [TrustDepositSummary](#trustdepositsummary) (on-chain `corporation_id`, `tu`, `fiat_cost`, `unrepaid_slash`, `unrepaid_fiat`, `slash_count`, `excluded`; `tu_peg_value` as the node returns it; `fiat_value`, `barred` derived) plus, *(indexer-computed)*:

- `last_slashed`, `last_slashed_height`: block time and height of the latest `td` `slash_trust_deposit` of the corporation; `null` when none;
- `last_repaid`, `last_repaid_height`: the same for the latest network-form `td` `repay_slash`; `null` when none;
- `participations` (number): live `ParticipationTrustDeposit` rows of the corporation's service entries;
- `barred_participations` (number): those of them that are barred;
- `ecosystem_bars` (number): live `EcosystemBar` entries of the corporation.

Network slashes and repayments are on this entry; ecosystem slashes and their repayments are on the participations ([Get Participation Trust Deposit](#idx-td-qry-4-get-participation-trust-deposit)).

Errors: 400 for a malformed `corporation_id`; 404 when the corporation has no `TrustDeposit` at the requested block (it has never minted, been slashed or been excluded).

Example (corporation `"3"`, Helvetia Trust, at block 12001):

```json
{
  "block_height": "12001",
  "trust_deposit": {
    "corporation_id": "3",
    "tu": "0.050000000000000000",
    "fiat_cost": "5.000000000000000000",
    "fiat_value": "5.000000000000000000",
    "tu_peg_value": "100.000000000000000000",
    "unrepaid_slash": "0.000000000000000000",
    "unrepaid_fiat": "0.000000000000000000",
    "slash_count": 0,
    "excluded": false,
    "barred": false,
    "last_slashed": null,
    "last_slashed_height": null,
    "last_repaid": null,
    "last_repaid_height": null,
    "participations": 1,
    "barred_participations": 0,
    "ecosystem_bars": 0
  }
}
```

#### [IDX-TD-QRY-2] Get Trust Deposit Params

`GET /v5/trust-deposit/params`

Retrieve the trust deposit module parameters and the pending decay rate. *Aligned with VPR [[MOD-TD-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-2-list-module-parameters).*

Tier: v5.0

No method-specific parameters.

**Response:** `{ "block_height": string, "params": Params, "pending_tu_decay_rate": string | null }`, as the node's `/td/v1/params`. `Params` carries `trust_deposit_rate`, `main_fiat_currency`, `tu_peg_value_genesis`, `tu_decay_rate`, `epoch_length` (`"<seconds>s"`), `vua_reward_rate`, `vna_total_supply` (integer string), `network_gas_price` (minor fiat units per gas) and `max_gas_per_msg_type[]` (`{ "msg_type_url": string, "max_gas": string }`).

Sources:

- genesis `td.params` and `td.pending_tu_decay_rate`;
- each `td` `update_module_parameters`: `params` from the decoded message; `pending_tu_decay_rate` = the event's `pending_tu_decay_rate` attribute, or `null` when it is absent (no rate pending after the update);
- each `td` `close_epoch` carrying `applied_tu_decay_rate`: `tu_decay_rate` = that value, `pending_tu_decay_rate` = `null`.

`tu_decay_rate` is the rate the next boundary applies. A pending rate is applied after the decline of the boundary that applies it, so it first governs the following boundary.

Note: open point, verifiable-trust-vpr-spec#199 item 8.

Note: open point, verifiable-trust-vpr-spec#199 item 26.

#### [IDX-TD-QRY-3] Get Trust Deposit History

`GET /v5/trust-deposit/history/{corporation_id}`

Retrieve the activity timeline of a corporation's `TrustDeposit`. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` (path) | uint64 | yes | The corporation |

Supports `limit`, `min_id`, `max_id` and `sort` on `ActivityItem.id` ([Pagination](#pagination)); default newest first.

**Response:** the [History Model](#history-model) envelope, `entity_type` `TRUST_DEPOSIT`.

Items, as emitted:

| `event` | `msg` | Origin | Change |
| --- | --- | --- | --- |
| (none) | null | `GENESIS` | Seeded |
| `td` `mint_trust_units` | `MsgValidateOnboarding`, `MsgRecordCredentialIssuance` or `MsgRecordCredentialPresentation` | of the message | Units minted (module call; one item per mint, several per message) |
| `ac` `slash_participation_trust_deposit` | `MsgSlashParticipationTrustDeposit` | `TX`, `PROPOSAL` | Units removed by an ecosystem slash of one of its participations |
| `td` `slash_trust_deposit` | `MsgSlashTrustDeposit` | `PROPOSAL` | Network slash |
| `td` `repay_slash` | `MsgRepaySlash` | `TX`, `PROPOSAL` | Debt repaid, network or participation form |
| `td` `set_corporation_exclusion` | `MsgSetCorporationExclusion` | `PROPOSAL` | Exclusion set or lifted |

There is no item for the ecosystem slash record of the trust deposit module: the `ac` event is the record. The decline of `tu_peg_value` at each epoch changes `fiat_value` without an item.

Errors: 400 for a malformed `corporation_id`; 404 when the corporation has no `TrustDeposit` at or before the requested block.

#### [IDX-TD-QRY-4] Get Participation Trust Deposit

`GET /v5/trust-deposit/participation`

Retrieve the deposit of one participation, live or deleted. A party acting under an `OPEN` or `CREDENTIAL` mode without an entry has one from its first paid exchange: this method serves it all the same. *Aligned with VPR [[MOD-TD-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-4-get-participation-trust-deposit).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_id` | uint64 | yes | The participation's service entry |
| `schema_id` | uint64 | yes | Its schema |
| `role` | enum | yes | Its role, `AccreditationRole` name |

**Response:** `{ "block_height": string, "participation_trust_deposit": ParticipationTrustDeposit, "tu_peg_value": string }`. `ParticipationTrustDeposit` is the [ParticipationSummary](#participationsummary) plus, *(indexer-computed)*:

- `id`: the indexer row id of the deposit row; a deposit created again after it was emptied is a new row ([Pagination](#pagination));
- `vid`: the identifier of `vs_id` at the response block;
- `last_slashed`, `last_slashed_height`: the latest `ac` `slash_participation_trust_deposit` of the participation; `null` when none;
- `last_repaid`, `last_repaid_height`: the latest participation-form `td` `repay_slash`; `null` when none;
- `slashed_tu`, `slashed_fiat`: the sums of `tu_amount` and `slashed_fiat` of the `ac` `slash_participation_trust_deposit` events of this deposit row;
- `repaid_tu`, `repaid_fiat`: the sums of `debt_tu` and `debt_fiat` of its participation-form `td` `repay_slash` events;
- `corporation_barred` (boolean): the `TrustDeposit` of `corporation_id` is barred;
- `ecosystem_barred` (boolean): an `EcosystemBar` exists for (`ecosystem_id`, `corporation_id`).

The key is reusable: the method returns the live deposit when one exists, else the latest deleted one. The chain answers NotFound for an absent deposit, which means neither barred nor excluded.

Errors: 400 when a key parameter is missing or malformed; 404 when the participation never had a deposit at or before the requested block.

Example (the deposit of entry `"8"`, emptied when the entry was revoked; `At-Block-Height: 7000`):

```json
{
  "block_height": "7000",
  "participation_trust_deposit": {
    "id": "14",
    "vs_id": "7",
    "schema_id": "3",
    "role": "VERIFIER",
    "corporation_id": "4",
    "ecosystem_id": "2",
    "tu": "0.000000000000000000",
    "fiat_cost": "0.000000000000000000",
    "fiat_value": "0.000000000000000000",
    "unrepaid_slash": "0.000000000000000000",
    "unrepaid_fiat": "0.000000000000000000",
    "slash_count": 0,
    "excluded": false,
    "barred": false,
    "accreditation_ids": [],
    "deleted": true,
    "deleted_at": "2026-12-01T08:30:00Z",
    "deleted_height": "6121",
    "swept_height": null,
    "end_reason": "EMPTIED",
    "vid": "did:web:zenith-repairs.demos.testnet.verana.network",
    "last_slashed": null,
    "last_slashed_height": null,
    "last_repaid": null,
    "last_repaid_height": null,
    "slashed_tu": "0.000000000000000000",
    "slashed_fiat": "0.000000000000000000",
    "repaid_tu": "0.000000000000000000",
    "repaid_fiat": "0.000000000000000000",
    "corporation_barred": false,
    "ecosystem_barred": false
  },
  "tu_peg_value": "100.000000000000000000"
}
```

#### [IDX-TD-QRY-5] List Participation Trust Deposits

`GET /v5/trust-deposit/participations`

Retrieve participation deposits across the network. The chain reads them by full key only. Participations are their own resource: an entry-less participation is listed here and is not an accreditation. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | no | Deposits of the corporation's service entries |
| `vs_id` | uint64 | no | Deposits of this service entry |
| `vid` | string | no | Deposits of the entry whose current identifier is `vid` |
| `schema_id` | uint64 | no | Deposits of this schema |
| `ecosystem_id` | uint64 | no | Deposits of the schemas of this ecosystem |
| `role` | enum | no | `AccreditationRole` name |
| `barred` | boolean | no | Filter on `barred` |
| `excluded` | boolean | no | Filter on `excluded` |
| `has_accreditations` | boolean | no | `true`: `accreditation_ids` not empty; `false`: entry-less participations |
| `min_tu` / `max_tu` | decimal | no | `tu` lower bound (inclusive) and upper bound (exclusive) |
| `include_deleted` | boolean | no | Default `false` |

Supports `limit`, `min_id`, `max_id` and `sort` on the row `id` ([Pagination](#pagination)).

**Response:** `{ "block_height": string, "participation_trust_deposits": ParticipationTrustDeposit[] }`, each as in [Get Participation Trust Deposit](#idx-td-qry-4-get-participation-trust-deposit), with `tu_peg_value` once at the top level.

Errors: 400 for a malformed filter value.

#### [IDX-TD-QRY-6] Get Participation Trust Deposit History

`GET /v5/trust-deposit/participation-history`

Retrieve the activity timeline of one participation deposit, across every deposit row the key has had. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_id` | uint64 | yes | The participation's service entry |
| `schema_id` | uint64 | yes | Its schema |
| `role` | enum | yes | Its role |

Supports `limit`, `min_id`, `max_id` and `sort` on `ActivityItem.id` ([Pagination](#pagination)); default newest first.

**Response:** the [History Model](#history-model) envelope, `entity_type` `PARTICIPATION_TRUST_DEPOSIT`, `entity_key` `<vs_id>/<schema_id>/<role>`.

Items, as emitted:

| `event` | `msg` | Origin | Change |
| --- | --- | --- | --- |
| (none) | null | `GENESIS` | Seeded, or ended by an exported genesis (`GENESIS_REMOVED`) |
| `td` `mint_trust_units` | `MsgValidateOnboarding`, `MsgRecordCredentialIssuance` or `MsgRecordCredentialPresentation` | of the message | Units minted; deposit created when absent |
| `ac` `slash_participation_trust_deposit` | `MsgSlashParticipationTrustDeposit` | `TX`, `PROPOSAL` | Ecosystem slash: debt recorded, exclusion when `exclude` |
| `td` `repay_slash` (participation form) | `MsgRepaySlash` | `TX`, `PROPOSAL` | Debt repaid |
| `ac` `set_participation_exclusion` | `MsgSetParticipationExclusion` | `TX`, `PROPOSAL` | Exclusion set or lifted; deposit created on exclude |
| `ac` `start_onboarding`, `create_root_accreditation`, `self_create_accreditation` | the matching message | `TX`, `PROPOSAL` | Entry added to `accreditation_ids`; deposit created when absent |
| `ac` `revoke_accreditation` | `MsgRevokeAccreditation` or `MsgSlashParticipationTrustDeposit` | `TX`, `PROPOSAL` | Entry removed |
| `ac` `withdraw_onboarding_request` (`outcome` `deleted`) | `MsgWithdrawOnboardingRequest` | `TX`, `PROPOSAL` | Entry removed |
| `ac` `expire_accreditation` | null | `END_BLOCK` | Entry removed |

The deletion of an empty deposit has no event of its own: its [DeletedMarker](#deletedmarker) fields (`end_reason` `EMPTIED`) are in the `changes` of the item whose batch emptied it.

Errors: 400 when a key parameter is missing or malformed; 404 when the participation never had a deposit at or before the requested block.

#### [IDX-TD-QRY-7] Get Ecosystem Bar

`GET /v5/trust-deposit/bar`

Retrieve the `EcosystemBar` of a corporation in an ecosystem: the barred participations that refuse the corporation's acts in that ecosystem ([BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)). *Aligned with VPR [[MOD-TD-QRY-5]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-5-get-ecosystem-bar).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | yes | The ecosystem |
| `corporation_id` | uint64 | yes | The corporation |

**Response:** `{ "block_height": string, "ecosystem_bar": EcosystemBar }`. `EcosystemBar` carries `id` *(indexer-computed: the indexer row id; a bar created again after it was cleared is a new row)*, the on-chain `ecosystem_id`, `corporation_id` and `participations[]` (`{ "vs_id", "schema_id", "role" }`, in the order they were added), and the [DeletedMarker](#deletedmarker) fields (`end_reason` `CLEARED` or `GENESIS_REMOVED`). A cleared entry returns the list as it was before the removal that cleared it. The key is reusable: the live entry when one exists, else the latest cleared one.

An `EcosystemBar` never feeds `accreditation_state`, `active` or `recognized` ([Accreditation State](#accreditation-state)).

Errors: 400 when a parameter is missing or malformed; 404 when the corporation was never barred in the ecosystem at or before the requested block (the chain answers NotFound when it is not barred).

#### [IDX-TD-QRY-8] List Ecosystem Bars

`GET /v5/trust-deposit/bars`

List the bars of an ecosystem or of a corporation. The chain reads them by full key only. *Indexer-specific.*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | conditional | Bars in this ecosystem |
| `corporation_id` | uint64 | conditional | Bars of this corporation. At least one of the two |
| `include_deleted` | boolean | no | Default `false`; `true` includes cleared entries |

Supports `limit`, `min_id`, `max_id` and `sort` on the row `id` ([Pagination](#pagination)).

**Response:** `{ "block_height": string, "ecosystem_bars": EcosystemBar[] }`, each as in [Get Ecosystem Bar](#idx-td-qry-7-get-ecosystem-bar).

Note: open point, verifiable-trust-vpr-spec#204 item 11.

Errors: 400 when neither filter is given or a value is malformed.

#### [IDX-TD-QRY-9] Get Network Gas Price

`GET /v5/trust-deposit/gas-price`

Return the price of gas for the current epoch, the end of that epoch and the gas caps of fee-granted transactions. Clients use it to sign a fee ([NET-FEE-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-2-required-fee)). *Aligned with VPR [[MOD-TD-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-3-get-network-gas-price).*

Tier: v5.0

No method-specific parameters.

**Response**, as the node's `/td/v1/gas-price`:

| Field | Type | Source |
| --- | --- | --- |
| `block_height` | string | The response block |
| `network_gas_price` | string (decimal) | td param in force, minor fiat units per gas |
| `network_gas_price_native` | string (decimal) | uvna per gas: the `network_gas_price_native` of the latest `td` `close_epoch` at or before the block; before any, the genesis value |
| `epoch` | string | The current epoch: the latest closed epoch + 1, `"0"` when none is closed |
| `epoch_ends` | timestamp | `epoch_origin` + (`epoch` + 1) × `epoch_length` *(indexer-computed)* |
| `max_gas_per_msg_type` | array | td param in force, `{ "msg_type_url", "max_gas" }` |

The genesis value of `network_gas_price_native` is the td genesis `network_gas_price_native` when present (an exported genesis). At a first genesis it is absent and the node computes it once; the indexer computes it the same way, `network_gas_price` × `rate` / 10^`rate_scale` of the genesis exchange rate entry (base FIAT `main_fiat_currency`, quote COIN `uvna`), rounded down to 18 fractional digits ([NET-FEE-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-1-network-gas-price)). `epoch_origin` is the td genesis `epoch_origin`, or, when absent, the genesis time truncated to whole seconds. An absent `last_closed_epoch` means no epoch has closed. Note: open point, verifiable-trust-vpr-spec#199 item 13.

The price does not change inside an epoch. On a boundary whose recomputation failed (`network_gas_price_error` present), the event repeats the ending price, which stays. Note: open point, verifiable-trust-vpr-spec#199 item 2.

Example (block 86401, after epoch 4 closed; list truncated):

```json
{
  "block_height": "86401",
  "network_gas_price": "0.000000250000000000",
  "network_gas_price_native": "0.262500000000000000",
  "epoch": "5",
  "epoch_ends": "2026-12-07T00:00:00Z",
  "max_gas_per_msg_type": [
    { "msg_type_url": "/verana.ac.v1.MsgRecordCredentialIssuance", "max_gas": "1160000" }
  ]
}
```

#### [IDX-TD-QRY-10] List Epochs

`GET /v5/trust-deposit/epochs`

List the closed [epochs](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:epoch), one row per `td` `close_epoch` event: the peg value after the close, the decay rates, the gas price set for the next epoch and the payout status. *Indexer-specific.*

Epochs are keyed by `epoch`, not by block. A block that follows missed boundaries closes several epochs in sequence: it carries one `td` `close_epoch` per epoch, in order, and each gives its own row with the same `closed_height`. Every value is taken from the events, never recomputed.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `payout_status` | enum | no | `PAID` \| `SKIPPED` \| `FAILED` |

Pagination uses `epoch` as the cursor key (`limit`, `min_id`, `max_id` and `sort` apply to it, [Pagination](#pagination)); default newest first.

**Response:** `{ "block_height": string, "epoch_origin": timestamp, "epoch_length": string, "epochs": Epoch[] }`. Each `Epoch`:

| Field | Type | Source |
| --- | --- | --- |
| `epoch` | string | td `close_epoch.epoch` |
| `starts`, `ends` | timestamp | `epoch_origin` + `epoch` × `epoch_length`, and + 1 epoch *(indexer-computed)* |
| `closed_height`, `closed_at` | string, timestamp | The boundary block and its time |
| `tu_peg_value` | string (decimal) | td `close_epoch.tu_peg_value`: the peg after this close |
| `tu_decay_rate` | string (decimal) | td `close_epoch.tu_decay_rate`: the rate applied at this close |
| `applied_tu_decay_rate` | string \| null | td `close_epoch.applied_tu_decay_rate`: the pending rate that became the rate at this close, applied from the next close |
| `network_gas_price_native` | string (decimal) | td `close_epoch.network_gas_price_native`: the price of epoch `epoch` + 1 |
| `network_gas_price_native_target` | string \| null | td attribute of the same name: the target before the clamp; `null` on error |
| `network_gas_price_error` | string \| null | td attribute of the same name |
| `payout_status` | enum | *(indexer-computed)* `PAID`: a `ds` `close_epoch` for this `epoch` with `skipped` `false`; `SKIPPED`: with `skipped` `true` (no block in the epoch, no usable rate or a budget conversion failure; the pool carries over); `FAILED`: td `payout_error` present, no `ds` event (the payout's events were discarded) |
| `payout_error` | string \| null | td `close_epoch.payout_error` |

The `ds` events of an epoch come before its `td` `close_epoch` in the same end block; the indexer pairs them by `epoch`. The payout amounts are in [List Epoch Payouts](#idx-ds-qry-2-list-epoch-payouts). An exported genesis carries the latest closed epoch and the peg without the epochs closed before it: those have no row unless the indexer kept them from before the export.

Note: open point, verifiable-trust-vpr-spec#199 item 1.

Errors: 400 for a malformed bound or an unknown `payout_status`.

Example row (epoch 0):

```json
{
  "epoch": "0",
  "starts": "2026-12-01T00:00:00Z",
  "ends": "2026-12-02T00:00:00Z",
  "closed_height": "17281",
  "closed_at": "2026-12-02T00:00:00Z",
  "tu_peg_value": "99.900000000000000000",
  "tu_decay_rate": "0.001000000000000000",
  "applied_tu_decay_rate": null,
  "network_gas_price_native": "0.262500000000000000",
  "network_gas_price_native_target": "0.262500000000000000",
  "network_gas_price_error": null,
  "payout_status": "PAID",
  "payout_error": null
}
```

#### [IDX-TD-QRY-11] Get TU Peg Value

`GET /v5/trust-deposit/tu-peg-value`

Return the [trust unit peg value](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:trust-unit-peg-value) in force at a time or a block, so that a client can compute the fiat value of any `tu` at that time. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `at` | timestamp | no | The time. Default: the time of the response block. MUST be at or after the genesis time and at or before the time of the response block |

**Response:**

| Field | Type | Source |
| --- | --- | --- |
| `block_height` | string | The response block |
| `at` | timestamp | The evaluated time |
| `tu_peg_value` | string (decimal) | The peg after the last block whose time is at or before `at` ([TrustDepositSummary](#trustdepositsummary)) |
| `last_closed_epoch` | string \| null | The epoch whose close set that value; `null` for the genesis value |
| `updated_height`, `updated_at` | string, timestamp | The block that set it (the boundary block, or the first block for the genesis value) and its time |

The value comes from the genesis `td.tu_peg_value` and each `td` `close_epoch.tu_peg_value`; when one block closes several epochs, the value after the block is that of its last `close_epoch`. The transactions of a boundary block mint at the value before the close: the peg a mint applied is its own `tu_peg_value` ([List Mints](#idx-td-qry-12-list-mints)).

Errors: 400 when `at` is malformed, before the genesis time, or after the time of the response block.

#### [IDX-TD-QRY-12] List Mints

`GET /v5/trust-deposit/mints`

List the trust unit mints ([MOD-TD-MSG-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-1-mint-trust-units)), one row per `td` `mint_trust_units` event. A mint is a module call: no message carries its values. *Indexer-specific.*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | no | Mints credited to this corporation |
| `vs_id` | uint64 | no | Mints of this service entry |
| `schema_id` | uint64 | no | Mints of this schema |
| `ecosystem_id` | uint64 | no | Mints of the schemas of this ecosystem |
| `role` | enum | no | `AccreditationRole` name |
| `tx_hash` | string | no | Mints of this transaction |
| `exchange_id` | string | no | Mints settled by the exchange record with this `exchange_id` (lower-cased lookup) |
| `min_time` / `max_time` | timestamp | no | Block time lower bound (inclusive) and upper bound (exclusive) |

Supports `limit`, `min_id`, `max_id` and `sort` on the row `id` ([Pagination](#pagination)).

**Response:** `{ "block_height": string, "mints": Mint[] }`. Each `Mint`:

| Field | Type | Source |
| --- | --- | --- |
| `id` | string | Indexer row id |
| `height`, `time`, `tx_hash`, `msg_index` | | The batch of the event |
| `msg` | string | Short name of the message that caused it: `MsgValidateOnboarding`, `MsgRecordCredentialIssuance` or `MsgRecordCredentialPresentation` |
| `corporation_id`, `vs_id`, `schema_id`, `role` | | Event attributes |
| `vid`, `ecosystem_id` | string | *(indexer-computed)*: the identifier of `vs_id` at that block; the ecosystem of `schema_id` |
| `amount` | [Coin](#coin) | Event `amount` (bare uvna integer) |
| `minted_tu`, `minted_fiat`, `tu_peg_value` | string (decimal) | Event attributes |
| `exchange_id` | string \| null | *(indexer-computed)*: the `exchange_id` of the `credential_issuance` or `credential_presentation` event of the same batch; `null` for a validation |
| `accreditation_id` | string \| null | *(indexer-computed)*: for a validation, the validated entry (`validate_onboarding.accreditation_id` of the batch); else `null` |

A validation mints to up to two participations (the validator's and the applicant's); an exchange mints to each beneficiary whose deposit share is positive, to the payer participation when its total deposit is positive, and to the Verifiable User Agent issuer when one is named, it is not barred and its reward is positive.

Example (the payer mint of the primary exchange):

```json
{
  "id": "41",
  "height": "4861",
  "time": "2026-12-01T06:45:00Z",
  "tx_hash": "09FFED6CA87BFD4DD2434D1883FEE998BBD03BE16DD36CC64B641B8EA792A47D",
  "msg_index": 0,
  "msg": "MsgRecordCredentialIssuance",
  "corporation_id": "3",
  "vs_id": "6",
  "schema_id": "2",
  "role": "ISSUER",
  "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
  "ecosystem_id": "1",
  "amount": { "denom": "uvna", "amount": "5000000" },
  "minted_tu": "0.050000000000000000",
  "minted_fiat": "5.000000000000000000",
  "tu_peg_value": "100.000000000000000000",
  "exchange_id": "5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
  "accreditation_id": null
}
```

Errors: 400 for a malformed filter value.

### Distribution methods

At each epoch boundary the [distribution pool](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:distribution-pool) pays the validators, the council and the foundation, and burns the rest ([DIST-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#dist-1-epoch-payout-order)). The distribution module has no query service: the indexer is the only reader of its parameters and payouts. The per-validator block counters of the open epoch change every block with no event and are not served; each epoch's counters are known from its `pay_validator` events. The pool balance is the bank balance of the `ds` module account (`/cosmos/bank/v1beta1/balances/{address}`) and has no indexer method.

#### [IDX-DS-QRY-1] Get Distribution Params

`GET /v5/distribution/params`

Retrieve the distribution module parameters. *Indexer-specific*: VPR [[MOD-DS-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ds-msg-1-update-module-parameters) defines them and no query returns them.

Tier: later

No method-specific parameters.

**Response:** `{ "block_height": string, "params": Params }`. `Params` carries the node's `verana.ds.v1.Params` fields: `validator_node_budget`, `council_budget`, `foundation_budget` (decimals, minor fiat units per epoch), `validator_target_uptime`, `validator_min_uptime` (decimals), `foundation_account` (bech32), `vna_holder_max_yield_rate` (decimal, yearly), `unbonding_period` (`"<seconds>s"`), `bonding_enabled` (boolean).

Sources: the genesis `ds.params`, replaced by the `params` of the decoded message of each `ds` `update_module_parameters` event (the message carries the full set). The values in force in a boundary block apply to that block's payout.

Note: open point, verifiable-trust-vpr-spec#204 item 6.

#### [IDX-DS-QRY-2] List Epoch Payouts

`GET /v5/distribution/epochs`

List the payout of each closed epoch: blocks counted, council and foundation payouts, burn, and errors. One row per epoch closed by `td` `close_epoch`, completed from the `ds` events of the same epoch. *Indexer-specific.*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `payout_status` | enum | no | `PAID` \| `SKIPPED` \| `FAILED` |

Pagination uses `epoch` as the cursor key (`limit`, `min_id`, `max_id` and `sort` apply to it, [Pagination](#pagination)); default newest first.

**Response:** `{ "block_height": string, "epochs": EpochPayout[] }`. Each `EpochPayout`:

| Field | Type | Source |
| --- | --- | --- |
| `epoch` | string | `epoch` |
| `closed_height`, `closed_at` | string, timestamp | The boundary block |
| `payout_status` | enum | As in [List Epochs](#idx-td-qry-10-list-epochs) |
| `payout_error` | string \| null | td `close_epoch.payout_error` (`FAILED`) |
| `epoch_blocks` | string \| null | ds `close_epoch.epoch_blocks`; `null` when `FAILED` |
| `council_payout`, `foundation_payout`, `burned` | [Coin](#coin) \| null | ds `close_epoch` attributes of the same names (bare uvna integers); `null` unless `PAID` |
| `council_payout_error`, `foundation_payout_error`, `burn_error` | string \| null | ds `close_epoch` attributes of the same names; a payment that fails stays in the pool |
| `validators` | number | *(indexer-computed)* `pay_validator` events of the epoch |
| `validator_payout_total` | [Coin](#coin) \| null | *(indexer-computed)* sum of their `validator_payout`; `null` unless `PAID` |

Every amount is the one emitted: a shortfall pro-rates the validators' payouts, and the council and foundation receive at most what remains. Note: open point, verifiable-trust-vpr-spec#199 item 10. Bonded-holder yield is not paid by the node (no bonding mechanism exists), so the remainder after the three payments is burned.

Note: open point, verifiable-trust-vpr-spec#199 item 1.

Note: open point, verifiable-trust-vpr-spec#199 item 12.

Errors: 400 for a malformed bound or an unknown `payout_status`.

#### [IDX-DS-QRY-3] List Validator Payouts

`GET /v5/distribution/validator-payouts`

List the per-validator payouts, one row per `ds` `pay_validator` event: the blocks the validator signed and was a member for during the epoch, and what it was paid. *Indexer-specific.*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `validator` | string | no | The validator, as an account (`verana1…`) or an operator address (`veranavaloper1…`) |
| `corporation_id` | uint64 | no | Payouts of the validator whose account is this corporation's `policy_address` |
| `min_epoch` / `max_epoch` | uint64 | no | `epoch` lower bound (inclusive) and upper bound (exclusive) |

Supports `limit`, `min_id`, `max_id` and `sort` on the row `id` ([Pagination](#pagination)).

**Response:** `{ "block_height": string, "validator_payouts": ValidatorPayout[] }`. Each `ValidatorPayout`:

| Field | Type | Source |
| --- | --- | --- |
| `id` | string | Indexer row id |
| `epoch` | string | `pay_validator.epoch` |
| `height`, `time` | string, timestamp | The boundary block |
| `validator` | [ValidatorRef](#validatorref) | From `pay_validator.validator` (the operator bytes as an account address) |
| `signed_blocks`, `member_blocks` | string | Event attributes |
| `validator_payout` | [Coin](#coin) | Event `validator_payout` (bare uvna integer; `0` for a validator under `validator_min_uptime` or a failed payment) |
| `payout_error` | string \| null | Event `payout_error` |

A skipped or failed epoch has no rows. A validator with no member block in the epoch has no row. Note: open point, verifiable-trust-vpr-spec#199 item 11. Note: open point, verifiable-trust-vpr-spec#203 item 6.

Errors: 400 for a malformed `validator` or bound.

### Delegation methods

The Delegation module surfaces three entities of the `de` module: [DelegateAuthorization](https://verana-labs.github.io/verifiable-trust-vpr-spec/#delegateauthorization) (a corporation authorizes a delegate account for some message types), [FeeGrant](https://verana-labs.github.io/verifiable-trust-vpr-spec/#feegrant) (a corporation pays the network fees of an account) and [Sponsorship](https://verana-labs.github.io/verifiable-trust-vpr-spec/#sponsorship) (a sponsor corporation pays the fund movements of another corporation), plus the record of sponsor payment failures. The chain lists delegate authorizations only by corporation and sponsorships only by sponsor, and has no query for fee grants: these methods are the only complete listing. The VS account and its terms are fields of the verifiable service entry ([Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service)).

Running balances (`remaining_spend`, the current cycle end of a periodic entry, the x/feegrant allowance) change with no event. They are served by the node at the response block, as specified in [Chain-Proxied Fields](#chain-proxied-fields). The terms of a grant are indexed from events and decoded messages and never proxied. Times of this module keep the sub-second part the node stores ([Datetime](#datetime)): the indexer takes them from the decoded message and the block header time, not from the event attributes, which carry them truncated to the second.

Accounts (`delegate`, `grantee`) are stored and returned as lower-case bech32. Filters accept either case and compare the decoded address bytes. Note: open point, verifiable-trust-vpr-spec#200 item 12.

#### [IDX-DE-QRY-1] List Delegate Authorizations

`GET /v5/delegation/delegate-authorizations`

Retrieve a filtered list of `DelegateAuthorization` entries, by granting corporation or by delegate. Listing by delegate answers which corporations an account may act for. *Extends VPR [[MOD-DE-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-qry-1-list-delegate-authorizations), which requires `corporation_id`.*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | no | Granting corporation |
| `delegate` | string | no | Delegate account |
| `msg_type` | enum | no | `MsgType` name (`MSG_TYPE_START_ONBOARDING`); keeps entries whose `msg_types` contains it |
| `only_active` | boolean | no | Keeps live entries with `expired` false |
| `cgf_accepted` | boolean | no | Filter on `cgf_accepted` |
| `include_deleted` | boolean | no | Includes revoked and replaced entries (default `false`) |
| `modified_after` | timestamp | no | Entries with an `ActivityItem` strictly after this time |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ delegate_authorizations: DelegateAuthorization[], block_height }`, each entry as in [Get Delegate Authorization](#idx-de-qry-2-get-delegate-authorization), proxied fields included.

**Errors:** 400 when `delegate` is not a bech32 account or `msg_type` is not a `MsgType` name.

#### [IDX-DE-QRY-2] Get Delegate Authorization

`GET /v5/delegation/delegate-authorization`

Retrieve the `DelegateAuthorization` of (`corporation_id`, `delegate`), live or deleted, with its running balance read from the node. *Aligned with VPR [[MOD-DE-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-qry-3-get-delegate-authorization).*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | yes | Granting corporation |
| `delegate` | string | yes | Delegate account |

**Response:** `{ delegate_authorization: DelegateAuthorization, block_height }`. The key is reusable: the live entry is returned when one exists, else the latest deleted one ([Deleted and Expired Entries](#deleted-and-expired-entries)).

`DelegateAuthorization`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id, the pagination cursor. A grant on a live key ends the current row (`end_reason` `REPLACED`) and starts a new row *(indexer-computed)* |
| `corporation_id` | string | Key |
| `delegate` | string | Key: the `grantee` of the message, as the event's `delegate` attribute |
| `msg_types` | enum[] | `MsgType` names, from msg `msg_types` |
| `spend_limit` | Coin[] | From msg `authz_spend_limit`; `[]` when unlimited |
| `remaining_spend` | Coin[] \| null | Proxied from `GET /de/v1/authz/get` at the response block: the stored value. When `period` is set and the stored `expiration` is at or before the block time, the cycle has ended but is not yet reset, and the delegate's next authorized message starts from `spend_limit` |
| `expiration` | timestamp \| null | Proxied from the same route, stored value. With a `period` it is the end of the last cycle the node started. The node moves it to block time + `period` only when the delegate next acts, so it can be in the past |
| `period` | duration \| null | From msg `authz_spend_limit_period`, only when `authz_spend_limit` is set (the node ignores it otherwise) |
| `accepted_cgf_version` | number | Last CGF version the delegate accepted, from `accept_corporation_governance_framework` (`version`, key (`corporation_id`, `signer`)). Kept by a grant on a live key; a grant after a revocation starts at `0`; `0` until accepted. `signer` is emitted as signed (either bech32 case) and is matched to `delegate` by decoded address bytes |
| `cgf_accepted` | boolean | [GF-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-2-corporation-governance-framework-acceptance-by-a-delegate) at the response block: `accepted_cgf_version` equals the corporation's `active_version`, or `accepted_cgf_version` is not `0` and the block time is before the corporation's `acceptance_deadline` *(indexer-computed)* |
| `fee_grant` | boolean | A live `DELEGATE` fee grant exists for the same key ([List Fee Grants](#idx-de-qry-3-list-fee-grants)) *(indexer-computed)* |
| `expired` | boolean | `expiration` as granted is at or before the block time and `period` is null *(indexer-computed)* |
| `granted_at`, `granted_height` | timestamp, string | Block of the grant that started this row *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED`, `REPLACED` or `GENESIS_REMOVED` |

Sources: genesis `de.delegate_authorizations[]`; `grant_delegate_authorization` (`corporation_id`, `delegate`) with the decoded message; `revoke_delegate_authorization`; gf `accept_corporation_governance_framework`. The grant event carries no `now`: the block time is used.

`expired` and `only_active` use the expiration as granted, which the node never moves when `period` is null. A deleted row has `remaining_spend` and `expiration` `null` at any block after its deletion.

**Errors:** 400 when a parameter is missing or malformed; 404 when no entry with that key exists at or before the requested block.

**Example** (any block after 7321):

```json
{
  "delegate_authorization": {
    "id": "1",
    "corporation_id": "2",
    "delegate": "verana1lu5rgxj7jeftkzlauq6jq0tmy0lezkm0nvz5tm",
    "msg_types": ["MSG_TYPE_START_ONBOARDING", "MSG_TYPE_REGISTER_VERIFIABLE_SERVICE"],
    "spend_limit": [],
    "remaining_spend": [],
    "expiration": null,
    "period": null,
    "accepted_cgf_version": 1,
    "cgf_accepted": true,
    "fee_grant": false,
    "expired": false,
    "granted_at": "2026-12-01T01:31:40Z",
    "granted_height": "1101",
    "deleted": false,
    "deleted_at": null,
    "deleted_height": null,
    "swept_height": null,
    "end_reason": null
  },
  "block_height": "12001"
}
```

#### [IDX-DE-QRY-3] List Fee Grants

`GET /v5/delegation/fee-grants`

Retrieve the fee grants through which a corporation pays the network fees of an account, of three kinds, each built from its own source. The main use is a client deciding, before broadcasting, whether the signing account can set the transaction's fee `granter` to the corporation's `policy_address`: `grantor_corporation_id=<corporation>&grantee=<signer>&msg_type=<type>&only_active=true` answers it, since (`grantor_corporation_id`, `grantee`) is a key. *Indexer-specific: the VPR `FeeGrant` has no query; its on-chain realization is the x/feegrant allowance ([[MOD-DE-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-msg-1-grant-fee-allowance)).*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `kind` | enum | no | `DELEGATE`, `VS_ACCOUNT` or `SPONSORSHIP` |
| `grantor_corporation_id` | uint64 | no | Paying corporation |
| `grantee` | string | no | Grantee account |
| `vs_id` | uint64 | no | `VS_ACCOUNT` grants that `vs_id` contributes to |
| `msg_type` | enum | no | `MsgType` name. Keeps grants whose `msg_types` contains it; a `SPONSORSHIP` grant matches when every type URL of that `MsgType` is in `allowed_msg_type_urls` |
| `allowance_present` | boolean | no | Filter on `allowance_present` |
| `only_active` | boolean | no | Keeps live grants with `expired` false and `allowance_present` true |
| `include_deleted` | boolean | no | Includes revoked and replaced grants (default `false`) |
| `modified_after` | timestamp | no | Grants with an `ActivityItem` strictly after this time |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ fee_grants: FeeGrant[], block_height }`.

`FeeGrant`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id, the pagination cursor *(indexer-computed)* |
| `kind` | enum | `DELEGATE`, `VS_ACCOUNT` or `SPONSORSHIP` *(indexer-computed)* |
| `grantor_corporation_id` | string | Key: the paying corporation (the sponsor for `SPONSORSHIP`) |
| `grantee` | string | Key: the account whose fees are paid |
| `granter` | string | The grantor's `policy_address`: the x/feegrant granter and the fee `granter` a transaction names *(indexer-computed)* |
| `msg_types` | enum[] | `MsgType` names the allowance covers; `[]` for `SPONSORSHIP` |
| `allowed_msg_type_urls` | string[] \| null | `SPONSORSHIP` only: the type URLs of td `max_gas_per_msg_type` at the block of the grant, which the node sets as the allowance's message filter *(indexer-computed)*; `null` for the other kinds |
| `spend_limit` | Coin[] | Fee limit per `period`, or in total without one; `[]` when unlimited |
| `expiration` | timestamp \| null | As granted. With a `period` it is the end of the first cycle. The `allowance` holds the stored `period_reset` and `period_can_spend`, which x/feegrant moves forward only when a fee is paid. A `period_reset` at or before the block time means the next fee payment starts a new cycle with the full `period_spend_limit` |
| `period` | duration \| null | Cycle of `spend_limit` |
| `vs_ids` | string[] | `VS_ACCOUNT` only: the grantor's entries whose `vs_account` is the grantee and whose `fee_spend_limit` is not empty, whose sum is `spend_limit` *(indexer-computed)*; `[]` for the other kinds |
| `sponsored_corporation_id` | string \| null | `SPONSORSHIP` only: the corporation whose `policy_address` is the grantee *(indexer-computed)* |
| `allowance_present` | boolean | The x/feegrant slot (`granter`, `grantee`) holds an allowance at the response block *(indexer-computed, rules below)* |
| `allowance` | object \| null | Proxied: the `allowance` of `GET /cosmos/feegrant/v1beta1/allowance/{granter}/{grantee}` at the response block: the stored running balance and `period_reset` |
| `expired` | boolean | `expiration` is at or before the block time and `period` is null *(indexer-computed)* |
| `granted_at`, `granted_height` | timestamp, string | Block that started this row *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED`, `REPLACED` or `GENESIS_REMOVED` |

The node stores a `remaining_spend` on its `FeeGrant` entry but never debits it: fees are drawn from the x/feegrant allowance. The indexer does not serve that field; the balance is in `allowance`.

Sources per `kind`:

| `kind` | Grantee | Rows from | Terms |
| --- | --- | --- | --- |
| `DELEGATE` | A delegate of the grantor | `grant_fee_allowance` and `revoke_fee_allowance` in the batch of a `MsgGrantDelegateAuthorization` or `MsgRevokeDelegateAuthorization` | Event attributes `msg_types` (comma-joined names; the node adds `MSG_TYPE_ACCEPT_CORPORATION_GOVERNANCE_FRAMEWORK`), `spend_limit`, `expiration` (the authorization's, from the decoded message), `period` |
| `VS_ACCOUNT` | The `vs_account` of one or more entries of the grantor | `grant_fee_allowance` and `revoke_fee_allowance` in the batch of a `MsgCreateCorporation`, `MsgRegisterVerifiableService` or `MsgUpdateVerifiableService`, next to `set_vs_account_authorization` or `revoke_vs_account_authorization` | `msg_types` = the event's `msg_types` (every MsgType value with a message on the chain, in enum order); event attributes: `spend_limit` = the summed `fee_spend_limit`, `period` = vs `vs_account_fee_period`, `expiration` = block time (with its sub-second part) + `period` |
| `SPONSORSHIP` | The sponsored corporation's `policy_address` | `grant_sponsorship` whose decoded message has `covers_fees` true; `revoke_sponsorship` | From the message, as the node builds the allowance: `spend_limit` = `fee_spend_limit`; with `fee_spend_limit` and `period` set, `period` = `period` and `expiration` = `expiration`; otherwise `period` null and `expiration` = `expiration` when the sponsorship has no `period`, else null |

A `grant_fee_allowance` on a live key ends the current row with `REPLACED` and starts a new one; `revoke_fee_allowance` ends it with `REVOKED`. A `SPONSORSHIP` grant follows its sponsorship. A raise (`grant_sponsorship` without `now`) of a sponsorship with a live `SPONSORSHIP` row updates that row in place with the new terms. A raise that sets `covers_fees` on a sponsorship without one starts the row. `revoke_sponsorship` ends it with `REVOKED`. Genesis: de `fee_grants[]`, as `DELEGATE` when de `delegate_authorizations[]` holds the same key and as `VS_ACCOUNT` otherwise; de `sponsorships[]` with `covers_fees` true, as `SPONSORSHIP`. A key never holds two kinds: the node refuses a delegate as VS account, a VS account as delegate, and either one in the slot of a sponsorship. Note: open point, verifiable-trust-vpr-spec#200 item 9.

`allowance_present` follows the x/feegrant events of the slot, matched by the decoded `granter` and `grantee`:

1. `set_feegrant` sets it `true`; `revoke_feegrant` sets it `false`, whatever emitted it: a de grant or revocation, a sponsorship, the corporation's own x/feegrant message, or x/feegrant itself when a fee payment exhausts the allowance (an event of the transaction's fee deduction, with no `msg_index`). In the last two cases the de entry stays live.
2. An allowance without a `period` and with an `expiration` is pruned with no event naming the slot, by the x/feegrant end blocker or by `MsgPruneAllowances` (its `prune_feegrant` event names no slot): `allowance_present` is `false` from the first block whose time is at or after `expiration`. The end blocker prunes at most 200 due allowances per block; an allowance still stored after its `expiration` is treated as absent. Note: open point, verifiable-trust-vpr-spec#200 item 22.
3. An allowance with a `period` is never pruned and never removed by exhaustion: x/feegrant builds it as a periodic allowance with no absolute expiration and no total limit, and moves `period_reset` with no event. Every `VS_ACCOUNT` grant is of this form, so its presence changes only with rule 1.
4. Genesis: x/feegrant `allowances[]`.
5. A deleted row has `allowance_present` `false`.

The flag reports whether the slot holds an allowance, not who created it: the node treats any allowance in the slot of a live de entry as its own. Note: open point, verifiable-trust-vpr-spec#200 item 21. `revoke_sponsorship` revokes whatever allowance the slot holds. Note: open point, verifiable-trust-vpr-spec#200 item 5.

**Errors:** 400 when `kind` or `msg_type` is not a known name, or `grantee` is not a bech32 account.

#### [IDX-DE-QRY-4] Get Sponsorship

`GET /v5/delegation/sponsorship`

Retrieve the `Sponsorship` of (`sponsor_corporation_id`, `sponsored_corporation_id`), live or revoked, with its derived `active` and its running balance read from the node. *Aligned with VPR [[MOD-DE-QRY-5]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-qry-5-get-sponsorship).*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sponsor_corporation_id` | uint64 | yes | Sponsor |
| `sponsored_corporation_id` | uint64 | yes | Sponsored corporation |

**Response:** `{ sponsorship: Sponsorship, block_height }`, the live entry when one exists, else the latest revoked one.

`Sponsorship`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id, the pagination cursor *(indexer-computed)* |
| `sponsor_corporation_id` | string | Key |
| `sponsored_corporation_id` | string | Key |
| `msg_types` | enum[] | From msg `msg_types`; `[]` means every paying message type of the sponsorship |
| `spend_limit` | Coin[] | From msg `spend_limit`; `[]` when unlimited |
| `remaining_spend` | Coin[] \| null | Proxied from `GET /de/v1/sponsorship/get` at the response block: the stored value, a finished cycle not yet reset |
| `expiration` | timestamp \| null | Proxied from the same route, stored value |
| `period` | duration \| null | From msg `period` |
| `covers_fees` | boolean | From msg `covers_fees` |
| `fee_spend_limit` | Coin[] | From msg `fee_spend_limit` when `covers_fees` is true, else `[]` |
| `created` | timestamp | The block time of the first `grant_sponsorship`, with its sub-second part (its `now` is truncated); kept by a raise |
| `elected` | boolean | The sponsored corporation's `sponsor_corporation_id` equals `sponsor_corporation_id` *(indexer-computed)* |
| `active` | boolean | `elected`, live, and `period` set or the expiration as granted null or after the block time: the full test of [[FUND-CHECK]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-funding-account-resolution), as the node's List Sponsorships computes it *(indexer-computed)* |
| `expired` | boolean | The expiration as granted is at or before the block time and `period` is null *(indexer-computed)* |
| `fee_allowance_present` | boolean \| null | `allowance_present` of the `SPONSORSHIP` fee grant of this key; `null` when `covers_fees` is false *(indexer-computed)* |
| `last_raised_at`, `last_raised_height` | timestamp \| null, string \| null | Block of the last raise *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED` or `GENESIS_REMOVED` |

Sources: genesis de `sponsorships[]` and co `corporations[].sponsor_corporation_id`; `grant_sponsorship`, a creation when it carries `now` and a raise when it does not, with the terms of the decoded message (proposal `msg`) in both cases; `revoke_sponsorship`, which also clears the sponsored corporation's election when `sponsor_cleared` is `true`; co `set_sponsor` (the elected sponsor is msg `sponsor_corporation_id`, `0` = none). On a raise the node recomputes `remaining_spend`; the indexer serves it only through the proxy. Note: open point, verifiable-trust-vpr-spec#200 items 4 and 14.

An expired sponsorship without a `period` stays stored on chain: it is live, not `active`, and `expired`. Note: open point, verifiable-trust-vpr-spec#200 item 16.

**Errors:** 400 when a parameter is missing or `0`; 404 when no entry with that key exists at or before the requested block.

#### [IDX-DE-QRY-5] List Sponsorships

`GET /v5/delegation/sponsorships`

Retrieve sponsorships by sponsor or by sponsored corporation. Listing by sponsored corporation, including sponsorships it has not elected, is an indexer function. *Extends VPR [[MOD-DE-QRY-6]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-qry-6-list-sponsorships).*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sponsor_corporation_id` | uint64 | no | Sponsor |
| `sponsored_corporation_id` | uint64 | no | Sponsored corporation |
| `active` | boolean | no | Filter on `active` |
| `elected` | boolean | no | Filter on `elected` |
| `covers_fees` | boolean | no | Filter on `covers_fees` |
| `include_deleted` | boolean | no | Includes revoked sponsorships (default `false`) |
| `modified_after` | timestamp | no | Sponsorships with an `ActivityItem` strictly after this time |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ sponsorships: Sponsorship[], block_height }`, each entry as in [Get Sponsorship](#idx-de-qry-4-get-sponsorship), proxied fields included. `active` is a field of the entry, not a wrapper as in the node's list.

#### [IDX-DE-QRY-6] List Sponsor Failures

`GET /v5/delegation/sponsor-failures`

Retrieve the `sponsor_could_not_pay` records: a message of a sponsored corporation whose active sponsor did not cover it ([[FUND-CHECK-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-1-debit)), so that the corporation paid itself. *Indexer-specific.*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `sponsor_corporation_id` | uint64 | no | Sponsor |
| `sponsored_corporation_id` | uint64 | no | Sponsored corporation |
| `msg_type` | enum | no | `MsgType` name |
| `min_time` / `max_time` | timestamp | no | Block time, lower bound inclusive, upper bound exclusive |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ sponsor_failures: SponsorFailure[], block_height }`.

`SponsorFailure`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id |
| `sponsor_corporation_id`, `sponsored_corporation_id` | string | From the event |
| `msg_type` | enum | From the event: the paying message type |
| `totals` | Coin[] | From the event; `[]` when absent |
| `origin` | enum | `TX` or `PROPOSAL` |
| `height`, `time`, `tx_hash`, `msg_index`, `proposal_id` | | As in [ActivityItem](#activityitem) |
| `msg`, `msg_type_url` | string | The message of the batch that emitted it |

The node emits the event when the active sponsor does not list the message type, its `remaining_spend` does not cover the totals, or its account cannot pay them. The record exists only when the message then succeeded: an aborted transaction keeps no events. Note: open point, verifiable-trust-vpr-spec#200 items 11 and 15.

### Digest methods

A [Digest](https://verana-labs.github.io/verifiable-trust-vpr-spec/#digest) entry exists on chain in two cases: the credential digest of a schema whose `credential_anchoring` is `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, created by its `credential_issuance` with no event of its own, and a notarization of `MsgStoreDigest` (`schema_id` `0`). The chain deletes it at `expires`. A credential of a schema whose `credential_anchoring` is `CREDENTIAL_ANCHORING_DIGEST` is anchored in its `credential_issuance` event only, with no entry: [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings) serves it. [Get Digest](#idx-di-qry-1-get-digest) returns an entry for its digest only when the same bytes were stored through `MsgStoreDigest` (`schema_id` `"0"`).

Digests are standard base64 in responses and in `digest` parameters, URL-encoded in a query string. A `digest` parameter MUST decode to 48 or 64 bytes, else the response is HTTP 400.

#### [IDX-DI-QRY-1] Get Digest

`GET /v5/digest/get?digest=`

Retrieve the `Digest` entry of a digest, live or ended. *Aligned with VPR [[MOD-DI-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-qry-1-get-digest).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `digest` | string | yes | Standard base64, URL-encoded |

**Response:** `{ digest: Digest, block_height }`. The key is reusable: the live entry is returned when one exists, else the latest ended one. An entry is live while its `expires` is null or after the block time, whatever the sweep does ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 1). Earlier entries of the same digest, ended before it was anchored again, keep their rows: [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings) returns every row (`digest_entries`) and the row each anchoring relied on (`digest_entry_id`).

`Digest`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id; a digest re-anchored after its entry ended gets a new row *(indexer-computed)* |
| `digest` | string | Key, standard base64 |
| `vs_id` | string | The anchoring entry: msg `vs_id` of `MsgStoreDigest`, or the payer entry of the issuance |
| `vid` | string | Identifier of `vs_id` at the response block *(indexer-computed)* |
| `corporation_id` | string | Owner of `vs_id` *(indexer-computed)* |
| `schema_id` | string | Schema of the issuance; `"0"` for a notarization |
| `ecosystem_id` | string \| null | Ecosystem of `schema_id`; `null` for a notarization *(indexer-computed)* |
| `created` | timestamp | `now` of the creating event |
| `revoked` | timestamp \| null | `now` of `revoke_digest` |
| `expires` | timestamp \| null | `expires` of `store_digest`, or `credential_valid_until` of the issuance |
| `source` | enum | `STORE_DIGEST`, `CREDENTIAL_ISSUANCE` or `GENESIS` *(indexer-computed)* |
| `created_height` | string | Block of the creation *(indexer-computed)* |
| `anchoring_record_id` | string \| null | `CREDENTIAL_ISSUANCE` only: `id` of the exchange record that created the entry *(indexer-computed)* |
| `revoked_height` | string \| null | Block of the revocation *(indexer-computed)* |
| `revoked_by_corporation_id` | string \| null | The corporation of msg `corporation` of the revoking message *(indexer-computed)* |
| `revoked_accreditation_id` | string \| null | `accreditation_id` of `revoke_digest`, present when a VS account revoked in the context of an entry of the authority set |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason` | | [DeletedMarker](#deletedmarker); `end_reason` `EXPIRED` (`deleted_at` = `expires`) or `GENESIS_REMOVED` |

Sources: genesis `di.digests[]`; `store_digest` (`digest`, `vs_id`, `expires`, `now`); `credential_issuance` under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` when no live entry exists for the digest (`vs_id` = payer entry, `schema_id`, `expires` = `credential_valid_until`, `created` = `now`); `revoke_digest`; `expire_digest`, `expire_digest_skipped`. A `credential_issuance` or `MsgStoreDigest` that meets a due entry first emits `expire_digest` for it, then creates the new one (after the issuance event, before the store event). The issuance event is emitted even when the store is a no-op: the indexer MUST test for a live entry itself. Note: open point, verifiable-trust-vpr-spec#202 item 6.

**Errors:** 400 when `digest` is missing, not standard base64, or not 48 or 64 bytes long. Note: open point, verifiable-trust-vpr-spec#204 item 4. 404 when no entry exists for the digest at or before the requested block. A credential of a `CREDENTIAL_ANCHORING_DIGEST` schema never creates an entry; its digest has one only when the same bytes were stored through `MsgStoreDigest` (`schema_id` `"0"`). Note: open point, verifiable-trust-vpr-spec#204 item 2.

**Example** (block 4861 or later, before `2027-12-01T06:45:00Z`):

`GET /v5/digest/get?digest=RdD6tjSzE%2F0XEsZTn2FWbPpQMw8do7lVxsNE%2FxwKxkOXtOU4cxIWo9qXYGrtmj%2Bs`

```json
{
  "digest": {
    "id": "1",
    "digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
    "vs_id": "6",
    "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
    "corporation_id": "3",
    "schema_id": "2",
    "ecosystem_id": "1",
    "created": "2026-12-01T06:45:00Z",
    "revoked": null,
    "expires": "2027-12-01T06:45:00Z",
    "source": "CREDENTIAL_ISSUANCE",
    "created_height": "4861",
    "anchoring_record_id": "2",
    "revoked_height": null,
    "revoked_by_corporation_id": null,
    "revoked_accreditation_id": null,
    "deleted": false,
    "deleted_at": null,
    "deleted_height": null,
    "swept_height": null,
    "end_reason": null
  },
  "block_height": "12001"
}
```

`GET /v5/digest/get?digest=aUWyzpJri8ZzxIE%2F0sG8Zuhq%2B04MWPXWo6zzyVlb9erTmXTYmZpUleb%2BZYTRQ4ze` (the block 5161 credential, schema 3 under `CREDENTIAL_ANCHORING_DIGEST`, whose bytes no `MsgStoreDigest` stored) answers 404.

#### [IDX-DI-QRY-2] List Digests

`GET /v5/digest/list`

Retrieve a filtered list of `Digest` entries. Listing digests is an indexer function. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_id` | uint64 | no | Anchoring entry |
| `corporation_id` | uint64 | no | Owner of the anchoring entry |
| `schema_id` | uint64 | no | Schema; `0` lists notarizations |
| `ecosystem_id` | uint64 | no | Ecosystem of the schema |
| `source` | enum | no | `STORE_DIGEST`, `CREDENTIAL_ISSUANCE` or `GENESIS` |
| `revoked` | boolean | no | `true`: `revoked` set; `false`: `revoked` null |
| `include_deleted` | boolean | no | Includes expired entries (default `false`) |
| `min_created` / `max_created` | timestamp | no | `created`, lower bound inclusive, upper bound exclusive |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ digests: Digest[], block_height }`, each entry as in [Get Digest](#idx-di-qry-1-get-digest).

#### [IDX-DI-QRY-3] List Digest Anchorings

`GET /v5/digest/anchorings?digest=`

Retrieve every `credential_issuance` that carried a digest, earliest first, with the state of the digest's `Digest` entry. The earliest anchoring under an issuer's entry and schema gives the credential's effective issuance time ([TR-4](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)); a holder checks it at reception ([CIT-4](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to)). This is the only source for credentials of `CREDENTIAL_ANCHORING_DIGEST` schemas. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `digest` | string | yes | Standard base64, URL-encoded |
| `vs_id` | uint64 | no | Keeps anchorings whose `payer_vs_id` is this entry |
| `schema_id` | uint64 | no | Keeps anchorings of this schema |

Supports [Pagination](#pagination): `min_id` / `max_id` bound `exchange_record_id`; the default `sort` of this method is `id` ascending (earliest first), `id` being `exchange_record_id`.

**Response:** `{ digest: string, digest_entry: Digest | null, digest_entries: Digest[], anchorings: DigestAnchoring[], block_height }`. `digest_entry` is the [Digest](#idx-di-qry-1-get-digest) entry of the digest at the response block, live or latest ended, `null` when none was ever created. It can be a row created after the credential's own anchoring ended. `digest_entries` lists every row of the digest at the response block, live or ended, by `id` ascending. A credential is judged on the row its earliest anchoring relied on (`digest_entry_id`), never on a later row ([IDX-VT-EVAL-4](#credential-evaluation), step 6).

`DigestAnchoring`:

| Field | Type | Description |
| --- | --- | --- |
| `exchange_record_id` | string | `id` of the [exchange record](#idx-ex-qry-1-get-exchange-record) |
| `exchange_id` | string | As emitted |
| `tx_hash`, `height`, `time`, `msg_index` | | Of the event |
| `schema_id` | string | From the event |
| `credential_anchoring` | enum | The schema's `credential_anchoring` (`CREDENTIAL_ANCHORING_DIGEST` or `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`) *(indexer-computed)* |
| `payer_vs_id` | string | The issuer's entry: `issuer_vs_id`, else the `vs_id` of `issuer_accreditation_id` at that block *(indexer-computed)* |
| `vid` | string | Identifier of `payer_vs_id` at the block of the event *(indexer-computed)* |
| `corporation_id` | string | Owner of `payer_vs_id` *(indexer-computed)* |
| `issuer_accreditation_id`, `issuer_vs_id` | string \| null | As emitted, one of them set |
| `credential_valid_until` | timestamp \| null | As emitted (`CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` only) |
| `duplicate` | boolean | `false` for the earliest anchoring of the digest with the same (`payer_vs_id`, `schema_id`), `true` for every later one *(indexer-computed)* |
| `stored_digest` | boolean | This issuance created the `Digest` entry *(indexer-computed)* |
| `digest_entry_id` | string \| null | `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` only: `id` of the `Digest` row live for the digest once the issuance executed, the one it created or the live entry of the same `vs_id` and `schema_id` it met; `null` under `CREDENTIAL_ANCHORING_DIGEST` *(indexer-computed)* |

`duplicate` is computed over every anchoring of the digest, whatever the filters and the page. Anchorings under another entry or schema each have their own earliest anchoring: the resolver disregards them for an issuer they do not belong to. A re-sent issuance on a live `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` entry leaves the entry unchanged, so its `credential_valid_until` can differ from the entry's `expires`. Note: open point, verifiable-trust-vpr-spec#201 item 24.

**Errors:** 400 as [Get Digest](#idx-di-qry-1-get-digest). A digest never anchored returns HTTP 200 with an empty `anchorings` (and a `digest_entry` for a notarization).

**Example** (block 4861 or later):

```json
{
  "digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
  "digest_entry": {
    "id": "1",
    "digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
    "vs_id": "6",
    "schema_id": "2",
    "created": "2026-12-01T06:45:00Z",
    "revoked": null,
    "expires": "2027-12-01T06:45:00Z",
    "deleted": false
  },
  "digest_entries": [
    {
      "id": "1",
      "digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
      "vs_id": "6",
      "schema_id": "2",
      "created": "2026-12-01T06:45:00Z",
      "revoked": null,
      "expires": "2027-12-01T06:45:00Z",
      "deleted": false
    }
  ],
  "anchorings": [
    {
      "exchange_record_id": "2",
      "exchange_id": "5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
      "tx_hash": "09FFED6CA87BFD4DD2434D1883FEE998BBD03BE16DD36CC64B641B8EA792A47D",
      "height": "4861",
      "time": "2026-12-01T06:45:00Z",
      "msg_index": 0,
      "schema_id": "2",
      "credential_anchoring": "CREDENTIAL_ANCHORING_REVOCABLE_DIGEST",
      "payer_vs_id": "6",
      "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
      "corporation_id": "3",
      "issuer_accreditation_id": "6",
      "issuer_vs_id": null,
      "credential_valid_until": "2027-12-01T06:45:00Z",
      "duplicate": false,
      "stored_digest": true,
      "digest_entry_id": "1"
    }
  ],
  "block_height": "12001"
}
```

(`digest_entry` and `digest_entries` abridged; each carries every `Digest` field.)

### Exchange Record methods

An exchange record is a `credential_issuance` ([[MOD-AC-MSG-10]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance)) or `credential_presentation` ([[MOD-AC-MSG-16]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation)) event. The chain does not store it. The indexer MUST store one record per event, keyed by an indexer row id, with the event's attributes and the decoded message (`corporation`, `signer`). The two events never carry `msg`: they come from a transaction signed by the VS account of the payer entry, directly or through an authz `MsgExec`. A record states payment and date, not the outcome of a verification.

The `exchange_id` is chosen by the holder. It is a UUID in canonical lower-case form, which the chain enforces. The chain does not enforce its uniqueness, so a lookup returns every record with that `exchange_id`. The indexer keeps it as emitted and matches the path parameter case-insensitively. Note: open point, verifiable-trust-vpr-spec#201 item 25.

#### [IDX-EX-QRY-1] Get Exchange Record

`GET /v5/exchange-record/get/{exchange_id}`

Retrieve every exchange record carrying an `exchange_id`, oldest first. Parties check through it that the issuer or verifier recorded the required exchange ([VT-PROTO-3](https://verana-labs.github.io/verifiable-trust-spec/#vt-proto-verifiable-trust-protocol)), signed for the right entry and identifier ([VT-PRES-VS-6](https://verana-labs.github.io/verifiable-trust-spec/#vt-pres-vs-credential-presentation)). *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `exchange_id` | string (path) | yes | Exchange id, any case |
| `settlement` | boolean | no | Adds the `settlement` block to each record (default `false`) |

**Response:** `{ exchange_records: ExchangeRecord[], block_height }`, ordered by `id` ascending.

`ExchangeRecord`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id |
| `kind` | enum | `ISSUANCE` (`credential_issuance`) or `PRESENTATION` (`credential_presentation`) |
| `exchange_id` | string | As emitted |
| `tx_hash`, `height`, `time`, `msg_index` | | Of the event; `time` is its `now` |
| `schema_id` | string | From the event |
| `ecosystem_id` | string | Ecosystem of `schema_id` *(indexer-computed)* |
| `issuer_accreditation_id`, `issuer_vs_id` | string \| null | As emitted; exactly one is set; an id the event omits is `null` ([Shared Objects](#shared-objects)) |
| `verifier_accreditation_id`, `verifier_vs_id` | string \| null | `PRESENTATION`: as emitted, one set; `null` for `ISSUANCE` |
| `vua_issuer_accreditation_id` | string \| null | As emitted; `null` when omitted |
| `credential_digest` | string \| null | `ISSUANCE` under an anchored schema |
| `credential_valid_until` | timestamp \| null | `ISSUANCE` under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` |
| `presentation_digest` | string \| null | `PRESENTATION`, when given |
| `presentation_valid_until` | timestamp \| null | `PRESENTATION`: `time` + the schema's `presentation_validity_period` in force when the presentation's transaction executed (processing order within the block), `null` when it is `"0s"` *(indexer-computed)* |
| `payer_vs_id` | string | The paying entry: for `ISSUANCE` the issuer's, for `PRESENTATION` the verifier's; the `*_vs_id` attribute, else the `vs_id` of the `*_accreditation_id` at that block *(indexer-computed)* |
| `corporation_id` | string | The paying corporation: the corporation of msg `corporation`, owner of `payer_vs_id` *(indexer-computed)* |
| `signer` | string | msg `signer`: the VS account of `payer_vs_id` at that block |
| `issuer` | [VidRef](#vidref) | The issuer's entry (`issuer_vs_id`, or the `vs_id` of `issuer_accreditation_id`), with its identifier at that block *(indexer-computed)* |
| `verifier` | [VidRef](#vidref) \| null | `PRESENTATION`: the verifier's entry, with its identifier at that block *(indexer-computed)* |
| `vua_issuer` | [VidRef](#vidref) \| null | Entry of `vua_issuer_accreditation_id` *(indexer-computed)* |
| `stored_digest` | boolean | `ISSUANCE`: the issuance created a `Digest` entry *(indexer-computed)*; `false` otherwise |
| `settlement` | Settlement | Present only with `settlement=true` |

`Settlement` *(indexer-computed)* is built from the events of the same (`tx`, `msg_index`) batch as the record, split per [Event Batches](#event-batches). Fee amounts appear in no VPR event; these are the amounts that moved.

| Field | Type | Description |
| --- | --- | --- |
| `funder` | string \| null | The debited account ([[FUND-CHECK-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-1-debit)): the payer corporation's `policy_address`, or its active sponsor's; `null` when nothing moved |
| `funder_corporation_id` | string \| null | The corporation of `funder` |
| `transfers` | object[] | Each x/bank `transfer` of the batch, in order: `sender`, `recipient`, `amount` (Coin[]), `recipient_corporation_id` (the corporation whose `policy_address` is `recipient`, else `null`), `recipient_module` (`ds` for the distribution module account, else `null`) |
| `mints` | object[] | Each `mint_trust_units` of the batch, in order: `corporation_id`, `vs_id`, `schema_id`, `role`, `amount` (Coin, `uvna`), `minted_tu`, `minted_fiat`, `tu_peg_value` |
| `sponsor_failure` | object \| null | The `sponsor_could_not_pay` of the batch as a [SponsorFailure](#idx-de-qry-6-list-sponsor-failures), or `null` |

A transfer to a corporation's `policy_address` pays a beneficiary corporation, or the active sponsor that receives that beneficiary's credits ([[FUND-CHECK-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-2-credit)); a transfer to the `ds` module account is the deposit-bound amount of a mint. Under FIAT pricing the fees are settled off-chain: the batch holds only the deposit-bound transfers and mints. The beneficiary entries at that block are served by [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries).

**Errors:** 404 when no record carries the `exchange_id` at or before the requested block.

**Example** (`GET /v5/exchange-record/get/5CDF83ED-FFD1-4109-9EE2-B3C87569B1CB?settlement=true`, block 4861 or later; the beneficiary of the issuance is root entry 1, whose issuance fee is taken as `100000000` uvna):

```json
{
  "exchange_records": [
    {
      "id": "2",
      "kind": "ISSUANCE",
      "exchange_id": "5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
      "tx_hash": "09FFED6CA87BFD4DD2434D1883FEE998BBD03BE16DD36CC64B641B8EA792A47D",
      "height": "4861",
      "time": "2026-12-01T06:45:00Z",
      "msg_index": 0,
      "schema_id": "2",
      "ecosystem_id": "1",
      "issuer_accreditation_id": "6",
      "issuer_vs_id": null,
      "verifier_accreditation_id": null,
      "verifier_vs_id": null,
      "vua_issuer_accreditation_id": null,
      "credential_digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
      "credential_valid_until": "2027-12-01T06:45:00Z",
      "presentation_digest": null,
      "presentation_valid_until": null,
      "payer_vs_id": "6",
      "corporation_id": "3",
      "signer": "verana1rl5lwe7vnxk2magcqztdp2gsvkypjz3rue8l23",
      "issuer": {
        "vs_id": "6",
        "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
        "corporation_id": "3"
      },
      "verifier": null,
      "vua_issuer": null,
      "stored_digest": true,
      "settlement": {
        "funder": "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4",
        "funder_corporation_id": "3",
        "transfers": [
          {
            "sender": "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4",
            "recipient": "verana1dlszg2sst9r69my4f84l3mj66zxcf3umcgujys30t84srg95dgvs9v9a3a",
            "amount": [{ "denom": "uvna", "amount": "95000000" }],
            "recipient_corporation_id": "1",
            "recipient_module": null
          },
          {
            "sender": "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4",
            "recipient": "verana1l8r67l4uhuych86lxump6xck3wewtwvdrmde7t",
            "amount": [{ "denom": "uvna", "amount": "5000000" }],
            "recipient_corporation_id": null,
            "recipient_module": "ds"
          },
          {
            "sender": "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4",
            "recipient": "verana1l8r67l4uhuych86lxump6xck3wewtwvdrmde7t",
            "amount": [{ "denom": "uvna", "amount": "5000000" }],
            "recipient_corporation_id": null,
            "recipient_module": "ds"
          }
        ],
        "mints": [
          {
            "corporation_id": "1",
            "vs_id": "1",
            "schema_id": "2",
            "role": "ECOSYSTEM",
            "amount": { "denom": "uvna", "amount": "5000000" },
            "minted_tu": "0.050000000000000000",
            "minted_fiat": "5.000000000000000000",
            "tu_peg_value": "100.000000000000000000"
          },
          {
            "corporation_id": "3",
            "vs_id": "6",
            "schema_id": "2",
            "role": "ISSUER",
            "amount": { "denom": "uvna", "amount": "5000000" },
            "minted_tu": "0.050000000000000000",
            "minted_fiat": "5.000000000000000000",
            "tu_peg_value": "100.000000000000000000"
          }
        ],
        "sponsor_failure": null
      }
    }
  ],
  "block_height": "12001"
}
```

#### [IDX-EX-QRY-2] List Exchange Records

`GET /v5/exchange-record/list`

Retrieve a filtered list of exchange records. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `kind` | enum | no | `ISSUANCE` or `PRESENTATION` |
| `tx_hash` | string | no | Transaction hash, hex, any case |
| `schema_id` | uint64 | no | Schema |
| `ecosystem_id` | uint64 | no | Ecosystem of the schema |
| `issuer_accreditation_id` | uint64 | no | As emitted |
| `issuer_vs_id` | uint64 | no | The issuer's entry, whichever form the record used |
| `verifier_accreditation_id` | uint64 | no | As emitted |
| `verifier_vs_id` | uint64 | no | The verifier's entry, whichever form the record used |
| `vua_issuer_accreditation_id` | uint64 | no | As emitted |
| `payer_vs_id` | uint64 | no | Paying entry |
| `corporation_id` | uint64 | no | Paying corporation |
| `vs_id` | uint64 | no | Any party: payer, issuer, verifier or VUA issuer entry ([Membership by Verifiable Service Entry](#membership-by-verifiable-service-entry)) |
| `credential_digest` | string | no | Standard base64, URL-encoded |
| `presentation_digest` | string | no | Standard base64, URL-encoded |
| `min_time` / `max_time` | timestamp | no | Block time, lower bound inclusive, upper bound exclusive |
| `settlement` | boolean | no | Adds the `settlement` block (default `false`) |

Supports [Pagination](#pagination) on `id`.

**Response:** `{ exchange_records: ExchangeRecord[], block_height }`, each as in [Get Exchange Record](#idx-ex-qry-1-get-exchange-record).

**Errors:** 400 when a digest is not standard base64 or `kind` is unknown.

#### [IDX-EX-QRY-3] Get Exchange References

`GET /v5/exchange-record/references`

Derive the issuer reference and the verifier reference that the parties of an exchange put in [[MOD-AC-MSG-10]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance), [[MOD-AC-MSG-16]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation) and [[MOD-AC-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-4-find-beneficiaries). Neither party sends them: each derives them through its indexer, at the response block. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `schema_id` | uint64 | yes | Schema of the credential |
| `issuer_vs_id` | uint64 | conditional¹ | The issuer's entry |
| `issuer_vid` | string | conditional¹ | The credential's issuer DID |
| `verifier_vs_id` | uint64 | no² | The verifier's entry |
| `verifier_vid` | string | no² | The verifier's identifier |
| `credential_digest` | string | no | The credential's digest, standard base64, URL-encoded |

¹ Exactly one of `issuer_vs_id` and `issuer_vid` is required; anything else is HTTP 400. ² At most one of `verifier_vs_id` and `verifier_vid`.

A `vid` resolves through the [DID lookup](#did-lookup) at the response block. When it matches several entries, the entry with an anchoring of `credential_digest` under `schema_id` wins; else, under `CREDENTIAL_ANCHORING_NO_DIGEST`, the `FORMER` match while its window is open ([TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)); else the `CURRENT` match.

Issuer reference, first rule that applies:

1. `credential_digest` is given, the schema's `credential_anchoring` is `CREDENTIAL_ANCHORING_DIGEST` or `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, the earliest anchoring of the digest under (issuer entry, `schema_id`) ([List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings)) carries `issuer_accreditation_id`, and that entry is live: that entry (`ANCHORED_ENTRY`).
2. An effective `ISSUER` entry of the participation (issuer entry, `schema_id`, `ISSUER`): live, `effective_from` set and at or before the block time. An `ACTIVE` one first, else the lowest `id`, barred or not (`EFFECTIVE_ENTRY`).
3. The issuer's `vs_id` (`SERVICE_ENTRY`).

Under `CREDENTIAL_ANCHORING_NO_DIGEST`, or with no `credential_digest`, rule 1 is skipped.

Verifier reference: an `ACTIVE` `VERIFIER` entry of the participation (verifier entry, `schema_id`, `VERIFIER`), the lowest `id` (`ACTIVE_ENTRY`); else, when the schema's `verifier_onboarding_mode` is `VERIFIER_ONBOARDING_MODE_OPEN` or `VERIFIER_ONBOARDING_MODE_CREDENTIAL`, the verifier's `vs_id` (`SERVICE_ENTRY`); otherwise `verifier_reference_source` is `null` and the verifier cannot record the presentation. A Verifiable User Agent has no entry and gives no verifier reference.

**Response:** `{ references: ExchangeReferences, block_height }`.

| Field | Type | Description |
| --- | --- | --- |
| `schema_id` | string | Echo |
| `credential_anchoring` | enum | The schema's `credential_anchoring` |
| `issuer` | [VidRef](#vidref) | The issuer's entry |
| `issuer_accreditation_id` | string \| null | Set for `ANCHORED_ENTRY` and `EFFECTIVE_ENTRY` |
| `issuer_vs_id` | string \| null | Set for `SERVICE_ENTRY` |
| `issuer_reference_source` | enum | `ANCHORED_ENTRY`, `EFFECTIVE_ENTRY` or `SERVICE_ENTRY` |
| `issuer_accreditation_state` | enum \| null | [`accreditation_state`](#accreditation-state) of the named entry |
| `anchoring` | DigestAnchoring \| null | The earliest anchoring used by rule 1, or found for the issuer when rule 1 did not apply |
| `verifier` | [VidRef](#vidref) \| null | The verifier's entry, when given |
| `verifier_accreditation_id` | string \| null | Set for `ACTIVE_ENTRY` |
| `verifier_vs_id` | string \| null | Set for `SERVICE_ENTRY` |
| `verifier_reference_source` | enum \| null | `ACTIVE_ENTRY` or `SERVICE_ENTRY`; `null` with no verifier, or when no reference is accepted |

The node accepts an issuer entry in an issuance only while it is active, and in a presentation once it is effective; it accepts a service entry only while its participation holds no active entry, in an issuance only under `ISSUER_ONBOARDING_MODE_OPEN`, for the verifier's own service entry only under `VERIFIER_ONBOARDING_MODE_OPEN` or `VERIFIER_ONBOARDING_MODE_CREDENTIAL`, and in both cases only while its participation and corporation are not barred. `issuer_accreditation_state` lets the client see a barred entry before it records. Note: open point, verifiable-trust-vpr-spec#201 item 1.

**Errors:** 400 when `schema_id` is missing or both or neither issuer keys are given, or both verifier keys; 404 when the schema, an entry or a `vid` is not found.

**Example** (block 4861 or later): `GET /v5/exchange-record/references?schema_id=2&issuer_vid=did:web:helvetia-trust.demos.testnet.verana.network&verifier_vs_id=7&credential_digest=RdD6tjSzE%2F0XEsZTn2FWbPpQMw8do7lVxsNE%2FxwKxkOXtOU4cxIWo9qXYGrtmj%2Bs`

```json
{
  "references": {
    "schema_id": "2",
    "credential_anchoring": "CREDENTIAL_ANCHORING_REVOCABLE_DIGEST",
    "issuer": {
      "vs_id": "6",
      "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
      "corporation_id": "3"
    },
    "issuer_accreditation_id": "6",
    "issuer_vs_id": null,
    "issuer_reference_source": "ANCHORED_ENTRY",
    "issuer_accreditation_state": "ACTIVE",
    "anchoring": { "exchange_record_id": "2", "height": "4861", "duplicate": false },
    "verifier": {
      "vs_id": "7",
      "vid": "did:web:zenith.demos.testnet.verana.network",
      "corporation_id": "4"
    },
    "verifier_accreditation_id": null,
    "verifier_vs_id": "7",
    "verifier_reference_source": "SERVICE_ENTRY"
  },
  "block_height": "12001"
}
```

(`anchoring` abridged. Zenith holds no `VERIFIER` entry for schema 2, whose `verifier_onboarding_mode` is `VERIFIER_ONBOARDING_MODE_OPEN`. `verifier.vid` is the identifier at the response block, here after the rotation of block 10001.)

### Group methods

The Verana chain uses the `x/group` module for corporation governance and for the council. Every corporation is anchored on a group policy account (its `policy_address`), and the acts it does not delegate are taken through group proposals (VPR [Corporation Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation-module), [[MOD-CO-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-co-msg-1-create-corporation)). The council is a group whose members are corporation policy addresses and whose policy account is the council account, `council_account` ([Network Governance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#network-governance), GOV-1 and GOV-3). The Group module surfaces this `x/group` state **scoped to corporation groups and the council group**, so that clients can implement membership discovery, member lists and the proposal and vote lifecycle without querying a node. Groups and group policies that anchor neither a corporation nor the council are out of scope and MUST NOT be surfaced.

Write operations remain out of scope: submitting, voting on, executing and withdrawing proposals (`MsgSubmitProposal`, `MsgVote`, `MsgExec`, `MsgWithdrawProposal`) are ordinary transactions; this module provides the read view, and [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events) delivers the corresponding events.

The `x/group` events carry ids, plus `result`/`logs` (`EventExec`), `address` (`EventLeaveGroup`) and `status`/`tally_result` (`EventProposalPruned`), with JSON-encoded values (quoted numbers and enums). The indexer builds groups, members, policies, proposals and votes from genesis `x/group` state (groups, members, policies, proposals with their `messages`, and votes) and from the decoded messages: `MsgCreateCorporation` (members, decision policy), `MsgUpdateGroupMembers`, `MsgUpdateGroupMetadata`, `MsgUpdateGroupPolicyDecisionPolicy`, `MsgUpdateGroupPolicyMetadata`, `MsgLeaveGroup`, `MsgSubmitProposal` (whose `messages` are captured at `cosmos.group.v1.EventSubmitProposal`, since the proposal is pruned after it runs), `MsgVote`, `MsgWithdrawProposal` and `MsgExec`, whether signed directly or executed by a proposal. A `MsgSubmitProposal` with `exec` = `EXEC_TRY` also records one `VOTE_OPTION_YES` vote for each entry of `proposers` (empty `metadata`, `submit_time` = block time), each with its `cosmos.group.v1.EventVote`, and then runs `MsgExec` with `proposers[0]` as executor, in the same message. No `MsgVote` carries these votes. Enums use the `x/group` REST names.

*All methods in this module are indexer-specific (no VPR equivalent; they mirror `x/group` queries, joined with corporation entries and the council account).*

#### [IDX-GR-QRY-1] Get Corporation Group

`GET /v5/group/get/{corporation_id}`

Retrieve the `x/group` state backing a corporation: the group, the group policy anchoring the corporation, and the full member list. The council group is returned by [Get Council](#idx-council-qry-1-get-council).

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 (path) | yes | The corporation |

**Response:** `{ group: CorporationGroup, block_height }`:

- `corporation_id`: echo of the path parameter.
- **Group:** `group_id`, `version` (incremented by every membership or metadata change), `total_weight` (decimal string), `metadata`, `created_at`.
- **Policy:** `policy: { address, version, decision_policy, metadata, created_at }`. `address` equals the corporation's `policy_address`; `decision_policy` is the `x/group` decision policy in proto JSON with its `@type` (a `ThresholdDecisionPolicy` `{ threshold, windows: { voting_period, min_execution_period } }` or a `PercentageDecisionPolicy` `{ percentage, windows }`).
- **Members:** `members[]`, each `{ address, weight (decimal string), metadata, added_at }`. The full list is returned inline, not paginated: corporation groups are small by construction.

The group and policy admin is not surfaced: `group_policy_as_admin` is always `true` ([[MOD-CO-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-co-msg-1-create-corporation)), so the admin of both is `policy.address`.

The group is created in the batch of `create_corporation`, whose `cosmos.group.v1.EventCreateGroup` gives `group_id`; members and decision policy come from the decoded `MsgCreateCorporation`.

**Errors:** 404 when the corporation does not exist at or before the requested block.

#### [IDX-GR-QRY-2] List Corporations By Member

`GET /v5/group/corporations-by-member`

Retrieve the corporations whose group has the given account as a current member. This is the single-call group-membership discovery method; it replaces the node walk `GroupsByMember` → `GroupPoliciesByGroup` → corporation lookup, and is the group-member counterpart of the delegate-side discovery served by [List Delegate Authorizations](#idx-de-qry-1-list-delegate-authorizations) with `delegate=<account>`. Council membership is read from [Get Council](#idx-council-qry-1-get-council).

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `account` | string | yes | Member account |

Supports [Pagination](#pagination); the cursor key is `corporation_id`.

**Response:** `{ memberships: CorporationMembership[], block_height }`, each `{ corporation_id, weight (decimal string), metadata, added_at }`.

**Errors:** 400 when `account` is missing or not a bech32 account.

#### [IDX-GR-QRY-3] List Proposals

`GET /v5/group/proposals`

Retrieve a filtered list of `x/group` proposals of corporation groups and of the council group.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | no | Proposals of this corporation's group policy |
| `council` | boolean | no | `true`: council proposals only; `false`: corporation proposals only |
| `status` | enum | no | `PROPOSAL_STATUS_SUBMITTED`, `PROPOSAL_STATUS_ACCEPTED`, `PROPOSAL_STATUS_REJECTED`, `PROPOSAL_STATUS_ABORTED` or `PROPOSAL_STATUS_WITHDRAWN` |
| `proposer` | string | no | Proposals whose `proposers` include this account |
| `pending_voter` | string | no | Proposals with status `PROPOSAL_STATUS_SUBMITTED` whose voting period has not ended, where this account is a current member of the group and has not voted: the "proposals awaiting my vote" query |
| `pending_voter_corporation_id` | uint64 | no | Same as `pending_voter` with the corporation's `policy_address`: the council proposals a member corporation has not voted on yet |
| `modified_after` | timestamp | no | Proposals submitted, voted on, tallied, executed, withdrawn or aborted strictly after this time |

Supports [Pagination](#pagination); the cursor key is the proposal `id` (`x/group` proposal ids are global and increasing).

**Response:** `{ proposals: Proposal[], block_height }`. Each `Proposal` carries:

- **On-chain (`x/group`):** `id`, `group_policy_address`, `metadata`, `proposers[]`, `submit_time`, `group_version`, `group_policy_version`, `status`, `final_tally_result` (`{ yes_count, abstain_count, no_count, no_with_veto_count }`), `voting_period_end`, `executor_result` (`PROPOSAL_EXECUTOR_RESULT_NOT_RUN`, `PROPOSAL_EXECUTOR_RESULT_SUCCESS` or `PROPOSAL_EXECUTOR_RESULT_FAILURE`), `messages[]` (the messages captured at submission, in proto JSON with their `@type`), `title`, `summary`.
- **Indexer-computed:** `corporation_id` (the corporation anchored on `group_policy_address`, `null` for the council), `council` (boolean), `tally` `{ yes_count, abstain_count, no_count, no_with_veto_count }` (the tally of indexed votes, the implicit votes of an `EXEC_TRY` submission included, weighted by the voters' current membership weights and skipping voters no longer in the group, at the response block; equal to `final_tally_result` once the proposal is closed), `executed_height` and `exec_tx_hash` (the transaction whose `cosmos.group.v1.EventExec` carries `PROPOSAL_EXECUTOR_RESULT_SUCCESS`, where the inner messages' events and their `ActivityItem`s with this `proposal_id` are found; `null` until then).

`status` follows `x/group`: `PROPOSAL_STATUS_SUBMITTED` at `EventSubmitProposal`; `PROPOSAL_STATUS_WITHDRAWN` at `EventWithdrawProposal`; `PROPOSAL_STATUS_ABORTED` for every submitted proposal of a policy when `EventUpdateGroupPolicy` is emitted for that policy (`x/group` aborts them with no event per proposal); `PROPOSAL_STATUS_ACCEPTED` or `PROPOSAL_STATUS_REJECTED` by the tally of the decision policy, when an `MsgExec`, a `MsgVote` with `EXEC_TRY` or a `MsgSubmitProposal` with `EXEC_TRY` tallies it, or in the end blocker of the first block whose time is after `voting_period_end`, with no event. A tally error sets `PROPOSAL_STATUS_REJECTED` with `cosmos.group.v1.EventTallyError`. `cosmos.group.v1.EventProposalPruned` (`status`, `tally_result`) confirms the final status; it carries `tally_result` only for accepted or rejected proposals.

#### [IDX-GR-QRY-4] Get Proposal

`GET /v5/group/proposal/{id}`

Retrieve one proposal by its `x/group` id, with the messages captured at submission.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | uint64 (path) | yes | The proposal id |

**Response:** `{ proposal: Proposal, block_height }`, as an entry of [List Proposals](#idx-gr-qry-3-list-proposals). A pruned proposal is still returned.

**Errors:** 404 when the proposal does not exist at or before the requested block, or targets neither a corporation group policy nor the council account.

#### [IDX-GR-QRY-5] List Votes

`GET /v5/group/votes`

Retrieve the votes cast on corporation and council proposals.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `proposal_id` | uint64 | conditional¹ | Votes on this proposal |
| `voter` | string | conditional¹ | Votes of this account |

¹ At least one of `proposal_id` and `voter` is required; neither is HTTP 400.

Supports [Pagination](#pagination). An `x/group` vote is keyed by (`proposal_id`, `voter`); the cursor key is an indexer row `id`.

Votes come from genesis `x/group` `votes`, from `MsgVote`, and from the implicit `VOTE_OPTION_YES` votes of the proposers of a `MsgSubmitProposal` with `exec` = `EXEC_TRY` ([Group methods](#group-methods)).

**Response:** `{ votes: Vote[], block_height }`, each with `id` (indexer row id), `proposal_id`, `voter`, `option` (`VOTE_OPTION_YES`, `VOTE_OPTION_ABSTAIN`, `VOTE_OPTION_NO` or `VOTE_OPTION_NO_WITH_VETO`), `metadata`, `submit_time`, and, indexer-computed, `voter_corporation_id` (the corporation whose `policy_address` is `voter`, else `null`) and `via_proposal_id` (the corporation proposal that executed the `MsgVote` or the `MsgSubmitProposal`, for a vote cast through a group proposal, else `null`). A member corporation votes on a council proposal this way (GOV-3).

### Council methods

The council is the governance authority of the VPR: an `x/group` group of corporations whose policy account, `council_account`, executes every network-level message ([Network Governance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#network-governance)). The council also runs the validator set through the `poa` module: `add_validator` seats a member corporation's account as a validator, `remove_validator` unseats it (council `MsgRemoveValidator` or the operator's own `MsgSelfRemoveValidator`). The council's proposals and votes are served by the [Group methods](#group-methods) with `council=true`.

Validators are returned as [ValidatorRef](#validatorref). The indexer keeps the validator set from genesis staking state, the poa events, x/staking `create_validator` and `complete_unbonding`, and the jail state from x/slashing `slash` events carrying `jailed` and decoded `MsgUnjail` ([SDK events](#event-table)). A validator is **seated** from its `add_validator` (or genesis) until its `remove_validator`. The bonded status of a validator changes with no event of its own; the council mismatch lists that depend on it are proxied ([Chain-Proxied Fields](#chain-proxied-fields)). Note: open point, verifiable-trust-vpr-spec#203 item 6.

#### [IDX-COUNCIL-QRY-1] Get Council

`GET /v5/council/get`

Retrieve the council: its account, group, member corporations, decision policy, and the mismatches between members and validators. *Mirrors the node's `GET /poa/v1/council`, joined with corporation entries.*

Tier: v5.0

(No method-specific parameters.)

**Response:** `{ council: Council, block_height }`:

| Field | Type | Description |
| --- | --- | --- |
| `authority` | string | The council account |
| `group_id` | string | The council group |
| `members` | string[] | Member addresses, as the node lists them |
| `member_corporations` | object[] | Per member: `corporation_id` (the corporation whose `policy_address` is the member), `policy_address`, `weight`, `metadata`, `added_at`, `validator` ([ValidatorRef](#validatorref) of its seated validator, or `null`) *(indexer-computed)* |
| `members_without_validator` | string[] \| null | Proxied from `GET /poa/v1/council` at the response block: members with no bonded validator |
| `validators_without_seat` | string[] \| null | Proxied from the same route: operator accounts of validators with tokens that are not members (the node releases a seat only once its validator holds no tokens, so the list is normally empty) |
| `version`, `total_weight` | string | Of the council group |
| `policy` | object | `{ address, version, decision_policy, metadata }` of the council policy, as in [Get Corporation Group](#idx-gr-qry-1-get-corporation-group) |

The node computes both lists from the x/staking state at the queried block: a member is listed when its account has no validator or one that is not bonded (jailed, unbonding, or out of the active set). Both are `null` when the node cannot answer for that block. `member_corporations[].validator` is the seated validator from the indexed poa events, whatever its bonded status.

**Example** (block 901 or later):

```json
{
  "council": {
    "authority": "verana1afk9zr2hn2jsac63h4hm60vl9z3e5u69gndzf7c99cqge3vzwjzsh3z8fv",
    "group_id": "1",
    "members": [
      "verana1dlszg2sst9r69my4f84l3mj66zxcf3umcgujys30t84srg95dgvs9v9a3a",
      "verana1c799jddmlz7segvg6jrw6w2k6svwafganjdznard3tc74n7td7rqn2lclw"
    ],
    "member_corporations": [
      {
        "corporation_id": "1",
        "policy_address": "verana1dlszg2sst9r69my4f84l3mj66zxcf3umcgujys30t84srg95dgvs9v9a3a",
        "weight": "1",
        "metadata": "",
        "added_at": "2026-12-01T00:00:00Z",
        "validator": {
          "account": "verana1dlszg2sst9r69my4f84l3mj66zxcf3umcgujys30t84srg95dgvs9v9a3a",
          "valoper": "veranavaloper1dlszg2sst9r69my4f84l3mj66zxcf3umcgujys30t84srg95dgvs87fc8s",
          "corporation_id": "1"
        }
      },
      {
        "corporation_id": "2",
        "policy_address": "verana1c799jddmlz7segvg6jrw6w2k6svwafganjdznard3tc74n7td7rqn2lclw",
        "weight": "1",
        "metadata": "",
        "added_at": "2026-12-01T00:00:00Z",
        "validator": {
          "account": "verana1c799jddmlz7segvg6jrw6w2k6svwafganjdznard3tc74n7td7rqn2lclw",
          "valoper": "veranavaloper1c799jddmlz7segvg6jrw6w2k6svwafganjdznard3tc74n7td7rq3cnafr",
          "corporation_id": "2"
        }
      }
    ],
    "members_without_validator": [],
    "validators_without_seat": [],
    "version": "1",
    "total_weight": "2",
    "policy": { "address": "verana1afk9zr2hn2jsac63h4hm60vl9z3e5u69gndzf7c99cqge3vzwjzsh3z8fv", "version": "1" }
  },
  "block_height": "12001"
}
```

(`policy` abridged.)

#### [IDX-COUNCIL-QRY-2] List Validators

`GET /v5/council/validators`

Retrieve the validator set and its history: one row per seat, from the block that seated the validator to the end of its unbonding. *Indexer-specific.*

Tier: later

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `account` | string | no | Validator, `verana1…` or `veranavaloper1…` |
| `corporation_id` | uint64 | no | Corporation whose `policy_address` is the validator account |
| `status` | enum | no | `SEATED`, `UNBONDING` or `UNBONDED` |
| `jailed` | boolean | no | Filter on `jailed` |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ validators: ValidatorSeat[], block_height }`.

`ValidatorSeat`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id |
| `validator` | [ValidatorRef](#validatorref) | The validator |
| `status` | enum | `SEATED` from `add_validator` (or genesis); `UNBONDING` from `remove_validator`; `UNBONDED` from x/staking `complete_unbonding` *(indexer-computed)* |
| `jailed` | boolean | From x/slashing, as above *(indexer-computed)* |
| `council_member` | boolean | The account is a council member at the response block *(indexer-computed)* |
| `tokens` | Coin | Bond, from `add_validator.tokens` |
| `added_at`, `added_height` | timestamp, string | Block of `add_validator`; `genesis_time` and `initial_height` for a genesis validator |
| `add_proposal_id` | string \| null | The council proposal that executed `MsgAddValidator` |
| `removed_at`, `removed_height` | timestamp \| null, string \| null | Block of `remove_validator` |
| `removal` | enum \| null | `COUNCIL` (`MsgRemoveValidator`) or `SELF` (`MsgSelfRemoveValidator`), told apart by the decoded message |
| `remove_proposal_id` | string \| null | The proposal that executed the removal: the council's for `COUNCIL`, the validator corporation's own for `SELF` |
| `unbonded_at`, `unbonded_height` | timestamp \| null, string \| null | Block of `complete_unbonding` |

`add_validator.validator` and `remove_validator.validator` are the message's account as the signer wrote it; the indexer normalises them per [ValidatorRef](#validatorref). Per-epoch block counts and payouts of a validator are served by [List Validator Payouts](#idx-ds-qry-3-list-validator-payouts).

### Exchange Rate methods

The Exchange Rate module is the network's oracle of conversion rates between asset pairs (`(base_asset_type, base_asset)` → `(quote_asset_type, quote_asset)`), fed by authorized feeders. Rates are created, enabled and disabled by the council, and updated by feeders holding an `ExchangeRateAuthorization`. The chain has no list of rates and returns authorizations only per rate (`GET /xr/v1/get`); these methods are the only listing by feeder and across rates. A rate and an authorization expire by time with no event ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 5).

Asset types are the node's `PricingAssetType` names, `COIN` (a denom) and `FIAT` (an ISO-4217 code, amounts in minor units).

#### [IDX-XR-QRY-1] Get Exchange Rate

`GET /v5/exchange-rate/get`

Retrieve one `ExchangeRate`, by `id` or by asset pair, with its feeder authorizations. *Aligned with VPR [[MOD-XR-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-1-get-exchange-rate).* Note: open point, verifiable-trust-vpr-spec#204 item 8.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | uint64 | conditional¹ | Rate id |
| `base_asset_type` | enum | conditional¹ | `COIN` or `FIAT` |
| `base_asset` | string | conditional¹ | Denom or ISO-4217 code |
| `quote_asset_type` | enum | conditional¹ | `COIN` or `FIAT` |
| `quote_asset` | string | conditional¹ | Denom or ISO-4217 code |
| `state` | enum | no | `STATE_FILTER_ACTIVE` (enabled only) or `STATE_FILTER_INACTIVE` (disabled only); absent or `STATE_FILTER_UNSPECIFIED` returns both |
| `expires` | timestamp | no | Returns the rate only if its `expires` is strictly later |

¹ Either `id` or the four asset fields are required; anything else is HTTP 400. The node refuses a second rate for a pair, so a pair matches at most one rate.

**Response:** `{ exchange_rate: ExchangeRate, authorizations: ExchangeRateAuthorization[], block_height }`. `authorizations` lists the live authorizations of the rate, expired ones included, each as in [List Exchange Rate Authorizations](#idx-xr-qry-4-list-exchange-rate-authorizations).

`ExchangeRate`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `base_asset_type`, `base_asset`, `quote_asset_type`, `quote_asset` | | The pair, from msg of `create_exchange_rate` |
| `rate` | string | uint64: `price = floor(amount × rate / 10^rate_scale)`; from msg `rate` of the create or last update |
| `rate_scale` | number | From msg of `create_exchange_rate` |
| `validity_duration` | duration | From msg of `create_exchange_rate` |
| `expires` | timestamp | `expires` of the last create or update event |
| `state` | boolean | `true` = enabled. `false` at creation; msg `state` of `set_exchange_rate_state` |
| `updated` | timestamp | `updated` of the last create or update event |
| `last_feeder` | string \| null | msg `signer` of the last `update_exchange_rate`; `null` before any update *(indexer-computed)* |
| `expired` | boolean | `expires` at or before the block time *(indexer-computed)* |
| `usable` | boolean | `state` and not `expired`: the rate can price ([[MOD-XR-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-3-get-price)) *(indexer-computed)* |
| `created_at`, `created_height` | timestamp, string | Block of creation, `genesis_time` and `initial_height` for a genesis rate *(indexer-computed)* |

Sources: genesis `xr.exchange_rates[]`; `create_exchange_rate`, `set_exchange_rate_state` (proposal `msg`); `update_exchange_rate`, whose event carries `xr_id`, `updated` and `expires` only: `rate` and the feeder are taken from the decoded `MsgUpdateExchangeRate` (`rate`, `signer`).

**Errors:** 400 when neither or both key forms are given, an asset type is not `COIN` or `FIAT`, or `state` is unknown; 404 when no rate matches, or the `state` or `expires` filter rejects it.

**Example** (block 12001 or later): `GET /v5/exchange-rate/get?id=1`

```json
{
  "exchange_rate": {
    "id": "1",
    "base_asset_type": "FIAT",
    "base_asset": "USD",
    "quote_asset_type": "COIN",
    "quote_asset": "uvna",
    "rate": "1050000",
    "rate_scale": 0,
    "validity_duration": "31536000s",
    "expires": "2027-12-01T16:40:00Z",
    "state": true,
    "updated": "2026-12-01T16:40:00Z",
    "last_feeder": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d",
    "expired": false,
    "usable": true,
    "created_at": "2026-12-01T00:00:00Z",
    "created_height": "1"
  },
  "authorizations": [
    {
      "id": "1",
      "xr_id": "1",
      "feeder": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d",
      "expiration": "2036-12-01T00:00:00Z",
      "min_interval": "0s",
      "max_deviation_bps": 1000,
      "expired": false,
      "granted_at": "2026-12-01T00:00:00Z",
      "granted_height": "1",
      "last_update_at": "2026-12-01T16:40:00Z",
      "last_update_height": "12001",
      "deleted": false,
      "deleted_at": null,
      "deleted_height": null,
      "swept_height": null,
      "end_reason": null
    }
  ],
  "block_height": "12001"
}
```

#### [IDX-XR-QRY-2] List Exchange Rates

`GET /v5/exchange-rate/list`

Retrieve a filtered list of exchange rates. Listing is an indexer function ([[MOD-XR-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-2-void) is void).

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `base_asset_type` | enum | no | `COIN` or `FIAT` |
| `base_asset` | string | no | Base asset |
| `quote_asset_type` | enum | no | `COIN` or `FIAT` |
| `quote_asset` | string | no | Quote asset |
| `state` | enum | no | `STATE_FILTER_ACTIVE` or `STATE_FILTER_INACTIVE` |
| `expires` | timestamp | no | Rates whose `expires` is strictly later |
| `usable` | boolean | no | Filter on `usable` |

Supports [Pagination](#pagination) on `id`.

**Response:** `{ exchange_rates: ExchangeRate[], block_height }`, each as in [Get Exchange Rate](#idx-xr-qry-1-get-exchange-rate), without authorizations.

#### [IDX-XR-QRY-3] Get Price

`GET /v5/exchange-rate/price`

Convert an amount of a base asset into the quote asset with the rate in force at the response block, as the node does. *Aligned with VPR [[MOD-XR-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-3-get-price).*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `base_asset_type` | enum | yes | `COIN` or `FIAT` |
| `base_asset` | string | yes | Base asset |
| `quote_asset_type` | enum | yes | `COIN` or `FIAT` |
| `quote_asset` | string | yes | Quote asset |
| `amount` | string | yes | Non-negative integer, base units of the base asset (minor units for FIAT) |

Execution, in order:

1. `amount` is `0`: `price` = `"0"`, whatever the assets and whether a rate exists.
2. The base and quote assets are identical: `price` = `amount`.
3. Else the rate of the pair MUST exist, be enabled and not expired at the block time: `price = floor(amount × rate / 10^rate_scale)`, in integer arithmetic.

**Response:** `{ price: string, xr_id: string | null, rate: string | null, rate_scale: number | null, expires: timestamp | null, block_height }`. `price` is an integer in base units of the quote asset. The rate fields are those of the rate used, `null` in cases 1 and 2.

**Errors:** 400 when `amount` is not a non-negative integer, an asset type is not `COIN` or `FIAT`, a `COIN` asset is not a valid denom, or a `FIAT` asset is not an ISO-4217 code (checked after step 1, before step 2); 404 when no rate exists for the pair; 410 when the rate is disabled or expired. Note: open point, verifiable-trust-vpr-spec#199 items 3 and 27.

**Example** (block 12001 or later): `GET /v5/exchange-rate/price?base_asset_type=FIAT&base_asset=USD&quote_asset_type=COIN&quote_asset=uvna&amount=500`

```json
{ "price": "525000000", "xr_id": "1", "rate": "1050000", "rate_scale": 0, "expires": "2027-12-01T16:40:00Z", "block_height": "12001" }
```

#### [IDX-XR-QRY-4] List Exchange Rate Authorizations

`GET /v5/exchange-rate/authorizations`

Retrieve feeder authorizations, by rate or by feeder. *Indexer-specific: the node returns authorizations only per rate, in `GET /xr/v1/get`.* Note: open point, verifiable-trust-vpr-spec#204 item 8.

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `xr_id` | uint64 | no | Rate |
| `feeder` | string | no | Feeder account |
| `only_active` | boolean | no | Keeps live authorizations with `expired` false |
| `include_deleted` | boolean | no | Includes revoked and replaced authorizations (default `false`) |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ authorizations: ExchangeRateAuthorization[], block_height }`.

`ExchangeRateAuthorization`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id; a grant on a live key ends the current row (`REPLACED`) and starts a new one *(indexer-computed)* |
| `xr_id` | string | Key |
| `feeder` | string | Key |
| `expiration` | timestamp | From msg, truncated to whole seconds; the feeder can update while the block time is before it |
| `min_interval` | duration | From msg, absent = `"0s"` (no minimum); the node keeps whole seconds |
| `max_deviation_bps` | number | From msg; `0` = no bound |
| `expired` | boolean | `expiration` at or before the block time *(indexer-computed)* |
| `granted_at`, `granted_height` | timestamp, string | Block of the grant *(indexer-computed)* |
| `last_update_at`, `last_update_height` | timestamp \| null, string \| null | Last `update_exchange_rate` of `xr_id` signed by `feeder` under this row *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED`, `REPLACED` or `GENESIS_REMOVED` |

Sources: genesis `xr.exchange_rate_authorizations[]`; `grant_exchange_rate_authorization` and `revoke_exchange_rate_authorization` (`xr_id`, `feeder`, proposal `msg`).

#### [IDX-XR-QRY-5] Get Exchange Rate History

`GET /v5/exchange-rate/history/{id}`

Retrieve the activity timeline of a rate, newest first: its creation, every rate update with the rate and the feeder, and its state changes. *Indexer-specific.*

Tier: v5.0

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | uint64 (path) | yes | Rate id |
| `include_authorizations` | boolean | no | Adds the `EXCHANGE_RATE_AUTHORIZATION` items of the rate's authorizations (default `false`) |

Supports [Pagination](#pagination) on `ActivityItem.id`.

**Response:** the [History Model](#history-model) envelope (`block_height`, `entity_type` `EXCHANGE_RATE`, `entity_key`, `activity`).

| `event` (`module` `xr`) | `msg` | `origin` | `changes` |
| --- | --- | --- | --- |
| (none) | `null` | `GENESIS` | Full seeded state |
| `create_exchange_rate` | `MsgCreateExchangeRate` | `PROPOSAL` | Full state: the pair, `rate`, `rate_scale`, `validity_duration` from `msg`; `updated`, `expires` from the event; `state` `false` |
| `update_exchange_rate` | `MsgUpdateExchangeRate` | `TX`, or `PROPOSAL` (with `msg`) when the feeder is a group policy | `rate` from the decoded message, `updated`, `expires` from the event, `last_feeder`; the item's `signer` is the feeder |
| `set_exchange_rate_state` | `MsgSetExchangeRateState` | `PROPOSAL` | `state` from `msg` |
| `grant_exchange_rate_authorization` | `MsgGrantExchangeRateAuthorization` | `PROPOSAL` | With `include_authorizations`: the authorization's fields |
| `revoke_exchange_rate_authorization` | `MsgRevokeExchangeRateAuthorization` | `PROPOSAL` | With `include_authorizations`: [DeletedMarker](#deletedmarker) fields |

The moment a rate or an authorization expires has no event and no item; it follows from `expires` and `expiration`.

**Example item** (the update of block 12001):

```json
{
  "id": "1102",
  "origin": "TX",
  "height": "12001",
  "time": "2026-12-01T16:40:00Z",
  "tx_hash": "03A20F18D85F070F721FD5C3DCD1A168A4272978ABE41BED8064004E20A5343D",
  "msg_index": 0,
  "proposal_id": null,
  "msg": "MsgUpdateExchangeRate",
  "msg_type_url": "/verana.xr.v1.MsgUpdateExchangeRate",
  "message": { "signer": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d", "id": "1", "rate": "1050000" },
  "signer": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d",
  "corporation_id": null,
  "event": { "module": "xr", "type": "update_exchange_rate" },
  "attributes": { "xr_id": "1", "updated": "2026-12-01T16:40:00Z", "expires": "2027-12-01T16:40:00Z" },
  "entity_type": "EXCHANGE_RATE",
  "entity_key": "1",
  "changes": {
    "rate": "1050000",
    "updated": "2026-12-01T16:40:00Z",
    "expires": "2027-12-01T16:40:00Z",
    "last_feeder": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d"
  }
}
```

**Errors:** 404 when the rate does not exist at or before the requested block.

#### [IDX-XR-QRY-6] Get Exchange Rate Params

`GET /v5/exchange-rate/params`

Retrieve the xr module parameters in force at the response block. *Aligned with VPR [[MOD-XR-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-4-list-module-parameters).*

Tier: v5.0

(No method-specific parameters.)

**Response:** `{ params: { twap_window }, block_height }` (duration), from genesis `xr.params` and `update_module_parameters` (`module` `xr`, proposal `msg`).

### Statistics methods

The Statistics module exposes one metric vocabulary (the [metric columns](#metric-columns) below) over one entity scope (`GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION`) through two access patterns:

- **Block-keyed snapshots**: the value of every metric for one entity at one evaluation block (latest, or `At-Block-Height`). Served by [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot) and, for one accreditation count, by [Count Accreditations](#idx-stats-qry-3-count-accreditations).
- **Timestamp-keyed series**: the same metrics pre-aggregated into time buckets refreshed at every block, partitioned by granularity, entity and bucket start. Served by [Get Stats](#idx-stats-qry-1-get-stats) and [Get Stats Range](#idx-stats-qry-2-get-stats-range).

Both patterns MUST agree: for any entity and any block H, the snapshot value of a metric m at H equals `cumulative_m` of the latest bucket of that entity that starts at or before the time of H, forward-filled per [Persistence Rules](#persistence-rules) rule 3, once the changes of that bucket up to H are applied.

Accreditations and participations are separate counters. `accreditations` counts `Accreditation` entries only; `participations` counts `ParticipationTrustDeposit` entries, including those of parties that hold no entry (`OPEN` issuers and verifiers, `CREDENTIAL` verifiers). Roles are always `AccreditationRole` names.

#### Statistics Persistence Model

Each row of the statistics table is identified by (`granularity`, `timestamp`, `entity_type`, `entity_id`). Its `id` is an indexer-assigned surrogate key used by [Get Stats](#idx-stats-qry-1-get-stats) for direct lookup.

##### Granularities

- `HOUR`: the bucket starts at `HH:00:00Z` of each UTC hour.
- `DAY`: the bucket starts at `00:00:00Z` of each UTC day.
- `MONTH`: the bucket starts at the first instant of each UTC month.

Buckets are taken on block time, in UTC.

##### Statistics Entity Types

| `entity_type` | `entity_id` | Scope |
| --- | --- | --- |
| `GLOBAL` | `null` | The whole network |
| `ECOSYSTEM` | `Ecosystem.id` | The ecosystem and the schemas whose `ecosystem_id` it is |
| `CREDENTIAL_SCHEMA` | `CredentialSchema.id` | The schema |
| `ACCREDITATION` | `Accreditation.id` | For `accreditations`, the entries below it: every entry that has it in its `validator_accreditation_id` ancestry, as in [Active Accreditation Count Semantics](#active-accreditation-count-semantics). For the other metrics, the entry itself and its own participation, as [Get Accreditation](#idx-ac-qry-1-get-accreditation) reports them under the same names |

This `entity_type` is the statistics scope, not the [ActivityItem](#activityitem) enum of the same name.

##### Metric Columns

Every row carries a `cumulative_<m>` and a `delta_<m>` field per metric. Counters are JSON numbers; trust unit sums are decimal strings with 18 fractional digits.

| Metric `m` | `cumulative_m` | `GLOBAL` | `ECOSYSTEM` | `CREDENTIAL_SCHEMA` | `ACCREDITATION` |
| --- | --- | --- | --- | --- | --- |
| `accreditations` | Active accreditations at the close of the bucket, per [Active Accreditation Count Semantics](#active-accreditation-count-semantics) | All | Schemas of the ecosystem | The schema | Entries below it |
| `participations` | Live `ParticipationTrustDeposit` entries at the close of the bucket, per [Participation counts](#participation-counts) | All | Schemas of the ecosystem | The schema | `0` |
| `tu` | Sum of `tu` of the live participations in scope | All | Schemas of the ecosystem | The schema | `tu` of the entry's own participation |
| `active_ecosystems` | Ecosystems not archived | Count | `1` or `0` | `0` | `0` |
| `archived_ecosystems` | Archived ecosystems | Count | `1` or `0` | `0` | `0` |
| `active_schemas` | Schemas not archived | Count | Schemas of the ecosystem | `1` or `0` | `0` |
| `archived_schemas` | Archived schemas | Count | Schemas of the ecosystem | `1` or `0` | `0` |
| `issued` | `credential_issuance` records since the origin | All | Schemas of the ecosystem | The schema | Records whose `issuer_accreditation_id` is the entry |
| `verified` | `credential_presentation` records since the origin | All | Schemas of the ecosystem | The schema | Records whose `verifier_accreditation_id` is the entry |
| `ecosystem_slash_events` | ac `slash_participation_trust_deposit` events since the origin | All | Schemas of the ecosystem | The schema | Events on the entry's own participation |
| `ecosystem_slashed_tu` | Sum of their `tu_amount` | All | Schemas of the ecosystem | The schema | On the entry's own participation |
| `ecosystem_repaid_tu` | Sum of `debt_tu` of td `repay_slash` events of the participation form (`vs_id`, `schema_id`, `role` present) | All | Schemas of the ecosystem | The schema | On the entry's own participation |
| `network_slash_events` | td `slash_trust_deposit` events since the origin | All | `0` | `0` | `0` |
| `network_slashed_tu` | Sum of their `tu_amount` | All | `"0"` | `"0"` | `"0"` |
| `network_repaid_tu` | Sum of `debt_tu` of td `repay_slash` events of the corporation form | All | `"0"` | `"0"` | `"0"` |

The schema of an event is its `schema_id` attribute; its ecosystem is that schema's `ecosystem_id`. A participation is live while it is not deleted ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 4). Entities seeded from genesis count from the genesis block ([Genesis and restarts](#genesis-and-restarts)).

For each metric m:

- `cumulative_m`: the value at the close of the bucket for level metrics (`accreditations`, `participations`, `tu`, the ecosystem and schema counts), and the running total since the origin (the first indexed block) for the others.
- `delta_m`: the change of `cumulative_m` since the close of the previous existing bucket of the same (`granularity`, `entity_type`, `entity_id`). For the first bucket of a key, `delta_m` equals `cumulative_m`.

##### Persistence Rules

1. A row is created if and only if at least one change in scope happens inside the bucket interval [`timestamp`, `timestamp` + granularity): an event or decoded message that changes a metric, or an applied count flip (a window opening or closing by block time). Intervals with no change produce no row.
2. Every metric field of a created row is set. A metric that did not change in the bucket has `delta_m` zero and carries `cumulative_m` forward from the latest prior row of the same key.
3. **Sparse buckets.** For a key and a timestamp with no row, the cumulative value at that timestamp is that of the latest row whose `timestamp` is at or before it. Clients reading a range forward-fill cumulatives across gaps.
4. The three granularities are populated independently: every change at block H updates the matching `HOUR`, `DAY` and `MONTH` bucket of every entity it affects, in the same indexing transaction.

##### Aggregation in the Database Engine

When [Get Stats Range](#idx-stats-qry-2-get-stats-range) returns a `total`, the summed `delta_*` fields are computed by the database engine in one query, never accumulated by the application, so that long ranges read in constant time.

The snapshot methods ([Count Accreditations](#idx-stats-qry-3-count-accreditations), [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot)) are not served by the statistics table: accreditation counts come from the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics), the other metrics from the height-versioned entity tables.

#### [IDX-STATS-QRY-1] Get Stats

`GET /v5/stats/get`

Tier: later

Retrieve one statistics row, by its `id` or by its natural key.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | string (uint64) | no¹ | Row id |
| `granularity` | enum | no¹ | `HOUR`, `DAY`, `MONTH` |
| `timestamp` | timestamp | no¹ | Bucket start |
| `entity_type` | enum | no¹ | `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION` |
| `entity_id` | string (uint64) | no¹ | Required unless `entity_type` is `GLOBAL`, where it is absent (else HTTP 400) |

¹ Either `id`, or the full natural key (`granularity`, `timestamp`, `entity_type`, and `entity_id` unless `GLOBAL`).

Response: `{ stats: StatsEntry, block_height }`, `block_height` being the response block. `StatsEntry`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Row id *(indexer-computed)* |
| `granularity` | enum | Bucket granularity |
| `timestamp` | timestamp | Bucket start |
| `entity_type` | enum | Entity type |
| `entity_id` | string \| null | Entity id, `null` for `GLOBAL` |
| `cumulative_<m>`, `delta_<m>` | number or string (decimal) | One pair per [metric](#metric-columns) *(indexer-computed)* |

Errors: 400 when neither `id` nor a full natural key is given, or `entity_id` contradicts `entity_type`; 404 when no row exists for that key.

#### [IDX-STATS-QRY-2] Get Stats Range

`GET /v5/stats/stats`

Tier: later

Return statistics over a time range as buckets, totals, or both. When `granularity` is omitted, the indexer selects the smallest combination of `MONTH`, `DAY` and `HOUR` buckets that covers the range.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `timestamp_from` | timestamp | yes | Range start, inclusive |
| `timestamp_until` | timestamp | yes | Range end, exclusive |
| `entity_type` | enum | yes | `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION` |
| `entity_ids` | string | conditional | Comma-separated ids (`1,2,3`). Absent for `GLOBAL` (else HTTP 400), required otherwise |
| `granularity` | enum | no | `HOUR`, `DAY`, `MONTH`; selected as above when omitted |
| `result_type` | enum | no | `BUCKETS`, `TOTAL`, `BUCKETS_AND_TOTAL` (default) |

Response: `StatsResponse`:

| Field | Type | Description |
| --- | --- | --- |
| `block_height` | string | The response block |
| `granularity` | enum \| null | The granularity used; `null` when several were combined |
| `timestamp_from`, `timestamp_until` | timestamp | Echo |
| `entity_type` | enum | Echo |
| `entity_ids` | string[] | Echo |
| `result_type` | enum | Echo |
| `buckets` | `StatsEntry[]` | When `result_type` includes buckets: the existing rows in the range, per entity, by `timestamp` ascending |
| `total` | object | When `result_type` includes a total: per entity id (`"global"` for `GLOBAL`), the summed `delta_<m>` fields |

Errors: 400 when `timestamp_until` is not after `timestamp_from`, or `entity_ids` contradicts `entity_type`; 404 when an id in `entity_ids` names no entity.

#### [IDX-STATS-QRY-3] Count Accreditations

`GET /v5/stats/count-accreditations`

Tier: later

Return the number of active accreditations of one role for one entity at the evaluation block (latest, or `At-Block-Height`), from the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics).

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `entity_type` | enum | yes | `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION` |
| `entity_id` | string (uint64) | conditional | Required unless `GLOBAL`, where it is absent (else HTTP 400) |
| `role` | enum | no | `ANY` (default), or an `AccreditationRole` name: `ECOSYSTEM`, `ISSUER_GRANTOR`, `ISSUER`, `VERIFIER_GRANTOR`, `VERIFIER`, `HOLDER` |

Response:

| Field | Type | Description |
| --- | --- | --- |
| `entity_type` | enum | Echo |
| `entity_id` | string \| null | Echo |
| `role` | enum | Echo |
| `block_height` | string | The evaluation block |
| `accreditations` | number | Active accreditations *(indexer-computed)* |

For the same entity and block, `accreditations` equals the `accreditations` field of [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot) for `ANY`, else its `accreditations_<role>` field.

Example, the issuers of the Authorized Repairer schema at block 12001 (entry `"4"`, Vesta Iberia; entry `"9"` is still pending):

`GET /v5/stats/count-accreditations?entity_type=CREDENTIAL_SCHEMA&entity_id=3&role=ISSUER` with `At-Block-Height: 12001`

```json
{
  "entity_type": "CREDENTIAL_SCHEMA",
  "entity_id": "3",
  "role": "ISSUER",
  "block_height": "12001",
  "accreditations": 1
}
```

Errors: 400 for an unknown `role` or an `entity_id` that contradicts `entity_type`; 404 when `entity_id` names no entity at that block.

#### [IDX-STATS-QRY-4] Get Stats Snapshot

`GET /v5/stats/snapshot`

Tier: later

Return every metric for one entity at the evaluation block (latest, or `At-Block-Height`): the point-in-time counterpart of [Get Stats Range](#idx-stats-qry-2-get-stats-range).

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `entity_type` | enum | no | `GLOBAL` (default), `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION` |
| `entity_id` | string (uint64) | conditional | Required unless `GLOBAL`, where it is absent (else HTTP 400) |

Response: `StatsSnapshot`:

| Field | Type | Description |
| --- | --- | --- |
| `entity_type` | enum | Echo |
| `entity_id` | string \| null | Echo, `null` for `GLOBAL` |
| `block_height` | string | The evaluation block |
| `timestamp` | timestamp | Its block time |
| `accreditations` | number | Active accreditations |
| `accreditations_ecosystem`, `accreditations_issuer_grantor`, `accreditations_issuer`, `accreditations_verifier_grantor`, `accreditations_verifier`, `accreditations_holder` | number | Active accreditations per role |
| `participations` | number | Live participations |
| `participations_ecosystem`, `participations_issuer_grantor`, `participations_issuer`, `participations_verifier_grantor`, `participations_verifier`, `participations_holder` | number | Live participations per role |
| every other [metric](#metric-columns) | number or string (decimal) | Under its bare name (`tu`, `active_ecosystems`, `issued`, `network_repaid_tu`, …) |

All fields except the echoes are *(indexer-computed)*. Each metric field holds the value that `cumulative_<m>` would hold for a bucket closing at the evaluation block (see [Statistics methods](#statistics-methods)). The accreditation fields come from one counter-log lookup per role. The per-role breakdowns exist in the snapshot only; the statistics table has no per-role columns.

Errors: 400 when `entity_id` contradicts `entity_type`; 404 when `entity_id` names no entity at that block.

### Indexer methods

These methods report on the indexer itself and expose its change feed. The feed is the stream of [ActivityItem](#activityitem)s the indexer builds from events, decoded messages and genesis ([Event Map](#event-map)). State that changes by block time alone (a window opening at `effective_from`, an entry ending at `effective_until` before its sweep, the end of a transition window) produces no item; clients derive it from the stored times, or follow [Subscribe Changes](#idx-vt-sub-1-subscribe-changes) for trust re-evaluation.

[Get Block Height](#idx-indexer-qry-1-get-block-height), [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) and [Get Version](#idx-indexer-qry-3-get-version) ignore `At-Block-Height`. [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) takes it as an upper bound: no event of a later block is returned, and `block_height` echoes it.

#### [IDX-INDEXER-QRY-1] Get Block Height

`GET /v5/indexer/block-height`

Tier: v5.0

Return the last block that the indexer has fully processed and committed.

No parameters.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `type` | string | `"block-indexed"` |
| `height` | string | Last processed block |
| `block_time` | timestamp | Its block time |
| `timestamp` | timestamp | Wall-clock time at which the indexer committed it |

```json
{
  "type": "block-indexed",
  "height": "12001",
  "block_time": "2026-12-01T16:40:00Z",
  "timestamp": "2026-12-01T16:40:02Z"
}
```

#### [IDX-INDEXER-QRY-2] Get Indexer Status

`GET /v5/indexer/status`

Tier: v5.0

Return whether the indexer is running and crawling, how far it is behind the node, which genesis segments it covers, and the last error.

No parameters.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `is_running` | boolean | When `false`, every other method answers HTTP 503 |
| `is_crawling` | boolean | When `false`, methods still answer but no new block is indexed |
| `chain_id` | string | Chain id of the current segment |
| `last_processed_height` | string | As [Get Block Height](#idx-indexer-qry-1-get-block-height) |
| `last_processed_time` | timestamp | Its block time |
| `node_latest_height` | string \| null | Latest block reported by the node; `null` when the node is unreachable |
| `catching_up` | boolean | `last_processed_height` is below `node_latest_height` |
| `earliest_proxy_height` | string \| null | Earliest block for which the node answers [Chain-Proxied Fields](#chain-proxied-fields); `null` when unknown. Proxied fields of earlier blocks are `null` |
| `history_complete` | boolean | `false` when the indexer was seeded from an exported genesis without the history before it ([Genesis and restarts](#genesis-and-restarts)) |
| `segments` | object[] | The genesis segments indexed, oldest first: `chain_id`, `genesis` (`FIRST` or `EXPORTED`), `initial_height`, `genesis_time`, `last_height` (`null` for the current segment) |
| `stopped_at` | timestamp \| null | When crawling stopped |
| `stopped_reason` | string \| null | Why |
| `last_error` | object \| null | `{ message, stack, timestamp, service }` |

The response also carries the HTTP headers `X-Crawling-Status`, `X-Indexer-Status`, `X-Crawling-Reason`, `X-Crawling-Error` and `X-Crawling-Stopped-At`, for header-only health checks.

#### [IDX-INDEXER-QRY-3] Get Version

`GET /v5/indexer/version`

Tier: v5.0

Return the versions of the indexer, of this specification and of the node it reads, and the network it is bound to.

No parameters.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `app_version` | string | Indexer release |
| `spec_version` | string | Version of this specification the indexer implements |
| `environment.network.chain_id` | string | Chain id, e.g. `vna-testnet-2` |
| `environment.network.rpc_endpoint` | string | CometBFT RPC endpoint read |
| `environment.network.lcd_endpoint` | string | REST endpoint used for [Chain-Proxied Fields](#chain-proxied-fields) |
| `environment.network.app_name` | string | Node application name, from `node_info` `application_version.app_name` (`veranad`) |
| `environment.network.node_version` | string | Node release, from the node's `node_info` (`application_version.version`) |
| `environment.network.cosmos_sdk_version` | string | From the same response (`application_version.cosmos_sdk_version`) |

#### [IDX-INDEXER-QRY-4] Get Indexer Snapshot

`GET /v5/indexer/snapshot`

Tier: later

Return every indexed object linked to one verifiable service entry, or to the entries an identifier matches, at the evaluation block (latest, or `At-Block-Height`). Links follow [Membership by Verifiable Service Entry](#membership-by-verifiable-service-entry).

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_id` | string (uint64) | no¹ | The entry |
| `vid` | string | no¹ | An identifier, resolved per [DID lookup](#did-lookup) at the evaluation block: every `CURRENT` and `FORMER` match |
| `include_deleted` | boolean | no | Include deleted accreditations and participations (default `false`) |

¹ Exactly one of `vs_id` and `vid`.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `block_height` | string | The evaluation block |
| `vid` | string \| null | Echo |
| `matches` | `VidMatch[]` | The [DID lookup](#did-lookup) rows for `vid`; `[]` for `vs_id` |
| `vs_ids` | string[] | The entries snapshotted |
| `verifiable_services` | object[] | Each entry, as [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service) returns it |
| `corporations` | object[] | Their owners, as [Get Corporation](#idx-co-qry-1-get-corporation) |
| `ecosystems` | object[] | Ecosystems whose `vs_id` is one of the entries, as [Get Ecosystem](#idx-es-qry-1-get-ecosystem) |
| `credential_schemas` | object[] | The schemas of those ecosystems, as [Get Credential Schema](#idx-cs-qry-1-get-credential-schema) |
| `accreditations` | object[] | Entries whose `vs_id` is one of the entries, and entries whose validator entry has such a `vs_id` (one hop), as [Get Accreditation](#idx-ac-qry-1-get-accreditation) |
| `participations` | `ParticipationSummary[]` | Participations whose `vs_id` is one of the entries |
| `count` | object | `{ verifiable_services, corporations, ecosystems, credential_schemas, accreditations, participations }`, numbers |

All fields except the echoes are *(indexer-computed)*. Digests and exchange records are not part of the snapshot: they are unbounded and are read with [List Digests](#idx-di-qry-2-list-digests) and [List Exchange Records](#idx-ex-qry-2-list-exchange-records). No `trust_data` is added.

Errors: 400 unless exactly one of `vs_id` and `vid` is given; 404 when the entry does not exist at that block, or `vid` matches no entry at that block.

#### [IDX-INDEXER-QRY-5] List Changes

`GET /v5/indexer/changes`

Tier: v5.0

Return every [ActivityItem](#activityitem) of the evaluation block (latest, or `At-Block-Height`), and the next block that has items. This is the per-block view of the whole feed; [List Changes](#idx-vt-qry-2-list-changes) of the resolver is a different method, the catch-up of its re-evaluation signals.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `limit`, `min_id`, `max_id` | | no | [Pagination](#pagination) on `ActivityItem.id`; the order of this method is `id` ascending (processing order); `sort` is not accepted (HTTP 400) |

Response:

| Field | Type | Description |
| --- | --- | --- |
| `block_height` | string | The evaluation block |
| `next_change_at` | string \| null | The first later block with at least one item; `null` when none is indexed yet |
| `activity` | `ActivityItem[]` | The items of that block, in processing order: `GENESIS` items of a genesis at that height first, then transactions in block order, then end-block events |

#### [IDX-INDEXER-QRY-6] List Indexer Events

`GET /v5/indexer/events`

Tier: v5.0

Replay the indexer events after a point, with the filters of [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events). Clients use it to catch up before and after a subscription.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_ids` | string | no | Comma-separated entry ids: events linked to one of them ([membership](#membership-by-verifiable-service-entry)) |
| `vids` | string | no | Comma-separated identifiers: events linked to an entry that one of them matches at the event's block ([DID lookup](#did-lookup), `CURRENT` and `FORMER`) |
| `corporation_id` | string (uint64) | no | Events linked to any entry the corporation owns at the event's block, and events whose acting `corporation_id` is this corporation |
| `exchange_ids` | string | no | Comma-separated exchange identifiers, compared in lower case: the events of the batch that recorded a `credential_issuance` or `credential_presentation` with one of them |
| `network` | boolean | no | `true` adds the network-scope events: those linked to no entry (exchange rates, epochs and gas price, distribution, module params, the network governance framework, the council group, validators) |
| `after_block_height` | string | no | Only events of later blocks (default `0`) |
| `after_id` | string | no | Only events whose `id` is greater |
| `limit` | number | no | 1 to 500, default 100 |

Selection:

1. The entry branch is the union of `vs_ids` and `vids`. When both the entry branch and `corporation_id` are present, an event must match both.
2. `exchange_ids` and `network` add their events to that set.
3. With no filter, every event is returned.

Events are returned in `id` order, ascending. `after_block_height` and `after_id` combine.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `block_height` | string | The response block, or the `At-Block-Height` echoed; no event of a later block is returned |
| `events` | `IndexerEvent[]` | The events |
| `count` | number | Number of events returned |
| `after_block_height` | string | Echo |
| `next_after_id` | string \| null | The `id` of the last event returned, to pass as `after_id`; `null` when none |
| `last_processed_height` | string | Last block processed when the response was built |

A response with fewer than `limit` events has reached `last_processed_height`.

Errors: 400 for `limit` out of range or a malformed list.

Note: open point, verifiable-trust-vpr-spec#201 item 25.

##### IndexerEvent

An `IndexerEvent` is an [ActivityItem](#activityitem) with routing fields. All its fields beyond the `ActivityItem` ones are *(indexer-computed)* at the event's block.

| Field | Type | Description |
| --- | --- | --- |
| `type` | string | `"indexer-event"` |
| every [ActivityItem](#activityitem) field | | As defined there |
| `vs_ids` | string[] | The entries the event is linked to ([membership](#membership-by-verifiable-service-entry)); `[]` for network scope |
| `vids` | string[] | The identifiers that match those entries at the event's block, current and former within their window |
| `corporation_ids` | string[] | The owners of those entries, and the acting `corporation_id` when set |
| `exchange_id` | string \| null | The `exchange_id` of the exchange record of the event's batch, as recorded |
| `network` | boolean | `true` when `vs_ids` is empty |

Example, the rotation of Zenith's entry by a proposal of its own group (block 10001):

```json
{
  "type": "indexer-event",
  "id": "1027",
  "origin": "PROPOSAL",
  "height": "10001",
  "time": "2026-12-01T13:53:20Z",
  "tx_hash": "D3A15120C94CBDA2F04D8702DDD7A186C65EFF75B5B5C444A900A1EC85F9587C",
  "msg_index": 0,
  "proposal_id": "2",
  "msg": "MsgRotateVerifiableIdentifier",
  "msg_type_url": "/verana.vs.v1.MsgRotateVerifiableIdentifier",
  "message": {
    "signer": "verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l",
    "vs_id": "7",
    "vid": "did:web:zenith.demos.testnet.verana.network",
    "transition": "7776000s"
  },
  "signer": "verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l",
  "corporation_id": "4",
  "event": { "module": "vs", "type": "rotate_verifiable_identifier" },
  "attributes": {
    "vs_id": "7",
    "former": "did:web:zenith-repairs.demos.testnet.verana.network",
    "vid": "did:web:zenith.demos.testnet.verana.network",
    "transition_until": "2027-03-01T13:53:20Z",
    "now": "2026-12-01T13:53:20Z"
  },
  "entity_type": "VERIFIABLE_SERVICE",
  "entity_key": "7",
  "changes": {
    "vid": "did:web:zenith.demos.testnet.verana.network",
    "modified": "2026-12-01T13:53:20Z"
  },
  "vs_ids": ["7"],
  "vids": [
    "did:web:zenith.demos.testnet.verana.network",
    "did:web:zenith-repairs.demos.testnet.verana.network"
  ],
  "corporation_ids": ["4"],
  "exchange_id": null,
  "network": false
}
```

#### [IDX-INDEXER-SUB-1] Subscribe Indexer Events

`WS /v5/indexer/subscribe`

Tier: v5.0

Real-time push of [IndexerEvent](#indexerevent)s, block by block, with the filters of [List Indexer Events](#idx-indexer-qry-6-list-indexer-events). The subscriber opens a WebSocket connection and sends JSON control messages; the first one MUST be a `subscribe`.

Routing follows [Membership by Verifiable Service Entry](#membership-by-verifiable-service-entry), evaluated at the event's block:

- events of the verifiable service entries named, of the entities linked to them, and of the accreditations they validate (one hop);
- for a corporation: events linked to any entry it owns, the x/group events of its group (proposals to vote on, votes, executions, membership and policy changes), and the acts it signs;
- for exchange identifiers: the batches that record those exchanges. A party with no verifiable service entry, such as a holder's user agent, follows its exchange records this way ([CredentialIssuance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#credentialissuance), [CIT](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to));
- for the network scope: exchange rates and their feeders, epoch closings (peg value, decay rate, gas price), distribution payouts, module params, the network governance framework, the council group and its proposals, and validator set changes. These events are linked to no entry and reach a scoped subscription only through `network`.

A party learns of a rotation of an entry it follows from the `rotate_verifiable_identifier` event of that entry ([VT-CHAN-5](https://verana-labs.github.io/verifiable-trust-spec/#vt-chan-trusted-channels)).

##### Connect / ready (indexer events)

After the WebSocket upgrade, before any `subscribe` is processed, the server sends:

```json
{
  "type": "ready",
  "chain_id": "vna-testnet-2",
  "block": "12002",
  "block_time": "2026-12-01T16:40:00Z",
  "block_interval_ms": 5000
}
```

- `block`: the next block the indexer will process (last processed + 1), for information. The delivery guarantee starts at `subscribed.block`.
- `block_time`: the block time of the last processed block.
- `block_interval_ms`: the expected block interval. Clients SHOULD treat 2 × `block_interval_ms` as the liveness timeout: if no `subscribed` arrives within it after a `subscribe`, the subscription was not established and the client SHOULD reconnect. The same timeout applies to the [heartbeat](#heartbeat-indexer-events).

##### Subscribe control message (indexer events)

```json
{
  "action": "subscribe",
  "vs_ids": ["5"],
  "vids": ["did:web:zenith.demos.testnet.verana.network"],
  "corporation_id": "2",
  "exchange_ids": ["5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb"],
  "network": false
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `vs_ids` | string[] | As in [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) |
| `vids` | string[] | As there |
| `corporation_id` | string | As there |
| `exchange_ids` | string[] | As there, compared in lower case |
| `network` | boolean | As there, default `false` |

Every field is optional, and the selection rules of [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) apply: the entry branch and `corporation_id` intersect when both are present, `exchange_ids` and `network` add their events, and a subscription with no filter receives every event. A later `subscribe` replaces the active subscription on the same connection. `{ "action": "unsubscribe" }` or closing the socket stops delivery.

##### Subscribed acknowledgement (indexer events)

The server confirms every processed `subscribe` once its filter is active:

```json
{
  "type": "subscribed",
  "block": "12003",
  "block_time": "2026-12-01T16:40:05Z"
}
```

- `block`: the next block this subscription delivers (last processed + 1 when it became active). Every block message with `block` at or above it is delivered on this connection.
- `block_time`: the block time of `block` − 1, the last block processed when the subscription became active, usable as the time of a snapshot taken at that block.

Any block processed before the acknowledgement is visible to [List Indexer Events](#idx-indexer-qry-6-list-indexer-events). An `unsubscribe` is not acknowledged. The server may add message types; a client ignores a `type` it does not recognise.

##### Block message (indexer events)

After the acknowledgement, the server sends one block message per processed block, in strictly increasing `block` order:

```json
{
  "type": "block",
  "block": "12003",
  "block_time": "2026-12-01T16:40:10Z",
  "events": [ ]
}
```

- `block`: the processed block; equal to each `events[].height`.
- `block_time`: its block time; equal to each `events[].time`.
- `events`: every [IndexerEvent](#indexerevent) of that block that the subscription selects, in `id` order. Empty when none matches: the message is still the heartbeat.

##### Heartbeat (indexer events)

A block message is sent for every processed block, even with no event. A connection that delivers no block message within the liveness timeout is presumed broken; the client SHOULD reconnect and catch up with [List Indexer Events](#idx-indexer-qry-6-list-indexer-events). A gap (`block` greater than the previous `block` + 1) signals a lost message, except at the start of a segment whose `initial_height` is that `block` ([Genesis and restarts](#genesis-and-restarts)).

##### Catch-up and resume (indexer events)

The stream delivers no history on connect, and an event processed between a catch-up and a later `subscribe` is not redelivered. To start from a known point the client SHOULD:

1. connect, read `ready`, send `subscribe` and wait for `subscribed`, buffering every block message from connect without applying it (a block can arrive before the acknowledgement);
2. call [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) with the same filters and `after_id` set to the last `id` it applied (or `after_block_height` set to its last seen block), paging with `next_after_id` until a page holds fewer than `limit` events;
3. apply the buffered, then live, block messages in order, skipping events whose `id` it has already applied.

The stream covers every block from `subscribed.block` on and the catch-up covers everything up to the indexer's last block, so their union has no gap and the overlap is removed by `id`. After a disconnection the client repeats the same steps from the last `id` it applied.

##### Backpressure (indexer events)

A subscriber that does not drain its receive buffer within an indexer-defined window MAY have its connection closed with WebSocket close code `1011`. The client SHOULD reconnect and resume with [List Indexer Events](#idx-indexer-qry-6-list-indexer-events).

#### Genesis and restarts

The VPR modules emit no event at genesis. The indexer MUST seed every entity from the genesis `app_state` before it processes the first block, for a first genesis and an exported genesis alike, and MUST NOT wait for creation events that never come.

**Source.** The genesis document of the chain: `initial_height`, `genesis_time`, `chain_id` and `app_state`, read from the node (CometBFT RPC `genesis_chunked`) or from the file the network published.

**Kind.** A genesis whose td `app_state` carries `network_gas_price_native` is an exported genesis; the node refuses such a genesis at an `initial_height` of 1. Any other genesis is a first genesis. Note: open point, verifiable-trust-vpr-spec#203 item 2.

**What is seeded.** Every entry of every VPR module (co, vs, ec, gf, cs, ac, td, de, di, xr, ds), their params, the td epoch state (`tu_peg_value`, `epoch_origin`, `last_closed_epoch`, `pending_tu_decay_rate`, `network_gas_price_native`), the x/group groups, members, policies, proposals (with their `messages`) and votes of the corporations and of the council, the genesis validators, and the x/feegrant allowances behind fee grants and sponsorships. ds params have no chain query: genesis is their first source. The identifier history and the ecosystem history are opened as [Identifier History and Matching](#identifier-history-and-matching) states. Entries that are already due at the genesis time (a `VALIDATED` accreditation past `effective_until`, a digest past `expires`, both carried by an export) are seeded as ended, per [Deleted and Expired Entries](#deleted-and-expired-entries) rule 1, with `deleted_height` = `initial_height`; their sweep event, when it comes, sets `swept_height`. Seeded accreditations enter the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics) at `initial_height`. On a first genesis `network_gas_price_native` is absent: the indexer computes it as the node does at InitChain, `td.params.network_gas_price × rate / 10^rate_scale` of the genesis exchange rate (`FIAT` `td.params.main_fiat_currency` → `COIN` `uvna`), rounded down to 18 fractional digits. An absent `epoch_origin` is `genesis_time` truncated to whole seconds. An absent `last_closed_epoch` means no epoch has closed. Note: open point, verifiable-trust-vpr-spec#203 items 1 and 10.

**Items.** Each seeded entity gets one [ActivityItem](#activityitem) with `origin` `GENESIS`, `height` = `initial_height`, `time` = `genesis_time`, `event` null, `attributes` `{}`, and `changes` = the full seeded state. They are listed before the events of block `initial_height` ([List Changes](#idx-indexer-qry-5-list-changes)) and delivered with that block ([Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events)).

**Restart from an exported genesis.** An export carries current state only. It holds no former identifier and no transition window, no deleted entry, no exchange record, and no past epoch, mint or payout. When the network restarts from an export of a chain the indexer has followed, the indexer MUST keep its own history across the restart:

1. It continues only when `initial_height` is above its last processed block and `genesis_time` is not before that block's time. It SHOULD first finish the earlier chain up to block `initial_height` − 1. Otherwise it MUST start a separate index rather than merge.
2. It keeps every `vid_history` and `ecosystem_vs_history` row, with open transition windows running on to their `transition_until`, every deleted entry with its [DeletedMarker](#deletedmarker), every exchange record, epoch, mint, payout and sponsor failure, and every `ActivityItem`. Ids are carried by the export and continue; `ActivityItem.id` keeps increasing.
3. It compares each exported entity with its own state after block `initial_height` − 1, by key. An equal entity produces no item. A new or different one produces a `GENESIS` item with the full exported state. A live entity absent from the export is ended at `initial_height` with `deleted_at` = `genesis_time` and `end_reason` `GENESIS_REMOVED` ([Deleted and Expired Entries](#deleted-and-expired-entries)). Such an end counts as any other: an accreditation leaves the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics) and a participation leaves the participation counts at `initial_height`.
4. A verifiable service entry whose exported `vid` differs from its open `vid_history` row closes that row (`replaced_at` = `genesis_time`, no transition window) and opens a row for the exported `vid`. The same applies to an ecosystem whose exported `vs_id` differs.
5. It records the new segment ([Get Indexer Status](#idx-indexer-qry-2-get-indexer-status)). `At-Block-Height` of a block before `initial_height` is served from the history of the earlier chain; [Chain-Proxied Fields](#chain-proxied-fields) of those blocks are read from a node of that chain, else `null`.

An indexer that starts from an exported genesis without the earlier history seeds it as a first genesis would, and reports `history_complete` `false`. It then knows no identifier replaced before the export, no transition window opened before it, no deleted entry and no exchange record of the earlier chain, so a former identifier still within its window does not resolve.

### Verifiable Trust Resolver methods

The Verifiable Trust Resolver performs [trust resolution](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) of a DID at an [evaluated time](https://verana-labs.github.io/verifiable-trust-spec/#term:evaluated-time), from the indexed VPR state and the material the DID publishes, and serves the result. It answers three questions:

1. **Is the DID a Verifiable Service?** `trusted` is `true` when the DID qualifies per [VS-REQ](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps) at the evaluated time.
2. **Which of its credentials pass trust resolution, and why?** `credentials` holds one result per credential: its anchoring and effective issuance time, the matched `ISSUER` entry, the matched `HOLDER` entry, the digest state, the exclusions found, the rule that failed, and the times at which the result can change without an event.
3. **What does the indexer know about the DID?** Opt-in sections: the owner corporation, the entry's accreditations, the DID's current authorization as issuer of given schemas, the ecosystems it identifies, its Linked VPs and its other DID Document services.

The evaluated time is the time of the response block, selected with the [`At-Block-Height` header](#at-block-height-header) (latest indexed block when omitted). Resolver payloads use camelCase field names; their values follow [Encodings](#encodings). The resolver's key is the DID; the VPR entry it identifies is reported as `vsId`.

Tier. The evaluation of W3C VTCs published as Linked VPs (rules [TR-1] to [TR-10] and [TR-12] below) and Resolve, List Indexed DIDs and the `trust_data` envelope are `v5.0`. Status references ([TR-11]), credentials in other containers, and the resolver change stream (Subscribe Changes, List Changes) are `later`; until the change stream exists, clients follow [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events).

The JSON Schemas of the resolver are published with this document:

- [`schemas/v5/vt/request.schema.json`](./schemas/v5/vt/request.schema.json): the Resolve request body;
- [`schemas/v5/vt/response.schema.json`](./schemas/v5/vt/response.schema.json): the Resolve response and the List Indexed DIDs response (`$defs/ListIndexedDidsResponse`);
- [`schemas/v5/vt/subscribe.schema.json`](./schemas/v5/vt/subscribe.schema.json): WebSocket control messages of Subscribe Changes;
- [`schemas/v5/vt/changes.schema.json`](./schemas/v5/vt/changes.schema.json): the `ready`, `subscribed` and `block` messages of Subscribe Changes and the List Changes response.

#### Trust Evaluation

This section defines what the evaluation reads, how each credential is judged, when a result is recomputed, and how the indexer derives `expiresAtTime`. It follows the [TR](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) rules of the Verifiable Trust specification and restates them as indexer duties; where the two differ, the Verifiable Trust specification prevails.

Notation: d is the resolved DID, H the evaluated block and T its time. For a credential, t is its effective issuance time.

##### Evaluation inputs

[IDX-VT-EVAL-1] **Inputs.** The evaluation of d at H reads:

- the indexed VPR state at H: live and deleted entries ([Deleted and Expired Entries](#deleted-and-expired-entries)), the derived [Accreditation State](#accreditation-state) flags, the [Identifier History and Matching](#identifier-history-and-matching) tables, the anchorings served by [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings), and the acceptance history served by [Check Acceptance](#idx-gf-qry-6-check-acceptance);
- the off-chain material in force at H: the DID Document of d and of every DID the evaluation reaches (issuers, anchors, Ecosystem DIDs), their `LinkedVerifiablePresentation` service entries, the presentations and credentials those reference, and the VTJSCs, as fetched under [IDX-VT-EVAL-11];
- the resolver's whitelists ([WL](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution)). For [WL-VPR] the indexer is its own entry: a `vpr:` reference resolves only when its prefix is `vpr:verana:<chain-id>` of the indexed chain. For [WL-ECS] the indexer applies a list of Ecosystem DIDs set in its configuration, and returns it in every Resolve response as `ecsWhitelist`.

Note: this settles whose [WL-ECS](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution) an indexer applies under [TR-7](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution): its configured list, published in each response.

##### Identifier matching

[IDX-VT-EVAL-2] **Matching.** Every DID the evaluation meets (d, the issuer and the subject of each credential, the VTJSC issuer, the Ecosystem DID, the anchor of [VS-REQ-4]) is matched to entries by the [DID lookup](#did-lookup) at T and the [per-credential rules](#matching-per-credential) of [TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), with the credential's t where it has one. The [channel rule](#channel-rule) does not apply to trust resolution.

The response reports d's own match: its `CURRENT` match when one exists, else its `FORMER` match (`vsId`, `corporationId`, `match`, `transitionUntil`, and every match in `identifiers`). When d held an identifier whose window has closed and matches no entry at T, `match` is `null`, `vsId` and `corporationId` name the last entry that held it, `identifiers` is empty and `trusted` is `false`.

A credential is self-issued when its issuer DID and its subject DID match the same entry; the two strings may differ across a rotation.

##### Credential evaluation

[IDX-VT-EVAL-3] **Credentials evaluated.** The evaluation reads every `LinkedVerifiablePresentation` service entry of d's DID Document whose fragment starts with `#vpr-schemas-` and ends with `-vtc-vp` ([VT-CRED-W3C-LINKED-VP](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-w3c-linked-vp-w3c-vtc-linked-vp)) and, when d's Service credential is issued by another DID, those of that issuer's DID Document. A presentation not signed by the controller of its DID Document is ignored and reported in `presentations` with `signatureValid` = `false`. Each credential it carries gets one result in `credentials`, with `presentedBy` = the DID whose document presents it.

Each credential is judged on its own, at T. The checks run in the order below; the first that fails sets `trusted` = `false` and `failure` = `{ rule, code }`, and the later checks are not reported.

| # | Check | Rule | `failure.code` |
| --- | --- | --- | --- |
| 1 | The subject (`credentialSubject.id`) matches the entry of `presentedBy` | [VT-CRED-W3C-LINKED-VP](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-w3c-linked-vp-w3c-vtc-linked-vp) | `SUBJECT_MISMATCH` |
| 2 | The proof verifies against the issuer's DID Document | [TR-2] | `SIGNATURE_INVALID` |
| 3 | `credentialSchema.id` resolves to a VTJSC whose `vpr:` reference names a `CredentialSchema` of this chain at H, and whose `credentialSubject.digestSRI` equals the SRI digest of the stored `json_schema` ([Get JSON Schema](#idx-cs-qry-3-get-json-schema)) | [TR-3] | `SCHEMA_NOT_RESOLVED` |
| 4 | The VTJSC is signed by an identifier that matches the ecosystem of that schema at T per [Matching per credential](#matching-per-credential): the current or a `FORMER` identifier (window open) of `Ecosystem.vs_id`, or, within the window of an ecosystem move, the identifier the former entry held at the block of the move | [TR-3], [TR-10] | `VTJSC_ISSUER_MISMATCH` |
| 5 | When the schema is essential (its `json_schema` matches a digest of [ECS-EC](https://verana-labs.github.io/verifiable-trust-spec/#ecs-ec-essential-credential-schemas-ecosystem); `ecsKind` names it), that Ecosystem DID is in `ecsWhitelist` | [TR-7] | `ECOSYSTEM_NOT_WHITELISTED` |
| 6 | `validFrom` is null or at or before T, and `validUntil` is null or after T | [VT-CRED-W3C](https://verana-labs.github.io/verifiable-trust-spec/#w3c-vtcs-determining-credential-issuance-time) | `CREDENTIAL_NOT_YET_VALID`, `CREDENTIAL_EXPIRED` |
| 7 | Anchoring and digest state, anchored schemas ([IDX-VT-EVAL-4]) | [TR-4] | `NOT_ANCHORED`, `IDENTIFIER_NOT_MATCHED`, `DIGEST_REVOKED`, `DIGEST_EXPIRED` |
| 8 | Issuer authorization ([IDX-VT-EVAL-4], [IDX-VT-EVAL-5]) | [TR-5], [TR-10] | `ISSUER_NOT_AUTHORIZED`, `GF_NOT_ACCEPTED`, `IDENTIFIER_NOT_MATCHED` |
| 9 | The issuer DID resolves as a Verifiable Service at H (`issuer.resolvesAsVs`) | [TR-6] | `ISSUER_NOT_VS` |
| 10 | Holder relationship ([IDX-VT-EVAL-6]) | [TR-9] | `HOLDER_NOT_RECOGNIZED` |
| 11 | Status reference ([IDX-VT-EVAL-7]) | [TR-11] | `STATUS_INVALID`, `STATUS_UNAVAILABLE` |
| 12 | No exclusion ([IDX-VT-EVAL-8]) | [TR-12] | `EXCLUDED` |

All rules are those of [TR](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution). A credential this indexer does not evaluate (a container or a check of a tier it does not implement) has `trusted` = `null` and `failure` = `null`.

[IDX-VT-EVAL-4] **Anchored credentials** (`CREDENTIAL_ANCHORING_DIGEST`, `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, [TR-4](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) and [Determining Credential Issuance Time](https://verana-labs.github.io/verifiable-trust-spec/#w3c-vtcs-determining-credential-issuance-time)):

1. The indexer recomputes the digest with the schema's `digest_algorithm` (`digestJCS` for a W3C VTC) and returns it as `digest`.
2. It reads every `credential_issuance` that carried that digest, earliest first ([List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings)). A `store_digest` anchors nothing. It keeps the anchorings whose payer `vs_id` is an entry the issuer DID matches under the anchored rule of [Matching per credential](#matching-per-credential), with t = that anchoring's block time and the evaluated time T ([TR-10]), and whose `schema_id` is the credential's schema. Anchorings under any other entry are disregarded. An anchoring kept only through a `FORMER` match adds the `TRANSITION_UNTIL` boundary of that match. None left: `NOT_ANCHORED`, or, when `historyComplete` is `false`, `trusted` = `null` and `failure` = `null` (the anchoring may predate the indexed history); an issuer DID that matches no entry: `IDENTIFIER_NOT_MATCHED`.
3. The earliest kept anchoring is `anchoring`; the later ones under the same (`vs_id`, `schema_id`) are duplicates, counted in `anchoring.duplicates`. t = `issuedAtTime` = the block time of the anchoring.
4. Issuer authorization at t ([TR-5]). When the anchoring carries `issuer_accreditation_id`, that entry was active at t: the node accepted the issuance only then ([MOD-AC-MSG-10](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance)). The resolver checks that it is an `ISSUER` entry of the anchoring `vs_id` and schema, and judges no window again: a later change of its window, including an `effective_until` set before t, does not affect the credential. Note: open point, verifiable-trust-vpr-spec#201 item 8. When the anchoring carries `issuer_vs_id`, the schema's `issuer_onboarding_mode` MUST be `ISSUER_ONBOARDING_MODE_OPEN`; the node accepts this form only then, and only while that participation holds no active `ISSUER` entry. Else `ISSUER_NOT_AUTHORIZED`. `issuerAccreditationId` is the anchoring's `issuer_accreditation_id`, `null` for an `issuer_vs_id` anchoring.
5. The VPR checked the issuer's acceptance of the ecosystem governance framework on the issuance transaction; the resolver does not check it again (`gfAcceptance` = `null`). A later expiry, revocation or debt-only slash of the issuer's entry, of its participation, of its corporation or of a validator above does not affect the credential; only the rules of [IDX-VT-EVAL-6] to [IDX-VT-EVAL-8] and the digest state withdraw trust.
6. Under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` the indexer reads, into `digestEntry`, the `Digest` row the kept anchoring relied on: the row live for the digest once that issuance executed (its `digest_entry_id` in [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings)), as the indexer knows it at H, live or ended. It never reads the newest row instead: a row created after that one ended is a different entry and never restores the credential, so a revoked digest stays revoked for every credential anchored before the revocation. No such row: `NOT_ANCHORED`. `revoked` set: `DIGEST_REVOKED`. Row ended (`deleted`, `end_reason` `EXPIRED` or `GENESIS_REMOVED`): `DIGEST_EXPIRED`, whatever the credential's `validUntil` says. Note: open point, verifiable-trust-vpr-spec#201 item 24.

Note: this settles the scope of "marks the later ones as duplicates" in [TR-4](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution): duplicates are counted per (`vs_id`, `schema_id`); anchorings under other entries are disregarded, not duplicates.

[IDX-VT-EVAL-5] **`NO_DIGEST` credentials** ([TR-5](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), current authorization). Linked VPs carry W3C VTCs only, which are always anchored; the indexer applies this rule to the `issuerAuthorizations` of Resolve, and to any credential result of a `CREDENTIAL_ANCHORING_NO_DIGEST` schema. The issuer DID is matched with the `NO_DIGEST` rule of [TR-10] at T. The issuer is authorized at T when:

- it holds an `ISSUER` entry for the schema, on an entry the DID matches, that is `recognized` at T (lowest id when several; `issuerAccreditationId`); or, when `issuer_onboarding_mode` is `ISSUER_ONBOARDING_MODE_OPEN`, it resolves as a Verifiable Service at H and neither its participation (`vs_id`, `schema_id`, `ISSUER`) nor its corporation is `excluded` (`issuerAccreditationId` = `null`); else `ISSUER_NOT_AUTHORIZED`;
- and [Check Acceptance](#idx-gf-qry-6-check-acceptance) of (schema's ecosystem, issuer's corporation, T) returns `accepted`, `in_grace` or `is_controller`, returned as `gfAcceptance` ([GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance)); else `GF_NOT_ACCEPTED`.

A slash debt does not matter here. The boundaries are the `effective_until` (or a future `effective_from`) of the `ISSUER` entry, the `acceptance_deadline` while in grace, and the `transition_until` of a `FORMER` issuer match or of the window that keeps a re-registered string from matching the new holder.

Note: this settles the "issuance time" of the acceptance check of [TR-5](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) for `NO_DIGEST` credentials, which have none: acceptance is checked at the evaluated time.

[IDX-VT-EVAL-6] **Holder relationship** ([TR-9](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)). It applies when the schema's `holder_onboarding_mode` is `HOLDER_ONBOARDING_MODE_ISSUER_ONBOARDING_PROCESS`; for any other mode `holderAccreditationId` is `null` and the check passes. The subject is `credentialSubject.id`, or `presentedBy` for a container with no subject identifier. The subject MUST hold, on an entry it matches, a `HOLDER` entry for the schema that is `recognized` at T and whose validator is an `ISSUER` entry of the issuer. For an anchored credential the entry MUST also have been effective at t, and its validator MUST be the anchoring's `issuerAccreditationId`; for an `issuer_vs_id` anchoring, an `ISSUER` entry of the anchoring `vs_id` for the schema that was effective at t. For a `NO_DIGEST` credential any such recognized entry validated by an `ISSUER` entry of the issuer serves. Lowest id when several; it is returned as `holderAccreditationId`. Else `HOLDER_NOT_RECOGNIZED`. Windows are those the indexer knows at H. Its `effective_until` bounds the credential whatever `validUntil` says. Note: open point, verifiable-trust-vpr-spec#201 item 8.

[IDX-VT-EVAL-7] **Status references** ([TR-11](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), tier `later`). For a credential that carries a status reference, the indexer checks that the reference is under a `CredentialStatusList` base declared in the issuer's current DID Document, fetches the artifact when it serves the response, verifies its signature against the issuer DID and evaluates the status, returned as `status` with `checkedAtTime`. An unreachable artifact fails with `STATUS_UNAVAILABLE`, an invalid status or a foreign signature with `STATUS_INVALID`. With `At-Block-Height` before the last processed block, status references are not fetched (`status` = `null`, `trusted` unchanged). Otherwise a failing status sets the credential's `trusted` = `false` in the response only. The status read is not part of the persisted evaluation ([IDX-VT-EVAL-12]), sends no change notification and adds no boundary; the indexer MUST NOT poll status lists or cache a status result under a synthetic TTL.

Note: this settles the status-list trigger of [VS-REQ-7](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps) and [TR-11](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution): status lists are read at resolve time, with no push trigger and no TTL.

[IDX-VT-EVAL-8] **Exclusions** ([TR-12](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)). A credential fails with `EXCLUDED` while, at T, any of the following holds; each one found is returned in `exclusions`:

- `ISSUER`: the issuer's participation (the anchoring `vs_id`, or the entry of the `ISSUER` entry, with the schema and role `ISSUER`) is `excluded`, or the `TrustDeposit` of the issuer's corporation is `excluded`;
- `VALIDATOR`: the matched `ISSUER` entry has `excluded_above` (the walk of [Accreditation State](#accreditation-state), through deleted entries);
- `HOLDER`: the `HOLDER` entry's participation or corporation is `excluded`, or it has `excluded_above`.

A corporation's exclusion applies to every entry it owns: every credential issued under any of its entries, and every `Accreditation` entry validated by any of its entries at any depth below, fails while it lasts. A slash debt alone (`unrepaid_slash` > 0, `barred`) never fails a credential, and an `EcosystemBar` never does. Lifting an exclusion restores the result.

Note: this settles the scope of "by any service of that corporation" in [TR-12](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution): a corporation-wide exclusion cascades to every entry and participation of that corporation.

##### Verifiable Service qualification

[IDX-VT-EVAL-9] **`trusted`** ([VS-REQ-2] to [VS-REQ-4](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps)). `verifiableService` records the qualification of d; `trusted` = `verifiableService.qualified`.

1. The Service credential is a passing credential with `ecsKind` `SERVICE` presented by d, earliest `issuedAtTime` when several. None: `qualified` = `false`, `failure.rule` = `VS-REQ-2`.
2. Self-issued ([IDX-VT-EVAL-2]): the anchor is d, and its DID Document presents exactly one passing `ORGANIZATION` or `PERSONA` credential; otherwise `qualified` is `false` (`VS-REQ-3`).
3. Issued by another DID: the anchor is that issuer; its DID Document presents exactly one passing `ORGANIZATION` or `PERSONA` credential whose subject it is, and the entry the issuer matches and d's entry have the same `corporation_id` (`sameCorporation`); otherwise `qualified` is `false` (`VS-REQ-4`).
4. `reliedOn` is `true` for the Service credential and the Organization or Persona credential used. A failing credential that is not relied on is `disregarded` ([TR-8](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)) and does not fail d.

Note: this settles "exactly one" in [VS-REQ-3] and [VS-REQ-4]: only passing credentials are counted; a failing one is disregarded ([TR-8]).

Recursion ([TR-1], [TR-6]): `issuer.resolvesAsVs` is the result of this rule for the issuer DID at H. A DID already under resolution in the run is treated as established; the outcome of the run applies to every DID of the cycle. The Ecosystem DID is accepted as the trust root under [TR-3] and [TR-7], not as a Verifiable Service.

##### Time boundaries

[IDX-VT-EVAL-10] **Boundaries and `expiresAtTime`.** Each credential result and each issuer authorization lists in `boundaries` the times after T at which its result can change with no event:

| `kind` | Time | Applies to |
| --- | --- | --- |
| `CREDENTIAL_VALID_FROM`, `CREDENTIAL_VALID_UNTIL` | The credential's `validFrom`, `validUntil` | Every credential |
| `DIGEST_EXPIRES` | `expires` of the `Digest` row in `digestEntry` | `REVOCABLE_DIGEST` |
| `HOLDER_EFFECTIVE_FROM`, `HOLDER_EFFECTIVE_UNTIL` | Window of the `HOLDER` entry | [TR-9] |
| `ISSUER_EFFECTIVE_FROM`, `ISSUER_EFFECTIVE_UNTIL` | Window of the `ISSUER` entry | `NO_DIGEST` only |
| `TRANSITION_UNTIL` | `transition_until` of a former identifier matched (issuer, subject), or of the window that keeps a re-registered string from matching its new holder | [TR-10] |
| `ECOSYSTEM_TRANSITION_UNTIL` | `transition_until` of an ecosystem move, or of a rotation of the ecosystem's entry, that the VTJSC match relies on | [TR-3], [TR-10] |
| `ISSUER_EXPIRES` | `expiresAtTime` of the issuer DID's own resolution (recursively; a DID of the same cycle contributes nothing new) | Every credential whose check 9 applies ([TR-6]) |
| `ACCEPTANCE_DEADLINE` | `acceptance_deadline` while the issuer is in grace | `NO_DIGEST` only |

For an anchored credential the `effective_until` of the issuer's entry and of the validators above it is not a boundary. A failed credential lists only the boundaries that can restore it. The anchor's own credentials are among `credentials` ([IDX-VT-EVAL-3]), so their boundaries count. `expiresAtTime` is the earliest `at` over `credentials`, or `null` when there is none; each `issuerAuthorizations` item carries its own `boundaries`. It is a function of the indexed state at H and of the material in force at H, never of the time a request is served; the indexer MUST NOT replace it with a TTL.

##### Re-evaluation

[IDX-VT-EVAL-11] **Triggers.** The Verifiable Trust specification asks, in [VS-REQ-7](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps): "Implementations that cache trust resolution results SHOULD re-evaluate a DID whenever such a trigger is emitted, whenever its verifiable service entry is rotated, whenever the on-chain state of an `Accreditation` entry that references it changes (creation, validation, expiry or revocation, which delete it, a slash, a repayment, an exclusion or its lifting, of its participation or of its corporation), including through the entries of the issuer of its Service credential, whenever the `Digest` entry of one of its credentials is revoked, whenever the transition window of a former identifier it carries ends ([TR-10]), and whenever a status list it references changes ([TR-11])."

The indexer MUST re-evaluate a DID at the block of each of these, in the block's processing order after its events:

| Trigger | Source (`module`, `type`) or time |
| --- | --- |
| A TriggerResolver for its entry ([MOD-AC-MSG-15](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-15-trigger-resolver)) | (`ac`, `trigger_resolver`): attribute `vs_id` (present in both forms of the message); the DID is attribute `vid`. The indexer fetches the DID's material again first |
| Its entry is rotated | (`vs`, `rotate_verifiable_identifier`): both `former` and `vid` |
| An `Accreditation` entry that references it changes | (`ac`, `start_onboarding`), (`ac`, `renew_onboarding`), (`ac`, `validate_onboarding`), (`ac`, `withdraw_onboarding_request`), (`ac`, `create_root_accreditation`), (`ac`, `self_create_accreditation`), (`ac`, `set_accreditation_effective_until`), (`ac`, `revoke_accreditation`); expiry at `effective_until` (time, whatever the sweep does) |
| A slash, repayment, exclusion or lifting of its participation or corporation | (`ac`, `slash_participation_trust_deposit`), (`ac`, `set_participation_exclusion`), (`td`, `repay_slash`), (`td`, `slash_trust_deposit`), (`td`, `set_corporation_exclusion`) |
| The same, through the entries of the issuer of its Service credential | The rows above, for the anchor's entries |
| The `Digest` entry of one of its credentials is revoked | (`di`, `revoke_digest`) |
| The transition window of a former identifier it carries ends | Time: `transition_until` of the `vid_history` row |
| A status list it references changes | None: read at resolve time ([IDX-VT-EVAL-7]) |

An `Accreditation` entry references d when its `vs_id` is an entry d matches, when a result of d relies on it (`issuerAccreditationId`, `holderAccreditationId`) or on an entry above it, or when it is an entry of d's anchor.

The [TR](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) rules add these triggers:

| Trigger | Source (`module`, `type`) or time | Rule |
| --- | --- | --- |
| A DID becomes an entry's identifier | (`co`, `create_corporation`), (`vs`, `register_verifiable_service`): the DID's material is fetched | [TR-10] |
| An ecosystem moves, and the end of its window | (`ec`, `update_ecosystem`); time: its `transition_until` | [TR-3], [TR-10] |
| The ecosystem's entry is rotated, and the end of its window | (`vs`, `rotate_verifiable_identifier`) whose `vs_id` is the `vs_id` of an ecosystem; time: its `transition_until`. Applies to every DID with a credential result whose `ecosystemId` is that ecosystem | [TR-3], [TR-10] |
| A schema a credential result names is created | (`cs`, `create_credential_schema`) whose id is the one named by the `vpr:` reference of a `SCHEMA_NOT_RESOLVED` result | [TR-3] |
| A `REVOCABLE_DIGEST` digest expires | Time: `Digest.expires` | [TR-4] |
| The window of a relied-on `HOLDER` entry, or of the `ISSUER` entry of a `NO_DIGEST` authorization, opens or ends | Time: `effective_from`, `effective_until` | [TR-5], [TR-9] |
| A validator above a relied-on entry, or any entry of an excluded corporation, is excluded or lifted | The slash and exclusion rows above, for those entries | [TR-12] |
| A digest of a fetched credential is anchored | (`ac`, `credential_issuance`) whose `credential_digest` is the `digest` of a credential result | [TR-4] |
| The issuer's acceptance changes, or its grace ends | (`gf`, `accept_governance_framework_version`), (`gf`, `increase_active_governance_framework_version`); time: `acceptance_deadline` | [TR-5] |
| A credential's validity starts or ends | Time: `validFrom`, `validUntil` | [TR-2] |
| An issuer stops, or starts, resolving as a Verifiable Service | Cascade, below | [TR-6] |

A time trigger fires at the first block whose time is at or after the boundary, the time at which the per-block tick of [Active Accreditation Count Semantics](#active-accreditation-count-semantics) applies the same instant to entry states.

**Fetching.** The indexer fetches the DID Document and the Linked VPs of a DID, and the VTJSCs they reference, when the DID becomes an entry's identifier, at each `trigger_resolver` for its entry, at a rotation (the new identifier), at `create_ecosystem` and `update_ecosystem` (the Ecosystem DID), and once when the indexer starts for a DID that has no fetched material. The fetched material is in force from that block on, and the block is returned as `didDocumentFetchedAtBlock`. The indexer MUST NOT fetch on a timer: TriggerResolver is the signal for changes to the DID Document and its Linked VPs ([VS-REQ-7]).

**Cascade.** After a re-evaluation of a DID Y changes `trusted`, the indexer MUST re-evaluate every DID with a credential whose issuer matches Y's entry and every DID whose anchor is Y, and so on until no result changes. After a corporation or participation exclusion changes, it re-evaluates every DID with a credential issued under an entry of that corporation or participation, or relying on an entry validated, at any depth, by one of its entries. The indexer keeps the reverse indexes these walks need: issuer entry to credential results, digest to credential results, ecosystem to credential results, entry to the entries it validated (deleted ones included), corporation to its entries.

[IDX-VT-EVAL-12] **Persisted evaluation.** The indexer MUST persist the evaluation of each DID (every response field except `status` checks and the opt-in sections) at every block where a re-evaluation changes it. Resolve with `At-Block-Height` H serves the evaluation in force at H (the last one persisted at or before H), with `evaluatedAtBlock` = H, `evaluatedAtTime` = its time, and `changedAtBlock` = the block it was persisted at. It MUST NOT recompute `expiresAtTime` from the time of the request. A DID never evaluated before H is evaluated on request from the state and the material in force at H. Such an evaluation is not persisted and has `changedAtBlock` `null`.

#### [IDX-VT-QRY-1] Resolve

Trust resolution of a DID at the response block: the Verifiable Service qualification, per-credential results with the matched `ISSUER` and `HOLDER` entries, the time boundaries, and optional sections about the entry the DID identifies.

Tier: v5.0

`POST /v5/verifiable-trust/resolve`, body per [`request.schema.json`](./schemas/v5/vt/request.schema.json). Header: [`At-Block-Height`](#at-block-height-header).

Request:

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `did` | string | yes | DID to resolve, compared as an exact string ([Identifier History and Matching](#identifier-history-and-matching)) |
| `credentialClaims` | boolean | no | Add each credential's `credentialSubject` as `claims`. Default `false` |
| `corporation` | boolean \| `{ governanceFramework }` | no | Add `corporation`; `governanceFramework: true` adds its active CGF version and documents |
| `accreditations` | boolean \| `{ states, roles, schemaIds }` | no | Add `accreditations`, the entries of `vsId`. `states` filters by `accreditation_state` (default `["ACTIVE"]`); deleted entries appear only when a deleted state is listed |
| `issuerAuthorizations` | `{ schemaIds }` | no | Add `issuerAuthorizations`: [IDX-VT-EVAL-5] for d as issuer of each schema (1 to 100) |
| `ecosystems` | boolean \| `{ includeArchived, governanceFramework, credentialSchemas }` | no | Add `ecosystems`, those whose `vs_id` d matches (`CURRENT`), or whose former entry's identifier d was within a move window (`FORMER`) |
| `presentations` | boolean | no | Add `presentations`, one entry per `LinkedVerifiablePresentation` service entry read |
| `services` | boolean | no | Add `services`, the other service entries of d's DID Document, verbatim |

Response, per [`response.schema.json`](./schemas/v5/vt/response.schema.json). Core fields, always returned; every field is *(indexer-computed)* unless it names a node field:

| Field | Type | Description |
| --- | --- | --- |
| `did` | string | Echo of the request |
| `vsId` | string | The entry d identifies ([IDX-VT-EVAL-2]) |
| `corporationId` | string | `VerifiableService.corporation_id` of `vsId` |
| `match` | enum \| null | `CURRENT`, `FORMER`, or `null` when d matches no entry at T |
| `transitionUntil` | timestamp \| null | End of the window when `match` is `FORMER` |
| `trusted` | boolean | [IDX-VT-EVAL-9] |
| `evaluatedAtTime`, `evaluatedAtBlock` | timestamp, string | The response block |
| `expiresAtTime` | timestamp \| null | [IDX-VT-EVAL-10] |
| `changedAtBlock` | string \| null | [IDX-VT-EVAL-12] |
| `didDocumentFetchedAtBlock` | string \| null | Block of the fetch in force; `null` when d's DID Document could not be fetched |
| `historyComplete` | boolean | `history_complete` of [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status). When `false`, a credential whose anchoring is not found has `trusted` = `null` and `failure` = `null` instead of `NOT_ANCHORED` ([IDX-VT-EVAL-4]) |
| `identifiers` | array | Every [`VidMatch`](#did-lookup) of d at T, in camelCase (`vid`, `vsId`, `corporationId`, `currentVid`, `match`, `acquiredAt`, `acquiredHeight`, `replacedAt`, `replacedHeight`, `transitionUntil`) |
| `verifiableService` | object | `qualified`, `serviceCredentialId`, `selfIssued`, `anchorDid`, `anchorVsId`, `identityCredentialId`, `sameCorporation`, `failure` ([IDX-VT-EVAL-9]) |
| `credentials` | array | One result per credential ([IDX-VT-EVAL-3]), fields below |
| `ecsWhitelist` | string[] | The Ecosystem DIDs applied for [TR-7] |

`credentials[]`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string \| null | The credential's `id` |
| `presentedBy` | string | DID whose DID Document presents it |
| `linkedVp` | object \| null | `serviceId` and `endpoint` of the `LinkedVerifiablePresentation` entry |
| `format` | enum | `CREDENTIAL_FORMAT_*` node name of the container |
| `schemaId`, `ecosystemId` | string \| null | The `CredentialSchema` the VTJSC binds to, and its `ecosystem_id`; `null` when unresolved |
| `ecsKind` | enum \| null | `SERVICE`, `ORGANIZATION`, `PERSONA`, `USER_AGENT`, `BADGE` per [ECS-EC](https://verana-labs.github.io/verifiable-trust-spec/#ecs-ec-essential-credential-schemas-ecosystem); `null` for other schemas |
| `credentialAnchoring` | enum \| null | The schema's `credential_anchoring` |
| `issuer` | object | `did`, `vsId`, `corporationId`, `match`, `transitionUntil` of the issuer DID matched for this credential ([IDX-VT-EVAL-2]); `resolvesAsVs` ([IDX-VT-EVAL-9]) |
| `subject` | object \| null | The same, for the subject DID, without `resolvesAsVs` |
| `digest` | string \| null | Recomputed digest, base64; anchored schemas only |
| `issuedAtTime` | timestamp \| null | t, the block time of `anchoring`; `null` for `NO_DIGEST` or when not anchored |
| `anchoring` | object \| null | `txHash`, `height`, `time`, `msgIndex`, `exchangeId`, `vsId` (payer), `schemaId`, `issuerAccreditationId`, `issuerVsId`, `credentialValidUntil` of the earliest `credential_issuance` kept, `duplicates` ([IDX-VT-EVAL-4]), and `validUntilMismatch` (`REVOCABLE_DIGEST` only: `credentialValidUntil` differs from the credential's `validUntil`, which [CIT-4](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to) refuses; `null` otherwise) |
| `issuerAccreditationId` | string \| null | The matched `ISSUER` entry ([IDX-VT-EVAL-4], [IDX-VT-EVAL-5]); `null` for an `OPEN` issuer with none |
| `holderAccreditationId` | string \| null | The matched `HOLDER` entry ([IDX-VT-EVAL-6]); `null` when the schema needs none |
| `digestEntry` | object \| null | `REVOCABLE_DIGEST`: `id`, `digest`, `vsId`, `schemaId`, `created`, `revoked`, `expires`, `deleted`, `deletedAt`, `endReason` of the `Digest` row the anchoring relied on, as known at H ([IDX-VT-EVAL-4], step 6) |
| `gfAcceptance` | object \| null | `NO_DIGEST`: `at`, `ecosystemId`, `corporationId`, `versionInForce`, `acceptedVersion`, `accepted`, `inGrace`, `acceptanceDeadline`, `isController` |
| `status` | object \| null | `reference`, `checkedAtTime`, `valid` ([IDX-VT-EVAL-7]) |
| `exclusions` | array | `position` (`ISSUER`, `HOLDER`, `VALIDATOR`), `kind` (`PARTICIPATION`, `CORPORATION`), `corporationId`, `vsId`, `schemaId`, `role`, `accreditationId` ([IDX-VT-EVAL-8]) |
| `validFrom`, `validUntil` | timestamp \| null | From the credential |
| `trusted` | boolean \| null | The credential passes at T; `null` when not evaluated |
| `failure` | object \| null | `rule`, `code`, optional `message` |
| `reliedOn`, `disregarded` | boolean | [IDX-VT-EVAL-9] |
| `boundaries` | array | `at`, `kind`, `ref` ([IDX-VT-EVAL-10]) |
| `claims` | object | `credentialSubject`, when `credentialClaims` is set |

Optional sections:

| Field | Description |
| --- | --- |
| `corporation` | The owner of `vsId`: `id`, `policyAddress`, `vsId` (`Corporation.vs_id`), `vid` *(indexer-computed)*, `created`, `language`, `activeVersion`, `acceptedNgfVersion`, `sponsorCorporationId`, `trustDeposit` (the [TrustDepositSummary](#trustdepositsummary) in camelCase, or `null`), and `governanceFramework` (`version`, `activeSince`, `documents[]` of `language`, `url`, `digestSri`) when requested |
| `accreditations` | Entries of `vsId` with node fields `id`, `schemaId`, `role`, `vsId`, `validatorAccreditationId`, `onboardingState`, `effectiveFrom`, `effectiveUntil`; *(indexer-computed)* `ecosystemId`, `accreditationState`, `active`, `recognized`, `excludedAbove`, `renewalPending` ([Accreditation State](#accreditation-state)), `participation` (the [ParticipationSummary](#participationsummary) in camelCase, or `null`) and the [DeletedMarker](#deletedmarker) fields in camelCase |
| `issuerAuthorizations` | Per requested schema: `schemaId`, `ecosystemId`, `credentialAnchoring`, `authorized`, `issuerAccreditationId`, `gfAcceptance`, `exclusions`, `boundaries`, `failure` ([IDX-VT-EVAL-5]). This is the [TR-5] test for credentials already issued under `NO_DIGEST`. It is not the reception test of [CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), which also refuses a slash debt and an `EcosystemBar`: see Reception checks below |
| `ecosystems` | `id`, `vsId`, `corporationId` (the controller, owner of `vsId`), `match`, `transitionUntil` (from `ecosystem_vs_history`), `archived`, `activeVersion`, optional `governanceFramework`, optional `credentialSchemas[]` (`id`, `archived`, `ecsKind`, `credentialFormat`, `credentialAnchoring`, the three onboarding modes) |
| `presentations` | `presentedBy`, `serviceId`, `endpoint`, `fetched`, `signatureValid`, `credentialIds`, `error` |
| `services` | Service entries of d's DID Document other than `LinkedVerifiablePresentation`, verbatim |

The [`trust_data`](#vt-summary-envelope) envelope of the IDX methods is the core subset of this response for the entry's current identifier (`response.schema.json` `$defs/TrustData`): `did`, `vsId`, `corporationId`, `match` (always `CURRENT` there), `transitionUntil`, `trusted`, `evaluatedAtTime`, `evaluatedAtBlock`, `expiresAtTime`, plus `credentials` for `trust_data=full`.

The response carries the matched `ISSUER` entry that other rules take from trust resolution: `vua_issuer_accreditation_id` of an exchange ([VS-CONN-VUA](https://verana-labs.github.io/verifiable-trust-spec/#vs-conn-vua-requirements-for-a-vs-to-accept-a-connection-from-a-vua)) is `issuerAuthorizations[].issuerAccreditationId` for the User Agent schema, and the issuer reference of a presentation ([VT-PRES-VS-4](https://verana-labs.github.io/verifiable-trust-spec/#vt-pres-vs-credential-presentation)) is served by [Get Exchange References](#idx-ex-qry-3-get-exchange-references).

**Reception checks.** Resolve evaluates published Linked VPs only. For a credential received in an exchange ([CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), [CIT-4](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), [PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to)), a client composes these `v5.0` methods: the issuer's or verifier's entry with [List Accreditations](#idx-ac-qry-2-list-accreditations) (`accreditation_state=ACTIVE`); its participation and corporation with [Get Participation Trust Deposit](#idx-td-qry-4-get-participation-trust-deposit) (`barred`, `corporation_barred`, `ecosystem_barred`, `excluded`); governance framework acceptance with [Check Acceptance](#idx-gf-qry-6-check-acceptance) (`may_act`); the earliest anchoring and the digest row it relied on with [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings) (`digest_entry_id`, `digest_entries`); a rotated identifier with [Get Identifier History](#idx-vs-qry-5-get-identifier-history). [TRQP Authorize](#idx-trqp-qry-1-trqp-authorize) (tier `later`) answers [CIT-3] in one call.

Errors:

| HTTP | When |
| --- | --- |
| 400 | The body does not conform to the request schema, or `did` does not start with `did:` |
| 404 | No entry held d at or before H (no `vid_history` row) |

Other errors of `At-Block-Height` follow [Conventions](#at-block-height-header).

Example: Zenith Repairs (corporation `"4"`, entry `"7"`) rotated its identifier at block 10001; its Linked VPs still carry the credentials issued to the former DID. Resolved by its current DID at block 12001:

```http
POST /v5/verifiable-trust/resolve
At-Block-Height: 12001
Content-Type: application/json
```

```json
{
  "did": "did:web:zenith.demos.testnet.verana.network",
  "corporation": true,
  "accreditations": {
    "states": ["ACTIVE", "REVOKED"]
  },
  "issuerAuthorizations": {
    "schemaIds": ["4"]
  },
  "presentations": true
}
```

The three credentials match entry `"7"` through the former DID: each was anchored between `acquiredAt` and `replacedAt` of that string, and T is before its `transition_until`. The Service credential is self-issued (issuer and subject match entry `"7"`), so the Organization credential issued by Helvetia Trust completes [VS-REQ-3]. The Authorized Repairer credential has a `HOLDER` entry (`"7"`) validated by the anchoring `ISSUER` entry (`"4"`). The window of the former DID is the earliest boundary; the resolutions of Helvetia Trust and Vesta Iberia have no boundary of their own, so no `ISSUER_EXPIRES` boundary appears. Zenith's authorization to issue ECS Badges (schema `"4"`, `OPEN`, `NO_DIGEST`) rests on no entry and on its acceptance of the EGF of ecosystem `"1"`.

```json
{
  "did": "did:web:zenith.demos.testnet.verana.network",
  "vsId": "7",
  "corporationId": "4",
  "match": "CURRENT",
  "transitionUntil": null,
  "trusted": true,
  "evaluatedAtTime": "2026-12-01T16:40:00Z",
  "evaluatedAtBlock": "12001",
  "expiresAtTime": "2027-03-01T13:53:20Z",
  "changedAtBlock": "10001",
  "didDocumentFetchedAtBlock": "10001",
  "historyComplete": true,
  "identifiers": [
    {
      "vid": "did:web:zenith.demos.testnet.verana.network",
      "vsId": "7",
      "corporationId": "4",
      "currentVid": "did:web:zenith.demos.testnet.verana.network",
      "match": "CURRENT",
      "acquiredAt": "2026-12-01T13:53:20Z",
      "acquiredHeight": "10001",
      "replacedAt": null,
      "replacedHeight": null,
      "transitionUntil": null
    }
  ],
  "verifiableService": {
    "qualified": true,
    "serviceCredentialId": "urn:uuid:c951e288-13c9-4f06-a80d-d1d88b962788",
    "selfIssued": true,
    "anchorDid": "did:web:zenith.demos.testnet.verana.network",
    "anchorVsId": "7",
    "identityCredentialId": "urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
    "sameCorporation": null,
    "failure": null
  },
  "credentials": [
    {
      "id": "urn:uuid:c951e288-13c9-4f06-a80d-d1d88b962788",
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "linkedVp": {
        "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-service-vtc-vp",
        "endpoint": "https://zenith.demos.testnet.verana.network/vt/service-vtc-vp.json"
      },
      "format": "CREDENTIAL_FORMAT_W3C_JSONLD",
      "schemaId": "1",
      "ecosystemId": "1",
      "ecsKind": "SERVICE",
      "credentialAnchoring": "CREDENTIAL_ANCHORING_DIGEST",
      "issuer": {
        "did": "did:web:zenith-repairs.demos.testnet.verana.network",
        "vsId": "7",
        "corporationId": "4",
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z",
        "resolvesAsVs": true
      },
      "subject": {
        "did": "did:web:zenith-repairs.demos.testnet.verana.network",
        "vsId": "7",
        "corporationId": "4",
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "digest": "IoQHje7AfvgO7yQcLx+SO8a9r3YwxZmEJbZdHTWfUcsFy0fpMQPJLQUjx0Jm6Li9",
      "issuedAtTime": "2026-12-01T06:40:10Z",
      "anchoring": {
        "txHash": "60CF114DBDFC000BA888FA948849E452637B5B628B2F9A394FC90F5C241161AE",
        "height": "4803",
        "time": "2026-12-01T06:40:10Z",
        "msgIndex": 0,
        "exchangeId": "c951e288-13c9-4f06-a80d-d1d88b962788",
        "vsId": "7",
        "schemaId": "1",
        "issuerAccreditationId": null,
        "issuerVsId": "7",
        "credentialValidUntil": null,
        "duplicates": 0,
        "validUntilMismatch": null
      },
      "issuerAccreditationId": null,
      "holderAccreditationId": null,
      "digestEntry": null,
      "gfAcceptance": null,
      "status": null,
      "exclusions": [],
      "validFrom": null,
      "validUntil": null,
      "trusted": true,
      "failure": null,
      "reliedOn": true,
      "disregarded": false,
      "boundaries": [
        {
          "at": "2027-03-01T13:53:20Z",
          "kind": "TRANSITION_UNTIL",
          "ref": "did:web:zenith-repairs.demos.testnet.verana.network"
        }
      ]
    },
    {
      "id": "urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "linkedVp": {
        "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-org-vtc-vp",
        "endpoint": "https://zenith.demos.testnet.verana.network/vt/org-vtc-vp.json"
      },
      "format": "CREDENTIAL_FORMAT_W3C_JSONLD",
      "schemaId": "2",
      "ecosystemId": "1",
      "ecsKind": "ORGANIZATION",
      "credentialAnchoring": "CREDENTIAL_ANCHORING_REVOCABLE_DIGEST",
      "issuer": {
        "did": "did:web:helvetia-trust.demos.testnet.verana.network",
        "vsId": "6",
        "corporationId": "3",
        "match": "CURRENT",
        "transitionUntil": null,
        "resolvesAsVs": true
      },
      "subject": {
        "did": "did:web:zenith-repairs.demos.testnet.verana.network",
        "vsId": "7",
        "corporationId": "4",
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
      "issuedAtTime": "2026-12-01T06:45:00Z",
      "anchoring": {
        "txHash": "09FFED6CA87BFD4DD2434D1883FEE998BBD03BE16DD36CC64B641B8EA792A47D",
        "height": "4861",
        "time": "2026-12-01T06:45:00Z",
        "msgIndex": 0,
        "exchangeId": "5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
        "vsId": "6",
        "schemaId": "2",
        "issuerAccreditationId": "6",
        "issuerVsId": null,
        "credentialValidUntil": "2027-12-01T06:45:00Z",
        "duplicates": 0,
        "validUntilMismatch": false
      },
      "issuerAccreditationId": "6",
      "holderAccreditationId": null,
      "digestEntry": {
        "id": "1",
        "digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
        "vsId": "6",
        "schemaId": "2",
        "created": "2026-12-01T06:45:00Z",
        "revoked": null,
        "expires": "2027-12-01T06:45:00Z",
        "deleted": false,
        "deletedAt": null,
        "endReason": null
      },
      "gfAcceptance": null,
      "status": null,
      "exclusions": [],
      "validFrom": null,
      "validUntil": "2027-12-01T06:45:00Z",
      "trusted": true,
      "failure": null,
      "reliedOn": true,
      "disregarded": false,
      "boundaries": [
        {
          "at": "2027-03-01T13:53:20Z",
          "kind": "TRANSITION_UNTIL",
          "ref": "did:web:zenith-repairs.demos.testnet.verana.network"
        },
        {
          "at": "2027-12-01T06:45:00Z",
          "kind": "CREDENTIAL_VALID_UNTIL",
          "ref": "urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb"
        },
        {
          "at": "2027-12-01T06:45:00Z",
          "kind": "DIGEST_EXPIRES",
          "ref": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s"
        }
      ]
    },
    {
      "id": "urn:uuid:6fc654ec-9395-4ba0-91a1-774beeb28da8",
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "linkedVp": {
        "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-repairer-vtc-vp",
        "endpoint": "https://zenith.demos.testnet.verana.network/vt/repairer-vtc-vp.json"
      },
      "format": "CREDENTIAL_FORMAT_W3C_JSONLD",
      "schemaId": "3",
      "ecosystemId": "2",
      "ecsKind": null,
      "credentialAnchoring": "CREDENTIAL_ANCHORING_DIGEST",
      "issuer": {
        "did": "did:web:vesta-iberia.demos.testnet.verana.network",
        "vsId": "5",
        "corporationId": "2",
        "match": "CURRENT",
        "transitionUntil": null,
        "resolvesAsVs": true
      },
      "subject": {
        "did": "did:web:zenith-repairs.demos.testnet.verana.network",
        "vsId": "7",
        "corporationId": "4",
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "digest": "aUWyzpJri8ZzxIE/0sG8Zuhq+04MWPXWo6zzyVlb9erTmXTYmZpUleb+ZYTRQ4ze",
      "issuedAtTime": "2026-12-01T07:10:00Z",
      "anchoring": {
        "txHash": "0653FD935E21859E9C9C491482F830C5BD504FF8B70807DA2D1F01CA9042DD68",
        "height": "5161",
        "time": "2026-12-01T07:10:00Z",
        "msgIndex": 0,
        "exchangeId": "6fc654ec-9395-4ba0-91a1-774beeb28da8",
        "vsId": "5",
        "schemaId": "3",
        "issuerAccreditationId": "4",
        "issuerVsId": null,
        "credentialValidUntil": null,
        "duplicates": 0,
        "validUntilMismatch": null
      },
      "issuerAccreditationId": "4",
      "holderAccreditationId": "7",
      "digestEntry": null,
      "gfAcceptance": null,
      "status": null,
      "exclusions": [],
      "validFrom": null,
      "validUntil": null,
      "trusted": true,
      "failure": null,
      "reliedOn": false,
      "disregarded": false,
      "boundaries": [
        {
          "at": "2027-03-01T13:53:20Z",
          "kind": "TRANSITION_UNTIL",
          "ref": "did:web:zenith-repairs.demos.testnet.verana.network"
        },
        {
          "at": "2027-05-30T07:00:00Z",
          "kind": "HOLDER_EFFECTIVE_UNTIL",
          "ref": "7"
        }
      ]
    }
  ],
  "ecsWhitelist": ["did:web:ecs.demos.testnet.verana.network"],
  "corporation": {
    "id": "4",
    "policyAddress": "verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l",
    "vsId": "7",
    "vid": "did:web:zenith.demos.testnet.verana.network",
    "created": "2026-12-01T06:40:00Z",
    "language": "en",
    "activeVersion": 1,
    "acceptedNgfVersion": 1,
    "sponsorCorporationId": "0",
    "trustDeposit": null
  },
  "accreditations": [
    {
      "id": "7",
      "schemaId": "3",
      "ecosystemId": "2",
      "role": "HOLDER",
      "vsId": "7",
      "validatorAccreditationId": "4",
      "onboardingState": "VALIDATED",
      "effectiveFrom": "2026-12-01T07:00:00Z",
      "effectiveUntil": "2027-05-30T07:00:00Z",
      "accreditationState": "ACTIVE",
      "active": true,
      "recognized": true,
      "excludedAbove": false,
      "renewalPending": false,
      "participation": {
        "vsId": "7",
        "schemaId": "3",
        "role": "HOLDER",
        "corporationId": "4",
        "ecosystemId": "2",
        "tu": "0.000000000000000000",
        "fiatCost": "0.000000000000000000",
        "fiatValue": "0.000000000000000000",
        "unrepaidSlash": "0.000000000000000000",
        "unrepaidFiat": "0.000000000000000000",
        "slashCount": 0,
        "excluded": false,
        "barred": false,
        "accreditationIds": ["7"],
        "deleted": false,
        "deletedAt": null,
        "deletedHeight": null,
        "sweptHeight": null,
        "endReason": null
      },
      "deleted": false,
      "deletedAt": null,
      "deletedHeight": null,
      "sweptHeight": null,
      "endReason": null
    },
    {
      "id": "8",
      "schemaId": "3",
      "ecosystemId": "2",
      "role": "VERIFIER",
      "vsId": "7",
      "validatorAccreditationId": "2",
      "onboardingState": "VALIDATED",
      "effectiveFrom": "2026-12-01T08:20:00Z",
      "effectiveUntil": null,
      "accreditationState": "REVOKED",
      "active": false,
      "recognized": false,
      "excludedAbove": false,
      "renewalPending": false,
      "participation": {
        "vsId": "7",
        "schemaId": "3",
        "role": "VERIFIER",
        "corporationId": "4",
        "ecosystemId": "2",
        "tu": "0.000000000000000000",
        "fiatCost": "0.000000000000000000",
        "fiatValue": "0.000000000000000000",
        "unrepaidSlash": "0.000000000000000000",
        "unrepaidFiat": "0.000000000000000000",
        "slashCount": 0,
        "excluded": false,
        "barred": false,
        "accreditationIds": [],
        "deleted": true,
        "deletedAt": "2026-12-01T08:30:00Z",
        "deletedHeight": "6121",
        "sweptHeight": null,
        "endReason": "EMPTIED"
      },
      "deleted": true,
      "deletedAt": "2026-12-01T08:30:00Z",
      "deletedHeight": "6121",
      "sweptHeight": null,
      "endReason": "REVOKED"
    }
  ],
  "issuerAuthorizations": [
    {
      "schemaId": "4",
      "ecosystemId": "1",
      "credentialAnchoring": "CREDENTIAL_ANCHORING_NO_DIGEST",
      "authorized": true,
      "issuerAccreditationId": null,
      "gfAcceptance": {
        "at": "2026-12-01T16:40:00Z",
        "ecosystemId": "1",
        "corporationId": "4",
        "versionInForce": 1,
        "acceptedVersion": 1,
        "accepted": true,
        "inGrace": false,
        "acceptanceDeadline": null,
        "isController": false
      },
      "exclusions": [],
      "boundaries": [],
      "failure": null
    }
  ],
  "presentations": [
    {
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-service-vtc-vp",
      "endpoint": "https://zenith.demos.testnet.verana.network/vt/service-vtc-vp.json",
      "fetched": true,
      "signatureValid": true,
      "credentialIds": ["urn:uuid:c951e288-13c9-4f06-a80d-d1d88b962788"],
      "error": null
    },
    {
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-org-vtc-vp",
      "endpoint": "https://zenith.demos.testnet.verana.network/vt/org-vtc-vp.json",
      "fetched": true,
      "signatureValid": true,
      "credentialIds": ["urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb"],
      "error": null
    },
    {
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-repairer-vtc-vp",
      "endpoint": "https://zenith.demos.testnet.verana.network/vt/repairer-vtc-vp.json",
      "fetched": true,
      "signatureValid": true,
      "credentialIds": ["urn:uuid:6fc654ec-9395-4ba0-91a1-774beeb28da8"],
      "error": null
    }
  ]
}
```

`corporation.trustDeposit` is `null`: corporation `"4"` has no `TrustDeposit` entry. Entry `"8"` is returned as a tombstone because `REVOKED` is listed; its participation was emptied in the same batch.

#### Resolver Change Stream

The change stream lets a client keep a mirror of resolver results without resolving every DID at every block. Live updates come from [Subscribe Changes](#idx-vt-sub-1-subscribe-changes), catch-up after a disconnection from [List Changes](#idx-vt-qry-2-list-changes), and the initial set of DIDs from [List Indexed DIDs](#idx-vt-qry-3-list-indexed-dids).

The unit of notification is (DID, block): after processing a block, including its time triggers ([IDX-VT-EVAL-11]), the indexer emits at most one change envelope per DID, restricted to the subscribed channels. A rotation produces envelopes for both the former and the new identifier.

| Channel | A notification is sent when … |
| --- | --- |
| `trust` | A re-evaluation changes `trusted`, `expiresAtTime`, `vsId`, `corporationId`, `match` or `transitionUntil`. The new values are delivered inline (`evaluatedAtTime` and `evaluatedAtBlock` are those of the envelope's block). The passing of `expiresAtTime` is itself a time trigger: the re-evaluation at that block delivers the new values |
| `identifiers` | The DID gains or loses a match: registration, rotation, re-registration of the string by another entry, end of a transition window |
| `credentials` | A credential result is added or removed, or its `trusted`, `failure`, `anchoring`, `issuerAccreditationId`, `holderAccreditationId`, `digestEntry`, `exclusions` or `boundaries` changes |
| `corporation` | The owner corporation changes its `vs_id`, sponsor, governance framework version or documents, or network framework acceptance; or is slashed, repaid, excluded or lifted. Sub-flag `includeDepositChanges` adds plain `tu` and `fiat_cost` changes (mints) |
| `accreditations` | An entry of the DID's entry is created or deleted, or changes window, `onboarding_state`, `accreditation_state` or a flag; or its participation is slashed, repaid, excluded, lifted or emptied. Sub-flag `includeDepositChanges` adds plain participation `tu` and `fiat_cost` changes |
| `ecosystems` | An ecosystem the DID identifies is created, moved, archived or restored, activates a governance framework version, adds a document, or gains or changes a schema |
| `presentations` | At a fetch, a `LinkedVerifiablePresentation` entry is added or removed, or its credential set changes |
| `services` | At a fetch, another service entry of the DID Document changes |

Channels other than `trust` carry a change signal only. A client reads the new state with [Resolve](#idx-vt-qry-1-resolve) and `At-Block-Height` set to the envelope's block. Each envelope carries `triggers`, what caused the re-evaluation: `EVENT` (`event` = (`module`, `type`) as emitted, `txHash`), `TIME` (`boundary`), `FETCH` (`did` whose material was fetched) or `CASCADE` (`did` whose change reached this one).

Note: this settles the notifications [CIT-5](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to) and [VS-REQ-7](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps) rely on: they are the indexer's WebSocket subscriptions, [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events) for entities and exchange records, and Subscribe Changes for resolver results.

#### [IDX-VT-SUB-1] Subscribe Changes

Push of resolver change envelopes for a set of DIDs, one block message per processed block.

Tier: later

The client opens a WebSocket to `/v5/verifiable-trust/subscribe`. Messages follow [`subscribe.schema.json`](./schemas/v5/vt/subscribe.schema.json) (client to server) and [`changes.schema.json`](./schemas/v5/vt/changes.schema.json) (server to client). Heights are decimal strings.

##### Connect and ready

After the upgrade, before any `subscribe` is processed, the server sends `ready`:

```json
{
  "type": "ready",
  "block": "10001",
  "blockTime": "2026-12-01T13:53:15Z",
  "blockIntervalMs": 5000
}
```

- `block`: the next block the indexer will process (last processed + 1).
- `blockTime`: time of `block` − 1.
- `blockIntervalMs`: expected block interval. Twice this value is the liveness timeout, both for the `subscribed` acknowledgement and for the heartbeat.

##### Subscribe control message

The server processes no other control message before a `subscribe`. A later `subscribe` replaces the active subscription. `{ "action": "unsubscribe" }`, or closing the socket, stops it.

```json
{
  "action": "subscribe",
  "dids": [
    "did:web:zenith.demos.testnet.verana.network",
    "did:web:zenith-repairs.demos.testnet.verana.network"
  ],
  "channels": {
    "trust": true,
    "identifiers": true,
    "credentials": true,
    "accreditations": { "includeDepositChanges": false }
  }
}
```

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `action` | `"subscribe"` | yes | |
| `dids` | string[] | no | DIDs to follow (at most 10,000), and every DID that identifies an entry holding an `Accreditation` entry whose validator entry belongs to an entry one of them matches (one hop down the tree) |
| `corporationId` | string | no | Every identifier (current, or former within its window) of every entry the corporation owns, and the one-hop extension for validator entries it owns |
| `channels` | object | yes | Channel name to `true` or an options object; unlisted channels are not delivered |

With both `dids` and `corporationId` the set is their intersection; with neither, every indexed DID. Membership is evaluated at each block.

##### Subscribed acknowledgement

```json
{
  "type": "subscribed",
  "block": "10001",
  "blockTime": "2026-12-01T13:53:15Z"
}
```

- `block`: the first block this subscription delivers. Every block message with a height at or above it is delivered on this connection.
- `blockTime`: time of `block` − 1, the snapshot block of a bootstrap.

An `unsubscribe` is not acknowledged. The server may add message types; a client ignores a `type` it does not recognise.

##### Block message

One per processed block, in increasing order, `changes` empty when nothing subscribed changed. At the rotation of Zenith Repairs (block 10001):

```json
{
  "type": "block",
  "block": "10001",
  "blockTime": "2026-12-01T13:53:20Z",
  "changes": [
    {
      "did": "did:web:zenith-repairs.demos.testnet.verana.network",
      "triggers": [
        {
          "kind": "EVENT",
          "event": { "module": "vs", "type": "rotate_verifiable_identifier" },
          "txHash": "D3A15120C94CBDA2F04D8702DDD7A186C65EFF75B5B5C444A900A1EC85F9587C",
          "boundary": null,
          "did": null
        }
      ],
      "trust": {
        "trusted": true,
        "evaluatedAtTime": "2026-12-01T13:53:20Z",
        "evaluatedAtBlock": "10001",
        "expiresAtTime": "2027-03-01T13:53:20Z",
        "vsId": "7",
        "corporationId": "4",
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "identifiers": true,
      "credentials": true,
      "accreditations": false
    },
    {
      "did": "did:web:zenith.demos.testnet.verana.network",
      "triggers": [
        {
          "kind": "EVENT",
          "event": { "module": "vs", "type": "rotate_verifiable_identifier" },
          "txHash": "D3A15120C94CBDA2F04D8702DDD7A186C65EFF75B5B5C444A900A1EC85F9587C",
          "boundary": null,
          "did": null
        },
        {
          "kind": "FETCH",
          "event": null,
          "txHash": null,
          "boundary": null,
          "did": "did:web:zenith.demos.testnet.verana.network"
        }
      ],
      "trust": {
        "trusted": true,
        "evaluatedAtTime": "2026-12-01T13:53:20Z",
        "evaluatedAtBlock": "10001",
        "expiresAtTime": "2027-03-01T13:53:20Z",
        "vsId": "7",
        "corporationId": "4",
        "match": "CURRENT",
        "transitionUntil": null
      },
      "identifiers": true,
      "credentials": true,
      "accreditations": false
    }
  ]
}
```

- `changes[].trust`: present when `trust` is subscribed; the new trust-core values when they changed, else `false`.
- `changes[].<channel>`: present when subscribed; `true` when it changed at this block.

##### Heartbeat and backpressure

Block messages are sent for every processed block, so block production is the heartbeat. A gap (`block` > previous + 1) or no message within the liveness timeout means the connection is lost: the client reconnects and catches up with [List Changes](#idx-vt-qry-2-list-changes). A client that does not drain its buffer within an indexer-defined window MAY be disconnected with WebSocket close code `1011`.

#### [IDX-VT-QRY-2] List Changes

Catch-up of the change envelopes of the subscribe channel, skipping blocks with no matching change.

Tier: later

`GET /v5/verifiable-trust/changes`

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `fromBlock` | string | yes | First block to scan |
| `dids` | string (comma-separated) | no | As `dids` of [Subscribe Changes](#idx-vt-sub-1-subscribe-changes) |
| `corporationId` | string | no | As `corporationId` of Subscribe Changes; with `dids`, the intersection |
| `channels` | string (comma-separated) | no | Channel names; all when omitted |
| `includeDepositChanges` | boolean | no | Applies to `corporation` and `accreditations`. Default `false` |
| `limit` | number | no | Blocks per page, 1 to 1,000, default 100 |

Response, per `$defs/ListChangesResponse` of [`changes.schema.json`](./schemas/v5/vt/changes.schema.json):

| Field | Type | Description |
| --- | --- | --- |
| `currentBlock` | string | Last processed block when the response was built |
| `fromBlock` | string | Echo of the parameter |
| `blocks` | array | Up to `limit` blocks, increasing, each with `block`, `blockTime` and at least one envelope in `changes` |
| `nextFromBlock` | string \| null | The next block after the last returned one (after `fromBlock` when `blocks` is empty) known to hold a matching change; `null` when the scan reached `currentBlock` |

Errors: 400 when `fromBlock` is missing or not a height, `limit` is out of range, or a channel name is unknown; 400 when `fromBlock` is above `currentBlock` + 1.

Example: the client of the subscribe example comes back after block 12001. The former DID's window closes at `2027-03-01T13:53:20Z`, the time of block 1565201. At that block the former DID matches no entry, and the current DID's credentials, which still name the former DID as subject and issuer, no longer match entry `"7"`.

```http
GET /v5/verifiable-trust/changes?fromBlock=12002&dids=did:web:zenith.demos.testnet.verana.network,did:web:zenith-repairs.demos.testnet.verana.network&channels=trust,identifiers,credentials
```

```json
{
  "currentBlock": "1565300",
  "fromBlock": "12002",
  "blocks": [
    {
      "block": "1565201",
      "blockTime": "2027-03-01T13:53:20Z",
      "changes": [
        {
          "did": "did:web:zenith-repairs.demos.testnet.verana.network",
          "triggers": [
            { "kind": "TIME", "event": null, "txHash": null, "boundary": "TRANSITION_UNTIL", "did": null }
          ],
          "trust": {
            "trusted": false,
            "evaluatedAtTime": "2027-03-01T13:53:20Z",
            "evaluatedAtBlock": "1565201",
            "expiresAtTime": null,
            "vsId": "7",
            "corporationId": "4",
            "match": null,
            "transitionUntil": null
          },
          "identifiers": true,
          "credentials": true
        },
        {
          "did": "did:web:zenith.demos.testnet.verana.network",
          "triggers": [
            { "kind": "TIME", "event": null, "txHash": null, "boundary": "TRANSITION_UNTIL", "did": null }
          ],
          "trust": {
            "trusted": false,
            "evaluatedAtTime": "2027-03-01T13:53:20Z",
            "evaluatedAtBlock": "1565201",
            "expiresAtTime": null,
            "vsId": "7",
            "corporationId": "4",
            "match": "CURRENT",
            "transitionUntil": null
          },
          "identifiers": false,
          "credentials": true
        }
      ]
    }
  ],
  "nextFromBlock": null
}
```

Had Zenith re-issued its credentials under the current DID and sent a TriggerResolver before the window closed, the second envelope would not occur.

Catch-up loop:

```
last_seen = client_last_seen_block
while true:
  r = GET /v5/verifiable-trust/changes?fromBlock=last_seen+1&...
  apply(r.blocks)
  if r.blocks:
    last_seen = r.blocks[-1].block
  if r.nextFromBlock is null:
    break
  last_seen = max(last_seen, r.nextFromBlock - 1)
```

#### [IDX-VT-QRY-3] List Indexed DIDs

The DIDs the resolver can resolve at a block: every current identifier of every entry, and every former identifier within its transition window.

Tier: v5.0

`GET /v5/verifiable-trust/dids`, header [`At-Block-Height`](#at-block-height-header) for the snapshot block.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporationId` | string | no | Only the identifiers of the entries the corporation owns, with the one-hop extension of Subscribe Changes |
| `match` | enum | no | `CURRENT` or `FORMER` |
| `cursor` | string | no | Opaque cursor from `nextCursor` |
| `limit` | number | no | Items per page, 1 to 10,000, default 1,000 |

Response, per `$defs/ListIndexedDidsResponse` of [`response.schema.json`](./schemas/v5/vt/response.schema.json):

| Field | Type | Description |
| --- | --- | --- |
| `atBlock` | string | The snapshot block |
| `dids` | array | One item per (DID, entry) match: `did`, `vsId`, `corporationId`, `match`, `transitionUntil` *(indexer-computed from `vid_history`)*, in a stable order across pages |
| `nextCursor` | string \| null | `null` on the last page |

A string that is the former identifier of one entry and the current identifier of another appears twice. Errors: 400 for an invalid `match`, `limit` or `cursor`.

Example, the identifiers of Zenith Repairs at block 12001:

```http
GET /v5/verifiable-trust/dids?corporationId=4
At-Block-Height: 12001
```

```json
{
  "atBlock": "12001",
  "dids": [
    {
      "did": "did:web:zenith-repairs.demos.testnet.verana.network",
      "vsId": "7",
      "corporationId": "4",
      "match": "FORMER",
      "transitionUntil": "2027-03-01T13:53:20Z"
    },
    {
      "did": "did:web:zenith.demos.testnet.verana.network",
      "vsId": "7",
      "corporationId": "4",
      "match": "CURRENT",
      "transitionUntil": null
    }
  ],
  "nextCursor": null
}
```

#### Bootstrap pattern

A client with an empty mirror:

1. **Connect** to `/v5/verifiable-trust/subscribe` and read `ready`.
2. **Subscribe** with the wanted `dids`, `corporationId` and `channels`. Buffer every block message from connect without applying it (a block can arrive before the acknowledgement), wait for `subscribed`, and take B = `subscribed.block`.
3. **Enumerate** the DIDs at B − 1 with [List Indexed DIDs](#idx-vt-qry-3-list-indexed-dids) and `At-Block-Height: B-1`, following `nextCursor`.
4. **Resolve** each DID with [Resolve](#idx-vt-qry-1-resolve) and `At-Block-Height: B-1`, and store the results as the snapshot at B − 1.
5. **Apply** the buffered block messages from B on, in order, then the live ones.

The snapshot is taken at the past block B − 1 and the WebSocket delivers from B, so no change is lost or counted twice. Until Subscribe Changes is available, a client follows [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events) with its `vids` and re-resolves the DIDs whose entries an event touches, at that event's block. It also re-resolves each DID at its result's `expiresAtTime`, and whenever an event touches the entry of an issuer or anchor in its `credentials` (it subscribes to their `vids` as well).

#### Resume pattern

A client with a mirror, after a disconnection:

1. Record `last_seen_block`, the last block message applied.
2. Reconnect to `/v5/verifiable-trust/subscribe`, subscribe again, and buffer incoming block messages.
3. Run the [List Changes](#idx-vt-qry-2-list-changes) catch-up loop from `fromBlock` = `last_seen_block` + 1 until `nextFromBlock` is `null` or reaches the lowest block in the buffer.
4. Apply the buffered block messages in order, skipping blocks already applied from List Changes.

An indexer started from an exported genesis MUST carry its identifier history, anchorings, tombstones and persisted evaluations across the restart: the exported state holds only current identifiers and live entries, and without them a resumed client would see results that differ from those of an indexer that followed the chain from its first genesis.

[TR-1]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-2]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-3]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-4]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-5]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-6]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-7]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-8]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-9]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-10]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-11]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[TR-12]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[VS-REQ-2]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-3]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-4]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-7]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[WL-VPR]: https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution
[WL-ECS]: https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution
[CIT-3]: https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to
[IDX-VT-EVAL-1]: #evaluation-inputs
[IDX-VT-EVAL-2]: #identifier-matching
[IDX-VT-EVAL-3]: #credential-evaluation
[IDX-VT-EVAL-4]: #credential-evaluation
[IDX-VT-EVAL-5]: #credential-evaluation
[IDX-VT-EVAL-6]: #credential-evaluation
[IDX-VT-EVAL-7]: #credential-evaluation
[IDX-VT-EVAL-8]: #credential-evaluation
[IDX-VT-EVAL-9]: #verifiable-service-qualification
[IDX-VT-EVAL-10]: #time-boundaries
[IDX-VT-EVAL-11]: #re-evaluation
[IDX-VT-EVAL-12]: #re-evaluation

### Trust Registry Query Protocol v2 methods

The Verana indexer implements the [Trust Registry Query Protocol v2](https://trustoverip.github.io/tswg-trust-registry-protocol/approved/) (TRQP v2.0), so that any relying party can ask two registry-agnostic questions about the Verana trust registry:

1. **Authorization**: *"Is this `entity_id` authorized by this `authority_id` for this `action` on this `resource`?"*
2. **Recognition**: *"Does this `authority_id` recognize that other authority `entity_id` to be authoritative for this `action` on this `resource`?"*

`authority_id` and `entity_id` are DIDs. The VPR stores no DID on a corporation or an ecosystem: each of them is identified by a [VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice) entry, whose `vid` is the DID. The indexer matches both identifiers against the identifier history ([Identifier History and Matching](#identifier-history-and-matching)) under a rule of this profile ([TRQP identifier matching](#trqp-identifier-matching)): only the current holder of a DID counts, for `authority_id` and `entity_id` alike.

Both endpoints are query views over indexed VPR state. They are PUBLIC and do not change state.

#### Verana TRQP Profile

The Verana profile of TRQP v2 is identified by the profile version `verana-trqp/spec-v5`. It fixes the action vocabulary, the resource grammar, the identifier rules and the trigger semantics of both endpoints.

| Slot | Value |
| --- | --- |
| Profile version | `verana-trqp/spec-v5` |
| Authorization actions | `issue`, `verify`, `grant_issue`, `grant_verify`, `govern` |
| Recognition actions | Same as authorization; the answer does not depend on the action |
| Resource grammar | VPR schema reference `vpr:verana:<network>:cs:<n>`, `<network>` = the chain id |
| Authorization authority | Current identifier of the `Ecosystem` entry that controls the resource |
| Authorization entity | Current identifier of a `VerifiableService` entry |
| Authorization trigger | The rule of the action and of the schema's onboarding mode ([TRQP authorization rules](#trqp-authorization-rules)) |
| Recognition authority | Current identifier of any `VerifiableService` entry of a corporation |
| Recognition entity | Current identifier of the `Ecosystem` entry that controls the resource |
| Recognition trigger | The authority's corporation controls the ecosystem |
| Context | `time` only; no profile extension |
| Active states | `ACTIVE` ([Accreditation State](#accreditation-state)) |

Request and response payloads use the upstream ToIP TSWG schemas verbatim (URLs per endpoint below). The profile narrows their interpretation: `action` is a closed enum, `resource` follows the VPR schema reference grammar, and `authority_id` / `entity_id` are DIDs matched as above. Responses carry a top-level `verana` object with the VPR state that grounded the answer. It is opaque to other TRQP consumers and conformant, because the upstream response schemas do not set `additionalProperties: false`. Its fields use the value encodings of [Encodings](#encodings).

The machine-readable profile descriptor (action rules, condition definitions, patterns, scope, breadcrumb fields, messages and discovery paths) is published at [`schemas/v5/trqp/profile.json`](./schemas/v5/trqp/profile.json) (`$id`: `https://verana.io/schemas/v5/trqp/profile.json`). The descriptor is the canonical form; this table is its summary, and the two MUST match.

Profile discovery. TRQP v2.0 does not standardise profile discovery, but its governance framework MUST be discoverable through the authority's identifier (TRQP v2.0, Identifiers / `authority_id`, and Conformance). Verana implements this as follows:

- the DID Document of a verifiable service entry that identifies a corporation or an ecosystem MAY carry a `TRQPEndpoint` service whose endpoint is the indexer's `/v5/trqp/v2/` base path;
- the indexer MUST serve the descriptor at `/v5/trqp/v2/profile` ([Get TRQP Profile](#idx-trqp-qry-3-get-trqp-profile)).

##### TRQP identifier matching

This rule is set by this profile, for `authority_id` and `entity_id` alike. A DID d matches a `VerifiableService` entry at the evaluated block when the [DID lookup](#did-lookup) returns that entry with `match` `CURRENT`. A `FORMER` match, even within its transition window, does not match. Comparison is exact and case-sensitive. At any block a DID is the current `vid` of at most one entry ([VID ownership](https://verana-labs.github.io/verifiable-trust-vpr-spec/#vid-ownership)), so a match is unique.

- An **ecosystem** matches d when its `vs_id` at the evaluated block is the entry d matches. A former entry of an ecosystem that moved ([`ecosystem_vs_history`](#identifier-history-and-matching)) does not match.
- A **corporation** matches d when it owns the entry d matches (`VerifiableService.corporation_id`), whatever the entry: its own `Corporation.vs_id` or any other entry it registered.
- The **controller** of an ecosystem is the owner of the ecosystem's `vs_id` entry, as the node computes it. The owner of an entry never changes, and an ecosystem moves only to an entry of the same owner, so the controller of an ecosystem never changes.

One DID can identify a corporation and an ecosystem at once (one service, one identifier, many roles): each endpoint reads it in the role its slot requires.

A relying party that holds a credential issued under a former identifier asks with `context.time` at the credential's issuance time, when that identifier was current.

##### TRQP evaluated time

The evaluated block H is chosen as follows:

- `context.time` T given: H is the last indexed block whose time is at or before T. When T is after the time of the last processed block, H is the last processed block;
- otherwise, the `At-Block-Height` header when given ([`At-Block-Height` header](#at-block-height-header));
- otherwise, the last processed block.

The answer is the indexer's state at H, evaluated at the time of H, as for any method under `At-Block-Height`: accreditation windows, `accreditation_state`, bars and GF acceptance are judged at that time, the time at which the node judges acts. `time_evaluated` is the time of H. `time_requested` echoes `context.time` when it is given and is absent otherwise. A window that opens or closes between the time of H and T is judged at the time of H.

##### TRQP resource

`resource` MUST match `^vpr:verana:[a-z0-9-]+:cs:[0-9]+$`. `<network>` is the chain id of the indexed chain and `<n>` the id of a `CredentialSchema` entry, the reference carried by the `$id` of its JSON Schema ([Get JSON Schema](#idx-cs-qry-3-get-json-schema)). The schema determines the ecosystem: `CredentialSchema.ecosystem_id`.

##### TRQP answers and errors

A well-formed request is always answered with HTTP 200 and a boolean. When the request falls outside the profile (an action outside the enum, a resource outside the grammar or on another network, an unknown schema, an identifier that matches nothing in the slot), the answer is `false` with the `message` of the descriptor's `errors` (the derivations below name them: `resource_not_found` is `errors.resource_not_found_message`). A `false` that follows from the VPR state carries no `message`: the `verana` object shows which condition failed.

HTTP 400 is returned when the body is not a JSON object valid against the upstream request schema, when `context.time` is not an RFC 3339 UTC date-time with the `Z` designator, when `context.time` is before the genesis time, when both `context.time` and the `At-Block-Height` header are given, or when the header is invalid ([`At-Block-Height` header](#at-block-height-header)).

#### [IDX-TRQP-QRY-1] TRQP Authorize

`POST /v5/trqp/v2/authorization`

Answers whether the ecosystem identified by `authority_id` authorizes the verifiable service entry identified by `entity_id` for `action` on the credential schema `resource`. Direction: ecosystem → service. The rules mirror what the VT spec requires of a holder before it accepts a credential ([CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to)) or presents one ([PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to)), per onboarding mode of the schema, and what the node requires of a validator.

Tier: later

##### Authorization request

Body: the upstream authorization request.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `authority_id` | string | yes | DID of the ecosystem that controls the resource |
| `entity_id` | string | yes | DID of the verifiable service entry tested |
| `action` | string | yes | `issue`, `verify`, `grant_issue`, `grant_verify` or `govern` |
| `resource` | string | yes | `vpr:verana:<network>:cs:<n>` |
| `context.time` | date-time | no | Time T of the question ([TRQP evaluated time](#trqp-evaluated-time)) |
| `At-Block-Height` | header | no | Evaluated block, when `context.time` is absent |

Other `context` properties are accepted, as the upstream schema allows, and ignored.

##### Authorization action vocabulary

| `action` | Accreditation role | Onboarding mode read | Meaning |
| --- | --- | --- | --- |
| `issue` | `ISSUER` | `issuer_onboarding_mode` | The service may issue credentials of the schema |
| `verify` | `VERIFIER` | `verifier_onboarding_mode` | The service may request presentations of credentials of the schema |
| `grant_issue` | `ISSUER_GRANTOR` | `issuer_onboarding_mode` | The service may validate issuers of the schema |
| `grant_verify` | `VERIFIER_GRANTOR` | `verifier_onboarding_mode` | The service may validate verifiers of the schema |
| `govern` | none | none | The service's corporation controls the ecosystem of the schema |

##### Authorization derivation

```
For a request (authority_id=A, entity_id=D, action=X, resource=R) at evaluated block H, time t(H):
  cs  = CredentialSchema with the id of R, existing at H        else false, resource_not_found
  e   = Ecosystem[cs.ecosystem_id]
  A matches e at H                                               else false, authority_not_ecosystem
  vs  = the VerifiableService entry that D matches at H          else false, entity_not_service
  co  = vs.corporation_id
  ctl = (co = controller of e)
  authorized = rule(X, mode of cs for X) holds at t(H)
```

##### TRQP authorization rules

Conditions, each evaluated at H and its time, for the participation p = (`vs.id`, `cs.id`, role of X):

| Condition | Holds when |
| --- | --- |
| `entry_active` | Some `Accreditation` entry of p has `accreditation_state` `ACTIVE` ([Accreditation State](#accreditation-state)): window open, neither p nor `co` [barred](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:barred) |
| `no_excluded_validator_above` | That entry has `excluded_above` false ([TR-12](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)) |
| `participation_not_barred` | The `ParticipationTrustDeposit` of p has `unrepaid_slash` = 0 and `excluded` false, or does not exist |
| `corporation_not_barred` | The `TrustDeposit` of `co` has `unrepaid_slash` = 0 and `excluded` false, or does not exist |
| `no_ecosystem_bar_unless_controller` | `ctl`, or no live `EcosystemBar` for (`e.id`, `co`) ([BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)) |
| `gf_accepted_unless_controller` | `ctl`, or [GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance) passes for (`e.id`, `co`): `passes` of [Check Acceptance](#idx-gf-qry-6-check-acceptance) at the time of H (accepted, or inside the grace period) |
| `credential_passes_trust_resolution` | [Resolve](#idx-vt-qry-1-resolve) of D at H returns a `credentials[]` result with `trusted` true, whose `schemaId` is listed in `cs.verifier_credential_schema_ids` at H and whose `subject.did` is D |
| `controls_ecosystem` | `ctl` |

Rules, per action and mode. `authorized` is true when every listed condition holds.

| `action` | Mode | Conditions |
| --- | --- | --- |
| `issue` | `ISSUER_ONBOARDING_MODE_OPEN` | `participation_not_barred`, `corporation_not_barred`, `no_ecosystem_bar_unless_controller`, `gf_accepted_unless_controller` |
| `issue` | `ISSUER_ONBOARDING_MODE_ECOSYSTEM_ONBOARDING_PROCESS`, `ISSUER_ONBOARDING_MODE_GRANTOR_ONBOARDING_PROCESS` | `entry_active`, `no_excluded_validator_above`, `no_ecosystem_bar_unless_controller`, `gf_accepted_unless_controller` |
| `verify` | `VERIFIER_ONBOARDING_MODE_OPEN` | `participation_not_barred`, `corporation_not_barred`, `no_ecosystem_bar_unless_controller` |
| `verify` | `VERIFIER_ONBOARDING_MODE_CREDENTIAL` | `credential_passes_trust_resolution`, `participation_not_barred`, `corporation_not_barred`, `no_ecosystem_bar_unless_controller` |
| `verify` | `VERIFIER_ONBOARDING_MODE_ECOSYSTEM_ONBOARDING_PROCESS`, `VERIFIER_ONBOARDING_MODE_GRANTOR_ONBOARDING_PROCESS` | `entry_active`, `no_excluded_validator_above`, `no_ecosystem_bar_unless_controller`, `gf_accepted_unless_controller` |
| `grant_issue` | any | `entry_active`, `no_excluded_validator_above`, `no_ecosystem_bar_unless_controller`, `gf_accepted_unless_controller` |
| `grant_verify` | any | `entry_active`, `no_excluded_validator_above`, `no_ecosystem_bar_unless_controller`, `gf_accepted_unless_controller` |
| `govern` | any | `controls_ecosystem` |

Under an `OPEN` mode no entry is required; an active entry, when the service holds one, implies `participation_not_barred` and `corporation_not_barred`. Grantor entries exist only under a `GRANTOR_ONBOARDING_PROCESS` mode, so `grant_issue` and `grant_verify` are false under any other mode. Onboarding modes are immutable on chain.

Under `VERIFIER_ONBOARDING_MODE_OPEN` and `VERIFIER_ONBOARDING_MODE_CREDENTIAL`, GF acceptance is not part of `authorized`: [PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to) asks it of a verifier that acts under a `VERIFIER` entry or whose verification requires a `CredentialPresentation`, which the indexer cannot know from the request. `verana.gf_accepted` reports it, and a relying party whose verification requires a presentation applies it.

##### Authorization request schema

Authorization requests use the upstream ToIP TSWG schema [`trqp_authorization_request.schema.json`](https://trustoverip.github.io/tswg-trust-registry-protocol/approved/schema/schema/trqp_authorization_request.schema.json) (`$id`: `trqp-authorization-request`) verbatim. Verana-specific narrowing of `action`, `resource`, `authority_id`, `entity_id`, and `context` is described by the [Verana TRQP profile descriptor](./schemas/v5/trqp/profile.json).

##### Authorization response schema

Authorization responses use the upstream ToIP TSWG schema [`trqp_authorization_response.schema.json`](https://trustoverip.github.io/tswg-trust-registry-protocol/approved/schema/schema/trqp_authorization_response.schema.json) (`$id`: `trqp-authorization-response`) verbatim. The Verana profile additionally permits a top-level `verana` object whose shape is described by the [Verana TRQP profile descriptor](./schemas/v5/trqp/profile.json); the upstream schema does not set `additionalProperties: false`, so this extension is conformant.

##### Authorization response fields

| Field | Type | Meaning |
| --- | --- | --- |
| `authority_id`, `entity_id`, `action`, `resource` | string | Echo of the request |
| `authorized` | boolean | Result of the rule |
| `time_requested` | date-time | `context.time`, when given |
| `time_evaluated` | date-time | Time of the evaluated block H |
| `message` | string | Only for answers outside the profile ([TRQP answers and errors](#trqp-answers-and-errors)) |
| `verana` | object | Breadcrumb, below |

`verana` fields, all *(indexer-computed)* at H. Every field that can be determined is set, also on a `false` answer; a field that cannot (for an answer outside the profile) is `null`. `evaluated_block` is always set.

| Field | Type | Meaning |
| --- | --- | --- |
| `evaluated_block` | string | H |
| `schema_id` | string \| null | `cs.id` |
| `ecosystem_id` | string \| null | `e.id` |
| `vs_id` | string \| null | The entry `entity_id` matches |
| `corporation_id` | string \| null | `co`, owner of `vs_id` |
| `controller` | boolean \| null | `ctl` |
| `onboarding_mode` | enum \| null | The mode read for the action (node enum name); `null` for `govern` |
| `accreditation_id` | string \| null | The entry of p that satisfies `entry_active` and `no_excluded_validator_above`, the lowest id when several do; else the latest entry of p existing at H, live or deleted; else `null`. For `govern`, the same over the `ECOSYSTEM` participation of `vs_id` |
| `accreditation_state` | enum \| null | `accreditation_state` of that entry ([Accreditation State](#accreditation-state)) |
| `effective_from`, `effective_until` | date-time \| null | Window of that entry |
| `excluded_above` | boolean \| null | `excluded_above` of that entry |
| `participation_barred` | boolean \| null | Negation of `participation_not_barred` |
| `corporation_barred` | boolean \| null | Negation of `corporation_not_barred` |
| `barred_in_ecosystem` | boolean \| null | A live `EcosystemBar` exists for (`e.id`, `co`), reported for the controller too |
| `gf_accepted` | boolean \| null | `gf_accepted_unless_controller` |
| `credential_schema_id` | string \| null | Under `VERIFIER_ONBOARDING_MODE_CREDENTIAL`, the schema of the passing credential |
| `tu` | string (decimal) \| null | `tu` of the `ParticipationTrustDeposit` of p ([ParticipationSummary](#participationsummary)); `"0.000000000000000000"` when it does not exist |
| `fiat_value` | string (decimal) \| null | `tu` × the `tu_peg_value` in force at H ([TrustDepositSummary](#trustdepositsummary)) |

##### Authorization errors

HTTP 400 per [TRQP answers and errors](#trqp-answers-and-errors). No 404: an unknown schema or identifier is a `false` answer.

##### Authorization notes

- `govern` does not require a root `ECOSYSTEM` entry: only the controller can create one, and it manages the schema without one.
- An `OPEN` or `CREDENTIAL` verifier that is not a verifiable service entry (a VUA, or a peer with no entry) matches nothing and is answered `false` with `entity_not_service`. PRT-3 authorizes it outside the VPR ([PRB-1](https://verana-labs.github.io/verifiable-trust-spec/#prb-presentation-requested-by)); TRQP answers for registered services only.
- An `EcosystemBar` refuses acts ([BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)): it enters `authorized` through `no_ecosystem_bar_unless_controller`, never through `accreditation_state`.

##### Example authorization request

*"Does the Verana ECS Ecosystem authorize Helvetia Trust to `issue` ECS Organization credentials?"*

```http
POST /v5/trqp/v2/authorization
Content-Type: application/json
```

```json
{
  "authority_id": "did:web:ecs.demos.testnet.verana.network",
  "entity_id":    "did:web:helvetia-trust.demos.testnet.verana.network",
  "action":       "issue",
  "resource":     "vpr:verana:vna-testnet-2:cs:2",
  "context":      { "time": "2026-12-02T12:00:00Z" }
}
```

##### Example authorization response

```json
{
  "authority_id":   "did:web:ecs.demos.testnet.verana.network",
  "entity_id":      "did:web:helvetia-trust.demos.testnet.verana.network",
  "action":         "issue",
  "resource":       "vpr:verana:vna-testnet-2:cs:2",
  "authorized":     true,
  "time_requested": "2026-12-02T12:00:00Z",
  "time_evaluated": "2026-12-02T12:00:00Z",
  "verana": {
    "evaluated_block":      "25921",
    "schema_id":            "2",
    "ecosystem_id":         "1",
    "vs_id":                "6",
    "corporation_id":       "3",
    "controller":           false,
    "onboarding_mode":      "ISSUER_ONBOARDING_MODE_ECOSYSTEM_ONBOARDING_PROCESS",
    "accreditation_id":     "6",
    "accreditation_state":  "ACTIVE",
    "effective_from":       "2026-12-01T05:20:00Z",
    "effective_until":      "2027-12-01T05:20:00Z",
    "excluded_above":       false,
    "participation_barred": false,
    "corporation_barred":   false,
    "barred_in_ecosystem":  false,
    "gf_accepted":          true,
    "credential_schema_id": null,
    "tu":                   "0.050000000000000000",
    "fiat_value":           "4.995000000000000000"
  }
}
```

Without `context.time`, at the last processed block 12001, Vesta Nordics is not yet authorized to `issue` Authorized Repairer credentials: its entry `9` is still `PENDING`.

```json
{
  "authority_id":   "did:web:repair-network.demos.testnet.verana.network",
  "entity_id":      "did:web:vesta-nordics.demos.testnet.verana.network",
  "action":         "issue",
  "resource":       "vpr:verana:vna-testnet-2:cs:3",
  "authorized":     false,
  "time_evaluated": "2026-12-01T16:40:00Z",
  "verana": {
    "evaluated_block":      "12001",
    "schema_id":            "3",
    "ecosystem_id":         "2",
    "vs_id":                "8",
    "corporation_id":       "2",
    "controller":           true,
    "onboarding_mode":      "ISSUER_ONBOARDING_MODE_GRANTOR_ONBOARDING_PROCESS",
    "accreditation_id":     "9",
    "accreditation_state":  "PENDING",
    "effective_from":       null,
    "effective_until":      null,
    "excluded_above":       false,
    "participation_barred": false,
    "corporation_barred":   false,
    "barred_in_ecosystem":  false,
    "gf_accepted":          true,
    "credential_schema_id": null,
    "tu":                   "0.000000000000000000",
    "fiat_value":           "0.000000000000000000"
  }
}
```

#### [IDX-TRQP-QRY-2] TRQP Recognize

`POST /v5/trqp/v2/recognition`

Answers whether the corporation identified by `authority_id` recognizes the ecosystem identified by `entity_id` as authoritative for `action` on the credential schema `resource`. Direction: corporation → ecosystem. A corporation recognizes the ecosystems it controls, for the schemas they govern. Recognition of an ecosystem by another ecosystem, peer recognition between corporations, and per-entry recognition are out of scope of this profile.

Tier: later

##### Recognition request

Body: the upstream recognition request.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `authority_id` | string | yes | DID of any verifiable service entry of the corporation |
| `entity_id` | string | yes | DID of the ecosystem that controls the resource |
| `action` | string | yes | One of the authorization actions |
| `resource` | string | yes | `vpr:verana:<network>:cs:<n>` |
| `context.time` | date-time | no | Time T of the question ([TRQP evaluated time](#trqp-evaluated-time)) |
| `At-Block-Height` | header | no | Evaluated block, when `context.time` is absent |

##### Recognition action vocabulary

Recognition reuses the authorization action enum. The answer does not depend on the action: a corporation that controls an ecosystem holds that ecosystem's governance framework as authoritative for every action within it. `action` is kept on the wire for TRQP conformance; an action outside the enum is answered `false` with `unsupported_action`.

##### Recognition derivation

```
For a request (authority_id=A, entity_id=D, action=X, resource=R) at evaluated block H:
  cs = CredentialSchema with the id of R, existing at H          else false, resource_not_found
  e  = Ecosystem[cs.ecosystem_id]
  D matches e at H                                               else false, out_of_scope_recognition
  x  = the VerifiableService entry that A matches at H           else false, authority_not_service
  recognized = (x.corporation_id = controller of e)
```

`archived` on the ecosystem or the schema does not change the answer: archiving is informational. No accreditation, exchange or ecosystem message refuses an archived entry; the only refusal is an archived schema named in another schema's `verifier_credential_schema_ids` ([Ecosystem](https://verana-labs.github.io/verifiable-trust-vpr-spec/#ecosystem), [CredentialSchema](https://verana-labs.github.io/verifiable-trust-vpr-spec/#credentialschema)). The breadcrumb reports both flags.

##### Recognition request schema

Recognition requests use the upstream ToIP TSWG schema [`trqp_recognition_request.schema.json`](https://trustoverip.github.io/tswg-trust-registry-protocol/approved/schema/schema/trqp_recognition_request.schema.json) (`$id`: `trqp-recognition-request`) verbatim. Verana-specific narrowing is described by the [Verana TRQP profile descriptor](./schemas/v5/trqp/profile.json).

##### Recognition response schema

Recognition responses use the upstream ToIP TSWG schema [`trqp_recognition_response.schema.json`](https://trustoverip.github.io/tswg-trust-registry-protocol/approved/schema/schema/trqp_recognition_response.schema.json) (`$id`: `trqp-recognition-response`) verbatim. The Verana profile additionally permits a top-level `verana` object whose shape is described by the [Verana TRQP profile descriptor](./schemas/v5/trqp/profile.json).

##### Recognition response fields

| Field | Type | Meaning |
| --- | --- | --- |
| `authority_id`, `entity_id`, `action`, `resource` | string | Echo of the request |
| `recognized` | boolean | Result |
| `time_requested` | date-time | `context.time`, when given |
| `time_evaluated` | date-time | Time of the evaluated block H |
| `message` | string | Only for answers outside the profile |
| `verana` | object | Breadcrumb, below |

`verana` fields, all *(indexer-computed)* at H, set whenever they can be determined and `null` otherwise; `evaluated_block` is always set:

| Field | Type | Meaning |
| --- | --- | --- |
| `evaluated_block` | string | H |
| `schema_id` | string \| null | `cs.id` |
| `ecosystem_id` | string \| null | `e.id` |
| `ecosystem_vs_id` | string \| null | `e.vs_id` at H |
| `corporation_id` | string \| null | Controller of `e` |
| `authority_vs_id` | string \| null | The entry `authority_id` matches |
| `ecosystem_active_egf_version` | number \| null | `e.active_version` at H |
| `controlling_since` | date-time \| null | `e.created`: the controller of an ecosystem never changes |
| `identifier_since` | date-time \| null | `from` of the open [`ecosystem_vs_history`](#identifier-history-and-matching) row of `e` at H |
| `ecosystem_archived` | boolean \| null | `e.archived` at H |
| `schema_archived` | boolean \| null | `cs.archived` at H |

##### Recognition errors

HTTP 400 per [TRQP answers and errors](#trqp-answers-and-errors). No 404.

##### Example recognition request

*"Does Vesta Appliances recognize the Vesta Repair Network as authoritative to `issue` Authorized Repairer credentials?"*

```http
POST /v5/trqp/v2/recognition
Content-Type: application/json
```

```json
{
  "authority_id": "did:web:vesta-anchor.demos.testnet.verana.network",
  "entity_id":    "did:web:repair-network.demos.testnet.verana.network",
  "action":       "issue",
  "resource":     "vpr:verana:vna-testnet-2:cs:3",
  "context":      { "time": "2026-12-02T12:00:00Z" }
}
```

##### Example recognition response

```json
{
  "authority_id":   "did:web:vesta-anchor.demos.testnet.verana.network",
  "entity_id":      "did:web:repair-network.demos.testnet.verana.network",
  "action":         "issue",
  "resource":       "vpr:verana:vna-testnet-2:cs:3",
  "recognized":     true,
  "time_requested": "2026-12-02T12:00:00Z",
  "time_evaluated": "2026-12-02T12:00:00Z",
  "verana": {
    "evaluated_block":              "25921",
    "schema_id":                    "3",
    "ecosystem_id":                 "2",
    "ecosystem_vs_id":              "4",
    "corporation_id":               "2",
    "authority_vs_id":              "2",
    "ecosystem_active_egf_version": 1,
    "controlling_since":            "2026-12-01T01:50:00Z",
    "identifier_since":             "2026-12-01T01:50:00Z",
    "ecosystem_archived":           false,
    "schema_archived":              false
  }
}
```

##### Out-of-scope queries

When `entity_id` does not match the ecosystem that controls the resource, the answer is `false` with the out-of-scope message. Here `entity_id` is a service of Vesta Appliances that identifies no ecosystem:

```json
{
  "authority_id":   "did:web:vesta-anchor.demos.testnet.verana.network",
  "entity_id":      "did:web:vesta-iberia.demos.testnet.verana.network",
  "action":         "issue",
  "resource":       "vpr:verana:vna-testnet-2:cs:3",
  "recognized":     false,
  "time_evaluated": "2026-12-01T16:40:00Z",
  "message":        "out of spec-v5 recognition scope (corporation → ecosystem only)",
  "verana": {
    "evaluated_block":              "12001",
    "schema_id":                    "3",
    "ecosystem_id":                 "2",
    "ecosystem_vs_id":              "4",
    "corporation_id":               "2",
    "authority_vs_id":              "2",
    "ecosystem_active_egf_version": 1,
    "controlling_since":            "2026-12-01T01:50:00Z",
    "identifier_since":             "2026-12-01T01:50:00Z",
    "ecosystem_archived":           false,
    "schema_archived":              false
  }
}
```

#### [IDX-TRQP-QRY-3] Get TRQP Profile

`GET /v5/trqp/v2/profile`

Returns the `verana-trqp/spec-v5` profile descriptor, so that a relying party that found the indexer through a `TRQPEndpoint` service can read the profile it implements.

Tier: later

##### Profile request

No parameters. `At-Block-Height` is ignored: the descriptor does not depend on chain state.

##### Profile response

HTTP 200, `Content-Type: application/json`. The body MUST be byte-identical to [`schemas/v5/trqp/profile.json`](./schemas/v5/trqp/profile.json) (`$id`: `https://verana.io/schemas/v5/trqp/profile.json`). Its `endpoints` and `discovery` paths are those of this section, under `/v5/trqp/v2/`.

##### Profile errors

None.
