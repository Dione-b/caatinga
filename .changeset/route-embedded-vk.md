---
"@caatinga/cli": patch
"@caatinga/zk": patch
---

Route embedded verification keys and invoke diagnostics to the verifier crate configured for each circuit. `ctg zk build --embed-vk` now requires `zk.circuits.<circuit>.verifierContract` to name a configured contract: a circuit without it used to fall back to `contracts/verifier` and now fails with `CAATINGA_INVALID_CONFIG` before compiling. The build also warns when another circuit uses the same verifier crate, since a crate holds one embedded key.
