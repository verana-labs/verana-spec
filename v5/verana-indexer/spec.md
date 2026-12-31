# Indexer v5 Specification

**Latest Draft:** spec v5-draft2

## Abstract

A Verifiable Public Registry (VPR) keeps current state only. It deletes the accreditations, digests and participation deposits that end, lists entities by key only, and records exchanges, epoch closings and identifier rotations as events, not as state. Verifiable Services, Verifiable User Agents and the parties of an ecosystem need more than that: lists by any field, the history of every entry, the identifiers an entry held before, the state of the registry at a past block, and a trust resolution whose issuer authorization can be judged at the time a credential was issued.

The **Verana Indexer** follows the blocks, transactions and events of a Verana VPR from genesis and serves that view through a public REST and WebSocket API: every VPR entity with its derived fields, its deleted entries, its history and its counters; the exchange records, epochs and payouts that exist only as events; a Verifiable Trust resolver; and a TRQP endpoint.

This specification defines that API, the conventions shared by its methods, and the rules by which the indexer builds its state from the chain.

## About this Document

In order to fully understand the concepts developed in this document, you should have some basic knowledge of DID, DIDComm, AnonCreds, verifiable identifiers (VIDs), the Verifiable Trust model, the [ToIP stack](https://www.trustoverip.org/toip-model/), the [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/) and the [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/), in particular [verifiable service entries](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-service-entry), accreditations, participations and trust units. All terms used in this specification are defined in the [Terminology](#terminology) section.

This document is written against:

| Reference | Version |
| --- | --- |
| [verana-node](https://github.com/verana-labs/verana-node) | `v0.11.0-dev.16` (commit `7f38c1e`) |
| [VPR specification v5](https://github.com/verana-labs/verifiable-trust-vpr-spec) | commit `41c92ac` |
| [Verifiable Trust specification v5](https://github.com/verana-labs/verifiable-trust-spec) | commit `ec10289` |

The VPR and Verifiable Trust specifications are the source of truth. Where the VPR leaves a point open, this document follows the node, and a note `Note: VPR open point, verifiable-trust-vpr-spec#N item k.` names it. Where the Verifiable Trust specification leaves a point open, a note `Note: VT open point, verifiable-trust-spec#N.` names it. Where a rule of the Verifiable Trust specification leaves the reading or the means to the resolver, a note `Note: this settles …` names the one this document takes. Where an open pull request of the VPR, of the Verifiable Trust specification or of another specification bears on this document, a note `Note: <repository>#N, open, …` names it and says whether this document follows it. Where the node differs from an explicit VPR rule, a note `Note: node deviation, …` names the rule and the change that closes the difference. That change is either a node change, which this document already follows, or a VPR change that adopts the node rule, in which case this document follows the node until that change is decided. Where the VPR leaves a point open and a node change is underway, this document follows the node in the table above unless a note `Note: node change, …` names that change, in which case it follows the change ahead of the node. Every deviation is closed before this specification is released. The event names, attributes, message names, field names and JSON renderings named in this document are those of the node in the table above, except where a note names a node change, and except absent ids ([Integers](#integers)). The released specification names the node release that implements it.

Note: node deviation, verifiable-trust-vpr-spec#213, verifiable-trust-vpr-spec#216, verifiable-trust-vpr-spec#218 and verifiable-trust-vpr-spec#219: the node at the pinned commit predates the rules that these four added to the VPR or changed, and verana-labs/verana-node#169, open, implements them. This document follows that change, with the events, attributes, messages and parameters it names: the creation fees, a `Corporation` without an identifier, `reserved_vid`, a `vid` that is a DID, `clear_vs_account`, `vs_max_published_credentials` and `vs_max_document_size`, `vs_account_fee_period` as a de parameter, the `update_module_parameters` events of co, de, di and ec, `vpr_id` and the `$id` of a schema, the checks of a `json_schema` at creation, `anchor_rate`, `anchor_epoch` and Rescale Exchange Rate, `rate_scale` in Update Exchange Rate, `max_trust_fees`, the end of a renewal window, the renewed balances of the queries, the refusal of a VPR message carried by an `x/authz` `MsgExec` and of an `x/authz` grant by a corporation ([Signers](https://verana-labs.github.io/verifiable-trust-vpr-spec/#signers)), and the removal of List Credential Schemas.

A v5 network starts from a new genesis. The indexer builds its state from the genesis `app_state` and the blocks that follow; it reads no state from an earlier network.

## Conformance

As well as sections marked as non-normative, all authoring guidelines, diagrams, examples, and notes in this specification are non-normative. Everything else in this specification is normative.

The key words MAY, MUST, MUST NOT, OPTIONAL, RECOMMENDED, REQUIRED, SHOULD, and SHOULD NOT in this document are to be interpreted as described in [BCP 14](https://datatracker.ietf.org/doc/html/bcp14) [RFC2119](https://w3c.github.io/vc-data-model/#bib-rfc2119) [RFC8174](https://w3c.github.io/vc-data-model/#bib-rfc8174) when, and only when, they appear in all capitals, as shown here.

### Encodings

The values the indexer returns follow the JSON rendering of the node's REST API, so that a value read from the indexer and the same value read from the node are byte-identical, except an id that the VPR leaves null ([Integers](#integers)). The rules below apply to every method: the indexer methods, the Verifiable Trust resolver payloads and the TRQP payloads. Only field-name casing differs between them ([Casing](#casing)).

Node events carry some values in other forms (bare seconds, coin strings, bare integers). The indexer MUST convert them to the forms below before it serves them.

#### Datetime

Every datetime MUST be an RFC 3339 string in UTC with the `Z` designator, with the precision the chain stores:

- Values of modules that store whole seconds (ac, co, cs, di, ec, gf, td, vs with its budgets, xr) have whole seconds.
- Values the chain stores with the sub-second part of the block time or of a message keep it, rendered as the node's REST API renders it: 0, 3, 6 or 9 fractional digits, trailing zero groups dropped. These are x/de `expiration` (as signed, or as rolled to block time + `period`) and a sponsorship's `created`; x/feegrant `expiration` and `period_reset`; and the x/group times (`created_at`, `submit_time`, `voting_period_end`, `earliest_execution`). Events carry them truncated to the second, or not at all (x/group), so the indexer takes them from the block header time and the decoded message.
- Block times (the `time` of an item, the evaluated time) are the block header time, with its sub-second part.

Note: node change, x/gf times: the node at the pinned commit stores x/gf times, `ngf_acceptance_deadline` included, with their sub-second part, and accepts an `acceptance_grace` with a fractional second; verana-labs/verana-node#167 stores them in whole seconds and requires a whole number of seconds for `acceptance_grace`, so every acceptance deadline is whole seconds.

Local times, offsets other than `Z` and date-only values MUST NOT appear in a response. A nullable datetime is JSON `null` when absent. Datetimes reach year 9999. The normative regular expression for responses is:

```regex
^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{3}|\.[0-9]{6}|\.[0-9]{9})?Z$
```

Datetime inputs (query parameters, request bodies) MUST use UTC with `Z` and MAY carry fractional seconds. Comparisons use full precision, as the node does (GF-CHECK-1 grace, delegate and sponsorship expiry). The JSON Schemas published alongside this document express the response form as a reusable definition.

#### Duration

Every duration of a VPR module MUST be encoded as the [protobuf JSON mapping of `google.protobuf.Duration`](https://protobuf.dev/programming-guides/json/) with whole seconds, for example `"86400s"`. A duration inside an x/group decision policy, a proxied x/feegrant allowance or a decoded message of another module keeps the node's rendering, which can carry 3, 6 or 9 fractional digits (`"3600.500s"`). Events carry durations as a bare number of seconds (`86400`); the indexer converts them. A duration the ledger stores as a non-nullable zero is `"0s"` (for example `presentation_validity_period` of a schema that declares none, or `min_interval` of an exchange-rate authorization). A nullable duration that is absent is `null`. The normative regular expression for a duration of a VPR module is:

```regex
^[0-9]+s$
```

Note: node change, durations: the node at the pinned commit accepts a fractional second in the x/de periods (`authz_spend_limit_period`, `feegrant_spend_limit_period`, a sponsorship's `period`, and those of genesis), `unbonding_period`, `acceptance_grace`, `gf_acceptance_grace_min`, `epoch_length`, `vs_account_fee_period` and `twap_window`; verana-labs/verana-node#167 requires whole seconds. Note: VPR open point, verifiable-trust-vpr-spec#204 item 12.

Validity periods that the node stores as a number of days (`issuer_accreditation_validity_period` and the other `*_accreditation_validity_period` fields of a schema, the `*_max_days` parameters) are `uint32` numbers, not durations.

A `period` changes what `expiration` means. On a `DelegateAuthorization` or a `Sponsorship` with a `period`, `expiration` is the end of the current cycle or, once it has ended, the response block time + `period`, the end of the cycle that a use in that block would open, as the node returns it ([Chain-Proxied Fields](#chain-proxied-fields)): such an entry is not expired ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 4). On a `FeeGrant`, `expiration` is as granted; with a `period` the cycle end is the allowance's `period_reset`. On a `VerifiableService` entry, `period` is the length of the operation-budget cycle of its VS account, and `budget.expiration` is the end of the current cycle or, once it has ended, the end of the cycle that a use in that block would open, as for these two; neither says whether the VS account can act, which [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) decides.

Note: VPR open point, verifiable-trust-vpr-spec#204 items 7 and 12.

#### Integers

- `uint64` and `int64` values (ids, amounts, heights, fees, `rate`) are decimal strings with no sign and no leading zero, for example `"4861"`.
- `uint32` and `int32` values (`active_version`, `version`, `accepted_ngf_version`, `slash_count`, `rate_scale`, `max_deviation_bps`, validity periods in days) are JSON numbers.
- Counters the indexer computes (accreditation and participation counts, `issued`, `verified`, slash event counts) are JSON numbers.
- An id or version that the VPR leaves null (`validator_accreditation_id` of a root entry, `sponsor_corporation_id` with no sponsor, `ecosystem_id` and `corporation_id` of a version they do not own, `schema_id` of a notarization, `accepted_cgf_version` before acceptance) is `null`. The node stores and renders it as `0`; the indexer converts it. An optional reference that the indexer derives is `null` when absent.

Integer inputs are decimal strings in path and query parameters. In a JSON request body an integer has the type it has in a response, and `limit` is a JSON number.

Note: VPR open point, verifiable-trust-vpr-spec#204 items 10 and 22.

#### Coins

An amount the node stores with its denomination is a [Coin](#coin) object `{ "denom": "uvna", "amount": "5000000" }` with a decimal-string `amount`, and a list of amounts is a JSON array of them. An amount the node stores as a bare integer in a known unit (accreditation fees and escrow, in the pricing unit of the schema) stays a decimal string, as on the node. Amounts are integers in base units. The conversions from event attributes are listed under [Coin](#coin).

#### Decimals

Decimals (`LegacyDec` on the node: trust units, fiat values, `tu_peg_value`, decay rates, discounts, `vua_reward_rate`, `percent`, gas prices) are strings with exactly 18 fractional digits, for example `"0.050000000000000000"`. They are never JSON numbers and never the 18-digit scaled integer form that the node uses in CLI output and amino signing. Fiat values are in minor units of the `main_fiat_currency` (cents for `USD`). Decimal inputs MAY carry 0 to 18 fractional digits; the indexer compares them numerically. The normative regular expression for responses is:

```regex
^[0-9]+\.[0-9]{18}$
```

The decimal `delta_<m>` fields of [Statistics](#statistics-methods) are signed: a negative change carries a leading `-` (`^-?[0-9]+\.[0-9]{18}$`).

x/group values (`weight`, `total_weight`, tally counts, `threshold`, `percentage`) keep the x/group REST rendering (`"1"`, `"0.5"`) and are not subject to this rule.

Note: VPR open point, verifiable-trust-vpr-spec#204 items 20 and 21.

#### Bytes and digests

Byte values (`Digest.digest`, `credential_digest`, `presentation_digest`) are standard base64 with padding, as on the node: a `sha384` digest is 64 characters, a `sha512` digest 88. In a path or a query parameter the value MUST be percent-encoded (`+` as `%2B`, `/` as `%2F`, `=` as `%3D`). Values the node renders as Subresource Integrity strings stay SRI strings (`digest_sri` of a governance framework document, `onboarding_summary_digest`, for example `sha384-…`).

Transaction hashes are upper-case hexadecimal (64 characters). The indexer accepts them in either case.

Accounts are bech32 strings in lower case (`verana1…`, `veranavaloper1…`); an absent account is `""` on on-chain fields, as on the node. Account inputs are compared on their decoded bytes, so any valid bech32 spelling of an account matches it.

Identifiers (`vid`, DIDs) are compared as exact, case-sensitive strings, as the chain compares them ([Identifier History and Matching](#identifier-history-and-matching)).

#### Enums

Enum values are the names the node's REST API returns, verbatim: the bare names of unprefixed enums (`ISSUER`, `ECOSYSTEM`, `PENDING`, `VALIDATED`, `COIN`, `FIAT`) and the full proto names of prefixed ones (`ISSUER_ONBOARDING_MODE_OPEN`, `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, `MSG_TYPE_START_ONBOARDING`). Enum inputs MUST be these names; numeric codes are not accepted (HTTP 400). Enums that the indexer defines (`accreditation_state`, `end_reason`, `origin`, `entity_type`, `creation_path`, `match`, the action and onboarding reason codes) use upper-case names as well. The `trust_data` keywords `summary` and `full`, the `trust_sections` keywords, the values of `expand` and `distinct` and the Verifiable Trust channel names are lower case.

A [`MsgType`](https://verana-labs.github.io/verifiable-trust-vpr-spec/#msgtype) value `X` of the VPR is rendered `MSG_TYPE_` followed by `X` in upper snake case, with the same number: `StartOnboarding` is `MSG_TYPE_START_ONBOARDING`. Inputs take the rendered name.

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
- **anchoring** — A `credential_issuance` exchange record carrying the digest of a credential of a schema whose [`credential_anchoring`](https://verana-labs.github.io/verifiable-trust-spec/#vt-decl-anchor-credential-anchoring) is `CREDENTIAL_ANCHORING_DIGEST` or `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`. The earliest anchoring that trust resolution keeps for a credential, under an entry its issuer DID matches and the credential's schema, dates the credential ([IDX-VT-EVAL-4](#credential-evaluation)); later ones under the same entry and schema are duplicates. See [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings).
- **AnonCreds** — Anonymous Credentials, a privacy-preserving verifiable credential format supporting selective disclosure and unlinkability.
- **archive node** — A node that keeps the state of every past block, so that it can answer a query at any height. See [Chain-Proxied Fields](#chain-proxied-fields).
- **barred** — The state of a participation or a corporation whose trust deposit carries a slash debt or is excluded. See [barred](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:barred).
- **corporation** — An organization acting in the VPR through the `policy_address` of its `x/group` group, owner of verifiable service entries. See [corporation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:corporation).
- **council** — The governance authority of the VPR: a group whose members are corporations, acting through the [council account](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:council-account). See [council](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:council).
- **creation path** — How an `Accreditation` entry was created: by its root creation, by self-creation, or by an onboarding process (`creation_path`, see [Available Actions Semantics](#available-actions-semantics)).
- **decentralized identifier (DID, DIDs)** — A decentralized identifier, as specified in [DID-CORE](https://www.w3.org/TR/did-core/). A DID is a VID; the resolver and TRQP methods take DIDs.
- **delegate** — An account that a corporation authorizes, through a `DelegateAuthorization` entry, to sign delegable messages on its behalf. See [delegate](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:delegate).
- **derived at the response block** — Of a resolver value: computed for each response from the own evaluations, the VTJSC records, the DID Documents of the signers, for their keys, and the version of the [WL-ECS](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution) list in force at the response block, the indexed VPR state at that block and the evaluated time; never part of the own evaluation. See [IDX-VT-EVAL-13](#re-evaluation).
- **DIDComm** — A peer-to-peer messaging protocol built on DIDs, as specified by the [DIDComm Messaging Specification](https://identity.foundation/didcomm-messaging/spec/).
- **digest** — A `Digest` entry: a credential digest anchored by an issuance, or a notarization stored with `MsgStoreDigest`, under a verifiable service entry, with its `revoked` and `expires` times. See [Digest](https://verana-labs.github.io/verifiable-trust-vpr-spec/#digest).
- **ecosystem** — An `Ecosystem` entry, controlled by the corporation that owns its verifiable service entry, that publishes credential schemas and an ecosystem governance framework. See [ecosystem](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:ecosystem).
- **ecosystem bar** — An `EcosystemBar` entry listing the barred participations of a corporation in an ecosystem; it refuses that corporation's acts in the ecosystem and does not change any entry's state. See [EcosystemBar](https://verana-labs.github.io/verifiable-trust-vpr-spec/#ecosystembar).
- **epoch** — The fixed period at whose boundary the trust unit peg value moves, the distribution pool is paid out and the network gas price is converted; epochs are numbered from `0`. See [epoch](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:epoch).
- **evaluated time** — The time at which a derived value is judged: the block time of the response block, unless a method takes an explicit time. See [evaluated time](https://verana-labs.github.io/verifiable-trust-spec/#term:evaluated-time).
- **exchange record** — The record of a credential exchange, a `CredentialIssuance` (`credential_issuance` event) or a `CredentialPresentation` (`credential_presentation` event), emitted by the transaction that records it and not stored by the VPR. The indexer stores it. See [exchange record](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:exchange-record).
- **governance framework (NGF, EGF, CGF)** — The rules binding the parties of the network (NGF), of an ecosystem (EGF) or of a corporation (CGF), anchored as `GovernanceFrameworkVersion` and `GovernanceFrameworkDocument` entries. See [governance framework](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:governance-framework).
- **governance framework acceptance** — The recorded act by which a party accepts a version of a governance framework, required before it acts under it. See [governance framework acceptance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:governance-framework-acceptance).
- **in force** — Of resolver material at a block: a DID Document, a Linked VP or a VTJSC record is in force from the block of its fetch until a later fetch replaces or drops it, an own evaluation from the block where it is written until the next, and a version of the [WL-ECS](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution) list from its first block until the next. See [Fetching](#re-evaluation) and [IDX-VT-FETCH-8](#fetch-limits) for the material, [IDX-VT-EVAL-12](#re-evaluation) for an own evaluation and [IDX-VT-EVAL-1](#evaluation-inputs) for the list.
- **indexer** — A service that follows the transactions and the events of a VPR and serves its current state, its history and its exchange records. This document specifies the Verana Indexer. See [indexer](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:indexer).
- **onboarding process** — The process by which an applicant obtains or renews an `Accreditation` entry from a validator. See [onboarding process](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:onboarding-process).
- **own evaluation** — What the resolver stores for a DID, written at every block where a re-evaluation changes it: its fetched material, the outcome of the proofs it carries and, for a credential whose VTJSC record no `vtjscs` lists, the outcome of checks 3 and 4; nothing else derived from the VPR state. See [IDX-VT-EVAL-12](#re-evaluation).
- **participation** — A verifiable service entry taking part in a credential schema in a role: the triple (`vs_id`, `schema_id`, `role`) that keys its `ParticipationTrustDeposit` and groups its `Accreditation` entries. A participation can exist with no entry (an issuer or verifier of an `OPEN` or `CREDENTIAL` schema). See [participation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:participation).
- **recognized** — Of an `Accreditation` entry, for trust resolution: within its window, and neither its participation nor its corporation excluded; a slash debt does not matter. See [recognized](https://verana-labs.github.io/verifiable-trust-spec/#term:recognized).
- **relied-on credentials** — The Service credential and the Organization or Persona credential that the trust of a DID relies on; under [VS-REQ-4] the second is that of the issuer of the Service credential. See [IDX-VT-EVAL-9](#verifiable-service-qualification).
- **resolved names** — The service name, the controller name and the controller kind of a verifiable service entry, read from the relied-on credentials of its identifier and returned with the `trusted` of that identifier as `resolved_names`. See [Resolved Names](#resolved-names).
- **response block** — The block a response describes: the block of the `At-Block-Height` header, else the last block the indexer has processed. See [`At-Block-Height` header](#at-block-height-header).
- **sponsor, sponsorship** — A corporation that pays the fund movements, and optionally the network fees, of another corporation under a `Sponsorship` entry. See [sponsor](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:sponsor).
- **tombstone** — The last state of an entry that the chain deleted, kept by the indexer with the [DeletedMarker](#deletedmarker) fields set. See [Deleted and Expired Entries](#deleted-and-expired-entries).
- **transition window** — The period during which a former identifier remains acceptable after its rotation, or after an ecosystem moved to another verifiable service entry; it ends at the `transition_until` of the event that replaced it. See [transition window](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:transition-window).
- **trust deposit** — The trust unit balance of a corporation (`TrustDeposit`), and of each of its participations (`ParticipationTrustDeposit`). See [trust deposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:trust-deposit).
- **trust unit (TU), trust unit peg value** — The non-transferable accounting unit a trust deposit holds, minted at the current [trust unit peg value](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:trust-unit-peg-value) (`tu_peg_value`), a fiat index that declines every epoch. See [trust unit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:trust-unit).
- **verifiable identifier (VID, VIDs)** — A digital identifier bound to key material; a DID is a VID. The VPR registers VIDs, in this version DIDs, without resolving them. See [verifiable identifier](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-identifier).
- **Verifiable Public Registry (VPR, VPRs)** — A decentralized registry used to publish and resolve trust-related resources (ecosystems, credential schemas, accreditations, etc.), as specified by the [Verifiable Public Registry specification](https://verana-labs.github.io/verifiable-trust-vpr-spec/).
- **Verifiable Service (VS, Verifiable Services)** — A service that identifies its operator, purpose and governance context through verifiable credentials, as defined in the [Verifiable Trust specification](https://verana-labs.github.io/verifiable-trust-spec/).
- **verifiable service entry** — A `VerifiableService` entry: the registration of a VID in the VPR, owned by one corporation for its whole life, referenced by `vs_id` from every `Corporation`, `Ecosystem` and `Accreditation` entry that binds that identifier. Its `vid` is the current identifier only; the indexer keeps the former ones. See [verifiable service entry](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-service-entry).
- **Verifiable Trust** — The open, decentralized trust layer specified at [verana-labs/verifiable-trust-spec](https://github.com/verana-labs/verifiable-trust-spec).
- **Verifiable User Agent (VUA, VUAs)** — A user agent that accesses verifiable services and enforces the trust rules of the Verifiable Trust specification, such as a wallet. See [verifiable user agent](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:verifiable-user-agent).
- **VS account** — The account a verifiable service signs VPR messages with, recorded as `vs_account` on its verifiable service entry, together with the message types it may sign and its budget. See [VS account](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:vs-account).
- **VTJSC, Verifiable Trust JSON Schema Credential** — A W3C `JsonSchemaCredential` issued by an Ecosystem DID that references a `CredentialSchema` entry in a Verifiable Public Registry, binding that schema to the ecosystem in which it is defined. Specified in [VT-JSON-SCHEMA-CRED-W3C](https://verana-labs.github.io/verifiable-trust-spec/#vt-json-schema-cred-w3c-verifiable-trust-json-schema-credential).
- **VTJSC record** — What the indexer stores for one VTJSC URL, written at each fetch of that VTJSC: whether it resolves, its `vpr:` reference, its `digestSRI`, its issuer, the outcome of its proof with the verification method of each proof, the failure of its last fetch, and, per ecosystem, the block from which `vtjscs` lists it. See [IDX-VT-EVAL-12](#re-evaluation).
- **W3C Verifiable Credentials Data Model (W3C VC Data Model)** — The W3C Recommendation defining a standard data model for verifiable credentials, as specified in [W3C Verifiable Credentials Data Model v2.0](https://www.w3.org/TR/vc-data-model/).

## API

### Compatibility

The API of this specification is a stable interface of the v5 generation: the indexer methods, the Verifiable Trust resolver methods, [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events), [Subscribe Changes](#idx-vt-sub-1-subscribe-changes) and the TRQP methods. Once this specification is final, a later version within the generation only adds: response fields, optional query parameters and `subscribe` fields, enum values, WebSocket message types, `entity_type` values and event types, and members of the TRQP profile descriptor. It removes, renames and retypes nothing, and does not change the meaning of a value. A bug fix that must break this rule ships in a new minor version, as the [README](../../README.md#stable-interfaces) of this repository states. A redesign uses a new path prefix (`/v5r2`).

A client ignores a response field and a WebSocket message type it does not know, and treats an enum value it does not know as unknown, not as an error. An indexer refuses a query parameter or a `subscribe` field it does not know (HTTP 400, or an `error` message), so that a filter is never dropped without notice: a client that uses a parameter added in a later version first reads `spec_version` ([Get Version](#idx-indexer-qry-3-get-version)) and compares it, by Semantic Versioning precedence, with the version that added the parameter.

The JSON Schemas published with this document allow additional properties in what the indexer sends and refuse them in what a client sends. The `enum` lists and message types of the response schemas are those of this version: a client that validates what the indexer sends MUST NOT treat a value or a message `type` it does not know as invalid.

TRQP payloads follow their upstream schemas. [Get TRQP Profile](#idx-trqp-qry-3-get-trqp-profile) serves the descriptor of the version the indexer implements.

### Method List

The table lists every method of this specification. Every method is public: no method requires authentication.

| Module | Method Name | Relative API path | Type | Requirements | Authz |
| --- | --- | --- | --- | --- | --- |
| Verifiable Service | Get Verifiable Service | `/v5/verifiable-service/get/{id}`, `/v5/verifiable-service/get?vid=` | Query | [`IDX-VS-QRY-1`](#idx-vs-qry-1-get-verifiable-service) | PUBLIC |
| Verifiable Service | List Verifiable Services | `/v5/verifiable-service/list` | Query | [`IDX-VS-QRY-2`](#idx-vs-qry-2-list-verifiable-services) | PUBLIC |
| Verifiable Service | Get Verifiable Service History | `/v5/verifiable-service/history/{id}` | Query | [`IDX-VS-QRY-3`](#idx-vs-qry-3-get-verifiable-service-history) | PUBLIC |
| Verifiable Service | Get Verifiable Service Params | `/v5/verifiable-service/params` | Query | [`IDX-VS-QRY-4`](#idx-vs-qry-4-get-verifiable-service-params) | PUBLIC |
| Verifiable Service | Get Identifier History | `/v5/verifiable-service/identifier-history` | Query | [`IDX-VS-QRY-5`](#idx-vs-qry-5-get-identifier-history) | PUBLIC |
| Verifiable Service | Check VS Account Message | `/v5/verifiable-service/check` | Query | [`IDX-VS-QRY-6`](#idx-vs-qry-6-check-vs-account-message) | PUBLIC |
| Corporation | Get Corporation | `/v5/corporation/get/{id}` | Query | [`IDX-CO-QRY-1`](#idx-co-qry-1-get-corporation) | PUBLIC |
| Corporation | List Corporations | `/v5/corporation/list` | Query | [`IDX-CO-QRY-2`](#idx-co-qry-2-list-corporations) | PUBLIC |
| Corporation | Get Corporation History | `/v5/corporation/history/{id}` | Query | [`IDX-CO-QRY-3`](#idx-co-qry-3-get-corporation-history) | PUBLIC |
| Ecosystem | Get Ecosystem | `/v5/ecosystem/get/{id}` | Query | [`IDX-ES-QRY-1`](#idx-es-qry-1-get-ecosystem) | PUBLIC |
| Ecosystem | List Ecosystems | `/v5/ecosystem/list` | Query | [`IDX-ES-QRY-2`](#idx-es-qry-2-list-ecosystems) | PUBLIC |
| Ecosystem | Get Ecosystem History | `/v5/ecosystem/history/{id}` | Query | [`IDX-ES-QRY-3`](#idx-es-qry-3-get-ecosystem-history) | PUBLIC |
| Ecosystem | List Ecosystem Participants | `/v5/ecosystem/participants` | Query | [`IDX-ES-QRY-4`](#idx-es-qry-4-list-ecosystem-participants) | PUBLIC |
| Governance Framework | Get Governance Framework Version | `/v5/governance-framework/get/{id}` | Query | [`IDX-GF-QRY-1`](#idx-gf-qry-1-get-governance-framework-version) | PUBLIC |
| Governance Framework | List Governance Framework Versions | `/v5/governance-framework/list` | Query | [`IDX-GF-QRY-2`](#idx-gf-qry-2-list-governance-framework-versions) | PUBLIC |
| Governance Framework | Get Ecosystem Acceptance | `/v5/governance-framework/acceptance` | Query | [`IDX-GF-QRY-3`](#idx-gf-qry-3-get-ecosystem-acceptance) | PUBLIC |
| Governance Framework | List Acceptances | `/v5/governance-framework/acceptances` | Query | [`IDX-GF-QRY-4`](#idx-gf-qry-4-list-acceptances) | PUBLIC |
| Governance Framework | Get Governance Framework Params | `/v5/governance-framework/params` | Query | [`IDX-GF-QRY-5`](#idx-gf-qry-5-get-governance-framework-params) | PUBLIC |
| Governance Framework | Check Acceptance | `/v5/governance-framework/check-acceptance` | Query | [`IDX-GF-QRY-6`](#idx-gf-qry-6-check-acceptance) | PUBLIC |
| Credential Schema | Get Credential Schema | `/v5/credential-schema/get/{id}` | Query | [`IDX-CS-QRY-1`](#idx-cs-qry-1-get-credential-schema) | PUBLIC |
| Credential Schema | List Credential Schemas | `/v5/credential-schema/list` | Query | [`IDX-CS-QRY-2`](#idx-cs-qry-2-list-credential-schemas) | PUBLIC |
| Credential Schema | Get JSON Schema | `/v5/credential-schema/js/{id}` | Query | [`IDX-CS-QRY-3`](#idx-cs-qry-3-get-json-schema) | PUBLIC |
| Credential Schema | Get Credential Schema Params | `/v5/credential-schema/params` | Query | [`IDX-CS-QRY-4`](#idx-cs-qry-4-get-credential-schema-params) | PUBLIC |
| Credential Schema | Get Credential Schema History | `/v5/credential-schema/history/{id}` | Query | [`IDX-CS-QRY-5`](#idx-cs-qry-5-get-credential-schema-history) | PUBLIC |
| Accreditation | Get Accreditation | `/v5/accreditation/get/{id}` | Query | [`IDX-AC-QRY-1`](#idx-ac-qry-1-get-accreditation) | PUBLIC |
| Accreditation | List Accreditations | `/v5/accreditation/list` | Query | [`IDX-AC-QRY-2`](#idx-ac-qry-2-list-accreditations) | PUBLIC |
| Accreditation | Get Accreditation History | `/v5/accreditation/history/{id}` | Query | [`IDX-AC-QRY-3`](#idx-ac-qry-3-get-accreditation-history) | PUBLIC |
| Accreditation | Find Beneficiaries | `/v5/accreditation/beneficiaries` | Query | [`IDX-AC-QRY-4`](#idx-ac-qry-4-find-beneficiaries) | PUBLIC |
| Accreditation | Pending Flat | `/v5/accreditation/pending/flat` | Query | [`IDX-AC-QRY-5`](#idx-ac-qry-5-pending-flat) | PUBLIC |
| Accreditation | Get Accreditation Params | `/v5/accreditation/params` | Query | [`IDX-AC-QRY-6`](#idx-ac-qry-6-get-accreditation-params) | PUBLIC |
| Trust Deposit | Get Trust Deposit | `/v5/trust-deposit/get/{corporation_id}` | Query | [`IDX-TD-QRY-1`](#idx-td-qry-1-get-trust-deposit) | PUBLIC |
| Trust Deposit | Get Trust Deposit Params | `/v5/trust-deposit/params` | Query | [`IDX-TD-QRY-2`](#idx-td-qry-2-get-trust-deposit-params) | PUBLIC |
| Trust Deposit | Get Trust Deposit History | `/v5/trust-deposit/history/{corporation_id}` | Query | [`IDX-TD-QRY-3`](#idx-td-qry-3-get-trust-deposit-history) | PUBLIC |
| Trust Deposit | Get Participation Trust Deposit | `/v5/trust-deposit/participation` | Query | [`IDX-TD-QRY-4`](#idx-td-qry-4-get-participation-trust-deposit) | PUBLIC |
| Trust Deposit | List Participation Trust Deposits | `/v5/trust-deposit/participations` | Query | [`IDX-TD-QRY-5`](#idx-td-qry-5-list-participation-trust-deposits) | PUBLIC |
| Trust Deposit | Get Participation Trust Deposit History | `/v5/trust-deposit/participation-history` | Query | [`IDX-TD-QRY-6`](#idx-td-qry-6-get-participation-trust-deposit-history) | PUBLIC |
| Trust Deposit | Get Ecosystem Bar | `/v5/trust-deposit/bar` | Query | [`IDX-TD-QRY-7`](#idx-td-qry-7-get-ecosystem-bar) | PUBLIC |
| Trust Deposit | List Ecosystem Bars | `/v5/trust-deposit/bars` | Query | [`IDX-TD-QRY-8`](#idx-td-qry-8-list-ecosystem-bars) | PUBLIC |
| Trust Deposit | Get Network Gas Price | `/v5/trust-deposit/gas-price` | Query | [`IDX-TD-QRY-9`](#idx-td-qry-9-get-network-gas-price) | PUBLIC |
| Trust Deposit | List Epochs | `/v5/trust-deposit/epochs` | Query | [`IDX-TD-QRY-10`](#idx-td-qry-10-list-epochs) | PUBLIC |
| Trust Deposit | Get TU Peg Value | `/v5/trust-deposit/tu-peg-value` | Query | [`IDX-TD-QRY-11`](#idx-td-qry-11-get-tu-peg-value) | PUBLIC |
| Trust Deposit | List Mints | `/v5/trust-deposit/mints` | Query | [`IDX-TD-QRY-12`](#idx-td-qry-12-list-mints) | PUBLIC |
| Trust Deposit | List Sanctions | `/v5/trust-deposit/sanctions` | Query | [`IDX-TD-QRY-13`](#idx-td-qry-13-list-sanctions) | PUBLIC |
| Distribution | Get Distribution Params | `/v5/distribution/params` | Query | [`IDX-DS-QRY-1`](#idx-ds-qry-1-get-distribution-params) | PUBLIC |
| Distribution | List Epoch Payouts | `/v5/distribution/epochs` | Query | [`IDX-DS-QRY-2`](#idx-ds-qry-2-list-epoch-payouts) | PUBLIC |
| Distribution | List Validator Payouts | `/v5/distribution/validator-payouts` | Query | [`IDX-DS-QRY-3`](#idx-ds-qry-3-list-validator-payouts) | PUBLIC |
| Delegation | List Delegate Authorizations | `/v5/delegation/delegate-authorizations` | Query | [`IDX-DE-QRY-1`](#idx-de-qry-1-list-delegate-authorizations) | PUBLIC |
| Delegation | Get Delegate Authorization | `/v5/delegation/delegate-authorization` | Query | [`IDX-DE-QRY-2`](#idx-de-qry-2-get-delegate-authorization) | PUBLIC |
| Delegation | List Fee Grants | `/v5/delegation/fee-grants` | Query | [`IDX-DE-QRY-3`](#idx-de-qry-3-list-fee-grants) | PUBLIC |
| Delegation | Get Sponsorship | `/v5/delegation/sponsorship` | Query | [`IDX-DE-QRY-4`](#idx-de-qry-4-get-sponsorship) | PUBLIC |
| Delegation | List Sponsorships | `/v5/delegation/sponsorships` | Query | [`IDX-DE-QRY-5`](#idx-de-qry-5-list-sponsorships) | PUBLIC |
| Delegation | List Sponsor Failures | `/v5/delegation/sponsor-failures` | Query | [`IDX-DE-QRY-6`](#idx-de-qry-6-list-sponsor-failures) | PUBLIC |
| Delegation | List Fee Payments | `/v5/delegation/fee-payments` | Query | [`IDX-DE-QRY-7`](#idx-de-qry-7-list-fee-payments) | PUBLIC |
| Digest | Get Digest | `/v5/digest/get` | Query | [`IDX-DI-QRY-1`](#idx-di-qry-1-get-digest) | PUBLIC |
| Digest | List Digests | `/v5/digest/list` | Query | [`IDX-DI-QRY-2`](#idx-di-qry-2-list-digests) | PUBLIC |
| Digest | List Digest Anchorings | `/v5/digest/anchorings` | Query | [`IDX-DI-QRY-3`](#idx-di-qry-3-list-digest-anchorings) | PUBLIC |
| Exchange Record | Get Exchange Record | `/v5/exchange-record/get/{exchange_id}` | Query | [`IDX-EX-QRY-1`](#idx-ex-qry-1-get-exchange-record) | PUBLIC |
| Exchange Record | List Exchange Records | `/v5/exchange-record/list` | Query | [`IDX-EX-QRY-2`](#idx-ex-qry-2-list-exchange-records) | PUBLIC |
| Exchange Record | Get Exchange References | `/v5/exchange-record/references` | Query | [`IDX-EX-QRY-3`](#idx-ex-qry-3-get-exchange-references) | PUBLIC |
| Group | Get Corporation Group | `/v5/group/get/{corporation_id}` | Query | [`IDX-GR-QRY-1`](#idx-gr-qry-1-get-corporation-group) | PUBLIC |
| Group | List Corporations By Member | `/v5/group/corporations-by-member` | Query | [`IDX-GR-QRY-2`](#idx-gr-qry-2-list-corporations-by-member) | PUBLIC |
| Group | List Proposals | `/v5/group/proposals` | Query | [`IDX-GR-QRY-3`](#idx-gr-qry-3-list-proposals) | PUBLIC |
| Group | Get Proposal | `/v5/group/proposal/{id}` | Query | [`IDX-GR-QRY-4`](#idx-gr-qry-4-get-proposal) | PUBLIC |
| Group | List Votes | `/v5/group/votes` | Query | [`IDX-GR-QRY-5`](#idx-gr-qry-5-list-votes) | PUBLIC |
| Council | Get Council | `/v5/council/get` | Query | [`IDX-COUNCIL-QRY-1`](#idx-council-qry-1-get-council) | PUBLIC |
| Council | List Validators | `/v5/council/validators` | Query | [`IDX-COUNCIL-QRY-2`](#idx-council-qry-2-list-validators) | PUBLIC |
| Exchange Rate | Get Exchange Rate | `/v5/exchange-rate/get` | Query | [`IDX-XR-QRY-1`](#idx-xr-qry-1-get-exchange-rate) | PUBLIC |
| Exchange Rate | List Exchange Rates | `/v5/exchange-rate/list` | Query | [`IDX-XR-QRY-2`](#idx-xr-qry-2-list-exchange-rates) | PUBLIC |
| Exchange Rate | Get Price | `/v5/exchange-rate/price` | Query | [`IDX-XR-QRY-3`](#idx-xr-qry-3-get-price) | PUBLIC |
| Exchange Rate | List Exchange Rate Authorizations | `/v5/exchange-rate/authorizations` | Query | [`IDX-XR-QRY-4`](#idx-xr-qry-4-list-exchange-rate-authorizations) | PUBLIC |
| Exchange Rate | Get Exchange Rate History | `/v5/exchange-rate/history/{id}` | Query | [`IDX-XR-QRY-5`](#idx-xr-qry-5-get-exchange-rate-history) | PUBLIC |
| Exchange Rate | Get Exchange Rate Params | `/v5/exchange-rate/params` | Query | [`IDX-XR-QRY-6`](#idx-xr-qry-6-get-exchange-rate-params) | PUBLIC |
| Statistics | Get Stats | `/v5/stats/get` | Query | [`IDX-STATS-QRY-1`](#idx-stats-qry-1-get-stats) | PUBLIC |
| Statistics | Get Stats Range | `/v5/stats/stats` | Query | [`IDX-STATS-QRY-2`](#idx-stats-qry-2-get-stats-range) | PUBLIC |
| Statistics | Count Accreditations | `/v5/stats/count-accreditations` | Query | [`IDX-STATS-QRY-3`](#idx-stats-qry-3-count-accreditations) | PUBLIC |
| Statistics | Get Stats Snapshot | `/v5/stats/snapshot` | Query | [`IDX-STATS-QRY-4`](#idx-stats-qry-4-get-stats-snapshot) | PUBLIC |
| Statistics | List Most Active Entities | `/v5/stats/most-active` | Query | [`IDX-STATS-QRY-5`](#idx-stats-qry-5-list-most-active-entities) | PUBLIC |
| Indexer | Get Block Height | `/v5/indexer/block-height` | Query | [`IDX-INDEXER-QRY-1`](#idx-indexer-qry-1-get-block-height) | PUBLIC |
| Indexer | Get Indexer Status | `/v5/indexer/status` | Query | [`IDX-INDEXER-QRY-2`](#idx-indexer-qry-2-get-indexer-status) | PUBLIC |
| Indexer | Get Version | `/v5/indexer/version` | Query | [`IDX-INDEXER-QRY-3`](#idx-indexer-qry-3-get-version) | PUBLIC |
| Indexer | Get Indexer Snapshot | `/v5/indexer/snapshot` | Query | [`IDX-INDEXER-QRY-4`](#idx-indexer-qry-4-get-indexer-snapshot) | PUBLIC |
| Indexer | List Changes | `/v5/indexer/changes` | Query | [`IDX-INDEXER-QRY-5`](#idx-indexer-qry-5-list-changes) | PUBLIC |
| Indexer | List Indexer Events | `/v5/indexer/events` | Query (GET, POST) | [`IDX-INDEXER-QRY-6`](#idx-indexer-qry-6-list-indexer-events) | PUBLIC |
| Indexer | Get Entity History | `/v5/indexer/history` | Query | [`IDX-INDEXER-QRY-7`](#idx-indexer-qry-7-get-entity-history) | PUBLIC |
| Indexer | Get Network Parameters | `/v5/indexer/params` | Query | [`IDX-INDEXER-QRY-8`](#idx-indexer-qry-8-get-network-parameters) | PUBLIC |
| Indexer | Get Transaction | `/v5/indexer/tx/{tx_hash}` | Query | [`IDX-INDEXER-QRY-9`](#idx-indexer-qry-9-get-transaction) | PUBLIC |
| Indexer | Subscribe Indexer Events | `/v5/indexer/subscribe` | Subscription (WebSocket) | [`IDX-INDEXER-SUB-1`](#idx-indexer-sub-1-subscribe-indexer-events) | PUBLIC |
| Verifiable Trust Resolver | Resolve | `/v5/verifiable-trust/resolve` | Query (POST) | [`IDX-VT-QRY-1`](#idx-vt-qry-1-resolve) | PUBLIC |
| Verifiable Trust Resolver | Subscribe Changes | `/v5/verifiable-trust/subscribe` | Subscription (WebSocket) | [`IDX-VT-SUB-1`](#idx-vt-sub-1-subscribe-changes) | PUBLIC |
| Verifiable Trust Resolver | List Changes | `/v5/verifiable-trust/changes` | Query (GET, POST) | [`IDX-VT-QRY-2`](#idx-vt-qry-2-list-changes) | PUBLIC |
| Verifiable Trust Resolver | List Indexed DIDs | `/v5/verifiable-trust/dids` | Query (GET, POST) | [`IDX-VT-QRY-3`](#idx-vt-qry-3-list-indexed-dids) | PUBLIC |
| Verifiable Trust Resolver | List Presented Credentials | `/v5/verifiable-trust/presented-credentials` | Query | [`IDX-VT-QRY-4`](#idx-vt-qry-4-list-presented-credentials) | PUBLIC |
| TRQP | TRQP Authorize | `/v5/trqp/v2/authorization` | Query (POST) | [`IDX-TRQP-QRY-1`](#idx-trqp-qry-1-trqp-authorize) | PUBLIC |
| TRQP | TRQP Recognize | `/v5/trqp/v2/recognition` | Query (POST) | [`IDX-TRQP-QRY-2`](#idx-trqp-qry-2-trqp-recognize) | PUBLIC |
| TRQP | Get TRQP Profile | `/v5/trqp/v2/profile` | Query | [`IDX-TRQP-QRY-3`](#idx-trqp-qry-3-get-trqp-profile) | PUBLIC |

All methods are specified in [Method Specification](#method-specification) below, grouped by module.


### Method Specification

This section specifies the methods that expose the VPR entities (verifiable service entries, corporations, ecosystems, governance framework versions and acceptances, credential schemas, accreditations, trust deposits and participation deposits, ecosystem bars, epochs and distribution payouts, delegate authorizations, fee grants and sponsorships, digests, exchange records, exchange rates), the Cosmos SDK `x/group` state of corporation groups and of the council, the validator set, the statistics and operational state derived from them, the Verifiable Trust resolver and TRQP. They are pure query views; none of them changes chain state.

Each method section gives its purpose, its request parameters, its response fields and its errors. Response fields are the node's field names for on-chain data; fields that the indexer derives are marked *(indexer-computed)* with their derivation. The request and response JSON Schemas of the resolver are published alongside this document under [`schemas/v5/vt/`](./schemas/v5/vt/). TRQP payloads use the upstream ToIP schemas, and the Verana TRQP profile descriptor is published under [`schemas/v5/trqp/`](./schemas/v5/trqp/).

#### Conventions

These conventions apply to every method unless a method states otherwise.

##### `At-Block-Height` header

Every query method accepts an optional `At-Block-Height` HTTP request header (a block height, decimal integer). When it is provided, the method returns the indexer's view **as it was when the specified block finished processing**. When it is omitted, the method returns the view at the last block the indexer has processed. The header MUST be a positive integer not lower than the initial height of the earliest indexed segment and not greater than the indexer's last processed block; otherwise the response is HTTP 400. The state seeded from genesis is part of the view at the initial height. WebSocket subscriptions do not take the header; they have their own catch-up parameters.

The block of the header, or the last processed block, is the **response block**. Every derived value is evaluated at the block time of the response block, the evaluated time T: accreditation windows and [`accreditation_state`](#accreditation-state), `expired` flags, grace periods, [transition windows](#identifier-history-and-matching), the `tu_peg_value` in force and the counters. Methods that take an explicit time (`at`, TRQP `context.time`) state how it combines with the header.

Deleted and due entries follow the response block ([Deleted and Expired Entries](#deleted-and-expired-entries)):

- an entry deleted on chain is returned live at a height before its `deleted_height`, and as a tombstone from that height on;
- an accreditation whose `effective_until` (a digest whose `expires`) is at or before T is ended at that height even when the node's expiry sweep has not removed it yet, as the node itself treats it as absent;
- a pending renewal past its `effective_until` stays live until it is withdrawn or revoked; it can no longer be validated ([MOD-AC-MSG-3-2-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-1-validate-onboarding-basic-checks)).

Fields served from the node ([Chain-Proxied Fields](#chain-proxied-fields)) are read at the response block.

Every JSON response of an indexer method (`IDX-<MOD>-…` other than `IDX-VT-…` and `IDX-TRQP-…`) echoes the response block as `block_height` (decimal string) at the top level of its JSON object: Get, list and history responses alike, so that a client that omitted the header can pin its next calls, and the pages of a list, to the same block. A method that returns a stored document verbatim ([Get JSON Schema](#idx-cs-qry-3-get-json-schema)) has no envelope, and the methods that describe the indexer itself ([Get Block Height](#idx-indexer-qry-1-get-block-height), [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status), [Get Version](#idx-indexer-qry-3-get-version)) ignore the header and report their own heights. The resolver payloads carry the block as `evaluatedAtBlock` ([Resolve](#idx-vt-qry-1-resolve)), `atBlock` ([List Indexed DIDs](#idx-vt-qry-3-list-indexed-dids), [List Presented Credentials](#idx-vt-qry-4-list-presented-credentials)) or `currentBlock` ([List Changes](#idx-vt-qry-2-list-changes)); the TRQP payloads follow their upstream schemas.

##### `trust_data` query parameter

The methods that return objects bound to a verifiable service entry accept an optional `trust_data` query parameter that adds to each such object the resolver's trust evaluation of the entry's current identifier. Values:

- omitted (default): no enrichment; the `trust_data` field is absent.
- `summary`: each object gets a `trust_data` field holding the [VT Summary Envelope](#vt-summary-envelope).
- `full`: as `summary`, plus `credentials`, the per-credential results of [Resolve](#idx-vt-qry-1-resolve).

Any other value is HTTP 400. The methods, the objects that get the field, and the entry evaluated for each:

| Method | Object that gets `trust_data` | Entry evaluated |
| --- | --- | --- |
| [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service), [List Verifiable Services](#idx-vs-qry-2-list-verifiable-services) | `VerifiableService` | Its `id` |
| [Get Corporation](#idx-co-qry-1-get-corporation), [List Corporations](#idx-co-qry-2-list-corporations) | `Corporation` | `vs_id` |
| [Get Ecosystem](#idx-es-qry-1-get-ecosystem), [List Ecosystems](#idx-es-qry-2-list-ecosystems) | `Ecosystem` | `vs_id` |
| [Get Accreditation](#idx-ac-qry-1-get-accreditation), [List Accreditations](#idx-ac-qry-2-list-accreditations) | `Accreditation` | `vs_id` |
| [Pending Flat](#idx-ac-qry-5-pending-flat) | Each pending `Accreditation` | `vs_id` |
| [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries) | Each item of `accreditations` | `vs_id` |
| [List Participation Trust Deposits](#idx-td-qry-5-list-participation-trust-deposits) | Each `ParticipationTrustDeposit` | `vs_id` |
| [List Ecosystem Participants](#idx-es-qry-4-list-ecosystem-participants) | Each row | `Corporation.vs_id` of the row's corporation |
| [List Exchange Records](#idx-ex-qry-2-list-exchange-records) | The `issuer`, `verifier` and `vua_issuer` [VidRef](#vidref)s of each record, when not `null` | The reference's `vs_id` |
| [List Corporations By Member](#idx-gr-qry-2-list-corporations-by-member) | Each `CorporationMembership` | `Corporation.vs_id` of its `corporation_id` |
| [Get Council](#idx-council-qry-1-get-council) | Each item of `member_corporations` | `Corporation.vs_id` of its `corporation_id` |
| [List Validators](#idx-council-qry-2-list-validators) | Each `ValidatorSeat` | `Corporation.vs_id` of `validator.corporation_id`; no `trust_data` when that is `null` |

A corporation that has named no identifier has `vs_id` `null` ([Corporation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation)) and no entry evaluated: its object gets no `trust_data`, the `trusted` filter `true` leaves it out, and its `resolved_names` holds four `null` members.

Deleted objects are evaluated too. The evaluation is the resolver's at the response block, with the entry's `vid` at that block; on a [VidRef](#vidref) of an exchange record it can differ from the reference's `vid`, the identifier at the record's block. The resolution of a service follows the issuers it depends on ([IDX-VT-EVAL-13]), the issuer of its Service credential included ([VS-REQ-4](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps)). For a full trust evaluation, use [Resolve](#idx-vt-qry-1-resolve).

**`trusted` filter.** [List Verifiable Services](#idx-vs-qry-2-list-verifiable-services), [List Corporations](#idx-co-qry-2-list-corporations), [List Ecosystems](#idx-es-qry-2-list-ecosystems) and [List Accreditations](#idx-ac-qry-2-list-accreditations) accept an optional boolean `trusted`. `true` keeps the objects whose entry evaluated (table above) is trusted at the response block: the `trusted` of its identifier, derived at that block as [Resolve](#idx-vt-qry-1-resolve) derives it ([IDX-VT-EVAL-13]) and returned by `trust_data`, is `true`. `false` keeps the others. No row is re-evaluated; an indexer MAY serve the filter from the cache of [IDX-VT-EVAL-13]. The filter does not need `trust_data`; it combines with the other filters with AND, and leaves pagination and `sort` unchanged.

##### `trust_sections` query parameter

Every method that accepts `trust_data`, except [Pending Flat](#idx-ac-qry-5-pending-flat) whose `limit` counts ecosystems, also accepts `trust_sections`: a comma-separated list, lower case, of the sections below, each adding fields to every [VT Summary Envelope](#vt-summary-envelope) of the response. It requires `trust_data` (`summary` or `full`). `trust_sections` without `trust_data`, an empty list, an unknown or a repeated section is HTTP 400.

| Section | Envelope fields added | Content |
| --- | --- | --- |
| `identity` | `identity` | `{ service, controller }`, the [Resolve](#idx-vt-qry-1-resolve) `credentials[]` results that the trust of the identifier relies on ([IDX-VT-EVAL-9]): `service` the relied-on Service credential, `controller` the relied-on Organization or Persona credential, the one of the issuer of the Service credential under [VS-REQ-4]. Each has every default field of a credential result and `claims` (the `credentialSubject`), or is `null` when the trust of the identifier relies on no such credential |
| `reasons` | `reasons` | `{ credentials }`: the results whose `trusted` is not `true` or whose `issuer.match` or `subject.match` is `FORMER`, each with the default fields of a credential result, as in Resolve |
| `services` | `services`, `presentations` | As the Resolve fields of the same names: the service entries of the DID Document other than the `LinkedVerifiablePresentation` entries read, verbatim; one item per `LinkedVerifiablePresentation` service entry read |
| `evidence` | `evidence`, and `evidence` in each credential result | As Resolve with `evidence` `true`: the DID-level `evidence` and the `evidence` of each credential result that the envelope carries |

`trust_service_types` (optional): a comma-separated list of 1 to 16 DID Document service types, compared as exact strings. `services` then keeps only the entries whose `type`, a string or an array of strings, is or contains one of them; `presentations` is not narrowed. Without the `services` section it is HTTP 400.

Each section is read as [Resolve](#idx-vt-qry-1-resolve) reads it for the entry's identifier at the response block: from the evaluations in force at that block ([IDX-VT-EVAL-12]), with the material fetched and in force at that block ([IDX-VT-EVAL-1]), and from what [IDX-VT-EVAL-13] derives at it. A section fetches nothing.

With `trust_sections`, `limit` of a list method keeps the method's own range and default.

##### Resolved Names

The resolved names of a verifiable service entry at a block H *(indexer-computed)* are read from the credentials that the trust of its identifier relies on ([IDX-VT-EVAL-9]), for the identifier that [`trust_data`](#trust_data-query-parameter) evaluates. Their claims come from the own evaluation in force at H of the DID that presents them ([IDX-VT-EVAL-12]):

- `service_name`: `name` of the `credentialSubject` of the relied-on credential whose `ecsKind` is `SERVICE` ([ECS-SERVICE](https://verana-labs.github.io/verifiable-trust-spec/#ecs-service-service-credential-json-schema));
- `controller_name`: `legalName` of the relied-on `ORGANIZATION` credential ([ECS-ORG](https://verana-labs.github.io/verifiable-trust-spec/#ecs-org-organization-credential-json-schema)), or `name` of the relied-on `PERSONA` credential ([ECS-PERSONA](https://verana-labs.github.io/verifiable-trust-spec/#ecs-persona-persona-credential-json-schema));
- `controller_kind`: `ORGANIZATION` or `PERSONA`, the `ecsKind` of that credential.

The three names are returned only when the trust of the identifier relies on both credentials and each of the two passes checks 1 to 5 and 7 to 9 of [Credential evaluation](#credential-evaluation) at T and has valid dates ([IDX-VT-EVAL-3]), with `DIGEST_EXPIRED` counted as passing check 7. Each check is tested whatever check fails first; one that lacks the input of a failed earlier check fails. For each of the two credentials, that is `ownNamed` with the other parts of checks 2 to 5 ([IDX-VT-EVAL-14]). Otherwise all three are `null`, `ANCHORING_UNKNOWN` included. Which credentials are relied on is derived at H, with the count of [IDX-VT-EVAL-9]: it changes, for instance, when the transition window of a former subject DID ends or when a VTJSC record stops resolving.

Checks 6 (other than `CREDENTIAL_DATE_INVALID`), 10 and 11 and an expired digest do not affect the names: an expired credential, an expired digest, an exclusion of the participation or corporation of the issuer or of the `HOLDER` entry, an exclusion above the issuer's entry or above the `HOLDER` entry, and an issuer that does not resolve as a Verifiable Service leave them in place, with `trusted` `false` beside them. A credential that no authorized issuer anchored (`NOT_ANCHORED`, `ISSUER_NOT_AUTHORIZED`), a credential of an ecosystem not in the [WL-ECS] list, a VTJSC that is not the ecosystem's, a revoked digest and a key that its signer removed give `null`: no authorized issuer of a listed ecosystem stands behind the name, or it took its word back. A credential that does not conform to its schema (`CREDENTIAL_NOT_CONFORMANT`) gives `null` too: its claims are not those of the schema. So does a credential with a date that is not valid (`CREDENTIAL_DATE_INVALID`): it is valid at no time ([TR-2]). Time changes the names only through the windows of [TR-10], which decide the matches of checks 1, 2, 4, 7 and 9 and of X under [VS-REQ-4], and through the end of a key ([VT-SIG-11]): a credential fails check 2 or 4 from the end of a key that the check relies on, and it is disregarded once every signed Linked VP that carries it has a proof whose key has ended ([IDX-VT-EVAL-3], [IDX-VT-EVAL-10]). Check 9 fails only in an ecosystem whose essential schema does not use `HOLDER_ONBOARDING_MODE_NO_ONBOARDING_PROCESS`, as [VT-ECS-JSON-SCHEMA-VPR-CONFIG](https://verana-labs.github.io/verifiable-trust-spec/#vt-ecs-json-schema-vpr-config-essential-schema-vpr-configuration) requires; there the end of the window of the `HOLDER` entry also gives `null`. The `failure` reported for each credential is unchanged: it is that of its first failing check ([IDX-VT-EVAL-3]).

`VerifiableService`, `Corporation`, `Ecosystem` and `Accreditation` objects carry them, at the response block, as `resolved_names`: `{ service_name, controller_name, controller_kind, trusted }` for the entry their `trust_data` evaluates (table of [`trust_data` query parameter](#trust_data-query-parameter)), with `trusted` the `trusted` of that entry's identifier at H, or `null` when the names are `null`. The object is always present: when the names are `null`, its four members are `null`. Under [VS-REQ-4], `controller_name` and `controller_kind` come from the identity credential presented by the issuer of the Service credential, read from that issuer's own evaluation in force at H: they change when that issuer replaces its credential. A client MUST NOT show a resolved name without the `trusted` returned beside it, nor show as a name the `claims` of a credential result ([Resolve](#idx-vt-qry-1-resolve), [List Presented Credentials](#idx-vt-qry-4-list-presented-credentials), the `identity` section of [`trust_sections`](#trust_sections-query-parameter)).

**`q` search parameter.** [List Verifiable Services](#idx-vs-qry-2-list-verifiable-services), [List Corporations](#idx-co-qry-2-list-corporations), [List Ecosystems](#idx-es-qry-2-list-ecosystems) and [List Accreditations](#idx-ac-qry-2-list-accreditations) accept `q`, a search string of 2 to 64 characters (Unicode code points; otherwise HTTP 400). An object matches when, for its entry evaluated (table of [`trust_data` query parameter](#trust_data-query-parameter)) at the response block:

- every word of `q` is a prefix of a word of `service_name` or of `controller_name`, after `q` and both names are normalised: Unicode NFKD, combining marks removed, case folded. A word is a maximal run of letters and digits; or
- `q`, as given, is a substring of the entry's current `vid`, case-sensitive.

The normalisation is for search only ([Identifier History and Matching](#identifier-history-and-matching)). `q` reads the resolved names at the response block, so the same rule applies. Under [VS-REQ-4] it follows the identity credential of the issuer of the Service credential ([Resolved Names](#resolved-names)). `q` combines with the other filters with AND, and leaves `sort` and pagination unchanged, with no relevance ranking. On [List Accreditations](#idx-ac-qry-2-list-accreditations), `schema_id` with `q` searches the tree of one schema.

##### Deleted Entries

The chain deletes entries that end; the indexer keeps their last state as tombstones. A Get on a deleted entry returns HTTP 200 with the [DeletedMarker](#deletedmarker) fields set, and list methods exclude deleted entries unless `include_deleted=true`. The rules, the `end_reason` of each entity, the treatment of due entries and the inference of emptied participation deposits are defined in [Deleted and Expired Entries](#deleted-and-expired-entries).

##### Pagination

Every list and history method paginates **in `id` order**. The cursor is a half-open range on the `id` of the returned items, and the default sort is `-id` (see [`sort` query parameter](#sort-query-parameter)). The `id` is unique and increasing by construction, so pagination is stable across writes in the same block.

Universal parameters:

- `limit` (integer, 1 to 1024, default 64, unless the method states its own range in its request table; [`trust_sections`](#trust_sections-query-parameter) does not change it): the maximum number of items returned. A value outside the method's range is HTTP 400.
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
| `VerifiableService` | `issued`; `verified` |

`tu` is a decimal string; every other counter is a JSON number.

##### Available Actions Semantics

The indexer derives, for every `Accreditation` entry E it returns (deleted entries as in [Actions on deleted entries](#actions-on-deleted-entries)), the messages that each corporation related to E may execute on it next, at the evaluated time T, and, for `for_corporation_id`, the same for participation deposits ([Participation actions](#participation-actions)). They are display hints for user interfaces: the node remains the authority on what it accepts, and the indexer mirrors its checks.

The related corporations:

- O, the **owner**: the corporation of E (`corporation_id` of the `VerifiableService` entry `E.vs_id`);
- V, the **validator**: the corporation of the validator entry W (`E.validator_accreditation_id`, when not `null` and W is live);
- C, the **controller**: the corporation controlling the ecosystem of E's schema (owner of `Ecosystem.vs_id`);
- an **ancestor**: a corporation owning an active entry above E ([Ancestor actions](#ancestor-actions)).

Response fields, each *(indexer-computed)*:

| Field | Type | Description |
| --- | --- | --- |
| `creation_path` | enum | `ROOT`, `SELF_CREATED` or `ONBOARDING` |
| `corporation_available_actions` | enum[] | Messages O may execute on E |
| `validator_available_actions` | enum[] | Messages V may execute on E; `[]` when E has no live validator entry |
| `controller_available_actions` | enum[] | Messages C may execute on E or on its participation |
| `available_actions` | enum[] | With `for_corporation_id` only: messages that corporation may execute on E, over every relation it holds |
| `unavailable_actions` | object[] | With `for_corporation_id` only: `{ msg_type, reasons }` for each message of a relation it holds that it may not execute now ([Unavailable action reasons](#unavailable-action-reasons)) |

The actions are [`MsgType`](https://verana-labs.github.io/verifiable-trust-vpr-spec/#msgtype) names, in `MsgType` order. One corporation may hold several relations to E (the owner of a root entry usually controls the ecosystem); a client acting for a corporation takes the union of the arrays of the relations it holds, or passes `for_corporation_id`.

**`for_corporation_id`.** [Get Accreditation](#idx-ac-qry-1-get-accreditation), [List Accreditations](#idx-ac-qry-2-list-accreditations) and [Pending Flat](#idx-ac-qry-5-pending-flat) accept an optional `for_corporation_id` (uint64), a corporation X. Each returned entry then also carries:

- `available_actions`: the union, without repeats, of `corporation_available_actions` when X is O, `validator_available_actions` when X is V, `controller_available_actions` when X is C, and the ancestor actions of X;
- `unavailable_actions`: one item per candidate action of X that is not in `available_actions`, in `MsgType` order. `msg_type` is the action; `reasons` holds the codes of [Unavailable action reasons](#unavailable-action-reasons), over every relation X holds that offers it.

The candidate actions of a relation are the action columns of its table: the four of the owner table (not `MSG_TYPE_REPAY_SLASH`), the four of the validator table, the three controller actions and the three ancestor actions. On a deleted entry they are the controller's participation actions only ([Actions on deleted entries](#actions-on-deleted-entries)). On an entry, `MSG_TYPE_REPAY_SLASH` is never a candidate, as it acts on the participation and not on E; on a participation deposit it is a candidate of the owner, as the deposit is what it repays ([Participation actions](#participation-actions)). A corporation that holds no relation to E, or an id that names no corporation at the response block, gets `[]` in both fields. Without `for_corporation_id` neither field is returned; the per-relation arrays are returned in both cases.

**Creation path.** `creation_path` is taken from the event that created E: `create_root_accreditation` → `ROOT`, `self_create_accreditation` → `SELF_CREATED`, `start_onboarding` → `ONBOARDING`. For an entry seeded from genesis it is derived from its role and the schema's modes, which never change, as the node does: `ROOT` when `role` is `ECOSYSTEM` and `validator_accreditation_id` is `null`; `SELF_CREATED` when `role` is `ISSUER` and the schema's `issuer_onboarding_mode` is `ISSUER_ONBOARDING_MODE_OPEN`, or `role` is `VERIFIER` and its `verifier_onboarding_mode` is `VERIFIER_ONBOARDING_MODE_OPEN` or `VERIFIER_ONBOARDING_MODE_CREDENTIAL`; `ONBOARDING` otherwise. A self-created entry has a validator (the root entry it was created under), so the rows below are keyed on `creation_path`, never on whether `validator_accreditation_id` is set.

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

Every action of X also requires `ngf_ok(X)`: when it fails, the array of X is `[]`. Checks that depend on the signer (delegate authorization, [GF-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-2-corporation-governance-framework-acceptance-by-a-delegate), spend limits, fee grants), on the message parameters (overlaps, window bounds, discounts) and on funds are not evaluated. The six messages a VS account signs are checked by [Check VS Account Message](#idx-vs-qry-6-check-vs-account-message), with the VS account checks ([AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks), [AUTHZ-CHECK-4](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-4-vs-account-fee-grant-checks)), spend limits, fee grants and funds.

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

Renewal requires an entry within its window and not barred, a validator entry that is active, and no other process pending under the same validator. Withdrawal and the revocation of its own entry are exempt from GF-CHECK-3 and BAR-CHECK-1. Note: VPR open point, verifiable-trust-vpr-spec#201 item 9. Note: VPR open point, verifiable-trust-vpr-spec#200 item 1.

###### Validator action table

| `creation_path` | `accreditation_state` | `onboarding_state` | `MSG_TYPE_VALIDATE_ONBOARDING` | `MSG_TYPE_SET_ACCREDITATION_EFFECTIVE_UNTIL` | `MSG_TYPE_REVOKE_ACCREDITATION` | `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` |
| --- | --- | --- | --- | --- | --- | --- |
| `ONBOARDING` | `PENDING` | `PENDING` | yes, iff `w_active`, `o_clear` and `eco_ok(V)` | | | |
| `ONBOARDING` | `ACTIVE`, `FUTURE`, `BARRED` | `PENDING` (renewal) | yes, iff `w_active`, `o_clear` and `eco_ok(V)` | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active`, `bar_ok(V)`, `p_tu` and not `o_network_debt` |
| `ONBOARDING` | `EXPIRED` | `PENDING` (renewal) | | | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active`, `bar_ok(V)`, `p_tu` and not `o_network_debt` |
| `ONBOARDING` | `ACTIVE`, `FUTURE`, `BARRED` | `VALIDATED` | | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active`, `bar_ok(V)`, `p_tu` and not `o_network_debt` |
| `SELF_CREATED` | `ACTIVE`, `FUTURE`, `BARRED` | `VALIDATED` | | | yes, iff `w_active` and `eco_ok(V)` | yes, iff `w_active`, `bar_ok(V)`, `p_tu` and not `o_network_debt` |
| `ROOT` | any | any | | | | |

A renewal whose window has ended is neither validated nor given a new end ([MOD-AC-MSG-3-2-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-1-validate-onboarding-basic-checks), [MOD-AC-MSG-8-2-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-8-2-1-set-accreditation-effective-until-basic-checks)): its applicant withdraws it.

A slash by the validator sets `exclude` to false; only the controller excludes. The table covers the direct validator. A corporation owning an active entry further up the tree holds the same `MSG_TYPE_REVOKE_ACCREDITATION` and `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` rights under the same conditions, with its own entry in place of W ([Ancestor actions](#ancestor-actions)).

###### Controller actions

`controller_available_actions` holds, with `ngf_ok(C)`:

- `MSG_TYPE_REVOKE_ACCREDITATION` when `effective_from` is set;
- `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` when `p_tu` holds and not `o_network_debt`, with `exclude` true or false;
- `MSG_TYPE_SET_PARTICIPATION_EXCLUSION` always: it sets the exclusion of E's participation when `excluded` is false, and lifts it when true.

The controller is exempt from GF-CHECK-3 and BAR-CHECK-1, and the slash and exclusion messages run neither.

###### Actions on deleted entries

A deleted entry has no entry action and no ancestor action. Its arrays carry only the participation actions, evaluated against the current deposit of its participation: `MSG_TYPE_REPAY_SLASH` for O when `p_debt`, and `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` and `MSG_TYPE_SET_PARTICIPATION_EXCLUSION` for C under the conditions above. `validator_available_actions` is `[]`.

###### Ancestor actions

An ancestor of E is a corporation X that owns an `active` entry on the walk from E's validator entry up to the root, as [MOD-AC-MSG-9](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-9-revoke-accreditation), [MOD-AC-MSG-12](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-12-slash-participation-trust-deposit) and [MOD-AC-MSG-15](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-15-trigger-resolver) walk it. The walk starts at the entry `E.validator_accreditation_id` and goes from each entry to its validator entry. It passes over a live entry that is not `active`, and stops at an entry deleted at the response block (a `VALIDATED` entry past its `effective_until` included), at an entry with no validator, or at an id already visited. V is an ancestor when W is `active`.

An ancestor X may execute on E, with `ngf_ok(X)`:

| Action | Holds when |
| --- | --- |
| `MSG_TYPE_REVOKE_ACCREDITATION` | E's `effective_from` is set, and `eco_ok(X)` |
| `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` | E's `effective_from` is set, `bar_ok(X)`, `p_tu` and not `o_network_debt`; with `exclude` false only |
| `MSG_TYPE_TRIGGER_RESOLVER` | E's `accreditation_state` is `ACTIVE`. It asks for a new trust resolution of E's identifier, in the `id` form of the message, and runs neither GF-CHECK-3 nor BAR-CHECK-1 |

Ancestor actions appear only in `available_actions` and `unavailable_actions`, for `for_corporation_id`; the per-relation arrays do not carry them. The owner's own requests for a new resolution of [MOD-AC-MSG-15](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-15-trigger-resolver) are not listed: its group and delegates use the `vs_id` form, an action on its verifiable service entry, and its VS account may also use the `id` form while E is active; both depend on the signer.

###### Participation actions

[Get Participation Trust Deposit](#idx-td-qry-4-get-participation-trust-deposit) and [List Participation Trust Deposits](#idx-td-qry-5-list-participation-trust-deposits) also accept `for_corporation_id`, a corporation X. Each returned deposit, of a participation P, then carries `available_actions` and `unavailable_actions` for X, in the shape and order of the accreditation fields. They serve every participation that has or had a deposit, one with no entry included. The relations are O, the owner of P (`corporation_id` of the deposit), and C, the controller of the ecosystem of P's schema. The predicates apply with P in place of the participation of E. They read the live deposit of P at the response block, whatever row is returned; with no live deposit, `p_debt` and `p_tu` do not hold.

| Action | Relation | Holds when |
| --- | --- | --- |
| `MSG_TYPE_REPAY_SLASH` | O | `p_debt` ([MOD-TD-MSG-6](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-6-repay-slash)) |
| `MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT` | C | `p_tu` and not `o_network_debt`, with `exclude` true or false ([MOD-AC-MSG-12](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-12-slash-participation-trust-deposit)) |
| `MSG_TYPE_SET_PARTICIPATION_EXCLUSION` | C | Always: it sets the exclusion of P when P has no live deposit or `excluded` is false, and lifts it when true ([MOD-AC-MSG-13](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-13-set-participation-exclusion)) |

Each action also requires `ngf_ok(X)`. None runs GF-CHECK-3 or BAR-CHECK-1. The candidate actions are those of the relations X holds, and a failing `p_debt` gives `WRONG_STATE`. The validator ancestors of P's entries may also slash it, with `exclude` false; they get that action on the entries ([Ancestor actions](#ancestor-actions)). Checks that depend on the signer, on the message parameters, on prices and on funds are not evaluated.

###### Unavailable action reasons

Each code of `unavailable_actions[].reasons` names a condition of the tables above that fails for X, the corporation of `for_corporation_id`:

| Code | Condition that fails |
| --- | --- |
| `WRONG_STATE` | The state of E: the action's cell in E's row is empty, or a condition on E that is not a predicate fails (`effective_from` set, `accreditation_state` `ACTIVE`, the root-entry condition of a self-created entry); for a participation, `p_debt` ([Participation actions](#participation-actions)) |
| `NGF_BLOCKED` | `ngf_ok(X)` |
| `EGF_REQUIRED` | [GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance) within `eco_ok(X)` |
| `BARRED_IN_ECOSYSTEM` | `bar_ok(X)`, alone or within `eco_ok(X)` |
| `VALIDATOR_NOT_ACTIVE` | `w_active` |
| `COUNTERPARTY_BARRED` | `o_clear` in the validator table; `bar_ok(V)` in the owner table |
| `ONBOARDING_PENDING` | `single_pending` |
| `NO_TRUST_UNITS` | `p_tu` |
| `OWNER_NETWORK_DEBT` | not `o_network_debt` |

For each relation of X that offers the action, the code is `WRONG_STATE` when the state rules it out, else the codes of its failing conditions. `reasons` lists the codes of all these relations once, in the order of this table.

###### Onboarding eligibility

[List Accreditations](#idx-ac-qry-2-list-accreditations) accepts `applicant_vs_id` (uint64) together with `applicant_role` (`ISSUER_GRANTOR`, `VERIFIER_GRANTOR`, `ISSUER`, `VERIFIER` or `HOLDER`); one without the other is HTTP 400, and an `applicant_vs_id` that names no verifiable service entry at the response block is HTTP 404. Each returned entry W' whose `role` is the validator role that [MOD-AC-MSG-1-2-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-1-2-2-start-onboarding-role-and-mode-checks) requires for `applicant_role` under the schema's onboarding modes then carries `onboarding_eligibility` *(indexer-computed)*: `{ eligible, reasons }`, whether [Start Onboarding](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-1-start-onboarding) under W' would pass at T. Any other entry carries `onboarding_eligibility` `null`.

Let A be the owner of `applicant_vs_id`, P the participation (`applicant_vs_id`, `schema_id` of W', `applicant_role`) and V' the corporation of W'. The predicates above apply with W' in place of E. The live entries of P are those its deposit lists that are not deleted at the response block.

| Code | Condition that fails |
| --- | --- |
| `NGF_BLOCKED` | `ngf_ok(A)` |
| `EGF_REQUIRED` | GF-CHECK-3 within `eco_ok(A)` |
| `BARRED_IN_ECOSYSTEM` | `bar_ok(A)` |
| `PARTICIPATION_BARRED` | P is not barred: its `ParticipationTrustDeposit`, if any, has `unrepaid_slash` = 0 and `excluded` false |
| `CORPORATION_BARRED` | A is not barred: its `TrustDeposit`, if any, has `unrepaid_slash` = 0 and `excluded` false |
| `VALIDATOR_NOT_ACTIVE` | W' is live and `active` |
| `COUNTERPARTY_BARRED` | `bar_ok(V')` |
| `ONBOARDING_PENDING` | No live entry of P has W' as validator and `onboarding_state` `PENDING` |
| `SUCCESSOR_BLOCKED` | No live entry of P has W' as validator, `onboarding_state` `VALIDATED` and `effective_until` null |
| `ENTRY_LIMIT` | Fewer than two live entries of P have W' as validator, and P has fewer live entries than `accreditation_max_entries_per_participation` ([Get Accreditation Params](#idx-ac-qry-6-get-accreditation-params)) |

`reasons` lists each failing condition once, in the order of this table; `eligible` is `true` when it is empty. Checks that depend on the signer, on the message parameters, on prices and on funds are not evaluated.

##### Active Accreditation Count Semantics

Counts of [active accreditations](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:active-accreditation) surface on every entity that has related `Accreditation` entries:

- **Network-wide** ([Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot), global scope): every entry.
- **Ecosystem** ([Get Ecosystem](#idx-es-qry-1-get-ecosystem)): the entries of its credential schemas.
- **Credential schema** ([Get Credential Schema](#idx-cs-qry-1-get-credential-schema)): the entries of the schema.
- **Corporation** ([Get Corporation](#idx-co-qry-1-get-corporation)): the entries of every verifiable service entry the corporation owns.
- **Accreditation** ([Get Accreditation](#idx-ac-qry-1-get-accreditation)): the entries having this entry somewhere in their `validator_accreditation_id` ancestry.
- **Verifiable service** ([statistics scope](#statistics-entity-types) `VERIFIABLE_SERVICE`): the entries whose `vs_id` is this entry.

Each carries the same seven-field breakdown, at the response block:

- `accreditations`: entries whose `active` flag is true ([Accreditation State](#accreditation-state)).
- `accreditations_ecosystem`, `accreditations_issuer_grantor`, `accreditations_issuer`, `accreditations_verifier_grantor`, `accreditations_verifier`, `accreditations_holder`: the same, for `role` `ECOSYSTEM`, `ISSUER_GRANTOR`, `ISSUER`, `VERIFIER_GRANTOR`, `VERIFIER`, `HOLDER`.

Participations are counted separately, since a participation can exist without any entry ([Participation counts](#participation-counts)). For every scope above, the same counts are served by block height through [Count Accreditations](#idx-stats-qry-3-count-accreditations) (one role of one entity) and [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot) (the full breakdown of one entity).

###### The recomputation problem

`active` depends on the entry's window, on whether the entry still exists, and on the barred state of its participation and of its corporation. It changes without any transaction when `effective_from` or `effective_until` is reached, and it changes for many entries at once when a participation or a corporation becomes barred or clear: a slash, an exclusion or a repayment fans out to every entry of the participation, or to every entry of every verifiable service entry of the corporation. Recomputing every entry at read time is prohibitive for large trees.

The count of a scope at block H is the number of entries in scope whose `active` flag ([Accreditation State](#accreditation-state)) is true at H. It is evaluated at every block, whether or not an event touched an entry, time triggers included, and served for any block.

*Non-normative.* The indexer can keep an **append-only counter log** keyed by (`entity_kind`, `entity_id`, `role_type`, `height`), fed by two triggers:

- **Event-driven**: the batches of block H that change an input of `active` for one or more entries.
- **Time-driven**: at every block H, the entries whose `effective_from` or `effective_until` falls in the interval (time of block H−1, time of block H].

###### Indexer-internal data model

*This subsection is non-normative.*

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

-- entity_kind: 0=GLOBAL, 1=ECOSYSTEM, 2=CREDENTIAL_SCHEMA, 3=ACCREDITATION, 4=CORPORATION, 5=VERIFIABLE_SERVICE
-- entity_id:   0 for GLOBAL
-- role_type:   0=ANY, else the AccreditationRole number
create table entity_accreditation_changes (
  height        bigint      not null,
  block_time    timestamptz not null,
  entity_kind   smallint    not null check (entity_kind between 0 and 5),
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

*This subsection is non-normative.*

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

*This subsection is non-normative.*

After every block H is fully ingested, even when no event touched any entry, the indexer:

1. Collects the entries touched by the batches of H, plus the entries of every pending re-evaluation point with `at_time` at or before the time of H (served by `acr_pending_idx`), and sets `done_height` = H on those points.
2. For each collected entry e, computes `active(e, H)`. When it differs from `e.counted`, it emits a counter update with `delta` = +1 (now active) or −1 (no longer active) and sets `e.counted` to the new value.

The entries seeded from genesis are touched at the initial height. Re-executing the evaluation of a block gives the same result.

###### Counter update (entity hierarchy walk)

*This subsection is non-normative.*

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

# 2. Credential schema, ecosystem, owner corporation, verifiable service, global
affected.push((CREDENTIAL_SCHEMA,  p.schema_id,      p.role))
affected.push((ECOSYSTEM,          p.ecosystem_id,   p.role))
affected.push((CORPORATION,        p.corporation_id, p.role))
affected.push((VERIFIABLE_SERVICE, p.vs_id,          p.role))
affected.push((GLOBAL,             0,                p.role))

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

*This subsection is non-normative.*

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

`participations` counts the live `ParticipationTrustDeposit` entries (not deleted, see [Deleted and Expired Entries](#deleted-and-expired-entries)) in a scope, with the same seven-field breakdown by `role` (`participations`, `participations_ecosystem`, `participations_issuer_grantor`, `participations_issuer`, `participations_verifier_grantor`, `participations_verifier`, `participations_holder`). Scopes: global, ecosystem (participations under its schemas), credential schema, corporation (participations of its verifiable service entries), and verifiable service (its own participations). A participation counts whether or not it lists an entry and whether or not it is barred.

A participation count changes only at a block: +1 when a deposit is created (seeded from genesis, or by `start_onboarding`, `create_root_accreditation`, `self_create_accreditation`, the first `mint_trust_units` of the participation, or `set_participation_exclusion` on a participation with no deposit), and −1 when it ends (`end_reason` `EMPTIED` or `GENESIS_REMOVED`). *Non-normative:* an indexer can keep these in a table `entity_participation_changes` of the same shape as `entity_accreditation_changes` (entity kinds `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `CORPORATION`, `VERIFIABLE_SERVICE`) and read them with the same query.

##### History Model

The chain keeps current state only, so every history the indexer serves is built from events, decoded transaction messages, the genesis state and the expiry of exchange rates, never from differences between ledger states ([Event Map](#event-map)). One record shape, the [ActivityItem](#activityitem), serves every history method, [List Changes](#idx-indexer-qry-5-list-changes) and the indexer event feed.

Every history method (`GET /v5/<module>/history/{id}`, and the histories keyed by query parameters: the participation history and [Get Entity History](#idx-indexer-qry-7-get-entity-history)) follows this contract:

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

`changes` holds the response fields of the entity that the item sets, with their values after the item, and `previous` their values before it. Running balances that change with no event (budgets, remaining spend) never appear in `changes` ([Chain-Proxied Fields](#chain-proxied-fields)).

##### Error Responses

An error response has an HTTP status and a problem details body ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)), with `Content-Type: application/problem+json`: `type` `about:blank`, `title` the reason phrase of the HTTP status, `status` the HTTP status (a number), and `detail` a short description (for a request the node refused when the indexer proxies it, the node's message).

| Status | When |
| --- | --- |
| 400 | A parameter is malformed or out of range: a non-numeric id, an unknown enum name or a numeric enum code, a datetime not in UTC, a digest that is not valid base64 or does not have the length the method requires, a `limit` outside the method's range, an unknown `sort` value, a cursor that does not match the request, mutually exclusive parameters given together, a required parameter missing, a parameter given without the parameter it requires, an unknown query parameter. An `At-Block-Height` that is not a positive integer, is lower than the initial height of the earliest indexed segment or is greater than the last processed block. A request that the node refuses as invalid when the indexer proxies it, with the node's message |
| 404 | A Get, a history, or a method on a keyed entity names a key for which no entry exists at or before the response block. A deleted entry is not a 404: it is returned as a tombstone with HTTP 200. A list method answers an empty array when nothing matches its filters; it answers 404 only when a parameter it requires names an entity that does not exist, and states so |
| 503 | The indexer cannot answer: it is not running (see [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status)), it has not yet processed the initial height, or its storage is unavailable. The response SHOULD carry a `Retry-After` header |

Methods state their own additional cases. A field served from the node ([Chain-Proxied Fields](#chain-proxied-fields)) never causes an error status: when the node cannot answer for the response block (state pruned on a node that is not an archive node, node unreachable), or holds no such entry at that block, the field is `null` and the response is HTTP 200. A method whose whole result is proxied ([Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries)) returns `null` for its result field with HTTP 200 when the node cannot answer; when the node answers NotFound for an entry the request names, the response is HTTP 404 with the node's message.

##### Shared Objects

The objects below are used by several methods. A method that returns one of them references it here and does not redefine it. Value encodings follow [Encodings](#encodings): 64-bit integers (ids, amounts, heights) are decimal strings, `uint32` values and indexer-computed counters are JSON numbers, decimals are strings with 18 fractional digits, timestamps are RFC 3339 UTC with `Z`, at the precision of [Datetime](#datetime), durations are `"<seconds>s"`, bytes are standard base64.

Absent ids. An id that the VPR leaves null is `null` in the entity that carries it (`validator_accreditation_id`, `sponsor_corporation_id`, the owner ids of a governance framework version, `schema_id` of a notarization), as [Integers](#integers) states. A record that the indexer builds from an event (exchange record, digest anchoring, mint, sponsor failure) renders an id that the event omits as `null`: the node omits optional id attributes equal to `0` (`issuer_accreditation_id`, `issuer_vs_id`, `verifier_accreditation_id`, `verifier_vs_id`, `vua_issuer_accreditation_id`). The `attributes` of an [ActivityItem](#activityitem) stay as emitted, without the omitted keys. Indexer-derived optional references are `null` when absent.

###### Coin

An amount of one denomination.

| Field | Type | Description |
| --- | --- | --- |
| `denom` | string | Denomination, e.g. `uvna` |
| `amount` | string | Integer amount in base units of `denom`, decimal string |

A list of coins is a JSON array of `Coin`, sorted by `denom`, with no zero entry unless the field states otherwise. An empty list is `[]`.

Node events carry amounts in three forms. The indexer MUST convert each to `Coin`:

- a coins string (`100uvna,5uusdc`): one `Coin` per element;
- a single coin string (`0uvna` included): one `Coin`, a zero amount kept where the field is a single coin;
- a bare integer, always in the native denom: `creation_fee` (co, cs, di, ec, gf, vs), `amount` and `repay_amount` (td), `council_payout`, `foundation_payout`, `burned` and `validator_payout` (ds), `tokens` (poa). These become `{ "denom": "uvna", "amount": "<n>" }`.

The literal `0` of the de attributes `fee_allowance_total` and `former_fee_allowance_total` means an empty list.

Fiat values (`fiat_cost`, `unrepaid_fiat`, `minted_fiat`, `fiat_value`, budgets of ds params) are decimals in minor units of `main_fiat_currency`, never `Coin`.

###### VidRef

A reference to a verifiable service entry, with its `vid` at a given block.

| Field | Type | Description |
| --- | --- | --- |
| `vs_id` | string | `VerifiableService.id` |
| `vid` | string | The entry's identifier at the block the enclosing object describes *(indexer-computed)* |
| `corporation_id` | string | `VerifiableService.corporation_id`, the owner of the entry |

For an object that describes current state, the block is the response block. For a record built from an event (exchange record, `ActivityItem`, anchoring), the block is the block of that event: `vid` is the entry's `vid` then, even if it has rotated since. Top-level entity objects that carry an on-chain `vs_id` (verifiable service, corporation, ecosystem, accreditation, digest, participation deposit, mint) carry the derived `vid` next to it, under the same rule; nested keys and references do not.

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
| `deleted_tx_hash` | string \| null | Hash of the transaction of the batch that ends the entry at `deleted_height`, hex, upper case, an inferred `EMPTIED` included. `null` for an end by time ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 1), whatever event sweeps the entry, for an end in an `END_BLOCK` batch, and for `GENESIS_REMOVED` |

All six are *(indexer-computed)*. On a live entry `deleted` is `false` and the other five are `null`.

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
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason`, `deleted_tx_hash` | | [DeletedMarker](#deletedmarker) |

When the participation has never had a deposit, the summary is `null`.

###### ActivityItem

One change to one entity, produced from one event (with the changes the indexer infers from it), from genesis, or from the expiry of an exchange rate ([Event table](#event-table), xr). Every history method, [List Changes](#idx-indexer-qry-5-list-changes) and the indexer event feed use it. An event that changes several entities produces one item per entity.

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
| `msg_type` | enum \| null | The [`MsgType`](https://verana-labs.github.io/verifiable-trust-vpr-spec/#msgtype) name of the same message (`MSG_TYPE_SLASH_PARTICIPATION_TRUST_DEPOSIT`): the value whose message has the type URL `msg_type_url`, each value naming one message. `null` when `msg` is `null` or names a message with no `MsgType` value (`MsgCreateCorporation`, the x/group messages, …) *(indexer-computed)* |
| `message` | object \| null | The decoded message in proto JSON, from the transaction body, the unwrapped authz message, or the proposal's `msg` attribute |
| `signer` | string \| null | The message's signer: its `signer`, `authority` or `validator_address` field; the executing group policy for `PROPOSAL` |
| `corporation_id` | string \| null | The acting corporation: the one named by the message's `corporation` field, or whose `policy_address` signs or executes it; `null` for the council and for `END_BLOCK` and `GENESIS` items |
| `event` | object \| null | `{ "module": string, "type": string }` of the event that produced the item, as emitted; `null` for `GENESIS` and for the expiry of an exchange rate |
| `attributes` | object | The event's attributes as emitted, key to string value, without `module`, `msg`, `msg_index` and `mode`; `{}` for `GENESIS` and for the expiry of an exchange rate |
| `entity_type` | enum | Entity changed (list below) |
| `entity_key` | string | Key of the entity (formats below) |
| `changes` | object | The response fields of the entity that this item sets, with their values after the item, in the entity's response encoding. For a deletion, the [DeletedMarker](#deletedmarker) fields. For `GENESIS`, the full seeded state |
| `previous` | object | The values of the keys of `changes` before the item, in the same encoding; `null` for a key that had no value. `{}` for the item that creates the entity (a new row of a reusable key included) and for `GENESIS` *(indexer-computed)* |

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
| `MODULE_PARAMS` | `<module>` (`ac`, `co`, `cs`, `de`, `di`, `ds`, `ec`, `gf`, `td`, `vs`, `xr`) |
| `NETWORK_GOVERNANCE` | `network` |
| `GROUP` | `<group_id>` |
| `GROUP_PROPOSAL` | `<proposal_id>` |
| `VALIDATOR` | `<account>` |

###### VT Summary Envelope

The `trust_data` field that the methods of [`trust_data` query parameter](#trust_data-query-parameter) add to an object is a resolver result for the current identifier of the entry evaluated. Its field names are camelCase, as all resolver payloads; value encodings are those of this document. Its fields are the core fields of the [Resolve](#idx-vt-qry-1-resolve) response under the same names and types (schema [`response.schema.json`](./schemas/v5/vt/response.schema.json), `$defs/TrustData`), except `match` and `transitionUntil`, absent since the identifier evaluated is current, and `credentials`, returned with `trust_data=full` only; and the fields of the sections that [`trust_sections`](#trust_sections-query-parameter) requests.

| Field | Type | Description |
| --- | --- | --- |
| `did` | string | The identifier evaluated: the entry's `vid` at the response block |
| `vsId` | string | The entry |
| `corporationId` | string | Owner of the entry |
| `trusted` | boolean | Overall result of the resolution |
| `evaluatedAtTime` | timestamp | Evaluated time: the response block's time |
| `evaluatedAtBlock` | string | The response block |
| `expiresAtTime` | timestamp \| null | The earliest `expiresAtTime` of the two credentials that the trust of the DID relies on, the identity credential of the issuer of the Service credential under [VS-REQ-4] ([IDX-VT-EVAL-10]); a past time when one has ended; `null` when `failure` is not `null` or when neither has an end |
| `failure` | object \| null | The DID-level failure, one of the codes of [IDX-VT-EVAL-9], as in Resolve; `null` otherwise |
| `credentials` | array | `trust_data=full` only: the per-credential results, the `credentials` array of the Resolve response |
| `identity` | object | Section `identity` only: `service` and `controller` ([`trust_sections`](#trust_sections-query-parameter)) |
| `reasons` | object | Section `reasons` only: `credentials`; the DID-level reason is `failure` above |
| `services` | array | Section `services` only: as in Resolve, narrowed by `trust_service_types` |
| `presentations` | array | Section `services` only: as in Resolve |
| `evidence` | object | Section `evidence` only: the DID-level `evidence` of Resolve; each credential result then carries its own `evidence` |

`trust_data=summary` returns every field except `credentials` and the section fields. `trust_data=full` adds `credentials`. The section fields are returned for the sections that `trust_sections` names, with either value. `trust_data` reads the own evaluations, derives the rest at the response block ([IDX-VT-EVAL-13]) and fetches nothing.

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
| | `REPLACED` | `grant_fee_allowance` for a key that holds a live entry, or `grant_sponsorship` with `covers_fees` true for a key that holds an expired one | Block time |
| `FeeGrant` (`SPONSORSHIP`) | `REVOKED` | `revoke_sponsorship` of a sponsorship with `covers_fees` | Block time |
| `Sponsorship` | `REVOKED` | `revoke_sponsorship` | Block time |
| `ExchangeRateAuthorization` | `REVOKED` | `revoke_exchange_rate_authorization` | Block time |
| | `REPLACED` | `grant_exchange_rate_authorization` for a key that holds a live entry | Block time |
| Any entity above | `GENESIS_REMOVED` | Live in the indexer's state after block `initial_height` − 1 and absent from the exported genesis that restarts the chain ([Genesis and restarts](#genesis-and-restarts)) | `genesis_time` |

A `REPLACED` entry is kept as a deleted row; the new grant is a new row under the same key. A sponsorship grant on an existing key raises it and is an update, not a replacement; the `SPONSORSHIP` fee grant of that key is updated in place with it. The x/feegrant events (`set_feegrant`, `revoke_feegrant`) change only `allowance_present`, never `end_reason`. `Corporation`, `VerifiableService`, `Ecosystem`, `GovernanceFrameworkVersion`, `GovernanceFrameworkDocument`, `EcosystemAcceptance`, `CredentialSchema`, `TrustDeposit`, `ExchangeRate`, exchange records and epochs are never deleted.

Rules:

1. **Due entries.** The node treats a `VALIDATED` accreditation whose `effective_until` is at or before the block time, and a digest whose `expires` is, as absent, before its end-block sweep deletes it. The sweep handles at most 1,000 entries per block, oldest first, and can fail for good (`expire_accreditation_skipped`, `expire_digest_skipped`), leaving the entry stored. The indexer MUST end the entry at `effective_until` (digest: `expires`) regardless: `deleted_height` is the first block whose time is at or after it, `swept_height` is the block of the `expire_*` event, `null` until then and `null` for good after a skipped sweep. Note: node deviation, [Accreditation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#accreditation) expiry and [Digests Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#digests-module): the node deletes at most 1,000 due entries per block; verifiable-trust-vpr-spec#201 item 3 proposes a bound for the VPR. Note: VPR open point, verifiable-trust-vpr-spec#201 item 5; the VPR also names no failure of the sweep (the node keeps the entry and emits `expire_*_skipped`).
2. **Pending renewals.** A `PENDING` renewal (`onboarding_state` `PENDING`, `effective_from` set) is not swept: it stays listed past `effective_until` until it is withdrawn or revoked, since it can no longer be validated.
3. **Participation deposits.** The node deletes a `ParticipationTrustDeposit` with no event whenever it is empty: `accreditation_ids` empty, `tu`, `fiat_cost` and `unrepaid_slash` zero, `slash_count` zero, and `excluded` false. After applying each batch that changes a participation (an accreditation deletion, `set_participation_exclusion` lifting an exclusion), the indexer MUST test that predicate and mark the deposit deleted with `end_reason` `EMPTIED`. `unrepaid_fiat` is not part of the test. An accreditation that ends by time leaves `accreditation_ids` when its `expire_accreditation` event is processed, as on chain, and never after a skipped sweep (rule 1). Note: node deviation, [ParticipationTrustDeposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#participationtrustdeposit): the node also requires `fiat_cost` 0, which keeps the ledger invariant; verifiable-trust-vpr-spec#199 item 23 proposes it for the VPR.
4. **Time-expired entries that stay stored.** These carry `expired` *(indexer-computed)* and are never marked deleted by time:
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
| 3 | `EXPIRED` | `effective_until` set and at or before T (a stored pending renewal, rule 2 above) |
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

The walk for `excluded_above` follows `validator_accreditation_id` from the entry's validator upward, through live and deleted entries (a deleted entry keeps its participation key and validator), and stops at an entry with no validator or at an id already visited. Each visited entry contributes its participation's `excluded` and its corporation's `excluded` at T. The entry's own flags are not part of `excluded_above`. Note: VPR open point, verifiable-trust-vpr-spec#201 item 17.

##### Identifier History and Matching

The VPR stores only the current `vid` of a verifiable service entry and the identifier it holds in reserve (`reserved_vid`). The indexer MUST keep the identifier history from events and genesis, because trust resolution matches a DID against it ([TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), [transition window](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:transition-window)).

###### Identifier history

`vid_history`, one row per period during which an identifier is the `vid` of an entry, in event order (an entry that takes a string back gets a new row), holding:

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
- `rotate_verifiable_identifier` (`vs_id`, `former`, `vid`, `transition_until`, `now`): closes the open row of `former` for `vs_id` (`replaced_at` = `now`, `transition_until`) and opens a new row for `vid`, also when an earlier row of (`vid`, `vs_id`) exists.

Reserving an identifier (`update_verifiable_service`) opens no row: holding a string as `reserved_vid` adds no match. The string still matches through its closed rows until the end of their windows: the row of the entry whose rotation left it as `reserved_vid`, and the row of a former holder that released it.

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

The end of the window of a closed row is its `transition_until`. A row closed with no window ([Genesis and restarts](#genesis-and-restarts), step 4) has a `transition_until` of `null`: it never matches as `FORMER`, and the end of its window is its `replaced_at`, or its `until` in `ecosystem_vs_history`.

Identifiers are compared as exact, case-sensitive strings, as the chain compares them. Any normalisation is for search only.

###### DID lookup

A lookup of a DID d at the evaluated time T returns one `VidMatch` per `vid_history` row that matches:

| Field | Type | Description |
| --- | --- | --- |
| `vs_id` | string | The entry |
| `corporation_id` | string | Its owner |
| `vid` | string | d |
| `current_vid` | string | The entry's identifier at T |
| `match` | enum | `CURRENT` when the row is open at T (`replaced_at` null or after T); `FORMER` when the row's `replaced_at` is at or before T and T is before its `transition_until` |
| `acquired_at`, `acquired_height`, `replaced_at`, `replaced_height`, `transition_until` | | From the `vid_history` row |

A former identifier whose window has closed matches nothing and is not returned by a lookup; the identifier history method returns it. During a window one string can match several rows, of one entry or of several: the lookup returns each.

###### Matching per credential

The resolver applies [TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) to each credential with the rows of the lookup. Each row is tested on its own; d matches X when one row of X matches:

- **Anchored schemas** (`DIGEST`, `REVOCABLE_DIGEST`), effective issuance time t: a `CURRENT` row of X matches when its `acquired_at` is at or before t; a `FORMER` row of X matches when its `acquired_at` is at or before t and t is before its `replaced_at` (T is before its `transition_until`, as the lookup returns it).
- **No kept anchoring** (a credential whose `schemaId` is `null` at H, or whose schema is under neither `CREDENTIAL_ANCHORING_DIGEST` nor `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, or for which step 2 of [IDX-VT-EVAL-4] keeps no anchoring, whatever check fails first): the [DID lookup](#did-lookup) at T, as [IDX-VT-EVAL-2] states.
- **`NO_DIGEST` schemas**, for `issuerAuthorizations` ([IDX-VT-EVAL-5]): a `CURRENT` or `FORMER` row of X matches, except that a row X acquired while another entry's window for the string was open matches only once that window has closed.
- An ecosystem matches d when d matches its `vs_id` at T, or when its `ecosystem_vs_history` shows a move with T before `transition_until` and d was the former entry's identifier at the block of the move.

*Non-normative.* Under [TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), an entry that takes back a string it rotated away holds two rows of it. The string's current row is acquired at the second registration, so a credential of an anchored schema issued during the first holding matches only through the first row, and stops matching when that row's window closes, although the string is current again.

Note: this settles the match of a credential with no kept anchoring, which has no effective issuance time for [TR-10]: the [DID lookup](#did-lookup) at T.

###### Channel rule

For starting an exchange and acting on its first message ([VT-PROTO-8](https://verana-labs.github.io/verifiable-trust-spec/#vt-proto-verifiable-trust-protocol)) and for a channel ([VT-CHAN-5](https://verana-labs.github.io/verifiable-trust-spec/#vt-chan-trusted-channels)), only the `CURRENT` match counts. The Verana TRQP profile applies the same rule to TRQP `entity_id` and `authority_id` ([TRQP identifier matching](#trqp-identifier-matching)). A `FORMER` match serves only to complete or resume an exchange begun before the replacement, and only while no `CURRENT` match exists for d.

##### Event Map

The indexer builds every entity, history and derived field from the node's events together with the decoded transaction messages, the genesis state and the expiry of exchange rates. It never diffs ledger state. Event types repeat across modules (`close_epoch` in td and ds, `update_module_parameters` in ten modules), so events are identified by (`module`, `type`). poa events carry no `module` attribute and are identified as (`poa`, type). SDK events are identified by type.

The names, attributes and formats in this section are those of the node named in [About this Document](#about-this-document), except where a note names a node change. Where an event lacks a key or a value, the map states where the indexer takes it from.

An `update_module_parameters` event (ac: `update_accreditation_module_parameters`) changes only the parameters named in the decoded message's `keys`: each takes its value from msg `params`, except x/td `tu_decay_rate` ([Get Trust Deposit Params](#idx-td-qry-2-get-trust-deposit-params)), and the others keep theirs. A message without `keys` sets every parameter from its `params`, x/td `tu_decay_rate` included, which such a message carries as the rate in force.

Note: node deviation, Update Module Parameters: the node at the pinned commit takes the full parameter set, and x/td a new rate in a separate `pending_tu_decay_rate`; verana-labs/verana-node#167 makes every module take `keys`.

###### Event Origin

| `origin` | When |
| --- | --- |
| `GENESIS` | State seeded from the genesis `app_state`, before the first block, for the first genesis and an exported one alike. No VPR genesis emits events |
| `TX` | Events of a transaction message, including the module-call events it causes (`mint_trust_units`, `grant_fee_allowance`, …) and the messages of an `authz` `MsgExec`, which carries no VPR message ([Signers](https://verana-labs.github.io/verifiable-trust-vpr-spec/#signers)) |
| `PROPOSAL` | Events of a message executed by a group proposal (corporation or council), re-emitted by x/group in the transaction that executes it, before `cosmos.group.v1.EventExec`; `proposal_id` from that `EventExec` |
| `END_BLOCK` | Events with `mode` = `EndBlock`: expiry sweeps, epoch boundaries. Also the expiry of an exchange rate, which has no event |

No VPR module emits events at BeginBlock.

###### Event Batches

baseapp adds `msg_index` to every event of a transaction message. The indexer MUST process events per `(tx, msg_index)` batch, in emission order, and end-block events in emission order after the block's transactions. Inside a batch, child events come before the event that carries the entity id (group, bank and de events before `create_corporation`; `mint_trust_units` before `validate_onboarding`), except two trailing cases: the `revoke_accreditation` cascade after `slash_participation_trust_deposit`, and `expire_digest` after `credential_issuance`.

On the signed path an event carries keys and computed values only: the other parameters are in the transaction message (`message.action` gives its type URL). On the proposal path the proposal is pruned after it runs; the `msg` attribute (proto JSON) is then the only record of the parameters. The indexer MUST decode transaction messages and capture proposal messages from `MsgSubmitProposal` when `cosmos.group.v1.EventSubmitProposal` is emitted.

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
| `renew_onboarding` | `MsgRenewOnboarding` | TX, PROPOSAL | `ACCREDITATION` (`onboarding_state` → `PENDING`) | attr `accreditation_id`, `onboarding_fees`, `onboarding_deposit`, `onboarding_funding_account` (when present), `now`; participation: state |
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
| `update_accreditation_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `ac` | msg `keys` and `params` |

The two exchange events never carry `msg`: the node refuses them on the group path, so they always come from a transaction signed by a VS account.

**co**: `/verana.co.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_corporation` | `MsgCreateCorporation` | TX, PROPOSAL | `CORPORATION` created; `VERIFIABLE_SERVICE` created when the message carries a `vid` (the corporation's own entry, no `register_verifiable_service`); `GOVERNANCE_FRAMEWORK_VERSION` 1 and `GOVERNANCE_FRAMEWORK_DOCUMENT` created (no gf event); `GROUP` | attr `corporation_id`, `policy_address`, `accepted_ngf_version`, `vs_id` and `vid` (with a `vid` only), `vs_account` (when given), `gfv_id`, `gfd_id`, `creation_fee` (every creation fee the signer paid), `funding_account` (when `creation_fee` is greater than 0), `now`. `language`, members, decision policy, `doc_url`, `doc_digest_sri`, VS account terms: msg. Group id: preceding `cosmos.group.v1.EventCreateGroup` |
| `update_corporation` | `MsgUpdateCorporation` | TX, PROPOSAL | `CORPORATION` (`vs_id`) | attr `corporation_id`, `former_vs_id` (absent when the corporation had none), `vs_id` |
| `set_sponsor` | `MsgSetSponsor` | PROPOSAL | `CORPORATION` (`sponsor_corporation_id`) | attr `corporation_id`; the sponsor id (0 = cleared): msg `sponsor_corporation_id` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `co` | msg `keys` and `params` |

**cs**: `/verana.cs.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_credential_schema` | `MsgCreateCredentialSchema` | TX, PROPOSAL | `CREDENTIAL_SCHEMA` created | attr `schema_id`, `json_schema`, `creation_fee`, `funding_account` (when `creation_fee` is greater than 0), `now`; `credential_anchoring` only when defaulted. `ecosystem_id` and every other field: msg |
| `update_credential_schema` | `MsgUpdateCredentialSchema` | TX, PROPOSAL | `CREDENTIAL_SCHEMA` | attr `schema_id` and the full post-update values: the five `*_accreditation_validity_period` (days), `presentation_validity_period` (seconds), `verifier_credential_schema_ids` (comma-joined; absent = empty list) |
| `archive_credential_schema` | `MsgArchiveCredentialSchema` | TX, PROPOSAL | `CREDENTIAL_SCHEMA` (`archived`) | attr `schema_id`; direction: msg `archive` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `cs` | msg `keys` and `params` |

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
| `sponsor_could_not_pay` | module call of `MsgRegisterVerifiableService`, `MsgCreateEcosystem`, `MsgStartOnboarding`, `MsgRenewOnboarding`, `MsgRecordCredentialIssuance`, `MsgRecordCredentialPresentation`, `MsgRepaySlash`, `MsgCreateCredentialSchema`, `MsgAddGovernanceFrameworkDocument`, `MsgStoreDigest`, `MsgUpdateVerifiableService` | of the message | `SPONSOR_FAILURE` created | attr `sponsor_corporation_id`, `sponsored_corporation_id`, `msg_type`, `totals` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `de` | msg `keys` and `params` |

The `remaining_spend` carried by `set_vs_account_authorization` is a value at that block and MUST NOT be served later; see [Chain-Proxied Fields](#chain-proxied-fields).

**di**: `/verana.di.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `store_digest` | `MsgStoreDigest` | TX, PROPOSAL | `DIGEST` created (`schema_id` `null`) | attr `digest`, `vs_id`, `creation_fee`, `funding_account` (when `creation_fee` is greater than 0), `expires`, `now` |
| `revoke_digest` | `MsgRevokeDigest` | TX, PROPOSAL | `DIGEST` (`revoked` = `now`) | attr `digest`, `vs_id`, `schema_id`, `accreditation_id` (VS-account path), `now`; revoking corporation: msg `corporation` |
| `expire_digest` | di end-block sweep; module call of `MsgStoreDigest` or `MsgRecordCredentialIssuance` replacing a due entry (trailing after `credential_issuance`) | END_BLOCK, TX, PROPOSAL | `DIGEST` (`swept_height`; already ended at `expires`) | attr `digest`, `vs_id`, `schema_id`, `expires` |
| `expire_digest_skipped` | di end-block sweep, failed delete | END_BLOCK | `DIGEST` (stays stored, ended at `expires`, `swept_height` null) | attr `digest`, `error` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `di` | msg `keys` and `params` |

**ds**: `/verana.ds.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `close_epoch` | td end block, epoch boundary | END_BLOCK | `EPOCH` (payout part) | attr `epoch`, `epoch_blocks`, `skipped`; when not skipped `council_payout`, `foundation_payout`, `burned` and the `*_error` attributes |
| `pay_validator` | td end block, epoch boundary, once per validator | END_BLOCK | `EPOCH`; `VALIDATOR` | attr `epoch`, `validator` (account form), `signed_blocks`, `member_blocks` (see the notes of [List Validator Payouts](#idx-ds-qry-3-list-validator-payouts)), `validator_payout`, `payout_error` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `ds` | msg `keys` and `params`. The indexer is the only reader of ds params: genesis plus these events |

When the payout of an epoch fails as a whole, the ds events of that epoch are discarded and only td `close_epoch.payout_error` remains.

**ec**: `/verana.ec.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_ecosystem` | `MsgCreateEcosystem` | TX, PROPOSAL | `ECOSYSTEM` created; `GOVERNANCE_FRAMEWORK_VERSION` 1 and `GOVERNANCE_FRAMEWORK_DOCUMENT` created (no gf event) | attr `ecosystem_id`, `gfv_id`, `gfd_id`, `creation_fee` (the ecosystem and its first document), `funding_account` (when `creation_fee` is greater than 0), `now`. `vs_id`, `language`, `doc_url`, `doc_digest_sri`: msg. Controller: state owner of that `vs_id` |
| `update_ecosystem` | `MsgUpdateEcosystem` | TX, PROPOSAL | `ECOSYSTEM` (`vs_id`); `ecosystem_vs_history` | attr `ecosystem_id`, `former_vs_id`, `vs_id`, `transition_until`, `now` |
| `archive_ecosystem` | `MsgArchiveEcosystem` | TX, PROPOSAL | `ECOSYSTEM` (`archived`) | attr `ecosystem_id`; direction: msg `archive` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `ec` | msg `keys` and `params` |

**gf**: `/verana.gf.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `add_governance_framework_document` | `MsgAddGovernanceFrameworkDocument` | TX, PROPOSAL | `GOVERNANCE_FRAMEWORK_VERSION` created when new; `GOVERNANCE_FRAMEWORK_DOCUMENT` created, or updated for the same (version, language); `NETWORK_GOVERNANCE` on the network path | attr `gfv_id`, `gfd_id`, `corporation_id` (acting corporation; absent on the network path); `creation_fee` and `funding_account` (when `creation_fee` is greater than 0; the council account on the network path) when a document is created. Subject: state owner of `gfv_id` when indexed, else msg `ecosystem_id` / `network` (neither = the acting corporation). `version`, `doc_language`, `doc_url`, `doc_digest_sri`: msg |
| `increase_active_governance_framework_version` | `MsgIncreaseActiveGovernanceFrameworkVersion` (corporation or ecosystem subject) | TX, PROPOSAL | `GOVERNANCE_FRAMEWORK_VERSION` (`active_since`); `CORPORATION` or `ECOSYSTEM` (`active_version`, `acceptance_deadline`) | attr `corporation_id`, `ecosystem_id` (ecosystem subject), `gfv_id`, `version`, `active_since`, `acceptance_deadline`. The indexer keeps `acceptance_deadline` per version |
| same type, attr `network` = `true` | same message, network path | PROPOSAL | `GOVERNANCE_FRAMEWORK_VERSION` (`active_since`); `NETWORK_GOVERNANCE` (`ngf_acceptance_deadline`) | attr `network`, `gfv_id`, `version`, `active_since`, `acceptance_deadline` |
| `accept_governance_framework_version` | `MsgAcceptGovernanceFrameworkVersion` | TX, PROPOSAL | network: `CORPORATION` (`accepted_ngf_version`); ecosystem: `ECOSYSTEM_ACCEPTANCE` upserted (`accepted` = `now`) | attr `corporation_id`, `network` or `ecosystem_id`, `version`, `now` |
| `accept_corporation_governance_framework` | `MsgAcceptCorporationGovernanceFramework` | TX, PROPOSAL | `DELEGATE_AUTHORIZATION` (`accepted_cgf_version`) | attr `corporation_id`, `signer` (the delegate), `version`, `now`; key (`corporation_id`, `signer`). `signer` is emitted as signed (either bech32 case) and is matched to `delegate` by decoded address bytes |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `gf` | msg `keys` and `params` |

**poa**: `/verana.poa.v1.`, no `module` attribute

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `add_validator` | `MsgAddValidator` | PROPOSAL | `VALIDATOR` added | attr `validator` (account as written in the message), `tokens`. Preceded by the staking `create_validator` events (valoper) |
| `remove_validator` | `MsgRemoveValidator` (council); `MsgSelfRemoveValidator` (the validator corporation's own proposal) | PROPOSAL | `VALIDATOR` removed (unbonding starts) | attr `validator`, `tokens`. The source is told apart by the decoded message |

**td**: `/verana.td.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `mint_trust_units` | module call of `MsgValidateOnboarding`, `MsgRecordCredentialIssuance`, `MsgRecordCredentialPresentation` | of the message | `TRUST_DEPOSIT` and `PARTICIPATION_TRUST_DEPOSIT` (`tu`, `fiat_cost` +; created when absent) | attr `corporation_id`, `vs_id`, `schema_id`, `role`, `amount`, `minted_tu`, `minted_fiat`, `tu_peg_value` |
| `slash_trust_deposit` | `MsgSlashTrustDeposit` | PROPOSAL | `TRUST_DEPOSIT` | attr `corporation_id`, `tu_amount`, `fiat_amount`, `exclude`, `now` |
| `repay_slash` | `MsgRepaySlash` | TX, PROPOSAL | `TRUST_DEPOSIT`; `PARTICIPATION_TRUST_DEPOSIT` (participation form); `ECOSYSTEM_BAR` when `bar_change` is present | attr `corporation_id`, `vs_id` + `schema_id` + `role` (participation form), `debt_tu`, `debt_fiat`, `repay_amount` + `funding_account` (amount > 0), `ecosystem_id` + `bar_change`, `now` |
| `set_corporation_exclusion` | `MsgSetCorporationExclusion` | PROPOSAL | `TRUST_DEPOSIT` (`excluded`; created when absent) | attr `corporation_id`, `excluded`, `now` |
| `close_epoch` | td end block, once per ended epoch (several per block when catching up) | END_BLOCK | `EPOCH`; `MODULE_PARAMS` `td` when `applied_tu_decay_rate` is present | attr `epoch`, `tu_peg_value`, `tu_decay_rate`, `applied_tu_decay_rate`, `payout_error`, `network_gas_price_native`, `network_gas_price_native_target`, `network_gas_price_error` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `td` | msg `keys` and `params`: the named keys only (all when it carries no `keys`); a named `tu_decay_rate` as the pending rate (a message without `keys` carries the rate in force); attr `pending_tu_decay_rate` when a pending rate is stored |

Epochs are keyed by `epoch`, not by block. Peg value, applied decay rate, gas price and payouts are taken from these events and never recomputed.

**vs**: `/verana.vs.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `register_verifiable_service` | `MsgRegisterVerifiableService` | TX, PROPOSAL | `VERIFIABLE_SERVICE` created; `vid_history` | attr `vs_id`, `vid`, `corporation_id`, `vs_account`, `creation_fee`, `funding_account` (when `creation_fee` is greater than 0), `now`. `vs_account_msg_types`, `vs_account_spend_limit`, `vs_account_fee_spend_limit`, `vs_account_period`: msg |
| `update_verifiable_service` | `MsgUpdateVerifiableService` | TX, PROPOSAL | `VERIFIABLE_SERVICE` (`vs_account`, terms, `reserved_vid`) | attr `vs_id`, `vs_account` (absent when the entry has none after the message), `former_reserved_vid` and `reserved_vid` when the reserved identifier changed (each absent when empty), `creation_fee` and `funding_account` (when `creation_fee` is greater than 0) when a new one is reserved, `now`; terms: msg; corporation: state |
| `rotate_verifiable_identifier` | `MsgRotateVerifiableIdentifier` | PROPOSAL | `VERIFIABLE_SERVICE` (`vid`; `reserved_vid` = `former`); `vid_history` | attr `vs_id`, `former`, `vid`, `transition_until`, `now` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `vs` | msg `keys` and `params` |

**xr**: `/verana.xr.v1.`

| Event | Source | Origin | Entities affected | Entity key and values |
| --- | --- | --- | --- | --- |
| `create_exchange_rate` | `MsgCreateExchangeRate` | PROPOSAL | `EXCHANGE_RATE` created (`state` false) | attr `xr_id`, `updated`, `expires`, `anchor_epoch`; pair, `rate` (also `anchor_rate`), `rate_scale`, `validity_duration`: msg |
| `update_exchange_rate` | `MsgUpdateExchangeRate` | TX; PROPOSAL (with `msg`) when the feeder is a group policy | `EXCHANGE_RATE` (`rate`, `anchor_rate`, `anchor_epoch`, `updated`, `expires`; `expired` and `usable` when they change) | attr `xr_id`, `anchor_rate`, `anchor_epoch`, `updated`, `expires`; `rate`, `rate_scale` and the feeder (`signer`): msg |
| `set_exchange_rate_state` | `MsgSetExchangeRateState` | PROPOSAL | `EXCHANGE_RATE` (`state`; `usable` when it changes) | attr `xr_id`; value: msg `state` |
| `grant_exchange_rate_authorization` | `MsgGrantExchangeRateAuthorization` | PROPOSAL | `EXCHANGE_RATE_AUTHORIZATION` created or replaced | attr `xr_id`, `feeder`; `expiration`, `min_interval`, `max_deviation_bps`: msg |
| `revoke_exchange_rate_authorization` | `MsgRevokeExchangeRateAuthorization` | PROPOSAL | `EXCHANGE_RATE_AUTHORIZATION` deleted | attr `xr_id`, `feeder` |
| `rescale_exchange_rate` | `MsgRescaleExchangeRate` | PROPOSAL | `EXCHANGE_RATE` (`rate_scale`, `rate`, `anchor_rate`) | attr `xr_id`, `former_rate_scale`, `rate_scale`, `rate`, `anchor_rate` |
| `update_module_parameters` | `MsgUpdateParams` | PROPOSAL | `MODULE_PARAMS` `xr` | msg `keys` and `params` |
| (none) | Block time reaching the rate's `expires` | END_BLOCK | `EXCHANGE_RATE` (`expired`; `usable` when it changes) | state `xr_id`, `expires` |

x/xr emits no event when a rate expires. The indexer produces an item for it, on the `EXCHANGE_RATE` entity, at the end of the first block whose block time is at or after the rate's `expires` as stored at the end of that block: once per stored value of `expires`, and none for a value already reached when the rate is seeded from genesis. The item has `origin` `END_BLOCK`, `event` null, `attributes` `{}` and `changes` `{ "expired": true }`, with `"usable": false` added when `state` is `true`. The expiry items of a block come after its end-block events, one per rate, in `xr_id` order. They are linked to no entry and to no corporation, so they are network-scope events ([Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events)).

On every other item of a rate, "`expired` and `usable` when they change" compares their values after the item with those before it, `expired` being evaluated both times at the block time of the item's block. An update whose block time is at or after the previous `expires` therefore carries `"expired": false` and `"usable": true`, even when no expiry item came before it, as when the update falls in the block where that `expires` is reached.

**SDK events the indexer consumes**

| Event | Use |
| --- | --- |
| `message` (`action`, `sender`, `module`) | Top-level message of a `msg_index`. Absent for inner messages |
| `cosmos.group.v1.EventCreateGroup`, `EventCreateGroupPolicy`, `EventUpdateGroup`, `EventUpdateGroupPolicy`, `EventSubmitProposal`, `EventVote`, `EventWithdrawProposal`, `EventExec`, `EventProposalPruned`, `EventTallyError`, `EventLeaveGroup` | Corporation and council groups, proposals, votes. Attribute values are JSON-encoded (quoted numbers and enums). Member lists and proposal messages are only in the transaction messages; votes are in `MsgVote`, plus the implicit `VOTE_OPTION_YES` votes of the proposers of a `MsgSubmitProposal` with `EXEC_TRY` (one per entry of `proposers`, each with its `EventVote`). Items: `EventCreateGroup`, `EventUpdateGroup`, `EventCreateGroupPolicy`, `EventUpdateGroupPolicy` and `EventLeaveGroup` produce `GROUP` items (key `group_id`); `EventSubmitProposal`, `EventVote`, `EventWithdrawProposal`, `EventExec`, `EventProposalPruned` and `EventTallyError` produce `GROUP_PROPOSAL` items (key `proposal_id`); corporation and council groups only. `create_corporation` is preceded by `EventCreateGroup`, `EventCreateGroupPolicy`, `EventUpdateGroup` and `EventUpdateGroupPolicy` |
| x/feegrant `set_feegrant`, `revoke_feegrant`, `use_feegrant`, `update_feegrant` (`granter`, `grantee`) | Presence of the x/feegrant allowance behind a `FeeGrant`, and the only signal of a sponsorship fee allowance (`covers_fees`: granter = sponsor policy, grantee = sponsored policy). `revoke_feegrant` followed by `use_feegrant` for the same pair in a transaction's fee events marks an exhausted allowance. A `revoke_feegrant` or `set_feegrant` with no de event can also come from a granter's own x/feegrant message, which the node does not refuse; such an event changes `allowance_present` only |
| `tx` (`fee`, `fee_payer`) | Network fee of a transaction and who paid it: signer, fee-granter corporation or sponsor policy. Fees go to the `ds` module account. Served by [List Fee Payments](#idx-de-qry-7-list-fee-payments) for the transactions that name a fee granter |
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
| Time expiry with no sweep: delegate authorizations, sponsorships, fee grants, exchange-rate authorizations, exchange rates, GF acceptance deadlines | Inferred from the stored time and the block time (`expired`, `in_grace`). The expiry of an exchange rate also produces one `END_BLOCK` item ([Event table](#event-table), xr) |
| Due accreditations and digests before their sweep | Inferred, see [Deleted and Expired Entries](#deleted-and-expired-entries) |
| `ParticipationTrustDeposit` deletion | Inferred from the emptiness test of [Deleted and Expired Entries](#deleted-and-expired-entries), rule 3 |
| Creations carried by a parent event: the corporation's own `VerifiableService` entry, initial GF version and document of a corporation or ecosystem, `REVOCABLE_DIGEST` digest entries of `credential_issuance`, participation deposits (start onboarding, root and self create, first mint, exclusion), `TrustDeposit` entries (first mint, exclusion), schema `root_accreditation_ids`, `EcosystemBar` entries | Inferred from the parent event in the table. A `credential_issuance` creates a digest only when no live entry exists, which the indexer MUST check itself |
| Corporation `active_version`, `acceptance_deadline`, `accepted_ngf_version`, and the sponsor cleared by a revoked sponsorship | From the gf and de events listed above |
| Group membership | From the decoded `MsgUpdateGroupMembers` (transaction or captured proposal), the `MsgCreateCorporation` members and `EventLeaveGroup` (`address`); `EventUpdateGroup` carries no member list |
| x/group proposal status: accepted or rejected by the end blocker after `voting_period_end`; aborted when the policy is updated | Inferred, see [List Proposals](#idx-gr-qry-3-list-proposals) (`status`) |
| Genesis state of every module | Seeded with origin `GENESIS` |

##### Membership by Verifiable Service Entry

Filters by `vs_ids`, `vids` (resolved to entries at the event's block) and `vs_accounts` (resolved to the entries whose `vs_account` is one of them at the event's block or at the block before) select the events and entities linked to those entries. Membership is evaluated at the block of the event; ownership of an entry never changes.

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
| Exchange rates, epochs, distribution, module params, network governance framework, council group, validators | None, and no corporation: network scope |

A row that links an event to the entries of a corporation also links it to that corporation. This matters when the corporation owns no entry: one created without a `vid` owns none until it registers one ([Corporation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation)). Those of its events linked to no entry, such as its creation, then have `vs_ids` `[]` and `network` `false`, and reach a subscriber through `corporation_id`, `corporation_ids` and `accounts`. Network-scope events are those linked to no entry and to no corporation.

##### Chain-Proxied Fields

Running balances change with no event: the node computes each debit and cycle reset when a message runs ([AUTHZ-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-1-delegate-authorization-checks), [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks), [FUND-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-1-debit)), and x/feegrant does so when a fee is paid. The indexer serves them from the node rather than re-computing them, so that the value served is the one the node acts on. It serves them by querying the node at the response block, on the routes below only, passing the height in the `x-cosmos-block-height` header.

| Field | Entity | Route |
| --- | --- | --- |
| `budget` (`spend_limit`, `remaining_spend`, `expiration`) | `VerifiableService` | `GET /vs/v1/get?id={vs_id}` (the node shows a finished cycle as reset) |
| `remaining_spend`; `expiration` when `period` is set | `DelegateAuthorization` | `GET /de/v1/authz/get?corporation_id={corporation_id}&delegate={delegate}` (the node shows a finished cycle as reset) |
| `remaining_spend`; `expiration` when `period` is set | `Sponsorship` | `GET /de/v1/sponsorship/get?sponsor_corporation_id={id}&sponsored_corporation_id={id}` (the node shows a finished cycle as reset) |
| `allowance` (the x/feegrant allowance object) | `FeeGrant` | `GET /cosmos/feegrant/v1beta1/allowance/{granter}/{grantee}`, granter = the grantor corporation's `policy_address` |
| beneficiaries | [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries) | `GET /ac/v1/beneficiaries` |
| `members_without_validator`, `validators_without_seat` | Council ([Get Council](#idx-council-qry-1-get-council)) | `GET /poa/v1/council` (the node reads each validator's bonded status and tokens) |
| `spendable_balance` | `Corporation` | `GET /cosmos/bank/v1beta1/spendable_balances/{policy_address}`, every page |
| `spendable_balance` of `funding_account` and `fee_payer` | [Check VS Account Message](#idx-vs-qry-6-check-vs-account-message) | `GET /cosmos/bank/v1beta1/spendable_balances/{address}/by_denom?denom={denom}`, one denom per call |

When the node cannot answer for that block (state pruned, node unreachable) or holds no such entry at that block, the field is `null` and the response is still HTTP 200; [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries) states its own NotFound case. Proxied datetimes keep the node's rendering, sub-second part included ([Datetime](#datetime)). The budget, delegate authorization and sponsorship rows serve the values the node shows, which the VPR requires to be those that the reset of a finished cycle would leave ([Identifier conventions](https://verana-labs.github.io/verifiable-trust-vpr-spec/#identifier-conventions), renewing balances in queries); the indexer recomputes no cycle. The terms of a grant (`spend_limit`, `period`, `msg_types`) are indexed from events, and the grant's own fields serve them as indexed. Besides the terms inside a fee grant's proxied `allowance`, the one term also served proxied is `budget.spend_limit` (row above): it is the node's copy of the entry's indexed `spend_limit`, written by the node whenever that term changes: the two are equal. [Check VS Account Message](#idx-vs-qry-6-check-vs-account-message) reads them as the next message would find them at T, with the cycle resets of the VPR applied ([AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) step 5, [FUND-CHECK](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-funding-account-resolution), the periodic reset of x/feegrant): the budget as the node shows it, `available_spend` of the sponsorship ([Get Sponsorship](#idx-de-qry-4-get-sponsorship)) and `available_fee_spend` of the fee grant ([List Fee Grants](#idx-de-qry-3-list-fee-grants)); the proxied fields themselves keep the rule above. ds has no query service: its counters are not served. Note: VPR open point, verifiable-trust-vpr-spec#203 item 8.

Deployment requirement: an indexer that serves proxied fields or Find Beneficiaries for past blocks MUST query a node that keeps state for those blocks (an archive node). Without one, these fields are `null` for any block the node no longer holds.

### Verifiable Service methods

A [VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice) entry registers one identifier (`vid`) for one corporation, which never changes. `Corporation`, `Ecosystem` and `Accreditation` entries reference it by `vs_id`. The chain stores the current `vid` and the reserved one only; the indexer keeps every identifier that has been the `vid` of an entry, with its transition window, as defined in [Identifier History and Matching](#identifier-history-and-matching). Verifiable service entries are never deleted.

The `VerifiableService` object returned by these methods carries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `corporation_id` | string | Owner, never changed |
| `vid` | string | Current identifier at the response block |
| `reserved_vid` | string \| null | The identifier the entry holds in reserve, which its next rotation gives it or its last rotation took from it; `null` when none. A string is held by at most one entry, as its `vid` or as its `reserved_vid` ([VID ownership](https://verana-labs.github.io/verifiable-trust-vpr-spec/#vid-ownership)). A rotation keeps the former `vid` as the entry's `reserved_vid`. Once the entry clears or replaces its `reserved_vid`, another entry can take the string at once. While the window of the former holder is open, a lookup by the string returns the former holder, and also the new one when the string is its `vid` ([Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service)). `reserved_vid` gives the entry no standing: no lookup, filter or match of this document reads it ([VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice)) |
| `vs_account` | string | The VS account, `""` when none |
| `msg_types` | enum[] | `MsgType` names the VS account may execute (`MSG_TYPE_RECORD_CREDENTIAL_ISSUANCE`, …), `[]` when none |
| `period` | duration \| null | Cycle of the operation budget |
| `spend_limit` | [Coin](#coin)[] | The operation budget limit of `vs_account`, per `period` or in total without one; `[]` when none |
| `fee_spend_limit` | [Coin](#coin)[] | The entry's contribution to the fee allowance of `vs_account` |
| `created` | timestamp | Registration time |
| `modified` | timestamp | *(indexer-computed)* Block time of the latest [ActivityItem](#activityitem) of the entry (`entity_type` `VERIFIABLE_SERVICE`) at or before the response block; `created` when there is none |
| `creation_fee` | [Coin](#coin) \| null | *(indexer-computed)* Creation fee paid at registration, from the `creation_fee` attribute of `register_verifiable_service`; `null` for an entry seeded from genesis, and for a corporation's own entry registered by `create_corporation`, whose fee is in the corporation's `creation_fee` |
| `corporation_identifier` | boolean | *(indexer-computed)* `true` when the entry is the `vs_id` of its owner `Corporation` at the response block |
| `ecosystem_ids` | string[] | *(indexer-computed)* Ecosystems whose `vs_id` is this entry at the response block |
| `former_vids` | object[] | *(indexer-computed)* The entry's former identifiers whose transition window is open at the response block: the `vid_history` rows of the entry with `replaced_at` set and `transition_until` after the response block's time, each with `vid`, `acquired_at`, `acquired_height`, `replaced_at`, `replaced_height`, `transition_until`; newest first |
| `roles` | object[] | *(indexer-computed)* One item per live [ParticipationTrustDeposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#participationtrustdeposit) of the entry at the response block: `schema_id`, `ecosystem_id`, `role` (`AccreditationRole` name), `accreditation_ids` (as stored on chain); ordered by `schema_id`, then `role` |
| `budget` | object \| null | *(proxied)* The entry's [VsAccountBudget](https://verana-labs.github.io/verifiable-trust-vpr-spec/#vsaccountbudget) (`vs_id`, `spend_limit`, `remaining_spend`, `expiration`), see [Chain-Proxied Fields](#chain-proxied-fields); `null` when the entry has no budget or the node cannot answer for the response block |
| `fee_allowance` | [FeeGrant](#idx-de-qry-3-list-fee-grants) \| null | *(indexer-computed)* The live `FeeGrant` of `kind` `VS_ACCOUNT` keyed (`corporation_id`, `vs_account`) at the response block, as [List Fee Grants](#idx-de-qry-3-list-fee-grants) returns it, `vs_ids`, `allowance` and `available_fee_spend` included. The entries of the corporation that share this `vs_account` share the grant: its `spend_limit` is the sum of their `fee_spend_limit`, and `vs_ids` lists those that contribute. `null` when `vs_account` is `""` or no such grant is live |
| `issued` | number | *(indexer-computed)* `credential_issuance` records whose issuer entry is this entry: the record's `issuer_vs_id`, or the `vs_id` of its `issuer_accreditation_id` (the `issuer` of [Get Exchange Record](#idx-ex-qry-1-get-exchange-record)) |
| `verified` | number | *(indexer-computed)* `credential_presentation` records whose verifier entry is this entry: the record's `verifier_vs_id`, or the `vs_id` of its `verifier_accreditation_id` (the `verifier` of [Get Exchange Record](#idx-ex-qry-1-get-exchange-record)) |
| `resolved_names` | object | *(indexer-computed)* The [resolved names](#resolved-names) of the entry at the response block, an object with the names and `trusted` |
| `trust_data` | object | Present only when requested, see [`trust_data` query parameter](#trust_data-query-parameter) and [VT Summary Envelope](#vt-summary-envelope) |

`issued` and `verified` count every record at or before the response block, as the counters of [Standard List Filters](#standard-list-filters) do, entry-less issuers and verifiers included. Each event carries exactly one of its two issuer references, and a presentation exactly one of its two verifier references, so a record counts for one entry.

Sources of the on-chain fields:

- `register_verifiable_service`: `id` = `vs_id`, `corporation_id`, `vid`, `vs_account` (absent = `""`), `created` = `now`, `reserved_vid` `null`. When the decoded message's `vs_account_msg_types` is non-empty, `msg_types` = `vs_account_msg_types`, `spend_limit` = `vs_account_spend_limit`, `fee_spend_limit` = `vs_account_fee_spend_limit`, `period` = `vs_account_period`; otherwise `[]`, `[]`, `[]`, `null`.
- `create_corporation` with a `vid`: the corporation's own entry, which emits no `register_verifiable_service`. Same rules with `vs_id`, `corporation_id`, `vid`, `vs_account`, `now` from the event and the configuration from the decoded `MsgCreateCorporation` (`vs_account_msg_types`, `vs_account_spend_limit`, `vs_account_fee_spend_limit`, `vs_account_period`). Note: VPR open point, verifiable-trust-vpr-spec#204 item 17.
- `update_verifiable_service`: `vs_account` = the attribute, the entry's account after the message (absent = `""`). The configuration follows the decoded message ([MOD-VS-MSG-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-vs-msg-2-update-verifiable-service)): with `vs_account_msg_types`, it is replaced by the message's, `spend_limit` included; with `vs_account` alone, it is cleared (`[]`, `[]`, `[]`, `null`); otherwise it is unchanged. When `vs_account` is `""` after the message, as with `clear_vs_account` true, the configuration is cleared: an entry has no configuration without a VS account. Note: node deviation, [MOD-VS-MSG-2]: the node at the pinned commit has no `clear_vs_account`, and clears the VS account and its configuration when the message gives no `vs_account`; verana-labs/verana-node#169 closes the difference. The event has no `corporation_id`: the owner is the indexed owner of `vs_id`. When the event carries `former_reserved_vid` or `reserved_vid`, `reserved_vid` = the `reserved_vid` attribute, `null` when absent (released).
- `rotate_verifiable_identifier`: `vid` = the attribute `vid`, `reserved_vid` = `former`; the `vid_history` rows per [Identifier history](#identifier-history).
- Genesis `verifiable_services[]`: every field as exported, `created` included; `spend_limit` from the entry's row of `vs_account_budgets[]`, `[]` when it has none. Note: VPR open point, verifiable-trust-vpr-spec#203 item 11.

The `remaining_spend` that `set_vs_account_authorization` carries is not served (see [Chain-Proxied Fields](#chain-proxied-fields)).

#### [IDX-VS-QRY-1] Get Verifiable Service

`GET /v5/verifiable-service/get/{id}`, `GET /v5/verifiable-service/get?vid=`

Retrieve one verifiable service entry by its id, or by an identifier string. By identifier, the method returns the entry whose current `vid` is the string and every entry for which the string is a former identifier still inside its transition window: during a window, one string can identify several entries, and the entry that holds it can also be listed, for an earlier period, among the former holders. Holding the string as `reserved_vid` adds no match: an entry that holds it in reserve is returned only as a former holder whose window is open. *Aligned with VPR [[MOD-VS-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-vs-qry-1-get-verifiable-service).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | conditional | The entry id. Exactly one of `id` and `vid` |
| `vid` (query) | string | conditional | An identifier string, URL-encoded, compared exactly as stored. Exactly one of `id` and `vid` |
| `trust_data` (query) | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` (query) | enum[] | no | Sections added to `trust_data`, see [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` (query) | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

**Response by id:** `{ verifiable_service: VerifiableService, block_height }`.

**Response by `vid`:** `{ verifiable_service: VerifiableService | null, former_holders: VidMatch[], block_height }`:

- `verifiable_service`: the entry whose current `vid` is the string at the response block (match `CURRENT` of the [DID lookup](#did-lookup)), or `null`;
- `former_holders`: every [VidMatch](#did-lookup) with `match` `FORMER` at the response block, newest `replaced_at` first.

A former identifier whose window has closed matches nothing here; [Get Identifier History](#idx-vs-qry-5-get-identifier-history) returns it.

**Errors:** 400 when both or neither of `id` and `vid` are given, or `id` is `0`. 404 when no entry has that id at the response block, or when the string is neither the current `vid` of an entry nor a former identifier still inside its transition window. Holding it as `reserved_vid` does not count.

**Example.** `GET /v5/verifiable-service/get/7` with `At-Block-Height: 12001`:

```json
{
  "verifiable_service": {
    "id": "7",
    "corporation_id": "4",
    "vid": "did:web:zenith.demos.testnet.verana.network",
    "reserved_vid": "did:web:zenith-repairs.demos.testnet.verana.network",
    "vs_account": "verana17kn24tgq6jqrq72tdzqmtudgf07vvfvkmfmmlk",
    "msg_types": ["MSG_TYPE_RECORD_CREDENTIAL_ISSUANCE"],
    "period": null,
    "spend_limit": [],
    "fee_spend_limit": [],
    "created": "2026-12-01T06:40:00Z",
    "modified": "2026-12-01T13:53:20Z",
    "creation_fee": { "denom": "uvna", "amount": "0" },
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
    "budget": null,
    "fee_allowance": null,
    "issued": 1,
    "verified": 0,
    "resolved_names": {
      "service_name": "Zenith Repairs",
      "controller_name": "Zenith Repairs",
      "controller_kind": "ORGANIZATION",
      "trusted": true
    }
  },
  "block_height": "12001"
}
```

`GET /v5/verifiable-service/get?vid=did%3Aweb%3Azenith-repairs.demos.testnet.verana.network` with `At-Block-Height: 12001`: the string is the current `vid` of no entry. Entry 7, which holds it as `reserved_vid`, is its one former holder inside its window.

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
| `q` | string | no | Text search on the [resolved names](#resolved-names) and the identifier of the entry, as defined there |
| `trusted` | boolean | no | Filter on the trust result of the entry's current identifier, see the [`trusted` filter](#trust_data-query-parameter) |
| `modified_after` | timestamp | no | Entries whose `modified` is strictly after this time |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

Filters combine with AND and are evaluated at the response block. Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** `{ verifiable_services: VerifiableService[], block_height }`, each as in [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service).

**Errors:** 400 on an unknown `msg_type`, or `include_former` without `vid`.

#### [IDX-VS-QRY-3] Get Verifiable Service History

`GET /v5/verifiable-service/history/{id}`

Retrieve the activity timeline of a verifiable service entry, newest first. Budget cycle resets and debits emit no event and are not part of the history. *Indexer-specific.*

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
      "msg_type": null,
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
        "reserved_vid": "did:web:zenith-repairs.demos.testnet.verana.network",
        "modified": "2026-12-01T13:53:20Z"
      },
      "previous": {
        "vid": "did:web:zenith-repairs.demos.testnet.verana.network",
        "reserved_vid": "did:web:zenith.demos.testnet.verana.network",
        "modified": "2026-12-01T06:40:00Z"
      }
    }
  ]
}
```

#### [IDX-VS-QRY-4] Get Verifiable Service Params

`GET /v5/verifiable-service/params`

Retrieve the vs module parameters in force at the response block. *Aligned with VPR [[MOD-VS-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-vs-qry-3-list-module-parameters).*

(No method-specific parameters.)

**Response:** `{ params: { vs_creation_fee, vid_rotation_max_transition, vs_max_published_credentials, vs_max_document_size }, block_height }`. `vs_creation_fee` is a decimal string in minor units of `main_fiat_currency`; `vid_rotation_max_transition` is `"<seconds>s"`; `vs_max_published_credentials` and `vs_max_document_size` are numbers, the second in bytes, or `null` for a node that has no such parameter. Note: node deviation, [MOD-VS-QRY-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-vs-qry-3-list-module-parameters): the node at the pinned commit has neither `vs_max_published_credentials` nor `vs_max_document_size`, so both are `null`; verana-labs/verana-node#169 has both, and refuses a genesis without them. Source: genesis, then each (`vs`, `update_module_parameters`) event: the parameters named in its decoded message's `keys` (all of them when it carries no `keys`) take their values from its `params`. A parameter that neither the genesis nor such an event has carried is `null`.

#### [IDX-VS-QRY-5] Get Identifier History

`GET /v5/verifiable-service/identifier-history`

Retrieve the `vid_history` rows of one identifier string (every entry whose `vid` it has been) or of one entry (every string that has been its `vid`), with acquisition, replacement and transition windows, closed windows included. This is the record trust resolution matches credentials against ([Matching per credential](#matching-per-credential)). *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vid` | string | conditional | An identifier string, compared exactly. Exactly one of `vid` and `vs_id` |
| `vs_id` | uint64 | conditional | An entry. Exactly one of `vid` and `vs_id` |

**Response:** `{ rows: IdentifierHistoryRow[], block_height }`, ordered by `acquired_height` ascending, then `vs_id`, then event order. A string that was the `vid` of an entry twice has one row per period. Every row known at the response block is returned; the result is not paginated (a string or an entry has few rows). Each row carries the fields of [Identifier history](#identifier-history) (`vid`, `vs_id`, `acquired_at`, `acquired_height`, `replaced_at`, `replaced_height`, `transition_until`) plus:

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

#### [IDX-VS-QRY-6] Check VS Account Message

`GET /v5/verifiable-service/check`

Answer whether a message that the VS account of a verifiable service entry signs would pass the checks the VPR makes on it, and what it would debit, before the account sends it. The message is evaluated at the response block H and its time T, as the only message of a transaction signed by `VerifiableService[vs_id].vs_account` for the owner of `vs_id`, the corporation `co`. The answer is advisory: the transaction runs at a later block. *Indexer-specific.*

The messages are those a VS account may execute ([VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice) `msg_types`):

| `msg_type` | Message | Named below |
| --- | --- | --- |
| `MSG_TYPE_RECORD_CREDENTIAL_ISSUANCE` | [[MOD-AC-MSG-10]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance) | Issuance |
| `MSG_TYPE_RECORD_CREDENTIAL_PRESENTATION` | [[MOD-AC-MSG-16]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation) | Presentation |
| `MSG_TYPE_VALIDATE_ONBOARDING` | [[MOD-AC-MSG-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-validate-onboarding) | Validation |
| `MSG_TYPE_STORE_DIGEST` | [[MOD-DI-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-1-store-digest) | Store |
| `MSG_TYPE_REVOKE_DIGEST` | [[MOD-DI-MSG-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-2-revoke-digest) | Revoke |
| `MSG_TYPE_TRIGGER_RESOLVER` | [[MOD-AC-MSG-15]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-15-trigger-resolver) | Trigger |

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_id` | uint64 | yes | The entry whose VS account signs. The message acts in the context of this entry, except Revoke without `accreditation_id` (below). The method answers for this entry only: a VS account shared by several entries is checked once per entry |
| `msg_type` | enum | yes | One of the six `MsgType` names above |
| `schema_id` | uint64 | conditional | Issuance, Presentation: the schema of the credential. Required for them |
| `issuer_accreditation_id` | uint64 | conditional | Issuance: the `ISSUER` entry of `vs_id` for the schema. Presentation: the issuer reference, an `ISSUER` entry. Issuance and Presentation take exactly one of `issuer_accreditation_id` and `issuer_vs_id` |
| `issuer_vs_id` | uint64 | conditional | Issuance: `vs_id` itself, the issuer acting without an entry. Presentation: the issuer reference, the issuer's service entry |
| `verifier_accreditation_id` | uint64 | conditional | Presentation: the `VERIFIER` entry of `vs_id` for the schema. Presentation takes exactly one of `verifier_accreditation_id` and `verifier_vs_id` |
| `verifier_vs_id` | uint64 | conditional | Presentation: `vs_id` itself, the verifier acting without an entry |
| `vua_issuer_accreditation_id` | uint64 | no | Issuance, Presentation: the entry that receives the Verifiable User Agent reward |
| `credential_digest` | string | no | Issuance: the credential digest, standard base64, percent-encoded ([Bytes and digests](#bytes-and-digests)). It serves the `Digest` part of `REFERENCE_MISMATCH`; without it that part is skipped, not listed in `unevaluated`. Unlike `anchored`, its absence does not say that the message carries no digest |
| `anchored` | boolean | no | Presentation: the message carries a `presentation_digest` ([[MOD-AC-MSG-16-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-1-record-credential-presentation-parameters)). Default `false` |
| `id` | uint64 | conditional | Validation: the applicant entry, required. Trigger: the `id` form, the entry whose identifier is resolved again; without it, the `vs_id` form for `vs_id` |
| `digest` | string | conditional | Revoke, Store: the digest, standard base64, percent-encoded. Required for Revoke. For Store it tells whether the message creates an entry and pays the creation fee (below) |
| `accreditation_id` | uint64 | no | Revoke: the entry of `vs_id` in whose context the VS account acts ([[MOD-DI-MSG-2-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-2-1-revoke-digest-method-parameters)) |
| `gas_limit` | uint64 | no | The gas limit of the transaction. Without it, the network fee is not evaluated |
| `fee_granted` | boolean | no | The transaction names `co.policy_address` as fee `granter` ([AUTHZ-CHECK-4](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-4-vs-account-fee-grant-checks)). Default `false` |

**Evaluation.** Each check of the [reason table](#check-vs-account-message-reasons) is the VPR check it names, made at T on the indexed state at H, with the proxied values read as [Chain-Proxied Fields](#chain-proxied-fields) states. `co` is the owner of `vs_id`, so the registration check of [AUTHZ-CHECK-5](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-5-corporation-registration-check) holds; the [GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance) it runs gives `NGF_BLOCKED`. The authorization checks of [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) and [AUTHZ-CHECK-4](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-4-vs-account-fee-grant-checks) run on `vs` = `VerifiableService[vs_id]`, with the primary entry `perm`:

- Issuance: the entry `issuer_accreditation_id`, or none with `issuer_vs_id`;
- Presentation: the entry `verifier_accreditation_id`, or none with `verifier_vs_id`;
- Validation: the validator entry of `id` ([[MOD-AC-MSG-3-2-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-1-validate-onboarding-basic-checks));
- Store: none;
- Revoke: the entry `accreditation_id`, or none. Without `accreditation_id` the message acts in the context of the entry `d.vs_id` of the `Digest` entry d of `digest` ([[MOD-DI-MSG-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-2-2-revoke-digest-precondition-checks)): `vs` is `VerifiableService[d.vs_id]`, whose terms the authorization checks read, and it passes when that entry belongs to `co` and has the `vs_account` of `vs_id`; with no live `Digest` entry, `vs` stays `VerifiableService[vs_id]`;
- Trigger: none in the `vs_id` form. In the `id` form, the entry `id` when its `vs_id` is `vs_id` (Path 1), else the first `active` entry of `vs_id` met on the walk of Path 3 from `id` ([[MOD-AC-MSG-15-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-15-2-2-trigger-resolver-authorization-checks)).

The predicates `ngf_ok`, `bar_ok`, `eco_ok`, `w_active` and `o_clear` are those of [Available Actions Semantics](#available-actions-semantics), with `co` for X and, for Validation, the entry `id` for E.

**Fees and debit.** For Issuance and Presentation, the method computes the amounts of [[MOD-AC-MSG-17-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-17-3-settle-exchange-fees-fee-checks):

1. The beneficiaries are those [Find Beneficiaries](#idx-ac-qry-4-find-beneficiaries) returns at H for `schema_id`, `verification` (`false` for Issuance, `true` for Presentation) and the issuer and verifier references given, proxied from the node.
2. `trust_fees` is the sum, over the beneficiaries, of their `issuance_fees` (Issuance) or `verification_fees` (Presentation), each multiplied by 1 − the discount and rounded down per share, as the node settles it, in the schema's pricing asset: the `total_beneficiary_fees` of [[MOD-AC-MSG-17-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-17-3-settle-exchange-fees-fee-checks) step 1. The discount is the `issuance_fee_discount` of the entry `issuer_accreditation_id` for Issuance, the `verification_fee_discount` of the entry `verifier_accreditation_id` for Presentation, and 0 for a party without an entry.
3. `debit` is, per denom, the totals that [[MOD-AC-MSG-17-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-17-3-settle-exchange-fees-fee-checks) requires the funding account to cover, each share rounded as there: under (`COIN`, `uvna`) pricing, the fees, the payer's deposit and the Verifiable User Agent reward, in `uvna`; under another `COIN`, the payer's and the payees' deposits and the reward in `uvna`, and the payees' fees less their deposit-bound part in the pricing denom; under `FIAT`, the payer's and the payees' deposits and the reward in `uvna`. The reward counts when `vua_issuer_accreditation_id` is given and its entry is not barred. Conversions use the rate in force at H, as [Get Price](#idx-xr-qry-3-get-price) converts. These amounts are the consumed amount of [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) step 6. When a conversion finds no rate (`NO_EXCHANGE_RATE`), `debit` is `null`.

For Store, `debit` is the creation fee of a digest stored directly ([[MOD-DI-MSG-1-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-1-2-2-store-digest-fee-checks)): `digest_creation_fee` at H ([Get Network Parameters](#idx-indexer-qry-8-get-network-parameters)), converted to `uvna` with the rate in force at H, as [Get Price](#idx-xr-qry-3-get-price) converts. Only a message that creates an entry pays it. `debit` is `[]` when `digest_creation_fee` is 0, or when `digest` is given and a `Digest` entry of `digest` is live at H (the message is then a no-op, [[MOD-DI-MSG-1-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-1-3-store-digest-execution-of-the-method)). It is `null` when `digest` is not given and `digest_creation_fee` is greater than 0, as the method cannot tell whether the message creates an entry, or when the conversion finds no rate (`NO_EXCHANGE_RATE`). This amount is the consumed amount of [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) step 6. Validation, Revoke and Trigger debit nothing: their consumed amount is zero.

For Issuance and Presentation, when the beneficiaries cannot be determined (the node refuses a reference of the message, or cannot answer for H), `fees` is `null`; when `fees` or `debit` is `null`, `BUDGET_EXCEEDED` and `INSUFFICIENT_FUNDS` are not evaluated and are listed in `unevaluated`, and `funding_account` is `co.policy_address`. When `fees` is `null`, `NO_EXCHANGE_RATE` is listed there too, unless every rate it could need is enabled and not expired at T: the rate of the pricing asset to `uvna` (none under (`COIN`, `uvna`)) and the exchange rate entry of [[XRG]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#xrg-genesis-exchange-rate). For Store, when `debit` is `null`, `BUDGET_EXCEEDED` and `INSUFFICIENT_FUNDS` are likewise not evaluated and are listed in `unevaluated`, and `funding_account` is `co.policy_address`; when it is `null` because `digest` is not given, `NO_EXCHANGE_RATE` is listed there too, unless the exchange rate entry of [[XRG]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#xrg-genesis-exchange-rate) is enabled and not expired at T. For Validation, Revoke and Trigger `fees` is always `null` and this paragraph does not apply. The codes of the references and entries are evaluated on the indexed state as usual.

**Network fee and fee payer.** With `gas_limit`, `network_fee` is `gas_limit` × `network_gas_price_native` of [Get Network Gas Price](#idx-td-qry-9-get-network-gas-price) at H, rounded up to an integer number of `uvna` ([NET-FEE-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-2-required-fee)). The fee payer is the VS account without `fee_granted`. With `fee_granted` it is resolved by the sponsored-fees rule of the [Delegation Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#delegation-module): the `policy_address` of `co`'s sponsor when the sponsorship is `active` with `covers_fees` ([Get Sponsorship](#idx-de-qry-4-get-sponsorship)), its `SPONSORSHIP` fee grant to `co.policy_address` has `allowance_present`, lists the message's type URL in `allowed_msg_type_urls` and accepts `network_fee` at T: its `available_fee_spend` covers it, or the allowance sets no limit (a `BasicAllowance` with an empty `spend_limit` that has not expired) ([List Fee Grants](#idx-de-qry-3-list-fee-grants)), and the sponsor's spendable balance covers `network_fee`; else `co.policy_address`.

**Funding account.** For a non-empty `debit`, the funding account is resolved as [FUND-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-1-debit) resolves it for `msg_type`:

1. the `policy_address` of `co`'s sponsor, when the sponsorship is `active`, its `msg_types` is `[]` or contains `msg_type`, its `available_spend` covers `debit` in every denom when its `spend_limit` is set (a denom absent from `spend_limit` is not covered), and the sponsor's spendable balance covers `debit` in every denom;
2. else `co.policy_address`, when its spendable balance covers `debit` in every denom.

Step 1 is undecided when none of its conditions fails on the values known and a value it reads is `null` (the sponsorship's `available_spend` while its `spend_limit` is set, or the sponsor's spendable balance): `INSUFFICIENT_FUNDS` is listed in `unevaluated` unless step 2 qualifies, and `funding_account` is `co.policy_address`. With `fee_granted`, the fee payer likewise: when none of the conditions for the sponsor above fails on the values known and the fee grant's `allowance` or the sponsor's spendable balance is `null`, `fee_payer` is `co.policy_address`, and `FEE_PAYER_INSUFFICIENT_FUNDS` is listed in `unevaluated` unless the balance of `co.policy_address` covers `network_fee`. When one of those conditions fails on the values known, such as `allowance_present` `false`, the fee payer is `co.policy_address` and `FEE_PAYER_INSUFFICIENT_FUNDS` is evaluated on its balance.

The fee is deducted before the message runs ([NET-FEE-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-2-required-fee)): when the fee payer is the account tried, its balance counts after `network_fee`.

**Response:**

| Field | Type | Description |
| --- | --- | --- |
| `allowed` | boolean \| null | `false` when `reasons` is not empty; else `null` when `unevaluated` is not empty; else `true` |
| `reasons` | enum[] | The codes of the checks that fail, each once, in the order of the [reason table](#check-vs-account-message-reasons) |
| `unevaluated` | enum[] | The codes of the checks that could not be evaluated because an input is `null` (a proxied value the node could not give for H: the beneficiaries, `budget`, a sponsorship's `remaining_spend`, an `allowance`, a spendable balance; or `fees` or `debit`, above), in the same order |
| `transaction_required` | boolean \| null | Whether the exchange needs a transaction at all. Issuance: `fees.trust_fees` is greater than 0, or the schema's `credential_anchoring` is `CREDENTIAL_ANCHORING_DIGEST` or `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` ([[MOD-AC-MSG-10]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance)). Presentation: `fees.trust_fees` is greater than 0, the schema's `presentation_validity_period` is greater than 0, or `anchored` ([[MOD-AC-MSG-16]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation)). Validation, Store, Revoke, Trigger: always `true`. `null` when the answer depends on `fees` and `fees` is `null` |
| `fees` | object \| null | Issuance, Presentation: `{ trust_fees, pricing_asset_type, pricing_asset, debit }`, below, `null` when the beneficiaries cannot be determined. Store: `{ debit }`. `null` for the other messages |
| `network_fee` | [Coin](#coin) \| null | With `gas_limit`: the required fee, in `uvna`; else `null` |
| `funding_account` | object | `{ address, corporation_id, kind, spendable_balance }`, below |
| `fee_payer` | object \| null | With `gas_limit`: `{ address, kind, spendable_balance }`, below, or `null` when there is no fee payer; else `null` |
| `budget` | object \| null | As in [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service) |
| `fee_allowance` | [FeeGrant](#idx-de-qry-3-list-fee-grants) \| null | As in [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service) |
| `block_height` | string | H |

- `fees.trust_fees` ([Decimal](#decimals)): the sum of step 2, in base units of the pricing asset (minor units for `FIAT`). It is the total that `max_trust_fees` of [[MOD-AC-MSG-10]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance) and [[MOD-AC-MSG-16]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation) is compared with ([[MOD-AC-MSG-17-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-17-3-settle-exchange-fees-fee-checks)): the smallest `max_trust_fees` that passes.
- `fees.pricing_asset_type`, `fees.pricing_asset`: those of the schema.
- `fees.debit` ([Coin](#coin)[] \| null): the totals of step 3, or the creation fee of Store; `[]` when nothing is debited; `null` when a conversion finds no rate, or when the method cannot tell whether a Store creates an entry.

- `funding_account.address`, `funding_account.corporation_id`: the account selected by [FUND-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-1-debit) and its corporation; `co.policy_address` and `co` when no account qualifies, nothing is debited, `fees` or `debit` is `null`, or step 1 is undecided.
- `funding_account.kind`: `SPONSOR` (step 1) or `CORPORATION`.
- `funding_account.spendable_balance` ([Coin](#coin)[] \| null): the spendable balance of `address`, one `Coin` per denom of `fees.debit` when it holds one, else one in `uvna` (also when `fees` or `fees.debit` is `null`), a zero amount kept, an exception to the rule of [Coin](#coin); `null` when the node cannot answer for H.
- `fee_payer.address`, `fee_payer.kind`: the fee payer, `VS_ACCOUNT`, `CORPORATION` or `SPONSOR`. With `gas_limit`, `fee_payer` is `null` when the fee payer is the VS account and `vs_account` is `""`: no account signs, `VS_ACCOUNT_NOT_AUTHORIZED` fails, and `FEE_PAYER_INSUFFICIENT_FUNDS` does not apply.
- `fee_payer.spendable_balance` ([Coin](#coin) \| null): its spendable balance in `uvna`; `null` when the node cannot answer for H.

Note: node deviation, `max_trust_fees`: the node at the pinned commit has no `max_trust_fees` and makes no comparison; verana-labs/verana-node#169 closes the difference.

`transaction_required` goes beyond the checks: an exchange that needs no transaction reaches no VPR check ([GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance)), and `reasons` still lists what such a transaction would meet.

###### Check VS Account Message reasons

| Code | Check that fails | Messages | Frontend reason |
| --- | --- | --- | --- |
| `WRONG_STATE` | Validation: the cell of `MSG_TYPE_VALIDATE_ONBOARDING` in the row of the entry `id` of the [Validator action table](#validator-action-table) is empty, as for [Unavailable action reasons](#unavailable-action-reasons). Unlike there, it does not exclude the other codes | Validation | `TRANSACTION` |
| `NGF_BLOCKED` | [GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance), run by [AUTHZ-CHECK-5](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-5-corporation-registration-check): `ngf_ok(co)` | all | `NGF_ACCEPTANCE` |
| `EGF_REQUIRED` | [GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance) within `eco_ok(co)`, for the ecosystem of `schema_id`, or of the schema of `id` for Validation | Issuance, Presentation, Validation | `EGF_ACCEPTANCE` |
| `BARRED_IN_ECOSYSTEM` | [BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar) for the same ecosystem: `bar_ok(co)` within `eco_ok(co)` | Issuance, Presentation, Validation | `BARRED` |
| `PARTICIPATION_BARRED` | The paying participation (`vs_id`, `schema_id`, `ISSUER` for Issuance, `VERIFIER` for Presentation) is barred: its `ParticipationTrustDeposit` has `unrepaid_slash` > 0 or `excluded`, with `issuer_vs_id` or `verifier_vs_id` ([[MOD-AC-MSG-10-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-2-record-credential-issuance-precondition-checks), [[MOD-AC-MSG-16-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-2-record-credential-presentation-precondition-checks)) or with an entry whose window is open at T; [[MOD-TD-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-1-mint-trust-units) mints nothing to it. An entry whose window is open at T and whose `accreditation_state` is `BARRED` gives this code or `CORPORATION_BARRED`, whichever bar holds, not `NO_ACCREDITATION` | Issuance, Presentation | `BARRED` |
| `CORPORATION_BARRED` | The `TrustDeposit` of `co` has `unrepaid_slash` > 0 or `excluded`, in the same cases | Issuance, Presentation | `BARRED` |
| `VALIDATOR_NOT_ACTIVE` | Validation: `w_active`, for the validator entry W of `id` ([[MOD-AC-MSG-3-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-2-validate-onboarding-validator-checks), and [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) step 1 with `perm` = W) | Validation | `NO_ACCREDITATION` |
| `COUNTERPARTY_BARRED` | Validation: `o_clear`, the bars of the applicant ([[MOD-AC-MSG-3-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-2-validate-onboarding-validator-checks)) | Validation | None: the bar is the applicant's; shown with its code |
| `NO_ACCREDITATION` | [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) step 1 and the entry checks of the message; for Issuance and Presentation, an entry whose window is open at T and whose participation or corporation is barred gives `PARTICIPATION_BARRED` or `CORPORATION_BARRED` instead. Issuance: the entry `issuer_accreditation_id` is not an [active](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:active-accreditation) `ISSUER` entry of `schema_id`, or `issuer_vs_id` is given while the schema's `issuer_onboarding_mode` is not `ISSUER_ONBOARDING_MODE_OPEN` ([[MOD-AC-MSG-10-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-2-record-credential-issuance-precondition-checks)). Presentation: the same for the verifier, `verifier_vs_id` requiring `VERIFIER_ONBOARDING_MODE_OPEN` or `VERIFIER_ONBOARDING_MODE_CREDENTIAL` ([[MOD-AC-MSG-16-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-2-record-credential-presentation-precondition-checks)). Trigger: the entry `id`, live at H, is not active, or no entry of `vs_id` serves on Path 1 or Path 3 ([[MOD-AC-MSG-15-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-15-2-trigger-resolver-precondition-checks)). Revoke: the entry `accreditation_id` is not in the `authority_set` of the digest ([[MOD-DI-MSG-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-2-2-revoke-digest-precondition-checks)) | Issuance, Presentation, Trigger, Revoke | `NO_ACCREDITATION` |
| `VS_ACCOUNT_NOT_AUTHORIZED` | [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) steps 2 to 4: `vs_account` is `""`, `msg_types` is empty, or `msg_type` is not in it | all | `VS_ACCOUNT` |
| `BUDGET_EXCEEDED` | [AUTHZ-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-3-vs-account-authorization-checks) step 6, after the cycle reset of step 5: `vs_id` has a budget (`spend_limit` not empty) and its `remaining_spend` does not cover `fees.debit` in every denom | Issuance, Presentation, Store | `BUDGET`; the next cycle starts at `budget.expiration` |
| `FEE_ALLOWANCE_EXHAUSTED` | With `fee_granted`: [AUTHZ-CHECK-4](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-4-vs-account-fee-grant-checks) step 1, fee payment by the corporation not enabled for the entry (`fee_spend_limit` of `vs` is empty, `VerifiableService[d.vs_id]` for Revoke without `accreditation_id`); with `gas_limit` as well, the allowance cannot pay `network_fee`: `fee_allowance` is `null`, its `allowance_present` is `false`, or it does not accept `network_fee` at T (its `available_fee_spend` does not cover it and the allowance sets a limit or has expired, as for the fee payer above) | all | `FEES` |
| `GAS_LIMIT_EXCEEDED` | With `fee_granted` and `gas_limit`: `gas_limit` is above the `max_gas` of the message's type URL in `max_gas_per_msg_type` ([Get Network Gas Price](#idx-td-qry-9-get-network-gas-price)), a type absent from it counting as 0 ([NET-FEE-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-3-gas-cap-for-fee-granted-transactions)) | all | `FEES` |
| `FEE_PAYER_INSUFFICIENT_FUNDS` | With `gas_limit`: the spendable balance of the fee payer is below `network_fee` ([NET-FEE-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-2-required-fee), the fee checks of each message) | all | `FEES` |
| `INSUFFICIENT_FUNDS` | [FUND-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-1-debit): `fees.debit` is not empty and no account qualifies | Issuance, Presentation, Store | `FUNDS` |
| `NO_EXCHANGE_RATE` | Either a conversion of [[MOD-AC-MSG-17-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-17-3-settle-exchange-fees-fee-checks) finds no rate enabled and not expired at T ([Get Price](#idx-xr-qry-3-get-price) step 3): Issuance and Presentation under a pricing other than (`COIN`, `uvna`) with a beneficiary fee greater than 0; or the message mints trust units while the exchange rate entry of [[XRG]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#xrg-genesis-exchange-rate) is disabled or expired ([[MOD-TD-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-1-mint-trust-units)): Issuance and Presentation when one of their deposit-bound amounts is greater than 0, Validation when its escrow mints ([[MOD-AC-MSG-3-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-3-validate-onboarding-execution)); or Store creates a `Digest` entry while `digest_creation_fee` is greater than 0 and the exchange rate entry of [[XRG]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#xrg-genesis-exchange-rate) is disabled or expired ([[MOD-DI-MSG-1-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-1-2-2-store-digest-fee-checks)) | Issuance, Presentation, Validation, Store | `EXCHANGE_RATE` |
| `PRESENTATION_DIGEST_REQUIRED` | Presentation: the schema's `presentation_validity_period` is greater than 0 and `anchored` is `false` ([[MOD-AC-MSG-16-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-2-record-credential-presentation-precondition-checks)) | Presentation | `TRANSACTION` |
| `REFERENCE_MISMATCH` | A reference of the message fails its checks. Issuance: `issuer_vs_id` while the participation (`vs_id`, `schema_id`, `ISSUER`) lists an active entry, or, under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, a live `Digest` entry holds `credential_digest` under another `vs_id` or schema ([[MOD-AC-MSG-10-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-2-record-credential-issuance-precondition-checks)). Presentation: `verifier_vs_id` while the participation (`vs_id`, `schema_id`, `VERIFIER`) lists an active entry; an `issuer_accreditation_id` that is not a live `ISSUER` entry of `schema_id` whose `effective_from` is at or before T; an `issuer_vs_id` that names no entry, or whose participation (`issuer_vs_id`, `schema_id`, `ISSUER`) lists an active entry ([[MOD-AC-MSG-16-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-2-record-credential-presentation-precondition-checks)). Issuance and Presentation: `vua_issuer_accreditation_id` is not a live `ISSUER` entry whose `effective_from` is at or before T ([[MOD-AC-MSG-17-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-17-2-settle-exchange-fees-basic-checks)). Revoke without `accreditation_id`: the entry `d.vs_id` of the `Digest` entry belongs to another corporation than `co`, or its `vs_account` is not that of `vs_id` ([[MOD-DI-MSG-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-2-2-revoke-digest-precondition-checks)) | Issuance, Presentation, Revoke | `TRANSACTION` |
| `DIGEST_NOT_FOUND` | Revoke: no `Digest` entry of `digest` is live at H: none exists, or its `expires` is at or before T ([[MOD-DI-MSG-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-msg-2-2-revoke-digest-precondition-checks), [Get Digest](#idx-di-qry-1-get-digest)) | Revoke | `TRANSACTION` |

The codes shared with [Unavailable action reasons](#unavailable-action-reasons) and [Onboarding eligibility](#onboarding-eligibility) come in the same order in the three tables. The last column, informative, maps each code to a reason of a blocked flow of the frontend specification (VFE-CON-BLOCK-1); `allowed` `null` maps to `UNAVAILABLE`. A code with no matching reason is shown with its code (VFE-CON-BLOCK-2).

Note: verana-spec#142, open, holds the frontend specification whose reasons the last column names; this column follows that draft.

Not evaluated:

- the checks of the message's own values: the form of `exchange_id`, the length of a digest, `credential_valid_until` and `expires` against T, and, for Issuance, the presence of the credential digest as the schema requires (Presentation states its digest with `anchored`);
- for Validation, the values the message carries: the fees and discounts against the entry's and their bounds, and `effective_until` against `onboarding_exp` ([[MOD-AC-MSG-3-2-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-1-validate-onboarding-basic-checks)), and the overlap check ([[MOD-AC-MSG-3-2-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-4-validate-onboarding-overlap-checks)).

A renewal whose window has ended is not validated ([[MOD-AC-MSG-3-2-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-1-validate-onboarding-basic-checks)): its row of the [Validator action table](#validator-action-table) gives `WRONG_STATE`.

[GF-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-2-corporation-governance-framework-acceptance-by-a-delegate) does not apply to a VS account and is not evaluated. A fee paid by the corporation is drawn before the message runs and is not refunded when the message fails ([AUTHZ-CHECK-4](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-4-vs-account-fee-grant-checks), ordering caveat): a message sent with the corporation as fee granter that this method refuses still costs its fee.

**Errors:** 400 when a parameter is malformed; `msg_type` is not one of the six names; a parameter the message requires is missing, or one it does not take is given; Issuance or Presentation does not carry exactly one issuer reference, or Presentation exactly one verifier reference; or a reference to the entry the message acts in is not `vs_id`: `issuer_vs_id` (Issuance) or `verifier_vs_id` (Presentation) is not `vs_id`, or the entry of `issuer_accreditation_id` (Issuance), of `verifier_accreditation_id` (Presentation) or of `accreditation_id` (Revoke), or the validator entry of `id` (Validation), live or deleted, belongs to another `vs_id`. 404 when `vs_id` or `schema_id` names no entry at H, or, for Validation and the `id` form of Trigger, `id` names no live entry at H.

**Example.** The VS account of Zenith Repairs (entry 7) is authorized for Record Credential Issuance only, and `digest_creation_fee` is 0. `GET /v5/verifiable-service/check?vs_id=7&msg_type=MSG_TYPE_STORE_DIGEST` with `At-Block-Height: 12001`; `spendable_balance` is shown `null`, as when the node cannot answer for that block:

```json
{
  "allowed": false,
  "reasons": ["VS_ACCOUNT_NOT_AUTHORIZED"],
  "unevaluated": [],
  "transaction_required": true,
  "fees": { "debit": [] },
  "network_fee": null,
  "funding_account": {
    "address": "verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l",
    "corporation_id": "4",
    "kind": "CORPORATION",
    "spendable_balance": null
  },
  "fee_payer": null,
  "budget": null,
  "fee_allowance": null,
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
| `sponsor_corporation_id` | string \| null | Elected sponsor, `null` when none |
| `accepted_ngf_version` | number | NGF version the corporation accepted |
| `acceptance_deadline` | timestamp \| null | End of the grace period of the last CGF activation |
| `vs_id` | string \| null | The corporation's own verifiable service entry; `null` while it has named none ([Corporation](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation)) |
| `vid` | string \| null | *(indexer-computed)* Current identifier of `vs_id` at the response block; `null` when `vs_id` is `null` |
| `creation_fee` | [Coin](#coin) \| null | *(indexer-computed)* The creation fees the signer of `create_corporation` paid, for the corporation, its first CGF document and, with a `vid`, its entry ([[MOD-CO-MSG-1-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-co-msg-1-2-2-create-corporation-fee-checks)), from its `creation_fee` attribute; `null` for a genesis corporation |
| `modified` | timestamp | *(indexer-computed)* Block time of the latest [ActivityItem](#activityitem) with `entity_type` `CORPORATION` and this key; `created` when there is none |
| `group_id` | string | *(indexer-computed)* The x/group group whose policy is `policy_address`: from the `cosmos.group.v1.EventCreateGroup` that precedes `create_corporation` in its batch, or from the x/group genesis |
| `council_member` | boolean | *(indexer-computed)* `policy_address` is a member of the council group (the group whose policy is the `council_account`) at the response block, from the decoded `MsgUpdateGroupMembers` of that group and genesis |
| `ngf_pending` | boolean | *(indexer-computed)* `accepted_ngf_version` differs from the NGF version in force at the response block |
| `ngf_in_grace` | boolean | *(indexer-computed)* `ngf_pending`, and the response block's time is before the `ngf_acceptance_deadline` ([GF-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-1-network-governance-framework-acceptance) step 2) |
| `sponsorship_active` | boolean | *(indexer-computed)* `sponsor_corporation_id` is not `null` and the `Sponsorship` (`sponsor_corporation_id`, `id`) is `active` as [Get Sponsorship](#idx-de-qry-4-get-sponsorship) defines it |
| `verifiable_service_count` | number | *(indexer-computed)* Entries owned by the corporation |
| `controlled_ecosystem_ids` | string[] | *(indexer-computed)* Ecosystems whose `vs_id` entry the corporation owns |
| `accreditations`, `accreditations_ecosystem`, `accreditations_issuer_grantor`, `accreditations_issuer`, `accreditations_verifier_grantor`, `accreditations_verifier`, `accreditations_holder` | number | *(indexer-computed)* Active `Accreditation` entries of the corporation's entries, in total and per role, per [Active Accreditation Count Semantics](#active-accreditation-count-semantics) |
| `participations`, `participations_ecosystem`, `participations_issuer_grantor`, `participations_issuer`, `participations_verifier_grantor`, `participations_verifier`, `participations_holder` | number | *(indexer-computed)* Live `ParticipationTrustDeposit` entries of the corporation's entries, in total and per role, per [Participation counts](#participation-counts) |
| `group` | object | *(indexer-computed)* Summary of the corporation's group at the response block, from [Get Corporation Group](#idx-gr-qry-1-get-corporation-group): `member_count` (number, the length of its `members`), `total_weight` (decimal string), `decision_policy` (the `decision_policy` of its policy, proto JSON with its `@type`) |
| `open_proposals` | number | *(indexer-computed)* Proposals whose `group_policy_address` is `policy_address`, with `status` `PROPOSAL_STATUS_SUBMITTED` at the response block and `voting_period_end` after T: those that can still receive votes, `x/group` refusing a vote after `voting_period_end` ([List Proposals](#idx-gr-qry-3-list-proposals)) |
| `delegate_count` | number | *(indexer-computed)* Live `DelegateAuthorization` entries of the corporation at the response block, expired ones included: the entries [List Delegate Authorizations](#idx-de-qry-1-list-delegate-authorizations) returns for its `corporation_id` |
| `pending_validations` | number | *(indexer-computed)* The validation tasks of the corporation at the response block, as [Pending Flat](#idx-ac-qry-5-pending-flat) defines them: the sum of its `pending_tasks` over every ecosystem |
| `trust_deposit` | [TrustDepositSummary](#trustdepositsummary) \| null | The corporation's trust deposit |
| `spendable_balance` | [Coin](#coin)[] \| null | *(proxied)* The spendable balance of `policy_address`, every denom, see [Chain-Proxied Fields](#chain-proxied-fields); `null` when the node cannot answer for the response block |
| `versions` | GovernanceFrameworkVersion[] | The CGF versions, as in [Get Governance Framework Version](#idx-gf-qry-1-get-governance-framework-version), per `gf_data` |
| `resolved_names` | object | *(indexer-computed)* The [resolved names](#resolved-names) of `vs_id` at the response block, an object with the names and `trusted` |
| `trust_data` | object | Present only when requested ([VT Summary Envelope](#vt-summary-envelope)), for the identifier of `vs_id` |

Sources of the on-chain fields:

- `create_corporation`: `id` = `corporation_id`, `policy_address`, `accepted_ngf_version`, `vs_id` (`null` when the event carries none), `created` = `now`; `language` from the decoded message; `active_version` 1, `sponsor_corporation_id` `null`, `acceptance_deadline` null. The same batch creates the corporation's own verifiable service entry when the message carries a `vid` ([Verifiable Service methods](#verifiable-service-methods)), and CGF version 1 with its document ([Governance Framework methods](#governance-framework-methods)), which have no event of their own.
- `update_corporation`: `vs_id`, the first one for a corporation created without an identifier. A change of `vs_id` opens no transition window.
- `set_sponsor`: `sponsor_corporation_id` = the decoded message's `sponsor_corporation_id` (`0` clears it to `null`); the event carries no value.
- `revoke_sponsorship` with `sponsor_cleared` = `true`: `sponsor_corporation_id` of the `sponsored_corporation_id` becomes `null`.
- `increase_active_governance_framework_version` without `ecosystem_id` and without `network`: `active_version` = `version`, `acceptance_deadline` = `acceptance_deadline`.
- `accept_governance_framework_version` with `network` = `true`: `accepted_ngf_version` = `version`.
- Genesis `corporations[]`.

#### [IDX-CO-QRY-1] Get Corporation

`GET /v5/corporation/get/{id}`

Retrieve one corporation. *Aligned with VPR [[MOD-CO-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-co-qry-1-get-corporation).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The corporation id |
| `gf_data` | enum | no | `NONE` \| `ACTIVE_ONLY` \| `ALL`: CGF versions returned in `versions` (none, the active version only, all versions in version order). Default `ACTIVE_ONLY` |
| `preferred_language` | string | no | Return one document per version: the one in this language, else in the corporation's `language`, else the earliest. Without it, every document |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

**Response:** `{ corporation: Corporation, block_height }`. With `gf_data` = `NONE`, `versions` is omitted.

**Errors:** 404 when no corporation has that id at the response block.

**Example.** `GET /v5/corporation/get/3?gf_data=NONE` with `At-Block-Height: 17281`. `spendable_balance` is shown `null`, as when the node cannot answer for that block:

```json
{
  "corporation": {
    "id": "3",
    "policy_address": "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4",
    "created": "2026-12-01T00:00:00Z",
    "language": "en",
    "active_version": 1,
    "sponsor_corporation_id": null,
    "accepted_ngf_version": 1,
    "acceptance_deadline": null,
    "vs_id": "6",
    "vid": "did:web:helvetia-trust.demos.testnet.verana.network",
    "creation_fee": null,
    "modified": "2026-12-01T00:00:00Z",
    "group_id": "4",
    "council_member": true,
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
    "group": {
      "member_count": 1,
      "total_weight": "1",
      "decision_policy": {
        "@type": "/cosmos.group.v1.ThresholdDecisionPolicy",
        "threshold": "1",
        "windows": { "voting_period": "3600s", "min_execution_period": "0s" }
      }
    },
    "open_proposals": 0,
    "delegate_count": 0,
    "pending_validations": 0,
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
    },
    "spendable_balance": null,
    "resolved_names": {
      "service_name": "Helvetia Trust",
      "controller_name": "Helvetia Trust",
      "controller_kind": "ORGANIZATION",
      "trusted": true
    }
  },
  "block_height": "17281"
}
```

#### [IDX-CO-QRY-2] List Corporations

`GET /v5/corporation/list`

Retrieve a paginated, filtered list of corporations. The chain has no list query for corporations. *Indexer-specific ([[MOD-CO-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-co-qry-2-void) is void: listing is an indexer function).*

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
| `q` | string | no | Text search on the [resolved names](#resolved-names) and the identifier of the corporation's `vs_id`, as defined there |
| `trusted` | boolean | no | Filter on the trust result of the current identifier of `vs_id`, see the [`trusted` filter](#trust_data-query-parameter) |
| `modified_after` | timestamp | no | Corporations whose `modified` is strictly after this time |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |
| `cursor` | string | no | With `sort` on `tu`: the `next_cursor` of the previous page |

Filters combine with AND and are evaluated at the response block. Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination). In addition, `tu` is a declared sort column ([`sort` query parameter](#sort-query-parameter)): `sort=tu`, `sort=%2Btu` or `sort=-tu` orders corporations by `trust_deposit.tu` (no deposit counts as 0), ties by `id` in the same direction, and pages with `cursor` / `next_cursor`. This order serves trust-deposit rankings.

**Response:** `{ corporations: Corporation[], block_height }`, each as in [Get Corporation](#idx-co-qry-1-get-corporation); with `sort` on `tu`, also `next_cursor`.

**Errors:** 400 when `policy_address` has more than 64 entries or an invalid address, or when `cursor` is used without `sort` on `tu` or does not match the request.

> Use case for `policy_address`: a client that knows the x/group policy accounts an account can act for (from `GroupsByMember` and `GroupPoliciesByGroup`, or [List Corporations By Member](#idx-gr-qry-2-list-corporations-by-member)) resolves them to corporations in one call. The delegate-side counterpart is [List Delegate Authorizations](#idx-de-qry-1-list-delegate-authorizations) with `delegate`.

#### [IDX-CO-QRY-3] Get Corporation History

`GET /v5/corporation/history/{id}`

Retrieve the activity timeline of a corporation, newest first: the corporation itself, its CGF versions and documents, the ecosystem acceptances it records, and its group. Changes of its trust deposit are served by [Get Trust Deposit History](#idx-td-qry-3-get-trust-deposit-history). *Indexer-specific.*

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
| `creation_fee` | [Coin](#coin) \| null | *(indexer-computed)* The creation fees of `create_ecosystem`, for the ecosystem and its first EGF document ([[MOD-ES-MSG-1-2-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-es-msg-1-2-2-create-ecosystem-fee-checks)), from its `creation_fee` attribute; `null` for a genesis ecosystem |
| `ecosystem_vs_history` | object[] | *(indexer-computed)* The `ecosystem_vs_history` rows of the ecosystem ([Identifier history](#identifier-history)), oldest first |
| `acceptances` | number | *(indexer-computed)* `EcosystemAcceptance` entries of the ecosystem |
| `acceptances_current` | number | *(indexer-computed)* Those whose `version` is `active_version` |
| `barred_corporations` | number | *(indexer-computed)* Live `EcosystemBar` entries of the ecosystem |
| `active_schemas`, `archived_schemas` | number | *(indexer-computed)* Credential schemas of the ecosystem, not archived and archived |
| counters | number, `tu` decimal | *(indexer-computed)* The `Ecosystem` counter fields of [Standard List Filters](#standard-list-filters), scoped to the schemas of the ecosystem: `accreditations` and its per-role fields ([Active Accreditation Count Semantics](#active-accreditation-count-semantics)), `participations` and its per-role fields ([Participation counts](#participation-counts)), `tu`, `issued`, `verified`, `ecosystem_slash_events` |
| `fiat_value` | string (decimal) | *(indexer-computed)* `tu` × `tu_peg_value` in force at the response block, rounded down to 18 fractional digits, as in [TrustDepositSummary](#trustdepositsummary) |
| `participant_corporations` | number | *(indexer-computed)* The parties of the ecosystem at the response block: the corporations other than the controller that hold a live `Accreditation` entry or a live `ParticipationTrustDeposit` under one of its schemas. A party is defined as in the pending mode of [List Acceptances](#idx-gf-qry-4-list-acceptances); the parties are the rows of [List Ecosystem Participants](#idx-es-qry-4-list-ecosystem-participants) |
| `versions` | GovernanceFrameworkVersion[] | The EGF versions, as in [Get Governance Framework Version](#idx-gf-qry-1-get-governance-framework-version), per `gf_data` |
| `resolved_names` | object | *(indexer-computed)* The [resolved names](#resolved-names) of `vs_id` at the response block: an object with the names and `trusted` |
| `trust_data` | object | Present only when requested ([VT Summary Envelope](#vt-summary-envelope)), for the identifier of `vs_id` |

Sources of the on-chain fields:

- `create_ecosystem`: `id` = `ecosystem_id`, `created` = `now`; `vs_id` and `language` from the decoded message (the event carries neither); `archived` false, `active_version` 1, `acceptance_deadline` null. The same batch creates EGF version 1 (`gfv_id`) and its document (`gfd_id`) with no gf event. The controller is the indexed owner of the message's `vs_id`.
- `update_ecosystem`: `vs_id`; closes the open `ecosystem_vs_history` row (`until` = `now`, `transition_until`) and opens one for the new `vs_id`.
- `archive_ecosystem`: `archived` = the decoded message's `archive`; the event carries no value.
- `increase_active_governance_framework_version` with `ecosystem_id`: `active_version` = `version`, `acceptance_deadline` = `acceptance_deadline`.
- Genesis `ecosystems[]`.

#### [IDX-ES-QRY-1] Get Ecosystem

`GET /v5/ecosystem/get/{id}`

Retrieve one ecosystem. *Aligned with VPR [[MOD-ES-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-es-qry-1-get-ecosystem).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The ecosystem id |
| `gf_data` | enum | no | `NONE` \| `ACTIVE_ONLY` \| `ALL`: EGF versions returned in `versions`. Default `ACTIVE_ONLY` |
| `preferred_language` | string | no | One document per version: this language, else the ecosystem's `language`, else the earliest. Without it, every document |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

**Response:** `{ ecosystem: Ecosystem, block_height }`. With `gf_data` = `NONE`, `versions` is omitted.

**Errors:** 404 when no ecosystem has that id at the response block.

#### [IDX-ES-QRY-2] List Ecosystems

`GET /v5/ecosystem/list`

Retrieve a paginated, filtered list of ecosystems. *Indexer-specific ([[MOD-ES-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-es-qry-2-void) is void: listing is an indexer function).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `gf_data` | enum | no | As in [Get Ecosystem](#idx-es-qry-1-get-ecosystem). Default `NONE` |
| `preferred_language` | string | no | As in [Get Ecosystem](#idx-es-qry-1-get-ecosystem) |
| `archived` | boolean | no | `true`: archived only; `false`: not archived only. Default: both |
| `corporation_id` | uint64 | no | Controller |
| `participant_corporation_id` | uint64 | no | Ecosystems in one of whose schemas this corporation holds a live `Accreditation` entry or a live `ParticipationTrustDeposit` (an entry-less `OPEN` or `CREDENTIAL` party included). Control alone does not match: use `corporation_id` |
| `vs_id` | uint64 | no | Ecosystems whose current `vs_id` is this entry |
| `vid` | string | no | Ecosystems whose `vs_id` entry has this exact string as its current `vid` |
| `include_former` | boolean | no | With `vid`: also the ecosystems that the string identifies through a transition window at the response block: the [DID lookup](#did-lookup) returns their `vs_id` entry as a former holder, or their `ecosystem_vs_history` has a move whose transition window is open and whose former entry had the string as its `vid` at the block of the move ([Matching per credential](#matching-per-credential)). Default `false` |
| `modified_after` | timestamp | no | Ecosystems whose `modified` is strictly after this time |
| `min_active_schemas` / `max_active_schemas` | integer | no | Bounds on `active_schemas` (lower inclusive, upper exclusive) |
| *(standard list filters)* | | no | See [Standard List Filters](#standard-list-filters) |
| `q` | string | no | Text search on the [resolved names](#resolved-names) and the identifier of the ecosystem's `vs_id`, as defined there |
| `trusted` | boolean | no | Filter on the trust result of the current identifier of `vs_id`, see the [`trusted` filter](#trust_data-query-parameter) |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |
| `cursor` | string | no | With `sort` on `tu`: the `next_cursor` of the previous page |

Filters combine with AND and are evaluated at the response block. Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination). In addition, `tu` is a declared sort column ([`sort` query parameter](#sort-query-parameter)): `sort=tu`, `sort=%2Btu` or `sort=-tu` orders ecosystems by their `tu` counter at the response block, ties by `id` in the same direction, and pages with `cursor` / `next_cursor`, as [List Corporations](#idx-co-qry-2-list-corporations) does.

**Response:** `{ ecosystems: Ecosystem[], block_height }`, each as in [Get Ecosystem](#idx-es-qry-1-get-ecosystem); with `sort` on `tu`, also `next_cursor`.

**Errors:** 400 when `cursor` is used without `sort` on `tu` or does not match the request.

#### [IDX-ES-QRY-3] Get Ecosystem History

`GET /v5/ecosystem/history/{id}`

Retrieve the activity timeline of an ecosystem, newest first: the ecosystem itself and its EGF versions and documents. Acceptances of the EGF are served by [List Acceptances](#idx-gf-qry-4-list-acceptances). *Indexer-specific.*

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

#### [IDX-ES-QRY-4] List Ecosystem Participants

`GET /v5/ecosystem/participants`

Retrieve the parties of an ecosystem, one row per corporation, with their participations under its schemas, their sanctions and their acceptance of the EGF. A party is a corporation other than the controller that holds a live `Accreditation` entry or a live `ParticipationTrustDeposit` under one of the ecosystem's schemas (an entry-less `OPEN` or `CREDENTIAL` party included), as in the pending mode of [List Acceptances](#idx-gf-qry-4-list-acceptances). The controller accepts nothing and the bar of its own ecosystem does not apply to it ([Check Acceptance](#idx-gf-qry-6-check-acceptance)): it is not a party. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | yes | The ecosystem |
| `schema_id` | uint64 | no | Parties with a live entry or a live deposit under this schema |
| `role` | enum | no | Parties with a live entry or a live deposit of this `AccreditationRole`; with `schema_id`, under that schema |
| `barred` | boolean | no | `true`: parties with a live `EcosystemBar` in the ecosystem; `false`: parties with none |
| `excluded` | boolean | no | `true`: parties with at least one excluded participation in this ecosystem (`participations`); `false`: parties with none |
| `acceptance_pending` | boolean | no | `true`: parties that have not accepted the EGF version in force (`acceptance` null or not `current`), the parties the pending mode of [List Acceptances](#idx-gf-qry-4-list-acceptances) returns; `false`: the others |
| `trust_data` | enum | no | `summary` \| `full`, for the identifier of each party's `vs_id`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

Filters combine with AND and are evaluated at the response block. Supports [Pagination](#pagination); the cursor key is `corporation_id`.

**Response:** `{ participants: EcosystemParticipant[], block_height }`. Each `EcosystemParticipant` carries, *(indexer-computed)* at the response block:

| Field | Type | Description |
| --- | --- | --- |
| `corporation_id` | string | The party |
| `vs_id` | string \| null | The corporation's own entry, `Corporation.vs_id`; `null` when it has named none |
| `vid` | string \| null | Current identifier of `vs_id`; `null` when `vs_id` is `null` |
| `participations` | [ParticipationSummary](#participationsummary)[] | The live `ParticipationTrustDeposit` entries of the corporation's entries under the schemas of the ecosystem, ordered by `schema_id`, then `vs_id`, then `role` |
| `tu` | string (decimal) | Sum of the `tu` of `participations` |
| `fiat_value` | string (decimal) | `tu` × `tu_peg_value` in force, rounded down to 18 fractional digits, as in [TrustDepositSummary](#trustdepositsummary) |
| `trust_deposit` | [TrustDepositSummary](#trustdepositsummary) \| null | The corporation's trust deposit, with its network debt (`unrepaid_slash`), `excluded` and `barred` |
| `ecosystem_bar` | object \| null | The live `EcosystemBar` of (ecosystem, corporation), as in [Get Ecosystem Bar](#idx-td-qry-7-get-ecosystem-bar); `null` when the corporation is not barred in the ecosystem |
| `acceptance` | object \| null | The corporation's `EcosystemAcceptance` for the ecosystem, as in [Get Ecosystem Acceptance](#idx-gf-qry-3-get-ecosystem-acceptance) (`version`, `accepted`, `version_in_force`, `current`, `in_grace`); `null` when it has accepted no version |
| `trust_data` | object | Present only when requested ([VT Summary Envelope](#vt-summary-envelope)), for the identifier of `vs_id` |

The number of parties, unfiltered, is the ecosystem's `participant_corporations`.

**Errors:** 400 when `ecosystem_id` is missing or malformed, or `role` is not an `AccreditationRole` name. 404 when no ecosystem has that id at the response block.

### Governance Framework methods

A [GovernanceFrameworkVersion](https://verana-labs.github.io/verifiable-trust-vpr-spec/#governanceframeworkversion) belongs to an ecosystem (EGF, `ecosystem_id` set), to a corporation (CGF, `corporation_id` set), or to neither: a version with no owner is a version of the network governance framework (NGF), listed in `network_governance_framework_versions`. The absent owner is `null` ([Integers](#integers)). Documents are returned nested in their version only. Versions and documents are never deleted.

The `GovernanceFrameworkVersion` object returned by these methods carries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `ecosystem_id` | string \| null | Owning ecosystem, `null` for a CGF or NGF version |
| `corporation_id` | string \| null | Owning corporation, `null` for an EGF or NGF version |
| `created` | timestamp | Creation time |
| `version` | number | Version number, from 1 |
| `active_since` | timestamp \| null | Activation time; `null` for a draft |
| `documents` | GovernanceFrameworkDocument[] | `id`, `gfv_id`, `created`, `language`, `url`, `digest_sri`, plus `modified` *(indexer-computed: block time of the last `add_governance_framework_document` that set its `url` and `digest_sri`; `created` when none)* and `creation_fee` *(indexer-computed: [Coin](#coin) \| null, from the `creation_fee` attribute of the `add_governance_framework_document` that created the document; `null` for a document seeded from genesis, and for the first document of an ecosystem or a corporation, whose fee is in the subject's `creation_fee`)*; ordered by `language` |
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

- `create_corporation` (`gfv_id`, `gfd_id`) and `create_ecosystem` (`gfv_id`, `gfd_id`), which emit no gf event: version 1 of the new subject, `created` and `active_since` = the block time truncated to whole seconds; one document with `created` = the same time, `language`, `url` = `doc_url` and `digest_sri` = `doc_digest_sri` from the decoded message.
- `add_governance_framework_document` (`gfv_id`, `gfd_id`, `corporation_id` absent on the network path): when `gfv_id` is new, a version with `created` = the block time truncated to whole seconds, `version` from the decoded message, `active_since` null, owned by the decoded message's `ecosystem_id`, or by the acting `corporation_id` when `ecosystem_id` is `0`, or by the network when `network` is `true` (then appended to `network_governance_framework_versions`). When `gfd_id` is new, a document with `created` = the same time and `language` = `doc_language`; otherwise the document `gfd_id` gets the new `url` and `digest_sri` and keeps its `language`. `url` and `digest_sri` come from `doc_url` and `doc_digest_sri`.
- `increase_active_governance_framework_version`: as above.
- Genesis `versions[]`, `documents[]`, `network_governance`.

#### [IDX-GF-QRY-1] Get Governance Framework Version

`GET /v5/governance-framework/get/{id}`

Retrieve one governance framework version with its documents. *Aligned with VPR [[MOD-GF-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-gf-qry-1-get-governance-framework-version).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The version id (`gfv_id`) |
| `preferred_language` | string | no | Return one document: the one in this language, else in the owner's `language`, else the earliest (for the NGF, which has no owner language: this language, else the earliest). Without it, every document |

Language tags are compared without regard to ASCII case ([BCP 47](https://www.rfc-editor.org/info/bcp47)): a version holds one document per language, and a document added in `EN` to a version that has an `en` document updates that document, which keeps its `language`. Where several documents of a version match a language, the earliest of them serves; the earliest document is the one with the lowest `created`, then the lowest `id`. The same selection applies wherever `preferred_language` refers to this method. Note: node deviation, [[MOD-GF-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-gf-msg-1-add-governance-framework-document): the node at the pinned commit keys documents by the exact tag, so tags that differ in case make separate documents; verana-labs/verana-node#167 compares them without ASCII case.

**Response:** `{ version: GovernanceFrameworkVersion, block_height }`.

**Errors:** 404 when no version has that id at the response block.

#### [IDX-GF-QRY-2] List Governance Framework Versions

`GET /v5/governance-framework/list`

Retrieve the versions of one subject: an ecosystem, a corporation, or the network. *Indexer-specific (the chain returns versions only nested in their owner).*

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
| `version` | number \| null | Accepted version; `null` when the party has accepted none (a pending row, or a delegate whose `accepted_cgf_version` is `null`) |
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

(No method-specific parameters.)

**Response**, as the node:

| Field | Type | Description |
| --- | --- | --- |
| `params` | object | `{ gf_acceptance_grace_min, gf_document_creation_fee }`, a duration and a decimal string in minor units of `main_fiat_currency`: from genesis, then from the `params` of the decoded message of each (`gf`, `update_module_parameters`) event that names it in `keys` or carries no `keys` |
| `council_account` | string | The council group policy account: the x/group policy derived from policy sequence 1, fixed for the chain and required in the x/group genesis (`GET /gf/v1/params` returns it) |
| `network_governance_framework_versions` | string[] | Ids of the NGF versions, in version order |
| `ngf_acceptance_deadline` | timestamp \| null | End of the grace period of the last NGF activation |
| `ngf_version` | number | The NGF version in force: the last listed version whose `active_since` is set |
| `vpr_id` | string | The identifier of the VPR ([GlobalVariables](https://verana-labs.github.io/verifiable-trust-vpr-spec/#globalvariables)), as [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) returns it |
| `block_height` | string | The response block |

Note: VPR open point, verifiable-trust-vpr-spec#200 item 13.

#### [IDX-GF-QRY-6] Check Acceptance

`GET /v5/governance-framework/check-acceptance`

Answer, for a corporation, an ecosystem and a time t, whether the corporation could act in the ecosystem at t: whether it had accepted the EGF version in force, or a former one inside the grace period of the activation, and whether it was barred there. The VPR runs these checks on transactions only ([GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance), [BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)); for acts that reach no transaction, the counterparty enforces them through its indexer ([CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), [PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to), [TR-5](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)). The resolver and the TRQP methods use the same evaluation. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | yes | The ecosystem |
| `corporation_id` | uint64 | yes | The corporation that acts |
| `at` | timestamp | no | The time t, RFC 3339; fractional seconds are truncated. Default: the response block's time. MUST NOT be later than the response block's time |

**Evaluation.** Let H be the last block whose time is at or before t, e the ecosystem and c the corporation at H:

1. `controller_corporation_id` = the owner of `e.vs_id`; `is_controller` = it is c. The controller accepts nothing, and the ecosystem bar does not apply to it ([BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar)).
2. The version in force at t is `e.active_version` at H; its `acceptance_deadline` is the one kept for that version ([Governance Framework methods](#governance-framework-methods)), which equals `e.acceptance_deadline` at H.
3. `acc` = `EcosystemAcceptance[(e, c)]` at H. `accepted` = `acc` exists and its `version` is the version in force.
4. `in_grace` = not `accepted`, `acc` exists, the deadline is set and t is before it.
5. `passes` = `is_controller` or `accepted` or `in_grace` (GF-CHECK-3 at t).
6. `barred_in_ecosystem` = an `EcosystemBar` for (e, c) is live at H ([Get Ecosystem Bar](#idx-td-qry-7-get-ecosystem-bar)), reported for the controller too; [BAR-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-1-ecosystem-bar) does not apply to the controller (step 7).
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
| `json_schema` | string | The stored JSON Schema, canonical, with the `$id` the chain set, `vpr:verana:<vpr id>:cs:<id>` |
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
| `json_schema_id` | string | *(indexer-computed)* The schema's `vpr:` reference, `vpr:verana:<vpr id>:cs:<id>`, the `$id` of `json_schema` |
| `title`, `description` | string | *(indexer-computed)* The top-level `title` and `description` of `json_schema`, as [Pending Flat](#idx-ac-qry-5-pending-flat) returns them. The node requires both as non-empty strings, at creation and in genesis |
| `json_schema_digest_sri` | string | *(indexer-computed)* The digest of `json_schema` as [ECS-EC](https://verana-labs.github.io/verifiable-trust-spec/#ecs-ec-essential-credential-schemas-ecosystem) computes it, in SRI form `sha384-<base64>`: the `$id` property removed, the rest canonicalized with JCS (RFC 8785), SHA-384 |
| `ecs_kind` | enum \| null | *(indexer-computed)* `SERVICE`, `ORGANIZATION`, `PERSONA`, `USER_AGENT` or `BADGE` when `json_schema_digest_sri` equals the reference digest of that essential schema in [ECS-EC](https://verana-labs.github.io/verifiable-trust-spec/#ecs-ec-essential-credential-schemas-ecosystem), else `null`: the comparison by which [Resolve](#idx-vt-qry-1-resolve) sets `ecsKind` |
| `active_root_accreditation_id` | string \| null | *(indexer-computed)* The entry of `root_accreditation_ids` whose `accreditation_state` is `ACTIVE` at the response block (at most one), else `null` |
| `modified` | timestamp | *(indexer-computed)* Block time of the latest [ActivityItem](#activityitem) with `entity_type` `CREDENTIAL_SCHEMA` and this key; `created` when there is none |
| `archived_at` | timestamp \| null | *(indexer-computed)* Block time of the `archive_credential_schema` that set `archived` to `true`; `null` while not archived, and for a schema archived in the genesis state |
| `creation_fee` | [Coin](#coin) \| null | *(indexer-computed)* Creation fee paid at creation, from the `creation_fee` attribute of `create_credential_schema`; `null` for a schema seeded from genesis |
| counters | number, `tu` decimal | *(indexer-computed)* The `CredentialSchema` counter fields of [Standard List Filters](#standard-list-filters), scoped to the schema: `accreditations` and its per-role fields, `participations` and its per-role fields, `tu`, `issued`, `verified`, `ecosystem_slash_events` |

Sources:

- `create_credential_schema`: `id` = `schema_id`, `created` = `now`, `json_schema` = the attribute (already canonical with its `$id`); `credential_anchoring` = the attribute when present (defaulted to `CREDENTIAL_ANCHORING_NO_DIGEST`), else the decoded message's. Every other field, `ecosystem_id` included, from the decoded message: the five validity periods (`value` of each, `0` when absent), the enums (sent as numbers, mapped to their names), `verifier_credential_schema_ids`, `presentation_validity_period` (`"0s"` when absent), `pricing_asset_type`, `pricing_asset`, `digest_algorithm`. `archived` false, `root_accreditation_ids` `[]`.
- `update_credential_schema`: the attributes carry the full state after the update: the five validity periods (days), `presentation_validity_period` (bare seconds, rendered `"<seconds>s"`), `verifier_credential_schema_ids` (comma-joined ids; an absent attribute is the empty list).
- `archive_credential_schema`: `archived` = the decoded message's `archive`; the event carries no value.
- `create_root_accreditation`: appends `accreditation_id` to `root_accreditation_ids`. `revoke_accreditation` and `expire_accreditation` of an entry of role `ECOSYSTEM`: remove it. An `ECOSYSTEM` entry that ends by time leaves `root_accreditation_ids` when its `expire_accreditation` is processed, as on chain, and never after `expire_accreditation_skipped` ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 1). Note: VPR open point, verifiable-trust-vpr-spec#201 item 12.
- Genesis `credential_schemas[]`: every field as given, `json_schema` included. A genesis, first or exported, holds every `json_schema` as the VPR stores it, with its `$id` and in JCS form ([MOD-CS-MSG-1-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-msg-1-3-create-credential-schema-execution)), and one that does not satisfy the rules of [MOD-CS-MSG-1-2-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-msg-1-2-1-create-credential-schema-basic-checks) for that form makes the genesis invalid ([Initial Data Requirements](https://verana-labs.github.io/verifiable-trust-vpr-spec/#initial-data-requirements)). A restart under a new chain id therefore changes no `$id` and no `json_schema_id`. Note: node deviation, genesis `json_schema`: the node at the pinned commit sets the `$id` at import ([Genesis and restarts](#genesis-and-restarts)) and canonicalizes the schema; verana-labs/verana-node#169 keeps it as given and refuses one that is not in JCS form.
- `title`, `description`, `json_schema_digest_sri` and `ecs_kind`: computed once, when the schema is created or seeded from genesis. The reference digests are those of [ECS-EC] in the version of the Verifiable Trust specification this document is written against ([About this Document](#about-this-document)). `json_schema` never changes after creation ([[MOD-CS-MSG-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-msg-2-update-credential-schema) does not update it). [ECS-EC] keeps them from the stable v5 until v6, and a schema whose digest is none of them is not essential.

The value of `presentation_validity_period` or `verifier_credential_schema_ids` in force at a time t is read with `At-Block-Height` at the last block whose time is at or before t, or from [Get Credential Schema History](#idx-cs-qry-5-get-credential-schema-history). For a transaction, the value in force is the one when that transaction executed: an `update_credential_schema` later in the same block does not apply to it, and the history gives the order within the block.

#### [IDX-CS-QRY-1] Get Credential Schema

`GET /v5/credential-schema/get/{id}`

Retrieve one credential schema. *Aligned with VPR [[MOD-CS-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-2-get-credential-schema).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The schema id |

**Response:** `{ schema: CredentialSchema, block_height }`.

**Errors:** 404 when no schema has that id at the response block.

#### [IDX-CS-QRY-2] List Credential Schemas

`GET /v5/credential-schema/list`

Retrieve a paginated, filtered list of credential schemas. The chain has no list of credential schemas. *Indexer-specific ([[MOD-CS-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-1-void) is void: listing the schemas of an ecosystem is an indexer function).*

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
| `json_schema_digest_sri` | string | no | Schemas whose `json_schema_digest_sri` is this SRI string, compared exactly; percent-encoded in the query ([Bytes and digests](#bytes-and-digests)) |
| `ecs_kind` | enum | no | Schemas whose `ecs_kind` is this value |
| `modified_after` | timestamp | no | Schemas whose `modified` is strictly after this time |
| *(standard list filters)* | | no | See [Standard List Filters](#standard-list-filters) |

Supports pagination through `max_id`, `min_id`, `limit` and `sort`, as explained in [Pagination](#pagination).

**Response:** `{ schemas: CredentialSchema[], block_height }`, each as in [Get Credential Schema](#idx-cs-qry-1-get-credential-schema).

**Errors:** 400 on an unknown enum name.

#### [IDX-CS-QRY-3] Get JSON Schema

`GET /v5/credential-schema/js/{id}`

Retrieve the JSON Schema document of a credential schema: the stored canonical string, whose `$id` the chain set to `vpr:verana:<vpr id>:cs:<id>`. Clients dereferencing a `vpr:verana:…:cs:<id>` reference SHOULD use this method. *Aligned with VPR [[MOD-CS-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-3-render-json-schema).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The schema id |

**Response:** the `json_schema` string as stored, byte for byte, with `Content-Type: application/schema+json`. The indexer MUST NOT re-canonicalize, reformat or rewrite it.

**Errors:** 404 when no schema has that id at the response block.

#### [IDX-CS-QRY-4] Get Credential Schema Params

`GET /v5/credential-schema/params`

Retrieve the cs module parameters in force at the response block. *Aligned with VPR [[MOD-CS-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-qry-4-list-module-parameters).*

(No method-specific parameters.)

**Response:** `{ params: { credential_schema_schema_max_size, credential_schema_issuer_grantor_accreditation_validity_period_max_days, credential_schema_verifier_grantor_accreditation_validity_period_max_days, credential_schema_issuer_accreditation_validity_period_max_days, credential_schema_verifier_accreditation_validity_period_max_days, credential_schema_holder_accreditation_validity_period_max_days, credential_schema_presentation_validity_period_max_days, credential_schema_creation_fee }, block_height }`. `credential_schema_schema_max_size` (bytes) and `credential_schema_creation_fee` (minor units of `main_fiat_currency`) are decimal strings; the six maximums (days) are numbers. Source: genesis, then each (`cs`, `update_module_parameters`) event: the parameters named in its decoded message's `keys` (all of them when it carries no `keys`) take their values from its `params`.

#### [IDX-CS-QRY-5] Get Credential Schema History

`GET /v5/credential-schema/history/{id}`

Retrieve the activity timeline of a credential schema, newest first: creation, updates of its validity periods, presentation validity period and verifier schema list, archiving, and changes of its root entries. *Indexer-specific.*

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

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` (path) | uint64 | yes | The accreditation id |
| `trust_data` | enum | no | `summary` \| `full`; see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |
| `for_corporation_id` | uint64 | no | Adds `available_actions` and `unavailable_actions` for this corporation, see [Available Actions Semantics](#available-actions-semantics) |

**Response:** `{ "block_height": string, "accreditation": Accreditation }`. The `Accreditation` object carries:

- **On-chain fields**, with the node's names and rendering ([`Accreditation`](https://verana-labs.github.io/verifiable-trust-vpr-spec/#accreditation)): `id`, `schema_id`, `role` (`ISSUER`, `VERIFIER`, `ISSUER_GRANTOR`, `VERIFIER_GRANTOR`, `ECOSYSTEM`, `HOLDER`), `vs_id`, `created`, `effective_from` (null until the first validation), `effective_until` (null = no end), `validation_fees`, `issuance_fees`, `verification_fees` (integer strings in the pricing unit of the schema), `validator_accreditation_id` (`null` for a root entry, [Integers](#integers)), `onboarding_state` (`PENDING`, `VALIDATED`), `onboarding_exp` (nullable), `onboarding_last_state_change`, `onboarding_fees`, `onboarding_deposit` (integer strings), `onboarding_funding_account` (`""` when nothing is escrowed), `onboarding_summary_digest` (SRI string, `""` when none), `issuance_fee_discount`, `verification_fee_discount` (decimals between `0` and `1`), `vua_reward_rate` (decimal, `null` = the td `vua_reward_rate` applies). For a deleted entry these are the values it had when it ended.
- **Identity** *(indexer-computed)*:
  - `vid`: the identifier of `vs_id` at the response block ([VidRef](#vidref));
  - `corporation_id`: the owner of `vs_id`;
  - `ecosystem_id`: the ecosystem of `schema_id`;
  - `validator_vs_id`, `validator_corporation_id`: the `vs_id` of the validator entry and its owner; `null` for a root entry. The validator entry may be deleted: its last state gives both values;
  - `resolved_names` (object): the [resolved names](#resolved-names) of `vs_id` at the response block, with the names and `trusted`.
- **Activity** *(indexer-computed)*: `modified`, the block time of the latest [ActivityItem](#activityitem) of the entry (`entity_type` `ACCREDITATION`) at or before the response block; `adjusted`, the block time of the latest `set_accreditation_effective_until` of the entry, `null` when none.
- **State** *(indexer-computed, at the time of the response block)*: `accreditation_state`, `renewal_pending`, `active`, `recognized`, `excluded_above`, as defined in [Accreditation State](#accreditation-state); `barred` (boolean): the participation or the corporation is barred.
- **Deletion** *(indexer-computed)*: `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason`, `deleted_tx_hash` ([DeletedMarker](#deletedmarker)).
- `participation`: the [ParticipationSummary](#participationsummary) of (`vs_id`, `schema_id`, `role`) at the response block: the live deposit when one exists, else its latest deleted row.
- `creation_path`, `corporation_available_actions[]`, `validator_available_actions[]`, `controller_available_actions[]` *(indexer-computed)*: see [Available Actions Semantics](#available-actions-semantics). A deleted entry keeps its `creation_path` and carries only participation actions ([Actions on deleted entries](#actions-on-deleted-entries)).
- `available_actions`, `unavailable_actions` *(indexer-computed)*: present only with `for_corporation_id`: the actions of that corporation on the entry, and those it cannot take, with their reasons; see [Available Actions Semantics](#available-actions-semantics) and [Unavailable action reasons](#unavailable-action-reasons).
- `onboarding_eligibility` *(indexer-computed)*: present only in [List Accreditations](#idx-ac-qry-2-list-accreditations) with `applicant_vs_id` and `applicant_role`: whether that service entry can start an onboarding in that role with this entry as validator, see [Onboarding eligibility](#onboarding-eligibility).
- **Counters** *(indexer-computed)*: the `Accreditation` counter fields of [Standard List Filters](#standard-list-filters):
  - `accreditations` and its six per-role fields: active entries of the entry's sub-tree, per [Active Accreditation Count Semantics](#active-accreditation-count-semantics);
  - `tu`: the `tu` of the entry's own participation (`"0.000000000000000000"` when it has no deposit);
  - `issued`: `credential_issuance` records whose `issuer_accreditation_id` is `id`;
  - `verified`: `credential_presentation` records whose `verifier_accreditation_id` is `id`;
  - `ecosystem_slash_events`: `slash_participation_trust_deposit` events on the entry's own participation.
- **Children** *(indexer-computed)*: `children` (number) and its five per-role fields `children_issuer_grantor`, `children_issuer`, `children_verifier_grantor`, `children_verifier`, `children_holder`: the live entries whose `validator_accreditation_id` is this entry at the response block, in every [`accreditation_state`](#accreditation-state) a live entry can have (`PENDING`, `FUTURE`, `ACTIVE`, `BARRED`, and `EXPIRED` for a stored pending renewal). Unlike `accreditations`, they count direct children only, pending and barred ones included. An `ECOSYSTEM` entry has no validator, so it is never a child.
- `trust_data`: when requested, the [VT Summary Envelope](#vt-summary-envelope) for `vid`.

The indexer keeps the children counts per (entry, role) as height-versioned values, as it keeps the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics): +1 at the block that creates a child (`start_onboarding`, `self_create_accreditation`, or genesis at the initial height), −1 at the child's `deleted_height` ([Deleted and Expired Entries](#deleted-and-expired-entries)). For a child that ends by time, that block is found by the time-driven trigger of [Per-block evaluation](#per-block-evaluation). A child's validator never changes, and a deleted entry keeps the count of its live children.

The indexer maintains the on-chain fields from the events of the [Event table](#event-table) and the decoded messages, never by reading `/ac/v1/get`:

| Event | Fields set |
| --- | --- |
| GENESIS `ac.accreditations[]` | Every field, as given (due entries included) |
| `start_onboarding` | Creates the entry: `id`, `schema_id`, `role`, `vs_id`, `validator_accreditation_id` from the event; `validation_fees`, `issuance_fees`, `verification_fees`, `vua_reward_rate` from the message; `created` and `onboarding_last_state_change` = `now`; `onboarding_state` `PENDING`; `onboarding_fees` and `onboarding_deposit` = the amounts of the event's coins; `onboarding_funding_account` from the event (`""` when absent); the discounts `0`; every other field null or empty |
| `renew_onboarding` | `onboarding_state` `PENDING`; `onboarding_last_state_change` = `now`; `onboarding_fees`, `onboarding_deposit`, `onboarding_funding_account` as for `start_onboarding` |
| `validate_onboarding` | `onboarding_state` `VALIDATED`; `onboarding_last_state_change` = `now`; `effective_from`, `effective_until`, `onboarding_exp` from the event (an absent attribute = null); `onboarding_fees`, `onboarding_deposit` `0`, `onboarding_funding_account` `""`; `onboarding_summary_digest` from the message when it is not empty. On a first validation (`effective_from` was null) also the three fees and the two discounts from the message |
| `withdraw_onboarding_request` | `outcome` = `validated`: `onboarding_state` `VALIDATED`, `onboarding_last_state_change` = `now`, escrow fields cleared as above. `outcome` = `deleted`: the entry ends |
| `create_root_accreditation` | Creates a `VALIDATED` `ECOSYSTEM` entry with `validator_accreditation_id` `null`; `effective_from` from the event when present, else from the message; `effective_until` and the three fees from the message; `created` and `onboarding_last_state_change` = `now` |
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
    "resolved_names": {
      "service_name": "Helvetia Trust",
      "controller_name": "Helvetia Trust",
      "controller_kind": "ORGANIZATION",
      "trusted": true
    },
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
    "deleted_tx_hash": null,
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
    "children": 0,
    "children_issuer_grantor": 0,
    "children_issuer": 0,
    "children_verifier_grantor": 0,
    "children_verifier": 0,
    "children_holder": 0,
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
      "end_reason": null,
      "deleted_tx_hash": null
    }
  }
}
```

#### [IDX-AC-QRY-2] List Accreditations

`GET /v5/accreditation/list`

Retrieve a paginated, filtered list of `Accreditation` entries across the network. The chain lists the entries of one `vs_id` only; every other listing is served here. *Aligned with VPR [[MOD-AC-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-1-list-accreditations)*, without its required `vs_id` and its 1,024 cap.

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
| `validator_accreditation_id` | uint64 | no | Entries whose validator is this entry. Root entries have none: they are the entries of `role` `ECOSYSTEM` |
| `validator_corporation_id` | uint64 | no | Entries whose `validator_corporation_id` is this corporation; root entries never match |
| `only_valid` | boolean | no | `true` keeps only entries with `active` = `true`, as the node's `only_valid` |
| `barred` | boolean | no | Filter on `barred` |
| `when` | timestamp | no | Entries whose window contains this time: `effective_from` at or before it, `effective_until` null or after it |
| `min_effective_until` / `max_effective_until` | timestamp | no | Bounds on `effective_until` (lower inclusive, upper exclusive); an entry whose `effective_until` is null never matches |
| `modified_after` | timestamp | no | Entries whose `modified` is strictly after this time |
| `include_deleted` | boolean | no | Default `false`. `true` includes deleted entries |
| `q` | string | no | Text search on the [resolved names](#resolved-names) and the identifier of each entry's `vs_id`, as defined there. With `schema_id`, it searches the tree of one schema |
| `trusted` | boolean | no | Filter on the trust result of the current identifier of `vs_id`, see the [`trusted` filter](#trust_data-query-parameter) |
| `trust_data` | enum | no | `summary` \| `full` |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |
| `for_corporation_id` | uint64 | no | Adds `available_actions` and `unavailable_actions` for this corporation to each entry, see [Available Actions Semantics](#available-actions-semantics) |
| `applicant_vs_id` | uint64 | conditional | With `applicant_role`: adds `onboarding_eligibility` to each entry, for an onboarding of this service entry with the entry as validator ([Get Accreditation](#idx-ac-qry-1-get-accreditation)). Both or neither |
| `applicant_role` | enum | conditional | The role the applicant asks for: `ISSUER_GRANTOR` \| `VERIFIER_GRANTOR` \| `ISSUER` \| `VERIFIER` \| `HOLDER`, the roles of [[MOD-AC-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-1-start-onboarding). Both or neither. It does not filter: `role` filters the returned entries |
| *(standard list filters)* | | no | See [Standard List Filters](#standard-list-filters) |

Filters combine with AND. State filters are evaluated at the time of the response block. Supports `limit`, `min_id`, `max_id` and `sort` on `id` ([Pagination](#pagination), [`sort` query parameter](#sort-query-parameter)).

**Response:** `{ "block_height": string, "accreditations": Accreditation[] }`, each entry as in [Get Accreditation](#idx-ac-qry-1-get-accreditation).

Errors: 400 for a malformed or unknown filter value, or when only one of `applicant_vs_id` and `applicant_role` is given; 404 when `applicant_vs_id` names no verifiable service entry at the response block.

#### [IDX-AC-QRY-3] Get Accreditation History

`GET /v5/accreditation/history/{id}`

Retrieve the activity timeline of one `Accreditation` entry. The history survives the deletion of the entry: it is the only record of a revoked, slashed, withdrawn or expired entry. *Indexer-specific.*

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

Note: VPR open point, verifiable-trust-vpr-spec#204 item 5.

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
  "msg_type": "MSG_TYPE_VALIDATE_ONBOARDING",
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
  },
  "previous": {
    "onboarding_state": "PENDING",
    "onboarding_last_state_change": "2026-12-01T06:50:00Z",
    "effective_from": null,
    "effective_until": null,
    "onboarding_exp": null,
    "onboarding_fees": "0",
    "onboarding_deposit": "0",
    "onboarding_funding_account": ""
  }
}
```

#### [IDX-AC-QRY-4] Find Beneficiaries

`GET /v5/accreditation/beneficiaries`

Return the entries that an exchange pays: the issuer branch and, for a presentation, the issuer entry and the verifier branch, up to the active root of the schema, barred entries left out. Holders and verifiers use it to compute the fees of an exchange before they accept it. *Aligned with VPR [[MOD-AC-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-4-find-beneficiaries).*

The indexer MUST NOT compute the set itself. It proxies the node's `GET /ac/v1/beneficiaries` at the response block ([Chain-Proxied Fields](#chain-proxied-fields)), passing the node's request parameters unchanged and the height in the `x-cosmos-block-height` header.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `schema_id` | uint64 | yes | The schema of the exchange |
| `verification` | boolean | yes | `true` for a presentation, `false` for an issuance |
| `issuer_accreditation_id` | uint64 | conditional | The issuer's `ISSUER` entry. Exactly one of `issuer_accreditation_id` and `issuer_vs_id` |
| `issuer_vs_id` | uint64 | conditional | The issuer's service entry, when it holds no active entry |
| `verifier_accreditation_id` | uint64 | conditional | The verifier's `VERIFIER` entry, which MUST be active. Presentation only; at most one of the two verifier references |
| `verifier_vs_id` | uint64 | conditional | The verifier's service entry, when it holds no active entry. No verifier reference at all denotes a Verifiable User Agent |
| `trust_data` | enum | no | `summary` \| `full`, for the identifier of each returned entry's `vs_id`, see [`trust_data` query parameter](#trust_data-query-parameter). Not passed to the node |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter). Not passed to the node |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). Not passed to the node |

**Response:** `{ "block_height": string, "accreditations": Accreditation[] | null }`: the node's entries, ordered by id, each completed with the identity fields of [Get Accreditation](#idx-ac-qry-1-get-accreditation) (`vid`, `corporation_id`, `ecosystem_id`, `validator_vs_id`, `validator_corporation_id`, `resolved_names`) from the indexer's state at that block, and with `trust_data` when requested. `accreditations` is `null` when the node cannot answer for that block (state pruned, node unreachable).

The set at block H reflects the state after H. The amounts an exchange actually paid are those of its record's settlement ([Get Exchange Record](#idx-ex-qry-1-get-exchange-record)), not a later call to this method.

Note: VPR open point, verifiable-trust-vpr-spec#201 items 15 and 26.

Errors: 400 when the reference form is wrong (no or two issuer references, a verifier reference with `verification=false`, two verifier references) or when the node answers InvalidArgument (an inactive verifier entry, an entry of another schema or role, a service-entry reference for a party that holds an active entry); 404 with the node's message when the node answers NotFound (unknown schema, entry or service entry).

#### [IDX-AC-QRY-5] Pending Flat

`GET /v5/accreditation/pending/flat`

Return the open validation tasks of a corporation: every live `Accreditation` entry with `onboarding_state` `PENDING` (a new onboarding, or a renewal whose `effective_until` is null or after the time of the response block) whose validator entry is live and owned by that corporation, grouped by ecosystem, then by schema. A validator uses it to check an `onboarding-request` ([VT-PROTO-OP-1](https://verana-labs.github.io/verifiable-trust-spec/#vt-proto-op-onboarding-process)): the entry exists, is pending, and its validator is one of the corporation's entries; the entry's `vid` is its current identifier. *Indexer-specific.*

Scoping is by corporation. Which accounts may act on a task is not part of the answer: a delegate holding `MSG_TYPE_VALIDATE_ONBOARDING` for the corporation ([List Delegate Authorizations](#idx-de-qry-1-list-delegate-authorizations)), the VS account of the validator entry's service when its `msg_types` include it ([Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service)), or the corporation's group.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | yes | The corporation that owns the validator entries |
| `trust_data` | enum | no | `summary` \| `full`, applied to each pending entry |
| `for_corporation_id` | uint64 | no | Adds `available_actions` and `unavailable_actions` for this corporation to each pending entry, see [Available Actions Semantics](#available-actions-semantics) |
| `limit` | integer | no | 1..1024, default 64; caps the number of ecosystems returned. `min_id` / `max_id` bound the ecosystem id, so the next page starts at the last ecosystem id + 1 |

**Response:** `{ "block_height": string, "ecosystems": EcosystemPending[] }`, ordered by ecosystem id. Each `EcosystemPending` carries:

- `id`, `vs_id`, `vid`: the ecosystem, its service entry and that entry's identifier at the response block;
- `pending_tasks` (number) *(indexer-computed)*: the pending entries under this ecosystem;
- `schemas[]: CredentialSchemaPending[]`, ordered by schema id. Each carries `id`, `title` and `description` *(indexer-computed, from the JSON Schema `title` and `description`)*, `pending_tasks` (number), and `pending_accreditations[]`: the pending entries of the schema, ordered by id, each an `Accreditation` as in [Get Accreditation](#idx-ac-qry-1-get-accreditation).

A pending renewal past its `effective_until` is not a task: it can no longer be validated ([MOD-AC-MSG-3-2-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-3-2-1-validate-onboarding-basic-checks)), only withdrawn or revoked. It stays live until then, and [List Accreditations](#idx-ac-qry-2-list-accreditations) returns it with `accreditation_state` `EXPIRED` ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 2). An entry whose validator entry is deleted is not a task either: it can no longer be validated, only withdrawn. One validator entry can hold several pending entries.

Errors: 400 when `corporation_id` is missing or malformed, or `limit` is out of range; 404 when no corporation with that id exists at the requested block.

#### [IDX-AC-QRY-6] Get Accreditation Params

`GET /v5/accreditation/params`

Retrieve the accreditation module parameters. *Aligned with VPR [[MOD-AC-QRY-6]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-6-list-accreditation-module-parameters).*

No method-specific parameters.

**Response:** `{ "block_height": string, "params": { "accreditation_max_entries_per_participation": number } }`, as the node's `/ac/v1/params`. Source: the genesis `ac.params`, then each `ac` `update_accreditation_module_parameters` event whose decoded message names the parameter in `keys` or carries no `keys`, with the value from its `params` (the event type of this module differs from the `update_module_parameters` of the others).

### Trust Deposit methods

A corporation has one `TrustDeposit`, which the chain never deletes, and one `ParticipationTrustDeposit` per participation (`vs_id`, `schema_id`, `role`), which it deletes with no event when it is empty. Trust units are decimals with 18 fractional digits. Fiat amounts are decimals in minor units of `main_fiat_currency`. The fiat value of a balance at a time T is `tu × tu_peg_value` at T ([Trust Unit Index](https://verana-labs.github.io/verifiable-trust-vpr-spec/#trust-unit-index)). Apart from `fiat_value` and the first-genesis gas price of [Get Network Gas Price](#idx-td-qry-9-get-network-gas-price), every amount is taken from the events as emitted, never recomputed.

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

`slash_participation_trust_deposit` names the owning corporation in `corporation_id`. `set_participation_exclusion` carries `corporation_id` only with a bar change; otherwise the corporation is the owner of `vs_id`. After each batch, the indexer tests every participation the batch touched for emptiness and marks an empty one deleted with `end_reason` `EMPTIED` ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 3). A mint whose units round to 0 leaves a cost basis and keeps the deposit. Note: node deviation, [ParticipationTrustDeposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#participationtrustdeposit): the node also requires `fiat_cost` 0, which keeps the ledger invariant; verifiable-trust-vpr-spec#199 item 23 proposes it for the VPR.

`EcosystemBar` entries follow the `bar_change` attribute (`added` or `removed`) of `ac` `slash_participation_trust_deposit`, `ac` `set_participation_exclusion` and `td` `repay_slash`, with `ecosystem_id` and `corporation_id` from the same event: `added` appends the event's participation key, `removed` removes it, and the entry is deleted with its last key ([BAR-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#bar-check-2-maintenance)). Genesis `td.ecosystem_bars[]` seeds them.

#### Repay Amount

`TrustDeposit` and `ParticipationTrustDeposit` carry `repay_amount` ([Coin](#coin) \| null) *(indexer-computed)*: what [[MOD-TD-MSG-6]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-6-repay-slash) would debit at T to repay the deposit's debt. It is computed as the node computes it, from `unrepaid_fiat` and the exchange rate entry of [[XRG]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#xrg-genesis-exchange-rate) (base FIAT `main_fiat_currency`, quote COIN `uvna`, [Get Exchange Rate](#idx-xr-qry-1-get-exchange-rate)) at the response block:

- P = 10^`rate_scale` / `rate`, rounded down to 18 fractional digits: the price of one `uvna` in minor fiat units;
- `repay_amount` = `unrepaid_fiat` / P, rounded up to an integer number of `uvna`. It is `{ "denom": "uvna", "amount": "0" }` when `unrepaid_fiat` is 0: the repayment then transfers nothing.

`repay_amount` is `null` when `unrepaid_slash` is 0, on a deleted deposit, and when the node would refuse the repayment for its price: the rate entry is disabled or expired at T, or P or the `tu_peg_value` in force is 0. A repayment pays the amount computed in its own block, so a rate update after the response block changes it.

#### [IDX-TD-QRY-1] Get Trust Deposit

`GET /v5/trust-deposit/get/{corporation_id}`

Retrieve the trust deposit of a corporation, with its last network slash and repayment and a count of its participations. *Aligned with VPR [[MOD-TD-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-1-get-trust-deposit).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` (path) | uint64 | yes | The corporation |

**Response:** `{ "block_height": string, "trust_deposit": TrustDeposit }`. `TrustDeposit` is the [TrustDepositSummary](#trustdepositsummary) (on-chain `corporation_id`, `tu`, `fiat_cost`, `unrepaid_slash`, `unrepaid_fiat`, `slash_count`, `excluded`; `tu_peg_value` as the node returns it; `fiat_value`, `barred` derived) plus, *(indexer-computed)*:

- `last_slashed`, `last_slashed_height`: block time and height of the latest `td` `slash_trust_deposit` of the corporation; `null` when none;
- `last_repaid`, `last_repaid_height`: the same for the latest network-form `td` `repay_slash`; `null` when none;
- `participations` (number): live `ParticipationTrustDeposit` rows of the corporation's service entries;
- `barred_participations` (number): those of them that are barred;
- `ecosystem_bars` (number): live `EcosystemBar` entries of the corporation;
- `repay_amount` ([Coin](#coin) \| null): the amount that repays the network debt at T ([Repay Amount](#repay-amount)).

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
    "ecosystem_bars": 0,
    "repay_amount": null
  }
}
```

#### [IDX-TD-QRY-2] Get Trust Deposit Params

`GET /v5/trust-deposit/params`

Retrieve the trust deposit module parameters and the pending decay rate. *Aligned with VPR [[MOD-TD-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-2-list-module-parameters).*

No method-specific parameters.

**Response:** `{ "block_height": string, "params": Params, "pending_tu_decay_rate": string | null }`, as the node's `/td/v1/params`. `Params` carries `trust_deposit_rate`, `main_fiat_currency`, `tu_peg_value_genesis`, `tu_decay_rate`, `epoch_length` (`"<seconds>s"`), `vua_reward_rate`, `vna_total_supply` (integer string), `network_gas_price` (minor fiat units per gas) and `max_gas_per_msg_type[]` (`{ "msg_type_url": string, "max_gas": string }`).

Sources:

- genesis `td.params` and `td.pending_tu_decay_rate`;
- each `td` `update_module_parameters`: each parameter named in the decoded message's `keys` (every parameter when it carries no `keys`, its `tu_decay_rate` being the rate in force) takes its value from msg `params`, except `tu_decay_rate`, which keeps its value: a named `tu_decay_rate` is stored as the pending rate ([[MOD-TD-MSG-4-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-4-3-update-module-parameters-execution)). `pending_tu_decay_rate` = the event's `pending_tu_decay_rate` attribute, or `null` when it is absent (no rate pending after the update; naming the rate in force clears it);
- each `td` `close_epoch` carrying `applied_tu_decay_rate`: `tu_decay_rate` = that value, `pending_tu_decay_rate` = `null`.

`tu_decay_rate` is the rate the next boundary applies. A pending rate is applied after the decline of the boundary that applies it, so it first governs the following boundary.

Note: VPR open point, verifiable-trust-vpr-spec#199 item 8.

Note: VPR open point, verifiable-trust-vpr-spec#199 item 26.

#### [IDX-TD-QRY-3] Get Trust Deposit History

`GET /v5/trust-deposit/history/{corporation_id}`

Retrieve the activity timeline of a corporation's `TrustDeposit`. *Indexer-specific.*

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

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_id` | uint64 | yes | The participation's service entry |
| `schema_id` | uint64 | yes | Its schema |
| `role` | enum | yes | Its role, `AccreditationRole` name |
| `for_corporation_id` | uint64 | no | Adds `available_actions` and `unavailable_actions` for this corporation, see [Participation actions](#participation-actions) |

**Response:** `{ "block_height": string, "participation_trust_deposit": ParticipationTrustDeposit, "tu_peg_value": string }`. `ParticipationTrustDeposit` is the [ParticipationSummary](#participationsummary) plus, *(indexer-computed)*:

- `id`: the indexer row id of the deposit row; a deposit created again after it was emptied is a new row ([Pagination](#pagination));
- `vid`: the identifier of `vs_id` at the response block;
- `last_slashed`, `last_slashed_height`: the latest `ac` `slash_participation_trust_deposit` of the participation; `null` when none;
- `last_repaid`, `last_repaid_height`: the latest participation-form `td` `repay_slash`; `null` when none;
- `slashed_tu`, `slashed_fiat`: the sums of `tu_amount` and `slashed_fiat` of the `ac` `slash_participation_trust_deposit` events of this deposit row;
- `repaid_tu`, `repaid_fiat`: the sums of `debt_tu` and `debt_fiat` of its participation-form `td` `repay_slash` events;
- `corporation_barred` (boolean): the `TrustDeposit` of `corporation_id` is barred;
- `ecosystem_barred` (boolean): an `EcosystemBar` exists for (`ecosystem_id`, `corporation_id`);
- `repay_amount` ([Coin](#coin) \| null): the amount that repays the participation's debt at T ([Repay Amount](#repay-amount));
- `available_actions`, `unavailable_actions`: present only with `for_corporation_id`, see [Participation actions](#participation-actions).

The key is reusable: the method returns the live deposit when one exists, else the latest deleted one. The chain answers NotFound for an absent deposit, which means neither barred nor excluded.

Errors: 400 when a key parameter is missing or malformed, or `for_corporation_id` is malformed; 404 when the participation never had a deposit at or before the requested block.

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
    "deleted_tx_hash": "1BD0186238316057611D33D2101F0030FD5585260CFED7262E89ACC074735A9E",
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
    "ecosystem_barred": false,
    "repay_amount": null
  },
  "tu_peg_value": "100.000000000000000000"
}
```

#### [IDX-TD-QRY-5] List Participation Trust Deposits

`GET /v5/trust-deposit/participations`

Retrieve participation deposits across the network. The chain reads them by full key only. Participations are their own resource: an entry-less participation is listed here and is not an accreditation. *Indexer-specific.*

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
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |
| `for_corporation_id` | uint64 | no | Adds `available_actions` and `unavailable_actions` for this corporation to each deposit, see [Participation actions](#participation-actions) |

Supports `limit`, `min_id`, `max_id` and `sort` on the row `id` ([Pagination](#pagination)).

**Response:** `{ "block_height": string, "participation_trust_deposits": ParticipationTrustDeposit[] }`, each as in [Get Participation Trust Deposit](#idx-td-qry-4-get-participation-trust-deposit), with `tu_peg_value` once at the top level. With `trust_data`, each deposit gets a `trust_data` field for the current identifier of its `vs_id`.

Errors: 400 for a malformed filter value, or a `trust_data` or `trust_sections` value that is not listed.

#### [IDX-TD-QRY-6] Get Participation Trust Deposit History

`GET /v5/trust-deposit/participation-history`

Retrieve the activity timeline of one participation deposit, across every deposit row the key has had. *Indexer-specific.*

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

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | yes | The ecosystem |
| `corporation_id` | uint64 | yes | The corporation |
| `expand` | enum | no | `participations`: each item of `participations[]` becomes the [ParticipationSummary](#participationsummary) of its key |

**Response:** `{ "block_height": string, "ecosystem_bar": EcosystemBar }`. `EcosystemBar` carries `id` *(indexer-computed: the indexer row id; a bar created again after it was cleared is a new row)*, the on-chain `ecosystem_id`, `corporation_id` and `participations[]` (`{ "vs_id", "schema_id", "role" }`, in the order they were added), and the [DeletedMarker](#deletedmarker) fields (`end_reason` `CLEARED` or `GENESIS_REMOVED`). A cleared entry returns the list as it was before the removal that cleared it. The key is reusable: the live entry when one exists, else the latest cleared one.

With `expand=participations`, each item is the [ParticipationSummary](#participationsummary) of its key at the response block, the deposit [Get Participation Trust Deposit](#idx-td-qry-4-get-participation-trust-deposit) returns for it (the live deposit, else the latest deleted one), in the same order. Its `unrepaid_slash` and `excluded` say why the participation is barred.

An `EcosystemBar` never feeds `accreditation_state`, `active` or `recognized` ([Accreditation State](#accreditation-state)).

Errors: 400 when a parameter is missing or malformed, or `expand` is not `participations`; 404 when the corporation was never barred in the ecosystem at or before the requested block (the chain answers NotFound when it is not barred).

#### [IDX-TD-QRY-8] List Ecosystem Bars

`GET /v5/trust-deposit/bars`

List the bars of an ecosystem or of a corporation. The chain reads them by full key only. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ecosystem_id` | uint64 | conditional | Bars in this ecosystem |
| `corporation_id` | uint64 | conditional | Bars of this corporation. At least one of the two |
| `include_deleted` | boolean | no | Default `false`; `true` includes cleared entries |
| `expand` | enum | no | `participations`, as in [Get Ecosystem Bar](#idx-td-qry-7-get-ecosystem-bar) |

Supports `limit`, `min_id`, `max_id` and `sort` on the row `id` ([Pagination](#pagination)).

**Response:** `{ "block_height": string, "ecosystem_bars": EcosystemBar[] }`, each as in [Get Ecosystem Bar](#idx-td-qry-7-get-ecosystem-bar).

Errors: 400 when neither filter is given, a value is malformed, or `expand` is not `participations`.

#### [IDX-TD-QRY-9] Get Network Gas Price

`GET /v5/trust-deposit/gas-price`

Return the price of gas for the current epoch, the end of that epoch and the gas caps of fee-granted transactions. Clients use it to sign a fee ([NET-FEE-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-2-required-fee)). *Aligned with VPR [[MOD-TD-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-qry-3-get-network-gas-price).*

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

The genesis value of `network_gas_price_native` is the td genesis `network_gas_price_native` when present (an exported genesis). At a first genesis it is absent and the node computes it once; the indexer computes it the same way, `network_gas_price` × `rate` / 10^`rate_scale` of the genesis exchange rate entry (base FIAT `main_fiat_currency`, quote COIN `uvna`), rounded down to 18 fractional digits ([NET-FEE-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#net-fee-1-network-gas-price)). `epoch_origin` is the td genesis `epoch_origin`, or, when absent, the genesis time truncated to whole seconds. An absent `last_closed_epoch` means no epoch has closed. Note: VPR open point, verifiable-trust-vpr-spec#199 item 13.

The price does not change inside an epoch. On a boundary whose recomputation failed (`network_gas_price_error` present), the event repeats the ending price, which stays. Note: VPR open point, verifiable-trust-vpr-spec#199 item 2.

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

Note: VPR open point, verifiable-trust-vpr-spec#199 item 1.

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
| `next_tu_peg_value` | string (decimal) | The value the next epoch close after `at` sets: `tu_peg_value` × (1 − `tu_decay_rate` in force at `at`), rounded down to 18 fractional digits *(indexer-computed)* |
| `next_epoch_ends` | timestamp | The end of the epoch n whose close sets `next_tu_peg_value`: `epoch_origin` + (n + 1) × `epoch_length` *(indexer-computed)* |

The value comes from the genesis `td.tu_peg_value` and each `td` `close_epoch.tu_peg_value`; when one block closes several epochs, the value after the block is that of its last `close_epoch`. The transactions of a boundary block mint at the value before the close: the peg a mint applied is its own `tu_peg_value` ([List Mints](#idx-td-qry-12-list-mints)).

`next_tu_peg_value` is the decline of step (3) of the boundary ([Trust Unit Index](https://verana-labs.github.io/verifiable-trust-vpr-spec/#trust-unit-index)), computed as the node computes it. That close is the close of the epoch after the chain's last closed epoch (the genesis `last_closed_epoch` included): the `epoch` of [Get Network Gas Price](#idx-td-qry-9-get-network-gas-price) at the last block whose time is at or before `at`. It happens at the first block whose time is at or after `next_epoch_ends`, the `epoch_ends` of Get Network Gas Price at that block. A pending decay rate is applied at step (4), after the decline, so it does not change this value ([Get Trust Deposit Params](#idx-td-qry-2-get-trust-deposit-params)). A block that closes several epochs applies one decline per epoch; `next_tu_peg_value` is the first of them.

When no block's time is at or before `at` (an `at` from the genesis time to before the time of the first block), the genesis state stands for that block: `tu_peg_value` is the genesis value, `last_closed_epoch` is `null`, and the next close is that of the epoch after the genesis `last_closed_epoch`, with `tu_decay_rate` the genesis value.

Errors: 400 when `at` is malformed, before the genesis time, or after the time of the response block.

#### [IDX-TD-QRY-12] List Mints

`GET /v5/trust-deposit/mints`

List the trust unit mints ([MOD-TD-MSG-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-td-msg-1-mint-trust-units)), one row per `td` `mint_trust_units` event. A mint is a module call: no message carries its values. *Indexer-specific.*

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

#### [IDX-TD-QRY-13] List Sanctions

`GET /v5/trust-deposit/sanctions`

List the slashes, exclusions and repayments of trust deposits, network-wide, by ecosystem or by corporation: one row per `ac` `slash_participation_trust_deposit`, `ac` `set_participation_exclusion`, `td` `slash_trust_deposit`, `td` `set_corporation_exclusion` and `td` `repay_slash` event. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `kind` | enum | no | `ECOSYSTEM_SLASH`, `PARTICIPATION_EXCLUSION`, `NETWORK_SLASH`, `CORPORATION_EXCLUSION` or `REPAYMENT` |
| `corporation_id` | uint64 | no | Rows whose `corporation_id` is this corporation |
| `ecosystem_id` | uint64 | no | Rows of participations of the schemas of this ecosystem; rows without a participation never match |
| `min_time` / `max_time` | timestamp | no | Block time lower bound (inclusive) and upper bound (exclusive) |

Supports `limit`, `min_id`, `max_id` and `sort` on the row `id` ([Pagination](#pagination)).

**Response:** `{ "block_height": string, "sanctions": Sanction[] }`, the rows of events at or before the response block. Each `Sanction`:

| Field | Type | Source |
| --- | --- | --- |
| `id` | string | Indexer row id |
| `kind` | enum | *(indexer-computed)* from the event: `ECOSYSTEM_SLASH` (`ac` `slash_participation_trust_deposit`), `PARTICIPATION_EXCLUSION` (`ac` `set_participation_exclusion`), `NETWORK_SLASH` (`td` `slash_trust_deposit`), `CORPORATION_EXCLUSION` (`td` `set_corporation_exclusion`), `REPAYMENT` (`td` `repay_slash`, both forms) |
| `origin`, `height`, `time`, `tx_hash`, `msg_index`, `proposal_id`, `msg`, `msg_type_url`, `msg_type`, `signer` | | As in [ActivityItem](#activityitem), for the event |
| `acting_corporation_id` | string \| null | *(indexer-computed)* The acting corporation, as `corporation_id` of [ActivityItem](#activityitem): the ecosystem controller or validator ancestor that slashed, the controller that excluded, the corporation that repaid. `null` when the council acted; `proposal_id` is then the council proposal |
| `corporation_id` | string | The corporation whose deposit the row concerns: event `corporation_id`; for a `set_participation_exclusion` without `bar_change`, the owner of `vs_id` |
| `vs_id`, `schema_id`, `role` | | The participation, from the event; `null` for `NETWORK_SLASH`, `CORPORATION_EXCLUSION` and a network-form `REPAYMENT` |
| `vid`, `ecosystem_id` | string \| null | *(indexer-computed)*: the identifier of `vs_id` at that block; the ecosystem of `schema_id`; `null` without a participation |
| `percent` | string (decimal) \| null | Slashes: msg `percent`, the fraction of the units slashed |
| `exclude` | boolean \| null | Slashes: event `exclude` |
| `excluded` | boolean \| null | Exclusions: event `excluded`; `false` lifts an exclusion |
| `tu_amount` | string (decimal) \| null | Slashes: event `tu_amount` |
| `slashed_fiat` | string (decimal) \| null | Slashes: event `slashed_fiat` (`ac`) or `fiat_amount` (`td`) |
| `debt_tu`, `debt_fiat` | string (decimal) \| null | `REPAYMENT`: event attributes |
| `repay_amount` | [Coin](#coin) \| null | `REPAYMENT`: event `repay_amount` (bare uvna integer); `{ "denom": "uvna", "amount": "0" }` when the event has none, nothing being transferred |
| `funding_account` | string \| null | `REPAYMENT`: event `funding_account`; `null` when absent |
| `bar_change` | string \| null | Event `bar_change` (`added` or `removed`); `null` when absent |

A field that does not apply to the row's `kind` is `null`. Every value is taken from the event or its decoded message, never recomputed. A debt or an exclusion seeded from genesis has no row. The same events are items of [Get Trust Deposit History](#idx-td-qry-3-get-trust-deposit-history) and [Get Participation Trust Deposit History](#idx-td-qry-6-get-participation-trust-deposit-history).

Errors: 400 for a malformed filter value or an unknown `kind`.

### Distribution methods

At each epoch boundary the [distribution pool](https://verana-labs.github.io/verifiable-trust-vpr-spec/#term:distribution-pool) pays the validators, the council and the foundation, and burns the rest ([DIST-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#dist-1-epoch-payout-order)). The distribution module has no query service: the indexer is the only reader of its parameters and payouts. The per-validator block counters of the open epoch change every block with no event and are not served; each epoch's counters are known from its `pay_validator` events. The pool balance is the bank balance of the `ds` module account (`/cosmos/bank/v1beta1/balances/{address}`) and has no indexer method.

#### [IDX-DS-QRY-1] Get Distribution Params

`GET /v5/distribution/params`

Retrieve the distribution module parameters. *Indexer-specific*: VPR [[MOD-DS-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ds-msg-1-update-module-parameters) defines them and no query returns them.

No method-specific parameters.

**Response:** `{ "block_height": string, "params": Params }`. `Params` carries the node's `verana.ds.v1.Params` fields: `validator_node_budget`, `council_budget`, `foundation_budget` (decimals, minor fiat units per epoch), `validator_target_uptime`, `validator_min_uptime` (decimals), `foundation_account` (bech32), `vna_holder_max_yield_rate` (decimal, yearly), `unbonding_period` (`"<seconds>s"`), `bonding_enabled` (boolean).

Sources: the genesis `ds.params`, then each `ds` `update_module_parameters` event: the parameters named in its decoded message's `keys` (all of them when it carries no `keys`) take their values from its `params`. The values in force in a boundary block apply to that block's payout.

Note: VPR open point, verifiable-trust-vpr-spec#204 item 6.

#### [IDX-DS-QRY-2] List Epoch Payouts

`GET /v5/distribution/epochs`

List the payout of each closed epoch: blocks counted, council and foundation payouts, burn, and errors. One row per epoch closed by `td` `close_epoch`, completed from the `ds` events of the same epoch. *Indexer-specific.*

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

Every amount is the one emitted: a shortfall pro-rates the validators' payouts, and the council and foundation receive at most what remains. Note: VPR open point, verifiable-trust-vpr-spec#199 item 10. Bonded-holder yield is not paid by the node (no bonding mechanism exists), so the remainder after the three payments is burned.

Note: VPR open point, verifiable-trust-vpr-spec#199 item 1.

Note: VPR open point, verifiable-trust-vpr-spec#199 item 12.

Errors: 400 for a malformed bound or an unknown `payout_status`.

#### [IDX-DS-QRY-3] List Validator Payouts

`GET /v5/distribution/validator-payouts`

List the per-validator payouts, one row per `ds` `pay_validator` event: the blocks the validator signed and was a member for during the epoch, and what it was paid. *Indexer-specific.*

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
| `signed_blocks`, `member_blocks` | string | Event attributes; `member_blocks` counts every block of the epoch in which the validator held its seat, jailed or out of the active set included, except the first block of the chain, which has no last commit and is counted for no validator. The uptime is `signed_blocks` / `member_blocks` |
| `validator_payout` | [Coin](#coin) | Event `validator_payout` (bare uvna integer; `0` when the validator is owed nothing, as under `validator_min_uptime`, or when the payment failed) |
| `payout_error` | string \| null | Event `payout_error` |

A skipped or failed epoch has no rows. A validator with no member block in the epoch has no row. Note: VPR open point, verifiable-trust-vpr-spec#199 item 11. Note: VPR open point, verifiable-trust-vpr-spec#203 item 6. Note: node deviation, [DIST-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#dist-1-epoch-payout-order): the node at the pinned commit leaves out of `member_blocks` every block in which a bonded validator is missing from the last commit, so the blocks after an unjail and the first blocks of a new seat shorten the period it is measured over; verana-labs/verana-node#167 counts every block of the seat.

Errors: 400 for a malformed `validator` or bound.

### Delegation methods

The Delegation module surfaces three entities of the `de` module: [DelegateAuthorization](https://verana-labs.github.io/verifiable-trust-vpr-spec/#delegateauthorization) (a corporation authorizes a delegate account for some message types), [FeeGrant](https://verana-labs.github.io/verifiable-trust-vpr-spec/#feegrant) (a corporation pays the network fees of an account) and [Sponsorship](https://verana-labs.github.io/verifiable-trust-vpr-spec/#sponsorship) (a sponsor corporation pays the fund movements of another corporation), plus the record of sponsor payment failures and the fees paid through a fee granter. The chain lists delegate authorizations only by corporation and sponsorships only by sponsor, and has no query for fee grants: these methods are the only complete listing. The VS account and its terms are fields of the verifiable service entry ([Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service)).

Running balances (`remaining_spend`, the current cycle end of a periodic entry, the x/feegrant allowance) change with no event. They are served by the node at the response block, as specified in [Chain-Proxied Fields](#chain-proxied-fields). The terms of a grant are indexed from events and decoded messages and never proxied. Times of this module keep the sub-second part the node stores ([Datetime](#datetime)): the indexer takes them from the decoded message and the block header time, not from the event attributes, which carry them truncated to the second.

Accounts (`delegate`, `grantee`) are stored and returned as lower-case bech32. Filters accept either case and compare the decoded address bytes. Note: VPR open point, verifiable-trust-vpr-spec#200 item 12.

#### [IDX-DE-QRY-1] List Delegate Authorizations

`GET /v5/delegation/delegate-authorizations`

Retrieve a filtered list of `DelegateAuthorization` entries, by granting corporation or by delegate. Listing by delegate answers which corporations an account may act for. *Extends VPR [[MOD-DE-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-qry-1-list-delegate-authorizations), which requires `corporation_id`.*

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
| `remaining_spend` | Coin[] \| null | Proxied from `GET /de/v1/authz/get` at the response block, as the node returns it: when `period` is set and the cycle has ended, `spend_limit`, from which the delegate's next authorized message starts ([Chain-Proxied Fields](#chain-proxied-fields)) |
| `expiration` | timestamp \| null | Without a `period`: as granted, from msg `expiration` or the genesis entry; the node never moves it, and a deleted row keeps it. With a `period`: proxied from the same route, the end of the current cycle or, once it has ended, the response block time + `period`, the end of the cycle that an authorized message of the delegate in that block would open ([AUTHZ-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-1-delegate-authorization-checks) step 2); `null` on a deleted row |
| `period` | duration \| null | From msg `authz_spend_limit_period`, only when `authz_spend_limit` is set (the node ignores it otherwise) |
| `available_spend` | Coin[] \| null | What the delegate's next authorized message can consume at T ([AUTHZ-CHECK-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#authz-check-1-delegate-authorization-checks) steps 2 and 3): `remaining_spend`, which the node returns with a finished cycle already reset. `null` when `spend_limit` is empty (no limit), when a proxied value it needs is `null`, and on a deleted row *(indexer-computed)* |
| `accepted_cgf_version` | number \| null | Last CGF version the delegate accepted, from `accept_corporation_governance_framework` (`version`, key (`corporation_id`, `signer`)). Kept by a grant on a live key; a grant after a revocation starts at `null`; `null` until accepted. A stored `0` (genesis, or a grant before any acceptance) is rendered `null`. `signer` is emitted as signed (either bech32 case) and is matched to `delegate` by decoded address bytes |
| `cgf_accepted` | boolean | [GF-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-2-corporation-governance-framework-acceptance-by-a-delegate) at the response block: `accepted_cgf_version` equals the corporation's `active_version`, or `accepted_cgf_version` is not `null` and the block time is before the corporation's `acceptance_deadline` *(indexer-computed)* |
| `delegate_status` | enum \| null | At T, the first that applies: `EXPIRED` when `expired`; `USABLE` when `accepted_cgf_version` equals the corporation's `active_version`; `ACCEPTANCE_DUE` when `accepted_cgf_version` is not `null` and T is before the corporation's `acceptance_deadline` (the grace period of [GF-CHECK-2](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-2-corporation-governance-framework-acceptance-by-a-delegate)); `ACCEPTANCE_REQUIRED` otherwise. `null` on a deleted row *(indexer-computed)* |
| `fee_grant` | boolean | A live `DELEGATE` fee grant exists for the same key ([List Fee Grants](#idx-de-qry-3-list-fee-grants)) *(indexer-computed)* |
| `expired` | boolean | `expiration` is at or before the block time and `period` is null *(indexer-computed)* |
| `granted_at`, `granted_height` | timestamp, string | Block of the grant that started this row *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason`, `deleted_tx_hash` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED`, `REPLACED` or `GENESIS_REMOVED` |

Sources: genesis `de.delegate_authorizations[]`; `grant_delegate_authorization` (`corporation_id`, `delegate`) with the decoded message; `revoke_delegate_authorization`; gf `accept_corporation_governance_framework`. The grant event carries no `now`: the block time is used.

`expired` and `only_active` use `expiration` when `period` is null. A deleted row has `remaining_spend` `null`, and `expiration` `null` when `period` is set, at any block after its deletion.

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
    "available_spend": null,
    "accepted_cgf_version": 1,
    "cgf_accepted": true,
    "delegate_status": "USABLE",
    "fee_grant": false,
    "expired": false,
    "granted_at": "2026-12-01T01:31:40Z",
    "granted_height": "1101",
    "deleted": false,
    "deleted_at": null,
    "deleted_height": null,
    "swept_height": null,
    "end_reason": null,
    "deleted_tx_hash": null
  },
  "block_height": "12001"
}
```

#### [IDX-DE-QRY-3] List Fee Grants

`GET /v5/delegation/fee-grants`

Retrieve the fee grants through which a corporation pays the network fees of an account, of three kinds, each built from its own source. The main use is a client deciding, before broadcasting, whether the signing account can set the transaction's fee `granter` to the corporation's `policy_address`: `grantor_corporation_id=<corporation>&grantee=<signer>&msg_type=<type>&only_active=true` answers it, since (`grantor_corporation_id`, `grantee`) is a key. *Indexer-specific: the VPR `FeeGrant` has no query; its on-chain realization is the x/feegrant allowance ([[MOD-DE-MSG-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-msg-1-grant-fee-allowance)).*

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
| `allowance` | object \| null | Proxied: the `allowance` of `GET /cosmos/feegrant/v1beta1/allowance/{granter}/{grantee}` at the response block, the x/feegrant `Grant` in the node's proto JSON: `granter`, `grantee`, and `allowance`, the fee allowance with its `@type`, holding the stored running balance and, for a `PeriodicAllowance`, `period_reset`. The node creates a `/cosmos.feegrant.v1beta1.AllowedMsgAllowance` over a `PeriodicAllowance` or a `BasicAllowance`; the slot can hold any allowance x/feegrant accepts |
| `available_fee_spend` | Coin[] \| null | What the allowance can still pay in fees at T *(indexer-computed, rules below)* |
| `expired` | boolean | `expiration` is at or before the block time and `period` is null *(indexer-computed)* |
| `granted_at`, `granted_height` | timestamp, string | Block that started this row *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason`, `deleted_tx_hash` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED`, `REPLACED` or `GENESIS_REMOVED` |

The node stores a `remaining_spend` on its `FeeGrant` entry but never debits it: fees are drawn from the x/feegrant allowance. The indexer does not serve that stored field. The running balance is in `allowance`, and `available_fee_spend` serves the VPR `remaining_spend` from it, as the VPR permits ([Delegation Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#delegation-module)).

Sources per `kind`:

| `kind` | Grantee | Rows from | Terms |
| --- | --- | --- | --- |
| `DELEGATE` | A delegate of the grantor | `grant_fee_allowance` and `revoke_fee_allowance` in the batch of a `MsgGrantDelegateAuthorization` or `MsgRevokeDelegateAuthorization` | Event attributes `msg_types` (comma-joined names; the node adds `MSG_TYPE_ACCEPT_CORPORATION_GOVERNANCE_FRAMEWORK`), `spend_limit`, `expiration` (the authorization's, from the decoded message), `period` |
| `VS_ACCOUNT` | The `vs_account` of one or more entries of the grantor | `grant_fee_allowance` and `revoke_fee_allowance` in the batch of a `MsgCreateCorporation`, `MsgRegisterVerifiableService` or `MsgUpdateVerifiableService`, next to `set_vs_account_authorization` or `revoke_vs_account_authorization` | `msg_types` = the event's `msg_types` (every MsgType value with a message on the chain, in enum order); event attributes: `spend_limit` = the summed `fee_spend_limit`, `period` = de `vs_account_fee_period`, `expiration` = block time (with its sub-second part) + `period` |
| `SPONSORSHIP` | The sponsored corporation's `policy_address` | `grant_sponsorship` whose decoded message has `covers_fees` true; `revoke_sponsorship` | From the message, as the node builds the allowance: `spend_limit` = `fee_spend_limit`; with `fee_spend_limit` and `period` set, `period` = `period` and `expiration` = `expiration`; otherwise `period` null and `expiration` = `expiration` when the sponsorship has no `period`, else null |

A `grant_fee_allowance` on a live key ends the current row with `REPLACED` and starts a new one; `revoke_fee_allowance` ends it with `REVOKED`. A `SPONSORSHIP` grant follows its sponsorship. A raise (`grant_sponsorship` without `now`) of a sponsorship with a live `SPONSORSHIP` row updates that row in place with the new terms. A raise that sets `covers_fees` on a sponsorship without one starts the row. `revoke_sponsorship` ends it with `REVOKED`. The node keeps an expired `DELEGATE` grant whose slot a sponsorship took, and still emits `revoke_fee_allowance` when it deletes that grant: the event changes nothing when the last row of the key is a `SPONSORSHIP` one. Genesis: de `fee_grants[]`, as `DELEGATE` when de `delegate_authorizations[]` holds the same key and as `VS_ACCOUNT` otherwise; de `sponsorships[]` with `covers_fees` true, as `SPONSORSHIP`. A `fee_grants[]` entry whose key such a sponsorship holds has no row. A key never holds two kinds: the node refuses a delegate as VS account, a VS account as delegate, and either one in the slot of a sponsorship.

`allowance_present` follows the x/feegrant events of the slot, matched by the decoded `granter` and `grantee`:

1. `set_feegrant` sets it `true`; `revoke_feegrant` sets it `false`, whatever emitted it: a de grant or revocation, a sponsorship, the corporation's own x/feegrant message, or x/feegrant itself when a fee payment exhausts the allowance (an event of the transaction's fee deduction, with no `msg_index`, kept when the transaction's messages fail). In the last two cases the de entry stays live.
2. An allowance without a `period` and with an `expiration` is pruned with no event naming the slot, by the x/feegrant end blocker or by `MsgPruneAllowances` (its `prune_feegrant` event names no slot): `allowance_present` is `false` from the first block whose time is at or after `expiration`. The end blocker prunes at most 200 due allowances per block; an allowance still stored after its `expiration` is treated as absent. Note: VPR open point, verifiable-trust-vpr-spec#200 item 22.
3. An allowance with a `period` is never pruned and never removed by exhaustion: x/feegrant builds it as a periodic allowance with no absolute expiration and no total limit, and moves `period_reset` with no event. Every `VS_ACCOUNT` grant is of this form, so its presence changes only with rule 1.
4. Genesis: x/feegrant `allowances[]`.
5. A deleted row has `allowance_present` `false`.

The flag reports whether the slot holds an allowance, not who created it: the node treats any allowance in the slot of a live de entry as its own. Note: VPR open point, verifiable-trust-vpr-spec#200 item 21. `revoke_sponsorship` revokes whatever allowance the slot holds.

`available_fee_spend` is read from the fee allowance that the proxied `allowance` holds (its `allowance` field), by its `@type`, as x/feegrant accepts a fee at T:

1. `/cosmos.feegrant.v1beta1.BasicAllowance`: its `spend_limit`.
2. `/cosmos.feegrant.v1beta1.PeriodicAllowance`: `period_can_spend`; when `period_reset` is at or before T, the value x/feegrant resets it to at the next fee instead: `basic.spend_limit` when that is not empty and does not cover `period_spend_limit` in every denom, else `period_spend_limit`. When `basic.spend_limit` is not empty, each amount is then capped at the amount of its denom in `basic.spend_limit`, a denom it does not list being dropped: x/feegrant deducts every fee from both.
3. `/cosmos.feegrant.v1beta1.AllowedMsgAllowance`: the value of its inner `allowance`, by these rules. The message filter is not applied.

`available_fee_spend` is `null` when the allowance sets no limit (a `BasicAllowance` with an empty `spend_limit`), when x/feegrant refuses every fee as expired (the `expiration` of the `BasicAllowance`, or `basic.expiration` of the `PeriodicAllowance`, is before T), when `allowance` is `null`, and when `allowance_present` is `false`.

**Errors:** 400 when `kind` or `msg_type` is not a known name, or `grantee` is not a bech32 account.

#### [IDX-DE-QRY-4] Get Sponsorship

`GET /v5/delegation/sponsorship`

Retrieve the `Sponsorship` of (`sponsor_corporation_id`, `sponsored_corporation_id`), live or revoked, with its derived `active` and its running balance read from the node. *Aligned with VPR [[MOD-DE-QRY-5]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-qry-5-get-sponsorship).*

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
| `remaining_spend` | Coin[] \| null | Proxied from `GET /de/v1/sponsorship/get` at the response block, as the node returns it: `spend_limit` once a cycle has ended ([Chain-Proxied Fields](#chain-proxied-fields)) |
| `expiration` | timestamp \| null | Without a `period`: as granted or as last raised, from msg `expiration` of the last `grant_sponsorship` or the genesis entry; a deleted row keeps it. With a `period`: proxied from the same route, the end of the current cycle or, once it has ended, the response block time + `period`, the end of the cycle that a debit in that block would open; `null` on a deleted row |
| `period` | duration \| null | From msg `period` |
| `available_spend` | Coin[] \| null | What the sponsorship can still pay for the sponsored corporation at T ([FUND-CHECK](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-funding-account-resolution)): `remaining_spend`, which the node returns with a finished cycle already reset. `null` when `spend_limit` is empty (no limit), when a proxied value it needs is `null`, and on a deleted row *(indexer-computed)* |
| `covers_fees` | boolean | From msg `covers_fees` |
| `fee_spend_limit` | Coin[] | From msg `fee_spend_limit` when `covers_fees` is true, else `[]` |
| `created` | timestamp | The block time of the first `grant_sponsorship`, with its sub-second part (its `now` is truncated); kept by a raise |
| `elected` | boolean | The sponsored corporation's `sponsor_corporation_id` equals `sponsor_corporation_id` *(indexer-computed)* |
| `active` | boolean | `elected`, live, and `period` set or `expiration` null or after the block time: the full test of [[FUND-CHECK]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#fund-check-funding-account-resolution), as the node's List Sponsorships computes it *(indexer-computed)* |
| `expired` | boolean | `expiration` is at or before the block time and `period` is null *(indexer-computed)* |
| `fee_allowance_present` | boolean \| null | `allowance_present` of the `SPONSORSHIP` fee grant of this key; `null` when `covers_fees` is false *(indexer-computed)* |
| `last_raised_at`, `last_raised_height` | timestamp \| null, string \| null | Block of the last raise *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason`, `deleted_tx_hash` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED` or `GENESIS_REMOVED` |

Sources: genesis de `sponsorships[]` and co `corporations[].sponsor_corporation_id`; `grant_sponsorship`, a creation when it carries `now` and a raise when it does not, with the terms of the decoded message (proposal `msg`) in both cases; `revoke_sponsorship`, which also clears the sponsored corporation's election when `sponsor_cleared` is `true`; co `set_sponsor` (the elected sponsor is msg `sponsor_corporation_id`, `0` = none). On a raise the node recomputes `remaining_spend`; the indexer serves it only through the proxy. Note: VPR open point, verifiable-trust-vpr-spec#200 item 4.

An expired sponsorship without a `period` stays stored on chain: it is live, not `active`, and `expired`.

**Errors:** 400 when a parameter is missing or `0`; 404 when no entry with that key exists at or before the requested block.

#### [IDX-DE-QRY-5] List Sponsorships

`GET /v5/delegation/sponsorships`

Retrieve sponsorships by sponsor or by sponsored corporation. Listing by sponsored corporation, including sponsorships it has not elected, is an indexer function. *Extends VPR [[MOD-DE-QRY-6]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-de-qry-6-list-sponsorships).*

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

The node emits the event when the active sponsor does not list the message type, its `remaining_spend` does not cover the totals, or its account cannot pay them. The record exists only when the message then succeeded: an aborted transaction keeps only the events of its ante handler.

#### [IDX-DE-QRY-7] List Fee Payments

`GET /v5/delegation/fee-payments`

Retrieve the network fees of the transactions that name a fee `granter`, paid by that granter (a corporation for its delegates and VS accounts, for example) or by its sponsor when the sponsorship `covers_fees` ([Delegation Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#delegation-module), sponsored fees). A transaction that names no fee granter has no row: its fee payer paid it. *Indexer-specific: the VPR keeps no fee ledger.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `fee_payer` | string | no | Account that paid the fee |
| `payer_corporation_id` | uint64 | no | Corporation whose `policy_address` paid the fee |
| `granter_corporation_id` | uint64 | no | Corporation whose `policy_address` is the fee granter |
| `sponsor_corporation_id` | uint64 | no | Rows whose `sponsor_corporation_id` is this corporation, paid or not |
| `grantee` | string | no | Account whose fee was granted |
| `min_time` / `max_time` | timestamp | no | Block time, lower bound inclusive, upper bound exclusive |

Supports [Pagination](#pagination) on the row `id`. Rows are those of blocks at or before the response block.

**Response:** `{ fee_payments: FeePayment[], block_height }`.

`FeePayment`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Indexer row id *(indexer-computed)* |
| `height`, `time`, `tx_hash` | string, timestamp, string | The transaction, as in [ActivityItem](#activityitem) |
| `fee` | Coin[] | From the `tx` event that carries `fee`; `[]` when zero |
| `fee_payer` | string | From the `tx` event that carries `fee`: the fee granter, or its sponsor's `policy_address` |
| `payer_corporation_id` | string \| null | The corporation whose `policy_address` is `fee_payer` *(indexer-computed)* |
| `fee_granter` | string | The fee `granter` of the decoded transaction |
| `granter_corporation_id` | string \| null | The corporation whose `policy_address` is `fee_granter`, `null` when none *(indexer-computed)* |
| `sponsor_corporation_id` | string \| null | The corporation whose sponsorship of the corporation of `fee_granter` was `active` and `covers_fees` before the transaction ([Get Sponsorship](#idx-de-qry-4-get-sponsorship)); `null` when none *(indexer-computed)* |
| `sponsor_paid` | boolean | `fee_payer` is the `policy_address` of `sponsor_corporation_id`; `false` when `sponsor_corporation_id` is `null` *(indexer-computed)* |
| `grantee` | string | The fee payer the transaction declares: its first signer unless the fee sets `payer` |
| `failed` | boolean | The transaction's result code is not 0 *(indexer-computed)* |

A transaction whose messages fail keeps the events of its ante handler, fee deduction included, so it has a row with `failed` `true`: the fee was paid. A transaction its ante handler rejects, before or after the fee deduction, pays no fee, emits no event and has no row.

A row with `sponsor_corporation_id` set and `sponsor_paid` `false` is a sponsored fee the sponsor did not pay: the corporation of `fee_granter` paid it.

**Errors:** 400 when `fee_payer` or `grantee` is not a bech32 account.

### Digest methods

A [Digest](https://verana-labs.github.io/verifiable-trust-vpr-spec/#digest) entry exists on chain in two cases: the credential digest of a schema whose `credential_anchoring` is `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, created by its `credential_issuance` with no event of its own, and a notarization of `MsgStoreDigest` (`schema_id` `null`). The chain deletes it at `expires`. A credential of a schema whose `credential_anchoring` is `CREDENTIAL_ANCHORING_DIGEST` is anchored in its `credential_issuance` event only, with no entry: [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings) serves it. [Get Digest](#idx-di-qry-1-get-digest) returns an entry for its digest only when the same bytes were stored through `MsgStoreDigest` (`schema_id` `null`).

Digests are standard base64 in responses and in `digest` parameters, URL-encoded in a query string. A `digest` parameter MUST decode to 48 or 64 bytes, else the response is HTTP 400.

#### [IDX-DI-QRY-1] Get Digest

`GET /v5/digest/get?digest=`

Retrieve the `Digest` entry of a digest, live or ended. *Aligned with VPR [[MOD-DI-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-di-qry-1-get-digest).*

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
| `schema_id` | string \| null | Schema of the issuance; `null` for a notarization |
| `ecosystem_id` | string \| null | Ecosystem of `schema_id`; `null` for a notarization *(indexer-computed)* |
| `created` | timestamp | `now` of the creating event |
| `revoked` | timestamp \| null | `now` of `revoke_digest` |
| `expires` | timestamp \| null | `expires` of `store_digest`, or `credential_valid_until` of the issuance |
| `source` | enum | `STORE_DIGEST`, `CREDENTIAL_ISSUANCE` or `GENESIS` *(indexer-computed)* |
| `created_height` | string | Block of the creation *(indexer-computed)* |
| `anchoring_record_id` | string \| null | `CREDENTIAL_ISSUANCE` only: `id` of the exchange record that created the entry *(indexer-computed)* |
| `creation_fee` | [Coin](#coin) \| null | `STORE_DIGEST` only: creation fee paid, from the `creation_fee` attribute of `store_digest`; `null` for the other sources *(indexer-computed)* |
| `revoked_height` | string \| null | Block of the revocation *(indexer-computed)* |
| `revoked_tx_hash` | string \| null | Transaction of the `revoke_digest` event; `null` when `revoked` is null or was seeded from genesis *(indexer-computed)* |
| `revoked_by_corporation_id` | string \| null | The corporation of msg `corporation` of the revoking message *(indexer-computed)* |
| `revoked_accreditation_id` | string \| null | `accreditation_id` of `revoke_digest`, present when a VS account revoked in the context of an entry of the authority set |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason`, `deleted_tx_hash` | | [DeletedMarker](#deletedmarker); `end_reason` `EXPIRED` (`deleted_at` = `expires`) or `GENESIS_REMOVED` |

Sources: genesis `di.digests[]`; `store_digest` (`digest`, `vs_id`, `creation_fee`, `expires`, `now`); `credential_issuance` under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` when no live entry exists for the digest (`vs_id` = payer entry, `schema_id`, `expires` = `credential_valid_until`, `created` = `now`); `revoke_digest`; `expire_digest`, `expire_digest_skipped`. A `credential_issuance` or `MsgStoreDigest` that meets a due entry first emits `expire_digest` for it, then creates the new one (after the issuance event, before the store event). The issuance event is emitted even when the store is a no-op: the indexer MUST test for a live entry itself. Note: VPR open point, verifiable-trust-vpr-spec#202 item 6.

**Errors:** 400 when `digest` is missing, not standard base64, or not 48 or 64 bytes long. 404 when no entry exists for the digest at or before the requested block. A credential of a `CREDENTIAL_ANCHORING_DIGEST` schema never creates an entry; its digest has one only when the same bytes were stored through `MsgStoreDigest` (`schema_id` `null`).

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
    "creation_fee": null,
    "revoked_height": null,
    "revoked_tx_hash": null,
    "revoked_by_corporation_id": null,
    "revoked_accreditation_id": null,
    "deleted": false,
    "deleted_at": null,
    "deleted_height": null,
    "swept_height": null,
    "end_reason": null,
    "deleted_tx_hash": null
  },
  "block_height": "12001"
}
```

`GET /v5/digest/get?digest=aUWyzpJri8ZzxIE%2F0sG8Zuhq%2B04MWPXWo6zzyVlb9erTmXTYmZpUleb%2BZYTRQ4ze` (the block 5161 credential, schema 3 under `CREDENTIAL_ANCHORING_DIGEST`, whose bytes no `MsgStoreDigest` stored) answers 404.

#### [IDX-DI-QRY-2] List Digests

`GET /v5/digest/list`

Retrieve a filtered list of `Digest` entries. Listing digests is an indexer function. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_id` | uint64 | no | Anchoring entry |
| `corporation_id` | uint64 | no | Owner of the anchoring entry |
| `schema_id` | uint64 | no | Schema |
| `notarization` | boolean | no | `true`: notarizations (`schema_id` null); `false`: credential digests (`schema_id` set) |
| `ecosystem_id` | uint64 | no | Ecosystem of the schema |
| `source` | enum | no | `STORE_DIGEST`, `CREDENTIAL_ISSUANCE` or `GENESIS` |
| `revoked` | boolean | no | `true`: `revoked` set; `false`: `revoked` null |
| `include_deleted` | boolean | no | Default `false`. `true` includes deleted entries |
| `min_created` / `max_created` | timestamp | no | `created`, lower bound inclusive, upper bound exclusive |

Filters combine with AND. Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ digests: Digest[], block_height }`, each entry as in [Get Digest](#idx-di-qry-1-get-digest).

#### [IDX-DI-QRY-3] List Digest Anchorings

`GET /v5/digest/anchorings?digest=`

Retrieve every `credential_issuance` that carried a digest, earliest first, with the state of the digest's `Digest` entry. The earliest anchoring that trust resolution keeps, under an entry the issuer DID matches and the credential's schema, gives the credential's effective issuance time ([TR-4](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), [IDX-VT-EVAL-4](#credential-evaluation)); a holder checks it at reception ([CIT-4](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to)). This is the only source for credentials of `CREDENTIAL_ANCHORING_DIGEST` schemas. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `digest` | string | yes | Standard base64, URL-encoded |
| `vs_id` | uint64 | no | Keeps anchorings whose `payer_vs_id` is this entry |
| `schema_id` | uint64 | no | Keeps anchorings of this schema |

Supports [Pagination](#pagination): `min_id` / `max_id` bound `exchange_record_id`; the default `sort` of this method is `id` ascending (earliest first), `id` being `exchange_record_id`.

**Response:** `{ digest: string, digest_entry: Digest | null, digest_entries: Digest[], anchorings: DigestAnchoring[], block_height }`. `digest_entry` is the [Digest](#idx-di-qry-1-get-digest) entry of the digest at the response block, live or latest ended, `null` when none was ever created. It can be a row created after the credential's own anchoring ended. `digest_entries` lists every row of the digest at the response block, live or ended, by `id` ascending. A credential is judged on the row that its earliest kept anchoring, the earliest under an entry its issuer DID matches and with its schema, relied on (`digest_entry_id`), never on a later row ([IDX-VT-EVAL-4](#credential-evaluation), steps 2, 3 and 6).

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
| `duplicate` | boolean | `false` for the earliest anchoring of the digest with the same (`payer_vs_id`, `schema_id`), `true` for every later one *(indexer-computed)*. The resolver keeps only the anchorings whose payer entry its issuer DID matches, and judges a credential on the earliest of those ([IDX-VT-EVAL-4](#credential-evaluation), steps 2 and 3) |
| `stored_digest` | boolean | This issuance created the `Digest` entry *(indexer-computed)* |
| `digest_entry_id` | string \| null | `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` only: `id` of the `Digest` row live for the digest once the issuance executed, the one it created or the live entry of the same `vs_id` and `schema_id` it met; `null` under `CREDENTIAL_ANCHORING_DIGEST` *(indexer-computed)* |

`duplicate` is computed over every anchoring of the digest, whatever the filters and the page. Anchorings under another entry or schema each have their own earliest anchoring: the resolver disregards them for an issuer they do not belong to. A re-sent issuance on a live `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` entry leaves the entry unchanged, so its `credential_valid_until` can differ from the entry's `expires`.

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

An exchange record is a `credential_issuance` ([[MOD-AC-MSG-10]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance)) or `credential_presentation` ([[MOD-AC-MSG-16]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation)) event. The chain does not store it. The indexer MUST store one record per event, keyed by an indexer row id, with the event's attributes and the decoded message (`corporation`, `signer`). The two events never carry `msg`: they come from a transaction signed by the VS account of the payer entry. A record states payment and date, not the outcome of a verification.

The `exchange_id` is chosen by the holder. It is a UUID in canonical lower-case form, which the chain enforces. The chain does not enforce its uniqueness, so a lookup returns every record with that `exchange_id`. The indexer keeps it as emitted and matches the path parameter case-insensitively. Note: VPR open point, verifiable-trust-vpr-spec#201 item 25.

#### [IDX-EX-QRY-1] Get Exchange Record

`GET /v5/exchange-record/get/{exchange_id}`

Retrieve every exchange record carrying an `exchange_id`, oldest first. Parties check through it that the issuer or verifier recorded the required exchange ([VT-PROTO-3](https://verana-labs.github.io/verifiable-trust-spec/#vt-proto-verifiable-trust-protocol)), signed for the right entry and identifier ([VT-PRES-VS-6](https://verana-labs.github.io/verifiable-trust-spec/#vt-pres-vs-credential-presentation)). *Indexer-specific.*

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
| `duplicate` | boolean \| null | `ISSUANCE` with a `credential_digest`: as `duplicate` of its [DigestAnchoring](#idx-di-qry-3-list-digest-anchorings), `false` for the earliest anchoring of the digest with the same (`payer_vs_id`, `schema_id`), `true` for every later one; `null` otherwise *(indexer-computed)* |
| `digest_entry_id` | string \| null | `ISSUANCE` under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`: as `digest_entry_id` of its DigestAnchoring, the `id` of the `Digest` row live for the digest once the issuance executed; `null` otherwise *(indexer-computed)* |
| `digest_revoked` | timestamp \| null | `revoked` of the `Digest` row `digest_entry_id` at the response block; `null` when that row is not revoked or `digest_entry_id` is null *(indexer-computed)* |
| `settlement` | Settlement | Present only with `settlement=true` |

`duplicate` is computed over every anchoring of the digest, whatever the filters and the page.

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
      "duplicate": false,
      "digest_entry_id": "1",
      "digest_revoked": null,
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
| `party_corporation_id` | uint64 | no | Records with a party entry (payer, issuer, verifier or VUA issuer, as for `vs_id`) owned by this corporation |
| `credential_digest` | string | no | Standard base64, URL-encoded |
| `presentation_digest` | string | no | Standard base64, URL-encoded |
| `min_time` / `max_time` | timestamp | no | Block time, lower bound inclusive, upper bound exclusive |
| `distinct` | enum | no | `issuer_vs_id` or `verifier_vs_id`: one record per issuer entry, or per verifier entry, the latest of each. Requires `schema_id` |
| `settlement` | boolean | no | Adds the `settlement` block (default `false`) |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

Supports [Pagination](#pagination) on `id`.

**Response:** `{ exchange_records: ExchangeRecord[], block_height }`, each as in [Get Exchange Record](#idx-ex-qry-1-get-exchange-record).

With `distinct`, the records matching the other filters are grouped by the issuer's entry (the entry of `issuer`) or by the verifier's entry (the entry of `verifier`, so presentations only), and the record with the highest `id` of each group is returned. Paging and `sort` apply to the `id` of the returned records. It lists every party that recorded an exchange under the schema, those with no participation deposit included.

With `trust_data`, each of `issuer`, `verifier` and `vua_issuer` that is not null gets a `trust_data` field for the current identifier of its entry at the response block, which can differ from the `vid` the record shows.

**Errors:** 400 when a digest is not standard base64, `kind` or `distinct` is unknown, `distinct` is given without `schema_id`, or a `trust_data` or `trust_sections` value is not listed.

#### [IDX-EX-QRY-3] Get Exchange References

`GET /v5/exchange-record/references`

Derive the issuer reference and the verifier reference that the parties of an exchange put in [[MOD-AC-MSG-10]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance), [[MOD-AC-MSG-16]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation) and [[MOD-AC-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-qry-4-find-beneficiaries). Neither party sends them: each derives them through its indexer, at the response block. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `schema_id` | uint64 | yes | Schema of the credential |
| `issuer_vs_id` | uint64 | conditional¹ | The issuer's entry |
| `issuer_vid` | string | conditional¹ | The credential's issuer DID |
| `verifier_vs_id` | uint64 | no² | The verifier's entry |
| `verifier_vid` | string | no² | The verifier's identifier |
| `credential_digest` | string | no | The credential's digest, standard base64, URL-encoded |

¹ Exactly one of `issuer_vs_id` and `issuer_vid` is required; anything else is HTTP 400. ² At most one of `verifier_vs_id` and `verifier_vid`.

A `vid` resolves through the [DID lookup](#did-lookup) at the response block. When it matches several entries, the entry with an anchoring of `credential_digest` under `schema_id` wins; else, under `CREDENTIAL_ANCHORING_NO_DIGEST`, the `FORMER` match with the earliest `replaced_at` (on a tie, the one replaced first in event order) while its window is open ([TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)); else the `CURRENT` match.

Issuer reference, first rule that applies:

1. `credential_digest` is given, the schema's `credential_anchoring` is `CREDENTIAL_ANCHORING_DIGEST` or `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, the earliest anchoring of the digest under (issuer entry, `schema_id`) ([List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings)) carries `issuer_accreditation_id`, and that entry is live: that entry (`ANCHORED_ENTRY`).
2. An effective `ISSUER` entry of the participation (issuer entry, `schema_id`, `ISSUER`): live, `effective_from` set and at or before the block time. The `ACTIVE` one with the lowest `id`; else the one with the lowest `id`, barred or not (`EFFECTIVE_ENTRY`).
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

The node accepts an issuer entry in an issuance only while it is active, and in a presentation once it is effective; it accepts a service entry only while its participation holds no active entry, in an issuance only under `ISSUER_ONBOARDING_MODE_OPEN`, for the verifier's own service entry only under `VERIFIER_ONBOARDING_MODE_OPEN` or `VERIFIER_ONBOARDING_MODE_CREDENTIAL`, and in both cases only while its participation and corporation are not barred. `issuer_accreditation_state` lets the client see a barred entry before it records.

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

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `account` | string | yes | Member account |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

Supports [Pagination](#pagination); the cursor key is `corporation_id`.

**Response:** `{ memberships: CorporationMembership[], block_height }`, each `{ corporation_id, weight (decimal string), metadata, added_at }`. With `trust_data`, each membership gets a `trust_data` field for the current identifier of the corporation's `vs_id` at the response block.

**Errors:** 400 when `account` is missing or not a bech32 account, or a `trust_data` or `trust_sections` value is not listed.

#### [IDX-GR-QRY-3] List Proposals

`GET /v5/group/proposals`

Retrieve a filtered list of `x/group` proposals of corporation groups and of the council group.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `corporation_id` | uint64 | no | Proposals of this corporation's group policy |
| `group_policy_address` | string | no | Proposals of this group policy: a corporation's `policy_address` or the council account |
| `council` | boolean | no | `true`: council proposals only; `false`: corporation proposals only |
| `council_proposal_id` | uint64 | no | Corporation proposals whose `council_proposal_id` is this council proposal: those that vote on it or submitted it |
| `status` | enum | no | `PROPOSAL_STATUS_SUBMITTED`, `PROPOSAL_STATUS_ACCEPTED`, `PROPOSAL_STATUS_REJECTED`, `PROPOSAL_STATUS_ABORTED` or `PROPOSAL_STATUS_WITHDRAWN` |
| `proposer` | string | no | Proposals whose `proposers` include this account |
| `pending_voter` | string | no | Proposals with status `PROPOSAL_STATUS_SUBMITTED` whose voting period has not ended, where this account is a current member of the group and has not voted: the "proposals awaiting my vote" query |
| `pending_voter_corporation_id` | uint64 | no | Same as `pending_voter` with the corporation's `policy_address`: the council proposals a member corporation has not voted on yet |
| `vote_of` | string | no | Adds `voter_vote` to each proposal: the `option` of this account's vote on it ([List Votes](#idx-gr-qry-5-list-votes)), or `null` when it has not voted. It does not filter |
| `modified_after` | timestamp | no | Proposals submitted, voted on, tallied, executed, withdrawn or aborted strictly after this time |

Supports [Pagination](#pagination); the cursor key is the proposal `id` (`x/group` proposal ids are global and increasing).

**Response:** `{ proposals: Proposal[], block_height }`. Each `Proposal` carries:

- **On-chain (`x/group`):** `id`, `group_policy_address`, `metadata`, `proposers[]`, `submit_time`, `group_version`, `group_policy_version`, `status`, `final_tally_result` (`{ yes_count, abstain_count, no_count, no_with_veto_count }`), `voting_period_end`, `executor_result` (`PROPOSAL_EXECUTOR_RESULT_NOT_RUN`, `PROPOSAL_EXECUTOR_RESULT_SUCCESS` or `PROPOSAL_EXECUTOR_RESULT_FAILURE`), `messages[]` (the messages captured at submission, in proto JSON with their `@type`), `title`, `summary`.
- **Indexer-computed:** `corporation_id` (the corporation anchored on `group_policy_address`, `null` for the council), `council` (boolean), `tally` `{ yes_count, abstain_count, no_count, no_with_veto_count }` (the tally of indexed votes, the implicit votes of an `EXEC_TRY` submission included, weighted by the voters' current membership weights and skipping voters no longer in the group, at the response block; equal to `final_tally_result` once the proposal is closed), `executed_height` and `exec_tx_hash` (the transaction whose `cosmos.group.v1.EventExec` carries `PROPOSAL_EXECUTOR_RESULT_SUCCESS`, where the inner messages' events and their `ActivityItem`s with this `proposal_id` are found; `null` until then), `earliest_execution`, `decision` and `council_proposal_id` (below), and `voter_vote` when `voter` is given.

`status` follows `x/group`: `PROPOSAL_STATUS_SUBMITTED` at `EventSubmitProposal`; `PROPOSAL_STATUS_WITHDRAWN` at `EventWithdrawProposal`; `PROPOSAL_STATUS_ABORTED` for every submitted proposal of a policy when `EventUpdateGroupPolicy` is emitted for that policy (`x/group` aborts them with no event per proposal); `PROPOSAL_STATUS_ACCEPTED` or `PROPOSAL_STATUS_REJECTED` by the tally of the decision policy, when an `MsgExec`, a `MsgVote` with `EXEC_TRY` or a `MsgSubmitProposal` with `EXEC_TRY` tallies it, or in the end blocker of the first block whose time is after `voting_period_end`, with no event. Before `earliest_execution`, an execution whose tally accepts the proposal is refused and keeps nothing, the tally included: the proposal stays `PROPOSAL_STATUS_SUBMITTED`, with no `EventExec`, and only the votes of an `EXEC_TRY` message are kept. Before then, an execution whose tally rejects the proposal still sets `PROPOSAL_STATUS_REJECTED`, with `EventExec` `PROPOSAL_EXECUTOR_RESULT_NOT_RUN`. A tally error sets `PROPOSAL_STATUS_REJECTED` with `cosmos.group.v1.EventTallyError`. `cosmos.group.v1.EventProposalPruned` (`status`, `tally_result`) confirms the final status; it carries `tally_result` only for accepted or rejected proposals.

The following fields are *(indexer-computed)* at the response block. Weights keep the x/group rendering ([Decimals](#decimals)).

| Field | Type | Description |
| --- | --- | --- |
| `earliest_execution` | timestamp \| null | `submit_time` plus the `min_execution_period` of the decision policy of `group_policy_address`. `x/group` runs the messages only in a block whose time is at or after it, with the decision policy in force at that block: an earlier `MsgExec` or `EXEC_TRY` runs no message and leaves the proposal as it was, unless its tally rejects the proposal. Once a message has failed in an execution (`PROPOSAL_EXECUTOR_RESULT_FAILURE`), the proposal is final and is not executed again ([GOV-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#network-governance), [Corporation Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation-module)). `null` unless the status is `PROPOSAL_STATUS_SUBMITTED`, or `PROPOSAL_STATUS_ACCEPTED` with `executor_result` `PROPOSAL_EXECUTOR_RESULT_NOT_RUN` |
| `decision` | object \| null | `{ required_yes_weight, missing_yes_weight, can_still_pass }`, from `tally`, the decision policy of `group_policy_address` and the `total_weight` of its group. `null` unless the status is `PROPOSAL_STATUS_SUBMITTED` |
| `decision.required_yes_weight` | string \| null | `ThresholdDecisionPolicy`: the smaller of `threshold` and `total_weight`. `PercentageDecisionPolicy`: `percentage` × `total_weight`; `null` when `total_weight` is 0, since `x/group` then never accepts the proposal. For a percentage, `x/group` itself compares `yes_count` / `total_weight`, rounded to 34 significant digits, with `percentage`; the two tests can disagree only when that quotient differs from `percentage` by less than one unit in its 34th significant digit |
| `decision.missing_yes_weight` | string \| null | `required_yes_weight` minus `tally.yes_count`, `"0"` once it is reached; `null` with `required_yes_weight` |
| `decision.can_still_pass` | boolean | Whether the decision policy accepts the proposal when every current member that has not voted votes yes: the `x/group` test run with a yes count of `tally.yes_count` plus the part of `total_weight` that `tally` does not count yet. `false` means the next tally rejects the proposal unless the group's members or weights change first, since a vote cannot be changed. It does not consider the time left |
| `council_proposal_id` | string \| null | For a corporation proposal, from the first of its `messages` that acts on the council: a `/cosmos.group.v1.MsgVote` on a council proposal gives that `proposal_id`; a `/cosmos.group.v1.MsgSubmitProposal` whose `group_policy_address` is the council account gives the id of the proposal it created, read from the `cosmos.group.v1.EventSubmitProposal` it emitted when this proposal executed, `null` before. `null` otherwise and for council proposals. The converse link is `via_proposal_id` of [List Votes](#idx-gr-qry-5-list-votes) |
| `voter_vote` | enum \| null | Only when `vote_of` is given: the `option` of that account's vote on the proposal, the implicit `EXEC_TRY` votes included, or `null` when it has not voted |

An update of the group policy (decision policy or metadata; the admin of the group and of the policy of a corporation or of the council never changes, [GOV-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#network-governance), [Corporation Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation-module)) aborts its submitted proposals but not the accepted ones, and a change of group members aborts none: an accepted proposal not yet executed takes `min_execution_period` from the decision policy in force when it runs.

Note: node deviation, proposal finality ([GOV-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#network-governance), [Corporation Module](https://verana-labs.github.io/verifiable-trust-vpr-spec/#corporation-module)): `x/group` at the pinned commit records an execution made before `earliest_execution` as `PROPOSAL_EXECUTOR_RESULT_FAILURE`, and executes a failed proposal again; verana-labs/cosmos-group#1 closes the difference.

#### [IDX-GR-QRY-4] Get Proposal

`GET /v5/group/proposal/{id}`

Retrieve one proposal by its `x/group` id, with the messages captured at submission.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | uint64 (path) | yes | The proposal id |

**Response:** `{ proposal: Proposal, block_height }`, as an entry of [List Proposals](#idx-gr-qry-3-list-proposals). A pruned proposal is still returned.

**Errors:** 404 when the proposal does not exist at or before the requested block, or targets neither a corporation group policy nor the council account.

#### [IDX-GR-QRY-5] List Votes

`GET /v5/group/votes`

Retrieve the votes cast on corporation and council proposals.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `proposal_id` | uint64 | conditional¹ | Votes on this proposal |
| `voter` | string | conditional¹ | Votes of this account |

¹ At least one of `proposal_id` and `voter` is required; neither is HTTP 400.

Supports [Pagination](#pagination). An `x/group` vote is keyed by (`proposal_id`, `voter`); the cursor key is an indexer row `id`.

Votes come from genesis `x/group` `votes`, from `MsgVote`, and from the implicit `VOTE_OPTION_YES` votes of the proposers of a `MsgSubmitProposal` with `exec` = `EXEC_TRY` ([Group methods](#group-methods)).

**Response:** `{ votes: Vote[], block_height }`, each with `id` (indexer row id), `proposal_id`, `voter`, `option` (`VOTE_OPTION_YES`, `VOTE_OPTION_ABSTAIN`, `VOTE_OPTION_NO` or `VOTE_OPTION_NO_WITH_VETO`), `metadata`, `submit_time`, and, indexer-computed, `voter_corporation_id` (the corporation whose `policy_address` is `voter`, else `null`) and `via_proposal_id` (the corporation proposal that executed the `MsgVote` or the `MsgSubmitProposal`, for a vote cast through a group proposal, else `null`). A member corporation votes on a council proposal this way (GOV-3).

`Vote` also carries `weight` (string \| null, *(indexer-computed)*, x/group rendering): the voter's member weight in the group of the proposal's policy at the response block or, for a `PROPOSAL_STATUS_ACCEPTED` or `PROPOSAL_STATUS_REJECTED` proposal, the weight its final tally used. While the proposal is `PROPOSAL_STATUS_SUBMITTED`, it is the weight that `tally` counts for the vote. `null` when the voter was not a member then: `x/group` skips such a vote.

### Council methods

The council is the governance authority of the VPR: an `x/group` group of corporations whose policy account, `council_account`, executes every network-level message ([Network Governance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#network-governance)). The council also runs the validator set through the `poa` module: `add_validator` seats a member corporation's account as a validator, `remove_validator` unseats it (council `MsgRemoveValidator` or the operator's own `MsgSelfRemoveValidator`). The council's proposals and votes are served by the [Group methods](#group-methods) with `council=true`.

Validators are returned as [ValidatorRef](#validatorref). The indexer keeps the validator set from genesis staking state, the poa events, x/staking `create_validator` and `complete_unbonding`, and the jail state from x/slashing `slash` events carrying `jailed` and decoded `MsgUnjail` ([SDK events](#event-table)). A validator is **seated** from its `add_validator` (or genesis) until its `remove_validator`. The bonded status of a validator changes with no event of its own; the council mismatch lists that depend on it are proxied ([Chain-Proxied Fields](#chain-proxied-fields)). Note: VPR open point, verifiable-trust-vpr-spec#203 item 6.

#### [IDX-COUNCIL-QRY-1] Get Council

`GET /v5/council/get`

Retrieve the council: its account, group, member corporations, decision policy, and the mismatches between members and validators. *Mirrors the node's `GET /poa/v1/council`, joined with corporation entries.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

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

The node computes both lists from the x/staking state at the queried block: a member is listed when its account has no validator or one that is not bonded (jailed, unbonding, or out of the active set). Both are `null` when the node cannot answer for that block. `member_corporations[].validator` is the seated validator from the indexed poa events, whatever its bonded status. With `trust_data`, each item of `member_corporations` gets a `trust_data` field for the current identifier of its corporation's `vs_id` at the response block.

**Errors:** 400 when a `trust_data` or `trust_sections` value is not listed.

**Example** (block 901 or later):

```json
{
  "council": {
    "authority": "verana1afk9zr2hn2jsac63h4hm60vl9z3e5u69gndzf7c99cqge3vzwjzsh3z8fv",
    "group_id": "1",
    "members": [
      "verana1dlszg2sst9r69my4f84l3mj66zxcf3umcgujys30t84srg95dgvs9v9a3a",
      "verana1c799jddmlz7segvg6jrw6w2k6svwafganjdznard3tc74n7td7rqn2lclw",
      "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4"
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
      },
      {
        "corporation_id": "3",
        "policy_address": "verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4",
        "weight": "1",
        "metadata": "",
        "added_at": "2026-12-01T00:00:00Z",
        "validator": null
      }
    ],
    "members_without_validator": ["verana17pmq7hp4upvmmveqexzuhzu64v36re3w3447n7dt46uwp594wtps7npxm4"],
    "validators_without_seat": [],
    "version": "1",
    "total_weight": "3",
    "policy": { "address": "verana1afk9zr2hn2jsac63h4hm60vl9z3e5u69gndzf7c99cqge3vzwjzsh3z8fv", "version": "1" }
  },
  "block_height": "12001"
}
```

(`policy` abridged.)

#### [IDX-COUNCIL-QRY-2] List Validators

`GET /v5/council/validators`

Retrieve the validator set and its history: one row per seat, from the block that seated the validator to the end of its unbonding. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `account` | string | no | Validator, `verana1…` or `veranavaloper1…` |
| `corporation_id` | uint64 | no | Corporation whose `policy_address` is the validator account |
| `status` | enum | no | `SEATED`, `UNBONDING` or `UNBONDED` |
| `jailed` | boolean | no | Filter on `jailed` |
| `trust_data` | enum | no | `summary` \| `full`, see [`trust_data` query parameter](#trust_data-query-parameter) |
| `trust_sections` | enum[] | no | See [`trust_sections` query parameter](#trust_sections-query-parameter) |
| `trust_service_types` | string[] | no | With the `services` section, the DID Document service types kept, see [`trust_sections` query parameter](#trust_sections-query-parameter). |

Supports [Pagination](#pagination) on the row `id`.

**Response:** `{ validators: ValidatorSeat[], block_height }`. With `trust_data`, each `ValidatorSeat` whose `validator.corporation_id` is not null gets a `trust_data` field for the current identifier of that corporation's `vs_id` at the response block.

**Errors:** 400 for a malformed filter value, or a `trust_data` or `trust_sections` value that is not listed.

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

The Exchange Rate module is the network's oracle of conversion rates between asset pairs (`(base_asset_type, base_asset)` → `(quote_asset_type, quote_asset)`), fed by authorized feeders. Rates are created, enabled and disabled by the council, and updated by feeders holding an `ExchangeRateAuthorization`. The chain has no list of rates and returns authorizations only per rate (`GET /xr/v1/get`); these methods are the only listing by feeder and across rates. A rate and an authorization expire by time with no event ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 4).

Asset types are the node's `PricingAssetType` names, `COIN` (a denom) and `FIAT` (an ISO-4217 code, amounts in minor units).

#### [IDX-XR-QRY-1] Get Exchange Rate

`GET /v5/exchange-rate/get`

Retrieve one `ExchangeRate`, by `id` or by asset pair, with its feeder authorizations. *Aligned with VPR [[MOD-XR-QRY-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-1-get-exchange-rate).*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | uint64 | conditional¹ | Rate id |
| `base_asset_type` | enum | conditional¹ | `COIN` or `FIAT` |
| `base_asset` | string | conditional¹ | Denom or ISO-4217 code |
| `quote_asset_type` | enum | conditional¹ | `COIN` or `FIAT` |
| `quote_asset` | string | conditional¹ | Denom or ISO-4217 code |
| `state` | boolean | no | `true`: the rate only if enabled; `false`: only if disabled; absent: either |
| `expires` | timestamp | no | Returns the rate only if its `expires` is strictly later |

¹ Either `id` or the four asset fields are required; anything else is HTTP 400. The node refuses a second rate for a pair, so a pair matches at most one rate.

**Response:** `{ exchange_rate: ExchangeRate, authorizations: ExchangeRateAuthorization[], block_height }`. `authorizations` lists the live authorizations of the rate, expired ones included, each as in [List Exchange Rate Authorizations](#idx-xr-qry-4-list-exchange-rate-authorizations).

`ExchangeRate`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Key |
| `base_asset_type`, `base_asset`, `quote_asset_type`, `quote_asset` | | The pair, from msg of `create_exchange_rate` |
| `rate` | string | uint64: `price = floor(amount × rate / 10^rate_scale)`; from msg `rate` of the create or last update, or the `rate` of the last `rescale_exchange_rate` |
| `rate_scale` | number | From msg of `create_exchange_rate`, then the `rate_scale` of each `rescale_exchange_rate` |
| `anchor_rate` | string | uint64: the rate at the start of epoch `anchor_epoch`, at `rate_scale`, from which the circuit breaker bounds every update of that epoch ([ExchangeRate](https://verana-labs.github.io/verifiable-trust-vpr-spec/#exchangerate)): msg `rate` at creation, then the `anchor_rate` of each update and rescale |
| `anchor_epoch` | string | uint64: the epoch of the creation, then of the last update that moved the anchor: the `anchor_epoch` of the create or last update event |
| `validity_duration` | duration | From msg of `create_exchange_rate` |
| `expires` | timestamp | `expires` of the last create or update event |
| `state` | boolean | `true` = enabled. `false` at creation; msg `state` of `set_exchange_rate_state` |
| `updated` | timestamp | `updated` of the last create or update event |
| `last_feeder` | string \| null | msg `signer` of the last `update_exchange_rate`; `null` before any update *(indexer-computed)* |
| `expired` | boolean | `expires` at or before the block time *(indexer-computed)* |
| `usable` | boolean | `state` and not `expired`: the rate can price ([[MOD-XR-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-3-get-price)) *(indexer-computed)* |
| `created_at`, `created_height` | timestamp, string | Block of creation, `genesis_time` and `initial_height` for a genesis rate *(indexer-computed)* |

Sources: genesis `xr.exchange_rates[]`, with `updated` and `expires` truncated to whole seconds, as the node stores them; `create_exchange_rate`, `set_exchange_rate_state` (proposal `msg`); `update_exchange_rate`, whose event carries `xr_id`, `anchor_rate`, `anchor_epoch`, `updated` and `expires`: `rate` and the feeder are taken from the decoded `MsgUpdateExchangeRate` (`rate`, `signer`); `rescale_exchange_rate` (`rate_scale`, `rate`, `anchor_rate`).

**Errors:** 400 when neither or both key forms are given, an asset type is not `COIN` or `FIAT`, or `state` is not `true` or `false`; 404 when no rate matches, or the `state` or `expires` filter rejects it.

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
    "anchor_rate": "1000000",
    "anchor_epoch": "0",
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
      "min_interval": "3600s",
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
      "end_reason": null,
      "deleted_tx_hash": null
    }
  ],
  "block_height": "12001"
}
```

#### [IDX-XR-QRY-2] List Exchange Rates

`GET /v5/exchange-rate/list`

Retrieve a filtered list of exchange rates. Listing is an indexer function ([[MOD-XR-QRY-2]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-2-void) is void).

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `base_asset_type` | enum | no | `COIN` or `FIAT` |
| `base_asset` | string | no | Base asset |
| `quote_asset_type` | enum | no | `COIN` or `FIAT` |
| `quote_asset` | string | no | Quote asset |
| `state` | boolean | no | `true`: enabled rates only; `false`: disabled rates only |
| `expires` | timestamp | no | Rates whose `expires` is strictly later |
| `usable` | boolean | no | Filter on `usable` |

Supports [Pagination](#pagination) on `id`.

**Response:** `{ exchange_rates: ExchangeRate[], block_height }`, each as in [Get Exchange Rate](#idx-xr-qry-1-get-exchange-rate), without authorizations.

#### [IDX-XR-QRY-3] Get Price

`GET /v5/exchange-rate/price`

Convert an amount of a base asset into the quote asset with the rate in force at the response block, as the node does. *Aligned with VPR [[MOD-XR-QRY-3]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-3-get-price).*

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
3. Else the rate of the pair MUST exist, be enabled and not expired at the block time: `price = floor(amount × rate / 10^rate_scale)`, in integer arithmetic, the product `amount × rate` computed exactly, without overflow.

**Response:** `{ price: string, xr_id: string | null, rate: string | null, rate_scale: number | null, expires: timestamp | null, block_height }`. `price` is an integer in base units of the quote asset. The rate fields are those of the rate used, `null` in cases 1 and 2.

**Errors:** 400 when `amount` is not a non-negative integer, an asset type is not `COIN` or `FIAT`, a `COIN` asset is not a valid denom, or a `FIAT` asset is not an ISO-4217 code (checked after step 1, before step 2); 404 when no rate exists for the pair; 410 when the rate is disabled or expired. Note: VPR open point, verifiable-trust-vpr-spec#199 item 27.

**Example** (block 12001 or later): `GET /v5/exchange-rate/price?base_asset_type=FIAT&base_asset=USD&quote_asset_type=COIN&quote_asset=uvna&amount=500`

```json
{ "price": "525000000", "xr_id": "1", "rate": "1050000", "rate_scale": 0, "expires": "2027-12-01T16:40:00Z", "block_height": "12001" }
```

#### [IDX-XR-QRY-4] List Exchange Rate Authorizations

`GET /v5/exchange-rate/authorizations`

Retrieve feeder authorizations, by rate or by feeder. *Indexer-specific: the node returns authorizations only per rate, in `GET /xr/v1/get`.*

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
| `min_interval` | duration | From msg, absent = `"0s"` (no minimum), which an authorization of the [[XRG]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#xrg-genesis-exchange-rate) entry never is; the node keeps whole seconds |
| `max_deviation_bps` | number | From msg; `0` = no bound. The bound is on the move of the rate within an epoch, from `anchor_rate` |
| `expired` | boolean | `expiration` at or before the block time *(indexer-computed)* |
| `granted_at`, `granted_height` | timestamp, string | Block of the grant *(indexer-computed)* |
| `last_update_at`, `last_update_height` | timestamp \| null, string \| null | Last `update_exchange_rate` of `xr_id` signed by `feeder` under this row *(indexer-computed)* |
| `deleted`, `deleted_at`, `deleted_height`, `swept_height`, `end_reason`, `deleted_tx_hash` | | [DeletedMarker](#deletedmarker); `end_reason` `REVOKED`, `REPLACED` or `GENESIS_REMOVED` |

Sources: genesis `xr.exchange_rate_authorizations[]`, with `expiration` truncated to whole seconds, as the node stores it; `grant_exchange_rate_authorization` and `revoke_exchange_rate_authorization` (`xr_id`, `feeder`, proposal `msg`).

#### [IDX-XR-QRY-5] Get Exchange Rate History

`GET /v5/exchange-rate/history/{id}`

Retrieve the activity timeline of a rate, newest first: its creation, every rate update with the rate and the feeder, its state changes and its expiries. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | uint64 (path) | yes | Rate id |
| `include_authorizations` | boolean | no | Adds the `EXCHANGE_RATE_AUTHORIZATION` items of the rate's authorizations (default `false`) |

Supports [Pagination](#pagination) on `ActivityItem.id`.

**Response:** the [History Model](#history-model) envelope (`block_height`, `entity_type` `EXCHANGE_RATE`, `entity_key`, `activity`).

| `event` (`module` `xr`) | `msg` | `origin` | `changes` |
| --- | --- | --- | --- |
| (none) | `null` | `GENESIS` | Full seeded state |
| `create_exchange_rate` | `MsgCreateExchangeRate` | `PROPOSAL` | Full state: the pair, `rate` (also `anchor_rate`), `rate_scale`, `validity_duration` from `msg`; `updated`, `expires`, `anchor_epoch` from the event; `state` `false` |
| `update_exchange_rate` | `MsgUpdateExchangeRate` | `TX`, or `PROPOSAL` (with `msg`) when the feeder is a group policy | `rate` from the decoded message, `updated`, `expires` from the event, `anchor_rate` and `anchor_epoch` when they change, `last_feeder`, and `expired` and `usable` when they change ([Event table](#event-table), xr); the item's `signer` is the feeder |
| `set_exchange_rate_state` | `MsgSetExchangeRateState` | `PROPOSAL` | `state` from `msg`, and `usable` when it changes ([Event table](#event-table), xr) |
| `grant_exchange_rate_authorization` | `MsgGrantExchangeRateAuthorization` | `PROPOSAL` | With `include_authorizations`: the authorization's fields |
| `revoke_exchange_rate_authorization` | `MsgRevokeExchangeRateAuthorization` | `PROPOSAL` | With `include_authorizations`: [DeletedMarker](#deletedmarker) fields |
| `rescale_exchange_rate` | `MsgRescaleExchangeRate` | `PROPOSAL` | `rate_scale`, `rate` and `anchor_rate` from the event |
| (none) | `null` | `END_BLOCK` | `expired` `true`, and `usable` `false` when `state` is `true`: the expiry of the rate ([Event table](#event-table), xr) |

The moment an authorization expires has no event and no item; it follows from `expiration`.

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
  "msg_type": null,
  "message": { "signer": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d", "id": "1", "rate": "1050000", "rate_scale": 0, "rate_scale_set": true },
  "signer": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d",
  "corporation_id": null,
  "event": { "module": "xr", "type": "update_exchange_rate" },
  "attributes": { "xr_id": "1", "anchor_rate": "1000000", "anchor_epoch": "0", "updated": "2026-12-01T16:40:00Z", "expires": "2027-12-01T16:40:00Z" },
  "entity_type": "EXCHANGE_RATE",
  "entity_key": "1",
  "changes": {
    "rate": "1050000",
    "updated": "2026-12-01T16:40:00Z",
    "expires": "2027-12-01T16:40:00Z",
    "last_feeder": "verana12gcgak5qfgtr425z8cyhxqqj7cgzx9r0qunh9d"
  },
  "previous": {
    "rate": "1000000",
    "updated": "2026-12-01T00:00:00Z",
    "expires": "2027-12-01T00:00:00Z",
    "last_feeder": null
  }
}
```

**Errors:** 404 when the rate does not exist at or before the requested block.

#### [IDX-XR-QRY-6] Get Exchange Rate Params

`GET /v5/exchange-rate/params`

Retrieve the xr module parameters in force at the response block. *Aligned with VPR [[MOD-XR-QRY-4]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-xr-qry-4-list-module-parameters).*

(No method-specific parameters.)

**Response:** `{ params: { twap_window }, block_height }` (duration), from genesis `xr.params`, then each `update_module_parameters` (`module` `xr`) event whose proposal `msg` names it in `keys` or carries no `keys`.

### Statistics methods

The Statistics module exposes one metric vocabulary (the [metric columns](#metric-columns) below) over one entity scope (`GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION`, `CORPORATION`, `VERIFIABLE_SERVICE`) through three access patterns:

- **Block-keyed snapshots**: the value of every metric for one entity at one evaluation block (latest, or `At-Block-Height`). Served by [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot) and, for one accreditation count, by [Count Accreditations](#idx-stats-qry-3-count-accreditations).
- **Timestamp-keyed series**: the same metrics pre-aggregated into time buckets refreshed at every block, partitioned by granularity, entity and bucket start. Served by [Get Stats](#idx-stats-qry-1-get-stats) and [Get Stats Range](#idx-stats-qry-2-get-stats-range).
- **Rankings**: the entities of one type ranked by their `issued` and `verified` series over a time range. Served by [List Most Active Entities](#idx-stats-qry-5-list-most-active-entities).

Snapshots and series MUST agree: for any entity and any block H, the snapshot value of a metric m at H equals `cumulative_m` of the latest bucket of that entity that starts at or before the time of H, forward-filled per [Persistence Rules](#persistence-rules) rule 3, once the changes of that bucket up to H are applied.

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
| `CORPORATION` | `Corporation.id` | The verifiable service entries the corporation owns, with their `Accreditation` entries and participations; the exchange records it pays for; its `TrustDeposit` |
| `VERIFIABLE_SERVICE` | `VerifiableService.id` | The entry, with its `Accreditation` entries and participations; the issuances whose issuer entry it is and the presentations whose verifier entry it is |

This `entity_type` is the statistics scope, not the [ActivityItem](#activityitem) enum of the same name.

##### Metric Columns

Every row carries a `cumulative_<m>` and a `delta_<m>` field per metric. Counters are JSON numbers; trust unit sums and `fiat_value` are decimal strings with 18 fractional digits.

| Metric `m` | `cumulative_m` | `GLOBAL` | `ECOSYSTEM` | `CREDENTIAL_SCHEMA` | `ACCREDITATION` | `CORPORATION` | `VERIFIABLE_SERVICE` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `accreditations` | Active accreditations at the close of the bucket, per [Active Accreditation Count Semantics](#active-accreditation-count-semantics) | All | Schemas of the ecosystem | The schema | Entries below it | Entries of its verifiable service entries | Its entries |
| `participations` | Live `ParticipationTrustDeposit` entries at the close of the bucket, per [Participation counts](#participation-counts) | All | Schemas of the ecosystem | The schema | `0` | Of its verifiable service entries | Its participations |
| `tu` | Sum of `tu` of the live participations in scope | All | Schemas of the ecosystem | The schema | `tu` of the entry's own participation | Of its verifiable service entries | Its participations |
| `fiat_value` | `cumulative_tu` × the `tu_peg_value` in force at the close of the bucket, rounded down to 18 fractional digits, in minor units of `main_fiat_currency`. Kept for `GLOBAL` only: the peg changes at every epoch close, which would write a row for every entity | All | `"0.000000000000000000"` | `"0.000000000000000000"` | `"0.000000000000000000"` | `"0.000000000000000000"` | `"0.000000000000000000"` |
| `corporations` | `Corporation` entries | Count | `0` | `0` | `0` | `0` | `0` |
| `verifiable_services` | `VerifiableService` entries, the corporations' own entries included | Count | `0` | `0` | `0` | `0` | `0` |
| `active_ecosystems` | Ecosystems not archived | Count | `1` or `0` | `0` | `0` | `0` | `0` |
| `archived_ecosystems` | Archived ecosystems | Count | `1` or `0` | `0` | `0` | `0` | `0` |
| `active_schemas` | Schemas not archived | Count | Schemas of the ecosystem | `1` or `0` | `0` | `0` | `0` |
| `archived_schemas` | Archived schemas | Count | Schemas of the ecosystem | `1` or `0` | `0` | `0` | `0` |
| `issued` | `credential_issuance` records since the origin | All | Schemas of the ecosystem | The schema | Records whose `issuer_accreditation_id` is the entry | Records whose paying corporation (`corporation_id`) is it | Records whose issuer entry is it |
| `verified` | `credential_presentation` records since the origin | All | Schemas of the ecosystem | The schema | Records whose `verifier_accreditation_id` is the entry | Records whose paying corporation (`corporation_id`) is it | Records whose verifier entry is it |
| `ecosystem_slash_events` | ac `slash_participation_trust_deposit` events since the origin | All | Schemas of the ecosystem | The schema | Events on the entry's own participation | On the participations of its verifiable service entries | On its participations |
| `ecosystem_slashed_tu` | Sum of their `tu_amount` | All | Schemas of the ecosystem | The schema | On the entry's own participation | On the participations of its verifiable service entries | On its participations |
| `ecosystem_repaid_tu` | Sum of `debt_tu` of td `repay_slash` events of the participation form (`vs_id`, `schema_id`, `role` present) | All | Schemas of the ecosystem | The schema | On the entry's own participation | On the participations of its verifiable service entries | On its participations |
| `network_slash_events` | td `slash_trust_deposit` events since the origin | All | `0` | `0` | `0` | On its `TrustDeposit` | `0` |
| `network_slashed_tu` | Sum of their `tu_amount` | All | `"0"` | `"0"` | `"0"` | On its `TrustDeposit` | `"0"` |
| `network_repaid_tu` | Sum of `debt_tu` of td `repay_slash` events of the corporation form | All | `"0"` | `"0"` | `"0"` | On its `TrustDeposit` | `"0"` |

The schema of an event is its `schema_id` attribute; its ecosystem is that schema's `ecosystem_id`. A participation is live while it is not deleted ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 3). Entities seeded from genesis count from the genesis block ([Genesis and restarts](#genesis-and-restarts)).

For `VERIFIABLE_SERVICE`, `issued` and `verified` count the records as `VerifiableService.issued` and `verified` do ([Verifiable Service methods](#verifiable-service-methods)). For `CORPORATION`, they count the records whose `corporation_id`, the owner of `payer_vs_id`, is the corporation ([Get Exchange Record](#idx-ex-qry-1-get-exchange-record)). The paying entry of an issuance is its issuer entry, and that of a presentation its verifier entry, so the `CORPORATION` values are the sums of the `VERIFIABLE_SERVICE` values of the entries it owns. The `GLOBAL` and `CORPORATION` values of `tu`, and so the `GLOBAL` `fiat_value`, sum participations: they are gross. By the [TrustDeposit](https://verana-labs.github.io/verifiable-trust-vpr-spec/#trustdeposit) invariant those `tu` values equal the sum of `trust_deposit.tu` plus `trust_deposit.unrepaid_slash` over the corporations in scope ([TrustDepositSummary](#trustdepositsummary) is net of network debt).

The chain never deletes a `Corporation` or a `VerifiableService` entry ([Deleted and Expired Entries](#deleted-and-expired-entries)), so `corporations` and `verifiable_services` count every entry that exists at the close of the bucket: `create_corporation` adds one to `corporations` and, with a `vid`, one to `verifiable_services` (its own entry), `register_verifiable_service` one to `verifiable_services`. `fiat_value` is computed for `GLOBAL` only. Besides the changes of `tu`, it changes when a td `close_epoch` sets a new `tu_peg_value`; such a change makes a `GLOBAL` row for its bucket ([Persistence Rules](#persistence-rules), rule 1).

For each metric m:

- `cumulative_m`: the value at the close of the bucket for level metrics (`accreditations`, `participations`, `tu`, `fiat_value`, the corporation, verifiable service, ecosystem and schema counts), and the running total since the origin (the first indexed block) for the others.
- `delta_m`: the change of `cumulative_m` since the close of the previous existing bucket of the same (`granularity`, `entity_type`, `entity_id`). For the first bucket of a key, `delta_m` equals `cumulative_m`.

##### Persistence Rules

1. A row is created if and only if at least one change in scope happens inside the bucket interval [`timestamp`, `timestamp` + granularity): an event or decoded message that changes a metric, or an applied count flip (a window opening or closing by block time). Intervals with no change produce no row.
2. Every metric field of a created row is set. A metric that did not change in the bucket has `delta_m` zero and carries `cumulative_m` forward from the latest prior row of the same key.
3. **Sparse buckets.** For a key and a timestamp with no row, the cumulative value at that timestamp is that of the latest row whose `timestamp` is at or before it. Clients reading a range forward-fill cumulatives across gaps.
4. The three granularities are populated independently: every change at block H updates the matching `HOUR`, `DAY` and `MONTH` bucket of every entity it affects, in the same indexing transaction.

##### Aggregation

The `total` of [Get Stats Range](#idx-stats-qry-2-get-stats-range) is the sum of the `delta_*` fields of the buckets in the range, and [List Most Active Entities](#idx-stats-qry-5-list-most-active-entities) sums them per entity. The snapshot methods ([Count Accreditations](#idx-stats-qry-3-count-accreditations), [Get Stats Snapshot](#idx-stats-qry-4-get-stats-snapshot)) follow [Active Accreditation Count Semantics](#active-accreditation-count-semantics) for accreditation counts.

*Non-normative.* The summed `delta_*` fields can be computed by the database engine in one query, never accumulated by the application, so that the number of rows read per entity stays bounded whatever the range. The ranking reads the rows of every entity of the type in the range, so its cost grows with the number of entities of the type. The snapshot methods need not read the statistics table: accreditation counts can come from the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics), the other metrics from the height-versioned entity tables.

#### [IDX-STATS-QRY-1] Get Stats

`GET /v5/stats/get`

Retrieve one statistics row, by its `id` or by its natural key.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | string (uint64) | no¹ | Row id |
| `granularity` | enum | no¹ | `HOUR`, `DAY`, `MONTH` |
| `timestamp` | timestamp | no¹ | Bucket start |
| `entity_type` | enum | no¹ | `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION`, `CORPORATION`, `VERIFIABLE_SERVICE` |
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

Return statistics over a time range as buckets, totals, or both. When `granularity` is omitted, the indexer selects the smallest combination of `MONTH`, `DAY` and `HOUR` buckets that covers the range.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `timestamp_from` | timestamp | yes | Range start, inclusive |
| `timestamp_until` | timestamp | yes | Range end, exclusive |
| `entity_type` | enum | yes | `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION`, `CORPORATION`, `VERIFIABLE_SERVICE` |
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

Return the number of active accreditations of one role for one entity at the evaluation block (latest, or `At-Block-Height`), from the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics).

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `entity_type` | enum | yes | `GLOBAL`, `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION`, `CORPORATION`, `VERIFIABLE_SERVICE` |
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

Return every metric for one entity at the evaluation block (latest, or `At-Block-Height`): the point-in-time counterpart of [Get Stats Range](#idx-stats-qry-2-get-stats-range).

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `entity_type` | enum | no | `GLOBAL` (default), `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `ACCREDITATION`, `CORPORATION`, `VERIFIABLE_SERVICE` |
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

#### [IDX-STATS-QRY-5] List Most Active Entities

`GET /v5/stats/most-active`

Rank the entities of one type by the exchanges recorded in their scope over a time range. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `entity_type` | enum | yes | `ECOSYSTEM`, `CREDENTIAL_SCHEMA`, `VERIFIABLE_SERVICE` or `CORPORATION` |
| `timestamp_from` | timestamp | no | Range start, inclusive, on a whole hour. Default: the start of the hour of the origin (the first indexed block) |
| `timestamp_until` | timestamp | no | Range end, exclusive, on a whole hour. Default: the end of the hour of the response block |
| `limit` | integer | no | 1 to 100, default 6 |

The method reads the statistics rows at the response block. An entity's `issued` and `verified` are the sums of `delta_issued` and `delta_verified` over the rows of the smallest combination of `MONTH`, `DAY` and `HOUR` buckets that covers the range, as [Get Stats Range](#idx-stats-qry-2-get-stats-range) computes a `total` ([Aggregation](#aggregation)). They count the `credential_issuance` and `credential_presentation` records in the entity's scope for the `issued` and `verified` [metric columns](#metric-columns) of its type. Entities are ranked by `issued` + `verified`, highest first, ties by numeric id, ascending. An entity whose sum is 0 is left out. Archived ecosystems and schemas are ranked like the others.

The method returns at most `limit` entities. `sort`, `min_id`, `max_id` and `cursor` are not accepted (HTTP 400): the order is the ranking, and a page beyond `limit` would not be stable across blocks.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `block_height` | string | The response block |
| `entity_type` | enum | Echo |
| `timestamp_from`, `timestamp_until` | timestamp | The range used, defaults applied |
| `entities` | object[] | The ranked entities, each `{ entity_id, issued, verified, total }` *(indexer-computed)*: `entity_id` a string, the three counts JSON numbers, `total` = `issued` + `verified` |

Errors: 400 when `entity_type` is missing or not one of the four types, a timestamp is malformed or not on a whole hour, `timestamp_until` is not after `timestamp_from`, `limit` is out of range, or `sort`, `min_id`, `max_id` or `cursor` is given.

### Indexer methods

These methods report on the indexer itself and expose its change feed. The feed is the stream of [ActivityItem](#activityitem)s the indexer builds from events, decoded messages and genesis ([Event Map](#event-map)). State that changes by block time alone (a window opening at `effective_from`, an entry ending at `effective_until` before its sweep, the end of a transition window) produces no item, except the expiry of an exchange rate ([Event table](#event-table), xr); clients derive it from the stored times. [Subscribe Changes](#idx-vt-sub-1-subscribe-changes) reports no change by time either ([Resolver Change Stream](#resolver-change-stream)).

[Get Block Height](#idx-indexer-qry-1-get-block-height), [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) and [Get Version](#idx-indexer-qry-3-get-version) ignore `At-Block-Height`. [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) takes it as an upper bound: no event of a later block is returned, and `block_height` echoes it. [List Changes](#idx-indexer-qry-5-list-changes) takes it as its evaluation block. The resolver's [List Changes](#idx-vt-qry-2-list-changes) takes it as an upper bound, as List Indexer Events does, and `currentBlock` echoes it.

#### [IDX-INDEXER-QRY-1] Get Block Height

`GET /v5/indexer/block-height`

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

Return whether the indexer is running and crawling, how far it is behind the node, which genesis segments it covers, and the last error.

No parameters.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `is_running` | boolean | When `false`, every other method answers HTTP 503 |
| `is_crawling` | boolean | When `false`, methods still answer but no new block is indexed |
| `chain_id` | string | Chain id of the current segment |
| `vpr_id` | string | Identifier of the VPR, from which schema references are built (`vpr:verana:<vpr id>:cs:<id>`): set at the first genesis and the same in every segment ([Genesis and restarts](#genesis-and-restarts)) |
| `last_processed_height` | string | As [Get Block Height](#idx-indexer-qry-1-get-block-height) |
| `last_processed_time` | timestamp | Its block time |
| `node_latest_height` | string \| null | Latest block reported by the node; `null` when the node is unreachable |
| `catching_up` | boolean | `last_processed_height` is below `node_latest_height` |
| `block_interval_ms` | number | The expected block interval, in milliseconds: the value of `block_interval_ms` in the `ready` message of [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events) and of `blockIntervalMs` in that of [Subscribe Changes](#idx-vt-sub-1-subscribe-changes) |
| `earliest_proxy_height` | string \| null | Earliest block for which the node answers [Chain-Proxied Fields](#chain-proxied-fields); `null` when unknown. Proxied fields of earlier blocks are `null` |
| `history_complete` | boolean | `false` when the indexer was seeded from an exported genesis without the history before it ([Genesis and restarts](#genesis-and-restarts)). When `false`, a credential whose anchoring is not found has `trusted` `null` and the `failure` code `ANCHORING_UNKNOWN` ([IDX-VT-EVAL-4]) |
| `material_from_height` | string \| null | First block from which every own evaluation used off-chain material fetched at its trigger; `null` when that holds from the first indexed block. Earlier blocks were re-indexed without their stored material ([IDX-OPS-2]) |
| `segments` | object[] | The genesis segments indexed, oldest first: `chain_id`, `genesis` (`FIRST` or `EXPORTED`), `initial_height`, `genesis_time`, `last_height` (`null` for the current segment) |
| `vpr_whitelist` | string[] | The [WL-VPR](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution) `scheme` under which the resolver resolves `vpr:` references: one element, `vpr:verana:` followed by `vpr_id` ([IDX-VT-EVAL-1]) |
| `ecs_whitelist` | string[] | The ecosystem ids of the [WL-ECS](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution) list set in the indexer's configuration that are in force at `last_processed_height`, those of the entries of its version in force then that are not void: the list the resolver applies for [TR-7] ([IDX-VT-EVAL-1]); [Resolve](#idx-vt-qry-1-resolve) returns the ids in force at its response block in its `evidence` only, as `ecsWhitelist` |
| `ecs_whitelist_from_height` | string | The first block at which that version is in force |
| `stopped_at` | timestamp \| null | When crawling stopped |
| `stopped_reason` | string \| null | Why |
| `last_error` | object \| null | `{ message, timestamp, service }` |

The response also carries the HTTP headers `X-Crawling-Status`, `X-Indexer-Status`, `X-Crawling-Reason`, `X-Crawling-Error` and `X-Crawling-Stopped-At`, for header-only health checks.

`last_error.message`, `stopped_reason` and the `X-Crawling-Error` header carry a short description, with no stack trace or internal address.

#### [IDX-INDEXER-QRY-3] Get Version

`GET /v5/indexer/version`

Return the versions of the indexer, of this specification and of the node it reads, and the network it is bound to.

No parameters.

Response:

| Field | Type | Description |
| --- | --- | --- |
| `app_version` | string | The indexer release, a [Semantic Versioning 2.0.0](https://semver.org/) version whose major is the generation, `5`: `5.y.z`, with a pre-release suffix (for example `5.0.0-rc.1`) before the first release that complies with the final v5 specifications |
| `spec_version` | string | The version of this specification the indexer implements, a [Semantic Versioning 2.0.0](https://semver.org/) version with major `5`. A draft is a pre-release: the draft marked `spec v5-draftN` in the front matter is `5.0.0-draft.N` |
| `environment.network.chain_id` | string | Chain id, e.g. `vna-testnet-2` |
| `environment.network.app_name` | string | Node application name, from `node_info` `application_version.app_name` (`veranad`) |
| `environment.network.node_version` | string | Node release, from the node's `node_info` (`application_version.version`) |
| `environment.network.cosmos_sdk_version` | string | From the same response (`application_version.cosmos_sdk_version`) |

#### [IDX-INDEXER-QRY-4] Get Indexer Snapshot

`GET /v5/indexer/snapshot`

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

Return every [ActivityItem](#activityitem) of the evaluation block (latest, or `At-Block-Height`), and the next block that has items. This is the per-block view of the whole feed; [List Changes](#idx-vt-qry-2-list-changes) of the resolver is a different method, the catch-up of its change envelopes.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `limit`, `min_id`, `max_id` | | no | [Pagination](#pagination) on `ActivityItem.id`; the order of this method is `id` ascending (processing order); `sort` is not accepted (HTTP 400) |

Response:

| Field | Type | Description |
| --- | --- | --- |
| `block_height` | string | The evaluation block |
| `next_change_at` | string \| null | The first later block with at least one item; `null` when none is indexed yet |
| `activity` | `ActivityItem[]` | The items of that block, in processing order: `GENESIS` items of a genesis at that height first, then transactions in block order, then end-block events, then the exchange-rate expiry items |

#### [IDX-INDEXER-QRY-6] List Indexer Events

`GET /v5/indexer/events`

Replay the indexer events after a point, with the filters of [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events). Clients use it to catch up before and after a subscription.

`POST /v5/indexer/events` takes the same parameters as a JSON body, lists as arrays. In the GET form the query string is at most 8,192 bytes, else HTTP 400; a longer list uses the POST form.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `vs_ids` | string | no | Comma-separated entry ids: events linked to one of them ([membership](#membership-by-verifiable-service-entry)) |
| `vids` | string | no | Comma-separated identifiers: events linked to an entry that one of them matches at the event's block ([DID lookup](#did-lookup), `CURRENT` and `FORMER`) |
| `vs_accounts` | string | no | Comma-separated accounts, at most 10,000 entries: events linked ([membership](#membership-by-verifiable-service-entry)) to an entry whose `vs_account` is one of them at the event's block or at the block before. An empty list matches no event (Selection, rule 4) |
| `corporation_id` | string (uint64) | no | Events linked to the corporation or to any entry it owns at the event's block ([membership](#membership-by-verifiable-service-entry)), and events whose acting `corporation_id` is this corporation |
| `corporation_ids` | string | no | Comma-separated corporation ids, at most 64 entries: the events `corporation_id` selects for any of them. An empty list matches no event (Selection, rule 4) |
| `exchange_ids` | string | no | Comma-separated exchange identifiers, compared in lower case: the events of the batch that recorded a `credential_issuance` or `credential_presentation` with one of them |
| `accounts` | string | no | Comma-separated accounts, at most 64 entries: the events that concern one of them (below). An empty list matches no event (Selection, rule 4) |
| `network` | boolean | no | `true` adds the network-scope events: those linked to no entry and to no corporation (exchange rates, epochs and gas price, distribution, module params, the network governance framework, the council group, validators) |
| `after_block_height` | string | no | Only events of later blocks (default `0`) |
| `after_id` | string | no | Only events whose `id` is greater |
| `limit` | number | no | 1 to 1,024, default 100 |

Selection:

1. The entry branch is the union of `vs_ids`, `vids` and `vs_accounts`; accounts are compared on their decoded bytes ([Bytes and digests](#bytes-and-digests)). The corporation branch is the union of `corporation_id` and `corporation_ids`. When both branches are present, an event must match both.
2. `exchange_ids`, `accounts` and `network` add their events to that set.
3. With no filter, every event is returned.
4. An empty list is a given filter that matches no event. A branch whose given filters are all empty lists selects nothing, and so does its intersection with the other branch; an empty `exchange_ids` or `accounts` adds nothing.

An event concerns an account A when one of the following holds. Accounts are compared on their decoded bytes ([Bytes and digests](#bytes-and-digests)).

- Its `signer` is A, or A signs its decoded x/group message: the field that the message's `cosmos.msg.v1.signer` option names (`admin`, `proposers`, `voter`, `executor`, `address`).
- Its `entity_type` is `DELEGATE_AUTHORIZATION` and A is the `<delegate>` of its `entity_key`, or `FEE_GRANT` and A is the `<grantee>`.
- Its `entity_type` is `GROUP` and it adds, removes or re-weights A as a member: A is the `address` of an entry of `members` of the decoded `MsgCreateCorporation` or of `member_updates` of the decoded `MsgUpdateGroupMembers` (a zero weight removes, another weight adds or changes), or the `address` of `cosmos.group.v1.EventLeaveGroup`; for a `GENESIS` item, A is a member of the seeded group.
- Its `entity_type` is `GROUP_PROPOSAL` and A is the `voter` of the decoded `MsgVote`, or one of the `proposers` of the decoded `MsgSubmitProposal`.

The events of a corporation's group, delegate authorizations and fee grants are linked to every entry it owns ([membership](#membership-by-verifiable-service-entry)), so `vs_accounts` selects them for the owners of the entries it names.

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

Errors: 400 for `limit` out of range, a malformed list, `corporation_ids` or `accounts` with more than 64 entries, `vs_accounts` with more than 10,000 entries, or a GET query string longer than 8,192 bytes. An empty list is not an error: it matches no event (Selection, rule 4).

##### IndexerEvent

An `IndexerEvent` is an [ActivityItem](#activityitem) with routing fields. All its fields beyond the `ActivityItem` ones are *(indexer-computed)* at the event's block.

| Field | Type | Description |
| --- | --- | --- |
| `type` | string | `"indexer-event"` |
| every [ActivityItem](#activityitem) field | | As defined there |
| `vs_ids` | string[] | The entries the event is linked to ([membership](#membership-by-verifiable-service-entry)); `[]` when none: network scope, or an event linked only to corporations that own no entry |
| `vids` | string[] | The identifiers that match those entries at the event's block, current and former within their window |
| `corporation_ids` | string[] | The owners of those entries, the corporations the event is linked to ([membership](#membership-by-verifiable-service-entry)), and the acting `corporation_id` when set |
| `accounts` | string[] | The accounts the event concerns ([List Indexer Events](#idx-indexer-qry-6-list-indexer-events)), in lower case, each once, sorted; `[]` when none |
| `exchange_id` | string \| null | The `exchange_id` of the exchange record of the event's batch, as recorded |
| `network` | boolean | `true` when the event is linked to no entry and to no corporation ([membership](#membership-by-verifiable-service-entry)) |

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
  "msg_type": null,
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
    "reserved_vid": "did:web:zenith-repairs.demos.testnet.verana.network",
    "modified": "2026-12-01T13:53:20Z"
  },
  "previous": {
    "vid": "did:web:zenith-repairs.demos.testnet.verana.network",
    "reserved_vid": "did:web:zenith.demos.testnet.verana.network",
    "modified": "2026-12-01T06:40:00Z"
  },
  "vs_ids": ["7"],
  "vids": [
    "did:web:zenith.demos.testnet.verana.network",
    "did:web:zenith-repairs.demos.testnet.verana.network"
  ],
  "corporation_ids": ["4"],
  "accounts": ["verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l"],
  "exchange_id": null,
  "network": false
}
```

#### [IDX-INDEXER-SUB-1] Subscribe Indexer Events

`WS /v5/indexer/subscribe`

Real-time push of [IndexerEvent](#indexerevent)s, block by block, with the filters of [List Indexer Events](#idx-indexer-qry-6-list-indexer-events). The subscriber opens a WebSocket connection and sends JSON control messages; the first one MUST be a `subscribe`.

Routing follows [Membership by Verifiable Service Entry](#membership-by-verifiable-service-entry), evaluated at the event's block:

- events of the verifiable service entries named, of the entities linked to them, and of the accreditations they validate (one hop);
- for a corporation: events linked to it or to any entry it owns, the x/group events of its group (proposals to vote on, votes, executions, membership and policy changes), and the acts it signs;
- for exchange identifiers: the batches that record those exchanges. A party with no verifiable service entry, such as a holder's user agent, follows its exchange records this way ([CredentialIssuance](https://verana-labs.github.io/verifiable-trust-vpr-spec/#credentialissuance), [CIT](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to));
- for accounts: the events that concern them, as [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) defines it: the acts they sign (x/group messages included), the delegate authorizations and fee grants that name them, the group membership changes that add, remove or re-weight them, and their votes and proposals;
- for VS accounts: the events of the entries whose `vs_account` they are, as [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) defines it, the group, delegate and fee grant events of the corporations that own those entries included;
- for the network scope: exchange rates (their expiry included) and their feeders, epoch closings (peg value, decay rate, gas price), distribution payouts, module params, the network governance framework, the council group and its proposals, and validator set changes. These events are linked to no entry and to no corporation, and reach a scoped subscription only through `network`.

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
- `block_interval_ms`: the expected block interval. Clients SHOULD treat 2 × `block_interval_ms` as the liveness timeout: if neither `subscribed` nor `error` arrives within it after a `subscribe`, the subscription was not established and the client SHOULD reconnect. The same timeout applies to the [heartbeat](#heartbeat-indexer-events).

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
| `corporation_ids` | string[] | As there, at most 64 entries; an empty list matches no event |
| `exchange_ids` | string[] | As there, compared in lower case |
| `accounts` | string[] | As there, at most 64 entries; an empty list matches no event |
| `vs_accounts` | string[] | As there, at most 10,000 entries; an empty list matches no event |
| `network` | boolean | As there, default `false` |

Every field is optional, and the selection rules of [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) apply, an empty list matching no event: the entry branch and the corporation branch (`corporation_id`, `corporation_ids`) intersect when both are present, `exchange_ids`, `accounts` and `network` add their events, and a subscription with no filter receives every event. A later `subscribe` replaces the active subscription on the same connection. A `subscribe` is refused, with an [error message](#error-message-indexer-events), only when it has a field that is neither `action` nor in the table above, a field of the table has a malformed value, `corporation_ids` or `accounts` has more than 64 entries, or `vs_accounts` has more than 10,000. `{ "action": "unsubscribe" }` or closing the socket stops delivery.

##### Subscribed acknowledgement (indexer events)

The server confirms every accepted `subscribe` once its filter is active:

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

##### Error message (indexer events)

The server answers a refused `subscribe` with an error message:

```json
{
  "type": "error",
  "code": 400,
  "message": "corporation_ids has more than 64 entries"
}
```

- `code`: `400`, the status of the same error over HTTP ([Error Responses](#error-responses)).
- `message`: what was refused, as the `detail` of an HTTP error.

No `subscribed` follows, and the active subscription, if any, stays as it was. The client does not reconnect on an `error`: it corrects the `subscribe` and sends it again.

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

#### [IDX-INDEXER-QRY-7] Get Entity History

`GET /v5/indexer/history`

Retrieve the activity timeline of an entity whose `entity_type` has no history method of its own, such as a delegate authorization, a fee grant or a sponsorship, newest first. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `entity_type` | enum | yes | An [ActivityItem](#activityitem) `entity_type`, other than those served by the methods below |
| `entity_key` | string | yes | The entity's key, in the format of [ActivityItem](#activityitem). An account in the key is compared on its decoded bytes, and a digest is percent-encoded ([Bytes and digests](#bytes-and-digests)) |

Supports `limit`, `min_id`, `max_id` and `sort` on `ActivityItem.id` ([Pagination](#pagination)); default newest first.

**Response:** the [History Model](#history-model) envelope, with the requested `entity_type`, and `entity_key` in the format of [ActivityItem](#activityitem), accounts in lower case. It holds the items whose `entity_type` and `entity_key` are those, across every row the key has had: a key the chain reuses (a grant that replaced a live grant, a digest stored again after it expired) gives one timeline, and each deletion item carries the [DeletedMarker](#deletedmarker) fields of the row it ended. The items are those the [Event table](#event-table) lists for that `entity_type`, and the `GENESIS` item of an entity seeded from genesis.

These types have their own method, and this method answers HTTP 400 for them:

| `entity_type` | Method |
| --- | --- |
| `VERIFIABLE_SERVICE` | [Get Verifiable Service History](#idx-vs-qry-3-get-verifiable-service-history) |
| `CORPORATION` | [Get Corporation History](#idx-co-qry-3-get-corporation-history) |
| `ECOSYSTEM` | [Get Ecosystem History](#idx-es-qry-3-get-ecosystem-history) |
| `CREDENTIAL_SCHEMA` | [Get Credential Schema History](#idx-cs-qry-5-get-credential-schema-history) |
| `ACCREDITATION` | [Get Accreditation History](#idx-ac-qry-3-get-accreditation-history) |
| `TRUST_DEPOSIT` | [Get Trust Deposit History](#idx-td-qry-3-get-trust-deposit-history) |
| `PARTICIPATION_TRUST_DEPOSIT` | [Get Participation Trust Deposit History](#idx-td-qry-6-get-participation-trust-deposit-history) |
| `EXCHANGE_RATE` | [Get Exchange Rate History](#idx-xr-qry-5-get-exchange-rate-history) |

Every other type is served here: `GOVERNANCE_FRAMEWORK_VERSION`, `GOVERNANCE_FRAMEWORK_DOCUMENT`, `ECOSYSTEM_ACCEPTANCE`, `ECOSYSTEM_BAR`, `DIGEST`, `EXCHANGE_RECORD`, `DELEGATE_AUTHORIZATION`, `FEE_GRANT`, `SPONSORSHIP`, `SPONSOR_FAILURE`, `EXCHANGE_RATE_AUTHORIZATION`, `EPOCH`, `MODULE_PARAMS`, `NETWORK_GOVERNANCE`, `GROUP`, `GROUP_PROPOSAL` and `VALIDATOR`. Some of them also appear as related items in the histories above (the governance framework versions, documents, acceptances and group of a corporation, the authorizations of an exchange rate); this method returns the timeline of one of them alone.

**Errors:** 400 when `entity_type` is unknown or served by a method above, or `entity_key` does not have the format of its type; 404 when no item has that key at or before the response block.

#### [IDX-INDEXER-QRY-8] Get Network Parameters

`GET /v5/indexer/params`

Retrieve the parameters of every module and the network governance variables in force at the response block in one response, grouped as the VPR groups them in [[GLO]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#glo-global-variables). *Indexer-specific.*

(No method-specific parameters.)

**Response:** `{ params: NetworkParams, block_height }`. Each value keeps the name, the encoding and the sources it has in the method of the last column, which remains and returns the same value at the same block. `NetworkParams`, one object per group:

| Field | VPR group | Fields | From |
| --- | --- | --- | --- |
| `corporation` | Corporation | `corporation_creation_fee` | co genesis `params`, then (`co`, `update_module_parameters`) |
| `ecosystem` | Ecosystem | `ecosystem_creation_fee` | ec genesis `params`, then (`ec`, `update_module_parameters`) |
| `credential_schema` | Credential Schema | `credential_schema_creation_fee`, `credential_schema_schema_max_size`, `credential_schema_issuer_grantor_accreditation_validity_period_max_days`, `credential_schema_verifier_grantor_accreditation_validity_period_max_days`, `credential_schema_issuer_accreditation_validity_period_max_days`, `credential_schema_verifier_accreditation_validity_period_max_days`, `credential_schema_holder_accreditation_validity_period_max_days`, `credential_schema_presentation_validity_period_max_days` | [Get Credential Schema Params](#idx-cs-qry-4-get-credential-schema-params) |
| `accreditation` | Accreditation | `accreditation_max_entries_per_participation` | [Get Accreditation Params](#idx-ac-qry-6-get-accreditation-params) |
| `trust_deposit` | Trust Deposit and Trust Unit Index | `trust_deposit_rate`, `main_fiat_currency`, `tu_peg_value_genesis`, `tu_decay_rate`, `epoch_length`, `vua_reward_rate`, and `pending_tu_decay_rate` | [Get Trust Deposit Params](#idx-td-qry-2-get-trust-deposit-params) |
| `distribution` | Distribution | `validator_node_budget`, `validator_target_uptime`, `validator_min_uptime`, `council_budget`, `foundation_budget`, `foundation_account`, `vna_holder_max_yield_rate`, `unbonding_period`, `bonding_enabled` | [Get Distribution Params](#idx-ds-qry-1-get-distribution-params) |
| `native_denom` | Native denom | `vna_total_supply` | [Get Trust Deposit Params](#idx-td-qry-2-get-trust-deposit-params) |
| `exchange_rate` | Exchange Rate | `twap_window` | [Get Exchange Rate Params](#idx-xr-qry-6-get-exchange-rate-params) |
| `delegation` | Delegation | `vs_account_fee_period` | de genesis `params`, then (`de`, `update_module_parameters`) |
| `digests` | Digests | `digest_creation_fee` | di genesis `params`, then (`di`, `update_module_parameters`) |
| `verifiable_service` | Verifiable Service | `vs_creation_fee`, `vid_rotation_max_transition`, `vs_max_published_credentials`, `vs_max_document_size` | [Get Verifiable Service Params](#idx-vs-qry-4-get-verifiable-service-params) |
| `network_fees` | Network fees | `network_gas_price`, `max_gas_per_msg_type` | [Get Trust Deposit Params](#idx-td-qry-2-get-trust-deposit-params) |
| `network_governance` | Network governance | `vpr_id`, `council_account`, `network_governance_framework_versions`, `ngf_acceptance_deadline`, `ngf_version` | [Get Governance Framework Params](#idx-gf-qry-5-get-governance-framework-params) |
| `governance_framework` | Governance Framework | `gf_acceptance_grace_min`, `gf_document_creation_fee` | [Get Governance Framework Params](#idx-gf-qry-5-get-governance-framework-params) |

These are all the parameters of the VPR modules of the node; poa has none. The Corporation, Ecosystem, Delegation and Digests groups have no method of their own: they are read from the genesis and the events the last column names, as the [Event Map](#event-map) applies them. Their fees are decimal strings in minor units of `main_fiat_currency`, and `vs_account_fee_period` is `"<seconds>s"`.

#### [IDX-INDEXER-QRY-9] Get Transaction

`GET /v5/indexer/tx/{tx_hash}`

Return the outcome of a transaction by its hash at the response block: executed, failed, or in no indexed block at or before it, with the items it produced. A client confirms through it a transaction it broadcast, without reading a node. *Indexer-specific.*

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `tx_hash` (path) | string | yes | The transaction hash, hex, any case ([Bytes and digests](#bytes-and-digests)) |

Response:

| Field | Type | Description |
| --- | --- | --- |
| `tx_hash` | string | Hex, upper case |
| `status` | enum | `EXECUTED`: a block at or before the response block contains the transaction, with result code 0. `FAILED`: with a code other than 0. `UNKNOWN`: no indexed block at or before the response block contains it. A group proposal that the transaction executes can fail while the transaction executes: `proposal_executions` reports it |
| `height` | string \| null | The block that contains it; `null` for `UNKNOWN` |
| `time` | timestamp \| null | Its block time; `null` for `UNKNOWN` |
| `code` | number \| null | The result code of the transaction, from the block results ([IDX-OPS-1]); `null` for `UNKNOWN` |
| `codespace` | string \| null | Its codespace, as the block results carry it; `null` for `UNKNOWN` |
| `log` | string \| null | Its log, as the block results carry it; `null` for `UNKNOWN` |
| `activity` | `ActivityItem[]` | The [ActivityItem](#activityitem)s whose `tx_hash` is this hash, in `id` order, as [List Changes](#idx-indexer-qry-5-list-changes) returns them. For `FAILED`, only the items of the x/feegrant events of its fee deduction, which a failed transaction keeps ([List Fee Payments](#idx-de-qry-7-list-fee-payments)), else `[]`. `[]` for `UNKNOWN` |
| `proposal_executions` | object[] | One item per `cosmos.group.v1.EventExec` of the transaction, in event order: `proposal_id` (string) and `executor_result`, its `result` attribute (`PROPOSAL_EXECUTOR_RESULT_SUCCESS`, `PROPOSAL_EXECUTOR_RESULT_FAILURE` or `PROPOSAL_EXECUTOR_RESULT_NOT_RUN`), as [List Proposals](#idx-gr-qry-3-list-proposals) names `executor_result`. `[]` when it executes no proposal, for `FAILED` and for `UNKNOWN` |
| `block_height` | string | The response block: without `At-Block-Height`, the last processed block |

`UNKNOWN` is answered with HTTP 200, not 404. It covers a transaction that is not yet in a block, not yet processed, never included, or in a block before the first indexed one (`history_complete` `false`, [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status)). A client asks again once `block_height` of a later answer has passed the block it expects. A transaction executes only in a block at or below its `timeout_height`. So when `history_complete` is `true` ([Get Indexer Status](#idx-indexer-qry-2-get-indexer-status)), a transaction with a non-zero `timeout_height` that is `UNKNOWN` at a `block_height` at or above that height never succeeds: a later answer is `UNKNOWN`, or `FAILED`, without effect, if a block included it after that height. When `history_complete` is `true`, the same holds for a `timeout_timestamp` that is set, once an answer without `At-Block-Height` has a `block_height` at or above the `last_processed_height` of a Get Indexer Status, read before the request, whose `last_processed_time` is after it.

The indexer MUST record every transaction of every block it processes, whatever its messages and its result code: its hash (SHA-256 of the transaction bytes in the block), its code, codespace and log. It keeps them for every block it serves. A hash found in more than one block at or before the response block resolves to its occurrence with result code 0 when there is one, else to its last occurrence that is not an account sequence mismatch (codespace `sdk`, code 32), else to its last occurrence. Identical bytes included again after their sequence was used fail with that mismatch, which would hide the failure of the earlier inclusion.

**Errors:** 400 when `tx_hash` is not 64 hexadecimal characters.

**Example.** The rotation of Zenith's entry is in block 10001 ([Get Verifiable Service History](#idx-vs-qry-3-get-verifiable-service-history)). `GET /v5/indexer/tx/d3a15120c94cbda2f04d8702ddd7a186c65eff75b5b5c444a900a1ec85f9587c` with `At-Block-Height: 10000`:

```json
{
  "tx_hash": "D3A15120C94CBDA2F04D8702DDD7A186C65EFF75B5B5C444A900A1EC85F9587C",
  "status": "UNKNOWN",
  "height": null,
  "time": null,
  "code": null,
  "codespace": null,
  "log": null,
  "activity": [],
  "proposal_executions": [],
  "block_height": "10000"
}
```

#### Genesis and restarts

The VPR modules emit no event at genesis. The indexer MUST seed every entity from the genesis `app_state` before it processes the first block, for a first genesis and an exported genesis alike, and MUST NOT wait for creation events that never come.

**Source.** The genesis document of the chain: `initial_height`, `genesis_time`, `chain_id` and `app_state`, read from the node (CometBFT RPC `genesis_chunked`) or from the file the network published. `vpr_id`, the identifier of the VPR from which every schema reference `vpr:verana:<vpr id>:cs:<id>` is built, is read from the `app_state` ([[GLO]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#glo-global-variables)): set at the first genesis, to its `chain_id` with the trailing `-<n>` removed, `<n>` being a positive integer without leading zero, or to the whole `chain_id` when it has no such ending ([GlobalVariables](https://verana-labs.github.io/verifiable-trust-vpr-spec/#globalvariables)), it never changes, and an exported genesis carries it unchanged whatever its `chain_id`. A first genesis can leave it empty (verana-labs/verana-node#169): the indexer then derives it by the same rule. Note: node deviation, `vpr_id` ([GlobalVariables](https://verana-labs.github.io/verifiable-trust-vpr-spec/#globalvariables)): the node at the pinned commit has no `vpr_id` in its genesis, its parameters or its queries, and builds the `$id` of a schema from the chain id, at creation, at genesis import and in its schema queries; verana-labs/verana-node#169, which adds `vpr_id` and builds the `$id` from it once, closes the difference.

**Kind.** A genesis whose td `app_state` carries `network_gas_price_native` is an exported genesis; the node refuses such a genesis at an `initial_height` of 1. Any other genesis is a first genesis. Note: VPR open point, verifiable-trust-vpr-spec#203 item 2.

**What is seeded.** Every entry of every VPR module (co, vs, ec, gf, cs, ac, td, de, di, xr, ds), their params, the td epoch state (`tu_peg_value`, `epoch_origin`, `last_closed_epoch`, `pending_tu_decay_rate`, `network_gas_price_native`), the x/group groups, members, policies, proposals (with their `messages`) and votes of the corporations and of the council, the genesis validators, and the x/feegrant allowances behind fee grants and sponsorships. ds params have no chain query: genesis is their first source. The identifier history and the ecosystem history are opened as [Identifier History and Matching](#identifier-history-and-matching) states. Entries that are already due at the genesis time (a `VALIDATED` accreditation past `effective_until`, a digest past `expires`, both carried by an export) are seeded as ended, per [Deleted and Expired Entries](#deleted-and-expired-entries) rule 1, with `deleted_height` = `initial_height`; their sweep event, when it comes, sets `swept_height`. Seeded accreditations enter the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics) at `initial_height`. On a first genesis `network_gas_price_native` is absent: the indexer computes it as the node does at InitChain, `td.params.network_gas_price × rate / 10^rate_scale` of the genesis exchange rate (`FIAT` `td.params.main_fiat_currency` → `COIN` `uvna`), rounded down to 18 fractional digits. An absent `epoch_origin` is `genesis_time` truncated to whole seconds. An absent `last_closed_epoch` means no epoch has closed. Note: VPR open point, verifiable-trust-vpr-spec#203 items 1 and 10.

**Items.** Each seeded entity gets one [ActivityItem](#activityitem) with `origin` `GENESIS`, `height` = `initial_height`, `time` = `genesis_time`, `event` null, `attributes` `{}`, and `changes` = the full seeded state. They are listed before the events of block `initial_height` ([List Changes](#idx-indexer-qry-5-list-changes)) and delivered with that block ([Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events)). In the [Resolver Change Stream](#resolver-change-stream), these items and the ends of step 3 of a restart are sources, at block `initial_height`, of every channel whose content they change where an event of the same entity would be one, named in `triggers` with the kind `GENESIS`.

**Restart from an exported genesis.** An export carries current state only. It holds no former identifier and no transition window, no deleted entry, no exchange record, and no past epoch, mint or payout. When the network restarts from an export of a chain the indexer has followed, the indexer MUST keep its own history across the restart:

1. It continues only when `initial_height` is above its last processed block, `genesis_time` is not before that block's time, and the genesis carries the `vpr_id` of the indexed VPR, and it MUST first finish the earlier chain up to that chain's last block. An indexer that does not meet these conditions, or cannot finish the earlier chain, MUST start a separate index rather than merge: one built from the first genesis of the earlier chain, or one seeded from the export without the earlier history; the second reports `history_complete` `false` from its start.
2. It keeps every `vid_history` and `ecosystem_vs_history` row, with open transition windows running on to their `transition_until`, every deleted entry with its [DeletedMarker](#deletedmarker), every exchange record, epoch, mint, payout and sponsor failure, every `ActivityItem`, every stored artifact, VTJSC record and version of the [WL-ECS] list ([IDX-OPS-2]) and every own evaluation ([IDX-VT-EVAL-12]). Ids are carried by the export and continue; `ActivityItem.id` keeps increasing. The material in force at block `initial_height` − 1 stays in force; the restart fetches only the material of an identifier that step 3 or step 4 opens, and of the Ecosystem DID of an ecosystem that step 3 creates or step 4 moves.
3. It compares each exported entity with its own state after block `initial_height` − 1, by key. An equal entity produces no item. A new or different one produces a `GENESIS` item with the full exported state. A live entity absent from the export is ended at `initial_height` with `deleted_at` = `genesis_time` and `end_reason` `GENESIS_REMOVED` ([Deleted and Expired Entries](#deleted-and-expired-entries)). Such an end counts as any other: an accreditation leaves the counter log of [Active Accreditation Count Semantics](#active-accreditation-count-semantics) and a participation leaves the participation counts at `initial_height`.
4. A verifiable service entry whose exported `vid` differs from its open `vid_history` row closes that row (`replaced_at` = `genesis_time`, `transition_until` `null`: no transition window) and opens a row for the exported `vid`. The same applies to an ecosystem whose exported `vs_id` differs.
5. It records the new segment ([Get Indexer Status](#idx-indexer-qry-2-get-indexer-status)). `At-Block-Height` of a block before `initial_height` is served from the history of the earlier chain; [Chain-Proxied Fields](#chain-proxied-fields) of those blocks are read from a node of that chain, else `null`.

An indexer that starts from an exported genesis without the earlier history seeds it as a first genesis would, and reports `history_complete` `false`. It then knows no identifier replaced before the export, no transition window opened before it, no deleted entry and no exchange record of the earlier chain, so a former identifier still within its window does not resolve.

#### Operation

[IDX-OPS-1] **Node for a sync from genesis.** To index a chain from its genesis, the indexer reads, for every block from `initial_height`, the block (its header time and its transactions, from which it decodes the messages) and the block results (the transaction events and the `finalize_block_events`). The node it reads MUST hold every block and its results from `initial_height`: CometBFT keeps them only with `min-retain-blocks = 0` in `app.toml` and `discard_abci_responses = false` in the `[storage]` section of `config.toml`, and a node started from a state-sync snapshot holds no earlier block. Queries of current state cannot replace them: an entry the chain deleted (an expired accreditation or digest, a pruned x/group proposal) and the attributes of past events exist only in the blocks. [Chain-Proxied Fields](#chain-proxied-fields) of past blocks need the state of those blocks as well (`pruning = "nothing"`, an archive node).

[IDX-OPS-2] **Off-chain material on a re-index.** Fetched material is in force from the block of its fetch ([Re-evaluation](#re-evaluation)). A later fetch returns the material as published at that later time, not as it was, so the material of a past block cannot be fetched again. The indexer MUST store every artifact that an own evaluation or a VTJSC record used (the bytes as received, the URL and the block of the fetch), every version of each VTJSC record, and every version of the [WL-ECS] list with its first block ([IDX-VT-EVAL-1]), for as long as it serves resolver results for that block, and a re-index MUST use them at their blocks. A first sync is a re-index without stored artifacts. A trigger replayed without its stored artifact fetches nothing: the DID's material counts as not fetched until the replay reaches the latest block of the node, where the indexer fetches the material of every DID that has none, as it does when it starts ([Re-evaluation](#re-evaluation)). `material_from_height` of [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) is the first block from which every own evaluation used material fetched at its trigger. A change of the DID Document of an issuer, or of the DID that signs a VTJSC, is not by itself a trigger for any other DID ([Re-evaluation](#re-evaluation)). The proof of a credential is verified at the holder's re-evaluation, and the proof of a VTJSC at the fetch of the VTJSC ([IDX-VT-EVAL-11]), against the DID Document of its signer in force then ([TR-2], [TR-3]); the indexer stores the verification method of each proof, with its `id`, `digestSri`, `expires` and `revoked` ([IDX-VT-EVAL-12]). At every response block, the indexer checks that the signer's DID Document in force at that block still lists each of them, with the same `id` and `digestSri`, and that its key has not ended ([IDX-VT-EVAL-13]): a removed key fails the credential from the block of the fetch that removed it, with no re-evaluation of the holder ([TR], "Former keys"). A proof that could not be verified stays failed until it is verified again: at the holder's next re-evaluation for a credential, at the next fetch of the VTJSC for a VTJSC; in that case two indexers can differ. In a re-index without stored artifacts, results derived at past blocks follow the evaluations of their issuers replayed so far; those blocks are the blocks before `material_from_height`.

[IDX-OPS-3] **Re-evaluations at their block.** The re-evaluations of the triggers of a block ([IDX-VT-EVAL-11]) and their fetches ([IDX-VT-FETCH-6]) belong to that block. The indexer MUST persist them before it reports the block as processed ([Get Block Height](#idx-indexer-qry-1-get-block-height), the response block, the envelopes of the subscriptions), and MUST NOT spread them over later blocks: a result served for a block is the result at that block. No other DID is re-evaluated at a block: what depends on another DID, on chain state or on a date is derived when a response is made ([IDX-VT-EVAL-13]). Long fetches therefore delay the processed height, which [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) shows as lag.

### Verifiable Trust Resolver methods

The Verifiable Trust Resolver performs [trust resolution](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) of a DID at an [evaluated time](https://verana-labs.github.io/verifiable-trust-spec/#term:evaluated-time), from the indexed VPR state and the material the DID publishes, and serves the result. It answers three questions:

1. **Is the DID a Verifiable Service?** `trusted` is `true` when the DID qualifies per [VS-REQ-1] to [VS-REQ-4](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps) ([VS-REQ-9]) at the evaluated time, and every issuer it depends on resolves as a Verifiable Service ([TR-6]).
2. **Which of its credentials pass trust resolution, and why?** `credentials` holds one result per credential: its verdict and the rule that failed, its issuer and whether that issuer resolves as a Verifiable Service, its effective issuance time and the end of its validity; the evidence on request.
3. **What does the indexer know about the DID?** Opt-in sections: the owner corporation, the entry's accreditations, the DID's current authorization as issuer of given schemas, the ecosystems it identifies, its Linked VPs, its other DID Document services, and the entry's statistics.

The other way round, [List Presented Credentials](#idx-vt-qry-4-list-presented-credentials) returns the DIDs that publish credentials of given schemas, so that a party can find a holder by the credentials it publishes ([VT-PRES-VS-1](https://verana-labs.github.io/verifiable-trust-spec/#vt-pres-vs-credential-presentation)).

The evaluated time is the time of the response block, selected with the [`At-Block-Height` header](#at-block-height-header) (latest indexed block when omitted). Resolver payloads use camelCase field names; their values follow [Encodings](#encodings). The resolver's key is the DID, with the VPR entry it is evaluated for, reported as `vsId` ([IDX-VT-EVAL-2]).

The JSON Schemas of the resolver are published with this document:

- [`schemas/v5/vt/request.schema.json`](./schemas/v5/vt/request.schema.json): the Resolve request body;
- [`schemas/v5/vt/response.schema.json`](./schemas/v5/vt/response.schema.json): the Resolve response, the List Indexed DIDs response (`$defs/ListIndexedDidsResponse`) and the List Presented Credentials response (`$defs/ListPresentedCredentialsResponse`);
- [`schemas/v5/vt/subscribe.schema.json`](./schemas/v5/vt/subscribe.schema.json): WebSocket control messages of Subscribe Changes;
- [`schemas/v5/vt/list-changes.schema.json`](./schemas/v5/vt/list-changes.schema.json): the body of List Changes in its POST form;
- [`schemas/v5/vt/list-indexed-dids.schema.json`](./schemas/v5/vt/list-indexed-dids.schema.json): the body of List Indexed DIDs in its POST form;
- [`schemas/v5/vt/changes.schema.json`](./schemas/v5/vt/changes.schema.json): the `ready`, `subscribed`, `error` and `block` messages of Subscribe Changes and the List Changes response.

#### Trust Evaluation

This section defines what the evaluation reads, how each credential is judged, when a result is recomputed, what is stored and what is derived at the response block, and how the indexer derives `expiresAtTime`. It follows the [TR](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) rules of the Verifiable Trust specification and restates them as indexer duties; where the two differ, the Verifiable Trust specification prevails.

Notation: d is the resolved DID, H the evaluated block and T its time. For a credential, t is its effective issuance time. When d's Service credential is not self-issued ([IDX-VT-EVAL-2]), X is the entry its issuer DID matches for that credential (its `issuer.vsId`), and A is the current identifier of X ([VS-REQ-4]). The holder of a credential is the DID that presents it, d or A; a `HOLDER` entry is an `Accreditation` entry of that role. The VTJSC issuer is the `issuer` of a VTJSC, also called its signer; the signer of a proof is the `issuer` of the credential or of the VTJSC that carries it (checks 2 and 4). Material (a DID Document, a Linked VP, a VTJSC record) is in force at H from the block of its fetch until a later fetch replaces or drops it ([IDX-VT-FETCH-8]), and an own evaluation from the block where it is written until the next ([IDX-VT-EVAL-12]).

##### Evaluation inputs

[IDX-VT-EVAL-1] **Inputs.** The evaluation of d at H reads:

- the indexed VPR state at H: live and deleted entries ([Deleted and Expired Entries](#deleted-and-expired-entries)), the derived [Accreditation State](#accreditation-state) flags, the [Identifier History and Matching](#identifier-history-and-matching) tables, the anchorings served by [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings), and the acceptance history served by [Check Acceptance](#idx-gf-qry-6-check-acceptance);
- the off-chain material in force at H, as stored: the own evaluation of d ([IDX-VT-EVAL-12]), the VTJSC records, the DID Documents of the signers, for their keys, and the own evaluations of the DIDs d depends on ([IDX-VT-EVAL-13]), as fetched under [IDX-VT-EVAL-11];
- the resolver's whitelists ([WL](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution)). For [WL-VPR] the indexer is its own entry: a `vpr:` reference resolves only when its prefix is `vpr:verana:<vpr id>` of the indexed VPR ([Genesis and restarts](#genesis-and-restarts)). For [WL-ECS] the indexer applies a list set in its configuration, each entry an id of an `Ecosystem` entry of the VPR it serves with the time at which the operator listed it (`listed` in the example of [WL-ECS]), and reports it in [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) (`ecs_whitelist`) and in the `evidence` of Resolve. Each version of the list is in force from the first block the indexer processes with it; a version is a list whose entries differ from those of the version in force, and a restart with the same entries starts none; the indexer keeps the versions with their first blocks, check 5 at H reads the version in force at H, and a re-index applies each version at its blocks. An entry is void at H when no `Ecosystem` entry has its id at H, or when the `created` time of that `Ecosystem` entry is later than the listing time of the entry: ids are assigned in sequence at creation, so an ecosystem created after the operator listed its id is not one the operator chose ([WL-ECS]). It stays void until a version lists the ecosystem again, with a new time. The listing time is read as [IDX-VT-EVAL-3] reads `validFrom`, a value that lacks only the time offset being read as UTC ([TR-2]), and compared at full precision; an entry with no listing time, or with any other value, is void. The test reads only the list and the chain, so every indexer and a re-index agree on it at each block. An entry with a listing time in the future is void while no `Ecosystem` entry has its id, and stops being void at the block that creates that ecosystem, when its `created` time is not later than the listing time: a change at a VPR event, not with the passing of a time. That creation changes no result held before its block, since no schema of that ecosystem existed. The ids in force at H are the ids of the entries of the version in force at H that are not void at H. An id names the same ecosystem for good: the VPR never assigns it again, and an exported genesis carries every entry with its id and its `created` time unchanged ([Identifier conventions](https://verana-labs.github.io/verifiable-trust-vpr-spec/#identifier-conventions), [Initial Data Requirements](https://verana-labs.github.io/verifiable-trust-vpr-spec/#initial-data-requirements); [Genesis and restarts](#genesis-and-restarts), step 2). A new version gives no envelope; [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) shows it (`ecs_whitelist_from_height`), and so does each block message of the change stream (`ecsWhitelistFromHeight`), from which a follower applies it ([Resolver Change Stream](#resolver-change-stream)).

Note: this settles whose [WL-ECS](https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution) an indexer applies under [TR-7](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution): its configured list of ecosystem ids, published by [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status).

Resolve at H combines the own evaluations in force at H ([IDX-VT-EVAL-12]) with what [IDX-VT-EVAL-13] derives at H.

##### Identifier matching

[IDX-VT-EVAL-2] **Matching.** Every DID the evaluation meets (d, the issuer and the subject of each credential, the VTJSC issuer, the Ecosystem DID, A under [VS-REQ-4]) is matched to entries by the [DID lookup](#did-lookup) at T and the [per-credential rules](#matching-per-credential) of [TR-10](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), with the credential's t where it has one. These matches are derived at H from the identifier history ([IDX-VT-EVAL-13]). The [channel rule](#channel-rule) does not apply to trust resolution.

An evaluation is of a pair (d, entry). Resolve evaluates d for the entry of its `CURRENT` match when one exists, else of its `FORMER` match with the earliest `replaced_at` (on a tie, the one replaced first in event order), else the last entry that held d, unless the request's `vsId` names another entry that holds or held d. An entry holds or held d when a `vid_history` row of d and that entry was opened at or before H. The last entry that held d is the entry of the row of d whose window ended last, a row closed with no window included, the end of a window being as [Identifier history](#identifier-history) defines it; on a tie, the entry of the row replaced last in event order. Resolve and the [Resolver Change Stream](#resolver-change-stream) use these definitions. The response reports the `vsId` and `corporationId` of that entry, `match` only when the match is not `CURRENT` (`FORMER` with `transitionUntil`, or `null` as below), and every match of d in `evidence.identifiers`. Check 1 of [Credential evaluation](#credential-evaluation) tests the subject of each credential d presents against the evaluated entry, under [Matching per credential](#matching-per-credential) with the credential's t. When d does not match the evaluated entry at T, since every row of d and that entry is closed, with its window ended or with none, `match` is `null`, `vsId` and `corporationId` name that entry, and `evidence.identifiers` holds the matches of d to other entries, empty when d matches none; its credentials fail check 1, so, when its DID Document is in force, `failure` is `SERVICE_CREDENTIAL_MISSING` and `trusted` is `false`.

A credential is self-issued when its issuer DID and its subject DID match the same entry; the two strings may differ across a rotation.

The issuer DID and the subject DID of a credential are matched under the anchored rule with the t of its kept anchoring ([IDX-VT-EVAL-4]): `issuer.vsId` is then the payer entry of that anchoring. With no kept anchoring, they are matched by the [DID lookup](#did-lookup) at T: the subject matches an entry when one of its rows does, and `issuer.vsId` is chosen as d's entry is, the entry of the issuer DID's `CURRENT` match, else of its `FORMER` match with the earliest `replaced_at` (on a tie, the one replaced first in event order). These matches also decide whether the credential is self-issued.

##### Credential evaluation

[IDX-VT-EVAL-3] **Credentials evaluated.** The evaluation reads every `LinkedVerifiablePresentation` service entry of d's DID Document whose fragment starts with `#vpr-schemas-` and ends with `-vtc-vp` ([VT-CRED-W3C-LINKED-VP](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-w3c-linked-vp-w3c-vtc-linked-vp)); a `LinkedVerifiablePresentation` entry with another fragment is not read, and `services` returns it. Under [VS-REQ-4], when step 3 of [IDX-VT-EVAL-9] reaches A (X's corporation is that of d's evaluated entry), `credentials` also holds each `ORGANIZATION` or `PERSONA` credential counted for A, read from A's evaluation, however many there are; under `CORPORATION_MISMATCH` it holds none of A's. A presentation not signed by the controller of its DID Document, with a proof whose `proofPurpose` is `assertionMethod` and a verification method that this DID Document lists under `assertionMethod` ([IDX-VT-EVAL-12]), is disregarded with the credentials it carries, which get no result and are not counted unless a signed presentation also carries them ([VT-CRED-W3C-LINKED-VP]); it is reported in `presentations` with `signatureValid` = `false`. A signed presentation is no longer signed from the end of the key of one of its proofs: at T at or after that end it is disregarded in the same way ([VT-SIG-11], [IDX-VT-EVAL-13]). A credential whose dates are valid (below) and whose `validFrom` is later than the time of the fetch that read it, the block time of the fetch in force of a signed Linked VP that carries it (the latest, when several do, whatever the end of their keys), is disregarded in the same way: it gets no result and is not counted, its id stays in the `credentialIds` of its presentations, and each signed presentation that carries it lists it in `notYetValid` with its `digestSri` and `validFrom`. It is taken into account from the first fetch at or after its `validFrom` that reads a signed Linked VP carrying it, such as the one a TriggerResolver for its entry causes ([TR-2], [VT-CRED-W3C-LINKED-VP], [VS-REQ-7]). `validFrom` and `validUntil` are valid when absent, when a `dateTimeStamp` of [XML Schema 1.1](https://www.w3.org/TR/xmlschema11-2/#dateTimeStamp) ([VT-CRED-W3C](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-w3c-w3c-verifiable-trust-credential-vtc)), or when a value is such a date-time with only its time offset missing, which is then read as UTC ([TR-2]). A credential with a date that is not valid is not disregarded: it gets a result, fails check 6 with `CREDENTIAL_DATE_INVALID`, and is counted ([TR-2], [VS-REQ-2]); it is not listed in `notYetValid`, and that date is `null` in `evidence` and enters no `expiresAtTime`. Valid dates are compared as instants at full precision, and returned in UTC with the `Z` designator and 0, 3, 6 or 9 fractional digits ([Datetime](#datetime)): the fewest that hold the sub-second part, which is cut after the 9th digit. A valid date before the year 0001 or after the year 9999 in UTC is returned, and enters `expiresAtTime`, as `0001-01-01T00:00:00Z` or `9999-12-31T23:59:59.999999999Z`. Each distinct credential gets one result in `credentials`, however many Linked VPs carry it: its identity is its JCS canonical form ([IDX-VT-EVAL-12]), which `digestSri` carries, and its Linked VPs are listed in `evidence.linkedVps`. `presentedBy` is set only on these credentials of A.

*Non-normative.* The time of a block can precede the moment its transactions were sent, so a VS that publishes a credential submits TriggerResolver only once the time of the latest committed block is at or after the credential's `validFrom`. A credential listed in `notYetValid` was read too early: TriggerResolver submitted again, once the time of the latest committed block is at or after its `validFrom`, brings it in.

Before the checks, each credential is classified, whatever check it fails first: by check 1, and by the schema its VTJSC record names for it at H ([IDX-VT-EVAL-12]) when the record's `digestSRI` matches that schema's `json_schema`, with that schema's `presentation_mode` and `ecsKind` ([ECS-EC]). The classification feeds the count of [IDX-VT-EVAL-9] only. The failure reported is that of the first failing check.

Each credential is judged at T. Checks 1 to 10 judge the credential; check 11 depends on its issuer. The checks run in the order below; the first that fails sets `trusted` = `false` (`null` for `ANCHORING_UNKNOWN`) and `failure` = `{ rule, code }`; the later checks set no `failure`. `ownFailure` gives what the credential fails on its own, whatever other part fails before it ([IDX-VT-EVAL-14]). The other fields of the result, `evidence` included, are derived whatever check fails first; a field whose input a failed check does not give (no schema, no kept anchoring, no matched entry) is `null`, or empty for `exclusions`. A credential passes checks 1 to 10 at T only while its `expiresAtTime` is `null` or after T ([IDX-VT-EVAL-10]).

| # | Check | Rule | `failure.code` |
| --- | --- | --- | --- |
| 1 | The subject (`credentialSubject.id`) matches the entry of the DID that presents it: d's evaluated entry, when d itself matches it at T ([IDX-VT-EVAL-2]), or under [VS-REQ-4] the entry X | [VT-CRED-W3C-LINKED-VP](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-w3c-linked-vp-w3c-vtc-linked-vp) | `SUBJECT_MISMATCH` |
| 2 | The issuer DID is of a DID method that [VT-SIG-1] lists; and each proof has `proofPurpose` `assertionMethod` and verifies against the issuer's DID Document ([IDX-VT-EVAL-12]): its verification method, stored at the holder's re-evaluation, is still listed at H (same `id` and `digestSri`) in the issuer DID's DID Document in force, and its key has not ended at T ([VT-SIG-11]); a former issuer DID's DID Document is read for its keys only | [TR-2], [TR-10], [VT-SIG-1] | `SIGNATURE_INVALID`, `DID_DOCUMENT_NOT_FETCHED`, `DID_METHOD_NOT_ALLOWED`, `IDENTIFIER_NOT_MATCHED` |
| 3 | The VTJSC record of `credentialSchema.id` ([IDX-VT-EVAL-11]) resolves, its `vpr:` reference names a `CredentialSchema` of this VPR, read at the end of the block of the fetch of the record in force at H, and the one it named when the material of the DID that presents the credential was last fetched ([IDX-VT-EVAL-12]), and its `credentialSubject.digestSRI` equals the SRI digest of the stored `json_schema` ([Get JSON Schema](#idx-cs-qry-3-get-json-schema)); that schema's `presentation_mode` is `PRESENTATION_MODE_PUBLIC`; and the credential validates against that `json_schema` | [TR-3], [VT-CRED-W3C-LINKED-VP] | `SCHEMA_NOT_RESOLVED`, `SCHEMA_NOT_PUBLIC`, `CREDENTIAL_NOT_CONFORMANT` |
| 4 | The `issuer` of the VTJSC matches the ecosystem of that schema at T per [Matching per credential](#matching-per-credential): the current or a `FORMER` identifier (window open) of `Ecosystem.vs_id`, or, within the window of an ecosystem move, the `vid` of the former entry at the block of the move; that `issuer` is of a DID method that [VT-SIG-1] lists; and each of its proofs has `proofPurpose` `assertionMethod` and verifies against the DID Document of that `issuer` ([IDX-VT-EVAL-12]): its verification method, stored in the VTJSC record, is still listed at H (same `id` and `digestSri`) in that DID Document in force, and its key has not ended at T ([VT-SIG-11]) | [TR-3], [TR-10], [VT-SIG-1] | `VTJSC_ISSUER_MISMATCH`, `VTJSC_SIGNATURE_INVALID`, `DID_DOCUMENT_NOT_FETCHED`, `DID_METHOD_NOT_ALLOWED` |
| 5 | When the schema is essential (its `json_schema` matches a digest of [ECS-EC](https://verana-labs.github.io/verifiable-trust-spec/#ecs-ec-essential-credential-schemas-ecosystem); `ecsKind` names it), the schema's `ecosystem_id` is an id in force at H of the configured [WL-ECS] list ([IDX-VT-EVAL-1]). No identifier is matched, so neither a rotation nor a move of the ecosystem affects this check. `ecsKind` comes from [ECS-EC], not from that list: a credential of an unlisted ECS ecosystem keeps its `ecsKind`, is counted, and fails here | [TR-7] | `ECOSYSTEM_NOT_WHITELISTED` |
| 6 | `validFrom` and `validUntil` are valid ([IDX-VT-EVAL-3]), and `validUntil` is null or after T. A credential whose `validFrom` is later than the time of the fetch that read it is disregarded ([IDX-VT-EVAL-3]), so no credential checked has a `validFrom` after T | [TR-2] | `CREDENTIAL_DATE_INVALID`, `CREDENTIAL_EXPIRED` |
| 7 | Anchoring and digest state, anchored schemas ([IDX-VT-EVAL-4]) | [TR-4] | `NOT_ANCHORED`, `ANCHORING_UNKNOWN`, `DIGEST_REVOKED`, `DIGEST_EXPIRED` |
| 8 | Issuer authorization ([IDX-VT-EVAL-4]) | [TR-5] | `ISSUER_NOT_AUTHORIZED` |
| 9 | Holder relationship ([IDX-VT-EVAL-6]) | [TR-9] | `HOLDER_NOT_RECOGNIZED` |
| 10 | No exclusion, read at H ([IDX-VT-EVAL-8]) | [TR-12], [TR-9] | `EXCLUDED` |
| 11 | The issuer resolves as a Verifiable Service at T (`issuer.resolvesAsVs`, [IDX-VT-EVAL-13]); not tested on a self-issued Service credential, or a self-issued Organization or Persona credential, of the DID that presents it | [TR-6] | `ISSUER_NOT_VS` |

The rules are those of the Verifiable Trust specification: [TR](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), [VT-CRED-W3C-LINKED-VP] and [VT-SIG-1] for the checks, [VS-REQ-1] to [VS-REQ-4] for d ([IDX-VT-EVAL-9]). A credential in another container than a W3C VTC is not checked: its result has `trusted` `false` and `failure` `{ rule: VT-CRED-W3C-LINKED-VP, code: SCHEMA_NOT_PUBLIC }`, since the VPR requires `CREDENTIAL_FORMAT_W3C_JSONLD` for a `PRESENTATION_MODE_PUBLIC` schema ([VT-DECL-MODE-1]). A credential with `ANCHORING_UNKNOWN` has `trusted` `null` and is not trusted; it is the only result with `trusted` `null`. A credential whose issuer DID matches no entry at T fails at check 2 with `IDENTIFIER_NOT_MATCHED`, whether or not material of that DID was fetched ([Fetching](#re-evaluation)). A signer whose DID is of a DID method that [VT-SIG-1] does not list is not resolved ([IDX-VT-FETCH-1]): its proof fails with `DID_METHOD_NOT_ALLOWED`, in place of `DID_DOCUMENT_NOT_FETCHED`, at check 2 for an issuer DID that matches an entry and at check 4 for a VTJSC issuer that matches the ecosystem. A proof that does not verify for a cause of [IDX-VT-EVAL-12] (another type or cryptosuite than [VT-SIG-2] lists, a `previousProof`, a verification method that is not the `Multikey` of [VT-SIG-3], a `Multikey` with a date that is not valid) fails with `SIGNATURE_INVALID` at check 2 and `VTJSC_SIGNATURE_INVALID` at check 4, and leaves a Linked VP not signed ([IDX-VT-EVAL-3]): it has no code of its own. A proof that verified fails at H with `SIGNATURE_INVALID` at check 2 and `VTJSC_SIGNATURE_INVALID` at check 4 when the signer's DID Document in force at H no longer lists one of its stored verification methods (same `id` and `digestSri`, [IDX-VT-EVAL-12]), or when T is at or after the `expires` or the `revoked` of one of them ([VT-SIG-11]), and with `DID_DOCUMENT_NOT_FETCHED` when the signer has no DID Document in force at H. A proof that failed when it was verified is not tested at H and keeps the code of that failure until it is verified again, whatever the signer's DID Document at H ([IDX-VT-EVAL-13]): `DID_METHOD_NOT_ALLOWED` when its signer is of a DID method that [VT-SIG-1] does not list, `DID_DOCUMENT_NOT_FETCHED` when its signer had no DID Document in force then, else `SIGNATURE_INVALID` or `VTJSC_SIGNATURE_INVALID`. Check 3 tests its conditions in this order, and fails with the code of the first that fails:

1. `SCHEMA_NOT_RESOLVED` when the VTJSC record does not resolve, names no `CredentialSchema` of this VPR, names another schema than the one it named when the material of the DID that presents the credential was last fetched ([IDX-VT-EVAL-12]), or has a `digestSRI` other than that of the schema's `json_schema`. Whether the `vpr:` reference of a record names a `CredentialSchema` is read in the state at the end of the block of the fetch of the copy in force at H, a schema created in that block included ([IDX-VT-EVAL-12]): a record whose schema did not exist then names none, whatever is created afterwards, until a later fetch of the VTJSC, such as the one a TriggerResolver causes ([TR-3], [VS-REQ-7], [IDX-VT-FETCH-8]). The creation of a schema changes nothing by itself, other than the own schema of [IDX-VT-EVAL-14].
2. `SCHEMA_NOT_PUBLIC` when that schema's `presentation_mode` is not `PRESENTATION_MODE_PUBLIC`, since [VT-DECL-MODE-2](https://verana-labs.github.io/verifiable-trust-spec/#vt-decl-mode-presentation-mode-of-service-credentials) forbids publishing a credential of such a schema and one that is published is disregarded ([VT-CRED-W3C-LINKED-VP]).
3. `CREDENTIAL_NOT_CONFORMANT` when the credential does not validate against that `json_schema` ([TR-3]), as below.

The credential stored with its own evaluation ([IDX-VT-EVAL-12]) is validated as JSON Schema 2020-12 with the limits of [TR-3]: nothing is fetched, `format` is not checked, and a regular expression stays within the limit of [TR-3]. A number, of the schema or of the credential, is read as an IEEE 754 double-precision value, as JCS reads it for the digest (RFC 8785): the validator does not compute with exact decimals. A `json_schema` validates no credential, so the check fails with `CREDENTIAL_NOT_CONFORMANT`, in the cases of [TR-3]:

- its `$schema` is absent or is not exactly `https://json-schema.org/draft/2020-12/schema`;
- it references a resource outside itself: a `$ref`, `$dynamicRef` or `$recursiveRef` that does not start with `#` ([IDX-VT-FETCH-1]);
- it holds a reference that points to nothing: one that starts with `#` and names neither the root (`#`), nor a subschema by a JSON Pointer, nor an `$anchor` or a `$dynamicAnchor` that the root or a subschema holds, such as `#/nope`, `#/x-ext`, or `#a` when the only `$anchor` `a` is under `x-defs` or inside a `const` value;
- it holds a `multipleOf` that is not an integer;
- it holds a `$schema` or an `$id` below its root;
- it gives one anchor name to two of its subschemas, by `$anchor` or by `$dynamicAnchor`;
- its root or one of its subschemas has a member named `definitions`, `dependencies`, `$recursiveAnchor` or `$recursiveRef`;
- it holds a loop of references: a subschema that can reach itself through `$ref`, `$dynamicRef` and the keywords that apply a subschema at the same instance location (`allOf`, `anyOf`, `oneOf`, `not`, `if`, `then`, `else`, `dependentSchemas`), a `$dynamicRef` reaching its own target and every `$dynamicAnchor` of its name, whatever the instance ([JSON Schema 2020-12](https://json-schema.org/draft/2020-12/json-schema-core#section-9.4.1) leaves such a loop undefined); a recursion through a keyword that applies a subschema to a property, an item or a property name, and two paths to one subschema, are not such a loop, and a loop is searched among the subschemas only;
- a `pattern` or a key of `patternProperties` is outside the limit of [TR-3].

Each case is read on the JSON document, not on what a validator takes for a keyword: a member named `$schema`, `$id`, `$anchor`, `$dynamicAnchor`, `$ref`, `$dynamicRef`, `$recursiveRef` or `pattern` whose value is a string, a member named `multipleOf` whose value is a number, and the member names of an object that a member named `patternProperties` holds, count at any depth and under any member name, whether JSON Schema 2020-12 defines that member or not, inside the values of `const`, `enum`, `default` and `examples` too, and whether or not the validation of a credential reaches them ([TR-3]). A reference is outside the schema when it does not start with `#`. The subschemas are those that JSON Schema 2020-12 defines: a data value, or a member that 2020-12 does not define, holds none. So a reference leads only to the root or a subschema, and an anchor inside a data value or under such a member is no target of a reference, while it still counts for one anchor name given twice ([TR-3]). A property of a credential that bears one of these names has a schema as its value, not a string, and is not concerned. For the case of the four members `definitions`, `dependencies`, `$recursiveAnchor` and `$recursiveRef`, a member counts when it is a member of the root or of a subschema, whatever its value, and not at any depth: a credential may have a property that bears one of these names. A `$recursiveRef` whose value is a string is also read as a reference, at any depth, as above ([TR-3]). A reference that starts with `#` is resolved against the root's `$id`, the one the chain set (`vpr:verana:<vpr id>:cs:<id>`).

A `pattern` or a key of `patternProperties` is within the limit of [TR-3] when it holds only the constructs that [TR-3] lists, with the meaning ECMA-262 gives them under the `u` flag alone, and the counts of its counted repetitions that enclose one another, multiplied, do not exceed 1,000, a single one included (the count of `{n}` and of `{n,}` is `n`, that of `{n,m}` is `m`; `*`, `+` and `?` are not counted). It is not anchored unless it anchors itself. The spaces of `\s` and `\S` are those of ECMA-262 with the `Space_Separator` category of Unicode 16.0.0. A backreference, a lookaround, a Unicode property (`\p{…}`), a named group, an inline modifier and a word boundary are outside the limit, and so are `[\w-.]`, `a{,5}` and `\-` outside a class. The indexer MUST match a pattern within the limit without backtracking, in time linear in the length of the value, `^(a+)+$` included, and MUST NOT set a time limit of its own ([TR-3]).

A credential that fails with `CREDENTIAL_NOT_CONFORMANT` is still classified and counted ([IDX-VT-EVAL-9]), and it gives no [Resolved Names](#resolved-names). A credential that passes check 3 is therefore of an anchored schema: the VPR requires `CREDENTIAL_FORMAT_W3C_JSONLD` for a `PRESENTATION_MODE_PUBLIC` schema ([VT-DECL-MODE-1]), and `CREDENTIAL_ANCHORING_DIGEST` or `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` for a `CREDENTIAL_FORMAT_W3C_JSONLD` schema ([VT-DECL-ANCHOR-3](https://verana-labs.github.io/verifiable-trust-spec/#vt-decl-anchor-credential-anchoring)).

`failure.rule` names one rule. The table gives it for each `code` of a credential result, by its check, and for each `code` of the `failure` of d ([IDX-VT-EVAL-9]), by its step. A code that two checks or two steps report, or whose rule depends on what its check finds, has one row for each.

| `code` | `rule` | Check |
| --- | --- | --- |
| `SUBJECT_MISMATCH` | `VT-CRED-W3C-LINKED-VP` | 1 |
| `SIGNATURE_INVALID` | `TR-2` | 2 |
| `DID_DOCUMENT_NOT_FETCHED` | `TR-2` | 2 |
| `IDENTIFIER_NOT_MATCHED` | `TR-10` | 2 |
| `DID_METHOD_NOT_ALLOWED` | `VT-SIG-1` | 2 |
| `SCHEMA_NOT_RESOLVED` | `TR-3` | 3 |
| `SCHEMA_NOT_PUBLIC` | `VT-CRED-W3C-LINKED-VP` | 3, and a credential in another container than a W3C VTC |
| `CREDENTIAL_NOT_CONFORMANT` | `TR-3` | 3 |
| `VTJSC_ISSUER_MISMATCH` | `TR-3` | 4 |
| `VTJSC_SIGNATURE_INVALID` | `TR-3` | 4 |
| `DID_DOCUMENT_NOT_FETCHED` | `TR-3` | 4 |
| `DID_METHOD_NOT_ALLOWED` | `VT-SIG-1` | 4 |
| `ECOSYSTEM_NOT_WHITELISTED` | `TR-7` | 5 |
| `CREDENTIAL_DATE_INVALID` | `TR-2` | 6 |
| `CREDENTIAL_EXPIRED` | `TR-2` | 6 |
| `NOT_ANCHORED` | `TR-4` | 7 |
| `ANCHORING_UNKNOWN` | `TR-4` | 7 |
| `DIGEST_REVOKED` | `TR-4` | 7 |
| `DIGEST_EXPIRED` | `TR-4` | 7 |
| `ISSUER_NOT_AUTHORIZED` | `TR-5` | 8 |
| `HOLDER_NOT_RECOGNIZED` | `TR-9` | 9 |
| `EXCLUDED` | `TR-9` | 10, when the only exclusions found are of the participation or the corporation of the `HOLDER` entry itself, which [TR-9] counts in `recognized` |
| `EXCLUDED` | `TR-12` | 10, any other exclusion found |
| `ISSUER_NOT_VS` | `TR-6` | 11 |
| `NOT_A_DID` | `VS-REQ-1` | d: the identifier is not a DID |
| `DID_METHOD_NOT_ALLOWED` | `VS-REQ-1` | d: the DID is of a DID method that [VT-SIG-1] does not list |
| `DID_DOCUMENT_NOT_FETCHED` | `VS-REQ-1` | d: no DID Document in force |
| `SERVICE_CREDENTIAL_MISSING` | `VS-REQ-2` | d: step 1 |
| `SERVICE_CREDENTIAL_NOT_UNIQUE` | `VS-REQ-2` | d: step 1 |
| `IDENTITY_CREDENTIAL_MISSING` | `VS-REQ-3` | d: step 2 |
| `IDENTITY_CREDENTIAL_NOT_UNIQUE` | `VS-REQ-3` | d: step 2 |
| `CORPORATION_MISMATCH` | `VS-REQ-4` | d: step 3 |
| `IDENTITY_CREDENTIAL_MISSING` | `VS-REQ-4` | d: step 3 |
| `IDENTITY_CREDENTIAL_NOT_UNIQUE` | `VS-REQ-4` | d: step 3 |
| `IDENTITY_CREDENTIAL_NOT_ALLOWED` | `VS-REQ-4` | d: step 3 |

In `issuerAuthorizations` ([IDX-VT-EVAL-5]), `ISSUER_NOT_AUTHORIZED` and `GF_NOT_ACCEPTED` → `TR-5`, `EXCLUDED` → `TR-12`, `ISSUER_NOT_VS` → `TR-6`.

For a resolver that stores its results, the time at which it reads the DID Document is the block time of the VPR event that makes it read the document ([VT-CRED-W3C-LINKED-VP]): here, the block time of the fetch in force of the signed Linked VP that carries the credential. The fetch of a TriggerResolver is at its block, so a TriggerResolver at or after `validFrom` brings the credential in. Two indexers, or an indexer and its re-index, can still differ: one that syncs without the stored artifacts fetches at a later block ([IDX-OPS-2]), and when the fetch of a TriggerResolver fails, the earlier copy stays in force ([IDX-VT-FETCH-8]).

[[MOD-CS-MSG-1-2-1]](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-msg-1-2-1-create-credential-schema-basic-checks) refuses at creation a `json_schema` whose root does not carry `$schema` with the value `https://json-schema.org/draft/2020-12/schema`, that is not valid against the meta-schema of that draft, in which an object other than the root has a member named `$id` or `$schema` whose value is a string, or in which a member named `$ref`, `$dynamicRef` or `$recursiveRef` has a string value that does not start with `#`, each read at any depth and under any member name. It refuses at creation and at genesis the other cases of [TR-3] as well: a `pattern` outside its limit, a `multipleOf` that is not an integer, one anchor name given twice, a reference that points to nothing, a loop of references, and a member named `definitions`, `dependencies`, `$recursiveAnchor` or `$recursiveRef`. Check 3 still tests each case, for a schema that the node accepted. Note: node deviation, [MOD-CS-MSG-1-2-1]: the node at the pinned commit accepts a `json_schema` under draft-04, draft-06, draft-07, 2019-09 or 2020-12, with `$schema` over `http` or `https` and with or without a trailing `#`, and the indexer stores it as the node does; the credentials of a schema whose `$schema` is not exactly `https://json-schema.org/draft/2020-12/schema` fail check 3. verana-labs/verana-node#169 closes the difference.

[IDX-VT-EVAL-4] **Anchored credentials** (`CREDENTIAL_ANCHORING_DIGEST`, `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, [TR-4](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) and [Determining Credential Issuance Time](https://verana-labs.github.io/verifiable-trust-spec/#w3c-vtcs-determining-credential-issuance-time)):

1. `digest` is the credential's `digestJCS`, the digest of a W3C VTC, under the `digest_algorithm` of the schema its VTJSC record names at H: one of the two digests stored with its own evaluation ([IDX-VT-EVAL-12]).
2. It reads every `credential_issuance` that carried that digest, earliest first ([List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings)). A `store_digest` anchors nothing. It keeps the anchorings whose payer `vs_id` is an entry the issuer DID matches under the anchored rule of [Matching per credential](#matching-per-credential), with t = that anchoring's block time and the evaluated time T ([TR-10]), and whose `schema_id` is the credential's schema. Anchorings under any other entry are disregarded. An anchoring kept only through a `FORMER` match: the `transition_until` of that match enters the credential's `expiresAtTime` ([IDX-VT-EVAL-10]). None left: `NOT_ANCHORED`, or, when `history_complete` of [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) is `false`, `trusted` = `null` and `failure` = `{ rule: TR-4, code: ANCHORING_UNKNOWN }` (the anchoring may predate the indexed history). An issuer DID that matches no entry has failed check 2.
3. The earliest kept anchoring is `anchoring`; the later ones under the same (`vs_id`, `schema_id`) are duplicates, counted in `anchoring.duplicates`; a later one kept under another entry the issuer DID matches is disregarded. t = `issuedAtTime` = the block time of the anchoring.
4. Issuer authorization at t ([TR-5]). When the anchoring carries `issuer_accreditation_id`, that entry was active at t: the node accepted the issuance only then ([MOD-AC-MSG-10](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance)). The resolver checks that it is an `ISSUER` entry of the anchoring `vs_id` and schema, and judges no window again: a later change of its window, including an `effective_until` set before t, does not affect the credential. When the anchoring carries `issuer_vs_id`, the schema's `issuer_onboarding_mode` MUST be `ISSUER_ONBOARDING_MODE_OPEN`; the node accepts this form only then, and only while that participation holds no active `ISSUER` entry. Else `ISSUER_NOT_AUTHORIZED`. `issuerAccreditationId` is the anchoring's `issuer_accreditation_id`, `null` for an `issuer_vs_id` anchoring.
5. The VPR checked the issuer's acceptance of the ecosystem governance framework on the issuance transaction; the resolver does not check it again. A later expiry, revocation or debt-only slash of the issuer's entry, of its participation, of its corporation or of a validator above does not affect the credential ([TR-5]). Trust is withdrawn only by checks 1 to 6, the rules of [IDX-VT-EVAL-6] and [IDX-VT-EVAL-8], the digest state, the end of a transition window ([TR-10]), and the issuer ceasing to resolve as a Verifiable Service (check 11, [TR-5], [TR-6]).
6. Under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST` the indexer reads, into `digestEntry`, the `Digest` row the kept anchoring relied on: the row live for the digest once that issuance executed (its `digest_entry_id` in [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings)), as the indexer knows it at H, live or ended. That row always has a `schema_id`: [MOD-AC-MSG-10](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance) aborts an issuance whose digest has a `Digest` entry of another `vs_id` or `schema_id`, a notarization (`schema_id` `null`) included. It never reads the newest row instead: a row created after that one ended is a different entry and never restores the credential, so a revoked digest stays revoked for every credential anchored before the revocation. No such row: `NOT_ANCHORED`. `revoked` set: `DIGEST_REVOKED`, also once the row has ended. Row ended (`deleted`, `end_reason` `EXPIRED` or `GENESIS_REMOVED`): `DIGEST_EXPIRED`, whatever the credential's `validUntil` says.

Steps 1 to 3 and 6 are check 7 of [Credential evaluation](#credential-evaluation), and step 4 is check 8: a credential that fails both step 4 and step 6 reports the failure of step 6.

Note: this settles the scope of "marks the later ones as duplicates" in [TR-4](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution): duplicates are counted per (`vs_id`, `schema_id`); anchorings under other entries are disregarded, not duplicates.

[IDX-VT-EVAL-5] **`NO_DIGEST` credentials** ([TR-5](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), current authorization). The indexer applies this rule to the `issuerAuthorizations` of Resolve only: a credential that passes check 3 is of an anchored schema ([IDX-VT-EVAL-3]). The issuer DID is matched with the `NO_DIGEST` rule of [TR-10] at T. The issuer is authorized at T when:

- it holds an `ISSUER` entry for the schema, on an entry the DID matches, that is `recognized` at T (when several, the lowest id among those with `excluded_above` false, else the lowest id; `issuerAccreditationId`); or, when `issuer_onboarding_mode` is `ISSUER_ONBOARDING_MODE_OPEN`, neither its participation (`vs_id`, `schema_id`, `ISSUER`) nor its corporation is `excluded` (`issuerAccreditationId` = `null`); else `ISSUER_NOT_AUTHORIZED`;
- [Check Acceptance](#idx-gf-qry-6-check-acceptance) of (schema's ecosystem, issuer's corporation, T) returns `accepted`, `in_grace` or `is_controller`, returned as `gfAcceptance` ([GF-CHECK-3](https://verana-labs.github.io/verifiable-trust-vpr-spec/#gf-check-3-ecosystem-governance-framework-acceptance)); else `GF_NOT_ACCEPTED`;
- the matched `ISSUER` entry has `excluded_above` false; else `EXCLUDED` ([TR-12]);
- and d's `trusted` at H is `true` ([IDX-VT-EVAL-13]), for every onboarding mode; else `ISSUER_NOT_VS` ([TR-6]).

Its failures are reported in this order: `ISSUER_NOT_AUTHORIZED`, `GF_NOT_ACCEPTED`, `EXCLUDED`, `ISSUER_NOT_VS`. Its `exclusions` lists the `VALIDATOR` item ([IDX-VT-EVAL-8]), and the `ISSUER` item when `ISSUER_NOT_AUTHORIZED` follows from an exclusion of the issuer's participation or corporation.

A slash debt does not matter here. Its `expiresAtTime` is the earliest of: the latest `effective_until` among the `ISSUER` entries that pass the first condition and have `excluded_above` false, the entries that can be the matched entry with the third condition passing, none when one of them has no `effective_until`, as [IDX-VT-EVAL-10] does for `HOLDER` entries; the `acceptance_deadline` while in grace; the `transition_until` of d's `FORMER` match; and d's own `expiresAtTime` ([IDX-VT-EVAL-10]); `null` when none. While the issuer is authorized under `ISSUER_ONBOARDING_MODE_OPEN`, its `ISSUER` entries give no date, neither past nor future, and while [Check Acceptance](#idx-gf-qry-6-check-acceptance) returns `is_controller`, the `acceptance_deadline` gives none. A part that ended at or before T with nothing in its place gives the past date of its end, as in [IDX-VT-EVAL-10]: with no `ISSUER` entry that passes the first condition, the latest time at or before T at which one that passed it until then ended (its `effective_until`, or its deletion when earlier); an entry that passes the first condition with `excluded_above` true gives no date, as an exclusion of check 10 gives none ([IDX-VT-EVAL-10]); an `acceptance_deadline` that passed with no acceptance; with d matching no entry at T, the latest end of its closed windows ([Identifier history](#identifier-history)). A future `effective_from` fails `ISSUER_NOT_AUTHORIZED` and is not a date here: the `accreditations` section shows `effectiveFrom`.

[IDX-VT-EVAL-6] **Holder relationship** ([TR-9](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution)). It applies when the schema's `holder_onboarding_mode` is `HOLDER_ONBOARDING_MODE_ISSUER_ONBOARDING_PROCESS`; for any other mode `holderAccreditationId` is `null` and the check passes. The subject is `credentialSubject.id`. It MUST hold, on an entry it matches, a `HOLDER` entry for the schema that is live and within its window at T, and whose validator is an `ISSUER` entry of the issuer; the exclusions that `recognized` also covers are tested at check 10 ([IDX-VT-EVAL-8]) and reported under [TR-9] when they are the only ones found. The entry MUST also have been effective at t, and its validator MUST be the anchoring's `issuerAccreditationId`. An `issuer_vs_id` anchoring names no `ISSUER` entry, so the check fails (`HOLDER_NOT_RECOGNIZED`): [MOD-AC-MSG-10](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-10-record-credential-issuance) accepts that form only while the participation lists no active entry, and an issuer with an active `ISSUER` entry anchors under it. When several, the lowest id among those that check 10 does not exclude, else the lowest id; it is returned as `holderAccreditationId`. Else `HOLDER_NOT_RECOGNIZED`. The entries, their windows and the lowest-id choice are derived at H ([IDX-VT-EVAL-13]). The `HOLDER` entries that pass enter the credential's `expiresAtTime` as [IDX-VT-EVAL-10] states, whatever `validUntil` says: the latest `effective_until` among those that check 10 does not exclude, since the credential passes while one of them does. A window that opens after the issuance time never makes a credential pass, since the entry must have been effective at t.

[IDX-VT-EVAL-7] **Status references** ([VT-DECL-MODE-1], [TR-11]). Trust resolution evaluates no status reference of a published credential: it is withdrawn by its removal from the DID Document, signalled by TriggerResolver, by its expiry, or, under `CREDENTIAL_ANCHORING_REVOCABLE_DIGEST`, by the revocation of its digest ([TR-4]). The indexer evaluates no `credentialStatus` and fetches no status artifact.

[IDX-VT-EVAL-8] **Exclusions** ([TR-12](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution), and [TR-9] for the `HOLDER` entry). Check 10 is read at H from the chain state, never stored ([IDX-VT-EVAL-13]). A credential fails with `EXCLUDED` while, at T, any of the following holds; each one found is returned in `exclusions`:

- `ISSUER`: the issuer's participation (the anchoring `vs_id`, or the entry of the `ISSUER` entry, with the schema and role `ISSUER`) is `excluded`, or the `TrustDeposit` of the issuer's corporation is `excluded`;
- `VALIDATOR`: the matched `ISSUER` entry has `excluded_above` (the walk of [Accreditation State](#accreditation-state), through deleted entries);
- `HOLDER`: the `HOLDER` entry's participation or corporation is `excluded` ([TR-9], which counts it in `recognized`), or it has `excluded_above` ([TR-12]).

A corporation's exclusion applies to every entry it owns: every credential issued under any of its entries, and every `Accreditation` entry validated by any of its entries at any depth below, fails while it lasts. A slash debt alone (`unrepaid_slash` > 0, `barred`) never fails a credential, and an `EcosystemBar` never does. Lifting an exclusion restores the result from that block, since check 10 is read at H; the re-evaluation that the lifting triggers for the DID it concerns ([IDX-VT-EVAL-11]) only verifies its proofs again.

Note: this settles the scope of "by any service of that corporation" in [TR-12](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution): a corporation-wide exclusion applies to every entry and participation of that corporation.

[IDX-VT-EVAL-14] **Own result.** The parts of the checks are of two groups, own and other, and the table below sets the group of each part. The own parts read, but for the two cases of **Changes** below, only the credential, the own evaluation of the DID that presents it ([IDX-VT-EVAL-12]), the entries of that DID, the anchorings of the credential with the entries they name, its `Digest` row, the attributes of a schema that never change ([MOD-CS-MSG-2-1](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-cs-msg-2-1-update-credential-schema-parameters)) and T. The other parts are those that [IDX-VT-EVAL-13] derives, as a rule, from the record or the keys of another party, the end of a key included, or from the [WL-ECS] list. A part keeps its group whoever the party is in a given case: the issuer match and the keys of a self-issued credential are other parts, and so are the exclusions of check 10, the exclusion of the holder's own participation included. The parts are tested in this order:

| Check | Part | Group | `code` |
| --- | --- | --- | --- |
| 1 | The subject matches the entry of the DID that presents the credential | own | `SUBJECT_MISMATCH` |
| 2 | The issuer DID matches an entry at T | other | `IDENTIFIER_NOT_MATCHED` |
| 2 | The proof, as verified at the last re-evaluation of the DID that presents the credential | own | `DID_METHOD_NOT_ALLOWED`, `DID_DOCUMENT_NOT_FETCHED`, `SIGNATURE_INVALID` |
| 2 | The keys of the issuer DID: still listed at H, and not ended at T | other | `DID_DOCUMENT_NOT_FETCHED`, `SIGNATURE_INVALID` |
| 3 | The credential has an own schema (below) | own | `SCHEMA_NOT_RESOLVED` |
| 3 | The VTJSC record at H resolves, names the own schema and has the digest of its `json_schema` | other | `SCHEMA_NOT_RESOLVED` |
| 3 | The own schema is `PRESENTATION_MODE_PUBLIC` | own | `SCHEMA_NOT_PUBLIC` |
| 3 | The credential validates against the `json_schema` of the own schema | own | `CREDENTIAL_NOT_CONFORMANT` |
| 4 | The issuer of the VTJSC and its keys | other | `VTJSC_ISSUER_MISMATCH`, `VTJSC_SIGNATURE_INVALID`, `DID_DOCUMENT_NOT_FETCHED`, `DID_METHOD_NOT_ALLOWED` |
| 5 | The [WL-ECS] list | other | `ECOSYSTEM_NOT_WHITELISTED` |
| 6 | The dates | own | `CREDENTIAL_DATE_INVALID`, `CREDENTIAL_EXPIRED` |
| 7 | The anchoring and the digest | own | `NOT_ANCHORED`, `ANCHORING_UNKNOWN`, `DIGEST_REVOKED`, `DIGEST_EXPIRED` |
| 8 | The issuer was authorized at the issuance | own | `ISSUER_NOT_AUTHORIZED` |
| 9 | The holder relationship | own | `HOLDER_NOT_RECOGNIZED` |
| 10 | The exclusions | other | `EXCLUDED` |
| 11 | The issuer resolves as a Verifiable Service | other | `ISSUER_NOT_VS` |

**`ownFailure`.** It is the `rule` and the `code` of the first own part that fails at T, and `null` when none fails. The own parts are tested as the checks test them at H, with two differences: the schema is the own schema, whatever the VTJSC record is at H, and check 9 reads the `HOLDER` entries without the exclusions of check 10. The own schema of a credential is the `CredentialSchema` whose id is stored with it, the one its VTJSC named when the material of the DID that presents it was last fetched ([IDX-VT-EVAL-12], `ownSchemaId`), when that schema exists at H. The matches of [IDX-VT-EVAL-2] and the anchoring that [IDX-VT-EVAL-4] keeps are those that the own schema gives. The `rule` of each `code` is that of [IDX-VT-EVAL-3]. The own result is derived at H ([IDX-VT-EVAL-13]): it is no part of the own evaluation. For a credential in another container than a W3C VTC, `ownFailure` is its `failure`, `ownEnds` is empty and `ownNamed` is `false`.

`failure` is the earliest, in the order of the table, of `ownFailure` and of the other parts that fail. One case differs: while `schemaId` is `null` at H, the credential has no kept anchoring, and its subject is matched at T, not at t ([IDX-VT-EVAL-2]). A credential whose subject matches at T and not at t then fails with `SCHEMA_NOT_RESOLVED`, while its `ownFailure` is `SUBJECT_MISMATCH`; it is not counted in either case ([IDX-VT-EVAL-9]).

**`ownEnds`.** It lists the own parts that pass at T and have an end, each tested whatever part fails first, in the order of the table. An item has `atTime`, the time from which the part fails, and the `rule` and the `code` it then gives:

| Check | `atTime` | `code` |
| --- | --- | --- |
| 1 | The earliest `transition_until` of a `FORMER` match that check 1 relies on: of the subject, or of the DID that presents the credential to its evaluated entry | `SUBJECT_MISMATCH` |
| 6 | `validUntil` | `CREDENTIAL_EXPIRED` |
| 7 | The `expires` of the `Digest` row the kept anchoring relied on | `DIGEST_EXPIRED` |
| 9 | The latest `effective_until` among the `HOLDER` entries that pass check 9 at H; no item when one of them has no `effective_until` | `HOLDER_NOT_RECOGNIZED` |

With no event in between, and while the anchoring kept does not change (below), `ownFailure` at a later time T' is the earliest, in the order of the table, of `ownFailure` at T and of the items whose `atTime` is at or before T'. `expiresAtTime` does not tell them apart: it is the earliest end of the result, the other parts included ([IDX-VT-EVAL-10]).

**`ownNamed`.** It is `true` when the own parts that [Resolved Names](#resolved-names) test hold at T: the own parts of checks 1 to 3 and 7 to 9, with `DIGEST_EXPIRED` counted as passing, and dates that are valid ([IDX-VT-EVAL-3]). Each is tested whatever part fails first, and one that lacks the input of a failed earlier part fails. It is `true` whenever `ownFailure` is `null`. With no event in between, and while the anchoring kept does not change, it becomes `false` at the `atTime` of an item of check 1 or of check 9.

**Changes.** `ownFailure`, `ownEnds` and `ownNamed` change only at a block that is a source of the `credentials` channel of the DID that presents the credential ([Resolver Change Stream](#resolver-change-stream)), or at the `atTime` of an item of `ownEnds`. Two cases are outside, both events of another party:

- a `CredentialSchema` created after a VTJSC named it ([TR-3]) becomes the own schema at the block of its creation. Until then the own part of check 3 fails with `SCHEMA_NOT_RESOLVED`, with an `ownSchemaId`;
- the entries that the issuer DID matches change: its window ends, at the `transitionUntil` of `issuer`, or another entry acquires that DID. The anchoring kept can then change ([IDX-VT-EVAL-4]), and with it the t of check 1 and checks 7 to 9; with none kept, check 7 fails as step 2 of [IDX-VT-EVAL-4] states.

##### Verifiable Service qualification

[IDX-VT-EVAL-9] **`trusted`** ([VS-REQ-1] to [VS-REQ-4](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps)). To call a DID a Verifiable Service, the indexer verifies [VS-REQ-1] to [VS-REQ-4] ([VS-REQ-9]) and nothing of [VS-SVC] ([VS-SVC-13](https://verana-labs.github.io/verifiable-trust-spec/#vs-svc-service-declaration)).

An identifier that is not a DID has no DID Document: `trusted` = `false`, `failure` = `{ rule: VS-REQ-1, code: NOT_A_DID }`. The VPR accepts only a DID as a `vid` ([VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice)), so this case is that of the node at the pinned commit, which also accepts another URI. A DID of a DID method that [VT-SIG-1] does not list is not resolved ([IDX-VT-FETCH-1]): `trusted` = `false`, `failure` = `{ rule: VS-REQ-1, code: DID_METHOD_NOT_ALLOWED }`. A DID with no DID Document in force ([IDX-VT-FETCH-8]): `trusted` = `false`, `failure` = `{ rule: VS-REQ-1, code: DID_DOCUMENT_NOT_FETCHED }`. Otherwise the indexer counts the credentials of d and runs the steps below; the first that fails sets `failure`.

**Count** ([VS-REQ-2]). Every distinct credential of d classified `SERVICE`, `ORGANIZATION` or `PERSONA` ([IDX-VT-EVAL-3]) is counted, whether or not it passes. A credential whose subject does not match (check 1), whose VTJSC record names for it no `CredentialSchema` of this VPR whose `json_schema` matches its `digestSRI` ([IDX-VT-EVAL-12]), or whose schema's `presentation_mode` is not `PRESENTATION_MODE_PUBLIC` is not counted, whatever check it fails first ([VT-CRED-W3C-LINKED-VP]); nor is a credential in another container than a W3C VTC. A credential that fails `CREDENTIAL_NOT_CONFORMANT` is counted.

1. **Service credential.** None counted with `ecsKind` `SERVICE`: `failure` = `{ rule: VS-REQ-2, code: SERVICE_CREDENTIAL_MISSING }`. More than one, also when all but one fail: `failure` = `{ rule: VS-REQ-2, code: SERVICE_CREDENTIAL_NOT_UNIQUE }`.
2. **Self-issued** ([IDX-VT-EVAL-2]). When the Service credential is self-issued, d's DID Document presents exactly one `ORGANIZATION` or `PERSONA` credential, "counted as in [VS-REQ-2]" ([VS-REQ-3]); else `failure.rule` is `VS-REQ-3` and `failure.code` is `IDENTITY_CREDENTIAL_MISSING` (none) or `IDENTITY_CREDENTIAL_NOT_UNIQUE` (more than one).
3. **Issued by A** ([VS-REQ-4]). When the Service credential is not self-issued, `failure.rule` is `VS-REQ-4`:
   - X is `null` (its issuer DID matches no entry), or X's `corporation_id` differs from that of d's evaluated entry: `CORPORATION_MISMATCH`;
   - else, in the own evaluation of A in force at H, counted as above: no `ORGANIZATION` or `PERSONA` credential, or no DID Document in force, gives `IDENTITY_CREDENTIAL_MISSING`, and more than one gives `IDENTITY_CREDENTIAL_NOT_UNIQUE`;
   - else, when d's DID Document presents a counted `ORGANIZATION` or `PERSONA` credential: `IDENTITY_CREDENTIAL_NOT_ALLOWED`.

A credential of an ECS ecosystem that the indexer does not list is counted (check 5), so a DID whose identity credentials are those of two ECS ecosystems qualifies for no indexer (`IDENTITY_CREDENTIAL_NOT_UNIQUE`).

Note: VT open point, verifiable-trust-spec#92.

**Relied-on credentials.** The trust of d relies on the counted Service credential, when step 1 finds exactly one and `CORPORATION_MISMATCH` does not apply, and on the identity credential, when step 2 or 3 finds exactly one where it must be and none where it must not. A failing credential that is not relied on does not fail d ([TR-8]).

**`failure`.** The `failure` of d is set only by the nine codes of this section: `NOT_A_DID`, `DID_METHOD_NOT_ALLOWED`, `DID_DOCUMENT_NOT_FETCHED`, `SERVICE_CREDENTIAL_MISSING`, `SERVICE_CREDENTIAL_NOT_UNIQUE`, `IDENTITY_CREDENTIAL_MISSING`, `IDENTITY_CREDENTIAL_NOT_UNIQUE`, `IDENTITY_CREDENTIAL_NOT_ALLOWED` and `CORPORATION_MISMATCH`. Otherwise it is `null`, and the reason is in a credential result.

**`trusted`.** d is `trusted` when its `failure` is `null` and both relied-on credentials have `trusted` `true`, by the rule of [IDX-VT-EVAL-13] where issuers depend on each other. A relied-on credential with `trusted` `null` (`ANCHORING_UNKNOWN`) makes d `trusted` `false`, with `failure` `null`.

**Self-issued credentials.** d's self-issued Service credential and its self-issued `ORGANIZATION` or `PERSONA` credential pass check 11 as self-issued: their issuer is a DID already under resolution ([TR-1], [TR-6]). Checks 7 and 8 still apply ([TR-5]). Any other credential d issued to itself has `issuer.resolvesAsVs` = d's `trusted` ([IDX-VT-EVAL-13]).

Recursion ([TR-1], [TR-6]): every issuer is verified as a Verifiable Service at T through check 11, the issuer A of d's Service credential under [VS-REQ-4] included, except on the self-issued credentials above. The own evaluation of d holds none of it: d reads the issuers' evaluations at H ([IDX-VT-EVAL-13]). The Ecosystem DID stays the trust root under [TR-3] and [TR-7], not tested as a Verifiable Service.

##### Expiry

[IDX-VT-EVAL-10] **`expiresAtTime`.** The `expiresAtTime` of a credential result is the earliest of:

- its `validUntil`;
- `expires` of the `Digest` row the kept anchoring relied on ([IDX-VT-EVAL-4]);
- the `transition_until` of each `FORMER` match the result relies on at H: of d to its evaluated entry, for a credential d presents (check 1), of the issuer, of the subject, of the kept anchoring, of the VTJSC issuer, or of an ecosystem move. When one of these has no match at T that its check accepts because the windows of the rows it matched through closed at or before T, the latest end of those windows ([Identifier history](#identifier-history)), a past date: its `transition_until`, or, for a row closed with no window, its `replaced_at`, or its `until` for an ecosystem. A closed window gives no date when another match takes its place at T: an issuer DID that is a former identifier of X, window closed, and the current identifier of Y, with the digest anchored under both, passes through Y and gives none;
- the latest `effective_until` among the `HOLDER` entries that pass check 9 at H and that check 10 does not exclude ([IDX-VT-EVAL-6], [IDX-VT-EVAL-8]), none when one of them has no `effective_until`; when none passes, the latest time at or before T at which an entry that passed check 9 until then ended (its `effective_until`, or its deletion when earlier), a past date;
- the end of a key it relies on ([VT-SIG-11]): the earliest `expires` or `revoked` among the verification methods stored for its proofs and for the proofs of its VTJSC ([IDX-VT-EVAL-12]);
- the end of the keys of the Linked VPs that carry it ([IDX-VT-EVAL-3]): each of those whose proof verified at the last re-evaluation of the DID that presents it ends at the earliest `expires` or `revoked` among its verification methods, and the credential at the latest of these ends; there is none when one of those Linked VPs has no end. From that time the credential is disregarded and has no result.

Nothing comes from the issuer's own trust. It is computed from these parts at H, whatever the result, and is `null` when none applies.

The `expiresAtTime` of d is the earliest `expiresAtTime` of its two relied-on credentials ([IDX-VT-EVAL-9]), A's identity credential under [VS-REQ-4]. It is a past date when one of them has ended. It is `null` when `failure` is not `null`, or when neither has an end; a client reads `failure` to tell the two apart. Trust can end earlier through an issuer, which `trusted` and the credential result show.

Both are derived for the time of H ([IDX-VT-EVAL-13]), never for the time a request is served, and the indexer MUST NOT replace them with a TTL. A date that passes is not processed at its block.

##### Re-evaluation

[IDX-VT-EVAL-11] **Triggers.** [VS-REQ-7](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps) asks: "Implementations that cache trust resolution results SHOULD re-evaluate a DID whenever such a trigger is emitted, whenever its verifiable service entry is rotated, whenever the on-chain state of an `Accreditation` entry that references it changes (creation, validation, expiry or revocation, which delete it, a slash, a repayment, an exclusion or its lifting, of its participation or of its corporation), including through the entries of the issuer of its Service credential, whenever the `Digest` entry of one of its credentials is revoked, and whenever the transition window of a former identifier it carries ends ([TR-10]). A cached result does not cover what changes with no such trigger: the passing of a time at which a credential, a key ([VT-SIG-11]), a `Digest` entry or a `HOLDER` entry it relies on ends, the state of the issuer of each credential ([TR-6]), and the VTJSC of the schema of each credential, as the implementation last read it from its Ecosystem ([TR-3], [VT-ECOSYSTEM-DIDDOC](https://verana-labs.github.io/verifiable-trust-spec/#vt-ecosystem-diddoc-ecosystem-did-document)). An implementation evaluates these when it relies on the cached result."

The indexer MUST re-evaluate the own evaluation of a DID ([IDX-VT-EVAL-12]) at the block of each event below that concerns it, in the block's processing order after its events, and at each fetch of its material. It meets the rest of [VS-REQ-7] by deriving at the response block ([IDX-VT-EVAL-13]): the `Accreditation` entries of the issuer of its Service credential, the end of a transition window, the end of a credential, of a key, of a `Digest` entry or of an `Accreditation` entry that references it, a `HOLDER` entry included, the state of each issuer, and the VTJSC of the schema of each credential, from the VTJSC record in force, which it does not fetch again ([IDX-VT-EVAL-12]).

Note: this settles how the indexer meets the sentence of [VS-REQ-7] on cached results: it derives these at the response block.

| Trigger | Source (`module`, `type`) |
| --- | --- |
| A TriggerResolver for its entry ([MOD-AC-MSG-15](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-15-trigger-resolver)) | (`ac`, `trigger_resolver`): attribute `vs_id` (present in both forms of the message); the DID is attribute `vid`. The indexer fetches the DID's material again first |
| Its entry is rotated | (`vs`, `rotate_verifiable_identifier`): both `former` and `vid` |
| An `Accreditation` entry that references it changes | (`ac`, `start_onboarding`), (`ac`, `renew_onboarding`), (`ac`, `validate_onboarding`), (`ac`, `withdraw_onboarding_request`), (`ac`, `create_root_accreditation`), (`ac`, `self_create_accreditation`), (`ac`, `set_accreditation_effective_until`), (`ac`, `revoke_accreditation`) |
| A slash, repayment, exclusion or lifting of its participation or corporation | (`ac`, `slash_participation_trust_deposit`), (`ac`, `set_participation_exclusion`), (`td`, `repay_slash`), (`td`, `slash_trust_deposit`), (`td`, `set_corporation_exclusion`) |
| The `Digest` entry of one of its credentials is revoked | (`di`, `revoke_digest`) |

At these rows the re-evaluation re-verifies the proofs; the state they change is derived at H ([IDX-VT-EVAL-13]), and the row gates the `trust` and `credentials` channels ([Resolver Change Stream](#resolver-change-stream)).

An `Accreditation` entry references d when its `vs_id` is an entry d matches.

The [TR](https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution) rules add these triggers:

| Trigger | Source (`module`, `type`) | Rule |
| --- | --- | --- |
| A DID becomes an entry's identifier | (`co`, `create_corporation`) with a `vid`, (`vs`, `register_verifiable_service`), a first genesis, or an exported genesis that starts a separate index, that seeds it, or a restart from an exported genesis that opens it ([Genesis and restarts](#genesis-and-restarts), steps 3 and 4), at block `initial_height`: the DID's material is fetched | [TR-10] |
| A DID becomes the Ecosystem DID of an ecosystem | (`ec`, `create_ecosystem`), (`ec`, `update_ecosystem`), or a restart from an exported genesis that creates or moves the ecosystem ([Genesis and restarts](#genesis-and-restarts), steps 3 and 4), at block `initial_height`: the DID's material is fetched | [TR-3], [TR-7] |
| A digest of a fetched credential is anchored | (`ac`, `credential_issuance`) whose `credential_digest` is one of the digests stored for a credential ([IDX-VT-EVAL-12]) | [TR-4] |

No time is a trigger: a date that passes is not processed at its block. No change of another DID is a trigger: each row concerns the DID's own entry, an `Accreditation` entry or a participation of that entry, its corporation, an ecosystem it identifies, or a digest of its own credentials, whoever signs the transaction.

**Fetching.** The indexer fetches the DID Document and the Linked VPs of a DID, and the VTJSCs they reference, when the DID becomes an entry's identifier, at each `trigger_resolver` for its entry, at a rotation (the new identifier), at `create_ecosystem` and `update_ecosystem` (the Ecosystem DID), at a first genesis, or an exported genesis that starts a separate index, for an identifier that it seeds, and at a restart from an exported genesis for an identifier that it opens and for the Ecosystem DID of an ecosystem that it creates or moves ([Genesis and restarts](#genesis-and-restarts), steps 3 and 4), both at block `initial_height`, and once when the indexer starts for a DID that has no fetched material. The fetched material is in force from that block on, and the block is returned in `evidence` as `didDocumentFetchedAtBlock`. The indexer MUST NOT fetch on a timer: TriggerResolver is the signal for changes to the DID Document and its Linked VPs ([VS-REQ-7]). An Ecosystem DID publishes its VTJSCs in its own Linked VPs ([VT-ECOSYSTEM-DIDDOC](https://verana-labs.github.io/verifiable-trust-spec/#vt-ecosystem-diddoc-ecosystem-did-document)), so at a fetch of the material of a DID that is the Ecosystem DID of one or more ecosystems, the indexer also fetches again every VTJSC that a credential result of those ecosystems references. A VTJSC whose record has never resolved names no ecosystem: it is fetched again only at a fetch of a DID whose credential references it. Each fetched VTJSC updates its stored VTJSC record, kept by URL ([IDX-VT-EVAL-12]). The record is in force from the block of the fetch for every DID whose results reference it, with no re-evaluation. Every re-evaluation at a block reads the material in force once all the fetches of that block have ended, whatever the order of the block's triggers.

[VS-REQ-7] requires TriggerResolver after any change of the DID Document of a VS, or of a presentation that the document links to, and [VT-ECOSYSTEM-DIDDOC](https://verana-labs.github.io/verifiable-trust-spec/#vt-ecosystem-diddoc-ecosystem-did-document) applies that duty to an Ecosystem, for the entry of its Ecosystem DID, a VTJSC that such a presentation carries included. A restored key relies on it ([IDX-VT-EVAL-13]).

**Reverse indexes.** The indexer keeps the reverse indexes that the triggers and the selections need: each stored digest to the DIDs whose credentials carry it (the anchoring and revocation rows), VTJSC URL to the DIDs whose results reference it, VTJSC record to the schema it names ([List Presented Credentials](#idx-vt-qry-4-list-presented-credentials), the `schemaIds` filter of [Subscribe Changes](#idx-vt-sub-1-subscribe-changes)), and issuer entry to the DIDs whose credentials it issued (the cache of [IDX-VT-EVAL-13], `includeIssuers` of [Subscribe Changes](#idx-vt-sub-1-subscribe-changes)). `schemaId` is derived at H, so these selections follow the record in force at H, or, for a record that no `vtjscs` lists, the schema stored at the re-evaluation ([IDX-VT-EVAL-12]).

[IDX-VT-EVAL-12] **Own evaluation.** The own evaluation of a DID holds what depends on its material and on the keys of its signers at its last re-evaluation:

- its DID Document: the block of the fetch in force (`didDocumentFetchedAtBlock`), the last fetch error (`didDocumentError`), its service entries and the verification methods it lists under `assertionMethod`;
- each `LinkedVerifiablePresentation` read: its endpoint, the outcome of its fetch and of its signature, with the verification method of each of its proofs, the credentials it carries, and the block of its fetch in force, whose time [IDX-VT-EVAL-3] compares with `validFrom`;
- each distinct credential, identified by its JCS canonical form ([VT-CRED-W3C](https://verana-labs.github.io/verifiable-trust-spec/#w3c-vtcs-determining-credential-issuance-time), `digestJCS` steps 1 and 2) computed at the re-evaluation and stored, whatever its schema: its `id`, format, issuer DID, subject (`credentialSubject.id`; none for a container), VTJSC URL (`credentialSchema.id`), `validFrom`, `validUntil`, claims, and its `digestJCS` under `sha384` and under `sha512`, the two `digest_algorithm` values a schema can name, so that the digest of the schema its VTJSC record names at H can be read at H whatever that schema is; the Linked VPs that carry it; the outcome of its proof, verified against the DID Document of the issuer DID in force at the re-evaluation, with the verification method each of its proofs verified with; the id of the `CredentialSchema` that the `vpr:` reference of its VTJSC record named at the last fetch of the DID's material (`ownSchemaId`), whether or not that schema existed, none when that record had no copy in force or its reference did not resolve ([IDX-VT-EVAL-1], [TR-3]); and, when no `vtjscs` lists that record, the schema the record names for it, its classification and the outcome of checks 3 and 4 ([IDX-VT-EVAL-3]). The `digestSri` of a credential result is its `digestJCS` under `sha384`, in SRI form `sha384-<base64>`. A credential in another container than a W3C VTC is identified by the JCS canonical form of the element of the Linked VP's `verifiableCredential` that carries it, taken as it appears there, a string or an object: it has no `digestJCS`, and its `digestSri` is the SHA-384 digest of the UTF-8 encoding of that form, in SRI form. It is not the digest of [VT-CRED-SDJWT](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-sdjwt-sd-jwt-verifiable-trust-credential-vtc) or [VT-CRED-MDOC](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-mdoc-iso-mdoc-verifiable-trust-credential-vtc).

The indexer also stores one VTJSC record per URL, written at each fetch of that VTJSC ([Fetching](#re-evaluation)): whether it resolves, its `vpr:` reference, its `digestSRI`, its `issuer` (the VTJSC issuer), the outcome of its proof with the verification method of each proof, the failure of its last fetch, `null` when that fetch succeeded ([IDX-VT-FETCH-8]), and, per ecosystem, the block of its first copy that met at its fetch the listing condition of `vtjscs` ([Resolve](#idx-vt-qry-1-resolve)), from which `vtjscs` lists it. The schema a record names at H is the `CredentialSchema` that the `vpr:` reference of its copy in force at H names in the state at the end of the block of that copy's fetch, a schema created in that block included: a schema created after it is not named, until a later fetch of the VTJSC ([TR-3]). For a credential, the schema its VTJSC record names at H is that schema when it is the one stored with the credential, and none otherwise: a VTJSC attests one schema and its address is not reused for another, so a record that names another schema is no VTJSC of the credential, which fails check 3 with `SCHEMA_NOT_RESOLVED`, is not classified, and is not read under the other schema ([TR-3]). A VTJSC record that no `vtjscs` lists is the record of no party, so its effect on a credential is fixed when the DID that presents the credential is re-evaluated: from that re-evaluation until the first block from which a `vtjscs` lists the record, the schema the record names for the credential, its classification and the outcome of checks 3 and 4 are those stored then, whatever a later fetch finds at that address. The classification and checks 3 and 4 of [IDX-VT-EVAL-3], the count of [IDX-VT-EVAL-9], `digest`, `schemaId` and `ecosystemId` read it so.

The `proof` of a W3C VTC, of a VTJSC or of a Linked VP is one proof or a proof set, and it verifies only when it holds a proof and every proof of the set verifies ([VT-SIG-4]). A proof verifies only when it is a `DataIntegrityProof` whose `cryptosuite` is `eddsa-jcs-2022`, `mldsa44-jcs-2024` or `mldsa65-jcs-2024` ([VT-SIG-2]), it holds no `previousProof` ([VT-SIG-4]), its `proofPurpose` is `assertionMethod` and its verification method is one that the DID Document of its signer, for a Linked VP the DID Document that declares the Linked VP ([VT-CRED-W3C-LINKED-VP]), lists under `assertionMethod`, embedded, or as a reference to a verification method of the same DID Document, in its `verificationMethod` or embedded under another relationship; a reference to another DID Document, or one that no verification method of the document has as its `id`, lists nothing. A verification method whose `id` has no fragment is listed too. That verification method is a `Multikey` that holds a key of the algorithm of the suite, encoded as [VT-SIG-10] states ([VT-SIG-3]): a key in another form verifies nothing. A `Multikey` whose `expires` or `revoked` is not a valid date, read as [IDX-VT-EVAL-3] reads `validFrom`, verifies nothing ([VT-SIG-11]). The end of a key, the earlier of its `expires` and its `revoked`, is no part of this outcome, whatever the time of the re-evaluation: a proof does not verify at T at or after it, which is tested at the response block ([IDX-VT-EVAL-13]). The indexer does not evaluate `created`, `expires`, `domain`, `challenge` or `nonce` of a proof ([VT-SIG-5]). When every proof verified, the indexer stores the verification method of each as `id`, its DID URL in absolute form (a relative reference resolved against the `id` of the DID Document), as `digestSri`, its digest in SRI form `sha384-<base64>`: the verification method object, with `id` in that absolute form, canonicalized with JCS (RFC 8785), SHA-384, and as `expires` and `revoked`, its two dates, `null` when absent. The DID Document of the signer still lists it (checks 2 and 4, [IDX-VT-EVAL-13]) while its `assertionMethod` holds a verification method with the same `id` and `digestSri`, so any change of that object removes it: a change of its type, its controller or its key, but also of any other member, or a member added, such as `revoked`. A credential then fails check 2 until it is verified again, at the holder's next re-evaluation, such as the one a TriggerResolver for its entry causes, and a VTJSC fails check 4 until its next fetch; both pass again from a later fetch of the signer's DID Document that lists the method again as it was, unless they were verified again in the meantime ([IDX-VT-EVAL-13], [TR-2], [CIB-6](https://verana-labs.github.io/verifiable-trust-spec/#cib-credential-issuance-by)). A digest of the whole object needs no rule per key type, so every indexer and every follower computes the same value.

Note: vs-agent#906, open, asks VS Agent to sign its Linked VPs for `assertionMethod`: version 2.1.0 signs them for `authentication`, so the indexer disregards them with the credentials they carry. A v5 network starts from a new genesis, so the rule applies from its first block.

The indexer MUST persist the own evaluation of each DID at every block where a re-evaluation changes it. The own evaluation holds nothing that [IDX-VT-EVAL-13] derives, other than what it fixes for a VTJSC record that no `vtjscs` lists: the indexed VPR state is read at H and is not part of it, and the cache of [IDX-VT-EVAL-13] and the reverse indexes of [IDX-VT-EVAL-11] are kept apart from it. Each version is in force from its block until the next. Resolve with `At-Block-Height` H uses the own evaluations in force at H, with `evaluatedAtBlock` = H and `evaluatedAtTime` = its time. It MUST NOT recompute `expiresAtTime` from the time of the request. The own evaluation in force at H is the one written at the last re-evaluation of the DID at or before H, from the material in force then: a change of the DID Document of another DID does not by itself re-evaluate the DID ([IDX-OPS-2]). A DID with no stored evaluation at H has no material in force, since every fetch of a DID's material re-evaluates it ([IDX-VT-EVAL-11]). It is evaluated on request as a DID with no DID Document in force (`NOT_A_DID`, `DID_METHOD_NOT_ALLOWED` or `DID_DOCUMENT_NOT_FETCHED`, [IDX-VT-EVAL-9]), with `didDocumentFetchedAtBlock` and `didDocumentError` `null`, and that evaluation is not stored. `trust_data`, its sections, the [resolved names](#resolved-names) and the `trusted` filter read the same evaluation: the entry is not trusted and its names are `null`. [List Presented Credentials](#idx-vt-qry-4-list-presented-credentials) lists no credential of it.

[IDX-VT-EVAL-13] **Derived at the response block.** Resolve at H reads the own evaluations, the VTJSC records and the DID Documents of the signers in force at H ([IDX-VT-EVAL-12], [IDX-VT-FETCH-8]), the indexed VPR state at H, and T. It fetches nothing. It derives again only what a follower can also derive from the record of some party ([Resolver Change Stream](#resolver-change-stream)); the rest is judged at a re-evaluation of the DID itself, and changes only at a later one ([IDX-VT-EVAL-12]). It derives at H:

- the [TR-10] matches ([IDX-VT-EVAL-2]): of the subject (check 1), of the issuer DID (checks 2, 7 and 11), of the payer entry of each anchoring (check 7) and of the VTJSC issuer against the ecosystem (check 4), and d's own `match` and `transitionUntil`;
- the record lookups of checks 3 and 5: the schema the VTJSC record names at H for the credential ([IDX-VT-EVAL-12]), its `json_schema` against the record's `digestSRI` and against the stored credential (check 3), its `presentation_mode`, its `digest_algorithm`, its `ecsKind` ([ECS-EC]) and the ids in force at H of the [WL-ECS] list; `schemaId` and `ecosystemId` come from this lookup; while no `vtjscs` lists the record, checks 3 and 4 are those of the re-evaluation ([IDX-VT-EVAL-12]);
- the key checks of checks 2 and 4: the signer's DID Document in force at H still lists each stored verification method (same `id` and `digestSri`, [IDX-VT-EVAL-12]), and T is before its `expires` and its `revoked` ([VT-SIG-11]); and, for a Linked VP, T against the same two dates of the verification methods stored for its proofs ([IDX-VT-EVAL-3]). A proof that failed when it was verified is not verified again at H: a credential's stays failed until the DID's next re-evaluation, a VTJSC's until the next fetch of the VTJSC ([IDX-OPS-2]). So when an issuer restores a key, which counts from the next fetch of the issuer's DID Document, a holder re-evaluated while the key was missing stays failed at check 2 until its own next re-evaluation after that fetch, which a TriggerResolver for its entry causes ([IDX-VT-EVAL-11]);
- check 6: whether `validFrom` and `validUntil` are valid, and `validUntil` against T;
- the anchoring of checks 7 and 8 ([IDX-VT-EVAL-4]): the anchorings of the stored `digestJCS` under the `digest_algorithm` of the schema at H, the kept anchoring, `issuedAtTime`, `issuerAccreditationId`, the `Digest` row and its state, and `ANCHORING_UNKNOWN`;
- the holder check, check 9 ([IDX-VT-EVAL-6]): the `HOLDER` entries, their windows at T and the lowest-id choice;
- the exclusions, check 10 ([IDX-VT-EVAL-8]);
- the issuer trust, check 11, by the rules below, and the issuer matches of `issuer.vsId` ([IDX-VT-EVAL-2]);
- the own result of each credential ([IDX-VT-EVAL-14]): `ownFailure`, `ownEnds` and `ownNamed`, from the parts that its table marks own;
- the qualification ([IDX-VT-EVAL-9]): the classification and the count, the `failure` of d, the relied-on credentials and, under [VS-REQ-4], A's identity credential, read from A's own evaluation and derived for A;
- the results: the `trusted` of each credential and of d, both kinds of `expiresAtTime` ([IDX-VT-EVAL-10]), `issuerAuthorizations` ([IDX-VT-EVAL-5]), the [Resolved Names](#resolved-names), every `trusted` filter (`didTrusted` and `credentialTrusted` included) and every `trust_data`.

**Issuer trust.** R(d) is a set of pairs (DID, entry). It holds (d, d's evaluated entry) and, for each pair in R(d) and each credential the trust of that pair relies on ([IDX-VT-EVAL-9]), the pair of its issuer: the pair itself when the credential's issuer DID matches the pair's entry ([TR-1]); otherwise the current identifier of the entry `issuer.vsId`, with that entry. Under [VS-REQ-4], the pair of the issuer of d's Service credential is (A, X). An issuer DID that matches no entry adds no pair: its credential fails check 2. d is `trusted` at H when every pair in R(d) has, at T, a `failure` of `null` and both relied-on credentials passing checks 1 to 10. There is no depth limit. A pair already in R(d) is not resolved again, and the outcome applies to it ([TR-1]): two services that issue each other's credentials are both trusted when each passes its own checks.

**`issuer.resolvesAsVs`.** For each credential result:

- it is absent on a self-issued Service credential and on a self-issued `ORGANIZATION` or `PERSONA` credential of the DID that presents them (d, or A under [VS-REQ-4]), and only there;
- when the issuer DID matches the entry of the pair that presents the credential (d's evaluated entry, or X), it is that pair's own `trusted` ([TR-1]);
- otherwise it is the `trusted`, by the rule above, of the issuer's pair;
- it is `false` when the issuer DID matches no entry;
- it is present whatever the earlier checks gave, `ANCHORING_UNKNOWN` included;
- each credential of A shown among the `credentials` of d under [VS-REQ-4] ([IDX-VT-EVAL-3]) is A's result as derived for A.

The DID Document of a former issuer DID is read for its keys only (check 2); its trust is that of the current identifier of its entry ([TR-6]), except when it matches the entry of the pair that presents the credential, whose own trust it then is ([TR-1]).

**No write for holders.** A change of an issuer, an exclusion, a date, a key, a VTJSC record that a `vtjscs` lists or the [WL-ECS] list writes nothing for the DIDs that depend on it: each response derives it at its block.

**Cache.** An indexer MAY cache derived values, the `trusted` of list rows included. It MUST check each cached value on read against the inputs it was derived from, and the value it serves MUST be the one this section derives.

##### Fetch limits

[IDX-VT-FETCH-1] **What is fetched.** The indexer fetches only the material named in [Re-evaluation](#re-evaluation): DID Documents, through the method of the DID, `did:web` or `did:webvh` 1.0 and no other, with no DID parameter ([VT-SIG-1]): a `vid` that is a DID holds no path, no query and no fragment ([VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice)); the endpoints of their `LinkedVerifiablePresentation` service entries; and the VTJSCs these presentations reference. A DID of another method is not resolved, and has no DID Document in force. A `did:webvh` log of another version of that method gives no DID Document: its fetch fails with `UNREACHABLE`. The proofs and the keys of a `did:webvh` log follow that DID method, not [IDX-VT-EVAL-12]. The URLs come from DID Documents that any registered entry controls, so every fetch follows the rules below. A fetch that breaks a rule fails as an unreachable resource does: the DID Document counts as not fetched (`didDocumentError` names the failure), a presentation has `fetched` = `false` with the `error` given below, and a VTJSC fails check 3 of [Credential evaluation](#credential-evaluation) with `SCHEMA_NOT_RESOLVED`, unless an earlier copy stays in force ([IDX-VT-FETCH-8]). Any other failure (DNS, TLS, an HTTP status other than 2xx, a body that does not parse as the expected document) has `error` `UNREACHABLE`.

[IDX-VT-FETCH-2] **Scheme.** Only `https` URLs are fetched, and a DID is resolved over `https` only. A URL with any other scheme fails with `SCHEME_NOT_ALLOWED`.

[IDX-VT-FETCH-3] **Addresses.** The indexer MUST NOT connect to an address of the IANA IPv4 and IPv6 Special-Purpose Address Registries (loopback, private, link-local, shared, unspecified and the other reserved ranges) nor to a multicast address. It checks the address it actually connects to, after DNS resolution, so a name that resolves to such an address fails with `ADDRESS_NOT_ALLOWED`. An indexer of a local test network MAY allow private addresses by configuration; an indexer of a public network MUST NOT.

[IDX-VT-FETCH-4] **Redirects.** At most 3 redirects are followed, each to an `https` URL checked again under [IDX-VT-FETCH-2] and [IDX-VT-FETCH-3]. A fourth fails with `TOO_MANY_REDIRECTS`.

[IDX-VT-FETCH-5] **Size and time.** A response body larger than `vs_max_document_size` ([Get Verifiable Service Params](#idx-vs-qry-4-get-verifiable-service-params)) in force at the block of the fetch (1,048,576 bytes, its VPR default, where that value is `null`, as with the node at the pinned commit), after content decoding, fails with `TOO_LARGE`; the indexer stops reading at that size. A change of the value reaches a resource at its next fetch. A fetch that does not complete within 10 seconds, from the start of the connection to the last byte, fails with `TIMEOUT`.

[IDX-VT-FETCH-6] **Per DID.** One fetch of a DID's material reads every `LinkedVerifiablePresentation` service entry of its DID Document that [IDX-VT-EVAL-3] names, with no limit on their number. Note: verifiable-trust-spec#101, open, limits the credentials that trust resolution reads beyond the essential ones, and the Linked VPs it fetches for them, to `vs_max_published_credentials`. The VPR publishes that value for every resolver, but neither it nor the Verifiable Trust specification at the pinned commit says which credentials and Linked VPs come within it, so the indexer applies no limit until that change is merged. That change also counts the Service credential of [IDX-VT-EVAL-9] only in the Linked VP declared with the fragment `#vpr-schemas-service-vtc-vp`, and the Organization and Persona credentials only in those declared with `#vpr-schemas-org-vtc-vp` and `#vpr-schemas-persona-vtc-vp`. It disregards a credential of another schema that these three carry ([IDX-VT-EVAL-3]). It keeps no former copy of a DID Document or a Linked VP that cannot be fetched, nor of a VTJSC at a fetch for its Ecosystem DID, but keeps a VTJSC as it last read it, however often its fetch fails, at a fetch for another DID ([IDX-VT-FETCH-8]). It leaves the time limit of a fetch ([IDX-VT-FETCH-5]) to each resolver. This document follows it once it is merged. The resources of one level (the DID Document; its `LinkedVerifiablePresentation` endpoints; the VTJSCs they reference) are fetched in parallel, and the 10 seconds of [IDX-VT-FETCH-5] include the redirects of a resource, so the material of one DID is read within 30 seconds. The fetches of the triggers of one block run in parallel. A block is reported as processed only once its fetches have ended, as for the re-evaluations of a block ([IDX-OPS-3]); the delay shows as lag.

[IDX-VT-FETCH-7] **Same limits for every indexer.** The limits are part of the result: two indexers with the same chain data whose fetches, at the same blocks, return the same material reach the same evaluation. An indexer MUST NOT change them, except [IDX-VT-FETCH-3] on a local test network.

[IDX-VT-FETCH-8] **Failed fetch.** Each fetched resource is kept by its URL: the DID Document, each `LinkedVerifiablePresentation` endpoint and each VTJSC. When a resource cannot be fetched and an earlier copy of it is in force, that copy stays in force and the failure is recorded (`didDocumentError` for the DID Document, `error` with `fetched` `true` for a presentation, the failure of the last fetch in the record of a VTJSC). The resource is fetched again only at the next fetch that includes it ([Fetching](#re-evaluation)): a fetch of the material of a DID that uses it, or, for a VTJSC, a fetch of the material of its Ecosystem DID; the indexer does not retry in between. When that fetch also fails, the resource is dropped from that block, with the effect of [IDX-VT-FETCH-1]. A presentation that a newly fetched DID Document no longer references is dropped at once. A VTJSC record is kept by URL for every DID whose results reference it: a DID that stops referencing it does not drop it.

#### [IDX-VT-QRY-1] Resolve

Trust resolution of a DID at the response block: the verdict and its reason, one result per credential with its issuer and its end date; the evidence and optional sections on request.

`POST /v5/verifiable-trust/resolve`, body per [`request.schema.json`](./schemas/v5/vt/request.schema.json). Header: [`At-Block-Height`](#at-block-height-header).

Request:

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `did` | string | yes | DID to resolve, a URI (a scheme, then `:`) of at most 512 characters, compared as an exact string ([Identifier History and Matching](#identifier-history-and-matching)). An entry's `vid` can be a DID of a DID method that [VT-SIG-1] does not list: it does not qualify ([IDX-VT-EVAL-9]) |
| `vsId` | string | no | Evaluate d for this entry ([IDX-VT-EVAL-2]). It MUST be an entry that holds or held d at H: an entry d matches at T, or one whose rows of d are all closed, with their windows ended or with none, for which `match` is then `null`; else HTTP 400. Default: the entry of d's `CURRENT` match, else of its `FORMER` match with the earliest `replaced_at` (on a tie, the one replaced first in event order), else the last entry that held d ([IDX-VT-EVAL-2]) |
| `credentialClaims` | boolean | no | Add each credential's `credentialSubject` as `claims`. Default `false` |
| `evidence` | boolean | no | Add `evidence` to the response and to each credential result. Default `false` |
| `corporation` | boolean \| `{ governanceFramework }` | no | Add `corporation`; `governanceFramework: true` adds its active CGF version and documents |
| `accreditations` | boolean \| `{ states, roles, schemaIds }` | no | Add `accreditations`, the entries of `vsId`. `states` filters by `accreditation_state` (default `["ACTIVE"]`); deleted entries appear only when a deleted state is listed |
| `issuerAuthorizations` | `false` \| `{ schemaIds }` | no | Add `issuerAuthorizations`: [IDX-VT-EVAL-5] for d as issuer of each schema (1 to 100) |
| `ecosystems` | boolean \| `{ includeArchived, governanceFramework, credentialSchemas }` | no | Add `ecosystems`, those whose `vs_id` d matches (`CURRENT`), or whose former entry's identifier d was within a move window (`FORMER`) |
| `presentations` | boolean | no | Add `presentations`, one entry per `LinkedVerifiablePresentation` service entry of d read |
| `services` | boolean | no | Add `services`, the other service entries of d's DID Document, verbatim |
| `statistics` | boolean | no | Add `statistics`, and `issued` and `verified` in each item of `accreditations`, `ecosystems` and `ecosystems[].credentialSchemas`. Default `false` |

Response, per [`response.schema.json`](./schemas/v5/vt/response.schema.json). Core fields, always returned except `match` and `transitionUntil`, which their rows condition; every field is *(indexer-computed)* unless it names a node field:

| Field | Type | Description |
| --- | --- | --- |
| `did` | string | Echo of the request |
| `vsId` | string | The entry d is evaluated for ([IDX-VT-EVAL-2]) |
| `corporationId` | string | `VerifiableService.corporation_id` of `vsId` |
| `match` | enum \| null | Absent when d matches `vsId` as `CURRENT` at T. `FORMER` when it matches through a former identifier; `null` when `vsId` held d before and d no longer matches it at T ([IDX-VT-EVAL-2]) |
| `transitionUntil` | timestamp | With `match` `FORMER` only: the end of its window |
| `trusted` | boolean | [IDX-VT-EVAL-9] |
| `evaluatedAtTime`, `evaluatedAtBlock` | timestamp, string | The response block |
| `expiresAtTime` | timestamp \| null | [IDX-VT-EVAL-10] |
| `failure` | object \| null | `rule`, `code`, optional `message`: a cause that is in no credential result, one of `NOT_A_DID`, `DID_METHOD_NOT_ALLOWED`, `DID_DOCUMENT_NOT_FETCHED`, `SERVICE_CREDENTIAL_MISSING`, `SERVICE_CREDENTIAL_NOT_UNIQUE`, `IDENTITY_CREDENTIAL_MISSING`, `IDENTITY_CREDENTIAL_NOT_UNIQUE`, `IDENTITY_CREDENTIAL_NOT_ALLOWED`, `CORPORATION_MISMATCH` ([IDX-VT-EVAL-9]); `null` otherwise |
| `credentials` | array | One result per credential ([IDX-VT-EVAL-3]), fields below |

`credentials[]`:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string \| null | The credential's `id` |
| `digestSri` | string | The identity of the credential ([IDX-VT-EVAL-3]): the SHA-384 digest of its JCS canonical form, in SRI form `sha384-<base64>`, whatever its schema; for another container than a W3C VTC, of the JCS canonical form of the element of `verifiableCredential` that carries it ([IDX-VT-EVAL-12]). Two results of one response have the same one only when one is d's own and the other is a credential of A (`presentedBy`, [IDX-VT-EVAL-3]); two can have the same `id` |
| `presentedBy` | string | Only on the credentials of A under [VS-REQ-4] ([IDX-VT-EVAL-3]): the DID that presents them, A, the current identifier of the entry the issuer of d's Service credential matches ([IDX-VT-EVAL-9]). Absent on the credentials d presents |
| `schemaId`, `ecosystemId` | string \| null | The `CredentialSchema` that the credential's VTJSC record names for it at H ([IDX-VT-EVAL-12]), and its `ecosystem_id` ([IDX-VT-EVAL-13]); `null` when the record does not resolve, names no `CredentialSchema` of this VPR or another one than when the material of the DID that presents the credential was last fetched, or its `digestSRI` does not match that schema's `json_schema` |
| `ecsKind` | enum \| null | `SERVICE`, `ORGANIZATION`, `PERSONA`, `USER_AGENT`, `BADGE` per [ECS-EC](https://verana-labs.github.io/verifiable-trust-spec/#ecs-ec-essential-credential-schemas-ecosystem); `null` for other schemas and when `schemaId` is `null` |
| `issuer` | object | `did`, the credential's issuer DID; `vsId`, the entry it matches for this credential ([IDX-VT-EVAL-2]), `null` when none; `resolvesAsVs` ([IDX-VT-EVAL-13]), absent on a self-issued Service credential and on a self-issued Organization or Persona credential of the DID that presents them, d or A; `match` `FORMER` and `transitionUntil`, only when the issuer DID matches through a former identifier |
| `subject` | object | Present only when the result relies on a former identifier of the subject: the subject DID matches its entry through a former identifier ([IDX-VT-EVAL-2]); absent otherwise. It carries only `match` `FORMER` and `transitionUntil`; the full subject match stays in `evidence.subject` |
| `issuedAtTime` | timestamp \| null | t, the block time of `anchoring` ([IDX-VT-EVAL-4]); `null` for `NO_DIGEST` or when not anchored |
| `expiresAtTime` | timestamp \| null | The end of the credential's own validity ([IDX-VT-EVAL-10]) |
| `trusted` | boolean \| null | The credential passes at T ([IDX-VT-EVAL-3]); `null` with `ANCHORING_UNKNOWN` only ([IDX-VT-EVAL-4]) |
| `failure` | object \| null | `rule`, `code`, optional `message` of the first check that fails |
| `ownFailure` | object \| null | `rule` and `code` of the first own part that fails at T, tested under the own schema ([IDX-VT-EVAL-14]); `null` when none fails. `failure` is the earliest, in the order of the parts, of `ownFailure` and of the other parts that fail, but for the one case of that rule |
| `ownEnds` | array | The own parts that pass at T and have an end, in the order of the parts: `atTime`, and the `rule` and `code` the part gives from that time ([IDX-VT-EVAL-14]); empty when none has an end |
| `ownNamed` | boolean | Whether the own parts that [Resolved Names](#resolved-names) test hold at T ([IDX-VT-EVAL-14]) |
| `claims` | object | `credentialSubject`, when `credentialClaims` is set |
| `evidence` | object | When `evidence` is set, fields below |

`evidence`, with `"evidence": true` only. In the response:

| Field | Type | Description |
| --- | --- | --- |
| `identifiers` | array | Every [`VidMatch`](#did-lookup) of d at T, in camelCase (`vid`, `vsId`, `corporationId`, `currentVid`, `match`, `acquiredAt`, `acquiredHeight`, `replacedAt`, `replacedHeight`, `transitionUntil`) |
| `didDocumentFetchedAtBlock` | string \| null | Block of the fetch in force; `null` when no DID Document of d is in force |
| `didDocumentError` | enum \| null | The failure of the last fetch of d's DID Document, named as in [IDX-VT-FETCH-1]: `UNREACHABLE`, `SCHEME_NOT_ALLOWED`, `ADDRESS_NOT_ALLOWED`, `TOO_MANY_REDIRECTS`, `TOO_LARGE` or `TIMEOUT`. With `didDocumentFetchedAtBlock` set, the earlier copy is in force ([IDX-VT-FETCH-8]). `null` after a successful fetch, and when no fetch of d's DID Document was made |
| `ecsWhitelist` | string[] | The ecosystem ids of the [WL-ECS] list applied for [TR-7] that are in force at H, those of the entries of its version in force at H that are not void ([IDX-VT-EVAL-1]) |
| `verificationMethods` | array | `id`, `digestSri`, `expires` and `revoked` of each verification method that d's DID Document in force lists under `assertionMethod` ([IDX-VT-EVAL-12]), in the order of `assertionMethod`; `expires` and `revoked` are its two dates ([VT-SIG-11]), in UTC as [IDX-VT-EVAL-3] returns a date, `null` when absent or not valid; empty when no DID Document of d is in force |
| `vtjscs` | array | The VTJSC records ([IDX-VT-EVAL-12]) whose copy in force at H names a `CredentialSchema` of an ecosystem d identifies at H, as the `ecosystems` section selects them, archived ecosystems and archived schemas included, a copy naming a schema only when the schema existed at the end of the block of its fetch (check 3); each listed from its first copy that met the listing condition for that ecosystem, and from then on while a copy of it is in force ([IDX-VT-FETCH-8]). The listing condition is read in the state at the end of the block of the fetch of the copy, not at H: the copy named a `CredentialSchema` of that ecosystem that existed then, its `issuer` was then, or had been before, an identifier of the ecosystem's entry, or of an entry that identified the ecosystem before, and its proof verified. The record stores, per ecosystem, the block of that first copy. `vtjscs` is ordered by `url`, and is empty when d identifies none. The indexer holds one record per VTJSC URL that a credential it has read references. Each has `url`; `schemaId`; `digestSriMatches`, whether its `credentialSubject.digestSRI` equals the SRI digest of that schema's `json_schema` (check 3); `issuer`, the VTJSC issuer; `proofFailure`, `null` when its proof verified at the fetch of the copy in force, else the code check 4 reports for it, `VTJSC_SIGNATURE_INVALID`, `DID_DOCUMENT_NOT_FETCHED` or `DID_METHOD_NOT_ALLOWED`; `verificationMethods`, the verification method that each of its proofs verified with, in the order of the proofs, each as in `verificationMethods` above, `null`, not an array, when one of its proofs did not verify; and `error`, the failure of the last fetch, `null` when that fetch succeeded; the fields other than `url` and `error` describe the copy in force, which stays in force after a failed fetch ([IDX-VT-FETCH-8]) |

In each credential result:

| Field | Type | Description |
| --- | --- | --- |
| `linkedVps` | array | `serviceId` and `endpoint` of each `LinkedVerifiablePresentation` entry that carries the credential |
| `format` | enum | `CREDENTIAL_FORMAT_*` node name of the container |
| `vtjscUrl` | string \| null | The URL of the VTJSC the credential references (`credentialSchema.id`), which keys its VTJSC record (`vtjscs` of the Ecosystem DID); `null` when it carries none, and for another container than a W3C VTC |
| `ownSchemaId` | string \| null | The id of the `CredentialSchema` that the VTJSC named when the material of the DID that presents the credential was last fetched ([IDX-VT-EVAL-12]), whatever `schemaId` is at H and whether or not that schema exists at H: the own schema, once it exists ([IDX-VT-EVAL-14]). `null` when the VTJSC named none then, and for another container than a W3C VTC |
| `verificationMethods` | array \| null | The verification method that each of its proofs verified with, in the order of the proofs, at the re-evaluation that stored them ([IDX-VT-EVAL-12]), each with `id`, `digestSri`, `expires` and `revoked` as in the DID-level `verificationMethods`; `null`, not an array, when one of its proofs did not verify, and for another container than a W3C VTC. With a `failure` of check 2 other than `IDENTIFIER_NOT_MATCHED` and `verificationMethods`, the DID Document in force at H of the issuer DID no longer lists one of them, the key of one has ended at T, or none is in force |
| `credentialAnchoring` | enum \| null | The schema's `credential_anchoring`; `null` when `schemaId` is `null` |
| `subject` | object \| null | `did`, `vsId`, `corporationId`, `match`, `transitionUntil` of the subject DID matched for this credential ([IDX-VT-EVAL-2]); `vsId`, `corporationId` and `match` `null` when it matches no entry, and `transitionUntil` `null` when the match is not `FORMER`; `null` for a container with no subject identifier |
| `issuerCorporationId` | string \| null | `VerifiableService.corporation_id` of `issuer.vsId`; `null` when the issuer DID matches no entry |
| `digest` | string \| null | The credential's `digestJCS`, base64, under the `digest_algorithm` of the schema its VTJSC record names at H, read from the digests stored at its re-evaluation ([IDX-VT-EVAL-4]); `null` when the record names no schema, and for another container than a W3C VTC |
| `anchoring` | object \| null | `txHash`, `height`, `time`, `msgIndex`, `exchangeId`, `vsId` (payer), `schemaId`, `issuerAccreditationId`, `issuerVsId`, `credentialValidUntil` of the earliest `credential_issuance` kept, `duplicates` ([IDX-VT-EVAL-4]), and `validUntilMismatch` (`REVOCABLE_DIGEST` only: the `expires` of `digestEntry` differs from the credential's `validUntil`, which [CIT-4](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to) refuses; `null` otherwise, and when there is no `digestEntry`); `null` when no anchoring is kept ([IDX-VT-EVAL-4], step 2) |
| `issuerAccreditationId` | string \| null | The matched `ISSUER` entry, the kept anchoring's `issuer_accreditation_id` ([IDX-VT-EVAL-4], step 4); `null` for an `issuer_vs_id` anchoring (an `OPEN` issuer with none) and when no anchoring is kept |
| `holderAccreditationId` | string \| null | The matched `HOLDER` entry at H ([IDX-VT-EVAL-6]); `null` when the schema needs none, when no `HOLDER` entry passes check 9, and when `schemaId` is `null` or no anchoring is kept |
| `digestEntry` | object \| null | `REVOCABLE_DIGEST`: `id`, `digest`, `vsId`, `schemaId`, `created`, `revoked`, `expires`, `deleted`, `deletedAt`, `endReason` of the `Digest` row the anchoring relied on, as known at H ([IDX-VT-EVAL-4], step 6); `null` for another `credentialAnchoring`, when no anchoring is kept, and when the kept anchoring has no such row |
| `exclusions` | array | `position` (`ISSUER`, `HOLDER`, `VALIDATOR`), `kind` (`PARTICIPATION`, `CORPORATION`), `corporationId`, `vsId`, `schemaId`, `role`, `accreditationId`, read at H ([IDX-VT-EVAL-8]). `vsId`, `schemaId` and `role` name the excluded participation, `null` for `kind` `CORPORATION`; `accreditationId` is the entry the exclusion is found through (the `ISSUER` or `HOLDER` entry, or the validator entry up the tree), `null` for an issuer with no `ISSUER` entry |
| `validFrom`, `validUntil` | timestamp \| null | The credential's, in UTC as [IDX-VT-EVAL-3] returns them; `null` when absent or not valid |

Optional sections:

| Field | Description |
| --- | --- |
| `corporation` | The owner of `vsId`: `id`, `policyAddress`, `vsId` (`Corporation.vs_id`), `vid` *(indexer-computed)*, `created`, `language`, `activeVersion`, `acceptedNgfVersion`, `sponsorCorporationId`, `trustDeposit` (the [TrustDepositSummary](#trustdepositsummary) in camelCase, or `null`), and `governanceFramework` (`version`, `activeSince`, `documents[]` of `language`, `url`, `digestSri`) when requested |
| `accreditations` | Entries of `vsId` with node fields `id`, `schemaId`, `role`, `vsId`, `validatorAccreditationId`, `onboardingState`, `effectiveFrom`, `effectiveUntil`; *(indexer-computed)* `ecosystemId`, `accreditationState`, `active`, `recognized`, `excludedAbove`, `renewalPending` ([Accreditation State](#accreditation-state)), `participation` (the [ParticipationSummary](#participationsummary) in camelCase, or `null`) and the [DeletedMarker](#deletedmarker) fields in camelCase. With `statistics`, each item also carries `issued` and `verified`, the `Accreditation` counters of [Standard List Filters](#standard-list-filters) |
| `issuerAuthorizations` | Per requested schema: `schemaId`, `ecosystemId`, `credentialAnchoring`, `authorized`, `issuerAccreditationId`, `gfAcceptance` (`at`, `ecosystemId`, `corporationId`, `versionInForce`, `acceptedVersion`, `accepted`, `inGrace`, `acceptanceDeadline` and `isController` of [Check Acceptance](#idx-gf-qry-6-check-acceptance), in camelCase), `exclusions`, `expiresAtTime`, `failure` ([IDX-VT-EVAL-5]). This is the [TR-5] test for credentials already issued under `NO_DIGEST`. It is not the reception test of [CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), which also refuses a slash debt and an `EcosystemBar`: see Reception checks below |
| `ecosystems` | `id`, `vsId`, `corporationId` (the controller, owner of `vsId`), `match`, `transitionUntil` (from `ecosystem_vs_history`), `archived`, `activeVersion`, optional `governanceFramework`, optional `credentialSchemas[]` (`id`, `archived`, `ecsKind`, `credentialFormat`, `credentialAnchoring`, the three onboarding modes). With `statistics`, each item and each `credentialSchemas` item also carries `issued` and `verified`, the `Ecosystem` and `CredentialSchema` counters of [Standard List Filters](#standard-list-filters) |
| `presentations` | d's Linked VPs only: `presentedBy` (d), `serviceId`, `endpoint`, `fetched`, `fetchedAtBlock` and `fetchedAtTime` (the block of the fetch in force and its time, the latest of which, among the presentations whose `verificationMethods` is not `null` that carry a credential, [IDX-VT-EVAL-3] compares with its `validFrom`; `null` when `fetched` is `false`), `signatureValid` (at T: `false` when `verificationMethods` is `null`, and from the end of the key of one of its proofs, [IDX-VT-EVAL-3]; `null` when `fetched` is `false`), `verificationMethods` (the verification method that each of its proofs verified with at d's last re-evaluation, in the order of the proofs, each as in the DID-level `verificationMethods` of `evidence`; `null`, not an array, when one of its proofs did not verify then, and when `fetched` is `false`), `credentialIds` (the `id` of each credential it carries, `null` for one with none; two can be equal), `notYetValid` (the credentials it carries that [IDX-VT-EVAL-3] disregards because their `validFrom` is later than the time of the fetch that read them, each with its `id`, `digestSri` and `validFrom`, in the order the presentation carries them; empty unless `signatureValid` is `true`), `error`. Under [VS-REQ-4], the Linked VPs of the issuer of d's Service credential are in that issuer's own Resolve |
| `services` | Service entries of d's DID Document other than the `LinkedVerifiablePresentation` entries the evaluation reads ([IDX-VT-EVAL-3]), verbatim |
| `statistics` | `service`: `issued` and `verified` of `vsId`, as the [`VerifiableService`](#verifiable-service-methods) object carries them. `participations`: one item per live `ParticipationTrustDeposit` of `vsId` at H, whether or not it lists an entry, ordered by `schemaId`, then `role`; each has `schemaId`, `role`, `tu`, `slashCount`, `barred` and `excluded` of its [ParticipationSummary](#participationsummary). Values at the response block; not part of the stored evaluation ([IDX-VT-EVAL-12]). Returned for a `FORMER` match too |

In the default fields, the DID-level `match`, `issuer.match` and `subject.match` are absent for a `CURRENT` match and `FORMER` with `transitionUntil` otherwise; the DID-level `match` alone can be `null` (d does not match `vsId`, [IDX-VT-EVAL-2]), and `issuer.vsId` `null` with no `match` means that the issuer DID matches no entry. `evidence`, `ecosystems` and [List Indexed DIDs](#idx-vt-qry-3-list-indexed-dids) keep the explicit form: `CURRENT` or `FORMER`, `vsId`, `corporationId` and `match` `null` in `evidence.subject` for a subject that matches no entry, and `transitionUntil` `null` when not `FORMER`.

The [`trust_data`](#vt-summary-envelope) envelope of the IDX methods is the default subset of this response for the entry's current identifier (`response.schema.json` `$defs/TrustData`): `did`, `vsId`, `corporationId`, `trusted`, `evaluatedAtTime`, `evaluatedAtBlock`, `expiresAtTime`, `failure`, plus `credentials` for `trust_data=full` and the sections that [`trust_sections`](#trust_sections-query-parameter) names.

The response carries the matched `ISSUER` entry that other rules take from trust resolution: `vua_issuer_accreditation_id` of an exchange ([VS-CONN-VUA](https://verana-labs.github.io/verifiable-trust-spec/#vs-conn-vua-requirements-for-a-vs-to-accept-a-connection-from-a-vua)) is `issuerAuthorizations[].issuerAccreditationId` for the User Agent schema, and the issuer reference of a presentation ([VT-PRES-VS-4](https://verana-labs.github.io/verifiable-trust-spec/#vt-pres-vs-credential-presentation)) is served by [Get Exchange References](#idx-ex-qry-3-get-exchange-references).

**Reception checks.** Resolve evaluates published Linked VPs only. For a credential received in an exchange ([CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), [CIT-4](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to), [PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to)), a client composes these methods: the issuer's or verifier's entry with [List Accreditations](#idx-ac-qry-2-list-accreditations) (`accreditation_state=ACTIVE`); its participation and corporation with [Get Participation Trust Deposit](#idx-td-qry-4-get-participation-trust-deposit) (`barred`, `corporation_barred`, `ecosystem_barred`, `excluded`); governance framework acceptance with [Check Acceptance](#idx-gf-qry-6-check-acceptance) (`may_act`); the earliest anchoring and the digest row it relied on with [List Digest Anchorings](#idx-di-qry-3-list-digest-anchorings) (`digest_entry_id`, `digest_entries`); a rotated identifier with [Get Identifier History](#idx-vs-qry-5-get-identifier-history); the issuer's or verifier's qualification as a Verifiable Service with Resolve of its DID ([TR-6], [VS-SVC-4](https://verana-labs.github.io/verifiable-trust-spec/#vs-svc-service-declaration)). [TRQP Authorize](#idx-trqp-qry-1-trqp-authorize) answers [CIT-3] in one call.

Errors:

| HTTP | When |
| --- | --- |
| 400 | The body does not conform to the request schema, or `vsId` names an entry that neither holds nor held d at H ([IDX-VT-EVAL-2]) |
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

The three credentials match entry `"7"` through the former DID: each was anchored between `acquiredAt` and `replacedAt` of that string, and T is before its `transition_until`. The Service credential is self-issued (issuer and subject match entry `"7"`), so the Organization credential issued by Helvetia Trust completes [VS-REQ-3]. The Authorized Repairer credential has a `HOLDER` entry (`"7"`) validated by the anchoring `ISSUER` entry (`"4"`). The window of the former DID ends the three credentials first: it is their `expiresAtTime`, and that of the DID. Zenith's authorization to issue ECS Badges (schema `"4"`, `OPEN`, `NO_DIGEST`) rests on no entry, on its acceptance of the EGF of ecosystem `"1"`, and on its own resolution as a Verifiable Service, so it ends with the DID's `expiresAtTime`.

```json
{
  "did": "did:web:zenith.demos.testnet.verana.network",
  "vsId": "7",
  "corporationId": "4",
  "trusted": true,
  "evaluatedAtTime": "2026-12-01T16:40:00Z",
  "evaluatedAtBlock": "12001",
  "expiresAtTime": "2027-03-01T13:53:20Z",
  "failure": null,
  "credentials": [
    {
      "id": "urn:uuid:c951e288-13c9-4f06-a80d-d1d88b962788",
      "digestSri": "sha384-YSotqlddk53pahBf9ePZkyZ2sEbO8h7PaUxm4lAwRB0JQ1lR8hMzIO0MUssKgvos",
      "schemaId": "1",
      "ecosystemId": "1",
      "ecsKind": "SERVICE",
      "issuer": {
        "did": "did:web:zenith-repairs.demos.testnet.verana.network",
        "vsId": "7",
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "subject": {
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "issuedAtTime": "2026-12-01T06:40:10Z",
      "expiresAtTime": "2027-03-01T13:53:20Z",
      "trusted": true,
      "failure": null,
      "ownFailure": null,
      "ownEnds": [
        { "atTime": "2027-03-01T13:53:20Z", "rule": "VT-CRED-W3C-LINKED-VP", "code": "SUBJECT_MISMATCH" }
      ],
      "ownNamed": true
    },
    {
      "id": "urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
      "digestSri": "sha384-RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
      "schemaId": "2",
      "ecosystemId": "1",
      "ecsKind": "ORGANIZATION",
      "issuer": {
        "did": "did:web:helvetia-trust.demos.testnet.verana.network",
        "vsId": "6",
        "resolvesAsVs": true
      },
      "subject": {
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "issuedAtTime": "2026-12-01T06:45:00Z",
      "expiresAtTime": "2027-03-01T13:53:20Z",
      "trusted": true,
      "failure": null,
      "ownFailure": null,
      "ownEnds": [
        { "atTime": "2027-03-01T13:53:20Z", "rule": "VT-CRED-W3C-LINKED-VP", "code": "SUBJECT_MISMATCH" },
        { "atTime": "2027-12-01T06:45:00Z", "rule": "TR-2", "code": "CREDENTIAL_EXPIRED" },
        { "atTime": "2027-12-01T06:45:00Z", "rule": "TR-4", "code": "DIGEST_EXPIRED" }
      ],
      "ownNamed": true
    },
    {
      "id": "urn:uuid:6fc654ec-9395-4ba0-91a1-774beeb28da8",
      "digestSri": "sha384-r73mtiorhbzB2ae3UlW6WSJQ7A1T/RRW3f9jUvUlR2gqA19N7VN3zWJ9T0wjZtqF",
      "schemaId": "3",
      "ecosystemId": "2",
      "ecsKind": null,
      "issuer": {
        "did": "did:web:vesta-iberia.demos.testnet.verana.network",
        "vsId": "5",
        "resolvesAsVs": true
      },
      "subject": {
        "match": "FORMER",
        "transitionUntil": "2027-03-01T13:53:20Z"
      },
      "issuedAtTime": "2026-12-01T07:10:00Z",
      "expiresAtTime": "2027-03-01T13:53:20Z",
      "trusted": true,
      "failure": null,
      "ownFailure": null,
      "ownEnds": [
        { "atTime": "2027-03-01T13:53:20Z", "rule": "VT-CRED-W3C-LINKED-VP", "code": "SUBJECT_MISMATCH" },
        { "atTime": "2027-05-30T07:00:00Z", "rule": "TR-9", "code": "HOLDER_NOT_RECOGNIZED" }
      ],
      "ownNamed": true
    }
  ],
  "corporation": {
    "id": "4",
    "policyAddress": "verana1f6fyc0ptxh7padqr3hnrw6sm8wjfr93w6cgv39jwm00nd6kh08esdak22l",
    "vsId": "7",
    "vid": "did:web:zenith.demos.testnet.verana.network",
    "created": "2026-12-01T06:40:00Z",
    "language": "en",
    "activeVersion": 1,
    "acceptedNgfVersion": 1,
    "sponsorCorporationId": null,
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
        "endReason": null,
        "deletedTxHash": null
      },
      "deleted": false,
      "deletedAt": null,
      "deletedHeight": null,
      "sweptHeight": null,
      "endReason": null,
      "deletedTxHash": null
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
        "endReason": "EMPTIED",
        "deletedTxHash": "1BD0186238316057611D33D2101F0030FD5585260CFED7262E89ACC074735A9E"
      },
      "deleted": true,
      "deletedAt": "2026-12-01T08:30:00Z",
      "deletedHeight": "6121",
      "sweptHeight": null,
      "endReason": "REVOKED",
      "deletedTxHash": "1BD0186238316057611D33D2101F0030FD5585260CFED7262E89ACC074735A9E"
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
      "expiresAtTime": "2027-03-01T13:53:20Z",
      "failure": null
    }
  ],
  "presentations": [
    {
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-service-vtc-vp",
      "endpoint": "https://zenith.demos.testnet.verana.network/vt/service-vtc-vp.json",
      "fetched": true,
      "fetchedAtBlock": "10001",
      "fetchedAtTime": "2026-12-01T13:53:20Z",
      "signatureValid": true,
      "verificationMethods": [
        {
          "id": "did:web:zenith.demos.testnet.verana.network#key-1",
          "digestSri": "sha384-o5jpv/SggU08X95YLk3vJAe87IEUJOOBxpU9Ey7TnnT+IjBl4LO3JnRfvQDrRUMD",
          "expires": null,
          "revoked": null
        }
      ],
      "credentialIds": ["urn:uuid:c951e288-13c9-4f06-a80d-d1d88b962788"],
      "notYetValid": [],
      "error": null
    },
    {
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-org-vtc-vp",
      "endpoint": "https://zenith.demos.testnet.verana.network/vt/org-vtc-vp.json",
      "fetched": true,
      "fetchedAtBlock": "10001",
      "fetchedAtTime": "2026-12-01T13:53:20Z",
      "signatureValid": true,
      "verificationMethods": [
        {
          "id": "did:web:zenith.demos.testnet.verana.network#key-1",
          "digestSri": "sha384-o5jpv/SggU08X95YLk3vJAe87IEUJOOBxpU9Ey7TnnT+IjBl4LO3JnRfvQDrRUMD",
          "expires": null,
          "revoked": null
        }
      ],
      "credentialIds": ["urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb"],
      "notYetValid": [],
      "error": null
    },
    {
      "presentedBy": "did:web:zenith.demos.testnet.verana.network",
      "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-repairer-vtc-vp",
      "endpoint": "https://zenith.demos.testnet.verana.network/vt/repairer-vtc-vp.json",
      "fetched": true,
      "fetchedAtBlock": "10001",
      "fetchedAtTime": "2026-12-01T13:53:20Z",
      "signatureValid": true,
      "verificationMethods": [
        {
          "id": "did:web:zenith.demos.testnet.verana.network#key-1",
          "digestSri": "sha384-o5jpv/SggU08X95YLk3vJAe87IEUJOOBxpU9Ey7TnnT+IjBl4LO3JnRfvQDrRUMD",
          "expires": null,
          "revoked": null
        }
      ],
      "credentialIds": ["urn:uuid:6fc654ec-9395-4ba0-91a1-774beeb28da8"],
      "notYetValid": [],
      "error": null
    }
  ]
}
```

`corporation.trustDeposit` is `null`: corporation `"4"` has no `TrustDeposit` entry. Entry `"8"` is returned as a tombstone because `REVOKED` is listed; its participation was emptied in the same batch.

With `"statistics": true` in the same request, each item of `accreditations` also carries `issued` and `verified`, `0` for both entries, and the response carries the `statistics` section. Zenith's entry has recorded one credential issuance, that of its own Service credential, and no presentation; its only live participation is the `HOLDER` one of schema `"3"`, since the `VERIFIER` one was emptied:

```json
{
  "statistics": {
    "service": { "issued": 1, "verified": 0 },
    "participations": [
      {
        "schemaId": "3",
        "role": "HOLDER",
        "tu": "0.000000000000000000",
        "slashCount": 0,
        "barred": false,
        "excluded": false
      }
    ]
  }
}
```

With `"evidence": true` the response also carries the DID-level `evidence` and an `evidence` in each credential result. The DID's and the Organization credential's, with that result reduced to its `id` and `digestSri`:

```json
{
  "evidence": {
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
    "didDocumentFetchedAtBlock": "10001",
    "didDocumentError": null,
    "ecsWhitelist": ["1"],
    "verificationMethods": [
      {
        "id": "did:web:zenith.demos.testnet.verana.network#key-1",
        "digestSri": "sha384-o5jpv/SggU08X95YLk3vJAe87IEUJOOBxpU9Ey7TnnT+IjBl4LO3JnRfvQDrRUMD",
        "expires": null,
        "revoked": null
      }
    ],
    "vtjscs": []
  },
  "credentials": [
    {
      "id": "urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
      "digestSri": "sha384-RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
      "evidence": {
        "linkedVps": [
          {
            "serviceId": "did:web:zenith.demos.testnet.verana.network#vpr-schemas-org-vtc-vp",
            "endpoint": "https://zenith.demos.testnet.verana.network/vt/org-vtc-vp.json"
          }
        ],
        "format": "CREDENTIAL_FORMAT_W3C_JSONLD",
        "vtjscUrl": "https://ecs.demos.testnet.verana.network/vt/schemas-org-jsc.json",
        "ownSchemaId": "2",
        "verificationMethods": [
          {
            "id": "did:web:helvetia-trust.demos.testnet.verana.network#key-1",
            "digestSri": "sha384-x8MGycbiZ0UbajznbNfXUG8AuW9E+ej7hpnK+C3xA7wZS7r3vbqmMFrQyyghjibk",
            "expires": null,
            "revoked": null
          }
        ],
        "credentialAnchoring": "CREDENTIAL_ANCHORING_REVOCABLE_DIGEST",
        "subject": {
          "did": "did:web:zenith-repairs.demos.testnet.verana.network",
          "vsId": "7",
          "corporationId": "4",
          "match": "FORMER",
          "transitionUntil": "2027-03-01T13:53:20Z"
        },
        "issuerCorporationId": "3",
        "digest": "RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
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
        "exclusions": [],
        "validFrom": null,
        "validUntil": "2027-12-01T06:45:00Z"
      }
    }
  ]
}
```

Zenith identifies no ecosystem, so its `vtjscs` is empty. The ECS DID (`did:web:ecs.demos.testnet.verana.network`, entry `"1"`), which identifies ecosystem `"1"`, resolved with `"evidence": true` at the same block, returns the records that its `vtjscs` selects, among them those of schemas `"1"` and `"2"` that Zenith's Service and Organization credentials reference. Its `evidence`, reduced to these two records:

```json
{
  "evidence": {
    "vtjscs": [
      {
        "url": "https://ecs.demos.testnet.verana.network/vt/schemas-org-jsc.json",
        "schemaId": "2",
        "digestSriMatches": true,
        "issuer": "did:web:ecs.demos.testnet.verana.network",
        "proofFailure": null,
        "verificationMethods": [
          {
            "id": "did:web:ecs.demos.testnet.verana.network#key-1",
            "digestSri": "sha384-8T5n7hBK5g27a2jam1vWCwQY4fNgInFEoB7W/HbZNyEDeU8ILqwBA63ktKLMcxmC",
            "expires": null,
            "revoked": null
          }
        ],
        "error": null
      },
      {
        "url": "https://ecs.demos.testnet.verana.network/vt/schemas-service-jsc.json",
        "schemaId": "1",
        "digestSriMatches": true,
        "issuer": "did:web:ecs.demos.testnet.verana.network",
        "proofFailure": null,
        "verificationMethods": [
          {
            "id": "did:web:ecs.demos.testnet.verana.network#key-1",
            "digestSri": "sha384-8T5n7hBK5g27a2jam1vWCwQY4fNgInFEoB7W/HbZNyEDeU8ILqwBA63ktKLMcxmC",
            "expires": null,
            "revoked": null
          }
        ],
        "error": null
      }
    ]
  }
}
```

A follower that keeps the `vtjscUrl` and `verificationMethods` of this credential result, these records and the `verificationMethods` of the ECS DID and of Helvetia Trust derives from them the key part of checks 2 and 4 and the VTJSC part of checks 3 and 4 of the Organization credential, with no new Resolve of Zenith when the ECS DID or Helvetia Trust changes, other than in the cases that [Resolver Change Stream](#resolver-change-stream) names.

Had Helvetia Trust stopped resolving as a Verifiable Service at block 12001, the same request would return `trusted` `false`, `failure` `null`, `expiresAtTime` unchanged, `ISSUER_NOT_VS` in `issuerAuthorizations`, and this Organization credential result:

```json
{
  "id": "urn:uuid:5cdf83ed-ffd1-4109-9ee2-b3c87569b1cb",
  "digestSri": "sha384-RdD6tjSzE/0XEsZTn2FWbPpQMw8do7lVxsNE/xwKxkOXtOU4cxIWo9qXYGrtmj+s",
  "schemaId": "2",
  "ecosystemId": "1",
  "ecsKind": "ORGANIZATION",
  "issuer": {
    "did": "did:web:helvetia-trust.demos.testnet.verana.network",
    "vsId": "6",
    "resolvesAsVs": false
  },
  "subject": {
    "match": "FORMER",
    "transitionUntil": "2027-03-01T13:53:20Z"
  },
  "issuedAtTime": "2026-12-01T06:45:00Z",
  "expiresAtTime": "2027-03-01T13:53:20Z",
  "trusted": false,
  "failure": {
    "rule": "TR-6",
    "code": "ISSUER_NOT_VS"
  },
  "ownFailure": null,
  "ownEnds": [
    { "atTime": "2027-03-01T13:53:20Z", "rule": "VT-CRED-W3C-LINKED-VP", "code": "SUBJECT_MISMATCH" },
    { "atTime": "2027-12-01T06:45:00Z", "rule": "TR-2", "code": "CREDENTIAL_EXPIRED" },
    { "atTime": "2027-12-01T06:45:00Z", "rule": "TR-4", "code": "DIGEST_EXPIRED" }
  ],
  "ownNamed": true
}
```

Checks 1 to 10 pass, and `ownFailure` is `null`; when Helvetia Trust resolves again, the next response returns `trusted` `true` with no event for Zenith.

#### Resolver Change Stream

The change stream lets a client keep a mirror of resolver results without resolving every DID at every block. Live updates come from [Subscribe Changes](#idx-vt-sub-1-subscribe-changes), catch-up after a disconnection from [List Changes](#idx-vt-qry-2-list-changes), and the initial set of DIDs from [List Indexed DIDs](#idx-vt-qry-3-list-indexed-dids).

The unit of notification is (DID, entry, block). After processing a block B, the indexer emits at most one change envelope per (DID, entry) pair p ([IDX-VT-EVAL-2]) of the subscribed set, which names the entry as `vsId`, restricted to the subscribed channels. A subscribed channel is set in p's envelope (`true`, or its inline object) when both hold:

1. a source of the channel for p occurs at B, as the table below names it, or, at block `initial_height`, a `GENESIS` item or an end of step 3 of a restart that changes the channel's content for p, where an event of the same entity would be a source ([Genesis and restarts](#genesis-and-restarts));
2. the channel's content for p, as the table below defines it, at the end of B differs from its content at the end of B − 1. A pair that did not exist at B − 1 has empty content there, except for `corporation`, whose content is the owner corporation's, and for `statistics` and `service`, whose content is the entry's whatever its identifier. A DID that matches no entry keeps the pair of the last entry that held it, as [IDX-VT-EVAL-2] defines it for Resolve, with `match` `null`. A pair whose DID matches other entries but not its own at the end of B gets no envelope after B: the pairs of those entries carry the change of `identifiers`. Its envelope at B carries what Resolve gives at B for that pair, with `match` `null` ([IDX-VT-EVAL-2]), which a client reads with Resolve of that `did` and `vsId`.

An envelope is emitted for p at B when at least one subscribed channel is set. No time is a source, and a change of another pair is a source only where the table says so. A rotation produces envelopes for both identifiers when both are in the subscribed set.

| Channel | A notification is sent when … | Content compared |
| --- | --- | --- |
| `trust` | A re-evaluation of the DID ([IDX-VT-EVAL-11]), an event that is a source of its `accreditations` or `corporation` channel other than a plain `tu` or `fiat_cost` change (a mint is never a source of `trust`), or a `GENESIS` item ([Genesis and restarts](#genesis-and-restarts)), changes `trusted`, `expiresAtTime`, `failure`, `corporationId`, `match` or `transitionUntil` as Resolve derives them at the block ([IDX-VT-EVAL-13]). New values inline (`evaluatedAtTime` and `evaluatedAtBlock` are those of the envelope's block). `expiresAtTime` is the earliest end of the two relied-on credentials ([IDX-VT-EVAL-10]); its passing is not a source, and a change it causes is reported only with a source of `trust` at the same block, as a sweep at the block of the date (below) | `trusted`, `expiresAtTime`, `failure`, `corporationId`, `match` and `transitionUntil` of the pair, as Resolve derives them |
| `identifiers` | The DID gains or loses a match: registration, rotation, re-registration of the string by another entry | The matches of the DID (`evidence.identifiers`) |
| `credentials` | At a source of `trust`, a credential result is added or removed, or one changes as Resolve derives it at the block (default fields or `evidence`) | Every credential result of the pair, default fields and `evidence`, as Resolve derives them |
| `corporation` | The owner corporation changes its `vs_id`, sponsor, active governance framework version or network framework acceptance, or accepts an ecosystem governance framework version (`accept_governance_framework_version` with `ecosystem_id`); or is slashed, repaid, excluded or lifted. The creation of the corporation (`create_corporation`) is no source of this channel: with a `vid`, `identifiers` reports the new pair, and without one there is no pair. Sub-flag `includeDepositChanges` adds plain `tu` and `fiat_cost` changes (mints) | The owner corporation's `vs_id`, sponsor, active governance framework version and its documents, and network framework acceptance, the `version` of each of its `EcosystemAcceptance` entries (read with [List Acceptances](#idx-gf-qry-4-list-acceptances), `kind` `ECOSYSTEM` and `corporation_id`), and its `TrustDeposit` `unrepaid_slash`, `slash_count` and `excluded`; with `includeDepositChanges`, also `tu` and `fiat_cost` |
| `accreditations` | An entry of the DID's entry is created or deleted, or changes window, `onboarding_state`, `accreditation_state` or a flag, a deleted entry included (check 10 still reads the `excluded_above` of a deleted `ISSUER` entry, [IDX-VT-EVAL-8]); or one of its participations, including a participation that lists no entry, is slashed, repaid, excluded, lifted or emptied. An entry state that changes by its window alone gives no notification. Sub-flag `includeDepositChanges` adds plain participation `tu` and `fiat_cost` changes | The `Accreditation` entries of the pair's entry, live and deleted, with their window, `onboarding_state`, `accreditation_state` and flags, and each `ParticipationTrustDeposit` of that entry, with or without an entry, with `unrepaid_slash`, `slash_count`, `excluded` and whether it is live ([ParticipationSummary](#participationsummary)); with `includeDepositChanges`, also `tu` and `fiat_cost` |
| `ecosystems` | An ecosystem the DID identifies is created, moved, archived or restored, activates a governance framework version, or gains or changes a schema. A document added is no source of this channel, nor of `corporation`: it belongs to a version that is not active yet | The ecosystems the DID identifies, with their `vs_id`, `archived`, active governance framework version and its documents, and schemas as stored on chain, without `root_accreditation_ids`: a root entry is reported on the `accreditations` of the pairs of its own `vs_id` |
| `presentations` | At a fetch, a `LinkedVerifiablePresentation` entry read is added or removed, or its credential set (by `digestSri`, not by `id`, [IDX-VT-EVAL-3], when its `signatureValid` is `true` at the end of both B − 1 and B; as its `credentialIds` otherwise), its `notYetValid` or its `verificationMethods` changes. On an Ecosystem DID, also any fetch at the block, whoever's material it reads, that changes a stored VTJSC record whose `vpr:` reference names a schema of one of its ecosystems before or after the change ([IDX-VT-EVAL-11]). A change of the ecosystems the DID identifies changes what `vtjscs` selects with no fetch and is no source of this channel: a move of an ecosystem is reported on `ecosystems`, a rotation of its entry on `identifiers`, and the end of a window on none, as a date that passes; a client that mirrors `vtjscs` follows those two channels too. The creation of a schema changes nothing: a copy names a schema only when the schema existed at the end of the block of its fetch ([Credential evaluation](#credential-evaluation), check 3) | The `LinkedVerifiablePresentation` entries read, the credentials each carries, by `digestSri` when its `signatureValid` is `true` at the end of both B − 1 and B and as its `credentialIds` otherwise, its `notYetValid` and its `verificationMethods`; on an Ecosystem DID, also the stored records of the VTJSCs whose `vpr:` reference names a schema of one of its ecosystems, as `vtjscs` selects them |
| `services` | At a fetch, a service entry other than the `LinkedVerifiablePresentation` entries read, a verification method of the DID Document, or the verification methods it lists under `assertionMethod`, changes | The service entries other than the `LinkedVerifiablePresentation` entries read, the verification methods of the DID Document, and `evidence.verificationMethods` |
| `statistics` | A member of the entry changes: `issued` or `verified` of the entry, of one of its `Accreditation` entries, of an ecosystem whose `vs_id` it is, or of a schema of such an ecosystem; `tu` of one of its participations; `tu` of the trust deposit of the corporation whose `vs_id` it is. New values inline, totals at the end of the block, only the items that changed: the four arrays are always present, empty when none of their items changed, and `service` and `corporation` are absent when unchanged. On the current identifier's envelope only; `false` on the envelope of a DID that matches its entry as a former identifier, or does not match it | The members of the `statistics` object of the entry, whatever its identifier |
| `service` | `vs_account` is set, changed or cleared, or `msg_types`, `period`, `spend_limit` or `fee_spend_limit` is replaced. New values inline, all five: `vsAccount` (`""` when none), `msgTypes`, `period`, `spendLimit` and `feeSpendLimit`, as [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service) returns them. An entry created at the block had no terms before it, so its registration sets the channel, with or without a VS account. On the current identifier's envelope only; `false` on the envelope of a DID that matches its entry as a former identifier, or does not match it | The five terms of the entry, whatever its identifier |

The sources of `statistics` are (`ac`, `credential_issuance`), (`ac`, `credential_presentation`), (`ac`, `validate_onboarding`), (`ac`, `slash_participation_trust_deposit`), (`td`, `repay_slash`) and (`td`, `slash_trust_deposit`): the messages that record an exchange or mint trust units, and the slashes and repayments. The sources of `service` are (`vs`, `register_verifiable_service`), (`co`, `create_corporation`) and (`vs`, `update_verifiable_service`). A `GENESIS` item ([Genesis and restarts](#genesis-and-restarts)) that changes the content of either channel is a source of it at block `initial_height`. A move of `Ecosystem.vs_id` or `Corporation.vs_id` and a rotation are sources of neither channel, and a rotation changes neither content, which is the entry's: the `ecosystems`, `corporation` and `identifiers` channels signal them. A subscriber that names only a former identifier of an entry receives neither channel; it adds the current identifier, which it reads with [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service) (`vid`) at the block where the `identifiers` channel signals the rotation. `includeDepositChanges` and `statistics` overlap: the first signals a deposit change, the second carries the new `tu` inline.

The `statistics` of an envelope is not the `statistics` section of [Resolve](#idx-vt-qry-1-resolve). Resolve, with the options of step 4 of the [Bootstrap pattern](#bootstrap-pattern), returns its members in these places: `service` in `statistics.service`, `participations` in `statistics.participations`, `accreditations` in the `issued` and `verified` of the `accreditations` section, `ecosystems` and `credentialSchemas` in those of the `ecosystems` section and of its `credentialSchemas` for the ecosystems matched as `CURRENT` (an ecosystem matched as `FORMER`, within a move window, is counted on the envelope of its current entry), and `corporation` in `corporation.trustDeposit.tu`. The channel carries `tu` only: `slashCount`, `barred` and `excluded` of `statistics.participations` change with a source of the `accreditations` channel, which a mirror of them also subscribes.

Channels other than `trust`, `statistics` and `service` carry a change signal only. A client reads the new state with [Resolve](#idx-vt-qry-1-resolve), the envelope's `did` and `vsId`, and `At-Block-Height` set to the envelope's block. Each envelope carries `triggers`, the sources at this block of the channels it sets: `EVENT` (`event` = (`module`, `type`) as emitted, `txHash`), `FETCH` (`did` whose material was fetched) or `GENESIS` (the genesis at block `initial_height`, [Genesis and restarts](#genesis-and-restarts)). An envelope holds at most one `GENESIS` trigger, for all the items of the genesis, and the ends of step 3 of a restart, that are sources of the channels it sets; its `event`, `txHash` and `did` are `null`, the envelope's block names the genesis, and [List Changes](#idx-indexer-qry-5-list-changes) of the indexer at that block returns the items.

A date that passes is never a source, with or without `includeIssuers`: a change it causes is reported only with a source of the same channel at the same block. This holds for `validUntil` of a credential, `expires` or `revoked` of a key, `expires` of a `Digest` entry, `effective_from` or `effective_until` of an `Accreditation` entry, which then becomes `ACTIVE` or `EXPIRED` by its window, a transition window, and so `expiresAtTime`. A credential that is disregarded from the end of the keys of its Linked VPs ([IDX-VT-EVAL-3]) has that end in its `expiresAtTime`, and no result after it. A client compares the dates it holds with the clock: `expiresAtTime` of each credential and of the DID, the `atTime` of each item of `ownEnds`, `transitionUntil`, the `effectiveFrom` and `effectiveUntil` of the `accreditations` section of Resolve, and the `expires` and `revoked` of the `verificationMethods` of each item of `presentations`, from the earliest of which its `signatureValid` is `false` and its `notYetValid` empty. A `validFrom` that passes changes nothing: a credential read before it stays disregarded until a fetch at or after its `validFrom` reads it ([IDX-VT-EVAL-3]).

End-block events are sources as the table names them, with `txHash` `null`. The sweep `expire_accreditation` is a source of `accreditations`, and so of `trust`. The content compared holds neither `accreditation_ids` nor `swept_height`, so a sweep changes it only when it leaves the participation emptied ([Deleted and Expired Entries](#deleted-and-expired-entries), rule 3) or runs at the block of the date. The entry itself ended at its `effective_until` (rule 1), so a sweep at a later block changes no `trust` content, and a sweep at the block of that date reports the change of the date. `expire_digest` is a source of no channel: the `Digest` entry ended at its `expires`.

A change of another DID produces no envelope for the DIDs that depend on it, except an exclusion above one of a DID's own entries, which the table reports on that DID, and a VTJSC record that changes at another DID's fetch, which the table reports on the Ecosystem DID; a change that Resolve derives at the block ([IDX-VT-EVAL-13]) sets a channel only where the table says so. Each is reported on these envelopes:

- the trust of an issuer: the issuer's `trust` and `credentials`;
- a rotation of an issuer's entry: the issuer's `identifiers`;
- an exclusion of an issuer's participation or corporation, or above its `ISSUER` entry: the issuer's `accreditations` or `corporation`;
- an exclusion above one of the DID's own entries, `HOLDER` or another role: its own `accreditations`, through the flag of that entry, which also sets its `trust` and `credentials` when they change;
- a key removed from the DID Document of a signer, or one that gets an `expires` or a `revoked`: the signer's `services`;
- a VTJSC record that changes at a fetch, whoever's material that fetch reads: the `presentations` of the Ecosystem DID of each ecosystem whose schema the record names before or after the change;
- a move of an ecosystem, or a rotation of its entry: the `ecosystems` or `identifiers` of the Ecosystem DID;
- the identity credential of the issuer A under [VS-REQ-4]: A's `credentials`;
- a new version of the configured [WL-ECS] list: no envelope; each block message carries the first block of the version in force (`ecsWhitelistFromHeight`), as [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status) does (`ecs_whitelist_from_height`), and a follower applies it to the results it holds (below).

`includeIssuers` follows the issuers, A included, and not the Ecosystem DIDs, which a client adds to `dids`; a client that also sets `corporationId`, which narrows the union of `dids` and `vsAccounts`, follows them on a second socket. A `HOLDER` window that opens after the issuance time never makes a credential pass ([IDX-VT-EVAL-6]), so nothing is reported for it. The `includeIssuers` set changes only through the changes above, which the envelopes of the DIDs already in it report; no envelope marks a DID entering or leaving it.

*Non-normative.* A follower that derives `trusted` itself, such as a graph fed by Subscribe Changes, subscribes with `includeIssuers`. It keeps per credential result its `ownFailure`, `ownEnds` and `ownNamed` ([IDX-VT-EVAL-14]), its `expiresAtTime` and its `issuer`. It infers the relied-on credentials among the results whose `ecsKind` is `SERVICE`, `ORGANIZATION` or `PERSONA`, that do not fail `SUBJECT_MISMATCH` or `SCHEMA_NOT_RESOLVED` and whose schema's `presentation_mode` is `PRESENTATION_MODE_PUBLIC` ([Get Credential Schema](#idx-cs-qry-1-get-credential-schema); a result that fails an earlier check can hide `SCHEMA_NOT_PUBLIC`): the Service credential unless the DID `failure` is `NOT_A_DID`, `DID_METHOD_NOT_ALLOWED`, `DID_DOCUMENT_NOT_FETCHED`, `SERVICE_CREDENTIAL_MISSING`, `SERVICE_CREDENTIAL_NOT_UNIQUE` or `CORPORATION_MISMATCH`, and the identity credential when the DID `failure` is `null`. It follows the issuers' `identifiers`, `accreditations`, `corporation`, `trust`, `credentials` and `services`, and the `identifiers`, `ecosystems`, `presentations` and `services` of the Ecosystem DIDs, given in `dids`. At an envelope it resolves the DID of that envelope, with `"evidence": true`, with `corporation`, `presentations` and `statistics`, and with `accreditations` listing every `states` value, since the `accreditations` channel compares deleted entries too; it resolves again a DID it already holds because another one changed only in the cases given below. It keeps each credential result by the DID that presents it and its `digestSri`, and from its `evidence`, `verificationMethods`, `linkedVps`, `vtjscUrl`, `ownSchemaId`, `issuerAccreditationId` and `holderAccreditationId`; from each DID it resolves, its `corporation`, `accreditations` and `statistics`, the `verificationMethods` of each of its `presentations`, and from its DID-level `evidence`, `didDocumentFetchedAtBlock`, `verificationMethods` and, for an Ecosystem DID, `vtjscs`. The keys it reads are those of the issuer DID of each kept result and of the `issuer` of each kept VTJSC record. Such a DID can be a former identifier, whose DID Document fetched before the rotation stays in force for its keys ([IDX-VT-EVAL-13]), or the issuer of a credential that is not relied on; `includeIssuers` follows neither, so the follower adds each to `dids` when a kept result or record first names it, and resolves it then and at its envelopes. From these records it derives at T what a result owes to its issuer DID and to its VTJSC record, a self-issued credential included, as [IDX-VT-EVAL-13] does: check 2 fails with `DID_DOCUMENT_NOT_FETCHED` when the issuer DID has no DID Document in force (`didDocumentFetchedAtBlock` `null`), else with `SIGNATURE_INVALID` when its `verificationMethods` no longer list one of the result's `verificationMethods` (same `id` and `digestSri`), or when T is at or after the `expires` or the `revoked` of one of them ([VT-SIG-11]); check 3 fails with `SCHEMA_NOT_RESOLVED` when the `vtjscs` of the Ecosystem DID of the ecosystem of the result's `ownSchemaId` no longer hold a record of its `vtjscUrl` that they held, as for a VTJSC with no copy in force, or hold one whose `digestSRI` does not match or whose `schemaId` is not the result's `ownSchemaId`; a record that those `vtjscs` never held never met their listing condition, so, except in one case given below, the follower takes checks 3 and 4 from the result itself, its `schemaId`, `ecsKind` and `failure`, and counts it as the indexer does: the indexer fixes them at the re-evaluation of the DID that presents the credential until a `vtjscs` lists the record ([IDX-VT-EVAL-12]), which the `presentations` of the Ecosystem DID report; check 4 fails when that record's `issuer` does not match the ecosystem at T, its proof failed, or that `issuer` is of a DID method that [VT-SIG-1] does not list (`DID_METHOD_NOT_ALLOWED`), has no DID Document in force (`DID_DOCUMENT_NOT_FETCHED`), or its `verificationMethods` no longer list one of the record's `verificationMethods` or the key of one of them has ended at T (`VTJSC_SIGNATURE_INVALID`); and a `FORMER` match of that `issuer`, or a move of the ecosystem, ends the result at its `transitionUntil` ([IDX-VT-EVAL-10]). Check 10 fails as [IDX-VT-EVAL-8] says, read from the `corporation`, `accreditations` and `statistics` that Resolve gives for the issuer DID with `vsId` set to the result's `issuer.vsId`, whose `ISSUER` entry is `issuerAccreditationId`, and, for the `HOLDER` entry `holderAccreditationId`, from those of the DID that presents the credential; check 11 follows the **Issuer trust** rule of [IDX-VT-EVAL-13]. A result is disregarded at T, and no longer counted, when no Linked VP that carries it (`linkedVps`) is signed at T: one is signed while its `verificationMethods` are not `null` and T is before the `expires` and the `revoked` of each ([IDX-VT-EVAL-3]). A result fails at T when its kept `ownFailure` is not `null`, when an item of its `ownEnds` has an `atTime` at or before T, or when a part the follower derives fails; its `failure` is the earliest of these, in the order of [IDX-VT-EVAL-14]. So when one of the other parts passes again through a change of another DID, such as a restored key of the issuer, the follower gives the result with no read of the DID that presents the credential. It resolves that DID again in four cases, at the block where an envelope of another party shows it: the schema of a kept `ownSchemaId` that did not exist is created (`ecosystems`); the issuer DID of a kept result matches another entry than its `issuer.vsId`, at the block where it comes to match it or where its match to `issuer.vsId` ends (`identifiers`); a fetch of its VTJSC makes the `vtjscs` hold, for a kept result read with `schemaId` `null`, a record of its `vtjscUrl` whose `schemaId` is its `ownSchemaId` with `digestSriMatches` `true`, or, for one read with a `schemaId`, hold a record of its `vtjscUrl` that is not such a record or no longer hold such a record, or, for one read with a `schemaId` whose record those `vtjscs` never held, or one read with `schemaId` `null` and an `ownSchemaId` whose record they do not hold, any fetch sets the `presentations` of their Ecosystem DID, since a fetch that sets it can change that record and first list it under a schema of another ecosystem, or make it name the result's `ownSchemaId` again with a matching `digestSRI` once another ecosystem has listed it, while no `vtjscs` lists it, and neither those `vtjscs` nor the envelope show which record it changes (a move or a rotation, which changes what `vtjscs` selects and not the record, is no such case): the result can then have, or no longer have, the schema that classifies it with check 1 ([IDX-VT-EVAL-3]), which can change the count of [IDX-VT-EVAL-9] and so the DID `failure`, and which its kept `ecsKind` does not show; and a part passes again that hid checks 3 and 4 of a VTJSC record that no `vtjscs` lists. A fetch that first lists such a record under another ecosystem, when the copy it replaces names no schema of the ecosystem of the result's `ownSchemaId`, sends no envelope to the Ecosystem DID of that ecosystem: for a result read with a `schemaId`, the follower then keeps its classification, its count and checks 3 and 4, while the indexer no longer classifies it and fails it at check 3 with `SCHEMA_NOT_RESOLVED` ([IDX-VT-EVAL-12]), until the follower resolves the DID that presents the credential again. Check 5 reads the ids in force of the [WL-ECS] list, which no envelope reports ([IDX-VT-EVAL-1]). The follower keeps, at each Resolve it reads, the ids of its `ecsWhitelist`, those in force at its block. An id can come into force inside a version, at the block that creates its ecosystem, which starts no version ([IDX-VT-EVAL-1]): no result names that ecosystem before that block, and the Resolve that brings the first result that names it carries the ids in force at its block. The follower also reads `ecsWhitelistFromHeight` of each block message or List Changes block it applies, and when it is later than the block of the last one it applied (its snapshot block before the first), it applies that message and then, at its block and before the next one, reads the ids in force there, as `ecsWhitelist` in the `evidence` of a Resolve at that block. A new version needs no other read: a result with an `ecsKind` fails check 5 while its `ecosystemId` is not among the ids the follower keeps, and its own result and the parts the follower derives give the rest.

Note: this settles the notifications [CIT-5](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to) and [VS-REQ-7](https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps) rely on: they are the indexer's WebSocket subscriptions, [Subscribe Indexer Events](#idx-indexer-sub-1-subscribe-indexer-events) for entities and exchange records, and Subscribe Changes for resolver results.

#### [IDX-VT-SUB-1] Subscribe Changes

Push of resolver change envelopes for a set of DIDs, one block message per processed block.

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
- `blockIntervalMs`: expected block interval. Twice this value is the liveness timeout, both for the answer to a `subscribe` (`subscribed` or `error`) and for the heartbeat.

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
| `dids` | string[] | no | DIDs to follow (at most 10,000), each a URI of at most 512 characters as `did` of [Resolve](#idx-vt-qry-1-resolve), and every DID that identifies an entry holding an `Accreditation` entry whose validator entry belongs to an entry one of them matches, at the block or at the block before (one hop down the tree) |
| `corporationId` | string | no | Every identifier, current or former within its window, at the block or at the block before, of every entry the corporation owns, and the one-hop extension for validator entries it owns |
| `vsAccounts` | string[] | no | VS accounts (at most 10,000): every identifier, current or former within its window, at the block or at the block before, of every entry whose `vs_account` is one of them at the block or at the block before, and the one-hop extension for validator entries among those entries, as for `dids` |
| `schemaIds` | string[] | no | Schema ids (at most 100): every DID that [List Presented Credentials](#idx-vt-qry-4-list-presented-credentials) lists for them with `credentialTrusted=false`, at the block or at the block before: the current identifier of an entry, whose own evaluation in force ([IDX-VT-EVAL-12]) holds a credential result it presents itself and whose `schemaId`, derived at the block, is one of these schemas |
| `includeIssuers` | boolean | no | Also follow the issuers the DIDs of the set depend on, at the block or at the block before: the DIDs of the pairs of R(d) of **Issuer trust** ([IDX-VT-EVAL-13]) for each pair of the set, d being its DID evaluated for its entry. Ecosystem DIDs and the issuers of other credentials are not followed. Default `false` |
| `channels` | object | yes | Channel name to `true` or an options object; unlisted channels are not delivered |

`dids` and `vsAccounts` select the union of their DIDs, as `vids` and `vs_accounts` do in [List Indexer Events](#idx-indexer-qry-6-list-indexer-events). Without `corporationId`, the set is that union; with it, the intersection of that union with the DIDs of `corporationId`, or those DIDs alone when neither `dids` nor `vsAccounts` is given; with none of `dids`, `vsAccounts` and `corporationId`, every indexed DID. The union and the intersection are taken on (DID, entry) pairs: a DID of `dids` brings every pair it is part of, and an entry that `vsAccounts` or `corporationId` names, or that a one-hop extension adds at the block or at the block before, brings the pairs of its identifiers, current or former within its window, at the block or at the block before. `schemaIds` adds its DIDs to that set; with `schemaIds` and none of the three, the set is the DIDs of `schemaIds` only. `includeIssuers` then extends the result, at each block, with the DIDs of the pairs of R(d) of **Issuer trust** ([IDX-VT-EVAL-13]) for each pair of the set, d being its DID evaluated for its entry, at the block or at the block before, so that the former identifier of a rotated issuer still gets its envelope at the block of the rotation. No envelope marks a DID entering or leaving it. Membership is evaluated at the end of each block: a `vs_account` set and cleared within one block matches no `vsAccounts` selector. With the `credentials` channel, a client that subscribes with `schemaIds` receives an envelope for a DID at the block where a re-evaluation of the DID adds or removes a credential of those schemas, without knowing the DID beforehand. A DID that enters or leaves the set because a VTJSC record changed gets no envelope; the Ecosystem DID's `presentations` reports the change.

An empty list is a given field that matches no DID: an empty `dids` or `vsAccounts` adds no DID to the union, and when each of the two that is given is empty, the union is empty, and so is its intersection with `corporationId`; an empty `schemaIds` adds no DID, so `schemaIds` `[]` alone follows none. `includeIssuers` adds nothing to an empty set.

A `subscribe` is refused, with an [error message](#error-message), only when it does not follow [`subscribe.schema.json`](./schemas/v5/vt/subscribe.schema.json): a malformed value, an unknown field or channel, a missing or empty `channels`, a channel set to `false`, a repeated item, `dids` or `vsAccounts` with more than 10,000 entries, or `schemaIds` with more than 100.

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

##### Error message

The server answers a refused `subscribe` with an error message:

```json
{
  "type": "error",
  "code": 400,
  "message": "schemaIds has more than 100 entries"
}
```

No `subscribed` follows, and the active subscription, if any, stays as it was. The client does not reconnect on an `error`: it corrects the `subscribe` and sends it again.

##### Block message

One per processed block, in increasing order, `changes` empty when nothing subscribed changed. At the rotation of Zenith Repairs (block 10001):

```json
{
  "type": "block",
  "block": "10001",
  "blockTime": "2026-12-01T13:53:20Z",
  "ecsWhitelistFromHeight": "1",
  "changes": [
    {
      "did": "did:web:zenith-repairs.demos.testnet.verana.network",
      "vsId": "7",
      "triggers": [
        {
          "kind": "EVENT",
          "event": { "module": "vs", "type": "rotate_verifiable_identifier" },
          "txHash": "D3A15120C94CBDA2F04D8702DDD7A186C65EFF75B5B5C444A900A1EC85F9587C",
          "did": null
        }
      ],
      "trust": {
        "trusted": true,
        "evaluatedAtTime": "2026-12-01T13:53:20Z",
        "evaluatedAtBlock": "10001",
        "expiresAtTime": "2027-03-01T13:53:20Z",
        "failure": null,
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
      "vsId": "7",
      "triggers": [
        {
          "kind": "EVENT",
          "event": { "module": "vs", "type": "rotate_verifiable_identifier" },
          "txHash": "D3A15120C94CBDA2F04D8702DDD7A186C65EFF75B5B5C444A900A1EC85F9587C",
          "did": null
        },
        {
          "kind": "FETCH",
          "event": null,
          "txHash": null,
          "did": "did:web:zenith.demos.testnet.verana.network"
        }
      ],
      "trust": {
        "trusted": true,
        "evaluatedAtTime": "2026-12-01T13:53:20Z",
        "evaluatedAtBlock": "10001",
        "expiresAtTime": "2027-03-01T13:53:20Z",
        "failure": null,
        "vsId": "7",
        "corporationId": "4"
      },
      "identifiers": true,
      "credentials": true,
      "accreditations": false
    }
  ]
}
```

A subscription with `dids` [Helvetia Trust, `did:web:ecs.demos.testnet.verana.network`] and `channels` `{ "statistics": true }` receives, at the issuance of Zenith's Organization credential (block 4861, exchange record `"2"`, [Get Exchange Record](#idx-ex-qry-1-get-exchange-record)):

```json
{
  "type": "block",
  "block": "4861",
  "blockTime": "2026-12-01T06:45:00Z",
  "ecsWhitelistFromHeight": "1",
  "changes": [
    {
      "did": "did:web:helvetia-trust.demos.testnet.verana.network",
      "vsId": "6",
      "triggers": [
        { "kind": "EVENT", "event": { "module": "ac", "type": "credential_issuance" }, "txHash": "09FFED6CA87BFD4DD2434D1883FEE998BBD03BE16DD36CC64B641B8EA792A47D", "did": null }
      ],
      "statistics": {
        "service": { "issued": 1, "verified": 0 },
        "accreditations": [{ "id": "6", "issued": 1, "verified": 0 }],
        "participations": [{ "schemaId": "2", "role": "ISSUER", "tu": "0.050000000000000000" }],
        "corporation": { "id": "3", "tu": "0.050000000000000000" },
        "ecosystems": [],
        "credentialSchemas": []
      }
    },
    {
      "did": "did:web:ecs.demos.testnet.verana.network",
      "vsId": "1",
      "triggers": [
        { "kind": "EVENT", "event": { "module": "ac", "type": "credential_issuance" }, "txHash": "09FFED6CA87BFD4DD2434D1883FEE998BBD03BE16DD36CC64B641B8EA792A47D", "did": null }
      ],
      "statistics": {
        "accreditations": [],
        "participations": [{ "schemaId": "2", "role": "ECOSYSTEM", "tu": "0.050000000000000000" }],
        "corporation": { "id": "1", "tu": "0.050000000000000000" },
        "ecosystems": [{ "id": "1", "issued": 2, "verified": 0 }],
        "credentialSchemas": [{ "id": "2", "issued": 1, "verified": 0 }]
      }
    }
  ]
}
```

Entry `"1"`, the ECS DID, holds the root `ECOSYSTEM` `Accreditation` entry `"1"` of schema `"2"`, the beneficiary of the issuance, so its participation and its corporation move with the issuer's (`settlement.mints` of [Get Exchange Record](#idx-ex-qry-1-get-exchange-record)). Entry `"6"` is the `vs_id` of corporation 3 and entry `"1"` that of corporation 1, so each carries `corporation`. Ecosystem 1 counts the Service credential that Zenith Repairs issued under schema 1 at block 4803 and this one. No presentation is recorded, and neither corporation had a mint, before this block. The ECS envelope has no `statistics.service`: its own counters did not change.

A client that lists the first block of the network (`initial_height` 1, `genesis_time` `2026-12-01T00:00:00Z`) for Helvetia Trust, with the `identifiers` and `service` channels, receives the envelope of its genesis:

```http
GET /v5/verifiable-trust/changes?fromBlock=1&dids=did:web:helvetia-trust.demos.testnet.verana.network&channels=identifiers,service
At-Block-Height: 1
```

```json
{
  "currentBlock": "1",
  "fromBlock": "1",
  "blocks": [
    {
      "block": "1",
      "blockTime": "2026-12-01T00:00:00Z",
      "ecsWhitelistFromHeight": "1",
      "changes": [
        {
          "did": "did:web:helvetia-trust.demos.testnet.verana.network",
          "vsId": "6",
          "triggers": [
            { "kind": "GENESIS", "event": null, "txHash": null, "did": null }
          ],
          "identifiers": true,
          "service": {
            "vsAccount": "verana1rl5lwe7vnxk2magcqztdp2gsvkypjz3rue8l23",
            "msgTypes": ["MSG_TYPE_RECORD_CREDENTIAL_ISSUANCE"],
            "period": null,
            "spendLimit": [],
            "feeSpendLimit": []
          }
        }
      ]
    }
  ],
  "nextFromBlock": null
}
```

Corporation 3 and its entry `"6"` are seeded from the genesis: the DID gains its first match, and the entry, which had no terms before, sets `service` with the VS account that later records the issuance of block 4861. One `GENESIS` trigger stands for every genesis item behind the envelope.

A subscription with `dids` [Zenith] and `channels` `{ "trust": true, "accreditations": true }` receives, at the sweep of its `HOLDER` entry `"7"`, whose `effective_until` `2027-05-30T07:00:00Z` is the time of block 3115441:

```json
{
  "type": "block",
  "block": "3115441",
  "blockTime": "2027-05-30T07:00:00Z",
  "ecsWhitelistFromHeight": "1",
  "changes": [
    {
      "did": "did:web:zenith.demos.testnet.verana.network",
      "vsId": "7",
      "triggers": [
        { "kind": "EVENT", "event": { "module": "ac", "type": "expire_accreditation" }, "txHash": null, "did": null }
      ],
      "trust": false,
      "accreditations": true
    }
  ]
}
```

The sweep is an end-block event, so `txHash` is `null`. It runs at the block of the date, so the entry's end is reported with it. `trust` is not set: the entry backs the Authorized Repairer credential, on which the trust of the DID does not rely, and `trusted` is `false` since block 1565201.

- `ecsWhitelistFromHeight`: the first block of the version of the [WL-ECS] list in force at `block` ([IDX-VT-EVAL-1]), as `ecs_whitelist_from_height` of [Get Indexer Status](#idx-indexer-qry-2-get-indexer-status); a new version gives no envelope, and a follower reads it here ([Resolver Change Stream](#resolver-change-stream)).
- `changes[].trust`, `changes[].statistics`, `changes[].service`: present when subscribed; the new values when the channel is set, else `false`.
- `changes[].<channel>`: present when subscribed; `true` when the channel is set at this block.

##### Heartbeat and backpressure

Block messages are sent for every processed block, so block production is the heartbeat. A gap (`block` > previous + 1) or no message within the liveness timeout means the connection is lost: the client reconnects and catches up with [List Changes](#idx-vt-qry-2-list-changes). A client that does not drain its buffer within an indexer-defined window MAY be disconnected with WebSocket close code `1011`.

#### [IDX-VT-QRY-2] List Changes

Catch-up of the change envelopes of the subscribe channel, skipping blocks with no matching change.

`GET /v5/verifiable-trust/changes`, or `POST /v5/verifiable-trust/changes` with the same parameters as a JSON body per [`list-changes.schema.json`](./schemas/v5/vt/list-changes.schema.json), lists as arrays. In the GET form the query string is at most 8,192 bytes, else HTTP 400; a longer list, or an identifier that contains a comma, uses the POST form, where `dids` holds up to 10,000 identifiers and `vsAccounts` up to 10,000 accounts, as in Subscribe Changes. In the GET form, a list parameter given with an empty value (`dids=`) is the empty list, as `[]` in the POST form.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `fromBlock` | string | yes | First block to scan |
| `dids` | string (comma-separated) | no | As `dids` of [Subscribe Changes](#idx-vt-sub-1-subscribe-changes) |
| `corporationId` | string | no | As `corporationId` of Subscribe Changes, combined with `dids` and `vsAccounts` as there |
| `vsAccounts` | string (comma-separated) | no | As `vsAccounts` of Subscribe Changes (at most 10,000 accounts; the POST form for a long list), combined with `dids` and `corporationId` as there |
| `schemaIds` | string (comma-separated) | no | As `schemaIds` of Subscribe Changes (at most 100 ids; an empty list matches no DID, as there), combined with `dids`, `corporationId` and `vsAccounts` as there |
| `includeIssuers` | boolean | no | As in Subscribe Changes. Default `false` |
| `channels` | string (comma-separated) | no | Channel names (`trust`, `identifiers`, `credentials`, `corporation`, `accreditations`, `ecosystems`, `presentations`, `services`, `statistics`, `service`); all when omitted. An empty list is refused |
| `includeDepositChanges` | string (comma-separated) | no | The channels, among `corporation` and `accreditations`, whose sub-flag `includeDepositChanges` of Subscribe Changes is `true`; none when omitted; a channel not in `channels` is ignored |
| `limit` | number | no | Blocks per page, 1 to 1,000, default 100 |

Response, per `$defs/ListChangesResponse` of [`changes.schema.json`](./schemas/v5/vt/changes.schema.json):

| Field | Type | Description |
| --- | --- | --- |
| `currentBlock` | string | Last processed block when the response was built, or the `At-Block-Height` given, which bounds the scan as it bounds [List Indexer Events](#idx-indexer-qry-6-list-indexer-events) |
| `fromBlock` | string | Echo of the parameter |
| `blocks` | array | Up to `limit` blocks, increasing, each with `block`, `blockTime`, `ecsWhitelistFromHeight` (as in the block message) and at least one envelope in `changes` |
| `nextFromBlock` | string \| null | The next block after the last returned one known to hold a matching change; `null` when the scan reached `currentBlock` |

Errors: 400 when the request does not follow [`list-changes.schema.json`](./schemas/v5/vt/list-changes.schema.json), the GET form read as its body: `fromBlock` missing or not a height, `limit` out of range, an unknown channel name or body field, an empty `channels`, a malformed `corporationId`, DID, account or id, a repeated item, more than 10,000 DIDs or accounts, or more than 100 ids; 400 when `fromBlock` is above `currentBlock` + 1.

Example: the client of the subscribe example comes back after block 12001.

```http
GET /v5/verifiable-trust/changes?fromBlock=12002&dids=did:web:zenith.demos.testnet.verana.network,did:web:zenith-repairs.demos.testnet.verana.network&channels=trust,identifiers,credentials,accreditations
```

```json
{
  "currentBlock": "1565300",
  "fromBlock": "12002",
  "blocks": [],
  "nextFromBlock": null
}
```

The former DID's window closes at `2027-03-01T13:53:20Z`, the time of block 1565201. Nothing is emitted then: the client holds `transitionUntil` and `expiresAtTime`. Resolve of either DID at block 1565201 returns `trusted` `false`.

Catch-up loop:

```
last_seen = client_last_seen_block
# B: none, or the subscribed block of the Resume pattern
while true:
  r = GET /v5/verifiable-trust/changes?fromBlock=last_seen+1&...
  apply(r.blocks)  # with B: only the blocks below B
  if r.blocks:
    last_seen = r.blocks[-1].block
  if r.nextFromBlock is null:
    if B is none or r.currentBlock >= B - 1:
      break
    last_seen = max(last_seen, r.currentBlock)
    sleep(blockIntervalMs)  # the indexer that answered is behind B - 1
  elif B is not none and r.nextFromBlock >= B:
    break
  else:
    last_seen = max(last_seen, r.nextFromBlock - 1)
```

#### [IDX-VT-QRY-3] List Indexed DIDs

The DIDs that match an entry at a block ([IDX-VT-EVAL-2]): every current identifier of every entry, and every former identifier within its transition window. [Resolve](#idx-vt-qry-1-resolve) also answers a former identifier whose window has closed, with `match` `null`; this method does not list it.

`GET /v5/verifiable-trust/dids`, header [`At-Block-Height`](#at-block-height-header) for the snapshot block, or `POST /v5/verifiable-trust/dids` with the same header and the same parameters as a JSON body per [`list-indexed-dids.schema.json`](./schemas/v5/vt/list-indexed-dids.schema.json), `dids` and `vsAccounts` as arrays. In the GET form the query string is at most 8,192 bytes, else HTTP 400; a longer list, or a DID that contains a comma, uses the POST form. A list parameter given with an empty value (`dids=`) is the empty list.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `dids` | string (comma-separated) | no | As `dids` of [Subscribe Changes](#idx-vt-sub-1-subscribe-changes) (at most 10,000), with the one-hop extension at the snapshot block. An empty list matches no DID |
| `corporationId` | string | no | Only the identifiers of the entries the corporation owns, with the one-hop extension of Subscribe Changes, both at the snapshot block only; combined with `dids` and `vsAccounts` as there |
| `vsAccounts` | string (comma-separated) | no | As `vsAccounts` of [Subscribe Changes](#idx-vt-sub-1-subscribe-changes), at the snapshot block only (the block before is not considered); combined with `dids` and `corporationId` as there. An empty list matches no DID |
| `match` | enum | no | `CURRENT` or `FORMER` |
| `cursor` | string | no | Opaque cursor from `nextCursor` |
| `limit` | number | no | Items per page, 1 to 10,000, default 1,000 |

Response, per `$defs/ListIndexedDidsResponse` of [`response.schema.json`](./schemas/v5/vt/response.schema.json):

| Field | Type | Description |
| --- | --- | --- |
| `atBlock` | string | The snapshot block |
| `dids` | array | One item per (DID, entry): `did`, `vsId`, `corporationId`, `match`, `transitionUntil` *(indexer-computed from `vid_history`)*, in a stable order across pages. When the entry matches the DID through several rows, the item shows the `CURRENT` one |
| `nextCursor` | string \| null | `null` on the last page |

A string that is the former identifier of one entry and the current identifier of another appears twice. Errors: 400 when the request does not follow [`list-indexed-dids.schema.json`](./schemas/v5/vt/list-indexed-dids.schema.json), the GET form read as its body: an invalid `match`, `limit` or `cursor`, a malformed `corporationId`, DID or account, a repeated item, an unknown body field, or more than 10,000 DIDs or accounts.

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

#### [IDX-VT-QRY-4] List Presented Credentials

The DIDs that publish credentials of given schemas as Linked VPs, each with the results of those credentials: how a party finds a holder by the credentials it publishes ([VT-PRES-VS-1](https://verana-labs.github.io/verifiable-trust-spec/#vt-pres-vs-credential-presentation)).

`GET /v5/verifiable-trust/presented-credentials`, header [`At-Block-Height`](#at-block-height-header). The query string is at most 8,192 bytes, else HTTP 400. The method has no POST form: an ecosystem whose DID contains a comma is selected with `ecosystemIds`. A list parameter given with an empty value (`ecosystemIds=`) is the empty list: an empty `schemaIds`, `trustSections` or `trustServiceTypes` is HTTP 400, and an empty `ecosystemIds` or `ecosystemDids` keeps no credential, unless the other one keeps it.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `jsonSchemaDigestSri` | string | no¹ | The schemas whose `json_schema_digest_sri` ([Get Credential Schema](#idx-cs-qry-1-get-credential-schema)) equals it, archived or not; percent-encoded ([Bytes and digests](#bytes-and-digests)) |
| `schemaIds` | string (comma-separated) | no¹ | Schema ids, 1 to 100 |
| `ecosystemIds` | string (comma-separated) | no | Only credentials whose `ecosystemId` is one of them |
| `ecosystemDids` | string (comma-separated) | no | Only credentials whose ecosystem one of these DIDs, each as `did` of [Resolve](#idx-vt-qry-1-resolve), matches at T, as [Matching per credential](#matching-per-credential) matches an ecosystem: the current or a former identifier (window open) of `Ecosystem.vs_id`, or, within the window of an ecosystem move, the `vid` of the former entry at the block of the move. A DID selects every ecosystem it matches |
| `credentialTrusted` | boolean | no | `true` (default): only credentials whose `trusted` at H is `true`; `false`: every result, failed ones and `ANCHORING_UNKNOWN` ones included |
| `didTrusted` | boolean | no | Only DIDs whose `trusted` at H equals it. Default: any |
| `credentialClaims` | boolean | no | Add each credential's `credentialSubject` as `claims`. Default `false` |
| `trustSections` | string (comma-separated) | no | Sections added to each item, among `identity`, `reasons`, `services` and `evidence`, as for [`trust_sections`](#trust_sections-query-parameter) |
| `trustServiceTypes` | string (comma-separated) | no | With the `services` section, the DID Document service types kept, as for `trust_service_types` |
| `cursor` | string | no | Opaque cursor from `nextCursor` |
| `limit` | number | no | DIDs per page, 1 to 1,024, default 100 |

¹ Exactly one of `jsonSchemaDigestSri` and `schemaIds`. With both `ecosystemIds` and `ecosystemDids`, a credential is kept when either keeps it.

Selection, at the response block H of time T:

1. The schemas are those of `schemaIds`, or every `CredentialSchema` at H whose `json_schema_digest_sri` equals `jsonSchemaDigestSri`.
2. A credential result is kept when its `schemaId` is one of them, its `ecosystemId` passes the ecosystem filters, and its `trusted` passes `credentialTrusted`. The filters compare the values derived at H ([IDX-VT-EVAL-13]).
3. A DID d is listed when it is the current identifier of an entry at T, its evaluation in force at H ([IDX-VT-EVAL-12]) holds at least one kept result that d presents itself, and its `trusted` passes `didTrusted`. A DID with no own evaluation in force at H is not listed.

The results d presents itself are the credentials of d's own Linked VPs: the `LinkedVerifiablePresentation` entries of its DID Document under a `#vpr-schemas-…-vtc-vp` fragment, signed by its controller, and not disregarded under [IDX-VT-EVAL-3] ([VT-CRED-W3C-LINKED-VP](https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-w3c-linked-vp-w3c-vtc-linked-vp)). A credential published otherwise has no result and is not listed. A DID is found once an evaluation that holds such a result is persisted, that is after a fetch of its material ([IDX-VT-EVAL-11]); a service that adds a Linked VP signals it with TriggerResolver ([VS-REQ-7]).

The method reads the own evaluations, derives the rest at H ([IDX-VT-EVAL-13]) and fetches nothing. `claims` comes from the material in force at H, stored per [IDX-OPS-2](#operation). A verifiable service entry is never deleted, and a DID is listed only while it is the current identifier of its entry.

Response, per `$defs/ListPresentedCredentialsResponse` of [`response.schema.json`](./schemas/v5/vt/response.schema.json):

| Field | Type | Description |
| --- | --- | --- |
| `atBlock` | string | The response block |
| `items` | array | One item per listed DID, by `vsId` ascending: the [VT Summary Envelope](#vt-summary-envelope) fields of the DID at H, and `credentials`, its kept results, each as an item of `credentials` of [Resolve](#idx-vt-qry-1-resolve) |
| `nextCursor` | string \| null | `null` on the last page |

All fields are *(indexer-computed)*. Errors: 400 unless exactly one of `jsonSchemaDigestSri` and `schemaIds` is given, when `schemaIds` holds more than 100 ids, when `schemaIds`, `trustSections` or `trustServiceTypes` is empty, when an id or a DID is malformed, or for an invalid `limit` or `cursor`; 404 when an id of `schemaIds` names no schema at H, the first such id, in the order given, named in `detail`.

With `trustSections`, each item also carries the fields of the sections requested (`identity`, `reasons`, `services` and `presentations` for `services`, or `evidence`, which also adds `evidence` to each kept result), read for the DID at H as [`trust_sections` query parameter](#trust_sections-query-parameter) reads them, and `trustServiceTypes` narrows `services` as `trust_service_types` does. A section fetches nothing. The two parameters take the values of `trust_sections` and `trust_service_types`, with the same errors, except that `trustSections` needs no `trust_data`.

Example, the services that publish an Authorized Repairer credential (schema `"3"`, ecosystem `"2"`) at block 12001:

```http
GET /v5/verifiable-trust/presented-credentials?schemaIds=3&ecosystemIds=2
At-Block-Height: 12001
```

```json
{
  "atBlock": "12001",
  "items": [
    {
      "did": "did:web:zenith.demos.testnet.verana.network",
      "vsId": "7",
      "corporationId": "4",
      "trusted": true,
      "evaluatedAtTime": "2026-12-01T16:40:00Z",
      "evaluatedAtBlock": "12001",
      "expiresAtTime": "2027-03-01T13:53:20Z",
      "failure": null,
      "credentials": [
        {
          "id": "urn:uuid:6fc654ec-9395-4ba0-91a1-774beeb28da8",
          "digestSri": "sha384-r73mtiorhbzB2ae3UlW6WSJQ7A1T/RRW3f9jUvUlR2gqA19N7VN3zWJ9T0wjZtqF",
          "schemaId": "3",
          "ecosystemId": "2",
          "ecsKind": null,
          "issuer": {
            "did": "did:web:vesta-iberia.demos.testnet.verana.network",
            "vsId": "5",
            "resolvesAsVs": true
          },
          "subject": {
            "match": "FORMER",
            "transitionUntil": "2027-03-01T13:53:20Z"
          },
          "issuedAtTime": "2026-12-01T07:10:00Z",
          "expiresAtTime": "2027-03-01T13:53:20Z",
          "trusted": true,
          "failure": null,
          "ownFailure": null,
          "ownEnds": [
            { "atTime": "2027-03-01T13:53:20Z", "rule": "VT-CRED-W3C-LINKED-VP", "code": "SUBJECT_MISMATCH" },
            { "atTime": "2027-05-30T07:00:00Z", "rule": "TR-9", "code": "HOLDER_NOT_RECOGNIZED" }
          ],
          "ownNamed": true
        }
      ]
    }
  ],
  "nextCursor": null
}
```

The credential still names the former DID as its subject (`evidence.subject`); the item is listed under the current DID, which presents it.

#### Bootstrap pattern

A client with an empty mirror:

1. **Connect** to `/v5/verifiable-trust/subscribe` and read `ready`.
2. **Subscribe** with the wanted `dids`, `corporationId`, `vsAccounts`, `schemaIds`, `includeIssuers` and `channels`. Buffer every block message from connect without applying it (a block can arrive before the acknowledgement), wait for `subscribed`, and take B = `subscribed.block`.
3. **Enumerate** the DIDs at B − 1 with [List Indexed DIDs](#idx-vt-qry-3-list-indexed-dids), the same `dids`, `corporationId` and `vsAccounts`, and `At-Block-Height: B-1`, following `nextCursor`; with `schemaIds` and none of the three, skip this call. A DID of `dids` that the method does not list is resolved at step 4 without `vsId`; a 404 adds nothing.
4. **Resolve** each item with [Resolve](#idx-vt-qry-1-resolve), its `did` and `vsId`, and `At-Block-Height: B-1`, and store the results as the snapshot at B − 1, keyed by (`did`, `vsId`). When the `statistics` channel is subscribed, add `"statistics": true`, `accreditations` with every `states` value, `ecosystems` as `{ "includeArchived": true, "credentialSchemas": { "includeArchived": true } }`, and `corporation`, and keep the counters per `vsId`, from the current identifier's result: the stream updates the entries in every state and the archived ecosystems and schemas, and the corporation's `tu` only for the entry that is its `vs_id`.
5. **Apply** the buffered block messages from B on, in order, then the live ones.

The snapshot is taken at the past block B − 1 and the WebSocket delivers from B, so no change is lost or counted twice. The DIDs that `schemaIds` selects are enumerated at step 3 with [List Presented Credentials](#idx-vt-qry-4-list-presented-credentials), the ids of `schemaIds` that name a schema at B − 1, those that [Get Credential Schema](#idx-cs-qry-1-get-credential-schema) finds with `At-Block-Height: B-1`, and `credentialTrusted=false`, following `nextCursor`; none is enumerated when no id names one. The initial `service` values come from [Get Verifiable Service](#idx-vs-qry-1-get-verifiable-service) at B − 1.

With `includeIssuers`, step 4 adds the issuer set at B − 1, computed from the Resolve results as R(d) ([IDX-VT-EVAL-13]): for each relied-on credential, inferred as in the follower note above, the DID that presents it when `issuer.vsId` is that DID's `vsId`, A under [VS-REQ-4], and otherwise the current identifier (the `vid` of Get Verifiable Service) of `issuer.vsId`; each resolved in turn, until no DID is added. The mirror keys issuers by `vsId`: a rotation of an issuer changes its DID, not its entry. A mirror that serves `trusted` derives it as [IDX-VT-EVAL-13] does, from the envelopes of the issuers it follows with `includeIssuers`.

#### Resume pattern

A client with a mirror, after a disconnection:

1. Record `last_seen_block`, the last block message applied.
2. Reconnect to `/v5/verifiable-trust/subscribe`, send the same `subscribe`, buffer every block message without applying it, wait for `subscribed`, and take B = `subscribed.block`.
3. When B is above `last_seen_block` + 1, run the [List Changes](#idx-vt-qry-2-list-changes) catch-up loop with B from `fromBlock` = `last_seen_block` + 1, with the same selection, channels and `includeDepositChanges`: it applies only the blocks below B and stops when `nextFromBlock` is at or above B, or is `null` with `currentBlock` at or above B − 1. When it is `null` with `currentBlock` below B − 1, the indexer that answered is behind B − 1: the client waits `blockIntervalMs` of `ready` and lists again from `currentBlock` + 1.
4. Apply the buffered block messages above `last_seen_block`, from B on, in order, then the live ones.

An indexer that restarts from an exported genesis of a chain it has followed MUST carry across the restart all that step 2 of [Genesis and restarts](#genesis-and-restarts) keeps: the exported state holds only current identifiers and live entries, and without that history a resumed client would see results that differ from those of an indexer that followed the chain from its first genesis. An indexer seeded from an export without that history reports `history_complete` `false`.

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
[TR]: https://verana-labs.github.io/verifiable-trust-spec/#tr-trust-resolution
[VS-REQ-1]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-2]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-3]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-4]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-7]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[VS-REQ-9]: https://verana-labs.github.io/verifiable-trust-spec/#vs-req-verifiable-service-basic-requirements-and-linked-vps
[WL-VPR]: https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution
[WL-ECS]: https://verana-labs.github.io/verifiable-trust-spec/#wl-ecs-ecosystem-whitelists-and-vpr-scheme-resolution
[ECS-EC]: https://verana-labs.github.io/verifiable-trust-spec/#ecs-ec-essential-credential-schemas-ecosystem
[VS-SVC]: https://verana-labs.github.io/verifiable-trust-spec/#vs-svc-service-declaration
[CIT-3]: https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to
[VT-CRED-W3C-LINKED-VP]: https://verana-labs.github.io/verifiable-trust-spec/#vt-cred-w3c-linked-vp-w3c-vtc-linked-vp
[VT-DECL-MODE-1]: https://verana-labs.github.io/verifiable-trust-spec/#vt-decl-mode-presentation-mode-of-service-credentials
[VT-SIG-1]: https://verana-labs.github.io/verifiable-trust-spec/#vt-sig-did-methods-signatures-and-keys
[VT-SIG-2]: https://verana-labs.github.io/verifiable-trust-spec/#vt-sig-did-methods-signatures-and-keys
[VT-SIG-3]: https://verana-labs.github.io/verifiable-trust-spec/#vt-sig-did-methods-signatures-and-keys
[VT-SIG-4]: https://verana-labs.github.io/verifiable-trust-spec/#vt-sig-did-methods-signatures-and-keys
[VT-SIG-5]: https://verana-labs.github.io/verifiable-trust-spec/#vt-sig-did-methods-signatures-and-keys
[VT-SIG-10]: https://verana-labs.github.io/verifiable-trust-spec/#vt-sig-did-methods-signatures-and-keys
[VT-SIG-11]: https://verana-labs.github.io/verifiable-trust-spec/#vt-sig-did-methods-signatures-and-keys
[IDX-OPS-1]: #operation
[IDX-OPS-2]: #operation
[IDX-OPS-3]: #operation
[IDX-VT-FETCH-1]: #fetch-limits
[IDX-VT-FETCH-2]: #fetch-limits
[IDX-VT-FETCH-3]: #fetch-limits
[IDX-VT-FETCH-4]: #fetch-limits
[IDX-VT-FETCH-5]: #fetch-limits
[IDX-VT-FETCH-6]: #fetch-limits
[IDX-VT-FETCH-7]: #fetch-limits
[IDX-VT-FETCH-8]: #fetch-limits
[IDX-VT-EVAL-1]: #evaluation-inputs
[IDX-VT-EVAL-2]: #identifier-matching
[IDX-VT-EVAL-3]: #credential-evaluation
[IDX-VT-EVAL-4]: #credential-evaluation
[IDX-VT-EVAL-5]: #credential-evaluation
[IDX-VT-EVAL-6]: #credential-evaluation
[IDX-VT-EVAL-7]: #credential-evaluation
[IDX-VT-EVAL-8]: #credential-evaluation
[IDX-VT-EVAL-9]: #verifiable-service-qualification
[IDX-VT-EVAL-10]: #expiry
[IDX-VT-EVAL-11]: #re-evaluation
[IDX-VT-EVAL-12]: #re-evaluation
[IDX-VT-EVAL-13]: #re-evaluation
[IDX-VT-EVAL-14]: #credential-evaluation

### Trust Registry Query Protocol v2 methods

The Verana indexer implements the [Trust Registry Query Protocol v2](https://trustoverip.github.io/tswg-trust-registry-protocol/approved/) (TRQP v2.0), so that any relying party can ask two registry-agnostic questions about the Verana trust registry:

1. **Authorization**: *"Is this `entity_id` authorized by this `authority_id` for this `action` on this `resource`?"*
2. **Recognition**: *"Does this `authority_id` recognize that other authority `entity_id` to be authoritative for this `action` on this `resource`?"*

`authority_id` and `entity_id` are DIDs. The VPR stores no DID on a corporation or an ecosystem: each of them is identified by a [VerifiableService](https://verana-labs.github.io/verifiable-trust-vpr-spec/#verifiableservice) entry, whose `vid` is the DID. The indexer matches both identifiers against the identifier history ([Identifier History and Matching](#identifier-history-and-matching)) under a rule of this profile ([TRQP identifier matching](#trqp-identifier-matching)): only the entry whose current `vid` is the DID counts, for `authority_id` and `entity_id` alike.

Both endpoints are query views over indexed VPR state. They are PUBLIC and do not change state.

#### Verana TRQP Profile

The Verana profile of TRQP v2 is identified by the profile version `verana-trqp/spec-v5`. It fixes the action vocabulary, the resource grammar, the identifier rules and the trigger semantics of both endpoints.

| Slot | Value |
| --- | --- |
| Profile version | `verana-trqp/spec-v5` |
| Authorization actions | `issue`, `verify`, `grant_issue`, `grant_verify`, `govern` |
| Recognition actions | Same as authorization; the answer does not depend on the action |
| Resource grammar | VPR schema reference `vpr:verana:<vpr id>:cs:<n>`, `<vpr id>` = the `vpr_id` of the indexed VPR |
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

`resource` MUST match `^vpr:verana:[a-z0-9-]+:cs:[0-9]+$`. `<vpr id>` is the `vpr_id` of the indexed VPR ([Genesis and restarts](#genesis-and-restarts)) and `<n>` the id of a `CredentialSchema` entry, the reference carried by the `$id` of its JSON Schema ([Get JSON Schema](#idx-cs-qry-3-get-json-schema)). The schema determines the ecosystem: `CredentialSchema.ecosystem_id`.

##### TRQP answers and errors

A well-formed request is always answered with HTTP 200 and a boolean. When the request falls outside the profile (an action outside the enum, a resource outside the grammar or on another network, an unknown schema, an identifier that matches nothing in the slot), the answer is `false` with the `message` of the descriptor's `errors` (the derivations below name them: `resource_not_found` is `errors.resource_not_found_message`). A `false` that follows from the VPR state carries no `message`: the `verana` object shows which condition failed.

HTTP 400 is returned when the body is not a JSON object valid against the upstream request schema, when `context.time` is not an RFC 3339 UTC date-time with the `Z` designator, when `context.time` is before the genesis time, when both `context.time` and the `At-Block-Height` header are given, or when the header is invalid ([`At-Block-Height` header](#at-block-height-header)). The body is the problem details object of [Error Responses](#error-responses), as TRQP v2.0 requires Problem Details for errors.

#### [IDX-TRQP-QRY-1] TRQP Authorize

`POST /v5/trqp/v2/authorization`

Answers whether the ecosystem identified by `authority_id` authorizes the verifiable service entry identified by `entity_id` for `action` on the credential schema `resource`. Direction: ecosystem → service. The rules mirror what the VT spec requires of a holder before it accepts a credential ([CIT-3](https://verana-labs.github.io/verifiable-trust-spec/#cit-credential-issued-to)) or presents one ([PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to)), per onboarding mode of the schema, and what the node requires of a validator.

##### Authorization request

Body: the upstream authorization request.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `authority_id` | string | yes | DID of the ecosystem that controls the resource |
| `entity_id` | string | yes | DID of the verifiable service entry tested |
| `action` | string | yes | `issue`, `verify`, `grant_issue`, `grant_verify` or `govern` |
| `resource` | string | yes | `vpr:verana:<vpr id>:cs:<n>` |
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
| `credential_passes_trust_resolution` | [Resolve](#idx-vt-qry-1-resolve) of D for `vsId` = `vs.id` at H returns a `credentials[]` result with `trusted` true, whose `schemaId` is listed in `cs.verifier_credential_schema_ids` at H, and that D presents itself (no `presentedBy`); its `trusted` covers check 1 of [Credential evaluation](#credential-evaluation), the subject matching `vs.id` ([Matching per credential](#matching-per-credential)), and check 11 on its issuer ([TR-6]) |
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

Under `VERIFIER_ONBOARDING_MODE_OPEN` and `VERIFIER_ONBOARDING_MODE_CREDENTIAL`, GF acceptance is not part of `authorized`. [PRT-3](https://verana-labs.github.io/verifiable-trust-spec/#prt-presentation-requested-to) asks it of a verifier that acts under a `VERIFIER` entry or whose verification requires a `CredentialPresentation`. Under these modes a verifier acts under its entry only in the `CredentialPresentation` transaction ([MOD-AC-MSG-16](https://verana-labs.github.io/verifiable-trust-vpr-spec/#mod-ac-msg-16-record-credential-presentation)), which runs GF-CHECK-3 itself, so acceptance is asked only when the verification requires a `CredentialPresentation`, whether or not the verifier holds a `VERIFIER` entry. The indexer cannot know that from the request. `verana.gf_accepted` reports it, and a relying party whose verification requires a presentation applies it.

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
  "resource":     "vpr:verana:vna-testnet:cs:2",
  "context":      { "time": "2026-12-02T12:00:00Z" }
}
```

##### Example authorization response

```json
{
  "authority_id":   "did:web:ecs.demos.testnet.verana.network",
  "entity_id":      "did:web:helvetia-trust.demos.testnet.verana.network",
  "action":         "issue",
  "resource":       "vpr:verana:vna-testnet:cs:2",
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
  "resource":       "vpr:verana:vna-testnet:cs:3",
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

##### Recognition request

Body: the upstream recognition request.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `authority_id` | string | yes | DID of any verifiable service entry of the corporation |
| `entity_id` | string | yes | DID of the ecosystem that controls the resource |
| `action` | string | yes | One of the authorization actions |
| `resource` | string | yes | `vpr:verana:<vpr id>:cs:<n>` |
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
  "resource":     "vpr:verana:vna-testnet:cs:3",
  "context":      { "time": "2026-12-02T12:00:00Z" }
}
```

##### Example recognition response

```json
{
  "authority_id":   "did:web:vesta-anchor.demos.testnet.verana.network",
  "entity_id":      "did:web:repair-network.demos.testnet.verana.network",
  "action":         "issue",
  "resource":       "vpr:verana:vna-testnet:cs:3",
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
  "resource":       "vpr:verana:vna-testnet:cs:3",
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

##### Profile request

No parameters. `At-Block-Height` is ignored: the descriptor does not depend on chain state.

##### Profile response

HTTP 200, `Content-Type: application/json`. The body MUST be byte-identical to [`schemas/v5/trqp/profile.json`](./schemas/v5/trqp/profile.json) (`$id`: `https://verana.io/schemas/v5/trqp/profile.json`) of the version of this specification that the indexer implements (`spec_version`, [Get Version](#idx-indexer-qry-3-get-version)). Its `endpoints` and `discovery` paths are those of this section, under `/v5/trqp/v2/`.

##### Profile errors

None.
