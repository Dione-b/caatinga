---
"@caatinga/core": patch
"@caatinga/cli": patch
---

`ctg invoke` now prints the transaction hash (`Transaction: <hash>`) and the explorer link Stellar CLI reports (`Explorer: <url>`) after a submitted call, instead of dropping Stellar CLI's stderr. `invokeContract()` returns them as an optional `transaction: { hash, explorerUrl? }`; simulated calls return no `transaction`.
