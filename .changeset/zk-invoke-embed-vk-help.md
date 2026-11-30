---
"@caatinga/cli": patch
---

`ctg zk invoke --help` no longer calls `--embed-vk` "not supported end-to-end yet". The flag works since 3.13.0; the help text now says it calls `verify_proof_embedded` and needs `ctg zk build --embed-vk` plus the rebuilt verifier on chain. Behavior is unchanged.
