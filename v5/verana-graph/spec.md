# Verana Graph v5 Specification

**Latest Draft:** spec v5-draft1

## Abstract

A Verana Indexer answers questions about one entry of a Verifiable Public Registry (VPR) at a time: whether a DID is a Verifiable Service, which credentials it publishes, which accreditations it holds. It lists entries by the fields of the registry. It does not search what the published credentials say, it does not rank, and it does not walk from a service to the services behind it.

**Verana Graph** is a read-only index that does. It follows one Verana Indexer and keeps, as a graph, the services registered in a VPR and what ties them together: the corporations that own them, the credentials they publish, the services that issued those credentials, the ecosystems, the credential schemas and the accreditations. It serves a search over the claims of published credentials, with filters, free text and ranking, and a small set of walks across services.

This specification defines what the graph reads from the indexer, the records it keeps, how it derives whether a service is trusted, and its public API.

## About this Document

This document assumes knowledge of the [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/) (the VT spec), of the [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/) (the VPR spec) and of the [Indexer v5 Specification](../verana-indexer/spec.md) (the indexer spec). Identifiers of the form `[TR-…]`, `[VS-REQ-…]`, `[VT-…]`, `[ECS-…]`, `[CIB-…]`, `[CIT-…]` and `[WL-…]` refer to the VT spec, `[MOD-…]` to the VPR spec, and `[IDX-…]` to the indexer spec.

It is written against:

| Reference | Version |
| --- | --- |
| VT spec v5 | commit `380736a` |
| VPR spec v5 | commit `5976ff7` |
| Indexer spec v5 | commit `3ce1f15` of this repository |

The VT commit is the one the indexer spec is written against. The VT spec has since closed its lists of DID methods, signature suites and keys ([VT-SIG], commit `e3df28e`): a proof set is verified proof by proof, and a key has an end. The indexer spec takes these rules in verana-spec#164, and this document follows it: until then [TG-TRUST-4] reads one verification method for a proof, and no date of a key.

The VT spec and the VPR spec are the source of truth. Where this document restates one of their rules, or a rule of the indexer spec on trust resolution, and differs from it, they prevail.

The graph serves nothing that the indexer serves. A client reads these from the indexer:

| Question | Where |
| --- | --- |
| Is this DID a Verifiable Service, and why | Resolve |
| The entries of the registry, by any of their fields, with their history | The list, get and history methods |
| The DIDs that publish a credential of a schema | List Presented Credentials |
| Accreditations, participations, trust deposits, statistics | The methods of each module |
| Whether an issuer or a verifier is authorized for a credential received in an exchange | The reception checks of Resolve, and TRQP |

## Conformance

As well as sections marked as non-normative, all diagrams, examples, and notes in this specification are non-normative. Everything else in this specification is normative.

The JSON Schemas published with this specification are normative for the shape of the objects of the API ([TG-SCH-1]).

