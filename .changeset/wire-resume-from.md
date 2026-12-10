---
"@caatinga/core": minor
"@caatinga/cli": minor
---

`ctg wire --from <contract.method|position>` resumes post-deploy wiring at a given hook instead of starting again from the first one. Hooks run one transaction each, so a hook that fails leaves the ones before it applied on-chain, and rerunning `ctg wire` from the top fails on one-time calls such as `initialize`. When wiring fails, `ctg deploy` and `ctg wire` now print the exact `ctg wire --from` command for the hook that failed. Core exports `getFailedPostDeployHook(error)` and `runPostDeployHooks` accepts `from`; a value that matches no hook fails with the new code `CAATINGA_WIRE_FROM_NOT_FOUND`.
