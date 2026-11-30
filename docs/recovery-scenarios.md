# Recovery Scenarios

Actionable recovery paths for common failure modes. For the full error reference, see [errors.md](./errors.md). For step-by-step troubleshooting, see [troubleshooting.md](./troubleshooting.md).

---

## Interrupted deploy

| Symptom                          | What happened                                                                       | Recovery                                                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Deploy stopped mid-graph         | Earlier contracts in `dependsOn` order may already be in `caatinga.artifacts.json`  | Re-run `ctg deploy --network <network> --source <identity>` — already-deployed contracts are skipped unless `--force`     |
| CLI killed during artifact write | Atomic write (`write temp → rename`) prevents truncated JSON                        | If file is corrupt, restore from Git or run `ctg migrate artifacts` after fixing JSON                                     |
| Transient RPC error              | Retry logs appear: `Deploy hit a transient RPC error (attempt …)`                   | Wait for automatic retries or re-run deploy. On mainnet there are no automatic retries: check state, then re-run          |
| Artifacts lock timeout           | `CAATINGA_ARTIFACTS_LOCK_TIMEOUT`: another run holds `caatinga.artifacts.json.lock` | Wait for the other `deploy`/`upgrade` to finish. If none is running, remove the `.lock` file named in the error and retry |

**Doctor:** `ctg doctor --network testnet` lists partial deploy coverage in its advisory `Deploy coverage (<network>):` section (`✗` per missing contract). No error code is printed; `CAATINGA_DOCTOR_PARTIAL_DEPLOY` is reserved.

**Artifacts lock:** `deploy` and `upgrade` serialize writes through `caatinga.artifacts.json.lock`, which records the owner PID. A lock left by a killed run is reclaimed automatically when that PID is gone; the timeout (15s) only fires when the owner is alive or unknown.

---

## Invalid artifacts

| Code                          | Recovery command                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `CAATINGA_ARTIFACT_NOT_FOUND` | `ctg init` or copy `caatinga.artifacts.json` from a teammate                                    |
| `CAATINGA_ARTIFACT_INVALID`   | Fix JSON manually, or delete and redeploy: `ctg deploy --network <network> --source <identity>` |
| Unsupported schema version    | Upgrade CLI: `npm install -g @caatinga/cli@latest`                                              |

**Migration:** `ctg migrate artifacts` upgrades schema v1 → v2 on disk.

### Malformed contract identifiers

After a CLI upgrade, an existing artifact can fail validation if a recorded
`contractId` is not a 56-character Stellar contract strkey (`C` plus 55
base32 characters) or a `wasmHash` is not 64 lowercase hexadecimal characters.
Do not weaken the schema or deploy using the malformed value. Copy the file for
backup, identify the affected `networks.<name>.contracts.<contract>` entry,
then re-derive the values from the deployment (for example with
`ctg inspect --network <network>` or the Stellar CLI) and replace only the
invalid fields. If the deployment cannot be verified, remove that contract
entry and run `ctg deploy --network <network> --source <identity>` to create a
fresh record. `ctg migrate artifacts` only changes the schema version; it does
not repair identifier formats.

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
