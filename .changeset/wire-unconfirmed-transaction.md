---
"@caatinga/core": patch
"@caatinga/cli": patch
---

Post-deploy hooks no longer retry an invoke automatically once Stellar CLI has signed its transaction (for example a timeout after submission), since it may already be applied; `TxBadSeq` rejections are still retried. `getFailedPostDeployHook()` reports the signed hash as `unconfirmedTransactionHash` and follows `cause` links through wrapping errors, and `ctg wire` / `ctg deploy` tell you to check that transaction before running the hook again. The transaction hash reader falls back to the explorer link when the signing line is missing, so `ctg invoke` keeps printing the hash if Stellar CLI rewords that line.
