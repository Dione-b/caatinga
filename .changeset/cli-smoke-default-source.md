---
"@caatinga/cli": patch
---

`ctg smoke` without `--source` now uses the identity it announces (`CAATINGA_SOURCE`, otherwise `alice`) instead of failing with `CAATINGA_SOURCE_ACCOUNT_REQUIRED`. `ctg ci run` without `--source`, which spawns `ctg smoke` without it, works again. On mainnet the `alice` fallback is still refused.
