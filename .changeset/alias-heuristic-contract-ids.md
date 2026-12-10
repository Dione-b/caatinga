---
"@caatinga/core": patch
---

Method args that are contract IDs (`C...`), muxed addresses (`M...`), integers or 64-char hex values are no longer treated as CLI identity aliases. Resolved `${contracts.<name>.contractId}` placeholders in `postDeploy`, `postDeployRead` and `smoke.reads`, and numeric or hash args in `ctg invoke` / `ctg read`, no longer fail with `CAATINGA_ADDRESS_ALIAS_UNRESOLVED`.

Compatibility: if an existing script uses an identity alias such as `123` as a method argument (for example, `--owner 123`), Caatinga now forwards that value literally. The same applies to aliases shaped like a contract ID, a muxed account address, or a 64-character hexadecimal value. To keep passing the identity's address, replace the argument with its `G...` address or use an alias such as `owner123`. This change applies to method arguments, including those in hooks and smoke reads. Signer selection via `--source` is unchanged.
