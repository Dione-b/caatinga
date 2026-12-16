---
"@caatinga/core": minor
---

Add `listLineageContractIds(artifact)`, which returns the distinct contract IDs a contract has used (current first, then `history[]` newest to oldest), and document that an in-place upgrade repeats the current `contractId` in `history[]`.
