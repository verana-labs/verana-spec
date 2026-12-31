# Verana Frontend v5 Specification

**Latest Draft:** spec v5-draft1

## Abstract

The **Verana Frontend** is the web application through which people operate a Verana Verifiable Public Registry (VPR): they create and govern Corporations, register the Verifiable Services of those Corporations, control Ecosystems and their Credential Schemas, run and validate onboarding processes, hold and sanction Accreditations, follow trust deposits, take part in the governance of the network, and discover the trust network.

In VPR v5 every registry resource is owned by a **Corporation**, an entity anchored on a Cosmos SDK `x/group` policy account. A person never owns a resource: a wallet account acts for a Corporation as a **delegate**, under an authorization the Corporation granted, or as a **member** of its group, through proposals. After connecting a wallet, the user selects an **acting Corporation** among those the account can represent, and every list, action and transaction is scoped to it.

In v5 the frontend is also the place where the people of a Corporation follow what its Verifiable Services are doing: for each service the frontend opens a **service console**, lists the flows in progress (onboarding processes, credential issuances, credential presentations), shows the step each flow has reached, and collects the data or the decision a flow is waiting for.

This document is the complete functional specification of the Verana Frontend: deployment and configuration, wallet and session model, Corporation context, governance framework acceptance, transaction execution, data access, trust display, every page with its data, forms, actions and states, the service console, and the interfaces the frontend requires from the indexer and from a Verifiable Service. An implementer needs no earlier version of this specification.

## About this Document

