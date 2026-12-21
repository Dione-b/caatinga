# CLI

The CLI is intentionally thin. It delegates config, artifacts, command execution, and parser behavior to `@caatinga/core`.

After `npm install -g @caatinga/cli` (or a local install), the package exposes two binaries that share the same entrypoint: **`ctg`** and **`caatinga`**. Docs and examples use `ctg`; `caatinga` is a legacy alias (`ctg doctor` ≡ `caatinga doctor`). Help text uses whichever name invoked the process.

`ctg --help` groups commands by domain and ends with a numbered **Quick start** (`init` → `doctor` → `build` → `deploy`) for a first project; `ctg <command> --help` lists a command's options.

## Supported today vs not yet

| Capability                     | Status                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Official frontend templates    | Vite + React only (`vite-react`)                                                                                   |
| `ctg upgrade`                  | In-place WASM upgrade (upload + invoke `upgrade`)                                                                  |
| `ctg deploy --upgrade`         | Redeploy with new `contractId` + artifact history                                                                  |
| `ctg zk build`                 | **Dev** ceremony by default; import an audited one for mainnet (`ctg zk import-ceremony`)                          |
| `ctg zk invoke --embed-vk`     | Supported — calls `verify_proof_embedded` (needs `zk build --embed-vk`)                                            |
| Browser `invoke` via wallet    | **Single-invoker**; multi-auth is app-owned                                                                        |
| Multi-signer / `signAuthEntry` | Application code; `CAATINGA_MULTI_AUTH_REQUIRED`                                                                   |
| Production ZK (MPC ceremony)   | `ctg zk import-ceremony` **imports** an external ceremony's artifacts; running the ceremony itself is out of scope |

