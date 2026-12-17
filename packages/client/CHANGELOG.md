## Breaking changes policy

## 3.17.0

### Patch Changes

- 247b16a: Report an actionable message for undocumented contract errors and include the contract error number when the Stellar SDK provides an unambiguous mapping.
- Updated dependencies [b62d393]
- Updated dependencies [5f135d4]
- Updated dependencies [085a9e0]
- Updated dependencies [c99ec16]
- Updated dependencies [f15c57d]
- Updated dependencies [13c3d6b]
- Updated dependencies [19c8372]
- Updated dependencies [c325db6]
- Updated dependencies [dc58933]
- Updated dependencies [b4d81fd]
- Updated dependencies [d7fb29b]
- Updated dependencies [5e8b71e]
- Updated dependencies [7a846dc]
  - @caatinga/core@3.17.0

## 3.16.0

### Patch Changes

- Updated dependencies [75a5731]
- Updated dependencies [f0627f6]
  - @caatinga/core@3.16.0

## 3.15.0

### Patch Changes

- Updated dependencies [98bf498]
- Updated dependencies [64a34be]
  - @caatinga/core@3.15.0

## 3.14.2

### Patch Changes

- Updated dependencies [edeb36e]
- Updated dependencies [8b590c6]
  - @caatinga/core@3.14.2

## 3.14.1

### Patch Changes

- Updated dependencies [57b232d]
  - @caatinga/core@3.14.1

## 3.14.0

### Patch Changes

- Updated dependencies [d26666c]
  - @caatinga/core@3.14.0

## 3.13.0

### Minor Changes

- d7eb132: Classify common Soroban simulation failures and add opt-in archived-state restoration to `invoke()`.

  New public error codes (additive): `CAATINGA_SIMULATION_ACCOUNT_NOT_FOUND`, `CAATINGA_SIMULATION_RESOURCE_LIMIT` and `CAATINGA_SIMULATION_ENTRY_ARCHIVED`. They are matched against strings Soroban RPC, stellar-core and stellar-sdk actually emit (for example `Error(Budget, ExceededLimit)`, `txNO_ACCOUNT`, `ENTRY_ARCHIVED`, stellar-sdk's ExpiredStateError) and a non-null `restorePreamble`, in `read()` / `simulate()` (including errors thrown by the binding's `result` getter) and in `invoke()` (including errors raised inside `signAndSend`).

  `invoke(method, args, { restore: true })` lets a compatible generated binding submit a RestoreFootprint transaction first, signed by the connected wallet after the wallet network check. Custom binding adapters receive the binding options as `methodOptions`.

  **Compatibility:** these failures previously surfaced as `CAATINGA_XDR_PREPARE_FAILED` (prepare/simulate), `CAATINGA_XDR_SUBMIT_FAILED` (invoke) or the raw SDK error (`read()` getter, method construction). Callers that branch on those codes for these cases now receive the new codes. Other errors keep their previous codes; errors thrown while the binding builds the method that are not simulation failures still propagate unchanged. `restore` is a new invoke option key, so a single-argument object whose only key is `restore` is now read as options. Rollback: revert this change; no persisted data or artifacts are affected.

### Patch Changes

- 6644b9d: **`npm audit` is clean again after `ctg init`.** A new high-severity advisory covers every `zod` release below 4.6.6 ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)) and has no fix on the 3.x line. `@caatinga/core` now depends on `zod@^4.6.6`, and the browser templates (`react-vite-counter`, `zk-starter`) ship a `zod: "^4.6.6"` install override for the copies pulled in through Stellar Wallets Kit (Reown AppKit, Coinbase CDP, `abitype`). `walletStubOverrides()` and `walletStubPnpmWorkspaceYaml()` return the same pin.

  Existing projects: add `"zod": "^4.6.6"` to `overrides` in `package.json` (and to `overrides` in `pnpm-workspace.yaml` when using pnpm), then reinstall.

  Config and artifact validation behave the same; the wording of some schema-validation hints follows zod 4 (for example a missing field is reported as `Invalid input: expected string, received undefined` instead of `Required`).