In order to fully understand the concepts developed in this document, you should have some basic knowledge of the [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/) (the VT spec), the [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/) (the VPR spec), and the Cosmos SDK `x/group` module. All terms used in this specification are defined in the [Terminology](#terminology) section or inherited from those documents. Identifiers of the form `[MOD-…]`, `[GF-CHECK-…]`, `[BAR-CHECK-…]`, `[FUND-CHECK-…]`, `[NET-FEE-…]`, `[GOV-…]` refer to the VPR spec; identifiers of the form `[VT-…]`, `[TR-…]`, `[WL-…]`, `[ECS-…]`, `[VS-…]` refer to the VT spec; `[VFA-…]` refers to the Faucet Service Specification; `[VSP-…]` refers to the [Verifiable Service Hosting Provider v5 Specification](../hosting-provider/spec.md); `[VSA-…]` refers to the [VS Agent v5 Specification](../vs-agent/spec.md).

This specification depends on two interfaces that it does not cite by method identifier: the Indexer and the Verifiable Service (VS Agent). It states what the frontend needs from each of them: [Indexer Requirements](#vfe-idx-indexer-requirements) and [Service Console Interface](#vfe-con-api-service-console-interface). The [Indexer v5 Specification](../verana-indexer/spec.md) is published: its conventions apply ([VFE-IDX-0]), and this draft does not yet bind the needs of the frontend to its methods. Where the two documents differ on what the indexer returns, the Indexer v5 Specification prevails. The [VS Agent v5 Specification](../vs-agent/spec.md) is published too. [VFE-CON-DISC] to [VFE-CON-BLOCK] and [VFE-CON-API] state the flows and the tasks of the console as requirements, by name: that specification satisfies them and gives the operations their names and their paths, and this draft does not yet bind those sections to its rules. The sections on the service itself, its credentials and its settings ([VFE-CON-SVC] to [VFE-CON-REC]) cite its rules. An implementation of this version keeps the two interfaces behind a client of its own (an indexer client, a console client). The authentication exchange of a console is the wallet login of the VS Agent v5 Specification ([VSA-ADM-AUTH]), which [VFE-CON-AUTH-1] restates.

Mockups of some of the screens are in [`mockups/`](mockups/README.md). They are not normative: where a mockup and this document differ, this document prevails.

The frontend never speaks a trusted channel protocol itself and never holds a credential or a key of a service. Credential exchange (trusted channels, credential issuance and presentation, publication of Linked Verifiable Presentations) is performed by the Verifiable Services. The frontend manages the on-chain state of the registry, and, through the service console, lets the people of a Corporation see and steer the flows of its services.

## Conformance

As well as sections marked as non-normative, all authoring guidelines, diagrams, examples, and notes in this specification are non-normative. Everything else in this specification is normative.

The key words MAY, MUST, MUST NOT, OPTIONAL, RECOMMENDED, REQUIRED, SHOULD, and SHOULD NOT in this document are to be interpreted as described in [BCP 14](https://datatracker.ietf.org/doc/html/bcp14) [RFC2119](https://www.rfc-editor.org/rfc/rfc2119) [RFC8174](https://www.rfc-editor.org/rfc/rfc8174) when, and only when, they appear in all capitals, as shown here.

## Terminology

Terms inherited from the VPR spec keep their meaning there: **Corporation**, **policy_address**, **group**, **council**, **council account**, **governance proposal**, **Ecosystem**, **Credential Schema**, **Accreditation**, **participation**, **onboarding process**, **applicant**, **validator**, **verifiable service entry**, **VID**, **VS account**, **delegate**, **DelegateAuthorization**, **FeeGrant**, **sponsor**, **funding account**, **trust deposit**, **trust unit** (TU), **trust unit peg value**, **main fiat currency**, **native denom**, **epoch**, **barred**, **active accreditation**, **future accreditation**, **effective accreditation**, **exchange record**, **governance framework acceptance**, **NGF**, **CGF**, **EGF**, **transition window**. Terms inherited from the VT spec keep their meaning there: **Verifiable Service** (VS), **Verifiable User Agent** (VUA), **trust resolution**, **trusted channel**, **service controller**, **recognized**, **presentable credential**, **VTJSC**, **Essential Credential Schema** (ECS).

Frontend-specific terminology:

- **connected account**: the Verana account of the wallet currently connected to the frontend. It is never itself the owner of a VPR resource.
- **acting Corporation**: the Corporation the connected account has selected to represent for the current session. Every corporation-scoped query, and the `corporation` field of every transaction, is bound to it.
- **membership kind**: how the connected account can act for a Corporation: as a *Delegate* (it holds a `DelegateAuthorization` from the Corporation), as a *Member* (it is a member, with a weight greater than 0, of the group of the Corporation), or both.
- **delegate capability**: the set of VPR message types the connected account may execute for a Corporation, as listed by its `DelegateAuthorization`, while that authorization is usable ([VFE-CORP-CAPS-1]).
- **guest**: a visitor with no wallet connected. Read-only surfaces remain available.
- **account without a Corporation**: a connected account that can act for no Corporation. It has the read-only surfaces of a guest, its Account page, and the creation of a Corporation.
- **service**: a verifiable service entry (`VerifiableService`) of a Corporation, shown with the identity that trust resolution gives to its identifier.
- **identifier**: the current `vid` of a service. In this version every identifier the frontend handles is a DID; the word identifier is used where the VPR stores a `vid`.
- **action class**: how a given action can be executed by the connected account for the acting Corporation: one of the five classes of [VFE-TX-CLASS-1].
- **service console**: the authenticated interface a Verifiable Service offers to the people of the Corporation that owns it, and the part of the frontend that consumes it ([VFE-CON]).
- **flow**: one exchange a Verifiable Service runs with a peer under the VT spec (an onboarding process, a credential issuance, a credential presentation), as the service console reports it.
- **task**: something a flow, or the registry, is waiting for from a person of the Corporation: data to provide, a decision to take, a transaction to sign.
- **provider**: a Verifiable Service that hosts Verifiable Services for others and publishes a provider credential and offers the interface of a Verifiable Service Hosting Provider ([VFE-PROV]). A **hosted service** is a service of the Corporation that a provider runs for it.
- **council member Corporation**: a Corporation whose `policy_address` is a member of the council group.
- **trust card**: the standard rendering of an identifier as a Verifiable Service: its logo, its name, its controller with the country flag, its trust state icon and its identifier ([VFE-TRUST]). A **compact trust card** is its one-line form: logo, name, trust state icon.
- **Proof of Trust**: the full result of the trust resolution of an identifier, as a detail view shows it: its essential credentials with their issuers, the accreditations that authorize each issuer, and the reasons of the result ([VFE-TRUST-STATE-3]).

## Architecture Overview

*This section is non-normative.*

The frontend is a containerized web application. It talks to:

- the **chain RPC** endpoint: transaction simulation and broadcast, and the ABCI queries that are strictly account-local (bank balances, account number and sequence);
- the **indexer**: every registry read, trust resolution, and real-time events;
- the **service consoles** of the Verifiable Services of the Corporations the connected account acts for: flows and tasks, over an API each service declares in its DID Document, authenticated by a wallet signature;
- the **providers** the Corporation is a customer of: the creation and the life of the services they host for it, and the flows of those services;
- optionally the **faucet** of the network, to obtain test tokens.

```mermaid
flowchart LR
    U["User + wallet<br/>(browser extension or mobile)"]
    FE["Verana Frontend<br/>(container)"]
    RPC["Chain RPC<br/>(simulate, broadcast, bank)"]
    IDX["Indexer<br/>(REST, WebSocket, trust resolution)"]
    VS["Verifiable Services<br/>(service console API)"]
    FAU["Faucet<br/>(optional)"]
    PRV["Providers<br/>(provider API)"]

    U -- "sign" --> FE
    FE -- "transactions" --> RPC
    FE -- "queries, trust resolution" --> IDX
    IDX -- "block events" --> FE
    FE -- "flows, tasks" --> VS
    FE -- "test tokens" --> FAU
    FE -- "hosted services" --> PRV
```

The user journey is: connect a wallet, discover the Corporations the account can act for, select the acting Corporation, accept the governance frameworks that bind the account and the Corporation, then operate: browse, transact, validate, propose, vote, and attend to the tasks of the services. An account that can act for no Corporation can browse public data and create a Corporation.

## [VFE-GEN] General

### [VFE-GEN-DEPLOY] Deployment

- [VFE-GEN-DEPLOY-1] The frontend MUST be delivered as a container image, versioned and published to a public registry. The major version of a release is the generation of the specifications it implements: `5`.
- [VFE-GEN-DEPLOY-2] Documentation MUST be provided for running the container with Docker and for deploying it to Kubernetes; a Helm chart MUST be provided.
- [VFE-GEN-DEPLOY-3] All configuration MUST be injectable when the container starts (runtime environment), so that one image serves any network (mainnet, testnet, devnet) without a rebuild. The image MUST NOT embed the configuration of a particular network: a variable the operator leaves unset takes the default of the table below, never a value baked at build time.
- [VFE-GEN-DEPLOY-4] The container MUST refuse to start, with a message naming the variable, when a REQUIRED variable is missing.
- [VFE-GEN-DEPLOY-5] The frontend MUST name the network it is connected to (its name and chain id) in its shell at all times, and MUST distinguish a production network from a test network from the configuration, never from a guess on the chain id.

### [VFE-GEN-ENV] Container Environment Variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_VERANA_CHAIN_ID` | REQUIRED | Chain id (for example `vna-testnet-1`). |
| `NEXT_PUBLIC_VERANA_CHAIN_NAME` | REQUIRED | Name of the chain shown in the interface. |
| `NEXT_PUBLIC_VERANA_NETWORK_TYPE` | OPTIONAL | `mainnet`, `testnet` or `devnet`. Default `testnet`. A network that is not `mainnet` is labelled as a test network. |
| `NEXT_PUBLIC_VERANA_RPC_ENDPOINT` | REQUIRED | Chain RPC endpoint URL. |
| `NEXT_PUBLIC_VERANA_REST_ENDPOINT` | OPTIONAL | Chain REST endpoint, given to wallets in the description of the chain when they require one. The frontend itself never calls it ([VFE-DATA-SRC-1]). |
| `NEXT_PUBLIC_VERANA_INDEXER_BASE_URL` | REQUIRED | Base URL of the indexer (for example `https://idx.testnet.verana.network`). REST paths are under `{base}/v5`; the WebSocket endpoint is derived from the same host. |
| `NEXT_PUBLIC_VERANA_EXPLORER_URL` | REQUIRED | Base URL of the block explorer, for transaction links (`{base}/tx/{hash}`) and account links (`{base}/account/{address}`). |
| `NEXT_PUBLIC_VERANA_VISUALIZER_URL` | OPTIONAL | Base URL of the read-only visualizer, for deep links to entities. |
| `NEXT_PUBLIC_VERANA_GRAPH_URL` | OPTIONAL | Base URL of the Verana Graph service, shown in the status group ([VFE-GEN-LAYOUT-5]). |
| `NEXT_PUBLIC_VERANA_FAUCET_URL` | OPTIONAL | Public origin of the faucet of the network, used by the Get VNA flow ([VFE-PAGE-ACCT-3]). Unset on a network without a faucet. |
| `NEXT_PUBLIC_VERANA_SIGN_DIRECT_MODE` | OPTIONAL | `true` to prefer `SIGN_MODE_DIRECT` when the wallet supports it. Default: Amino. |
| `NEXT_PUBLIC_GAS_ADJUSTMENT` | OPTIONAL | Multiplier applied to the simulated gas ([VFE-TX-FEE-1]). Default 1.3. |
| `NEXT_PUBLIC_FEE_MARGIN` | OPTIONAL | Margin added to the declared fee, as a fraction ([VFE-TX-FEE-2]). Default 0. |
| `NEXT_PUBLIC_SESSION_LIFETIME_SECONDS` | OPTIONAL | Lifetime of the persisted session ([VFE-WALLET-4]). Default 86400. |
| `NEXT_PUBLIC_LOW_BALANCE_WARN_UVNA` | OPTIONAL | Balance, in `uvna`, under which a low-balance warning is shown ([VFE-WALLET-5]). Default 0 (no warning). |
| `NEXT_PUBLIC_SHOW_ACCREDITATION_EXPIRE_BEFORE_DAYS` | OPTIONAL | Number of days before its `effective_until` at which an accreditation is flagged "expires soon". Default 30. |
| `NEXT_PUBLIC_VERANA_CHAIN_PROVIDER_PROJECT_ID`, `_RELAY_URL`, `_METADATA_NAME`, `_METADATA_DESCRIPTION`, `_METADATA_URL`, `_METADATA_ICONS` | OPTIONAL | WalletConnect project id, relay URL and description of the application. Without a project id, WalletConnect wallets are not offered. |
| `NEXT_PUBLIC_OBS_OFFER_URL` | OPTIONAL | Pins the deployment to one onboarding offer ([VFE-OBS-6]). |
| `NEXT_PUBLIC_PROVIDER_ECOSYSTEMS` | OPTIONAL | Comma-separated identifiers of the ecosystems whose provider credentials the deployment accepts ([VFE-PROV-1]). Unset: no provider is shown. |
| `NEXT_PUBLIC_APP_VERSION` | OPTIONAL | Version shown in the status group. Default: the version of the build. |

### [VFE-GEN-I18N] Internationalization

- [VFE-GEN-I18N-1] Every text shown to the user MUST come from per-locale dictionaries keyed by stable content keys, with named placeholders for interpolation. English (`en`) is the REQUIRED default locale and the fallback of a missing key; Spanish (`es`) MUST be provided. No user-visible string is written in the code: the titles and summaries prefilled in proposals, validation messages and error messages included. Dictionaries MUST have the same keys in every locale.
- [VFE-GEN-I18N-2] Locale resolution: the locale chosen in Settings; else the locale of the browser; else a locale of the same language; else `en`. The document language and direction MUST be set from the locale.
- [VFE-GEN-I18N-3] The layout MUST support right-to-left scripts.
- [VFE-GEN-I18N-4] A field that selects a language (the primary language of a Corporation or of an ecosystem, the language of a governance framework document) MUST offer a searchable list of BCP 47 tags, each shown with its own name, its English name and its tag, the most common ones first, and MUST send the tag.
- [VFE-GEN-I18N-5] Dates, numbers and amounts are formatted for the locale ([VFE-GEN-UI-3], [VFE-GEN-UI-4]). The values the frontend sends to the chain are never localized.

### [VFE-GEN-LAYOUT] Layout

- [VFE-GEN-LAYOUT-1] The layout MUST be fully responsive: no page requires horizontal scrolling of its body. Wide content (tables, JSON, trees) scrolls inside its own container. The content area has a maximum width (RECOMMENDED: 80rem).
- [VFE-GEN-LAYOUT-2] **Sidebar** (screens of 768 px and more; expanded from 1280 px, collapsible to icons). From top to bottom: the logo and name of the application; the **acting Corporation selector** ([VFE-CORP-SEL]) when a wallet is connected; the navigation ([VFE-PAGE-NAV-1]) with its badges; the status group ([VFE-GEN-LAYOUT-5]); the wallet zone: a connect button, or the connected account (its address shortened, with a menu: show the address as a QR code, copy it, open it in the explorer, disconnect).
- [VFE-GEN-LAYOUT-3] **Header** (sticky): the sidebar toggle; breadcrumbs on detail pages ([VFE-PAGE-NAV-5]); a search that opens the command palette ([VFE-GEN-LAYOUT-6]); the network chip (name of the network; marked as a test network when it is one); the theme toggle; a link to Settings. The banners of [VFE-GF] are shown under the header, on every page.
- [VFE-GEN-LAYOUT-4] **Phones** (under 768 px): a bottom tab bar with at most four tabs, among those the user can reach ([VFE-PAGE-NAV-2]): Home; Tasks with its count (with an acting Corporation); Ecosystems (with an acting Corporation), else Discover; Account (with a connected wallet); and **More**, which opens the sidebar as a sheet. The acting Corporation selector moves to the header.
- [VFE-GEN-LAYOUT-5] **Status group.** The sidebar shows the health and the version of each component: the chain (from the RPC status), the indexer ([VFE-IDX-22]; a stalled indicator when it is not following the chain or lags by more than a few blocks), the Verana Graph when `NEXT_PUBLIC_VERANA_GRAPH_URL` is set (from the status route its own specification defines), and the frontend itself. Each has a dot (healthy, degraded, unreachable) with an accessible label.
- [VFE-GEN-LAYOUT-6] **Command palette** (opened by the search of the header, and by Ctrl+K or ⌘K): navigation to every page the user can reach; the ecosystems, schemas and services already loaded, by name; switching the acting Corporation; the theme; connecting the wallet.
- [VFE-GEN-LAYOUT-7] Light and dark themes MUST both be supported, with a System option that follows the device; the choice persists. Reduced-motion preferences MUST be honoured.
- [VFE-GEN-LAYOUT-8] **Visual identity.** RECOMMENDED tokens: the Inter typeface; a corner radius of 0.75rem; primary `#763EF0`; and, for the light and the dark theme respectively, success `#147537` / `#4ADE80`, warning `#A34B08` / `#FBBF24`, information `#1D4ED8` / `#60A5FA`, destructive `#B91C1C` / `#F87171`. Every pairing of text and background MUST meet a contrast ratio of 4.5:1.

### [VFE-GEN-UI] Interface Conventions

- [VFE-GEN-UI-1] **Identifiers and addresses.** An identifier (DID) is shown shortened to 30 characters, an account address to 20, keeping the head and the tail, with the full value in a tooltip and a copy action that confirms for 2 seconds. An account address links to the explorer. An entity is always shown by its resolved name when it has one ([VFE-TRUST-CLAIMS]), with its identifier as a subtitle and its numeric id as `#id`.
- [VFE-GEN-UI-2] **Trust.** Wherever an identifier is shown as a card or a header, its trust state icon is shown with it ([VFE-TRUST-STATE-2]).
- [VFE-GEN-UI-3] **Amounts.** Amounts in the native denom are entered and shown in VNA: base units divided by 10^6, with 0 to 6 decimals, formatted for the locale, followed by "VNA". Every input of an amount is in VNA, with no exception; an input refuses more than 6 decimals and a negative value. Trust units are shown as a decimal number with at most 2 decimals followed by "TU", and their score in the main fiat currency with its ISO 4217 code. Fees of an accreditation are shown in the pricing asset of its schema; they are entered in VNA and sent as integers of base units, since this version acts only on schemas priced in the native denom ([VFE-TX-COSTS-2]). Rates and discounts are entered and shown as percentages and sent as fractions.
- [VFE-GEN-UI-4] **Dates and durations.** A date is shown in the local time zone of the browser, formatted for the locale, with the UTC value in a tooltip; a relative form ("in 3 days", "2 hours ago") MAY be added, never alone for a deadline. A date is entered with a date and time picker in local time and sent in UTC. A duration is entered as a number and a unit (minutes, hours, days) and shown in the largest exact unit; the form states the unit the chain stores when it matters (days for the validity periods of a schema, seconds for a presentation validity period).
- [VFE-GEN-UI-5] **Forms.** Required fields are marked. A field is validated when it loses focus and again at submission; errors are placed under the field, in plain words; the submit action stays enabled and focuses the first invalid field. The validation of the browser mirrors the basic checks of the VPR message the form builds; the bounds that come from parameters of the chain are read from the indexer ([VFE-IDX-18]), never written in the code. A value that cannot be changed after creation is marked "cannot be changed later" next to its field. A form the user has started to fill asks for confirmation before it is abandoned.
- [VFE-GEN-UI-6] **Disabled actions.** An action the user cannot perform is shown disabled with the reason on hover and for screen readers ([VFE-CORP-CAPS-3], [VFE-TX-PRE]); it is hidden only when it can never apply to the entity shown.
- [VFE-GEN-UI-7] **Lists.** A list has: a loading state (skeletons, not a spinner alone); an empty state that says why it is empty and offers the action that would fill it; an error state with a retry. Paging follows [VFE-DATA-IDX-1], with "Previous", "Next" and the number of rows shown. RECOMMENDED page sizes: 9 ecosystem cards, 12 schema cards, 5 ecosystems on Discover, 25 nodes per level of a tree, 20 rows of a table. A view that offers both a grid and a table remembers the choice.
- [VFE-GEN-UI-8] **Degraded pages.** A page made of several sections loads them independently: when one section fails, it shows "This section could not be loaded" with a retry, and the rest of the page stays usable. Only the failure of the entity the page is about is fatal to the page.
- [VFE-GEN-UI-9] **One transaction at a time.** While a transaction of the connected account is being signed or broadcast, the frontend MUST NOT open another confirmation step. If the acting Corporation changes while a confirmation step is open, the step is aborted with a notice ([VFE-CORP-SEL-4]).
- [VFE-GEN-UI-10] **Detail beside its list.** Where a list or a tree opens a detail card (accreditations, pending tasks), the card is shown beside it when the container is at least 1040 px wide, below it otherwise, and as a full-height sheet on phones; the selected item is part of the URL, so that the view can be linked. A flow opens as a page of its own ([VFE-CON-FLOW-3]).
- [VFE-GEN-UI-11] **Accessibility.** The interface MUST be usable with a keyboard alone, with a visible focus; icon buttons have labels; the current navigation entry is announced; status messages and errors are announced without stealing the focus; a "skip to content" link is the first focusable element; no information is given by color alone.
- [VFE-GEN-UI-12] **Raw data.** Every entity page offers the raw entry as formatted JSON, copyable, in a tab or on demand.

### [VFE-GEN-SRV] Server Routes

*The frontend has a small server side, for what a browser cannot do: fetching a document from an origin that does not allow cross-origin requests.*

- [VFE-GEN-SRV-1] **Digest route.** Given an `http(s)` URL, it fetches the resource and returns its Subresource Integrity digest (`sha384-…`), and nothing else. It is used to compute the `digest_sri` of governance framework documents, and of the resources named by the claims of a credential ([VFE-CON-TASK-3]), when a form is filled.
- [VFE-GEN-SRV-2] **Verified fetch route.** Given an `http(s)` URL and an expected `digest_sri`, it fetches the resource, verifies its bytes against the digest (`sha256`, `sha384` and `sha512` digests MUST be supported), and returns them with their media type, as an attachment, with headers that prevent the browser from interpreting them in the origin of the frontend; on a mismatch it returns an error and no content.
- [VFE-GEN-SRV-3] Both routes MUST: accept `http` and `https` only; refuse private, loopback, link-local and reserved addresses, before and after the resolution of the name; follow redirects themselves, at most 3, checking each target again; apply a timeout (RECOMMENDED: 15 seconds) and a maximum size (RECOMMENDED: 10 MB); and limit the rate of requests per client.
- [VFE-GEN-SRV-4] **Language list route.** Returns the list of BCP 47 tags of [VFE-GEN-I18N-4], built from the Unicode CLDR.
- [VFE-GEN-SRV-5] The server side holds no user state, no session and no key.

## [VFE-WALLET] Wallet and Session

- [VFE-WALLET-1] The frontend MUST integrate Cosmos wallets through a multi-wallet kit supporting at least one browser-extension wallet and WalletConnect-based mobile wallets, on the chain described by `NEXT_PUBLIC_VERANA_CHAIN_*`. When a wallet does not know the chain, the frontend MUST offer to add it (chain id, name, RPC endpoint, native denom and its 6 decimals, address prefix `verana`).
- [VFE-WALLET-2] If a previously granted wallet is detected on load, the frontend MUST reconnect silently and restore the session, including the acting Corporation, subject to [VFE-CORP-SEL-3].
- [VFE-WALLET-3] The keys of the connected account never leave the wallet: the frontend MUST NOT request, store, or transmit private key material. All signing goes through the signer interface of the wallet: transactions ([VFE-TX-SIGN]) and arbitrary messages (ADR-036 `signArbitrary`, used for the faucet, for the service consoles and for the providers).
- [VFE-WALLET-4] What the frontend remembers has two parts. **Preferences** (locale, theme, the choice between a grid and a table, list filters) are kept in the browser without expiry; list filters are kept per account. The **session** (the wallet connection the kit restores, and the acting Corporation of each account) has a lifetime of `NEXT_PUBLIC_SESSION_LIFETIME_SECONDS`, counted from the last visit: when it has elapsed the wallet is disconnected and the user connects again. The acting Corporation and every corporation-scoped state MUST be invalidated on wallet disconnect and on account switch. Tokens of service consoles and of the faucet are never persisted ([VFE-CON-AUTH-4]).
- [VFE-WALLET-5] When the connected account pays the fee of the pending transaction (no fee grant applies, or [VFE-TX-PAYER-2] falls back to it), or when the transaction debits an amount from the connected account (a send, the creation fees of a new Corporation), the frontend MUST warn the user before broadcast if the spendable balance of the connected account is below `NEXT_PUBLIC_LOW_BALANCE_WARN_UVNA`, or does not cover the debited amount plus the fee it pays.
- [VFE-WALLET-6] When the wallet reports an account change, the frontend MUST treat it as a disconnect followed by a connect: every form in progress is discarded after a notice, service console sessions are closed ([VFE-CON-AUTH-4]), and discovery runs again ([VFE-CORP-DISC]).

## [VFE-CORP] Corporation Context

*This is the structural core of the frontend. In a VPR, resources belong to Corporations; a connected account is only ever a delegate of Corporations, a member of their groups, or both.*

### [VFE-CORP-DISC] Membership Discovery

- [VFE-CORP-DISC-1] On wallet connect, and on the refresh triggers of [VFE-CORP-DISC-5], the frontend MUST discover every Corporation the connected account can act for, from exactly two sources:
  1. **Delegate authorizations**: the `DelegateAuthorization` entries whose `delegate` is the connected account ([VFE-IDX-1]). At most one entry exists per Corporation; it gives the `corporation_id`, the `msg_types` of the account, its spend limit and remaining balance, its `expiration` and `period`, and its `accepted_cgf_version`.
  2. **Group membership**: the Corporations whose group lists the connected account as a member with a weight greater than 0 ([VFE-IDX-2]); each entry gives a `corporation_id` and the voting `weight` of the member.
- [VFE-CORP-DISC-2] The discovered set is the union of both sources. For each Corporation, the frontend MUST read its entry ([VFE-IDX-3]) for display, and record the **membership kinds** of the account: *Delegate* (source 1), *Member* (source 2), or both.
- [VFE-CORP-DISC-3] For each Corporation discovered through a delegate authorization, the frontend MUST compute the **delegate status** of the account:
  - `USABLE`: the authorization is not expired, and `accepted_cgf_version` equals the `active_version` of the Corporation;
  - `ACCEPTANCE_DUE`: not expired, `accepted_cgf_version` is set and lower than `active_version`, and the `acceptance_deadline` of the Corporation is in the future (the authorization still works, until the deadline);
  - `ACCEPTANCE_REQUIRED`: not expired, and `accepted_cgf_version` is null, or lower than `active_version` with a deadline that is null or past (the authorization works again once the delegate accepts, [VFE-GF-CGF]);
  - `EXPIRED`: `period` is not set and `expiration` is past.
  
  An authorization with a `period` never expires by itself: its `expiration` is the end of its current budget cycle.
- [VFE-CORP-DISC-4] VS accounts are not users. The frontend MUST NOT discover Corporations through the `vs_account` of service entries, and when the connected account is the VS account of a service entry of a Corporation, it MUST say so on the Account page, without offering any action for that Corporation on that basis.
- [VFE-CORP-DISC-5] Discovery MUST run again when: the wallet account changes; an event of the event stream ([VFE-DATA-WS]) reports a grant or a revocation of a delegate authorization, or a change of group membership, that concerns the connected account or a discovered Corporation; the activation of a CGF version of a discovered Corporation is reported; or the user explicitly refreshes.

### [VFE-CORP-SEL] Acting Corporation Selection

- [VFE-CORP-SEL-1] Whenever a wallet is connected, the shell MUST show the acting Corporation selector (in the sidebar; in the header on phones: [VFE-GEN-LAYOUT-2], [VFE-GEN-LAYOUT-4]): the current acting Corporation (or a "no corporation" state), and a list of every discovered Corporation. Each row shows the Corporation by its resolved organization or service name per [VFE-TRUST-CLAIMS], with its identifier as subtitle, the country flag when its Organization credential gives a country, its trust state ([VFE-TRUST-STATE]), the membership-kind badges of the account (*Delegate*, *Member*), the voting weight of a member, and, for a delegate whose status is not `USABLE`, the status ([VFE-CORP-DISC-3]). Without a resolvable name the identifier alone is shown, with no placeholder flag. The list MUST always end with a **Create new Corporation** entry that opens the wizard of [VFE-CORP-CREATE]: an account can create Corporations whatever the number it already acts for.
- [VFE-CORP-SEL-2] Exactly one Corporation is acting at a time. Switching MUST re-scope every corporation-bound surface (the pages of [VFE-PAGE], the capability gates of [VFE-CORP-CAPS], the governance framework gates of [VFE-GF]) without a reload. If the discovered set has exactly one entry, it is selected automatically; if it has several, the frontend MUST prompt for a selection on first connect, with a blocking chooser dialog that reuses the row display of the selector, and persist the choice per [VFE-WALLET-4].
- [VFE-CORP-SEL-3] On session restore, the persisted acting Corporation MUST be validated against a fresh discovery; if the account can no longer act for it, the selection MUST be cleared and the user prompted again.
- [VFE-CORP-SEL-4] If, during a session, the acting Corporation can no longer be represented (the delegate authorization was revoked or expired and the account is not a member of the group), the frontend MUST show a blocking notice and return the user to the selection, or to the state of an account without a Corporation. A form in progress MUST NOT be broadcast under a context that is no longer valid.
- [VFE-CORP-SEL-5] Next to each discovered Corporation that is **not** the acting one, the selector MUST show attention indicators when work is waiting there, each kind with its own badge and accessible label: pending onboarding processes to validate ([VFE-IDX-14], pending entries for that `corporation_id` as validator), proposals awaiting the vote of the connected account ([VFE-IDX-5]), governance framework acceptances due or required ([VFE-GF]), and open tasks of its services for which a console session exists ([VFE-CON-TASK-6]). Counts are initialized at discovery and kept current from events ([VFE-DATA-WS-3]).

### [VFE-CORP-CAPS] Capability Model

- [VFE-CORP-CAPS-1] For the acting Corporation, the frontend MUST maintain the **delegate capability** of the connected account: the `msg_types` of its `DelegateAuthorization`, when its delegate status is `USABLE` or `ACCEPTANCE_DUE`; the empty set otherwise. Message types are values of the VPR `MsgType` enumeration (`StartOnboarding`, `CreateEcosystem`, …), never protobuf type URLs.
- [VFE-CORP-CAPS-2] An action that leads to a delegable VPR message is **available** to the acting Corporation when the rules of the page that offers it are met (ownership, role, state of the entry, as stated by the page and, where the indexer provides them, by the available actions of the entry, [VFE-IDX-14]). It is **executable directly** by the connected account when it is available and the message type is in the delegate capability.
- [VFE-CORP-CAPS-3] When an action is available but not executable directly, and the connected account is a member of the group, the frontend MUST offer the **proposal path** ([VFE-TX-FALLBACK]) instead of hiding the action. When the account is neither authorized for the message type nor a member, the action MUST be shown disabled, with the reason ("your authorization does not include this action").
- [VFE-CORP-CAPS-4] Capability data is an affordance of the interface only. The chain remains authoritative: the frontend MUST present an authorization refusal of the chain as such, with its message, and not as a generic error.
- [VFE-CORP-CAPS-5] **Signing-mode icon.** Every action affordance that leads to a transaction on a resource of the Corporation MUST carry a discreet icon telling the user, before they click, how the action will execute for the connected account: **Delegate** (direct execution: the account holds an authorization covering the message type; RECOMMENDED icon: a bolt), **Proposal** (the action opens the proposal path of [VFE-TX-FALLBACK]: the account is a member without a covering authorization, or the message can only be executed through a proposal; RECOMMENDED icon: a gavel). The icon MUST have an accessible label naming the mode, and the mode MUST be recomputed whenever the capability changes ([VFE-CORP-DISC-5]). The messages of the group itself (submit a proposal, vote, execute, withdraw) are always signed by a member and carry no mode icon.
- [VFE-CORP-CAPS-6] **Spend limit.** When the `DelegateAuthorization` of the account carries a `spend_limit`, the frontend MUST compare the amount an action consumes ([VFE-TX-COSTS-8]) with the `remaining_spend` of the authorization before offering direct execution; when it exceeds it, direct execution is replaced by the proposal path for a member, or disabled with the reason for an account that is not a member.

### [VFE-CORP-CREATE] Corporation Creation

- [VFE-CORP-CREATE-1] Any connected account MUST be able to create a Corporation: no membership and no authorization is required ([MOD-CO-MSG-1] Create Corporation is signed by any account). The wizard MUST be reachable from: (a) the **Create new Corporation** entry of the selector ([VFE-CORP-SEL-1]); (b) a prominent call to action in the empty state shown when discovery finds no Corporation; (c) the Corporation page ([VFE-PAGE-CORP]), as the empty-state call to action when no Corporation is acting, and as a header action **New Corporation** when one is.
- [VFE-CORP-CREATE-2] The wizard is staged. A step cannot be left forward while a field of it is invalid; every step can be revisited before the review.

  **Step 1, Identity.**

  | Field | Maps to | Rules |
  |---|---|---|
  | Identifier | `vid` | REQUIRED. A URI of at most 512 characters; the frontend accepts a DID (`did:<method>:<id>`) and MUST refuse a string that is not one. Before leaving the step, the frontend MUST check through the indexer ([VFE-IDX-10]) that no service entry currently holds this identifier, and SHOULD resolve the DID and warn (without blocking) when it does not resolve. |
  | Primary language | `language` | REQUIRED. A BCP 47 tag chosen from a searchable list ([VFE-GEN-I18N-4]); at most 17 characters. Immutable after creation, which the step MUST state. |
  | Governance framework document | `doc_url`, `doc_digest_sri` | REQUIRED. The URL (`https`) of the first version of the Corporation Governance Framework, in the primary language. The digest is computed by the frontend ([VFE-GEN-SRV-1]) and shown; the user does not type it. A URL that cannot be fetched blocks the step. |

  **Step 2, Network governance framework.** The step MUST show the version in force of the NGF ([VFE-IDX-12]) through the document viewer ([VFE-GF-VIEW]) and require an explicit confirmation ("The Corporation accepts version N of the Network Governance Framework"). The confirmed version is sent as `ngf_version`. Creating a Corporation is its acceptance of the rules of the network.

  **Step 3, Members and decision policy.**

  | Field | Maps to | Rules |
  |---|---|---|
  | Members | `members[]` (`address`, `weight`, `metadata`) | At least one. Each address is a valid `verana1…` account address, unique in the list; each weight is a positive decimal (default `1`); metadata is OPTIONAL free text. The connected account is proposed as first member and MAY be removed; when it is not a member, the step MUST warn that the creator will have no means to act for the Corporation. |
  | Decision policy | `decision_policy` | Either **Threshold** (the minimum sum of the weights of YES votes: a positive decimal, at most the total weight) or **Percentage** (the minimum share of the total weight: greater than 0, at most 100 %). Default: Threshold, set to the smallest whole number greater than half of the total weight. |
  | Voting period | `decision_policy.windows.voting_period` | A duration greater than 0. Default 3 days; with a single member the default is 1 hour. |
  | Minimum execution period | `decision_policy.windows.min_execution_period` | A duration of 0 or more, at most the voting period plus the maximum execution period of the chain (14 days by default on a Cosmos SDK chain). Default 0. |
  | Group metadata, policy metadata | `group_metadata`, `group_policy_metadata` | OPTIONAL free text, in an advanced section. |

  **Step 4, Service account (OPTIONAL, advanced, collapsed by default).** The VS account configuration of the service entry of the Corporation's own identifier: the fields and rules of [VFE-PAGE-SVC-FORM-2]. The step MUST explain that it is needed only when a software service operates under the identifier of the Corporation, that it can be set later ([MOD-VS-MSG-2]), and that the account cannot be the policy account of the Corporation.

  **Step 5, Review.** A summary of every value, the cost preview of [VFE-TX-SIM], and two statements in plain words: the creation fees ([VFE-TX-COSTS-4]: that of the Corporation, that of its governance framework document and, when an identifier is given, that of the identifier) are paid by the connected account and are never refunded; and the creating account keeps **no privilege** over the Corporation: governance belongs to the group, and day-to-day operation requires a delegate authorization granted by the group.
- [VFE-CORP-CREATE-3] The transaction is a single `MsgCreateCorporation` whose `signer` is the connected account. On success the frontend MUST run discovery again, select the new Corporation as acting when the creator is a member, and show the result: the Corporation `id`, its `policy_address` (with copy), and the `id` of the service entry of its identifier.
- [VFE-CORP-CREATE-4] **Guided next steps.** When the creator is a member of the new group, the wizard MUST continue with skippable steps:
  1. **Fund the Corporation and authorize your account**, as one transaction signed by the connected account: an OPTIONAL transfer to the new `policy_address` (an amount in VNA, default 0; the step explains that the Corporation pays its own deposits and, when it grants fee allowances, the fees of its delegates), and a proposal that grants a delegate authorization to the connected account (the form of [VFE-PAGE-CORP-5], with every delegable message type preselected), submitted with the option of [VFE-CORP-PROP-6]. The step states whether the proposal will execute at once (the weight of the creator alone meets the decision policy and the minimum execution period is 0) or will wait for the other members.
  2. **Accept the Corporation Governance Framework** as a delegate ([VFE-GF-CGF-2]), once the authorization exists.

### [VFE-CORP-PROP] Group Proposals

*Available when the connected account is a member of the group of the acting Corporation. Everything a Corporation signs itself travels through a proposal of its group, executed by its `policy_address`: the messages that only a proposal can carry, the changes of members and of the decision policy, and any delegable message for which no delegate is authorized.*

- [VFE-CORP-PROP-1] **List.** The Corporation page MUST include a **Proposals** view listing the proposals of the group policy of the acting Corporation ([VFE-IDX-5]), newest first, filterable by status (`SUBMITTED`, `ACCEPTED`, `REJECTED`, `ABORTED`, `WITHDRAWN`) and by "awaiting my vote". Per row: id, title, a one-line description of the messages (the action names of [VFE-TX-CAT], or "n messages"), proposers, submit time, status, end of the voting period (with the time remaining while open), the running tally against the decision policy (YES weight over the threshold, or share over the percentage), the execution result (`NOT_RUN`, `SUCCESS`, `FAILURE`), and whether the connected account has voted. When the connected account is a member, the view MUST show a prominent **New proposal** action that opens the composer ([VFE-CORP-PROP-4]).
- [VFE-CORP-PROP-2] **Badge.** The navigation MUST show a pending-proposals badge: the number of open proposals of the acting Corporation on which the connected account has not voted ([VFE-IDX-5] with the pending voter), updated in real time from the group events of the subscription ([VFE-DATA-WS-3]).
- [VFE-CORP-PROP-3] **Detail.** The proposal detail view MUST show: the title, summary and metadata; the decoded messages, each as a card naming the action in plain words (per [VFE-TX-CAT]) with every field and its value, formatted per [VFE-GEN-UI], and the raw JSON on demand, so that a voter reads exactly what will execute; the votes cast (voter, option, weight, time, metadata); the tally and what is missing to pass; the timeline (submitted, voting ends, earliest execution, executed). It MUST offer, according to the state of the proposal and the role of the account:
  - **Vote** (`MsgVote`: yes, no, abstain, no with veto, with an OPTIONAL comment as metadata; sent with `exec` = `EXEC_TRY`, so that the vote that completes the decision also executes the proposal when its minimum execution period allows), while the voting period is open, to a member who has not voted;
  - **Execute** (`MsgExec`), when the proposal is accepted, not yet executed, and its minimum execution period has elapsed; after a `FAILURE` the action is offered again until the execution window of the chain closes;
  - **Withdraw** (`MsgWithdrawProposal`), to a proposer, while the proposal is open.
  
  A message the frontend cannot decode MUST be shown as raw JSON with a warning, and MUST NOT prevent voting.
- [VFE-CORP-PROP-4] **Composer.** The composer lets a member submit `MsgSubmitProposal` on the `policy_address` of the acting Corporation, with a title (REQUIRED, at most 255 characters), a summary (REQUIRED), and one or several messages chosen from a catalog. The catalog MUST contain:
  - every action of class `DELEGATE_OR_PROPOSAL` and `PROPOSAL_ONLY` of [VFE-TX-CAT], each with the same form as on the page that offers it (the composer reuses the form, it does not define another). An action bound to an existing entity (an accreditation, a participation, a service, a schema, an ecosystem) first asks for that entity, by its id or by search; the two actions of the join wizard open the wizard, whose last step adds its message to the proposal instead of sending it;
  - the group administration messages, whose `admin` is the `policy_address`: update members (`MsgUpdateGroupMembers`: add, remove by weight 0, change a weight), update the decision policy (`MsgUpdateGroupPolicyDecisionPolicy`), update the metadata of the group or of the policy;
  - a transfer from the Corporation (`MsgSend` from the `policy_address`: recipient, amount in VNA);
  - for a council member Corporation, the council actions of [VFE-PAGE-NET-COUNCIL];
  - an **expert** entry that accepts the JSON of any message (`@type` and fields), validated as JSON only, with a warning.
- [VFE-CORP-PROP-5] The messages of the group (`MsgSubmitProposal`, `MsgVote`, `MsgExec`, `MsgWithdrawProposal`) are ordinary transactions signed by the connected account and broadcast per [VFE-TX]; they require membership of the group, not a delegate authorization, and the connected account pays their fee.
- [VFE-CORP-PROP-6] **Submit and execute.** The composer MUST offer the option "vote YES and try to execute now" (`exec` = `EXEC_TRY`), preselected when the weight of the connected account alone meets the decision policy and the minimum execution period is 0. The confirmation step MUST state whether the proposal is expected to execute at once or to stay open for the other members.
- [VFE-CORP-PROP-7] **Preview inside a proposal.** The cost preview of a proposal ([VFE-TX-SIM]) MUST show, besides the fee of the submission, what the wrapped messages will cost the Corporation when they execute ([VFE-TX-COSTS]), labelled as an estimate at the time of the submission. On the proposal path no spend limit and no fee grant of a delegate applies: the Corporation executes for itself.

## [VFE-GF] Governance Framework Acceptance

*In VPR v5 a party acts under a governance framework only after recording its acceptance of the version in force ([GF-CHECK]). Three frameworks bind the user of the frontend: the Network Governance Framework (NGF) binds every Corporation; the Corporation Governance Framework (CGF) of a Corporation binds its delegates; the Ecosystem Governance Framework (EGF) of an ecosystem binds every Corporation that acts in it. The frontend shows what must be accepted, by whom and until when, and never lets a user discover a missing acceptance through a failed transaction. Each framework has its own states: `ACCEPTED`, `DUE` and `BLOCKED` for the NGF; the delegate status of [VFE-CORP-DISC-3] for the CGF; `CONTROLLER`, `ACCEPTED`, `DUE` and `REQUIRED` for the EGF.*

### [VFE-GF-VIEW] Document Viewer

- [VFE-GF-VIEW-1] A governance framework version is shown with: its number, its state (draft, in force since a date, superseded), and its documents, one per language, each with its URL and its `digest_sri`.
- [VFE-GF-VIEW-2] The viewer MUST render a document only from bytes verified against the `digest_sri` recorded on the VPR: fetched by the browser and hashed with WebCrypto, or obtained through the verified fetch route ([VFE-GEN-SRV-2]) when CORS prevents the direct fetch. It MUST show a truthful verification state (verified, digest mismatch, could not verify), MUST NOT claim a verification it did not perform, MUST offer every document of the version with a language selector (preselecting the locale of the user when a document exists in it, else the primary language of the subject; the NGF has no primary language: English when a document exists in it, else the first document), and MUST show the digest.
- [VFE-GF-VIEW-3] Markdown and PDF documents render inline; HTML renders in a sandboxed frame without scripts; any other type is offered for download only. A document whose digest does not match MUST NOT be rendered: the viewer shows the mismatch and both digests.
- [VFE-GF-VIEW-4] An acceptance action ([VFE-GF-NGF-2], [VFE-GF-CGF-2], [VFE-GF-EGF-2]) MUST be offered from the viewer of the version to accept, and MUST be disabled until at least one document of that version has been verified and opened by the user: rendered inline, or downloaded when its type is not rendered. When no document of the version can be verified (unreachable, or a digest mismatch), the frontend does not offer the acceptance: it shows the state of each document and says that the author of the framework has to repair its publication. The creation of a Corporation is blocked in the same way at its step 2 ([VFE-CORP-CREATE-2]).

### [VFE-GF-NGF] Network Governance Framework

- [VFE-GF-NGF-1] For the acting Corporation the frontend MUST compute its **NGF state** from `Corporation.accepted_ngf_version`, the version in force of the NGF and `GlobalVariables.ngf_acceptance_deadline` ([VFE-IDX-12]): `ACCEPTED` (the accepted version is the version in force), `DUE` (a newer version is in force and the deadline is in the future), `BLOCKED` (a newer version is in force and the deadline is null or past).
- [VFE-GF-NGF-2] In state `DUE` the frontend MUST show a persistent banner on every page ("Version N of the Network Governance Framework must be accepted before <deadline>") with a **Review and accept** action. In state `BLOCKED` the banner states that the Corporation cannot act until it accepts, and every action of class `DELEGATE_OR_PROPOSAL` or `PROPOSAL_ONLY` of the acting Corporation MUST be disabled with that reason, except the acceptance itself. The actions of class `ACCOUNT` stay available: the messages of the group, which the members need in order to accept through a proposal; the acceptance of the CGF by a delegate; a transfer. The acceptance is [MOD-GF-MSG-3] Accept Governance Framework Version with `network` = true and `version` = the version in force, of class `DELEGATE_OR_PROPOSAL` (message type `AcceptGovernanceFrameworkVersion`); it is exempt from the network acceptance check on both paths, so a blocked Corporation can always accept.
- [VFE-GF-NGF-3] The NGF, its versions, the council that maintains it and the deadline are shown on the Network page ([VFE-PAGE-NET]).

### [VFE-GF-CGF] Corporation Governance Framework

- [VFE-GF-CGF-1] A delegate uses its authorization only after accepting the version in force of the CGF of the Corporation ([GF-CHECK-2]). The state of the connected account for a Corporation is its delegate status ([VFE-CORP-DISC-3]). A member acting through proposals accepts nothing, and neither does the Corporation itself.
- [VFE-GF-CGF-2] When the connected account selects an acting Corporation for which its status is `ACCEPTANCE_REQUIRED`, the frontend MUST open a dialog showing the version in force of the CGF through the viewer, with **Accept** and **Not now**. Accept sends [MOD-GF-MSG-4] Accept Corporation Governance Framework (`corporation_id`, `version` = the `active_version` of the Corporation), signed by the connected account alone and never wrapped in a proposal. Its fee is paid by the Corporation when a fee grant of the account lists `AcceptCorporationGovernanceFramework` ([VFE-TX-PAYER]), else by the account. After **Not now** the account keeps read access, its delegate capability is empty, and a banner offers the acceptance again.
- [VFE-GF-CGF-3] In status `ACCEPTANCE_DUE` the frontend MUST show a banner with the deadline and the same acceptance action; the capability of the account is unchanged until the deadline.
- [VFE-GF-CGF-4] The Delegates section of the Corporation page shows, for each delegate, the version it accepted and its status ([VFE-PAGE-CORP-5]).

### [VFE-GF-EGF] Ecosystem Governance Framework

- [VFE-GF-EGF-1] A Corporation acts in an ecosystem it does not control only after accepting the version in force of its EGF ([GF-CHECK-3]). For the acting Corporation and an ecosystem, the frontend MUST compute the **EGF state** from the `EcosystemAcceptance` entry of the pair, the `active_version` of the ecosystem and its `acceptance_deadline` ([VFE-IDX-12]): `CONTROLLER` (the acting Corporation controls the ecosystem: nothing to accept), `ACCEPTED`, `DUE` (an older version was accepted and the deadline is in the future), `REQUIRED` (no acceptance, or an older version with a deadline that is null or past).
- [VFE-GF-EGF-2] Every action of the acting Corporation that the VPR subjects to the ecosystem acceptance check MUST be preceded, in state `REQUIRED`, by the acceptance: the frontend shows the version in force through the viewer and sends [MOD-GF-MSG-3] Accept Governance Framework Version with `ecosystem_id` and `version`, of class `DELEGATE_OR_PROPOSAL`. The actions concerned are those of the Accreditation module performed under a schema of the ecosystem as applicant, validator, grantor, issuer, verifier or holder: start, renew and validate an onboarding process, self-create an accreditation, set an effective-until date, revoke the entry of another Corporation. The actions that need no acceptance are: withdrawing an onboarding request, revoking an entry of the acting Corporation itself, slashing a participation, revoking a credential, triggering a resolver, repaying a slash, and every act of the controller of the ecosystem.
- [VFE-GF-EGF-3] When the acceptance and the action that follows it take the same path, the frontend SHOULD send them together, acceptance first, after a single confirmation step that describes both: as one transaction carrying the two messages on the delegate path, as one proposal carrying the two messages on the proposal path. When they cannot travel together (the account may execute one directly and not the other), the acceptance goes first, on its own, and the action is offered once the acceptance is recorded.
- [VFE-GF-EGF-4] In state `DUE` the ecosystem page and every page of its schemas MUST show a banner with the deadline and the acceptance action.
- [VFE-GF-EGF-5] A service of the acting Corporation that issues or verifies under a schema whose mode requires no accreditation is bound by the same rule: its exchanges are refused until the Corporation has accepted the EGF. The service console reports such a flow as blocked ([VFE-CON-BLOCK]), and the frontend offers the acceptance from there.

### [VFE-GF-PUB] Publishing a Version

*For the author of a framework: the Corporation for its CGF, the controller of an ecosystem for its EGF. The NGF is published by the council ([VFE-PAGE-NET-COUNCIL]).*

- [VFE-GF-PUB-1] **Add a document** ([MOD-GF-MSG-1], message type `AddGovernanceFrameworkDocument`, class `DELEGATE_OR_PROPOSAL`): the target version (an existing draft version, or the highest existing version plus 1; always greater than the active version: the active version and the former ones cannot be edited), the language of the document (BCP 47), its URL, and the digest computed by the frontend ([VFE-GEN-SRV-1]). The form MUST state that a document already present for the same language in that version is replaced.
- [VFE-GF-PUB-2] **Activate the next version** ([MOD-GF-MSG-2], message type `IncreaseActiveGovernanceFrameworkVersion`, class `DELEGATE_OR_PROPOSAL`): offered when a version equal to the active version plus 1 exists and holds a document in the primary language of the subject. The form takes the **acceptance grace** (`acceptance_grace`, a duration of at least `GlobalVariables.gf_acceptance_grace_min`, entered in days and hours), shows the resulting deadline, and MUST warn that after the deadline the parties that have not accepted the new version cannot act: the delegates of the Corporation for a CGF, the Corporations acting in the ecosystem for an EGF. Activation cannot be undone.
- [VFE-GF-PUB-3] **Acceptance follow-up.** After an activation, and at any time, the author sees who has accepted the version in force: for a CGF, the delegates with their accepted version ([VFE-PAGE-CORP-5]); for an EGF, the Corporations that act in the ecosystem with their accepted version and its date ([VFE-PAGE-ES-2]).

## [VFE-TX] Transaction Execution

### [VFE-TX-SIGN] Signing Model

- [VFE-TX-SIGN-1] **Delegate path.** For a delegable VPR message executed directly, the frontend MUST set the `corporation` field of the message to the `policy_address` of the acting Corporation and its `signer` field to the connected account, and have the connected account sign the transaction. The frontend MUST NOT attempt to produce a signature for a `policy_address`: a group policy account holds no key.
- [VFE-TX-SIGN-2] **Proposal path.** For a VPR message executed by the Corporation itself, the frontend MUST set `signer` to the `policy_address` of the acting Corporation (and `corporation` to the same address, for a message that carries that field; the messages that only a proposal can carry have no `corporation` field), wrap the message in a `MsgSubmitProposal` on that `policy_address`, and have the connected account sign the submission ([VFE-CORP-PROP]).
- [VFE-TX-SIGN-3] **Account path.** Create Corporation, Accept Corporation Governance Framework, a bank send, and the messages of the group (submit, vote, execute, withdraw) are signed by the connected account for itself: their `signer` (or the corresponding field of the group or bank message) is the connected account.
- [VFE-TX-SIGN-4] Amino signing MUST be supported for wallet compatibility; `SIGN_MODE_DIRECT` SHOULD be used when `NEXT_PUBLIC_VERANA_SIGN_DIRECT_MODE` is enabled and the wallet supports it. An account-sequence mismatch MUST be retried once with the expected sequence, which asks the user to sign again, before failing.
- [VFE-TX-SIGN-5] A transaction MAY carry several messages when they share the same path and the same signer ([VFE-GF-EGF-3], [VFE-CORP-CREATE-4]). The confirmation step describes every message, in order.

### [VFE-TX-CLASS] Action Classes

- [VFE-TX-CLASS-1] Every action that leads to a transaction belongs to one class, which decides how the frontend offers it:

  | Class | Who signs | How the frontend offers it |
  |---|---|---|
  | `DELEGATE_OR_PROPOSAL` | a delegate authorized for the message type, or the Corporation through a proposal | Direct execution when the message type is in the delegate capability ([VFE-CORP-CAPS-2]); else the proposal path for a member ([VFE-CORP-CAPS-3]). |
  | `PROPOSAL_ONLY` | the Corporation, through a proposal of its group | Always the proposal path; shown to members, disabled with the reason for an account that is only a delegate. |
  | `ACCOUNT` | the connected account, for itself | Direct execution; no capability is involved. |
  | `COUNCIL` | the council account, through a governance proposal | Offered to the members of a council member Corporation as a proposal of their own group that submits, or votes on, a proposal of the council ([VFE-PAGE-NET-COUNCIL]). |
  | `SERVICE_ONLY` | the VS account of a service | Never built or signed by the frontend. Shown in histories and in the service console. |

- [VFE-TX-CLASS-2] The class of every action is given by the catalog [VFE-TX-CAT]. Four `DELEGATE_OR_PROPOSAL` messages can also be signed by the VS account of a service (Validate Onboarding, Store Digest, Revoke Digest, Trigger Resolver): when a service performs one of them itself, the frontend learns it from the events and from the service console, and offers nothing.

### [VFE-TX-FEE] Network Fee

*In VPR v5 the price of gas is a parameter of the network, fixed for a whole epoch and identical for every validator ([NET-FEE-1], [NET-FEE-2]). The fee a transaction declares is a maximum: the network deducts the required fee and never the excess.*

- [VFE-TX-FEE-1] The frontend MUST estimate the gas of every transaction by simulation against the RPC, and set the gas limit to the simulated gas multiplied by `NEXT_PUBLIC_GAS_ADJUSTMENT` (default 1.3), rounded up. The adjustment is kept low on purpose: the fee is the gas limit times the price, and gas declared but not used is not refunded ([NET-FEE-2]).
- [VFE-TX-FEE-2] The frontend MUST read the current `network_gas_price_native` (the price of one unit of gas in base units of the native denom for the current epoch, [VFE-IDX-18]) and declare the fee `ceil(gas_limit × network_gas_price_native × (1 + NEXT_PUBLIC_FEE_MARGIN))`, in the native denom only. `NEXT_PUBLIC_FEE_MARGIN` defaults to 0. The frontend MUST set the fee and the gas limit itself and MUST ask the wallet not to replace them, where the wallet offers that option.
- [VFE-TX-FEE-3] The confirmation step MUST show the fee as a **maximum**, in VNA and in the main fiat currency: `gas_limit × network_gas_price`, where `network_gas_price` is in minor units of the main fiat currency per unit of gas ([VFE-TX-COSTS-9]).
- [VFE-TX-FEE-4] **Gas cap of fee-granted transactions.** When the fee is to be paid by an account other than the signer ([VFE-TX-PAYER]), the gas limit MUST NOT exceed the sum, over the messages of the transaction, of `GlobalVariables.max_gas_per_msg_type` for the type of each message ([NET-FEE-3]); a message type absent from that map counts as 0. When the gas limit of [VFE-TX-FEE-1] exceeds the cap, the frontend MUST lower it to the cap if the simulated gas itself fits under the cap, and otherwise let the connected account pay the fee, saying so in the confirmation step.
- [VFE-TX-FEE-5] A transaction signed just before the boundary of an epoch and executed just after it can be refused, before any deduction, when the new price is higher. On such a refusal the frontend MUST read the price again and offer to sign the transaction again with the new fee; it MUST NOT sign again without the user.
- [VFE-TX-FEE-6] **Order.** The frontend proceeds in this order: simulate; compute the gas limit ([VFE-TX-FEE-1]); look for a fee grant ([VFE-TX-PAYER-1], comparing its remaining spend with the fee that gas limit gives); when a grant applies, apply the gas cap ([VFE-TX-FEE-4]); compute the fee ([VFE-TX-FEE-2]); check the balance of the account that pays ([VFE-TX-PAYER-2]). The confirmation stays disabled until all of it has settled.

### [VFE-TX-PAYER] Fee Payer Election

- [VFE-TX-PAYER-1] Before broadcasting a message on the delegate path, or an Accept Corporation Governance Framework, the frontend MUST look for a `FeeGrant` of the acting Corporation to the connected account ([VFE-IDX-6]): the grant applies when it lists the type of every message of the transaction, is not expired (`period` set, or `expiration` null or in the future), and its `remaining_spend`, when it has a limit, covers the fee. When it applies, the fee `granter` of the transaction is the `policy_address` of the Corporation; otherwise the connected account pays.
- [VFE-TX-PAYER-2] When a grant applies, the fee is debited as the chain debits it: from the `policy_address` of the sponsor of the Corporation, when a sponsorship that covers fees is active ([VFE-TX-COSTS-7]), its remaining `fee_spend_limit` covers the fee and its balance covers it; else from the `policy_address` of the Corporation itself. The frontend MUST read the spendable balances through the RPC (`cosmos.bank.v1beta1.Query/SpendableBalanceByDenom`). When neither account can pay the fee, the connected account MUST pay instead. A balance that could not be read MUST NOT change the payer.
- [VFE-TX-PAYER-3] The confirmation step MUST state who pays the network fee: the connected account, the Corporation through a fee grant, or the sponsor of the Corporation.
- [VFE-TX-PAYER-4] The messages of the group and a bank send are paid by the connected account.

### [VFE-TX-SIM] Simulation and Cost Preview

- [VFE-TX-SIM-1] Every transaction flow MUST show, before broadcast, a confirmation step with: a description of the effect in plain words, naming the entities by their displayed names and ids; the path (delegate, proposal, account) and the signing account; the maximum network fee and who pays it ([VFE-TX-FEE-3], [VFE-TX-PAYER-3]); every amount the transaction moves besides the fee (escrows, deposits, repayments, transfers), with the account debited ([VFE-TX-COSTS]); any warning of irreversibility (a revocation, a slash, an exclusion, an activation of a governance framework version, a rotation of an identifier, an immutable value being set); and the raw messages, on demand.
- [VFE-TX-SIM-2] Cancel MUST abort without side effect. Confirm broadcasts exactly the previewed messages. A simulation that fails MUST show the error of the chain and MUST NOT allow the broadcast.

### [VFE-TX-COSTS] Trust Fees, Deposits and Other Amounts

The previews of amounts MUST be computed from the live parameters of the chain, never from constants.

- [VFE-TX-COSTS-1] **Parameters.** `trust_deposit_rate`, `vua_reward_rate`, the creation fees (`corporation_creation_fee`, `vs_creation_fee`, `ecosystem_creation_fee`, `credential_schema_creation_fee`, `gf_document_creation_fee`, `digest_creation_fee`), the trust unit peg value, the exchange rate between the main fiat currency and the native denom with its state and expiry, and the network gas price are read from the indexer ([VFE-IDX-18]).
- [VFE-TX-COSTS-2] **Supported pricing asset.** This version of the frontend supports trust fees **only** for Credential Schemas priced in the native denom: `pricing_asset_type` = `COIN` and `pricing_asset` = the native denom (VNA, `uvna` in base units). For a schema priced in another coin or in a fiat currency, the actions that carry trust fees (starting or renewing an onboarding process, validating one, self-creating an accreditation, creating a root accreditation) MUST be disabled with the notice "pricing asset not supported yet"; such a schema stays fully browsable, and its fees are shown in their own unit. Support of the other pricing assets is left to a later version of this specification.
- [VFE-TX-COSTS-3] **Onboarding.** Starting or renewing an onboarding process under a schema priced in the native denom escrows `validation_fees + floor(validation_fees × trust_deposit_rate)`, where `validation_fees` is the value of the validator's entry ([MOD-AC-MSG-1], [MOD-AC-MSG-2]). The preview MUST show both parts, state that the amount is **held in escrow** until the validator validates, that it is returned in full if the request is withdrawn before validation ([MOD-AC-MSG-6]), and that at validation the validator receives the fees less their own deposit part, which becomes trust units of the validator, while the deposit part escrowed by the applicant becomes trust units of the applicant.
- [VFE-TX-COSTS-4] **Creation fees.** The creation of an entry costs a creation fee: an amount defined in the main fiat currency, paid in the native denom at the rate of the block, never refunded. It goes to the distribution pool, and is no deposit: it mints no trust unit. There is one parameter per kind of entry ([VFE-TX-COSTS-1]), and a fee can be zero. Creating a Corporation ([MOD-CO-MSG-1]) costs `corporation_creation_fee`, `gf_document_creation_fee` for its governance framework document and, when an identifier is given, `vs_creation_fee`, all paid by the connected account. Registering a service ([MOD-VS-MSG-1]), and reserving an identifier that is new to an entry ([MOD-VS-MSG-2]), cost `vs_creation_fee`. Creating an ecosystem ([MOD-ES-MSG-1]) costs `ecosystem_creation_fee` and `gf_document_creation_fee`. Creating a credential schema ([MOD-CS-MSG-1]) costs `credential_schema_creation_fee`. Adding a governance framework document for a version and a language that have none ([MOD-GF-MSG-1]) costs `gf_document_creation_fee`. Storing a digest directly ([MOD-DI-MSG-1]) costs `digest_creation_fee`; a digest that a record of an exchange anchors costs none. The preview MUST show each fee as its fiat amount and its estimate in VNA at the current rate, labelled as an estimate, and the account debited. A fee greater than 0 needs a valid exchange rate ([VFE-TX-PRE-1]).
- [VFE-TX-COSTS-5] **Slash repayment.** Repaying a slash ([MOD-TD-MSG-6]) costs the debt recorded in the main fiat currency (`unrepaid_fiat`), paid in the native denom at the current exchange rate between the main fiat currency and the native denom, rounded up: the preview shows the fiat amount and its estimate in VNA.
- [VFE-TX-COSTS-6] **Exchange fees.** Where the frontend shows what issuing or verifying a credential costs (the detail of an accreditation, the join wizard), it MUST obtain the beneficiaries from the indexer ([VFE-IDX-15]) for the schema and the issuer reference, and, for a verification, the verifier reference, and show: the fee of each beneficiary, the total, and the amount the payer adds (`total × trust_deposit_rate`, plus, when the peer is a Verifiable User Agent, `total` times the reward rate declared by the ISSUER entry of the vendor of that user agent, at most `GlobalVariables.vua_reward_rate`, and 0 when that entry is barred). These amounts are paid by the service itself, with its VS account, at each exchange; the frontend never pays them.
- [VFE-TX-COSTS-7] **Funding account.** The amounts a VPR method debits for a Corporation are taken from its funding account, which the frontend resolves as the chain does ([FUND-CHECK-1]): the `policy_address` of its sponsor, when the Corporation elected a sponsor, the `Sponsorship` entry exists and is not expired, it lists the message type or lists none, its `remaining_spend`, when limited, covers the amount, and the balance of the sponsor covers it ([VFE-IDX-7]); else the `policy_address` of the Corporation itself. The preview MUST name the account so resolved ("paid by the Corporation", "paid by its sponsor <name>"), and the frontend MUST check its spendable balance through the RPC before enabling the confirmation.
- [VFE-TX-COSTS-8] **Consumed amount.** The amount an action consumes from the spend limit of a delegate is the amount debited for the Corporation by the message (the escrow of an onboarding, a deposit, a repayment); it is 0 for the other messages. The frontend applies [VFE-CORP-CAPS-6] with it.
- [VFE-TX-COSTS-9] **Display.** An amount in the native denom is entered and shown in VNA with up to 6 decimals; the frontend converts to and from base units without floating-point arithmetic. Next to an amount in VNA the frontend SHOULD show its value in the main fiat currency at the current rate, and next to a fiat-defined amount its estimate in VNA. When the exchange rate is disabled or expired, conversions are shown as unavailable, and the actions that the chain refuses without a valid rate (registering a service, creating a Corporation or an ecosystem, repaying a slash, validating an onboarding process whose escrow holds a deposit) MUST be disabled with that reason.

### [VFE-TX-PRE] Pre-flight Checks

- [VFE-TX-PRE-1] Before it lets the user open the confirmation step of an action, the frontend MUST evaluate the conditions under which the chain would refuse it, from data it already holds or can read from the indexer, and show the reason and the remedy instead of a failed transaction. It evaluates at least:

  | Reason | Condition | Remedy offered |
  |---|---|---|
  | `NGF_BLOCKED` | NGF state of the acting Corporation is `BLOCKED` ([VFE-GF-NGF-1]) | Review and accept the NGF |
  | `CGF_REQUIRED` | delegate status is `ACCEPTANCE_REQUIRED` | Accept the CGF |
  | `EGF_REQUIRED` | EGF state is `REQUIRED` for the ecosystem of the action ([VFE-GF-EGF-2]) | Accept the EGF, in the same flow |
  | `CORPORATION_BARRED` | the `TrustDeposit` of the acting Corporation has `unrepaid_slash` > 0 or `excluded` = true: the Corporation can register no service, create no root accreditation, start, renew or declare no accreditation, and none of its entries is active, so it can validate nothing | Repay the slash ([VFE-PAGE-CORP-3]); an exclusion is lifted by the council only |
  | `BARRED_IN_ECOSYSTEM` | an `EcosystemBar` entry exists for the ecosystem and the acting Corporation ([VFE-IDX-9]), and the Corporation is not the controller: every action of [VFE-GF-EGF-2] that needs the acceptance is refused, and so is a slash it would decide as a validator | The barred participations are listed, each with its repayment action; an exclusion is lifted by the controller only |
  | `COUNTERPARTY_BARRED` | the validator chosen (start, renew) or the applicant (validate) is barred, or barred in the ecosystem | None: choose another validator, or wait |
  | `VALIDATOR_NOT_ACTIVE` | the validator's entry is not an active accreditation | Choose another validator |
  | `ONBOARDING_PENDING` | an onboarding process of the same participation is already pending under the same validator | Open the pending entry |
  | `SUCCESSOR_BLOCKED` | a validated entry of the same participation under the same validator never expires | Ask the validator to set an effective-until date, or revoke the entry |
  | `ENTRY_LIMIT` | the participation already holds two current entries under that validator, or `accreditation_max_entries_per_participation` entries in all | Wait for an entry to end, or revoke one |
  | `PRICING_UNSUPPORTED` | [VFE-TX-COSTS-2] | None |
  | `NO_EXCHANGE_RATE` | [VFE-TX-COSTS-9] | None: wait for the next update of the rate |
  | `INSUFFICIENT_FUNDS` | neither the sponsor, when one applies, nor the Corporation itself can cover the amount ([VFE-TX-COSTS-7]) | Send VNA to the Corporation |
  | `SPEND_LIMIT` | [VFE-CORP-CAPS-6] | The proposal path |
  | `NOT_AUTHORIZED` | [VFE-CORP-CAPS-3] | The proposal path, for a member |

- [VFE-TX-PRE-2] A pre-flight check never replaces the chain. When a transaction is refused for a reason the pre-flight did not foresee, [VFE-CORP-CAPS-4] and [VFE-TX-UX-1] apply.

### [VFE-TX-UX] Broadcast Progress

- [VFE-TX-UX-1] The progress of a transaction MUST be shown as a notification that does not block the page: *in progress* (waiting for the signature, then broadcasting), *processing* (the hash is known and linked to `NEXT_PUBLIC_VERANA_EXPLORER_URL`), then *success* or *error* (a message in plain words; the raw error of the chain is kept in the details). A refusal of the signature by the user closes the notification without an error.
- [VFE-TX-UX-2] After a successful broadcast, the refresh of the data MUST follow the block-wait rule ([VFE-DATA-WS-4]), so that the interface never shows the state from before the transaction as if it were current.
- [VFE-TX-UX-3] After a proposal is submitted, the notification links to the proposal; when the option of [VFE-CORP-PROP-6] was used, it also states whether the proposal executed.
- [VFE-TX-UX-4] **Outcome of a proposal.** Wherever this specification says what follows the success of an action (opening the entity created, resuming a form, proposing a next step, reporting to a service console), it applies once the message has executed: at once on the delegate path; on the proposal path, when the proposal executes with the result `SUCCESS`, the ids of what was created being read from the events of that execution through the indexer. A proposal that stays open ends the flow with the notification of [VFE-TX-UX-3] and nothing else: the user comes back to the action once the proposal has executed. A proposal that executes with the result `FAILURE` is shown as an error, with its link.

### [VFE-TX-FALLBACK] Proposal Path

- [VFE-TX-FALLBACK-1] When an action goes through a proposal ([VFE-CORP-CAPS-3], or an action of class `PROPOSAL_ONLY`), the user fills the same form as for a direct execution, and the confirmation step ([VFE-TX-SIM]) opens in **proposal mode**: it shows the exact message, with its fields set per [VFE-TX-SIGN-2], wrapped in a `MsgSubmitProposal` on the `policy_address` of the acting Corporation; a title and a summary prefilled from the description of the action, which the user MAY edit; the option of [VFE-CORP-PROP-6]; and what the message will cost the Corporation when it executes ([VFE-CORP-PROP-7]). The user does not go through the composer for a single action.
- [VFE-TX-FALLBACK-2] The composer ([VFE-CORP-PROP-4]) is for proposals that carry several messages, or messages no page offers.

### [VFE-TX-CAT] Action Catalog

- [VFE-TX-CAT-1] The table lists every message the frontend builds, the name under which the action is shown, its class and where it is offered. The message of a `MsgType` value `X` is the chain's `MsgX`. The messages a module calls internally are not actions and do not appear.

  | Action | Message | Class | Offered on |
  |---|---|---|---|
  | Create Corporation | `CreateCorporation` [MOD-CO-MSG-1] | `ACCOUNT` | [VFE-CORP-CREATE] |
  | Accept the Corporation governance framework | `AcceptCorporationGovernanceFramework` [MOD-GF-MSG-4] | `ACCOUNT` | [VFE-GF-CGF-2] |
  | Send VNA | `cosmos.bank.v1beta1.MsgSend` | `ACCOUNT` | [VFE-PAGE-ACCT-8] |
  | Submit, vote, execute, withdraw a proposal | `cosmos.group.v1.MsgSubmitProposal`, `MsgVote`, `MsgExec`, `MsgWithdrawProposal` | `ACCOUNT` | [VFE-CORP-PROP]; executing a proposal of the council: [VFE-PAGE-NET-COUNCIL-4] |
  | Change the identifier of the Corporation | `UpdateCorporation` [MOD-CO-MSG-2] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CORP-1] |
  | Accept a governance framework version (network, ecosystem) | `AcceptGovernanceFrameworkVersion` [MOD-GF-MSG-3] | `DELEGATE_OR_PROPOSAL` | [VFE-GF-NGF-2], [VFE-GF-EGF-2] |
  | Add a governance framework document (Corporation, ecosystem) | `AddGovernanceFrameworkDocument` [MOD-GF-MSG-1] | `DELEGATE_OR_PROPOSAL` | [VFE-GF-PUB-1] |
  | Activate the next governance framework version (Corporation, ecosystem) | `IncreaseActiveGovernanceFrameworkVersion` [MOD-GF-MSG-2] | `DELEGATE_OR_PROPOSAL` | [VFE-GF-PUB-2] |
  | Grant a delegate authorization | `GrantDelegateAuthorization` [MOD-DE-MSG-3] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CORP-5] |
  | Revoke a delegate authorization | `RevokeDelegateAuthorization` [MOD-DE-MSG-4] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CORP-5] |
  | Revoke a sponsorship | `RevokeSponsorship` [MOD-DE-MSG-11] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CORP-6] |
  | Repay a slash | `RepaySlash` [MOD-TD-MSG-6] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CORP-3], [VFE-PAGE-AC-ACT-9] |
  | Register a service | `RegisterVerifiableService` [MOD-VS-MSG-1] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-SVC-FORM], [VFE-PROV-6] |
  | Update a service (VS account and its configuration, reserved identifier) | `UpdateVerifiableService` [MOD-VS-MSG-2] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-SVC-FORM], [VFE-PAGE-SVC-6] |
  | Trigger a resolver | `TriggerResolver` [MOD-AC-MSG-15] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-SVC-7], [VFE-PAGE-AC-ACT] |
  | Create an ecosystem | `CreateEcosystem` [MOD-ES-MSG-1] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-ES-LIST-3] |
  | Change the identifier of an ecosystem | `UpdateEcosystem` [MOD-ES-MSG-2] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-ES-3] |
  | Archive or unarchive an ecosystem | `ArchiveEcosystem` [MOD-ES-MSG-3] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-ES-3] |
  | Create a credential schema | `CreateCredentialSchema` [MOD-CS-MSG-1] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CS-FORM] |
  | Update a credential schema | `UpdateCredentialSchema` [MOD-CS-MSG-2] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CS-2] |
  | Archive or unarchive a credential schema | `ArchiveCredentialSchema` [MOD-CS-MSG-3] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CS-2] |
  | Create a root accreditation | `CreateRootAccreditation` [MOD-AC-MSG-7] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CS-4] |
  | Start an onboarding process | `StartOnboarding` [MOD-AC-MSG-1] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-JOIN] |
  | Self-create an accreditation | `SelfCreateAccreditation` [MOD-AC-MSG-14] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-JOIN] |
  | Renew an onboarding process | `RenewOnboarding` [MOD-AC-MSG-2] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-AC-ACT] |
  | Withdraw an onboarding request | `WithdrawOnboardingRequest` [MOD-AC-MSG-6] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-AC-ACT] |
  | Validate an onboarding process | `ValidateOnboarding` [MOD-AC-MSG-3] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-AC-ACT], [VFE-CON-TASK-2] |
  | Set the effective-until date of an accreditation | `SetAccreditationEffectiveUntil` [MOD-AC-MSG-8] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-AC-ACT] |
  | Revoke an accreditation | `RevokeAccreditation` [MOD-AC-MSG-9] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-AC-ACT] |
  | Slash a participation | `SlashParticipationTrustDeposit` [MOD-AC-MSG-12] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-AC-ACT] |
  | Exclude a participation, or lift its exclusion | `SetParticipationExclusion` [MOD-AC-MSG-13] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-AC-ACT], [VFE-PAGE-ES-6] |
  | Revoke a credential | `RevokeDigest` [MOD-DI-MSG-2] | `DELEGATE_OR_PROPOSAL` | [VFE-PAGE-CS-5] |
  | Store a digest | `StoreDigest` [MOD-DI-MSG-1] | `DELEGATE_OR_PROPOSAL` | the expert entry of the composer only ([VFE-TX-CAT-2]) |
  | Elect or clear a sponsor | `SetSponsor` [MOD-CO-MSG-4] | `PROPOSAL_ONLY` | [VFE-PAGE-CORP-6] |
  | Grant a sponsorship | `GrantSponsorship` [MOD-DE-MSG-10] | `PROPOSAL_ONLY` | [VFE-PAGE-CORP-6] |
  | Rotate the identifier of a service | `RotateVerifiableIdentifier` [MOD-VS-MSG-3] | `PROPOSAL_ONLY` | [VFE-PAGE-SVC-6] |
  | Change members, decision policy or metadata of the group | `cosmos.group.v1.MsgUpdateGroupMembers`, `MsgUpdateGroupPolicyDecisionPolicy`, `MsgUpdateGroupMetadata`, `MsgUpdateGroupPolicyMetadata` | `PROPOSAL_ONLY` | [VFE-PAGE-CORP-4] |
  | Transfer from the Corporation | `cosmos.bank.v1beta1.MsgSend` from the `policy_address` | `PROPOSAL_ONLY` | [VFE-PAGE-CORP-1] |
  | Network governance (parameters, network slash, exclusion of a Corporation, NGF, exchange rates, council membership and policy) | the messages of [VFE-PAGE-NET-COUNCIL-5] | `COUNCIL` | [VFE-PAGE-NET-COUNCIL] |
  | Record a credential issuance, record a credential presentation | `RecordCredentialIssuance` [MOD-AC-MSG-10], `RecordCredentialPresentation` [MOD-AC-MSG-16] | `SERVICE_ONLY` | not offered |

