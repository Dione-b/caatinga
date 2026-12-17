## Breaking changes policy

## 3.17.0

### Minor Changes

- 19c8372: Add `listLineageContractIds(artifact)`, which returns the distinct contract IDs a contract has used (current first, then `history[]` newest to oldest), and document that an in-place upgrade repeats the current `contractId` in `history[]`.

### Patch Changes

- b62d393: When a Stellar CLI or other subprocess call fails, the error message now names the real cause: `Command failed: <command>` is followed by a `Cause:` line taken from the captured output (the last error line that is not just a summary such as `could not compile`, or the last meaningful line, with ANSI colors and stack frames stripped). The hint still carries the full output, so retry and recovery checks see the same text, and the cause survives callers that replace the hint with next steps (for example `ctg invoke` and `ctg upgrade`). `printError` shows the cause on its own line and indents every line of a multi-line hint. Error codes are unchanged.
- 5f135d4: The command printed in `Command failed: ...` and `Command timed out: ...` is now shell-quoted, so it can be pasted into a terminal and re-run as the docs suggest. Before, arguments with spaces or shell metacharacters were printed bare: the testnet passphrase `Test SDF Network ; September 2015` split into several arguments and the `;` ended the command. Display only; the subprocess still receives the same argument array, and error codes are unchanged.
- 085a9e0: Warn before deploy when the WASM was built with different `buildFeatures` than the config now sets. `ctg build` records the flags in a `<wasm>.caatinga-build.json` sidecar next to the WASM.
- c99ec16: `ctg doctor` now reads the `soroban-sdk` version a contract inherits from its Cargo workspace (`soroban-sdk = { workspace = true }` or `soroban-sdk.workspace = true`), from the nearest `[workspace.dependencies]`, instead of reporting it as not found. It also reads a `[dependencies.soroban-sdk]` table.
- f15c57d: Document every contract error variant in the `react-vite-counter` and `zk-starter` templates and the ZK verifier scaffold, so generated bindings report a readable message for each error.
- 13c3d6b: Guide existing projects through in-place recovery of a missing artifacts manifest. Preserve repair and upgrade guidance for existing manifests and report configuration errors before suggesting how to create a new manifest.
- c325db6: Report which fields make an artifacts manifest invalid and link to the recovery runbook when a stored contract ID or WASM hash is malformed.
- dc58933: `ctg rollback` now keeps the contract it rolls back from in the artifact history, with `reason: "rollback"`. Before, `restoreArtifactFromHistory` built that entry by hand but `updateArtifact` discarded it, so the address that was live disappeared from `caatinga.artifacts.json`. When the history lists the target ID more than once, for example after an in-place upgrade, rollback now restores its last WASM hash instead of the first.
- b4d81fd: `ctg build` no longer reports an ordinary compile error as `CAATINGA_RUST_TARGET_NOT_FOUND`. The missing-target check looked for the target name and for wording such as "not found" anywhere in the build output; Stellar CLI echoes the cargo command (`--target=wasm32v1-none`) on every build, so a typo that makes rustc say `not found in this scope` was turned into "Required Rust wasm target is missing" with a `rustup target add` hint, hiding the compiler error. The name and the wording must now be on the same line. Compile errors are reported as `CAATINGA_BUILD_FAILED` with the compiler output in the hint, as documented.
- d7fb29b: Resolve placeholders inside smoke expectation matchers, including checks inherited from `postDeployRead`.
- 5e8b71e: `upgradeContractInPlace` now returns the artifacts file path in `artifactPath` when an `ifChanged` upgrade is skipped, matching the non-skipped path, instead of the working directory.
- 7a846dc: The ZK verifier scaffold (`ctg zk init` and the `zk-starter` template) rejects non-canonical public signals with `NonCanonicalSignal` (code 2). The verifier accepts raw `Vec<U256>` signals in Rust and checks them against the BLS12-381 scalar field order before converting to `Fr`. The on-chain arguments are still `vec<u256>`, so the same bindings and `ctg zk invoke` workflow apply.

  For an existing verifier, apply the full update to `contracts/verifier/src/lib.rs`. Update both entrypoints and the shared `verify_with_vk` helper to receive `Vec<U256>`. Include the field order and new error variant, and convert to `Fr` only after the range check. Preserve any generated `vk.rs`, then rebuild and upgrade the deployed contract in place or redeploy it if it has no upgrade entrypoint.

## 3.16.0

### Minor Changes

- 75a5731: `ctg wire --from` now rejects a value that matches no hook before the mainnet confirmation prompt, instead of asking you to confirm and then failing. Core exports `assertPostDeployFrom(config, from)` for the same early check. When an invoke succeeds and its verification fails, `ctg wire` and `ctg deploy` print the full resume command for the next hook, and no longer suggest a `--from` past the last hook.

### Patch Changes

- f0627f6: Post-deploy hooks no longer retry an invoke automatically once Stellar CLI has signed its transaction (for example a timeout after submission), since it may already be applied; `TxBadSeq` rejections are still retried. `getFailedPostDeployHook()` reports the signed hash as `unconfirmedTransactionHash` and follows `cause` links through wrapping errors, and `ctg wire` / `ctg deploy` tell you to check that transaction before running the hook again. The transaction hash reader falls back to the explorer link when the signing line is missing, so `ctg invoke` keeps printing the hash if Stellar CLI rewords that line.

## 3.15.0

### Minor Changes

- 64a34be: `ctg wire --from <contract.method|position>` resumes post-deploy wiring at a given hook instead of starting again from the first one. A later failure leaves earlier confirmed writes on-chain. Restarting from the first hook can repeat a write or fail on a one-time call such as `initialize`. Read hooks only simulate. Recovery commands use the hook position. If an invoke succeeds and its verification fails, the CLI asks the operator to check the on-chain state before continuing. Core exports `getFailedPostDeployHook(error)` and `runPostDeployHooks` accepts `from`; a value that matches no hook fails with the new code `CAATINGA_WIRE_FROM_NOT_FOUND`.

### Patch Changes

- 98bf498: `ctg invoke` now prints the transaction hash (`Transaction: <hash>`) and the explorer link Stellar CLI reports (`Explorer: <url>`) after a submitted call, instead of dropping Stellar CLI's stderr. `invokeContract()` returns them as an optional `transaction: { hash, explorerUrl? }`; simulated calls return no `transaction`.

