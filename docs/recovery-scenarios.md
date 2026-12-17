# Recovery Scenarios

Actionable recovery paths for common failure modes. For the full error reference, see [errors.md](./errors.md). For step-by-step troubleshooting, see [troubleshooting.md](./troubleshooting.md).

---

## Interrupted deploy

| Symptom                           | What happened                                                                                                                                                                     | Recovery                                                                                                                                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deploy stopped mid-graph          | Earlier contracts in `dependsOn` order may already be in `caatinga.artifacts.json`                                                                                                | Re-run `ctg deploy --network <network> --source <identity>` — already-deployed contracts are skipped unless `--force`                                                                                                                                                               |
| CLI killed during artifact write  | Atomic write (`write temp → rename`) prevents truncated JSON                                                                                                                      | If file is corrupt, restore from Git or run `ctg migrate artifacts` after fixing JSON                                                                                                                                                                                               |
| Upgrade stopped after `upgrade()` | The contract runs the new WASM but `caatinga.artifacts.json` still has the old `wasmHash` ([ordering](./deploy-upgrade-spec.md#ordering-the-ledger-changes-before-the-artifacts)) | Re-run `ctg upgrade <contract> --no-build --source <identity>`: it re-invokes `upgrade` with the hash the contract already runs, then writes the artifacts. The local WASM must be the one from the interrupted upgrade; add `--expected-hash <on-chain hash>` to stop if it is not |
| Transient RPC error               | Retry logs appear: `Deploy hit a transient RPC error (attempt …)`                                                                                                                 | Wait for automatic retries or re-run deploy. On mainnet there are no automatic retries: check state, then re-run                                                                                                                                                                    |
| Artifacts lock timeout            | `CAATINGA_ARTIFACTS_LOCK_TIMEOUT`: another run holds `caatinga.artifacts.json.lock`                                                                                               | Wait for the other `deploy`/`upgrade` to finish. If none is running, remove the `.lock` file named in the error and retry                                                                                                                                                           |

**Doctor:** `ctg doctor --network testnet` lists partial deploy coverage in its advisory `Deploy coverage (<network>):` section (`✗` per missing contract). No error code is printed; `CAATINGA_DOCTOR_PARTIAL_DEPLOY` is reserved.

**Artifacts lock:** `deploy` and `upgrade` serialize writes through `caatinga.artifacts.json.lock`, which records the owner PID. A lock left by a killed run is reclaimed automatically when that PID is gone; the timeout (15s) only fires when the owner is alive or unknown.

---

## Invalid artifacts

| Code                          | Recovery command                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| `CAATINGA_ARTIFACT_NOT_FOUND` | Restore `caatinga.artifacts.json` from backup or run `ctg doctor` for in-place recovery guidance. |
| `CAATINGA_ARTIFACT_INVALID`   | Back up the file, then repair the JSON or restore a known-good copy.                              |
| Unsupported schema version    | Upgrade CLI: `npm install -g @caatinga/cli@latest`                                                |

**Migration:** `ctg migrate artifacts` upgrades schema v1 → v2 on disk.

### Malformed contract identifiers

An existing manifest can fail when a recorded `contractId` is outside the
Stellar contract ID format (`C` followed by 55 base32 characters) or a
`wasmHash` is outside the format of 64 lowercase hexadecimal characters.

1. Back up `caatinga.artifacts.json` and use the field paths in the error to
   find each affected contract or history entry.
2. Recover the values from a known-good backup or deployment records for the
   same network. With an independently verified contract ID, you can also
   look up the deployed contract and its WASM hash through Stellar CLI or
   an explorer. Replace only the invalid values. For a history entry, verify
   against that historical deployment or upgrade and keep the active record intact.
3. After repairing the manifest, run `ctg inspect <contract> --network <network>`
   to check reachability. The manifest must pass validation before `ctg inspect`
   can check the network.

If you cannot recover an active record and intend to replace the contract, keep
the backup and remove only that contract entry from the working manifest.
After repairing any other validation errors, build the contract if necessary
and run `ctg deploy <contract> --network <network> --source <identity>`. This
creates a new contract ID with fresh state. Review wiring and update consumers that
still reference the old ID.

`ctg migrate artifacts` upgrades the schema version. It requires a valid
manifest first.

---

## RPC offline

| Symptom                                  | Code                          | Recovery                                                        |
| ---------------------------------------- | ----------------------------- | --------------------------------------------------------------- |
| Browser invoke fails at simulate/prepare | `CAATINGA_XDR_PREPARE_FAILED` | Verify `rpcUrl` in config and `.env`; test with `curl <rpcUrl>` |
| Submit rejected                          | `CAATINGA_XDR_SUBMIT_FAILED`  | Check network passphrase matches wallet network                 |
| CLI read/invoke fails                    | `CAATINGA_INVOKE_FAILED`      | Confirm Soroban RPC endpoint is reachable                       |

---

## Stellar CLI absent or wrong version

| Code                               | Recovery                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `CAATINGA_STELLAR_CLI_NOT_FOUND`   | Install from [Stellar setup guide](https://developers.stellar.org/docs/tools/developer-tools/cli/stellar-cli) |
| `CAATINGA_UNSUPPORTED_CLI_VERSION` | Install Stellar CLI ≥ 23.0.0 (28.0.0 recommended)                                                             |
| `CAATINGA_RUST_TARGET_NOT_FOUND`   | `rustup target add wasm32v1-none`                                                                             |

**Preflight:** `ctg doctor`

---

## Outdated bindings

| Code                                | Recovery                                                              |
| ----------------------------------- | --------------------------------------------------------------------- |
| `CAATINGA_PLACEHOLDER_BINDING`      | `ctg generate <contract> --network <network>` then restart dev server |
| `CAATINGA_BINDING_CLIENT_NOT_FOUND` | Same as above                                                         |
| `CAATINGA_BINDING_METHOD_NOT_FOUND` | Regenerate bindings after contract interface change                   |

**Doctor** reports binding freshness per contract.

---

## Multi-contract partial state

When `token` deployed but `vault` failed:

```bash
ctg deploy vault --network testnet --source alice
# or deploy full graph:
ctg deploy --network testnet --source alice
```

Placeholders like `${contracts.token.contractId}` resolve from artifacts on retry.