- [VFE-TX-CAT-2] Store Digest ([MOD-DI-MSG-1]) has no form of its own: a service anchors the digests of the credentials it issues through its issuance transactions. A delegate authorization may list it, and a proposal may carry it through the expert entry of the composer ([VFE-CORP-PROP-4]).
- [VFE-TX-CAT-3] **Facts per message.** What the frontend needs to know of a message before it offers it. A message absent from the table needs no acceptance of an EGF, moves no amount, needs no exchange rate, and is signed by no VS account.

  | Message | EGF acceptance ([VFE-GF-EGF-2]) | Amount debited for the Corporation ([VFE-TX-COSTS]) | Needs a valid exchange rate | Also signed by a VS account |
  |---|---|---|---|---|
  | `CreateCorporation` | no | the creation fees of the Corporation, of its governance framework document and, when an identifier is given, of the identifier, from the connected account | yes | no |
  | `RegisterVerifiableService` | no | the creation fee of the identifier | yes | no |
  | `UpdateVerifiableService` | no | the creation fee of an identifier, when it reserves one that is new to the entry; none otherwise | yes, when it reserves one | no |
  | `CreateEcosystem` | no | the creation fees of the ecosystem and of its governance framework document | yes | no |
  | `CreateCredentialSchema` | no | the creation fee of the schema | yes | no |
  | `AddGovernanceFrameworkDocument` | no | the creation fee of the document, when it creates one for the version and the language; none otherwise | yes, when it creates one | no |
  | `StartOnboarding`, `RenewOnboarding` | yes | the escrow | no | no |
  | `ValidateOnboarding` | yes | none: it settles the escrow | yes, when the escrow holds a deposit | yes |
  | `SelfCreateAccreditation` | yes | none | no | no |
  | `SetAccreditationEffectiveUntil` | yes, unless the Corporation controls the ecosystem | none | no | no |
  | `RevokeAccreditation` | yes for the entry of another Corporation; no for its own | none: it returns an escrow in progress | no | no |
  | `WithdrawOnboardingRequest` | no | none: it returns the escrow | no | no |
  | `RepaySlash` | no | the repayment | yes | no |
  | `TriggerResolver` | no | none | no | yes |
  | `RevokeDigest` | no | none | no | yes |
  | `StoreDigest` | no | the creation fee of the digest, when it creates one | yes, when it creates one | yes |

## [VFE-DATA] Data Access

### [VFE-DATA-SRC] Sources

- [VFE-DATA-SRC-1] Every read of the registry MUST use the REST API of the indexer; trust resolution MUST use the resolve method of the indexer or the inline trust enrichment of its list and get methods ([VFE-IDX-21]); real-time updates MUST use its event subscription ([VFE-IDX-23]). The frontend MUST NOT depend on a chain LCD/REST node: the only chain-facing endpoint is the RPC of [VFE-DATA-SRC-2].
- [VFE-DATA-SRC-2] The chain RPC is used for: the simulation and the broadcast of transactions, the status of the node (chain id, latest height), and the account-local ABCI queries (bank balances, account number and sequence).
- [VFE-DATA-SRC-3] The only other origins the frontend calls are: the service consoles of the services of the discovered Corporations ([VFE-CON]), the onboarding offer of a validator ([VFE-OBS]), the API of a provider ([VFE-PROV]), the faucet ([VFE-PAGE-ACCT-3]), the status route of the Verana Graph when one is configured ([VFE-GEN-LAYOUT-5]), and the URLs of governance framework documents, logos and avatars, which are untrusted content ([VFE-SEC-2]). Links to the explorer and to the visualizer are navigations, not calls.

### [VFE-DATA-IDX] Indexer Conventions

- [VFE-DATA-IDX-1] List views MUST use the keyset pagination of the indexer (a `limit`, and a cursor on the id, ascending or descending) with **previous / next** paging. Numbered page controls MUST NOT be shown: no total count exists. Sorting or filtering a fetched window on the client is permitted, and MUST be labelled as limited to the loaded results when the window is partial. The only exception is the search of [VFE-PAGE-DISCOVER-1], which defines its own window.
- [VFE-DATA-IDX-2] The trust enrichment of cards and lists MUST come from the inline enrichment of the corporation, service, ecosystem and accreditation methods (a summary or a full form, [VFE-IDX-21]), never from one resolve call per row.
- [VFE-DATA-IDX-3] The frontend reads the latest state. A page that issues several requests MAY pin them to one block height where the indexer supports it.
- [VFE-DATA-IDX-4] The VPR stores current state only: an accreditation that expires or is revoked is deleted, and no entity keeps its history. Everything the frontend shows about the past (ended accreditations, former identifiers, former governance framework acceptances, slashes, exchange records) comes from the history the indexer keeps ([VFE-IDX-24]). A history panel is rendered newest first, each item with its date, its transaction (linked to the explorer), the action in plain words, and the fields it changed.

### [VFE-DATA-WS] Live Updates

- [VFE-DATA-WS-1] While a wallet is connected, the frontend MUST maintain event subscriptions ([VFE-IDX-23]) covering **every discovered Corporation** ([VFE-CORP-DISC]), not only the acting one, so that activity in another Corporation can surface as an attention indicator in the selector ([VFE-CORP-SEL-5]), and a **network** subscription for the events that concern every user: the activation of an NGF version, a change of network parameters, an update or an expiry of the exchange rate, the boundary of an epoch. It also maintains an **account** subscription, for the events that concern the connected account itself (a delegate authorization granted to it or revoked, its addition to a group or its removal), so that a Corporation not yet discovered appears ([VFE-CORP-DISC-5]). The set of subscriptions MUST follow the changes of discovery. Without a connected wallet only the network subscription is kept.
- [VFE-DATA-WS-2] The client MUST: wait for the ready message of a subscription; treat the per-block envelopes as a heartbeat, with a liveness timeout of twice the block interval the indexer announces; detect gaps (a block height greater than the previous one plus 1); reconnect with exponential backoff; and, before resuming, catch up through the event list of the indexer from the last height it processed, deduplicating events by transaction hash and message index.
- [VFE-DATA-WS-3] An event names what caused it: a VPR message type (a `MsgType` value), a message of the group, or an operation of the chain itself (the expiry of an accreditation or of a digest, the boundary of an epoch); the frontend routes on it. Events of the **acting** Corporation MUST drive targeted refreshes:
  - accreditation and onboarding events refresh the accreditation views and the pending-tasks badge;
  - delegation events and group events run discovery again ([VFE-CORP-DISC-5]) and refresh the proposals badge ([VFE-CORP-PROP-2]);
  - governance framework events (a document added, a version activated, an acceptance recorded) refresh the states of [VFE-GF] and their banners;
  - trust deposit events (a mint, a slash, a repayment, an exclusion set or lifted) refresh the trust deposit views and the pre-flight data ([VFE-TX-PRE]);
  - service events (a registration, an update, a rotation, a resolver trigger) refresh the Services page and invalidate the resolve cache of the identifier ([VFE-DATA-RESOLVE-2]);
  - sponsorship events refresh the Sponsorship section and the funding account of previews;
  - corporation, ecosystem and schema events refresh the corresponding views when open.

  Events of a discovered Corporation that is **not** acting MUST at least refresh its indicator counts in the selector; the full refresh of its views waits until it becomes acting.
- [VFE-DATA-WS-4] **Block-wait rule.** After broadcasting a transaction accepted at height `H`, the corporation-scoped reads MUST wait until the subscription has delivered the envelope of a block of height `H` or more, with a bounded timeout (RECOMMENDED: 15 seconds) after which the frontend polls the height of the indexer ([VFE-IDX-22]), so that the data read includes the effects of the transaction.
- [VFE-DATA-WS-5] When the subscription cannot be established, the frontend MUST keep working by reading on navigation and after its own transactions, and MUST show a discreet "live updates unavailable" indicator.

### [VFE-DATA-RESOLVE] Trust Resolution

- [VFE-DATA-RESOLVE-1] A detail page that shows the trust context of an identifier MUST call the resolve method of the indexer ([VFE-IDX-21]) and select only the sections it renders: the essential credentials, and where needed the accreditations of the identifier, the service endpoints of its DID Document, and the credentials it presents.
- [VFE-DATA-RESOLVE-2] Resolve results MAY be cached on the client with a short lifetime (RECOMMENDED: 60 seconds) and with deduplication of requests in flight. A cache entry MUST be invalidated when an event that concerns the trust of that identifier arrives on a subscription.
- [VFE-DATA-RESOLVE-3] The frontend performs no trust resolution of its own and verifies no credential: the resolver of the indexer the deployment is configured with is the resolver of the frontend, with its whitelists ([WL-VPR], [WL-ECS]). The Dashboard names that indexer ([VFE-PAGE-DASH-2]).

## [VFE-TRUST] Trust Display

### [VFE-TRUST-STATE] Trust States

- [VFE-TRUST-STATE-1] The trust state shown for an identifier MUST derive exclusively from resolver data: **trusted** when the resolver evaluated it as trusted and the result has not expired (`expiresAtTime` null or in the future); **untrusted** when the resolver evaluated it and it is not trusted, including when a persisted `expiresAtTime` has passed; **unresolved** when no evaluation is available.
- [VFE-TRUST-STATE-2] The three states MUST be visually distinct (trusted: a green certificate motif; untrusted: a warning motif; unresolved: a neutral question motif), never by color alone, and MUST be shown wherever an identifier is rendered as a card or a header: Corporations, services, ecosystems, validators, issuers, verifiers, peers of a flow.
- [VFE-TRUST-STATE-3] **Reasons.** When the resolver gives the reasons of its result ([VFE-IDX-21]), the frontend MUST show them in plain words next to the state, on detail pages and in the tooltip of the icon elsewhere. It MUST be able to render at least: an essential credential is missing, expired or revoked; the issuer of a credential is not authorized for its schema; a participation or a Corporation in the chain of trust is **excluded** ([TR-12]); the ecosystem of an essential credential is not in the whitelist of the resolver ([TR-7]); the identifier was **rotated** and the result relies on a former identifier that remains acceptable until the end of its transition window ([TR-10]), shown as a warning on a trusted result, with the date.
- [VFE-TRUST-STATE-4] **Sanction marker.** A slash debt bars a party from acting and withdraws no trust ([TR-12]): a barred participation or Corporation that is not excluded stays trusted. The frontend MUST therefore show the sanction separately from the trust state, as the markers of [VFE-TRUST-BADGE-4], and MUST NOT present a debt as a loss of trust.

### [VFE-TRUST-CLAIMS] Identity Claims

- [VFE-TRUST-CLAIMS-1] The **names** shown on cards and headers (the name of a service, the name of its controller) MUST be the resolved names the indexer returns for the identifier ([VFE-IDX-21]), and a name MUST always be shown with the trust state that the indexer returns beside it ([VFE-TRUST-STATE]). The indexer returns no resolved name when no authorized issuer of an ecosystem of its whitelist stands behind it, for example for a credential whose issuer is not authorized for its schema: the frontend then shows the identifier as the name ([VFE-TRUST-CLAIMS-3]) and MUST NOT take a name from the claims of a credential. The other elements of the identity come from the claims of the essential credentials the resolver returns for the identifier, with the attribute names of the VT spec v5, and are shown only when the indexer returns the resolved names ([VFE-TRUST-CLAIMS-4]):

  | Element shown | Source |
  |---|---|
  | Service name | the resolved name of the service |
  | Service description | Service credential `description` (rendered per `descriptionFormat`) |
  | Service type | Service credential `type` |
  | Service logo | Service credential `logoUri` |
  | Minimum age | Service credential `minimumAgeRequired`, rendered as `18+`, `0+`, … |
  | Terms and privacy links | Service credential `termsAndConditionsUri`, `privacyPolicyUri` |
  | Organization name | the resolved name of the controller, of kind Organization |
  | Organization logo | Organization credential `logoUri` |
  | Country flag | Organization credential `legalJurisdiction`: the flag of its first two letters when they are an ISO 3166-1 alpha-2 country code; no flag for the codes that are not a country (an international organization). Persona credential `controllerCountryCode`. |
  | Legal address | Organization credential `legalAddress` (a structured address, rendered on several lines) |
  | Registration | Organization credential `registrationAuthorityId` (with `otherRegistrationAuthorityId` when the register has no code of its own) and `registrationAuthorityEntityId`, then each entry of `otherRegistrations`; `lei` when present |
  | Kind and legal form | Organization credential `entityCategory`, `entityLegalFormCode`, and `otherLegalForm` when it is given |
  | Persona name | the resolved name of the controller, of kind Persona |
  | Persona avatar, description | Persona credential `avatarUri`, `description` (per `descriptionFormat`) |
  | Issuer of a credential | the identifier of the issuer, linked to its service page or card |

- [VFE-TRUST-CLAIMS-2] A service is shown by its Service credential and by the identity of its controller: the Organization or the Persona credential presented by the service itself, or by the issuer of its Service credential ([VS-REQ-3], [VS-REQ-4]). A Corporation is shown by the identity resolved for its own identifier.
- [VFE-TRUST-CLAIMS-3] When a logo or an avatar is absent, fails to load or is not shown ([VFE-TRUST-CLAIMS-4]), the frontend MUST render a deterministic placeholder derived from the identifier, generated in the browser: the frontend MUST NOT send identifiers to a third-party service to obtain an image. The failure of an external image MUST NOT break the card. When no name can be resolved, the identifier itself is the name.
- [VFE-TRUST-CLAIMS-4] **No resolved name, no identity.** When the indexer returns no resolved name for an identifier, nobody the resolver trusts stands behind the credentials the identity would be read from. On a card or a header the frontend MUST then show none of the elements of the table of [VFE-TRUST-CLAIMS-1] that come from those credentials: no logo or avatar, no description, no type, no minimum age, no link, no flag, no address, no registration, no legal form. It shows the identifier as the name, the placeholder of [VFE-TRUST-CLAIMS-3] and the trust state. The credentials stay listed on the detail page of the identifier, and the reasons of the trust state say why they are not accepted ([VFE-TRUST-STATE-3]). A view that shows the claims of such a credential shows them as the content of that credential, marked as not accepted, never as the identity of the service or of its controller.

### [VFE-TRUST-BADGE] Badges

- [VFE-TRUST-BADGE-1] **Roles.** Accreditation role badges MUST use one palette across the whole application: ECOSYSTEM purple, ISSUER_GRANTOR blue, VERIFIER_GRANTOR slate, ISSUER green, VERIFIER orange, HOLDER pink (light backgrounds with dark text in the light theme, and the equivalents of the dark theme). The labels are: Ecosystem, Issuer Grantor, Verifier Grantor, Issuer, Verifier, Holder.
- [VFE-TRUST-BADGE-2] **Accreditation states.** The state of an accreditation entry is given by the indexer ([VFE-IDX-14]), which derives it from the VPR definitions; the frontend does not compute it:

  | State | Meaning | Badge |
  |---|---|---|
  | `PENDING` | created by Start Onboarding and never validated (`effective_from` null) | yellow |
  | `FUTURE` | validated, `effective_from` in the future, neither its participation nor its Corporation barred | neutral |
  | `ACTIVE` | effective, not ended, neither its participation nor its Corporation barred | green |
  | `SUSPENDED` | validated and not ended (effective, or still to start), but its participation or its Corporation is barred: the entry is not active while the bar lasts | red outline |
  | `EXPIRED` | ended by reaching its `effective_until` (history only: the entry no longer exists) | gray |
  | `REVOKED` | ended by a revocation (history only) | gray |
  | `SLASHED` | ended by an ecosystem slash of its participation (history only) | strong red |
  | `WITHDRAWN` | a request withdrawn before any validation (history only) | gray |

  An `ACTIVE` entry whose `effective_until` falls within `NEXT_PUBLIC_SHOW_ACCREDITATION_EXPIRE_BEFORE_DAYS` MUST also show an "expires soon" indicator (yellow).
- [VFE-TRUST-BADGE-3] **Onboarding state.** The `onboarding_state` of an entry (PENDING yellow, VALIDATED green) is shown separately from its accreditation state. An entry that is `ACTIVE` with an `onboarding_state` of PENDING is under renewal, and MUST be labelled so.
- [VFE-TRUST-BADGE-4] **Sanction markers.** On a participation or a Corporation: **Slash debt** (`unrepaid_slash` > 0; red, with the amount to repay on hover), **Excluded** (`excluded` = true; strong red). On a Corporation in the context of an ecosystem: **Barred in this ecosystem** (an `EcosystemBar` entry exists). A participation or a Corporation that was slashed and repaid, and is not excluded, carries a neutral **Slashed n times** note (`slash_count`), never a red marker.
- [VFE-TRUST-BADGE-5] **Schema declaration.** A Credential Schema is shown with badges for: subject kind (Service, Person), presentation mode (Public, On request, On approval; none for a Person schema), credential format (W3C JSON-LD, AnonCreds, SD-JWT, mdoc), credential anchoring (No digest, Digest, Revocable digest), the three onboarding modes (issuer, verifier, holder), and **Essential schema** with its kind when the indexer identifies it as one ([VFE-IDX-13]).
- [VFE-TRUST-BADGE-6] **Governance framework states.** `ACCEPTED` green, `DUE` yellow with the deadline, `REQUIRED` and `BLOCKED` red ([VFE-GF]).
- [VFE-TRUST-BADGE-7] Every badge has a text label and an accessible name; a badge is never an icon alone, and icons are components of the interface, not characters of a font used as symbols.

## [VFE-PAGE] Pages

### [VFE-PAGE-NAV] Navigation and Routes

