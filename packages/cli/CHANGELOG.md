## Breaking changes policy

## Unreleased

### Minor Changes

- Add `ctg estimate invoke` to build and simulate an invocation without submitting it, with inclusion, resource, and total fee output. Deploy and invoke estimates now explain that rent is reported as unavailable because simulation does not expose a separate applied rent amount; the refundable resource fee is not treated as rent.

## 3.17.0

### Minor Changes

- a674a23: `ctg zk verify-ceremony --no-stamp` runs the same offline checks without writing `verifiedAt` to `ceremony.json`, so verifying in CI or in a fresh clone leaves the working tree clean. `verifyCeremony()` takes the matching `stamp: false` option; the default still records `verifiedAt`.

### Patch Changes

- b62d393: When a Stellar CLI or other subprocess call fails, the error message now names the real cause: `Command failed: <command>` is followed by a `Cause:` line taken from the captured output (the last error line that is not just a summary such as `could not compile`, or the last meaningful line, with ANSI colors and stack frames stripped). The hint still carries the full output, so retry and recovery checks see the same text, and the cause survives callers that replace the hint with next steps (for example `ctg invoke` and `ctg upgrade`). `printError` shows the cause on its own line and indents every line of a multi-line hint. Error codes are unchanged.
- 085a9e0: Warn before deploy when the WASM was built with different `buildFeatures` than the config now sets. `ctg build` records the flags in a `<wasm>.caatinga-build.json` sidecar next to the WASM.
- 1aa9da0: `ctg doctor` prints its checks as a colored checklist: green `✓` for a passing check, yellow `!` for a check that passed with advisory warnings (and for each warning under it), red `✗` for a failing one, yellow `!` for advisory post-deploy argument rows, without the blue `ℹ` prefix every row had before. The final `Status: ready` / `Status: blocked` line gets the same marker and stays on stdout. Text, exit codes and streams are otherwise unchanged.
- f15c57d: Document every contract error variant in the `react-vite-counter` and `zk-starter` templates and the ZK verifier scaffold, so generated bindings report a readable message for each error.
- 344ed6e: `ctg --help` is easier to scan for a first-time user: bold section headings, yellow domain names, cyan command names, and a numbered Quick start (`init` → `doctor` → `build` → `deploy`) at the end. `ctg build` now prints what it is building before Cargo starts (`› Building counter…`, numbered when building several contracts), says when a first build can take a few minutes, and ends each success line with the time taken (`✔ Contract built: counter (12.3s)`). Command names, exit codes and streams are unchanged.
- 13c3d6b: Guide existing projects through in-place recovery of a missing artifacts manifest. Preserve repair and upgrade guidance for existing manifests and report configuration errors before suggesting how to create a new manifest.
- 1fb62c9: Route embedded verification keys and invoke diagnostics to the verifier crate configured for each circuit. `ctg zk build --embed-vk` now requires `zk.circuits.<circuit>.verifierContract` to name a configured contract: a circuit without it used to fall back to `contracts/verifier` and now fails with `CAATINGA_INVALID_CONFIG` before compiling. The build also warns when another circuit uses the same verifier crate, since a crate holds one embedded key.
- 2ba4ad1: Running the ZK steps out of order now names the step to run instead of failing with `ENOENT` or a snarkjs stack trace under `CAATINGA_UNEXPECTED_ERROR`. `ctg zk prove` checks `input.json`, `main.wasm`, `circuit_final.zkey` and `verification_key.json` before snarkjs runs (so a missing key can no longer leave a new proof next to a stale `prove.json`), and `invokeVerifier` (`ctg zk invoke`) checks `proof.json`, `public.json` and, without `--embed-vk`, `verification_key.json` before calling the verifier. Missing files fail with `CAATINGA_ARTIFACT_NOT_FOUND` and a hint such as ``Run `ctg zk build main`, then `ctg zk prove main` first.``. An unknown circuit, no configured circuits, or a circuit without `verifierContract` now fail with `CAATINGA_INVALID_CONFIG` and a hint. No exports or option types change.
- Updated dependencies [b62d393]
- Updated dependencies [5f135d4]
- Updated dependencies [085a9e0]
- Updated dependencies [c99ec16]
- Updated dependencies [f15c57d]
- Updated dependencies [13c3d6b]
- Updated dependencies [19c8372]
- Updated dependencies [c325db6]
- Updated dependencies [dc58933]
- Updated dependencies [1fb62c9]
- Updated dependencies [b4d81fd]
- Updated dependencies [d7fb29b]
- Updated dependencies [5e8b71e]
- Updated dependencies [a674a23]
- Updated dependencies [2ba4ad1]
- Updated dependencies [7a846dc]
  - @caatinga/core@3.17.0
  - @caatinga/zk@3.17.0

## 3.16.0

### Minor Changes

