---
"@caatinga/core": patch
"@caatinga/cli": patch
---

`ctg wire --from` now rejects a value that matches no hook before the mainnet confirmation prompt, instead of asking you to confirm and then failing. Core exports `assertPostDeployFrom(config, from)` for the same early check. When an invoke succeeds and its verification fails, `ctg wire` and `ctg deploy` print the full resume command for the next hook, and no longer suggest a `--from` past the last hook.
