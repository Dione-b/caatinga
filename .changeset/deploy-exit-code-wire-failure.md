---
"@caatinga/cli": patch
---

`ctg deploy` now exits with code `1` when the contracts deploy but a post-deploy hook fails. It used to print `Deploy succeeded, but post-deploy wiring failed.` and exit `0`, so a script or CI job saw a half-wired deployment as a success. The contracts stay recorded in `caatinga.artifacts.json`, the recovery command is still printed, and frontend env sync and bindings generation still run. Scripts that relied on exit `0` here should run `ctg deploy --no-wire` followed by `ctg wire` (#439).