- [VFE-PAGE-NAV-1] Primary navigation, in this order: **Dashboard**, **Account**, **Corporation** (badge: proposals awaiting the vote of the connected account), **Services** (badge: open tasks of the services, when sessions are open), **Ecosystems**, **Discover & Join**, **Pending Tasks** (badge: [VFE-PAGE-PENDING-6]), **Network**, **Settings**.
- [VFE-PAGE-NAV-2] A **guest** sees Dashboard, Discover & Join, Network and Settings. An **account without a Corporation** sees the same, plus Account, and Corporation, whose page shows the "Create your Corporation" call to action ([VFE-CORP-CREATE-1]). Services, Ecosystems and Pending Tasks appear with an acting Corporation only; their routes, opened without one, show the same call to action.
- [VFE-PAGE-NAV-3] **Routes.** The frontend MUST expose the following routes, so that every view can be linked. The tab of a page and the item selected in it are query parameters.

  | Path | Page | Needs |
  |---|---|---|
  | `/` | redirects to `/dashboard` | nothing |
  | `/dashboard` | Dashboard | nothing |
  | `/account` (`?getVNA=true`, `?send=<address>`) | Account; the parameters open the Get VNA and Send VNA flows | wallet |
  | `/corporation` (`?tab=overview\|members\|governance\|trust-deposit\|delegates\|sponsorship\|proposals`, `&proposal=<id>`) | Corporation page of the acting Corporation | acting Corporation |
  | `/corporation/new` | Corporation creation wizard | wallet |
  | `/corporations/<id>` | Public profile of any Corporation | nothing |
  | `/services` | Services of the acting Corporation | acting Corporation |
  | `/services/new` | Register a service | acting Corporation |
  | `/services/providers` | Providers | acting Corporation |
  | `/services/providers/<id>` (`?entry=<id>`, `&item=<id>`) | Provider page, by the id of the service entry of the provider on the registry; `entry` selects one of the entries the provider declares ([VSP-DISC-1]), by the fragment of its id in the DID Document; `item` opens the creation of a hosted service from that item | acting Corporation |
  | `/services/<id>` (`?tab=overview\|accreditations\|credentials\|presentations\|flows\|configuration\|activity`, `&credential=<id>`, `&issued=<id>`, `&presentation=<id>`) | Service page; the Presentations, Flows and Configuration tabs only for the Corporation that owns the service; the three parameters select a credential held, a credential issued or a presentation ([VFE-CON-CRED], [VFE-CON-ISSUED], [VFE-CON-PRES]) | nothing |
  | `/services/<id>/flows/<flowId>` | Flow page | acting Corporation, console session |
  | `/ecosystems` | Ecosystems of the acting Corporation | acting Corporation |
  | `/ecosystems/add` | Create an ecosystem | acting Corporation |
  | `/ecosystems/<id>` (`?tab=overview\|governance\|schemas\|participants\|sanctions\|activity\|json`) | Ecosystem page | nothing |
  | `/credential-schemas/add?ecosystem=<id>` | New schema wizard | acting Corporation, controller of the ecosystem |
  | `/credential-schemas/<id>` (`?tab=overview\|accreditations\|credentials\|activity\|json`, `&accreditation=<id>`) | Credential Schema page | nothing |
  | `/accreditations/<id>` | redirects to the Accreditations tab of the schema of the entry, with the entry selected | nothing |
  | `/join` (`?ecosystem=&schema=&role=&validator=&service=`) | Join wizard, prefilled from the parameters | acting Corporation |
  | `/discover` | Discover & Join | nothing |
  | `/pendingtasks` (`?task=<key>`) | Pending Tasks | acting Corporation |
  | `/network` (`?tab=framework\|council\|parameters\|sanctions`, `&proposal=<id>`) | Network | nothing |
  | `/settings` | Settings | nothing |

- [VFE-PAGE-NAV-4] **Guards.** A route that needs a wallet, opened without one, shows a "Connect your wallet to continue" state in place, and loads the page once the wallet is connected; it does not send the user elsewhere. The pages of ecosystems, schemas, accreditations, services and Corporations are public: a guest reads them, and sees no action.
- [VFE-PAGE-NAV-5] **Breadcrumbs.** Detail pages show their path: Ecosystems, the ecosystem, the schema, the accreditation; Services, the service, the flow; Corporation, the proposal. Each element is a link.
- [VFE-PAGE-NAV-6] **Links into a Corporation.** A link to a view that belongs to a Corporation (a proposal, a pending task, a flow, the configuration of a service) carries that Corporation as `corporation=<id>`. When it is not the acting Corporation and the connected account can act for it, the frontend offers to switch ("This belongs to <name>. Switch?") and opens the view after the switch; when the account cannot act for it, the frontend says that the view is not available to this account. The `<key>` of a pending task is its kind and its id: `accreditation:<id>`, `proposal:<id>`, `acceptance:<framework>:<id>`, `debt:<corporation or participation>`, `task:<vsId>:<taskId>`, `council:<proposal id>`.

### [VFE-PAGE-DASH] Dashboard

- [VFE-PAGE-DASH-1] **Network activity** ([VFE-IDX-20]): four tiles (ecosystems, credential schemas, credential presentations recorded, trust units held on the network with their score in the main fiat currency); an activity chart of the credentials issued and presented, by hour or by day, over a range the user selects (24 hours, 7 days by default, 30 days, 90 days), with the change against the previous period of the same length; the current accreditations by role, as bars; the six ecosystems and the six schemas with the most activity, as tables linking to their pages. When the statistics cannot be read: "Network statistics are unavailable right now", with a retry.
- [VFE-PAGE-DASH-2] **Network identity and components.** The page names the network (its name, its chain id, whether it is a test network), shows the height of the last block, and names the indexer the deployment reads, whose resolver decides every trust state the frontend shows ([VFE-DATA-RESOLVE-3]). The health and the version of each component are in the status group of the shell ([VFE-GEN-LAYOUT-5]).
- [VFE-PAGE-DASH-3] **Network panel** ([VFE-IDX-18]): the version in force of the Network Governance Framework, linking to the Network page; the price of gas in the main fiat currency and in the native denom; the trust unit peg value and its decay per epoch; the exchange rate between the main fiat currency and the native denom, with the time of its last update and its expiry, and a warning when it is disabled or expired; the time of the next epoch boundary.
- [VFE-PAGE-DASH-4] **Wallet card.** For a guest: a call to connect a wallet. For a connected account that acts for no Corporation: "Create your Corporation". For an acting Corporation: its name and trust state, the score of its trust deposit, and its **attention list**: the number of items of each kind of [VFE-PAGE-PENDING-1], each linking to Pending Tasks, and the banners of [VFE-GF] in force.
- [VFE-PAGE-DASH-5] **Live activity.** A feed of the latest events of the network, read from the event list of the indexer ([VFE-IDX-23], network scope) and refreshed at each block while the Dashboard is visible: six at a time, each in plain words with its time and a link to the entity concerned; the feed can be paused, and the events that arrive while it is paused are announced as "Show n new".
- [VFE-PAGE-DASH-6] **Getting started.** For a guest and for an account without a Corporation: the three steps (connect a wallet, create a Corporation, join an ecosystem or create one), and the few services of the network with the most recorded activity ([VFE-IDX-20]), shown as trust cards.

### [VFE-PAGE-ACCT] Account

*Scope: the connected account itself. What a Corporation owns is on the Corporation page.*

- [VFE-PAGE-ACCT-1] The page MUST show the address of the account (copy, QR code, explorer link), the chain id, and its spendable balance in VNA, read through the RPC; the low-balance warning follows [VFE-WALLET-5].
- [VFE-PAGE-ACCT-2] **Corporations.** The page lists the Corporations of the account ([VFE-CORP-DISC]) with the row display of the selector ([VFE-CORP-SEL-1]) and, for a delegate, a summary of its authorization: the number of message types, the remaining spend, the expiration, the delegate status with its action when an acceptance is due or required ([VFE-GF-CGF]). Selecting a row makes that Corporation the acting one and opens its page. A **Refresh** action runs discovery again. Corporation creation is not offered here: a short notice points to the Corporation page and to the selector ([VFE-CORP-CREATE-1]). When the account is the VS account of a service, the page says so ([VFE-CORP-DISC-4]).
- [VFE-PAGE-ACCT-3] **Get VNA.** When `NEXT_PUBLIC_VERANA_FAUCET_URL` is set, the page MUST offer a faucet flow for the connected account, against the [Faucet Service Specification](../../v4/verana-faucet/spec.md); when it is unset the action MUST NOT be shown.
- [VFE-PAGE-ACCT-4] When the flow opens, the frontend MUST read `GET /v1/info` and show the network, the default amount, the limits per hour and per day, and an unavailable state when `available` is false. It offers one primary action, **Request VNA**, and MAY offer an amount field, greater than 0 and at most `maxAmountPerHour`.
- [VFE-PAGE-ACCT-5] The action runs the challenge and token exchange of the faucet ([VFA-AUTH-1]): a challenge for the connected address; the signature of `challengePrefix + nonce` (that is, `verana-faucet-auth:<nonce>`; [VFE-SEC-6]) with `signArbitrary` (chain id `NEXT_PUBLIC_VERANA_CHAIN_ID`); the exchange of the public key and the signature for a token; then `POST /v1/faucet`. The token is kept in memory only, MAY be used again until its `expiresAt`, and a `401` leads to one new exchange.
- [VFE-PAGE-ACCT-6] After a `200` the frontend MUST show the amount received and the transaction hash, linked per [VFE-TX-UX-1], and refresh the balance; after a `202` it shows a pending state with the hash.
- [VFE-PAGE-ACCT-7] Faucet errors are shown as messages for the user: a quota that is exceeded, with the window concerned and the time it resets; a temporary unavailability; a rate limit; a failed transaction; a failed authentication; a wallet that does not offer `signArbitrary`, with a message asking for a wallet that supports message signing.
- [VFE-PAGE-ACCT-8] **Send VNA.** The page MUST offer a transfer: a recipient (a valid `verana1…` address), an amount in VNA (greater than 0, at most 6 decimals) and an OPTIONAL memo (free text of at most 256 bytes, sent as the `memo` of the transaction), signed as a `MsgSend` by the connected account, which pays its fee, after the confirmation step of [VFE-TX-SIM]; the amount counts as a debit for the warning of [VFE-WALLET-5]. An exchange whose customers share one deposit address recognises a deposit by its memo: beside the field, the frontend MUST say that a memo given by an exchange is required for the deposit, that a deposit sent without it may not be credited, and that a memo is public and stays on the ledger. The confirmation step MUST show the memo as it will be sent, or state that there is none. After success the balance is refreshed. The action can be opened prefilled with a recipient (`?send=<address>`): the Corporation page uses it with its `policy_address`, the service page with a VS account.

### [VFE-PAGE-CORP] Corporation

*Scope: the acting Corporation. Layout: an identity header, then tabs: Overview, Members, Governance, Trust Deposit, Delegates, Sponsorship, Proposals (with the count of open proposals).*

- [VFE-PAGE-CORP-0] **Header**: the resolved name and country flag ([VFE-TRUST-CLAIMS]), the trust state, the identifier, `#id`, the `policy_address` in full with a copy action and its spendable balance in VNA (read through the RPC, refreshed after the transactions of the page, on the events of the Corporation and whenever the page is opened), the avatars of the members, the NGF state ([VFE-GF-NGF-1]) and the sanction markers of the Corporation ([VFE-TRUST-BADGE-4]). Actions: **Send VNA** to the Corporation ([VFE-PAGE-ACCT-8]); **New Corporation** ([VFE-CORP-CREATE-1]). The Corporation entry and its group are required for the page; every other section degrades on its own ([VFE-GEN-UI-8]).
- [VFE-PAGE-CORP-1] **Overview**:
  - a digest: the score of the trust deposit, the number of members and the decision policy, the open proposals, the delegates, the services, the ecosystems controlled, the elected sponsor;
  - the profile: id, identifier and the service it belongs to (linked), `policy_address`, primary language, date of creation, version of the NGF accepted;
  - **Change identifier** ([MOD-CO-MSG-2], `UpdateCorporation`): the choice of another service of the Corporation as the service of its own identifier, through the service picker ([VFE-PAGE-SVC-FORM-4]). The form MUST explain the difference with a rotation: changing the identifier makes another registered service the identity of the Corporation; rotating ([VFE-PAGE-SVC-6]) replaces the identifier string of the same service;
  - **Transfer from the Corporation**: a `MsgSend` from the `policy_address` (recipient, amount in VNA), `PROPOSAL_ONLY`;
  - the activity timeline of the Corporation ([VFE-IDX-24]).
- [VFE-PAGE-CORP-2] **Governance (CGF)**: a table of the versions and their documents (version, language, URL, state: draft, in force since a date, or the dates between which it was in force), each opening the viewer ([VFE-GF-VIEW]); **Add a document** and **Activate the next version** per [VFE-GF-PUB]; the acceptance deadline of the version in force, when one is running.
- [VFE-PAGE-CORP-3] **Trust Deposit** ([VFE-IDX-8]):
  - **Summary**: the trust units held (`tu`); the score (`tu × tu_peg_value`, in the main fiat currency); the cost basis (`fiat_cost`); the current peg value and its decay per epoch, with one sentence explaining that a deposit that is not maintained by activity loses value over time, and that trust units can be neither withdrawn nor transferred. No yield and no withdrawal exist: the page offers neither.
  - **Network debt**: when `unrepaid_slash` > 0, the trust units slashed, the debt in the main fiat currency (`unrepaid_fiat`), its estimate in VNA, and **Repay** ([MOD-TD-MSG-6] with no participation, `RepaySlash`), with the preview of [VFE-TX-COSTS-5]. The section states that while the debt is open no participation of the Corporation can act. When `excluded` is true: the statement that the network excluded the Corporation, that everything it issued or validated resolves as untrusted, and that only the council lifts the exclusion.
  - **Participations**: one row per participation deposit of the services of the Corporation: the service, the ecosystem and the schema, the role, the trust units and their score, the number of current accreditation entries, the number of slashes, and for a debt its amount with **Repay** ([MOD-TD-MSG-6] with the key of the participation), or the **Excluded** marker with the name of the ecosystem that set it. Each row links to the accreditations of the participation.
  - **Bars**: the ecosystems in which the Corporation is barred ([VFE-IDX-9]), with the participations that cause it.
  - **History**: mints, slashes (by whom, the fraction, with or without exclusion), repayments, exclusions set and lifted, each with its transaction.
- [VFE-PAGE-CORP-4] **Members** ([VFE-IDX-4]): the members (address, weight, share of the total weight, metadata, date added), the total weight, the decision policy (threshold or percentage, voting period, minimum execution period). The changes are proposals, each opening the confirmation step in proposal mode ([VFE-TX-FALLBACK-1]) from a form: **Add a member**, **Change a weight**, **Remove a member** (`MsgUpdateGroupMembers`; a weight of 0 removes), **Change the decision policy** (`MsgUpdateGroupPolicyDecisionPolicy`, with the fields of step 3 of [VFE-CORP-CREATE-2]), **Edit the metadata** of the group or of its policy (`MsgUpdateGroupMetadata`, `MsgUpdateGroupPolicyMetadata`). A form that would leave the group unable to meet its own decision policy MUST refuse to submit.
- [VFE-PAGE-CORP-5] **Delegates** ([VFE-IDX-1], [VFE-IDX-6]): one row per `DelegateAuthorization` of the Corporation: the delegate account; its message types (a count, expanded on demand, grouped as in the form); its spend limit and remaining spend; its period; its expiration, or the end of its current cycle; the fee grant attached (limit, remaining, period); the version of the CGF it accepted and its delegate status ([VFE-CORP-DISC-3]). Actions:
  - **Grant** ([MOD-DE-MSG-3], `GrantDelegateAuthorization`), also offered per row as **Edit**, prefilled with the current terms. A grant to an account that already holds an authorization replaces its terms and resets its remaining spend; the delegate keeps the acceptance it already recorded; a grant without a fee limit ends the fee grant of the delegate:

    | Field | Maps to | Rules |
    |---|---|---|
    | Delegate account | `grantee` | REQUIRED. A valid address. Refused: the `policy_address` of the Corporation; the VS account of one of its services; the `policy_address` of a Corporation it sponsors; and, on the delegate path, the connected account itself (a delegate does not grant to itself; a member proposes it). |
    | Message types | `msg_types` | At least one. A grouped multi-select of every delegable message type (Corporation, Governance frameworks, Delegation, Services, Ecosystems, Credential schemas, Onboarding as applicant, Validation and sanctions, Trust deposit, Digests), with "select all" per group. Record Credential Issuance, Record Credential Presentation and Accept Corporation Governance Framework are not offered: no authorization may list them. |
    | Expiration | `expiration` | OPTIONAL; in the future. REQUIRED when a period is set: it is then the end of the first cycle, and the authorization renews by itself until revoked. |
    | Spend limit | `authz_spend_limit` | OPTIONAL. An amount in VNA: the most the delegate may make the Corporation spend. |
    | Spend limit period | `authz_spend_limit_period` | OPTIONAL duration; needs a spend limit and an expiration. |
    | Pay the network fees of the delegate | `feegrant_spend_limit` | A switch. When on, a fee limit in VNA is REQUIRED: the Corporation pays the fees of the delegate for these message types, up to that amount. |
    | Fee limit period | `feegrant_spend_limit_period` | OPTIONAL duration; needs the spend limit of the authorization with its period, and an expiration. |

    The form MUST state that the delegate has to accept the governance framework of the Corporation before its first action ([VFE-GF-CGF]).
  - **Revoke** ([MOD-DE-MSG-4], `RevokeDelegateAuthorization`), per row, with the warning that the fee grant of the delegate ends with it.
- [VFE-PAGE-CORP-6] **Sponsorship** ([VFE-IDX-7]). A sponsorship moves money only: the sponsor pays, the trust units, the debts and the accreditations stay with the sponsored Corporation; the page says so in both sections.
  - **Sponsor of this Corporation**: the elected sponsor as a trust card, whether the sponsorship is active, and its terms (message types covered, spend limit and remaining, period, expiration, whether it covers network fees and up to what amount). **Offers received**: the sponsorships granted to the Corporation that it has not elected, each with **Elect** ([MOD-CO-MSG-4], `SetSponsor`, `PROPOSAL_ONLY`). **Clear the sponsor** (the same message with no sponsor).
  - **Corporations sponsored**: the sponsorships granted by the Corporation: the sponsored Corporation as a trust card, whether it elected the sponsorship, the terms, what remains of the budgets, what was paid in the current cycle. **Grant a sponsorship** ([MOD-DE-MSG-10], `GrantSponsorship`, `PROPOSAL_ONLY`):

    | Field | Maps to | Rules |
    |---|---|---|
    | Corporation to sponsor | `sponsored_corporation_id` | REQUIRED. Searched by name, id, identifier or `policy_address`; not the Corporation itself; refused when its `policy_address` already receives a fee grant of the Corporation or is the VS account of one of its services. |
    | Message types covered | `msg_types` | OPTIONAL: none means all. Among: Start Onboarding, Renew Onboarding, Record Credential Issuance, Record Credential Presentation, Repay Slash, Register Verifiable Service, Create Ecosystem. |
    | Spend limit | `spend_limit` | OPTIONAL amount in VNA, per cycle when a period is set. |
    | Period | `period` | OPTIONAL duration; needs a spend limit and an expiration. |
    | Expiration | `expiration` | OPTIONAL; in the future; the end of the first cycle when a period is set. |
    | Also pay the network fees | `covers_fees` | A switch. |
    | Fee limit | `fee_spend_limit` | OPTIONAL amount in VNA, when the switch is on. |

    **Raise** reopens the form on an existing sponsorship, where the terms can only become more generous (the same period; at least the same message types, limits and expiration); any other change needs a revocation and a new grant, which the sponsored Corporation elects again: the form says so. **Revoke** ([MOD-DE-MSG-11], `RevokeSponsorship`, `DELEGATE_OR_PROPOSAL`), with the warning that the election of the sponsored Corporation is cleared.
- [VFE-PAGE-CORP-7] **Proposals**: the whole of [VFE-CORP-PROP]: the list with its filters, the **New proposal** composer, and the detail of a proposal (`&proposal=<id>`) with its vote, execute and withdraw actions. Visible to the members of the group; a delegate that is not a member sees the list read-only.
- [VFE-PAGE-CORP-8] **Public profile** (`/corporations/<id>`): what anyone may know of a Corporation, with no action: its identity and trust state with the reasons; its identifier and its services; the ecosystems it controls; its accreditations by ecosystem and role; the score of its trust deposit, its slash history and its sanction markers; whether it sits on the council. It is the target of every link to a Corporation that is not the acting one.

### [VFE-PAGE-SVC] Services

*Scope: the verifiable service entries of the acting Corporation. In VPR v5 every identifier is registered once, as a service entry owned by one Corporation; the Corporation itself, its ecosystems and its accreditations all refer to a service entry. A service may be operated by a software (it then has a VS account that signs for it) or be the plain identifier of a legal entity or of an ecosystem (no VS account).*

- [VFE-PAGE-SVC-1] **List** ([VFE-IDX-10] by `corporation_id`, with the trust enrichment): one card per service, in this order: the service of the Corporation's own identifier, the services that are the identifier of ecosystems the Corporation controls, then the others, most recent first. A card shows: the service as a Verifiable Service (name, logo, description, controller with its flag, per [VFE-TRUST-CLAIMS]; the trust state); the identifier, with a marker when a former identifier is still in its transition window; `#id`; role labels (**Corporation identifier**, **Ecosystem identifier** with the ecosystems named); whether a VS account is set; the provider that hosts it, when it is a hosted service ([VFE-PROV-7]); its participations by role, as badges with counts; whether it exposes a console and, when a session is open, the number of open tasks and of blocked flows. Filters, off by default and remembered: "only services with a VS account", "only services that need attention". Header actions: **Register a service**, and **Providers** ([VFE-PROV-2]), shown when the deployment accepts provider credentials.
- [VFE-PAGE-SVC-2] **Service page**: a header with the identity and the trust state of the service, its identifier (copy; link to the visualizer when configured), `#id`, the Corporation that owns it, its role labels; then tabs: Overview, Accreditations, Credentials, Presentations, Flows, Configuration, Activity. The Presentations, Flows and Configuration tabs, and every action, are for the acting Corporation when it owns the service. Any other visitor sees Overview, Accreditations, Credentials and Activity, with no action; when the owner is another Corporation the connected account can act for, the page offers to switch to it ([VFE-PAGE-NAV-6]).
- [VFE-PAGE-SVC-3] **Overview**: the claims of its essential credentials ([VFE-TRUST-CLAIMS]) and the reasons of its trust state ([VFE-TRUST-STATE-3]); its controller; the service endpoints its DID Document declares (from the resolve result): the trusted channel endpoints, the Linked Verifiable Presentations, the credential issuer endpoint (`OID4VCI`), the presentation request endpoint (`OpenId4VpVerifier`), the status list bases (`CredentialStatusList`), the console, and any other entry, each with its type and its URL; the counts of credentials issued and of presentations recorded by the service ([VFE-IDX-16]). For the owning Corporation, with a session at the console, the tab starts with what the service says of itself ([VFE-CON-SVC]).
- [VFE-PAGE-SVC-4] **Accreditations**: one block per participation of the service (ecosystem, schema, role), with the summary of its deposit (trust units, score, slash count, debt, exclusion; [VFE-TRUST-BADGE-4]) and one row per current accreditation entry (state, onboarding state, effective window, validator, fees), each opening the accreditation detail ([VFE-PAGE-AC-2]). A participation without an entry (a service that issues or verifies under a schema that requires none) is shown too, from its deposit. A toggle adds the ended entries ([VFE-DATA-IDX-4]). An action **Join an ecosystem with this service** opens the join wizard with the service preselected ([VFE-PAGE-JOIN]).
- [VFE-PAGE-SVC-5] **Credentials**: two lists.
  - **Presented by the service**: its essential credentials and the other credentials it publishes (from the resolve result), each with its schema and ecosystem, its issuer (linked), its effective issuance date, its expiry, whether it is revoked, and a link to the Verifiable Presentation.
  - **Issued by the service**: the issuances it recorded ([VFE-IDX-16]), newest first, by schema: date, exchange id, digest, expiry, and under a revocable-digest schema whether the credential is revoked, with **Revoke** ([VFE-PAGE-CS-5]).

  For the owning Corporation, with a session at the console, the tab also lists the credentials that the service holds, published or not ([VFE-CON-CRED]), and the second list is the one the service gives, with the holder and the claims of each credential, the list of the registry staying available beside it ([VFE-CON-ISSUED]).
- [VFE-PAGE-SVC-6] **Identifier and rotation** (in the Configuration tab): the current identifier; the reserved identifier of the entry, when it has one; the former identifiers, each with the dates between which it was current and the end of its transition window ([VFE-IDX-10]). An entry rotates only to the identifier that it reserved: a rotation takes two acts, a reservation and then the rotation.

  **Reserve an identifier** ([MOD-VS-MSG-2], `UpdateVerifiableService`, `DELEGATE_OR_PROPOSAL`):

  | Field | Maps to | Rules |
  |---|---|---|
  | Identifier to reserve | `reserved_vid` | REQUIRED. A DID, at most 512 characters, different from the current identifier, and neither the identifier nor the reserved identifier of any service ([VFE-IDX-10]). When a session is open at the console of the service and the service holds a next identifier, the form proposes it. For a move to another host, the person gives the identifier that the new host prepared. The frontend SHOULD resolve the identifier and warn, without blocking, when it does not resolve. |

  The message carries the reserved identifier and nothing of the VS account, which stays as it is ([VFE-PAGE-SVC-FORM-3]). The preview shows the creation fee of an identifier (`GlobalVariables.vs_creation_fee`), due when the string is new to the entry, and the account that pays it. A reservation that replaces another frees the former string. **Release the reserved identifier** (the same message, with `release_reserved_vid`): the confirmation MUST state that any other entry can then register the string and, when the string is a former identifier of the entry, that the entry can no longer rotate back to it, and that it SHOULD stay reserved until the end of its transition window.

  **Rotate the identifier** ([MOD-VS-MSG-3], `RotateVerifiableIdentifier`, `PROPOSAL_ONLY`), offered only while the entry holds a reserved identifier:

  | Field | Maps to | Rules |
  |---|---|---|
  | New identifier | `vid` | The reserved identifier of the entry, shown and not editable. |
  | Transition | `transition` | OPTIONAL duration, from 0 to `GlobalVariables.vid_rotation_max_transition` (the default). The form explains: during the transition, credentials that carry the former identifier remain acceptable; 0 ends the former identifier at once, for instance after the compromise of a key. |

  **A rotation that moves the service to another host.** The form lets the person add to the proposal the update that names the VS account of the new host, with its configuration ([VFE-PAGE-SVC-FORM-2]). The proposal then carries the two messages, the rotation first, and the registry executes them together ([VFE-TX-SIGN-5]): the entry never names the identifier of one host with the VS account of the other.

  The confirmation MUST warn that every credential issued by or to the service under the former identifier has to be issued again before the end of the transition, and that the service is expected to inform its peers itself ([VT-PROTO-NOTIF-4]). It MUST state that the proposal fails when the reserved identifier is replaced or released before it executes, and that the former identifier stays reserved after the rotation, so that a new proposal can rotate back to it. For a hosted service ([VFE-PROV-7]) the confirmation MUST also state that its provider hosts the former identifier only: at the end of the transition the provider suspends the service, and keeps its keys and its data until the service is closed, or until the identifier is rotated back ([VSP-SVC-9]).
- [VFE-PAGE-SVC-7] **Trigger a resolver** ([MOD-AC-MSG-15] with the `vs_id`, `TriggerResolver`): an action of the header, for the owning Corporation, with one sentence of explanation: resolvers evaluate the service again; to use after its published credentials changed. A service with a VS account authorized for it sends this trigger by itself. When a session is open at its console and the service reports that it could not send it (the `resolver` of the service), the page shows the reason with its remedy, as for a blocked flow ([VFE-CON-BLOCK-1]), and this action sends the trigger in its place.
- [VFE-PAGE-SVC-8] **Configuration** (owning Corporation only): the VS account (address, copy, explorer link, its balance read through the RPC, **Send VNA** to it); the message types it may execute; its operation budget (`VsAccountBudget`: limit, remaining, end of the current cycle when it has a period); its contribution to the fee allowance of the VS account and the state of that allowance (limit per `vs_account_fee_period`, used in the current period, the other services that share the account); whether the amounts are paid by a sponsor ([VFE-TX-COSTS-7]). Actions: **Edit** ([VFE-PAGE-SVC-FORM-3]); the identifier section of [VFE-PAGE-SVC-6]. With a session at the console, the tab continues with the settings of the service ([VFE-CON-SET]).
- [VFE-PAGE-SVC-9] **Flows** (owning Corporation only): the service console of [VFE-CON]: when the service exposes no console, the statement of [VFE-CON-DISC-1]; when no session is open, a **Connect** action ([VFE-CON-AUTH]); else the flow list ([VFE-CON-FLOW-2]), the actions that start a flow ([VFE-CON-FLOW-7]), and the open tasks of the service on top.
- [VFE-PAGE-SVC-10] **Activity**: the timeline of the service entry ([VFE-IDX-24]): registration, updates of its configuration, rotations, resolver triggers. For the owning Corporation, with a session at the console, a toggle adds who acted in the service ([VFE-CON-REC-1]).
- [VFE-PAGE-SVC-11] **Presentations** (owning Corporation only, with a session at the console): who checked the credentials of the service, and what the service checked ([VFE-CON-PRES]). Without a session, the tab offers **Connect** ([VFE-CON-AUTH]).

#### [VFE-PAGE-SVC-FORM] Registering and Configuring a Service

- [VFE-PAGE-SVC-FORM-1] **Register** ([MOD-VS-MSG-1], `RegisterVerifiableService`): the identifier (`vid`: REQUIRED, a DID of at most 512 characters, held by no service; the frontend SHOULD resolve it and warn, without blocking, when it does not resolve), and, OPTIONAL, the VS account configuration of [VFE-PAGE-SVC-FORM-2]. The preview shows the creation fee of the identifier ([VFE-TX-COSTS-4]) and the account that pays it. A Corporation that is barred on the network cannot register a service ([VFE-TX-PRE-1]).
- [VFE-PAGE-SVC-FORM-2] **VS account configuration.** One group of fields, used at registration, at the creation of a Corporation ([VFE-CORP-CREATE-2]) and in the edit form:

  | Field | Maps to | Rules |
  |---|---|---|
  | VS account | `vs_account` | OPTIONAL. A valid address: the account the software of the service signs with. Refused: the `policy_address` of the Corporation; an account that holds a delegate authorization of the Corporation; an account that is the VS account of a service of another Corporation; the `policy_address` of a Corporation this one sponsors. One account may serve several services of the same Corporation. |
  | Message types | `vs_account_msg_types` | Among: Record Credential Issuance, Record Credential Presentation, Validate Onboarding, Store Digest, Revoke Digest, Trigger Resolver. REQUIRED, with a VS account, as soon as a limit, a period or a fee contribution is filled; left empty together with those fields, the service has an account and no configuration. Presets: "issues and verifies credentials" (the two record messages, Revoke Digest, Trigger Resolver), "also validates onboarding processes" (the same plus Validate Onboarding). |
  | Operation spend limit | `vs_account_spend_limit` | OPTIONAL amount in VNA: the most the account may make the Corporation spend (trust fees and deposits of its exchanges), per cycle when a period is set, in total otherwise. |
  | Budget period | `vs_account_period` | OPTIONAL duration; needs a spend limit. |
  | Fee contribution | `vs_account_fee_spend_limit` | OPTIONAL amount in VNA, greater than 0: what this service adds to the fee allowance of the account, per `GlobalVariables.vs_account_fee_period` (shown). When filled, the Corporation pays the network fees of the account. |

  The form MUST explain what each choice implies: without a VS account the service holds its accreditations and can record no exchange; without Validate Onboarding the validations of this service are signed by a person, in the frontend.
- [VFE-PAGE-SVC-FORM-3] **Edit** ([MOD-VS-MSG-2], `UpdateVerifiableService`): the same group, prefilled. A message that names neither the VS account nor its configuration leaves both as they are: the registry clears nothing by omission, and the reservation of an identifier ([VFE-PAGE-SVC-6]) is sent that way. The form MUST make the two destructive cases explicit before the confirmation: leaving the message types empty, with a VS account, clears the whole configuration and its budget, and the service keeps an account that is authorized for nothing; **Remove the VS account** (`clear_vs_account`) clears the account with its configuration and its budget, and no exchange can be recorded for the service until an account is set again. Values that are not changed leave the running budget and the fee allowance untouched.
- [VFE-PAGE-SVC-FORM-4] **Service picker.** Every form that needs a service of the Corporation (changing the identifier of the Corporation, creating an ecosystem or changing its identifier, creating a root accreditation, starting an onboarding process, self-creating an accreditation) uses one picker: the services of the acting Corporation as compact trust cards, searchable, with a **Register a new service** entry. A service is registered in its own transaction, before the transaction that refers to it: its id exists only once the registration executes. The picker then selects the new service and the form resumes where it was; when the registration goes through a proposal that does not execute at once, the form cannot resume: the frontend says so, and the user starts the action again once the service exists ([VFE-TX-UX-4]).

### [VFE-PAGE-ES-LIST] Ecosystems