- 75a5731: `ctg wire --from` now rejects a value that matches no hook before the mainnet confirmation prompt, instead of asking you to confirm and then failing. Core exports `assertPostDeployFrom(config, from)` for the same early check. When an invoke succeeds and its verification fails, `ctg wire` and `ctg deploy` print the full resume command for the next hook, and no longer suggest a `--from` past the last hook.

### Patch Changes

- f0627f6: Post-deploy hooks no longer retry an invoke automatically once Stellar CLI has signed its transaction (for example a timeout after submission), since it may already be applied; `TxBadSeq` rejections are still retried. `getFailedPostDeployHook()` reports the signed hash as `unconfirmedTransactionHash` and follows `cause` links through wrapping errors, and `ctg wire` / `ctg deploy` tell you to check that transaction before running the hook again. The transaction hash reader falls back to the explorer link when the signing line is missing, so `ctg invoke` keeps printing the hash if Stellar CLI rewords that line.
- Updated dependencies [75a5731]
- Updated dependencies [f0627f6]
  - @caatinga/core@3.16.0
  - @caatinga/zk@3.16.0

## 3.15.0

### Minor Changes

- 64a34be: `ctg wire --from <contract.method|position>` resumes post-deploy wiring at a given hook instead of starting again from the first one. A later failure leaves earlier confirmed writes on-chain. Restarting from the first hook can repeat a write or fail on a one-time call such as `initialize`. Read hooks only simulate. Recovery commands use the hook position. If an invoke succeeds and its verification fails, the CLI asks the operator to check the on-chain state before continuing. Core exports `getFailedPostDeployHook(error)` and `runPostDeployHooks` accepts `from`; a value that matches no hook fails with the new code `CAATINGA_WIRE_FROM_NOT_FOUND`.

### Patch Changes

- 98bf498: `ctg invoke` now prints the transaction hash (`Transaction: <hash>`) and the explorer link Stellar CLI reports (`Explorer: <url>`) after a submitted call, instead of dropping Stellar CLI's stderr. `invokeContract()` returns them as an optional `transaction: { hash, explorerUrl? }`; simulated calls return no `transaction`.
- Updated dependencies [98bf498]
- Updated dependencies [64a34be]
  - @caatinga/core@3.15.0
  - @caatinga/zk@3.15.0

## 3.14.2

### Patch Changes

- ed64e18: `ctg smoke` without `--source` now uses the identity it announces (`CAATINGA_SOURCE`, otherwise `alice`) instead of failing with `CAATINGA_SOURCE_ACCOUNT_REQUIRED`. `ctg ci run` without `--source`, which spawns `ctg smoke` without it, works again. On mainnet the `alice` fallback is still refused.
- 74b2578: `@caatinga/cli` now depends on `tar@^8.1.4` instead of `^7.5.23`. Every tar release up to 8.0.1 is affected by high-severity advisories (symlink escape on extraction, PAX header injection), so installing the CLI made `npm audit --audit-level=high` fail. `ctg identity` import/export behaves the same.
- 9f3ac89: `ctg doctor` and `ctg status` report bindings as skipped when the project has no `frontend` config, instead of a `✗ bindings unknown` line (doctor) or a warning (status) for every contract. `frontend` is optional, so a backend-only project can now finish `ctg doctor --strict`, `ctg status --strict` and `ctg ci run --strict` clean. When `frontend.bindingsOutput` is configured, stale, missing and unknown bindings are reported and block `--strict` exactly as before.
- Updated dependencies [edeb36e]
- Updated dependencies [8b590c6]
  - @caatinga/core@3.14.2
  - @caatinga/zk@3.14.2

## 3.14.1

### Patch Changes

- 38c723b: `ctg zk invoke --help` no longer calls `--embed-vk` "not supported end-to-end yet". The flag works since 3.13.0; the help text now says it calls `verify_proof_embedded` and needs `ctg zk build --embed-vk` plus the rebuilt verifier on chain. Behavior is unchanged.
- Updated dependencies [a4cc348]
- Updated dependencies [9fcf754]
- Updated dependencies [57b232d]
  - @caatinga/zk@3.14.1
  - @caatinga/core@3.14.1

## 3.14.0

### Patch Changes

- Updated dependencies [d26666c]
  - @caatinga/core@3.14.0
  - @caatinga/zk@3.14.0

## 3.13.0

### Minor Changes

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

