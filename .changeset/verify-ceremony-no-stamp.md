---
"@caatinga/zk": minor
"@caatinga/cli": minor
---

`ctg zk verify-ceremony --no-stamp` runs the same offline checks without writing `verifiedAt` to `ceremony.json`, so verifying in CI or in a fresh clone leaves the working tree clean. `verifyCeremony()` takes the matching `stamp: false` option; the default still records `verifiedAt`.