- [VFE-PAGE-ES-LIST-1] The page lists the ecosystems the acting Corporation controls or takes part in ([VFE-IDX-11] with the participant Corporation, the full trust enrichment), most recent first, as a grid of cards (default) or a sortable table ([VFE-GEN-UI-7]).
- [VFE-PAGE-ES-LIST-2] A card shows: the identity of the ecosystem as a service and its organization with its flag ([VFE-TRUST-CLAIMS]); the trust state; tags: **Controlled** when the acting Corporation controls it, else the role badges of its participations; the EGF state of the acting Corporation when it is not `ACCEPTED` ([VFE-GF-EGF-1]); the number of schemas that are not archived, of Corporations taking part, of credentials issued and presented; the trust units held by its participations; a link to its governance framework; an "Archived" watermark when archived. Filters: a text search over the loaded results; "show archived" (off); "hide the ecosystems I control"; "hide the ecosystems I take part in".
- [VFE-PAGE-ES-LIST-3] **Create an ecosystem** ([MOD-ES-MSG-1], `CreateEcosystem`):

  | Field | Maps to | Rules |
  |---|---|---|
  | Identifier | `vs_id` | REQUIRED. A service of the Corporation, through the picker ([VFE-PAGE-SVC-FORM-4]). The same service may be the identifier of several ecosystems of the Corporation. |
  | Primary language | `language` | REQUIRED, BCP 47 ([VFE-GEN-I18N-4]). Cannot be changed later. |
  | Governance framework document | `doc_url`, `doc_digest_sri` | REQUIRED: the URL of version 1 of the Ecosystem Governance Framework, in the primary language; the digest is computed ([VFE-GEN-SRV-1]). |

  The preview shows the creation fees ([VFE-TX-COSTS-4]). After success the frontend opens the new ecosystem and proposes the next step: create a schema.

### [VFE-PAGE-ES] Ecosystem

*Tabs: Overview, Governance, Credential Schemas, Participants, Sanctions (controller only), Activity, JSON.*

- [VFE-PAGE-ES-1] **Header** ([VFE-IDX-11]): the identity of the ecosystem and its trust state; tags (minimum age of its service, primary language, the version of its EGF in force, **Controlled**, **Archived**); the controller Corporation, linked to its public profile; four tiles (schemas, Corporations taking part, credentials issued, credentials presented). For a Corporation that is not the controller: its EGF state, with the banner and the acceptance action of [VFE-GF-EGF] when it is `DUE` or `REQUIRED`, and the **Barred in this ecosystem** marker with its reasons when it applies. For the controller: **New schema**.
- [VFE-PAGE-ES-2] **Governance (EGF)**: the table of versions and documents, and the actions of the controller, as for the CGF ([VFE-PAGE-CORP-2], [VFE-GF-PUB]). For the controller, the **acceptance follow-up** ([VFE-IDX-12]): the Corporations that act in the ecosystem, each with the version it accepted, the date, and its state against the version in force; a filter "not yet accepted"; the deadline in force.
- [VFE-PAGE-ES-3] **Overview**: the basic facts (id, identifier and its service, primary language, creation date, controller); the trust card of its controller. For the controller:
  - **Change the identifier** ([MOD-ES-MSG-2], `UpdateEcosystem`): another service of the Corporation, through the picker, and a transition (a duration from 0 to `vid_rotation_max_transition`, the default), during which the schema credentials the ecosystem issued under the former identifier remain acceptable;
  - **Archive** or **Unarchive** ([MOD-ES-MSG-3], `ArchiveEcosystem`), with the statement that archiving only hides the ecosystem from the listings: nothing stops working.
- [VFE-PAGE-ES-4] **Credential Schemas** ([VFE-IDX-13] by `ecosystem_id`): cards, 12 per page, with a "show archived" toggle. A card shows the title and the description of the JSON Schema, the declaration badges ([VFE-TRUST-BADGE-5]), the role badges of the acting Corporation, the number of current accreditations by role, of credentials issued and presented, and links to the schema page and to its accreditations.
- [VFE-PAGE-ES-5] **Participants**: the Corporations that take part in the ecosystem, each as a trust card with its roles per schema, the trust units of its participations, and its sanction markers; filters by schema and by role.
- [VFE-PAGE-ES-6] **Sanctions** (controller only, [VFE-IDX-9], [VFE-IDX-8]): the participations that are barred in the ecosystem, by Corporation: the service, the schema, the role, the debt and whether it is excluded; **Lift the exclusion** or **Exclude** ([MOD-AC-MSG-13], `SetParticipationExclusion`; [VFE-PAGE-AC-ACT-8]); the history of the slashes and exclusions decided in the ecosystem, each with its author (the controller, or a validator), its fraction and its transaction. A search by service or Corporation opens the participation to sanction ([VFE-PAGE-AC-ACT-7]).
- [VFE-PAGE-ES-7] **Activity**: the timeline of the ecosystem ([VFE-IDX-24]).

### [VFE-PAGE-CS] Credential Schema

*Tabs: Overview (with the configuration and the JSON Schema), Accreditations, Credentials (anchored schemas only), Activity, JSON (the raw entry, [VFE-GEN-UI-12]).*

- [VFE-PAGE-CS-1] **Overview** ([VFE-IDX-13]): the title and the description of the JSON Schema; the archived tag; the declaration badges ([VFE-TRUST-BADGE-5]), each with one sentence saying what it means for the people who issue, hold and verify; the facts that never change (id, ecosystem, pricing asset, digest algorithm); the counts (current accreditations by role, credentials issued, presentations recorded). A schema whose pricing asset is not the native denom carries the notice of [VFE-TX-COSTS-2]. For a verifier mode of `CREDENTIAL`: the schemas whose credentials authorize a verifier, each linked.
- [VFE-PAGE-CS-2] **Configuration that can change** (controller): 
  - **Edit** ([MOD-CS-MSG-2], `UpdateCredentialSchema`): the five accreditation validity periods; the presentation validity period; for a verifier mode of `CREDENTIAL`, the list of schemas. The rules are those of the same fields in [VFE-PAGE-CS-FORM-1]. The form states that a change applies to what follows it: entries already validated keep their window, presentations already anchored keep their reliance period.
  - **Archive** or **Unarchive** ([MOD-CS-MSG-3], `ArchiveCredentialSchema`), informational like that of an ecosystem; an archived schema can no longer be named as a credential that authorizes verifiers of a new schema.
- [VFE-PAGE-CS-3] **JSON Schema**: the canonical schema as stored ([VFE-IDX-13]), formatted, copyable, with its `$id` (`vpr:verana:<chain id>:cs:<id>`).
- [VFE-PAGE-CS-4] **Root accreditation** (Accreditations tab, controller): the root entries of the schema (at most two at a time: the current one and its successor), each with its service, its window, its fees and its state. **Create a root accreditation** ([MOD-AC-MSG-7], `CreateRootAccreditation`):

  | Field | Maps to | Rules |
  |---|---|---|
  | Service | `vs_id` | REQUIRED, through the picker; usually the service of the identifier of the ecosystem. |
  | Effective from | `effective_from` | OPTIONAL; not in the past; empty means at once. |
  | Effective until | `effective_until` | OPTIONAL; later than the start; empty means no end. |
  | Validation fees | `validation_fees` | An integer of base units, 0 or more, entered in VNA: what an applicant validated directly by the ecosystem pays. Has an effect only for the roles the ecosystem onboards itself. |
  | Issuance fees | `issuance_fees` | As above: what the ecosystem receives at each issuance. |
  | Verification fees | `verification_fees` | As above: what the ecosystem receives at each presentation. For a schema declared public the form warns that these fees can never be collected, and proposes 0. |

  The windows of two root entries cannot overlap: the form shows the current root and refuses an overlapping window. To replace a root that never ends, the controller first sets its effective-until date ([VFE-PAGE-AC-ACT-5]). While a schema has no active root entry, the page says what stops: nobody can be onboarded by the ecosystem itself or declare an accreditation, and the ecosystem receives no fee; the entries already validated keep working.
- [VFE-PAGE-CS-5] **Credentials** (schemas whose anchoring is `DIGEST` or `REVOCABLE_DIGEST`): the issuances recorded under the schema ([VFE-IDX-16]), newest first: date, issuer service (linked), exchange id, digest, expiry, and whether the credential is revoked (by whom, when); filters by issuer and by date; a lookup by digest value ([VFE-IDX-17]); the lookup MAY also accept a W3C credential file and compute its digest in the browser as [VT-CRED-W3C] defines, without sending the file anywhere. Under `REVOCABLE_DIGEST`, **Revoke** ([MOD-DI-MSG-2], `RevokeDigest`) is offered on a credential that is neither revoked nor expired, to the Corporations the VPR allows: the Corporation that owns the issuer service; the Corporation of an active accreditation above the current entries of the issuer; the controller of the ecosystem. The confirmation states that the revocation is final and withdraws trust from that one credential.
- [VFE-PAGE-CS-6] **Activity**: the timeline of the schema ([VFE-IDX-24]), with a filter by kind of event.

#### [VFE-PAGE-CS-FORM] New Schema

- [VFE-PAGE-CS-FORM-1] The wizard ([MOD-CS-MSG-1], `CreateCredentialSchema`) has five steps: Schema, Declaration, Onboarding, Validity, Review. Every value marked *fixed* cannot be changed after creation; the review step lists them under that heading and requires an explicit confirmation.

  | Step | Field | Maps to | Rules |
  |---|---|---|---|
  | Schema | JSON Schema | `json_schema` | REQUIRED, *fixed*. An editor with a live preview of the claims. Valid JSON and a valid JSON Schema, of at most `credential_schema_schema_max_size` characters as submitted; the frontend submits its canonical form (JCS). The frontend additionally requires a `$schema`, a `type` of `object`, a `title`, a `description` and non-empty `properties`, which it needs to show the schema; the VPR does not. Its `$id` is set by the VPR, whatever is typed. The step offers the five Essential Credential Schemas as templates ([VFE-PAGE-CS-FORM-3]). |
  | Declaration | Subject | `subject_kind` | REQUIRED, *fixed*. **Service** (issued to a software: a service, or an instance of a user agent) or **Person** (issued to a natural person, held in their user agent). |
  | Declaration | Presentation | `presentation_mode` | For a Service schema only, REQUIRED, *fixed*: **Public** (published by the holder, readable by anyone), **On request** (presented automatically to an authorized verifier), **On approval** (presented after the approval of the service controller, [VFE-CON-TASK-2]). |
  | Declaration | Format | `credential_format` | REQUIRED, *fixed*: W3C JSON-LD, AnonCreds, SD-JWT, or mdoc. Public requires W3C JSON-LD; mdoc requires a Person schema. |
  | Declaration | Anchoring | `credential_anchoring` | REQUIRED, *fixed*: **No digest**, **Digest** (issuance is dated on the registry), **Revocable digest** (also revocable on the registry; credentials must carry an expiry). W3C JSON-LD requires Digest or Revocable digest; AnonCreds is No digest; mdoc is No digest in this version of the VT spec ([VT-DECL-ANCHOR-3]). |
  | Onboarding | Issuers | `issuer_onboarding_mode` | REQUIRED, *fixed*: **Open** (default), **By the ecosystem**, **By grantors**. |
  | Onboarding | Verifiers | `verifier_onboarding_mode` | REQUIRED, *fixed*: **Open** (default), **By credential**, **By the ecosystem**, **By grantors**. |
  | Onboarding | Credentials that authorize a verifier | `verifier_credential_schema_ids` | REQUIRED, with at least one schema, when verifiers are authorized by credential; else absent. A search over the schemas that are not archived, declared for services and public. Can be changed later. |
  | Onboarding | Holders | `holder_onboarding_mode` | REQUIRED, *fixed*: **By the issuer**, or **No onboarding process** (default). A Person schema is always No onboarding process. For a Service schema whose holders have no DID (user agent instances), the VT spec requires No onboarding process, On request and a format other than W3C JSON-LD ([VT-DECL-SUBJECT-4]): the form asks whether the holders have a DID, and applies it. |
  | Validity | Five accreditation validity periods | `issuer_grantor_…`, `verifier_grantor_…`, `issuer_…`, `verifier_…`, `holder_accreditation_validity_period` | REQUIRED, in whole days; 0 means the entries never expire; at most the maximum of each (from the parameters). Default: 365, or the maximum when lower. Only the periods of the roles the chosen modes onboard are shown as relevant. |
  | Validity | Presentation validity period | `presentation_validity_period` | OPTIONAL duration, sent in seconds; default 0 (none); at most `credential_schema_presentation_validity_period_max_days`; 0 for a Public schema. The form explains: a value greater than 0 makes every presentation recorded and anchored on the registry. |
  | Validity | Digest algorithm | `digest_algorithm` | REQUIRED, *fixed*: `sha384` (default) or `sha512`. |
  | Review | Pricing asset | `pricing_asset_type`, `pricing_asset` | *Fixed*, and not selectable in this version: the native denom ([VFE-TX-COSTS-2]). |

- [VFE-PAGE-CS-FORM-2] The form MUST prevent the combinations the VPR and the VT spec refuse, by disabling the options that no longer apply as the user chooses, each with the reason, rather than by an error at the end.
- [VFE-PAGE-CS-FORM-3] **Essential schema templates.** Choosing a template (Service, Organization, Persona, User Agent, Badge) loads the JSON Schema of the VT spec for it and applies what the VT spec requires of that schema ([VT-ECS-JSON-SCHEMA-VPR-CONFIG]): it sets and locks the declaration and the modes that are fixed, and disables the options that are forbidden where a choice remains (the Organization, Persona and User Agent schemas cannot have open issuance, and leave the choice between onboarding by the ecosystem and by grantors). The templates and their reference digests ([ECS-EC]) are part of the build of the frontend, taken from the VT spec v5; the frontend verifies the digest of the loaded schema against its reference before it submits. An ecosystem holds at most one schema of each kind: a template already used in the ecosystem is disabled.
- [VFE-PAGE-CS-FORM-4] After success the frontend opens the schema and proposes the next step: create its root accreditation ([VFE-PAGE-CS-4]), without which nobody can be onboarded by the ecosystem.

### [VFE-PAGE-AC] Accreditations

*The Accreditations tab of a Credential Schema: the tree of the entries of the schema, and the detail of the entry selected. In VPR v5 the registry keeps current entries only; the entries that ended are shown from history.*

- [VFE-PAGE-AC-1] **Tree** ([VFE-IDX-14]). The tree is loaded one level at a time, following `validator_accreditation_id`:
  - the **root entries** of the schema (role ECOSYSTEM), the first one expanded;
  - under a node, one **folder** per role it can validate under the modes of the schema: under a root, Issuer Grantors and Verifier Grantors (grantor modes), Issuers and Verifiers (ecosystem modes, and the open and credential modes, where the folder holds the entries that were self-created); under an Issuer Grantor, Issuers; under a Verifier Grantor, Verifiers; under an Issuer, Holders (when holders are onboarded by the issuer);
  - in a folder, the entries, 25 at a time with "Show more".
  
  A folder has the color of its role, the label "<role> (<count>)", the badge of the onboarding mode of that role, and, under a node that is an active accreditation, a **Join** affordance that opens the join wizard with that node as validator ([VFE-PAGE-JOIN-1]); for a role that needs no accreditation the affordance reads "Declare".
  Under the open and credential modes, the services that issue or verify **without an entry** are listed in the same folder, after the entries, from their participation deposits and their exchange records ([VFE-IDX-8], [VFE-IDX-16]), marked "no accreditation".
  For the controller, a **New root accreditation** action follows the last root ([VFE-PAGE-CS-4]).
- [VFE-PAGE-AC-1a] **Node.** In this order: the expand control; the **authority** icon for the acting Corporation (a crown in three variants, each with its label: "your Corporation", "validated by your Corporation", "below an entry of your Corporation"; nothing otherwise); the logo and the name of the service, or its identifier; the flag of its controller; the trust state icon; the state badge ([VFE-TRUST-BADGE-2]), with the renewal and expires-soon markers ([VFE-TRUST-BADGE-3]) and the sanction markers of its participation ([VFE-TRUST-BADGE-4]). A click on the expand control expands; a click on the label selects the node and opens its detail ([VFE-GEN-UI-10]).
- [VFE-PAGE-AC-1b] **Filters and display.** Filters, remembered: "show services that are not trusted" (off by default), "show suspended entries" (on), "show ended entries" (off; adds the expired, revoked, slashed and withdrawn entries from history). Display toggles: trust units of the participation, business rules (the three fees), activity (credentials issued and presented). A search by name or identifier within the schema selects the matching nodes and expands the path to them.
- [VFE-PAGE-AC-2] **Detail card** ([VFE-IDX-14], with the full trust enrichment). Sections, each with at most two attributes per row (three for the business rules), a tooltip on every attribute name, and its actions at its end:
  - **Service**: the service of the entry as a trust card (linked to the service page), and its controller;
  - **Key data**: id of the entry, schema and ecosystem, role, the Corporation that owns it (linked), its validator entry (linked, with the trust card of the validator), date of creation;
  - **Lifecycle**: state, effective from, effective until, and for an ended entry how, when and by which transaction it ended;
  - **Onboarding process**: onboarding state, its expiration (`onboarding_exp`), the amounts in escrow while it is pending (`onboarding_fees`, `onboarding_deposit`) and the account that funded them, the digest of the summary recorded by the validator. For the applicant of a pending entry: the offer of the validator when it publishes one ([VFE-OBS-4]). For both parties, when a console session is open for their service: a link **Open the onboarding flow** ([VFE-CON-FLOW-3]);
  - **Business rules**: validation, issuance and verification fees, in the pricing asset of the schema (with the notice of [VFE-TX-COSTS-2] when it is not supported); the issuance and verification fee discounts; the user agent reward rate when the entry declares one; and the **cost of an exchange**: what an issuer under this entry pays to issue a credential, and what a verifier pays to verify one issued under it, with the list of beneficiaries ([VFE-TX-COSTS-6]);
  - **Participation**: the deposit of the participation (trust units, score, slashes, debt, exclusion), the other current entries of the same participation (a successor, an entry under another validator), and the activity of the entry (credentials issued or presentations requested under it);
  - **Activity**: the timeline of the entry ([VFE-IDX-24]).

#### [VFE-PAGE-AC-ACT] Actions on an Accreditation

- [VFE-PAGE-AC-ACT-1] The actions of the detail card are those the indexer reports as available to the acting Corporation on the entry ([VFE-IDX-0]), in whichever capacity it holds: owner of the entry, owner of its validator entry, owner of an active entry above it in the tree, controller of the ecosystem. Each is then offered per [VFE-CORP-CAPS] and [VFE-TX-PRE]. The table states the conditions, so that the interface can explain an action that is not available.

  | Action | Who | Conditions |
  |---|---|---|
  | Renew the onboarding | owner | the entry was obtained through an onboarding process (neither a root entry nor a declared one); it is an active accreditation whose onboarding state is VALIDATED; its validator entry still exists, is active, and its Corporation is not barred in the ecosystem |
  | Withdraw the request | owner | the onboarding state is PENDING |
  | Validate | Corporation of the validator entry | the onboarding state is PENDING; the validator entry is active; neither the applicant's participation nor its Corporation is barred; no other validated entry of the same participation under the same validator is effective, or would overlap the window being set |
  | Set the effective-until date | see [VFE-PAGE-AC-ACT-5] | the entry has a start date (`effective_from` set: every entry except a request never validated) |
  | Revoke | owner; or the Corporation of an active entry above it; or the controller of the ecosystem | the entry has been validated (`effective_from` set); a request never validated is ended by its applicant, with Withdraw |
  | Slash the participation | the Corporation of an active entry above a validated entry of the participation, itself not barred in the ecosystem; or the controller | the participation holds trust units; its Corporation has no network debt |
  | Exclude, or lift the exclusion | controller | [VFE-PAGE-AC-ACT-8] |
  | Repay the slash | owner | the participation has a debt |
  | Trigger a resolver | owner, for the service of the entry; or the Corporation of an active entry above it, for the entry itself | in the second case the entry is an active accreditation |

- [VFE-PAGE-AC-ACT-2] **Renew** ([MOD-AC-MSG-2], `RenewOnboarding`): no field. The preview is that of a start ([VFE-TX-COSTS-3]), with the fees of the validator entry as they are now. The form states that the fees and the discounts of the entry itself do not change at a renewal, and that the validator then validates again.
- [VFE-PAGE-AC-ACT-3] **Validate** ([MOD-AC-MSG-3], `ValidateOnboarding`):

  | Field | Maps to | Rules |
  |---|---|---|
  | Validation, issuance and verification fees of the entry | `validation_fees`, `issuance_fees`, `verification_fees` | REQUIRED, 0 or more, entered in VNA and sent as integers of base units. At a first validation they are prefilled with what the applicant requested and the validator may change them; at a renewal they are shown and cannot be changed. |
  | Issuance fee discount | `issuance_fee_discount` | A percentage. At a first validation: from 0 to 100 % for an Issuer Grantor; for an Issuer, from 0 to the discount of its Issuer Grantor, or to 100 % when the ecosystem validates it; 0 for any other role. At a renewal: unchanged. The form warns that a discount reduces what every beneficiary above receives. |
  | Verification fee discount | `verification_fee_discount` | The same rule, for a Verifier Grantor and a Verifier. |
  | Effective until | `effective_until` | OPTIONAL. Empty: the entry ends with its onboarding period (the validity period of the schema for the role, counted from now at a first validation, added to the current onboarding expiration at a renewal; no end when that period is 0). Filled: later than now when the entry has no end yet, later than its current end when it has one, and never later than the end of the onboarding period. The form shows the resulting dates. |
  | Summary | `onboarding_summary_digest` | OPTIONAL. A file or a text summarizing what the applicant provided; the frontend computes its digest with the `digest_algorithm` of the schema and sends it in SRI form. The summary itself is not sent to the chain: the validator gives it to the applicant ([VT-PROTO-OP-4]). |

  The form also shows, read-only, the user agent reward rate the applicant declared, when it declared one: it was fixed at the start of the process. The preview shows the settlement of the escrow: what the validator receives (the fees less their deposit part), and the trust units minted to both Corporations. When the entry is validated from a task of the console ([VFE-CON-TASK-2]) the same form is used, prefilled from the decision.
- [VFE-PAGE-AC-ACT-4] **Withdraw the request** ([MOD-AC-MSG-6], `WithdrawOnboardingRequest`): no field. The confirmation states that the escrow returns in full to the account that funded it, and what happens to the entry: a request that was never validated is deleted; a renewal that is withdrawn leaves the entry as it was, until its own end.
- [VFE-PAGE-AC-ACT-5] **Set the effective-until date** ([MOD-AC-MSG-8], `SetAccreditationEffectiveUntil`): one date, later than the start of the entry; the date can be moved earlier or later. Who may set it, and its upper bound, depend on the entry: a root entry, by the controller; an entry that was self-created, by its owner, never later than the end of the root entry in force; an entry that went through an onboarding process, by the Corporation of its validator entry (which must be active), never later than its onboarding expiration.
- [VFE-PAGE-AC-ACT-6] **Revoke** ([MOD-AC-MSG-9], `RevokeAccreditation`): no field. The confirmation MUST warn that the revocation cannot be undone, that the entry is deleted, that an escrow in progress is returned, that the trust units of the participation stay where they are, and, for an issuer, what it means for the credentials already issued (those of an anchored schema stay valid; those of a schema without a digest are no longer trusted; [TR-5]).
- [VFE-PAGE-AC-ACT-7] **Slash the participation** ([MOD-AC-MSG-12], `SlashParticipationTrustDeposit`): the participation (service, schema, role), shown with its trust units; the **fraction** to slash (a percentage greater than 0, at most 100 %), with the resulting trust units and debt; **Exclude as well** (a switch, offered to the controller only). The confirmation MUST state, before the signature: the validated entries of the participation are deleted; the Corporation cannot act in the ecosystem until it repays the debt, at the price it paid for the trust units; with the exclusion, everything the participation issued or validated resolves as untrusted until the controller lifts it. A slash cannot be undone; an exclusion can be lifted, by the controller only.
- [VFE-PAGE-AC-ACT-8] **Exclude, or lift the exclusion** ([MOD-AC-MSG-13], `SetParticipationExclusion`): for the controller, on a participation: the new value of the flag, with the consequences stated as in [VFE-PAGE-AC-ACT-7]. Lifting an exclusion does not clear a debt.
- [VFE-PAGE-AC-ACT-9] **Repay the slash** ([MOD-TD-MSG-6] with the key of the participation, `RepaySlash`): no field; the preview of [VFE-TX-COSTS-5]; the statement that the trust units are restored and that an exclusion, if any, stays until the ecosystem lifts it.
- [VFE-PAGE-AC-ACT-10] **Trigger a resolver** ([MOD-AC-MSG-15], `TriggerResolver`): the owner of the entry triggers for the service of the entry (the `vs_id` form, as on the service page, [VFE-PAGE-SVC-7]); the Corporation of an active entry above it triggers for the entry itself (the `id` form), on an active accreditation only.

### [VFE-PAGE-JOIN] Join an Ecosystem

*The wizard through which the acting Corporation takes a role under a Credential Schema with one of its services.*

- [VFE-PAGE-JOIN-1] **Entry points.** The **Join** affordance of a folder of the tree ([VFE-PAGE-AC-1]: the schema, the role and the validator are then known); the **Join** action of a schema card (Discover, ecosystem page: the schema is known); the Accreditations tab of a service ([VFE-PAGE-SVC-4]: the service is known); and `/join` with any of its parameters. The wizard skips the steps whose answer is already known and shows them as a summary the user can reopen.
- [VFE-PAGE-JOIN-2] **Step: the ecosystem.** Its identity and trust state, its controller, and its governance framework in the viewer. When the EGF state of the acting Corporation is `REQUIRED`, the step collects the acceptance ([VFE-GF-EGF-2]), which is sent with the message of the last step when both can travel together ([VFE-GF-EGF-3]), else on its own, before going further; in state `DUE` the step offers the acceptance and does not require it. A Corporation barred in the ecosystem is stopped here, with the reasons and the remedies ([VFE-TX-PRE-1]).
- [VFE-PAGE-JOIN-3] **Step: the schema and the role.** The schema is chosen among the schemas of the ecosystem that are not archived, each with its declaration badges. The roles offered are those the modes of the schema allow, each with one sentence on how it is obtained:

  | Role | Offered when | Path |
  |---|---|---|
  | Issuer | always | Open: no accreditation needed ([VFE-PAGE-JOIN-6]). By the ecosystem: onboarding validated by the root entry. By grantors: onboarding validated by an Issuer Grantor. |
  | Issuer Grantor | issuers are onboarded by grantors | Onboarding validated by the root entry. |
  | Verifier | always | Open, or by credential: no accreditation needed ([VFE-PAGE-JOIN-6]). By the ecosystem, or by grantors: onboarding, as for an issuer. |
  | Verifier Grantor | verifiers are onboarded by grantors | Onboarding validated by the root entry. |
  | Holder | a Service schema | By the issuer: onboarding validated by an Issuer. No onboarding process: [VFE-PAGE-JOIN-7]. |

  For a Person schema no holder role is offered: the step says that persons receive these credentials in their own wallet.
- [VFE-PAGE-JOIN-4] **Step: the service.** The service picker ([VFE-PAGE-SVC-FORM-4]). The step shows what the Corporation already holds for the participation chosen (current entries, a debt, an exclusion) and stops when the participation is barred, or already holds `accreditation_max_entries_per_participation` entries ([VFE-TX-PRE-1]). For a role that will record exchanges (issuer, verifier), a service without a VS account gets a warning with a link to its configuration.
- [VFE-PAGE-JOIN-5] **Step: the validator, its offer, and the start** (roles obtained by onboarding).
  - **Candidates**: the active accreditations of the role that validates ([VFE-PAGE-JOIN-3]) under the schema ([VFE-IDX-14], with the trust summary), whose Corporation is not barred in the ecosystem; as trust cards with their validation fees. A single candidate is preselected. A candidate under which the participation already has a pending request, a validated entry that never expires, or two current entries, is shown disabled with the reason (`ONBOARDING_PENDING`, `SUCCESSOR_BLOCKED`, `ENTRY_LIMIT`).
  - **Offer**: when the validator publishes one ([VFE-OBS]), the step shows it: the fees it announces for the entry, the validity period, the prerequisites (each checked against the trust resolution of the chosen service where it can be, else listed), what will be asked, the steps.
  - **Terms requested**: OPTIONAL, with the statement that the validator decides: the validation, issuance and verification fees the applicant asks for its own entry (`validation_fees`, `issuance_fees`, `verification_fees`: 0 or more, entered in VNA); for an Issuer under a User Agent essential schema, the user agent reward rate it claims (`vua_reward_rate`: a percentage from 0 to `GlobalVariables.vua_reward_rate`).
  - **Start** ([MOD-AC-MSG-1], `StartOnboarding`): `role`, `validator_accreditation_id`, `vs_id`, and the terms. The preview is that of [VFE-TX-COSTS-3]. The pricing gate of [VFE-TX-COSTS-2] applies: under a schema whose pricing asset is not supported the wizard stops at this step with the notice.
- [VFE-PAGE-JOIN-6] **Step: no accreditation needed** (an issuer under an open schema; a verifier under an open schema or a schema that authorizes verifiers by credential). The step states that the service can act at once, under its service entry, provided the Corporation has accepted the EGF; that its first paid exchange opens the deposit of its participation, which the ecosystem can slash; and, for verification by credential, which credentials authorize a verifier and whether the chosen service currently publishes one of them (from its trust resolution). It then offers, as an OPTIONAL action, **Declare an accreditation** ([MOD-AC-MSG-14], `SelfCreateAccreditation`), explaining what it is for: an issuer declares the fees it charges; either role binds its participation to a window.

  | Field | Maps to | Rules |
  |---|---|---|
  | Root entry | `validator_accreditation_id` | The active root entry of the schema, or its successor; preselected. |
  | Effective from | `effective_from` | OPTIONAL; not in the past; not before the start of the root entry (REQUIRED when the root chosen has not started); before the end of the root entry. |
  | Effective until | `effective_until` | Later than the start; never later than the end of the root entry; REQUIRED when the root entry has an end. |
  | Verification fees | `verification_fees` | Issuer only: 0 or more, entered in VNA: what the issuer receives when a credential it issued is presented. |
  | Validation fees | `validation_fees` | Issuer only: 0 or more, entered in VNA: what a holder pays the issuer for an onboarding process. |

- [VFE-PAGE-JOIN-7] **Step: holder without onboarding.** The step explains that no entry is needed, that the issuer applies its own checks, and lists the issuers of the schema as trust cards, each with the link its service publishes; when a console session is open for the chosen service and its console can start an issuance, it offers **Request a credential** ([VFE-CON-FLOW-7]).
- [VFE-PAGE-JOIN-8] **Result.** After a start: the new entry, pending, with its escrow; what happens next (the service of the entry contacts the service of the validator over a trusted channel and the validator may ask for information, [VT-PROTO-OP]); where to follow it: the onboarding flow of the service when a console session is open ([VFE-CON-FLOW-3]), else the entry on the registry and, when the offer names one, the site of the validator. After a declaration: the new entry and its state.

### [VFE-PAGE-DISCOVER] Discover & Join

- [VFE-PAGE-DISCOVER-1] The page lists the ecosystems of the network ([VFE-IDX-11] with the full trust enrichment), one per row, 5 per page, each with its schema cards ([VFE-PAGE-ES-4]), its identity and trust state, a link to its governance framework, its counts, and the role badges the acting Corporation already holds in it. Controls: a text search (applied 300 ms after the last keystroke); an order by trust units held; "show untrusted ecosystems" (on by default); "show archived" (off); "hide the ecosystems I control"; "hide the ecosystems I take part in". With the default order and filters the list is paged by keyset ([VFE-DATA-IDX-1]). While a search, a filter applied by the browser, or another order is active, the frontend loads one window of the maximum size of the indexer and applies them over it, labelled as limited to the loaded results when that window is partial.
- [VFE-PAGE-DISCOVER-2] A schema card carries **Join**, which opens the join wizard for that schema ([VFE-PAGE-JOIN-1]), and a link to its accreditations.
- [VFE-PAGE-DISCOVER-3] A guest sees the same page without the Join actions; a connected account without a Corporation sees them disabled, with the call to create a Corporation.

### [VFE-PAGE-PENDING] Pending Tasks

*Everything that waits for the connected account, for the acting Corporation: on the registry, in its group, in its services.*

- [VFE-PAGE-PENDING-1] The page shows the following kinds of items, each in its own section with its count, and summary tiles on top:

  | Kind | Source | Opens |
  |---|---|---|
  | Onboarding processes to validate | the pending entries whose validator entry belongs to the acting Corporation ([VFE-IDX-14], with the trust summary) | [VFE-PAGE-PENDING-2] |
  | Proposals awaiting my vote | [VFE-IDX-5], with the connected account as pending voter | the proposal ([VFE-CORP-PROP-3]) |
  | Governance frameworks to accept | the NGF state of the Corporation; the delegate status of the account; the EGF state for each ecosystem in which the Corporation holds a participation ([VFE-GF]) | the viewer and its acceptance action |
  | Slash debts to repay | the trust deposit of the Corporation and its participations ([VFE-IDX-8]) | the repayment ([VFE-PAGE-CORP-3]) |
  | Tasks of the services | the consoles ([VFE-CON-TASK-6]) | [VFE-PAGE-PENDING-4] |
  | Council votes | for a council member Corporation: the open proposals of the council on which it has not voted ([VFE-IDX-5]) | [VFE-PAGE-NET-COUNCIL-4] |
  | Accreditations that expire soon | the entries of the Corporation flagged by [VFE-TRUST-BADGE-2] | the entry, with its renewal |

  A last section, **Waiting for others**, lists without a count what the Corporation started and others must act on: its own pending onboarding entries, its proposals still open, its flows waiting for a peer.