- Updated dependencies [ba6c80f]
- Updated dependencies [d7eb132]
- Updated dependencies [2f4b2cd]
- Updated dependencies [6652eec]
- Updated dependencies [8631598]
- Updated dependencies [d519194]
- Updated dependencies [ca06250]
- Updated dependencies [ef7072f]
- Updated dependencies [688db16]
- Updated dependencies [6644b9d]
  - @caatinga/core@3.13.0

## 3.12.0

### Minor Changes

- 488a107: `read()` and `simulate()` work without a connected wallet. `CaatingaClientConfig.wallet` is now optional, and `CaatingaBindingAdapter.createClient` takes an optional `publicKey`.

  The read source is chosen in order: the per-call `sourceAccount` option, then the wallet public key, then `readSourceAccount`, then `DEFAULT_READ_SOURCE_ACCOUNT` (the Stellar null account). That placeholder is not sent to RPC — the client omits `publicKey` so the Stellar SDK builds from its local null account instead of `getAccount`. A wallet or configured source is still loaded with `getAccount`.

  Invalid `readSourceAccount` or `options.sourceAccount` values throw `CAATINGA_INVALID_CONFIG`. A single object is treated as call options only when every key is a known option (`debugRaw` / `sourceAccount` for reads, `debugXdr` / `debugRaw` for invokes); mixed objects are forwarded as contract arguments. `{ sourceAccount }` alone is options, so a method argument with that name needs the two-argument form. `CAATINGA_WALLET_TIMEOUT` and other Caatinga errors from `getPublicKey` surface on reads; `CAATINGA_WALLET_NOT_CONNECTED` and plain adapter rejections fall back to the next source.

### Patch Changes

- d1fc2bb: `walletStubPnpmWorkspaceYaml()` now starts with `packages: []`, so a standalone app that writes its output to `pnpm-workspace.yaml` no longer fails `pnpm install` on pnpm 9 ("packages field missing or empty"). The helper output now matches the official templates' `pnpm-workspace.yaml` (#279).
- Updated dependencies [21b518a]
- Updated dependencies [670f3aa]
- Updated dependencies [4615ed4]
- Updated dependencies [fb04f3e]
- Updated dependencies [94551d4]
  - @caatinga/core@3.12.0

## 3.11.0

### Minor Changes