- 9ec3c66: Harden identity archive imports against unsafe entries and partial file replacement.
- 9dacac7: `ctg identity export` and `ctg identity import` default to the Stellar config directory from `STELLAR_CONFIG_HOME`, then `STELLAR_HOME`, then `XDG_CONFIG_HOME/stellar`, falling back to `~/.config/stellar` as before. Empty values are ignored, and `--path` still overrides the default.
- 2f4b2cd: Fixes found by running the ZK flow end to end on testnet in fresh projects.

  **`ctg upgrade` no longer fails on every new WASM.** `stellar contract upload` logs the transaction hash on stderr ("Signing transaction: <hash>") before printing the WASM hash on stdout. Caatinga read the first 64-hex token from the combined output, compared the transaction hash with the local WASM hash, and failed with `CAATINGA_UPLOAD_FAILED` even though the upload had succeeded. The WASM hash is now read from stdout (and `parseWasmHash` takes the last hash in mixed output).

  **The embedded-VK flow is documented as it actually works.** Because the key is compiled into the contract, enabling `--embed-vk` needs new contract code on chain: `ctg upgrade verifier` for verifiers with the admin-gated `upgrade` entrypoint, or one `ctg deploy verifier --upgrade` (new `contractId`) for verifiers scaffolded without it. On a dev ceremony `ctg zk build` generates new keys, so `ctg zk prove` must run again; `ctg zk build` now says so. Docs, tutorial and cheatsheet are updated.

  **Clear error for a stale on-chain verifier.** `ctg zk invoke --embed-vk` against a verifier deployed before `vk.rs` was generated now reports `CAATINGA_ZK_EMBED_VK_UNSUPPORTED` with a hint naming the missing step instead of a raw `UnreachableCodeReached` VM trap.

  **`ctg status` no longer calls an imported ceremony "audited".** It shows `MPC (imported, verified <date>)` after `ctg zk verify-ceremony`, or `not verified` otherwise; the `--json` payload gains an additive `ceremonyVerifiedAt`.

- d519194: **Internal restructuring of the ZK flow; no command changes behaviour.** Artifact file names and paths, file hashing, verification-key and `r1cs info` parsing, and the embedded-VK helpers each live in one module now instead of being repeated across build, prove, invoke, ceremony import/verify and status. `@caatinga/zk` additionally exports `zkArtifactPaths`, `embeddedVkSourcePath`, `isPlaceholderEmbeddedVk` and `CIRCUIT_INPUT_FILE`; every existing export is unchanged.

  **`ctg zk prove` and `ctg zk invoke` name the real problem when the config has no circuits.** They used to report `Circuit "undefined" not found`; all `ctg zk` commands now share one message, `No ZK circuits configured in caatinga.config.ts`, and `ctg zk invoke <name>` with an unknown name reports that the circuit was not found rather than that its verifier contract is missing.

- f2b6e2f: **`ctg zk init` no longer breaks a config whose verifier entry ends in a comment.** When adding `deployArgs: { admin: "${source.address}" }` to an existing `verifier` entry, the separating comma was appended to the end of the last line, so a trailing `// comment` swallowed it and the rewritten `caatinga.config.ts` failed to parse. The comma now goes after the last code token; comments stay in place.

  **The missing-admin warning now checks the verifier entry itself.** It used to look for any `deployArgs: { admin }` in the whole file, so another contract with an admin (a token, for example) silenced the warning for a verifier entry it could not rewrite. Commented-out `deployArgs` and paths that only appear in comments are ignored as well.

  **`ctg zk invoke --embed-vk` keeps the original trap.** The `CAATINGA_ZK_EMBED_VK_UNSUPPORTED` error now keeps the Stellar CLI failure as its cause and shows the trap lines in the hint, so a panic that is not the placeholder key is still diagnosable. Detection also follows re-wrapped errors down their cause chain, and recognizes the trap from the host error `Error(WasmVm, InvalidAction)` alone: Stellar CLI 28.1 prints the `UnreachableCodeReached` diagnostic event only with `-v`, so on testnet the trap previously fell through to a generic `CAATINGA_INVOKE_FAILED`.

- ca06250: Fix `ctg zk init` when adding ZK to an existing project: the default mode now copies `contracts/verifier` (previously only `circuits/` was copied), and the config merge adds the missing comma after a last contract entry without one (as written by `ctg init --minimal`) instead of producing invalid TypeScript.

  `ctg zk init` in an existing project also no longer reports every config load failure as `No caatinga.config.ts found`: errors such as `CAATINGA_DEPENDENCIES_NOT_INSTALLED` (run `npm install` first) or `CAATINGA_INVALID_CONFIG` are now shown as is.

  `ctg zk init` now also works in a project with no contracts yet (`contracts: {}`): the verifier is merged into the config first, which makes it valid. To support this, `loadConfig` no longer caches the config module, so a config rewritten in the same process is read again.

