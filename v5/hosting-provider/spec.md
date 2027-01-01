# Verifiable Service Hosting Provider v5 Specification

**Latest Draft:** spec v5-draft1

## Abstract

A **Verifiable Service Hosting Provider** (a hosting provider, or **provider** in this document) is a Verifiable Service that hosts Verifiable Services for others: it keeps their keys, runs their software, and operates their service accounts. This specification defines what a provider is, how a certified provider is recognized, and the interface a provider MUST offer: the one through which a Corporation finds a provider, becomes its customer, and creates, changes and closes the services the provider hosts for it, while the Corporation remains their owner in the Verifiable Public Registry (VPR).

The interface is the same for every provider, so that one client works with all of them: the Verana Frontend, a system of the customer, or an AI agent acting for the customer.

## About this Document

This document assumes knowledge of the [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/) (the VT spec) and of the [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/) (the VPR spec). Identifiers of the form `[MOD-…]` and `[GF-CHECK-…]` refer to the VPR spec; identifiers of the form `[VT-…]`, `[TR-…]`, `[ECS-…]`, `[VS-…]` refer to the VT spec.

This specification depends on those two specifications and on nothing else. The specifications of the software that uses a provider (the Verana Frontend, for one) refer to this one, never the reverse; so does the specification of any software a provider is built with.

Every hosted service belongs to a customer: the Corporation that signs in, which owns the service entry, pays for it and answers for it on the registry. A provider that holds services under its own Corporation, for instance for people who have no Corporation, is its own customer; how it gives those people access is its own matter.

## Conformance

As well as sections marked as non-normative, all authoring guidelines, diagrams, examples, and notes in this specification are non-normative. Everything else in this specification is normative.

The JSON Schemas published with this specification are normative for the shape of the objects of the API ([VSP-SCH-1]).

The key words MAY, MUST, MUST NOT, OPTIONAL, RECOMMENDED, REQUIRED, SHOULD, and SHOULD NOT in this document are to be interpreted as described in [BCP 14](https://datatracker.ietf.org/doc/html/bcp14) [RFC2119](https://www.rfc-editor.org/rfc/rfc2119) [RFC8174](https://www.rfc-editor.org/rfc/rfc8174) when, and only when, they appear in all capitals, as shown here.

## Terminology

Terms of the VPR spec and of the VT spec keep their meaning: **Corporation**, **verifiable service entry**, **VS account**, **delegate**, **Verifiable Service**. In addition:

- **provider**: a Verifiable Service that offers this API and publishes a provider credential ([VSP-CRED]).
- **customer**: a Corporation that has an account with a provider.
- **hosted service**: a Verifiable Service the provider runs for a customer: its identifier, its keys, its software and its VS account are kept by the provider.
- **client**: the software that calls this API for a person or a system of the customer.
- **registration statement**: what the provider signs to tell a client which identifier and which VS account to register ([VSP-SVC-4]).

## Overview

*This section is non-normative.*

Creating a hosted service takes two steps, because only the Corporation can register a service under its name, and only the provider can produce the identifier and the VS account of the service.

```mermaid
sequenceDiagram
    participant P as Person of the customer
    participant C as Client
    participant V as Provider
    participant R as Registry (VPR)
    P->>C: chooses an item of the catalogue
    C->>V: prepare a service (item, reference)
    V->>C: the id of the service, being prepared
    C->>V: reads the service until it is prepared
    Note over V: creates the identifier and its keys,<br/>assigns the VS account of this Corporation
    V-->>C: the service is prepared: registration statement<br/>(identifier, VS account), signed
    Note over C: verifies the statement
    C->>P: confirmation: the deposit, what the VS account may do
    P->>C: signs
    C->>R: Register Verifiable Service
    R-->>V: the entry appears (identifier, VS account, owner)
    Note over V: the three match: activates the service
    V-->>C: the service is active
```

## [VSP-REQ] What a Provider Provides

- [VSP-REQ-1] A provider is a Verifiable Service ([VS-REQ]) that meets every REQUIRED row of the table.

  | | Requirement | Defined in |
  |---|---|---|
  | REQUIRED | It publishes a provider credential, and declares its interface in its DID Document | [VSP-CRED], [VSP-DISC] |
  | REQUIRED | A signed descriptor, without authentication | [VSP-DISC-3], [VSP-DISC-4], [VSP-DISC-5] |
  | REQUIRED | Sign-in with an account of the registry | [VSP-AUTH] |
  | REQUIRED | The customer account: the acceptance of its terms, its states, its closing and its reopening | [VSP-CUST-1], [VSP-CUST-2], [VSP-CUST-4], [VSP-CUST-5], [VSP-CUST-6] |
  | REQUIRED | The catalogue | [VSP-CAT] |
  | REQUIRED | Hosted services owned by the customer: preparing, reading, changing, discarding, suspending, resuming, closing; the registration statement; activation from the registry | [VSP-SVC] |
  | REQUIRED | The events of a customer, read after a position | [VSP-EVT] |
  | OPTIONAL | Billing its customers, on its own pages | [VSP-CUST-3] |
  | OPTIONAL | A copy of the data of a service for its customer, downloadable after the closing during the retrieval period of its descriptor | [VSP-SVC-8] |
  | OPTIONAL | A next identifier for a hosted service, so that its identifier can be rotated without leaving | [VSP-SVC-16] |
  | OPTIONAL | An archive of the data of a service that leaves, and the reading of the archive of a service that arrives | [VSP-SVC-17], [VSP-SVC-18] |
  | OPTIONAL | The events as a stream of Server-Sent Events | [VSP-EVT-2] |
  | OPTIONAL | The same operations as tools for AI agents | [VSP-MCP] |

- [VSP-REQ-2] How a hosted service is administered by the people of the customer is not part of this specification: a hosted service is a Verifiable Service, reached as any other. That covers its flows, and its own credentials: the claims of its Service credential ([VS-REQ-2]) are set through the administration interface of the service, not through this API.

## [VSP-API] General Conventions

*These rules apply to every call of this API.*

- [VSP-API-1] **Base and versions.** `{base}` is the `uri` of the `serviceEndpoint` of the entry of the provider's DID Document that the client uses ([VSP-DISC-1]), without a trailing slash. Every path starts with the generation of the specifications this API belongs to: `/v5`. The API is a stable interface of that generation: once this specification is final, it stays compatible for the whole generation. A provider adds fields, optional parameters, event types and error types, and removes or changes nothing; a client ignores a field it does not know, and treats an error type it does not know by its status ([VSP-ERR-3]). A complete redesign of the API within the generation would use a new prefix (`/v5r2`).
- [VSP-API-2] **Transport and bodies.** Every call uses `https`. Request and answer bodies are JSON, encoded in UTF-8, with `Content-Type: application/json`; an error is `application/problem+json` ([VSP-ERR-1]). The signed descriptor is the one exception ([VSP-DISC-5]). A provider MUST refuse a request body larger than 64 KiB with `413`. An answer to an authenticated call MUST carry `Cache-Control: no-store`.
- [VSP-API-3] **Public and authenticated calls.** The descriptor ([VSP-DISC-5]), the catalogue ([VSP-CAT-3]) and the two calls of the sign-in ([VSP-AUTH-1]) need no token. Every other call carries the token of a session, as `Authorization: Bearer <token>`, and is refused with `401` without a valid one. A provider sets no cookie and reads none.
- [VSP-API-4] **Fields.** Field names are in camel case. Every field this specification defines for an object is present in it: a field that has no value is `null`, and a list that has no entry is an empty list. A client MUST NOT take the absence of a field for a value.
- [VSP-API-5] **Identifiers and numbers.**

  | Value | Form |
  |---|---|
  | `corporationId`, `vsId`, and any other id of the registry | The decimal digits of the number, as a string: these are 64-bit integers, which a JSON number does not carry safely. |
  | An account | The address of the account on the provider's chain, as a string. |
  | An identifier of a service | The DID, as a string. |
  | The `id` of a hosted service, of an item, a `reference`, a `cursor`, a position of an event | A string of 1 to 128 characters among letters, digits, `-`, `_` and `.`; a client treats it as opaque. |
  | An amount of the registry | An object with `denom` and `amount`, the amount in decimal digits as a string. |
  | A price | As [VSP-CAT-1] defines. |

- [VSP-API-6] **Dates and durations.** Every datetime MUST be an [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) string in UTC, with the date, the time with its seconds and the trailing `Z`; fractional seconds are OPTIONAL. Every duration MUST be a decimal number of seconds followed by `s`, for instance `"604800s"`.
- [VSP-API-7] **Text for people.** A text written for a person (the `name` and the `description` of an item, the `detail` of a cause or of an error) is one string, in one language. A client states the languages of the person with `Accept-Language`; the provider answers in the best match among the languages it supports, in English when none matches, and names the language with `Content-Language`. A client MUST NOT decide anything from such a text: codes, states and types are what it acts on.
- [VSP-API-8] **Lists.** A call that returns a list accepts two OPTIONAL query parameters: `limit`, the number of entries of one page (1 to 200, 50 when absent), and `cursor`, the cursor of the page asked for, absent on the first call. It answers an object with `items`, the entries, and `nextCursor`, the cursor of the next page, `null` on the last one. The order of a list is fixed and stated with each call. A cursor is bound to the call and the filters it came from; an entry created meanwhile appears in a later page, and one removed meanwhile no longer appears. A provider refuses a cursor it does not recognize with `400`.
- [VSP-API-9] **Cross-origin calls.** The API allows cross-origin calls from any origin: the token, not the origin, is what authorizes a call. A provider MUST answer preflight requests, allow the methods `GET`, `POST`, `PUT`, `PATCH` and `DELETE`, allow the request headers `Authorization`, `Content-Type`, `Accept`, `Accept-Language` and `Last-Event-ID`, expose the answer headers `Retry-After` and `Content-Language`, and MUST NOT allow credentials.
- [VSP-API-10] **Limits.** A provider MAY limit the rate of calls, per token and per address, within what its descriptor states ([VSP-DISC-3]). It refuses a call over the limit with `429` and a `Retry-After` header, in seconds.

## [VSP-ERR] Errors

- [VSP-ERR-1] **Form.** Every answer whose status is `400` or above carries a problem details object ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)), with `Content-Type: application/problem+json`:

  | Member | Content |
  |---|---|
  | `type` | The type of the error: `urn:verana:vsp:error:` followed by a code of [VSP-ERR-2]. It is what a client acts on. |
  | `status` | The HTTP status of the answer. |
  | `title` | A short name of the type, the same for every occurrence. |
  | `detail` | What happened this time, written for the person ([VSP-API-7]). |
  | `violations` | For `invalid-content` only: a list of objects with `path`, a JSON Pointer to the field in the request body, and `message`. |
  | `state` | For `state-conflict` only: the state the service or the account is in. |
  | `reasons` | For `causes-hold` and `payment-required` only: the causes that hold, each with its `code` and its `detail` and, for `SERVICES_OPEN`, `services`, the ids of the services concerned ([VSP-SVC-14], [VSP-CUST-6]). |

  ```json
  {
    "type": "urn:verana:vsp:error:payment-required",
    "status": 402,
    "title": "Payment required",
    "detail": "The service cannot be resumed while a payment is due.",
    "reasons": [
      { "code": "PAYMENT_REQUIRED", "detail": "Invoice 2026-118 is unpaid." }
    ]
  }
  ```

