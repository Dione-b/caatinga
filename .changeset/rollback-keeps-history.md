---
"@caatinga/core": patch
---

`ctg rollback` now keeps the contract it rolls back from in the artifact history, with `reason: "rollback"`. Before, `restoreArtifactFromHistory` built that entry by hand but `updateArtifact` discarded it, so the address that was live disappeared from `caatinga.artifacts.json`.
