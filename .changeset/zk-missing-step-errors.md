---
"@caatinga/zk": patch
"@caatinga/cli": patch
---

Running the ZK steps out of order now names the step to run instead of failing with `ENOENT` or a snarkjs stack trace under `CAATINGA_UNEXPECTED_ERROR`. `ctg zk prove` checks `input.json`, `main.wasm`, `circuit_final.zkey` and `verification_key.json` before snarkjs runs (so a missing key can no longer leave a new proof next to a stale `prove.json`), and `invokeVerifier` (`ctg zk invoke`) checks `proof.json`, `public.json` and, without `--embed-vk`, `verification_key.json` before calling the verifier. Missing files fail with `CAATINGA_ARTIFACT_NOT_FOUND` and a hint such as ``Run `ctg zk build main`, then `ctg zk prove main` first.``. An unknown circuit, no configured circuits, or a circuit without `verifierContract` now fail with `CAATINGA_INVALID_CONFIG` and a hint. No exports or option types change.
