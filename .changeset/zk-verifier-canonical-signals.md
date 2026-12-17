---
"@caatinga/core": patch
---

The ZK verifier scaffold (`ctg zk init` and the `zk-starter` template) rejects non-canonical public signals with `NonCanonicalSignal` (code 2). The verifier accepts raw `Vec<U256>` signals in Rust and checks them against the BLS12-381 scalar field order before converting to `Fr`. The on-chain arguments are still `vec<u256>`, so the same bindings and `ctg zk invoke` workflow apply.

For an existing verifier, apply the full update to `contracts/verifier/src/lib.rs`. Update both entrypoints and the shared `verify_with_vk` helper to receive `Vec<U256>`. Include the field order and new error variant, and convert to `Fr` only after the range check. Preserve any generated `vk.rs`, then rebuild and upgrade the deployed contract in place or redeploy it if it has no upgrade entrypoint.