- [VFE-PAGE-PENDING-2] **Onboarding processes to validate** are grouped by ecosystem, then by schema, with a count per group. Selecting one opens, beside the list ([VFE-GEN-UI-10]): the review task of its onboarding flow ([VFE-CON-TASK-2]) when a console session is open for the service of the validator entry and the flow exists there; else the detail card of the entry with its actions ([VFE-PAGE-AC-2], [VFE-PAGE-AC-ACT-3]).
- [VFE-PAGE-PENDING-3] Where what the applicant provided is held by a service the frontend has no session with, or by another tool, the frontend MUST NOT pretend to hold it: the task shows the facts and the actions of the registry only, and says where the evidence is.
- [VFE-PAGE-PENDING-4] **Tasks of the services.** One row per open task on which the account may act, across the services of the acting Corporation with an open session: the service, the type and the role of the flow, the peer as a compact trust card, what is asked (the label of the task kind), its age and its deadline. A blocked flow whose remedy the account can perform appears here with the remedy as its action ([VFE-CON-BLOCK]). Selecting a row opens the task beside the list.
- [VFE-PAGE-PENDING-5] **Connect services.** When services of the acting Corporation expose a console and have no open session, the section shows "n services not connected" with **Connect services** ([VFE-CON-AUTH-5]). The page never opens a session by itself.
- [VFE-PAGE-PENDING-6] **Badge.** The badge of the navigation is the sum of the counted kinds of [VFE-PAGE-PENDING-1] for the acting Corporation, limited to the items the connected account can act on, directly or through a proposal. It is kept current from the events of the subscription ([VFE-DATA-WS-3]) and from the consoles ([VFE-CON-FLOW-6]).

### [VFE-PAGE-NET] Network

*The governance of the network: its governance framework, its council, its parameters, its sanctions. Public; the actions are for the members of a council member Corporation. Tabs: Framework, Council, Parameters, Sanctions.*

- [VFE-PAGE-NET-1] **Framework** ([VFE-IDX-12]): the versions of the Network Governance Framework and their documents, through the viewer ([VFE-GF-VIEW]); the version in force and since when; a draft in preparation, when there is one; the acceptance deadline of the version in force, when one is running. For an acting Corporation: its NGF state and the acceptance action ([VFE-GF-NGF-2]).
- [VFE-PAGE-NET-2] **Parameters** ([VFE-IDX-18]): every parameter of the network, by group (Credential Schema, Accreditation, Trust Deposit and Trust Unit Index, Distribution, Native denom, Exchange Rate, Delegation, Verifiable Service, Network fees, Network governance, Governance Framework), each with its name, its value formatted for reading ([VFE-GEN-UI-3], [VFE-GEN-UI-4]), a one-sentence description, and a mark on those that can never change. Then the state of the network: the price of gas for the current epoch; the trust unit peg value, its decay, its half-life; the current epoch and its next boundary; the exchange rates (pair, rate, last update, expiry, enabled or not, the accounts that feed them).
- [VFE-PAGE-NET-3] **Sanctions** ([VFE-IDX-8]): the Corporations that carry a network debt or a network exclusion, as trust cards with their markers; the history of the slashes and the exclusions decided by the council, each with its fraction, its date and its proposal.

#### [VFE-PAGE-NET-COUNCIL] Council

*The council is a group whose members are Corporations ([GOV-1]). A member Corporation votes through its `policy_address`: its own group decides first, then casts the vote ([GOV-3]). For the people of a member Corporation, a council decision is therefore two decisions: the proposal of the council, and the proposal of their own group that says how the Corporation votes.*

- [VFE-PAGE-NET-COUNCIL-1] **Composition** ([VFE-IDX-19]): the council account (copy); its members, each a Corporation shown as a trust card with its weight; its decision policy (threshold or percentage, voting period, minimum execution period); and the statement that holding or bonding tokens gives no right in the governance of the network.
- [VFE-PAGE-NET-COUNCIL-2] **Proposals** ([VFE-IDX-5] for the council account): the list, as in [VFE-CORP-PROP-1], where the voters are Corporations; filters by status. For a council member Corporation that is acting, each open proposal also shows the position of the Corporation: not decided; being decided (a proposal of its own group is open, with its tally); voted, with the option.
- [VFE-PAGE-NET-COUNCIL-3] **Detail** (`&proposal=<id>`): as [VFE-CORP-PROP-3], with each message described in plain words: a change of parameters lists each parameter with its current and its proposed value; a slash names the Corporation, the fraction and whether it excludes; a version of the NGF opens in the viewer. The votes are those of the member Corporations.
- [VFE-PAGE-NET-COUNCIL-4] **Actions of a council member Corporation.** Each is a proposal of the group of the acting Corporation, opened in proposal mode ([VFE-TX-FALLBACK-1]), whose message is executed by its `policy_address`:
  - **Decide the vote of the Corporation**: wraps a `MsgVote` on the council proposal (voter: the `policy_address`; the option; `exec` = `EXEC_TRY`). The title and the summary are prefilled with the council proposal and the option proposed. While that proposal of the group is open, the council proposal links to it and the members vote there ([VFE-CORP-PROP-3]); the frontend MUST refuse a second one for the same council proposal while one is open.
  - **Submit a proposal to the council**: wraps a `MsgSubmitProposal` on the council account (proposer: the `policy_address`) that carries one or several messages of [VFE-PAGE-NET-COUNCIL-5].
  - **Withdraw** a council proposal the Corporation submitted: wraps `MsgWithdrawProposal`.
  
  **Execute** an accepted council proposal is a `MsgExec` signed by the connected account, offered once the proposal is accepted and its minimum execution period has elapsed; the chain decides whether the account may execute it, and a refusal is shown as such ([VFE-CORP-CAPS-4]).
- [VFE-PAGE-NET-COUNCIL-5] **Governance catalog.** The messages a council proposal can carry; in each, `signer` is the council account. Every form shows the current state next to what is proposed.

  | Action | Message | Form |
  |---|---|---|
  | Change parameters | the Update Module Parameters message of a module: [MOD-CS-MSG-4], [MOD-AC-MSG-11], [MOD-TD-MSG-4], [MOD-DS-MSG-1], [MOD-XR-MSG-6], [MOD-VS-MSG-4], [MOD-GF-MSG-5] | the parameters of the group ([VFE-PAGE-NET-2]), each with its current value and an input for the new one, validated against the range the VPR gives; the parameters that can never change are locked |
  | Slash the trust deposit of a Corporation | [MOD-TD-MSG-5] | the Corporation (searched; shown with its trust units), the fraction (greater than 0, at most 100 %), Exclude as well |
  | Exclude a Corporation, or lift its exclusion | [MOD-TD-MSG-8] | the Corporation, the new value |
  | Add a document to the NGF | [MOD-GF-MSG-1] with `network` | as [VFE-GF-PUB-1] |
  | Activate the next version of the NGF | [MOD-GF-MSG-2] with `network` | as [VFE-GF-PUB-2]: the acceptance grace, and the warning that every Corporation of the network must accept before the deadline |
  | Create an exchange rate | [MOD-XR-MSG-1] | the two assets (type and identifier each), the rate and its scale, the validity duration |
  | Enable or disable an exchange rate | [MOD-XR-MSG-3] | the rate, the new state |
  | Authorize, or stop authorizing, a feeder of an exchange rate | [MOD-XR-MSG-4], [MOD-XR-MSG-5] | the rate, the account, the expiration, the minimum interval, the maximum deviation (REQUIRED for the rate between the main fiat currency and the native denom) |
  | Change the members or the decision policy of the council | `cosmos.group.v1.MsgUpdateGroupMembers`, `MsgUpdateGroupPolicyDecisionPolicy` on the council group | a member is a Corporation, chosen by search and sent as its `policy_address`; any other address is refused by the form |
  | Any other message | expert JSON | as the expert entry of [VFE-CORP-PROP-4] |

### [VFE-PAGE-SET] Settings

- [VFE-PAGE-SET-1] The page MUST offer the choice of the locale ([VFE-GEN-I18N]) and of the theme (System, Light, Dark), and show the connected network: its name, its chain id, and the RPC, indexer, explorer and faucet endpoints, each with a copy action. Settings persist per [VFE-WALLET-4] and work for a guest.
- [VFE-PAGE-SET-2] **Console sessions.** For a connected account the page lists the service consoles for which a session is open (the service, the origin, the expiry), each with **Disconnect**, and **Disconnect all**.

## [VFE-CON] Service Console

*The Verifiable Services of a Corporation run exchanges with their peers under the VT spec ([VT-PROTO]): onboarding processes, credential issuances, credential presentations. Most of their steps are automatic. Some wait for a person of the Corporation: information a validator asks for, a decision on an applicant, the claims of a credential to issue, the approval of a presentation. Others stop because something is missing on the registry: an acceptance, a budget, funds. The service console is where the people of the Corporation see these flows and unblock them, without leaving the frontend and without a separate administration tool per service.*

*The console consumes an interface that each service offers and declares in its DID Document. That interface is stated here as requirements ([VFE-CON-API]); it extends the wallet-authenticated administration interface of the v4 VS Agent, and the v5 VS Agent specification gives it its final form.*

### [VFE-CON-DISC] Discovery

- [VFE-CON-DISC-1] For each service of a discovered Corporation, the frontend MUST look in the DID Document of its identifier (the service endpoints returned by trust resolution, [VFE-DATA-RESOLVE-1]) for a service entry of type `VsAgentAdminAPI`, located by its type, whatever its fragment. Its `serviceEndpoint` (`https`) is the base URL of the console. A service without such an entry is closed to the frontend: it shows the on-chain facts of the service and the transactions a person signs, and says "the flows of this service cannot be reached from here". A service hosted by a provider ([VFE-PROV]) is reached in the same way as any other. A declared console does not always accept a sign-in by a wallet: its descriptor says which ways of signing in are on for each service ([VFE-CON-DISC-2]).
- [VFE-CON-DISC-2] Before using a console, the frontend MUST read its descriptor ([VFE-CON-API-1]) and verify that: its `chainId` is the connected network; the service entry is among the services it lists, under its current identifier or a former one within its transition window; and the major version of its `apiVersion` is the generation the frontend implements (`5`). On a mismatch the console MUST be ignored and the reason shown ("this console belongs to another network", "this console does not serve this service", "this console requires a newer version of this application"). The frontend signs in with the wallet ([VFE-CON-AUTH]), and in no other way. When the descriptor says that the sign-in by a wallet is off for the service, because its owner lets people in through an identity provider only, the frontend says "this service does not accept a sign-in by a wallet", and offers a sign-in only to an account that may configure the service ([VFE-CON-SET-1]), and only to reach its sign-in settings ([VFE-CON-AUTH-3]). Until such an account has signed in, it shows what it shows for a service without a console ([VFE-CON-DISC-1]).
- [VFE-CON-DISC-3] The descriptor tells which flow types the service supports, whether it supports tasks, documents, an event stream, and which flows can be started from the console ([VFE-CON-FLOW-7]). The frontend MUST offer only what the descriptor announces.

### [VFE-CON-AUTH] Sessions

- [VFE-CON-AUTH-1] A session is opened with the challenge and token exchange of the service, by a signature of the connected account (ADR-036, `signArbitrary`):
  1. the frontend requests a challenge for the connected account and for the Corporation that owns the service, and receives a `nonce`, its `expiresAt` and the `audience` of the service;
  2. it MUST compare the `audience` with the `serviceEndpoint` it resolved (the same string, a trailing slash aside), and MUST NOT sign when they differ;
  3. the wallet signs the string `vs-agent-auth:<audience>:<corporationId>:<nonce>`;
  4. the frontend exchanges the account, its public key, the signature and the nonce for a `token` with its `expiresAt` and the **access** the service grants to the account ([VFE-CON-AUTH-3]).
- [VFE-CON-AUTH-2] The signature prompt MUST be preceded by an explanation naming the service (its resolved name and its identifier) and the origin of its console, and stating that the signature is a proof of identity, not a transaction, and costs nothing. A wallet that does not offer `signArbitrary` MUST lead to a message asking for a wallet that supports message signing.
- [VFE-CON-AUTH-3] **Who is admitted** is decided by the service, from the registry: an account is admitted when, for the Corporation that owns the service entry, it is a member of the group, or a delegate whose status is `USABLE` or `ACCEPTANCE_DUE` ([VFE-CORP-DISC-3]). The service states the access it granted: the `corporationId`, the membership kinds it recognized, and for a delegate its `msgTypes`. A service MAY admit fewer accounts than the registry allows (its own allow-list); it never admits more. A refusal is shown as "this service does not grant access to your account", with the reason the service gives. When wallet login is switched off for a service, the service still admits an account that may configure it, with a session limited to its sign-in settings, which the access it states says (`scope` `SIGN_IN`): the frontend then shows the sign-in settings of the service and nothing else of its console, and says that wallet login is off for the work of the service. The service refuses every other account with `sign-in-off`: the frontend says that wallet login is switched off for this service, and offers no retry.
- [VFE-CON-AUTH-4] Tokens are bearer values. They MUST be kept in memory only, never in cookies, `localStorage` or `sessionStorage`; they are sent only to the origin that issued them; they are dropped on wallet disconnect, on account switch and when the page is closed. A `401` leads to a new exchange, which needs a new signature of the user: the frontend MUST NOT sign in the background.
- [VFE-CON-AUTH-5] Sessions are opened **on demand**, by an explicit action of the user: opening the console of a service, or **Connect services** on the Pending Tasks page ([VFE-PAGE-PENDING-5]), which opens the sessions one after the other, with one signature per audience. The frontend MUST NOT prompt for a signature on page load.
- [VFE-CON-AUTH-6] A session is for one account, one Corporation and one `audience`: an account that acts for two Corporations at the same console holds two sessions. A console MAY serve several services of one Corporation under one `audience`: they share one session, and every flow and every task names its service (`vsId`). Services that are reached at different addresses have different sessions, also when one host runs them.
- [VFE-CON-AUTH-7] **Reading and ending a session.** The frontend offers **Disconnect** for each open session: it ends the session at the service (**deleteSession**, [VSA-ADM-AUTH-7]) and drops the token. When a call is refused with `not-allowed`, the frontend reads the session again (**getSession**) and shows the access as it is now: an authorization of the account can have ended since the sign-in.

### [VFE-CON-FLOW] Flows

- [VFE-CON-FLOW-1] **Model.** A flow reported by a console has:

  | Field | Content |
  |---|---|
  | `flowId`, `vsId` | a stable identifier of the flow in the console, and the service entry the flow belongs to |
  | `type`, `role` | `ONBOARDING` (`APPLICANT`, `VALIDATOR`), `ISSUANCE` (`HOLDER`, `ISSUER`), `PRESENTATION` (`HOLDER`, `VERIFIER`) |
  | `peer` | the identifier of the peer service, or, for a Verifiable User Agent, its kind and the summary of its User Agent credential |
  | references | `schemaId`; for an onboarding the `accreditationId` of the applicant's entry and the `validatorAccreditationId`; the `exchangeId` of each credential exchanged; `replaces` for a re-issuance; `parentFlowId` when the flow runs inside another (the issuance that follows the onboarding of a holder, a presentation asked during an onboarding) |
  | `status` | `RUNNING`, `WAITING_PEER`, `WAITING_CHAIN`, `WAITING_INPUT`, `BLOCKED`, then one of the final states `COMPLETED`, `REFUSED`, `DECLINED`, `WITHDRAWN`, `FAILED` |
  | `steps[]`, `step` | the ordered steps of the flow for this role ([VFE-CON-FLOW-4]), each `DONE`, `CURRENT`, `UPCOMING`, `SKIPPED` or `FAILED`, with its dates; and the key of the current one |
  | `channel` | the state of the trusted channel with the peer: `ESTABLISHED`, `NOT_CONNECTED`, `TERMINATED` |
  | `tasks[]` | the open tasks of the flow ([VFE-CON-TASK]) |
  | `block` | when `BLOCKED`: the reason, its details, and whether the service retries by itself ([VFE-CON-BLOCK]) |
  | `timeline[]` | the protocol messages sent and received (name, direction, date, a one-line summary) and the transactions (hash, message, outcome) |
  | `data` | what was exchanged: claims, the list of documents, the offer, the outcome of a presentation, with what was disclosed, as far as the role may see them. For a verifier the outcome has one item per credential that the holder answered (`PRESENTED`; `INVALID`, when the presentation failed a check; `NO_LONGER_AVAILABLE`, when the credential ceased to be presentable) and one item per schema that got no answer (`NO_ANSWER`); nothing disclosed is given for a presentation that failed a check |
  | `startedAt`, `lastEventAt`, `expiresAt` | dates; `expiresAt` when a step has a deadline (an out-of-band step, an offer) |

- [VFE-CON-FLOW-2] **List.** For each service with a session, the Flows tab of the service page ([VFE-PAGE-SVC-9]) lists its flows, by default the flows that are not final, most recently active first. Per row: the type and the role, with an icon and a label; the peer as a compact trust card ([VFE-TRUST]); the schema; the current step as "step n of m: <label>"; what the flow waits for (a person of the Corporation, the service itself, the peer, the chain), with an attention marker for `WAITING_INPUT` and `BLOCKED`; the last activity; the age. Filters: type, role, status, "needs attention", schema, peer. A **History** toggle adds the final flows. Paging is by cursor ([VFE-DATA-IDX-1]).
- [VFE-CON-FLOW-3] **Detail.** The flow page shows: a header (type, role, status, peer card, schema, dates); a **stepper** of the steps of [VFE-CON-FLOW-4], the current one expanded with what it waits for; the open **tasks** with their forms ([VFE-CON-TASK]); the **block** panel with its remedy when blocked ([VFE-CON-BLOCK]); the **on-chain facts** read from the indexer, never from the service (the accreditation entry of an onboarding with its state and its actions, [VFE-PAGE-AC-ACT]; the exchange records of an issuance or a presentation, [VFE-IDX-16]); the **data** exchanged; and the **timeline**. Where the service and the registry disagree, the registry prevails, and the frontend says so.
- [VFE-CON-FLOW-4] **Steps.** The frontend MUST know the following steps and label them; a console reports them by key. A step marked *input* opens a task when the service cannot decide by itself.

  **Onboarding, applicant** ([VT-PROTO-OP])

  | Key | Step | Waits for |
  |---|---|---|
  | `op.started` | The entry is started on the registry (Start Onboarding or Renew Onboarding, signed in the frontend) | chain |
  | `op.request` | The request is sent to the validator, with the claims and the documents the service already holds; *input* when it needs them from a person (`ONBOARDING_REQUEST`) | service, or a person |
  | `op.validating` | The validator is processing | peer |
  | `op.information` | The validator asks for information, for the presentation of credentials, or for a step on its own site; may repeat. *Input* (`ONBOARDING_INFORMATION`) | a person |
  | `op.result` | The validator validated (the entry and, when recorded, the digest of the summary are checked against the registry) or refused | peer, then chain |
  | `op.offer` | For a HOLDER entry: the credential offer follows, as an issuance flow | peer |

  **Onboarding, validator**

  | Key | Step | Waits for |
  |---|---|---|
  | `op.received` | The request is received and checked: the entry is pending under an entry of the service, and its identifier is the peer of the channel | service |
  | `op.review` | Review of the request; may repeat: it opens again at each answer of the applicant, and when a step on the validator's own site is reported as done ([VFE-CON-TASK-7]). *Input* (`ONBOARDING_REVIEW`): ask for information, validate, or refuse | a person |
  | `op.information` | Waiting for the answer of the applicant; then back to review | peer |
  | `op.validation` | The validation is recorded on the registry (Validate Onboarding), by the VS account of the service, or by a person in the frontend when the service is not authorized for it (`ONBOARDING_SIGN_VALIDATION`) | chain, or a person |
  | `op.result` | The result is sent; for a HOLDER entry the offer follows, as an issuance flow | service |

  **Issuance, holder** ([VT-PROTO-ISS])

  | Key | Step | Waits for |
  |---|---|---|
  | `iss.request` | The service asks the issuer for a credential (when the holder starts) | peer |
  | `iss.information` | The issuer asks for information. *Input* (`ISSUANCE_INFORMATION`) | a person |
  | `iss.offer` | An offer is received: the issuer is verified, the fees are determined. *Input* (`ISSUANCE_OFFER`) unless the service accepts by itself | service, or a person |
  | `iss.recorded` | The issuer records the issuance on the registry, when the schema is anchored or fees are due | peer, then chain |
  | `iss.received` | The credential is received and checked | service |
  | `iss.published` | For a schema declared public: the credential is published as a Linked Verifiable Presentation and a resolver trigger is sent | service, then chain |

  **Issuance, issuer**

  | Key | Step | Waits for |
  |---|---|---|
  | `iss.received` | A request is received, or the service issues on its own initiative | service |
  | `iss.review` | Review of the request, or preparation of the offer when the issuer starts ([VFE-CON-FLOW-7]). *Input* (`ISSUANCE_REVIEW`): ask for information, prepare the offer, or refuse; may repeat, as the review of an onboarding does; skipped when the service decides by itself, or when the offer was given at the start | a person |
  | `iss.offered` | The offer is sent | peer |
  | `iss.recording` | The issuance is recorded on the registry by the VS account (fees paid, digest anchored), when required | chain |
  | `iss.delivered` | The credential is sent | service |

  **Presentation, holder** ([VT-PRES-VS])

  | Key | Step | Waits for |
  |---|---|---|
  | `pres.received` | A request is received; the verifier is verified for each schema | service |
  | `pres.approval` | For schemas declared on approval: approval and selection of the credentials. *Input* (`PRESENTATION_APPROVAL`). Skipped for schemas declared on request | a person |
  | `pres.answered` | The answer is sent | peer |
  | `pres.recorded` | The verifier records each presentation on the registry, when required; the service checks it | peer, then chain |
  | `pres.presented` | Each credential answered is presented | service |

  **Presentation, verifier**

  | Key | Step | Waits for |
  |---|---|---|
  | `pres.requested` | The request is sent: schemas, anchoring, purpose | peer |
  | `pres.answer` | The holder answers, or declines by not answering | peer |
  | `pres.recording` | Each presentation is recorded on the registry by the VS account (fees paid, digest anchored), when required | chain |
  | `pres.received` | Each presentation is received and verified | peer, then service |

- [VFE-CON-FLOW-5] **Final states.** `COMPLETED`: the flow reached its last step. `REFUSED`: the validator or the issuer refused. `DECLINED`: the holder declined an offer, or a presentation request was answered for none of its schemas (declined, or left without an answer until the time limit of the verifier). A presentation is decided schema by schema: a flow in which some schemas were presented is `COMPLETED`, with the outcome in its data ([VFE-CON-FLOW-1]). For a verifier the frontend MUST show a schema that was not answered as "no answer", never as "not held" ([VT-PRES-VS-5]), and a presentation that failed a check as invalid, never as presented; a flow in which no credential passed the verification and at least one failed it is `FAILED`. `WITHDRAWN`: the applicant ended the process, or the party that started an issuance or a presentation abandoned it ([VFE-CON-FLOW-7]). `FAILED`: a protocol error, or a peer that failed verification. An onboarding that is refused or withdrawn is not closed on the registry: the entry stays pending until it is withdrawn there ([VFE-CON-FLOW-8]), and a later validation on the registry reopens the flow ([VT-PROTO-OP-3]).
- [VFE-CON-FLOW-6] **Freshness.** While a console view is open, the frontend MUST refresh it from the event stream of the service when the descriptor announces one, else by polling (RECOMMENDED: every 5 seconds for an open flow, every 30 seconds for lists and counts), and MUST stop when the page is hidden. While sessions are open and the page is visible, the frontend also reads the count of open tasks of each connected console (RECOMMENDED: every 60 seconds), for the badges ([VFE-PAGE-PENDING-6], [VFE-CORP-SEL-5]).
- [VFE-CON-FLOW-7] **Starting a flow.** Where the descriptor announces it, the Flows tab offers:
  - **Request a credential** (issuance, holder): the issuer (an identifier, or a choice among the issuers of a schema, [VFE-PAGE-AC-1]), the schema, OPTIONAL claims and documents, OPTIONAL credentials that the service holds, given as proofs, and, for a re-issuance, the credential to replace;
  - **Offer a credential** (issuance, issuer): the peer (a service, given by its identifier, typed or found by a search of the services of the network, [VFE-IDX-10]) and the schema. The flow opens at the review of the issuer, with its `ISSUANCE_REVIEW` task, which the frontend opens at once: the person prepares the offer there. A system that gives the offer at the start has it sent without a task;
  - **Request a presentation** (presentation, verifier): the peer (a service, chosen in the same way); one or several schemas, among those that are not declared public (a public credential is read from the DID Document of its holder, never requested); for each schema, whether its presentations are to be anchored: forced on, and shown as such, when the presentation validity period of the schema is greater than 0 ([VT-PRES-VS-9]), and not offered for a User Agent schema; for each schema, OPTIONAL, the claims to disclose (all of them when none is chosen; a credential of the W3C container is presented whole) and, for a schema declared on request, how many credentials are asked (1 by default); and an OPTIONAL purpose. The form refuses a mix of schemas declared on request with schemas declared on approval or for persons ([VT-PRES-VS-3]), and shows what the Corporation will pay for each presentation ([VFE-TX-COSTS-6]).

  A flow with a Verifiable User Agent is never started from the console: the user agent connects first, and the application of the service runs the exchange.
  
  An onboarding is never started from the console: it starts on the registry, in the join wizard ([VFE-PAGE-JOIN]) or by a renewal ([VFE-PAGE-AC-ACT]); the service of the entry then opens the flow by itself.

  An issuance or a presentation that the service started, and that is not final, can be abandoned from its flow page: the service ends the exchange with the peer, and the flow is `WITHDRAWN`.
- [VFE-CON-FLOW-8] **Ending an onboarding as applicant.** The flow page offers **Withdraw the request**: the frontend sends Withdraw Onboarding Request on the registry ([VFE-PAGE-AC-ACT-4]), which returns the escrow, then tells the service (the `withdraw` action of its task, or a transaction report), which informs the validator. The two are one action for the user; on the proposal path the service is told once the proposal has executed ([VFE-TX-UX-4]).

### [VFE-CON-TASK] Tasks

- [VFE-CON-TASK-1] **Model.** A task has: a `taskId`; its `flowId`; a `kind` ([VFE-CON-TASK-2]); the date it was opened; an OPTIONAL deadline; the data the person needs to decide; the `actions` it accepts; `canAct` for the authenticated account, with the reason when false ([VFE-CON-TASK-5]); and a `version` used to detect that someone else acted meanwhile.
- [VFE-CON-TASK-2] **Kinds and screens.** The frontend MUST implement a screen for each kind. A console that reports a kind the frontend does not know is shown as "this task requires a newer version of this application", with its raw description.

  | Kind | For | The screen shows | Actions |
  |---|---|---|---|
  | `ONBOARDING_REQUEST` | applicant | the entry (role, schema, validator, escrow), the offer of the validator when it publishes one ([VFE-OBS]) | **Send the request** with claims ([VFE-CON-TASK-3]) and documents |
  | `ONBOARDING_INFORMATION` | applicant | the text of the validator's request; the credentials it asks to see, by schema, each with the state of the presentation that answers it ([VT-PROTO-OP-2]): presented by the service by itself for a schema declared on request; waiting for the `PRESENTATION_APPROVAL` task of its own flow for a schema declared on approval; read from the DID Document for a public schema; or nothing to present; the out-of-band step when one is given, with its deadline; what was already sent | **Send information** (claims, documents); **Open the validator's step** ([VFE-CON-TASK-7]); **Withdraw the request** ([VFE-CON-FLOW-8]) |
  | `ONBOARDING_REVIEW` | validator | the applicant as a trust card with its Proof of Trust; the entry (role, schema, requested fees, escrowed amounts, date); the claims and documents received, round by round; the presentations obtained; for a renewal, the terms of the current entry | **Request information** (a text, REQUIRED; OPTIONAL schemas whose credentials to present; OPTIONAL out-of-band URL with an OPTIONAL deadline); **Validate** (the form of [VFE-PAGE-AC-ACT-3]: fees, discounts, effective-until date, and an OPTIONAL summary, uploaded to the service, whose digest is recorded and which the service delivers to the applicant with the result); **Refuse** (an OPTIONAL comment) |
  | `ONBOARDING_SIGN_VALIDATION` | validator | the decision already taken, and why a person signs (the service has no VS account, or its VS account is not authorized for Validate Onboarding) | **Sign the validation**: the Validate Onboarding form of the frontend ([VFE-PAGE-AC-ACT-3]), filled from the decision and not editable (to change the terms, the reviewer reopens the review); the transaction is reported to the service once the message has executed ([VFE-TX-UX-4]); while a proposal that carries it is open, the task shows it with its link |
  | `ISSUANCE_INFORMATION` | holder | as `ONBOARDING_INFORMATION`, for an issuance | **Send information**; **Open the issuer's step**; **Abandon** |
  | `ISSUANCE_OFFER` | holder | the issuer as a trust card; the schema; the claims offered; whether the issuance will be recorded on the registry; the comment of the issuer; the credential it replaces, if any; the onboarding summary, when the issuer sends one | **Accept**; **Decline** (nothing is sent to the issuer) |
  | `ISSUANCE_REVIEW` | issuer | the holder as a trust card; the schema; the claims and documents submitted; whether the holder holds the HOLDER entry the schema requires; the issuance fees the Corporation will pay ([VFE-TX-COSTS-6]) | **Request information**; **Prepare the offer** (the claims form of [VFE-CON-TASK-3]; the expiry of the credential, REQUIRED under a revocable-digest schema; an OPTIONAL comment; for a holder without an onboarding process, an OPTIONAL summary delivered with the offer, [VT-PROTO-OP-4]; OPTIONAL, the issuance this credential replaces, [VT-PROTO-NOTIF-3]); **Refuse** (invalid schema, invalid claims with a comment, or silently) |
  | `PRESENTATION_APPROVAL` | holder | the verifier as a trust card, and on what basis it may request each schema (its accreditation, a credential it publishes, or an open schema); the purpose it states, labelled as declared by the verifier and not verified; for each schema requested: whether the presentation will be recorded and anchored, and the presentable credentials of the service (issuer, date received, expiry, claims) | **Approve** with the credentials selected, per schema, possibly none; **Decline**. The screen MUST state that declining discloses nothing, not even whether the service holds such a credential |

- [VFE-CON-TASK-3] **Claims forms.** Wherever a task collects or edits the claims of a credential, the form MUST be generated from the JSON Schema of the Credential Schema ([VFE-IDX-13]), from the properties of its `credentialSubject`:
  - a string is a text field, with its `minLength`, `maxLength` and `pattern`; a `format` of `date`, `date-time`, `uri` or `email` selects the matching control; an `enum` is a select;
  - a number or an integer is a numeric field with its bounds; a boolean is a switch;
  - an object is a group of fields; an array is a repeatable group, with its `minItems` and `maxItems`;
  - required properties are marked, and conditional rules of the schema (`if` / `then`, `dependentRequired`) are enforced by validation, not by the layout;
  - the subject identifier (`id`) is not editable: it is the identifier of the holder;
  - a property named `<x>DigestSri` next to a property `<x>Uri` is computed from the URL ([VFE-GEN-SRV-1]) and shown, not typed.
  
  The whole object MUST be validated in the browser against the schema (JSON Schema draft 2020-12) before it is sent, with the errors placed on the fields. The service validates again, and its violations (a path and a message each) are placed on the fields in the same way.