- 6644b9d: **`npm audit` is clean again after `ctg init`.** A new high-severity advisory covers every `zod` release below 4.6.6 ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)) and has no fix on the 3.x line. `@caatinga/core` now depends on `zod@^4.6.6`, and the browser templates (`react-vite-counter`, `zk-starter`) ship a `zod: "^4.6.6"` install override for the copies pulled in through Stellar Wallets Kit (Reown AppKit, Coinbase CDP, `abitype`). `walletStubOverrides()` and `walletStubPnpmWorkspaceYaml()` return the same pin.

  Existing projects: add `"zod": "^4.6.6"` to `overrides` in `package.json` (and to `overrides` in `pnpm-workspace.yaml` when using pnpm), then reinstall.

  Config and artifact validation behave the same; the wording of some schema-validation hints follows zod 4 (for example a missing field is reported as `Invalid input: expected string, received undefined` instead of `Required`).

- Updated dependencies [ba6c80f]
- Updated dependencies [d7eb132]
- Updated dependencies [2f4b2cd]
- Updated dependencies [6652eec]
- Updated dependencies [8631598]
- Updated dependencies [d519194]
- Updated dependencies [f2b6e2f]
- Updated dependencies [ca06250]
- Updated dependencies [ef7072f]
- Updated dependencies [688db16]
- Updated dependencies [6644b9d]
  - @caatinga/core@3.13.0
  - @caatinga/zk@3.13.0

## 3.12.0

### Patch Changes

