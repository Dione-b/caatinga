---
"@caatinga/core": patch
"@caatinga/cli": patch
---

Warn before deploy when the WASM was built with different `buildFeatures` than the config now sets. `ctg build` records the flags in a `<wasm>.caatinga-build.json` sidecar next to the WASM.
