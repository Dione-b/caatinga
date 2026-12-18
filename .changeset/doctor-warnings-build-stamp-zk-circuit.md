---
"@caatinga/cli": patch
"@caatinga/core": patch
"@caatinga/zk": patch
---

`ctg doctor` indents a check's warnings under it again (`  ! CODE: message`). `ctg build` no longer fails when it cannot read the WASM to write its build stamp, since the stamp is best-effort. `invokeVerifier` takes an optional `circuitName`, so the hint for a missing proof names the right circuit when the proof is outside `.artifacts/zk/<circuit>/`; `ctg zk invoke` passes it.