- [VSP-ERR-2] **Types.** The list is closed for a given version of this API. `402` is used as commercial interfaces use it: the request is valid, and money is owed.

  | Code | Status | When |
  |---|---|---|
  | `invalid-request` | `400` | A body that is not JSON, a parameter that is unknown or has a wrong form, a cursor that is not recognized. |
  | `unauthenticated` | `401` | No token, or a token that is unknown, expired or revoked. The client signs in again. |
  | `signature-invalid` | `401` | At sign-in: the signature does not verify, or the nonce is unknown, used or expired. |
  | `not-admitted` | `403` | The account is neither a member nor a usable delegate of the Corporation ([VSP-AUTH-2]), or has ceased to be during the session. |
  | `not-allowed` | `403` | The account is admitted, and may not perform this operation ([VSP-AUTH-3]); or the provider refuses to reopen the account ([VSP-CUST-6]). |
  | `not-open` | `403` | The entry does not accept new customers, or new services ([VSP-DISC-3]). |
  | `not-found` | `404` | No such path, or no such object for the Corporation of the session. A provider answers the same for an object that belongs to another customer. |
  | `state-conflict` | `409` | The state of the service or of the account does not accept the operation ([VSP-SVC-12], [VSP-CUST-4]). |
  | `payment-required` | `402` | The operation is refused because causes hold, and a payment that is due (`PAYMENT_REQUIRED`) is one of them, alone or with others. `reasons` lists every cause. |
  | `causes-hold` | `409` | The operation is refused because causes hold, none of which is a payment that is due: a Resume, an operation on a suspended account, the closing of an account ([VSP-SVC-14], [VSP-CUST-5], [VSP-CUST-6]). |
  | `reference-conflict` | `409` | A preparation whose `reference` is held by a service of another item ([VSP-SVC-2]). |
  | `too-large` | `413` | A request body over the limit of [VSP-API-2]. |
  | `invalid-content` | `422` | A body that is well formed and whose content is refused: a field that is missing or invalid, an item that does not exist, terms that are not the ones in force, the signature of an acceptance that does not verify. |
  | `rate-limited` | `429` | A limit of [VSP-API-10]; `Retry-After` is set. |
  | `internal` | `500` | A failure of the provider. |
  | `unavailable` | `503` | The provider cannot answer now, for instance because it cannot read the registry; `Retry-After` is set when it knows. |

- [VSP-ERR-3] **What a client does.** A client acts on `type`, shows `detail` to the person, and never reads a meaning into `title` or `detail`. It treats a type it does not know by its status: `4xx` as a refusal it does not retry unchanged, `5xx` as a failure it MAY retry after a delay.

## [VSP-DISC] Discovery

