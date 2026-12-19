---
"@caatinga/cli": minor
"@caatinga/core": minor
---

`ctg deploy <contract>` no longer leaves a half-wired graph without saying so. Hooks still run only on a full deploy, but a named deploy now lists the `postDeploy` / `postDeployRead` hooks that touch the contract it deployed and prints the command that runs them. When a redeploy gives a contract a new ID, deploy also warns about every contract not redeployed in that run whose recorded constructor args still hold the old ID.

New `ctg wire --only <contract>` runs just the hooks that call that contract or reference `${contracts.<contract>.…}` in their args or `expect`. It cannot be combined with `--from`.

Core: `deployContractGraph()` returns `staleDependents` and a `previousContractId` on each redeployed contract; `runPostDeployHooks()` accepts `only`; `listPostDeployHooksFor(config, contractName)` returns the hooks that option selects (#441).