## 3.14.2

### Patch Changes

- edeb36e: Method args that are contract IDs (`C...`), muxed addresses (`M...`), integers or 64-char hex values are no longer treated as CLI identity aliases. Resolved `${contracts.<name>.contractId}` placeholders in `postDeploy`, `postDeployRead` and `smoke.reads`, and numeric or hash args in `ctg invoke` / `ctg read`, no longer fail with `CAATINGA_ADDRESS_ALIAS_UNRESOLVED`.

  Compatibility: if an existing script uses an identity alias such as `123` as a method argument (for example, `--owner 123`), Caatinga now forwards that value literally. The same applies to aliases shaped like a contract ID, a muxed account address, or a 64-character hexadecimal value. To keep passing the identity's address, replace the argument with its `G...` address or use an alias such as `owner123`. This change applies to method arguments, including those in hooks and smoke reads. Signer selection via `--source` is unchanged.

- 8b590c6: Binding markers, the frontend env file, and the frontend `package.json` are now written atomically (temp file + rename), so an interrupted write can no longer leave them truncated. The shared `atomicWriteFile` helper preserves the existing file mode and writes through symlinks (#84).

## 3.14.1

### Patch Changes

- 57b232d: `evaluateWasmDrift` now validates the network with `resolveNetwork` and throws `CAATINGA_NETWORK_NOT_FOUND` for unknown networks instead of silently reporting no drift (#87).

## 3.14.0

### Minor Changes

- d26666c: - **fix(core)**: Map `ZK_CHECKSUM_MISMATCH` to public code `CAATINGA_ZK_CHECKSUM_MISMATCH` and preserve error `hint` on fallback branches in `toCaatingaError` (closes #336).
  - **compat(core)**: Checksum failures now expose the public code `CAATINGA_ZK_CHECKSUM_MISMATCH` instead of the generic `CAATINGA_UNEXPECTED_ERROR`.
  - **fix(zk)**: Reject verification keys not on the BLS12-381 curve during `importCeremony` with `ZK_CEREMONY_INCOMPATIBLE` (closes #329).
  - **fix(zk)**: Distinguish subprocess command execution errors from tampered ceremonies during `verifyCeremony`, re-raising execution failures and preserving `cause` (closes #331).
  - **fix(zk)**: Report `artifacts-missing` drift status with actionable advisories in `collectZkStatus` when required build artifacts are missing (closes #326).

## 3.13.0

### Minor Changes

- d7eb132: Classify common Soroban simulation failures and add opt-in archived-state restoration to `invoke()`.

  New public error codes (additive): `CAATINGA_SIMULATION_ACCOUNT_NOT_FOUND`, `CAATINGA_SIMULATION_RESOURCE_LIMIT` and `CAATINGA_SIMULATION_ENTRY_ARCHIVED`. They are matched against strings Soroban RPC, stellar-core and stellar-sdk actually emit (for example `Error(Budget, ExceededLimit)`, `txNO_ACCOUNT`, `ENTRY_ARCHIVED`, stellar-sdk's ExpiredStateError) and a non-null `restorePreamble`, in `read()` / `simulate()` (including errors thrown by the binding's `result` getter) and in `invoke()` (including errors raised inside `signAndSend`).

  `invoke(method, args, { restore: true })` lets a compatible generated binding submit a RestoreFootprint transaction first, signed by the connected wallet after the wallet network check. Custom binding adapters receive the binding options as `methodOptions`.

  **Compatibility:** these failures previously surfaced as `CAATINGA_XDR_PREPARE_FAILED` (prepare/simulate), `CAATINGA_XDR_SUBMIT_FAILED` (invoke) or the raw SDK error (`read()` getter, method construction). Callers that branch on those codes for these cases now receive the new codes. Other errors keep their previous codes; errors thrown while the binding builds the method that are not simulation failures still propagate unchanged. `restore` is a new invoke option key, so a single-argument object whose only key is `restore` is now read as options. Rollback: revert this change; no persisted data or artifacts are affected.

- 6652eec: Imported ZK ceremonies are now pinned and verifiable, and ZK verification cost is measured on a live network.

  **Pinned ceremony artifacts.** `ctg zk import-ceremony` writes a version-2 `ceremony.json` recording the sha256 of the proving key, verification key, powers-of-tau, r1cs and wasm, plus provenance (`--source-url`, `--ceremony-name`, `--participants`, `--retrieved-at`). Mainnet `ctg deploy <verifier>` and `ctg zk invoke` re-hash the proving key, verification key and powers-of-tau and fail with the new `CAATINGA_ZK_CEREMONY_TAMPERED` if any changed since import. `--allow-dev-ceremony` does not waive this check, and an `mpc-multi-party` manifest without hashes is rejected too, so editing `ceremony.json` no longer lifts the mainnet block. **Compatibility:** an MPC manifest written by the earlier pre-release `import-ceremony` has no hashes and is rejected on mainnet until the ceremony is re-imported. Dev-ceremony manifests are unchanged.

  **New: `ctg zk verify-ceremony [circuit]`.** An offline, reproducible check: it re-hashes the pinned artifacts, runs `snarkjs zkey verify <r1cs> <ptau> <zkey>` when a powers-of-tau was imported, and checks that `verification_key.json` is the key exported from the zkey. On success it stamps `verifiedAt` in the manifest.

  **`ctg estimate verify` recalibrated against testnet.** The model was fitted to simulated `verify_proof` calls for 1 to 104 public signals: about 40.5M instructions plus 3.56M per public signal. The previous model under-estimated by up to 26%. The reference limits now match the network's `contract_compute_v0` settings on testnet and mainnet: 400M instructions and 40 MiB per transaction, up from 100M and 16 MiB. In practice, a circuit can expose about 100 public signals before verification exceeds the transaction limit.

  **Live-network ZK checks.** `scripts/zk-testnet-smoke.sh` now also checks that the live verifier rejects an invalid proof, altered public inputs, a mismatched verification key and swapped G2 limbs. It checks that a tampered imported zkey is refused both by `verify-ceremony` and on mainnet before any transaction, and it records verification cost per public-signal count with the new `scripts/zk-verify-benchmark.mjs`. The `zk-smoke` job now runs weekly. It also fixes the `workflow_dispatch` condition, which compared the boolean `zk` input to a string and therefore never ran.

  New error code (public API, additive): `CAATINGA_ZK_CEREMONY_TAMPERED`.

- 8631598: ZK deployment is now production-ready: audited ceremony artifacts can be imported, the embedded verification key path works end to end, and several guardrails report actionable errors instead of raw snarkjs stderr.

  **New: `ctg zk import-ceremony <circuit> --ceremony <path>`** (breaking the mainnet dead end). Point it at an external MPC ceremony's `circuit_final.zkey` + `verification_key.json`; Caatinga copies them in, records `type: "mpc-multi-party"` in `ceremony.json`, and lifts the mainnet dev-ceremony block for that circuit. The artifacts are validated against the compiled circuit by public-signal count, so a key from a different circuit fails with `CAATINGA_ZK_CEREMONY_INCOMPATIBLE` instead of an unexplained on-chain verification failure. `ctg zk build` now **reuses** imported artifacts rather than overwriting them with a fresh dev ceremony.

  **New: `ctg estimate verify <circuit>`** (advisory). Reports the CPU/memory budget for on-chain proof verification against the reference network limits and warns as the budget approaches them. With `--network`, the protocol pre-flight runs first.

  **New: ZK protocol pre-flight.** `ctg deploy <verifier>` and `ctg zk invoke` check the target network's protocol version via Soroban RPC `getNetwork` before building a transaction, failing with `CAATINGA_ZK_PROTOCOL_VERSION_UNSUPPORTED` when it is below 27 (the verifier is built with `soroban-sdk` 27, whose wasm declares protocol 27). `ctg doctor` reports each network's protocol version as an advisory.

  **Embedded VK works end to end.** `ctg zk build --embed-vk` generates `contracts/verifier/src/vk.rs` and the verifier scaffold gains a `verify_proof_embedded` entrypoint, so `ctg zk invoke <circuit> --embed-vk` now works. Because the key is compiled into the contract, enabling it needs new contract code on chain (`ctg upgrade verifier` for an upgradeable verifier, otherwise one `ctg deploy verifier --upgrade` with a new `contractId`); after `--embed-vk` on a dev ceremony, re-run `ctg zk prove`. `verify_proof` stays in the contract, so dynamic-VK callers keep working after the switch. The CLI rejects `--embed-vk` invokes while `vk.rs` is still the scaffold placeholder (`CAATINGA_ZK_EMBED_VK_UNSUPPORTED`).

  **`ctg zk build --network <name>`.** The mainnet dev-ceremony guard now checks the network the artifacts are meant for instead of only `defaultNetwork`, so a testnet default no longer hides a later mainnet deploy. Defaults to `defaultNetwork`; an unknown name fails with `CAATINGA_NETWORK_NOT_FOUND`.

  **`zk-starter` ships a `mainnet` network**, matching `react-vite-counter`, so `ctg deploy verifier --network mainnet` no longer fails with network-not-found in a fresh project.

  **Better input errors.** A malformed `circuits/input.json` (for example the multiplier scaffold's derived output `c`) is now reported as `CAATINGA_ZK_INPUT_CONTAINS_PUBLIC_SIGNALS`, naming the offending signal and how to fix it, instead of leaving the user to read raw snarkjs stderr.

  **ZK drift in `ctg status`.** Reports whether a circuit has been built, its ceremony type, and whether the circuit sources or `input.json` changed since the last prove/import. Additive to the existing output and `--json` payload; `--strict` still guards binding freshness only.

  **Checksum mismatches are actionable.** A `circom` binary failing its pinned SHA-256 now reports the pinned version, the download URL, and the GitHub release page, and points at the file holding the pin. It still never auto-retries.

  New error codes (public API, additive): `CAATINGA_ZK_PROTOCOL_VERSION_UNSUPPORTED`, `CAATINGA_ZK_INPUT_CONTAINS_PUBLIC_SIGNALS`, `CAATINGA_ZK_EMBED_VK_UNSUPPORTED`, `CAATINGA_ZK_CEREMONY_INCOMPATIBLE`. `ctg zk invoke --embed-vk` no longer reports `CAATINGA_INVALID_CONFIG`.

  Add `scripts/zk-testnet-smoke.sh` (opt-in, spends testnet XLM) and the `zk-smoke` CI job in `.github/workflows/testnet-smoke.yml`, triggered via `workflow_dispatch` with `zk: true`.

  Also fixes: the verification-key reader accepted only the legacy `vk_ic` spelling and now handles the `IC`/`nPublic` shape snarkjs actually exports; `snarkjs r1cs info` output was parsed with a non-existent `# of Public Signals` label, which made import validation always fail. A dry-run run-through of the full loop surfaced three more issues, all fixed: `ctg zk prove` now translates snarkjs stderr into `CAATINGA_ZK_INPUT_CONTAINS_PUBLIC_SIGNALS` instead of dumping raw stderr; `ctg zk build` no longer warns about a single-party dev ceremony when it reused imported MPC artifacts; and `ctg status` now reports `vk-changed` when the verification key swapped under a proof (for example after `ctg zk import-ceremony`), so a stale proof can't reach the verifier silently.

  CLI test isolation: `zk-guardrails`, `deploy`, and `estimate` tests no longer remove the shared `.artifacts/zk` tree while the suite runs in parallel, which surfaced as flaky `ENOTEMPTY` failures.

- 688db16: **The ZK verifier can be upgraded in place.** The verifier scaffold (`ctg zk init`, `zk-starter`) now has `__constructor(admin: Address)`, `admin()` and an admin-gated `upgrade(new_wasm_hash)`, and its config entry passes the deploying identity as admin with `deployArgs: { admin: "${source.address}" }`. Enabling embedded VK is now `ctg zk build --embed-vk` → `ctg build verifier` → `ctg upgrade verifier --source <admin>`, keeping the `contractId`; `verify_proof` and `verify_proof_embedded` are unchanged.

  `ctg zk init` in an existing project adds the admin deploy arg to a `verifier` entry that points at `./contracts/verifier` and has no `deployArgs`, and warns when it cannot (for example a nested or computed entry). The `zk-starter` template gains a `caatinga:upgrade` script. The admin lives in instance storage, so it shares the contract instance's TTL. `admin()` and `upgrade` return the contract error `AdminNotSet` (code 1) instead of panicking when no admin is stored.

  **Breaking for existing verifier configs:** the verifier now requires a constructor argument. A config whose `verifier` entry has no `deployArgs: { admin: "${source.address}" }` fails to deploy the new contract code; add that line (or re-run `ctg zk init`). Deploying also needs `--source` (already required for deploy). Verifiers scaffolded before this release have no `upgrade` entrypoint; they need one `ctg deploy verifier --upgrade` after adopting the new contract code, and `ctg upgrade` afterwards. Rollback: remove the `deployArgs` entry and the constructor/`upgrade` functions to return to the previous, non-upgradeable verifier.

### Patch Changes

- ba6c80f: `ctg doctor` no longer reports false env drift for `export KEY=value` lines in the frontend env file (#86).
- 2f4b2cd: Fixes found by running the ZK flow end to end on testnet in fresh projects.

  **`ctg upgrade` no longer fails on every new WASM.** `stellar contract upload` logs the transaction hash on stderr ("Signing transaction: <hash>") before printing the WASM hash on stdout. Caatinga read the first 64-hex token from the combined output, compared the transaction hash with the local WASM hash, and failed with `CAATINGA_UPLOAD_FAILED` even though the upload had succeeded. The WASM hash is now read from stdout (and `parseWasmHash` takes the last hash in mixed output).

  **The embedded-VK flow is documented as it actually works.** Because the key is compiled into the contract, enabling `--embed-vk` needs new contract code on chain: `ctg upgrade verifier` for verifiers with the admin-gated `upgrade` entrypoint, or one `ctg deploy verifier --upgrade` (new `contractId`) for verifiers scaffolded without it. On a dev ceremony `ctg zk build` generates new keys, so `ctg zk prove` must run again; `ctg zk build` now says so. Docs, tutorial and cheatsheet are updated.

  **Clear error for a stale on-chain verifier.** `ctg zk invoke --embed-vk` against a verifier deployed before `vk.rs` was generated now reports `CAATINGA_ZK_EMBED_VK_UNSUPPORTED` with a hint naming the missing step instead of a raw `UnreachableCodeReached` VM trap.

  **`ctg status` no longer calls an imported ceremony "audited".** It shows `MPC (imported, verified <date>)` after `ctg zk verify-ceremony`, or `not verified` otherwise; the `--json` payload gains an additive `ceremonyVerifiedAt`.

- d519194: **Internal restructuring of the ZK flow; no command changes behaviour.** Artifact file names and paths, file hashing, verification-key and `r1cs info` parsing, and the embedded-VK helpers each live in one module now instead of being repeated across build, prove, invoke, ceremony import/verify and status. `@caatinga/zk` additionally exports `zkArtifactPaths`, `embeddedVkSourcePath`, `isPlaceholderEmbeddedVk` and `CIRCUIT_INPUT_FILE`; every existing export is unchanged.

  **`ctg zk prove` and `ctg zk invoke` name the real problem when the config has no circuits.** They used to report `Circuit "undefined" not found`; all `ctg zk` commands now share one message, `No ZK circuits configured in caatinga.config.ts`, and `ctg zk invoke <name>` with an unknown name reports that the circuit was not found rather than that its verifier contract is missing.

- ca06250: Fix `ctg zk init` when adding ZK to an existing project: the default mode now copies `contracts/verifier` (previously only `circuits/` was copied), and the config merge adds the missing comma after a last contract entry without one (as written by `ctg init --minimal`) instead of producing invalid TypeScript.

  `ctg zk init` in an existing project also no longer reports every config load failure as `No caatinga.config.ts found`: errors such as `CAATINGA_DEPENDENCIES_NOT_INSTALLED` (run `npm install` first) or `CAATINGA_INVALID_CONFIG` are now shown as is.

  `ctg zk init` now also works in a project with no contracts yet (`contracts: {}`): the verifier is merged into the config first, which makes it valid. To support this, `loadConfig` no longer caches the config module, so a config rewritten in the same process is read again.

- ef7072f: The ZK protocol pre-flight (`getNetwork`, used by `ctg deploy <verifier>`, `ctg zk invoke` and `ctg doctor`) now waits up to 20s per attempt instead of 10s and retries once when the request times out, so a slow public testnet RPC no longer shows up as "protocol unknown". RPC error payloads, non-2xx responses and refused connections are not retried, and the check stays advisory when the protocol cannot be determined. `PROTOCOL_VERSION_MAX_ATTEMPTS` is exported alongside `PROTOCOL_VERSION_TIMEOUT_MS`.
- 6644b9d: **`npm audit` is clean again after `ctg init`.** A new high-severity advisory covers every `zod` release below 4.6.6 ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)) and has no fix on the 3.x line. `@caatinga/core` now depends on `zod@^4.6.6`, and the browser templates (`react-vite-counter`, `zk-starter`) ship a `zod: "^4.6.6"` install override for the copies pulled in through Stellar Wallets Kit (Reown AppKit, Coinbase CDP, `abitype`). `walletStubOverrides()` and `walletStubPnpmWorkspaceYaml()` return the same pin.

  Existing projects: add `"zod": "^4.6.6"` to `overrides` in `package.json` (and to `overrides` in `pnpm-workspace.yaml` when using pnpm), then reinstall.

  Config and artifact validation behave the same; the wording of some schema-validation hints follows zod 4 (for example a missing field is reported as `Invalid input: expected string, received undefined` instead of `Required`).

## 3.12.0

### Patch Changes

- 21b518a: Preserve intentional non-semver `buffer` dependency protocols and update out-of-range versions in their existing dependency section. Contract inspection now falls back to the configured WASM path when the deployed artifact path is missing, and `inspectContract().localWasm.path` now reports the absolute resolved path that was hashed instead of the configured `wasm` value. Inspection diagnostics no longer include deploy-only `--verify-deps` guidance. Also remove unreachable frontend network-key validation branches.
- 670f3aa: Deploy recovery no longer masks `DEPLOY_FAILED` with `NETWORK_NOT_FOUND` on custom or unmapped networks. When there is no Horizon URL, or the salt and contract-id lookup fails after a Horizon hit, recovery returns null so the original deploy error and its retry path stay intact (#234).
- 4615ed4: `ctg inspect` now shows the Stellar CLI output in the on-chain `detail` when the contract probe fails. `verifyDependencyContract` keeps the `runCommand` error as the `cause` of `DEPENDENCY_CONTRACT_NOT_FOUND`, so the raw CLI diagnostics reach callers. `ctg generate` now says `Set "buffer" to ^6` instead of `Added "buffer"`, since an out-of-range `buffer` entry is updated in place.
- fb04f3e: Every `ctg` command now logs the resolved network and its origin up front (`Network: testnet (config)` when it came from `defaultNetwork`, `Network: mainnet (flag)` when passed via `--network`), so `--skip-deploy` runs and failed commands no longer hide which network they targeted (#244). An empty `--network ""` (for example `--network "$NET"` with `$NET` unset in CI) now fails with `CAATINGA_NETWORK_NOT_FOUND` instead of silently falling back to `defaultNetwork`. Template placeholder hints render the configured network, and the zk-starter placeholder bindings import was fixed so scaffolded projects type-check.
- 94551d4: New projects now start on the current artifacts schema (`version: 2`). The `react-vite-counter` and `zk-starter` templates shipped `"version": 1` in `caatinga.artifacts.json`, so `ctg init` / `ctg zk init` projects stayed on v1 until their first upgrade or redeploy, while `ctg init --minimal` already started on v2. Templates now ship v2, and scaffolding migrates any template that still ships v1 (for example a custom template via `CAATINGA_TEMPLATES_DIR`). Existing project files are not touched (#280).

## 3.11.0

### Minor Changes

- 88ba40f: `frontend.env` accepts a `network` source key (writes the resolved network name). The `react-vite-counter` and `zk-starter` templates now read network name, RPC and passphrase from `VITE_CAATINGA_*` (written to `.env.local` by `ctg deploy` / `ctg sync-env`) for the client, the wallet network and the artifacts lookup, defaulting to testnet when unset (#229).
- e31535a: New `CAATINGA_WALLET_NETWORK_MISMATCH`: wallet adapters may implement optional `getNetworkPassphrase()`, and `invoke()` fails fast before building/signing when the wallet is on another network than the app. The Freighter and Stellar Wallets Kit adapters implement it; wallets that cannot report their network are not blocked (#230).

### Patch Changes

- 17c6027: `ctg estimate deploy` now simulates against the selected network and reads fees from the simulated envelope (`fee` minus `resource_fee` for inclusion), so estimates are produced and no longer double-count (#225).
- cae6cac: Point package `homepage` to https://caatinga.xyz.

## 3.10.3

### Patch Changes

- 292986b: Mainnet fixes from the readiness audit:

  - **Mainnet commands use the configured RPC** (#224). Configs matching the well-known mainnet network were passed to the Stellar CLI as `--network mainnet`, whose built-in entry has no RPC URL ("Bring Your Own"), so `read`, `invoke`, `deploy`, `upgrade` and friends failed on mainnet or silently used a locally added network. Mainnet now always gets explicit `--rpc-url` / `--network-passphrase` from `caatinga.config.ts`. Testnet keeps the `--network testnet` shorthand.
  - **No implicit `alice` on mainnet** (#226). `ctg read` and `ctg smoke` no longer fall back to the built-in `alice` identity on mainnet (by name or passphrase); pass `--source` or set `CAATINGA_SOURCE`, otherwise `CAATINGA_SOURCE_ACCOUNT_REQUIRED` is raised. `describeCliSource` / `resolveCliSource` accept an optional `{ network }`.
  - **ZK dev-ceremony block detects mainnet by passphrase** (#228). `ctg zk build`, `ctg zk invoke` and verifier `ctg deploy` now block single-party dev-ceremony artifacts on a mainnet network with a custom name (e.g. `pubnet`). `isProductionNetwork` and `assertDevCeremonyAllowed` accept an optional network config.

## 3.10.2

### Patch Changes

- d419145: `ctg doctor` now fails the Rust check for toolchains that `stellar contract build` refuses (1.81.x, 1.82.x, 1.83.x and 1.91.0) instead of reporting them as OK, and `RUST_MIN_VERSION` is raised to 1.91.1. Templates and scaffolds declare `rust-version = "1.91.1"`. Exposes `RUST_BLOCKED_VERSIONS` from `@caatinga/core/runtime/requirements`.

## 3.10.1

### Patch Changes

- `ctg doctor` now fails the Rust check when the installed toolchain is older than `RUST_MIN_VERSION` (1.91.0), suggesting `rustup update stable`. The wasm target constants moved to a dependency-free module so `@caatinga/core/runtime/requirements` no longer pulls in `node:crypto` / `node:fs`.
- 84a5940: Fail-closed mainnet guardrail for `requireConfirmation`.

  **B18:** `requireConfirmation: false` on mainnet silently disabled the
  interactive prompt and the `[MAINNET GUARDRAIL]` warning on
  `deploy` / `upgrade` / `invoke` / `wire` / `rollback`. A config copied
  from testnet could therefore bypass the mainnet guardrail.

  **Fix:**

  - `requiresMainnetConfirmation` now unconditionally returns `true` on
    mainnet (by name or by canonical passphrase), ignoring
    `networkConfig.requireConfirmation`.
  - Non-mainnet networks only require confirmation when
    `requireConfirmation: true` — otherwise the previous behavior is
    preserved.
  - `@caatinga/core` deliberately does **not** consult
    `CAATINGA_ASSUME_YES`. The opt-out remains a CLI-layer concern: the CLI
    honours `--yes` / `CAATINGA_ASSUME_YES` and continues to emit the
    `[MAINNET GUARDRAIL]` audit log before skipping the interactive prompt.
    Handling the env var in core would make the CLI's check unreachable
    dead code and would suppress the audit log during CI runs.

- fd55695: `ctg upgrade` now stores the contract's relative `sourcePath` in `caatinga.artifacts.json`, matching `ctg deploy`, instead of an absolute local path.

## 3.10.0

## 3.9.2

### Patch Changes

- 4b382a9: Show the config snippet `generate` needs, instead of naming the field in prose.

  `ctg generate` fails with `CAATINGA_INVALID_CONFIG` when no `frontend.bindingsOutput` is
  configured — which is every `--minimal` project. The hint named the field but not its shape,
  so users had to read the Zod schema in the installed bundle to learn it. Worse, `doctor` and
  `status` recommended running `generate` in exactly this state, which is guaranteed to fail.

  All three now print the exact snippet to paste, from one shared helper so they cannot drift,
  and the minimal scaffold's README documents how to enable bindings. `doctor`/`status` only
  recommend `generate` once it can actually run.

- 6fc3b94: Retry `deploy` when the RPC has not yet indexed the just-uploaded WASM.

  `stellar contract deploy` uploads and instantiates in one command, and the instantiation
  step can simulate against an RPC that has not indexed the new hash yet, failing with
  `Error(Storage, MissingValue)` / `"Wasm does not exist"` for a hash that is on chain. Deploy
  already had transient-failure retry with backoff, but this diagnostic matched none of its
  patterns, so a timing-dependent infrastructure hiccup surfaced as a hard
  `CAATINGA_DEPLOY_FAILED`. The match is narrow — a bare `MissingValue` or "simulation failed"
  stays non-retryable.

  The retry notice no longer calls this a "testnet" error, since it applies to any network.

- ae9a936: Fix `ctg init --minimal` producing a project where `cargo test` fails out of the box.

  The minimal contract scaffold shipped no `Cargo.lock`, so Cargo resolved dependencies at
  run time and could pick `ed25519-dalek` 3.x alongside 2.x — a combination
  `soroban-env-host` 22.1.3 accepts but does not compile against. The scaffold now ships a
  lockfile (as the `react-vite-counter` and `zk-starter` templates already did), pinning a
  graph that builds and tests cleanly.

- 5c2157c: Fix the `NETWORK_NOT_FOUND` boilerplate hints emitting an unusable config snippet.

  The hand-written snippets used `passphrase:` instead of `networkPassphrase:` (copying them
  produced `CAATINGA_INVALID_CONFIG`), gave mainnet a Horizon URL and the wrong network
  passphrase ("October 2015" rather than "September 2015"), appended a `:443` port
  inconsistent with the rest of the codebase, and suggested a `friendbotUrl` field the config
  schema does not accept.

  The snippets are now rendered from the typed network config, reusing `WELL_KNOWN_NETWORKS`,
  so the emitted keys and values cannot drift from `NetworkConfigSchema` again.

- 34f2e4e: Enforce the no-retry error list against `error.code` instead of hoping the code appears in
  the message text.

  `isTransientCommandFailure` only ever scanned text for `CAATINGA_*` markers, so callers that
  passed a thrown error's `message + hint` could never match the list — `CaatingaError` keeps
  its code on the `code` property. A new `isTransientCaatingaFailure(error, retryableCode)`
  reads the code directly, and the deploy, upgrade, and post-deploy-hook retry paths now share
  it instead of each re-implementing the check. The list itself is typed against
  `CaatingaErrorCode`, so a stale entry becomes a compile error.

- 9a942d0: **Security fix — action required if you have ever run `ctg identity export` or `ctg identity import`.**

  Earlier versions wrote a tarball of your Stellar config (including secret keys) to
  `os.tmpdir()` and never deleted it. Upgrading stops new archives being left behind, but it
  cannot remove the ones already there. Check every machine and CI image where those commands
  ran:

  ```bash
  ls -la /tmp/caatinga-stellar-*.tar.gz
  ```

  Delete anything it lists — those files contain key material and were created world-readable
  under a typical umask. Rotate the affected keys if the machine is shared or the files may
  have been collected by CI artifact upload or backups.

  Fix one secret-handling flaw and three data-integrity bugs:

  - `ctg identity export`/`import` no longer leave a tarball of `~/.config/stellar` behind in `os.tmpdir()`. The archive used a predictable `Date.now()` name and default permissions and was never deleted, so exported key material stayed readable by other users of the machine or CI runner. It is now written inside a `0700` `mkdtemp` directory under a random name and removed in a `finally` block, so it never outlives the command even when it fails.
  - `ctg sync-env` (and the env sync that runs after `ctg deploy`) no longer wipes the target env file. It rebuilt the file from the keys mapped in `frontend.env`, silently destroying any other variable living there — API keys, third-party secrets, feature flags. Only the managed keys are rewritten now; unrelated assignments, comments and blank lines are left untouched, and new keys are appended.
  - Concurrent `ctg deploy`/`ctg upgrade` runs no longer drop each other's `contractId`. Both read `caatinga.artifacts.json` up front and wrote it back after the whole async deploy, so the second process overwrote the file from a stale snapshot. Artifact updates are now serialized with a lockfile and re-read inside the lock.
  - `parseContractId` no longer mistakes a lookalike token for the deployed contract ID. It took the first `C…` match in the combined stdout/stderr of `stellar contract deploy`, but diagnostics are emitted before the real result, so a warning line could supply the ID persisted to `caatinga.artifacts.json`. It now prefers the last explicitly labeled line, then the last standalone ID line, then the last bare match, and restricts the character class to the base32 alphabet strkeys actually use (`A-Z2-7`).

  `@caatinga/cli` also now depends on `@caatinga/zk` `^3.9.1`, matching the rest of the release group.

- 85dd6ae: Throw `CaatingaError` instead of raw `Error` from the template manifest helpers.

  `defaultCompatibleCoreRange` and `assertOfficialTemplateManifest` threw plain `Error`s, which
  the CLI normalized to `CAATINGA_UNEXPECTED_ERROR` — discarding the `INVALID_TEMPLATE_MANIFEST`
  and `TEMPLATE_INCOMPATIBLE` codes that describe what actually went wrong. All three now carry
  the right code plus an actionable hint, reusing `formatTemplateCompatibilityHint` for the
  compatibility case.

- f4395b1: Fix `pnpm install` failing in scaffolded projects on pnpm 9.

  Both official templates shipped a settings-only `pnpm-workspace.yaml` (carrying `allowBuilds`
  and `overrides` for pnpm 10+) with no `packages` field. pnpm 9 treats any directory holding
  that file as a workspace root and aborts with `ERROR packages field missing or empty` — so
  `pnpm install` and `pnpm exec` both failed in a freshly scaffolded project, and the weekly
  `testnet-deploy-regression` workflow had been red since 2026-07-27 for the same reason.

  Adding `packages: []` satisfies pnpm 9 and leaves pnpm 10/11 behaviour unchanged.

## 3.9.1

### Patch Changes

- CLI error hints now reference the `ctg` binary name (`caatinga` remains a legacy alias).
- Scaffolded project scripts and READMEs now invoke `ctg`.

## 3.9.0

## 3.8.0

### Minor Changes

- Add `docs/public-api.md` tier manifest and `export-manifest.test.ts` regression guard for `@caatinga/client` Tier 1 exports.
- Add compatibility suite: artifacts v1/v2 fixtures, `migrateArtifactsFile` disk tests, package exports snapshot (`pnpm test:compat`).
- Atomic `writeArtifacts` (temp file + rename) to prevent corrupted JSON on interrupted writes.
- Add `recovery-scenarios.test.ts` and `docs/recovery-scenarios.md`.
- Templates `compatibleCore` pinned to `^3.8.0`.

## 3.7.0

### Minor Changes

- Add in-place Soroban contract upgrades via `caatinga upgrade`.

  Orchestrates build, `stellar contract upload`, and admin-gated `upgrade(new_wasm_hash)` invokes while preserving the existing `contractId`. Records prior WASM hashes in artifact history (`upgradeStrategy: "in-place"`, `upgradeType: "in-place"`). Adds `uploadWasm`, `upgradeContractInPlace`, `parseWasmHash`, and error codes `CAATINGA_UPLOAD_FAILED` / `CAATINGA_WASM_HASH_NOT_FOUND`. Distinct from `deploy --upgrade`, which redeploys a new instance.

### Patch Changes

- 60954dd: Validate multi-contract dependency graphs while loading config.

  Caatinga now fails fast when `dependsOn` references are missing, dependency cycles exist, or `${contracts.<name>.contractId}` deploy arg placeholders are not declared in `dependsOn`.

## 3.6.1

### Patch Changes

- bump Stellar CLI last-tested to 27.0.0

## 3.6.0

### Minor Changes

- cfac892: Add Radox gap resolution features:

  - `buildFeatures` per contract for Cargo feature gates
  - `.wasmHash` suffix in `frontend.env` mappings for WASM hash sync
  - `source` override per `postDeploy` hook
  - `expect` assertion in `postDeploy` hooks with `POST_DEPLOY_VERIFY_FAILED` error
  - Validate per-hook `source` through `assertSafeSourceAccount`

## 3.5.1

### Patch Changes

- Retry transient post-deploy hook failures (TxBadSeq, timeouts, connection resets) with exponential backoff during `caatinga wire` and after `caatinga deploy`. Detects transient errors via `isTransientCommandFailure` and retries with configurable delays (2s/5s default).

## 3.5.0

### Minor Changes

- 6a3b25b: Add a declarative multi-contract workflow validated against stellar-album:

  - `${source.address}` placeholder for deploy/wire args, resolved via `stellar keys address <source>`.
  - `postDeploy` hooks in `caatinga.config.ts`, run by the new `caatinga wire` command and automatically after a full `caatinga deploy` (skip with `--no-wire`).
  - `frontend.envFile` + `frontend.env` mapping, written by the new `caatinga sync-env` command and automatically after a full deploy (skip with `--no-sync-env`).
  - `buildRoot` for Cargo workspaces: a single `stellar contract build` from the workspace root instead of per-crate builds.
  - New error code `CAATINGA_SOURCE_ADDRESS_UNRESOLVED`.

  See ADR 0006 and the stellar-album case study for the design rationale.

## 3.4.2

### Patch Changes

- Fix `caatinga setup` DX from Ubuntu smoke-test findings: include `libssl-dev` in Stellar CLI build dependency hints, skip identity creation when Stellar CLI install fails, log compile-time expectations before `cargo install`, and expand post-setup next steps.

## 3.4.1

### Patch Changes

- Version alignment for `@caatinga/cli` 3.4.1 security and DX release.

## 3.4.0

## 3.3.1

### Patch Changes

- b7372f9: Fix four CLI bugs across `zk init`, `read`, and `doctor`:

  - `caatinga zk init --force` no longer crashes with `ENOENT` when the project's `node_modules` contains a dangling symlink. The template-variable pass now skips excluded directories (`node_modules`, `target`, `.git`, `test_snapshots`) and uses `lstat`, so symlinks are never dereferenced.
  - `caatinga read` now discloses which Stellar source identity it resolved and where it came from (`CAATINGA_SOURCE` or the built-in `alice` default) when `-s/--source` is omitted, and the flag help documents the fallback. Explicit `--source` stays silent.
  - `caatinga doctor` reports `Project dependencies not installed` exactly once instead of twice before `npm install`.
  - `caatinga doctor` no longer falsely reports `network <name> not found` before `npm install`; the network check is skipped when the config cannot load due to missing dependencies.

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

## 3.2.0

### Minor Changes

- Add `CAATINGA_ZK_DEV_CEREMONY_BLOCKED` and map `ZK_DEV_CEREMONY_BLOCKED` from `@caatinga/zk`.
- Restrict `frontend.framework` schema to `vite-react` only (remove unused `next`/`astro` enum values).

## 3.1.2

### Patch Changes

- Pin `ws@^8.21.0` and top-level Trezor/HOT stubs in official templates to clear ~14 high npm audit findings from the Reown/viem chain. Add ZK CLI install progress (circom download bar, phase messages), fix circom cache path reuse, and document the template override maintainer contract.

## 3.1.1

### Patch Changes

- 54a0e4f: Patch generated Soroban bindings for Vite: normalize binding `package.json` to `./src/index.ts` and add a root `index.ts` re-export after `caatinga generate`. Harden `zk-starter` with `caatinga:zk:setup`, clearer ZK artifact docs, and CI vite build checks.

## 3.0.2

### Patch Changes

- fix(core): correção

## 3.0.1

### Patch Changes

- bac021e: feat: add local pre-publish validation orchestrator

  Adds `scripts/pre-publish.sh` and `pnpm pre:publish` / `pre:publish:keep-going` scripts at the repo root. Runs the existing local checks (version-alignment, ci-stellar-pin, fixture-references, wasm-target-paths, typecheck, lint, format, docs, build, test) followed by `pnpm publish -r --dry-run --tag <tag>`, with per-stage status, a summary table, fail-fast by default, and `--keep-going` / `--skip` / `--tag` flags. No network, no working-tree mutations — intended as a manual pre-flight before `pnpm publish -r`.

## 2.4.5

### Patch Changes

- Address Caatinga usability feedback from ZK and CLI testing:

  - Standardize `caatinga zk invoke` on `--source` (aligned with deploy/invoke)
  - Build all configured contracts when `caatinga build` is run without a contract name
  - Generate real BLS12-381 coordinates in `vk.rs` with `caatinga zk build --embed-vk` (no `todo!()` stub)
  - Map on-chain ZK verification failures to `CAATINGA_ZK_VERIFICATION_FAILED` instead of `CAATINGA_UNEXPECTED_ERROR`

## 2.4.4

### Patch Changes

- Align official templates with the current `@caatinga/core` release, fix `ci-snapshot-pack` core version capture, and narrow consumer isolation deprecated-dependency checks to wallet SDK packages only.

## 2.4.3

### Patch Changes

- Fix CLI `--version` to read the version from `package.json` instead of a hardcoded constant, preventing published versions from reporting the wrong version number.

  Fix `@caatinga/core` `CAATINGA_CORE_VERSION` to read from `package.json` as well, and update official templates to `^2.4.2` so they stay compatible with the current core version.

  Avoid mentioning the frontend in the post-build deploy warning when the project has no `frontend` configuration.

## 2.4.2

### Patch Changes

- Sync all documentation with current codebase: add missing `read` command, ZK library API, config schema, subpath exports, CLI flags, error codes, and fix version references to 2.4.1.

## 2.4.1

### Patch Changes

- Resolve WASM artifacts under `CARGO_TARGET_DIR` when the configured path is missing.
- Fix minimal and zk-minimal scaffold deploy/doctor npm scripts (`--network`, `--source`).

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

## 2.3.1

### Patch Changes

- Add hybrid zk-starter browser verification, `@caatinga/zk/browser`, and unwrap Stellar `Result` values in client read/simulate flows.

## 2.3.0

### Minor Changes

- Add ZK workflow support: publish `@caatinga/zk`, CLI commands (`zk-init`, `zk-build`, `zk-prove`, `zk-invoke`), and the `zk-starter` template for Circom Groth16 verifiers on Soroban.
- Add a programmatic minimal ZK scaffold API and allow ZK-only configs without `frontend`.

## 2.2.1

### Patch Changes

- Restore install-time dependency overrides in the `react-vite-counter` template so `npm install` and `pnpm install` no longer pull deprecated WalletConnect 2.11, Trezor Connect, HOT Wallet, Safe, and `uuid@8` transitives. Keep Vite aliases as a bundler safety net and add consumer CI checks for deprecated install warnings.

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

## 2.1.0

### Minor Changes

- Fail loudly when an app still uses scaffolded placeholder bindings, and surface the underlying cause on signing failures.

  - Add `CAATINGA_PLACEHOLDER_BINDING` error code. The binding adapter now throws it from `createClient` (before any wallet/RPC call) when bindings have not been generated, instead of letting a fake-XDR transaction reach the wallet and surface as a misleading `CAATINGA_XDR_SIGN_FAILED`.
  - The scaffolded placeholder stub (`react-vite-counter`) now throws `CAATINGA_PLACEHOLDER_BINDING` with a "run `caatinga generate`" hint instead of returning fake XDR.
  - Add `formatCaatingaError` (exported from `@caatinga/core` and `@caatinga/core/browser`), which renders `[code] message`, the hint, and `Details: <cause>` so the real wallet/RPC error is no longer hidden. The counter template and example now use it.
  - `caatinga deploy` output now prints a `Next: caatinga generate … / npm run dev` breadcrumb so the post-deploy step is no longer a dead end.

## 2.0.2

### Patch Changes

- fix(generate-bindings): align generated bindings layout with Stellar CLI output, remove legacy flat stubs, and print the correct import path after `caatinga generate`.

## 2.0.1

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

## 0.2.4

### Patch Changes

- Add a `prepack` script to `@caatinga/cli` so every `pnpm pack` / `pnpm publish` tarball is built through the step that copies templates into the package. `caatinga init` now succeeds from a `file:`-tarball install of `@caatinga/cli` in a fresh project without `CAATINGA_TEMPLATES_DIR`, and the `TEMPLATE_NOT_FOUND` error message points at the new prerequisite. A `CAATINGA_DEBUG_TEMPLATE_RESOLUTION=1` env var prints the candidates tried when resolution still fails. CI gates in `ci-snapshot-pack` and `consumer-isolation` now require every `packages/templates/*` directory to appear in the CLI tarball, not only `react-vite-counter`.

## 0.2.3

### Patch Changes

- Add `CAATINGA_READ_RESULT_MISSING` to the public error-code surface for browser client read/simulate calls that complete simulation without returning a usable result.
- Update official template compatibility ranges for core `0.2.3`.

## 0.2.2

### Patch Changes

- Fix Soroban WASM artifact resolution for `wasm32v1-none` builds. Official templates now ship the current target path, legacy `wasm32-unknown-unknown` config paths resolve automatically after build and deploy, and CI blocks reintroducing the deprecated target in bundled templates.

Public API contract and `CAATINGA_*` error code stability are documented in
[`docs/internal/release/v1.0.0.md`](../../docs/internal/release/v1.0.0.md) and [`docs/errors.md`](../../docs/errors.md).
Consult those documents when upgrading across minor versions during the `0.x` phase.

# @caatinga/core

## 0.2.1

### Patch Changes

- f0f3ed7: Fix official template `compatibleCore` ranges for core 0.2.x and add CI/tests so bundled templates stay aligned with `CAATINGA_CORE_VERSION`.

## 0.2.0

### Minor Changes

- Initial release of Caatinga — developer toolkit for building dApps on Stellar/Soroban.

## 0.1.4

## 0.1.3

### Patch Changes

- fix release validation so packed CLI tarballs must include bundled templates and consumer init is exercised without CAATINGA_TEMPLATES_DIR
- fix the generated contract build path to match the then-supported Stellar CLI flow again, keeping Caatinga aligned with the current maximum tested Stellar CLI version `25.2.0`

## 0.1.2

### Patch Changes

- fix: bump maximum tested Stellar CLI version to 25.2.0 to support modern installations out of the box.

## 0.1.1

### Patch Changes

- f93527c: Initial pre-v1 release (next tag). Validates metadata, consumer isolation, and core workflow.
- cf14f20: Publish consumer-facing package documentation and release-process alignment for the first public release track.