- [VSP-DISC-1] **Declaration.** A provider is a Verifiable Service ([VS-REQ]). Its DID Document MUST declare the API with at least one service entry of type `VerifiableServiceHostingProvider`, whose `serviceEndpoint` is an object with two members: `uri`, an `https` base URL of the API, without a query and without a fragment; and `keys`, the public keys with which the provider signs for this entry ([VSP-DISC-4]), at least one, each a JSON Web Key ([RFC 7517](https://www.rfc-editor.org/rfc/rfc7517)). A client locates the entries by their type. A provider MAY declare several entries. Each entry is an API of its own: it has its own keys, its own descriptor, its own catalogue, with its own items and prices, its own customer accounts and its own hosted services, and every rule of this specification applies to each entry separately. What the entries of a provider share is what belongs to its identifier: its provider credential ([VSP-CRED]), and the terms and conditions and the privacy policy of its Service credential. A client shows the entries of a provider with their catalogues, and the person chooses where to create a service; the order of the entries in the DID Document carries no meaning.

  ```json
  {
    "id": "did:web:provider.example#hosting-provider",
    "type": "VerifiableServiceHostingProvider",
    "serviceEndpoint": {
      "uri": "https://provider.example/hosting",
      "keys": [
        { "kty": "OKP", "crv": "Ed25519", "x": "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" }
      ]
    }
  }
  ```

- [VSP-DISC-2] **Before using a provider.** A client MUST NOT use the API of a service whose trust resolution fails ([VS-SVC-4]), or that does not publish a provider credential the client accepts ([VSP-CRED-4]). The credential is also how providers are found: a client searches the services that publish one.
- [VSP-DISC-3] **Descriptor.** The descriptor states what no credential of the provider states: the version of the API, its options and its limits. It names neither the identifier nor the address of the API: the client knows both, since it found the address in the DID Document of the identifier. It names no chain: a provider hosts services on the chain of its provider credential ([VSP-CRED-5]), and nowhere else. That the provider is certified is read from its provider credential ([VSP-CRED-2]); its terms and conditions and its privacy policy are those of its Service credential ([ECS-SERVICE]: `termsAndConditionsUri`, `privacyPolicyUri`, each with its digest).

  | Field | Type | Content |
  |---|---|---|
  | `issuedAt` | datetime | When the provider signed this descriptor. |
  | `apiVersion` | string | The version of this API the provider implements, `major.minor`: `5.0` for this specification. The major version is the generation, as in the paths; the minor version grows when the API gains something. A client refuses a major version it does not implement. |
  | `website` | string or `null` | The `https` address of a page of the provider, for a person who wants to know more about it and about this entry; `null` when it gives none. |
  | `acceptsNewCustomers` | boolean | Whether a Corporation that is not yet a customer of this entry, or whose account is closed, can become one ([VSP-CUST-2]). |
  | `acceptsNewServices` | boolean | Whether a customer can prepare a new service at this entry ([VSP-SVC-3]). |
  | `billing.required` | boolean | Whether the provider bills its customers itself ([VSP-CUST-3]). |
  | `eventStream` | boolean | Whether the provider offers the events as a stream ([VSP-EVT-2]). |
  | `mcp` | string or `null` | The `https` address of the same operations offered as tools ([VSP-MCP]). |
  | `nextIdentifier` | boolean | Whether a customer can ask a next identifier for a hosted service ([VSP-SVC-16]). |
  | `archiveFormats` | list | The names of the formats of archive that the provider gives for a service that leaves and reads for a service that arrives ([VSP-SVC-17], [VSP-SVC-18]); empty when it offers neither. |
  | `limits.requestsPerMinute` | integer | The calls a token may make in a minute ([VSP-API-10]). |
  | `limits.preparationTime` | duration | The time a preparation may take ([VSP-SVC-3]). |
  | `limits.registrationTime` | duration | The time a prepared service waits for its registration; at least `604800s`, 7 days ([VSP-SVC-6]). |
  | `limits.closingNotice` | duration | The notice before the provider closes a suspended service; at least `2592000s`, 30 days ([VSP-SVC-15]). |
  | `limits.dataRetrieval` | duration or `null` | The period during which the data of a closed service can be downloaded, one value for all the services of the provider; `null` when it offers none ([VSP-SVC-8]). |
  | `limits.acceptanceAge` | duration | The age accepted for the `acceptedAt` of an acceptance of terms ([VSP-CUST-2]). |

  ```json
  {
    "issuedAt": "2026-12-06T18:00:00Z",
    "apiVersion": "5.0",
    "website": "https://provider.example/",
    "acceptsNewCustomers": true,
    "acceptsNewServices": true,
    "billing": { "required": true },
    "eventStream": true,
    "mcp": "https://provider.example/hosting/mcp",
    "nextIdentifier": true,
    "archiveFormats": ["vs-agent-5"],
    "limits": {
      "requestsPerMinute": 120,
      "preparationTime": "300s",
      "registrationTime": "604800s",
      "closingNotice": "2592000s",
      "dataRetrieval": "2592000s",
      "acceptanceAge": "600s"
    }
  }
  ```

  The two `accepts` fields say what the entry is open to. When `acceptsNewCustomers` is false, the provider refuses the acceptance of terms of an account that is `NEW` or `CLOSED`; when `acceptsNewServices` is false, it refuses a preparation; both with `403`, as `not-open` ([VSP-ERR-2]). Neither changes anything for the accounts and the services that exist: a customer keeps its account, and its services keep running and can be changed, suspended, resumed and closed. A client reads them to tell the person, before any act, what the entry is open to; the refusal, not the descriptor, is what decides, since a descriptor can be an hour old ([VSP-DISC-5]).
- [VSP-DISC-4] **Signature of the descriptor.** The provider signs the descriptor as a JSON Web Signature ([RFC 7515](https://www.rfc-editor.org/rfc/rfc7515)) in the compact form, whose payload is the JSON object above. Its protected header carries `alg`, the algorithm of the key, never `none`; `kid`, the JWK Thumbprint ([RFC 7638](https://www.rfc-editor.org/rfc/rfc7638), with SHA-256) of one of the keys of the entry ([VSP-DISC-1]); and `typ`, `vsp-descriptor+jws`. A provider and a client MUST support `EdDSA` with an Ed25519 key; they MAY support others. The registration statement is signed the same way ([VSP-SVC-4]). The keys of an entry sign its descriptor and its registration statements, and nothing else. They are not keys of the identifier of the provider: a provider MUST NOT list one of them among the verification methods of its DID Document, so that nothing signed with them is an assertion of the provider under the VT spec. A provider replaces a key by listing the new one beside it, and removes the former once nothing signed with it is in use: neither a descriptor that a client may still cache ([VSP-DISC-5]), nor a registration statement that is not expired ([VSP-SVC-4]).
- [VSP-DISC-5] **Reading and verifying.** `GET {base}/v5/provider`, public, returns the signed descriptor, with `Content-Type: application/jose`: it is the one answer of this API that is not JSON ([VSP-API-2]). A provider signs a new descriptor whenever its content changes; the answer MAY be cached for one hour at most. Before any other call, a client MUST check, in this order: that `kid` is the thumbprint of one of the keys of the entry it called, as the DID Document of the identifier it resolved gives them; that the signature verifies with that key; that it implements the major version of `apiVersion`. It does not use the provider when one of them fails. Errors: `rate-limited`, `unavailable`.

## [VSP-CRED] Provider Credential

- [VSP-CRED-1] A provider publishes, as a Linked Verifiable Presentation in its DID Document, a credential of a Credential Schema whose JSON Schema is the one below. A schema is recognized as a provider schema by its digest, computed as [ECS-EC] computes the digest of an essential schema (the `$id` removed, canonicalized with JCS, SHA-384). The reference digest of this draft is `sha384-YPWPpR0HIUyi67auCvtgGMwV/fSIQLpzu7FpWLeammtoRj8c+D5Kur2SZkwCXf/F`; it changes with the schema until this specification is released.

  ```json
  {
    "$id": "vpr:verana:VPR_CHAIN_ID:cs:VPR_CREDENTIAL_SCHEMA_ID",
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "title": "CertifiedHostingProviderCredential",
    "description": "Attests that a Verifiable Service is a certified Verifiable Service Hosting Provider: it hosts Verifiable Services for others and offers the interface of a Verifiable Service Hosting Provider.",
    "type": "object",
    "properties": {
      "credentialSubject": {
        "type": "object",
        "properties": {
          "id": { "type": "string", "format": "uri", "maxLength": 2048 }
        },
        "required": ["id"]
      }
    }
  }
  ```

- [VSP-CRED-2] The credential has one claim: `id`, the identifier of the provider. It states one thing: this service is a certified hosting provider.
- [VSP-CRED-3] The Credential Schema entry MUST be declared for services (`subject_kind` SERVICE), public (`presentation_mode` PUBLIC), in the W3C format, with a revocable digest (`credential_anchoring` REVOCABLE_DIGEST), and MUST NOT have open issuance: its issuers are onboarded by the ecosystem or by its grantors. The certification is valid until the `validUntil` of the credential, which a schema with a revocable digest requires ([VT-DECL-ANCHOR-4]); the credential carries no other expiration. What an issuer verifies before it issues, and the audits it requires, are stated by the governance framework of the ecosystem.
- [VSP-CRED-4] **Certified provider.** A provider is certified when the credential it publishes was issued under a provider schema of a certification programme. On a Verana network that programme is the certification programme of the Verana Foundation, which runs the ecosystem that owns the schema and accredits its issuers. A client is configured with the ecosystems it accepts provider credentials from, and presents no provider when it is configured with none. A provider MAY present several provider credentials, for instance a renewed one beside the one it replaces, or those of two programmes: a client judges each on its own, holds the provider as certified when at least one is valid and of an ecosystem it accepts, and shows every one it accepts, with its issuer, its ecosystem and its validity. The provider credential is not an Essential Credential Schema and plays no part in trust resolution.
- [VSP-CRED-5] **One chain.** The schema of a provider credential belongs to one VPR, which its identifier names (`vpr:verana:<chain id>:cs:<id>`). A provider works on that chain and on no other: every Corporation, every account and every service entry this interface names is one of that VPR. An identifier MUST NOT publish provider credentials of more than one chain: an operator that hosts services on two networks does so as two providers, each with its own identifier. No operation of this interface therefore names a chain.

## [VSP-AUTH] Sign-in

- [VSP-AUTH-1] **Exchange.** A person or a system signs in with an account of the VPR, for one Corporation, by a signature of an arbitrary message (ADR-036):
  1. the client asks for a challenge, with the account and the Corporation, and receives a `nonce` and the `audience` of the provider ([VSP-AUTH-8], challenge);
  2. the client MUST compare `audience` with the `uri` of the entry it called, as it resolved it (the same string, a trailing slash aside), and MUST NOT sign when they differ;
  3. the account signs the string `vsp-auth:<audience>:<corporationId>:<nonce>` ([VSP-AUTH-5]);
  4. the client sends the signature and receives a `token` and the `access` of the account ([VSP-AUTH-8], token).

  A session is for one account and one Corporation: a person who acts for two Corporations holds two tokens.
- [VSP-AUTH-2] **Who is admitted.** The provider admits an account that is, for the Corporation named, a member of its group, or a delegate whose authorization is not expired and whose acceptance of the governance framework of the Corporation is current or within its grace period ([GF-CHECK-2]). It verifies this through an indexer of its chain ([VSP-CRED-5]), at sign-in and at least every 60 seconds during the life of a token. A provider that cannot verify it admits nobody: it answers `503`, as `unavailable`.
- [VSP-AUTH-3] **What an account may do.** An account that is admitted MAY read everything of its Corporation. To prepare, change or close a hosted service, to accept terms, and to close the customer account, it MUST be a member of the group, or a delegate whose authorization lists `RegisterVerifiableService`. The provider asks for no act of the Corporation on the registry in order to open its customer account.
- [VSP-AUTH-4] **Nonce.** A nonce carries at least 256 bits of secure randomness, written in the characters of [VSP-API-5]. It is bound to the account and the Corporation of its challenge, lives 10 minutes at most, and is used once: the provider discards it as soon as it is presented, whether the verification then succeeds or not.
- [VSP-AUTH-5] **Signed message.** A signature of an arbitrary message, for the sign-in and for the acceptance of terms ([VSP-CUST-2]), is produced over the ADR-036 sign document below, which is what a wallet produces for `signArbitrary`:

  ```json
  {
    "account_number": "0",
    "chain_id": "",
    "fee": { "amount": [], "gas": "0" },
    "memo": "",
    "msgs": [
      {
        "type": "sign/MsgSignData",
        "value": {
          "data": "<base64 of the UTF-8 bytes of the string to sign>",
          "signer": "<the account>"
        }
      }
    ],
    "sequence": "0"
  }
  ```

  The signer writes the document as JSON with its keys sorted and no white space, hashes it with SHA-256, and signs the digest with the `secp256k1` key of the account. `pubKey` is the base64 form of the 33 bytes of the compressed public key; `signature` is the base64 form of the 64 bytes of the signature (`r` then `s`).
- [VSP-AUTH-6] **Verification.** The provider builds the string itself, from its own `audience`, the Corporation and the nonce, and never from what the client sends. It MUST refuse the exchange, as `signature-invalid`, unless: the nonce is known, not expired, and was issued for this account; the address derived from `pubKey`, in the form of its chain, is the account; and the signature verifies under `pubKey` over the sign document of that string. It then applies [VSP-AUTH-2], and refuses an account that is not admitted with `403`, as `not-admitted`.
- [VSP-AUTH-7] **Token and session.** A token carries at least 256 bits of secure randomness and is bound to the account and the Corporation of the exchange; a client presents it at the address that issued it. It lives 12 hours at most; 1 hour is RECOMMENDED. There is no renewal: when a token ends, the client signs in again. During the life of a token:
  - when the account ceases to be admitted ([VSP-AUTH-2]), the provider ends the token, and answers `403`, as `not-admitted`;
  - when what the account may do changes ([VSP-AUTH-3]), the session goes on with the new `access`, and an operation the account may no longer perform is refused with `403`, as `not-allowed`;
  - a client treats `401` as the signal to sign in again.

  A provider MUST NOT write a token in its logs. A client keeps a token in memory, and ends the session when the person leaves ([VSP-AUTH-8], sign-out).
- [VSP-AUTH-8] **Calls.**

  **Challenge.** `POST {base}/v5/auth/challenge`, public.

  ```json
  { "account": "verana1q2w3…", "corporationId": "42" }
  ```

  Answer `200`:

  ```json
  {
    "nonce": "Vt3r9m4pX0aQe7…",
    "audience": "https://provider.example/hosting",
    "expiresAt": "2026-12-06T18:40:00Z"
  }
  ```

  The provider answers any request that is well formed, whether the account is admitted or not: admission is decided at the next call. Errors: `invalid-request`, `invalid-content` (an account that is not an address of the chain, a `corporationId` that is not a number), `rate-limited`.

  **Token.** `POST {base}/v5/auth/token`, public.

  ```json
  {
    "account": "verana1q2w3…",
    "nonce": "Vt3r9m4pX0aQe7…",
    "pubKey": "A0c3…",
    "signature": "MEUC…"
  }
  ```

  Answer `200`:

  ```json
  {
    "token": "b7QxN2…",
    "expiresAt": "2026-12-06T19:30:00Z",
    "access": {
      "account": "verana1q2w3…",
      "corporationId": "42",
      "member": false,
      "delegate": true,
      "msgTypes": ["RegisterVerifiableService", "UpdateVerifiableService"]
    }
  }
  ```

  | Field of `access` | Content |
  |---|---|
  | `account`, `corporationId` | The account and the Corporation of the session. |
  | `member` | Whether the account is a member of the group of the Corporation. |
  | `delegate` | Whether the account holds a usable delegate authorization of the Corporation ([VSP-AUTH-2]). |
  | `msgTypes` | The message types of that authorization, by their names in the VPR; an empty list when `delegate` is false. |

  Errors: `invalid-request`, `signature-invalid`, `not-admitted`, `rate-limited`, `unavailable`.

  **Session.** `GET {base}/v5/auth/session`, authenticated, returns the `expiresAt` of the token and the current `access`, in the form above. Errors: `unauthenticated`, `not-admitted`.

  **Sign-out.** `DELETE {base}/v5/auth/session`, authenticated, ends the token. Answer `204`, without a body. Errors: `unauthenticated`.

## [VSP-CUST] Customer Account

- [VSP-CUST-1] **The account.** A Corporation has one customer account at an entry of a provider ([VSP-DISC-1]); it exists from the first sign-in.

  | Field | Type | Content |
  |---|---|---|
  | `corporationId` | string | The customer. |
  | `state` | string | `NEW`, `ACTIVE`, `SUSPENDED` or `CLOSED` ([VSP-CUST-4]). |
  | `reasons` | list | The causes that hold while the account is `SUSPENDED`, each with its `code` and its `detail`; empty otherwise ([VSP-CUST-4]). |
  | `terms` | object or `null` | The acceptance in force ([VSP-CUST-2]); `null` while the Corporation never accepted. |
  | `terms.digestSri` | string | The digest of the terms and conditions that were accepted. |
  | `terms.current` | boolean | Whether that digest is still the one of the provider's Service credential. |
  | `terms.acceptedAt` | datetime | The time of the acceptance, as it was signed. |
  | `terms.statement` | string | The string that was signed. |
  | `terms.account`, `terms.pubKey`, `terms.signature` | string | The account that accepted, its public key and its signature ([VSP-AUTH-5]). |
  | `billing.status` | string | `NOT_REQUIRED`: the provider does not bill. `NOT_SET`: the customer has not set up its billing. `OK`. `ACTION_REQUIRED`: the customer has something to do on the provider's pages. |
  | `billing.url` | string or `null` | The page of the provider where the customer manages its billing ([VSP-CUST-3]); `null` when the status is `NOT_REQUIRED`. |

  ```json
  {
    "corporationId": "42",
    "state": "ACTIVE",
    "reasons": [],
    "terms": {
      "digestSri": "sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC",
      "current": true,
      "acceptedAt": "2026-12-04T10:12:00Z",
      "statement": "vsp-terms:https://provider.example/hosting:42:sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC:2026-12-04T10:12:00Z",
      "account": "verana1q2w3…",
      "pubKey": "A0c3…",
      "signature": "MEUC…"
    },
    "billing": { "status": "OK", "url": "https://provider.example/billing" }
  }
  ```

- [VSP-CUST-2] **Terms.** The terms a customer accepts are the terms and conditions of the provider's Service credential, read with its privacy policy. The acceptance is a statement signed by the account that accepts, as an arbitrary message ([VSP-AUTH-5]): the string `vsp-terms:<audience>:<corporationId>:<termsAndConditionsDigestSri>:<acceptedAt>`, where `audience` is the address of the session ([VSP-AUTH-1]) and `acceptedAt` is the time of the acceptance ([VSP-API-6]). A client MUST show the document, verified against the digest, before the account signs. The provider builds the string itself, from its own `audience`, the Corporation of the session, and the digest and the time the client sends, and never from a string of the client. It refuses the acceptance, as `invalid-content`, unless: the digest is the one of its current Service credential; `acceptedAt` is not in the future and not older than the limit of its descriptor ([VSP-DISC-3]); the address derived from `pubKey` is the account of the session; and the signature verifies over that string. It keeps the statement, the public key and the signature for as long as the customer account exists, and returns them in the customer account: with the history of the registry, which shows that the account was a member or a delegate of the Corporation at that time, they are evidence either party can show to a third party. No hosted service can be prepared while the state is `NEW`. When the provider publishes a Service credential with other terms, `terms.current` becomes false, and the provider states in those terms what follows.
- [VSP-CUST-3] **Billing** takes place on the provider's own pages, at `billing.url`. A client never collects payment details: it sends the person there, in a new tab, and reads the account again when they return.
- [VSP-CUST-4] **States and transitions.** A customer account is in one of four states.

  | State | Meaning |
  |---|---|
  | `NEW` | The Corporation signed in; the terms are not accepted. The account has no service. |
  | `ACTIVE` | The terms are accepted. Services can be prepared, and run. |
  | `SUSPENDED` | The provider suspended the account. `reasons` lists the causes that hold, among `PAYMENT_REQUIRED`, `TERMS` and `OTHER` ([VSP-SVC-14]). |
  | `CLOSED` | The account is closed ([VSP-CUST-6]). It has no service other than `CLOSED` ones. |

  The permitted transitions are the following, and no other:

  | From | To | Caused by | Condition |
  |---|---|---|---|
  | (none) | `NEW` | The first sign-in of an account that is admitted ([VSP-AUTH]) | None |
  | `NEW` | `ACTIVE` | The customer: the acceptance of the terms | A valid acceptance ([VSP-CUST-2]), at an entry that accepts new customers ([VSP-DISC-3]) |
  | `ACTIVE` | `SUSPENDED` | The provider | A cause starts to hold |
  | `SUSPENDED` | `ACTIVE` | The provider | No cause holds any more |
  | `NEW`, `ACTIVE`, `SUSPENDED` | `CLOSED` | The customer: Close the account | No service is `ACTIVE` or `SUSPENDED`, and nothing is owed to the provider ([VSP-CUST-6]) |
  | `ACTIVE`, `SUSPENDED` | `CLOSED` | The provider | A cause its terms state, after it closed the services of the account |
  | `CLOSED` | `ACTIVE` | The customer: the acceptance of the terms in force | The entry accepts new customers ([VSP-DISC-3]), and the provider accepts this one ([VSP-CUST-6]) |

  Every transition is an event ([VSP-EVT-1]).
- [VSP-CUST-5] **A suspended account and its services.** The causes of a suspended account hold for each of its services: a service that is `ACTIVE` becomes `SUSPENDED` with those causes, and a service whose registration is seen meanwhile is activated, then suspended at once. While the account is `SUSPENDED`, Prepare, Change and Resume are refused, as `causes-hold` or `payment-required` ([VSP-ERR-2]), with the causes of the account; Suspend, Close, Discard, the acceptance of terms, billing and every read remain. When no cause of the account holds any more, the account returns to `ACTIVE`, and each service resumes unless another cause holds for it ([VSP-SVC-14]).
- [VSP-CUST-6] **Closing and reopening.** `POST {base}/v5/customer/close` closes the account. The provider refuses it, as `causes-hold` or `payment-required` ([VSP-ERR-2]), with the causes that prevent it: `SERVICES_OPEN`, with the services concerned, while a service is `ACTIVE` or `SUSPENDED`; `PAYMENT_REQUIRED`, while the customer owes something to the provider, which the provider determines and the customer settles on the provider's pages ([VSP-CUST-3]). When it accepts, the provider discards the services that are `PREPARING`, `PREPARED` or `FAILED`, and the account becomes `CLOSED`. Closing a service is accepted whatever is owed ([VSP-SVC-12]): a customer can always close its services, and only its account stays open until nothing is owed. Closing an account changes nothing on the registry. A closed account prepares nothing; it stays readable by its Corporation, with its closed services and its acceptances, for the retention the terms state. It reopens when the Corporation accepts the terms in force ([VSP-CUST-2]): the account becomes `ACTIVE`, unless the provider refuses the acceptance, with `403`, as `not-allowed`, and its reason in `detail`.

- [VSP-CUST-7] **Calls.** All three are authenticated; each answers the account, in the form of [VSP-CUST-1].

  **Read.** `GET {base}/v5/customer`. Accepted in every state, for every admitted account. Errors: `unauthenticated`, `not-admitted`.

  **Accept the terms.** `PUT {base}/v5/customer/terms`, for an account that may act ([VSP-AUTH-3]).

  ```json
  {
    "digestSri": "sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC",
    "acceptedAt": "2026-12-04T10:12:00Z",
    "pubKey": "A0c3…",
    "signature": "MEUC…"
  }
  ```

  Accepted in every state: from `NEW` and from `CLOSED` the account becomes `ACTIVE` ([VSP-CUST-4], [VSP-CUST-6]); in `ACTIVE` and `SUSPENDED` it records the acceptance of the terms in force. Sending again an acceptance already recorded changes nothing. Errors: `not-open`, from `NEW` and from `CLOSED`, when the entry accepts no new customer; `invalid-request`, `invalid-content` (with the field refused in `violations`), `not-allowed`, `unauthenticated`, `not-admitted`.

  **Close the account.** `POST {base}/v5/customer/close`, without a body, for an account that may act. Accepted in `NEW`, `ACTIVE` and `SUSPENDED` ([VSP-CUST-6]). Errors: `payment-required` or `causes-hold`, with the causes in `reasons`, as below; `state-conflict` when the account is already `CLOSED`; `not-allowed`, `unauthenticated`, `not-admitted`.

  ```json
  {
    "type": "urn:verana:vsp:error:causes-hold",
    "status": 409,
    "title": "Causes hold",
    "detail": "Two services are still open.",
    "reasons": [
      { "code": "SERVICES_OPEN", "detail": "Close these services first.", "services": ["svc_8c41f0", "svc_22b7aa"] }
    ]
  }
  ```

## [VSP-CAT] Catalogue

- [VSP-CAT-1] **The catalogue.** An entry has one catalogue: its `name` and its `description`, by which a person tells the entries of a provider apart ([VSP-DISC-1]), and its items. An item is what a customer chooses when it prepares a service, and it creates one hosted service ([VSP-SVC-3]).

  | Field of an item | Type | Content |
  |---|---|---|
  | `id` | string | The id of the item ([VSP-API-5]). It never changes, and is never given to another item. |
  | `name`, `description` | string | What the item is, for the person ([VSP-API-7]). |
  | `infoUrl` | string or `null` | The `https` address of a page of the provider about the item, for a person who wants to know more; `null` when it gives none. |
  | `offered` | boolean | Whether the item can be chosen for a new service. An item that is no longer offered stays readable, since services created from it name it. |
  | `price` | object or `null` | What the provider asks for the item ([VSP-CAT-2]); `null` when it states none here. |
  | `price.amount`, `price.currency` | string or `null` | An amount in decimal digits, with a point, and its currency by its ISO 4217 code; both `null` when the price cannot be stated as one amount. |
  | `price.period` | string or `null` | `ONCE`, `MONTH` or `YEAR`: how often the amount is due; `null` with a `null` amount. |
  | `price.text` | string or `null` | The price in words, when it cannot be stated as one amount, or a remark on it ([VSP-API-7]). |
  | `recommended` | object | The settings the provider recommends for the VS account of the service, which the customer confirms or changes at registration ([VSP-SVC-6]). |
  | `recommended.msgTypes` | list of strings | The message types the VS account needs, by their names in the VPR, among those a VS account may hold ([MOD-VS-MSG-1]). |
  | `recommended.spendLimit` | list of amounts | The operation budget of the VS account ([VSP-API-5]); empty when it needs none. |
  | `recommended.period` | duration or `null` | The cycle of that budget; `null` when it has none. |
  | `recommended.feeSpendLimit` | list of amounts | What the Corporation contributes to the network fees of the VS account; empty when it contributes nothing. |
  | `prerequisites` | list of strings | What the customer needs before it creates a service from this item, in words, for the person ([VSP-API-7]); a client shows them and decides nothing from them. |

  ```json
  {
    "name": "Provider Example, Europe",
    "description": "Wallets and agents hosted in the European Union.",
    "items": [
      {
        "id": "wallet-standard",
        "name": "Wallet",
        "description": "A verifiable service that holds, presents and verifies credentials for your Corporation.",
        "infoUrl": "https://provider.example/wallet",
        "offered": true,
        "price": { "amount": "9.00", "currency": "EUR", "period": "MONTH", "text": null },
        "recommended": {
          "msgTypes": ["RecordCredentialIssuance", "RecordCredentialPresentation", "TriggerResolver"],
          "spendLimit": [{ "denom": "uvna", "amount": "20000000" }],
          "period": "86400s",
          "feeSpendLimit": [{ "denom": "uvna", "amount": "2000000" }]
        },
        "prerequisites": ["An Organization credential for the service."]
      }
    ],
    "nextCursor": null
  }
  ```

- [VSP-CAT-2] **Prices.** Prices are information for the person. Nothing in this API charges a customer, and what a customer owes is settled by the terms of the provider and on its own pages ([VSP-CUST-3]).
- [VSP-CAT-3] **Calls.** Both are public. The texts are in the language asked for ([VSP-API-7]); the answers MAY be cached for one hour at most, per language.

  **Read the catalogue.** `GET {base}/v5/catalogue` returns the `name` and the `description` of the entry, and the items that are offered, as a list ([VSP-API-8]) in the order the provider chooses to present them. Errors: `invalid-request`, `rate-limited`, `unavailable`.

  **Read an item.** `GET {base}/v5/catalogue/{id}` returns one item, offered or not. Errors: `not-found`, `rate-limited`, `unavailable`.

## [VSP-SVC] Hosted Services

- [VSP-SVC-1] **The hosted service.**

  | Field | Type | Content |
  |---|---|---|
  | `id` | string | The id of the hosted service at this entry ([VSP-API-5]). |
  | `reference` | string | The value the client chose at the preparation ([VSP-SVC-2]). |
  | `item` | string | The `id` of the catalogue item ([VSP-CAT-1]). |
  | `corporationId` | string | The customer, owner of the service. |
  | `state` | string | `PREPARING`, `PREPARED`, `ACTIVE`, `SUSPENDED`, `CLOSED` or `FAILED` ([VSP-SVC-12]). |
  | `reasons` | list | The causes that hold while the service is `SUSPENDED` or `FAILED`, or `PREPARED` under an entry that does not match yet ([VSP-SVC-7]), each with its `code` and its `detail`; empty otherwise ([VSP-SVC-14]). |
  | `did` | string or `null` | The identifier of the service; `null` while `PREPARING`. |
  | `nextDid` | string or `null` | The next identifier of the service, which its entry can reserve and rotate to ([VSP-SVC-16]); `null` when it has none. |
  | `vsAccount` | string or `null` | The VS account of the service; `null` while `PREPARING`. |
  | `vsId` | string or `null` | The id of its service entry on the registry; `null` until the provider has seen the registration. |
  | `recommended` | object or `null` | The settings recommended for the VS account, in the form of [VSP-CAT-1]; `null` while `PREPARING`. |
  | `statement` | string or `null` | The registration statement ([VSP-SVC-4]), while `PREPARED`; `null` in every other state. |
  | `expiresAt` | datetime or `null` | The time after which the provider, by itself, discards the service (`PREPARED`, `FAILED`), closes it (`SUSPENDED`) or destroys its data (`CLOSED`); `null` when it plans none of these ([VSP-SVC-15]). |
  | `dataUrl` | string or `null` | The page of the provider where the customer downloads a copy of the data of the service ([VSP-SVC-8]); `null` when no copy is available. |
  | `archive` | object or `null` | The archive of the data of the service that the customer asked for ([VSP-SVC-17]); `null` when it asked for none. |
  | `import` | object or `null` | The reading of the archive that the customer gave the service ([VSP-SVC-18]); `null` when it gave none. |
  | `createdAt` | datetime | When the service was prepared. |

  ```json
  {
    "id": "svc_8c41f0",
    "reference": "0d3f9a52-6c1e-4b7a-9d55-2f0c8a3e7b11",
    "item": "wallet-standard",
    "corporationId": "42",
    "state": "PREPARED",
    "reasons": [],
    "did": "did:web:provider.example:w:8c41f0",
    "nextDid": null,
    "vsAccount": "verana1h7r…",
    "vsId": null,
    "recommended": {
      "msgTypes": ["RecordCredentialIssuance", "RecordCredentialPresentation", "TriggerResolver"],
      "spendLimit": [{ "denom": "uvna", "amount": "20000000" }],
      "period": "86400s",
      "feeSpendLimit": [{ "denom": "uvna", "amount": "2000000" }]
    },
    "statement": "eyJhbGciOiJFZERTQSIsImtpZCI6ImRpZDp3ZWI6…",
    "expiresAt": "2026-12-13T18:05:00Z",
    "dataUrl": null,
    "archive": null,
    "import": null,
    "createdAt": "2026-12-06T18:00:00Z"
  }
  ```

- [VSP-SVC-2] **Calls.** All are authenticated. Reading is open to every admitted account; every other call needs an account that may act ([VSP-AUTH-3]). The states in which each is accepted are those of [VSP-SVC-12]. Every call can also fail with `unauthenticated`, `not-admitted`, `rate-limited` and `unavailable`; those are not repeated below.

  | Operation | Call | Body | Answer |
  |---|---|---|---|
  | Prepare | `POST {base}/v5/services` | `item`, `reference` | `201` with the `id` |
  | Read | `GET {base}/v5/services/{id}` | None | `200` with the service |
  | List | `GET {base}/v5/services` | None | `200` with a list of services |
  | Change | `PATCH {base}/v5/services/{id}` | `item` | `200` with the service |
  | Discard | `DELETE {base}/v5/services/{id}` | None | `204` |
  | Suspend | `POST {base}/v5/services/{id}/suspend` | None | `200` with the service |
  | Resume | `POST {base}/v5/services/{id}/resume` | None | `200` with the service |
  | Close | `POST {base}/v5/services/{id}/close` | None | `200` with the service |
  | Prepare a next identifier | `POST {base}/v5/services/{id}/next-identifier` | None | `200` with the service |
  | Discard the next identifier | `DELETE {base}/v5/services/{id}/next-identifier` | None | `200` with the service |
  | Ask for an archive | `POST {base}/v5/services/{id}/archive` | None | `200` with the service |
  | Read an archive | `POST {base}/v5/services/{id}/import` | `source` | `200` with the service |

  **Prepare.** The body names the catalogue item, and a `reference` the client chooses, which makes a retry safe:

  ```json
  { "item": "wallet-standard", "reference": "0d3f9a52-6c1e-4b7a-9d55-2f0c8a3e7b11" }
  ```

  The answer is `201`, with a `Location` header, and the `id` and nothing else ([VSP-SVC-3]):

  ```json
  { "id": "svc_8c41f0" }
  ```

  A preparation with a `reference` that a service of the Corporation holds for the same item creates nothing: the answer is `200`, with the `id` of that service. A service holds its `reference` until it is `CLOSED`: a preparation with the `reference` of a closed service creates a new service. Errors: `invalid-request`; `invalid-content`, for an item that does not exist or is not offered; `reference-conflict`, for a `reference` that a service of another item holds; `not-open` ([VSP-DISC-3]); `state-conflict`, when the customer account is `NEW` or `CLOSED`; `causes-hold` or `payment-required`, when it is `SUSPENDED` ([VSP-CUST-5]); `not-allowed`.

  **Read.** Returns the service. Errors: `not-found`.

  **List.** Returns the services of the Corporation, closed ones included, most recent first, as a list ([VSP-API-8]). OPTIONAL filters, as query parameters: `state`, which MAY be given several times; `item`; `reference`. A `reference` can name several services, of which one at most is not closed. Errors: `invalid-request`.

  **Change.** The body names another item, to move the service to it:

  ```json
  { "item": "wallet-pro" }
  ```

  The `recommended` settings of the service may change with it; a client then offers the customer to update the VS account of the service entry on the registry, which the provider cannot do. Errors: `invalid-content`, for an item that does not exist, is not offered, or cannot follow the current one; `state-conflict`; `causes-hold` or `payment-required`, when the customer account is `SUSPENDED`; `not-found`; `not-allowed`.

  **Discard.** Nothing remains of the service. Errors: `state-conflict`, `not-found`, `not-allowed`.

  **Suspend.** The provider stops serving the service, with the cause `CUSTOMER_REQUEST` ([VSP-SVC-14]). Errors: `state-conflict`, `not-found`, `not-allowed`.

  **Resume.** The provider serves the service again, or refuses with the causes that hold ([VSP-SVC-14]). Errors: `causes-hold` or `payment-required`; `state-conflict`; `not-found`; `not-allowed`.

  **Close.** Final ([VSP-SVC-8]). Errors: `state-conflict`, `not-found`, `not-allowed`.

  **Prepare a next identifier**, **Discard the next identifier.** For a provider that offers them ([VSP-SVC-16]). Errors: `state-conflict`, `not-found`, `not-allowed`.

  **Ask for an archive.** For a provider that lists a format ([VSP-SVC-17]). Errors: `state-conflict`, `not-found`, `not-allowed`.

  **Read an archive.** For a provider that lists a format ([VSP-SVC-18]). Errors: `invalid-request`; `invalid-content`, for an address that the provider refuses; `state-conflict`; `not-found`; `not-allowed`.

  A provider that does not offer one of these four calls answers it with `not-found`.

- [VSP-SVC-3] **Preparation.** Prepare answers at once, with the `id` of the service and nothing else; the service is in the state `PREPARING`. The provider then creates the identifier of the service and its keys, and assigns a VS account to the service. It MAY share that account between several services of the same Corporation, or give a service an account of its own; a VS account never serves two Corporations ([MOD-VS-MSG-1]). It writes nothing on the registry. When the identifier, the VS account and the registration statement are ready, the service becomes `PREPARED`; a client learns it by reading the service, which it MAY poll, or by the events ([VSP-EVT-1]). A preparation MUST end, as `PREPARED` or as `FAILED`, within the time the descriptor states for it ([VSP-DISC-3]). An item creates one hosted service: the software and the components a provider runs for that service are its own matter.
- [VSP-SVC-4] **Registration statement.** The statement tells the client, under the signature of the provider, which identifier and which VS account to register, and for which Corporation. It is a JSON Web Signature in the compact form, signed as the descriptor is ([VSP-DISC-4]), with the `typ` `vsp-statement+jws`, over this object:

  | Field | Type | Content |
  |---|---|---|
  | `serviceId` | string | The `id` of the hosted service. |
  | `did` | string | The identifier to register. |
  | `vsAccount` | string | The VS account to register with it. |
  | `corporationId` | string | The Corporation that is to own the service entry. |
  | `issuedAt` | datetime | When the provider signed the statement. |
  | `expiresAt` | datetime | The `expiresAt` of the prepared service: after it, the statement MUST NOT be used. |

  ```json
  {
    "serviceId": "svc_8c41f0",
    "did": "did:web:provider.example:w:8c41f0",
    "vsAccount": "verana1h7r…",
    "corporationId": "42",
    "issuedAt": "2026-12-06T18:05:00Z",
    "expiresAt": "2026-12-13T18:05:00Z"
  }
  ```

- [VSP-SVC-5] **What the client checks** before it builds the registration: the signature of the statement, by a key of the entry it signed in at ([VSP-DISC-5]); that `serviceId`, `did` and `vsAccount` are those of the service it read; that `corporationId` is the Corporation of the session; that the statement is not expired; that no service entry holds the identifier; and that the VS account is the VS account of no service entry of another Corporation, and holds no delegate authorization of the customer. On a failure it does not register, and tells the person which check failed.
- [VSP-SVC-6] **Registration.** The customer registers the service itself: a `RegisterVerifiableService` message ([MOD-VS-MSG-1]) with the identifier and the VS account of the statement, and the VS account settings the person confirmed, starting from `recommended`. The creation fee of the identifier is paid by the customer. The message is signed by a delegate that holds the authorization for it, or carried by a proposal of the group; the `expiresAt` of a prepared service MUST leave at least 7 days, so that a proposal has the time to pass. A provider never registers a service entry for a customer, and MUST NOT ask a customer for a delegate authorization: creating the entry is the customer's own act.
- [VSP-SVC-7] **Activation.** The provider follows the registry. It activates the service when a service entry exists whose identifier is the one of the statement, whose VS account is the one of the statement, and whose owner is the customer; the service then starts. If an entry holds the identifier with another owner, the service becomes `FAILED`, with the cause `ENTRY_MISMATCH`: nothing the customer does can correct it, and the customer prepares another; it MAY discard the failed one. If the entry is owned by the customer and names another VS account, or none, the service stays `PREPARED`, with the cause `ENTRY_MISMATCH` in its `reasons`: the customer sets the VS account of the statement on the entry ([MOD-VS-MSG-2]), and the provider activates the service when it sees it there. After its `expiresAt`, the provider discards a service that is still `PREPARED` or `FAILED`.
- [VSP-SVC-8] **Closing.** Closing is final. The provider stops serving the identifier and destroys the keys of the service: a closed service cannot be recovered, and a customer that only wants to stop a service for a time suspends it. The identifier no longer resolves ([VS-REQ-1]): the trust resolution of the service fails, and with it the verification of the credentials it issued. **Data.** A provider that states a retrieval period in its descriptor ([VSP-DISC-3]) keeps the data of a closed service for that period, which is the same for all its services: the customer downloads a copy on the provider's own pages, at `dataUrl`, until the `expiresAt` of the closed service, and the provider destroys the data then. A provider that states none destroys the data at the closing. A provider MAY also offer the copy before the closing, at the same address. The service entry stays on the registry, which has no message to remove one: the client leads the customer to clear its VS account ([MOD-VS-MSG-2]), so that the provider's account can no longer sign for it.
- [VSP-SVC-9] **Rotation, and leaving.** An entry rotates only to the identifier that it reserved ([MOD-VS-MSG-2], [MOD-VS-MSG-3]). When the identifier of a service entry is rotated to an identifier that the provider does not host for the service, the entry no longer names the identifier the provider hosts. A rotation to the next identifier of the service is not such a case ([VSP-SVC-16]). A provider closes no service for that reason. Until the end of the transition window of the former identifier the service stays available, so that the exchanges under way can end ([VT-CHAN-5]). At the end of the window the provider suspends the service, with the cause `ENTRY_MISMATCH` ([VSP-SVC-14]): its keys and its data are kept, and its DID Document stays readable. The cause ends when the entry of the customer names that identifier again. The rotation leaves the former identifier as the reserved identifier of the entry, so the customer can rotate back to it at once, by a new proposal: a rotation made by mistake is undone that way, for as long as the customer neither releases that identifier nor reserves another. **Leaving.** A customer leaves a provider for another host in three steps. It reserves on its entry the identifier that the new host prepared ([VSP-SVC-18]). It puts in one proposal the rotation to that identifier and the update that names the VS account of the new host ([MOD-VS-MSG-2]): the registry executes the two together, so that the entry never names the identifier of one host with the VS account of the other. It closes the service at the provider it leaves ([VSP-SVC-8]), after it has moved its data when the two hosts exchange an archive ([VSP-SVC-17]). After that proposal the entry names neither the identifier nor the VS account of the service: the provider applies this rule until the end of the window, and not [VSP-SVC-13]. A service that the customer does not close is closed by the provider under the notice of [VSP-SVC-15], as any suspended service. A provider SHOULD set that date: a former identifier is not to be served for ever, and once the customer releases it, the registry lets another entry take the string.
- [VSP-SVC-10] **What the customer must do once.** A hosted service publishes its own Service credential by recording an issuance, which the registry refuses until the Corporation has accepted the governance framework of the ecosystem of the Service schema ([GF-CHECK-3]). A client checks this acceptance when the first service is prepared, and collects it with the registration.
- [VSP-SVC-11] **Naming the provider.** The DID Document of an active hosted service MUST name the entry of the provider that hosts it, with a service entry of type `HostingProvider` whose `serviceEndpoint` is the DID URL of that entry (its `id` in the DID Document of the provider, for instance `did:web:provider.example#hosting-provider`). A client uses it to show which provider hosts a service, and to find the API at which the service is managed; it relies on it only after the provider, under a session of the customer, lists the service among the customer's.
- [VSP-SVC-12] **States and transitions.** A hosted service is in one of six states. `CLOSED` is final.

  | State | Meaning |
  |---|---|
  | `PREPARING` | The provider is creating the identifier, its keys and the registration statement ([VSP-SVC-3]). Nothing can be registered yet. |
  | `PREPARED` | The provider holds the identifier, its keys and the VS account. The service does not run: it waits for a service entry that matches the statement ([VSP-SVC-7]), until its `expiresAt`. |
  | `ACTIVE` | The service entry matches the statement ([VSP-SVC-7]). The service runs. |
  | `SUSPENDED` | The service is not available: nothing addressed to it is answered, while its identifier still resolves ([VSP-SVC-14]). Its keys and its data are kept. `reasons` lists the causes. |
  | `CLOSED` | Final. The provider no longer serves the identifier and destroyed the keys of the service; its data can be downloaded until the end of the retrieval period, when the provider has one ([VSP-SVC-8]). |
  | `FAILED` | The provider could not prepare the service ([VSP-SVC-3]), or the identifier was registered by another owner ([VSP-SVC-7]). The service never ran. |

  The permitted transitions are the following, and no other:

  | From | To | Caused by | Condition |
  |---|---|---|---|
  | (none) | `PREPARING` | The customer: Prepare | The customer account is `ACTIVE`, and the entry accepts new services ([VSP-DISC-3]) |
  | `PREPARING` | `PREPARED` | The provider | The identifier, the VS account and the registration statement are ready |
  | `PREPARING` | `FAILED` | The provider | It could not prepare the service; the cause is `OTHER`, with its `detail` |
  | `PREPARED` | `ACTIVE` | The provider, from the registry | A service entry has the identifier, the VS account and the owner of the statement |
  | `PREPARED` | `FAILED` | The provider, from the registry | A service entry holds the identifier with another owner |
  | `PREPARING`, `PREPARED`, `FAILED` | (removed) | The customer: Discard, or the closing of its account ([VSP-CUST-6]); or the provider | For the provider: the `expiresAt` of a `PREPARED` or `FAILED` service has passed. The service no longer exists |
  | `ACTIVE` | `SUSPENDED` | The customer: Suspend; or the provider | A cause of [VSP-SVC-14] starts to hold |
  | `SUSPENDED` | `ACTIVE` | The customer: Resume; or the provider | No cause holds any more ([VSP-SVC-14]). A Resume is refused while a cause other than the customer's request holds |
  | `ACTIVE`, `SUSPENDED` | `CLOSED` | The customer: Close; or the provider | For the provider: the service is `SUSPENDED`, and its `expiresAt` has passed ([VSP-SVC-15]) |

  Read is accepted in every state; Change in `PREPARED` and `ACTIVE`; Discard in `PREPARING`, `PREPARED` and `FAILED`; Suspend in `ACTIVE`; Resume in `SUSPENDED`; Close in `ACTIVE` and `SUSPENDED`; Prepare a next identifier, Discard the next identifier and Read an archive in `ACTIVE`; Ask for an archive in `ACTIVE` and `SUSPENDED`. In any other state an operation is refused with `409`, as a `state-conflict` ([VSP-ERR-2]). A suspended customer account restricts them further ([VSP-CUST-5]). Every transition is an event ([VSP-EVT-1]).
- [VSP-SVC-13] **An entry that stops matching.** The provider keeps following the registry after the activation. When the service entry no longer names the VS account of the service, because the customer changed it or cleared it, the provider suspends the service, with the cause `ENTRY_MISMATCH`. The cause ends when the entry names that account again. A next VS account that the installation of the service prepared for it, and holds, is a VS account of the service: an entry that names it still matches, and the provider does not suspend the service for it. When the entry no longer names the identifier of the service, after a rotation, [VSP-SVC-9] applies, also when the same proposal changed the VS account.
- [VSP-SVC-14] **Suspension and its causes.** A suspended service is not available: the provider MUST answer no request addressed to it, neither from its peers nor for its administration. It MUST keep the DID Document of the service readable, with what that document links to (the credentials the service publishes, its status lists): the identifier still resolves, and the credentials the service issued can still be verified. The provider keeps, for each service, the causes for which it is suspended. A service is `SUSPENDED` while at least one cause holds, and `reasons` lists those that hold, each with a stable `code` and a `detail` written for the person. A service that is `PREPARED` under an entry that does not match yet carries the cause `ENTRY_MISMATCH` in the same way ([VSP-SVC-7]). The causes of a suspended customer account hold for each of its services ([VSP-CUST-5]).

  | Code | Cause | Ended by |
  |---|---|---|
  | `CUSTOMER_REQUEST` | The customer asked for the suspension (Suspend) | The customer: Resume |
  | `ENTRY_MISMATCH` | The service entry does not name the VS account of the service, before the activation ([VSP-SVC-7]) or after it ([VSP-SVC-13]), or no longer names its identifier, once the transition window of a rotation has ended ([VSP-SVC-9]); for a `FAILED` service, the entry has another owner ([VSP-SVC-7]) | The customer, on the registry; never for a `FAILED` service |
  | `PAYMENT_REQUIRED` | A payment is due | The customer, on the provider's pages ([VSP-CUST-3]) |
  | `TERMS` | The terms are not respected, or the terms in force are not accepted ([VSP-CUST-2]) | As the terms state |
  | `OTHER` | Another cause, stated in `detail` | As `detail` states |

  One more code appears in `reasons`, and only in the refusal to close a customer account: `SERVICES_OPEN` ([VSP-CUST-6]). It is never a cause of suspension.

  Suspend adds `CUSTOMER_REQUEST`. Resume asks the provider to serve the service again: when no other cause holds, the provider removes `CUSTOMER_REQUEST` and the service becomes `ACTIVE`; when another cause holds, it refuses the call, as `causes-hold` or `payment-required` ([VSP-ERR-2]), with the causes that hold, and nothing changes. When a cause other than `CUSTOMER_REQUEST` ends and no cause remains, the provider resumes the service by itself.
- [VSP-SVC-15] **`expiresAt`.** `expiresAt` is the time after which the provider acts by itself if nothing changes: it discards a service that is `PREPARED` or `FAILED`, closes a service that is `SUSPENDED`, and destroys the data of a service that is `CLOSED`. It is null when the provider plans none of these.

  | State | `expiresAt` | What the provider does at that time | Cleared when |
  |---|---|---|---|
  | `PREPARING` | Null | Nothing | Not applicable |
  | `PREPARED` | Always set, at least 7 days after the service became `PREPARED` ([VSP-SVC-6]) | It discards the service | The service is registered and becomes `ACTIVE` |
  | `FAILED` | Kept as it was when the service failed; set by the provider when the preparation itself failed | It discards the service | Never |
  | `ACTIVE` | Null | Nothing | Not applicable |
  | `SUSPENDED` | Set when the provider will close the service unless its causes end; null otherwise, for instance for a suspension the customer asked for | It closes the service | No cause other than `CUSTOMER_REQUEST` holds any more |
  | `CLOSED` | The end of the retrieval period, when the provider has one ([VSP-SVC-8]); null otherwise | It destroys the data of the service | That time has passed |

  What follows from it:
  - **Discarding** concerns a service that never ran: nothing remains of it, and the customer prepares another.
  - **Closing is final** ([VSP-SVC-8]): the keys of the service are destroyed and the service cannot be recovered; only a copy of its data remains available, for the retrieval period. A customer that wants to keep the service acts before `expiresAt`: it ends the causes of the suspension, or it moves the service to another host ([VSP-SVC-9]).
  - **Notice.** A provider closes a service by itself only at or after the `expiresAt` it announced. For a suspended service it MUST set `expiresAt` at least the notice of its descriptor ahead ([VSP-DISC-3]), which MUST be at least 30 days, and MUST NOT bring it forward afterwards. A provider that wants to close an active service suspends it first, with its cause.
  - A change of `expiresAt` is an event ([VSP-EVT-1]). A client MUST show `expiresAt` to the person together with what happens at that time.
- [VSP-SVC-16] **A next identifier.** A provider MAY let a customer change the identifier of a hosted service without leaving, for instance to end an identifier whose keys are in doubt. Its descriptor says so (`nextIdentifier`, [VSP-DISC-3]). On Prepare a next identifier, the provider creates a second identifier for the service, with keys of its own, and gives it as `nextDid`; the event `service.identifier` tells when it is there. From then on the provider MUST serve the DID Document of that identifier, with the credentials that the service publishes, so that the service is trusted in the block of a rotation to it ([TR-10]). The service runs no exchange under that identifier before the rotation ([VT-PROTO-8]). The customer reserves `nextDid` on its service entry and rotates to it ([MOD-VS-MSG-2], [MOD-VS-MSG-3]); before it reserves, a client checks that no service entry holds or reserves the string. When the provider reads the rotation, `nextDid` becomes the `did` of the service and the service goes on: this rotation is not a departure. The provider serves the former identifier until the end of its transition window, and keeps it while the entry reserves it, so that the customer can rotate back. A service has one next identifier at most: a second Prepare answers with the service as it is. Discard the next identifier destroys it with its keys. The provider refuses it, as a `state-conflict`, while the service entry reserves that identifier: the customer releases it first ([MOD-VS-MSG-2]).
- [VSP-SVC-17] **The archive of a service that leaves.** A provider MAY give a customer an archive of the data of a service while the service is open, so that another host can take them. Its descriptor lists the formats of archive that it gives and reads (`archiveFormats`, [VSP-DISC-3]); with an empty list it offers neither this rule nor the reading of [VSP-SVC-18]. This specification defines no format: a format is defined with the software that hosts services, and two hosts exchange an archive when each lists its name. Whatever its format, an archive holds no key of the service, and carries a signature made with a key of the identifier of the service. On Ask for an archive, the provider prepares the archive and reports it in `archive` of the service:

  | Field | Type | Content |
  |---|---|---|
  | `state` | string | `PREPARING`, `READY` or `FAILED`. |
  | `format` | string | The name of the format of the archive. |
  | `url` | string or `null` | While `READY`: the `https` address that answers a `GET` with the archive. |
  | `expiresAt` | datetime or `null` | While `READY`: the time after which the address no longer answers. |
  | `detail` | string or `null` | While `FAILED`: why, for the person. |

  The address needs no authentication: whoever holds it reads the data. The provider MUST therefore make it impossible to guess, MUST end it at `expiresAt`, at most 24 hours after the archive is ready, and SHOULD end it after the first complete read. A client gives the address to the host that the service moves to ([VSP-SVC-18]) and to nobody else. A new Ask ends the former address and prepares a new archive. A change of `archive` is an event (`service.archive`). **When.** For a service that leaves, the customer asks after the rotation ([VSP-SVC-9]): the service starts nothing from then on, so the archive is complete. The host that reads the archive verifies its signature with the DID Document of the identifier of the service. A customer therefore moves its data before it closes the service, since a closed service no longer resolves ([VSP-SVC-8]). The copy of [VSP-SVC-8], for a person and after the closing, is another matter.
- [VSP-SVC-18] **A service that arrives.** A service that leaves another host is prepared as any other ([VSP-SVC-3]). In the place of a registration, the customer reserves the identifier of the statement on its service entry, and rotates to it with the VS account of the statement in the same proposal ([VSP-SVC-9]); the provider activates the service when the entry matches ([VSP-SVC-7]). While the entry of the customer reserves the identifier of a prepared service, the provider MUST serve, in the DID Document of that identifier, the credentials that the service publishes under its current identifier: the service is then trusted in the block of the rotation ([TR-10]). **Reading an archive.** A provider that lists a format ([VSP-SVC-17]) lets the customer give an active service the archive of the host it left. Read an archive names the address of that archive:

  ```json
  { "source": "https://former-host.example/archives/Qm3x9Jt0aW7ZkL2nB8sYdH5uCwJ1fTgR6iOqEvMxVt3" }
  ```

  The provider reads the address one time and follows no redirect. It MUST refuse, as `invalid-content`, an address whose host resolves to a loopback, link-local or private address. It reports the reading in `import` of the service:

  | Field | Type | Content |
  |---|---|---|
  | `state` | string | `READING`, `READ` or `FAILED`. |
  | `at` | datetime | When the state last changed. |
  | `detail` | string or `null` | While `FAILED`: why, for the person. |

  Before `READ`, the provider MUST verify that the format is one it lists; that the signature of the archive verifies with the DID Document of the identifier that the archive names; and that this identifier is, or was, an identifier of the service entry of the service, which it reads from the registry. An archive that fails one of them is `FAILED`. `READ` means that the service holds what the archive brings and has applied nothing. A person of the customer who may configure the service sees what the archive would do, and confirms it, in the administration of the service ([VSP-REQ-2]): applying an archive can issue credentials again in the name of the customer and at its cost, so nothing of it is applied without that confirmation. A new Read replaces an archive that is not applied. A change of `import` is an event (`service.import`).

## [VSP-EVT] Events

- [VSP-EVT-1] **Events.** The provider records an event each time something changes for a customer, and keeps the events of the last 7 days at least. An event says what changed; a client reads the object concerned for its content ([VSP-CUST-7], [VSP-SVC-2]).

  | Field | Type | Content |
  |---|---|---|
  | `position` | string | The place of the event among the events of the customer ([VSP-API-5]). Positions grow with time; a client compares them only for equality. |
  | `occurredAt` | datetime | When the change took place. |
  | `type` | string | The type of the event, among those below. |
  | `serviceId` | string or `null` | The hosted service concerned; `null` for an event of the account. |
  | `data` | object | What the type states. |

  | Type | When | `data` |
  |---|---|---|
  | `customer.state` | The state of the account changed, or the causes of its suspension ([VSP-CUST-4]) | `state` |
  | `customer.terms` | An acceptance was recorded, or the terms in force are no longer the ones accepted ([VSP-CUST-2]) | `current` |
  | `service.state` | The state of a service changed, or the causes that hold for it ([VSP-SVC-12], [VSP-SVC-14]) | `state` |
  | `service.expiry` | The `expiresAt` of a service was set, changed or cleared ([VSP-SVC-15]) | `expiresAt` |
  | `service.item` | The item of a service changed, or its recommended settings ([VSP-SVC-2]) | `item` |
  | `service.identifier` | The identifier of a service changed, or its next identifier ([VSP-SVC-16]) | `did`, `nextDid` |
  | `service.archive` | The archive of a service changed ([VSP-SVC-17]) | `state` |
  | `service.import` | The reading of an archive changed ([VSP-SVC-18]) | `state` |
  | `service.removed` | A service was discarded and no longer exists | Empty |

  A client ignores an event whose type it does not know ([VSP-API-1]).
- [VSP-EVT-2] **Stream.** A provider MAY also offer the events as a stream of Server-Sent Events, at the same address: a client asks for it with `Accept: text/event-stream`, and the provider keeps the answer open and writes each event as it occurs. Each message carries the position of the event as its `id`, its type as its `event`, and the event, as the JSON object of [VSP-EVT-1], as its `data`. The stream carries the same events as [VSP-EVT-3], in the same order: a client that reconnects with the last position it received, as `after` or in the `Last-Event-ID` header, misses none. When that position is no longer kept, the provider first writes a message whose `event` is `reset`, and the client reads its objects again. The provider writes a comment line at intervals, so that an idle connection is not cut. A provider that offers the stream says so in its descriptor ([VSP-DISC-3]); a client that does not use it, or meets a provider without it, reads the events at intervals.
- [VSP-EVT-3] **Reading.** `GET {base}/v5/events`, authenticated, for every admitted account, returns the events of the Corporation of the session, oldest first. OPTIONAL query parameters: `after`, a position, to receive only the events that follow it; `limit`, the number of events of one answer (1 to 200, 50 when absent).

  ```json
  {
    "items": [
      {
        "position": "000000000042",
        "occurredAt": "2026-12-06T18:05:00Z",
        "type": "service.state",
        "serviceId": "svc_8c41f0",
        "data": { "state": "PREPARED" }
      }
    ],
    "position": "000000000042",
    "reset": false
  }
  ```

  | Field | Type | Content |
  |---|---|---|
  | `items` | list | The events, at most `limit`. A full answer means that more may follow: the client asks again. |
  | `position` | string | The position to give as `after` at the next call: that of the last event returned or, when none is returned, that of the last event of the customer. |
  | `reset` | boolean | True when the position given as `after` is no longer kept: events were missed, `items` is empty, and the client reads its objects again, then continues from `position`. |

  A call without `after` returns no event: it gives the `position` to start from. A client therefore reads its objects first, then follows the events. Errors: `invalid-request`, `unauthenticated`, `not-admitted`, `rate-limited`, `unavailable`.

## [VSP-MCP] Tools for AI Agents

- [VSP-MCP-1] A provider MAY offer the operations of [VSP-CUST], [VSP-CAT], [VSP-SVC] and [VSP-EVT] as tools of the Model Context Protocol, at the address of its descriptor: one tool per operation, named as [VSP-SCH-2] names the operation, whose input and whose result have the shapes of the call ([VSP-SCH-1]). The session is obtained by the exchange of [VSP-AUTH-1], and the same rules decide what the account may do.
- [VSP-MCP-2] An agent never signs for the Corporation by this API: a registration is a transaction on the registry, signed by an account that is a delegate of the Corporation. The limits of that account (its message types, its spend limit, its expiration) are those of its delegate authorization.

## [VSP-SCH] Schemas, OpenAPI and Examples

- [VSP-SCH-1] **Schemas.** The shape of every object of this API is defined by the JSON Schemas of [`schemas/api.schema.json`](schemas/api.schema.json), which are normative: an object a client sends, and an object a provider returns, MUST be valid against the definition of its name. The tables and the examples of this document describe the same shapes; if they differ from the schemas, the schemas prevail for the shape of an object, and this document for everything else. An object a client sends has no field the schema does not define; an object a provider returns MAY have more, which a client ignores ([VSP-API-1]).

  | Definition | Object | Rule |
  |---|---|---|
  | `Endpoint` | The `serviceEndpoint` of an entry of the provider | [VSP-DISC-1] |
  | `Descriptor` | The payload of the signed descriptor | [VSP-DISC-3] |
  | `Statement` | The payload of the signed registration statement | [VSP-SVC-4] |
  | `ChallengeRequest`, `Challenge`, `TokenRequest`, `Token`, `Session`, `Access` | The objects of the sign-in | [VSP-AUTH-8] |
  | `Customer`, `Terms`, `TermsAcceptance` | The customer account, the acceptance in force, the body of an acceptance | [VSP-CUST-1], [VSP-CUST-7] |
  | `Catalogue`, `Item`, `Price`, `Recommended` | The catalogue and its items | [VSP-CAT-1] |
  | `Service`, `ServiceList`, `PrepareRequest`, `Prepared`, `ChangeRequest` | A hosted service, and the bodies and answers of its calls | [VSP-SVC-1], [VSP-SVC-2] |
  | `Archive`, `Import`, `ImportRequest`, `ArchiveFormat` | The archive of a service that leaves, the reading of an archive by a service that arrives, and the body of that call | [VSP-SVC-17], [VSP-SVC-18] |
  | `Event`, `Events` | An event, and the answer of the events call | [VSP-EVT-1], [VSP-EVT-3] |
  | `Problem`, `Reason` | An error, and a cause | [VSP-ERR-1], [VSP-SVC-14] |
  | `DateTime`, `Duration`, `RegistryId`, `Account`, `Did`, `OpaqueId`, `Amount` and the other values | The forms of values | [VSP-API-5], [VSP-API-6] |

  The JSON Schema of the provider credential is a separate file, [`schemas/hosting-provider.json`](schemas/hosting-provider.json) ([VSP-CRED-1]).
- [VSP-SCH-2] **Names of the operations.** Each call has a name, by which the OpenAPI document and the tools for AI agents ([VSP-MCP-1]) refer to it.

  | Name | Call | Rule |
  |---|---|---|
  | `getProvider` | `GET {base}/v5/provider` | [VSP-DISC-5] |
  | `getCatalogue` | `GET {base}/v5/catalogue` | [VSP-CAT-3] |
  | `getCatalogueItem` | `GET {base}/v5/catalogue/{id}` | [VSP-CAT-3] |
  | `createChallenge` | `POST {base}/v5/auth/challenge` | [VSP-AUTH-8] |
  | `createToken` | `POST {base}/v5/auth/token` | [VSP-AUTH-8] |
  | `getSession` | `GET {base}/v5/auth/session` | [VSP-AUTH-8] |
  | `deleteSession` | `DELETE {base}/v5/auth/session` | [VSP-AUTH-8] |
  | `getCustomer` | `GET {base}/v5/customer` | [VSP-CUST-7] |
  | `acceptTerms` | `PUT {base}/v5/customer/terms` | [VSP-CUST-7] |
  | `closeCustomer` | `POST {base}/v5/customer/close` | [VSP-CUST-7] |
  | `prepareService` | `POST {base}/v5/services` | [VSP-SVC-2] |
  | `listServices` | `GET {base}/v5/services` | [VSP-SVC-2] |
  | `getService` | `GET {base}/v5/services/{id}` | [VSP-SVC-2] |
  | `changeService` | `PATCH {base}/v5/services/{id}` | [VSP-SVC-2] |
  | `discardService` | `DELETE {base}/v5/services/{id}` | [VSP-SVC-2] |
  | `suspendService` | `POST {base}/v5/services/{id}/suspend` | [VSP-SVC-2] |
  | `resumeService` | `POST {base}/v5/services/{id}/resume` | [VSP-SVC-2] |
  | `closeService` | `POST {base}/v5/services/{id}/close` | [VSP-SVC-2] |
  | `prepareNextIdentifier` | `POST {base}/v5/services/{id}/next-identifier` | [VSP-SVC-16] |
  | `discardNextIdentifier` | `DELETE {base}/v5/services/{id}/next-identifier` | [VSP-SVC-16] |
  | `createArchive` | `POST {base}/v5/services/{id}/archive` | [VSP-SVC-17] |
  | `importArchive` | `POST {base}/v5/services/{id}/import` | [VSP-SVC-18] |
  | `listEvents` | `GET {base}/v5/events` | [VSP-EVT-3] |

- [VSP-SCH-3] **OpenAPI.** [`openapi.json`](openapi.json) describes the calls in the OpenAPI 3.1 form: their paths, their parameters, their bodies and their answers, by reference to the schemas. It is built from them for the convenience of implementers, and adds no rule: this document and the schemas prevail over it.
- [VSP-SCH-4] **Examples and test vectors.** These files are not normative.
  - [`examples/`](examples/) holds an example of each object, valid against the schemas, and of the two DID Document entries ([VSP-DISC-1], [VSP-SVC-11]); `examples/index.json` names the definition each example is an instance of.
  - [`test-vectors.json`](test-vectors.json) holds, for a published test key of each kind: the string, the sign document, its digest and a signature, for a sign-in and for an acceptance of terms ([VSP-AUTH-5]); and a descriptor and a registration statement, signed ([VSP-DISC-4], [VSP-SVC-4]). An implementation SHOULD check that it builds the same strings and the same sign documents, and that it verifies these signatures.
  - The schemas, the OpenAPI document, the examples and the test vectors are generated by [`tools/generate.mjs`](tools/generate.mjs), which is where a change to them is made.

## [VSP-SEC] Security Considerations

- [VSP-SEC-1] **Custody.** A provider holds the keys of the identifier and of the VS account of a hosted service: technically it can act as that service. What it can spend for the customer is bounded on the registry by the VS account settings the customer registered, and by nothing else. A customer chooses a provider as it chooses any custodian; the provider credential and the Organization credential of the provider tell who it is and who certified it.
- [VSP-SEC-2] A registration puts the name of the Corporation on an identifier and lets an account spend its money. A client MUST therefore perform the checks of [VSP-SVC-5], and show the person the VS account settings before the signature.
- [VSP-SEC-3] Everything a provider returns is data. The only transactions this specification leads a client to are: the registration of a service ([VSP-SVC-6]), with the acceptance of the governance framework it may need ([VSP-SVC-10]); the update of a service entry, which sets, changes or clears its VS account ([VSP-SVC-2], [VSP-SVC-7], [VSP-SVC-8], [VSP-SVC-13]), or reserves an identifier ([VSP-SVC-9]); and the rotation of an identifier, to leave ([VSP-SVC-9]). Each is built by the client from its own forms: no answer of this API supplies a message to sign.
- [VSP-SEC-4] The sign-in string and the acceptance statement name the audience and the Corporation, so that a signature given to one provider cannot be used at another, or for another Corporation; their prefixes differ, so that one cannot pass for the other. Since a provider works on one chain ([VSP-CRED-5]), its address names the chain as well.
- [VSP-SEC-5] The keys of an entry are separate from the keys of the identifier of the provider ([VSP-DISC-4]): the software that offers this API needs no key that can assert as the provider, issue a credential in its name or open a trusted channel as it. A stolen key of an entry allows false descriptors and false registration statements for that entry, until the provider removes the key from its DID Document; the checks of [VSP-SVC-5] and the VS account settings the customer confirms bound what a false statement can obtain.

## References

- [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/)
- [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/)
- [ADR-036: Arbitrary Message Signature Specification](https://docs.cosmos.network/main/build/architecture/adr-036-arbitrary-signature)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [Model Context Protocol](https://modelcontextprotocol.io)
