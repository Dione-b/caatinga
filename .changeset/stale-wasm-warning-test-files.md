---
"@caatinga/core": patch
"@caatinga/cli": patch
---

The stale-WASM warning before deploy no longer fires for test-only changes. Files and directories that conventionally hold `#[cfg(test)]` code under `src/` (`test.rs`, `tests.rs`, `*_test.rs`, `*_tests.rs`, `test/`, `tests/`) are not compiled into the WASM and are now left out of the timestamp comparison. Entries that share a crate and a WASM also get one warning that names the other entries, instead of the same line once per instance (#450).