- [VFE-CON-TASK-4] **Documents.** A document is uploaded to the service, within the size and the media types its descriptor allows, and listed with its name, size, digest and date. It is downloaded only through the service, with the bearer token, as an attachment that the browser does not execute. The frontend keeps no document.
- [VFE-CON-TASK-5] **Who may act.** The frontend does not decide: each task says whether the authenticated account may act on it. The service decides from the registry, with this rule: a member of the group of the Corporation may act on every task; a delegate may act on a task when its authorization lists the message type the task is bound to, and on every task bound to none. The bindings are: `ONBOARDING_REQUEST` and `ONBOARDING_INFORMATION` to `StartOnboarding` (`RenewOnboarding` for a renewal); `ONBOARDING_REVIEW` and `ONBOARDING_SIGN_VALIDATION` to `ValidateOnboarding`; the other kinds to none. A task the account may not act on is shown read-only, with the reason.
- [VFE-CON-TASK-6] **Pending Tasks.** The open tasks on which the connected account may act, of the services of the **acting** Corporation for which a session is open, MUST appear on the Pending Tasks page ([VFE-PAGE-PENDING-4]) and count in its badge; a blocked flow whose remedy is an action the account can perform ([VFE-CON-BLOCK]) counts as a task. The services for which no session is open are counted apart, as "n services not connected". For the other discovered Corporations the same count feeds their indicator in the selector ([VFE-CORP-SEL-5]).
- [VFE-CON-TASK-7] **Out-of-band steps.** When a request carries a URL, the frontend shows it as a step on another site: it MUST be `https`; the frontend names the site by its origin and by the resolved identity of the peer, states the deadline, opens it in a new tab on the explicit action of the user, and never navigates by itself. When the user comes back, the frontend reads the flow again; nothing carried by a return URL is trusted. After the deadline the service no longer gives the URL. On the side that asked for the step, the peer may send no message when it is done: while the last request of a flow carries a URL and has no answer, the flow page offers **The step is done** to an account that may act on the review, which tells the service, and the service opens the review task again.
- [VFE-CON-TASK-8] **Submission.** A task is submitted with the chosen action, its data and the `version` it was read at. A conflict (`version-conflict`: someone else acted) reloads the task with a notice. After a submission the flow is read again; the frontend never assumes the next step.
- [VFE-CON-TASK-9] **Actions and their data.** The keys under which a console names the actions of a task, and what the frontend sends with each:

  | Kind | Action | Data |
  |---|---|---|
  | `ONBOARDING_REQUEST` | `send` | `claims` (an object), `documentIds[]`, `credentialIds[]` (credentials that the service holds, presented as proofs) |
  | `ONBOARDING_INFORMATION`, `ISSUANCE_INFORMATION` | `send` | `claims`, `documentIds[]`, `credentialIds[]` |
  | | `withdraw` (onboarding), `abandon` (issuance) | none; for an onboarding, after the withdrawal on the registry ([VFE-CON-FLOW-8]) |
  | `ONBOARDING_REVIEW` | `request-information` | `text`; OPTIONAL `schemaIds[]`, `url`, `urlExpiresAt` |
  | | `validate` | `validationFees`, `issuanceFees`, `verificationFees`, `issuanceFeeDiscount`, `verificationFeeDiscount`; OPTIONAL `effectiveUntil`, `summaryDocumentId` |
  | | `refuse` | OPTIONAL `comment` |
  | `ONBOARDING_SIGN_VALIDATION` | `report-transaction` | `txHash` |
  | `ISSUANCE_OFFER` | `accept`, `decline` | none |
  | `ISSUANCE_REVIEW` | `request-information` | as for `ONBOARDING_REVIEW` |
  | | `offer` | `claims`; `validUntil`, REQUIRED under a revocable-digest schema; OPTIONAL `comment`, `summaryDocumentId`, `replaces` (the `exchangeId` of the issuance this credential replaces) |
  | | `refuse` | `reason`: `invalid-schema`, `invalid-claims` or `silent`; OPTIONAL `comment` |
  | `PRESENTATION_APPROVAL` | `approve` | `selection[]`: for each schema requested, its `schemaId` and the `credentialIds[]` chosen, possibly none |
  | | `decline` | none |

### [VFE-CON-BLOCK] Blocked Flows

- [VFE-CON-BLOCK-1] A flow is `BLOCKED` when the service cannot continue for a reason outside the exchange. The frontend MUST explain the reason in plain words and offer the remedy as one of its own actions, verified against the registry (the frontend reads the acceptance, the bar, the budget or the balance itself; it does not rely on the service for them):

  | Reason | Meaning | Remedy in the frontend |
  |---|---|---|
  | `NGF_ACCEPTANCE` | the Corporation must accept the version in force of the NGF | [VFE-GF-NGF-2] |
  | `EGF_ACCEPTANCE` | the Corporation has not accepted the EGF of the ecosystem of the schema | [VFE-GF-EGF-2] |
  | `BARRED` | the Corporation, or its participation, is barred (a slash debt or an exclusion), on the network or in the ecosystem | Repay the slash ([VFE-PAGE-CORP-3]); an exclusion is lifted by its author only |
  | `NO_ACCREDITATION` | the exchange needs an accreditation the service does not hold or no longer holds (an issuer or a verifier under a mode that requires one, the HOLDER entry of a holder) | The join wizard ([VFE-PAGE-JOIN]), or the renewal of the entry |
  | `VS_ACCOUNT` | the service has no VS account, or its VS account is not authorized for the message the step needs | Update the service ([VFE-PAGE-SVC-FORM]) |
  | `BUDGET` | the operation budget of the VS account does not cover the amount; the date of the next cycle is given when the budget has a period | Raise the spend limit ([VFE-PAGE-SVC-FORM]), or wait for the next cycle |
  | `FEES` | the network fee cannot be paid: the fee allowance of the VS account is used up, or the account that pays has no funds | Raise the fee contribution of the service, or fund the account named |
  | `FUNDS` | the funding account of the Corporation cannot cover the trust fees and the deposit of the exchange | Send VNA to the Corporation ([VFE-PAGE-ACCT-8]), or ask the sponsor |
  | `EXCHANGE_RATE` | no valid exchange rate is available | None: the service retries |
  | `IDENTIFIER` | the identifier of the service or of the peer is being rotated | None: the service resumes under the current identifier |
  | `VTJSC` | the VTJSC of the schema fails the verification that the service makes before it issues ([TR-3]): it is not found, or its proof, the Ecosystem that signed it or the schema it names does not pass | None in the frontend: the service retries, and issues once the ecosystem publishes a VTJSC that passes |
  | `UNAVAILABLE` | the indexer, the chain or the peer cannot be reached | None: the service retries |
  | `TRANSACTION` | a transaction of the service failed for another reason; the error of the chain is given | **Retry**, sent to the service |

- [VFE-CON-BLOCK-2] When the service retries by itself, the frontend says so; the remedy of [VFE-CON-BLOCK-1] stays offered, since the retry succeeds only once the cause is removed. For a reason that has no remedy, and for a block the frontend does not know (shown with its raw reason), it offers a manual **Retry** only.

### [VFE-CON-SVC] The Service Itself

*What the console says of the service, for the people of the Corporation that owns it. Anyone reads how others see the service from trust resolution ([VFE-PAGE-SVC-3]). Only its owner reads what it holds, what it did, and how it is set. The operations of this section and of the four that follow are those of the VS Agent v5 Specification, named in bold and cited by their rule ([VFE-CON-API-10]).*

- [VFE-CON-SVC-1] **State of the service.** With a session, the Overview tab starts with a panel read from **getService** ([VSA-ADM-WAL-1]):
  - **its Service credential**: issued, with its date and its issuer, or blocked, with the reason. When the reason is that the claims are not set, the panel leads to the claims form ([VFE-CON-SET-2]). Another reason is shown with its remedy, as for a blocked flow ([VFE-CON-BLOCK-1]);
  - **the Organization or Persona credential it presents**: its schema and the end of its validity, with a warning from 30 days before that date, and whether the service already holds the credential that will replace it. When the service presents none and issued its Service credential itself, the panel says that it is not a Verifiable Service until it presents one ([VS-REQ-3]), and offers **Request a credential** ([VFE-CON-FLOW-7]);
  - **its counts**: the credentials it holds, its open tasks and its blocked flows, each a link to its list;
  - what stops it from asking resolvers to read it again, when something does ([VFE-PAGE-SVC-7]).
- [VFE-CON-SVC-2] **What the service holds, and what others see.** The panel is what the service states. The trust state of the header is what a resolver sees. The two can differ for a time: a service that has just issued its Service credential is seen as before until resolvers read it again. When the panel shows a Service credential and an identity credential and the trust state is not trusted, the frontend MUST say so, show the reasons of the trust state ([VFE-TRUST-STATE-3]), and offer **Trigger a resolver** ([VFE-PAGE-SVC-7]).
- [VFE-CON-SVC-3] **First steps.** While the service is not a Verifiable Service, the panel shows what is left to do, in order, each step done or to do. There are two ways, and the panel shows both until one has started. Either the service issues its own Service credential: set its claims ([VFE-CON-SET-2]), and obtain an Organization or a Persona credential from an authorized issuer ([VFE-CON-FLOW-7]). Or another service of the Corporation issues it ([VS-REQ-4]): obtain it from that service ([VFE-CON-FLOW-7]), with no claims to set here, since setting them would make the service issue its own, and no Organization or Persona credential to obtain. In both ways the last step is to be read by resolvers ([VFE-PAGE-SVC-7]). The frontend shows the same list at the end of the creation of a hosted service ([VFE-PROV-6]), once a session is open at its console.

### [VFE-CON-CRED] Credentials Held

- [VFE-CON-CRED-1] **List.** With a session, the Credentials tab starts with **Held by the service**, read from **listCredentials** ([VSA-ADM-WAL-4]), in groups, by how each credential is presented ([VSA-ADM-WAL-2]):

  | Group | `presentation` |
  |---|---|
  | Published: anyone reads it in the DID Document of the service | `PUBLISHED` |
  | Presented on request: the service presents it by itself to a requester that its schema authorizes | `ON_REQUEST` |
  | Presented on approval: a person approves each presentation ([VFE-CON-TASK-2]) | `ON_APPROVAL` |
  | Not published yet | `PENDING_REPLACEMENT`: it waits to replace the Organization or Persona credential that the service publishes. `PENDING_VALIDITY`: it is not yet valid |

  Per row: the schema and its ecosystem; the issuer as a compact trust card; the summary of the claims; the validity; the state ([VFE-CON-CRED-2]). Filters: schema, state. Paging is by cursor ([VFE-DATA-IDX-1]). The empty state offers **Request a credential** ([VFE-CON-FLOW-7]).
- [VFE-CON-CRED-2] **States.** The state of a credential is the one the service reads at the time of the call ([VSA-ADM-WAL-3]):

  | `state` | Shown as |
  |---|---|
  | `NOT_YET_VALID` | "Not yet valid", with the date from which it is |
  | `VALID` | "Valid" |
  | `EXPIRED` | "Expired", with the date |
  | `REVOKED` | "Revoked" |
  | `ISSUER_NOT_RESOLVED` | "Not valid while its issuer is not a Verifiable Service", with a link to the issuer. The frontend says that the credential is valid again when its issuer is, and that nothing has to be issued again ([TR-6]). There is one exception, which the frontend reads from the identifiers of the service entry of the issuer ([VFE-IDX-10]): when the credential names a former identifier of its issuer whose transition window has ended, that identifier matches nothing any more ([TR-10]). The frontend then shows "Not valid: it names a former identifier of its issuer", says that the credential has to be issued again and, for a credential that the service holds, offers **Ask for a renewal** ([VFE-CON-CRED-3]) |

- [VFE-CON-CRED-3] **Detail** (**getCredential**, [VSA-ADM-WAL-4]): the claims in full, shown with the labels of the JSON Schema of the schema ([VFE-CON-TASK-3]) and rendered as data ([VFE-SEC-2]); the issuer as a trust card; the issuance: its date, its digest and its exchange, which links to the record of the registry ([VFE-IDX-16]); the validity and the state; how it is presented, and who may request it under its schema; the credential it replaced, the one that replaced it, or the one it will replace and from when; and how many times it was presented over a period, 30 days by default, with a link to those presentations ([VFE-CON-PRES-1]). Action: **Ask for a renewal**, which opens **Request a credential** with the issuer, the schema and the credential to replace filled in ([VFE-CON-FLOW-7]).
- [VFE-CON-CRED-4] **No switch.** How a credential is presented is decided by its schema ([VT-DECL-MODE-1]), not by the service: the frontend offers no action that publishes a credential or withdraws it from publication.

### [VFE-CON-PRES] Presentations

*The two histories of a service: who asked for its credentials, and what it asked of others. They are on the Presentations tab ([VFE-PAGE-SVC-11]).*

- [VFE-CON-PRES-1] **Who checked the service** (**listPresentationsMade**, [VSA-ADM-PRES-1], [VSA-ADM-PRES-2]): one row per request the service received, newest first: the date; the service that asked, as a compact trust card, with the name the service resolved for it at that time, marked as such; and, for each schema asked, the outcome:

  | `outcome` | Shown as |
  |---|---|
  | `PRESENTED` | "Presented", with the credentials presented, each a link ([VFE-CON-CRED-3]), and whether the presentation was recorded on the registry |
  | `DECLINED` | "Declined by a person of the Corporation" |
  | `NOT_AUTHORIZED` | "Refused: the requester was not authorized to ask for this schema" |
  | `NOTHING_TO_PRESENT` | "Nothing to present" |

  A request that the service refused is listed like the others: the Corporation sees who asked, also when nothing was disclosed. A requester that is a user agent ([PRB-1]) has no identifier and no trust card: the row shows the kind of the peer ([VFE-CON-ISSUED-1]). Filters: credential, schema, peer, outcome, period.
- [VFE-CON-PRES-2] **A presentation made** (**getPresentationMade**): the same, with the purpose that the verifier stated and, for each schema, the claims disclosed; a link to its flow ([VFE-CON-FLOW-3]); and its evidence ([VFE-CON-PRES-5]).
- [VFE-CON-PRES-3] **What the service checked** (**listPresentationsReceived**, [VSA-ADM-PRES-3], [VSA-ADM-PRES-4]): one row per credential that a holder answered, and one per schema that got no answer, newest first: the date; the holder as a compact trust card, with the name resolved at that time; the schema; the outcome; and the state today of the credential received ([VFE-CON-CRED-2], with the date since which it is expired or revoked). The service gives no state (`state` `null`) for a credential that it cannot read again without a new presentation: of an AnonCreds credential a verifier receives a proof, never the credential ([VT-DECL-ANCHOR-3]). For a credential that was presented, the frontend then shows "Not revoked when presented", with the date of the presentation, and says that its state today needs a new presentation.

  | `outcome` | Shown as |
  |---|---|
  | `PRESENTED` | "Presented" |
  | `INVALID` | "Invalid: the presentation failed a check", never as presented ([VFE-CON-FLOW-5]) |
  | `NO_LONGER_AVAILABLE` | "No longer available" |
  | `NO_ANSWER` | "No answer", never as "not held" ([VT-PRES-VS-5]) |

  A holder that has no identifier is shown by the kind of the peer ([VFE-CON-ISSUED-1]). Filters: peer, schema, outcome, period. Header action: **Request a presentation** ([VFE-CON-FLOW-7]).
- [VFE-CON-PRES-4] **The result of a check** (**getPresentationReceived**): the claims received, shown as [VFE-CON-CRED-3] shows claims; the checks the service made, each shown by its name, with the result that the service gives and its date; and the state of the credential, read again at that moment without a new presentation, with the time of that reading, or what [VFE-CON-PRES-3] shows when the service gives no state. The name of a check says what was checked, not how it ended: the entry of an invalid presentation carries the check that failed, and the frontend MUST NOT word a check as passed because it is in the list.

  | `check` | Name shown |
  |---|---|
  | `SIGNATURE` | Signature of the credential |
  | `ISSUER_AUTHORIZED_AT_ISSUANCE` | Authorization of the issuer: when it issued, under a schema that anchors a digest; at the time of the check, under a schema that anchors none ([TR-5]) |
  | `ISSUER_VERIFIED` | The issuer as a Verifiable Service, when the presentation was received |
  | `NOT_REVOKED` | Revocation of the credential |
  | `WITHIN_VALIDITY` | Validity period of the credential |
  | `HOLDER_BINDING` | Presentation by its holder |
  | `ANCHORED` | Anchoring on the registry, under a schema that anchors a digest |
  | `VTJSC` | VTJSC of its schema, as that of its ecosystem |
  | `SCHEMA_CONFORMANCE` | Conformance to its schema |
  | `HOLDER_ENTRY` | Entry of the holder that the schema requires |

  An invalid presentation shows its checks and no claims. After the retention period of the service ([VFE-CON-SET-4]) the entry stays without its claims and its evidence: the frontend says that they were removed, and when.
- [VFE-CON-PRES-5] **Evidence** (**getPresentationEvidence**, [VSA-ADM-PRES-5]), for a presentation made or received: the presentation as it was signed, its exchange, and the transaction that recorded it when there is one, with a link to the explorer. **Download the evidence** saves them as one JSON file. The frontend adds nothing to that file and signs nothing: the evidence is what the service kept. It MAY also offer the export of a list as a CSV file, made in the browser from the pages it read.

### [VFE-CON-ISSUED] Credentials Issued

- [VFE-CON-ISSUED-1] **List.** With a session, the second list of the Credentials tab is read from **listIssuedCredentials** ([VSA-ADM-ISSUED-1], [VSA-ADM-ISSUED-2]), in the place of the issuances of the registry ([VFE-PAGE-SVC-5]): the holder as a compact trust card; the schema; the validity; the state (valid, expired, revoked with its date); its exchange, with a link to the record of the registry; the credential it replaced, or that replaced it; and a marker when a revocation waits for its transaction ([VFE-CON-ISSUED-3]). Filters: holder, schema, state, period. Header action: **Offer a credential** ([VFE-CON-FLOW-7]). The service lists what it recorded. After a move to another installation, while the import waits or when it was discarded ([VFE-CON-SET-11]), it has no record of the issuances made before the move ([VSA-LIFE-ROT-7]). The list of the registry therefore stays available beside that of the service, under a toggle **On the registry**: the issuances that the registry recorded for the service, as [VFE-PAGE-SVC-5] shows them, with **Revoke** by the transaction of [VFE-PAGE-CS-5]. While an import waits, the frontend says above the list that the earlier issuances are in that one. A holder that has no identifier, a wallet of OpenID4VC ([VFE-CON-SET-7]) or a user agent, has no trust card: the row shows the kind of the peer, as a flow gives it ([VSA-ADM-FLOW-1]), with the summary of its User Agent credential for a user agent.
- [VFE-CON-ISSUED-2] **Detail** (**getIssuedCredential**): the same, with the claims issued, shown as [VFE-CON-CRED-3] shows claims, and a link to its flow.
- [VFE-CON-ISSUED-3] **Revoke** (**revokeIssuedCredential**, [VSA-ADM-ISSUED-3]). With a session, **Revoke** on a credential that is valid, and whose revocation does not wait, asks the service to revoke it, in the place of the transaction of [VFE-PAGE-CS-5]: the service applies each mechanism the credential has, the revocation of its digest and the status list it references, and tells the holder that it can reach. The confirmation MUST state that the revocation is final, and then only what applies to this credential, which the frontend reads from its schema and from its holder. Under a schema that anchors a revocable digest: the service sends a transaction with its VS account, which debits nothing from the budget of the service, and whose network fee is paid from the fee allowance of that account ([VFE-PAGE-SVC-8]). For a credential that references a status list: the service updates that list, and sends no transaction for it. For a holder reached over a trusted channel: the holder is told. For a wallet that got the credential over OpenID4VCI: it gets no message, and reads the revocation in the status list ([VSA-VTI-OID-2]). An OPTIONAL reason is sent with it. When the service answers that no mechanism applies (`not-allowed`), the frontend says that this credential cannot be revoked: it ends at its expiry. While a revocation waits for its transaction (`revocation`), the service still gives the credential as valid. The frontend shows "Revocation waiting" in the place of that state, and **Try again**, which sends the call again, in the place of **Revoke**. It shows the reason with its remedy, as for a blocked flow ([VFE-CON-BLOCK-1]); when the service gives no reason (`block` `null`), it says that the transaction is on its way. It MUST say that a W3C credential still verifies until the transaction executes ([TR-11]). Without a session, the Corporation revokes with the transaction of [VFE-PAGE-CS-5], which does not tell the holder.

### [VFE-CON-SET] Settings of a Service

*How the service is set: what it says of itself, who reaches it, what it does without a person, and the keys and the accounts it works with. They are on the Configuration tab, after the configuration that the registry holds ([VFE-PAGE-SVC-8]).*

- [VFE-CON-SET-1] **Who, and how.** The settings are for an account that may configure the service: a member of the group of the Corporation, or a delegate whose authorization lists Register Verifiable Service. The access of the session says so (`configure`, [VSA-ADM-AUTH-5]). To another account the frontend shows the part closed, with that reason ([VFE-GEN-UI-6]). A setting whose object carries them (`updatedAt`, `updatedBy`) shows when it was last changed, and by whom. The declared entries, the application keys, the signing keys, the VS account and the import carry neither: for them, the acts of the service tell who acted, for as long as it keeps them ([VFE-CON-REC-1]). Changing a setting is a call to the service: it is not a transaction, needs no signature and costs nothing by itself. Where a change makes the service act on the registry, the confirmation says what it will send, and that it is paid within the budget of its VS account. A write replaces the whole setting ([VSA-ADM-SET-1]): the frontend MUST read the setting when the form opens, send it whole, and read it again after the write. Two people can have the same form open, and the second write would put back what the first one removed. Just before a write, the frontend MUST therefore read the setting again. When its `updatedAt` is not the one that the form was opened with, it MUST NOT send the write: it shows who changed the setting and when, shows what differs, and asks the person to take the new values or to keep their own.
- [VFE-CON-SET-2] **Claims of the Service credential** (**getServiceCredentialClaims**, **setServiceCredentialClaims**, [VSA-ADM-SET-3]): the name, the description, the logo, the type, the minimum age and the terms of the service, as the Service schema defines them ([ECS-SERVICE]). The form is generated from that JSON Schema ([VFE-CON-TASK-3]), and computes the digest of each document that a claim names with the digest route ([VFE-GEN-SRV-1]). A preview shows the trust card as others will see it ([VFE-TRUST]). The confirmation states what the service does next: it issues a new Service credential, records it on the registry, and puts it in its DID Document in the place of the former one, in one change. When the Service credential that the service presents comes from another service of the Corporation ([VS-REQ-4]), saving the claims makes the service issue its own in its place ([VSA-VTI-SELF-6]): the confirmation MUST say so and, when the service holds no Organization or Persona credential, MUST warn that it is then no longer a Verifiable Service until it holds one ([VS-REQ-3]). The answer gives the credential as issued, or blocked with the reason, which the frontend shows with its remedy ([VFE-CON-BLOCK-1]).
- [VFE-CON-SET-3] **Sign-in** (**getSignInSettings**, **setSignInSettings**, [VSA-ADM-SET-2]): the two ways of reaching the console. **Wallet login**, on or off. **An identity provider**, for people who have no account of the registry: its issuer, the audience of its tokens, the claims a token must carry with their values, the claim that identifies the person, and the origins of the applications allowed. The form refuses to switch off the last way that is on, and shows under its field an issuer whose discovery document the service cannot read. Setting or changing the identity provider MUST be confirmed. The confirmation names the issuer and the claims required. It says what every person whose token carries them can do in the service: start flows, issue and revoke credentials, approve a presentation, and read the claims that the service holds ([VSA-ADM-SCOPE-3], [VSA-ADM-TASK-5]). It warns when no claim is required: every account for which the issuer gives a token for that audience then has that access. Switching wallet login off MUST be confirmed after a warning: from then on this frontend no longer reaches the flows, the tasks, the credentials and the records of the service, for any account; an account that may configure keeps these sign-in settings, and can switch wallet login on again ([VFE-CON-AUTH-3]).
- [VFE-CON-SET-4] **Policy** (**getPolicy**, **setPolicy**, [VSA-ADM-SET-4]): what the service decides without a person.

  | Setting | Form |
  |---|---|
  | Offers accepted without a person | A list of issuers, each chosen as a service ([VFE-CON-FLOW-7]) with the schemas concerned |
  | Requests issued without a person | A list of schemas: the service issues to a holder that has the entry the schema requires, when the claims validate |
  | How long the presentations received are kept | A duration, one year by default. After it the service removes the presentation, its evidence and the claims disclosed, and keeps the rest of the entry ([VFE-CON-PRES-4]). A shorter period also reaches what the service already holds: it MUST be confirmed, after the statement that the presentations older than the new period go at once, with their evidence and the claims disclosed, and that the service cannot bring them back ([VSA-ADM-PRES-6]) |
  | How long an offer, and a presentation request, stay open | Two durations, 7 days by default |

  For the first two the form MUST say that the service then acts by itself, and that the Corporation pays what these exchanges cost ([VFE-TX-COSTS-6]). For the offers accepted without a person, when a schema of the list is public (`presentation_mode` `PUBLIC`), it MUST also say that a credential accepted this way is published as soon as it is valid, with the claims that its issuer chose, and that an Organization or Persona credential then takes the place of the one that the service presents ([VSA-VTI-SELF-3], [VSA-VTI-SELF-4]). For the requests issued without a person, the form MUST refuse an Organization schema and a Persona schema ([ECS-ORG], [ECS-PERSONA]): their issuer validates the organization or the person before it issues ([VT-ECS-JSON-SCHEMA-VPR-CONFIG]), and these schemas require no entry of the holder, so the service would sign an identity for whoever asks, with the name they give. For another schema that requires no entry of the holder, it MUST say that every requester that the service accepts, and whose claims validate, gets the credential.
- [VFE-CON-SET-5] **Declared channels and services** (**listServiceEntries**, **addServiceEntry**, **removeServiceEntry**, [VSA-ADM-SET-6]): what the service declares in its DID Document beside what it maintains itself: a website, an account on a social network, a messaging number, a shop. Each entry has a type and an address. The form MUST say that the service does not check that the Corporation controls the address: it is a declaration, and others show it as one. The service refuses a type that it maintains itself. Adding and removing an entry are confirmed.
- [VFE-CON-SET-6] **Onboarding offers** (**getOnboardingOffer**, **setOnboardingOffer**, **deleteOnboardingOffer**, [VSA-ADM-SET-5]): for each accreditation entry of the service that validates applicants, the offer it publishes: the fees and the validity per role, the prerequisites, what will be asked, the steps and the instructions ([VFE-OBS-3]). A preview shows the offer as an applicant sees it ([VFE-OBS-4]). The form reminds that the fees of an offer bind nobody until a validation ([VFE-OBS-5]).
- [VFE-CON-SET-7] **OpenID4VC** (**getOpenid4vcSettings**, **setOpenid4vcSettings**, [VSA-ADM-SET-9]): whether the service issues to wallets and verifies them over OpenID4VC; the schemas concerned; whether its token endpoint requires a DPoP proof, on by default, with a warning when it is switched off; and the root certificates of the wallet attestations and of the key attestations it accepts, each pasted or loaded as a PEM file, shown with its subject and the end of its validity. The frontend shows under its field what the service refuses.
- [VFE-CON-SET-8] **The application of the service** (**listApplicationKeys**, **createApplicationKey**, **deleteApplicationKey**, [VSA-ADM-SET-8]; **getApplicationAccess**, **setApplicationAccess**, [VSA-ADM-SET-13]): the keys with which the application that the service was built for calls it. The list gives the label of each key, its date and its last use, never its value.
  - **Create a key**: an OPTIONAL label. The service gives the key one time: the frontend shows it in the dialog, with a copy action and the statement that it cannot be read again. It MUST keep the key in memory only until the dialog closes, and put it in no URL and no log. A service holds two keys at most, so that one can be replaced: with two, the action is disabled with that reason.
  - **Delete a key**: a confirmation that the application that uses it is refused at once.
  - **Reachable at the public address**: off by default. The form explains that the application then calls the service at its public address, under `/application`, with a key, and warns that whoever holds a key then reaches the service from the internet. The switch is disabled, with the reason, while the service holds no key, and the frontend says that deleting the last key switches it off.
- [VFE-CON-SET-9] **Keys** (**listKeys**, **endKey**, [VSA-ADM-SET-11]): the keys with which the service signs, for each of its identifiers: the verification method, the type, what it is used for, its date, the date it was ended, and the key that replaced it. **End a key** is for a key that leaked or that the Corporation no longer trusts. It cannot be undone. The confirmation MUST state first the main effect: from that moment, nothing that the key signed verifies any more ([VSA-VTI-SIG-5]). It MUST then state what the service does, which depends on the identifier of the key. For a key of the current identifier: the service creates a new key, signs again what it signed with the former one and still uses, issues its Service credential again, replaces the key in its DID Document, and offers again each valid credential that it issued with it over a trusted channel, which each holder accepts again; a credential issued over OpenID4VCI is offered again by the application of the service, not by the service ([VSA-VTI-ISS-10]). For a key of a next identifier: the same, without the offers. For a key of a former identifier: the service creates no key and signs nothing again; it marks the key as ended in the DID Document of that identifier. Where the service issues again, the confirmation MUST state that these issuances are recorded on the registry and paid within the budget of the VS account. The person types the name of the service to confirm.
- [VFE-CON-SET-10] **VS account** (**getVsAccount**, **prepareNextVsAccount**, **discardNextVsAccount**, [VSA-ADM-SET-12]): the account that the service entry names, the accounts that the installation holds for the service, and the next account when one is prepared. When the entry names an account that the service does not hold, the frontend says so, with the remedy: set the account again ([VFE-PAGE-SVC-FORM-3]). **Prepare a new VS account** asks the service for a next account, then opens the edit of the service entry with that account filled in ([VFE-PAGE-SVC-FORM-3]): the Corporation names it by a transaction of its own. The services of a Corporation on one installation share one VS account, unless one asked for its own, and those that share it have the same next account ([VSA-OVR-TEN-2], [VSA-OVR-TEN-7]). The former account ends only when no service entry names it. Once a next account is prepared, the frontend therefore lists the services that share the account ([VFE-PAGE-SVC-8]), each with the account that its entry names, and offers the edit of each entry. It MUST say that the former account stays in use, also when it is replaced because its key leaked, until every one of them names the next account. **Discard** removes a next account that no service entry names; the service refuses while one does.
- [VFE-CON-SET-11] **Import after a move** (**getImport**, **confirmImport**, **discardImport**, [VSA-ADM-SET-10]). When the service has read the archive of the installation that it left (`PENDING`), the service page shows a notice, and the Configuration tab shows what the import brings: the identifier and the date of the archive; the number of credentials held and of credentials issued; the number of credentials that the service will offer again; and the settings that it will set, by name. Nothing is applied before a person confirms ([VSA-LIFE-ROT-7]). **Apply** MUST be confirmed after that statement, and after the statement that the settings named replace those of the service. **Discard** deletes the import. Once applied, the tab shows its date.
- [VFE-CON-SET-12] **Notifications** (**getNotificationSettings**, **setNotificationSettings**, [VSA-ADM-SET-7]): the address of the system of the Corporation that receives the events of the service, with its secret, of 32 characters at least, which the form can generate; the events sent, chosen in the list of the service ([VSA-ADM-REC-3]); and how long before the end of the Organization or Persona credential the service reports it, 30 days by default. The form MUST say that the service sends no notice to a person: the system that receives the events does. The frontend shows the secret only on request.

### [VFE-CON-REC] Acts and Events

- [VFE-CON-REC-1] **Who acted** (**listActs**, [VSA-ADM-REC-1]). With a session, a toggle of the Activity tab ([VFE-PAGE-SVC-10]) adds the acts of the service to the timeline of the registry, in one list by date, each row marked with its source. An act shows its date, what was done, on which flow, credential or setting, with a link, and its author: an account, with its address ([VFE-GEN-UI-1]); a person signed in at the identity provider, by the claim that identifies it; the application, by the key it used; or the service itself. Filters: period, author.
- [VFE-CON-REC-2] **Following the changes** (**listEvents**, [VSA-ADM-REC-4]). While a session is open, the frontend follows the events of the service: by its stream when the descriptor announces one ([VFE-CON-API-7]), else by reading the events since the last position it holds, at a pace that respects the limits of the descriptor. An event of a credential, of a presentation, of a setting or of the service itself makes the frontend read again the list or the panel concerned, when it is shown. When the service answers that the position is no longer kept, the frontend reads again what it shows.

### [VFE-CON-API] Service Console Interface

*This section states what the frontend requires from a Verifiable Service. Operations are named, not bound to paths: the VS Agent v5 specification defines the binding. The authentication exchange is that of the v4 VS Agent, with the Corporation named in the challenge and in the signed string.*

