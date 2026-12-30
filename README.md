# verana-spec

Specifications for all **Verana** software components.

## Scope

This repository hosts the normative specifications of the runtime components built and maintained by [Verana Labs](https://github.com/verana-labs) — the agents, services, and tooling that consume the Verifiable Trust layer.

The two **public, ecosystem-level specifications** are intentionally **not** part of this repository and are maintained separately so the broader community can contribute to them independently of Verana's product roadmap:

- [`verana-labs/verifiable-trust-spec`](https://github.com/verana-labs/verifiable-trust-spec) — the Verifiable Trust model.
- [`verana-labs/verifiable-trust-vpr-spec`](https://github.com/verana-labs/verifiable-trust-vpr-spec) — the Verifiable Public Registry (VPR) modules and on-chain message format.

Everything else — the Verana-specific software stack — lives here.

## Layout

Specifications are versioned at the top level. Each version contains one folder per component.

```text
playground/            Verana Playground: site spec, wallet-integration guidelines,
                       the Verana Explained story, and the publication/award kit
v4/
  vs-agent/
    spec.md
  vt-flow-protocol/
    spec.md
  ...
```

The `playground/` directory is unversioned: it specifies the [Verana Playground](./playground/README.md) website (`playground.testnet.verana.network`) and the third-party wallet-integration guidelines.

## Current specifications

### v4

| Component        | Spec                                                                | Status |
| ---------------- | ------------------------------------------------------------------- | ------ |
| VS Agent         | [`v4/vs-agent/spec.md`](./v4/vs-agent/spec.md)                       | Draft  |
| VT Flow Protocol | [`v4/vt-flow-protocol/spec.md`](./v4/vt-flow-protocol/spec.md)       | Draft  |
| Verana Indexer   | [`v4/verana-indexer/spec.md`](./v4/verana-indexer/spec.md)           | Draft  |
| Verana Graph     | [`v4/verana-graph/spec.md`](./v4/verana-graph/spec.md)               | Draft  |
| MCP Server       | [`v4/mcp-server/spec.md`](./v4/mcp-server/spec.md)                   | Draft  |
| Verana Frontend  | [`v4/verana-frontend/spec.md`](./v4/verana-frontend/spec.md)         | Draft  |
| Verana Faucet    | [`v4/verana-faucet/spec.md`](./v4/verana-faucet/spec.md)             | Draft  |

### v5

| Component        | Spec                                                                | Status |
| ---------------- | ------------------------------------------------------------------- | ------ |
| Verana Indexer   | [`v5/verana-indexer/spec.md`](./v5/verana-indexer/spec.md)           | Draft  |
| MCP Server       | [`v5/mcp-server/spec.md`](./v5/mcp-server/spec.md)                   | Draft  |
| Verana Frontend  | [`v5/verana-frontend/spec.md`](./v5/verana-frontend/spec.md)         | Draft  |
| Verifiable Service Hosting Provider | [`v5/hosting-provider/spec.md`](./v5/hosting-provider/spec.md) | Draft |
| VS Agent | [`v5/vs-agent/spec.md`](./v5/vs-agent/spec.md), guide: [`v5/vs-agent/guide.md`](./v5/vs-agent/guide.md) | Draft |

The v5 specifications of the other components are in preparation. The v5 frontend specification states what it requires from a Verifiable Service and from the indexer. These needs are not yet bound to the methods of the VS Agent v5 specification and of the Indexer v5 specification. [`v5/vs-agent/feature-list.md`](./v5/vs-agent/feature-list.md) is the working list of what the VS Agent v5 has to provide, [`v5/vs-agent/spec-inputs.md`](./v5/vs-agent/spec-inputs.md) gathers the inputs for its specification, and [`v5/vs-agent/frontend-operations.md`](./v5/vs-agent/frontend-operations.md) lists the operations a frontend uses to manage a wallet.

### Playground

| Document | Purpose |
| --- | --- |
| [`playground/`](./playground/README.md) | The Verana Playground: website spec, user/cloud wallet integration guidelines, the *Verana Explained* story, submission kit |

## Versioning

A **generation** is a major version of the [Verifiable Trust](https://github.com/verana-labs/verifiable-trust-spec) and [VPR](https://github.com/verana-labs/verifiable-trust-vpr-spec) specifications, for example v5. Each generation has one top-level `vN/` directory. Within a generation, each component spec evolves independently and carries its own draft or release marker in its front matter.

The rules below apply from v5. Components that implement v4 keep their current release numbers.

### Component releases

The major version of a component release is the generation that it implements.

| Release | Content |
| ------- | ------- |
| `5.0.0` | First release that complies with the final v5 specifications |
| `5.1.0` | New features, or breaking changes outside the [stable interfaces](#stable-interfaces) |
| `5.0.1` | Fixes only |

### Stable interfaces

Components of the same generation work together. From `5.0.0`, these interfaces stay compatible for the whole generation:

- the Verana Indexer API
- the VT Flow Protocol (from v5, the [DIDComm v2 binding of the Verifiable Trust Protocol](https://github.com/verana-labs/verifiable-trust-spec/blob/main/bindings/v5/didcomm-v2/spec.md), vt-flow 2.0, published in the verifiable-trust-spec repository)
- the authentication and flow management methods of the VS Agent Administration API
- the Verifiable Service Hosting Provider API

If a bug fix must break a stable interface, the fix ships in a minor release. The release notes name the components that must upgrade, and the version that each one needs.

The other methods of the VS Agent Administration API can change in a minor release. The MCP Server documents the VS Agent versions that it supports.

### API paths

The path of each component HTTP API starts with the generation, for example `/v5`. The prefix stays the same when individual methods change. A complete redesign of an API within a generation uses a new prefix, for example `/v5r2`.

## Contributing

Editorial fixes, clarifications, and new component specs are welcome via pull request. For changes that touch the public Verifiable Trust or VPR specifications, please open the PR against the relevant upstream repository listed in [Scope](#scope) instead.

## License

See [LICENSE](./LICENSE).