- e31535a: New `CAATINGA_WALLET_NETWORK_MISMATCH`: wallet adapters may implement optional `getNetworkPassphrase()`, and `invoke()` fails fast before building/signing when the wallet is on another network than the app. The Freighter and Stellar Wallets Kit adapters implement it; wallets that cannot report their network are not blocked (#230).

### Patch Changes

- fae498d: Freighter adapter now handles freighter-api v4 `{ error }` responses: a missing address throws `CAATINGA_WALLET_NOT_CONNECTED` and a failed or rejected signature throws `CAATINGA_XDR_SIGN_FAILED`, both carrying Freighter's message (#231).
- cae6cac: Point package `homepage` to https://caatinga.xyz.
- Updated dependencies [17c6027]
- Updated dependencies [cae6cac]
- Updated dependencies [88ba40f]
- Updated dependencies [e31535a]
  - @caatinga/core@3.11.0

## 3.10.3

### Patch Changes

- Updated dependencies [292986b]
  - @caatinga/core@3.10.3

## 3.10.2

### Patch Changes

- Updated dependencies [d419145]
  - @caatinga/core@3.10.2

## 3.10.1

### Patch Changes

- Updated dependencies
- Updated dependencies [84a5940]
- Updated dependencies [fd55695]
  - @caatinga/core@3.10.1

## 3.10.0

### Patch Changes

- @caatinga/core@3.10.0

## 3.9.2

### Patch Changes

- Updated dependencies [4b382a9]
- Updated dependencies [6fc3b94]
- Updated dependencies [ae9a936]
- Updated dependencies [5c2157c]
- Updated dependencies [34f2e4e]
- Updated dependencies [9a942d0]
- Updated dependencies [85dd6ae]
- Updated dependencies [f4395b1]
  - @caatinga/core@3.9.2

## 3.9.1

### Patch Changes

- Error hints now reference the `ctg` binary name (`caatinga` remains a legacy alias).

### Patch Changes

- @caatinga/core@3.9.1

## 3.9.0

### Patch Changes

- @caatinga/core@3.9.0

## 3.8.0

### Patch Changes

- v1.0 contract milestone — no client API changes; see `docs/public-api.md`.
- Updated dependencies
  - @caatinga/core@3.8.0

## 3.7.0

### Patch Changes

- Updated dependencies [60954dd]
- Updated dependencies
  - @caatinga/core@3.7.0

## 3.6.1

### Patch Changes

- bump Stellar CLI last-tested to 27.0.0
- Updated dependencies
  - @caatinga/core@3.6.1

## 3.6.0

### Patch Changes

- Updated dependencies [cfac892]
  - @caatinga/core@3.6.0

## 3.5.1

### Patch Changes

- Updated dependencies
  - @caatinga/core@3.5.1

## 3.5.0

### Patch Changes

- Updated dependencies [6a3b25b]
  - @caatinga/core@3.5.0

## 3.4.2

### Patch Changes

- Fix `caatinga setup` DX from Ubuntu smoke-test findings: include `libssl-dev` in Stellar CLI build dependency hints, skip identity creation when Stellar CLI install fails, log compile-time expectations before `cargo install`, and expand post-setup next steps.
- Updated dependencies
  - @caatinga/core@3.4.2

## 3.4.1

### Patch Changes

- @caatinga/core@3.4.1

## 3.4.0

### Patch Changes

- @caatinga/core@3.4.0

## 3.3.1

### Patch Changes

- Updated dependencies [b7372f9]
  - @caatinga/core@3.3.1

## 3.3.0

### Minor Changes

- feat: production readiness, artifact history, and compatibility hardening

  **Positioning & docs**

  - Reposition README and architecture around git-driven artifacts and multi-contract deploy (ZK moved to Advanced section).
  - Add signing strategy, production readiness checklist, contract upgrade tutorial, internal counter-web case study, and outreach template.

  **CLI**

  - Add `caatinga migrate artifacts` (schema v1 → v2).
  - Add `caatinga rollback <contract> --to <contractId>` (logical artifact restore; on-chain state unchanged).
  - Add `caatinga estimate deploy` and `deploy --dry-run` (advisory fee estimate via Stellar CLI build-only + simulate).
  - Add `caatinga inspect <contract>` (artifact vs on-chain reachability vs local WASM hash).
  - Add `deploy --upgrade` (semantic alias for `--force` with upgrade history reason).
  - Enrich `caatinga doctor` with `@stellar/stellar-sdk` compatibility, signing guidance, and production checklist link.

  **Core**

  - Artifact schema **v2** with deploy history on `--force` / `--upgrade`; new projects initialize at v2.
  - Stellar CLI live capability probes (`contract-build`, `contract-deploy`, `contract-invoke-sign`) in version gate.
  - `@stellar/stellar-sdk` version contract (`evaluateStellarSdkCompatibility`, check before `generate`).
  - New public error codes: `CAATINGA_UNSUPPORTED_SDK_VERSION`, `CAATINGA_STELLAR_SDK_VERSION_PARSE_FAILED`, `CAATINGA_ROLLBACK_TARGET_NOT_FOUND`, `CAATINGA_ESTIMATE_FAILED`.

  **CI**

  - Add `stellar-cli-matrix` job (fixtures + live probes for Stellar CLI 23.0.0, 24.0.0, 25.2.0).

  **Notes**

  - v1 `caatinga.artifacts.json` files remain readable; run `caatinga migrate artifacts` to bump the file version without redeploying.
  - Cost estimates are advisory only; mainnet signing, KMS, and multisig remain out of alpha scope (see `docs/signing-strategy.md`).

### Patch Changes

- Updated dependencies
  - @caatinga/core@3.3.0

## 3.2.0

### Minor Changes

- Document single-invoker browser wallet scope until v1.0 (`CAATINGA_MULTI_AUTH_REQUIRED` remains detection-only).

### Patch Changes

- Updated dependencies
  - @caatinga/core@3.2.0

## 3.1.2

### Patch Changes

- Pin `ws@^8.21.0` and top-level Trezor/HOT stubs in official templates to clear ~14 high npm audit findings from the Reown/viem chain. Add ZK CLI install progress (circom download bar, phase messages), fix circom cache path reuse, and document the template override maintainer contract.
- Updated dependencies
  - @caatinga/core@3.1.2

## 3.1.1

### Patch Changes

- 54a0e4f: Patch generated Soroban bindings for Vite: normalize binding `package.json` to `./src/index.ts` and add a root `index.ts` re-export after `caatinga generate`. Harden `zk-starter` with `caatinga:zk:setup`, clearer ZK artifact docs, and CI vite build checks.
- Updated dependencies [54a0e4f]
  - @caatinga/core@3.1.1

## 3.0.2

### Patch Changes

- fix(core): correção
- Updated dependencies
  - @caatinga/core@3.0.2

## 3.0.1

### Patch Changes

- bac021e: feat: add local pre-publish validation orchestrator

  Adds `scripts/pre-publish.sh` and `pnpm pre:publish` / `pre:publish:keep-going` scripts at the repo root. Runs the existing local checks (version-alignment, ci-stellar-pin, fixture-references, wasm-target-paths, typecheck, lint, format, docs, build, test) followed by `pnpm publish -r --dry-run --tag <tag>`, with per-stage status, a summary table, fail-fast by default, and `--keep-going` / `--skip` / `--tag` flags. No network, no working-tree mutations — intended as a manual pre-flight before `pnpm publish -r`.

- Updated dependencies [bac021e]
  - @caatinga/core@3.0.1

## 2.4.5

### Patch Changes

- Address Caatinga usability feedback from ZK and CLI testing:

  - Standardize `caatinga zk invoke` on `--source` (aligned with deploy/invoke)
  - Build all configured contracts when `caatinga build` is run without a contract name
  - Generate real BLS12-381 coordinates in `vk.rs` with `caatinga zk build --embed-vk` (no `todo!()` stub)
  - Map on-chain ZK verification failures to `CAATINGA_ZK_VERIFICATION_FAILED` instead of `CAATINGA_UNEXPECTED_ERROR`

- Updated dependencies
  - @caatinga/core@2.4.5

## 2.4.4

### Patch Changes

- Align official templates with the current `@caatinga/core` release, fix `ci-snapshot-pack` core version capture, and narrow consumer isolation deprecated-dependency checks to wallet SDK packages only.
- Updated dependencies
  - @caatinga/core@2.4.4

## 2.4.3

### Patch Changes

- Updated dependencies
  - @caatinga/core@2.4.3

## 2.4.2

### Patch Changes

- Sync all documentation with current codebase: add missing `read` command, ZK library API, config schema, subpath exports, CLI flags, error codes, and fix version references to 2.4.1.
- Updated dependencies
  - @caatinga/core@2.4.2

## 2.4.1

### Patch Changes

- Updated dependencies
  - @caatinga/core@2.4.1

## 2.4.0

### Minor Changes

- DX release for custom and minimal Soroban projects:

  - Add `caatinga init --minimal` / `--empty` (CLI + Soroban contract stub, no frontend template).
  - Add `caatinga read` for read-only contract simulation without signing.
  - Improve `caatinga doctor` with a dependencies check (`CAATINGA_DEPENDENCIES_NOT_INSTALLED`) before config parsing.
  - Harden subprocess PATH resolution so an older `stellar` in `~/.cargo/bin` does not shadow a newer CLI on PATH.
  - Default `--source-account` for `caatinga read` via `CAATINGA_SOURCE` or `alice`.
  - Export `@caatinga/client/vite` wallet stub helpers; update templates to use them.
  - Add read-call hints in CLI and client when `invoke()` targets a read-only method.
  - Add `assertSorobanSymbol` on `@caatinga/core/browser` and docs for Soroban types, project scaffolds, and client layout.

### Patch Changes

- Updated dependencies
  - @caatinga/core@2.4.0

## 2.3.1

### Patch Changes

- Add hybrid zk-starter browser verification, `@caatinga/zk/browser`, and unwrap Stellar `Result` values in client read/simulate flows.
- Updated dependencies
  - @caatinga/core@2.3.1

## 2.3.0

### Minor Changes

- Add ZK workflow support: publish `@caatinga/zk`, CLI commands (`zk-init`, `zk-build`, `zk-prove`, `zk-invoke`), and the `zk-starter` template for Circom Groth16 verifiers on Soroban.

### Patch Changes

- Unwrap Stellar SDK `Result<T>` values in `read()` / `simulate()` and call `simulate()` on bindings that do not expose `prepare()`.
- Updated dependencies
  - @caatinga/core@2.3.0

## 2.2.1

### Patch Changes

- Restore install-time dependency overrides in the `react-vite-counter` template so `npm install` and `pnpm install` no longer pull deprecated WalletConnect 2.11, Trezor Connect, HOT Wallet, Safe, and `uuid@8` transitives. Keep Vite aliases as a bundler safety net and add consumer CI checks for deprecated install warnings.
- Updated dependencies
  - @caatinga/core@2.2.1

## 2.2.0

### Minor Changes

- 9cc6a93: DX refactor: deploy auto-generates bindings, `caatinga status`, wallet sessions + React hooks.

  **Behavior change — `caatinga deploy` now generates TypeScript bindings automatically** for the
  contracts it deploys. Pass `--no-generate` to keep the old deploy-only behavior (recommended for
  CI jobs that deploy without binding prerequisites). A generation failure never fails the deploy:
  the CLI prints a warning and the recovery command (`npx caatinga generate --network <network>`).

  CLI:

  - New `caatinga status [--network <name>] [--json]` command: per-network table of deployed
    contracts, contract IDs, WASM hashes, dependencies, and binding freshness.
  - `caatinga doctor --network <name>` prints an advisory `Bindings (<network>)` section with
    per-contract freshness (never blocks).
  - `caatinga generate` (all-contracts mode) prints binding freshness before regenerating.

  Core:

  - Binding freshness tracking via a `.caatinga-bindings.json` sidecar marker written next to each
    generated binding package (records `contractId`, `wasmHash`, network, `generatedAt`). New
    exports: `evaluateBindingFreshness`, `evaluateBindingsFreshness`, `readBindingMarker`,
    `writeBindingMarker`, `collectProjectStatus`.
  - `generateBindingsGraph` accepts `contractNames` to regenerate a specific subset.

  Client:

  - `createWalletSession(adapter, options?)`: framework-agnostic wallet connection state
    (`disconnected`/`connecting`/`connected`), subscriptions, optional `localStorage` persistence,
    and silent `restore()` for page-load reconnects.
  - New `@caatinga/client/react` subpath with `WalletProvider`, `useWallet`, and
    `useWalletSession` (optional `react >= 18` peer dependency).
  - Stellar Wallets Kit adapter exposes `getWalletId()` so sessions can persist and re-select the
    chosen wallet.
  - The `react-vite-counter` template and `examples/counter-web` now use the provider/hook instead
    of a hand-rolled wallet context.
  - Stellar Wallets Kit adapter falls back to `fetchAddress()` when `getAddress()` has no cached
    address (custom wallet modal flow).
  - `react-vite-counter` template: `ContractNotDeployed` gate before wallet connect, custom
    `WalletModal`, Vite alias stubs for cross-package-manager installs, and corrected
    `caatinga:deploy` / `caatinga:generate` npm scripts.

### Patch Changes

- Updated dependencies [9cc6a93]
  - @caatinga/core@2.2.0

## 2.2.0

### Minor Changes

- Upgrade the optional Stellar Wallets Kit peer dependency to `^2.3.0` (Reown AppKit, WalletConnect 2.23).
- Adapt `createStellarWalletsKitAdapter` to SWK 2.x static API while keeping the Caatinga-facing surface (`openModal`, `WalletNetwork`, etc.) stable.
- Remove deprecated transitive installs (`@walletconnect/modal`, `@motionone/vue`, `lodash.isequal`, old `@walletconnect/sign-client`, `@safe-global/safe-gateway-typescript-sdk` via template npm/pnpm overrides).
- Block unused SWK direct deps (`@trezor/connect-web`, `@hot-wallet/sdk`) in the counter template so `npm audit` no longer reports critical `protobufjs` advisories from Trezor.

## 2.1.0

### Minor Changes

- Fail loudly when an app still uses scaffolded placeholder bindings, and surface the underlying cause on signing failures.

  - Add `CAATINGA_PLACEHOLDER_BINDING` error code. The binding adapter now throws it from `createClient` (before any wallet/RPC call) when bindings have not been generated, instead of letting a fake-XDR transaction reach the wallet and surface as a misleading `CAATINGA_XDR_SIGN_FAILED`.
  - The scaffolded placeholder stub (`react-vite-counter`) now throws `CAATINGA_PLACEHOLDER_BINDING` with a "run `caatinga generate`" hint instead of returning fake XDR.
  - Add `formatCaatingaError` (exported from `@caatinga/core` and `@caatinga/core/browser`), which renders `[code] message`, the hint, and `Details: <cause>` so the real wallet/RPC error is no longer hidden. The counter template and example now use it.
  - `caatinga deploy` output now prints a `Next: caatinga generate … / npm run dev` breadcrumb so the post-deploy step is no longer a dead end.

### Patch Changes

- Updated dependencies
  - @caatinga/core@2.1.0

## 2.0.2

### Patch Changes

- @caatinga/core@2.0.2

## 2.0.1

### Patch Changes

- Migrate the wallet flow to the npm-published @creit.tech/stellar-wallets-kit: connect-first UX with shared wallet context, installed-wallet selection modal, HOT Wallet/NEAR chain removed from the browser bundle, and a loading-modal overlay replacing the "Not loaded" flash.
  - @caatinga/core@2.0.1

## 2.0.0

### Major Changes

- feat(core)!: replace hard Stellar CLI upper bound with feature-aware compatibility

  The hard floor (`23.0.0`) is preserved because 22.x cannot sign
  `stellar contract invoke` (xdr value invalid). The tested maximum is now
  **advisory**; versions above the last-tested `25.2.0` are accepted with a
  non-fatal stderr advisory and a `caatinga doctor` warning. No override flag
  is required.

  ### Breaking changes (2.0.0)

  Removed public surface:

  - `STELLAR_CLI_TESTED_MAX_VERSION` export from `@caatinga/core`. Use the
    advisory `STELLAR_CLI_LAST_TESTED_VERSION` constant instead.
  - `assertSupportedStellarCliVersion` export. Use
    `evaluateStellarCliCompatibility` for the new feature-aware check.
  - `CAATINGA_UNTESTED_CLI_VERSION` error code. The hard floor error
    `CAATINGA_UNSUPPORTED_CLI_VERSION` is the only remaining hard failure.
  - `--allow-untested-stellar-cli` flag from `build`, `deploy`, `generate`,
    `invoke`, and `doctor` commands. The override is no longer required.
  - `allowUntestedStellarCli` field on `RunCommandOptions`,
    `BuildContractOptions`, `DeployContractOptions`,
    `DeployContractGraphOptions`, `VerifyDependencyContractOptions`,
    `VerifyDependencyContractsOptions`, `InvokeContractOptions`,
    `GenerateBindingsOptions`, and `RunAllDiagnosticsOptions`.

  ### Added
  - `evaluateStellarCliCompatibility({ version, features?, lastTestedVersion? })`
    returning a `CompatibilityReport` with `version`, `status` (`"supported" |
"untested" | "unsupported"`), `minVersion`, `lastTestedVersion`, and
    `warnings[]`. Stub `features` arg is wired through the API and tests but
    does not perform live probes yet.
  - `checkStellarCliVersion(options?)` exported from `@caatinga/core` for
    advanced integrations that want to drive the gate themselves.
  - `Diagnostic.warnings` on the doctor diagnostic type; the Stellar CLI
    diagnostic now reports advisory warnings (e.g.
    `STELLAR_CLI_UNTESTED_VERSION`, `STELLAR_CLI_MISSING_FEATURE`).

  ### Documentation
  - [Stellar CLI version contract](../docs/stellar-cli-version-contract.md)
    rewritten around the hard floor + advisory last-tested model.
  - [CLI reference](../docs/cli.md), [From Zero to Testnet](../docs/tutorials/from-zero-to-testnet.md),
    [Errors](../docs/errors.md), and the package READMEs updated to drop
    references to `--allow-untested-stellar-cli` and `CAATINGA_UNTESTED_CLI_VERSION`.

  ### Migration

  If you previously relied on `--allow-untested-stellar-cli` to bypass a
  newer-than-25.2.0 Stellar CLI, simply remove the flag — the new model
  accepts those versions by default with a non-fatal warning. If you depended
  on `CAATINGA_UNTESTED_CLI_VERSION` for CI gating, switch to
  `CAATINGA_UNSUPPORTED_CLI_VERSION` (the only remaining hard failure on the
  version axis).

- Updated dependencies [6aa89e1]
- Updated dependencies
  - @caatinga/core@2.0.0

## 0.2.4

### Patch Changes

- Add a `prepack` script to `@caatinga/cli` so every `pnpm pack` / `pnpm publish` tarball is built through the step that copies templates into the package. `caatinga init` now succeeds from a `file:`-tarball install of `@caatinga/cli` in a fresh project without `CAATINGA_TEMPLATES_DIR`, and the `TEMPLATE_NOT_FOUND` error message points at the new prerequisite. A `CAATINGA_DEBUG_TEMPLATE_RESOLUTION=1` env var prints the candidates tried when resolution still fails. CI gates in `ci-snapshot-pack` and `consumer-isolation` now require every `packages/templates/*` directory to appear in the CLI tarball, not only `react-vite-counter`.
- Updated dependencies
  - @caatinga/core@0.2.4

## 0.2.3

### Patch Changes

- Add first-class read-only contract calls with `contract(name).simulate()` and `contract(name).read()`, plus the `CAATINGA_READ_RESULT_MISSING` error code for simulated calls without a usable result.
- Add the optional `@caatinga/client/stellar-wallets-kit` adapter subpath and update counter examples/templates to read on-chain counter state instead of relying on local state.
- Updated dependencies
  - @caatinga/core@0.2.3

## 0.2.2

### Patch Changes

- Fix Soroban WASM artifact resolution for `wasm32v1-none` builds. Official templates now ship the current target path, legacy `wasm32-unknown-unknown` config paths resolve automatically after build and deploy, and CI blocks reintroducing the deprecated target in bundled templates.
- Updated dependencies
  - @caatinga/core@0.2.2

Public API contract and `CAATINGA_*` error code stability are documented in
[`docs/internal/release/v1.0.0.md`](../../docs/internal/release/v1.0.0.md) and [`docs/errors.md`](../../docs/errors.md).
Consult those documents when upgrading across minor versions during the `0.x` phase.

# @caatinga/client

## 0.2.1

### Patch Changes

- Updated dependencies [f0f3ed7]
  - @caatinga/core@0.2.1

## 0.2.0

### Minor Changes

- Initial release of Caatinga — developer toolkit for building dApps on Stellar/Soroban.

### Patch Changes

- Updated dependencies
  - @caatinga/core@0.2.0

## 0.1.4

### Patch Changes

- @caatinga/core@0.1.4

## 0.1.3

### Patch Changes

- fix release validation so packed CLI tarballs must include bundled templates and consumer init is exercised without CAATINGA_TEMPLATES_DIR
- Updated dependencies
  - @caatinga/core@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies
  - @caatinga/core@0.1.2

## 0.1.1

### Patch Changes

- f93527c: Initial pre-v1 release (next tag). Validates metadata, consumer isolation, and core workflow.
- cf14f20: Publish consumer-facing package documentation and release-process alignment for the first public release track.
- Updated dependencies [f93527c]
- Updated dependencies [cf14f20]
  - @caatinga/core@0.1.1