See [Client — Single-invoker scope](./client.md#single-invoker-scope) and [ZK module](./zk.md#production-guardrails) for details.

## `ctg init <projectName>`

Creates a project from a bundled template and writes `caatinga.artifacts.json`.

`-t, --template <name>` selects the template (default: `react-vite-counter`). Official browser templates:

- `react-vite-counter` — single Soroban counter dApp (default)
- `zk-starter` — ZK dApp with Circom/Groth16 verifier (use `ctg zk init <projectName>`)

`init` validates `caatinga.template.json` before copying files and prints the selected template name and version.

For a step-by-step guide, see [Template project](./tutorials/template-project.md). To compare template, minimal, and ZK scaffolds, see [Choosing a project scaffold](./tutorials/project-scaffolds.md).

Use `--minimal` (or `--empty`) to scaffold a CLI-only project with a Soroban contract stub — no React/Vite template, no wallet stubs:

```bash
ctg init my-contract-app --minimal
```

## `ctg build [contract]`

Builds one configured contract with `stellar contract build`. Omit `contract` to build **every**
contract listed in `caatinga.config.ts` (same batch semantics as `ctg deploy` without a name).
When `buildRoot` is configured and `contract` is omitted, Caatinga runs a single
`stellar contract build` from that Cargo workspace root and then resolves each configured WASM.
Pass a contract name to keep the per-contract build behavior.

Before each build Caatinga prints what it is building (`› Building counter…`, numbered as
`[1/2]`, `[2/2]` when building several), and each success line ends with the time it took
(`✔ Contract built: counter (12.3s)`). Cargo's own output is not streamed, so when a contract's
WASM is not on disk yet the line adds that the first build compiles dependencies and can take a
few minutes.

## `ctg doctor`

Flags: `--network`, `--source`, `--all-networks`, `--strict`, `--strict-env`, `--strict-bindings`

Checks local setup before build, deploy, generate, or invoke:

- Node.js, Stellar CLI, Rust, `wasm32v1-none`
- Project npm deps (`node_modules/@caatinga/core`)
- `caatinga.config.ts` and `caatinga.artifacts.json`
- Optional configured network and local Stellar CLI identity

Each check is one row with a colored marker: green `✓` passed, yellow `!` passed with advisory warnings (listed under it), red `✗` failed.
Failed rows are repeated under `Fix:` with what to do.
The last line is `✓ Status: ready` or `✗ Status: blocked`, on stdout, and the exit code is non-zero when blocked.

With `--network`:

- Compares every contract in config against artifacts (`✓` deployed / `✗` missing with suggested deploy)
- **Deploy coverage is always advisory** — never blocks exit code, even with `--strict`
- Prints a `Bindings (<network>)` freshness section (`fresh`, `stale`, `missing`, `unknown`). `frontend` is optional: without it the section is one line, `skipped (no frontend configured)`, with the config snippet that enables bindings, and it never blocks

Strict flags:

- `--strict` enables both `--strict-env` and `--strict-bindings`
- `--strict-env` fails when `frontend.envFile` drifts from artifacts (fix with `ctg sync-env`)
- `--strict-bindings` fails when bindings are not `fresh`; a project without `frontend` has no bindings to check, so it passes
- WASM drift and postDeploy alias advisories are **always advisory**

Release channel:

- Doctor compares the running CLI version against the published npm `dist-tags` for
  `@caatinga/cli` and prints a `⚠` advisory when the running version is **ahead of the
  `latest` tag** (for example a `next`-tagged pre-release, naming the tag when it matches)
  or **behind it** (with the update command).
- The check is best-effort and **always advisory** — it never blocks readiness. It is
  skipped silently when npm or the registry is unavailable, times out after five seconds,
  and can be disabled with `CAATINGA_SKIP_UPDATE_CHECK=1`.

Use `--all-networks` for a per-network deploy/bindings matrix. Doctor may also print a version matrix including `soroban-sdk` from each contract's `Cargo.toml`.

## `ctg version`

Prints the installed CLI version (`@caatinga/cli: <version>`) and runs the same
release-channel advisory as `ctg doctor`: a `⚠` note appears when the running version is
ahead of the npm `latest` dist-tag (for example a `next`-tagged pre-release) or behind it.
The registry lookup is best-effort and skippable with `CAATINGA_SKIP_UPDATE_CHECK=1`. The
plain `-v`/`--version` flag stays offline and prints only the version.

## `ctg deploy`

Flags: `--source` (required), `--network`, `-y, --yes`, `--force`, `--upgrade`, `--if-changed`, `--dry-run`, `--no-deps`, `--verify-deps`, `--no-stale-check`, `--no-generate`, `--no-wire`, `--no-sync-env`, `--allow-dev-ceremony`

Deploys one contract (or the full configured graph when `contract` is omitted) and records contract IDs in `caatinga.artifacts.json`. Transient testnet failures retry with backoff before `CAATINGA_DEPLOY_FAILED`.

Behavior:

- Dependencies deploy first when `dependsOn` is set (unless `--no-deps`, which requires a single contract name)
- `--force` redeploys when an artifact already stores a contract ID
- `--if-changed` skips when local WASM hash matches the artifact (`[skipped] unchanged`)
- `--verify-deps` confirms each dependency's contract ID exists on-chain before resolving deploy args
- Without `--force`, an existing `contractId` prints `[skipped]` and does not call Stellar CLI
- Before deploy, Caatinga warns if sources look newer than the WASM, or if `buildFeatures` changed since the last `ctg build` (skip with `--no-stale-check`)
- Test-only files under `src/` (`test.rs`, `tests.rs`, `*_test.rs`, `*_tests.rs`, `test/`, `tests/`) do not count as newer sources, and entries that share a crate and a WASM get one stale-WASM warning
- `--dry-run` estimates the deploy fee without submitting (same as `ctg estimate deploy`; uses the first configured contract when `contract` is omitted)
- On mainnet, deploy asks for interactive confirmation; `-y, --yes` skips the prompt (for CI)

After a successful deploy:

- **Auto-generates TypeScript bindings** (skip with `--no-generate`). Generation failure does not fail deploy — recovery: `npx ctg generate --network <network>`
- Full graph deploy also runs `postDeploy` wiring (`ctg wire`) and `sync-env` when configured (skip with `--no-wire` / `--no-sync-env`)
- `ctg deploy <contract>` does not run hooks. It lists the hooks that touch the deployed contract and prints the `ctg wire --only <contract>` command that runs them
- When a redeploy gives a contract a new ID, deploy warns about every contract not redeployed in the same run whose recorded constructor args still hold the old ID. Constructor args are fixed at deploy: update the reference through a setter hook, or redeploy that contract

Use `deploy --upgrade` (alias for `--force` with upgrade history reason) when you want a **new
contract instance** and artifact history keyed by prior `contractId`. For admin-gated in-place WASM
replacement on the **existing** `contractId`, use `ctg upgrade` instead.

## `ctg upgrade <contract> --source <identity> [--network testnet] [-y] [--if-changed] [--expected-hash <hash>] [--no-build] [--generate] [--sync-env]`

Upgrades a deployed contract **in-place**: build (unless `--no-build`), `stellar contract upload`,
then `stellar contract invoke … upgrade --new_wasm_hash <hash>` on the artifact's current
`contractId`. The artifact keeps the same ID and records the previous `wasmHash` in `history[]`
with `upgradeType: "in-place"`.

Use `--if-changed` to skip when the local WASM hash already matches the artifact. Use
`--expected-hash` to fail before upload when the local hash does not match. Pass `--generate` or
`--sync-env` to refresh bindings or the frontend env after a successful upgrade (opt-in; unlike
full deploy, upgrade does not run these automatically).

Requires a contract that exposes an admin-gated `upgrade(new_wasm_hash)` entrypoint. If invoke
fails, the CLI hints to use `ctg deploy --upgrade` for redeploy-style upgrades. Upload
failures exit with `CAATINGA_UPLOAD_FAILED`; missing hash in CLI output uses
`CAATINGA_WASM_HASH_NOT_FOUND`.

## `ctg estimate deploy <contract> --source <identity> [--network testnet]`

Estimates the fee for deploying one contract without submitting anything. Caatinga builds the
deploy transaction for `--source`, simulates it against the selected network, and prints the
inclusion fee, resource fee, and total in stroops. The estimate is **advisory**: when simulation
fails, the command prints the reason and exits without an estimate instead of failing.
`ctg deploy --dry-run` runs the same estimate.

Rent is shown separately as unavailable: Soroban simulation does not return an independently
settled rent amount. Rent depends on the ledger entries created, extended, or archived when the
transaction is applied, so it must not be inferred from the refundable resource fee.

## `ctg estimate invoke <contract.method> --source <identity> [--network testnet] [args...]`

Builds and simulates a contract invocation without signing or submitting it. Prints the inclusion
fee, resource fee, and total in stroops. As with deploy estimates, rent is identified separately
but reported as unavailable because the simulation response does not expose a separate rent
amount; the refundable resource fee also includes costs other than rent. Use the estimate as an
advisory pre-flight only.

## `ctg estimate verify <circuit> [--network testnet]`

Estimates the on-chain CPU and memory needed to verify a proof for a ZK circuit, without
submitting anything. Reads the public-signal count from the circuit's verification key and
reports CPU instructions and memory against the reference network limits, warning when the
budget is close to (or past) the limit.

The estimate is fitted to testnet simulations of the Caatinga verifier (see
[ZK cost reference](./zk.md#cost-reference)) and depends only on the public-signal count;
the limits are the 400M-instruction / 40 MiB per-transaction caps shared by testnet and
mainnet. Treat it as a pre-flight signal, not a fee quote — simulate the real call with
`stellar contract invoke --send=no` for exact numbers.

With `--network`, the ZK protocol pre-flight (protocol 27+) runs first: a network that cannot verify
BLS12-381 fails with `CAATINGA_ZK_PROTOCOL_VERSION_UNSUPPORTED` before any budget is printed.

## `ctg inspect <contract> [--network testnet]`

Compares a deployed contract with its local artifact record. Prints the artifact's contract ID,
WASM hash, deploy time, and history entry count; whether the contract interface is reachable on
the network (with Stellar CLI diagnostics when it is not); whether the local WASM hash matches the
artifact; and the configured dependencies. Requires Stellar CLI and an existing artifact for the
contract on that network (otherwise `CAATINGA_ARTIFACT_NOT_FOUND`).

## `ctg rollback <contract> --to <contractId> [--network testnet] [-y]`

Logical rollback: restores a previous contract ID from the contract's `history[]` in
`caatinga.artifacts.json` and makes it the active ID. **On-chain state is unchanged** — newer
deployments stay on the network as orphaned contracts. Re-run `ctg generate` and `ctg sync-env`
afterwards so bindings and the frontend env point at the restored ID.

`--to` must be a `C...` contract ID (56 chars) or a 64-char hex ID that exists in the artifact
history; otherwise the command fails with `CAATINGA_ROLLBACK_TARGET_NOT_FOUND`. On mainnet it asks
for confirmation unless `-y` is passed.

## `ctg migrate artifacts`

Upgrades `caatinga.artifacts.json` to the current schema version in place (no-op when it is
already current). See [Artifacts versioning](./artifacts-versioning.md).

## `ctg wire [--network testnet] --source <identity> [--from <contract.method|position> | --only <contract>] [-y]`

By default, runs every `postDeploy` and `postDeployRead` hook from `caatinga.config.ts` in order. Each hook
calls a deployed contract method with resolved placeholders (`${contracts.*.contractId}`,
`${source.address}`). Hooks with `kind: "read"` (or entries in `postDeployRead`) simulate without
signing; default `kind: "invoke"` submits a signed transaction.

When `expect` is set, stdout is verified after each hook (string equality or structural matchers —
see [Expect DSL](#expect-dsl)). Mismatch fails with `CAATINGA_POST_DEPLOY_VERIFY_FAILED`.

Use after a full deploy when wiring was skipped with `--no-wire`, or to re-apply authority edges
on testnet after a partial failure.

A later failure leaves earlier confirmed writes on-chain. Restarting from the first hook can
repeat a write or fail on a one-time call such as `initialize`.

To resume, pass the first hook you want to run to `--from`. Use either `contract.method`
(first match) or a 1-based position. Positions count all hooks, including reads, with
`postDeploy` first and `postDeployRead` second. For example,
`ctg wire --network testnet --source deployer --from 2` skips the first hook and runs the
second and all remaining hooks. An unknown selector fails with `CAATINGA_WIRE_FROM_NOT_FOUND`
before any mainnet confirmation prompt. The error lists the valid hooks and their positions
when hooks are configured.

When the failed hook can be retried, `ctg wire` and `ctg deploy` print a recovery command
with its position.

When a hook fails during `ctg deploy`, the contracts stay recorded in `caatinga.artifacts.json`
and the command exits with code `1`, so scripts and CI do not treat a half-wired deployment as
a success. Frontend env sync and bindings generation still run for the deployed contracts.

`--only <contract>` runs a subset: the hooks that call that contract, and the hooks whose
args or `expect` reference `${contracts.<contract>.…}`. Use it after deploying or redeploying
one contract, since `ctg deploy <contract>` does not run hooks. It cannot be combined with
`--from`, and it fails with `CAATINGA_CONTRACT_NOT_FOUND` for a name that is not in the config.

If an invoke succeeds and its `expect` check fails, verify the on-chain state and investigate
why the check failed. Resume only after confirming that the intended write was applied and the
state is suitable for the remaining hooks. The CLI prints the command for the next hook, or
reports that the failed hook was the last one. In that case, verify the final state before
treating wiring as complete.

If an invoke fails after Stellar CLI signs its transaction (for example, a timeout after
submission), the CLI prints its hash when available. Look up the transaction before rerunning
the hook, since its write may already be on-chain.

Transient failures (TxBadSeq, timeouts, connection resets) are retried automatically with
exponential backoff (2s/5s default) before failing with `CAATINGA_INVOKE_FAILED`. A failure after
Stellar CLI signed the transaction is not retried, except `TxBadSeq`, which the network rejects
before applying anything.

## `ctg sync-env [--network testnet]`

Writes `frontend.envFile` from `caatinga.artifacts.json` using the `frontend.env` mapping in
config. Contract keys map to deployed contract IDs; `rpcUrl` and `networkPassphrase` map to the
selected network config. Quoted values are emitted when the network passphrase contains spaces.

## `ctg generate [contract] [--network testnet] [--strict-network]`

Generates TypeScript bindings from the deployed contract ID via `npx @stellar/stellar-sdk generate` (Stellar CLI is not required). The contract name is
optional: omit it to generate bindings for every contract already deployed on the
network (read from `caatinga.artifacts.json`), or pass a name to generate just that one.
In all-contracts mode the command first prints the current freshness of each contract's
bindings (`[fresh]`, `[stale]`, `[missing]`, or `[unknown]` with the reason).

Each successful generation writes a `.caatinga-bindings.json` marker next to the bindings
recording the source `contractId`, `wasmHash`, and network. `status`, `doctor`, and `generate`
use that marker to detect stale bindings after a redeploy. Deleting a bindings directory simply
resets its state to `missing`.

After generation, Caatinga patches each binding package's `package.json` so bundlers (Vite) resolve
`./src/index.ts` directly — you do not need to run `tsc` inside the generated subpackage.

Generated bindings import `buffer`. When the frontend `package.json` does not declare it,
generation (from `ctg generate`, `ctg deploy` or `ctg upgrade --generate`) adds
`"buffer": "^6.0.3"` and prints a warning with the command that updates your lockfile, for
example `npm install --package-lock-only` or `pnpm install --lockfile-only`. Run it and commit
both files; otherwise a frozen install such as `npm ci` fails in CI.

Pass `--strict-network` to fail when the selected network has no block in `caatinga.artifacts.json`.

## `ctg status [--network <name>] [--json] [--strict]`

Shows, per network, every configured contract with its deployed contract ID, WASM hash,
dependencies, and binding freshness in a table. Contracts not yet deployed on the network are
listed with `✗` so you can see what's left. Without `--network` it reports every network present
in `caatinga.artifacts.json` (falling back to `defaultNetwork` for empty projects).

For every deployed contract whose bindings are not fresh, status prints the exact
`ctg generate` command that fixes it. `--json` prints the full machine-readable structure
on stdout for scripts and CI.

`--strict` exits with code `1` when any **deployed** contract has bindings other than `fresh`.
Without a `frontend` config the BINDINGS column reads `skipped`, status prints one
`Bindings skipped (no frontend configured).` line with the config snippet, and `--strict` does not fail.
Canonical CI check after `ctg deploy --no-generate`: run `ctg status --strict` and expect failure until `ctg generate` runs.

## `ctg smoke [--network testnet] [--source alice]`

Runs read-only smoke checks from `smoke.reads` or `postDeployRead` in config, using the same expect DSL as `postDeploy` (string equality or `{ matcher: "isArray" }`, etc.). Default expect is `{ matcher: "reachable" }` when omitted.

When `smoke.useFreshSymbol` is `true`, each read gets an ephemeral `symbol` arg for testnet writes that should not pollute shared state.

## `ctg regression --source <identity> [--network testnet] [-y] [--skip-test] [--skip-build] [--skip-deploy] [--skip-generate] [--skip-smoke]`

Orchestrates the recommended pipeline: `pnpm test` → `ctg build` → `ctg deploy --if-changed` → `ctg generate` → `ctg smoke`.

## `ctg ci run [--network testnet] [--source alice] [--strict] [--skip-smoke]`

CI helper: runs `ctg doctor` then `ctg smoke`. Intended for GitHub Actions after
restoring Stellar CLI identity secrets. `--source` is forwarded to both steps: `doctor`
checks that the identity resolves and `smoke` reads with it. `--strict` is forwarded to
`doctor` only (enables `--strict-env` and `--strict-bindings`); it does not run
`status --strict`.

## `ctg identity export [--path <dir>]`

Exports the Stellar CLI config directory as a base64 tarball on stdout. The default path
respects `STELLAR_CONFIG_HOME` > `STELLAR_HOME` > `XDG_CONFIG_HOME/stellar` >
`~/.config/stellar`. `STELLAR_CONFIG_HOME` and the XDG path are the locations `stellar-cli`
reads; `STELLAR_HOME` is also accepted. Use it to move an identity
to another machine with `ctg identity import`, or as `CAATINGA_CI_STELLAR_CONFIG_B64` for the CI
restore script — see
[Testing — Stellar CLI config blob](./internal/testing.md#stellar-cli-config-blob-format).

## `ctg identity import <archive-file> [--path <dir>]`

Imports a base64-encoded tarball file produced by `ctg identity export` (not a raw binary path).
The default target respects the same `STELLAR_CONFIG_HOME` > `STELLAR_HOME` >
`XDG_CONFIG_HOME/stellar` > `~/.config/stellar` precedence.
Before extracting, Caatinga lists the archive's entries and refuses to import it if any entry
would resolve outside the target directory (tar path traversal) — treat this the same as any
untrusted archive: only import files from a source you trust, since the check blocks path
traversal but not a malicious archive's legitimate-looking contents.

## `ctg invoke <contract.method> --source <identity> [--network testnet] [-y] [--no-resolve-aliases] [args...]`

Invokes a deployed contract method that **mutates state** or must be signed and submitted.
Extra args are forwarded to the Stellar implicit contract CLI. CLI identity aliases in named args
(for example `--owner alice`) are resolved to `G...` addresses before invoke (see `ctg read` below
for escaping plain strings). On mainnet, invoke asks for confirmation unless `-y` is passed.

When Stellar CLI signs and submits a transaction, the output includes its hash
(`Transaction: <hash>`) and, if Stellar CLI printed one, the explorer link (`Explorer: <url>`).
`invokeContract()` returns the same as `transaction: { hash, explorerUrl? }`; it is absent when
the call was only simulated.

If Stellar CLI reports that the target is a read-only method, Caatinga suggests `ctg read` (or `client.read()` / `client.simulate()` in browser code) instead of `force: true`.

## `ctg read <contract.method> [--network testnet] [--source alice] [--expect <dsl>] [--quiet] [--summary] [--no-resolve-aliases] [args...]`

Simulates a read-only contract method with `stellar contract invoke --send=no`. `--source` is optional; Caatinga resolves `CAATINGA_SOURCE` or defaults to `alice` for the simulation account.

Use `read` for getters and pure queries. Use `invoke` for increments, transfers, and other state-changing calls.

Named args in `read` and `invoke` resolve CLI identity aliases (≥3 characters, for example
`--owner alice`) to `G...` addresses before calling Stellar CLI. Prefer `${source.address}` in
config hooks over raw aliases. Unresolved aliases fail with `CAATINGA_ADDRESS_ALIAS_UNRESOLVED`.

Contract IDs (`C...`), muxed account addresses (`M...`), integer strings such as `123` or
`-500`, and exactly 64 hexadecimal characters pass through literally. If a method argument
such as `--owner 123` used to refer to an identity, use its public `G...` address or an
alias such as `owner123`. The same rule applies to method arguments in hooks and smoke reads.

When an argument is a plain `String` (not an `Address`) — usernames, symbols, codes — escape the
heuristic instead of working around it:

- Prefix the value with a backslash: `--name '\Dione'` passes the literal string `Dione`.
- Or pass `--no-resolve-aliases` to skip alias resolution entirely for the call.

In `caatinga.config.ts` the escape is the same in every section: one backslash
(`asset: "\\XLM"` in TypeScript source) in `postDeploy`, `postDeployRead` and `smoke.reads`. Read hooks written for 3.17.0 or earlier with
two backslashes keep working.

`--expect` accepts the same DSL as `postDeploy` (plain string or JSON matcher). Mismatch fails with
`CAATINGA_POST_DEPLOY_VERIFY_FAILED`. `--summary` / `--quiet` print compact output for large array
payloads (see [Testnet hygiene](./internal/testnet-hygiene.md)).

## Expect DSL

Shared by `postDeploy`, `postDeployRead`, `smoke.reads`, `ctg read --expect`, and `ctg smoke`.

| Form                                            | Example                                | Meaning                                         |
| ----------------------------------------------- | -------------------------------------- | ----------------------------------------------- |
| Plain string                                    | `"42"` or `"${source.address}"`        | Exact stdout match after placeholder resolution |
| `{ matcher: "reachable" }`                      | default when `expect` omitted in smoke | Non-empty stdout                                |
| `{ matcher: "equals", value: "42" }`            | numeric/string equality                | Same as plain string                            |
| `{ matcher: "isArray" }`                        | list payloads                          | Parsed JSON is an array                         |
| `{ matcher: "isNull" }`                         | optional fields                        | stdout is `null` or empty                       |
| `{ matcher: "minLength", value: 1 }`            | array checks                           | Parsed JSON array length ≥ value                |
| `{ matcher: "maxLength", value: 10 }`           | bounded lists                          | Parsed JSON array length ≤ value                |
| `{ matcher: "contains", value: "abc" }`         | substring                              | stdout includes value                           |
| `{ matcher: "matches", value: "^C[A-Z0-9]+$" }` | regex                                  | stdout matches pattern                          |
| `{ matcher: "jsonEquals", value: "[1,2]" }`     | deep JSON                              | Parsed JSON deep-equals value                   |

CLI usage:

```bash
npx ctg read counter.get --network testnet --expect '{"matcher":"reachable"}'
npx ctg read token.list --network testnet --expect '{"matcher":"isArray"}' --summary
```

Stellar CLI prints an `Address`, `String`, `Symbol` or 128-bit integer return value as a JSON
string, with the quotes (`"CAZP…"`). A plain string, `equals` and `matches` compare against the
raw stdout first and then against the value inside those quotes, so
`expect: "${contracts.vault.contractId}"` matches an address read. `contains` and the length
matchers see the raw stdout.

Full schema and config examples: [Config — postDeploy and smoke](./config.md#example-postdeploy-postdeployread-and-smoke).

## ZK commands

Circom Groth16 workflow (`ctg zk init`, `build`, `prove`, `invoke`). Full reference:
[ZK module](./zk.md).

| Command                                              | Purpose                                                                      |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| `ctg zk init [project]`                              | Scaffold `zk-starter` (`--template`, `--minimal`, `--force`)                 |
| `ctg zk build [circuit] [--embed-vk] [--network]`    | Compile Circom + trusted setup; `--embed-vk` also writes `vk.rs`             |
| `ctg zk import-ceremony [circuit] --ceremony <path>` | Import an external ceremony's `circuit_final.zkey` + `verification_key.json` |
| `ctg zk verify-ceremony [circuit] [--no-stamp]`      | Re-check an imported ceremony offline (hashes, `zkey verify`, VK)            |
| `ctg zk prove [circuit] [--debug]`                   | Generate `proof.json` and `public.json` (`--debug` emits `witness.wtns`)     |
| `ctg zk invoke [circuit] --source <identity>`        | Call on-chain `verify_proof` (dynamic VK); `-y` skips mainnet prompt         |
| `ctg zk invoke [circuit] --network <name>`           | Target a configured network (not only `defaultNetwork`)                      |
| `ctg zk invoke [circuit] --embed-vk`                 | Call `verify_proof_embedded` using the baked-in VK                           |

Shared ZK flags:

- `--allow-dev-ceremony` — bypass mainnet guardrails for dev-ceremony artifacts (not for production)
- `--embed-vk` on `zk build` — generates `src/vk.rs` in the crate of the circuit's `verifierContract` (required); rebuild and upgrade that verifier before invoking with `--embed-vk`
- `--ceremony <path>` on `zk import-ceremony` — directory holding the ceremony output; `--source-url`, `--ceremony-name`, `--participants` and `--retrieved-at` record provenance

`ctg estimate verify <circuit> [--network <name>]` reports the CPU/memory budget for verifying that circuit, and flags a network below protocol 27.

When verification returns `false`, the CLI exits with `CAATINGA_ZK_VERIFICATION_FAILED`.

`ctg zk prove` and `ctg zk invoke` check their inputs before they start: `prove` needs `input.json` and the build outputs (`main.wasm`, `circuit_final.zkey`, `verification_key.json`),
and `invoke` needs `proof.json` and `public.json` (and `verification_key.json` unless `--embed-vk`).
A missing file is reported with the command that creates it, for example ``Hint: Run `ctg zk build main`, then `ctg zk prove main` first.``,
before snarkjs runs or the verifier is called.

Error codes the ZK commands surface:

| Code                                        | Cause                                                                                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `CAATINGA_ZK_DEV_CEREMONY_BLOCKED`          | Mainnet deploy/invoke with dev ceremony artifacts, unless an audited ceremony is imported or `--allow-dev-ceremony` is set            |
| `CAATINGA_ZK_PROTOCOL_VERSION_UNSUPPORTED`  | Network is below protocol 27, which the verifier wasm (`soroban-sdk` 27) requires                                                     |
| `CAATINGA_ZK_INPUT_CONTAINS_PUBLIC_SIGNALS` | `circuits/input.json` holds a signal the circuit does not accept as input                                                             |
| `CAATINGA_ZK_EMBED_VK_UNSUPPORTED`          | `--embed-vk` invoke without a generated `vk.rs`                                                                                       |
| `CAATINGA_ZK_CEREMONY_INCOMPATIBLE`         | Imported ceremony artifacts do not match the circuit                                                                                  |
| `CAATINGA_ZK_CEREMONY_TAMPERED`             | Imported ceremony artifacts changed since import, or fail `ctg zk verify-ceremony`                                                    |
| `CAATINGA_ZK_VERIFICATION_FAILED`           | On-chain verifier returned `false`                                                                                                    |
| `CAATINGA_ARTIFACT_NOT_FOUND`               | A step ran before the one that produces its files: `prove` before `build`, `invoke` before `prove`; the hint names the command to run |
| `CAATINGA_INVALID_CONFIG`                   | Unknown circuit name, no circuits configured, or `invoke` on a circuit without `verifierContract`                                     |

## Stellar CLI compatibility

Caatinga rejects Stellar CLI versions below `23.0.0` because 22.x cannot sign `stellar contract invoke`. Versions newer than the last-tested `28.0.0` are accepted with a non-fatal stderr advisory and a `ctg doctor` warning. See [Stellar CLI Version Contract](./stellar-cli-version-contract.md).

`ctg doctor` reports advisory warnings as a `(N warnings)` suffix on the relevant
diagnostic line plus a `code: message` bullet for each one. Common codes are
`STELLAR_CLI_UNTESTED_VERSION` (newer than the last-tested boundary) and
`STELLAR_CLI_MISSING_FEATURE` (a required feature was not advertised by the installed
CLI).

## Current limits

- `--source` must be a local Stellar CLI identity alias that can sign transactions. Public `G...` addresses, secret keys, and seed phrases are rejected.
- `ctg dev` is reserved and hidden. Use your frontend dev server (for example Vite) alongside `ctg build`, `deploy`, `generate`, and `invoke`.
- CLI XDR commands and `ctg generate --interop` are not implemented yet.

## Error codes

Caatinga emits public `CAATINGA_*` error codes for automation. Common examples:

- `CAATINGA_CONFIG_NOT_FOUND`
- `CAATINGA_INVALID_CONFIG`
- `CAATINGA_STELLAR_CLI_NOT_FOUND`
- `CAATINGA_CONTRACT_ID_NOT_FOUND`
- `CAATINGA_SOURCE_ACCOUNT_REQUIRED`
- `CAATINGA_TEMPLATE_MANIFEST_NOT_FOUND`
- `CAATINGA_TEMPLATE_INCOMPATIBLE`
- `CAATINGA_XDR_BUILD_FAILED`
- `CAATINGA_XDR_SIGN_FAILED`
- `CAATINGA_ZK_VERIFICATION_FAILED`

See [Errors](./errors.md) for the full table.