The key words MAY, MUST, MUST NOT, OPTIONAL, RECOMMENDED, REQUIRED, SHOULD, and SHOULD NOT in this document are to be interpreted as described in [BCP 14](https://datatracker.ietf.org/doc/html/bcp14) [RFC2119](https://www.rfc-editor.org/rfc/rfc2119) [RFC8174](https://www.rfc-editor.org/rfc/rfc8174) when, and only when, they appear in all capitals, as shown here.

## Terminology

Terms of the VT spec, of the VPR spec and of the indexer spec keep their meaning: **Verifiable Service**, **verifiable service entry**, **corporation**, **ecosystem**, **accreditation**, **participation**, **recognized**, **transition window**. In addition:

- **graph**: the records and the relations a Verana Graph keeps, and the software that keeps them.
- **node**: one record of the graph, of a type of [TG-MODEL-1].
- **edge**: a directed relation between two nodes, of a label of [TG-MODEL-10].
- **service**: a verifiable service entry, as a node. A service is not necessarily a Verifiable Service: that is what [TG-TRUST] derives.
- **controller**: the service whose DID Document presents the Organization or Persona credential a service relies on: the service itself when its Service credential is self-issued ([VS-REQ-3]), else the issuer of its Service credential ([VS-REQ-4]).
- **own checks**: every check of a credential but the last, which asks whether its issuer is a Verifiable Service: the checks 1 to 10 of [IDX-VT-EVAL-3].
- **evaluated time**: the time at which the graph serves a query. Every derived value of an answer is judged at that time.
- **last applied block**: the highest block whose changes the graph has applied and committed.

## Overview

*This section is non-normative.*

```mermaid
flowchart LR
  VPR[VPR node] --> IDX[Verana Indexer v5]
  DOC[DID Documents and Linked VPs] --> IDX
  IDX -- change stream and Resolve --> G[Verana Graph]
  G -- search --> C[Clients]
  G -- walks --> C
  IDX -- everything else --> C
```

The indexer stores, for each service, an evaluation of its own material, and derives the rest at each response: it writes nothing for a service because another one changed ([IDX-VT-EVAL-13]). Whether a service is a Verifiable Service depends on the services that issued its credentials, as of now ([TR-6]). The graph therefore copies no verdict: it stores what each service and each credential pass on their own, keeps the issuer of each credential as an edge, and derives trust when a query is served, as the indexer does. When an issuer stops being a Verifiable Service, every service that depends on it shows it at once, with nothing recomputed. The same holds for an exclusion, a rotation or a key of an issuer, for the VTJSC of a schema and for the list of essential ecosystems: the graph reads each on the records of the party it belongs to when it answers, and reads no service again because another one changed ([TG-INGEST-9]).

## [TG-GEN] General Conventions

*These rules apply to every call of the API.*

- [TG-GEN-1] **Paths and versions.** Every path starts with `/v5/graph`. The API is not yet one of the stable interfaces of the generation: a minor version MAY change it, and `specVersion` of [TG-STATUS-1] names the version a graph implements. A client ignores a response field and a message type it does not know. A graph refuses a request field, a query parameter, a filter or a snippet group it does not know ([TG-ERR-2]), so that none is dropped without notice.
- [TG-GEN-2] **Public and read-only.** Every call is public and needs no authentication. No call changes the graph. A graph MUST allow cross-origin calls from any origin, without credentials, and MAY limit the rate of calls per address ([TG-ERR-2], `rate-limited`).
- [TG-GEN-3] **Transport and bodies.** Request and response bodies are JSON in UTF-8, with `Content-Type: application/json`; an error is `application/problem+json` ([TG-ERR-1]). A graph MUST refuse a request body larger than 64 KiB.
- [TG-GEN-4] **Values.** Values follow the [Encodings](../verana-indexer/spec.md#encodings) of the indexer spec, with field names in camel case, as the resolver payloads:

  | Value | Form |
  | --- | --- |
  | An id of the registry (`vsId`, `corporationId`, `ecosystemId`, `schemaId`, an accreditation id), a block height | A decimal string, for instance `"4861"` |
  | A datetime | An RFC 3339 string in UTC with the `Z` designator |
  | An enum of the registry or of the indexer | The name the indexer returns, verbatim, for instance `CREDENTIAL_FORMAT_W3C_JSONLD` |
  | A trust unit amount | A decimal string with 18 fractional digits |
  | A DID | The exact string, compared case-sensitively |
  | A counter (`issued`, `verified`, a number of records) | A JSON number |

- [TG-GEN-5] **Fields.** Every field this specification defines for an object is present in it: a field that has no value is `null`, and a list that has no entry is an empty list.
- [TG-GEN-6] **Current state only.** The graph answers for its last applied block and for the evaluated time. It keeps no history and accepts no `At-Block-Height` header and no time parameter. Every answer carries `atBlock`, the last applied block, and `evaluatedAtTime`.
- [TG-GEN-7] **A service in a request.** Where a call takes a service, the client gives `vsId`, or `did`. A `did` selects the service whose current identifier it is; else the service that holds it as a former identifier whose transition window is open at the evaluated time, and, when several do, the one replaced first. A DID that selects none is `not-found`.
- [TG-GEN-8] **Lists.** A paginated call takes an OPTIONAL `limit` and an OPTIONAL opaque `cursor`, and answers `nextCursor`, `null` on the last page. Offsets MUST NOT be used. A cursor is bound to the call and to the input it came from. Pages show the state of the graph when each is served: a record created meanwhile appears in a later page, and one removed meanwhile no longer appears.

## [TG-INGEST] Ingestion

- [TG-INGEST-1] **One source.** A graph builds its records from one Verana Indexer v5 and from nothing else. It does not read the chain, a DID Document, a Linked Verifiable Presentation or a credential: the indexer has fetched and verified them. The one exception is [TG-INGEST-12].
- [TG-INGEST-2] **State kept.** A graph MUST keep, across restarts, its last applied block and the time of that block. It advances them only once every change of a block is applied and committed.
- [TG-INGEST-3] **Subscription.** A graph subscribes to [Subscribe Changes](../verana-indexer/spec.md#idx-vt-sub-1-subscribe-changes) with this control message:

  ```json
  {
    "action": "subscribe",
    "channels": {
      "trust": true,
      "identifiers": true,
      "credentials": true,
      "corporation": true,
      "accreditations": true,
      "ecosystems": true,
      "presentations": true,
      "services": true,
      "statistics": true
    }
  }
  ```

  It names no DID, so it follows every pair (DID, entry) and needs no `includeIssuers`. It does not set `includeDepositChanges`: the `statistics` channel carries the trust units. It does not subscribe to the `service` channel, whose content it does not hold.
- [TG-INGEST-4] **Resolve request.** Every Resolve the graph issues has this body, and the `At-Block-Height` header set to the block it reconciles: the snapshot block of a bootstrap, or the block of the envelope. `evidence` gives the accreditations each credential rests on, the former identifiers of the DID, the verification methods of its DID Document and the one each proof was verified with, the VTJSC records of the ecosystems it identifies, and the ids in force of the list of essential ecosystems ([TG-INGEST-10]).

  ```json
  {
    "did": "<did>",
    "vsId": "<vsId>",
    "credentialClaims": true,
    "evidence": true,
    "corporation": { "governanceFramework": true },
    "accreditations": { "states": ["PENDING", "FUTURE", "ACTIVE", "BARRED", "REVOKED", "SLASHED", "EXPIRED", "WITHDRAWN", "GENESIS_REMOVED"] },
    "ecosystems": { "includeArchived": true, "governanceFramework": true, "credentialSchemas": { "includeArchived": true } },
    "services": true,
    "statistics": true
  }
  ```

- [TG-INGEST-5] **Bootstrap.** A graph with no record follows the [bootstrap pattern](../verana-indexer/spec.md#bootstrap-pattern) of the indexer spec: it subscribes and buffers the block messages from connect, takes B from the `subscribed` acknowledgement, enumerates the DIDs at B − 1 with List Indexed DIDs, reconciles each of them at B − 1 ([TG-INGEST-7]), sets its last applied block to B − 1, then applies the buffered messages from B on. Until then it answers every query with `unavailable` ([TG-ERR-2]).
- [TG-INGEST-6] **Live.** For each block message, in order, and for each envelope of it:

  | The envelope sets | The graph |
  | --- | --- |
  | `statistics` | Writes the values it carries on the records it holds, and ignores those of a record it does not hold, a participation excepted: an item of a participation the graph does not hold creates it, with the `tu` of the item, a `slashCount` of 0, and neither barred nor excluded, as the VPR creates it at its first mint. An issuer or a verifier of an `OPEN` schema holds no accreditation, so no other channel reports its participation. It issues no Resolve for that |
  | Any other channel | Reconciles the pair (`did`, `vsId`) of the envelope at that block ([TG-INGEST-7]), with one Resolve whatever the number of channels set, and no other service ([TG-INGEST-9]) |

  It does not apply the inline values of the `trust` channel ([TG-TRUST-1]). A block message with no change advances the last applied block as well. The graph reads the `ecsWhitelistFromHeight` of every block message ([TG-INGEST-10]).
- [TG-INGEST-7] **Reconciliation.** To reconcile a pair (`did`, `vsId`) at a block, the graph reads Resolve ([TG-INGEST-4]) and:

  | When `match` is | The graph |
  | --- | --- |
  | Absent: `did` is the current identifier | Replaces, in one commit, what it holds for that service by what the response states: the service and its `failure`, the verification methods of its DID Document with the block of its fetch, its endpoints, the credentials that carry no `presentedBy`, its participations, its accreditations, the corporation that owns it, the ecosystems whose `match` is `CURRENT` with their schemas, the VTJSC records of `evidence.vtjscs`, and the counters of each. For an ecosystem whose `match` is `FORMER`, it records the service as a former service of that ecosystem, with its `transitionUntil` ([TG-MODEL-5]). A record or an edge of that service that the response no longer states is removed ([TG-ACT-3]) |
  | `FORMER` | Records `did` as a former identifier of the service, with its `transitionUntil`, from `evidence.identifiers` its `replacedAt`, and the verification methods of its DID Document with the block of its fetch, and nothing else |
  | `null` | Nothing: a former identifier it has recorded keeps its `transitionUntil`, now past |

- [TG-INGEST-8] **No chasing.** A response names other services: the issuer of a credential, the controller, the validator of an accreditation. The graph MUST NOT resolve them for that: each is a DID of the indexer, reconciled at its own envelopes and at the bootstrap. A credential result that carries `presentedBy` belongs to the DID it names and is not taken from this response. An edge is written with the id of its target, whether or not the target is already a node.
- [TG-INGEST-9] **Nothing read again.** The graph reconciles a service at an envelope of that service, and never because another service changed. What a credential owes to another party, the graph derives when it answers, from the records of that party ([TG-TRUST-4], [TG-TRUST-5]): the trust of its issuer, an exclusion, a rotation and the verification methods of the DID Document of that issuer; the VTJSC of its schema, with the verification methods of the Ecosystem DID that signed it. Each party submits TriggerResolver after any change of its DID Document or of what it publishes ([VS-REQ-7], [VT-ECOSYSTEM-DIDDOC]), so the records of that party are current. The indexer derives again, when it answers, only what a follower can also derive from the record of some party ([IDX-VT-EVAL-13]): the graph derives the same, from the same records.

  One direction stays behind the indexer. A check that fails when a service is reconciled hides the checks after it, and the graph keeps that failure. When another party then repairs what made a credential fail, the indexer answers for the credential from that block, and the graph shows it as passing only at the next reconciliation of the service that presents it: it does not know the checks that the failure hid. This takes a fault that appears after the credential was published, and a reconciliation of its service while the fault is there: an Ecosystem replaces its VTJSC by a faulty one, or changes the key that signed it against [CIB-6], and repairs it later. A credential whose VTJSC is faulty from the start is refused by a holder that follows [CIT-6]; a service that publishes it anyway is in the same case. A service that is not reconciled while the fault is there is not concerned: the graph reads the fault and its repair on the records of the Ecosystem. A party that relies on a credential verifies it with the indexer ([TG-TRUST-10]).

  The creation of a schema that a VTJSC already names changes nothing by itself: the VTJSC counts once it is read again ([TR-3]).
- [TG-INGEST-10] **The list of essential ecosystems.** The graph keeps the ids in force of the list of essential ecosystems of its indexer ([WL-ECS]): `evidence.ecsWhitelist` of the Resolve response of the highest block it has read. No envelope reports a new version of that list. Each block message, and each block of List Changes, carries `ecsWhitelistFromHeight`, the first block of the version in force. A block whose `ecsWhitelistFromHeight` is later than the block the graph applied before it (its snapshot block, for the first) starts a new version. The graph applies the envelopes of that block, then, before the next block:

  1. it reads the ids in force at that block, with one Resolve of a service it holds when it has issued none at that block;
  2. it reconciles, at that block, the services that hold a credential whose kept `failure.code` is `ECOSYSTEM_NOT_WHITELISTED` and whose ecosystem is now among those ids, and no other service: the results of these credentials stopped at that check.

  An ecosystem that left the list needs no read: its essential credentials fail when the graph answers ([TG-TRUST-4]). A new version is a change of the configuration of the indexer, not of a service.
- [TG-INGEST-11] **Catch-up.** On a gap in the block messages (`block` > previous + 1) or after a disconnection, the graph follows the [resume pattern](../verana-indexer/spec.md#resume-pattern) of the indexer spec, from its last applied block + 1, with [List Changes](../verana-indexer/spec.md#idx-vt-qry-2-list-changes). It MAY reconcile each pair once, at the last block of the gap, instead of once per block: the graph keeps no intermediate state. It then applies [TG-INGEST-10] once, at that last block, when a block of the gap starts a new version of the list.
- [TG-INGEST-12] **Loads.** The first time a schema id appears, the graph reads [Get Credential Schema](../verana-indexer/spec.md#idx-cs-qry-1-get-credential-schema) once and keeps the attributes of [TG-MODEL-6]; they never change, except `archived`, which the `ecosystems` section of Resolve carries. A graph MAY fetch the documents of a governance framework, to search their text. It then follows the limits [IDX-VT-FETCH-2] to [IDX-VT-FETCH-5] of the indexer spec, checks the bytes against the `digestSri` of the document, and fetches a given `digestSri` once.

## [TG-ACT] What the Graph Holds

- [TG-ACT-1] **Presented, not proven.** The graph holds every credential a service presents, passing or not, with the reason when it fails: a service qualifies by the credentials its DID Document presents, whether or not they pass ([VS-REQ-2]). The presence of a credential in the graph proves nothing about it.
- [TG-ACT-2] **Kept for good.** A service, a corporation, an ecosystem and a credential schema are never removed: the registry never deletes them. An archived ecosystem or schema stays reachable from what refers to it.
- [TG-ACT-3] **Removed when gone.** A credential, a participation and a service endpoint are removed when a reconciliation no longer states them. An accreditation is never removed: the graph keeps every entry that Resolve returns, the deleted ones included, with the state and the flags the indexer returns for it ([TG-MODEL-7]). A credential that a service publishes later can rest on an entry that has ended, and an exclusion is read through it ([TG-TRUST-5]). A VTJSC record that a reconciliation no longer states is not removed: it is kept with `listed` `false` ([TG-MODEL-2]), since a credential that references it then has no VTJSC ([TG-TRUST-4]). The indexer serves the history of an entry. A reference to a record the graph does not hold is returned with its id alone ([TG-QRY-3]).
- [TG-ACT-4] **Nothing removed by time.** A credential whose `expiresAtTime` has passed stays in the graph until its service is reconciled without it: it still counts as presented ([TG-TRUST-2]) and no longer passes ([TG-TRUST-4]). A former identifier whose `transitionUntil` has passed no longer selects its service ([TG-GEN-7]), and is kept with that date ([TG-TRUST-4]).

## [TG-MODEL] Records

- [TG-MODEL-1] **Nodes.** The graph holds these nodes and no other. Each is keyed by an id of the registry, never by a DID, which a rotation changes.

  | Node | Key | Source |
  | --- | --- | --- |
  | `VerifiableService` | `vsId` | The core fields of Resolve, and its `evidence` |
  | `Corporation` | `id` | The `corporation` section |
  | `Ecosystem` | `id` | The `ecosystems` section |
  | `CredentialSchema` | `id` | The `ecosystems` section, and Get Credential Schema |
  | `Credential` | (`vsId` of the service that presents it, `id`) | `credentials` |
  | `Participation` | (`vsId`, `schemaId`, `role`) | `statistics.participations` |
  | `Accreditation` | `id` | The `accreditations` section |
  | `ServiceEndpoint` | (`vsId`, `id` of the service entry) | The `services` section |

  Each node and each edge also records the block of the reconciliation that last wrote it.

- [TG-MODEL-2] **`VerifiableService`.**

  | Field | Type | Content |
  | --- | --- | --- |
  | `vsId` | string | Key |
  | `did` | string | Its current identifier, a DID or another URI |
  | `formerDids` | array | `did`, `replacedAt`, `transitionUntil`, `didDocumentFetchedAtBlock` and `verificationMethods` of each former identifier recorded ([TG-INGEST-7]), kept after its window has closed |
  | `didDocumentFetchedAtBlock` | string \| null | From `evidence`: the block of the fetch in force of its DID Document; `null` when none is in force |
  | `verificationMethods` | array | From `evidence`: `id` and `digestSri` of each verification method that its DID Document in force lists under `assertionMethod`; empty when none is in force |
  | `vtjscs` | array | From `evidence`: the VTJSC records of the ecosystems it identifies, each with `url`, `schemaId`, `digestSriMatches`, `issuer`, `proofFailure` and `verificationMethod`, as Resolve returns them, and `listed`: `true` while the last reconciliation of the service stated the record, `false` once one no longer did ([TG-ACT-3]). Empty for a service that never identified an ecosystem |
  | `corporationId` | string | The corporation that owns the entry, for its whole life |
  | `failure` | object \| null | The `failure` of the Resolve response: `rule` and `code` of a cause that is in no credential ([IDX-VT-EVAL-9]); `null` when there is none |
  | `issued`, `verified` | number | The credential issuances and the credential presentations recorded under the entry, as the indexer counts them |

- [TG-MODEL-3] **`Credential`.** One node per credential a service presents, essential or not. A credential that several Linked VPs of one DID Document carry is one node. A result with no `id` is keyed by its `schemaId`, its `issuer.vsId` and its `issuedAtTime`. This key is not the identity the indexer gives a credential, which is its JCS canonical form ([IDX-VT-EVAL-12]) and which Resolve does not return yet (verana-spec#164). Two results of one response that have the same key, such as a renewal that keeps the `id` of the former credential, are two credentials: the graph keeps one node for each, and adds to the key their position in `credentials`. It never merges two results, since the count of [TG-TRUST-2] reads each.

  | Field | Type | Content |
  | --- | --- | --- |
  | `id` | string \| null | The `id` of the credential |
  | `vsId` | string | The service that presents it |
  | `schemaId` | string \| null | Its credential schema, as Resolve returns it: the one its VTJSC named when the DID Document that presents it was last read ([TR-3]); `null` when unresolved |
  | `ecsKind` | enum \| null | `SERVICE`, `ORGANIZATION`, `PERSONA`, or `null` for another schema |
  | `issuerVsId` | string \| null | The entry its issuer matches; `null` when it matches none |
  | `issuerDid` | string | The issuer, as the credential names it |
  | `subject` | object \| null | From `evidence`: `did`, `vsId`, `match` and `transitionUntil` of the subject DID matched for the credential; `null` when it has no subject identifier |
  | `issuedAtTime` | timestamp \| null | As Resolve returns it |
  | `issuerAccreditationId`, `holderAccreditationId` | string \| null | From `evidence`: the `ISSUER` entry it was issued under, and the `HOLDER` entry of its subject; `null` when there is none |
  | `verificationMethod` | object \| null | From `evidence`: `id` and `digestSri` of the verification method its proof was verified with; `null` when that proof did not verify |
  | `vtjscUrl` | string \| null | From `evidence`: the address of its VTJSC (`credentialSchema.id`); `null` when it carries none |
  | `expiresAtTime` | timestamp \| null | As Resolve returns it: the end of the credential's own validity ([IDX-VT-EVAL-10]); `null` when it has none |
  | `passed` | boolean | `true` when the `trusted` of the result is `true`, or when its `failure.code` is `EXCLUDED` or `ISSUER_NOT_VS`: the credential then passed the checks 1 to 9 of [IDX-VT-EVAL-3] at the block of the reconciliation. Else `false` |
  | `failure` | object \| null | `rule` and `code` of the result when `passed` is `false`; else `null` |
  | `claims` | object | The `credentialSubject` |

- [TG-MODEL-4] **`Corporation`.**

  | Field | Type | Content |
  | --- | --- | --- |
  | `id` | string | Key |
  | `policyAddress` | string | Its account |
  | `vsId` | string | The service that identifies it (`Corporation.vs_id`) |
  | `trustDeposit` | object \| null | `tu`, `slashCount`, `barred`, `excluded` of its trust deposit; `null` when it has none |
  | `governanceFramework` | object \| null | `version`, `activeSince` and `documents` (`language`, `url`, `digestSri`) of its active version; `null` when it has published none |

- [TG-MODEL-5] **`Ecosystem`.**

  | Field | Type | Content |
  | --- | --- | --- |
  | `id` | string | Key |
  | `vsId` | string | The service that identifies it (`Ecosystem.vs_id`) |
  | `formerServices` | array | `vsId` and `transitionUntil` of each service that identified it before, recorded while a move of the ecosystem is in its window ([TG-INGEST-7]), kept after that window has closed |
  | `corporationId` | string | The corporation that controls it |
  | `archived` | boolean | |
  | `governanceFramework` | object \| null | As for a corporation |
  | `issued`, `verified` | number | Those recorded under its schemas |

- [TG-MODEL-6] **`CredentialSchema`.**

  | Field | Type | Content |
  | --- | --- | --- |
  | `id` | string | Key |
  | `ecosystemId` | string | The ecosystem that owns it |
  | `archived` | boolean | |
  | `ecsKind` | enum \| null | `SERVICE`, `ORGANIZATION`, `PERSONA`, `USER_AGENT`, `BADGE`, or `null` |
  | `title`, `description` | string \| null | Those of its JSON Schema; `null` when it has none |
  | `subjectKind`, `presentationMode`, `credentialFormat`, `credentialAnchoring` | enum | Its declaration |
  | `issuerOnboardingMode`, `verifierOnboardingMode`, `holderOnboardingMode` | enum | Its onboarding modes |
  | `jsonSchemaId` | string | Its reference, `vpr:verana:<vpr id>:cs:<id>` |
  | `jsonSchemaDigestSri` | string | The digest of its JSON Schema |
  | `jsonSchema` | string | The stored JSON Schema |
  | `issued`, `verified` | number | Those recorded under the schema |

- [TG-MODEL-7] **`Accreditation`.**

  | Field | Type | Content |
  | --- | --- | --- |
  | `id` | string | Key |
  | `vsId` | string | The service that holds it |
  | `schemaId`, `ecosystemId` | string | Its schema, and the ecosystem of that schema |
  | `role` | enum | `ECOSYSTEM`, `ISSUER_GRANTOR`, `ISSUER`, `VERIFIER_GRANTOR`, `VERIFIER`, `HOLDER` |
  | `validatorAccreditationId` | string \| null | The entry that validated it; `null` for a root entry |
  | `effectiveFrom`, `effectiveUntil` | timestamp \| null | Its window |
  | `accreditationState` | enum | As the indexer derives it ([Accreditation State](../verana-indexer/spec.md#accreditation-state)). A deleted entry keeps the state of its end (`REVOKED`, `SLASHED`, `WITHDRAWN`, `EXPIRED`, `GENESIS_REMOVED`). A live entry is then corrected by the clock, for which the indexer sends no envelope: one whose `effectiveUntil` has passed is `EXPIRED`, and a `FUTURE` one whose `effectiveFrom` has passed is `ACTIVE` |
  | `excludedAbove` | boolean | As the indexer derives it |
  | `issued`, `verified` | number | Those recorded under the entry |

- [TG-MODEL-8] **`Participation`.** One node per live participation of a service: the service taking part in a schema in a role. A participation can have no accreditation: an issuer or a verifier of a schema whose onboarding mode is `OPEN` has a deposit, can be slashed, and holds no entry.

  | Field | Type | Content |
  | --- | --- | --- |
  | `vsId`, `schemaId`, `role` | string, string, enum | Key |
  | `ecosystemId` | string | The ecosystem of the schema |
  | `tu` | string | The trust units of its deposit |
  | `slashCount` | number | The slashes of that deposit |
  | `barred`, `excluded` | boolean | As the indexer returns them |

- [TG-MODEL-9] **`ServiceEndpoint`.** One node per service entry of the DID Document other than `LinkedVerifiablePresentation`: `vsId`, `id`, `type` (a string or a list of strings) and `serviceEndpoint`, verbatim.
- [TG-MODEL-10] **Edges.** The graph holds these edges. Each is written with the node it starts from, and can be followed in both directions.

  | Label | From | To | Stated by |
  | --- | --- | --- | --- |
  | `OWNED_BY` | `VerifiableService` | `Corporation` | `VerifiableService.corporationId` |
  | `IDENTIFIED_BY` | `Corporation` | `VerifiableService` | `Corporation.vsId` |
  | `IDENTIFIED_BY` | `Ecosystem` | `VerifiableService` | `Ecosystem.vsId` |
  | `CONTROLS` | `Corporation` | `Ecosystem` | `Ecosystem.corporationId` |
  | `OWNS_SCHEMA` | `Ecosystem` | `CredentialSchema` | `CredentialSchema.ecosystemId` |
  | `EXPOSES` | `VerifiableService` | `ServiceEndpoint` | `ServiceEndpoint.vsId` |
  | `PRESENTS` | `VerifiableService` | `Credential` | `Credential.vsId` |
  | `ISSUED_BY` | `Credential` | `VerifiableService` | `Credential.issuerVsId` |
  | `BASED_ON` | `Credential` | `CredentialSchema` | `Credential.schemaId` |
  | `TAKES_PART` | `VerifiableService` | `Participation` | `Participation.vsId` |
  | `UNDER_SCHEMA` | `Participation` | `CredentialSchema` | `Participation.schemaId` |
  | `HOLDS` | `VerifiableService` | `Accreditation` | `Accreditation.vsId` |
  | `WITHIN` | `Accreditation` | `Participation` | `vsId`, `schemaId` and `role` of the accreditation |
  | `FOR_SCHEMA` | `Accreditation` | `CredentialSchema` | `Accreditation.schemaId` |
  | `VALIDATED_BY` | `Accreditation` | `Accreditation` | `Accreditation.validatorAccreditationId` |

  `ISSUED_BY` points to the service of the issuer, not to an accreditation: an issuer of a schema whose issuer onboarding mode is `OPEN` holds none. The accreditations of an issuer for a schema are reached through `HOLDS`.

## [TG-TRUST] Derived Trust

- [TG-TRUST-1] **Nothing copied.** The graph MUST NOT keep, nor return as given, the `trusted` of a Resolve response or of a credential result, `issuer.resolvesAsVs`, or the `expiresAtTime` of a service: each depends on other services and changes with no envelope for this one ([IDX-VT-EVAL-13]). It keeps what [TG-MODEL-2] and [TG-MODEL-3] name and derives the rest at the evaluated time T, as the indexer does at each response. This section restates [IDX-VT-EVAL-9], [IDX-VT-EVAL-10] and [IDX-VT-EVAL-13] for the records of the graph.
- [TG-TRUST-2] **Relied-on credentials.** A credential of a service is **counted** at T when all of these hold: its `ecsKind` is `SERVICE`, `ORGANIZATION` or `PERSONA`; its kept `failure.code` is neither `SUBJECT_MISMATCH` nor `SCHEMA_NOT_RESOLVED`; its subject matches at T and its VTJSC still names its schema at T (conditions 2 and 4 of [TG-TRUST-4]); and the `presentationMode` of its schema is `PRESENTATION_MODE_PUBLIC`. It is counted whether or not it passes ([VS-REQ-2]). The count is derived at T, as the indexer derives it at each block: it changes with no envelope when a window of the subject ends or when a VTJSC stops standing. A credential is **self-issued** when its `issuerVsId` is the `vsId` of the service that presents it. The trust of a service relies on two credentials:

  | Credential | Which one | Relied on, unless |
  | --- | --- | --- |
  | Service credential | The counted credential of the service whose `ecsKind` is `SERVICE` | The `failure.code` of the service at T ([TG-TRUST-3]) is `NOT_A_DID`, `DID_DOCUMENT_NOT_FETCHED`, `SERVICE_CREDENTIAL_MISSING`, `SERVICE_CREDENTIAL_NOT_UNIQUE` or `CORPORATION_MISMATCH` |
  | Identity credential | The counted credential whose `ecsKind` is `ORGANIZATION` or `PERSONA`: of the service itself when its Service credential is self-issued ([VS-REQ-3]), else of the service that issued its Service credential, its controller ([VS-REQ-4]) | The `failure` of the service at T is not `null` |

- [TG-TRUST-3] **The `failure` of a service at T.** The graph derives it for every service, from the count at T, by the steps of [IDX-VT-EVAL-9]. The first row that applies gives it:

  | # | Condition | `failure` |
  | --- | --- | --- |
  | 1 | The `failure` kept for the service ([TG-MODEL-2]) is `NOT_A_DID` or `DID_DOCUMENT_NOT_FETCHED` | That `failure`, of rule `VS-REQ-1` |
  | 2 | The service has no counted credential whose `ecsKind` is `SERVICE` | `VS-REQ-2`, `SERVICE_CREDENTIAL_MISSING` |
  | 3 | It has more than one, also when all but one fail | `VS-REQ-2`, `SERVICE_CREDENTIAL_NOT_UNIQUE` |
  | 4 | Its Service credential is self-issued, and it has no counted identity credential | `VS-REQ-3`, `IDENTITY_CREDENTIAL_MISSING` |
  | 5 | Its Service credential is self-issued, and it has more than one | `VS-REQ-3`, `IDENTITY_CREDENTIAL_NOT_UNIQUE` |
  | 6 | Its Service credential is issued by another service, and the DID it names as issuer matches no entry at T (condition 3 of [TG-TRUST-4]), or the corporation of that service is not its own | `VS-REQ-4`, `CORPORATION_MISMATCH` |
  | 7 | Its Service credential is issued by another service, and its controller has a kept `failure` of `NOT_A_DID` or `DID_DOCUMENT_NOT_FETCHED`, or no counted identity credential | `VS-REQ-4`, `IDENTITY_CREDENTIAL_MISSING` |
  | 8 | Its Service credential is issued by another service, and its controller has more than one counted identity credential | `VS-REQ-4`, `IDENTITY_CREDENTIAL_NOT_UNIQUE` |
  | 9 | Its Service credential is issued by another service, and the service itself has a counted identity credential | `VS-REQ-4`, `IDENTITY_CREDENTIAL_NOT_ALLOWED` |
  | 10 | None of these | `null` |

- [TG-TRUST-4] **Own checks at T.** A credential passes its own checks at T when all of these hold. Conditions 2 to 5 read records that change with no envelope for the credential: a window, or the records of another party, as the indexer reads them at each response ([IDX-VT-EVAL-13]); a record the graph does not hold fails none of them. Where a row gives a `code` alone, its `rule` is the one [IDX-VT-EVAL-3] gives that check. When several conditions do not hold, the `failure` is that of the earliest check, in the order of [IDX-VT-EVAL-3], as the indexer reports the first check that fails.

  | # | Condition | `failure` when it does not hold |
  | --- | --- | --- |
  | 1 | `passed` is `true` | The kept `failure` |
  | 2 | Its subject matches at T: the `match` of its `subject` is not `FORMER` with a `transitionUntil` at or before T | `code` `SUBJECT_MISMATCH` (check 1) |
  | 3 | The DID it names as issuer matches the service of `issuerVsId` at T: it is its current identifier, or a former identifier whose `transitionUntil` is after T. And, when its `verificationMethod` is not `null`, that DID still lists it ([TR-2]): its record has a `didDocumentFetchedAtBlock`, and its `verificationMethods` hold an entry with the same `id` and the same `digestSri` | `rule` `TR-10`, `code` `IDENTIFIER_NOT_MATCHED` when the DID matches no entry; else `code` `DID_DOCUMENT_NOT_FETCHED` when that DID has no DID Document in force, else `SIGNATURE_INVALID` (check 2) |
  | 4 | Its VTJSC stands (below) | As below (checks 3 and 4) |
  | 5 | The `ecsKind` of its schema is `null`, or the ecosystem of its schema is among the ids in force of the list of essential ecosystems ([TG-INGEST-10], [TR-7]) | `code` `ECOSYSTEM_NOT_WHITELISTED` (check 5) |
  | 6 | Its `expiresAtTime` is `null` or after T | `rule` `TR-2`, `code` `CREDENTIAL_EXPIRED`, whatever part of its own validity ended |
  | 7 | It is not excluded at T ([TG-TRUST-5]) | `code` `EXCLUDED`, with the rule that [TG-TRUST-5] gives (check 10) |

  The **end** of a credential is the earliest of its `expiresAtTime` and of the `transitionUntil` of each window that conditions 2 to 4 read: of its subject, of the DID it names as issuer, of the `issuer` of its VTJSC record, and of a former service of the ecosystem.

  **The VTJSC of a credential.** Condition 4 reads one record: the one whose `url` is the `vtjscUrl` of the credential, in the `vtjscs` of the service that identifies the ecosystem of its schema (`Ecosystem.vsId`). It holds for a credential that has no `vtjscUrl`. Else the first row that applies decides:

  | The record | Condition 4 |
  | --- | --- |
  | Was never stated by a reconciliation of that service | Holds. The record of no party carries this VTJSC, so what the indexer judged when it last read the DID Document that presents the credential stands ([IDX-VT-EVAL-12]) |
  | Has `listed` `false`, a `schemaId` other than that of the credential, or `digestSriMatches` `false` | Does not hold, `code` `SCHEMA_NOT_RESOLVED`. The credential has no VTJSC ([TR-3]): its VTJSC no longer names its schema, and it is not counted ([TG-TRUST-2]) |
  | Has an `issuer` that identifies the ecosystem neither now nor within a window open at T: it is not the current identifier, nor a former identifier whose `transitionUntil` is after T, of the service of `Ecosystem.vsId` or of a former service of the ecosystem whose `transitionUntil` is after T | Does not hold, `code` `VTJSC_ISSUER_MISMATCH` |
  | Has a `proofFailure` | Does not hold, with that `code` |
  | Has a `verificationMethod` that the DID of its `issuer` no longer lists, read as in condition 3 | Does not hold, `code` `DID_DOCUMENT_NOT_FETCHED` when that DID has no DID Document in force, else `VTJSC_SIGNATURE_INVALID` |
  | None of these | Holds |

- [TG-TRUST-5] **Exclusions.** A credential is excluded at T when one of these records, as the graph holds it, says so. A record the graph does not hold excludes nothing. The rule of the `failure` is `TR-9` when only the last row applies, else `TR-12` ([IDX-VT-EVAL-8]).

  | Record | Excluded when | Rule |
  | --- | --- | --- |
  | The participation of the service of `issuerVsId` under the schema of the credential, with the role `ISSUER` | `excluded` | `TR-12` |
  | The trust deposit of the corporation that owns that service | `excluded` | `TR-12` |
  | The accreditation `issuerAccreditationId`, live or deleted | `excludedAbove` | `TR-12` |
  | When `holderAccreditationId` is not `null`: that accreditation | `excludedAbove` | `TR-12` |
  | When `holderAccreditationId` is not `null`: the participation it belongs to, and the trust deposit of the corporation of the service that presents the credential | `excluded` | `TR-9` |

- [TG-TRUST-6] **A service is trusted at T.** The services a service depends on are itself and, for each service of that set, the issuers of its two relied-on credentials: the service of `issuerVsId`, which is the service itself for a self-issued credential. There is no limit of depth, and a service already in the set is not added again. A service is trusted at T when every service of that set has a `failure` of `null` at T ([TG-TRUST-3]) and two relied-on credentials that pass their own checks at T. Two services that issue each other's credentials are therefore both trusted when each passes on its own ([TR-1]).
- [TG-TRUST-7] **A credential is trusted at T** when it passes its own checks at T and its issuer is a Verifiable Service ([TR-6]):

  | Credential | Its issuer is a Verifiable Service when |
  | --- | --- |
  | A self-issued Service credential, or a self-issued Organization or Persona credential, of the service that presents it | Always: its issuer is the service under derivation ([TR-1]) |
  | Any other credential | The service of `issuerVsId` is trusted at T ([TG-TRUST-6]); for another credential the service issued to itself, that is the service itself |

  The `failure` the graph returns for a credential is that of the first condition of [TG-TRUST-4] that does not hold, else `{ "rule": "TR-6", "code": "ISSUER_NOT_VS" }` when its issuer is not a Verifiable Service. The `failure` the graph returns for a service is that of [TG-TRUST-3]: it is `null` when the reason is in a credential.
- [TG-TRUST-8] **`expiresAtTime` of a service.** It is the earliest end ([TG-TRUST-4]) of its two relied-on credentials. It is a past time when one of them has ended. It is `null` when the `failure` of the service is not `null`, and when neither has an end. It never takes the date of a credential of an issuer: it states that the trust of the service ends no later than that time, not that it lasts until then.
- [TG-TRUST-9] **Same answer everywhere.** Every value the API returns that depends on trust (the `trusted`, `failure` and `expiresAtTime` of a service or of a credential, a visibility gate, a filter, a count, a facet) is the one this section derives at the evaluated time, from the records at the last applied block: what the indexer would return for that block if its time were the evaluated time. A graph MAY compute these values ahead of a query and keep them, provided that no answer differs from that derivation.

  *Non-normative.* A graph can keep, for each service, its derived `trusted`, the earliest `expiresAtTime` among the relied-on credentials of the services it depends on, and those services. The kept value holds until that time passes, until one of those services or a service that identifies the ecosystem of one of their relied-on credentials is reconciled, or until the list of essential ecosystems changes.

- [TG-TRUST-10] **Not a verification.** The graph is for discovery. A party that relies on a service, an issuer or a credential verifies it itself, with the indexer or with its own trust resolution ([TR-1] to [TR-12]).
- [TG-TRUST-11] **Names.** The names of a service are the resolved names of the indexer ([Resolved Names](../verana-indexer/spec.md#resolved-names)), derived at T: `serviceName` is the `name` of its relied-on Service credential, `controllerName` the `legalName` or the `name` of its relied-on identity credential, and `controllerKind` the `ecsKind` of that credential. The three are returned only when the trust of the service relies on both credentials at T ([TG-TRUST-2]) and an authorized issuer of a listed ecosystem stands behind each of the two: its `passed` is `true`, conditions 2 to 5 of [TG-TRUST-4] hold at T, and the `HOLDER` entry it rests on, when it has one, has not ended at T. Otherwise the three are `null`. An expired credential, an exclusion and an issuer that is not a Verifiable Service leave the names in place, with `trusted` `false` beside them. A graph returns no name that it cannot establish: a credential whose kept `failure` hides these checks gives `null`, where the indexer may still return a name.

  The same rule decides every claim of these two credentials that the graph returns or matches as the identity of a service: the `service` and `controller` groups ([TG-FCT-10]), the filters on the claims of the Service, Organization and Persona credentials ([TG-FCT-3]), and the fields of these credentials that the free text is matched against ([TG-FCT-4]). A service that has no names is found by none of them. A client MUST NOT show a name without the `trusted` returned beside it.

## [TG-STATUS] Status and Block Progress

- [TG-STATUS-1] **Status.** `GET /v5/graph/status` answers, with HTTP 200 whatever the state of the graph:

  | Field | Type | Content |
  | --- | --- | --- |
  | `appVersion` | string | The release of the graph: a Semantic Versioning version whose major is the generation, `5` |
  | `specVersion` | string | The version of this specification it implements; the draft marked `spec v5-draftN` is `5.0.0-draft.N` |
  | `chainId` | string | `chain_id` of the indexer it follows |
  | `vprId` | string | `vpr_id` of that indexer |
  | `ready` | boolean | `true` once the bootstrap has ended ([TG-INGEST-5]) |
  | `lastAppliedBlock` | string \| null | The last applied block; `null` before the bootstrap has ended |
  | `lastAppliedTime` | timestamp \| null | The time of that block |
  | `indexerBlock` | string \| null | The last block the indexer has processed, as the graph last saw it; `null` when the indexer cannot be reached |
  | `blockIntervalMs` | number | The expected block interval, from the `ready` message of the indexer |
  | `ecosystemList` | string[] \| null | The ids of the ecosystems of the list of the graph ([TG-FCT-8]); `null` for a graph that has none |

  ```json
  {
    "appVersion": "5.0.0-rc.1",
    "specVersion": "5.0.0-draft.1",
    "chainId": "vna-testnet-2",
    "vprId": "vna-testnet",
    "ready": true,
    "lastAppliedBlock": "48210",
    "lastAppliedTime": "2026-12-15T10:02:05Z",
    "indexerBlock": "48210",
    "blockIntervalMs": 5000,
    "ecosystemList": null
  }
  ```

- [TG-STATUS-2] **Block progress.** A graph exposes a WebSocket at `/v5/graph/blocks/subscribe`, with which a client follows the last applied block. It carries no record.

  | Message | When | Fields |
  | --- | --- | --- |
  | `ready` | Once, after the upgrade | `type`, `block` (the last applied block), `blockTime`, `blockIntervalMs` |
  | `block` | Each time the last applied block advances, one message per block, in increasing order | `type`, `block`, `blockTime` |

  ```json
  { "type": "block", "block": "48211", "blockTime": "2026-12-15T10:02:10Z" }
  ```

- [TG-STATUS-3] **Forward only.** The subscription takes no parameter and replays nothing. The graph ignores what a client sends on it. After a disconnection the client connects again and reads the new `ready`.
- [TG-STATUS-4] **Liveness.** The last applied block advances at every block of the chain ([TG-INGEST-6]), so the messages are the heartbeat: a client that receives none within twice `blockIntervalMs` connects again. A graph disconnects a client that does not read its messages, and does not hold the others back for it.

## [TG-QRY] Walks

- [TG-QRY-1] **Call.** `POST /v5/graph/traverse` takes `query`, one of the names of [TG-QRY-2], `input`, and for a paginated query `limit` (1 to 1,024, 100 when absent) and `cursor`. It answers:

  | Field | Type | Content |
  | --- | --- | --- |
  | `query` | string | The name of the query |
  | `atBlock` | string | [TG-GEN-6] |
  | `evaluatedAtTime` | timestamp | [TG-GEN-6] |
  | `output` | object | As [TG-QRY-2] defines for the query |
  | `nextCursor` | string \| null | [TG-GEN-8]; `null` for a query that is not paginated |

- [TG-QRY-2] **Queries.** A graph MUST answer these queries. `service` in an input is `vsId` or `did` ([TG-GEN-7]).

  | Query | Name | Input | Output | Paginated |
  | --- | --- | --- | --- | --- |
  | `A2` | Governing chain | `service` | `service`; `corporation`, the corporation that owns it; `ecosystems`, those in which it holds an accreditation whose `accreditationState` is `ACTIVE`, each with `roles`, the roles of those accreditations | No |
  | `A5` | Presented credentials | `service`; OPTIONAL `ecsKind`, `schemaId`, `claims` | `items`: each credential the service presents, with `issuedBy`, `schema`, `ecosystem` and `claims`, which is `null` unless the input sets `claims` to `true`. Order: credential key ascending | Yes |
  | `A6` | Issued credentials | `service`; OPTIONAL `ecsKind`, `schemaId` | `items`: each credential in the graph whose issuer is the service, with `presentedBy` and `schema`. Order: `vsId` of the presenter, then credential key | Yes |
  | `A8` | Trust chain | `service` | `service`; `corporationId`; `expiresAtTime` and `failure` of the service ([TG-TRUST-3], [TG-TRUST-8]); `links` and `complete` ([TG-QRY-4]) | No |
  | `B1` | Issuer chain | `service`, `credentialId` | `credential`; `presentedBy`; `issuedBy`; `schema`; `ecosystem`; `links` and `complete` of the trust chain of the issuer ([TG-QRY-4]) | No |
  | `G1` | Validator chain | `accreditationId` | `accreditations`: the entries from the root of the tree to the given one, each with its `service`; `complete`, `false` when an entry above is one the graph does not hold, in which case the list starts with that entry, id only | No |

  A graph SHOULD also answer `F1`, Shortest path: its input is `from` and `to`, each a `type` (a node type of [TG-MODEL-1]) and an `id` (the key of the node; for a `Credential` or a `ServiceEndpoint`, `vsId` and `id`; for a `Participation`, `vsId`, `schemaId` and `role`); its output is `path`, the nodes from one to the other with the label of the edge that leads to each, or `null` when there is none. A graph that does not answer it refuses it with `unknown-query`.

  `A6` returns only credentials that services publish as Linked VPs: the graph does not know the others.

- [TG-QRY-3] **References.** A node inside an output is returned in one of these forms, or with its id alone when the graph does not hold it ([TG-ACT-3], [TG-INGEST-8]).

  | Form | Fields |
  | --- | --- |
  | Service | `vsId`, `did`, `trusted`, `serviceName`, `controllerName`, `controllerKind` |
  | Credential | `id`, `ecsKind`, `schemaId`, `issuedAtTime`, `expiresAtTime`, `trusted`, `failure` |
  | Corporation | `id`, `service` (the service that identifies it) |
  | Ecosystem | `id`, `archived`, `service` (the service that identifies it) |
  | Schema | `id`, `title` (`null` when the JSON Schema has none), `ecsKind`, `archived` |
  | Accreditation | `id`, `role`, `schemaId`, `ecosystemId`, `accreditationState`, `service` (the service that holds it) |

  `serviceName`, `controllerName` and `controllerKind` are the names of the service ([TG-TRUST-11]). The three are `null` when no authorized issuer of a listed ecosystem stands behind them: the graph never returns as a name a claim that a service only asserts about itself.

- [TG-QRY-4] **Links.** A trust chain lists the credentials a derivation relies on ([TG-TRUST-6]). Each link has `credential`, `presentedBy` and `issuedBy`. The walk starts at the service. For each service it enters, it gives the Service credential then the identity credential that service relies on ([TG-TRUST-2]), without repeating a credential, then enters the issuer of each, unless that issuer is already in the chain. It stops at the first credential that does not pass its own checks. `complete` is `true` when the walk entered every service the derivation depends on. A graph MAY stop after 32 links, with `complete` `false`.

  *Example.* `A8` for Zenith Repairs, whose Organization credential is issued by Helvetia Trust:

  ```json
  {
    "query": "A8",
    "atBlock": "48210",
    "evaluatedAtTime": "2026-12-15T10:02:07Z",
    "output": {
      "service": {
        "vsId": "7",
        "did": "did:web:zenith.demos.testnet.verana.network",
        "trusted": true,
        "serviceName": "Zenith Repairs",
        "controllerName": "Zenith Repairs",
        "controllerKind": "ORGANIZATION"
      },
      "corporationId": "4",
      "expiresAtTime": "2027-06-30T00:00:00Z",
      "failure": null,
      "links": [
        {
          "credential": { "id": "urn:uuid:5a0c1f1e-0001-4000-8000-000000000001", "ecsKind": "SERVICE", "schemaId": "1", "issuedAtTime": "2026-07-01T09:00:00Z", "expiresAtTime": null, "trusted": true, "failure": null },
          "presentedBy": { "vsId": "7", "did": "did:web:zenith.demos.testnet.verana.network", "trusted": true, "serviceName": "Zenith Repairs", "controllerName": "Zenith Repairs", "controllerKind": "ORGANIZATION" },
          "issuedBy": { "vsId": "7", "did": "did:web:zenith.demos.testnet.verana.network", "trusted": true, "serviceName": "Zenith Repairs", "controllerName": "Zenith Repairs", "controllerKind": "ORGANIZATION" }
        },
        {
          "credential": { "id": "urn:uuid:5a0c1f1e-0002-4000-8000-000000000002", "ecsKind": "ORGANIZATION", "schemaId": "2", "issuedAtTime": "2026-07-01T08:00:00Z", "expiresAtTime": "2027-06-30T00:00:00Z", "trusted": true, "failure": null },
          "presentedBy": { "vsId": "7", "did": "did:web:zenith.demos.testnet.verana.network", "trusted": true, "serviceName": "Zenith Repairs", "controllerName": "Zenith Repairs", "controllerKind": "ORGANIZATION" },
          "issuedBy": { "vsId": "6", "did": "did:web:helvetia-trust.demos.testnet.verana.network", "trusted": true, "serviceName": "Helvetia Trust", "controllerName": "Helvetia Trust", "controllerKind": "ORGANIZATION" }
        },
        {
          "credential": { "id": "urn:uuid:5a0c1f1e-0003-4000-8000-000000000003", "ecsKind": "SERVICE", "schemaId": "1", "issuedAtTime": "2026-06-01T09:00:00Z", "expiresAtTime": null, "trusted": true, "failure": null },
          "presentedBy": { "vsId": "6", "did": "did:web:helvetia-trust.demos.testnet.verana.network", "trusted": true, "serviceName": "Helvetia Trust", "controllerName": "Helvetia Trust", "controllerKind": "ORGANIZATION" },
          "issuedBy": { "vsId": "6", "did": "did:web:helvetia-trust.demos.testnet.verana.network", "trusted": true, "serviceName": "Helvetia Trust", "controllerName": "Helvetia Trust", "controllerKind": "ORGANIZATION" }
        },
        {
          "credential": { "id": "urn:uuid:5a0c1f1e-0004-4000-8000-000000000004", "ecsKind": "ORGANIZATION", "schemaId": "2", "issuedAtTime": "2026-06-01T08:00:00Z", "expiresAtTime": "2028-05-31T00:00:00Z", "trusted": true, "failure": null },
          "presentedBy": { "vsId": "6", "did": "did:web:helvetia-trust.demos.testnet.verana.network", "trusted": true, "serviceName": "Helvetia Trust", "controllerName": "Helvetia Trust", "controllerKind": "ORGANIZATION" },
          "issuedBy": { "vsId": "6", "did": "did:web:helvetia-trust.demos.testnet.verana.network", "trusted": true, "serviceName": "Helvetia Trust", "controllerName": "Helvetia Trust", "controllerKind": "ORGANIZATION" }
        }
      ],
      "complete": true
    },
    "nextCursor": null
  }
  ```

  The `expiresAtTime` of Zenith Repairs is that of its own Organization credential, not the later one of Helvetia Trust. Had the Organization credential of Helvetia Trust expired, the fourth link would have `trusted` `false` with `failure` `{ "rule": "TR-2", "code": "CREDENTIAL_EXPIRED" }`, and the second, which passes its own checks, `trusted` `false` with `failure` `{ "rule": "TR-6", "code": "ISSUER_NOT_VS" }`. The `trusted` of both services would be `false` with a `null` `failure`, and the `expiresAtTime` of Zenith Repairs would be unchanged.

## [TG-FCT] Search

- [TG-FCT-1] **Call and surfaces.** `POST /v5/graph/search` takes:

  | Field | Type | Required | Content |
  | --- | --- | --- | --- |
  | `surface` | enum | yes | `VerifiableService`, `Ecosystem`, `Corporation`, `CredentialSchema` or `ServiceEndpoint`: the type of the hits |
  | `filters` | object | no | Filter field to value ([TG-FCT-3]) |
  | `credentials` | array | no | Conditions on the credentials a service presents ([TG-FCT-3]); `VerifiableService` surface only |
  | `freeText` | string | no | [TG-FCT-5] |
  | `textScope` | object \| string | no | The ecosystems whose credentials the free text is matched in ([TG-FCT-4]) |
  | `trust` | enum | no | `TRUSTED` (default), `UNTRUSTED` or `ANY` ([TG-FCT-2]) |
  | `includeArchived` | boolean | no | Default `false` ([TG-FCT-2]) |
  | `snippet` | object | no | Group name to boolean ([TG-FCT-11]) |
  | `limit` | number | no | 1 to 200, 20 when absent |
  | `cursor` | string | no | [TG-GEN-8] |

  A credential, an accreditation and a service endpoint of another surface are never hits: they are reached from a hit, in its snippet or by a walk.

- [TG-FCT-2] **Visibility.** A hit is returned only when:

  | Surface | Gate | Lifted by |
  | --- | --- | --- |
  | `VerifiableService` | The service is trusted ([TG-TRUST-6]) | `trust`: `UNTRUSTED` returns the services that are not trusted, `ANY` both |
  | `Corporation`, `Ecosystem` | The service that identifies it is trusted | `trust`, in the same way |
  | `ServiceEndpoint` | The service that exposes it is trusted | `trust`, in the same way |
  | `Ecosystem`, `CredentialSchema` | It is not archived | `includeArchived` |

  A gate applies to the hit only. It does not apply to what a filter joins or to a text the hit carries from another record: a service that holds an accreditation under an archived schema is still found by that schema.

- [TG-FCT-3] **Filters.** A filter value is a scalar (equal), a list (any of), or an object with one operator: `eq`, `in`, `prefix`, `range` (an object with `gt`, `gte`, `lt`, `lte`), `contains`, `containsAny`. Filters combine with AND. A graph MUST accept the fields below with the operators listed, and MAY accept more. "Organization" and "Persona" name the identity credential of the service ([TG-TRUST-2]), its own or that of its controller, and "Service" its Service credential; a filter on one matches no service for which that credential cannot be determined. A filter on a claim of the Service, Organization or Persona credential matches only a service that has names ([TG-TRUST-11]).

  `VerifiableService` surface:

  | Field | Operators | Content |
  | --- | --- | --- |
  | `selfIssued` | eq | The Service credential is self-issued |
  | `serviceTypes` | contains, containsAny | The `type` values of its service endpoints |
  | `corporationId` | eq, in | The corporation that owns it |
  | `isCorporation` | eq | It identifies a corporation |
  | `isEcosystem` | eq | It identifies at least one ecosystem |
  | `ecosystemIds` | contains, containsAny | The ecosystems it identifies |
  | `service.type` | eq, in | Service `type` |
  | `service.minimumAgeRequired` | range | Service `minimumAgeRequired` |
  | `controller.kind` | eq, in | `ORGANIZATION` or `PERSONA` |
  | `controller.name` | eq, in, prefix | Organization `legalName` or Persona `name` |
  | `controller.vsId` | eq, in | The controller |
  | `organization.country` | eq, in | Organization `legalAddress.country` |
  | `organization.region` | eq, in | Organization `legalAddress.region` |
  | `organization.city` | eq, in | Organization `legalAddress.city` |
  | `organization.legalJurisdiction` | eq, in, prefix | Organization `legalJurisdiction` |
  | `organization.entityCategory` | eq, in | Organization `entityCategory` |
  | `organization.entityLegalFormCode` | eq, in | Organization `entityLegalFormCode` |
  | `organization.lei` | eq | Organization `lei` |
  | `organization.evidenceBasis` | eq, in | Organization `evidenceBasis`: what its issuer relied on |
  | `organization.registrationAuthorityId` | eq, in | Organization `registrationAuthorityId` |
  | `organization.registrationAuthorityEntityId` | eq | Organization `registrationAuthorityEntityId` |
  | `persona.controllerCountryCode` | eq, in | Persona `controllerCountryCode` |
  | `persona.controllerJurisdiction` | eq, in, prefix | Persona `controllerJurisdiction` |
  | `accreditation.ecosystemId` | eq, in | It holds an accreditation whose `accreditationState` is `ACTIVE` in that ecosystem |
  | `accreditation.schemaId` | eq, in | The same, under that schema |
  | `accreditation.role` | eq, in | The same, with that role |

  The `accreditation.*` filters given together match one and the same accreditation.

  **Conditions on credentials.** `credentials` is a list of 1 to 8 items. A service matches when, for each item, it presents a trusted credential that meets it:

  | Field | Required | Content |
  | --- | --- | --- |
  | `schemaId` | yes | The schema of the credential |
  | `issuerVsId` | no | Its issuer |
  | `claims` | no | Claim to filter value: conditions on its `credentialSubject`, all of which it meets |

  A claim is named by its path in `credentialSubject`, with `.` between levels, for instance `legalAddress.city`. The graph checks each one against the JSON Schema of the credential schema ([TG-MODEL-6]): it refuses a claim that the schema does not declare (`unknown-filter`), and an operator that does not fit the type of the claim (`invalid-request`).

  | Type of the claim | Operators |
  | --- | --- |
  | string | eq, in, prefix |
  | number | eq, in, range |
  | boolean | eq |
  | list of strings or of numbers | contains, containsAny |

  A graph MUST accept the claims a schema declares down to 4 levels. The caller chooses the schema, and with it the ecosystem whose credentials count: no standing applies ([TG-FCT-7]). Under a schema whose issuer onboarding mode is `OPEN`, anyone can issue: a caller that relies on such a credential names its issuer.

  *Example.* The services of Swiss organizations that hold an Authorized Repairer credential for one brand:

  ```json
  {
    "surface": "VerifiableService",
    "filters": { "organization.country": "CH" },
    "credentials": [
      { "schemaId": "3", "claims": { "brands": { "contains": "Zenith" } } }
    ]
  }
  ```

  Other surfaces:

  | Surface | Field | Operators | Content |
  | --- | --- | --- | --- |
  | `Ecosystem` | `corporationId` | eq, in | The corporation that controls it |
  | `Corporation` | `trustDeposit.slashCount` | range | |
  | `Corporation` | `trustDeposit.barred` | eq | |
  | `CredentialSchema` | `ecosystemId` | eq, in | |
  | `CredentialSchema` | `ecsKind` | eq, in | |
  | `CredentialSchema` | `subjectKind`, `presentationMode`, `credentialFormat`, `credentialAnchoring`, `issuerOnboardingMode`, `verifierOnboardingMode`, `holderOnboardingMode` | eq, in | Its declaration and its onboarding modes |
  | `ServiceEndpoint` | `type` | eq, in | |
  | `ServiceEndpoint` | `vsId` | eq, in | The service that exposes it |

- [TG-FCT-4] **Text searched.** The free text is matched against these fields. A graph MAY tune the weights and MUST keep their order: high above medium above low, and the text of a self-dealt credential ([TG-FCT-7]) below every other. The fields of the Service, Organization and Persona credentials are matched only for a service that has names ([TG-TRUST-11]).

  | Surface | Field | Weight |
  | --- | --- | --- |
  | `VerifiableService` | Service `name` | high |
  | `VerifiableService` | Organization `legalName`, and the strings of its `legalAddress`; Persona `name`, `description` | medium |
  | `VerifiableService` | The string values of the `claims` of each other trusted credential it presents, within the text scope | medium, multiplied by the standing of the credential ([TG-FCT-7]) |
  | `VerifiableService` | Service `description` | low |
  | `VerifiableService` | `title` and `description` of each schema under which it holds an accreditation whose `accreditationState` is `ACTIVE` | low |
  | `Ecosystem`, `Corporation` | Service `name` and the controller name of the service that identifies it | high |
  | `Ecosystem`, `Corporation` | Service `description` of that service | low |
  | `Ecosystem`, `Corporation` | The text of its governance framework documents, when the graph fetched them ([TG-INGEST-12]) | low |
  | `CredentialSchema` | `title`, `description` | high |
  | `ServiceEndpoint` | `id`, `type`, and the strings of `serviceEndpoint` | medium |

  **Text scope.** `textScope` is an object with `ecosystemIds`, `schemaIds` or both, or the string `ANY`. With an object, the claims of other credentials are matched only for the credentials of those schemas and of the schemas of those ecosystems. With `ANY`, they are matched for every ecosystem. Without `textScope`, the scope is the list of the graph when it has one ([TG-FCT-8]), else every ecosystem. The scope changes nothing for the other fields of the table.

- [TG-FCT-5] **Matching.** So that every graph returns at least the same hits for one request, those of rules 1 to 3; rules 2 and 4 let a graph add hits:

  | # | Rule |
  | --- | --- |
  | 1 | Matching ignores case, under Unicode case folding |
  | 2 | `freeText` is split into words on white space and punctuation, and each word matches a whole word of a field. A graph MAY also match the last word of `freeText` as a prefix |
  | 3 | Every word MUST match at least one field of the hit; different words can match different fields |
  | 4 | Stemming, tolerance of typing errors and synonyms are OPTIONAL: they can add hits, never remove one that rules 1 to 3 admit |
  | 5 | With no `freeText`, or an empty one, the hits are those of the filters and of the gates alone |

- [TG-FCT-6] **Ranking.** Hits are ordered by score, then by key. The score combines the match of the text ([TG-FCT-4]), weighted by the standing where it applies ([TG-FCT-7]), with the signals below; their direction is normative, their weight is not. They are signals for ordering, not facts to act on; `issued` and `verified` are totals since the origin of the registry.

  | Signal | Direction |
  | --- | --- |
  | `tu` of the trust deposit of the corporation | Raises, less than proportionally |
  | `slashCount` of that deposit | Lowers |
  | `barred` of that deposit | Lowers |
  | For an ecosystem or a schema: the number of accreditations under it whose `accreditationState` is `ACTIVE` | Raises, less than proportionally |
  | `issued` and `verified` of the service, of the ecosystem or of the schema the hit is; for a service endpoint, of the service that exposes it | Raises, less than proportionally |

- [TG-FCT-7] **Standing.** The standing of a credential that is not essential is a number from 0 to 1, by which the graph multiplies the weight of its text ([TG-FCT-4]): it says how much a claim counts, given the ecosystem it is issued under and its issuer. A graph computes it from the three signals below and from nothing else. What each counts and its direction are normative; the formula is not.

  | Signal | What is counted | Direction |
  | --- | --- | --- |
  | Identified participants of the ecosystem | Among the trusted services that hold an accreditation whose `accreditationState` is `ACTIVE` under a schema of the ecosystem, or present a trusted credential of one, and that belong neither to the corporation that controls the ecosystem nor to the corporation of the service that presents the credential: the number of distinct legal entities. A legal entity is a pair (`registrationAuthorityId`, `registrationAuthorityEntityId`) of the Organization credential of such a service. A corporation whose services are identified by a Persona credential counts once, for less than a legal entity | Raises |
  | Deposits of independent participants | The sum of the `tu` of the participations under the schemas of the ecosystem, leaving out those of the two corporations above | Raises, less than proportionally, up to a ceiling |
  | Slashes | `barred` and `slashCount` of the participation of the issuer under the schema of the credential and of the trust deposit of its corporation; and the same for the service that presents the credential | Lowers |

  A credential is **self-dealt** when the corporation of the service that presents it also owns the service of its issuer, or controls the ecosystem of its schema. Its text weighs less than any other text of [TG-FCT-4], whatever the signals say.

  Inside a text scope, whether the request gives it or the list of the graph does, the first two signals count as full: the party that chose the scope vouches for those ecosystems. The third signal and the rule on self-dealt credentials still apply.

- [TG-FCT-8] **List of the graph.** A graph MAY be set up with a list of ecosystems. It then returns it as `ecosystemList` of the status ([TG-STATUS-1]) and uses it as the text scope of a request that gives none ([TG-FCT-4]). A request can always give its own scope, or `ANY`.
- [TG-FCT-9] **Answer.**

  | Field | Type | Content |
  | --- | --- | --- |
  | `surface` | enum | The surface of the request |
  | `atBlock` | string | [TG-GEN-6] |
  | `evaluatedAtTime` | timestamp | [TG-GEN-6] |
  | `totalCount` | number | The number of hits over all pages |
  | `hits` | array | Each with `score` (number), `snippet` ([TG-FCT-10]) and `highlights` (the matched words in their context, a list of strings) |
  | `facets` | object | Filter field to a list of `value` and `count`, for each field the request filters with `eq` or `in`, a scalar and a list included, and for each claim of `credentials` filtered the same way, under the key `credentials.<position>.<claim>`. A graph MAY add fields and MAY keep only the most frequent values of each |
  | `nextCursor` | string \| null | [TG-GEN-8] |

- [TG-FCT-10] **Snippets.** A snippet has the core fields of its surface, always returned, and groups, returned as [TG-FCT-11] selects them. An empty group is `null` for an object and `[]` for a list. The `service` and `controller` groups are `null` for a service that has no names ([TG-TRUST-11]), and a field of a group is `null` when the credential does not have the claim. A group that lists records has `total`, the number of records, and `entries`, which a graph MAY cut short.

  | Surface | Core |
  | --- | --- |
  | `VerifiableService` | `vsId`, `did`, `trusted`, `isCorporation`, `isEcosystem` |
  | `Ecosystem` | `id`, `archived` |
  | `Corporation` | `id` |
  | `CredentialSchema` | `id`, `archived` |
  | `ServiceEndpoint` | `vsId`, `id`, `type`, `serviceEndpoint` |

  Groups of the `VerifiableService` surface:

  | Group | Content | Empty |
  | --- | --- | --- |
  | `service` | Of the Service credential: `selfIssued`, `name`, `type`, `description`, `logoUri`, `logoDigestSri`, `minimumAgeRequired` | `null` when it cannot be determined |
  | `controller` | Of the identity credential: `kind`, `vsId` (the controller), `name`, `logoUri` and `logoDigestSri` (those of an Organization, or `avatarUri` and `avatarDigestSri` of a Persona), `country` (`legalAddress.country`, or `controllerCountryCode`), and, `null` for a Persona, `registrationAuthorityId`, `registrationAuthorityEntityId`, `evidenceBasis` and `legalAddress`, verbatim | `null` when it cannot be determined |
  | `corporation` | `id`, and `tu`, `slashCount`, `barred`, `excluded` of its trust deposit, each `null` when the corporation has none or is not yet a node | Never |
  | `endpoints` | `id`, `type`, `serviceEndpoint` of each of its service endpoints | `[]` |
  | `ecosystems` | Each ecosystem it identifies: `id`, `archived`, and `schemas`, each with `id`, `title`, `ecsKind`, `archived` | `[]` |
  | `accreditations` | `total`, `byRole` (role to number) and `entries`, each with `id`, `role`, `schemaId`, `schemaTitle`, `ecosystemId`, `issued`, `verified`, of its accreditations whose `accreditationState` is `ACTIVE` | `total` `0` |
  | `credentials` | `total` and `entries`, each with `id`, `schemaId`, `schemaTitle`, `ecosystemId`, `issuerVsId`, `trusted`, `claims`, of the credentials it presents that are not essential | `total` `0` |
  | `statistics` | `issued`, `verified` of the service | Never |

  Groups of the other surfaces. `serviceCard` is a service as a card: `vsId`, `did`, `trusted`, and the `service` and `controller` groups above.

  | Surface | Group | Content | Empty |
  | --- | --- | --- | --- |
  | `Ecosystem` | `serviceCard` | The service that identifies it | Never |
  | `Ecosystem` | `corporation` | As the group of the same name above, for the corporation that controls it | Never |
  | `Ecosystem` | `accreditations` | `total` and `byRole` of the accreditations under its schemas whose `accreditationState` is `ACTIVE` | `total` `0` |
  | `Ecosystem` | `statistics` | `issued`, `verified` of the ecosystem | Never |
  | `Ecosystem` | `governance` | Its `governanceFramework` ([TG-MODEL-5]) | `null` |
  | `Ecosystem` | `schemas` | Each of its schemas: `id`, `title`, `ecsKind`, `archived` | `[]` |
  | `Corporation` | `serviceCard` | The service that identifies it | Never |
  | `Corporation` | `trustDeposit` | `policyAddress`, and `tu`, `slashCount`, `barred`, `excluded` | Never |
  | `Corporation` | `governance` | Its `governanceFramework` ([TG-MODEL-4]) | `null` |
  | `Corporation` | `ecosystems` | `total` and `entries`, each with `id`, `archived`, of the ecosystems it controls | `total` `0` |
  | `Corporation` | `services` | `total` and `entries`, each with `vsId`, `did`, `trusted`, of the services it owns | `total` `0` |
  | `CredentialSchema` | `schema` | `title`, `description`, `ecsKind`, `jsonSchemaId`, `jsonSchemaDigestSri` | Never |
  | `CredentialSchema` | `declaration` | `subjectKind`, `presentationMode`, `credentialFormat`, `credentialAnchoring`, `issuerOnboardingMode`, `verifierOnboardingMode`, `holderOnboardingMode` | Never |
  | `CredentialSchema` | `ecosystem` | `id`, `archived` of the ecosystem that owns it | Never |
  | `CredentialSchema` | `accreditations` | `total` and `byRole` of the accreditations under it whose `accreditationState` is `ACTIVE` | `total` `0` |
  | `CredentialSchema` | `statistics` | `issued`, `verified` of the schema | Never |
  | `CredentialSchema` | `jsonSchema` | The stored JSON Schema, as a string | Never |
  | `ServiceEndpoint` | `serviceCard` | The service that exposes it | Never |

- [TG-FCT-11] **Choice of groups.** Without `snippet`, a hit carries the default groups of its surface. With `snippet`, it carries exactly the groups whose value is `true`, and the key of every other group is absent; `{}` returns the core alone. A name that is not a group of the surface is refused with `unknown-group`, and not with `invalid-request`, although the request schema lists the groups of each surface ([TG-ERR-2]). The choice changes the hits in nothing else.

  | Surface | Default groups | Other groups |
  | --- | --- | --- |
  | `VerifiableService` | `service`, `controller`, `corporation`, `endpoints` | `ecosystems`, `accreditations`, `credentials`, `statistics` |
  | `Ecosystem` | `serviceCard`, `corporation`, `accreditations`, `statistics` | `governance`, `schemas` |
  | `Corporation` | `serviceCard`, `trustDeposit` | `governance`, `ecosystems`, `services` |
  | `CredentialSchema` | `schema`, `declaration`, `ecosystem` | `accreditations`, `statistics`, `jsonSchema` |
  | `ServiceEndpoint` | `serviceCard` | |

- [TG-FCT-12] **Untrusted content.** The claims of a credential, the names, the descriptions, the logo and avatar addresses and the service endpoints the graph returns are written by the parties that publish them. The graph returns them verbatim and vouches for none. A client MUST treat them as untrusted content.

  *Example.* The services of organizations of Bogotá whose published credentials mention baby shoes:

  ```json
  {
    "surface": "VerifiableService",
    "filters": {
      "organization.country": "CO",
      "organization.city": "Bogotá"
    },
    "freeText": "baby shoes",
    "limit": 1
  }
  ```

  ```json
  {
    "surface": "VerifiableService",
    "atBlock": "48210",
    "evaluatedAtTime": "2026-12-15T10:02:07Z",
    "totalCount": 3,
    "hits": [
      {
        "score": 12.4,
        "snippet": {
          "vsId": "31",
          "did": "did:web:pasitos.demos.testnet.verana.network",
          "trusted": true,
          "isCorporation": true,
          "isEcosystem": false,
          "service": {
            "selfIssued": true,
            "name": "Pasitos",
            "type": "Shop",
            "description": "Shoes for the first steps.",
            "logoUri": "https://pasitos.demos.testnet.verana.network/logo.png",
            "logoDigestSri": "sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC",
            "minimumAgeRequired": 0
          },
          "controller": {
            "kind": "ORGANIZATION",
            "vsId": "31",
            "name": "Pasitos SAS",
            "logoUri": "https://pasitos.demos.testnet.verana.network/logo.png",
            "logoDigestSri": "sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC",
            "country": "CO",
            "registrationAuthorityId": "RA000209",
            "registrationAuthorityEntityId": "901234567-1",
            "evidenceBasis": "VERIFIED_AGAINST_SOURCE",
            "legalAddress": { "firstAddressLine": "Calle 85 11-53", "city": "Bogotá", "region": "CO-DC", "country": "CO" }
          },
          "corporation": { "id": "18", "tu": "1200.000000000000000000", "slashCount": 0, "barred": false, "excluded": false },
          "endpoints": [
            { "id": "did:web:pasitos.demos.testnet.verana.network#didcomm", "type": "DIDCommMessaging", "serviceEndpoint": "https://pasitos.demos.testnet.verana.network/didcomm" }
          ]
        },
        "highlights": ["Baby shoes, sizes 16 to 22"]
      }
    ],
    "facets": {
      "organization.country": [{ "value": "CO", "count": 3 }],
      "organization.city": [{ "value": "Bogotá", "count": 3 }]
    },
    "nextCursor": "eyJrIjoiMzEifQ"
  }
  ```

## [TG-ERR] Errors

- [TG-ERR-1] **Form.** Every answer whose status is `400` or above carries a problem details object ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)), with `Content-Type: application/problem+json`: `type`, `urn:verana:graph:error:` followed by a code of [TG-ERR-2], which is what a client acts on; `status`, the HTTP status; `title`, a short name of the type; and `detail`, what happened this time.

  ```json
  {
    "type": "urn:verana:graph:error:unknown-filter",
    "status": 400,
    "title": "Unknown filter",
    "detail": "organization.town is not a filter of the VerifiableService surface."
  }
  ```

- [TG-ERR-2] **Types.** The list is closed for a given version of this API. An empty result is not an error.

  | Code | Status | When |
  | --- | --- | --- |
  | `invalid-request` | `400` | A body that is not JSON or does not follow its schema, an input that does not fit the query, a value with a wrong form, an operator a filter does not accept. A filter or a snippet group that is not one of the surface has its own code, below |
  | `unknown-query` | `400` | A `query` that is not one of [TG-QRY-2], or `F1` on a graph that does not answer it |
  | `unknown-filter` | `400` | A filter that is not one of the surface ([TG-FCT-3]) |
  | `unknown-group` | `400` | A snippet group that is not one of the surface ([TG-FCT-11]) |
  | `invalid-cursor` | `400` | A cursor that is malformed, or that came from another call or another input |
  | `not-found` | `404` | No such path; or the service, the credential or the accreditation of an input is not in the graph |
  | `too-large` | `413` | A request body over the limit of [TG-GEN-3] |
  | `rate-limited` | `429` | A limit of [TG-GEN-2]; `Retry-After` is set |
  | `internal` | `500` | A failure of the graph |
  | `unavailable` | `503` | The bootstrap has not ended ([TG-INGEST-5]), or the graph cannot answer now; `Retry-After` is set when it knows |

- [TG-ERR-3] **What a client does.** A client acts on `type` and never reads a meaning into `title` or `detail`. It treats a type it does not know by its status.

## [TG-SCH] Schemas

- [TG-SCH-1] **Schemas.** The shape of every object of this API is defined by the JSON Schemas of [`schemas/api.schema.json`](schemas/api.schema.json), which are normative: a body a client sends, and a body a graph returns, MUST be valid against the definition of its name. If the tables of this document differ from the schemas, the schemas prevail for the shape of an object, and this document for everything else. A body a client sends has no field the schema does not define; a body a graph returns MAY have more.

  | Definition | Object | Rule |
  | --- | --- | --- |
  | `Status` | The answer of the status call | [TG-STATUS-1] |
  | `ReadyMessage`, `BlockMessage` | The messages of the block progress subscription | [TG-STATUS-2] |
  | `TraverseRequest`, `TraverseResponse` | The body and the answer of a walk | [TG-QRY-1] |
  | `GoverningChain`, `PresentedCredentials`, `IssuedCredentials`, `TrustChain`, `IssuerChain`, `ValidatorChain`, `ShortestPath` | The output of each query | [TG-QRY-2] |
  | `ServiceRef`, `CredentialRef`, `CorporationRef`, `EcosystemRef`, `SchemaRef`, `AccreditationRef`, `Link`, `Failure` | The references, a link and a failure | [TG-QRY-3], [TG-QRY-4], [TG-TRUST-7] |
  | `SearchRequest`, `SearchResponse`, `Hit` | The body and the answer of a search | [TG-FCT-1], [TG-FCT-9] |
  | `VerifiableServiceSnippet`, `EcosystemSnippet`, `CorporationSnippet`, `CredentialSchemaSnippet`, `ServiceEndpointSnippet` | The snippet of each surface | [TG-FCT-10] |
  | `Problem` | An error | [TG-ERR-1] |
  | `RegistryId`, `DateTime`, `Decimal`, `Did`, `EcsKind`, `Role`, `AccreditationState`, `FilterValue`, `Scalar` | The forms of values | [TG-GEN-4], [TG-FCT-3] |

- [TG-SCH-2] **Source.** `schemas/api.schema.json` is generated by [`tools/generate.mjs`](tools/generate.mjs): a change is made in that script, not in the file.

## [TG-SEC] Security Considerations

- [TG-SEC-1] **What an answer is worth.** The graph is an index of public data, kept by whoever runs it. Its answers are as right as the indexer it follows and as its own derivation: a client that needs proof uses [TG-TRUST-10].
- [TG-SEC-2] **Fetches.** The only addresses a graph fetches besides its indexer are those of governance framework documents, which the parties of the registry choose. The limits of [TG-INGEST-12] apply to each of them.
- [TG-SEC-3] **Load.** A search and a walk are public and can be costly. A graph bounds what one call does: the limits of [TG-QRY-1], [TG-QRY-4] and [TG-FCT-1], the cut of [TG-FCT-10], and the rate limit of [TG-GEN-2].

## References

- [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/)
- [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/)
- [Indexer v5 Specification](../verana-indexer/spec.md)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [RFC 3339: Date and Time on the Internet: Timestamps](https://www.rfc-editor.org/rfc/rfc3339)
