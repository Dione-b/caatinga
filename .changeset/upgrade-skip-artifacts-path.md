---
"@caatinga/core": patch
---

`upgradeContractInPlace` now returns the artifacts file path in `artifactPath` when an `ifChanged` upgrade is skipped, matching the non-skipped path, instead of the working directory.