- [VFE-CON-API-1] **Descriptor** (no authentication): `apiVersion` (`major.minor`, the major version being the generation, as in the paths of the interface, which start with `/v5`); `chainId`; the `audience`; the services served at that address, each with its `vsId`, its `vid` and the ways of signing in that are on for it; the flow types supported; the flows that can be started; the task kinds supported; the limits of documents (maximum size, media types); whether an event stream exists.
- [VFE-CON-API-2] **Authentication**: a challenge operation (input: the account and the `corporationId`; output: `nonce`, `expiresAt`, `audience`) and a token operation (input: the account, its public key, the signature, the nonce; output: `token`, `expiresAt`, `access`), per [VFE-CON-AUTH-1] and [VFE-CON-AUTH-3]. Nonces are single-use and short-lived. The service verifies the on-chain authorization of the account through an indexer, and again at least every 60 seconds during the life of a token.
- [VFE-CON-API-3] **Flows**: list (filters: service, type, role, status, needs attention, schema, peer, the accreditation or the exchange concerned; a cursor) and get, returning the model of [VFE-CON-FLOW-1]; counts per status; start ([VFE-CON-FLOW-7]); abandon, for an issuance or a presentation that the service started ([VFE-CON-FLOW-7]); the report that a step on another site is done ([VFE-CON-TASK-7]); retry ([VFE-CON-BLOCK]).
- [VFE-CON-API-4] **Tasks**: list of the open tasks across the flows of the services of the console (a filter by service; `canAct` for the caller), get, and submit ([VFE-CON-TASK-8]); a count of the open tasks the caller may act on.
- [VFE-CON-API-5] **Documents**: upload to a flow, list, download, delete while the round they belong to is not sent; and upload for a flow that a later call starts, as **Request a credential** needs for the documents given at the start ([VFE-CON-FLOW-7], **uploadServiceDocument** of [VSA-ADM-DOC-2]).
- [VFE-CON-API-6] **Transaction reports**: the frontend tells the service the hash of a transaction it broadcast for a flow (a validation it signed, a withdrawal, an acceptance or a repayment that unblocks a flow), so that the service resumes without waiting for its next reading of the indexer. The service confirms every report against the indexer; a report is a hint.
- [VFE-CON-API-7] **Events** (OPTIONAL): a stream of flow and task changes for the authenticated account.
- [VFE-CON-API-8] **Errors**: problem details ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)), in the form the interface of a provider uses ([VSP-ERR-1]): a stable `type`, which the frontend acts on; a `detail`, which it shows to the person; and for validation errors a list of violations (a path and a message each). `401` for a missing or expired token, `403` for an account that is not admitted or may not act, or for a way of signing in that is switched off (`sign-in-off`, [VFE-CON-AUTH-3]), `409` for a conflict of `version` (`version-conflict`, [VFE-CON-TASK-8]) or a flow that is no longer in the state the action needs. The frontend treats a type it does not know by its status ([VSP-ERR-3]).
- [VFE-CON-API-9] The console MUST allow, from any origin, the cross-origin calls of the authentication exchange and those that carry a token obtained by it: the token, not the origin, is what authorizes a call, as for the interface of a provider ([VSP-API-9]). It MUST NOT rely on cookies.
- [VFE-CON-API-10] **The service itself, its credentials and its settings.** The operations of [VFE-CON-SVC] to [VFE-CON-REC] are those of the VS Agent v5 Specification, under the names it gives them ([VSA-ADM-CONV-6]). They are not among the methods that the service keeps unchanged for the generation ([VSA-ADM-CONV-7]): a minor release can change them. The frontend MUST offer these screens only at a console whose `apiVersion` is one that it implements. At another one it shows the flows and the tasks, and says that the credentials and the settings of this service need another version of this application. A screen whose operation the service refuses or does not serve is shown closed, with the reason, and the rest of the page stays usable ([VFE-GEN-UI-8]).

## [VFE-PROV] Service Providers

*A Corporation does not have to run its services itself. A provider hosts them: it keeps their keys and operates them, while the Corporation remains their owner on the registry, pays for them and answers for them. The frontend lets the Corporation find providers, become a customer, and create and manage hosted services, through the interface the [Verifiable Service Hosting Provider](../hosting-provider/spec.md) specification requires of every provider.*

- [VFE-PROV-1] **Which providers.** A provider is a service that publishes a provider credential, which is both how providers are found and what allows the frontend to use one: a credential of a schema whose JSON Schema digest is the reference digest of [VSP-CRED-1], in an ecosystem listed in `NEXT_PUBLIC_PROVIDER_ECOSYSTEMS`. The frontend reads them from the indexer ([VFE-IDX-25]) and MUST NOT show as a provider a service whose trust resolution fails. When the variable is unset, nothing of this section is shown.
- [VFE-PROV-2] **Providers area** (`/services/providers`): the providers as trust cards, each with: its name and its controller with the country flag; its trust state; who certified it and until when (the issuer of the credential and its ecosystem, both linked, and the end of its validity), once for each provider credential the frontend accepts when the provider presents several ([VSP-CRED-4]); and **Customer** when a service of the Corporation names an entry of that provider as its host ([VSP-SVC-11]). Empty state: "No certified provider on this network yet".
- [VFE-PROV-3] **Provider page.** The page shows the identity and the provider credentials of the provider, and its terms and conditions and its privacy policy, which are those of its Service credential ([VFE-TRUST-CLAIMS-1]), through the rules of the document viewer ([VFE-GF-VIEW-2], [VFE-GF-VIEW-3]). Then it shows the entries the provider declares ([VSP-DISC-1]), side by side when there are several: each is an API of its own, and the sign-in, the account of the Corporation and the hosted services are those of one entry. The person chooses the entry in which to create a service; the frontend chooses none by itself. For each entry the frontend:
  - reads the descriptor and makes the checks of [VSP-DISC-5]; an entry that fails one is shown as unusable, with the check that failed, and nothing is offered at it;
  - reads the catalogue, every page of it, asking for the language of the interface ([VSP-CAT-3], [VSP-API-7]);
  - shows the name and the description of the entry ([VSP-CAT-1]) and its address; what its descriptor states: whether it accepts new customers and new services, whether the provider bills its customers, the time a prepared service waits for its registration, the notice before the provider closes a suspended service, and the period during which the data of a closed service can be downloaded, or that there is none; and a "Website" link when the descriptor has a `website`;
  - shows each item that is offered: its name, its description, its price as the provider states it, its prerequisites, the statement that it creates one service on the registry, and a "More about this item" link when the item has an `infoUrl`.

  Both links open in a new tab, and name the origin they lead to.
- [VFE-PROV-4] **Sign-in.** A provider session is opened on demand, by the exchange of [VSP-AUTH-1], with the string `vsp-auth:<audience>:<corporationId>:<nonce>` for the acting Corporation, after the explanation of [VFE-CON-AUTH-2] and the check of the audience. The token is kept in memory only, under the rules of [VFE-CON-AUTH-4]; the frontend ends the session at the provider ([VSP-AUTH-8], sign-out) when the wallet is disconnected, when the account changes, and when the acting Corporation changes. A session is for one entry of a provider. A member, or a delegate whose authorization lists `RegisterVerifiableService`, may act; any other member or delegate of the Corporation reads, and sees the actions disabled with the reason; the frontend reads this from the `access` of the session, and reads the session again ([VSP-AUTH-8]) when a delegate authorization of the connected account changes.
- [VFE-PROV-5] **Becoming a customer.** When the descriptor of the entry says it accepts no new customer ([VSP-DISC-3]), the page says "Not accepting new customers" and offers nothing more to a Corporation that is not one. Otherwise, two steps, each skipped when it is already done:
  1. **Terms**: the terms and conditions of the provider's Service credential, verified against the digest that credential carries, with a link to its privacy policy; then an explicit acceptance: the wallet signs the statement `vsp-terms:<audience>:<corporationId>:<termsAndConditionsDigestSri>:<acceptedAt>` ([VSP-CUST-2]), with the current time, after an explanation that the signature is the proof of the acceptance, is not a transaction and costs nothing. The frontend sends the digest, the time, the public key and the signature to the provider ([VSP-CUST-7]), which builds the statement itself, then shows the acceptance with its evidence (the statement, the account, the signature), which the person can copy. When the provider has published other terms since (`terms.current` is false), the page says so and offers the acceptance of the terms in force, in the same way.
  2. **Billing**, when the account says that it is not set or that something is to be done (`billing.status`): the frontend opens the provider's own page in a new tab, naming its origin, and reads the account again when the person returns ([VSP-CUST-3]). The frontend never collects payment details.
- [VFE-PROV-6] **Creating a hosted service.** When the descriptor of the entry says it accepts no new service ([VSP-DISC-3]), the catalogue is shown with "Not accepting new services" and **Create** is disabled with that reason; the services the Corporation already has there are managed as usual. Otherwise, a wizard, opened from an item of the catalogue:
  1. **The item**, with its price and what it creates.
  2. **Preparation**: the frontend asks the provider to prepare the service ([VSP-SVC-3]), with a reference of its own so that a retry creates nothing twice. It shows the service as "being prepared" and reads it again until the provider reports it prepared, or failed with its reason; the person may leave the wizard and come back to it from the provider page.
  3. **Checks**: those of [VSP-SVC-5], on the registration statement. On a failure the frontend discards the prepared service, registers nothing, and tells the person which check failed.
  4. **Service account**: the fields of [VFE-PAGE-SVC-FORM-2], prefilled with what the provider recommends; the identifier and the VS account come from the statement and cannot be edited.
  5. **Governance framework**: when the Corporation has not accepted the framework of the ecosystem of the Service schema, the acceptance is collected here and sent with the registration ([VSP-SVC-10], [VFE-GF-EGF-3]).
  6. **Confirmation** ([VFE-TX-SIM]): the creation fee of the identifier ([VFE-TX-COSTS-4]) and who pays it ([VFE-TX-COSTS-7]), what the VS account will be allowed to sign and to spend, and the statement that the provider keeps the keys of the service. The message is `RegisterVerifiableService`, of class `DELEGATE_OR_PROPOSAL`.
  7. **Activation**: once the registration has executed ([VFE-TX-UX-4]) the frontend shows the service as "being activated" until the provider, which follows the registry by itself ([VSP-SVC-7]), reports it active. On the proposal path the page shows the date before which the registration must execute (the `expiresAt` of the prepared service), and that the service has to be prepared again after it. When the provider reports a prepared service with the cause `ENTRY_MISMATCH` (its entry is registered, and does not name the VS account of the statement, [VSP-SVC-7]), the frontend says so and offers the update of the service with that account ([VFE-PAGE-SVC-FORM-3]); the provider activates the service once the entry names it.
  
  A service the provider reports as failed is shown with its reason, and the offers to prepare another and to discard it ([VSP-SVC-12]).
- [VFE-PROV-7] **Managing a hosted service.** A hosted service is a service of the Corporation like any other: it appears in the Services list, marked "Hosted by <provider>" ([VSP-SVC-11]), and its page has every tab. The frontend finds the entry that hosts a service from the `HostingProvider` entry of the DID Document of the service ([VSP-SVC-11]); until a session is open at that entry, the section names the provider and offers **Sign in** ([VFE-PROV-4]), and it shows what follows only once the provider lists the service among those of the Corporation. A service that is closed no longer resolves: it is reached from the provider page ([VFE-PROV-10]). Its Configuration tab adds a **Hosting** section: the provider and its entry, the item (read by its id, since it may no longer be offered, [VSP-CAT-3]), the state at the provider and, when the service is suspended, the statement that the service is not available while its identifier still resolves, and the causes that hold ([VSP-SVC-14]), each with its remedy: Resume, for a suspension the Corporation asked for; setting the VS account again ([VFE-PAGE-SVC-FORM-3]) or closing the service, when the service entry no longer names the account the provider holds ([VSP-SVC-13]); rotating the identifier back ([VFE-PAGE-SVC-6]) or closing the service, when the entry no longer names the identifier the provider hosts ([VSP-SVC-9]), which the frontend tells apart by reading the entry; the provider's billing page, when a payment is due; the terms of the provider, when they are the cause. When the provider gives an `expiresAt` ([VSP-SVC-15]), the section shows the date and what happens then: "discarded on" for a service that never ran, "closed on, its keys destroyed" for a suspended one, "data available until" for a closed one, with a warning from 7 days before. When the provider gives a `dataUrl`, **Download the data** opens that page of the provider in a new tab, naming its origin. Its actions:
  - **Change the plan** ([VSP-SVC-2]), to another item the entry offers; when the settings the provider recommends for the VS account change, the frontend offers the update of the service ([VFE-PAGE-SVC-FORM-3]), prefilled;
  - **Suspend**, **Resume**; when the provider refuses to resume, the frontend shows the causes it returned, with their remedies;
  - **Close**: a confirmation that states what closing means ([VSP-SVC-8]): it is final; the provider destroys the keys of the service; its identifier stops resolving, so the credentials it issued can no longer be verified; a copy of the data can be downloaded for the retrieval period of the provider, shown as a duration, or not at all when the provider states none; and Suspend is the act that can be undone. The person types the name of the service to confirm. Then, once closed, the offer to clear the VS account of the service entry, with the reason: the entry stays on the registry, and the provider's account should no longer be able to sign for it ([VSP-SVC-8]);
  - **Move to another host**: an explanation of what it takes, and of what the provider does meanwhile ([VSP-SVC-9]): the reservation of the identifier that the new host prepared; one proposal that carries the rotation to it and the update that names the VS account of the new host ([VFE-PAGE-SVC-6]); and the closing of the service at this provider.
- [VFE-PROV-8] **Flows of a hosted service.** A hosted service is a Verifiable Service like any other: its flows and its tasks are reached as [VFE-CON-DISC-1] states, and the interface of a provider plays no part in them.
- [VFE-PROV-9] **Trust boundary.** What a provider returns is data ([VFE-SEC-2], [VFE-SEC-5]). The only transactions these flows lead to are those [VSP-SEC-3] names, each built by the frontend from its own forms: the registration of a service, with the acceptance of the governance framework it may need; the update of a service, which sets, changes or clears its VS account, or reserves an identifier; and the rotation of an identifier, to leave a provider.
- [VFE-PROV-10] **The account at a provider.** Once a session is open at an entry, the provider page shows, for that entry, the state of the account of the acting Corporation ([VSP-CUST-4]) and its services:
  - **Services at this entry**: the list the provider returns ([VSP-SVC-2]), closed ones included, each with its item, its state, its causes and its `expiresAt` with what happens then ([VFE-PROV-7]). A service that is being prepared or is prepared leads back to its place in the wizard ([VFE-PROV-6]); a failed one offers **Discard**; an active or a suspended one links to its service page; a closed one shows until when its data can be downloaded, with **Download the data** when the provider gives a `dataUrl`;
  - **Suspended**: a banner with the causes the provider gives, each with its remedy (the provider's billing page when a payment is due, the terms of the provider when they are the cause); creating a service, changing a plan and resuming a service are disabled, with that reason ([VSP-CUST-5]);
  - **Close the account** ([VSP-CUST-6]): the frontend first shows what prevents it, read from the provider: the services still active or suspended, each with a link to its Hosting section where it can be closed, and an amount owed, with the provider's billing page. When nothing prevents it, a confirmation states that the services prepared and never registered will be discarded, and that nothing changes on the registry; the frontend then asks the provider to close the account, and shows the causes when the provider refuses;
  - **Closed**: the account and its closed services stay readable; "Become a customer again" leads to the acceptance of the terms in force ([VFE-PROV-5]), and shows the reason when the provider refuses it.
- [VFE-PROV-11] **Following changes.** While a provider session is open, the frontend follows the events of the provider ([VSP-EVT-1]) and refreshes the account and the services they concern: by the stream when the descriptor says the provider offers one ([VSP-EVT-2]), read with the token in the `Authorization` header; by reading the events every 10 seconds otherwise ([VSP-EVT-3]), and every 3 seconds while a service is being prepared or activated. It reads the account and the services first, then the events from the position the provider gives; when the provider says that events were missed (`reset`), it reads the account and the services again.
- [VFE-PROV-12] **Errors of a provider.** The frontend acts on the `type` of an error and shows its `detail` ([VSP-ERR-3]); it sends the language of the interface with every call ([VSP-API-7]).

  | Type | What the frontend does |
  |---|---|
  | `unauthenticated` | Closes the session and offers to sign in again |
  | `signature-invalid` | Says that the signature was not accepted, and offers to sign in again, with a new challenge |
  | `not-admitted` | Closes the session, and says that the connected account is no longer a member or a usable delegate of the Corporation |
  | `not-allowed` | Says what the account lacks: to be a member, or a delegate whose authorization lists `RegisterVerifiableService` |
  | `not-open` | Says that the entry accepts no new customer, or no new service, and reads the descriptor again |
  | `state-conflict` | Reads the account or the service again, and shows the state it is in |
  | `causes-hold`, `payment-required` | Shows each cause with its remedy ([VFE-PROV-7], [VFE-PROV-10]) |
  | `reference-conflict` | Starts the preparation again with a new reference |
  | `invalid-content` | Shows each violation next to the field it concerns |
  | `rate-limited` | Waits the time the provider states, then tries again once; says so if it fails again |
  | `not-found` | Reads the list again: the object no longer exists |
  | `invalid-request`, `too-large`, `internal`, `unavailable`, or a type it does not know | Shows the `detail`, and offers to try again when the status is `500` or above |

## [VFE-OBS] Onboarding Offers

*A validator can tell applicants, before they commit an escrow, what its onboarding consists of. In v4 this was the role of a separate onboarding service whose cases the frontend rendered. In v5 the case is the onboarding flow itself, which each party follows in the console of its own service ([VFE-CON]); what remains specific to onboarding is the **offer** of the validator, and the possibility for a validator to run a step on a site of its own.*

- [VFE-OBS-1] **Discovery.** A validator publishes the offer of one of its accreditation entries through a service entry of type `EcosystemOnboardingService` in the DID Document of the service of that entry, whose fragment names the entry (`#obs-<validator_accreditation_id>`) and whose `serviceEndpoint` serves the offer descriptor, without authentication.
- [VFE-OBS-2] **Verification.** Before showing an offer as the validator's, the frontend MUST verify that the descriptor names the connected network (`chainId`) and the accreditation entry that led to it (`validatorAccreditationId`), and that the major version of its `apiVersion` is the generation it implements (`5`); otherwise the offer is ignored. A descriptor is cached at most 60 seconds.
- [VFE-OBS-3] **Content.** The offer gives, for each role the validator onboards under the schema: the fees it will set (validation, issuance, verification) and the validity period; the prerequisites (for instance an essential credential the applicant's service must present), each with a link; what the applicant will be asked for (a list of documents and of information, each with a label, a description and whether it is required); the steps, in order; instructions (text or Markdown); whether a step takes place on the validator's own site; and OPTIONAL branding (a name and a logo).
- [VFE-OBS-4] **Where it shows.** In the join wizard, on the card of each candidate validator and in the step that precedes the transaction ([VFE-PAGE-JOIN-5]); in the `ONBOARDING_REQUEST` and `ONBOARDING_INFORMATION` tasks of the applicant, as the checklist of what the validator expects; on the detail of a pending accreditation of the acting Corporation ([VFE-PAGE-AC-2]).
- [VFE-OBS-5] **Trust boundary.** An offer is a declaration of the validator: the fees it announces are not binding until it validates, and the frontend says so. The fees charged at the start of the process are those of the validator's entry on the registry ([VFE-TX-COSTS-3]), never those of the offer. Text and Markdown of an offer are rendered as such, never as HTML ([VFE-SEC-2]).
- [VFE-OBS-6] **Portal mode.** A deployment MAY be pinned to one offer (`NEXT_PUBLIC_OBS_OFFER_URL`). The frontend then verifies the offer per [VFE-OBS-2] against the accreditation entry the descriptor names, which must be an active accreditation whose service declares that offer in its DID Document ([VFE-OBS-1]); on a failure the deployment behaves as if the variable were unset, and says so in its status group. In portal mode the landing page is the join wizard ([VFE-PAGE-JOIN]) with the ecosystem, the schema and the validator fixed and the offer shown first; a guest reads the offer and is asked to connect a wallet to continue; the name and the logo of the offer are shown in the shell next to those of the application. Everything else in this specification applies unchanged.

## [VFE-SEC] Security Considerations

- [VFE-SEC-1] The frontend holds no secret and no server-side state about users. All authority derives from wallet signatures: verified by the chain for transactions, by a service for a console session, by the faucet for a request. It MUST NOT proxy or replay a signed payload for any purpose other than the one the user confirmed.
- [VFE-SEC-2] Remote content is untrusted: logos, avatars, governance framework documents, the text of credentials, the text and the documents a service console returns, the offer of a validator. Images MUST be rendered as images only (an SVG never executes a script). Text and Markdown are rendered as text and Markdown, never as HTML; a description is rendered per its `descriptionFormat`. HTML documents are rendered only in a sandboxed frame without scripts ([VFE-GF-VIEW-3]). Links to external sites open in a new tab without access to the opener.
- [VFE-SEC-3] The confirmation step of [VFE-TX-SIM] is the trust boundary for the intent of the user: the messages signed MUST be exactly those the preview described, and what the wallet displays SHOULD be meaningful (the readability of Amino messages is one reason Amino remains the default signing mode).
- [VFE-SEC-4] The server routes of [VFE-GEN-SRV] MUST NOT be usable as an open proxy: the digest route returns digests only; the verified fetch route returns bytes only when they match the digest the caller gave; both restrict the schemes, the redirects and the size of what they fetch, refuse private and loopback addresses, and SHOULD be rate-limited.
- [VFE-SEC-5] Nothing a service console, an onboarding offer or the indexer returns can trigger a wallet action by itself. A transaction is always built by the frontend, from its own forms, shown in its own confirmation step. A task of a console that ends with a transaction ([VFE-CON-TASK-2]) prefills a form of the frontend; it never supplies a message to sign.
- [VFE-SEC-6] A signature of an arbitrary message is requested only for the purposes of this specification, with the string each defines: `vs-agent-auth:<audience>:<corporationId>:<nonce>` for a console session, after the check of the audience ([VFE-CON-AUTH-1]); `vsp-auth:<audience>:<corporationId>:<nonce>` for a provider session, after the same check ([VFE-PROV-4]); `vsp-terms:<audience>:<corporationId>:<termsAndConditionsDigestSri>:<acceptedAt>` for the acceptance of the terms of a provider ([VFE-PROV-5]); `verana-faucet-auth:<nonce>` for a faucet request ([VFE-PAGE-ACCT-5]), where the prefix the faucet announces MUST be exactly `verana-faucet-auth:`. The frontend MUST NOT ask the wallet to sign any other string.
- [VFE-SEC-7] Bearer tokens of consoles and of the faucet are kept in memory only and sent only to the origin that issued them ([VFE-CON-AUTH-4]).
- [VFE-SEC-8] The frontend SHOULD be served with a Content Security Policy that limits scripts, styles and frames to its own origin. The origins it reads data from cannot be listed in advance (consoles, offers, governance framework documents and images are discovered at run time): the policy leaves connections and images open, and everything read from those origins is data ([VFE-SEC-2], [VFE-SEC-5]).

## [VFE-IDX] Indexer Requirements

*This section states what the frontend needs from the indexer of a VPR v5 network. The [Indexer v5 Specification](../verana-indexer/spec.md) names the methods of the indexer; each need below is still to be checked against them and bound to them, and until then is referred to by its identifier. Unless stated otherwise a need is a read over REST, under `{NEXT_PUBLIC_VERANA_INDEXER_BASE_URL}/v5`, that returns the fields of the corresponding VPR entity plus the derived fields listed.*

- [VFE-IDX-0] **Conventions.** Lists are paged by keyset ([VFE-DATA-IDX-1]) with a maximum page size of at least 1,024. Every method that returns an entity bound to an identifier (a Corporation, a service, an ecosystem, an accreditation) accepts an option that adds the trust summary, or the full trust result, of that identifier ([VFE-IDX-21]). Every method that returns an entity on which the acting Corporation can act accepts a `corporation_id` and returns the **available actions** of that Corporation on the entity: the message types whose checks other than the authorization of the signer would pass, each with the reason when it would not ([VFE-TX-PRE]). Timestamps are RFC 3339 in UTC; amounts are integers in base units, as strings. The conventions of the [Indexer v5 Specification](../verana-indexer/spec.md) apply to these needs: its pagination parameters, its `At-Block-Height` header, its subscription protocol (the ready message, the block messages, what a subscription selects), and the shape of its history items and of its trust result.

| Id | Need | Selection | Returns, besides the entity |
|---|---|---|---|
| [VFE-IDX-1] | Delegate authorizations | by `delegate`; by `corporation_id`; one by both | whether it is expired; the delegate status of [VFE-CORP-DISC-3] |
| [VFE-IDX-2] | Corporations by group member | by member `account` | `corporation_id`, the `weight` of the member |
| [VFE-IDX-3] | Corporation | by `id`; by `policy_address`; by the identifier of its service entry; list, with a text search on the resolved names | its service entry and current identifier; its governance framework versions and documents; its NGF state ([VFE-GF-NGF-1]); its elected sponsor and whether the sponsorship is active; a summary of its group (number of members, total weight, decision policy); whether it is a member of the council; counts (services, ecosystems controlled, accreditations, open proposals) |
| [VFE-IDX-4] | Group of a Corporation | by `corporation_id` | group id, members (address, weight, metadata, date added), total weight, decision policy and its windows, metadata |
| [VFE-IDX-5] | Proposals of a group policy | by `corporation_id` or by policy address (the council account included); by status; by `pending_voter`; one by id | decoded messages (type and fields); proposers; dates (submitted, end of voting, earliest execution); status and execution result; the tally by option and what the decision policy still requires; the votes (voter, option, weight, date, metadata); for a proposal that wraps a vote on, or the submission of, a proposal of the council, the id of that council proposal |
| [VFE-IDX-6] | Fee grants | by `grantor_corporation_id`; by `grantee`; one by both | whether it is expired; `remaining_spend` |
| [VFE-IDX-7] | Sponsorships | by `sponsor_corporation_id`; by `sponsored_corporation_id`; one by both | whether it is expired; whether the sponsored Corporation elected it (active); `remaining_spend`; the fees paid in the current cycle |
| [VFE-IDX-8] | Trust deposits | the `TrustDeposit` of a Corporation; the `ParticipationTrustDeposit` entries by Corporation, by service entry, by schema, by ecosystem; one by its key; the Corporations that carry a network debt or a network exclusion | the current trust unit peg value and the score (`tu × tu_peg_value`) of each; the history of mints, slashes, repayments and exclusions, with their transactions; for a debt, its repayment amount at the current price |
| [VFE-IDX-9] | Ecosystem bars | by `ecosystem_id`; by `corporation_id`; one by both | the barred participations, each with its debt and its exclusion flag |
| [VFE-IDX-10] | Verifiable services | by `corporation_id`; by current or former identifier; by `vs_account`; one by `id`; a text search on the resolved names | the VS account configuration and its `VsAccountBudget`; the fee allowance of the VS account (limit per period, used); the reserved identifier of the entry; the history of identifiers, each with its dates and the end of its transition window; the roles of the entry (identifier of the Corporation, identifier of which ecosystems); the participations of the entry; counts of exchange records |
| [VFE-IDX-11] | Ecosystems | one by `id`; list filtered by controller Corporation, by a Corporation that takes part in it, by archived state; a text search on the resolved names | the controller Corporation; the service entry and current identifier; governance framework versions and documents; `acceptance_deadline`; counts (schemas, current accreditations, corporations taking part, exchange records); the total trust units and score of its participations; the Corporations taking part, each with its roles per schema and its sanction markers |
| [VFE-IDX-12] | Governance frameworks and acceptances | the versions and documents of the network, of a Corporation, of an ecosystem; the NGF version in force and `ngf_acceptance_deadline`; the `EcosystemAcceptance` entries by ecosystem and by Corporation; the acceptance of the NGF by Corporation; the acceptance of a CGF by delegate | for each acceptance: the version accepted, its date, and the state against the version in force and the deadline; the history of acceptances |
| [VFE-IDX-13] | Credential schemas | one by `id`; list by `ecosystem_id`, by archived state, by declaration (subject kind, presentation mode, format); the rendered JSON Schema | whether it is an essential schema and which one ([ECS-EC]); the title and description of its JSON Schema; its root accreditation entries with their state; counts (current accreditations by role, exchange records); the history of its updates |
| [VFE-IDX-14] | Accreditations | one by `id`; list filtered by schema, ecosystem, role, service entry, Corporation, validator entry, state, onboarding state, with or without the ended entries; the tree of a schema, level by level, with the number of entries per role under each node; a text search on the resolved names within a schema; the pending entries whose validator belongs to a Corporation; the entries of a Corporation that end before a date | the state of [VFE-TRUST-BADGE-2]; the owning Corporation and the identifier of the service entry; the participation deposit summary (trust units, debt, exclusion); for an ended entry: when, how and by which transaction it ended; the available actions for a `corporation_id` as owner, as validator, as ancestor and as controller |
| [VFE-IDX-15] | Find beneficiaries | schema, issuer reference, OPTIONAL verifier reference, issuance or presentation | the beneficiary entries in order, each with its fee and its Corporation; the total; the amounts added by the payer |
| [VFE-IDX-16] | Exchange records | issuances and presentations by schema, by issuer or verifier service entry, by accreditation, by Corporation, by date; one by `exchange_id` | the transaction, its block time, the fees paid and to whom; for an issuance: the digest, whether it is the earliest anchoring of that digest, `credential_valid_until`, and the revocation of the digest if any; for a presentation: whether a digest was anchored and the end of the reliance period |
| [VFE-IDX-17] | Digests | one by digest value | the `Digest` entry, the issuance that anchored it, its revocation (date, transaction, by which Corporation), its expiry |
| [VFE-IDX-18] | Network parameters and state | all module parameters (`GlobalVariables`); the network gas price | `network_gas_price` and `network_gas_price_native` with the epoch they apply to and the time of the next boundary; the trust unit peg value, `tu_decay_rate`, and the next value; the exchange rates with their state, last update, expiry and feeders; a price conversion between two assets; the time of the last block |
| [VFE-IDX-19] | Council | none | the council account; its group (members as Corporations, weights), its decision policy; its proposals through [VFE-IDX-5] |
| [VFE-IDX-20] | Statistics | network-wide; per ecosystem; per schema; per Corporation; per service | counts of Corporations, services, ecosystems, schemas and current accreditations; trust units and score; issuances and presentations, in total and over a period; fees distributed; series by hour or by day over a period, with the totals of the previous period of the same length; the entities with the most activity |
| [VFE-IDX-21] | Trust resolution | resolve an identifier, selecting sections (essential credentials, accreditations by state, service endpoints of the DID Document, presented credentials); the inline enrichment of [VFE-IDX-0] | `trusted`, `expiresAtTime`, the reasons of the result ([VFE-TRUST-STATE-3]); the resolved names of the identifier (the name of the service, the name and the kind of its controller) with the `trusted` they are shown with, or none ([VFE-TRUST-CLAIMS-1]); the claims of each essential credential and its issuer; for each presented credential its schema, ecosystem and URL |
| [VFE-IDX-22] | Indexer status | none | last indexed block height and time; whether it is following the chain; its version; the chain id; the block interval; the networks and ecosystems of its whitelists |
| [VFE-IDX-23] | Events | list by scope (a Corporation, an account, the whole network), after a block height; subscription over WebSocket, one scope per subscription | per block: the height, the time and the events; per event: the message type or the operation of the chain that caused it, the transaction hash and message index, the entities it concerns and the Corporations it concerns |
| [VFE-IDX-24] | History | the activity timeline of an entity (Corporation, service, ecosystem, schema, accreditation, participation, delegate authorization, sponsorship) | per item: the date, the transaction, the message or the end-of-block operation, the account that signed, the fields changed with their former and new values |
| [VFE-IDX-25] | Services by published credential | the services that publish a credential of a schema with a given JSON Schema digest, limited to given ecosystems | each service with the trust enrichment and, for each such credential it publishes: its claims, its issuer, its ecosystem and its validity |

## References

- [Verifiable Trust Specification v5](https://verana-labs.github.io/verifiable-trust-spec/)
- [Verifiable Public Registry Specification v5](https://verana-labs.github.io/verifiable-trust-vpr-spec/)
- [Indexer v5 Specification](../verana-indexer/spec.md)
- [Verifiable Service Hosting Provider v5 Specification](../hosting-provider/spec.md)
- [Verana Faucet Service Specification](../../v4/verana-faucet/spec.md)
- [VS Agent v5 Specification](../vs-agent/spec.md)
- [Cosmos SDK `x/group` module](https://docs.cosmos.network/main/build/modules/group)
- [ADR-036: Arbitrary Message Signature Specification](https://docs.cosmos.network/main/build/architecture/adr-036-arbitrary-signature)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [BCP 47: Tags for Identifying Languages](https://www.rfc-editor.org/info/bcp47)
- [JSON Schema, draft 2020-12](https://json-schema.org/draft/2020-12/schema)
