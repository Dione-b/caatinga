---
"@caatinga/core": patch
---

The ZK verifier scaffold (`ctg zk init` and the `zk-starter` template) now rejects public signals that are not below the BLS12-381 scalar field order `r` with the contract error `NonCanonicalSignal` (code 2). Before, the host reduced each signal modulo `r`, so a proof that verified for `x` also verified for `x + r`, which lets a caller replay one proof under a different signal value (#339). `verify_proof` and `verify_proof_embedded` now take `pub_signals` as `Vec<U256>` in Rust; the contract spec already exposed them as `u256`, so bindings and `ctg zk invoke` are unchanged. Existing verifiers keep the old behavior until the range check is copied into `contracts/verifier/src/lib.rs` and the contract is upgraded or redeployed.
