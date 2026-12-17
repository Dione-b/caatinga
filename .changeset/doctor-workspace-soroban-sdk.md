---
"@caatinga/core": patch
---

`ctg doctor` now reads the `soroban-sdk` version a contract inherits from its Cargo workspace (`soroban-sdk = { workspace = true }` or `soroban-sdk.workspace = true`), from the nearest `[workspace.dependencies]`, instead of reporting it as not found. It also reads a `[dependencies.soroban-sdk]` table.