- 4615ed4: `ctg inspect` now shows the Stellar CLI output in the on-chain `detail` when the contract probe fails. `verifyDependencyContract` keeps the `runCommand` error as the `cause` of `DEPENDENCY_CONTRACT_NOT_FOUND`, so the raw CLI diagnostics reach callers. `ctg generate` now says `Set "buffer" to ^6` instead of `Added "buffer"`, since an out-of-range `buffer` entry is updated in place.
- fb04f3e: Every `ctg` command now logs the resolved network and its origin up front (`Network: testnet (config)` when it came from `defaultNetwork`, `Network: mainnet (flag)` when passed via `--network`), so `--skip-deploy` runs and failed commands no longer hide which network they targeted (#244). An empty `--network ""` (for example `--network "$NET"` with `$NET` unset in CI) now fails with `CAATINGA_NETWORK_NOT_FOUND` instead of silently falling back to `defaultNetwork`. Template placeholder hints render the configured network, and the zk-starter placeholder bindings import was fixed so scaffolded projects type-check.
- 0c9dc57: `ctg status --strict` and `ctg doctor --strict-bindings` help text now says they fail on any binding status other than `fresh` (stale, missing, or unknown), matching their behavior. Behavior is unchanged (#281).
- 94551d4: New projects now start on the current artifacts schema (`version: 2`). The `react-vite-counter` and `zk-starter` templates shipped `"version": 1` in `caatinga.artifacts.json`, so `ctg init` / `ctg zk init` projects stayed on v1 until their first upgrade or redeploy, while `ctg init --minimal` already started on v2. Templates now ship v2, and scaffolding migrates any template that still ships v1 (for example a custom template via `CAATINGA_TEMPLATES_DIR`). Existing project files are not touched (#280).
- 2d4a168: `ctg wire` and full-graph `ctg deploy` auto-wiring now run when only `postDeployRead` hooks are configured. Previously `ctg wire` printed "No postDeploy hooks configured" and did nothing, and deploy skipped wiring unless a `postDeploy` array existed, so the "run `ctg wire` to recover" hint was a no-op for read-only hook configs (#243).
- Updated dependencies [21b518a]
- Updated dependencies [670f3aa]
- Updated dependencies [4615ed4]
- Updated dependencies [fb04f3e]
- Updated dependencies [94551d4]
  - @caatinga/core@3.12.0
  - @caatinga/zk@3.12.0

## 3.11.0

### Patch Changes

- d2a9ed2: `ctg ci run` now re-runs the installed `ctg` binary for doctor and smoke instead of `./dist/index.js` / `pnpm dev`, so it works in user projects; a failing step stops the recipe and its exit code is propagated (#232).
- 17c6027: `ctg estimate deploy` now simulates against the selected network and reads fees from the simulated envelope (`fee` minus `resource_fee` for inclusion), so estimates are produced and no longer double-count (#225).
- cae6cac: Point package `homepage` to https://caatinga.xyz.
- c8bd84b: `ctg identity export` now writes only the base64 archive to stdout; status goes to stderr, so `ctg identity export > id.b64` round-trips through `ctg identity import` (#227).
- 88ba40f: `frontend.env` accepts a `network` source key (writes the resolved network name). The `react-vite-counter` and `zk-starter` templates now read network name, RPC and passphrase from `VITE_CAATINGA_*` (written to `.env.local` by `ctg deploy` / `ctg sync-env`) for the client, the wallet network and the artifacts lookup, defaulting to testnet when unset (#229).
- Updated dependencies [17c6027]
- Updated dependencies [cae6cac]
- Updated dependencies [88ba40f]
- Updated dependencies [e31535a]
  - @caatinga/core@3.11.0
  - @caatinga/zk@3.11.0

## 3.10.3

### Patch Changes

- 292986b: Mainnet fixes from the readiness audit:

  - **Mainnet commands use the configured RPC** (#224). Configs matching the well-known mainnet network were passed to the Stellar CLI as `--network mainnet`, whose built-in entry has no RPC URL ("Bring Your Own"), so `read`, `invoke`, `deploy`, `upgrade` and friends failed on mainnet or silently used a locally added network. Mainnet now always gets explicit `--rpc-url` / `--network-passphrase` from `caatinga.config.ts`. Testnet keeps the `--network testnet` shorthand.
  - **No implicit `alice` on mainnet** (#226). `ctg read` and `ctg smoke` no longer fall back to the built-in `alice` identity on mainnet (by name or passphrase); pass `--source` or set `CAATINGA_SOURCE`, otherwise `CAATINGA_SOURCE_ACCOUNT_REQUIRED` is raised. `describeCliSource` / `resolveCliSource` accept an optional `{ network }`.
  - **ZK dev-ceremony block detects mainnet by passphrase** (#228). `ctg zk build`, `ctg zk invoke` and verifier `ctg deploy` now block single-party dev-ceremony artifacts on a mainnet network with a custom name (e.g. `pubnet`). `isProductionNetwork` and `assertDevCeremonyAllowed` accept an optional network config.

- Updated dependencies [292986b]
  - @caatinga/core@3.10.3
  - @caatinga/zk@3.10.3

## 3.10.2

### Patch Changes

- d419145: `ctg doctor` now fails the Rust check for toolchains that `stellar contract build` refuses (1.81.x, 1.82.x, 1.83.x and 1.91.0) instead of reporting them as OK, and `RUST_MIN_VERSION` is raised to 1.91.1. Templates and scaffolds declare `rust-version = "1.91.1"`. Exposes `RUST_BLOCKED_VERSIONS` from `@caatinga/core/runtime/requirements`.
- Updated dependencies [d419145]
  - @caatinga/core@3.10.2
  - @caatinga/zk@3.10.2

## 3.10.1

### Patch Changes

- `ctg doctor` now fails the Rust check when the installed toolchain is older than `RUST_MIN_VERSION` (1.91.0), suggesting `rustup update stable`. The wasm target constants moved to a dependency-free module so `@caatinga/core/runtime/requirements` no longer pulls in `node:crypto` / `node:fs`.
- Updated dependencies
- Updated dependencies [84a5940]
- Updated dependencies [fd55695]
  - @caatinga/core@3.10.1
  - @caatinga/zk@3.10.1

## 3.10.0

### Minor Changes

- fdc821b: `caatinga doctor` and `caatinga version` now compare the running CLI version against the npm `dist-tags` for `@caatinga/cli` and print an informational note when the install is ahead of the `latest` tag (for example a `next`-tagged pre-release, naming the matching tag) or behind it (with the update command). The check never fails a command or affects doctor readiness: it is skipped silently when npm or the registry is unavailable, times out after five seconds, and honors `CAATINGA_SKIP_UPDATE_CHECK=1`.

### Patch Changes

- @caatinga/core@3.10.0
- @caatinga/zk@3.10.0

## 3.9.2

### Patch Changes

- Stop packaging Rust build output in the published tarball. The template copy step excluded
  `node_modules` and `dist` but not `target`, so publishing from a tree where `cargo` had run
  in `packages/templates` shipped the whole build directory — measured at 95.3 MB packed /
  283.7 MB unpacked before the fix, versus 67.4 kB after. `target` and `test_snapshots` are
  now excluded.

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

- 0d0674c: Fix `--help` on every subcommand crashing with `Maximum call stack size exceeded`.

  The custom root help formatter delegated back to `helper.formatHelp`, but `configureHelp`
  replaces `formatHelp` on the helper itself, so the subcommand branch re-entered the override
  and overflowed the stack. It now calls Commander's built-in formatter directly.

- Updated dependencies [4b382a9]
- Updated dependencies [6fc3b94]
- Updated dependencies [ae9a936]
- Updated dependencies [5c2157c]
- Updated dependencies [34f2e4e]
- Updated dependencies [9a942d0]
- Updated dependencies [85dd6ae]
- Updated dependencies [f4395b1]
  - @caatinga/core@3.9.2
  - @caatinga/zk@3.9.2

## 3.9.1

### Patch Changes

- Standardize docs, next-step tips, help text, and bundled templates on the `ctg` binary name; `caatinga` remains as a legacy alias (same entrypoint).
- Error hints from `@caatinga/core`, `@caatinga/client`, and `@caatinga/zk` now reference `ctg`.
- `caatinga.config.ts`, `caatinga.artifacts.json`, and `caatinga.template.json` names are unchanged.

### Patch Changes

- @caatinga/core@3.9.1
- @caatinga/zk@3.9.1

## 3.9.0

### Breaking Changes

- Remove `caatinga setup`. Use `caatinga doctor` to verify prerequisites, then install Rust (`wasm32v1-none`), Stellar CLI, and a funded identity manually (see [Getting started](https://github.com/Dione-b/caatinga/blob/main/docs/getting-started.md)).

### Minor Changes

- Expose `ctg` as a short install-time alias for the `caatinga` CLI binary (same entrypoint; help and next-step tips use the invoked name when the binary is `ctg`, otherwise `caatinga`).

### Patch Changes

- @caatinga/core@3.9.0
- @caatinga/zk@3.9.0

## 3.8.0

### Minor Changes

- v1.0 contract milestone: public API manifest (`docs/public-api.md`), compatibility suite (`pnpm test:compat`), recovery scenarios, troubleshooting guide, atomic artifact writes, dogfood examples (`examples/dogfood-simple`, `examples/dogfood-multi`).
- Promote npm dist-tag policy to `latest` for stable releases (npm major remains `3.x`).

### Patch Changes

- Updated dependencies
  - @caatinga/core@3.8.0
  - @caatinga/zk@3.8.0

## 3.7.0

### Patch Changes

- Updated dependencies [60954dd]
- Updated dependencies
  - @caatinga/core@3.7.0
  - @caatinga/zk@3.7.0

## 3.6.1

### Patch Changes

- bump Stellar CLI last-tested to 27.0.0
- Updated dependencies
  - @caatinga/core@3.6.1
  - @caatinga/zk@3.6.1

## 3.6.0

### Patch Changes

- Updated dependencies [cfac892]
  - @caatinga/core@3.6.0
  - @caatinga/zk@3.6.0

## 3.5.1

### Patch Changes

- Updated dependencies
  - @caatinga/core@3.5.1
  - @caatinga/zk@3.5.1

## 3.5.0

### Minor Changes

- 6a3b25b: Add a declarative multi-contract workflow validated against stellar-album:

  - `${source.address}` placeholder for deploy/wire args, resolved via `stellar keys address <source>`.
  - `postDeploy` hooks in `caatinga.config.ts`, run by the new `caatinga wire` command and automatically after a full `caatinga deploy` (skip with `--no-wire`).
  - `frontend.envFile` + `frontend.env` mapping, written by the new `caatinga sync-env` command and automatically after a full deploy (skip with `--no-sync-env`).
  - `buildRoot` for Cargo workspaces: a single `stellar contract build` from the workspace root instead of per-crate builds.
  - New error code `CAATINGA_SOURCE_ADDRESS_UNRESOLVED`.

  See ADR 0006 and the stellar-album case study for the design rationale.

### Patch Changes

- Updated dependencies [6a3b25b]
  - @caatinga/core@3.5.0
  - @caatinga/zk@3.5.0

## 3.4.2

### Patch Changes

- Fix `caatinga setup` DX from Ubuntu smoke-test findings: include `libssl-dev` in Stellar CLI build dependency hints, skip identity creation when Stellar CLI install fails, log compile-time expectations before `cargo install`, and expand post-setup next steps.
- Updated dependencies
  - @caatinga/core@3.4.2
  - @caatinga/zk@3.4.2

## 3.4.1

### Patch Changes

- Security and DX improvements across setup, zk init, doctor, and input validation:

  - **`caatinga setup`**: replace unverified `curl | sh` with HTTPS download of rustup-init verified by SHA256 checksum and host allowlist; add configurable subprocess timeouts via `CAATINGA_SUBPROCESS_TIMEOUT`; use the `semver` library for Rust version checks.
  - **`caatinga zk init`**: fix config merge regression with official templates (trailing commas and multi-contract layouts); print manual instructions and set a non-zero exit code when the config cannot be auto-updated.
  - **`caatinga doctor`**: reuse config from `runAllDiagnostics` instead of calling `loadConfig` again; show explicit skip lines when `--network` / `--source` are omitted; use `STELLAR_CLI_LAST_TESTED_VERSION` in install hints.
  - **`caatinga rollback`**: validate `--to` contract ID format (Soroban `C...` StrKey or 64-char hex) before calling core.
  - **`caatinga invoke` / `caatinga read`**: remove `allowUnknownOption` and `allowExcessArguments` — unknown flags are now rejected by Commander instead of being forwarded silently.
  - **Global**: format unhandled errors via `printError` in the top-level catch; preflight sets `process.exitCode` instead of calling `process.exit`.
  - **Template resolution**: reduce bundled template walk depth from 8 to 5; route debug resolution output through `logger.muted`.

- Updated dependencies
  - @caatinga/core@3.4.1
  - @caatinga/zk@3.4.1

## 3.4.0

### Minor Changes

- 5e1462a: Add `caatinga setup`: a one-step bootstrap that installs the prerequisites for Stellar/Soroban development on a fresh machine and creates a funded local identity.

  It runs five idempotent steps — Node.js check, Rust toolchain (install/update via `rustup`), `wasm32v1-none` target, Stellar CLI, and a local identity — installing only what is missing. Notable behavior:

  - **Stellar CLI is version-pinned** to the last-tested release (`cargo install --locked stellar-cli --version <pinned>`). An already-installed CLI below the supported minimum is reinstalled at the pinned version, so `caatinga doctor` never reports an untested or unsupported version afterward.
  - **Identity funding is network-aware:** `--fund` is only used on fundable networks (`testnet`, `futurenet`, `local`, `standalone`). On other networks (e.g. `mainnet`) the identity is created without funding, with guidance to fund it manually.
  - **Windows-aware:** Rust auto-install (the Unix-only `rustup` `curl | sh` flow) is skipped on Windows in favor of manual `winget`/`rustup-init.exe` instructions.
  - **Clearer failures and follow-ups:** a failed Stellar CLI build from source prints per-platform build dependencies plus a `cargo binstall`/prebuilt-binary alternative, and the summary reminds you to restart your shell (or `source "$HOME/.cargo/env"`) when tools were freshly installed.
  - The summary no longer claims "all prerequisites satisfied" when steps were skipped via `--skip-rust`/`--skip-stellar`/`--skip-identity`.

### Patch Changes

- @caatinga/core@3.4.0
- @caatinga/zk@3.4.0

## 3.3.1

### Patch Changes

- b7372f9: Fix four CLI bugs across `zk init`, `read`, and `doctor`:

  - `caatinga zk init --force` no longer crashes with `ENOENT` when the project's `node_modules` contains a dangling symlink. The template-variable pass now skips excluded directories (`node_modules`, `target`, `.git`, `test_snapshots`) and uses `lstat`, so symlinks are never dereferenced.
  - `caatinga read` now discloses which Stellar source identity it resolved and where it came from (`CAATINGA_SOURCE` or the built-in `alice` default) when `-s/--source` is omitted, and the flag help documents the fallback. Explicit `--source` stays silent.
  - `caatinga doctor` reports `Project dependencies not installed` exactly once instead of twice before `npm install`.
  - `caatinga doctor` no longer falsely reports `network <name> not found` before `npm install`; the network check is skipped when the config cannot load due to missing dependencies.

- Updated dependencies [b7372f9]
  - @caatinga/core@3.3.1
  - @caatinga/zk@3.3.1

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
  - @caatinga/zk@3.3.0

## 3.2.0

### Minor Changes

- Add ZK production guardrails: write dev-ceremony manifest on `caatinga zk build`, block mainnet `zk build`/`deploy verifier`/`zk invoke` when dev artifacts are present unless `--allow-dev-ceremony`; new public error `CAATINGA_ZK_DEV_CEREMONY_BLOCKED`.
- Mark `caatinga zk build --embed-vk` as experimental; block `caatinga zk invoke --embed-vk` until embedded-VK end-to-end is complete.
- Add `caatinga zk invoke --network` and document honest CLI/client capability limits (single-invoker wallet until v1.0, Vite+React templates only).
- Restrict `frontend.framework` in `caatinga.config.ts` to `vite-react` only.

### Patch Changes

- Updated dependencies
  - @caatinga/core@3.2.0
  - @caatinga/zk@3.2.0

## 3.1.2

### Patch Changes

- Pin `ws@^8.21.0` and top-level Trezor/HOT stubs in official templates to clear ~14 high npm audit findings from the Reown/viem chain. Add ZK CLI install progress (circom download bar, phase messages), fix circom cache path reuse, and document the template override maintainer contract.
- Updated dependencies
  - @caatinga/core@3.1.2
  - @caatinga/zk@3.1.2

## 3.1.1

### Patch Changes

- 54a0e4f: Patch generated Soroban bindings for Vite: normalize binding `package.json` to `./src/index.ts` and add a root `index.ts` re-export after `caatinga generate`. Harden `zk-starter` with `caatinga:zk:setup`, clearer ZK artifact docs, and CI vite build checks.
- Updated dependencies [54a0e4f]
  - @caatinga/core@3.1.1
  - @caatinga/zk@3.1.1

## 3.0.2

### Patch Changes

- fix(core): correção
- Updated dependencies
  - @caatinga/core@3.0.2
  - @caatinga/zk@3.0.2

## 3.0.1

### Patch Changes

- bac021e: feat: add local pre-publish validation orchestrator

  Adds `scripts/pre-publish.sh` and `pnpm pre:publish` / `pre:publish:keep-going` scripts at the repo root. Runs the existing local checks (version-alignment, ci-stellar-pin, fixture-references, wasm-target-paths, typecheck, lint, format, docs, build, test) followed by `pnpm publish -r --dry-run --tag <tag>`, with per-stage status, a summary table, fail-fast by default, and `--keep-going` / `--skip` / `--tag` flags. No network, no working-tree mutations — intended as a manual pre-flight before `pnpm publish -r`.

- Updated dependencies [bac021e]
  - @caatinga/core@3.0.1
  - @caatinga/zk@3.0.1

## 2.4.5

### Patch Changes

- Address Caatinga usability feedback from ZK and CLI testing:

  - Standardize `caatinga zk invoke` on `--source` (aligned with deploy/invoke)
  - Build all configured contracts when `caatinga build` is run without a contract name
  - Generate real BLS12-381 coordinates in `vk.rs` with `caatinga zk build --embed-vk` (no `todo!()` stub)
  - Map on-chain ZK verification failures to `CAATINGA_ZK_VERIFICATION_FAILED` instead of `CAATINGA_UNEXPECTED_ERROR`

- Updated dependencies
  - @caatinga/core@2.4.5
  - @caatinga/zk@2.4.5

## 2.4.4

### Patch Changes

- Align official templates with the current `@caatinga/core` release, fix `ci-snapshot-pack` core version capture, and narrow consumer isolation deprecated-dependency checks to wallet SDK packages only.
- Updated dependencies
  - @caatinga/core@2.4.4
  - @caatinga/zk@2.4.4

## 2.4.3

### Patch Changes

- Fix CLI `--version` to read the version from `package.json` instead of a hardcoded constant, preventing published versions from reporting the wrong version number.

  Fix `@caatinga/core` `CAATINGA_CORE_VERSION` to read from `package.json` as well, and update official templates to `^2.4.2` so they stay compatible with the current core version.

  Avoid mentioning the frontend in the post-build deploy warning when the project has no `frontend` configuration.

- Updated dependencies
  - @caatinga/core@2.4.3
  - @caatinga/zk@2.4.3

## 2.4.2

### Patch Changes

- Sync all documentation with current codebase: add missing `read` command, ZK library API, config schema, subpath exports, CLI flags, error codes, and fix version references to 2.4.1.
- Updated dependencies
  - @caatinga/core@2.4.2
  - @caatinga/zk@2.4.2

## 2.4.1

### Patch Changes

- Run deploy coverage in `caatinga doctor` using `defaultNetwork` when `--network` is omitted.
- Skip auto-generate bindings on deploy when the project has no `frontend` config.
- Updated dependencies
  - @caatinga/core@2.4.1
  - @caatinga/zk@2.4.1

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
  - @caatinga/zk@2.4.0

## 2.3.1

### Patch Changes

- Add hybrid zk-starter browser verification, `@caatinga/zk/browser`, and unwrap Stellar `Result` values in client read/simulate flows.
- Updated dependencies
  - @caatinga/core@2.3.1
  - @caatinga/zk@2.3.1

## 2.3.0

### Minor Changes

- Add ZK workflow support: publish `@caatinga/zk`, CLI commands (`zk-init`, `zk-build`, `zk-prove`, `zk-invoke`), and the `zk-starter` template for Circom Groth16 verifiers on Soroban.
- Add `caatinga zk init --minimal` and merge ZK config when adding ZK files to an existing project.

### Patch Changes

- Updated dependencies
  - @caatinga/core@2.3.0
  - @caatinga/zk@2.3.0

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

- fix(template): align generated bindings import with Stellar CLI layout and update the react-vite-counter template stub path.
  - @caatinga/core@2.0.2

## 2.0.1

### Patch Changes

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

- Bundle updated official templates that use Stellar Wallets Kit wiring and on-chain counter reads through `@caatinga/client`.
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

# @caatinga/cli

## 0.2.1

### Patch Changes

- f0f3ed7: Fix official template `compatibleCore` ranges for core 0.2.x and add CI/tests so bundled templates stay aligned with `CAATINGA_CORE_VERSION`.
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

- Fix the published CLI version output and normalize absolute init paths to project directory names.
  - @caatinga/core@0.1.4

## 0.1.3

### Patch Changes

- fix release validation so packed CLI tarballs must include bundled templates and consumer init is exercised without CAATINGA_TEMPLATES_DIR
- update the generated contract build-path and Stellar CLI compatibility notes to match the then-supported Stellar CLI flow and the current maximum tested Stellar CLI version `25.2.0`
- Updated dependencies
  - @caatinga/core@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies
  - @caatinga/core@0.1.2

## 0.1.1

### Patch Changes

- 1e7c432: fix: bundle templates inside the CLI package so npx init can resolve them correctly.
- f93527c: Initial pre-v1 release (next tag). Validates metadata, consumer isolation, and core workflow.
- cf14f20: Publish consumer-facing package documentation and release-process alignment for the first public release track.
- Updated dependencies [f93527c]
- Updated dependencies [cf14f20]
  - @caatinga/core@0.1.1
