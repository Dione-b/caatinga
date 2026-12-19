---
"@caatinga/core": patch
"@caatinga/cli": patch
---

The `STELLAR_CLI_UNTESTED_VERSION` and `STELLAR_SDK_UNTESTED_VERSION` advisories are now written to stderr once per `ctg` process instead of once per Stellar CLI call or bindings run. A `ctg smoke` with 40 reads used to print the same warning 40 times, which buried real failures in CI logs. `ctg doctor` still lists the advisory in its report (#454).
